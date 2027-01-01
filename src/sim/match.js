import {forecastCode} from '../data/climate.js';
import { ringDamage } from './combat.js';
// Match flow: intro -> countdown -> fight -> round end -> ... -> match end.
// Two to eight fighters on two or more teams: 1v1, 2v2, free-for-all, co-op against AI.
// A round ends when only one team has fighters standing (or the timer runs out: most team
// health wins). Draws go to sudden death, sudden-death draws to a tiebreak.
import { World } from './world.js';
import { Fighter } from './fighter.js';
import { AIController } from './ai.js';
import { makeRng, angleTo, TAU } from './util.js';
import { ARENAS } from '../data/arenas.js';

export const MODES = { balanced: 'Balanced', power: 'Power Scaling', chaos: 'Chaos' };
export const MAX_FIGHTERS = 8;

export function normalizeDef(def, mode) {
  const d = JSON.parse(JSON.stringify(def));
  if (mode !== 'power') {
    const s = d.stats;
    d.stats = { ...s, hp: 1000, power: s.balance ?? 1, defense: 1, speed: 6.2 + (s.speed - 6.2) * 0.35, intelligence: 0.7, reaction: 0.7, energyRegen: 6.3 };
  }
  return d;
}

// Accepts slots: [{ def, team, control: 'ai'|'human'|'remote', difficulty, handicap, personality }].
// Team ids may be any values; they are renumbered 0..T-1 in order of first appearance.
export function normalizeSlots(slots) {
  const map = new Map();
  const out = slots.map((s, i) => ({ control: 'ai', difficulty: 'normal', ...s, team: s.team ?? i }));
  for (const s of out) if (!map.has(s.team)) map.set(s.team, map.size);
  for (const s of out) s.team = map.get(s.team);
  return { slots: out, teamCount: map.size };
}

export class Match {
  // new Match(slots, settings)       any line-up
  // new Match(defA, defB, settings)  1v1 shorthand (settings.difficulty / control are 2-arrays)
  constructor(a, b, c) {
    let slots, settings;
    if (Array.isArray(a)) { slots = a; settings = b || {}; }
    else {
      settings = c || {};
      const diff = settings.difficulty || ['normal', 'normal'], ctrl = settings.control || ['ai', 'ai'];
      slots = [{ def: a, team: 0, control: ctrl[0], difficulty: diff[0] }, { def: b, team: 1, control: ctrl[1], difficulty: diff[1] }];
    }
    const norm = normalizeSlots(slots);
    if (norm.slots.length < 2 || norm.slots.length > MAX_FIGHTERS) throw new Error(`A match needs 2-${MAX_FIGHTERS} fighters`);
    if (norm.teamCount < 2) throw new Error('A match needs at least two teams');
    this.slots = norm.slots; this.teamCount = norm.teamCount;
    this.settings = {
      mode: 'balanced', bestOf: 3, roundTime: 90, seed: (Math.random() * 1e9) | 0,
      arena: 'valley', introTime: 6.5, ...settings,
      difficulty: this.slots.map((s) => s.difficulty), control: this.slots.map((s) => s.control), teams: this.slots.map((s) => s.team),
    };
    const s = this.settings;
    this.forecast=forecastCode(s);
    this.rng = makeRng(s.seed);
    this.arena = ARENAS.find((x) => x.id === s.arena && x.ready) || ARENAS[0];
    this.world = new World(this.arena, this.rng, s);
    this.sourceDefs = this.slots.map((x) => x.def);
    this.defs = this.slots.map((x) => normalizeDef(x.def, s.mode));
    this.world.fighters = this.defs.map((d, i) => new Fighter(this.world, d, i, { team: this.slots[i].team, handicap: this.slots[i].handicap, control: this.slots[i].control }));
    this.fighters = this.world.fighters;
    this.controllers = this.slots.map((x, i) => (x.control === 'ai' ? new AIController(this.fighters[i], this.world, { difficulty: x.difficulty, personality: x.personality }) : null));
    this.round = 0; this.wins = new Array(this.teamCount).fill(0); this.phase = 'intro'; this.phaseT = 0;
    this.roundLeft = s.roundTime; this.rounds = []; this.done = false; this.winner = -1;
    this.suddenDeath = false; this.pendingSudden = false; this.lastCount = null;
    this.eventLog = []; this.cursor = 0; this.time = 0;
    this.place();
    for (const f of this.fighters) f.setState('intro');
    this.world.phase = 'intro';
    this.world.emit('matchStart', { a: this.sourceDefs[0].id, b: this.sourceDefs[1].id, ids: this.sourceDefs.map((d) => d.id), teams: this.settings.teams });
    this.world.emit('introStart', { dur: s.introTime });
    if (s.introTime <= 0) this.startRound(false);
  }

