// Local input: two keyboard layouts (left and right hand, so two people can share a keyboard)
// and up to four gamepads. Each device produces { x, y, held, pressed } where x/y is the move
// stick in screen space (y = up/forward) and held/pressed are button bit masks.

export const BTN = {
  LIGHT: 1, HEAVY: 2, GRAB: 4, DODGE: 8, BLOCK: 16,
  AB1: 32, AB2: 64, AB3: 128, AB4: 256, ULT: 512, TRANSFORM: 1024, TAUNT: 2048, TARGET: 4096, PAUSE: 8192,
};

const KB = {
  kbA: {
    label: 'Keyboard (left)',
    up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
    LIGHT: ['KeyF'], HEAVY: ['KeyG'], GRAB: ['KeyH'], DODGE: ['Space'], BLOCK: ['ShiftLeft'],
    AB1: ['Digit1'], AB2: ['Digit2'], AB3: ['Digit3'], AB4: ['Digit4'], ULT: ['Digit5'], TRANSFORM: ['Digit6'], TAUNT: ['KeyT'], TARGET: ['KeyQ'], PAUSE: ['Escape'],
  },
  kbB: {
    label: 'Keyboard (right)',
    up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'],
    LIGHT: ['Period', 'Numpad1'], HEAVY: ['Slash', 'Numpad2'], GRAB: ['Semicolon', 'Numpad3'], DODGE: ['Enter', 'Numpad0'], BLOCK: ['ShiftRight', 'NumpadEnter'],
    AB1: ['Digit7', 'Numpad4'], AB2: ['Digit8', 'Numpad5'], AB3: ['Digit9', 'Numpad6'], AB4: ['Digit0', 'Numpad7'], ULT: ['Minus', 'Numpad8'], TRANSFORM: ['Equal', 'Numpad9'], TAUNT: ['Quote'], TARGET: ['Backslash', 'NumpadAdd'], PAUSE: ['Backspace'],
  },
};

export const CONTROL_HELP = {
  kbA: 'Move W A S D · Light F · Heavy G · Grab H · Dodge Space · Block hold Left Shift · Abilities 1 2 3 4 · Ultimate 5 · Transform 6 · Taunt T · Switch target Q',
  kbB: 'Move arrows · Light . · Heavy / · Grab ; · Dodge Enter · Block hold Right Shift · Abilities 7 8 9 0 · Ultimate - · Transform = · Taunt \' · Switch target \\',
  pad: 'Move left stick · Light X · Heavy Y · Grab B · Dodge A · Block hold RB · Abilities LB + X/Y/B/A · Ultimate RT · Transform LT · Taunt Back · Switch target right stick click',
};

export class InputManager {
  constructor() {
    this.down = new Set(); this.edge = new Set(); this.enabled = false; this.prevPad = [];
    this.onKey = (e) => {
      if (e.repeat) return;
      if (e.type === 'keydown') { this.down.add(e.code); this.edge.add(e.code); } else this.down.delete(e.code);
      if (this.enabled && this.isGameKey(e.code) && !(e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) e.preventDefault();
    };
    this.onBlur = () => this.down.clear();
    addEventListener('keydown', this.onKey); addEventListener('keyup', this.onKey); addEventListener('blur', this.onBlur);
    this.allKeys = new Set(Object.values(KB).flatMap((m) => Object.entries(m).filter(([k]) => k !== 'label').flatMap(([, v]) => v)));
  }
  isGameKey(code) { return this.allKeys.has(code); }

  devices() {
    const out = [{ id: 'kbA', label: KB.kbA.label }, { id: 'kbB', label: KB.kbB.label }];
    const pads = navigator.getGamepads ? [...navigator.getGamepads()] : [];
    for (let i = 0; i < 4; i++) out.push({ id: 'pad' + i, label: `Gamepad ${i + 1}` + (pads[i] ? '' : ' (press a button to connect)'), connected: !!pads[i] });
    return out;
  }

  // Read every device once per rendered frame; presses are latched until then.
  poll() {
    const res = {};
    for (const id of ['kbA', 'kbB']) {
      const m = KB[id];
      const has = (keys) => keys.some((k) => this.down.has(k)), hit = (keys) => keys.some((k) => this.edge.has(k));
      let x = (has(m.right) ? 1 : 0) - (has(m.left) ? 1 : 0), y = (has(m.up) ? 1 : 0) - (has(m.down) ? 1 : 0);
      let held = 0, pressed = 0;
      for (const [name, bit] of Object.entries(BTN)) { if (!m[name]) continue; if (has(m[name])) held |= bit; if (hit(m[name])) pressed |= bit; }
      res[id] = { x, y, held, pressed };
    }
    this.edge.clear();
    const pads = navigator.getGamepads ? [...navigator.getGamepads()] : [];
    for (let i = 0; i < 4; i++) {
      const p = pads[i];
      if (!p) { res['pad' + i] = { x: 0, y: 0, held: 0, pressed: 0 }; continue; }
      const b = (k) => !!(p.buttons[k] && (p.buttons[k].pressed || p.buttons[k].value > 0.5));
      let x = p.axes[0] || 0, y = -(p.axes[1] || 0);
      if (Math.hypot(x, y) < 0.22) { x = 0; y = 0; }
      if (b(14)) x = -1; if (b(15)) x = 1; if (b(12)) y = 1; if (b(13)) y = -1;
      const lb = b(4);
      let held = 0;
      if (lb) { if (b(2)) held |= BTN.AB1; if (b(3)) held |= BTN.AB2; if (b(1)) held |= BTN.AB3; if (b(0)) held |= BTN.AB4; }
      else { if (b(2)) held |= BTN.LIGHT; if (b(3)) held |= BTN.HEAVY; if (b(1)) held |= BTN.GRAB; if (b(0)) held |= BTN.DODGE; }
      if (b(5)) held |= BTN.BLOCK; if (b(7)) held |= BTN.ULT; if (b(6)) held |= BTN.TRANSFORM; if (b(8)) held |= BTN.TAUNT; if (b(11)) held |= BTN.TARGET; if (b(9)) held |= BTN.PAUSE;
      const prev = this.prevPad[i] || 0;
      res['pad' + i] = { x, y, held, pressed: held & ~prev };
      this.prevPad[i] = held;
    }
    return res;
  }

  anyPause(state) { return Object.values(state).some((s) => s.pressed & BTN.PAUSE); }
  dispose() { removeEventListener('keydown', this.onKey); removeEventListener('keyup', this.onKey); removeEventListener('blur', this.onBlur); }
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
