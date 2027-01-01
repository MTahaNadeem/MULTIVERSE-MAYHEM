import {cue} from './advanced.js';
// Fighter: state machine, timers, buffs and movement. Controllers (AI or player) only write
// `intent` and call the start* methods; the fighter decides whether the action is possible.
import { finishers } from './finishers.js';
import { MOVES } from './moves.js';
import { buildAbility } from '../data/abilities.js';
import { clamp, turnToward, angleTo, fwd, len2, norm } from './util.js';
import { meleeCheck } from './combat.js';
import { fireAbility } from './mechanics.js';

const GRAVITY = -30;
const ACTIONABLE = new Set(['idle', 'move']);

export class Fighter {
  // opts.team: fighters sharing a team never damage each other (default: own team per side).
  // opts.handicap: { hp, power, defense, size } multipliers, e.g. a co-op boss.
  constructor(world, def, side, opts = {}) {
    this.world = world; this.def = def; this.side = side; this.uid = 'f' + side; this.kind = 'fighter';
    this.team = opts.team ?? side; this.target = null; this.control = opts.control || 'ai';
    const hc = { hp: 1, power: 1, defense: 1, size: 1, ...(opts.handicap || {}) };
    this.handicap = hc;
    const s = def.stats;
    this.maxHp = s.hp * hc.hp; this.basePower = s.power * hc.power; this.baseDefense = s.defense * hc.defense; this.baseSpeed = s.speed;
    this.intelligence = s.intelligence; this.reactionStat = s.reaction; this.energyRegen = s.energyRegen ?? 6;
    this.abilities = (def.abilities || []).slice(0, 4).map(buildAbility).filter(Boolean);
    this.ultimate = def.ultimate ? buildAbility(def.ultimate) : null;
    this.transformAb = def.transform ? buildAbility(def.transform) : null;
    this.passives = def.passives || [];
    const look = def.look || {};
    // an imported model can bring its own hitbox (metres); otherwise it follows the fighter's build
    this.baseRadius = (def.hitbox?.radius ?? 0.4 + 0.12 * (look.bulk ?? 1)) * hc.size;
    this.baseHeight = (def.hitbox?.height ?? 1.8 * (look.height ?? 1)) * hc.size;
    this.pos = { x: 0, y: 0, z: 0 }; this.vel = { x: 0, y: 0, z: 0 };
    this.facing = 0; this.ult = 0; this.aimSkill = 0.75; this.faceYaw = null;
    this.stats = { dmgDealt: 0, dmgTaken: 0, hits: 0, attacks: 0, blocks: 0, parries: 0, dodges: 0, perfectDodges: 0, counters: 0, ults: 0, abilities: 0, maxCombo: 0, grabs: 0, transforms: 0, reflects: 0 };
    this.actionLog = [];
    this.reset({ x: 0, z: 0 }, 0, 1);
  }

  reset(spawn, facing, hpFrac = 1) {
    this.pos.x = spawn.x; this.pos.y = 0; this.pos.z = spawn.z;
    this.vel.x = this.vel.y = this.vel.z = 0;
    this.facing = facing;
    this.hp = this.maxHp * hpFrac; this.stamina = 100; this.energy = 50;
    this.state = 'idle'; this.stateTime = 0; this.action = null;
    this.cooldowns = {}; this.buffs = {}; this.iframes = 0; this.counterWindow = 0; this.airJumps = 0;
    this.comboHits = 0; this.calm = 0; this.stunLog = []; this.stunLeft = 0; this.launched = false;
    this.transformed = false; this.transformUsed = false; this.healedThisRound = 0;
    this.reaction = null; this.stride = 0; this.blockTime = 0; this.burnAcc = 0; this.ts = 1;
    this.flags = {}; this.lastAttacker = null; this.lastHitAt = -99; this.recentHits = null;
    this.intent = { mx: 0, mz: 0, run: false };
  }

