// Utility-based combat AI.
// Two layers run every step:
//   1. Reactive: threats the AI has actually perceived (after its reaction delay) get one
//      skill-rolled response each: block, parry timing, dodge, defensive ability, escape, clash.
//   2. Deliberative: every think interval each candidate action is scored from distance, health,
//      stamina, energy, cooldowns, enemy state, cover, the opponent model and personality,
//      then the best one runs (with personality noise, mistakes and anti-repeat penalties).
// The AI only sees opponents through world.observe(), i.e. delayed by its reaction time.
// With more than two fighters it picks a target (threat, health, distance, team focus), still
// watches every nearby enemy for incoming attacks, and keeps space from its team-mates.
import { len2, angleTo, norm, clamp, closestApproach, wrapAngle } from './util.js';
import { MOVES, COMBO_STRINGS } from './moves.js';

export const PERSONALITIES = {
  AGGRESSIVE:    { aggr: 1.5, def: 0.6, range: 0.6, rand: 0.15, taunt: 0.35, adapt: 0.4, risk: 1.2, prefDist: 1.5 },
  DEFENSIVE:     { aggr: 0.75, def: 1.6, range: 0.9, rand: 0.1, taunt: 0.2, adapt: 0.7, risk: 0.6, prefDist: 2.6 },
  TACTICAL:      { aggr: 1.1, def: 1.1, range: 1.2, rand: 0.1, taunt: 0.2, adapt: 0.9, risk: 0.8, prefDist: 4.0 },
  UNPREDICTABLE: { aggr: 1.1, def: 0.9, range: 1.0, rand: 0.65, taunt: 0.6, adapt: 0.5, risk: 1.1, prefDist: 3.0 },
  ARROGANT:      { aggr: 1.2, def: 0.7, range: 1.0, rand: 0.25, taunt: 1.6, adapt: 0.3, risk: 1.5, prefDist: 2.6 },
  ADAPTIVE:      { aggr: 1.0, def: 1.0, range: 1.0, rand: 0.15, taunt: 0.3, adapt: 1.8, risk: 0.9, prefDist: 3.0 },
};

export const DIFFICULTY = {
  easy:      { reaction: 0.42, mistake: 0.28, block: 0.35, dodge: 0.30, parry: 0.04, combo: 0.35, think: 0.30, aim: 0.55 },
  normal:    { reaction: 0.30, mistake: 0.16, block: 0.55, dodge: 0.50, parry: 0.14, combo: 0.60, think: 0.22, aim: 0.75 },
  hard:      { reaction: 0.22, mistake: 0.09, block: 0.70, dodge: 0.65, parry: 0.27, combo: 0.80, think: 0.16, aim: 0.88 },
  expert:    { reaction: 0.17, mistake: 0.05, block: 0.80, dodge: 0.75, parry: 0.40, combo: 0.90, think: 0.12, aim: 0.95 },
  legendary: { reaction: 0.13, mistake: 0.025, block: 0.88, dodge: 0.85, parry: 0.55, combo: 0.97, think: 0.10, aim: 1.0 },
};

const BUFF_OF = { speed: 'speed', invisibility: 'invis', shield: 'shield', flight: 'flight', regen: 'regen', reflect: 'reflect', absorb: 'absorb' };
const MOVE_PLANS = new Set(['approach', 'retreat', 'circle', 'cover', 'reposition', 'pickup', 'escape', 'hold']);

export class AIController {
  constructor(f, world, opts = {}) {
    this.f = f; this.w = world; this.rng = world.rng;
    this.P = PERSONALITIES[opts.personality || f.def.personality] || PERSONALITIES.ADAPTIVE;
    this.pname = opts.personality || f.def.personality || 'ADAPTIVE';
    const D = { ...(DIFFICULTY[opts.difficulty] || DIFFICULTY.normal) };
    // Power Scaling mode: the fighter's own reaction / intelligence stats tune the difficulty.
    D.reaction *= 1.25 - 0.45 * clamp(f.reactionStat ?? 0.7, 0, 1);
    D.mistake *= 1.4 - 0.7 * clamp(f.intelligence ?? 0.7, 0, 1);
    this.D = D;
    f.aimSkill = D.aim * (0.85 + 0.15 * (f.intelligence ?? 0.7));
    this.thinkT = 0;
    this.plan = { type: 'approach', until: 0, curve: 0 };
    this.handled = new Set(); this.pending = [];
    this.model = { melee: 1, projectile: 1, block: 0.6, dodge: 0.6, zone: 0.6, grab: 0.3 };
    this.recent = []; this.retreatTime = 0; this.circleDir = this.rng() < 0.5 ? 1 : -1;
    this.focus = null; this.focusT = 0; this.tauntCd = 5; this.stillT = 0;
    this.lastSeen = null; this.decision = 'start'; this.decisions = {};
    this.retargetT = 0; this.attackers = new Map(); this.lastTarget = null;
  }

  freq(k) { let s = 0; for (const v of Object.values(this.model)) s += v; return this.model[k] / (s || 1); }
  bump(k, v = 1) { this.model[k] = (this.model[k] || 0) + v; }

  onEvent(e) {
    const src = e.side >= 0 ? this.w.fighters[e.side] : null;
    if (e.type === 'hit' && e.tgt === this.f.side && src && src !== this.f) this.attackers.set(e.side, e.t);
    if (src && src.team !== this.f.team) {
      if (e.type === 'attackStart') this.bump(e.move === 'grab' ? 'grab' : 'melee');
      else if (e.type === 'projectileSpawn') this.bump('projectile', e.kind === 'droneShot' ? 0.2 : 1);
      else if (e.type === 'beamStart') this.bump('projectile', 1.5);
      else if (e.type === 'zoneStart') this.bump('zone');
      else if (e.type === 'dodge') this.bump('dodge');
      else if (e.type === 'block') this.bump('block');
    }
  }