  get needed() { return Math.ceil(this.settings.bestOf / 2); }
  setController(i, c) { this.controllers[i] = c; }
  members(team) { return this.fighters.filter((f) => f.team === team); }
  teamHp(team) {
    let hp = 0, max = 0;
    for (const f of this.fighters) if (f.team === team) { hp += f.hp; max += f.maxHp; }
    return max ? hp / max : 0;
  }

  // Spawn points: the arena's own pair for 1v1, otherwise teams spread evenly around the
  // centre with team-mates side by side.
  spawnPoints() {
    const F = this.fighters, T = this.teamCount, sp = this.arena.spawns;
    if (F.length === 2 && sp && sp.length >= 2) return [{ p: sp[0], face: angleTo(sp[0], sp[1]) }, { p: sp[1], face: angleTo(sp[1], sp[0]) }];
    const out = new Array(F.length);
    const r = T > 2 ? 7 : 6.5;
    for (let t = 0; t < T; t++) {
      const mem = F.filter((f) => f.team === t);
      const a = (TAU * t) / T;
      const ux = -Math.cos(a), uz = Math.sin(a);
      mem.forEach((f, k) => {
        const off = (k - (mem.length - 1) / 2) * 2.3;
        const p = this.world.clampToArena(ux * r - uz * off, uz * r + ux * off, 1.5);
        out[f.side] = { p, face: angleTo(p, { x: 0, z: 0 }) };
      });
    }
    return out;
  }

  place(hpFrac = 1) {
    const pts = this.spawnPoints();
    this.fighters.forEach((f, i) => { f.reset(pts[i].p, pts[i].face, hpFrac); f.target = null; f.lastDealtAt = this.world.time; });
  }

  startRound(sudden) {
    if (!sudden) this.round++;
    this.suddenDeath = sudden;
    this.world.resetRound();
    this.place(sudden ? 0.25 : 1);
    this.hold=this.fighters.map(()=>0);this.zone=0;this.stageNo=1;
    if(this.round===1&&!sudden&&this.settings.startHP){
      this.fighters.forEach((f,i)=>f.hp=f.maxHp*(this.settings.startHP[i]??1));
    }
    this.roundLeft = sudden ? 30 : this.settings.roundTime;
    this.world.dmgMult = sudden ? 1.5 : 1;
    this.world.round = this.round; this.world.roundLeft = this.roundLeft;
    this.phase = 'countdown'; this.phaseT = 0; this.world.phase = 'countdown'; this.lastCount = null;
    this.world.emit('roundStart', { round: this.round, sudden });
  }

