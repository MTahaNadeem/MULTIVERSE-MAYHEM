import {LIGHTS,WEATHER} from '../data/climate.js';
import {MOODS} from '../render/valley.js';
import {competitive,rankedIssue,scoreRows} from '../game/ranked.js';
import {voiceChat} from './voice.js';
import {playtest} from './playtest.js';
import {career,card,collect,record,save} from '../game/career.js';
import {standings} from '../ui/career.js';
// Online screens: host a game (you run the match) or join one with a room code. Up to eight
// fighters; any slot can be you (keyboard or gamepad), another player online, or the AI.
// Everything other peers send is untrusted: names are shown as text, fighter ids and numbers
// are checked against the built-in roster and ranges before use.
import { directRoom, invite } from './direct.js';
import { ARENAS } from '../data/arenas.js';
import { MODES } from '../sim/match.js';
import { PRIVATE, series } from "./modes.js";
import { FORMATS as BASE, DEVICES, deviceLabel } from '../ui/app.js';
import { TEAM_COLORS } from '../render/view.js';
import { h, toast, chips, select, field, shuffle } from '../ui/dom.js';
import { NetHost, NetInput, ClientSession } from './netplay.js';

import { store } from '../game/store.js';

const FORMATS={...BASE,...PRIVATE};
const ONLINE_FORMATS = [...Object.keys(PRIVATE),'1v1', '2v2', 'ffa3', 'ffa4', 'ffa5', 'coop'];
const LOCAL_DEVICES = DEVICES.filter(([d]) => d !== 'ai');
const cleanName = (s) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 20) : '') || 'Player';
import { packaged, slots } from '../models/files.js';
// Room messages carry only IDs. Peers need the same packaged version.
function roomRoster() {
  return [...packaged.values()].filter(d => slots.has(d.id)).map(d => {
    const model = slots.get(d.id);
    return { ...d, hitbox: { ...model.hitbox }, look: { ...d.look, height: model.height / 1.8 } };
  });
}
const fighter = (id) => roomRoster().find((f) => f.id === id);
const myPeer = (room) => room.peers().find((p) => p.isMe && p.sameTab)?.peer;

function leaveNet(app) {
  const net = app.net; if (!net) return;
  app.net = null;
  try { net.unsub?.(); net.host?.stop(); net.client?.end(); } catch { /* ignore */ }
  net.room.leave().catch(() => {});
}

