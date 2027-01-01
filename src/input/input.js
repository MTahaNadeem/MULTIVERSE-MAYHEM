// Local input. "kbA" is the first person on the keyboard, "kbB" a second person sharing it, plus up
// to four gamepads (Xbox layout). Nothing is on the mouse unless a player puts it there.
// Each device produces { x, y, held, pressed, lx, ly } where x/y is the move stick in screen
// space (y = up/forward), held/pressed are button bit masks and lx/ly is camera look input.
// Key bindings can be changed; changes are saved in this browser.

export const BTN = {
  LIGHT: 1, HEAVY: 2, GRAB: 4, DODGE: 8, BLOCK: 16,
  AB1: 32, AB2: 64, AB3: 128, AB4: 256, ULT: 512, TRANSFORM: 1024, TAUNT: 2048, TARGET: 4096, PAUSE: 8192,
  JUMP: 16384, DASH: 32768, LOCK: 65536,
};

// The actions a player can put on any key, in the groups the "Change keys" screen shows.
export const ACTIONS = [
  ['Moving', [['up', 'Forward'], ['down', 'Back'], ['left', 'Left'], ['right', 'Right'], ['JUMP', 'Jump', 'twice for a double jump'], ['DASH', 'Dash', 'hold to sprint'], ['DODGE', 'Dodge']]],
  ['Fighting', [['LIGHT', 'Punch','tap to push a beam clash'], ['HEAVY', 'Heavy attack','after air kick or while down'], ['BLOCK', 'Block', 'hold + Dodge to break a combo'], ['GRAB', 'Grab','aim to throw, neutral to slam']]],
  ['Abilities', [['AB1', 'Ability 1'], ['AB2', 'Ability 2'], ['AB3', 'Ability 3'], ['AB4', 'Ability 4'], ['ULT', 'Ultimate'], ['TRANSFORM', 'Transform']]],
  ['Other', [['TARGET', 'Next opponent'], ['LOCK', 'Lock camera on opponent'], ['TAUNT', 'Taunt']]],
];
// Three keyboard layouts. One player has the whole keyboard (kbA). When two share it, player 1
// changes to the left-hand keys (kbS) and player 2 has the arrows and the number pad (kbB).
// Ctrl and Alt are never used, because Ctrl+W would close the game. Neither is Shift with the
// number pad: Windows lets go of Shift whenever a number-pad key is pressed.
// Mouse buttons are written as Mouse0 (left), Mouse1 (middle), Mouse2 (right), Mouse3/Mouse4 (side).
export const DEFAULT_KB = {
  kbA: {
    label: 'Playing alone',
    up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], JUMP: ['Space'], DASH: ['Numpad0'],
    LIGHT: ['Numpad4'], HEAVY: ['Numpad5'], BLOCK: ['Numpad6'], DODGE: ['Numpad1'], GRAB: ['Numpad2'], TRANSFORM: ['Numpad3'],
    AB1: ['Numpad7'], AB2: ['Numpad8'], AB3: ['Numpad9'], AB4: ['NumpadAdd'], ULT: ['NumpadEnter'],
    TAUNT: ['NumpadDecimal'], TARGET: ['NumpadMultiply'], LOCK: ['NumpadDivide'], PAUSE: ['Escape'],
  },
  kbS: {
    label: 'Sharing: player 1',
    up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], JUMP: ['Space'], DASH: ['KeyB'],
    LIGHT: ['KeyF'], HEAVY: ['KeyG'], BLOCK: ['KeyH'], GRAB: ['KeyR'], DODGE: ['KeyT'], TRANSFORM: ['KeyY'],
    AB1: ['Digit1'], AB2: ['Digit2'], AB3: ['Digit3'], AB4: ['Digit4'], ULT: ['KeyN'],
    TAUNT: ['Digit5'], TARGET: ['Tab'], LOCK: ['Digit6'], PAUSE: ['Escape'],
  },
  kbB: {
    label: 'Sharing: player 2',
    up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], JUMP: ['Numpad0'], DASH: ['NumpadDecimal'],
    LIGHT: ['Numpad4'], HEAVY: ['Numpad5'], BLOCK: ['Numpad6'], DODGE: ['Numpad1'], GRAB: ['Numpad2'], TRANSFORM: ['Numpad3'],
    AB1: ['Numpad7'], AB2: ['Numpad8'], AB3: ['Numpad9'], AB4: ['NumpadAdd'], ULT: ['NumpadEnter'],
    TAUNT: ['NumpadSubtract'], TARGET: ['NumpadMultiply'], LOCK: ['NumpadDivide'],
  },
};
// The same idea for keyboards without a number pad.
export const NO_NUMPAD = {
  kbA: {
    ...DEFAULT_KB.kbA, LIGHT: ['KeyJ'], HEAVY: ['KeyK'], BLOCK: ['KeyL'], DODGE: ['KeyN'], GRAB: ['Semicolon'], TRANSFORM: ['KeyM'], DASH: ['KeyH'],
    AB1: ['KeyU'], AB2: ['KeyI'], AB3: ['KeyO'], AB4: ['KeyP'], ULT: ['Enter'], TAUNT: ['BracketLeft'], TARGET: ['Tab'], LOCK: ['KeyY'],
  },
  kbB: {
    ...DEFAULT_KB.kbB, LIGHT: ['Period'], HEAVY: ['Slash'], BLOCK: ['Quote'], DODGE: ['Comma'], GRAB: ['Semicolon'], TRANSFORM: ['Equal'], JUMP: ['Enter'], DASH: ['ShiftRight'],
    AB1: ['Digit7'], AB2: ['Digit8'], AB3: ['Digit9'], AB4: ['Digit0'], ULT: ['Minus'], TAUNT: ['BracketLeft'], TARGET: ['Backslash'], LOCK: ['BracketRight'],
  },
};
const BIND_KEY = 'mm-bindings-v3';
export function loadBindings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(BIND_KEY) || '{}') || {}; } catch { saved = {}; }
  const out = {};
  for (const [id, m] of Object.entries(DEFAULT_KB)) {
    out[id] = { ...m };
    for (const [k, v] of Object.entries(saved[id] || {})) if (k !== 'label' && k !== 'PAUSE' && Array.isArray(m[k]) && Array.isArray(v) && v.length && v.every((c) => typeof c === 'string')) out[id][k] = v;
  }
  return out;
}
export function saveBindings(b) {
  const diff = {};
  for (const [id, m] of Object.entries(b)) for (const [k, v] of Object.entries(m)) if (k !== 'label' && JSON.stringify(v) !== JSON.stringify(DEFAULT_KB[id][k])) (diff[id] || (diff[id] = {}))[k] = v;
  try { localStorage.setItem(BIND_KEY, JSON.stringify(diff)); return true; } catch { return false; }
}
const NAMES = {
  Escape: 'Esc', CapsLock: 'Caps Lock', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Minus: '-', Equal: '=', Period: '.', Comma: ',', Slash: '/', Backslash: '\\', IntlBackslash: '\\', Semicolon: ';', Quote: "'", Backquote: '`', BracketLeft: '[', BracketRight: ']',
  NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num .', NumpadEnter: 'Num Enter',
  Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5',
};
export const KEYNAME = (c = '') => NAMES[c] || c.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
// The same name, short enough for the round dials in a fight.
export const KEYCAP = (c) => KEYNAME(c).replace(/^Num |^(Left|Right) (?=Shift)| Lock$| click$/g, '').replace('Enter', 'Ent').replace('Backspace', 'Bksp').replace('Middle', 'Mid');
// Keys that belong to the browser or to Windows and can't be used safely in a fight.
export const RESERVED = (code) => !code || /^(Control|Alt|Meta|OS|F\d+$|ContextMenu|NumLock|ScrollLock|PrintScreen|Pause$|Escape|Audio|Media|Browser|Launch|Unidentified)/.test(code);
const PAD_HELP = 'Move left stick · Camera right stick · Punch X · Heavy attack Y · Jump A · Dodge B · Block hold RB · Dash RT (hold to sprint) · Grab LT · Abilities LB + X/Y/B/A · Ultimate LB + RT · Transform LB + LT · Next opponent R3 · Lock camera L3 · Taunt View · Pause Menu';