  // ---------------------------------------------------------------------------------------
  update(dt) {
    const f = this.f, w = this.w;
    for (const k in this.model) this.model[k] = Math.max(0.05, this.model[k] * Math.exp(-dt / 15));
    this.tauntCd -= dt;
    if (w.phase !== 'fight' || f.state === 'ko') { f.intent.mx = f.intent.mz = 0; f.faceYaw = null; return; }
    const opp = this.chooseTarget();
    if (!opp) return;
    f.target = opp;
    if (opp !== this.lastTarget) { this.lastTarget = opp; this.lastSeen = null; this.focus = null; }
    let react = this.D.reaction * (0.85 + 0.3 * this.rng());
    if (opp.buffs.invis) react *= 1.8;
    if (f.buffs.dilated) react /= f.buffs.dilated.factor;
    this.react = react;
    const obs = w.observe(opp.side, react);
    if (!obs) return;
    if (!obs.invis || !this.lastSeen) this.lastSeen = { x: obs.x, y: obs.y, z: obs.z };
    const seen = obs.invis
      ? { x: this.lastSeen.x + Math.sin(w.time * 1.7) * 1.2, y: this.lastSeen.y, z: this.lastSeen.z + Math.cos(w.time * 1.3) * 1.2 }
      : { x: obs.x, y: obs.y, z: obs.z };

    // Clones: a less intelligent fighter sometimes locks onto a decoy.
    const decoys = w.clones.filter((c) => c.owner === opp && !c.dead);
    if (decoys.length && w.time > this.focusT) {
      this.focusT = w.time + 1.2;
      this.focus = this.rng() < 0.3 + 0.6 * (f.intelligence ?? 0.7) ? null : decoys[Math.floor(this.rng() * decoys.length)];
    }
    if (this.focus && this.focus.dead) this.focus = null;
    const tgt = this.focus ? this.focus.pos : seen;
    this.target = tgt;
    f.faceYaw = angleTo(f.pos, tgt);

    const ctx = this.context(obs, seen, tgt);
    this.ctx = ctx;

    // scheduled reactions (timed parries, delayed dodges)
    if (this.pending.length) {
      const due = this.pending.filter((p) => p.at <= w.time);
      if (due.length) { this.pending = this.pending.filter((p) => p.at > w.time); for (const p of due) p.fn(); }
    }
    this.reactive(obs, ctx);

    this.thinkT -= dt;
    if (this.thinkT <= 0 && f.canAct()) {
      this.thinkT = this.D.think * (0.8 + 0.4 * this.rng());
      this.decide(ctx);
    }
    this.move(ctx, dt);

    // Watchdog against frozen AI.
    if (f.canAct() && len2(f.vel.x, f.vel.z) < 0.25) this.stillT += dt; else this.stillT = 0;
    if (this.stillT > 2.5) { this.stillT = 0; this.setPlan('approach', 1.2); w.emit('aiWatchdog', { side: f.side }); }
  }

  // Target choice (no dice rolls: same inputs, same pick). Kept for a while to avoid flip-flopping.
  chooseTarget() {
    const f = this.f, w = this.w;
    const enemies = w.enemiesOf(f);
    if (enemies.length <= 1) return enemies[0] || w.targetOf(f);
    const cur = f.target && f.target.state !== 'ko' && f.target.team !== f.team ? f.target : null;
    if (cur && w.time < this.retargetT) return cur;
    this.retargetT = w.time + 0.9;
    const allies = w.alliesOf(f);
    let best = null, bs = -Infinity;
    for (const e of enemies) {
      const o = w.observe(e.side, this.D.reaction) || { x: e.pos.x, z: e.pos.z, hp: e.hp, maxHp: e.maxHp, invis: false };
      const hpR = o.hp / o.maxHp;
      let sc = -len2(o.x - f.pos.x, o.z - f.pos.z) * 0.22;
      sc += (1 - hpR) * (this.pname === 'TACTICAL' ? 1.4 : 0.7);
      if (this.pname === 'ARROGANT') sc += hpR * 0.6;
      const hit = this.attackers.get(e.side);
      if (hit !== undefined && w.time - hit < 3) sc += 0.6 + 0.4 * this.P.adapt;
      if (e.target === f) sc += 0.35;
      else if (e.target && e.target.state !== 'ko') sc += 0.45 * (0.6 + 0.4 * this.P.adapt); // busy with someone else
      for (const a of allies) if (a.target === e) sc += 0.3;
      // Free-for-all: don't join a pile-on other teams already started (you'd stand in their fight).
      for (const o of w.fighters) if (o !== f && o !== e && o.team !== f.team && o.state !== 'ko' && o.target === e) sc -= 0.4;
      if (e === cur) sc += 0.7;
      if (o.invis) sc -= 0.8;
      if (sc > bs) { bs = sc; best = e; }
    }
    return best;
  }

  // Enemies to watch for incoming attacks: the target (already observed) plus others nearby.
  watchList(opp, obs, ctx) {
    const f = this.f, w = this.w;
    const out = [{ e: opp, obs, ctx }];
    for (const e of w.enemiesOf(f)) {
      if (e === opp) continue;
      const o = w.observe(e.side, this.react);
      if (!o || o.invis || len2(o.x - f.pos.x, o.z - f.pos.z) > 12) continue;
      out.push({ e, obs: o, ctx: this.context(o, o, o) });
    }
    return out;
  }