export async function onlineScreen(app) {
  leaveNet(app);
  app.startAttract();
  app.view.stage.frameShot('settings', .8);
  let request;
  const back = h('button', { class:'btn ghost small', onclick:()=>{request?.abort();app.home()} }, '← Back');
  const nick = h('input',{type:'text',maxlength:20,value:career().name||app.settings.nick||'',placeholder:'Player name'});
  const code = h('input',{type:'text',maxlength:20,'aria-label':'Invite code',placeholder:'XXXX XXXX XXXX',autocomplete:'off',spellcheck:'false'});
  const status = h('p',{class:'sub',role:'status'},'Everyone opens the same game file. Keep the host tab active.');
  const create = h('button',{class:'btn hot',onclick:()=>connect(true)},'Create room');
  const join = h('button',{class:'btn',onclick:()=>connect(false)},'Join room');
  const body = h('div',{class:'room-entry'},h('p',{class:'eyebrow'},'MULTIVERSE MAYHEM    /    ONLINE'),h('h2',{},'Private room'),
    h('p',{class:'sub'},'Up to five players  ·  Free-for-all or co-op'),field('Your name',nick),create,
    h('div',{class:'join-line'},field('Have a room code?',code),join),status,
    h('small',{},'PeerJS connects the players. Share your code only with friends. Your game files stay on your laptop.'));
  app.show(h('div',{class:'screen room-screen'},back,body));
  code.oninput=()=>{
    code.value=(code.value.toUpperCase().replace(/[^A-Z2-9]/g,'').slice(0,12).match(/.{1,4}/g)||[]).join(' ');
    status.textContent=code.value.length===14?'Code ready · Press Enter to join':'Enter the 12 characters from your host.';
  };
  code.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();join.click()}};
  async function connect(host){
    if(join.disabled)return;
    const key=host?invite():code.value.toLowerCase().replace(/[-\s]/g,'');
    if(!/^[a-z2-9]{12}$/.test(key)){status.textContent='Enter the 12 characters from your host.';return}
    const name=cleanName(nick.value);app.settings.nick=name;save({...career(),name});store.saveSettings(app.settings);
    create.disabled=join.disabled=true;status.textContent=host?'Creating your room…':'Connecting to the host…';
    try{
      request=new AbortController();
      code.disabled=nick.disabled=true;
      body.setAttribute('aria-busy','true');
      const room=await directRoom('mm-'+key,host,{},{
        signal:request.signal, progress:message=>{status.textContent=message}
      });
      if(!body.isConnected){room.leave();return}
      room.onStatus=message=>{if(app.net?.room===room)toast(message,4000)};
      room.onPing=ms=>{const el=document.getElementById("room-ping");if(el){el.textContent=ms+' ms';el.dataset.slow=ms>180?'yes':'no'}};
      room.onClose=message=>{if(app.net?.room!==room)return;leaveNet(app);app.endSession();onlineScreen(app);toast(message,5500)};
      room.voice=voiceChat(room,name);
      if(host)hostGame(app,room,key,name);else joinGame(app,room,key,name);
    } catch(e){status.textContent=e.message;body.removeAttribute('aria-busy');code.disabled=nick.disabled=create.disabled=join.disabled=false}
  }
}
function connectionBadge(net) {
  return h('span',{class:'connection-badge',id:'room-ping'},
    Number.isFinite(net.room.rtt)?net.room.rtt+' ms':net.role==='host'?'Room open':'Connected');
}
function hostGame(app, room, code, nick) {
  const net = app.net = { role: 'host', report:playtest(room,true), room, code, nick, matchNo: 0, view: 'lobby', sig: '', cfg: { weather:app.settings.weather||'Dynamic',mood:app.settings.mood||'gold',arena:app.settings.field||'valley', format: 'ffa5', ranked:false, health:1,damage:1,seconds:90, heroes: 5, mode: 'balanced', bestOf: 3, slots: [] } };
  fitHostSlots(net);
  net.cfg.slots[0].who = 'h:kbA';
  // Only the lobby reacts to the room: during a match the slots are fixed, and players' input
  // updates (many a second) must not make the host re-send anything.
  net.unsub = room.onPeers(() => { if (app.net !== net || net.view !== 'lobby') return; assign(net); publishMeta(net); if (lobbySig(net) !== net.sig) hostLobby(app); });
  net.tick = () => { if (net.host && app.session?.match) net.host.send(app.session); };
  publishMeta(net);
  hostLobby(app);
}

function fitHostSlots(net) {
  const c = net.cfg, F = FORMATS[c.format], teams = F.teams(c.heroes);
  const old = c.slots, used = new Set(old.map((s) => s.id));
  const free = shuffle(roomRoster().filter((f) => !used.has(f.id))).sort((a,b) => Number(packaged.has(b.id))-Number(packaged.has(a.id)));
  c.slots = teams.map((t, i) => ({ team: t, id: old[i]?.id || (free.shift() || roomRoster()[i % roomRoster().length]).id, who: old[i]?.who || 'a', difficulty: F.boss && i === teams.length - 1 ? 'hard' : old[i]?.difficulty || 'normal' }));
  if (F.boss) c.slots[c.slots.length - 1].who = 'a';
}
const playersOf = (net) => net.room.peers().filter((p) => !p.isMe && p.kind !== 'agent' && p.presence?.mmp && typeof p.presence.mmp === 'object').map((p) => ({ peer: p.peer, card:card(p.presence.mmp.card), name: cleanName(p.presence.mmp.name), pick: fighter(p.presence.mmp.pick)?.id || null, guest: p.guest, offline: p.offline }));

function assign(net) {
  const ps = playersOf(net), live = new Set(ps.map((p) => p.peer)), F = FORMATS[net.cfg.format];
  for (const s of net.cfg.slots) if (!s.who.startsWith('h:') && s.who !== 'a' && !live.has(s.who)) s.who = 'a';
  const taken = new Set(net.cfg.slots.map((s) => s.who));
  for (const p of ps) {
    if (taken.has(p.peer)) continue;
    const slot = net.cfg.slots.find((s, i) => s.who === 'a' && !(F.boss && i === net.cfg.slots.length - 1));
    if (slot) { slot.who = p.peer; taken.add(p.peer); }
  }
  for (const s of net.cfg.slots) { const p = ps.find((x) => x.peer === s.who); if (p?.pick) s.id = p.pick; }
}
const lobbySig = (net) => JSON.stringify([playersOf(net), net.cfg]);

