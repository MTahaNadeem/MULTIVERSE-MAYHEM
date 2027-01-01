import { Cinema } from './cinema.js';
// A running match on screen: steps the simulation at a fixed rate, feeds the 3D view, HUD,
// audio and dialogue, records player inputs, and can rebuild any moment of the match by
// re-simulating from the seed (replays and the Reel Studio use this).
import { groundKind } from '../render/valley.js';
import { Match } from '../sim/match.js';
import { DT } from '../sim/util.js';
import { HumanController } from './human.js';
import { DialogueDirector } from './dialogue.js';
import { HUD } from '../ui/hud.js';
import { detectHighlights } from '../sim/highlights.js';
import { toWorld, BTN } from '../input/input.js';
import { genderOf } from '../render/autospec.js';
const BTN_LOCK = BTN.LOCK;

const EMPTY = { mx: 0, mz: 0, held: 0, pressed: 0 };

export class Session {
  // o: { slots, settings, view, audio, input, devices: [deviceId per slot], hudSettings,
  //      replay: { inputs } (re-simulate recorded inputs), attract: bool, remoteInput(side) }
  constructor(o) {
    this.o = o; this.view = o.view; this.audio = o.attract ? null : o.audio;
    this.slots = o.slots; this.settings = { ...o.settings };
    this.devices = o.devices || [];
    this.replay = o.replay || null;
    this.paused = false; this.speed = 1; this.acc = 0; this.done = false; this.ended = false;
    this.maxSteps = o.maxSteps ?? 10; // per rendered frame; a slow frame drops sim time past this
    this.build();
  }

  build() {
    const o = this.o;
    this.match = new Match(this.slots.map((s) => ({ ...s })), this.settings);
    this.settings.seed = this.match.settings.seed;
    const m = this.match;
    this.step = 0;
    this.cinema = new Cinema();
    this.log = this.replay ? this.replay.inputs : this.slots.map(() => []);
    m.slots.forEach((s, i) => {
      if (s.control === 'human' || s.control === 'remote') m.setController(i, new HumanController(m.fighters[i], m.world, () => this.inputFor(i)));
    });
    const info = { looks:this.settings.looks, defs: m.sourceDefs, teams: m.settings.teams, sizes: m.slots.map((s) => s.handicap?.size ?? 1), arena: m.arena };
    this.view.attach(info);
    this.view.director.playerCam = !!o.playerCam;
    this.view.director.follow = o.follow ?? -1;
    const names = m.sourceDefs.map((d) => d.name);
    let pn = 0;
    this.hud = new HUD({
      names, ids: m.sourceDefs.map((d) => d.id), teams: m.settings.teams, teamCount: m.teamCount, defs: m.sourceDefs,
      controls: m.slots.map((s) => s.control), devices: this.devices, bestOf: m.settings.bestOf,
      playerLabels: o.playerLabels || m.slots.map((s) => (s.control === 'human' ? 'P' + ++pn : s.control === 'remote' ? 'ONLINE' : '')),
      heights: m.sourceDefs.map((d, i) => (d.look?.height ?? 1) * (m.slots[i].handicap?.size ?? 1)),
    }, o.hudSettings);
    this.hud.followed = o.follow ?? -1;
    this.dialogue = new DialogueDirector({ ids: m.sourceDefs.map((d) => d.id), teams: m.settings.teams, seed: m.settings.seed });
    this.audio?.prepareCast?.(this.dialogue.info.ids);
    this.frameInput = {}; this.pending = {};
    this.firstStepOfFrame = true;
    this.introT = 0;
    this.push(m.snapshot(), m.eventLog.slice());
    if (this.audio) this.audio.stopAllBeams();
    // what each fighter sounds like: smaller fighters and women speak higher
    this.voices = m.sourceDefs.map((d) => (genderOf(d) === 'f' ? 1.72 : 1) / Math.pow(d.look?.height ?? 1, 1.6));
    this.who = (i) => { const f = this.view.cur?.f[i]; return f ? { x: f.x, z: f.z, pitch: this.voices[i] } : null; };
  }