  context(obs, seen, tgt) {
    const f = this.f, w = this.w;
    const d = len2(tgt.x - f.pos.x, tgt.z - f.pos.z);
    const dReal = len2(seen.x - f.pos.x, seen.z - f.pos.z);
    const st = obs.state;
    const vuln = st === 'hitstun' || st === 'frozen' || st === 'taunt' || st === 'down' ||
      (st === 'attack' && obs.phase === 'recovery') || (st === 'cast' && obs.fired);
    const enemyFlying = obs.tags.includes('flying');
    const dy = Math.abs(seen.y - f.pos.y);
    return {
      d, dReal, obs, vuln, st, dy,
      canMelee: dy < 1.3 || !!f.buffs.flight,
      enemyFlying,
      hpR: f.hp / f.maxHp, ehpR: obs.hp / obs.maxHp,
      charging: st === 'cast' && !obs.fired && obs.cast && obs.cast.castTime >= 0.3,
      los: !w.coverBetween(f.pos, { x: seen.x, y: seen.y, z: seen.z }),
      edge: len2(f.pos.x, f.pos.z) / w.R,
      minions: w.clones.some((c) => c.owner.team !== f.team) || w.drones.some((x) => x.owner.team !== f.team),
      crowd: this.crowd(),
      roundLeft: w.roundLeft ?? 90,
    };
  }

  crowd() {
    const f = this.f, w = this.w;
    let n = 0;
    for (const e of w.enemiesOf(f)) {
      const o = w.observe(e.side, this.react || this.D.reaction);
      if (o && len2(o.x - f.pos.x, o.z - f.pos.z) < 4.5) n++;
    }
    return n;
  }

  // ---- reactive layer ---------------------------------------------------------------------
  reactive(obs, ctx) {
    const f = this.f, w = this.w, D = this.D;
    const canRespond = f.canAct() || f.state === 'block';
    const watch = this.w.fighters.length > 2 ? this.watchList(this.lastTarget, obs, ctx) : [{ e: this.lastTarget, obs, ctx }];
    for (const { e, obs, ctx } of watch) {
      const tag = e.side + ':';
      // 1) melee wind-ups
      if (obs.state === 'attack' && obs.move && (obs.phase === 'startup' || obs.phase === 'active')) {
        const m = MOVES[obs.move];
        const facingMe = Math.abs(wrapAngle(angleTo(obs, f.pos) - obs.facing)) < 1.3;
        if (m && facingMe && ctx.dReal < m.reach + 1.4) {
          const id = 'm' + tag + obs.move + ':' + Math.round((obs.t - obs.mt) * 20);
          if (!this.handled.has(id)) {
            this.handled.add(id);
            if (canRespond) this.respondMelee(m, obs, ctx);
          }
        }
      }
      // 1b) a projectile cast winding up: react to the wind-up, not only to the shot
      const aimedAtMe = watch.length === 1 || Math.abs(wrapAngle(angleTo(obs, f.pos) - obs.facing)) < 0.6;
      if (obs.state === 'cast' && obs.cast && !obs.fired && obs.cast.tags.includes('projectile') && ctx.los && aimedAtMe) {
        const id = 'pc' + tag + Math.round((obs.t - obs.castT) * 20);
        if (!this.handled.has(id)) {
          this.handled.add(id);
          const ab = obs.cast;
          const tti = Math.max(0, ab.castTime - obs.castT - this.react) + ctx.dReal / (ab.speed || 20);
          if (canRespond) {
            this.anticipatedUntil = w.time + tti + 0.35;
            this.respondProjectile({ tags: ab.tags, dmg: ab.damage, kind: ab.mech === 'throwObject' ? 'rock' : 'orb', ult: false, vx: f.pos.x - obs.x, vz: f.pos.z - obs.z }, tti, ctx);
          }
        }
      }
    }
    // 2) projectiles we have had time to notice
    for (const p of w.projectiles) {
      const ownerF = p.owner.kind === 'fighter' ? p.owner : p.owner.owner;
      if (!ownerF || ownerF.team === f.team || p.t < this.react || this.handled.has(p.uid)) continue;
      if (this.anticipatedUntil && w.time < this.anticipatedUntil && p.kind !== 'droneShot') { this.handled.add(p.uid); continue; }
      const ca = closestApproach(p.x, p.z, p.vx, p.vz, f.pos.x, f.pos.z);
      if (ca.d < f.radius() + p.r + 0.45 && ca.t < 0.85) {
        this.handled.add(p.uid);
        if (canRespond) this.respondProjectile(p, ca.t, ctx);
      }
    }
    // 3) telegraphed areas (meteors, explosions, wells, enemy fields)
    for (const z of w.zones) {
      if ((z.owner && z.owner.team === f.team) || this.handled.has(z.uid) || z.t < this.react) continue;
      if (z.kind === 'portal' || z.kind === 'shockwave') continue;
      const d = len2(f.pos.x - z.x, f.pos.z - z.z);
      const R = (z.radius || 2) + f.radius() + 0.4;
      if (d > R) continue;
      this.handled.add(z.uid);
      const tti = z.kind === 'strike' ? z.delay - z.t : 0.6;
      if (canRespond || f.state === 'attack') this.respondZone(z, tti, d, R);
    }
    // 4) beams: charging at us, or already firing
    for (const { e, obs, ctx } of watch) {
      if (ctx.charging && obs.cast.mech === 'beam' && (watch.length === 1 || Math.abs(wrapAngle(angleTo(obs, f.pos) - obs.facing)) < 0.6)) {
        const id = 'bc' + e.side + ':' + Math.round((obs.t - obs.castT) * 10);
        if (!this.handled.has(id)) { this.handled.add(id); if (canRespond) this.respondBeamCharge(ctx); }
      }
    }
    for (const b of w.beams) {
      if (b.owner.team === f.team || this.handled.has(b.uid + 'f')) continue;
      if (b.t < this.react) continue;
      this.handled.add(b.uid + 'f');
      const rx = f.pos.x - b.ox, rz = f.pos.z - b.oz;
      const perp = Math.abs(rx * b.dz - rz * b.dx);
      if (perp < b.r + 1.2 && canRespond) this.sidestep(b.dx, b.dz, 0.9);
    }
    // 5) enemy ultimate start-up
    for (const { e, obs, ctx } of watch) {
      if (obs.state === 'cast' && obs.cast && obs.cast === e.ultimate && !obs.fired) {
        const id = 'u' + e.side + ':' + Math.round((obs.t - obs.castT) * 10);
        if (!this.handled.has(id)) { this.handled.add(id); if (canRespond) this.respondUlt(obs.cast, ctx); }
      }
    }
    if (this.handled.size > 400) this.handled = new Set([...this.handled].slice(-200));
  }