function board(net){
  return [{name:net.nick,...card(career())},...playersOf(net).map(p=>({name:p.name,...p.card}))];
}
function reward(net,receipt,who){
  const r=record(receipt,who);
  if(!r)return;
  net.earned=(r.ranked?'Ranked · ':'')+'+'+r.xp+' XP  ·  '+(r.won?'Win':'Loss')+(r.delta?'  ·  '+(r.delta>0?'+':'')+r.delta+' rating':'');
  toast(r.saved?net.earned:'Progress in memory only. Export your save.',4000);
  if(net.role==='client')net.room.presence({mmp:{name:net.nick,pick:net.pick,card:card(career())}});
}

function metaFor(net, st, extra = {}) {
  const c = net.cfg, F = FORMATS[c.format], hc = F.handicap ? F.handicap(c.heroes) : {};
  return { v: 1, board:board(net), receipt:net.receipt, name: net.nick, st, n: net.matchNo, cfg: { mood:c.mood,weather:c.weather,ranked:c.ranked, format:c.format,custom:c.format==='custom'?[c.health,c.damage,c.seconds]:null, result:net.lastResult||'', arena:c.arena, mode: c.mode, bestOf: ['pairs','last','waves','tag','cup','raid'].includes(c.format)?1:c.bestOf, ids: c.slots.map((s) => s.id), teams: c.slots.map((s) => s.team), who: c.slots.map((s) => (s.who.startsWith('h:') ? 'h' : s.who)), labels: c.slots.map(s=>playersOf(net).find(p=>p.peer===s.who)?.name || ''), hc: c.slots.map((s, i) => hc[i] || null), ...extra } };
}
// Sent only when it changes: presence reaches newcomers by itself, and the room's send budget
// (about 40 a second for presence and events together) is needed for the match snapshots.
function publishMeta(net, st = net.view === 'lobby' ? 'lobby' : 'play', extra) {
  const meta = metaFor(net, st, extra || net.metaExtra), json = JSON.stringify(meta);
  if (json === net.metaJson) return;
  net.metaJson = json; net.meta = meta;
  net.room.presence({ mmh: meta }).catch((e) => console.warn('presence', e));
}