  // ---- effective stats --------------------------------------------------------------------
  scale() { return this.buffs.size ? this.buffs.size.scale : 1; }
  radius() { const s = this.scale(); return this.baseRadius * (s < 1 ? 1 - (1 - s) * 0.35 : s); }
  height() { return this.baseHeight * this.scale(); }
  powerMult() {
    let p = this.basePower;
    if(this.flags.desperateUntil>this.world.time)p*=1.15;
    if (this.transformed) p *= this.transformAb?.power ?? 1.25;
    const sc = this.scale();
    p *= sc > 1 ? 1 + (sc - 1) * 0.45 : 1 - (1 - sc) * 0.6;
    if (this.buffs.rage) p *= 1.4;
    if (this.passives.includes('lastStand') && this.hp < this.maxHp * 0.25) p *= 1.2;
    return p;
  }
  defenseMult() {
    let d = this.baseDefense;
    if (this.transformed) d *= this.transformAb?.defense ?? 1.15;
    const sc = this.scale();
    d *= sc > 1 ? 1 + (sc - 1) * 0.3 : 0.85;
    return d;
  }
  speedMult() {
    let m = 1;
    if (this.buffs.speed) m *= this.buffs.speed.mult;
    if (this.buffs.haste) m *= 1.3;
    if (this.transformed) m *= this.transformAb?.speed ?? 1.12;
    const sc = this.scale(); if (sc > 1) m *= 0.85;
    return m;
  }
  attackSpeed() { return (this.buffs.speed ? 1.22 : 1) * (this.transformed ? 1.08 : 1); }
  chestY() { return this.pos.y + this.height() * 0.68; }

  stateTags() {
    const t = [];
    const b = this.buffs;
    if (b.shield && b.shield.hp > 0) t.push('shielded');
    if (this.state === 'cast') {
      t.push('casting');
      if (this.action && !this.action.fired && this.action.ab.castTime >= 0.3) t.push('charging');
      if (this.action?.ab.mech === 'transform') t.push('transforming');
    }
    if (b.wet) t.push('wet');
    if (this.state === 'frozen') t.push('frozen');
    if (b.burning) t.push('burning');
    if (b.reflect) t.push('reflecting');
    if (b.absorb) t.push('absorbing');
    if (b.flight && this.pos.y > 1) t.push('flying');
    if (this.state === 'block') t.push('blocking');
    return t;
  }

  canAct() { return ACTIONABLE.has(this.state) && this.world.phase === 'fight'; }
  isDown() { return this.state === 'down' || this.state === 'ko'; }
  abilityByKey(key) { return key === 'ult' ? this.ultimate : key === 'transform' ? this.transformAb : this.abilities[key]; }
  abilityReady(key) {
    const ab = this.abilityByKey(key);
    if (!ab) return false;
    if (key === 'ult') return this.ult >= 100;
    if (key === 'transform') return !this.transformUsed;
    return (this.cooldowns[key] || 0) <= 0 && this.energy >= ab.energyCost;
  }

  setState(s, action = null) { this.state = s; this.stateTime = 0; this.action = action; }
  log(a) { this.actionLog.push(a); if (this.actionLog.length > 400) this.actionLog.shift(); }