  respondMelee(m, obs, ctx) {
    const f = this.f, D = this.D, r = this.rng();
    if (r < D.mistake * 1.5) return this.note('ignored melee');
    const timeLeft = m.startup - obs.mt - this.react; // real time until the hit window opens
    const refl = this.slotOf('reflect');
    if (refl >= 0 && f.abilityReady(refl) && this.rng() < D.parry + 0.15) { f.startCast(refl); return this.note('mirror vs melee'); }
    if (m.unblockable) {
      if (this.rng() < D.dodge) { this.dodgeAway(obs); return this.note('dodge grab'); }
      return;
    }
    if (this.rng() < D.parry * (0.7 + 0.3 * this.P.def)) {
      const at = this.w.time + Math.max(0, timeLeft - 0.07);
      this.pending.push({ at, fn: () => { if (f.startBlock(0.35)) this.note('parry attempt'); } });
      return;
    }
    if (this.rng() < D.block * (0.55 + 0.35 * this.P.def)) { f.startBlock(m.heavy ? 0.7 : 0.5); return this.note('block'); }
    if (this.rng() < D.dodge && f.stamina > 25) { this.dodgeAway(obs); return this.note('dodge melee'); }
  }

  respondProjectile(p, tti, ctx) {
    const f = this.f, D = this.D;
    if (this.rng() < D.mistake) return this.note('ignored shot');
    if (f.state === 'block') return;
    const energy = p.tags.includes('energy');
    const tryCast = (mech, cond = true) => {
      const i = this.slotOf(mech);
      if (i >= 0 && cond && f.abilityReady(i)) { const at = this.w.time + Math.max(0, tti - 0.3); this.pending.push({ at, fn: () => f.startCast(i) }); return true; }
      return false;
    };
    const big = p.dmg >= 60 || p.kind === 'rock' || p.ult;
    const wantAbility = big || this.rng() < 0.35 * this.P.adapt;
    if (wantAbility) {
      if (this.rng() < 0.7 && tryCast('reflect')) return this.note('reflect');
      if (energy && this.rng() < 0.7 && tryCast('absorb')) return this.note('absorb');
      if (this.rng() < 0.4 * this.P.def && tryCast('shield', !f.buffs.shield)) return this.note('shield up');
    }
    if (this.rng() < D.dodge) {
      const at = this.w.time + Math.max(0, tti - 0.22);
      this.pending.push({ at, fn: () => this.sidestep(p.vx, p.vz, 1) });
      return this.note('dodge shot');
    }
    if (this.rng() < D.block * 0.8) { f.startBlock(tti + 0.25); return this.note('block shot'); }
  }

  respondZone(z, tti, d, R) {
    const f = this.f, D = this.D;
    if (this.rng() < D.mistake) return;
    this.plan = { type: 'escape', from: { x: z.x, z: z.z }, until: this.w.time + Math.max(0.5, tti + 0.3), curve: 0 };
    if (tti < 0.55 && f.canAct() && this.rng() < D.dodge) {
      const a = norm(f.pos.x - z.x, f.pos.z - z.z);
      f.startDodge(a.x || 1, a.z);
    } else if (z.ult && tti < 1.2) {
      const tp = this.slotOf('teleport');
      if (tp >= 0 && f.abilityReady(tp)) f.startCast(tp, { mode: 'away' });
    }
    this.note('escape area');
  }

  respondBeamCharge(ctx) {
    const f = this.f, r = this.rng();
    const beam = this.slotOf('beam');
    if (beam >= 0 && f.abilityReady(beam) && ctx.d < 18 && ctx.los && r < 0.75) { f.startCast(beam); return this.note('counter beam'); }
    if (ctx.d < 5.5 && r < 0.5 * this.P.aggr && f.startAttack('dashStrike')) return this.note('interrupt charge');
    const proj = this.f.abilities.findIndex((ab, i) => (ab.mech === 'projectile' || ab.mech === 'ice' || ab.mech === 'pull') && f.abilityReady(i));
    if (proj >= 0 && ctx.los && r < 0.75) { f.startCast(proj); return this.note('shoot the charger'); }
    const cover = this.coverSpot(ctx);
    if (cover) { this.plan = { type: 'cover', spot: cover, until: this.w.time + 1.8 }; return this.note('take cover'); }
    const dir = norm(ctx.obs.x - f.pos.x, ctx.obs.z - f.pos.z);
    this.plan = { type: 'circle', until: this.w.time + 1.4 };
    this.circleDir = this.rng() < 0.5 ? 1 : -1;
    this.note('strafe beam');
  }

