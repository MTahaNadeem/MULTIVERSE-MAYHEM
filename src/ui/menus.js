import {LIGHTS,WEATHER,climates} from '../data/climate.js';
import { glyph, reveal } from './presentation.js';
import { career,level,icons } from '../game/career.js';
import { careerScreen } from './career.js';
// Title, main menu, mode lists and arena choice. They are words over the living valley: every
// screen only moves the camera and changes what is written.
import { h } from './dom.js';
import { store } from '../game/store.js';
import { GAME } from '../config.js';
import { MOODS } from '../render/valley.js';
import { ARENAS } from '../data/arenas.js';
import { Match } from '../sim/match.js';
import { studio } from '../models/studio.js';
import { controlsScreen } from './controls.js';

const hints = (...l) => h('div', { class: 'hints corner' }, l.map(([k, t]) => h('span', {}, h('kbd', {}, k), t)));
const mark = () => h('div', { class: 'mark' }, h('b', {}, 'Multiverse'), h('span', {}, 'Mayhem'));

// A column of choices on the left. items: [label, what it is, camera shot, action]
function list(app, { title, items, back, cls = '', first = 0, foot }) {
  const about = h('p', { class: 'about' }); const stage = app.view.stage; let t = 0;
  const rows = items.map(([label, text, shot, fn], i) => h('button', { class: 'nav', 'data-index':String(i+1).padStart(2,'0'), type: 'button', 'data-first': i === first ? '' : null,
    onpointerenter: (e) => { if (e.pointerType === 'mouse' && document.activeElement !== e.currentTarget && !document.body.classList.contains('keys')) { e.currentTarget.focus({ preventScroll: true }); app.audio.ui('move'); } },
    onfocus: () => { rows.forEach((row,j)=>row.classList.toggle('chosen',j===i));
      about.textContent = text; reveal(about,-12); clearTimeout(t); t = setTimeout(() => { if (rows[i].isConnected) stage.frameShot(shot, .48); }, 90); },
    onclick: () => { clearTimeout(t); app.audio.ui('ok'); fn(); } }, glyph(shot), h('span',{},label)));
  const root = h('div', { class: 'menu ' + cls }, mark(), h('nav', { 'aria-label': title || 'Main menu', 'data-loop': '' }, title ? h('h2', {}, title) : null, rows), about, foot || null, hints(['↑ ↓', 'Move'], ['Enter', 'Select'], ...(back ? [['Esc', 'Back']] : [])));
  app.show(root, { cls: 'menu', back, focus: rows[first] });
  return root;
}

// ---- title ------------------------------------------------------------------------------------------
export function titleScreen(app) {
  app.menuWorld(); const stage = app.view.stage; stage.frameShot('title', 1.6);
  const go = () => { if (!root.isConnected) return; app.nav.any = null; app.audio.start().then(() => app.audio.ui('start')); document.body.classList.remove('intro'); mainMenu(app); };
  const root = h('div', { class: 'title', onclick: go }, h('h1', {}, h('b', {}, 'Multiverse'), h('span', {}, 'Mayhem')), h('p', { class: 'line' }, GAME.tagline), h('p', { class: 'press' }, 'Press any button'));
  app.show(root, { cls: 'title' }); app.nav.any = go;
}

// ---- main menu ----------------------------------------------------------------------------------------
export function mainMenu(app, first = app.menuAt || 0) {
  app.menuWorld(); const stage = app.view.stage; stage.fill = 0.34;
  const at = (i, fn) => () => { app.menuAt = i; fn(); };
  const home=list(app, { cls:'home', first, foot: h('p', { class: 'fine' }, `${store.roster().length} fighters    /    ${ARENAS.filter(a=>a.ready).length} arenas    /    v3.2.1`), items: [
    ['Play', 'Fight alone or with a team against the computer.', 'play', at(0, () => playMenu(app))],
    ['Private multiplayer', 'Create or join a five-player room with an invite code.', 'online', at(1, () => import('../net/online.js').then((m) => m.onlineScreen(app)))],
    ['Local multiplayer', 'Two to four players on this computer.', 'local', at(2, () => localMenu(app))],
    ['Choose fighter', 'Look at every fighter up close.', 'roster', at(3, () => app.browse())],
    ['Training', 'Practise on an opponent who does not fight back.', 'training', at(4, () => app.pick({ seats: [{ label: 'Your fighter' }, { label: 'Training partner' }], title: 'Training', back: () => mainMenu(app), done: (p) => arenaScreen(app, { back: () => mainMenu(app), cfg: app.duel(p, { training: true }) }) }))],
    ['Tournament', 'Four or eight fighters, one winner.', 'tournament', at(5, () => import('./tournament-screen.js').then((m) => m.tournamentScreen(app)))],
    ['Watch AI battle', 'Choose two fighters and let them settle it.', 'watch', at(6, () => app.pick({ seats: [{ label: 'First fighter' }, { label: 'Second fighter' }], title: 'Watch AI battle', back: () => mainMenu(app), done: (p) => arenaScreen(app, { back: () => mainMenu(app), cfg: app.duel(p, { watch: true }) }) }))],
    ['Fighter Studio', 'Bring in your own 3D models.', 'studio', at(7, () => studio(app))],
    ['Settings', 'Graphics, sound and controls.', 'settings', at(8, () => app.settingsScreen())],
    ['Exit to title', 'Back to the start.', 'exit', at(0, () => titleScreen(app))],
  ] });
  const fighter=app.heroDef();
  const profile=career();
  home.append(h('button',{class:'career-link',onclick:()=>careerScreen(app)},h('small',{},'Career   /   Lv '+level(profile.xp)),h('b',{},icons[profile.avatar]+'  '+(profile.name||app.settings.nick||'Player')),h('i',{title:profile.xp+' XP',style:{'--progress':(profile.xp%250)/2.5+'%'}})));
  home.append(h('button',{class:'featured',type:'button',onclick:at(3,()=>app.browse()),'aria-label':'Change fighter'},
    h('small',{},'Your fighter   /   Change  ›'),h('strong',{},fighter.name),h('span',{},fighter.style)));
  app.audio.scene?.('menu');
}

