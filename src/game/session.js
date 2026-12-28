// A running match on screen: steps the simulation at a fixed rate, feeds the 3D view, HUD,
// audio and dialogue, records player inputs, and can rebuild any moment of the match by
// re-simulating from the seed (replays and the Reel Studio use this).
import { Match } from '../sim/match.js';
import { DT } from '../sim/util.js';
import { HumanController } from './human.js';
import { DialogueDirector } from './dialogue.js';
import { HUD } from '../ui/hud.js';
import { detectHighlights } from '../sim/highlights.js';
import { toWorld, BTN } from '../input/input.js';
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
    this.log = this.replay ? this.replay.inputs : this.slots.map(() => []);
    m.slots.forEach((s, i) => {
      if (s.control === 'human' || s.control === 'remote') m.setController(i, new HumanController(m.fighters[i], m.world, () => this.inputFor(i)));
    });
    const info = { defs: m.sourceDefs, teams: m.settings.teams, sizes: m.slots.map((s) => s.handicap?.size ?? 1), arena: m.arena };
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
    this.frameInput = {}; this.pending = {};
    this.firstStepOfFrame = true;
    this.introT = 0;
    this.push(m.snapshot(), m.eventLog.slice());
    if (this.audio) { this.audio.stopAllBeams(); this.audio.setMusic(true, 0.5); this.audio.ambience(true); }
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
    this.view.push(snap, events);
    this.dialogue.track(snap);
    const ctx = this.view.ctx;
    for (const e of events) {
      this.hud.onEvent(e, snap, ctx);
      this.dialogue.onEvent(e);
      if (this.audio) {
        this.audio.onEvent(e, (x, z) => this.pan(x, z));
        if (e.type === 'roundStart') this.audio.setMusic(true, 0.8);
        if (e.type === 'fightStart') this.audio.setMusic(true, this.match.round >= 3 || e.sudden ? 1.4 : 1);
        if (e.type === 'matchEnd') this.audio.setMusic(true, 0.5);
        if (e.type === 'explosion' && e.sub === 'lightning') this.audio.thunder();
      }
      if (this.o.onSimEvent) this.o.onSimEvent(e);
    }
    if (this.audio) this.audio.syncBeams(snap);
  }
  pan(x, z) { const p = this.view.project(x, 1, z); return p ? Math.max(-0.8, Math.min(0.8, (p.x / this.view.size.w) * 2 - 1)) : 0; }

  simStep() {
    const m = this.match, k = m.eventLog.length;
    m.step(DT);
    this.step++;
    this.firstStepOfFrame = false;
    return m.eventLog.slice(k);
  }

  // per rendered frame
  tick(dt, inputState) {
    const m = this.match;
    this.frameInput = inputState || {};
    this.firstStepOfFrame = true;
    // camera look (mouse / right stick) and lock-on toggle for the follow camera
    const fd = this.o.followDev, fi = fd && this.frameInput[fd];
    if (fi && !this.paused) { this.view.director.lookInput(fi, dt); if (fi.pressed & BTN_LOCK) this.view.director.toggleLock(); }
    for (const [dev, st] of Object.entries(this.frameInput)) this.pending[dev] = this.paused ? 0 : (this.pending[dev] || 0) | st.pressed;
    if (!this.paused && !m.done) {
      this.acc += dt * this.view.director.timeScale * this.speed;
      let n = 0;
      while (this.acc >= DT && n < this.maxSteps && !m.done) {
        const ev = this.simStep();
        this.push(m.snapshot(), ev);
        this.acc -= DT; n++;
      }
      if (n === this.maxSteps) this.acc = 0;
    }
    if (m.phase === 'intro') this.introT += dt * (this.paused ? 0 : 1);
    this.view.frame(this.paused ? 0 : dt, Math.min(1, this.acc / DT));
    if (m.done && !this.ended) { this.ended = true; if (this.o.onEnd) this.o.onEnd(this.result()); }
  }

  drawHud(g, W, H, extra = {}) {
    const t = this.match.time;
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
    const m0 = this.match;
    if (t < m0.time - 1e-6) {
      if (!this.replay) this.replay = { inputs: this.log };
      this.build();
    }
    const m = this.match;
    let last = [];
    while (m.time < t - 1e-6 && !m.done) {
      const ev = this.simStep();
      if (t - m.time < 0.05) last = ev;
    }
    this.view.prev = null;
    this.push(m.snapshot(), last);
    this.view.director.cut(null); this.view.director.shot = null; this.view.director.snapNext = true;
    this.acc = 0; this.ended = m.done;
  }

  end() { if (this.audio) { this.audio.stopAllBeams(); } }
}