  respondUlt(u, ctx) {
    const f = this.f;
    if (this.rng() < this.D.mistake) return;
    const far = (r) => this.plan = { type: 'escape', from: { x: ctx.obs.x, z: ctx.obs.z }, until: this.w.time + 1.6 };
    if (u.mech === 'aoe' || (u.mech === 'fireExplosion' && u.target === 'self')) {
      far();
      const tp = this.slotOf('teleport');
      if (tp >= 0 && f.abilityReady(tp)) f.startCast(tp, { mode: 'away' });
      return this.note('run from ult');
    }
    if (u.mech === 'flurry') { if (this.rng() < this.D.block) { f.startBlock(0.9); return this.note('block flurry'); } }
    if (u.mech === 'projectile' || u.mech === 'beam') {
      for (const m of ['reflect', 'absorb', 'shield']) { const i = this.slotOf(m); if (i >= 0 && f.abilityReady(i)) { f.startCast(i); return this.note('defend ult'); } }
    }
  }

  // ---- deliberative layer -----------------------------------------------------------------
  decide(ctx) {
    const f = this.f, w = this.w, P = this.P, D = this.D, obs = ctx.obs;
    const opts = [];
    const add = (name, s, exec) => { if (s > 0) opts.push({ name, s, exec }); };
    const d = ctx.d, sc = f.scale();
    const reach = 1.5 * (sc > 1 ? 1 + (sc - 1) * 0.8 : sc);
    const stale = w.timeSinceHit > 6 ? 0.6 : 0;
    const losing = ctx.ehpR > ctx.hpR + 0.1 && ctx.roundLeft < 25 ? 0.5 : 0;
    // With more than two fighters, someone who has not dealt damage for a while gets pushed in
    // (no camping at the edge while everyone else fights).
    const idle = w.fighters.length > 2 && w.time - (f.lastDealtAt ?? 0) > 7 ? 0.5 : 0;
    const push = stale + losing + idle + (this.retreatTime > 3 ? 0.5 : 0);
    const enemyDown = ctx.st === 'down' || ctx.st === 'getup';
    const mobbed = ctx.crowd >= 2 ? 1 : 0; // two or more enemies on top of us

    if (ctx.canMelee && d < reach + 0.45) {
      let base = 0.85 * P.aggr + push;
      if (ctx.vuln && !enemyDown) base += 0.9;
      if (ctx.st === 'block') base *= 0.35;
      if (enemyDown) base *= 0.15;
      if (f.stamina < 12) base *= 0.25;
      add('combo', base, () => this.doCombo());
      add('heavy', (0.4 * P.aggr + (ctx.st === 'block' ? 0.7 : 0) + (ctx.vuln && !enemyDown ? 0.4 : 0) + this.freq('block') * 0.8 * P.adapt) * (enemyDown ? 0.2 : 1), () => f.startAttack('heavy'));
      if (d < 1.3) add('grab', (ctx.st === 'block' ? 1.15 : 0.12) + this.freq('block') * 0.9 * P.adapt + (obs.tags.includes('shielded') ? 0.5 : 0) - (enemyDown ? 1 : 0), () => f.startAttack('grab'));
      add('sweep', (0.2 + this.freq('dodge') * 0.35) * (enemyDown ? 0 : 1), () => f.startAttack('sweep'));
    }
    // Anticipatory guard: block before seeing the swing when the opponent likes to rush in.
    if (d < 2.8 && ctx.canMelee && !ctx.vuln && f.stamina > 25) {
      const windup = ctx.st === 'attack' && obs.phase === 'startup' ? 0.7 : 0;
      add('guard', (0.15 + this.freq('melee') * 0.7) * P.def * (0.5 + D.block) + windup - push * 0.5, () => f.startBlock(0.3 + this.rng() * 0.4));
    }
    if (ctx.enemyFlying && d < 3.2) add('jumpSlam', 0.95, () => f.startAttack('jumpSlam'));
    if (ctx.canMelee && d > 2.3 && d < 6.2) add('dashStrike', 0.38 * P.aggr + (ctx.vuln && !enemyDown ? 0.6 : 0) + (ctx.charging ? 1.0 : 0) + push * 0.5, () => f.startAttack('dashStrike'));
    if (ctx.canMelee && d > 2 && d < 4.2) add('jumpSlam', 0.18 * P.aggr + this.freq('block') * 0.3, () => f.startAttack('jumpSlam'));

    f.abilities.forEach((ab, i) => add('ab' + i, this.abilityScore(ab, i, ctx), () => this.castAbility(i, ctx)));
    add('ult', this.ultScore(ctx), () => f.startCast('ult'));
    if (f.transformAb && !f.transformUsed && (ctx.hpR < 0.65 || (w.round || 1) >= 2) && d > 2.5) add('transform', 1.25, () => f.startCast('transform'));
    if (this.tauntCd <= 0 && d > 3.2) {
      let s = 0.1 * P.taunt;
      if (enemyDown) s += 0.7 * P.taunt;
      if (ctx.ehpR < ctx.hpR - 0.3) s += 0.3 * P.taunt;
      add('taunt', s, () => { this.tauntCd = 7; return f.startTaunt(); });
    }

    const pref = this.prefDist(ctx);
    this.prefD = pref;
    add('approach', clamp((d - pref) / 3, 0, 1.2) * (0.7 + 0.4 * P.aggr) + (d > pref ? push : 0) + (ctx.vuln && d > reach && !enemyDown ? 0.6 : 0) + (this.wantUlt ? 0.6 : 0) - mobbed * 0.3, () => this.setPlan('approach', 0.9));
    add('retreat', (d < pref ? (pref - d) / pref : 0) * 0.9 * P.range * (d < 2.2 ? 0.35 : 1) + (ctx.hpR < 0.3 && ctx.ehpR > ctx.hpR ? 0.4 * P.def : 0) + mobbed * 0.45 * P.def - this.retreatTime * 0.3 - (ctx.edge > 0.8 ? 0.5 : 0) - push, () => this.setPlan('retreat', 1.0));
    // Range management: ranged personalities backstep out of melee when they have something to throw.
    if (d < 2.2 && P.range > 1.1 && f.stamina > 40 && f.canAct()) {
      const ranged = this.prefD > 2.5;
      add('backstep', 0.45 * P.range * (ranged ? 1 : 0.3) - push * 0.5, () => { const a = norm(f.pos.x - ctx.obs.x, f.pos.z - ctx.obs.z); const c = norm(-f.pos.x, -f.pos.z); return f.startDodge(a.x * 0.8 + c.x * 0.2, a.z * 0.8 + c.z * 0.2); });
    }
    add('circle', 0.3 + P.rand * 0.25 + (Math.abs(d - pref) < 1.5 ? 0.25 : 0), () => { if (this.rng() < 0.35) this.circleDir *= -1; this.setPlan('circle', 1.1); });
    if (d > 5 && (this.freq('projectile') > 0.33)) { const spot = this.coverSpot(ctx); if (spot) add('cover', this.freq('projectile') * 0.8 * P.def, () => { this.plan = { type: 'cover', spot, until: w.time + 1.6 }; return true; }); }
    if (ctx.edge > 0.82) add('reposition', 0.75, () => { this.plan = { type: 'reposition', spot: { x: f.pos.x * 0.4, z: f.pos.z * 0.4 }, until: w.time + 1 }; return true; });
    for (const pu of w.pickups) {
      const pd = len2(pu.x - f.pos.x, pu.z - f.pos.z);
      if (pd < 10) add('pickup', 0.85 + (pu.type === 'heal' && ctx.hpR < 0.6 ? 0.5 : 0) - pd / 25, () => { this.plan = { type: 'pickup', spot: { x: pu.x, z: pu.z }, until: w.time + 1.5 }; return true; });
    }

    for (const o of opts) {
      o.s += this.rng() * (0.12 + P.rand * 0.5);
      if (!MOVE_PLANS.has(o.name)) o.s -= this.recent.filter((r) => r === o.name).length * 0.22;
      else if (o.name === this.plan.type && w.time < this.plan.until) o.s += 0.12;
    }
    opts.sort((a, b) => b.s - a.s);
    if (!opts.length) { this.setPlan('circle', 0.8); return; }
    let pick = opts[0];
    if (opts.length > 2 && this.rng() < D.mistake) pick = opts[1 + Math.floor(this.rng() * Math.min(2, opts.length - 1))];
    const ok = pick.exec();
    if (ok === false && pick !== opts[0]) opts[0].exec();
    this.decision = pick.name;
    this.decisions[pick.name] = (this.decisions[pick.name] || 0) + 1;
    if (!MOVE_PLANS.has(pick.name)) {
      this.recent.push(pick.name); if (this.recent.length > 5) this.recent.shift();
      if (pick.name !== 'taunt') this.retreatTime = 0;
    }
  }