function hostLobby(app) {
  const net = app.net; if (!net || net.role !== 'host') return;
  net.view = 'lobby'; net.sig = lobbySig(net);
  const c = net.cfg, F = FORMATS[c.format], ps = playersOf(net);
  const rerender = () => { assign(net); publishMeta(net); hostLobby(app); };
  const whoOptions = (i) => [['a', 'AI'], ...LOCAL_DEVICES.map(([d, l]) => ['h:' + d, 'You · ' + l]), ...ps.map((p) => [p.peer, p.name + (p.guest ? ' (guest)' : '')])].filter(([w]) => !(F.boss && i === c.slots.length - 1) || w === 'a');
  const slotCard = (s, i) => {
    const d = fighter(s.id), remote = !s.who.startsWith('h:') && s.who !== 'a';
    const label = F.boss ? (s.team === 0 ? `HERO ${i + 1}` : 'BOSS') : ['pairs','cup','waves'].includes(c.format) || c.format.startsWith('ffa') || c.format === '1v1' ? `FIGHTER ${i + 1}` : `TEAM ${s.team + 1}`;
    return h('div', { class: 'slot', style: { '--tc': TEAM_COLORS[s.team % 8] } }, h('div', { class: 'teamtag' }, label),
      h('button', { class: 'who', type: 'button', disabled: remote, onclick: () => app.picker(s.id, (id) => { if (!fighter(id)) { toast('Choose a fighter included in both copies of the game.'); } else s.id = id; rerender(); }, rerender) },
        app.face(d, 'small'), h('div', {}, h('b', {}, d.name), h('span', {}, remote ? 'their pick' : d.style))),
      field('Controlled by', select(whoOptions(i), s.who, (v) => { for (const o of c.slots) if (o !== s && o.who === v && v !== 'a') o.who = 'a'; s.who = v; rerender(); })));
  };
  app.show(h('div', { class: 'screen' },
    h('div', { class: 'top' }, h('button', { class: 'btn ghost small', onclick: () => { leaveNet(app); onlineScreen(app); } }, '← Leave'), h('h2', {}, 'Hosting'),connectionBadge(net), h('div', { class: 'grow' })),
    h('div', { class: 'panel' }, h('p', { class: 'label' }, 'Invite code   ·   '+(ps.filter(p=>!p.offline).length+1)+' / 5 online'), h('h2', { class: 'winner', style: { letterSpacing: '6px' } }, net.code.toUpperCase().match(/.{4}/g).join(' ')),
      h('button',{class:'btn small',onclick:async()=>{try{await navigator.clipboard.writeText(net.code.toUpperCase());toast('Room code copied')}catch{toast('Select the code above to copy it.')}}},'Copy code'),
      h('p', { class: 'sub' }, ps.length ? `In the room: you, ${ps.map((p) => p.name+(p.offline?' (reconnecting)':'')).join(', ')}` : 'Waiting for players… They open this game, choose Private multiplayer and enter the code.'),
      net.room.offlineCount()?h('button',{class:'btn small',onclick:()=>net.room.releaseOffline()},'Release offline seats'):null),
    h('div', { class: 'panel' }, h('p',{class:'label'},'Arena'),chips(ARENAS.filter(a=>a.ready).map(a=>[a.id,a.name]),c.arena,v=>{c.arena=v;publishMeta(net);app.audio.ui('switch')}),
      h('p',{class:'label'},'Starting light'),
      chips(LIGHTS.map(k=>[k,MOODS[k].label]),c.mood,v=>{c.mood=v;publishMeta(net)},'Starting light'),
      h('p',{class:'label'},'Weather'),
      chips(WEATHER.map(k=>[k,k]),c.weather,v=>{c.weather=v;publishMeta(net)},'Weather'),
      h('p',{class:'sub'},'Dynamic alternates clear and stormy skies. Fixed holds the starting light with no storms.'),
      h('p', { class: 'label',style:{marginTop:'16px'} }, 'Format'),
      chips(ONLINE_FORMATS.map((k) => [k, FORMATS[k].label]), c.format, (v) => { c.format = v; if(!competitive.has(v))c.ranked=false; fitHostSlots(net); rerender(); }),
      F.help?h('p',{class:'sub'},F.help):null,
      c.format==='custom'?h('div',{class:'row custom-rules'},
        ...[['health','Health',[.5,1,1.5,2]],['damage','Damage',[.5,1,1.5,2]],['seconds','Time',[30,60,90,180]]].map(([key,label,values])=>
          field(label,select(values.map(n=>[n,n+(key==='seconds'?' s':'×')]),c[key],v=>{c[key]=Number(v);publishMeta(net)})))):null,
      c.format==='coop' ? h('div', { style: { marginTop: '10px' } }, chips([[2, '2 heroes'], [3, '3 heroes'], [4, '4 heroes'], [5, '5 heroes']], c.heroes, (v) => { c.heroes = v; fitHostSlots(net); rerender(); })) : null),
    h('div',{class:'panel'},h('p',{class:'label'},'Match stakes'),
      competitive.has(c.format)?chips([[false,'Casual'],[true,'Ranked']],c.ranked,v=>{
        c.ranked=v;if(v)c.mode='balanced';rerender();
      },'Match stakes'):null,
      h('p',{class:'sub'},c.ranked?(rankedIssue(c,ps)||'Ranked · Results change everyone’s rating. One player per laptop.'):
        competitive.has(c.format)?'Casual · Earn XP without risking rating.':'Casual only · Ranked is available in duels, free-for-all, team battles, Last Man Standing, Tag Team and tournaments.')),
    h('div', { class: 'slots' }, c.slots.map(slotCard)),
    h('div', { class: 'panel row', style: { gap: '24px' } },
      h('div', {}, h('p', { class: 'label' }, 'Mode'), chips(Object.entries(MODES).filter(([k])=>!c.ranked||k==='balanced'), c.mode, (v) => { c.mode = v; publishMeta(net); })),
      ['pairs','last','waves','tag','cup','raid'].includes(c.format)?null:h('div', {}, h('p', { class: 'label' }, 'Rounds'), chips([[1, 'Best of 1'], [3, 'Best of 3'], [5, 'Best of 5']], c.bestOf, (v) => { c.bestOf = v; publishMeta(net); }))),
    net.earned?h('p',{class:'label'},net.earned):null,
    net.bouts?h('div',{class:'panel'},h('h3',{},'Watch together'),
      net.bouts.map(({result},i)=>h('div',{class:'row'},
        h('span',{},'Bout '+(i+1)+' · '+result.summary.names.join(' / ')),
        h('button',{class:'btn small',onclick:()=>app.replayScreen(result)},'Room replay'),
        result.highlights.length?h('button',{class:'btn small',onclick:()=>app.replayScreen(result,0,null,true)},'Room highlights'):null))):null,
    net.report.panel(),
    standings(board(net)),
    net.lastResult ? h('p', { class: 'sub' }, 'Last match: ' + net.lastResult) : null,
    h('div', { class: 'row' }, h('button', { class: 'btn hot', onclick: () => startHostMatch(app) }, 'Start match')),
  ));
}