function playMenu(app) {
  const back = () => mainMenu(app, 0), me = { label: 'Player 1', device: 'kbA' };
  list(app, { title: 'Play', back, items: [
    ['Versus', 'One on one against the computer. Best of three.', 'play', () => app.pick({ seats: [me, { label: 'Opponent' }], title: 'Versus', back: () => playMenu(app), done: (p) => arenaScreen(app, { back: () => playMenu(app), cfg: app.duel(p) }) })],
    ['Quick fight', 'Your last fighter against a surprise.', 'local', () => app.quickPlay()],
    ['Co-op against a boss', 'You and up to three others, players or computer, against one giant.', 'online', () => app.custom('coop')],
    ['Teams and free-for-all', 'Two against two, three-way or four-way fights.', 'far', () => app.custom('2v2')],
    ['Custom battle', 'Every rule, seat and difficulty.', 'tournament', () => app.custom()],
  ] });
}

function localMenu(app) {
  const devs = ['kbA', 'kbB', 'pad0', 'pad1'], who = ['Player 1', 'Player 2', 'Player 3', 'Player 4'];
  const start = (n) => app.pick({ seats: devs.slice(0, n).map((device, i) => ({ label: who[i], device })), title: `${n} players`, back: () => localMenu(app),
    done: (p) => arenaScreen(app, { back: () => localMenu(app), cfg: { slots: p.map((x, i) => ({ def: x.def, team: i, control: 'human' })), settings: { mode: 'balanced', bestOf: 3 }, devices: devs.slice(0, n) } }) });
  list(app, { title: 'Local multiplayer', back: () => mainMenu(app, 2), items: [
    ['Two players', 'One keyboard: player 1 on the left, player 2 on the arrows and number pad.', 'local', () => start(2)],
    ['Three players', 'Two on the keyboard and one gamepad. Last one standing wins.', 'online', () => start(3)],
    ['Four players', 'Two on the keyboard and two gamepads. Last one standing wins.', 'far', () => start(4)],
    ['Co-op against a boss', 'Fight side by side.', 'watch', () => app.custom('coop', 2)],
    ['Change keys', 'Put every move on the key you like.', 'settings', () => controlsScreen(app, () => localMenu(app), 'kbS')],
    ['Choose devices', 'Decide who uses the keyboard and who uses a gamepad.', 'settings', () => app.custom('1v1', 2)],
  ] });
}