  step(dt) {
    this.time += dt; this.phaseT += dt;
    const w = this.world, s = this.settings;
    if (this.phase === 'intro' && this.phaseT >= s.introTime) this.startRound(false);
    else if (this.phase === 'countdown') {
      const n = 3 - Math.floor(this.phaseT);
      if (n > 0 && n !== this.lastCount) { this.lastCount = n; w.emit('countdown', { n }); }
      if (this.phaseT >= 3) { this.phase = 'fight'; w.phase = 'fight'; this.phaseT = 0; w.emit('fightStart', { round: this.round, sudden: this.suddenDeath }); }
    }
    if (this.phase === 'fight') {
      if (s.training) this.practice(dt); else this.roundLeft -= dt;
      w.roundLeft = this.roundLeft;
      for (const c of this.controllers) if (c) c.update(dt);
    }
    w.step(dt);
    if (this.phase === 'fight') {
      this.objective(dt);
      if(this.phase==='fight')this.checkRoundEnd();
    }
    else if (this.phase === 'roundEnd' && this.phaseT >= 3.6) this.afterRound();
    else if (this.phase === 'matchEnd' && this.phaseT >= 5.5 && !this.done) { this.done = true; w.emit('matchDone', { winner: this.winner }); }
    for (; this.cursor < w.events.length; this.cursor++) {
      const e = w.events[this.cursor];
      for (const c of this.controllers) if (c && c.onEvent) c.onEvent(e);
      this.eventLog.push(e);
    }
    if (w.events.length > 4000) { w.events = []; this.cursor = 0; }
  }

  // Training: no clock, no knock-out, and everything refills once nobody has been hit for a moment.
  practice(dt) {
    for (const f of this.fighters) {
      if (this.world.time - f.lastHitAt > 1.6) f.hp = Math.min(f.maxHp, f.hp + f.maxHp * dt * 0.8);
      f.energy = Math.min(100, f.energy + 40 * dt); f.ult = Math.min(100, f.ult + 25 * dt);
    }
  }

  objective(dt){
    const w=this.world,rule=this.settings.rule;
    if(rule==='hill'){
      this.zone=4;
      const inside=this.fighters.filter(f=>f.state!=='ko'&&Math.hypot(f.pos.x,f.pos.z)<=4);
      if(inside.length===1){
        const i=inside[0].side;
        this.hold[i]+=dt;
        if(this.hold[i]>=15)return this.endRound(inside[0].team,'HILL');
      }
      if(this.roundLeft<=0){
        const best=Math.max(...this.hold);
        if(this.hold.filter(x=>x===best).length===1)this.endRound(this.hold.indexOf(best),'HILL');
      }
    }else if(rule==='last'){
      this.zone=Math.max(1.5,w.R-this.phaseT*.25);
      for(const f of this.fighters)if(f.state!=='ko'&&Math.hypot(f.pos.x,f.pos.z)>this.zone)ringDamage(w,f,dt);
    }else if(rule==='raid'){
      const boss=this.fighters.at(-1);
      if(boss.hp>0 && this.stageNo<3 && boss.hp/boss.maxHp<=(this.stageNo===1?.7:.35)){
        this.stageNo++;boss.basePower*=1.18;
        w.addZone({kind:'shockwave',owner:boss,x:boss.pos.x,z:boss.pos.z,t:0,dur:1.6,radius:22,dmg:190,
          tags:['physical','heavy'],hit:new Set(),color:'#ff904c',ult:true});
      }
    }
  }

  checkRoundEnd() {
    const standing = new Set();
    for (const f of this.fighters) if (f.state !== 'ko') standing.add(f.team);
    if (standing.size <= 1) return this.endRound(standing.size === 1 ? [...standing][0] : -1, 'KO');
    if (this.roundLeft <= 0) {
      const hp = [...new Array(this.teamCount).keys()].map((t) => this.teamHp(t));
      const order = hp.map((v, t) => [v, t]).sort((x, y) => y[0] - x[0]);
      this.endRound(order[0][0] - order[1][0] < 0.005 ? -1 : order[0][1], 'TIME');
    }
  }

  tiebreak() {
    const T = this.teamCount;
    const hp = [...new Array(T).keys()].map((t) => this.teamHp(t));
    const dmg = [...new Array(T).keys()].map((t) => this.members(t).reduce((a, f) => a + f.stats.dmgDealt, 0));
    if (T === 2) return hp[0] !== hp[1] ? (hp[0] > hp[1] ? 0 : 1) : dmg[0] !== dmg[1] ? (dmg[0] > dmg[1] ? 0 : 1) : this.rng() < 0.5 ? 0 : 1;
    const best = Math.max(...hp);
    let tied = hp.map((v, t) => t).filter((t) => hp[t] === best);
    if (tied.length > 1) { const bd = Math.max(...tied.map((t) => dmg[t])); tied = tied.filter((t) => dmg[t] === bd); }
    return tied.length === 1 ? tied[0] : tied[Math.floor(this.rng() * tied.length)];
  }