function startHostMatch(app) {
  const net = app.net, c = net.cfg, F = FORMATS[c.format], hc = F.handicap ? F.handicap(c.heroes) : {};
  if(net.room.offlineCount()){toast('Wait for reconnecting friends or release their seats.');return}
  if (playersOf(net).some(p=>!c.slots.some(s=>s.who===p.peer))) { toast('Choose a larger format to seat every friend.'); return; }
  if(c.ranked){
    const issue=rankedIssue(c,playersOf(net));
    if(issue){toast(issue);return}
  }
  const devs = c.slots.filter((s) => s.who.startsWith('h:')).map((s) => s.who);
  if (new Set(devs).size !== devs.length) { toast('Each of your local players needs their own controls.'); return; }
  const names = Object.fromEntries(playersOf(net).map(p=>[p.peer,p.name]));
  const label=s=>s.who.startsWith('h:')?(s.who==='h:kbA'?net.nick:deviceLabel(s.who.slice(2))):
    s.who==='a'?fighter(s.id).name:names[s.who]||'Guest';
  const bouts=[];
  const owner=devs[0], rows=[], key=invite()+invite();
  const looks=new Map(playersOf(net).map(p=>[p.peer,p.card]));
  if(owner)looks.set(owner,card(career()));
  const tournament=series(c,shuffle(roomRoster().map(d=>d.id)));
  const back=()=>{
    if(app.net!==net)return;
    net.host?.stop();net.host=null;net.metaExtra=null;app.endSession();app.mode='menu';
    net.view='lobby';app.menuWorld();assign(net);publishMeta(net,'lobby');hostLobby(app);
  };
  function begin(){
    if(app.net!==net)return;
    const {slots:lineup,label:banner,bestOf,roundTime,startHP}=tournament.next();
    const remote=lineup.map(s=>s.who==='a'||s.who.startsWith('h:')?null:s.who);
    const labels=lineup.map(s=>label(s).slice(0,10));
    const sitOut=c.format==='pairs'?c.slots.find((s,i)=>!lineup.some(p=>p.index===i)):null;
    const caption=sitOut?banner+' · Watching '+label(sitOut):banner;
    const seed=(Math.random()*1e9)>>>0;
    const mods=lineup.map((s,i)=>s.handicap||hc[i]||null);
    net.host=new NetHost(net.room,remote,++net.matchNo);
    net.view='play';
    net.metaExtra={looks:lineup.map(s=>looks.get(s.who)||null),seed,labels,bestOf,hc:mods,ids:lineup.map(s=>s.id),teams:lineup.map(s=>s.team),
      who:lineup.map(s=>s.who.startsWith('h:')?'h':s.who)};
    publishMeta(net,'play',net.metaExtra);
    app.startMatch({
      slots:lineup.map((s,i)=>({def:fighter(s.id),team:s.team,control:s.who==='a'?'ai':remote[i]?'remote':'human',difficulty:s.difficulty,handicap:mods[i]})),
      settings:{weather:c.weather,mood:c.mood,looks:net.metaExtra.looks,arena:c.arena,mode:c.mode,bestOf,seed,rule:c.format,banner:caption,roundTime,startHP},
      devices:lineup.map(s=>s.who.startsWith('h:')?s.who.slice(2):null),
      remote:true,playerLabels:labels,
      remoteInput:side=>net.host.inputFor(side),onSimEvent:e=>net.host?.onSimEvent(e),
      onEnd:result=>{
        bouts.push({result,meta:{...net.metaExtra,arena:c.arena,format:c.format,mode:c.mode}});
        collect(rows,lineup,result.summary);
        const hp=app.session.match.fighters.map(f=>f.hp/f.maxHp);
        const winners=tournament.finish(result.summary.winner,hp);
        if(!winners){queueMicrotask(begin);return}
        // A relay can finish while a teammate is still on the bench.
        net.bouts=bouts;
        net.startReplay=recording=>{
          const bout=bouts.find(b=>b.result===recording);
          if(!bout)return;
          net.host?.stop();
          const host=net.host=new NetHost(net.room,[],++net.matchNo);
          net.view='play';
          net.metaExtra={...bout.meta,replay:true,ranked:false};
          publishMeta(net,'play',net.metaExtra);
          return {leave:back,send:net.tick,onEvent:e=>host.onSimEvent(e),
            cut:()=>{host.events=[];host.lastSend=0}};
        };
        if(c.ranked)for(const {who,id} of c.slots){
          if(!rows.some(r=>r.who===who))rows.push({who,id,kos:0,damage:0,combo:0});
        }
        net.receipt={key,mode:F.label,ranked:c.ranked,
          rows:rows.map(r=>({...r,won:winners.some(w=>w.who===r.who)}))};
        if(c.ranked)scoreRows(net.receipt.rows,looks);
        if(owner)reward(net,net.receipt,owner);
        publishMeta(net,'play',net.metaExtra);
        net.lastResult=(c.ranked?'Ranked · ':'')+F.label+' · '+winners.map(label).join(' & ')+' won';
        if(PRIVATE[c.format])queueMicrotask(back);
        else app.resultsScreen(result,back);
      },onQuit:back
    });
  }
  begin();
}