  prefDist(ctx) {
    const f = this.f;
    const ranged = f.abilities.some((ab, i) => (ab.ai.use === 'offense' || ab.ai.use === 'zone') && (ab.ai.minRange ?? 0) >= 2.5 && f.abilityReady(i));
    let p = ranged ? this.P.prefDist : Math.min(this.P.prefDist, 1.7);
    if (ctx.enemyFlying && !ranged) p = 1.4;
    return p;
  }

  doCombo() {
    const D = this.D;
    let seq;
    if (this.rng() < D.combo) {
      const pool = D.combo > 0.6 ? COMBO_STRINGS : COMBO_STRINGS.filter((s) => !s.includes('airKick'));
      seq = pool[Math.floor(this.rng() * pool.length)];
    } else seq = this.rng() < 0.5 ? ['jab'] : ['jab', 'cross'];
    return this.f.startAttack(seq[0], seq.slice(1));
  }

  slotOf(mech) { return this.f.abilities.findIndex((a) => a.mech === mech); }
  hasBuff(ab) {
    const f = this.f, w = this.w;
    if (BUFF_OF[ab.mech]) return !!f.buffs[BUFF_OF[ab.mech]];
    if (ab.mech === 'size') return ab.target === 'enemy' ? !!w.targetOf(f).buffs.size : !!f.buffs.size;
    if (ab.mech === 'drones') return w.drones.some((d) => d.owner === f);
    if (ab.mech === 'clones') return w.clones.some((c) => c.owner === f);
    if (ab.mech === 'portal') return w.zones.some((z) => z.kind === 'portal' && z.owner === f);
    if (ab.mech === 'timeDilation') return !!w.targetOf(f).buffs.dilated;
    return false;
  }

