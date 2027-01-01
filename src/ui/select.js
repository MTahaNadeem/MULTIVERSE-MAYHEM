// Character selection. The fighter in the middle is the real 3D model that will fight, standing on
// the same rock as in the main menu; this file is the writing round it, the portrait strip and
// the controls (mouse, keyboard and gamepad).
import {reveal} from './presentation.js';
import {finishers} from '../sim/finishers.js';
import { h, toast } from './dom.js';
import { store } from '../game/store.js';
import { pendingList } from '../models/studio.js';
import { slots as modelSlots, issues } from '../models/files.js';
import { STAT_RANGES } from '../data/custom.js';
import { costumesOf, dressed } from '../data/costumes.js';
import { Orbit } from './orbit.js';

const cap = (s) => s[0] + s.slice(1).toLowerCase();
const PREVIEWS = [['guard', 'Stance'], ['punch', 'Punch'], ['heavy', 'Heavy'], ['kick', 'Kick'], ['block', 'Block'], ['special', 'Special'], ['cheer', 'Victory'], ['chain','Combo']];

// seats: [{ label, team, device?, pick?: { id, costume } }]; done(picks) gets [{ id, def, costume }]
export function selectScreen(app, { seats, title = 'Choose your fighter', done, back, browse = false, last = 'Continue' }) {
  const stage = app.view.stage, roster = store.roster().sort((a, b) => Number(modelSlots.has(b.id)) - Number(modelSlots.has(a.id)));
  let switching=false, changeTimer;
  const picks = seats.map(() => null); let seat = 0, at = 0, costume = 0, turned = false, wait = null, shown = null, alive = true, versus = false;
  const cur = () => roster[at], def = () => dressed(cur(), costume);

  // ---- the page -------------------------------------------------------------------------------
  const name = h('h2', { class: 'sel-name' }), style = h('p', { class: 'sel-style' }), desc = h('p', { class: 'sel-desc' }), number = h('p', { class: 'eyebrow' });
  const stats = h('div', { class: 'sel-stats' }), skills = h('div', { class: 'sel-skills' });
  const left = h('div', { class: 'sel-left' }, number, name, style, desc, stats, skills);
  const seatsEl = h('div', { class: 'sel-seats' }), costumes = h('div', { class: 'sel-costumes', role: 'group', 'aria-label': 'Costume' }), form = h('div', { class: 'sel-form' }), moves = h('div', { class: 'sel-moves', role: 'group', 'aria-label': 'Preview a move' });
  const ready = h('button', { class: 'go', onclick: () => confirm() });
  const right = h('div', { class: 'sel-right' }, seatsEl, h('p', { class: 'eyebrow' }, 'Transformation'), form, h('p', { class: 'eyebrow' }, 'Preview'), moves, ready);
  const strip = h('div', { class: 'strip', role: 'listbox', 'aria-label': 'Fighters' });
  const status = h('p', { class: 'sel-status', role: 'status' });
  const heading = h('div', { class: 'sel-top' }, h('button', { class: 'back', onclick: () => leave(), 'aria-label': 'Back' }, '‹'), h('div', {}, h('p', { class: 'eyebrow' }, title), h('p', { class: 'sel-turn' })));
  const pad = h('div', { class: 'sel-stage', 'aria-label': 'Drag to turn the fighter, scroll to zoom' });
  const waiting = [], note = waiting.length ? h('p', { class: 'sel-wait' }, `${waiting.length} requested fighters are waiting for their model files. `, h('button', { class: 'text', onclick: () => { cleanup(); app.studio(); } }, 'Open Fighter Studio')) : null;
  const root = h('div', { class: 'sel' }, pad, heading, left, right, status, h('div', { class: 'sel-foot' }, strip, h('div', { class: 'hints' }, hint('← →', 'Fighter'), hint('Drag', 'Turn'), hint('Scroll', 'Zoom'), hint('Enter', 'Ready'), hint('Esc', 'Back'), note)));

  for(const dir of [-1,1])root.querySelector('.sel-foot').append(h('button',{
    class:'roster-step '+(dir<0?'prev':'next'),'aria-label':dir<0?'Previous fighter':'Next fighter',
    onclick:()=>go(at+dir,dir)},dir<0?'‹':'›'));
  const tiles = roster.map((d, i) => {
    const img = h('span', { class: 'face' }), b = h('button', { class: 'tile', type: 'button', role: 'option', tabindex: -1, 'aria-label': d.name, onclick: () => { if (at === i && !wait) confirm(); else go(i); } }, img, h('span', { class: 'nm' }, ({naruto:'Naruto',gojo:'Gojo',luffy:'Luffy'})[d.id] || d.name));
    app.portraits.of(d).then((u) => { img.style.backgroundImage = `url("${u}")`; img.classList.add('on'); }).catch((e) => { img.textContent = '!'; b.title = e.message; console.warn('portrait', d.id, e); });
    strip.append(b); return b;
  });

  // ---- choosing ---------------------------------------------------------------------------------
  function hint(k, t) { return h('span', {}, h('kbd', {}, k), t); }
  function go(i, dir, how = {}) {
    const n = roster.length; i = ((i % n) + n) % n; if (versus || switching) return;
    if (dir === undefined) dir = i >= at ? 1 : -1; const same = i === at && shown;
    at = i; if (!same) { left.scrollTop=0;reveal(left,dir*18); costume = 0; turned = false; }
    paint(); if (!same) app.audio.ui('switch', { pan: dir * 0.25 });
    present(dir, how);
  }
  // The model on the rock follows the selection; while its files load, the last one stays.
  async function present(dir = 1, how = {}) {
    root.setAttribute('aria-busy','true');
    const d = def(), mine = (wait = {}); status.textContent = ''; const slow = setTimeout(() => { if (wait === mine) status.textContent = `Loading ${d.name}…`; }, 250);
    try {
      const a = await stage.show(d, { dir, list: ['stand', 'neck', 'guard', 'shoulders', 'stand', 'knuckles', 'bounce'], ...how }); if (!alive || wait !== mine) return;
      if (a) { if(!a.enter){a.n=0;a.play('stand')} a.f.tr = turned; orbit.actor = a; shown = d.id; status.textContent = ''; near(); }
    } catch (e) { console.error('fighter', d.id, e); if (wait === mine) status.textContent = `${d.name} could not be shown: ${e.message}`; }
    finally { clearTimeout(slow); if (wait === mine) {wait = null;root.removeAttribute('aria-busy')} }
  }
  // Have the neighbours built before they are asked for.
  function near() { const ask = () => { if (!alive) return; const n = roster.length; [1, -1, 2].reduce((p, k) => p.then(() => (alive ? app.view.pool.warm(roster[(at + k + n) % n]).catch(() => {}) : null)).then(() => new Promise((r) => setTimeout(r, 90))), Promise.resolve()); }; clearTimeout(near.t); near.t = setTimeout(ask, 380); }

  function paint() {
    const d = cur(), s = d.stats, pct = (k, v) => { const [lo, hi] = STAT_RANGES[k]; return Math.round(10 + 90 * ((v - lo) / (hi - lo))); };
    number.textContent = `Fighter   /   ${String(at + 1).padStart(2, '0')} / ${String(roster.length).padStart(2, '0')}`; name.textContent = d.name; name.classList.toggle('long', d.name.length > 12);
    moves.querySelector('.active')?.classList.remove('active');
    style.textContent = `${d.style} · ${cap(d.personality)}`; desc.textContent = d.description || '';
    stats.replaceChildren(...[['Strength', 'power'], ['Speed', 'speed'], ['Defence', 'defense'], ['Intelligence', 'intelligence']].map(([l, k]) => { const v = pct(k, s[k]); return h('div', { class: 'stat' }, h('span', {}, l), h('i', {}, h('b', { style: { transform: `scaleX(${v / 100})` } })), h('em', {}, String(v))); }));
    const line = (a, cls = '') => {
      const num = d.abilities.indexOf(a);
      const key = app.hudKeys().kbA[num < 0 ? 4 : num];
      return h('li', { class: cls, title: a.desc || '', onmouseenter:()=>{desc.textContent=a.desc||d.description},onmouseleave:()=>{desc.textContent=d.description} }, h('button',{class:'try-skill',type:'button','aria-label':'Preview '+a.name,onclick:()=>{
        const actor=stage.lead;
        if(!actor||wait||switching||actor.enter||shown!==d.id)return;
        actor.previewSkill(a,num<0?'ult':num);
        app.audio.ui('power');
        skills.querySelectorAll('.try-skill').forEach(b=>b.classList.toggle('playing',b.getAttribute('aria-label')==='Preview '+a.name));
      }},h('kbd',{},key),h('b', {}, a.name)));
    };
    skills.replaceChildren(h('p', { class: 'eyebrow' }, 'Special abilities'), h('ul', {}, d.abilities.map((a) => line(a))), h('p', { class: 'eyebrow' }, 'Ultimate'), h('ul', {}, line(d.ultimate, 'ult')));
    left.classList.add('in');
    const cs = costumesOf(d);
    costumes.replaceChildren(...(cs.length > 1 ? cs.map((c, i) => h('button', { class: 'dye', type: 'button', 'aria-pressed': String(i === costume), title: c.name, 'aria-label': c.name, onclick: () => { costume = i; app.audio.ui('move'); paint(); present(1, { quiet: false, enter: 'strike' }); }, style: { '--c': c.chip || d.look?.body || '#777' } })) : [h('span', { class: 'plain' }, 'The model’s own textures')]), h('span', { class: 'plain' }, cs.length > 1 ? cs[costume].name : ''));
    form.hidden = form.previousElementSibling.hidden = !d.transform; const second = modelSlots.get(d.id)?.form;
    form.replaceChildren(d.transform ? h('button', { class: 'text', type: 'button', 'aria-pressed': String(turned), title:d.transform.desc, onmouseenter:()=>{desc.textContent=d.transform.desc||d.description}, onmouseleave:()=>{desc.textContent=d.description}, onclick: () => transform() }, d.transform.name, h('small', {}, turned ? 'Showing' : second ? 'Second model' : 'Power mode')) : h('span', { class: 'plain' }, 'None'));
    ready.textContent = browse ? 'Choose this fighter' : seats.length > 1 && seat < seats.length - 1 ? 'Ready' : last;
    tiles.forEach((t, i) => { const on = i === at; t.classList.toggle('on', on); t.setAttribute('aria-selected', String(on)); });
    const t = tiles[at]; strip.scrollTo({ left: t.offsetLeft - strip.clientWidth / 2 + t.offsetWidth / 2, behavior: shown && !stage.cam.reduced.matches ? 'smooth' : 'auto' });
    paintSeats();
  }
  function paintSeats() {
    heading.querySelector('.sel-turn').textContent = versus ? 'Both fighters are ready' : browse ? '' : seats[seat].label;
    seatsEl.replaceChildren(...(browse ? [] : seats.map((s, i) => {
      const p = picks[i], live = i === seat && !versus, d = p ? p.def : live ? def() : null, im = h('span', { class: 'face small' }); if (d) app.portraits.of(d, true).then((u) => { im.style.backgroundImage = `url("${u}")`; im.classList.add('on'); }).catch(() => {});
      return h('button', { class: 'seat' + (live ? ' live' : '') + (p ? ' set' : ''), type: 'button', disabled: !p || versus ? false : false, onclick: () => { if (i < seat || versus) reopen(i); } }, im, h('span', {}, h('small', {}, s.label), h('b', {}, d ? d.name : 'Choosing next')), h('em', {}, p ? 'Ready' : live ? 'Choosing' : ''));
    })));
  }
  function transform() {
    const a = stage.lead; if (!a||wait||switching||shown!==cur().id) return; turned = !turned; a.f.tr = turned; a.play(turned?'power':'stand'); app.audio.ui(turned ? 'power' : 'move'); a.fv.ch.setFlash(cur().transform.color || '#ffffff', 0.8); paint();
  }
  moves.append(...PREVIEWS.map(([k, l]) => h('button', { class: 'move', type: 'button', onclick: () => { const a = stage.lead; if (!a || a.enter || wait || switching || shown!==cur().id) return;
    for(const button of moves.children)button.classList.toggle('active',button.textContent===l);
    a.play(k);
    if(k==='chain')toast((finishers[cur().id]?.name||'Combo')+' · Punch → Punch → Punch',2000);
    app.audio.ui('move'); if (k !== 'guard' && k !== 'cheer' && k !== 'block') app.audio.whoosh?.(0, 0.6); } }, l)));

  // ---- ready ---------------------------------------------------------------------------------------
  function confirm() {
    if (versus) { finish(); return; }
    if (switching || wait || shown !== cur().id) return; // never accept a fighter who is not on screen
    picks[seat] = { id: cur().id, def: def(), costume, at }; app.audio.ui('ready'); stage.lead?.play('cheer');
    const p = stage.lead?.holder.position; if (p) stage.gust(p.x, p.y, p.z, 20);
    app.remember(seat, picks[seat]);
    if (browse) { finish(); return; }
    if (seat < seats.length - 1) { seat++; const next = seats[seat].pick, i = next ? roster.findIndex((d) => d.id === next.id) : -1; costume = 0; switching=true; paintSeats(); changeTimer=setTimeout(() => { switching=false; if (alive && !versus) { shown = null; go(i >= 0 ? i : (at + 1) % roster.length, 1); } }, 650); return; }
    if (seats.length === 2) face(); else finish();
  }
  // Two fighters face to face before the arena is chosen.
  async function face() {
    versus = true; root.classList.add('versus'); paintSeats(); ready.textContent = last; orbit.actor = null;
    const [a, b] = picks.map((p) => p.def); plate[0].textContent = a.name; plate[1].textContent = b.name; plate[2].textContent = a.style; plate[3].textContent = b.style;
    stage.frameShot('pair', 0.9); ready.focus();
    try { await stage.pair(a, b); app.audio.ui('versus'); } catch (e) { console.error(e); status.textContent = e.message; }
  }
  const plate = [h('b'), h('b'), h('span'), h('span')];
  root.append(h('div', { class: 'duel' }, h('div', {}, plate[0], plate[2]), h('div', {}, plate[1], plate[3])));
  function reopen(i) {
    clearTimeout(changeTimer); switching=false;
    versus = false; root.classList.remove('versus'); seat = i; const p = picks[i]; for (let k = i; k < picks.length; k++) picks[k] = null;
    stage.frameShot('select', 0.8); shown = null; at = p ? p.at : at; costume = p ? p.costume : 0; go(at, i ? 1 : -1); app.audio.ui('back');
  }
  function finish() { cleanup(); done(picks.map((p) => ({ ...p }))); }
  function leave() {
    if(root.classList.contains('inspecting')){toggleView();return}
    if (versus) { reopen(seats.length - 1); return; }
    if (seat > 0) { reopen(seat - 1); return; }
    cleanup(); app.audio.ui('back'); back();
  }
  function cleanup() { alive = false; clearTimeout(near.t); orbit.off(); }

  // ---- turning, zooming, keys --------------------------------------------------------------------------
  const orbit = new Orbit(app, pad, stage);
  const inspect=h('button',{type:'button',class:'inspect','aria-pressed':'false',onclick:toggleView},'Inspect  ·  H');
  root.append(inspect);
  function toggleView(){
    if(versus||switching)return;
    const clean=root.classList.toggle('inspecting');
    inspect.setAttribute('aria-pressed',String(clean));
    inspect.textContent=clean?'Return  ·  H':'Inspect  ·  H';
    orbit.zoom=orbit.want=0;
    stage.frameShot(clean?'inspect':'select',.42);
    if(clean)inspect.focus({preventScroll:true});else inspect.blur();
  }
  strip.addEventListener('wheel', (e) => { e.preventDefault(); const now = performance.now(); if (now - (strip.w || 0) > 90) { strip.w = now; go(at + Math.sign(e.deltaY || e.deltaX), Math.sign(e.deltaY || e.deltaX)); } }, { passive: false });
  app.show(root, {
    cls: 'select', shot: null, back: leave, ownOk: true,
    on: (a) => {
      const f = document.activeElement, side = f && right.contains(f);
      if (a === 'ok') { if(f===inspect||root.classList.contains('inspecting')){toggleView();return true} if ((side && f !== ready)||skills.contains(f)) { f.click(); return true; } confirm(); return true; }
      if (versus) { if (a === 'left' || a === 'right') return true; return false; }
      if ((a === 'left' || a === 'right') && !(side && (costumes.contains(f) || moves.contains(f)))) { go(at + (a === 'right' ? 1 : -1), a === 'right' ? 1 : -1); return true; }
      if (a === 'prev' || a === 'next') { go(at + (a === 'next' ? 5 : -5), a === 'next' ? 1 : -1); return true; }
      if ((a === 'up' || a === 'down') && !side) { (costumes.querySelector('button') || ready).focus(); return true; }
      if (a === 'down' && f === ready) { f.blur(); return true; }
      if (a === 'alt' && cur().transform) { transform(); return true; }
      return false;
    },
    stick: (x, y, dt) => orbit.stick(x, y, dt),
    key: (e) => { if(e.code==='KeyH'){if(!e.repeat)toggleView();return true} const n = 'Digit'.length; if (/^Digit[1-8]$/.test(e.code)) { moves.children[+e.code.slice(n) - 1]?.click(); return true; } return false; },
  });
  app.screenTick = (dt) => orbit.tick(dt);
  stage.fill = 0.4; stage.frameShot('select', 0.9);
  const want = seats[0].pick?.id || app.last?.[0]?.id; at = Math.max(0, roster.findIndex((d) => d.id === want)); costume = seats[0].pick?.costume || 0;
  go(at, 1, { quiet: false });
  app.audio.announce("select");
  app.select = { root, go, confirm, transform, orbit, roster, get at() { return at; }, get shown() { return shown; }, get busy() { return !!wait; }, get versus() { return versus; }, picks, get seat() { return seat; } }; // for tests
  if (issues.size) toast(`${issues.size} saved model${issues.size > 1 ? 's' : ''} could not be loaded. Open Fighter Studio to repair.`, 5000);
}
