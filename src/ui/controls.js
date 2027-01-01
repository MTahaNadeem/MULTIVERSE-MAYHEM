// Change keys: every move can go on any key. Used as a page in Settings and Local multiplayer, and
// as a sheet over a paused fight.
import { h } from './dom.js';
import { ACTIONS, DEFAULT_KB, NO_NUMPAD, KEYNAME, RESERVED } from '../input/input.js';

const TABS = ['kbA', 'kbS', 'kbB'], NAME = {}; for (const [, l] of ACTIONS) for (const [a, n] of l) NAME[a] = n;
const HOW = 'Choose a move, then press the key you want for it.';

function editor(app, tab) {
  const input = app.input, body = h('div', { class: 'binds' }), say = h('p', { class: 'bind-say', role: 'status' }, HOW);
  let stop = null; // ends the wait for a key
  const tell = (t, bad) => { say.textContent = t; say.classList.toggle('bad', !!bad); };
  const keysOf = (id) => Object.entries(input.bindings[id]).filter(([k]) => NAME[k]);

  // A key can only do one thing. Within a player's own keys the two moves change places, so
  // nothing is ever left without a key. The other player's keys are left alone.
  function put(action, code) {
    const mine = input.bindings[tab], old = mine[action][0]; if (old === code) return tell(`${NAME[action]} is already on ${KEYNAME(code)}.`);
    const other = tab === 'kbS' ? 'kbB' : tab === 'kbB' ? 'kbS' : null, taken = other && keysOf(other).find(([, v]) => v.includes(code));
    if (taken) { app.audio.ui('back'); return tell(`${KEYNAME(code)} is ${other === 'kbS' ? 'player 1' : 'player 2'}’s ${NAME[taken[0]]}. Choose another key.`, true); }
    const next = { ...mine, [action]: [code] }, had = keysOf(tab).find(([k, v]) => k !== action && v.includes(code));
    if (had) next[had[0]] = [old];
    save(next, had ? `${NAME[action]} is now ${KEYNAME(code)}. ${NAME[had[0]]} moved to ${KEYNAME(old)}.` : `${NAME[action]} is now ${KEYNAME(code)}.`);
  }
  function save(layout, text) {
    const kept = input.setBindings({ ...input.bindings, [tab]: layout }); app.keysChanged(); app.audio.ui('ok');
    tell(kept ? text : text + ' This browser would not save it, so it lasts until you close the game.', !kept);
  }
  function listen(action, row) {
    stop?.(); const cap = row.querySelector('kbd'), t0 = performance.now(); row.classList.add('wait'); cap.textContent = 'Press a key';
    tell(`Press the key for ${NAME[action]}. Esc cancels. For a mouse button, click it on this row.`);
    const eat = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
    const done = (code) => { stop(); if (code) put(action, code); else tell(HOW); draw(action); };
    const key = (e) => {
      if (!row.isConnected) return stop(); eat(e); if (e.repeat) return;
      if (e.code === 'Escape') return done();
      if (RESERVED(e.code)) return tell(`${e.key === 'Unidentified' ? 'That key' : e.key} belongs to the browser or Windows. Choose another key.`, true);
      addEventListener('keyup', eat, { capture: true, once: true }); done(e.code);
    };
    const mouse = (e) => {
      if (!row.isConnected) return stop();
      if (!row.contains(e.target)) { stop(); tell(HOW); draw(); return; } // clicked somewhere else: never mind
      eat(e); if (performance.now() - t0 < 350) return; // the second half of a double click
      const no = (x) => { eat(x); }; for (const n of ['click', 'auxclick', 'contextmenu']) addEventListener(n, no, true);
      setTimeout(() => { for (const n of ['click', 'auxclick', 'contextmenu']) removeEventListener(n, no, true); }, 400);
      done('Mouse' + e.button);
    };
    addEventListener('keydown', key, true); addEventListener('mousedown', mouse, true);
    stop = () => { stop = null; removeEventListener('keydown', key, true); removeEventListener('mousedown', mouse, true); };
  }
  function draw(focus) {
    const m = input.bindings[tab], std = DEFAULT_KB[tab];
    for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
    // two even columns: moving and other keys, then fighting and abilities
    body.replaceChildren(...[[0, 3], [1, 2]].map((col) => h('div', {}, col.map((i) => ACTIONS[i]).map(([title, list]) => h('section', {}, h('h3', {}, title), list.map(([a, label, note]) => {
      const row = h('button', { class: 'bind' + (m[a][0] === std[a][0] ? '' : ' own'), type: 'button', 'data-act': a, onclick: () => listen(a, row) }, h('span', {}, label, note ? h('small', {}, note) : null), h('kbd', {}, m[a].map(KEYNAME).join(' or '))); return row;
    }))))));
    alt.hidden = !NO_NUMPAD[tab];
    if (focus) body.querySelector(`[data-act="${focus}"]`)?.focus({ preventScroll: true });
  }
  const tabs = h('div', { class: 'row', role: 'group', 'aria-label': 'Whose keys' }, TABS.map((id) => h('button', { class: 'chip', type: 'button', 'data-tab': id, onclick: () => { stop?.(); tab = id; tell(HOW); draw(); } }, DEFAULT_KB[id].label)));
  const alt = h('button', { class: 'btn', type: 'button', onclick: () => { stop?.(); save({ ...NO_NUMPAD[tab] }, 'Now without the number pad.'); draw(); } }, 'I have no number pad');
  const reset = h('button', { class: 'btn', type: 'button', onclick: () => { stop?.(); save({ ...DEFAULT_KB[tab] }, 'Back to the standard keys.'); draw(); } }, 'Reset these keys');
  draw();
  const guide=h('details',{class:'panel'},h('summary',{},'Advanced combat · 10 moves'),
    ...[
      ['Air dive','Jump, tap Punch for an air kick and press Heavy during the kick.'],
      ['Wall combo','Land a melee follow-up within 0.85 seconds of a wall impact.'],
      ['Throw','Grab up close. Hold a direction to throw or stand still to slam.'],
      ['Combo breaker','Hold Block and tap Dodge after two hits while stunned. Costs 40 energy.'],
      ['Perfect block','Block in the last 0.12 seconds before a frontal melee strike or ordinary projectile.'],
      ['Beam struggle','Tap Punch during a clash. Each pulse costs 3 energy.'],
      ['Recovery','While down, tap Dodge to roll or Heavy to sweep.'],
      ['Ultimate clash','Start opposing ultimates within 10 metres before either fires. Two beams enter a struggle.'],
      ['Desperate mode','Below 15% health, gain 20 energy and 15% extra power for six seconds, once per round.'],
      ['Team strike','After an ally lands a melee hit, hit the same opponent with a heavy strike within 0.8 seconds.']
    ].map(([name,how])=>h('p',{class:'sub'},h('b',{},name+' · '),how)));
  return h('div', { class: 'keys-edit' }, tabs, guide, say, body, h('div', { class: 'row' }, reset, alt));
}

export function controlsScreen(app, back, tab = 'kbA') {
  app.startAttract(); app.view.stage.frameShot('settings', 1.1);
  app.show(h('div', { class: 'screen' }, h('div', { class: 'top' }, h('button', { class: 'back', 'aria-label': 'Back', onclick: back }, '‹'), h('h2', {}, 'Change keys')), editor(app, tab)), { back, shot: null });
}

export function controlsOverlay(app, tab, onClose) {
  const close = () => { ov.remove(); app.audio.ui('back'); onClose?.(); };
  const ov = h('div', { class: 'overlay keys live' }, h('div', { class: 'panel' }, h('h3', { class: 'big' }, 'Change keys'), editor(app, tab), h('button', { class: 'go', type: 'button', 'data-back': '', onclick: close }, 'Done')));
  app.ui.append(ov); ov.querySelector('.bind').focus({ preventScroll: true });
}