// ---- player -------------------------------------------------------------------------------
function joinGame(app, room, code, nick) {
  const net = app.net = { role: 'client', report:playtest(room,false), room, code, nick, pick: shuffle(roomRoster())[0].id, device: 'kbA', n: 0, hostPeer: null, view: 'lobby', sig: '' };
  room.presence({ mmp: { card:card(career()), name: nick, pick: net.pick } }).catch(() => {});
  net.unsub = room.onPeers(() => { if (app.net === net) clientUpdate(app, net); });
  net.tick = (dt, inp) => {
    if (!net.client) return;
    const hp = net.room.peers().find((p) => p.peer === net.hostPeer);
    const pkt = hp?.presence?.mms;
    if (pkt && pkt !== net.lastPkt) { net.lastPkt = pkt; net.client.receive(pkt); }
    if(net.input && inp[net.device])app.view.director.lookInput(inp[net.device],dt);
    net.input?.update(inp, app.view);
  };
  clientLobby(app);
  setTimeout(() => { if (app.net === net && !net.hostPeer) clientLobby(app); }, 4000);
}

function readMeta(p) {
  const m = p?.presence?.mmh;
  if (!m || m.v !== 1 || typeof m.cfg !== 'object') return null;
  const c = m.cfg, n = Array.isArray(c.ids) ? c.ids.length : 0;
  if (n < 2 || n > 8 || !c.ids.every((id) => fighter(id)) || !Array.isArray(c.teams) || c.teams.length !== n || !c.teams.every((t) => Number.isInteger(t) && t >= 0 && t < 8)) return null;
  if ((new Set(c.teams).size < 2 && !(m.st==='lobby'&&c.format==='waves')) || !Array.isArray(c.who) || c.who.length !== n) return null;
  const hc = (Array.isArray(c.hc) ? c.hc : []).map((x) => (x && typeof x === 'object' ? { hp: clampN(x.hp, 0.5, 6, 1), power: clampN(x.power, 0.5, 2, 1), size: clampN(x.size, 0.8, 1.5, 1) } : null));
  return {
    board:Array.isArray(m.board)?m.board.slice(0,5).map(p=>({name:cleanName(p?.name),...card(p)})):[],
    receipt:m.receipt,
    name: cleanName(m.name), st: m.st === 'play' ? 'play' : 'lobby', n: Number.isInteger(m.n) ? m.n : 0,
    cfg: { mood:LIGHTS.includes(c.mood)?c.mood:'gold',weather:WEATHER.includes(c.weather)?c.weather:'Dynamic',replay:c.replay===true, ranked:c.ranked===true, looks:c.ids.map((_,i)=>card(c.looks?.[i])),format:Object.hasOwn(FORMATS,c.format)?c.format:'ffa5', result:String(c.result||'').slice(0,180),
      custom:Array.isArray(c.custom)&&c.custom.length===3&&c.custom.every(Number.isFinite)?c.custom:null,
      arena:ARENAS.find(a=>a.ready&&a.id===c.arena)?.id||'valley',mode: MODES[c.mode] ? c.mode : 'balanced', bestOf: [1, 3, 5].includes(c.bestOf) ? c.bestOf : 3, ids: c.ids, teams: c.teams, who: c.who.map((w) => (typeof w === 'string' ? w : 'a')), hc, seed: Number.isInteger(c.seed) ? c.seed : 1, labels: Array.isArray(c.labels) ? c.labels.map((l) => (typeof l === 'string' ? l.replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 10) : '')) : [] },
  };
}
const clampN = (v, lo, hi, d) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);