  abilityScore(ab, i, ctx) {
    const f = this.f, P = this.P, a = ab.ai, d = ctx.d, obs = ctx.obs;
    if (!f.abilityReady(i) || this.hasBuff(ab)) return 0;
    const inRange = d >= (a.minRange ?? 0) && d <= (a.maxRange ?? 99);
    let s = 0;
    switch (a.use) {
      case 'offense': {
        if (!inRange || !ctx.los) return 0;
        s = 0.55 * a.priority * (0.6 + 0.5 * P.range);
        if (ctx.vuln && ctx.st !== 'down') s += 0.35;
        if (ctx.st === 'down') s *= 0.4;
        const proj = ab.tags.includes('projectile');
        if (proj && obs.tags.includes('reflecting')) s *= 0.1;
        if (proj && obs.tags.includes('shielded')) s *= 0.3;
        if (ab.tags.includes('energy') && obs.tags.includes('absorbing')) s *= 0.1;
        if (ctx.st === 'block') s *= 0.6;
        if (ab.mech === 'pull') s += (P.aggr - 1) * 0.3 + (d > 5 ? 0.2 : 0);
        if (ab.mech === 'beam' && ctx.charging) s += 0.6;
        if (ab.mech === 'ice' && obs.tags.includes('burning')) s += 0.2;
        if (ab.mech === 'throwObject' && this.w.nearestCover(f.pos, 3.8)) s += 0.2;
        if (ctx.enemyFlying) s += 0.3;
        break;
      }
      case 'zone': {
        if (!inRange) return 0;
        s = 0.55 * a.priority + this.freq('dodge') * 0.4 * P.adapt;
        if (ctx.crowd >= 2) s += 0.45;
        if (ctx.vuln) s += 0.4;
        if (ctx.minions) s += 0.4;
        if (ab.mech === 'shockwave' && (ctx.charging || ctx.st === 'attack')) s += 0.5;
        if (ab.mech === 'shockwave' && ctx.enemyFlying) return 0;
        if (ab.mech === 'electricAoe' && obs.tags.includes('wet')) s += 0.5;
        if (ab.mech === 'fireExplosion' && ctx.st === 'frozen') s += 0.5;
        break;
      }
      case 'defense': {
        s = (this.freq('projectile') * 1.1 * P.adapt + (ctx.hpR < 0.45 ? 0.35 : 0) + (ctx.charging ? 0.45 : 0) + (ab.mech === 'clones' && d < 4 ? 0.3 : 0)) * 0.7 * P.def;
        if (ab.mech === 'reflect' || ab.mech === 'absorb') s *= 0.25;
        break;
      }
      case 'mobility': {
        if (ab.mech === 'teleport') {
          if (d > 3 && d < 11) s = 0.45 * P.aggr + (ctx.st === 'cast' ? 0.6 : 0) + (ctx.charging ? 0.4 : 0);
          if (ctx.hpR < 0.35 && d < 3) s = Math.max(s, 0.6 * P.def);
        } else if (ab.mech === 'flight') {
          s = 0.3 + this.freq('melee') * 0.6 * P.adapt * P.range;
        }
        break;
      }
      case 'buff': {
        s = 0.45 * a.priority;
        if (ab.mech === 'speed' && d < 9) s += 0.25 * P.aggr;
        if (ab.mech === 'invisibility') s += 0.2 * P.rand + (ctx.hpR < 0.5 ? 0.25 : 0);
        if (ab.mech === 'size') s += ab.target === 'enemy' ? 0.3 : (d < 4 ? 0.3 * P.aggr : 0);
        if (ab.mech === 'drones') s += 0.3;
        if (ab.mech === 'timeDilation') s += d < 7 ? 0.4 : -0.3;
        break;
      }
      case 'heal': {
        if (ctx.hpR > 0.6 || f.healedThisRound >= f.maxHp * 0.28) return 0;
        s = (1 - ctx.hpR) * 1.2 * P.def * (d > 4 ? 1 : 0.35);
        break;
      }
    }
    return s;
  }

  ultRange(u, ctx) {
    const d = ctx.d;
    switch (u.mech) {
      case 'aoe': return d < u.radius * 0.8;
      case 'fireExplosion': return u.target === 'self' ? d < u.radius * 0.75 : d < 14;
      case 'meteor': return d < 22;
      case 'beam': return d < u.range * 0.9 && ctx.los;
      case 'flurry': return d < 9;
      case 'projectile': return d < 18 && ctx.los;
      default: return d < 10;
    }
  }
  ultScore(ctx) {
    const f = this.f, u = f.ultimate, P = this.P;
    this.wantUlt = false;
    if (!u || f.ult < 100) return 0;
    if (!this.ultRange(u, ctx)) { this.wantUlt = true; return 0; }
    const est = u.damage * Math.min(u.count || 1, 3) * f.powerMult();
    const finisher = ctx.obs.hp <= est * 0.9;
    let s = 0.5;
    if (finisher) s += 1.5;
    if (ctx.vuln && ctx.st !== 'down') s += 1.0;
    if (ctx.st === 'frozen') s += 1.2;
    if (ctx.roundLeft < 15) s += 0.8;
    s += (P.risk - 1) * 0.8;
    if (this.pname === 'ADAPTIVE' && !finisher && !ctx.vuln) s -= 0.4;
    if (ctx.obs.tags.includes('reflecting') || (u.tags.includes('energy') && ctx.obs.tags.includes('absorbing'))) s -= 1;
    return s;
  }

  castAbility(i, ctx) {
    const ab = this.f.abilities[i];
    const opts = {};
    if (ab.mech === 'teleport' && ctx.hpR < 0.35 && ctx.d < 3.5) opts.mode = 'away';
    return this.f.startCast(i, opts);
  }

  setPlan(type, dur) {
    const w = this.w;
    this.plan = { type, until: w.time + dur * (0.8 + 0.4 * this.rng()), curve: (this.rng() - 0.5) * 0.6 };
    return true;
  }
  note(s) { this.lastReaction = s; this.reactions = (this.reactions || 0) + 1; return true; }

