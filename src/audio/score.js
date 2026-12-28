// The score: one piece of music that never stops. In the menus it is held strings, a plucked harp
// and now and then a flute; in a fight the same chords carry drums and driving low strings that
// grow with the fighting. Everything is synthesised and scheduled a little ahead of time.
const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
const rand = (a, b) => a + Math.random() * (b - a);
// D dorian, two bars to a chord. Low note, then the notes above it.
const CHORDS = [[38, 57, 62, 65, 69], [43, 58, 62, 67, 70], [41, 57, 60, 65, 69], [36, 55, 60, 64, 67], [38, 57, 62, 65, 72], [46, 58, 62, 65, 70], [43, 55, 60, 62, 67], [45, 57, 61, 64, 69]];
const SCALE = [62, 64, 65, 67, 69, 72, 74, 76, 77, 79, 81];

export class Score {
  constructor(ctx, out, noise, verb) {
    this.c = ctx; this.noise = noise; const g = (v, to) => { const n = ctx.createGain(); n.gain.value = v; n.connect(to); return n; };
    this.out = g(0, out); this.dry = g(1, this.out); this.wet = g(0.55, this.out); verb.connect(this.wet); this.send = g(1, verb);
    this.calm = g(1, this.dry); this.war = g(0, this.dry); this.calmV = g(0.6, this.send); this.warV = g(0, this.send);
    this.step = 0; this.next = 0; this.heat = 0; this.on = false; this.mode = 'menu'; this.note = 4; this.rest = 6;
  }
  start() { if (this.on) return; this.on = true; this.next = this.c.currentTime + 0.12; this.out.gain.setTargetAtTime(1, this.c.currentTime, 1.6); this.timer = setInterval(() => this.run(), 60); }
  stop(sec = 1) { if (!this.on) return; this.on = false; this.out.gain.setTargetAtTime(0, this.c.currentTime, sec / 3); clearInterval(this.timer); }
  // Cross-fade the arrangement; the harmony and the beat carry on.
  scene(mode) { if (this.mode === mode) return; this.mode = mode; const t = this.c.currentTime, w = mode === 'fight'; this.calm.gain.setTargetAtTime(w ? 0.45 : 1, t, 1.2); this.calmV.gain.setTargetAtTime(w ? 0.25 : 0.6, t, 1.2); this.war.gain.setTargetAtTime(w ? 1 : 0, t, w ? 0.7 : 1.4); this.warV.gain.setTargetAtTime(w ? 0.22 : 0, t, 0.8); }