function clientUpdate(app, net) {
  const hosts = net.room.peers().filter((p) => !p.isMe && p.kind !== 'agent' && readMeta(p));
  let hp = hosts.find((p) => p.peer === net.hostPeer) || hosts[0];
  if (!hp) {
    if (net.hostPeer) { net.hostPeer = null; stopClientMatch(app, net); toast('The host left the room.'); clientLobby(app); }
    return;
  }
  net.hostPeer = hp.peer;
  const meta = readMeta(hp);
  net.meta = meta;
  if(meta.st==='lobby'){
    const lineup=meta.cfg.ids.join('|');
    if(net.warming!==lineup){
      net.warming=lineup;
      app.view.preload(meta.cfg.ids.map(fighter)).catch(e=>toast(e.message));
    }
  }
  if(meta.receipt)reward(net,meta.receipt,myPeer(net.room));
  if (meta.st === 'play' && meta.n !== net.n) startClientMatch(app, net, meta);
  else if (meta.st === 'lobby' && net.client) { stopClientMatch(app, net); clientLobby(app); }
  else if (net.view === 'lobby') { const sig = JSON.stringify([meta, net.pick, net.device]); if (sig !== net.sig) clientLobby(app); }
}

function clientLobby(app) {
  const net = app.net; if (!net || net.role !== 'client') return;
  net.view = 'lobby';
  const meta = net.meta, me = myPeer(net.room);
  net.sig = JSON.stringify([meta, net.pick, net.device]);
  const names = Object.fromEntries(net.room.peers().map((p) => [p.peer, p.isMe ? 'You' : cleanName(p.presence?.mmp?.name)]));
  const setPick = (id) => { net.pick = id; net.room.presence({ mmp: { card:card(career()), name: net.nick, pick: id } }).catch(() => {}); clientLobby(app); };
  app.show(h('div', { class: 'screen' },
    h('div', { class: 'top' }, h('button', { class: 'btn ghost small', onclick: () => { leaveNet(app); onlineScreen(app); } }, '← Leave'), h('h2', {}, 'Room ' + net.code.toUpperCase()),connectionBadge(net)),
    h('div', { class: 'panel' }, meta ? h('div', {},
      h('h3',{},(meta.cfg.ranked?'Ranked · ':'Casual · ')+FORMATS[meta.cfg.format].label),
      h('p',{class:'sub'},FORMATS[meta.cfg.format].help||''),
      meta.cfg.custom?h('p',{},'Health ×'+meta.cfg.custom[0]+' · Damage ×'+meta.cfg.custom[1]+' · '+meta.cfg.custom[2]+' s'):null,
      meta.cfg.result?h('p',{class:'sub'},meta.cfg.result):null,
      h('p', {}, `Host: ${meta.name} · ${ARENAS.find(a=>a.id===meta.cfg.arena)?.name} · ${MOODS[meta.cfg.mood].label} · ${meta.cfg.weather} · ${MODES[meta.cfg.mode]} · best of ${meta.cfg.bestOf}`),
      h('div', { class: 'slots', style: { marginTop: '10px' } }, meta.cfg.ids.map((id, i) => h('div', { class: 'slot', style: { '--tc': TEAM_COLORS[meta.cfg.teams[i] % 8] } },
        h('div', { class: 'teamtag' }, `TEAM ${meta.cfg.teams[i] + 1}`), h('b', {}, fighter(id).name),
        h('span', { class: 'muted' }, meta.cfg.who[i] === 'a' ? 'AI' : meta.cfg.who[i] === 'h' ? meta.name + ' (host)' : meta.cfg.who[i] === me ? 'You' : meta.cfg.labels?.[i] || names[meta.cfg.who[i]] || 'Player')))),
      h('p', { class: 'sub' }, meta.cfg.who.includes(me) ? 'You are in. Waiting for the host to start…' : 'No free slot for you yet: the host can give you one, or you will watch.'))
      : h('p', { class: 'sub' }, 'Looking for the host… If nothing shows up, check the code.')),
    net.earned?h('p',{class:'label'},net.earned):null,
    meta?standings(meta.board):null,
    h('div', { class: 'panel' }, h('p', { class: 'label' }, 'Your controls'),
      chips(LOCAL_DEVICES.map(([d, l]) => [d, l]), net.device, (v) => { net.device = v; }), h('p', { class: 'sub', style: { marginTop: '8px' } }, app.input.help(net.device, false))),
    h('h3', {}, 'Your fighter'),
    h('div', { class: 'grid' }, roomRoster().map((d) => h('button', { class: 'card' + (d.id === net.pick ? ' sel' : ''), type: 'button', onclick: () => setPick(d.id) },
      app.face(d, 'sw'), h('div', { class: 'nm' }, d.name), h('div', { class: 'st' }, d.style)))),
    h('p', { class: 'sub' }, 'Choose any of the 18 fighters. Your pick updates the host lobby.'),
  ));
}