  // ---- actions ----------------------------------------------------------------------------
  startAttack(id, queue = []) {
    if (!this.canAct()) return false;
    return this._beginAttack(id, queue);
  }
  _beginAttack(id, queue, previous = null, prepaid=false) {
    let m = MOVES[id];
    const dive=previous?.id==='airKick'&&id==='jumpSlam';
    if(dive){
      if(!previous.contacts.size||this.pos.y<.2)return false;
      m={...m,jump:false,air:false,startup:.15,lunge:10,reach:2.6};
    }
    if (!m || (!prepaid&&this.stamina < m.stamina * 0.5)) return false;
    if(!prepaid)this.stamina = Math.max(0,this.stamina - m.stamina);
    // Only successive clean contacts on the same fighter advance a chain.
    const prior = previous?.contacts;
    const finisher = !!finishers[this.def.id] && !!prior && [...prior.values()].some(n=>n===2);
    this.setState('attack', { prior, contacts:new Map(), finisher, kind: 'move', id, m, t: 0, hits: new Set(), queue, connected: false, blocked: false, jumped: false, whiffSent: false, active: false });
    if(m.grab&&Math.hypot(this.intent.mx,this.intent.mz)>.2)this.action.throwDir=norm(this.intent.mx,this.intent.mz);
    if(dive){this.vel.y=-13;cue(this,'dive')}
    this.stats.attacks++; if (m.grab) this.stats.grabs++;
    this.log(id);
    this.world.emit('attackStart', { side: this.side, move: id });
    return true;
  }
  startDodge(dx, dz) {
    const a=this.action;
    const cancel=this.state==='attack' && (a.id==='jab'||a.id==='cross') &&
      a.contacts.size>0 && a.t>=a.m.startup+a.m.active && a.t<a.m.startup+a.m.active+.14;
    if (!(this.canAct() || this.state === 'block' || cancel)) return false;
    if (cancel && this.stamina < 30) return false;
    if (this.stamina < 18) return false;
    const d = norm(dx, dz); if (!d.x && !d.z) return false;
    this.stamina = Math.max(0,this.stamina-(cancel?30:22));
    const sp = 12.5 * Math.min(1.25, this.speedMult());
    this.vel.x = d.x * sp; this.vel.z = d.z * sp;
    this.setState('dodge', { kind: 'dodge', cancel, t: 0, dir: d, perfectUsed: false });
    this.iframes = 0.27;
    this.stats.dodges++; this.log('dodge');
    this.world.emit('dodge', { side: this.side, cancel });
    return true;
  }
  // Jump from the ground, or a second jump in the air (once until landing).
  startJump() {
    if (!this.canAct() || this.buffs.flight) return false;
    const grounded = this.pos.y <= 0.0001;
    if (!grounded && this.airJumps >= 1) return false;
    if (this.stamina < 6) return false;
    this.stamina -= grounded ? 6 : 10;
    if (!grounded) this.airJumps = (this.airJumps || 0) + 1;
    this.vel.y = grounded ? 9.2 : 8.4;
    this.log(grounded ? 'jump' : 'doubleJump');
    this.world.emit('jump', { side: this.side, x: this.pos.x, z: this.pos.z, double: !grounded });
    return true;
  }
  // A fast burst along the move direction (toward the target if no direction is held). Unlike
  // a dodge it has no invincibility, but costs less and covers more ground.
  startDash(dx, dz) {
    if (!this.canAct() || this.stamina < 12) return false;
    const d = norm(dx, dz); if (!d.x && !d.z) return false;
    this.stamina -= 12;
    const sp = 17 * Math.min(1.25, this.speedMult());
    this.vel.x = d.x * sp; this.vel.z = d.z * sp;
    this.setState('dodge', { kind: 'dash', t: 0, dir: d, perfectUsed: true });
    this.log('dash');
    this.world.emit('dash', { side: this.side, x: this.pos.x, z: this.pos.z });
    return true;
  }
  startBlock(hold = 0.6) {
    if (this.state === 'block') { this.action.hold = Math.max(this.action.hold, hold); return true; }
    if (!this.canAct() || this.stamina < 8) return false;
    this.setState('block', { kind: 'block', t: 0, hold });
    this.blockTime = 0; this.log('block');
    return true;
  }
  startCast(key, opts = {}) {
    const ab = this.abilityByKey(key);
    if (!ab || !this.canAct() || !this.abilityReady(key)) return false;
    if (key === 'ult') { this.ult = 0; this.stats.ults++; }
    else if (key === 'transform') { this.transformUsed = true; this.stats.transforms++; }
    else { this.energy -= ab.energyCost; this.cooldowns[key] = ab.cooldown; }
    this.setState('cast', { kind: 'cast', key, ab, t: 0, t2: 0, fired: false, channel: 0, opts });
    if (key === 'ult' || key === 'transform') this.iframes = Math.max(this.iframes, ab.castTime + 0.15);
    this.stats.abilities++; this.log(key === 'ult' ? 'ult' : key === 'transform' ? 'transform' : 'ab:' + ab.mech);
    this.world.emit('cast', { side: this.side, key, name: ab.name, mech: ab.mech, color: ab.color, ult: key === 'ult', castTime: ab.castTime });
    if (key === 'ult') this.world.emit('ultimate', { side: this.side, name: ab.name, mech: ab.mech, color: ab.color });
    if (key === 'transform') this.world.emit('transformStart', { side: this.side, name: ab.name, color: ab.color });
    return true;
  }
  startTaunt() {
    if (!this.canAct()) return false;
    this.setState('taunt', { kind: 'taunt', t: 0, dur: 1.1 });
    this.log('taunt');
    this.world.emit('taunt', { side: this.side });
    return true;
  }
  stunFor(dur, state = 'hitstun') {
    if (this.state === 'ko') return;
    this.setState(state);
    this.stunLeft = dur;
  }
  freeze(dur) {
    this.setState('frozen'); this.stunLeft = dur;
    this.vel.x = this.vel.z = 0;
    this.buffs.freezeImmune = { t: dur + 3 };
    this.world.emit('freeze', { side: this.side, dur });
  }
  endBuff(k) {
    delete this.buffs[k];
    this.world.emit('buffEnd', { side: this.side, buff: k });
  }