  run() {
    const c = this.c, beat = 60 / 72, e = beat / 2; if (this.next < c.currentTime - 1) this.next = c.currentTime + 0.1; // after sleeping
    while (this.next < c.currentTime + 0.25) {
      const s = this.step % 16, ch = CHORDS[Math.floor(this.step / 16) % CHORDS.length], t = this.next, war = this.mode === 'fight', H = this.heat;
      if (s === 0) { for (const n of ch.slice(1, war ? 4 : 5)) this.strings(hz(n), t, e * 16.5, war ? 0.022 : 0.03); this.strings(hz(ch[0]), t, e * 16.5, 0.05, 420); }
      if (!war || H < 0.6) this.harp(ch, s, t);
      if (!war) this.flute(ch, s, t, e);
      if (war) {
        const low = hz(ch[0] + (s % 8 === 6 ? 7 : s % 8 === 3 ? 12 : 0));
        this.cello(low, t, e * 0.42, 0.085 + H * 0.03); this.cello(low, t + e / 2, e * 0.3, 0.05 + H * 0.03);
        if (s % 8 === 0) this.drum(t, 0.62, 78); if (s % 8 === 3 || s % 8 === 6) this.drum(t, 0.34 + H * 0.12, 96);
        if (H > 0.35 && s % 2 === 1) this.drum(t + e / 2, 0.16 + H * 0.12, 120); if (H > 0.7 && s >= 12) { this.drum(t, 0.3, 110); this.drum(t + e / 2, 0.36, 104); }
        if (s % 4 === 2) this.tick(t, 0.05 + H * 0.04);
        if (H > 0.55 && s % 4 === 0) this.strings(hz(ch[2 + (s / 4) % 3] + 12), t, e * 3.6, 0.018 + H * 0.012, 2600, 0.12);
      }
      this.next += e; this.step++;
    }
  }
  strings(f, t, d, v, cut = 1250, a = 1.3) {
    const c = this.c, g = c.createGain(), fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(cut * 0.55, t); fl.frequency.linearRampToValueAtTime(cut, t + d * 0.5); fl.frequency.linearRampToValueAtTime(cut * 0.6, t + d); fl.Q.value = 0.4;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, t + Math.max(a, d - 0.9)); g.gain.linearRampToValueAtTime(0.0001, t + d + 0.8);
    for (const k of [0.9965, 1, 1.0042]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * k; const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = rand(4.6, 5.6); lg.gain.value = f * 0.0022; lfo.connect(lg); lg.connect(o.frequency); o.connect(fl); o.start(t); o.stop(t + d + 0.9); lfo.start(t); lfo.stop(t + d + 0.9); }
    fl.connect(g); g.connect(this.calm); g.connect(this.calmV);
  }
  harp(ch, s, t) {
    const pat = [0, null, 2, null, 3, null, 4, 2, null, 3, null, 1, 4, null, null, null], k = pat[s]; if (k === null || Math.random() < 0.18) return;
    const f = hz(k === 0 ? ch[0] + 12 : ch[k] + (Math.random() < 0.3 ? 12 : 0)), c = this.c, g = c.createGain(), v = rand(0.035, 0.062); t += rand(0, 0.018);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(v * 0.25, t + 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    for (const [m, a, type] of [[1, 1, 'triangle'], [2.001, 0.35, 'sine'], [3.003, 0.12, 'sine']]) { const o = c.createOscillator(), og = c.createGain(); o.type = type; o.frequency.value = f * m; og.gain.value = a; o.connect(og); og.connect(g); o.start(t); o.stop(t + 2.7); }
    g.connect(this.calm); g.connect(this.calmV);
  }
  flute(ch, s, t, e) {
    if (this.rest > 0) { this.rest -= 0.25; return; } if (s % 2) return;
    this.note = Math.max(0, Math.min(SCALE.length - 1, this.note + Math.round(rand(-2.2, 2.2)))); if (s === 0) { const near = SCALE.map((n, i) => [Math.min(...ch.slice(1).map((x) => Math.abs(((x - n) % 12 + 12) % 12))), Math.abs(i - this.note), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]); this.note = near[0][2]; }
    const long = Math.random() < 0.4 ? 4 : 2; if (s % long) return;
    const c = this.c, f = hz(SCALE[this.note] + 12), d = e * long * 1.02, v = rand(0.026, 0.038), o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(), n = c.createBufferSource(), nf = c.createBiquadFilter(), ng = c.createGain();
    o.type = 'sine'; o2.type = 'triangle'; o.frequency.value = f; o2.frequency.value = f; l.frequency.value = 5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.006, t + d * 0.7); l.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
    const g2 = c.createGain(); g2.gain.value = 0.25; o2.connect(g2); g2.connect(g); o.connect(g); n.buffer = this.noise; nf.type = 'bandpass'; nf.frequency.value = f * 2; nf.Q.value = 2; ng.gain.value = 0.18; n.connect(nf); nf.connect(ng); ng.connect(g);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.09); g.gain.linearRampToValueAtTime(v * 0.75, t + d * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + d + 0.14); g.connect(this.calm); g.connect(this.calmV);
    for (const x of [o, o2, l]) { x.start(t); x.stop(t + d + 0.2); } n.start(t, Math.random()); n.stop(t + d + 0.2);
    if (Math.random() < 0.17) this.rest = rand(5, 16);
  }
  cello(f, t, d, v) {
    const c = this.c, o = c.createOscillator(), o2 = c.createOscillator(), fl = c.createBiquadFilter(), g = c.createGain(); o.type = o2.type = 'sawtooth'; o.frequency.value = f; o2.frequency.value = f * 1.005; fl.type = 'lowpass'; fl.frequency.setValueAtTime(1100 + this.heat * 900, t); fl.frequency.exponentialRampToValueAtTime(260, t + d); fl.Q.value = 1;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(fl); o2.connect(fl); fl.connect(g); g.connect(this.war); g.connect(this.warV); o.start(t); o2.start(t); o.stop(t + d + 0.03); o2.stop(t + d + 0.03);
  }
  drum(t, v, f = 90) {
    const c = this.c, o = c.createOscillator(), g = c.createGain(), s = c.createBufferSource(), sf = c.createBiquadFilter(), sg = c.createGain(); o.frequency.setValueAtTime(f * 1.7, t); o.frequency.exponentialRampToValueAtTime(f * 0.62, t + 0.09); o.frequency.exponentialRampToValueAtTime(f * 0.5, t + 0.5);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55); s.buffer = this.noise; sf.type = 'lowpass'; sf.frequency.value = 1500; sg.gain.setValueAtTime(v * 0.35, t); sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.07); s.connect(sf); sf.connect(sg);
    for (const n of [g, sg]) { n.connect(this.war); n.connect(this.warV); } o.connect(g); o.start(t); o.stop(t + 0.6); s.start(t, Math.random()); s.stop(t + 0.1);
  }
  tick(t, v) { const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = 3200; f.Q.value = 1.4; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07); s.connect(f); f.connect(g); g.connect(this.war); s.start(t, Math.random()); s.stop(t + 0.1); }
}
