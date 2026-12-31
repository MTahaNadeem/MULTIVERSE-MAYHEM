// Use wall time, independent of simulation time and cinematic slow motion.
export class FrameBudget {
  scale = 1;
  rest = .75;
  good = 0;
  elapsed = 0;
  samples = 0;
  sample(dt, cap = 0) {
    if (!(dt > 0 && dt <= .5) || (this.rest -= dt) > 0) return false;
    this.elapsed += dt;
    this.samples++;
    if (this.elapsed < .55 || this.samples < 8) return false;
    const cost = this.elapsed / this.samples * Math.min(cap || 60, 60);
    this.elapsed = this.samples = 0;
    const old = this.scale;
    this.good = cost < 1.05 ? this.good + 1 : 0;
    if (cost > 1.15) this.scale = Math.max(.55, old - (cost > 1.5 ? .15 : .05));
    if (this.good >= 5) { this.scale = Math.min(1, old + .05); this.good = 0; }
    if (old === this.scale) return false;
    this.rest = 1.2;
    return true;
  }
}
export function preset(key, device) {
  if (key !== 'auto') return key;
  return device.deviceMemory <= 4 || device.hardwareConcurrency <= 4 ? 'lite' : 'low';
}