  // ---- update -----------------------------------------------------------------------------
  update(dt) {
    const w = this.world;
    const dil = this.buffs.dilated;
    this.ts = dil ? dil.factor : 1;
    const fdt = dt * this.ts;
    if(this.reaction && (this.reaction.age+=fdt)>.32)this.reaction=null;
    for (const k of Object.keys(this.buffs)) {
      const b = this.buffs[k];
      b.t -= k === 'dilated' ? dt : fdt;
      if (b.t <= 0) this.endBuff(k);
    }
    const cdRate = this.passives.includes('quickCooldowns') ? 1.25 : 1;
    for (const k in this.cooldowns) this.cooldowns[k] = Math.max(0, this.cooldowns[k] - fdt * cdRate);
    this.iframes = Math.max(0, this.iframes - fdt);
    this.counterWindow = Math.max(0, this.counterWindow - fdt);
    this.stateTime += fdt;

    if (this.state !== 'ko' && w.phase === 'fight') {
      if(!this.flags.desperateUntil&&this.hp>0&&this.hp<this.maxHp*.15){
        this.flags.desperateUntil=w.time+6;
        this.energy=Math.min(100,this.energy+20);
        cue(this,'desperate');
      }
      const busy = this.state === 'block' || this.state === 'attack';
      this.stamina = Math.min(100, this.stamina + (busy ? 6 : 20) * fdt);
      this.energy = Math.min(100, this.energy + this.energyRegen * (this.transformed ? 1.3 : 1) * fdt);
      const rg = this.buffs.regen;
      if (rg) {
        const cap = this.maxHp * 0.3 - this.healedThisRound;
        const h = Math.min(rg.rate * fdt, cap, this.maxHp - this.hp);
        if (h > 0) { this.hp += h; this.healedThisRound += h; } else if (cap <= 0) this.endBuff('regen');
      }
    }
    if (ACTIONABLE.has(this.state) || this.state === 'block' || this.state === 'dodge') {
      this.calm += fdt; if (this.calm > 0.6) this.comboHits = 0;
    } else this.calm = 0;

    const opp = w.opponentOf(this);
    const faceTarget = this.faceYaw ?? (opp ? angleTo(this.pos, opp.pos) : this.facing);
    const grounded = this.pos.y <= 0.0001;

    switch (this.state) {
      case 'idle': case 'move': {
        const frozen = w.phase !== 'fight' && w.phase !== 'intro';
        const im = len2(this.intent.mx, this.intent.mz);
        const sp = frozen ? 0 : this.baseSpeed * this.speedMult() * (this.intent.sprint && grounded ? 1.45 : this.intent.run ? 1 : 0.6);
        const tx = im > 0.01 ? (this.intent.mx / im) * sp : 0;
        const tz = im > 0.01 ? (this.intent.mz / im) * sp : 0;
        const k = Math.min(1, (grounded ? 12 : 4) * fdt);
        this.vel.x += (tx - this.vel.x) * k; this.vel.z += (tz - this.vel.z) * k;
        this.state = im > 0.01 && !frozen ? 'move' : 'idle';
        this.facing = turnToward(this.facing, faceTarget, 10 * fdt);
        break;
      }
      case 'attack': this.updateAttack(fdt, faceTarget); break;
      case 'dodge': {
        const a = this.action; a.t += fdt;
        if (a.kind === 'dash') {
          const k = Math.exp(-3.2 * fdt); this.vel.x *= k; this.vel.z *= k;
          this.facing = turnToward(this.facing, faceTarget, 6 * fdt);
          if (a.t >= 0.3) this.setState('idle');
          break;
        }
        const k = Math.exp(-5 * fdt); this.vel.x *= k; this.vel.z *= k;
        if (a.t >= 0.34) this.setState('idle');
        break;
      }
      case 'block': {
        const a = this.action; a.t += fdt; this.blockTime = a.t; a.hold -= fdt;
        const sp = this.baseSpeed * 0.3;
        const im = len2(this.intent.mx, this.intent.mz);
        const tx = im > 0.01 ? (this.intent.mx / im) * sp : 0, tz = im > 0.01 ? (this.intent.mz / im) * sp : 0;
        this.vel.x += (tx - this.vel.x) * Math.min(1, 10 * fdt); this.vel.z += (tz - this.vel.z) * Math.min(1, 10 * fdt);
        this.facing = turnToward(this.facing, faceTarget, 6 * fdt);
        this.stamina -= 4 * fdt;
        if (a.hold <= 0 || this.stamina <= 0 || w.phase !== 'fight') this.setState('idle');
        break;
      }
      case 'cast': this.updateCast(fdt, faceTarget); break;
      case 'hitstun': {
        if (grounded) { const k = Math.exp(-5 * fdt); this.vel.x *= k; this.vel.z *= k; }
        this.stunLeft -= fdt;
        if (this.stunLeft <= 0 && grounded && !this.launched) this.setState('idle');
        break;
      }
      case 'down': {
        const k = Math.exp(-6 * fdt); this.vel.x *= k; this.vel.z *= k;
        this.stunLeft -= fdt;
        if (this.stunLeft <= 0 && w.phase === 'fight') { this.setState('getup'); this.iframes = Math.max(this.iframes, 0.55); }
        break;
      }
      case 'getup': if (this.stateTime >= 0.45) this.setState('idle'); break;
      case 'frozen': {
        this.vel.x = this.vel.z = 0;
        this.stunLeft -= fdt;
        if (this.stunLeft <= 0) { this.setState('idle'); this.world.emit('thaw', { side: this.side }); }
        break;
      }
      case 'taunt': {
        const k = Math.exp(-8 * fdt); this.vel.x *= k; this.vel.z *= k;
        this.action.t += fdt;
        if (this.action.t >= this.action.dur) this.setState('idle');
        break;
      }
      default: { // ko, victory, defeat, intro poses
        if (grounded) { const k = Math.exp(-3 * fdt); this.vel.x *= k; this.vel.z *= k; }
      }
    }

    // vertical physics
    const flying = this.buffs.flight && !['ko', 'down', 'frozen'].includes(this.state) && !this.launched;
    if (flying) this.vel.y = (this.buffs.flight.h - this.pos.y) * 5;
    else if (!grounded || this.vel.y > 0) this.vel.y += GRAVITY * w.gravityMult * fdt;
    this.pos.x += this.vel.x * fdt; this.pos.z += this.vel.z * fdt; this.pos.y += this.vel.y * fdt;
    if (this.pos.y < 0) {
      this.pos.y = 0;
      const impact = this.vel.y; this.vel.y = 0;
      this.airJumps = 0;
      if (!this.launched && impact < -4 && (this.state === 'idle' || this.state === 'move')) w.emit('land', { side: this.side, x: this.pos.x, z: this.pos.z, hard: false, soft: true });
      if (this.launched) {
        this.launched = false;
        if (this.state === 'hitstun' || this.state === 'ko') {
          if (this.state !== 'ko') { this.setState('down'); this.stunLeft = 0.8; }
          w.emit('land', { side: this.side, x: this.pos.x, z: this.pos.z, hard: impact < -8 });
        }
      }
    }
    this.stride += len2(this.vel.x, this.vel.z) * fdt;
  }

