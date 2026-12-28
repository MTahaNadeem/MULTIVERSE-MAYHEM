// One way to move round every screen: arrow keys, WASD-free, gamepad or pointer. Whatever has the
// focus is the selection, so a mouse and a controller never disagree.
const PAD = { 12: 'up', 13: 'down', 14: 'left', 15: 'right', 0: 'ok', 1: 'back', 2: 'alt', 3: 'alt2', 4: 'prev', 5: 'next', 9: 'start' };
const KEY = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'ok', NumpadEnter: 'ok', Space: 'ok', Escape: 'back', Backspace: 'back', PageUp: 'prev', PageDown: 'next' };
const FOCUS = 'button:not(:disabled), a[href], input:not([type=hidden]):not(:disabled), select:not(:disabled), textarea, [tabindex="0"]';

export class Nav {
  constructor(app) {
    this.app = app; this.screen = {}; this.held = new Map(); this.any = null; this.padOn = false;
    addEventListener('keydown', (e) => this.key(e));
    addEventListener('pointermove', () => document.body.classList.remove('keys'), { passive: true });
  }
  // screen: { root, back(), on(action, e) -> true when handled }
  set(screen) { this.screen = screen || {}; }
  get root() { const o = [...document.querySelectorAll('#ui .overlay')].pop(); return o || this.screen.root || document.getElementById('ui'); }
  get live() { const m = this.app.mode; return (m !== 'live' && m !== 'reel') || !!document.querySelector('#ui .overlay'); }

  key(e) {
    if (this.any && !e.repeat && !/^(F\d+|Alt|Meta|Control|Shift)/.test(e.key)) { const f = this.any; this.any = null; e.preventDefault(); f(); return; }
    if (!this.live || e.ctrlKey || e.metaKey || e.altKey) return;
    const a = KEY[e.code], t = e.target, tag = t?.tagName, type = t?.type;
    const typing = tag === 'TEXTAREA' || (tag === 'INPUT' && !/checkbox|radio|range|button|file/.test(type));
    if (this.screen.key?.(e)) { e.preventDefault(); return; }
    if (!a) return;
    if (typing && !(a === 'up' || a === 'down') && e.code !== 'Escape') return;
    if ((tag === 'SELECT' || type === 'range' || tag === 'CANVAS') && a !== 'back') { if (!(type === 'range' && (a === 'up' || a === 'down'))) return; }
    if (e.code === 'Backspace' && typing) return;
    if (a === 'ok' && (tag === 'BUTTON' || tag === 'A' || type === 'checkbox') && !this.screen.ownOk) { if (e.repeat) e.preventDefault(); document.body.classList.add('keys'); return; } // the browser presses it
    if (this.do(a, e)) e.preventDefault();
  }
  do(a, e) {
    document.body.classList.add('keys');
    const over = [...document.querySelectorAll('#ui .overlay')].pop(); // the one on top
    if (!over && this.screen.on?.(a, e)) return true;
    if (a === 'back') { const x = over ? over.querySelector('[data-back]') : null; if (x) { x.click(); return true; } if (!over && this.screen.back) { this.app.audio.ui('back'); this.screen.back(); return true; } return false; }
    if (a === 'ok') { const f = document.activeElement; if (f && this.root.contains(f)) { f.click(); return true; } return false; }
    if (a === 'up' || a === 'down' || a === 'left' || a === 'right') return this.move(a);
    return false;
  }
  // The nearest control in that direction.
  move(dir) {
    const root = this.root, list = [...root.querySelectorAll(FOCUS)].filter((el) => el.tabIndex >= 0 && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
    if (!list.length) return false;
    const cur = document.activeElement; if (!cur || !root.contains(cur) || !list.includes(cur)) { (root.querySelector('[data-first]') || list[0]).focus(); return true; }
    const r = cur.getBoundingClientRect(), v = dir === 'up' || dir === 'down', s = dir === 'down' || dir === 'right' ? 1 : -1;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2; let best = null, bd = 1e9;
    for (const el of list) {
      if (el === cur) continue; const q = el.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2;
      const along = (v ? y - cy : x - cx) * s, gap = v ? Math.max(0, q.left - r.right, r.left - q.right) : Math.max(0, q.top - r.bottom, r.top - q.bottom), off = Math.abs(v ? x - cx : y - cy);
      if (along < 4 || (v ? q.top < r.bottom - 4 && s > 0 || q.bottom > r.top + 4 && s < 0 : gap > 2)) continue;
      const d = along + gap * 3 + off * 0.15; if (d < bd) { bd = d; best = el; }
    }
    if (!best) { if (!v) return false; const col = cur.closest('[data-loop]'); if (!col) return true; const l = [...col.querySelectorAll(FOCUS)]; best = s > 0 ? l[0] : l[l.length - 1]; if (best === cur) return true; }
    best.focus(); best.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); this.app.audio.ui('move');
    return true;
  }
  // Gamepads: read every frame, with a repeat for held directions.
  tick(dt) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : []; const now = new Set();
    for (const p of pads) {
      if (!p) continue;
      for (const [i, a] of Object.entries(PAD)) if (p.buttons[i]?.pressed) now.add(a);
      const x = p.axes[0] || 0, y = p.axes[1] || 0; if (Math.abs(x) > 0.55 && Math.abs(x) > Math.abs(y)) now.add(x > 0 ? 'right' : 'left'); else if (Math.abs(y) > 0.55) now.add(y > 0 ? 'down' : 'up');
      const rx = p.axes[2] || 0, ry = p.axes[3] || 0; if (this.screen.stick && (Math.abs(rx) > 0.18 || Math.abs(ry) > 0.18)) this.screen.stick(Math.abs(rx) > 0.18 ? rx : 0, Math.abs(ry) > 0.18 ? ry : 0, dt);
    }
    for (const a of now) {
      const h = this.held.get(a); let fire = false;
      if (h === undefined) { this.held.set(a, 0.36); fire = true; } else if (/up|down|left|right/.test(a)) { const n = h - dt; if (n <= 0) { this.held.set(a, 0.11); fire = true; } else this.held.set(a, n); }
      if (!fire) continue;
      if (this.any) { const f = this.any; this.any = null; f(); continue; }
      if (this.live) this.do(a);
    }
    for (const a of [...this.held.keys()]) if (!now.has(a)) this.held.delete(a);
  }
}