  // input for one fighter at the current step: recorded (replay) or live, quantised and logged
  inputFor(side) {
    const step = this.step;
    if (this.replay) {
      const r = this.log[side]?.[step];
      return r ? { mx: r[0], mz: r[1], held: r[2], pressed: r[3] } : EMPTY;
    }
    let v;
    const slot = this.match.slots[side];
    if (slot.control === 'remote') v = this.o.remoteInput ? this.o.remoteInput(side, this.firstStepOfFrame) : EMPTY;
    else {
      const dev = this.devices[side], raw = this.frameInput[dev];
      if (!raw) v = EMPTY;
      else {
        const cf = this.view.director.controlFrame();
        const w = toWorld(raw.x, raw.y, cf.pos, cf.look);
        // presses wait here until a simulation step uses them (frames can run faster than 60 Hz)
        v = { mx: w.mx, mz: w.mz, held: raw.held, pressed: this.pending[dev] || 0 };
        this.pending[dev] = 0;
      }
    }
    (this.log[side] || (this.log[side] = []))[step] = [v.mx, v.mz, v.held, v.pressed];
    return v;
  }

  push(snap, events) {
    this.display = snap = this.cinema.capture(snap, events);
    this.view.push(snap, events);
    this.dialogue.track(snap);
    const ctx = this.view.ctx;
    for (const e of events) {
      this.hud.onEvent(e, snap, ctx);
      this.dialogue.onEvent(e);
      if (this.audio) {
        this.audio.onEvent(e, (x, z) => this.pan(x, z), this.who);
        if (e.type === 'fightStart' && (this.match.round >= 3 || e.sudden)) this.audio.heat = 0.8;
        if (e.type === 'explosion' && e.sub === 'lightning') this.audio.thunder();
      }
      if (this.o.onSimEvent) this.o.onSimEvent(e);
    }
    if (this.audio) this.audio.syncBeams(snap);
    if(!this.paused)this.audio?.dialogue?.(this.dialogue.lines,snap.t);
  }
  pan(x, z) { const p = this.view.project(x, 1, z); return p ? Math.max(-0.8, Math.min(0.8, (p.x / this.view.size.w) * 2 - 1)) : 0; }

  simStep() {
    const m = this.match, k = m.eventLog.length;
    m.step(DT);
    this.step++;
    this.firstStepOfFrame = false;
    return m.eventLog.slice(k);
  }

  // Jump past the opening. The steps still run, so the match and its replay stay the same.
  skipIntro() {
    const m = this.match; if (m.phase !== 'intro' || this.o.remoteInput) return false;
    const ev = []; while (m.phase === 'intro') ev.push(...this.simStep());
    this.push(m.snapshot(), ev); this.acc = 0; return true;
  }

  // per rendered frame
  tick(dt, inputState) {
    const m = this.match;
    this.frameInput = inputState || {}; this.dtLast = dt;
    this.firstStepOfFrame = true;
    // camera look (mouse / right stick) and lock-on toggle for the follow camera
    const fd = this.o.followDev, fi = fd && this.frameInput[fd];
    if (fi && !this.paused) { this.view.director.lookInput(fi, dt); if (fi.pressed & BTN_LOCK) this.view.director.toggleLock(); }
    for (const [dev, st] of Object.entries(this.frameInput)) this.pending[dev] = this.paused ? 0 : (this.pending[dev] || 0) | st.pressed;
    if(this.paused)this.audio?.stopLine?.();
    if (!this.paused && !m.done) {
      this.acc += dt * (this.display.cine?.rate ?? this.view.director.timeScale) * this.speed;
      let n = 0;
      while (this.acc >= DT && n < this.maxSteps && !m.done) {
        const ev = this.simStep();
        this.push(m.snapshot(), ev);
        this.acc -= DT; n++;
      }
      if (n === this.maxSteps) this.acc = 0;
    }
    if (m.phase === 'intro') this.introT += dt * (this.paused ? 0 : 1);
    // The host can send the current state before waiting on the GPU.
    this.o.beforeDraw?.();
    this.view.frame(this.paused ? 0 : dt, this.paused||m.done?1:Math.min(1, this.acc / DT));
    if (!this.paused) this.footsteps(m);
    if (m.done && !this.ended) { this.ended = true; if (this.o.onEnd) this.o.onEnd(this.result()); }
  }