  endRound(winner, method) {
    const w = this.world;
    const elapsed = (this.suddenDeath ? 30 : this.settings.roundTime) - Math.max(0, this.roundLeft);
    if (winner === -1 && !this.suddenDeath) {
      this.rounds.push({ round: this.round, winner: -1, method: 'DRAW', time: elapsed });
      this.pendingSudden = true;
      this.phase = 'roundEnd'; w.phase = 'roundEnd'; this.phaseT = 0;
      w.emit('roundEnd', { round: this.round, winner: -1, method: 'DRAW', wins: [...this.wins], final: false, winners: [] });
      return;
    }
    if (winner === -1) { winner = this.tiebreak(); method = 'TIEBREAK'; }
    this.wins[winner]++;
    const win = this.members(winner), lose = this.fighters.filter((f) => f.team !== winner);
    const cb = win.find((f) => f.flags.low && (f.flags.lowOpp ?? 0) > 0.5);
    const comeback = !!cb;
    this.rounds.push({ round: this.round, winner, method: (this.suddenDeath ? 'SUDDEN DEATH ' : '') + method, time: elapsed, comeback, hpLeft: this.teamHp(winner) });
    for (const f of win) if (f.state !== 'ko') f.setState('victory');
    for (const f of lose) if (f.state !== 'ko') f.setState('defeat');
    this.phase = 'roundEnd'; w.phase = 'roundEnd'; this.phaseT = 0;
    const final = this.wins[winner] >= this.needed;
    w.emit('roundEnd', { round: this.round, winner, method, wins: [...this.wins], final, comeback, sudden: this.suddenDeath, winners: win.map((f) => f.side) });
    if (comeback) w.emit('comeback', { side: cb.side, team: winner });
    const sv = win.find((f) => f.flags.nearDeath);
    if (sv) w.emit('survival', { side: sv.side, team: winner });
  }

  afterRound() {
    if (this.pendingSudden) { this.pendingSudden = false; return this.startRound(true); }
    const champ = this.wins.findIndex((v) => v >= this.needed);
    if (champ >= 0) {
      this.winner = champ;
      this.phase = 'matchEnd'; this.world.phase = 'matchEnd'; this.phaseT = 0;
      for (const f of this.members(champ)) if (f.state !== 'ko') f.setState('victory');
      this.world.emit('matchEnd', { winner: this.winner, winners: this.members(champ).map((f) => f.side) });
      return;
    }
    this.startRound(false);
  }

  snapshot() {
    const s = this.world.snapshot();
    s.wx=this.forecast;
    s.round = this.round; s.wins = [...this.wins]; s.timer = this.roundLeft; s.mp = this.phase; s.pt = this.phaseT; s.sd = this.suddenDeath;
    s.teams = this.teamCount;
    const {rule,banner}=this.settings;
    if(banner)s.objective={rule,banner,r:this.zone||0,stage:this.stageNo||1,
      scores:rule==='hill'?this.hold?.map(t=>Math.floor(t*10)/10):undefined};
    return s;
  }

  summary() {
    return {
      winner: this.winner, wins: [...this.wins], teamCount: this.teamCount, teams: this.fighters.map((f) => f.team),
      rounds: this.rounds.map((r) => ({ ...r })), duration: this.time,
      ids: this.sourceDefs.map((d) => d.id), names: this.sourceDefs.map((d) => d.name),
      stats: this.fighters.map((f) => ({ ...f.stats, hpLeft: f.hp, maxHp: f.maxHp })),
      settings: { ...this.settings },
    };
  }
}
