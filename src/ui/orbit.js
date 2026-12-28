// Turn and zoom the fighter on the rock: drag, touch, wheel, pinch or the right stick.
export class Orbit {
  constructor(app, el, stage) {
    this.app = app; this.el = el; this.stage = stage; this.actor = null; this.zoom = 0; this.want = 0; this.touches = new Map(); const on = (t, f, o) => el.addEventListener(t, f, o);
    on('pointerdown', (e) => { if (e.button > 0) return; el.setPointerCapture(e.pointerId); this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() }); el.classList.add('held'); if (this.actor) this.actor.held = true; this.pinch = 0; });
    on('pointermove', (e) => {
      const p = this.touches.get(e.pointerId); if (!p) return; const now = performance.now(), dx = e.clientX - p.x;
      if (this.touches.size === 2) { const o = [...this.touches.entries()].find(([k]) => k !== e.pointerId)[1], d = Math.hypot(e.clientX - o.x, e.clientY - o.y); if (this.pinch) this.want = clamp(this.want + (d - this.pinch) * 0.004); this.pinch = d; }
      else if (this.actor) { const v = dx * 0.0088; this.actor.spin += v; this.actor.spinV = this.actor.spinV * 0.6 + (v / Math.max(0.004, (now - p.t) / 1000)) * 0.4; }
      p.x = e.clientX; p.y = e.clientY; p.t = now;
    });
    const up = (e) => { const p = this.touches.get(e.pointerId); if (!p) return; this.touches.delete(e.pointerId); if (!this.touches.size) { el.classList.remove('held'); if (this.actor) { this.actor.held = false; if (performance.now() - p.t > 90) this.actor.spinV = 0; else this.actor.spinV = Math.max(-9, Math.min(9, this.actor.spinV)); } } };
    on('pointerup', up); on('pointercancel', up); on('lostpointercapture', up);
    on('wheel', (e) => { e.preventDefault(); this.want = clamp(this.want - Math.sign(e.deltaY) * 0.14); }, { passive: false });
    on('dblclick', () => { this.want = 0; if (this.actor) { const t = Math.PI * 2, s = this.actor.spin; this.actor.spin = s - Math.round(s / t) * t; this.home = true; } });
  }
  stick(x, y, dt) { if (this.actor && x) { this.actor.spin += x * dt * 3; this.actor.spinV = 0; } if (y) this.want = clamp(this.want - y * dt * 1.1); }
  tick(dt) {
    if (this.home && this.actor) { this.actor.spin *= Math.exp(-dt * 7); if (Math.abs(this.actor.spin) < 0.01) { this.actor.spin = 0; this.home = false; } }
    if (Math.abs(this.want - this.zoom) > 0.001) { this.zoom += (this.want - this.zoom) * Math.min(1, dt * 9); this.stage.setZoom(this.zoom); }
  }
  off() { this.touches.clear(); if (this.actor) this.actor.held = false; this.actor = null; }
}
const clamp = (v) => Math.max(-0.35, Math.min(1, v));