  // One soft step for every stride on the ground, panned to where the fighter is on screen.
  footsteps(m) {
    if (!this.audio.step || !this.view.camera) return; const c = this.view.camera, e = c.matrixWorld.elements, S = this.strides || (this.strides = []);
    m.fighters.forEach((f, i) => {
      const p = f.pos, s = S[i] || (S[i] = { x: p.x, z: p.z, d: 0, y: p.y }), d = Math.hypot(p.x - s.x, p.z - s.z), air = p.y > 0.06; s.x = p.x; s.z = p.z;
      const k = 9 / (4 + Math.hypot(p.x - c.position.x, p.z - c.position.z)), pan = ((p.x - c.position.x) * e[0] + (p.z - c.position.z) * e[2]) / 9;
      if (s.air && !air) { this.audio.step(groundKind(p.x, p.z), pan, 2.2 * k); this.audio.cloth(pan, 1.4 * k); s.d = 0; } s.air = air;
      if (air || d > 1.2 || f.state === 'ko' || f.state === 'down') { s.d = 0; return; }
      s.d += d; const stride = d / Math.max(0.001, this.dtLast) > 5 ? 1.75 : 1.05; if (s.d > stride) { s.d = 0; this.audio.step(groundKind(p.x, p.z), pan, (stride > 1.5 ? 1.25 : 0.85) * k); if (stride > 1.5) this.audio.cloth(pan, 0.7 * k); }
    });
  }

  drawHud(g, W, H, extra = {}) {
    const t = this.match.time;
    if(this.playback?.clean){g.clearRect(0,0,W,H);return}
    this.hud.draw(g, W, H, this.view.snap || this.view.cur, this.view, {
      time: t, featured: this.view.director.featured, introT: this.introT, lines: this.dialogue.active(t), calm: this.view.director.playerCam, ...extra,
    });
  }

  result() {
    const m = this.match, s = m.summary();
    s.kos = s.ids.map(() => 0);
    for (const e of m.eventLog) if (e.type === 'ko' && e.by >= 0 && e.by !== e.side) s.kos[e.by]++;
    return {
      summary: s, highlights: detectHighlights(m.eventLog),
      replay: { slots: this.slots, settings: { ...this.settings }, inputs: this.log, steps: this.step, devices: this.devices },
    };
  }

  // Rebuild the match state at time `t` by re-simulating (fast, no rendering), then resume.
  seek(t) {
    this.audio?.resetDialogue?.();
    const m0 = this.match;
    if (t < m0.time - 1e-6) {
      if (!this.replay) this.replay = { inputs: this.log };
      this.build();
    }
    const m = this.match;
    let last = [];
    while (m.time < t - 1e-6 && !m.done) {
      const ev = this.simStep();
      if (m.time >= t - 1e-6 || m.done) last = ev;
      else if(ev.length || m.time>=t-5){
        const snap=m.snapshot();
        if(m.time>=t-5 || ev.some(e=>e.type==='roundEnd'||e.type==='roundStart'))this.cinema.capture(snap,ev);
        this.dialogue.track(snap);
        for(const e of ev)this.dialogue.onEvent(e);
      }
    }
    this.view.vfx.clear();
    this.push(m.snapshot(), last);
    this.view.prev=this.view.cur;
    this.introT=Math.min(m.time,this.settings.introTime||0);
    this.view.director.cut(null); this.view.director.shot = null; this.view.director.snapNext = true;
    this.acc = 0; this.ended = m.done;
  }

  end() { if (this.audio) { this.audio.stopAllBeams(); } }
}
