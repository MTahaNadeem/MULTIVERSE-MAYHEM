import { hasRecording } from '../data/voice-lines.js';
import {Samples} from './samples.js';
import { WorldSound } from './world.js';
import { Score } from './score.js';

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

export const CHANNELS = [['music', 'Music'], ['env', 'Environment'], ['voice', 'Voices'], ['sfx', 'Combat'], ['ui', 'Interface']];

export class AudioEngine {
  constructor() { this.ctx = null; this.vol = { master: 0.8, music: 0.6, env: 0.7, voice: 0.8, sfx: 0.9, ui: 0.7 }; this.beams = new Map(); this.heat = 0; this.place = 'menu'; this.last = {}; }

  // Must be called from a user gesture (browsers block audio until then).
  async start() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) await this.ctx.resume().catch(() => {}); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    const c = this.ctx = new AC({ latencyHint: 'interactive' }), g = (v, to) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; };
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -12; this.comp.ratio.value = 4; this.comp.attack.value = 0.003; this.comp.release.value = 0.22; this.comp.connect(c.destination);
    this.master = g(this.vol.master, this.comp);
    this.rec = c.createMediaStreamDestination(); this.comp.connect(this.rec);
    this.duck = g(1, this.master); this.music = g(this.vol.music, this.duck);
    this.envBus = g(this.vol.env, this.master); this.voice = g(this.vol.voice, this.master); this.sfx = g(this.vol.sfx, this.master); this.uiBus = g(this.vol.ui, this.master);
    this.verb = c.createConvolver(); this.verb.buffer = this.impulse(.7, 3);
    this.verbSend = g(0.2, this.verb); this.verb.connect(this.sfx);
    this.samples=new Samples(c);
    if(this.cast)this.prepareCast(this.cast);
    this.noise = this.noiseBuffer(2.5);
    this.world = new WorldSound(c, this.envBus, this.samples); this.score = new Score(c, this.music, this.samples);
    if (c.state === 'suspended') await c.resume().catch(() => {});
    this.world.fade(1, 2.5); this.score.start(); this.setField(this.field); this.scene(this.place);
    return true;
  }
  stream() { return this.rec ? this.rec.stream : null; }
  setVolumes(v) {
    Object.assign(this.vol, v);
    if(!this.vol.voice||!this.vol.master)this.stopLine();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const [k, n] of [['master', this.master], ['music', this.music], ['env', this.envBus], ['voice', this.voice], ['sfx', this.sfx], ['ui', this.uiBus]]) n.gain.setTargetAtTime(this.vol[k], t, 0.05);
  }
  sleep(hidden) { if(hidden)this.stopLine(); if (!this.ctx) return; if (hidden) this.ctx.suspend().catch(() => {}); else this.ctx.resume().catch(() => {}); }
  // Where we are: 'menu' or 'fight'. The music changes its arrangement, the valley steps back a little.
  scene(name) { if(name!=='fight')this.stopLine(); this.place = name; if (!this.ctx) return; this.score.scene(name === 'fight' ? 'fight' : 'menu'); this.world.fade(name === 'fight' ? 0.62 : 1, 2); if (name !== 'fight') this.heat = 0; }
  // Every frame: the listener follows the camera and the music follows the fight.
  update(dt, pos, look) { if (!this.ctx || this.ctx.state !== 'running') return; this.world.update(pos, look); this.heat = Math.max(0, this.heat - dt * 0.055);  }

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
    if (!this.ctx) return;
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
    if (!this.ctx) return; // browsers allow sound only after the first key or click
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
    const t=this.ctx.currentTime;
    if(t-(this.last.impact??-1)<.045)return;
    this.last.impact=t;
    const key=k>1.3?'slam':k>1?'thump':Math.random()<.5?'snap':'jab';
    if(this.samples.play(key,this.sfx,Math.min(.96,.58*k+.22),.92+Math.random()*.16,pan))return;
    this.tone({ type: 'sine', f: 160 * (1.1 - k * 0.2), f2: 45, dur: 0.12 + k * 0.08, vol: 0.5 * k, pan, send: 0.05 });
    this.hiss({ dur: 0.06 + k * 0.05, vol: 0.35 * k, f: 2200 - k * 600, q: 0.7, type: 'lowpass', pan, send: 0.08 });
    if (k > 1.2) this.tone({ type: 'triangle', f: 90, f2: 30, dur: 0.35, vol: 0.4, pan, send: 0.3 });
  }
  slash(pan = 0) { this.hiss({ dur: 0.16, vol: 0.3, f: 5000, f2: 1500, q: 2, pan, send: 0.2 }); this.tone({ type: 'sawtooth', f: 1800, f2: 600, dur: 0.12, vol: 0.06, pan, filter: { f: 3000 } }); }
  whoosh(pan = 0, k = 1) { this.hiss({ dur: 0.18 * k, vol: 0.12 * k, f: 600, f2: 2400, q: 1.5, pan, send: 0.05 }); }
  block(pan = 0) { if(this.samples.play('snap',this.sfx,.4,.75,pan))return; this.tone({ type: 'square', f: 260, f2: 180, dur: 0.08, vol: 0.12, pan, filter: { f: 1500 } }); this.hiss({ dur: 0.05, vol: 0.2, f: 3000, q: 2, pan }); }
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
  // Interface sounds: soft wood and string, never louder than the valley.
  ui(k = 'ok', o = {}) {
    const c = this.ctx; if (!c) return; const t = c.currentTime; if (k === 'move' && t - (this.last.move || 0) < 0.035) return; this.last[k] = t;
    const pluck = (n, at, v, d = 0.5, type = 'triangle') => { const o2 = c.createOscillator(), g = c.createGain(); o2.type = type; o2.frequency.value = NOTE(n); g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(v, t + at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + at + d); o2.connect(g); g.connect(this.uiBus); o2.start(t + at); o2.stop(t + at + d + 0.03); };
    const brush = (f, f2, v, d, at = 0) => { const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; fl.type = 'bandpass'; fl.Q.value = 0.8; fl.frequency.setValueAtTime(f, t + at); fl.frequency.exponentialRampToValueAtTime(f2, t + at + d); g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(v, t + at + d * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + at + d); s.connect(fl); fl.connect(g); let n = g; if (o.pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = o.pan; g.connect(p); n = p; } n.connect(this.uiBus); s.start(t + at, Math.random()); s.stop(t + at + d + 0.05); };
    if (k === 'move') { pluck(74, 0, 0.05, 0.14); brush(2600, 1800, 0.03, 0.05); }
    else if (k === 'ok' || k === 'click') { pluck(69, 0, 0.09, 0.4); pluck(76, 0.05, 0.07, 0.6); }
    else if (k === 'back') { pluck(69, 0, 0.07, 0.3); pluck(62, 0.05, 0.07, 0.4); }
    else if (k === 'switch') { brush(700, 3600, 0.16, 0.42); brush(3800, 1400, 0.05, 0.5, 0.18); pluck(62 + Math.floor(Math.random() * 3) * 5, 0.02, 0.05, 0.5); }
    else if (k === 'ready') { [62, 69, 74, 81].forEach((n, i) => pluck(n, i * 0.055, 0.1, 0.9)); this.announce('ready'); }
    else if (k === 'versus') { this.score.drum(t, 0.5, 76); pluck(50, 0, 0.12, 1.4); pluck(57, 0.02, 0.1, 1.4); }
    else if (k === 'fight' || k === 'start') { [50, 57, 62, 69].forEach((n, i) => pluck(n, i * 0.03, 0.1, 1.6)); brush(400, 2400, 0.14, 0.8); }
    else if (k === 'power') { pluck(74, 0, 0.06, 1.2, 'sine'); pluck(81, 0.08, 0.05, 1.4, 'sine'); brush(500, 5200, 0.12, 0.9); }
  }
  // A short vocal effort: a buzzing voice shaped by three mouth resonances. pitch 1 = average.
  announce(key) {
    if(!this.ctx || !this.vol.voice || !this.vol.master || document.hidden)return;
    if(!this.samples.buffers.has(key)){
      const token=this.pendingVoice=Symbol(), time=this.ctx.currentTime;
      this.samples.ready.then(()=>{
        if(this.pendingVoice===token && this.ctx.currentTime-time<1 && this.samples.buffers.has(key))this.announce(key);
      });
      return;
    }
    this.pendingVoice=null;
    const t=this.ctx.currentTime;
    if(key==='parry' && (t<(this.voiceUntil||0) || t-(this.last.parry??-10)<9))return;
    if(this.lastCall===key && t-this.callAt<.7)return;
    this.lastCall=key;this.callAt=t;this.last[key]=t;
    this.spoken?.stop();
    this.spoken=this.samples.play(key,this.voice,.88);
    this.voiceUntil=t+this.spoken.source.buffer.duration;
    this.duckMusic(.34,this.voiceUntil-t);
    this.stopLine();
  }
  stopLine(){
    this.line?.stop();
    this.line=null;
  }
  resetDialogue(){
    this.stopLine();
    this.lastCue=null;
  }
  prepareCast(ids){
    this.resetDialogue();
    this.cast=[...new Set(ids)].filter(id=>hasRecording(id));
    if(!this.samples)return;
    // Decode openings first, then combat clips. Never fetch audio from a peer.
    const keys=[];
    for(let i=0;i<7;i++)for(const id of this.cast)keys.push('fighters/'+id+'-'+i);
    return this.samples.load(keys);
  }
  dialogue(lines,t){
    if(!this.ctx||this.place!=='fight'||!this.vol.voice||!this.vol.master||document.hidden)return;
    const l=lines.find(l=>l.clip && t>=l.t && t<l.t+.65);
    if(!l || this.ctx.currentTime<this.voiceUntil)return;
    const key=l.clip+'@'+l.t+':'+l.side;
    if(this.lastCue===key||!this.samples.buffers.has(l.clip))return;
    this.stopLine();
    this.lastCue=key;
    this.line=this.samples.play(l.clip,this.voice,.94);
    this.duckMusic(.52,this.line.source.buffer.duration);
  }
  setField(id='valley') {
    this.field=id;this.world?.setField(id);
  }
  step(ground, pan = 0, k = 1) {
    if(this.field==='grass')ground='grass';
    if(this.field==='summit'||this.field==='mesa'){
      const ice=this.field==='summit';
      this.hiss({f:ice?4600:2100,f2:ice?1650:540,dur:ice?.13:.17,vol:.073*k,q:.8,pan});
      this.hiss({f:ice?6200:3000,dur:.06,vol:.04*k,at:.045,pan});
      ground='dirt';
    }
    if (!this.ctx) return; const soft = ground === 'grass'; if (ground === 'water') this.hiss({ dur: 0.2, vol: 0.09 * k, f: 1500, f2: 600, q: 0.8, pan, send: 0.08 });
    this.hiss({ dur: soft ? 0.09 : 0.05, vol: (soft ? 0.05 : 0.07) * k, f: soft ? 1700 : ground === 'rock' ? 2600 : 1000, q: 0.6, pan, send: 0.03 }); this.tone({ type: 'sine', f: soft ? 95 : 130, f2: 50, dur: 0.06, vol: 0.06 * k, pan, send: 0 });
  }
  cloth(pan = 0, k = 1) { if (this.ctx) this.hiss({ dur: 0.12, vol: 0.03 * k, f: 3400, f2: 2200, q: 0.5, a: 0.03, pan, send: 0.02 }); }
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

  setMusic() { /* kept for older callers: the score is always playing */ }
  ambience() {}

  // ---- map simulation events to sounds -------------------------------------------------------
  // pan(x, z) gives the stereo position of a world point from the camera.
  onEvent(e, pan, who) {
    if (!this.ctx) return;
    if(e.type==='roundStart')this.announce(e.sudden?'sudden':(['ready','one','two','three'][e.round]||'final'));
    if(e.type==='fightStart')this.announce('fight');
    if(e.type==='parry')this.announce('parry');
    if(e.type==='roundEnd' && ['KO','TIME'].includes(e.method))this.announce(e.method==='KO'?'ko':'time');
    if(e.type==='matchEnd')this.announce('victory');
    if (e.type === 'hit') this.heat = Math.min(1.25, this.heat + (e.ult ? 0.4 : e.heavy || e.crit ? 0.14 : 0.06)); else if (e.type === 'explosion' || e.type === 'cast') this.heat = Math.min(1.25, this.heat + 0.08);
    const p = e.x != null ? pan(e.x, e.z) : 0;
    if(e.type==='stationWarn'||e.type==='stationBurst'){
      const vent=e.kind==='vent', warning=e.type==='stationWarn';
      const notes=warning?(vent?[147,196]:[440,660]):vent?[98,65]:e.kind==='sun'?[523,659,784]:[698,523,349];
      notes.forEach((f,i)=>this.tone({f,type:'triangle',dur:.36,vol:.12,at:i*(warning?.22:.07),pan:p}));
      if(vent&&!warning)this.punch(.8,p);
    }
    if(e.type==='roundStart'){
      const notes=({volcano:[98,147,196],shrine:[440,659,880],court:[330,494,659],grass:[392,494,587],summit:[659,988,1319],mesa:[147,220,294]})[this.field]||[330,415,494];
      notes.forEach((f,i)=>this.tone({f,type:'triangle',vol:.11,dur:.62,at:i*.105,send:.42}));
    }
    if(e.type==='dash')this.hiss({f:3600,f2:190,dur:.17,vol:.13,q:1.2,pan:p});
    if(e.type==='hit'&&e.combo>=3&&e.combo%3===0)this.tone({f:370+Math.min(e.combo,12)*47,f2:880,dur:.16,vol:.085,pan:p});
    if(e.type==='abilityFire'){
      if(e.name==='Anywhere Door') [784,1047,1319].forEach((f,i)=>this.tone({f,dur:.24,at:i*.055,vol:.085}));
      if(e.mech==='pull')this.tone({type:'triangle',f:1600,f2:120,dur:.2,vol:.15,pan:p});
      if(e.mech==='gravity')this.tone({f:148,f2:38,dur:.8,vol:.21,send:.42});
      if(e.mech==='clones')for(let i=-1;i<=1;i++)this.hiss({f:770,f2:3200,dur:.2,pan:i*.7,at:(i+1)*.08,vol:.11});
    }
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
      case 'technique':
        if(e.kind==='ultimate'){this.zap(p,2);this.punch(1.6,p)}
        else if(['wall','team','slam','throw','breaker'].includes(e.kind))this.punch(1.15,p);
        else if(e.kind==='pulse'||e.kind==='desperate')this.tone({f:e.kind==='pulse'?330:165,f2:660,dur:.18,vol:.1,pan:p});
        break;
      case 'parry': this.parry(p); break;
      case 'explosion': this.explosion(Math.min(1.5, (e.radius || 2) / 2.5), p); break;
      case 'implode': this.explosion(1.2, p); break;
      case 'ko': this.ko(); break;
      case 'projectileSpawn': this.shoot(p, e.kind); break;
      case 'teleport': if (!e.quiet) this.teleport(p); break;
      case 'portalWarp': this.teleport(p); break;
      case 'dodge': this.whoosh(0, 1.2); this.cloth(0, 2); break;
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
      case 'countdown': this.score.drum(this.ctx.currentTime, 0.7, 84); break;
      case 'fightStart': this.score.drum(this.ctx.currentTime, 0.95, 70); this.score.drum(this.ctx.currentTime + 0.09, 0.6, 92); break;
      case 'roundEnd': this.score.drum(this.ctx.currentTime + 0.5, 0.8, 72); break;
      case 'zoneStart': if (e.kind === 'strike' && e.sub === 'lightning') { /* thunder plays on the strike */ } break;
      case 'chaosEvent': this.horn(); break;
      default: break;
    }
  }
  // beams that ended (not in the snapshot any more)
  syncBeams(snap) { if (!this.ctx) return; const live = new Set(snap.b.map((b) => b.id)); for (const id of this.beams.keys()) if (!live.has(id)) this.beamStop(id); }
}
