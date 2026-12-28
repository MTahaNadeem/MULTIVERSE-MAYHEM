// The valley you hear: wind with slow gusts, leaves that answer the wind, the waterfall in its
// real place, and birds calling from the trees. All synthesised, no sound files.
const rand = (a, b) => a + Math.random() * (b - a);

export class WorldSound {
  constructor(ctx, out, noise) {
    const c = this.c = ctx; this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(out);
    this.air = c.createGain(); this.air.connect(this.out); this.noise = noise;
    this.wind = this.layer('lowpass', 420, 0.7, 0.34); this.grass = this.layer('bandpass', 1500, 0.5, 0.05); this.leaves = this.layer('bandpass', 4600, 0.6, 0.02);
    // water: a deep body and a bright spray, both at the waterfall
    this.fall = c.createPanner(); Object.assign(this.fall, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: 9, rolloffFactor: 1.15 }); place(this.fall, 30.5, 3, -49); this.fall.connect(this.out);
    this.body = this.layer('lowpass', 620, 0.4, 0.5, this.fall); this.spray = this.layer('bandpass', 2600, 0.35, 0.16, this.fall);
    this.gust = 0.4; this.nextGust = 0; this.nextBird = 0; this.level = 1;
  }
  layer(type, f, q, vol, to = this.air) {
    const c = this.c, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = rand(0.7, 1); fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = vol; s.connect(fl); fl.connect(g); g.connect(to); s.start(0, Math.random() * 1.8);
    return { g: g.gain, f: fl.frequency, vol };
  }
  fade(to, sec = 1.5) { this.out.gain.setTargetAtTime(to, this.c.currentTime, sec / 3); }
  // pos/look: the camera. Called every frame; only sends changes a few times a second.
  update(pos, look) {
    const t = this.c.currentTime; if (t < (this.at || 0)) return; this.at = t + 0.07;
    const L = this.c.listener, dx = look.x - pos.x, dy = look.y - pos.y, dz = look.z - pos.z, d = Math.hypot(dx, dy, dz) || 1;
    if (L.positionX) { for (const [k, v] of [['positionX', pos.x], ['positionY', pos.y], ['positionZ', pos.z], ['forwardX', dx / d], ['forwardY', dy / d], ['forwardZ', dz / d]]) L[k].setTargetAtTime(v, t, 0.08); }
    else { L.setPosition(pos.x, pos.y, pos.z); L.setOrientation(dx / d, dy / d, dz / d, 0, 1, 0); }
    if (t > this.nextGust) {
      this.nextGust = t + rand(2.4, 6); this.gust = rand(0.25, 1); const G = this.gust, k = rand(0.7, 1.6);
      const snow=this.field==='summit',sand=this.field==='mesa'; this.wind.g.setTargetAtTime(0.16 + G * 0.36, t, k); this.wind.f.setTargetAtTime(snow?520+G*720:sand?160+G*180:260+G*420, t, k);
      this.grass.g.setTargetAtTime(snow?0:sand?.012:0.02 + G * 0.075, t + 0.25, k * 0.8); this.leaves.g.setTargetAtTime(snow?.008:sand?.04:0.006 + G * G * 0.05, t + 0.5, k * 0.7); this.leaves.f.setTargetAtTime(3600 + G * 1800, t + 0.4, k);
    }
    if (t > this.nextBird) { this.nextBird = t + rand(1.6, 6.5); if (!['mesa','summit'].includes(this.field)&&this.level > 0.3) this.bird(t); }
  }
  bird(t) {
    const c = this.c, p = c.createPanner(); Object.assign(p, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: 7, rolloffFactor: 0.9 });
    const a = rand(0, 6.28), r = rand(14, 40); place(p, Math.sin(a) * r, rand(4, 11), Math.cos(a) * r - 12); p.connect(this.out);
    const kind = Math.floor(rand(0, 4)), n = [3, 5, 2, 7][kind], base = [3100, 4200, 2300, 3600][kind] * rand(0.9, 1.1), vol = rand(0.05, 0.11) * this.level;
    for (let i = 0; i < n; i++) {
      const s = t + i * [0.17, 0.085, 0.32, 0.07][kind], d = [0.11, 0.05, 0.24, 0.045][kind], o = c.createOscillator(), g = c.createGain(); o.type = 'sine';
      const f = base * (1 + (kind === 0 ? i * 0.09 : kind === 3 ? Math.sin(i * 1.7) * 0.12 : rand(-0.04, 0.04)));
      o.frequency.setValueAtTime(f * (kind === 2 ? 1.25 : 0.86), s); o.frequency.exponentialRampToValueAtTime(f * (kind === 2 ? 0.92 : 1.16), s + d * 0.55); o.frequency.exponentialRampToValueAtTime(f, s + d);
      g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(vol, s + d * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, s + d); o.connect(g); g.connect(p); o.start(s); o.stop(s + d + 0.02);
    }
  }
}
function place(p, x, y, z) { if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z); }