  dodgeAway(obs) {
    const f = this.f;
    const away = norm(f.pos.x - obs.x, f.pos.z - obs.z);
    const side = this.rng() < 0.5 ? 1 : -1;
    let dx = away.x * 0.5 + away.z * side, dz = away.z * 0.5 - away.x * side;
    if (len2(f.pos.x + dx * 3, f.pos.z + dz * 3) > this.w.R - 1) { dx = -dx; dz = -dz; }
    f.startDodge(dx, dz);
  }
  sidestep(vx, vz, sideBias) {
    const f = this.f;
    const n = norm(vx, vz);
    let side = this.rng() < 0.5 ? 1 : -1;
    let dx = n.z * side, dz = -n.x * side;
    if (len2(f.pos.x + dx * 3, f.pos.z + dz * 3) > this.w.R - 1) { dx = -dx; dz = -dz; }
    if (!f.startDodge(dx, dz)) { this.plan = { type: 'circle', until: this.w.time + 0.8 }; this.circleDir = side; }
  }
  coverSpot(ctx) {
    const f = this.f, w = this.w;
    let best = null, bd = 9;
    for (const c of w.covers) {
      if (c.destroyed || c.h < 1.2) continue;
      const d = len2(c.x - f.pos.x, c.z - f.pos.z);
      if (d > bd) continue;
      const away = norm(c.x - ctx.obs.x, c.z - ctx.obs.z);
      const off = Math.max(c.w, c.d) / 2 + 0.9;
      const spot = { x: c.x + away.x * off, z: c.z + away.z * off };
      if (len2(spot.x, spot.z) > w.R - 1) continue;
      best = spot; bd = d;
    }
    return best;
  }

  // ---- movement ---------------------------------------------------------------------------
  move(ctx, dt) {
    const f = this.f, w = this.w;
    if (!(f.state === 'idle' || f.state === 'move' || f.state === 'block')) { f.intent.mx = f.intent.mz = 0; return; }
    const t = this.target, d = ctx.d;
    const to = norm(t.x - f.pos.x, t.z - f.pos.z);
    let mx = 0, mz = 0, run = false;
    const p = this.plan;
    if (w.time > p.until) { p.type = d > (this.prefD ?? 3) + 1 ? 'approach' : 'circle'; p.until = w.time + 0.6; p.curve = 0; }
    switch (p.type) {
      case 'approach': {
        const stop = 1.15 * f.scale() + 0.2;
        if (d > stop) {
          const c = p.curve || 0, cs = Math.cos(c), sn = Math.sin(c);
          mx = to.x * cs - to.z * sn; mz = to.x * sn + to.z * cs; run = d > 2.8;
        }
        break;
      }
      case 'retreat': {
        mx = -to.x; mz = -to.z; run = d < 3.5;
        this.retreatTime += dt;
        break;
      }
      case 'circle': {
        const pref = this.prefD ?? 3;
        const radial = clamp((d - pref) * 0.5, -1, 1);
        mx = to.z * this.circleDir + to.x * radial; mz = -to.x * this.circleDir + to.z * radial;
        break;
      }
      case 'escape': {
        const a = norm(f.pos.x - p.from.x, f.pos.z - p.from.z);
        mx = a.x || to.z; mz = a.z || -to.x; run = true;
        break;
      }
      case 'cover': case 'reposition': case 'pickup': {
        const dd = len2(p.spot.x - f.pos.x, p.spot.z - f.pos.z);
        if (dd > 0.4) { mx = (p.spot.x - f.pos.x) / dd; mz = (p.spot.z - f.pos.z) / dd; run = dd > 2; }
        break;
      }
    }
    if (p.type !== 'retreat') this.retreatTime = Math.max(0, this.retreatTime - dt * 0.5);
    // keep off the roof edge
    const r = len2(f.pos.x, f.pos.z);
    if (r > w.R - 2) {
      const nx = f.pos.x / r, nz = f.pos.z / r, out = mx * nx + mz * nz;
      if (out > 0) { mx -= nx * out * 1.6; mz -= nz * out * 1.6; }
      if (p.type === 'circle' && r > w.R - 1.4 && this.rng() < 0.02) this.circleDir *= -1;
    }
    // keep a little space from team-mates so allies don't stack on one spot
    for (const a of w.alliesOf(f)) {
      const dx = f.pos.x - a.pos.x, dz = f.pos.z - a.pos.z, dd = len2(dx, dz);
      if (dd < 1.9 && dd > 1e-3) { const k = (1.9 - dd) / 1.9; mx += (dx / dd) * k * 1.4; mz += (dz / dd) * k * 1.4; }
    }
    // steer around cover that is straight ahead
    const ml = len2(mx, mz);
    if (ml > 0.01) {
      const ax = f.pos.x + (mx / ml) * 1.3, az = f.pos.z + (mz / ml) * 1.3;
      for (const c of w.covers) {
        if (c.destroyed || f.pos.y > c.h) continue;
        if (Math.abs(ax - c.x) < c.w / 2 + 0.5 && Math.abs(az - c.z) < c.d / 2 + 0.5) {
          const s = (mx * (c.z - f.pos.z) - mz * (c.x - f.pos.x)) > 0 ? -1 : 1;
          const tx = -mz * s, tz = mx * s; mx = mx * 0.3 + tx; mz = mz * 0.3 + tz; break;
        }
      }
    }
    f.intent.mx = mx; f.intent.mz = mz; f.intent.run = run;
  }
}