  updateAttack(fdt, faceTarget) {
    const a = this.action, m = a.m;
    a.t += fdt * this.attackSpeed();
    const opp = this.world.opponentOf(this);
    if (a.t < m.startup) {
      this.facing = turnToward(this.facing, faceTarget, 7 * fdt);
      if (m.lunge) {
        const f = fwd(this.facing);
        const d = opp ? Math.max(0, len2(opp.pos.x - this.pos.x, opp.pos.z - this.pos.z) - 1.0) : 9;
        const sp = Math.min(m.lunge, d * 6);
        this.vel.x = f.x * sp; this.vel.z = f.z * sp;
      }
      if ((m.jump || m.air) && !a.jumped && a.t > m.startup * 0.25) {
        a.jumped = true;
        this.vel.y = m.air ? (opp && opp.pos.y > 0.8 ? 10 : 6) : 8.5;
      }
    } else if (a.t < m.startup + m.active) {
      if (!a.active) { a.active = true; this.world.emit('swing', { side: this.side, move: a.id }); }
      meleeCheck(this.world, this, a);
      const k = Math.exp(-8 * fdt); this.vel.x *= k; this.vel.z *= k;
    } else {
      const k = Math.exp(-9 * fdt); this.vel.x *= k; this.vel.z *= k;
      if (!a.whiffSent) {
        a.whiffSent = true;
        if (!a.connected && !a.blocked) this.world.emit('whiff', { side: this.side, move: a.id });
      }
      if (a.queue.length && (a.connected || a.blocked) && a.t <= m.startup + m.active + (m.chain || 0.22)) {
        const next = a.queue[0];
        if (this._beginAttack(next, a.queue.slice(1), a)) return;
      }
      if (a.t >= m.startup + m.active + m.recovery) this.setState('idle');
    }
  }

  updateCast(fdt, faceTarget) {
    const a = this.action, ab = a.ab;
    if (!a.fired) {
      a.t += fdt;
      this.facing = turnToward(this.facing, faceTarget, 5 * fdt);
      const k = Math.exp(-8 * fdt); this.vel.x *= k; this.vel.z *= k;
      if (a.t >= ab.castTime) {
        a.fired = true;
        a.channel = fireAbility(this.world, this, ab, a) || 0;
      }
    } else {
      a.t2 += fdt;
      const k = Math.exp(-8 * fdt); this.vel.x *= k; this.vel.z *= k;
      if (a.t2 >= a.channel + ab.recovery) this.setState('idle');
    }
  }
}
