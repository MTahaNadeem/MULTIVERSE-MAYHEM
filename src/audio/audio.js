// Procedural audio: every sound is synthesised with WebAudio, so there are no asset files.
// Buses: sfx (with a reverb send), music (ducked under big moments) and ambience (rain).
// Everything also feeds a MediaStream so the Reel Studio can record the mix.

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

export class AudioEngine {
  constructor() { this.ctx = null; this.vol = { master: 0.8, music: 0.55, sfx: 0.9 }; this.musicOn = false; this.beams = new Map(); }

  // Must be called from a user gesture (browsers block audio until then).
  async start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') await this.ctx.resume().catch(() => {}); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = this.vol.master;
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 4; this.comp.attack.value = 0.003; this.comp.release.value = 0.2;
    this.master.connect(this.comp); this.comp.connect(c.destination);
    this.rec = c.createMediaStreamDestination(); this.comp.connect(this.rec);
    this.sfx = c.createGain(); this.sfx.gain.value = this.vol.sfx; this.sfx.connect(this.master);
    this.duck = c.createGain(); this.duck.connect(this.master);
    this.music = c.createGain(); this.music.gain.value = this.vol.music; this.music.connect(this.duck);
    this.amb = c.createGain(); this.amb.gain.value = 0.0; this.amb.connect(this.master);
    // reverb
    this.verb = c.createConvolver(); this.verb.buffer = this.impulse(1.8, 2.6);
    this.verbSend = c.createGain(); this.verbSend.gain.value = 0.22; this.verbSend.connect(this.verb); this.verb.connect(this.master);
    this.noise = this.noiseBuffer(2);
    this.startRain();
    if (c.state === 'suspended') await c.resume().catch(() => {});
    return true;
  }
  stream() { return this.rec ? this.rec.stream : null; }
  setVolumes(v) {
    Object.assign(this.vol, v);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.master, t, 0.05);
    this.music.gain.setTargetAtTime(this.vol.music, t, 0.05);
    this.sfx.gain.setTargetAtTime(this.vol.sfx, t, 0.05);
  }

  noiseBuffer(sec) {
    const c = this.ctx, b = c.createBuffer(1, c.sampleRate * sec, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  impulse(sec, decay) {
    const c = this.ctx, n = c.sampleRate * sec, b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); }
    return b;
  }

  // ---- building blocks ----------------------------------------------------------------------
  env(g, t, a, peak, d, sustain = 0) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustain || 0.0001), t + a + d); }
  out(node, pan = 0, send = 0.2) {
    const c = this.ctx; let n = node;
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); n.connect(p); n = p; }
    n.connect(this.sfx);
    if (send > 0) { const s = c.createGain(); s.gain.value = send; n.connect(s); s.connect(this.verbSend); }
  }
  tone({ type = 'sine', f = 440, f2 = null, dur = 0.2, vol = 0.3, a = 0.004, pan = 0, send = 0.15, at = 0, filter = null, q = 1 }) {
    const c = this.ctx, t = c.currentTime + at;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    const g = c.createGain(); this.env(g, t, a, vol, dur);
    let n = o;
    if (filter) { const fl = c.createBiquadFilter(); fl.type = filter.type || 'lowpass'; fl.frequency.value = filter.f; fl.Q.value = q; o.connect(fl); n = fl; }
    n.connect(g); this.out(g, pan, send);
    o.start(t); o.stop(t + a + dur + 0.05);
  }
  hiss({ dur = 0.3, vol = 0.3, type = 'bandpass', f = 1200, f2 = null, q = 1, a = 0.005, pan = 0, send = 0.2, at = 0 }) {
    const c = this.ctx, t = c.currentTime + at;
    const s = c.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (f2) fl.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + dur);
    const g = c.createGain(); this.env(g, t, a, vol, dur);
    s.connect(fl); fl.connect(g); this.out(g, pan, send);
    s.start(t, Math.random() * 1.5); s.stop(t + a + dur + 0.05);
  }

  // ---- sound effects -------------------------------------------------------------------------
  punch(k = 1, pan = 0) {
    this.tone({ type: 'sine', f: 160 * (1.1 - k * 0.2), f2: 45, dur: 0.12 + k * 0.08, vol: 0.5 * k, pan, send: 0.05 });
    this.hiss({ dur: 0.06 + k * 0.05, vol: 0.35 * k, f: 2200 - k * 600, q: 0.7, type: 'lowpass', pan, send: 0.08 });
    if (k > 1.2) this.tone({ type: 'triangle', f: 90, f2: 30, dur: 0.35, vol: 0.4, pan, send: 0.3 });
  }
  slash(pan = 0) { this.hiss({ dur: 0.16, vol: 0.3, f: 5000, f2: 1500, q: 2, pan, send: 0.2 }); this.tone({ type: 'sawtooth', f: 1800, f2: 600, dur: 0.12, vol: 0.06, pan, filter: { f: 3000 } }); }
  whoosh(pan = 0, k = 1) { this.hiss({ dur: 0.18 * k, vol: 0.12 * k, f: 600, f2: 2400, q: 1.5, pan, send: 0.05 }); }
  block(pan = 0) { this.tone({ type: 'square', f: 260, f2: 180, dur: 0.08, vol: 0.12, pan, filter: { f: 1500 } }); this.hiss({ dur: 0.05, vol: 0.2, f: 3000, q: 2, pan }); }
  parry(pan = 0) { [1320, 1980, 2640].forEach((f, i) => this.tone({ type: 'sine', f, dur: 0.6, vol: 0.14 / (i + 1), pan, send: 0.5, at: i * 0.01 })); this.hiss({ dur: 0.08, vol: 0.25, f: 6000, q: 1, pan }); }
  explosion(k = 1, pan = 0) {
    this.tone({ type: 'sine', f: 90, f2: 28, dur: 0.6 + k * 0.4, vol: 0.7 * Math.min(1.3, k), pan, send: 0.25 });
    this.hiss({ dur: 0.7 + k * 0.5, vol: 0.5 * Math.min(1.3, k), type: 'lowpass', f: 2200, f2: 180, q: 0.5, pan, send: 0.35 });
  }
  zap(pan = 0, k = 1) {
    this.tone({ type: 'sawtooth', f: 900, f2: 140, dur: 0.18 * k, vol: 0.14, pan, filter: { type: 'bandpass', f: 2200 }, q: 2 });
    for (let i = 0; i < 4; i++) this.hiss({ dur: 0.03, vol: 0.22, f: 3000 + Math.random() * 4000, q: 4, pan, at: i * 0.035 + Math.random() * 0.02 });
  }
  thunder() { this.hiss({ dur: 1.8, vol: 0.55, type: 'lowpass', f: 900, f2: 90, q: 0.4, send: 0.5, a: 0.02 }); this.tone({ type: 'sine', f: 60, f2: 25, dur: 1.4, vol: 0.5, send: 0.3 }); }
  ice(pan = 0) { [2400, 3100, 3900].forEach((f, i) => this.tone({ type: 'triangle', f, f2: f * 0.8, dur: 0.25, vol: 0.06, pan, send: 0.5, at: i * 0.03 })); this.hiss({ dur: 0.2, vol: 0.12, f: 7000, q: 2, pan }); }
  shatter(pan = 0) { for (let i = 0; i < 6; i++) this.tone({ type: 'triangle', f: 2000 + Math.random() * 3000, dur: 0.3, vol: 0.07, pan, send: 0.5, at: i * 0.025 }); this.hiss({ dur: 0.4, vol: 0.25, f: 5000, q: 0.8, pan }); }
  fire(pan = 0) { this.hiss({ dur: 0.45, vol: 0.3, type: 'lowpass', f: 1400, f2: 400, q: 0.6, pan, send: 0.2 }); }
  teleport(pan = 0) { this.tone({ type: 'sine', f: 300, f2: 2400, dur: 0.2, vol: 0.16, pan, send: 0.4 }); this.tone({ type: 'sine', f: 2400, f2: 400, dur: 0.25, vol: 0.12, pan, send: 0.4, at: 0.12 }); }
  shoot(pan = 0, kind = 'orb') {
    if (kind === 'rocket') { this.hiss({ dur: 0.35, vol: 0.2, f: 900, f2: 2600, q: 1, pan }); return; }
    if (kind === 'spark') { this.zap(pan, 0.7); return; }
    if (kind === 'ice') { this.ice(pan); return; }
    this.tone({ type: 'square', f: 700, f2: 200, dur: 0.14, vol: 0.08, pan, filter: { f: 2400 } }); this.whoosh(pan, 0.8);
  }
  powerUp(dur = 0.8) { this.tone({ type: 'sawtooth', f: 110, f2: 880, dur, vol: 0.12, filter: { f: 1800 }, send: 0.4 }); this.hiss({ dur, vol: 0.12, f: 400, f2: 5000, q: 3, send: 0.3 }); }
  ultimate(dur = 0.8) { this.powerUp(dur); this.tone({ type: 'sine', f: 55, dur: dur + 0.6, vol: 0.45, a: 0.2, send: 0.3 }); this.duckMusic(0.35, dur + 1.2); }
  ko() { this.explosion(1.6); this.tone({ type: 'sine', f: 70, f2: 30, dur: 2.2, vol: 0.6, send: 0.6 }); this.duckMusic(0.2, 2.5); }
  shield(pan = 0) { [523, 784, 1047].forEach((f, i) => this.tone({ type: 'sine', f, dur: 0.5, vol: 0.06, pan, send: 0.5, at: i * 0.05 })); }
  pickup() { [660, 880, 1320].forEach((f, i) => this.tone({ type: 'square', f, dur: 0.1, vol: 0.06, at: i * 0.07, filter: { f: 3000 } })); }
  ui(k = 'click') { if (!this.ctx) return; if (k === 'click') this.tone({ type: 'sine', f: 880, f2: 660, dur: 0.05, vol: 0.06, send: 0 }); else this.tone({ type: 'triangle', f: 520, f2: 1040, dur: 0.12, vol: 0.08, send: 0.1 }); }
  beep(high) { this.tone({ type: 'square', f: high ? 1046 : 523, dur: high ? 0.5 : 0.18, vol: 0.12, filter: { f: 3000 }, send: 0.25 }); }
  horn() { [220, 277, 330].forEach((f) => this.tone({ type: 'sawtooth', f, dur: 0.9, vol: 0.08, filter: { f: 1600 }, send: 0.4, a: 0.02 })); this.hiss({ dur: 0.5, vol: 0.2, f: 2000, q: 0.5, send: 0.3 }); }
  crowd() { this.hiss({ dur: 2.2, vol: 0.18, f: 900, q: 0.3, a: 0.3, send: 0.4 }); }

  beamStart(id, pan = 0, ult = false) {
    if (!this.ctx || this.beams.has(id)) return;
    const c = this.ctx, t = c.currentTime;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(ult ? 0.22 : 0.14, t + 0.1);
    const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 1400; fl.Q.value = 3;
    const os = [110, 165, 220.5].map((f) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * (ult ? 0.75 : 1); o.connect(fl); o.start(t); return o; });
    const lfo = c.createOscillator(); lfo.frequency.value = 9; const lg = c.createGain(); lg.gain.value = 500; lfo.connect(lg); lg.connect(fl.frequency); lfo.start(t);
    const n = c.createBufferSource(); n.buffer = this.noise; n.loop = true; const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 3000; const ng = c.createGain(); ng.gain.value = 0.25; n.connect(nf); nf.connect(ng); ng.connect(fl); n.start(t);
    fl.connect(g); this.out(g, pan, 0.25);
    this.beams.set(id, { g, nodes: [...os, lfo, n] });
  }
  beamStop(id) {
    const b = this.beams.get(id); if (!b) return;
    const t = this.ctx.currentTime;
    b.g.gain.setTargetAtTime(0.0001, t, 0.06);
    for (const n of b.nodes) n.stop(t + 0.4);
    this.beams.delete(id);
  }
  stopAllBeams() { for (const id of [...this.beams.keys()]) this.beamStop(id); }

  duckMusic(level, dur) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, g = this.duck.gain;
    g.cancelScheduledValues(t); g.setTargetAtTime(level, t, 0.05); g.setTargetAtTime(1, t + dur, 0.4);
  }

  startRain() {
    const c = this.ctx;
    const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000;
    s.connect(hp); hp.connect(lp); lp.connect(this.amb); s.start();
  }
  ambience(on) { if (!this.ctx) return; this.amb.gain.setTargetAtTime(on ? 0.07 : 0, this.ctx.currentTime, 0.5); }

  // ---- music: a looping synthwave pattern scheduled slightly ahead of time ------------------
  setMusic(on, intensity = 1) {
    if (!this.ctx) return;
    this.intensity = intensity;
    if (on && !this.musicOn) {
      this.musicOn = true; this.step16 = 0; this.nextT = this.ctx.currentTime + 0.1;
      this.timer = setInterval(() => this.schedule(), 25);
    } else if (!on && this.musicOn) { this.musicOn = false; clearInterval(this.timer); }
  }
  schedule() {
    const c = this.ctx, bpm = 112, sx = 60 / bpm / 4;
    const prog = [[45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59], [40, 47, 52, 55]]; // Am F G Em
    while (this.nextT < c.currentTime + 0.12) {
      const s = this.step16 % 16, bar = Math.floor(this.step16 / 16) % 4, t = this.nextT, ch = prog[bar], I = this.intensity ?? 1;
      if (s % 4 === 0) this.drum('kick', t);
      if (I > 0.5 && (s === 4 || s === 12)) this.drum('snare', t);
      if (I > 0.3 && s % 2 === 0) this.drum('hat', t, s % 4 === 2 ? 0.05 : 0.025);
      if (I > 1.2 && s % 2 === 1) this.drum('hat', t, 0.02);
      if (s % 2 === 0) this.synth('bass', NOTE(ch[0] - 12 + (s % 8 === 6 ? 12 : 0)), t, sx * 1.8, 0.16);
      if (I > 0.6) { const arp = [ch[1], ch[2], ch[3], ch[2] + 12]; this.synth('arp', NOTE(arp[s % 4] + 12), t, sx * 0.9, 0.035); }
      if (s === 0) for (const n of ch.slice(1)) this.synth('pad', NOTE(n), t, sx * 16, 0.03);
      this.nextT += sx; this.step16++;
    }
  }
  drum(kind, t, vol) {
    const c = this.ctx;
    if (kind === 'kick') { const o = c.createOscillator(); const g = c.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15); g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3); o.connect(g); g.connect(this.music); o.start(t); o.stop(t + 0.32); return; }
    const s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); const g = c.createGain();
    if (kind === 'snare') { f.type = 'bandpass'; f.frequency.value = 1800; g.gain.setValueAtTime(0.22, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18); }
    else { f.type = 'highpass'; f.frequency.value = 7000; g.gain.setValueAtTime(vol || 0.04, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05); }
    s.connect(f); f.connect(g); g.connect(this.music); s.start(t, Math.random()); s.stop(t + 0.2);
  }
  synth(kind, f, t, dur, vol) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter();
    o.type = kind === 'pad' ? 'sawtooth' : kind === 'bass' ? 'sawtooth' : 'square';
    o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = kind === 'bass' ? 600 : kind === 'pad' ? 1200 : 2600; fl.Q.value = kind === 'bass' ? 6 : 1;
    const a = kind === 'pad' ? 0.6 : 0.005;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); fl.connect(g); g.connect(this.music);
    if (kind === 'pad') { const o2 = c.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = f * 1.005; o2.connect(fl); o2.start(t); o2.stop(t + dur + 0.05); }
    o.start(t); o.stop(t + dur + 0.05);
  }

  // ---- map simulation events to sounds -------------------------------------------------------
  // pan(x, z) gives the stereo position of a world point from the camera.
  onEvent(e, pan) {
    if (!this.ctx) return;
    const p = e.x != null ? pan(e.x, e.z) : 0;
    switch (e.type) {
      case 'hit': {
        const k = Math.min(1.6, 0.5 + e.dmg / 70);
        const tags = e.tags || [];
        if (tags.includes('slash')) this.slash(p);
        if (tags.includes('electric')) this.zap(p, 0.8);
        else if (tags.includes('fire') && e.kind !== 'aoe') this.fire(p);
        else if (tags.includes('ice')) this.ice(p);
        if (e.kind !== 'beam' || Math.random() < 0.3) this.punch(e.crit ? k * 1.2 : k, p);
        break;
      }
      case 'swing': this.whoosh(0, 0.8); break;
      case 'block': this.block(p); break;
      case 'parry': this.parry(p); break;
      case 'explosion': this.explosion(Math.min(1.5, (e.radius || 2) / 2.5), p); break;
      case 'implode': this.explosion(1.2, p); break;
      case 'ko': this.ko(); break;
      case 'projectileSpawn': this.shoot(p, e.kind); break;
      case 'teleport': if (!e.quiet) this.teleport(p); break;
      case 'portalWarp': this.teleport(p); break;
      case 'dodge': this.whoosh(0, 1.2); break;
      case 'freeze': this.ice(); break;
      case 'thaw': if (e.shatter) this.shatter(); break;
      case 'shieldBreak': this.shatter(); break;
      case 'cast': if (e.ult) this.ultimate(e.castTime || 0.8); else if (e.mech === 'shield' || e.mech === 'reflect') this.shield(); else if (e.mech === 'speed' || e.mech === 'size' || e.mech === 'regen') this.powerUp(0.4); break;
      case 'transformStart': this.ultimate(1.0); break;
      case 'transform': this.explosion(1.0); break;
      case 'beamStart': this.beamStart(e.uid, 0, e.ult); break;
      case 'beamClash': this.zap(0, 2); this.duckMusic(0.4, 2); break;
      case 'coverDestroyed': this.explosion(0.7, p); break;
      case 'wallSlam': this.punch(1.4, p); this.zap(p, 0.5); break;
      case 'pickup': this.pickup(); break;
      case 'countdown': this.beep(false); break;
      case 'fightStart': this.beep(true); this.horn(); break;
      case 'roundEnd': this.crowd(); break;
      case 'zoneStart': if (e.kind === 'strike' && e.sub === 'lightning') { /* thunder plays on the strike */ } break;
      case 'chaosEvent': this.horn(); break;
      default: break;
    }
  }
  // beams that ended (not in the snapshot any more)
  syncBeams(snap) { if (!this.ctx) return; const live = new Set(snap.b.map((b) => b.id)); for (const id of this.beams.keys()) if (!live.has(id)) this.beamStop(id); }
}
