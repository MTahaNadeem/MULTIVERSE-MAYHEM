// Local input. "kbA" is keyboard + mouse (the main layout, with mouse-look); "kbB" is the
// arrow-key layout so a second person can share the keyboard; up to four gamepads (Xbox layout).
// Each device produces { x, y, held, pressed, lx, ly } where x/y is the move stick in screen
// space (y = up/forward), held/pressed are button bit masks and lx/ly is camera look input.
// Key bindings can be changed; changes are saved in this browser.

export const BTN = {
  LIGHT: 1, HEAVY: 2, GRAB: 4, DODGE: 8, BLOCK: 16,
  AB1: 32, AB2: 64, AB3: 128, AB4: 256, ULT: 512, TRANSFORM: 1024, TAUNT: 2048, TARGET: 4096, PAUSE: 8192,
  JUMP: 16384, DASH: 32768, LOCK: 65536,
};

// Mouse buttons are written as Mouse0 (left), Mouse1 (middle), Mouse2 (right), Mouse3/Mouse4 (side).
export const DEFAULT_KB = {
  kbA: {
    label: 'Keyboard + mouse',
    up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
    LIGHT: ['Mouse0', 'KeyJ'], HEAVY: ['Mouse2', 'KeyK'], GRAB: ['KeyR'], DODGE: ['ControlLeft', 'Mouse3', 'KeyL'], BLOCK: ['KeyF'],
    JUMP: ['Space'], DASH: ['ShiftLeft'],
    AB1: ['KeyQ'], AB2: ['KeyE'], AB3: ['KeyC'], AB4: ['KeyV'], ULT: ['KeyX'], TRANSFORM: ['KeyT'], TAUNT: ['KeyG'], TARGET: ['Tab'], LOCK: ['Mouse1', 'KeyZ'], PAUSE: ['Escape'],
  },
  kbB: {
    label: 'Keyboard (arrows)',
    up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'],
    LIGHT: ['Period', 'Numpad1'], HEAVY: ['Slash', 'Numpad2'], GRAB: ['Semicolon', 'Numpad3'], DODGE: ['Numpad0'], BLOCK: ['ShiftRight', 'NumpadEnter'],
    JUMP: ['Enter'], DASH: ['ControlRight', 'NumpadDecimal'],
    AB1: ['Digit7', 'Numpad4'], AB2: ['Digit8', 'Numpad5'], AB3: ['Digit9', 'Numpad6'], AB4: ['Digit0', 'Numpad7'], ULT: ['Minus', 'Numpad8'], TRANSFORM: ['Equal', 'Numpad9'], TAUNT: ['Quote'], TARGET: ['Backslash', 'NumpadAdd'], PAUSE: ['Backspace'],
  },
};
const BIND_KEY = 'mm-bindings-v2';
export function loadBindings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(BIND_KEY) || '{}'); } catch { saved = {}; }
  const out = {};
  for (const [id, m] of Object.entries(DEFAULT_KB)) out[id] = { ...m, ...(saved[id] || {}) };
  return out;
}
export function saveBindings(b) {
  const diff = {};
  for (const [id, m] of Object.entries(b)) for (const [k, v] of Object.entries(m)) if (k !== 'label' && JSON.stringify(v) !== JSON.stringify(DEFAULT_KB[id][k])) (diff[id] || (diff[id] = {}))[k] = v;
  localStorage.setItem(BIND_KEY, JSON.stringify(diff));
}
export const KEYNAME = (c) => c.replace(/^Key/, '').replace(/^Digit/, '').replace('Mouse0', 'LMB').replace('Mouse2', 'RMB').replace('Mouse1', 'MMB').replace(/Mouse([34])/, 'Mouse $1').replace('ControlLeft', 'Ctrl').replace('ShiftLeft', 'Shift').replace('Escape', 'Esc').replace('Minus', '-').replace('Equal', '=').replace('Period', '.').replace('Backslash', '\\').replace('Slash', '/').replace('Semicolon', ';').replace('Quote', "'").replace(/^Numpad/, 'Num ');

export const CONTROL_HELP = {
  kbA: 'Move WASD · Camera mouse (click the game to capture it) · Light LMB · Heavy RMB · Jump Space (twice to double-jump) · Dash Shift (hold to sprint) · Dodge Ctrl · Block hold F · Grab R · Specials Q E C V · Ultimate X · Transform T · Target Tab · Lock-on MMB / Z · Pause Esc',
  kbB: 'Move arrows · Light . · Heavy / · Grab ; · Jump Enter · Dash Right Ctrl · Dodge Num 0 · Block hold Right Shift · Abilities 7 8 9 0 · Ultimate - · Transform = · Taunt \' · Target \\',
  pad: 'Move left stick · Camera right stick · Light X · Heavy Y · Jump A · Dodge B · Block hold RB · Dash RT (hold to sprint) · Grab LT · Specials LB + X/Y/B/A · Ultimate LB + RT · Transform LB + LT · Target R3 · Lock-on L3 · Taunt View · Pause Menu',
};

export class InputManager {
  constructor() {
    this.down = new Set(); this.edge = new Set(); this.enabled = false; this.prevPad = [];
    this.bindings = loadBindings();
    this.mouseDX = 0; this.mouseDY = 0; this.wheel = 0; this.captureEl = null;
    this.onKey = (e) => {
      const typing = e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
      if (e.type === 'keydown') { if (!e.repeat) { this.down.add(e.code); this.edge.add(e.code); } } else this.down.delete(e.code);
      // Ctrl is the dodge key, so stop Ctrl+S/D/A/R etc. doing browser things during a match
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
  setBindings(b) { this.bindings = b; saveBindings(b); this.refreshKeys(); }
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
      const m = this.bindings[id];
      const has = (keys) => keys && keys.some((k) => this.down.has(k)), hit = (keys) => keys && keys.some((k) => this.edge.has(k));
      const x = (has(m.right) ? 1 : 0) - (has(m.left) ? 1 : 0), y = (has(m.up) ? 1 : 0) - (has(m.down) ? 1 : 0);
      let held = 0, pressed = 0;
      for (const [name, bit] of Object.entries(BTN)) { if (!m[name]) continue; if (has(m[name])) held |= bit; if (hit(m[name])) pressed |= bit; }
      res[id] = { x, y, held, pressed, lx: 0, ly: 0, zoom: 0 };
    }
    // mouse-look belongs to the keyboard + mouse layout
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