// ---- arena ------------------------------------------------------------------------------------------------
// A slow flight over the place where the fight will be. The fighters are already standing there.
export async function arenaScreen(app, { cfg, back }) {
  app.menuWorld(true); const stage = app.view.stage, valley = app.view.arena;
  const maps=ARENAS.filter(a=>a.ready), title=h('h2',{}), detail=h('p',{}), counter=h('b',{class:'when'});
  let index=Math.max(0,maps.findIndex(a=>a.id===app.settings.field));
  const locations=maps.map((a,i)=>h('button',{class:'location',type:'button',
    'data-map':a.id,onclick:()=>{choose(i-index);fight.focus({preventScroll:true})}},
    h('span',{},'0'+(i+1)),a.name));
  function choose(delta){
    if(busy)return;
    index=(index+delta+maps.length)%maps.length;
    locations.forEach((el,i)=>el.setAttribute('aria-pressed',String(i===index)));
    changeWeather(0);
    const map=maps[index];title.textContent=map.name;detail.textContent=map.description;
    counter.textContent='Arena '+(index+1)+' / '+maps.length;
    cfg.settings={...cfg.settings,arena:map.id};app.settings.field=map.id;store.saveSettings(app.settings);
    valley.landscape(map.id);app.audio.setField(map.id);if(delta){ reveal(title,-18);reveal(detail,-10);app.audio.ui('switch'); }
  }
  const forecast=h('button',{class:'forecast',type:'button','aria-label':'Change weather',onclick:()=>changeWeather(1)});
  let setting=Math.max(0,WEATHER.indexOf(app.settings.weather));
  function changeWeather(step){
    setting=(setting+step+WEATHER.length)%WEATHER.length;
    const value=WEATHER[setting];
    const effect=climates[maps[index].id][0];
    forecast.textContent=value+'  ·  '+(setting===3?'Still sky':setting===1?'Day cycle':effect)+'   ›';
    forecast.title='W · Dynamic cycles weather and light. Clear and Storm cycle light. Fixed locks the starting light.';
    if(step){app.settings.weather=value;store.saveSettings(app.settings);app.audio.ui('move')}
  }
  const keys = LIGHTS; let mood = Math.max(0, keys.indexOf(app.settings.mood || 'gold')), busy = false;
  const when = h('b', { class: 'when' }), set = (i) => { mood = (i + keys.length) % keys.length; const k = keys[mood]; when.textContent = MOODS[k].label; app.settings.mood = k; store.saveSettings(app.settings); valley.setMood(k, 2.2); app.audio.ui('move'); };
  const fight = h('button', { class: 'go', 'data-first': '', onclick: () => begin() }, 'Fight');
  const pad = h('div', { class: 'sel-stage' }); let last = null;
  pad.onpointerdown = (e) => { pad.setPointerCapture(e.pointerId); last = e; }; pad.onlostpointercapture = () => { last = null; };
  pad.onpointermove = (e) => { if (!last || !stage.tour) return; stage.tour.free = 2.5; stage.tour.yaw -= (e.clientX - last.clientX) * 0.004; stage.tour.pitch = Math.max(-0.4, Math.min(0.9, stage.tour.pitch + (e.clientY - last.clientY) * 0.003)); last = e; };
  const root = h('div', { class: 'arena' }, pad, h('div', { class: 'sel-top' }, h('button', { class: 'back', 'aria-label': 'Back', onclick: () => leave() }, '‹'), h('div', {}, h('p', { class: 'eyebrow' }, 'Arena'))),
    h('div',{class:'locations',role:'group','aria-label':'Choose arena'},locations),
    h('div', { class: 'place' }, h('div',{class:'time'},h('button',{class:'step','aria-label':'Previous arena',onclick:()=>choose(-1)},'‹'),counter,h('button',{class:'step','aria-label':'Next arena',onclick:()=>choose(1)},'›')), title,detail,
      h('div', { class: 'time' }, h('button', { class: 'step', 'aria-label': 'Earlier light', onclick: () => set(mood - 1) }, '‹'), when, h('button', { class: 'step', 'aria-label': 'Later light', onclick: () => set(mood + 1) }, '›')), forecast, fight),
    hints(['Drag', 'Look round'], ['← →', 'Arena'], ['↑ ↓','Light'], ['Enter', 'Fight'], ['Esc', 'Back']));
  choose(0);
  const leave = () => { if (busy) return; valley.landscape();app.audio.setField('valley');stage.tour = null; valley.setMood('gold', 1.6); app.stageHero(true); back(); };
  const begin = () => { if (busy) return; busy = true; cfg.settings={...cfg.settings,weather:WEATHER[setting],mood:keys[mood]};app.audio.ui('fight'); root.classList.add('out'); app.startMatch(cfg); };
  when.textContent = MOODS[keys[mood]].label; valley.setMood(keys[mood], 2.2);
  app.show(root, { cls: 'arena', back: leave, focus: fight, key:e=>{if(e.code!=='KeyW')return false;if(!e.repeat)changeWeather(1);return true}, on: (a) => { if(a==='left'||a==='right'){choose(a==='left'?-1:1);return true} if(a==='up'||a==='down'){set(mood+(a==='up'?1:-1));return true} return false; }, stick: (x, y, dt) => { if (stage.tour) { stage.tour.free = 2.5; stage.tour.yaw += x * dt * 1.6; stage.tour.pitch = Math.max(-0.4, Math.min(0.9, stage.tour.pitch + y * dt)); } } });
  stage.startTour();
  // set the fighters down once the camera has left them
  setTimeout(() => { if (root.isConnected && stage.tour && !busy) stage.field(spotsFor(cfg)).catch((e) => console.error(e)); }, 1500);
}
// Starting places come from the match itself, so the picture and the fight agree.
export function spotsFor(cfg) {
  const m = new Match(cfg.slots.map((s) => ({ ...s, control: 'ai' })), { ...cfg.settings, seed: 1, introTime: 9 });
  return m.fighters.map((f, i) => ({ def: cfg.slots[i].def, x: f.pos.x, z: f.pos.z, face: f.facing, size: cfg.slots[i].handicap?.size ?? 1 }));
}