function startClientMatch(app, net, meta) {
  stopClientMatch(app, net);
  const c = meta.cfg, me = myPeer(net.room), mine = c.replay?-1:c.who.indexOf(me);
  const defs = c.ids.map(fighter), sizes = c.hc.map((x) => x?.size ?? 1);
  const info = {
    looks:c.looks, defs, teams: c.teams, sizes, arena: ARENAS.find(a=>a.id===c.arena)||ARENAS[0], names: defs.map((d) => d.name), ids: c.ids, teamCount: new Set(c.teams).size, bestOf: c.bestOf, seed: c.seed,
    controls: c.who.map((w, i) => (i === mine ? 'human' : w === 'a' ? 'ai' : 'remote')), devices: c.who.map((w, i) => (i === mine ? net.device : null)),
    playerLabels: c.who.map((w, i) => (i === mine ? 'YOU' : c.labels[i] || '')), heights: defs.map((d, i) => (d.look?.height ?? 1) * sizes[i]),
  };
  app.endSession();
  app.audio.setField(c.arena); net.n = meta.n;
  net.client = new ClientSession({ view: app.view, audio: app.audio, info, hudSettings: app.hudSettings(), matchNo: meta.n });
  app.view.director.playerCam = mine >= 0 && app.settings.camera !== 'cinematic';
  app.view.director.shakeScale = app.settings.shake;
  net.input = mine >= 0 ? new NetInput(net.room, net.device, meta.n) : null;
  net.lastPkt = null;
  app.input.enabled = mine >= 0; if (mine >= 0) app.input.setCapture(document.querySelector('#gl'), !!app.settings.mouseLook);
  app.view.director.follow = app.view.director.playerCam ? mine : -1;
  net.client.hud.followed = app.view.director.follow;
  app.session = net.client; app.mode = 'online'; net.view = 'play'; app.audio.scene?.('fight');
  const help = mine >= 0 ? h('div', { class: 'helpwrap' }, h('div', { class: 'help' }, h('b', {}, `You are ${defs[mine].name} · ${deviceLabel(net.device)}: `), app.input.help(net.device, false))) : null;
  app.show([h('div', { class: 'ingame-bar live' }, h('button', { class: 'btn small', onclick: () => { leaveNet(app); app.endSession(); app.mode = 'menu'; onlineScreen(app); } }, 'Leave'), h('span',{id:'room-ping',class:'help'},'Connecting…'), mine < 0 ? h('span', { class: 'help',id:'watch-status' }, c.replay?'Room replay':'Watching') : null), help], { ingame: true });
  if(c.replay){
    const status=document.querySelector('#watch-status');
    app.screenTick=()=>{
      const r=net.client?.snap?.playback;
      if(r)status.textContent='Room replay · '+r.label+' · '+(r.paused?'Paused':r.speed+'×')+' · '+Math.floor(net.client.snap.t)+'s';
    };
  }
  if (help) setTimeout(() => { if (help.isConnected) help.style.opacity = '0'; }, 12000);
}

function stopClientMatch(app, net) {
  if (!net.client) return;
  if (app.session === net.client) { app.session = null; app.input.enabled=false; app.input.setCapture(null); app.menuWorld(); }
  net.client.end(); net.client = null; net.input?.room.presence({ mmi: null }).catch(() => {}); net.input = null;
}