export class InputManager {
  constructor() {
    this.down = new Set(); this.edge = new Set(); this.enabled = false; this.prevPad = [];
    this.bindings = loadBindings();
    this.mouseDX = 0; this.mouseDY = 0; this.wheel = 0; this.captureEl = null; this.shared = false;
    this.onKey = (e) => {
      const typing = e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
      if (e.type === 'keydown') { if (!e.repeat) { this.down.add(e.code); this.edge.add(e.code); } } else this.down.delete(e.code);
      // stop Ctrl+S, Ctrl+D and the like doing browser things during a match
      if (this.enabled && !typing && !document.querySelector('#ui .overlay') && (this.isGameKey(e.code) || e.ctrlKey)) e.preventDefault();
    };
    this.onMouse = (e) => {
      if (!this.enabled || !this.captureEl) return;
      const code = 'Mouse' + e.button;
      if (e.type === 'mousedown') {
        if (e.target !== this.captureEl && !this.locked()) return;
        this.down.add(code); this.edge.add(code);
        if (this.look && !this.locked() && e.button === 0) { try { const r = this.captureEl.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch { /* not allowed here */ } }
      } else this.down.delete(code);
      if (this.allKeys.has(code)) e.preventDefault();
    };
    this.onMove = (e) => { if (this.enabled && this.locked()) { this.mouseDX += e.movementX || 0; this.mouseDY += e.movementY || 0; } };
    this.onWheel = (e) => { if (this.enabled && this.captureEl && (e.target === this.captureEl || this.locked())) { this.wheel += Math.sign(e.deltaY); e.preventDefault(); } };
    this.onCtx = (e) => { if (this.enabled && this.captureEl && (e.target === this.captureEl || this.locked())) e.preventDefault(); };
    this.onBlur = () => this.down.clear();
    addEventListener('keydown', this.onKey); addEventListener('keyup', this.onKey); addEventListener('blur', this.onBlur);
    addEventListener('mousedown', this.onMouse); addEventListener('mouseup', this.onMouse); addEventListener('mousemove', this.onMove);
    addEventListener('wheel', this.onWheel, { passive: false }); addEventListener('contextmenu', this.onCtx);
    this.refreshKeys();
  }
  refreshKeys() { this.allKeys = new Set(Object.values(this.bindings).flatMap((m) => Object.entries(m).filter(([k]) => k !== 'label').flatMap(([, v]) => v))); }
  setBindings(b) { this.bindings = b; this.refreshKeys(); this.down.clear(); this.edge.clear(); return saveBindings(b); }
  // The keys a device uses: player 1 changes to the left-hand layout while the keyboard is shared.
  layout(dev, shared = this.shared) { return this.bindings[dev === 'kbA' && shared ? 'kbS' : dev]; }
  // One line that lists every control of a device, with the keys really in use.
  help(dev, shared = this.shared) {
    if (String(dev).startsWith('pad')) return PAD_HELP;
    const m = this.layout(dev, shared); if (!m) return ''; const n = (k) => m[k].map(KEYNAME).join(' or ');
    return 'Move ' + ['up', 'left', 'down', 'right'].map(n).join(' ') + ' · ' + ACTIONS.flatMap(([, l]) => l).slice(4).map(([k, l]) => l + ' ' + n(k)).join(' · ') + (dev === 'kbA' ? ' · Pause Esc' : '');
  }
  isGameKey(code) { return this.allKeys.has(code); }
  locked() { return !!this.captureEl && document.pointerLockElement === this.captureEl; }
  // The element mouse-look captures (the game canvas) while a match is on.
  // look = false takes the buttons only, for two people on one screen.
  setCapture(el, look = true) { this.captureEl = el; this.look = look; if (!el && document.pointerLockElement) document.exitPointerLock(); }

  devices() {
    const out = [{ id: 'kbA', label: this.bindings.kbA.label }, { id: 'kbB', label: this.bindings.kbB.label }];
    const pads = navigator.getGamepads ? [...navigator.getGamepads()] : [];
    for (let i = 0; i < 4; i++) out.push({ id: 'pad' + i, label: `Gamepad ${i + 1}` + (pads[i] ? '' : ' (press a button to connect)'), connected: !!pads[i] });
    return out;
  }

  // Read every device once per rendered frame; presses are latched until then.
  poll() {
    const res = {};
    for (const id of ['kbA', 'kbB']) {
      const m = this.layout(id);
      const has = (keys) => keys && keys.some((k) => this.down.has(k)), hit = (keys) => keys && keys.some((k) => this.edge.has(k));
      const x = (has(m.right) ? 1 : 0) - (has(m.left) ? 1 : 0), y = (has(m.up) ? 1 : 0) - (has(m.down) ? 1 : 0);
      let held = 0, pressed = 0;
      for (const [name, bit] of Object.entries(BTN)) { if (!m[name]) continue; if (has(m[name])) held |= bit; if (hit(m[name])) pressed |= bit; }
      res[id] = { x, y, held, pressed, lx: 0, ly: 0, zoom: 0 };
    }
    // turning the camera with the mouse belongs to player 1
    res.kbA.lx = this.mouseDX; res.kbA.ly = this.mouseDY; res.kbA.zoom = this.wheel; res.kbA.mouse = true;
    this.mouseDX = this.mouseDY = this.wheel = 0;
    this.edge.clear();
    const pads = navigator.getGamepads ? [...navigator.getGamepads()] : [];
    for (let i = 0; i < 4; i++) {
      const p = pads[i];
      if (!p) { res['pad' + i] = { x: 0, y: 0, held: 0, pressed: 0, lx: 0, ly: 0, zoom: 0 }; continue; }
      const b = (k) => !!(p.buttons[k] && (p.buttons[k].pressed || p.buttons[k].value > 0.5));
      let x = p.axes[0] || 0, y = -(p.axes[1] || 0);
      if (Math.hypot(x, y) < 0.22) { x = 0; y = 0; }
      if (b(14)) x = -1; if (b(15)) x = 1; if (b(12)) y = 1; if (b(13)) y = -1;
      let lx = p.axes[2] || 0, ly = p.axes[3] || 0;
      if (Math.hypot(lx, ly) < 0.18) { lx = 0; ly = 0; }
      const lb = b(4);
      let held = 0;
      if (lb) {
        if (b(2)) held |= BTN.AB1; if (b(3)) held |= BTN.AB2; if (b(1)) held |= BTN.AB3; if (b(0)) held |= BTN.AB4;
        if (b(7)) held |= BTN.ULT; if (b(6)) held |= BTN.TRANSFORM;
      } else {
        if (b(2)) held |= BTN.LIGHT; if (b(3)) held |= BTN.HEAVY; if (b(1)) held |= BTN.DODGE; if (b(0)) held |= BTN.JUMP;
        if (b(7)) held |= BTN.DASH; if (b(6)) held |= BTN.GRAB;
      }
      if (b(5)) held |= BTN.BLOCK; if (b(8)) held |= BTN.TAUNT; if (b(11)) held |= BTN.TARGET; if (b(10)) held |= BTN.LOCK; if (b(9)) held |= BTN.PAUSE;
      const prev = this.prevPad[i] || 0;
      res['pad' + i] = { x, y, held, pressed: held & ~prev, lx, ly, zoom: 0 };
      this.prevPad[i] = held;
    }
    return res;
  }

  anyPause(state) { return Object.values(state).some((s) => s.pressed & BTN.PAUSE); }
  dispose() {
    removeEventListener('keydown', this.onKey); removeEventListener('keyup', this.onKey); removeEventListener('blur', this.onBlur);
    removeEventListener('mousedown', this.onMouse); removeEventListener('mouseup', this.onMouse); removeEventListener('mousemove', this.onMove);
    removeEventListener('wheel', this.onWheel); removeEventListener('contextmenu', this.onCtx);
  }
}

// Turn a screen-space stick into a world-space move vector using the camera's ground heading.
export function toWorld(x, y, cam, look) {
  const a = Math.atan2(cam.x - look.x, cam.z - look.z);
  const fx = -Math.sin(a), fz = -Math.cos(a), rx = Math.cos(a), rz = -Math.sin(a);
  let mx = rx * x + fx * y, mz = rz * x + fz * y;
  const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
  const q = (v) => Math.round(v * 32) / 32; // quantised so replays reproduce exactly
  return { mx: q(mx), mz: q(mz) };
}
