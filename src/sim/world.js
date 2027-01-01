import {collideUltimates} from './advanced.js';
import {advanceArena} from './arena-actions.js';
// The arena simulation: fighters, projectiles, beams, area zones, clones, drones, cover,
// pickups and chaos events. Pure data + logic so it runs the same in the browser and in Node.
import { applyHit, dotHit } from './combat.js';
import { fireAbility } from './mechanics.js';
import { len2, norm, angleTo, fwd, turnToward, segBox, circleBox, clamp, TAU } from './util.js';

const HISTORY = 160;
// Area attacks that catch several fighters at once deal less to each (2 -> 56% each, 3 -> 38%),
// so big blasts don't decide every free-for-all. One target: full damage.
export const aoeFalloff = (k) => (k <= 1 ? 1 : 1 / (1 + 0.8 * (k - 1)));

export class World {
  constructor(arena, rng, settings = {}) {
    this.arena = arena; this.R = arena.radius; this.rng = rng; this.settings = settings;
    this.time = 0; this.phase = 'intro'; this.events = [];
    this.fighters = [];
    this.projectiles = []; this.beams = []; this.zones = []; this.clones = []; this.drones = []; this.pickups = [];
    this.stationTime=0;this.station=null;
    this.scars=[]; this.scarId=0;
    this.covers = arena.covers.map((c, i) => ({ ...c, uid: 'c' + i, maxHp: c.hp, destroyed: false, ox: c.x, oz: c.z }));
    this.puddles = arena.puddles || [];
    this.scheduled = []; this.uidN = 0;
    this.gravityMult = 1; this.dmgMult = 1;
    this.history = [];
    this.timeSinceHit = 0;
    this.chaos = { on: settings.mode === 'chaos', pickupT: 6, eventT: 13, lowGravT: 0, stormT: 0 };
  }

  emit(type, data = {}) {
    this.events.push({ ...data, type, t: this.time });
    if(type==='explosion'||type==='aoe') this.impact(data.x,data.z,Math.min(3.1,.8+data.radius*.34),true);
    else if(type==='land'&&data.hard) this.impact(data.x,data.z,1.15,true);
    else if(type==='wallSlam') this.impact(data.x,data.z,1.35,false);
    else if(type==='hit'&&data.heavy&&data.y<2.4) this.impact(data.x,data.z,data.ult?1.9:1.2,!!data.ult);
  }
  // Compact immutable rows survive packet loss, reconnect and replay seeks.
  impact(x,z,r,bowl){
    if(![x,z,r].every(Number.isFinite))return;
    const near=this.scars.findIndex(s=>Math.hypot(s[1]-x,s[2]-z)<.65);
    if(near>=0){
      const old=this.scars[near];
      if(old[4]>=Number(bowl)&&old[3]>=r)return;
      r=Math.max(r,old[3]); bowl=bowl||old[4];
      this.scars.splice(near,1);
    }
    const q=v=>Math.round(v*100)/100;
    this.scars.push([++this.scarId,q(x),q(z),q(r),Number(bowl)]);
    if(this.scars.length>24)this.scars.shift();
  }
  uid(p) { return p + ++this.uidN; }
  // Teams: fighters on the same team never hit each other. Clones and drones take their owner's team.
  teamOf(x) { return x.kind === 'fighter' ? x.team : x.owner ? x.owner.team : -1; }
  sameTeam(a, b) { return !!a && !!b && this.teamOf(a) === this.teamOf(b); }
  enemiesOf(f) { return this.fighters.filter((x) => x.team !== f.team && x.state !== 'ko'); }
  alliesOf(f) { return this.fighters.filter((x) => x !== f && x.team === f.team && x.state !== 'ko'); }
  // The fighter this one is aiming at: its controller's pick if still standing, else the nearest
  // enemy still standing, else any enemy (so callers always get a fighter while a match runs).
  targetOf(f) {
    const t = f.target;
    if (t && t.team !== f.team && t.state !== 'ko') return t;
    let best = null, bd = Infinity, any = null;
    for (const x of this.fighters) {
      if (x.team === f.team) continue;
      if (!any) any = x;
      if (x.state === 'ko') continue;
      const d = len2(x.pos.x - f.pos.x, x.pos.z - f.pos.z);
      if (d < bd) { bd = d; best = x; }
    }
    return best || t || any;
  }
  opponentOf(f) { return this.targetOf(f); }
  targetsOf(f) {
    if (!f) return this.fighters.filter((x) => x.state !== 'ko');
    const out = this.fighters.filter((x) => x.team !== f.team && x.state !== 'ko');
    if (!out.length) { const o = this.targetOf(f); if (o) out.push(o); }
    for (const c of this.clones) if (c.owner.team !== f.team && !c.dead) out.push(c);
    for (const d of this.drones) if (d.owner.team !== f.team && !d.dead) out.push(d);
    return out;
  }
  schedule(delay, fn) { this.scheduled.push({ at: this.time + delay, fn }); }

  resetRound(spawns) {
    this.projectiles = []; this.beams = []; this.zones = []; this.clones = []; this.drones = []; this.pickups = [];
    this.scheduled = []; this.gravityMult = 1; this.timeSinceHit = 0;
    this.stationTime=0;this.station=null;
    this.scars=[];
    for (const c of this.covers) { c.brokenAt=null; c.destroyed = false; c.hp = c.maxHp; c.x = c.ox; c.z = c.oz; }
    this.chaos.pickupT = 6; this.chaos.eventT = 13; this.chaos.lowGravT = 0;
    this.history = [];
    this.emit('arenaReset');
  }

  // ---- step -------------------------------------------------------------------------------
  step(dt) {
    this.time += dt;
    this.timeSinceHit += dt;
    if (this.scheduled.length) {
      const due = this.scheduled.filter((s) => s.at <= this.time);
      if (due.length) { this.scheduled = this.scheduled.filter((s) => s.at > this.time); for (const s of due) s.fn(); }
    }
    collideUltimates(this);
    for (const f of this.fighters) f.update(dt);
    for (const f of this.fighters) this.resolveFighter(f);
    this.separate();
    for (const f of this.fighters) this.statusTick(f, dt);
    this.updateProjectiles(dt);
    this.updateBeams(dt);
    this.updateZones(dt);
    this.updateClones(dt);
    this.updateDrones(dt);
    this.updatePickups(dt);
    if (this.chaos.on && this.phase === 'fight') this.stepChaos(dt);
    advanceArena(this,dt);
    this.recordHistory();
  }

  statusTick(f, dt) {
    if (f.state === 'ko') return;
    if (f.pos.y < 0.2) {
      for (const p of this.puddles) if (len2(f.pos.x - p.x, f.pos.z - p.z) < p.r) { f.buffs.wet = { t: 3 }; break; }
    }
    if (f.buffs.burning && this.phase === 'fight') {
      f.burnAcc += dt;
      if (f.burnAcc >= 0.25) { f.burnAcc = 0; dotHit(this, f.buffs.burning?.owner || null, f, f.buffs.burning.dps * 0.25, ['fire']); }
    }
    if (this.phase === 'fight') {
      const r = f.hp / f.maxHp;
      if (r < 0.25 && !f.flags.low) {
        let best = 0;
        for (const o of this.fighters) if (o.team !== f.team) best = Math.max(best, o.hp / o.maxHp);
        f.flags.low = true; f.flags.lowOpp = best;
        this.emit('lowHp', { side: f.side });
      }
      if (r < 0.1 && r > 0 && !f.flags.nearDeath) { f.flags.nearDeath = true; f.flags.nearDeathAt = this.time; this.emit('nearDeath', { side: f.side }); }
    }
  }

  // ---- geometry ---------------------------------------------------------------------------
  clampToArena(x, z, margin = 1) {
    const r = len2(x, z), max = this.R - margin;
    let p = r > max ? { x: (x * max) / r, z: (z * max) / r } : { x, z };
    for (const c of this.covers) {
      if (c.destroyed) continue;
      const res = circleBox(p.x, p.z, 0.6, c);
      if (res.hit) p = { x: res.x, z: res.z };
    }
    return p;
  }
  coverBetween(a, b) {
    const y = Math.min(a.y, b.y) + 1.0;
    for (const c of this.covers) {
      if (c.destroyed || c.h < y) continue;
      const t = segBox(a.x, a.z, b.x, b.z, c, 0);
      if (t > 0.0001 && t < 0.999) return c;
    }
    return null;
  }
  nearestCover(pos, maxD) {
    let best = null, bd = maxD;
    for (const c of this.covers) {
      if (c.destroyed || c.kind === 'pillar') continue;
      const d = len2(c.x - pos.x, c.z - pos.z);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
  damageCover(c, dmg) {
    if (c.destroyed) return;
    c.hp -= dmg;
    this.emit('coverHit', { uid: c.uid, x: c.x, z: c.z });
    if (c.hp <= 0) this.destroyCover(c, false);
  }
  destroyCover(c, lifted) {
    if (c.destroyed) return;
    c.destroyed = true; c.hp = 0; c.brokenAt=this.time;
    this.impact(c.x,c.z,c.kind==='tree'?1.05:c.w*.72,c.kind==='rock');
    this.emit('coverDestroyed', { uid: c.uid, x: c.x, z: c.z, kind: c.kind, w: c.w, h: c.h, d: c.d, lifted: !!lifted });
  }
  teleport(f, x, z, quiet = false) {
    const p = this.clampToArena(x, z, 1);
    this.emit('teleport', { side: f.side, fx: f.pos.x, fz: f.pos.z, x: p.x, z: p.z, quiet });
    f.pos.x = p.x; f.pos.z = p.z; f.vel.x = f.vel.z = 0;
  }
  leadPoint(f, tgt, k) {
    const s = f.aimSkill;
    return this.clampToArena(tgt.pos.x + tgt.vel.x * k * s, tgt.pos.z + tgt.vel.z * k * s, 0.5);
  }
  aimYaw(f, tgt, speed) {
    const d = len2(tgt.pos.x - f.pos.x, tgt.pos.z - f.pos.z);
    const lead = (d / Math.max(1, speed)) * f.aimSkill;
    const err = (1 - f.aimSkill) * (this.rng() - 0.5) * 0.5;
    return angleTo(f.pos, { x: tgt.pos.x + tgt.vel.x * lead, z: tgt.pos.z + tgt.vel.z * lead }) + err;
  }

  resolveFighter(f) {
    const r = len2(f.pos.x, f.pos.z), maxR = this.R - f.radius();
    const speed = len2(f.vel.x, f.vel.z);
    if (r > maxR) {
      const nx = f.pos.x / r, nz = f.pos.z / r;
      f.pos.x = nx * maxR; f.pos.z = nz * maxR;
      const vn = f.vel.x * nx + f.vel.z * nz;
      if (vn > 0) { f.vel.x -= nx * vn * 1.4; f.vel.z -= nz * vn * 1.4; }
      if ((f.state === 'hitstun' || f.state === 'down') && speed > 8 && !f.flags.slamCd) this.wallSlam(f, null);
    }
    for (const c of this.covers) {
      if (c.destroyed || f.pos.y > c.h - 0.1) continue;
      const res = circleBox(f.pos.x, f.pos.z, f.radius(), c);
      if (!res.hit) continue;
      f.pos.x = res.x; f.pos.z = res.z;
      const vn = f.vel.x * res.nx + f.vel.z * res.nz;
      if (vn < 0) { f.vel.x -= res.nx * vn * 1.3; f.vel.z -= res.nz * vn * 1.3; }
      if ((f.state === 'hitstun' || f.state === 'down') && speed > 7 && !f.flags.slamCd) this.wallSlam(f, c);
    }
  }
  wallSlam(f, c) {
    f.flags.slamCd = true;
    f.flags.wallUntil=this.time+.85;
    f.launched=false;
    f.stunFor(.55);
    f.vel.y=Math.max(2,f.vel.y);
    this.schedule(0.5, () => { f.flags.slamCd = false; });
    if (c) this.damageCover(c, 70);
    this.emit('wallSlam', { side: f.side, x: f.pos.x, z: f.pos.z, cover: c ? c.uid : null });
    const by = f.lastAttacker && f.lastAttacker.team !== f.team ? f.lastAttacker : this.targetOf(f);
    dotHit(this, by, f, 30, ['physical']);
  }
  separate() {
    const F = this.fighters;
    for (let i = 0; i < F.length; i++) {
      for (let j = i + 1; j < F.length; j++) {
        const a = F[i], b = F[j];
        if (a.state === 'ko' || b.state === 'ko') continue;
        if (Math.abs(a.pos.y - b.pos.y) > 1.5) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = len2(dx, dz), min = a.radius() + b.radius();
        if (d >= min) continue;
        const n = d > 1e-4 ? { x: dx / d, z: dz / d } : { x: 1, z: 0 };
        const push = (min - d) / 2;
        a.pos.x -= n.x * push; a.pos.z -= n.z * push; b.pos.x += n.x * push; b.pos.z += n.z * push;
      }
    }
  }

  // ---- projectiles ------------------------------------------------------------------------
  spawnProjectile(owner, o) {
    const f = fwd(o.yaw);
    const sc = owner.scale ? owner.scale() : 1;
    const p = {
      uid: this.uid('p'), returning:o.returning, owner, x: o.x ?? owner.pos.x + f.x * 0.7, y: o.y ?? owner.pos.y + 1.25 * sc, z: o.z ?? owner.pos.z + f.z * 0.7,
      vx: f.x * o.speed, vz: f.z * o.speed, speed: o.speed, r: o.r || 0.35, dmg: o.dmg, tags: o.tags || ['energy', 'projectile'],
      homing: o.homing || 0, life: o.life || 2, t: 0, color: o.color || '#8cf', kind: o.kind || 'orb', freeze: o.freeze || 0,
      stun: o.stun ?? 0.35, pull: !!o.pull, kb: o.kb ?? 4, knockdown: !!o.knockdown, ult: !!o.ult, passed: new Set(), portalCd: 0, dead: false,
    };
    this.projectiles.push(p);
    this.emit('projectileSpawn', { side: owner.side, uid: p.uid, kind: p.kind, color: p.color, x: p.x, y: p.y, z: p.z, ult: p.ult });
    return p;
  }
  projectileTarget(p) { return this.targetOf(p.owner.kind === 'fighter' ? p.owner : p.owner.owner); }

  updateProjectiles(dt) {
    for (const p of this.projectiles) {
      if (p.dead) continue;
      p.t += dt; p.portalCd = Math.max(0, p.portalCd - dt);
      const tgtF = this.projectileTarget(p);
      if (p.homing > 0 && p.t > 0.12 && tgtF && tgtF.state !== 'ko') {
        const cur = Math.atan2(p.vx, p.vz), want = angleTo(p, tgtF.pos);
        const ny = turnToward(cur, want, p.homing * dt);
        const sp = len2(p.vx, p.vz);
        p.vx = Math.sin(ny) * sp; p.vz = Math.cos(ny) * sp;
      }
      if (tgtF && len2(tgtF.pos.x - p.x, tgtF.pos.z - p.z) < 10) p.y += (tgtF.chestY() - p.y) * Math.min(1, 2.5 * dt);
      for (const z of this.zones) {
        if (z.kind !== 'gravity') continue;
        const dx = z.x - p.x, dz = z.z - p.z, d = len2(dx, dz);
        if (d < z.radius * 1.5 && d > 0.2) { const k = z.strength * 1.3 * (1 - d / (z.radius * 1.5)) * dt; p.vx += (dx / d) * k; p.vz += (dz / d) * k; }
      }
      const ox = p.x, oz = p.z;
      if(p.returning && p.t>.55){
        if(!p.recalled){ p.recalled=true; p.passed.clear(); p.dmg*=.6; p.life=p.t+1.6; }
        const dx=p.owner.pos.x-p.x,dz=p.owner.pos.z-p.z,d=len2(dx,dz);
        if(d<.7){this.killProjectile(p,'catch');continue}
        p.vx=dx/d*p.speed; p.vz=dz/d*p.speed;
      }
      p.x += p.vx * dt; p.z += p.vz * dt;
      // portals
      for (const z of this.zones) {
        if (z.kind !== 'portal' || p.portalCd > 0) continue;
        for (const [inP, outP] of [[z.a, z.b], [z.b, z.a]]) {
          if (len2(p.x - inP.x, p.z - inP.z) < z.r) {
            const victim = this.targetOf(z.owner);
            p.x = outP.x; p.z = outP.z; p.portalCd = 0.5; p.owner = z.owner; p.passed.clear();
            const yaw = angleTo(outP, victim.pos), sp = len2(p.vx, p.vz);
            p.vx = Math.sin(yaw) * sp; p.vz = Math.cos(yaw) * sp; p.t = Math.min(p.t, 0.3); p.life = Math.max(p.life, 2);
            this.emit('portalWarp', { side: z.owner.side, x: outP.x, z: outP.z, fx: inP.x, fz: inP.z });
            this.emit('interaction', { rule: 'portal-redirect', side: z.owner.side });
            break;
          }
        }
      }
      // cover
      for (const c of this.covers) {
        if (c.destroyed || p.y > c.h + p.r) continue;
        if (segBox(ox, oz, p.x, p.z, c, p.r * 0.5) >= 0) {
          this.damageCover(c, p.dmg * 0.9);
          this.killProjectile(p, 'cover');
          break;
        }
      }
      if (p.dead) continue;
      // projectile vs projectile clash
      if (p.tags.includes('energy')) {
        for (const q of this.projectiles) {
          if (q === p || q.dead || this.sameTeam(q.owner, p.owner) || !q.tags.includes('energy')) continue;
          if (len2(q.x - p.x, q.z - p.z) < p.r + q.r + 0.15 && Math.abs(q.y - p.y) < 1) {
            this.killProjectile(q, 'clash'); this.killProjectile(p, 'clash');
            this.emit('clash', { x: (p.x + q.x) / 2, y: p.y, z: (p.z + q.z) / 2, color: p.color });
            break;
          }
        }
      }
      if (p.dead) continue;
      // clones and drones of the other side
      for (const c of this.clones) {
        if (c.dead || this.sameTeam(c.owner, p.owner) || p.passed.has(c.uid)) continue;
        if (len2(c.pos.x - p.x, c.pos.z - p.z) < p.r + 0.45) { this.popClone(c); this.killProjectile(p, 'clone'); break; }
      }
      if (p.dead) continue;
      for (const d of this.drones) {
        if (d.dead || this.sameTeam(d.owner, p.owner)) continue;
        if (len2(d.pos.x - p.x, d.pos.z - p.z) < p.r + 0.35 && Math.abs(d.pos.y - p.y) < 0.8) { this.damageDrone(d, p.dmg); this.killProjectile(p, 'drone'); break; }
      }
      if (p.dead) continue;
      // fighters
      const ownerF = p.owner.kind === 'fighter' ? p.owner : p.owner.owner;
      for (const f of this.fighters) {
        if (f.team === ownerF.team || f.state === 'ko' || p.passed.has(f.uid)) continue;
        const d = len2(f.pos.x - p.x, f.pos.z - p.z);
        if (d > p.r + f.radius()) continue;
        if (p.y < f.pos.y - p.r || p.y > f.pos.y + f.height() + p.r) continue;
        const res = applyHit(this, ownerF, f, {
          kind: 'projectile', dmg: p.dmg, kb: p.kb, stun: p.stun, knockdown: p.knockdown, freeze: p.freeze, pull: p.pull,
          tags: p.tags, ult: p.ult, dir: norm(p.vx, p.vz), heavy: p.kind === 'rock',
        });
        if (res.result === 'reflect') {
          p.returning=false; p.owner = f; p.passed.clear(); p.passed.add(f.uid);
          const yaw = angleTo(p, ownerF.pos), sp = len2(p.vx, p.vz) * 1.25;
          p.vx = Math.sin(yaw) * sp; p.vz = Math.cos(yaw) * sp; p.life = Math.max(p.life - p.t, 0) + 2; p.t = 0; p.dmg *= 1.15;
          this.emit('reflect', { side: f.side, x: p.x, y: p.y, z: p.z, color: p.color });
          this.emit('interaction', { rule: 'reflect-projectile', side: f.side });
        } else if (res.result === 'dodged' || res.result === 'none') {
          p.passed.add(f.uid);
        } else {
          if(p.returning)p.passed.add(f.uid); else this.killProjectile(p, res.result);
        }
        break;
      }
      if (p.dead) continue;
      if (p.t >= p.life || len2(p.x, p.z) > this.R + 8) this.killProjectile(p, 'fizzle');
    }
    this.projectiles = this.projectiles.filter((p) => !p.dead);
  }
  killProjectile(p, why) {
    if (p.dead) return;
    p.dead = true;
    this.emit('projectileEnd', { uid: p.uid, kind: p.kind, color: p.color, x: p.x, y: p.y, z: p.z, why, side: p.owner.side ?? p.owner.owner?.side });
  }

  // ---- beams ------------------------------------------------------------------------------
  spawnBeam(f, ab, action, ult) {
    const b = { uid: this.uid('b'), owner: f, action, t: 0, dur: ab.duration, range: ab.range, r: ab.radius, dps: ab.damage / ab.duration, tags: ab.tags, color: ab.color, tick: 0, len: 0, ox: 0, oy: 0, oz: 0, dx: 0, dz: 1, clash: null, ult, dead: false };
    // Both rays need valid geometry before either can hit on the spawn tick.
    const d = fwd(f.facing);
    b.dx = d.x; b.dz = d.z;
    b.ox = f.pos.x + d.x*.55*f.scale(); b.oz = f.pos.z + d.z*.55*f.scale();
    this.beams.push(b);
    this.emit('beamStart', { side: f.side, uid: b.uid, color: b.color, ult });
  }
  updateBeams(dt) {
    for (const b of this.beams) {
      const f = b.owner;
      if (b.dead) continue;
      if (f.state !== 'cast' || f.action !== b.action || this.phase !== 'fight') { b.dead = true; continue; }
      b.t += dt * f.ts;
      if (b.t >= b.dur && !b.clash) { b.dead = true; continue; }
      const opp = this.targetOf(f);
      if (b.clash) {
        const other = b.clash.a === b ? b.clash.b : b.clash.a;
        if (other.dead || other.owner.action !== other.action) b.clash = null;
      }
      if (!b.clash) f.facing = turnToward(f.facing, angleTo(f.pos, opp.pos), 0.9 * dt);
      const d = fwd(f.facing), sc = f.scale();
      b.ox = f.pos.x + d.x * 0.55 * sc; b.oz = f.pos.z + d.z * 0.55 * sc; b.oy = f.pos.y + 1.25 * sc;
      b.dx = d.x; b.dz = d.z;
      let len = b.range, hitCover = null;
      for (const c of this.covers) {
        if (c.destroyed || b.oy > c.h + 0.3) continue;
        const t = segBox(b.ox, b.oz, b.ox + d.x * len, b.oz + d.z * len, c, 0);
        if (t >= 0 && t * len < len) { len = t * len; hitCover = c; }
      }
      if (hitCover) this.damageCover(hitCover, b.dps * dt * 0.8);
      const ob = !b.clash && this.beams.find(x => {
        if (x === b || x.dead || x.clash || x.owner.team === f.team || x.owner.action !== x.action) return false;
        const dx = x.ox-b.ox, dz = x.oz-b.oz, along = dx*d.x+dz*d.z;
        return along > 0 && along <= len+x.range && b.dx*x.dx+b.dz*x.dz < -.82 &&
          Math.abs(dx*d.z-dz*d.x) < b.r+x.r+1.2 && !this.coverBetween(f.pos,x.owner.pos);
      });
      if (ob) {
        const rival = ob.owner;
        const c = { t: 0, dur: 1.8, a: b, b: ob, pa: this.clashPower(f), pb: this.clashPower(rival), pos: 0.5 };
        b.clash = ob.clash = c;
        for (const ray of [b, ob]) ray.action.channel = ray.action.t2 + c.dur + .1;
        this.emit('beamClash', { a: f.side, b: rival.side, x: (b.ox + ob.ox) / 2, z: (b.oz + ob.oz) / 2 });
        this.emit('interaction', { rule: 'beam-clash', side: f.side });
      }
      if (b.clash) {
        const c = b.clash;
        if (c.a === b) {
          c.t += dt;
          const lead = Math.tanh((c.pa - c.pb) / 25) * 0.32 * Math.min(1, c.t / c.dur);
          c.pos = 0.5 + lead + Math.sin(c.t * 22) * 0.03;
          if (c.t >= c.dur) this.resolveClash(c);
        }
        const other = c.a === b ? c.b : c.a;
        const span = len2(other.ox - b.ox, other.oz - b.oz);
        b.len = span * (c.a === b ? c.pos : 1 - c.pos);
        continue;
      }
      b.len = len;
      b.tick -= dt;
      if (b.tick > 0) continue;
      b.tick = 0.1;
      for (const t of this.targetsOf(f)) {
        if (t.dead) continue;
        const rx = t.pos.x - b.ox, rz = t.pos.z - b.oz;
        const along = rx * d.x + rz * d.z;
        if (along < 0 || along > len + t.radius()) continue;
        const perp = Math.abs(rx * d.z - rz * d.x);
        if (perp > b.r + t.radius()) continue;
        const ty = t.kind === 'fighter' ? t.chestY() : t.pos.y;
        if (Math.abs(ty - b.oy) > 1.6) continue;
        if (t.kind === 'clone') { this.popClone(t); continue; }
        if (t.kind === 'drone') { this.damageDrone(t, b.dps * 0.1); continue; }
        // A beam that reaches someone charging their own beam forces it out: beam clash.
        if (t.state === 'cast' && t.action && !t.action.fired && t.action.ab.mech === 'beam') {
          t.action.fired = true;
          t.facing = angleTo(t.pos, f.pos);
          t.action.channel = fireAbility(this, t, t.action.ab, t.action) || 0;
          continue;
        }
        applyHit(this, f, t, { kind: 'beam', dmg: b.dps * 0.1, kb: 1.4, stun: 0.14, tags: b.tags, ult: b.ult, dir: { x: d.x, z: d.z } });
      }
    }
    this.beams = this.beams.filter((b) => !b.dead);
  }
  clashPower(f) { return f.energy * 0.5 + (f.hp / f.maxHp) * 40 + f.powerMult() * 30 + this.rng() * 25; }
  resolveClash(c) {
    const win = c.pa >= c.pb ? c.a : c.b, lose = win === c.a ? c.b : c.a;
    lose.dead = true; win.clash = null; lose.clash = null;
    win.t = Math.max(0, win.dur - 0.45);
    win.action.channel = win.action.t2 + .45;
    const lf = lose.owner, wf = win.owner;
    this.emit('beamClashEnd', { winner: wf.side, loser: lf.side, x: lf.pos.x, z: lf.pos.z });
    applyHit(this, wf, lf, { kind: 'beam', dmg: win.dps * win.dur * 0.7, kb: 10, stun: 0.7, knockdown: true, unblockable: true, tags: win.tags, ult: win.ult, dir: norm(lf.pos.x - wf.pos.x, lf.pos.z - wf.pos.z) });
  }

  // ---- zones ------------------------------------------------------------------------------
  addZone(z) { z.uid = this.uid('z'); this.zones.push(z); this.emit('zoneStart', { uid: z.uid, kind: z.kind, sub: z.sub, side: z.owner ? z.owner.side : -1, x: z.x, z: z.z, radius: z.radius, color: z.color, ult: !!z.ult }); return z; }
  updateZones(dt) {
    for (const z of this.zones) {
      if (z.dead) continue;
      z.t += dt;
      const owner = z.owner;
      switch (z.kind) {
        case 'shockwave': {
          const r = z.radius * Math.min(1, z.t / z.dur);
          if (z.k == null) z.k = owner ? this.enemiesOf(owner).filter((t) => len2(t.pos.x - z.x, t.pos.z - z.z) < z.radius + 1).length : 1;
          for (const t of this.targetsOf(owner)) {
            if (t.dead || z.hit.has(t.uid)) continue;
            const d = len2(t.pos.x - z.x, t.pos.z - z.z);
            if (Math.abs(d - r) > 0.9 || t.pos.y > 1.2) continue;
            z.hit.add(t.uid);
            if (t.kind === 'clone') { this.popClone(t); continue; }
            if (t.kind === 'drone') continue;
            applyHit(this, owner, t, { kind: 'aoe', dmg: z.dmg * aoeFalloff(z.k), kb: 8, stun: 0.5, tags: z.tags, ult: z.ult, dir: norm(t.pos.x - z.x, t.pos.z - z.z) });
          }
          for (const c of this.covers) {
            if (c.destroyed || z.hit.has(c.uid)) continue;
            if (Math.abs(len2(c.x - z.x, c.z - z.z) - r) < 0.9) { z.hit.add(c.uid); this.damageCover(c, z.dmg * 0.5); }
          }
          if (z.t >= z.dur) z.dead = true;
          break;
        }
        case 'gravity': {
          for (const opp of this.enemiesOf(owner)) {
            if (opp !== this.targetOf(owner)) continue; // the well pulls the caster's target only
            const dx = z.x - opp.pos.x, dz = z.z - opp.pos.z, d = len2(dx, dz), R = z.radius * 1.4;
            if (d < R && d > 0.3) {
              const k = z.strength * 0.5 * (1 - d / R) * dt * opp.ts;
              opp.pos.x += (dx / d) * k; opp.pos.z += (dz / d) * k;
            }
          }
          for (const c of this.covers) {
            if (c.destroyed || c.kind !== 'crate') continue;
            const dx = z.x - c.x, dz = z.z - c.z, d = len2(dx, dz);
            if (d < z.radius * 1.5 && d > 1.2) {
              c.x += (dx / d) * 0.9 * dt; c.z += (dz / d) * 0.9 * dt;
              if (!z.pulledDebris) { z.pulledDebris = true; this.emit('interaction', { rule: 'gravity-debris', side: owner.side }); }
            }
          }
          if (z.t >= z.dur) {
            z.dead = true;
            this.areaBlast(owner, z.x, z.z, z.radius * 0.65, { dmg: z.dmg, kb: 10, knockdown: true, tags: z.tags, stun: 0.5 });
            this.emit('implode', { x: z.x, z: z.z, radius: z.radius, color: z.color });
          }
          break;
        }
        case 'field': {
          if (z.follow) { z.x = z.follow.pos.x; z.z = z.follow.pos.z; }
          z.tick -= dt;
          if (z.tick <= 0) {
            z.tick = 0.25;
            const inside = this.targetsOf(owner).filter((t) => !t.dead && len2(t.pos.x - z.x, t.pos.z - z.z) <= z.radius + t.radius());
            const fall = owner ? aoeFalloff(inside.filter((t) => t.kind === 'fighter').length) : 1;
            for (const t of inside) {
              if (t.kind === 'clone') { this.popClone(t); continue; }
              if (t.kind === 'drone') { this.damageDrone(t, 20); continue; }
              applyHit(this, owner, t, { kind: 'aoe', dmg: z.dps * 0.25 * fall, kb: 2, stun: 0.2, tags: z.tags, ult: z.ult, dir: norm(t.pos.x - z.x, t.pos.z - z.z) });
            }
          }
          if (z.t >= z.dur || (owner && owner.state === 'ko')) z.dead = true;
          break;
        }
        case 'strike': {
          if (z.follow) { z.x = z.follow.pos.x; z.z = z.follow.pos.z; }
          else if (z.track && z.t < z.delay - 0.5 && owner) {
            const opp = this.targetOf(owner);
            const dx = opp.pos.x - z.x, dz = opp.pos.z - z.z, d = len2(dx, dz);
            if (d > 0.05) { const s = Math.min(d, 3.6 * z.track * dt); z.x += (dx / d) * s; z.z += (dz / d) * s; }
          }
          if (z.t >= z.delay) {
            z.dead = true;
            if(z.dive && owner && owner.state!=='ko'){
              this.teleport(owner,z.x,z.z,true);
              owner.pos.y=0;owner.vel.y=0;
            }
            this.areaBlast(owner, z.x, z.z, z.radius, { dmg: z.dmg, kb: 7, knockdown: z.radius >= 3 || z.ult, burn: z.burn, tags: z.tags, ult: z.ult, stun: 0.45 });
            this.emit('explosion', { x: z.x, z: z.z, radius: z.radius, color: z.color, sub: z.sub, ult: !!z.ult, side: owner ? owner.side : -1 });
          }
          break;
        }
        case 'portal': if (z.t >= z.dur) z.dead = true; break;
        default: if (z.t >= (z.dur || 1)) z.dead = true;
      }
    }
    this.zones = this.zones.filter((z) => !z.dead);
  }
  areaBlast(owner, x, z, radius, o) {
    const inside = this.targetsOf(owner).filter((t) => !t.dead && len2(t.pos.x - x, t.pos.z - z) - t.radius() <= radius && t.pos.y <= 3.5);
    const fall = owner ? aoeFalloff(inside.filter((t) => t.kind === 'fighter').length) : 1;
    for (const t of inside) {
      if (t.kind === 'clone') { this.popClone(t); continue; }
      if (t.kind === 'drone') { this.damageDrone(t, 999); continue; }
      const dir = norm(t.pos.x - x, t.pos.z - z);
      applyHit(this, owner, t, { kind: 'aoe', dmg: o.dmg * fall, kb: o.kb, stun: o.stun ?? 0.45, knockdown: o.knockdown, freeze: o.freeze, burn: o.burn, tags: o.tags || ['aoe'], ult: o.ult, dir: dir.x || dir.z ? dir : { x: 1, z: 0 } });
    }
    for (const c of this.covers) {
      if (!c.destroyed && len2(c.x - x, c.z - z) < radius + 0.5) this.damageCover(c, o.dmg * 0.6);
    }
  }

  // ---- clones & drones --------------------------------------------------------------------
  spawnClone(owner, o) {
    const c = {
      uid: this.uid('cl'), kind: 'clone', owner, pos: { x: owner.pos.x, y: 0, z: owner.pos.z }, vel: { x: 0, y: 0, z: 0 },
      facing: owner.facing, t: 0, life: o.life, dmg: o.dmg, angle: o.angle, stride: 0, dead: false, radius: () => 0.45,
    };
    this.clones.push(c);
    this.emit('cloneSpawn', { side: owner.side, uid: c.uid });
  }
  popClone(c) {
    if (c.dead) return;
    c.dead = true;
    this.emit('clonePop', { uid: c.uid, x: c.pos.x, z: c.pos.z, side: c.owner.side });
  }
  updateClones(dt) {
    for (const c of this.clones) {
      if (c.dead) continue;
      c.t += dt;
      const opp = this.targetOf(c.owner);
      if (c.t >= c.life || !opp || opp.state === 'ko' || this.phase !== 'fight') { this.popClone(c); continue; }
      let tx, tz;
      if (c.t < 1.2) { c.angle += dt * 1.4; tx = opp.pos.x + Math.sin(c.angle) * 3; tz = opp.pos.z + Math.cos(c.angle) * 3; }
      else { tx = opp.pos.x; tz = opp.pos.z; }
      const dx = tx - c.pos.x, dz = tz - c.pos.z, d = len2(dx, dz);
      const sp = 6.5;
      if (d > 0.05) { c.vel.x = (dx / d) * sp; c.vel.z = (dz / d) * sp; }
      c.pos.x += c.vel.x * dt; c.pos.z += c.vel.z * dt; c.stride += sp * dt;
      const p = this.clampToArena(c.pos.x, c.pos.z, 0.6); c.pos.x = p.x; c.pos.z = p.z;
      c.facing = angleTo(c.pos, opp.pos);
      if (c.t > 0.9 && len2(opp.pos.x - c.pos.x, opp.pos.z - c.pos.z) < 1.1) {
        c.dead = true;
        this.emit('cloneExplode', { uid: c.uid, x: c.pos.x, z: c.pos.z, side: c.owner.side });
        applyHit(this, c.owner, opp, { kind: 'aoe', dmg: c.dmg, kb: 5, stun: 0.35, tags: ['clone', 'aoe'], dir: norm(opp.pos.x - c.pos.x, opp.pos.z - c.pos.z) });
      }
    }
    this.clones = this.clones.filter((c) => !c.dead);
  }
  spawnDrone(owner, o) {
    const d = { uid: this.uid('dr'), kind: 'drone', owner, pos: { x: owner.pos.x, y: 2.2, z: owner.pos.z }, angle: o.angle, t: 0, life: o.life, hp: 50, fireT: 0.6 + o.angle * 0.2, rate: o.rate, dmg: o.dmg, color: o.color, dead: false, radius: () => 0.35 };
    this.drones.push(d);
    this.emit('droneSpawn', { side: owner.side, uid: d.uid });
  }
  damageDrone(d, dmg) {
    if (d.dead) return;
    d.hp -= dmg;
    if (d.hp <= 0) { d.dead = true; this.emit('droneDestroyed', { uid: d.uid, x: d.pos.x, y: d.pos.y, z: d.pos.z }); this.emit('interaction', { rule: 'area-pops-clones' }); }
  }
  updateDrones(dt) {
    for (const d of this.drones) {
      if (d.dead) continue;
      d.t += dt; d.angle += dt * 1.6;
      const o = d.owner;
      if (d.t >= d.life || o.state === 'ko' || this.phase !== 'fight') { d.dead = true; this.emit('droneDestroyed', { uid: d.uid, x: d.pos.x, y: d.pos.y, z: d.pos.z, quiet: true }); continue; }
      d.pos.x = o.pos.x + Math.sin(d.angle) * 1.5; d.pos.z = o.pos.z + Math.cos(d.angle) * 1.5; d.pos.y = o.pos.y + 2.2;
      d.fireT -= dt;
      const opp = this.targetOf(o);
      if (d.fireT <= 0 && opp && opp.state !== 'ko' && len2(opp.pos.x - d.pos.x, opp.pos.z - d.pos.z) < 18 && !this.coverBetween(d.pos, opp.pos)) {
        d.fireT = d.rate;
        this.spawnProjectile(o, { x: d.pos.x, y: d.pos.y, z: d.pos.z, yaw: angleTo(d.pos, opp.pos), speed: 22, r: 0.18, dmg: d.dmg, tags: ['energy', 'projectile', 'drone'], kind: 'droneShot', color: d.color, life: 1.2, stun: 0.15, kb: 1 });
      }
    }
    this.drones = this.drones.filter((d) => !d.dead);
  }

  // ---- chaos mode -------------------------------------------------------------------------
  updatePickups(dt) {
    for (const p of this.pickups) {
      p.t += dt;
      if (p.t > p.life) { p.dead = true; continue; }
      for (const f of this.fighters) {
        if (f.state === 'ko' || len2(f.pos.x - p.x, f.pos.z - p.z) > 1.1) continue;
        p.dead = true;
        if (p.type === 'heal') f.hp = Math.min(f.maxHp, f.hp + 140);
        if (p.type === 'energy') f.energy = 100;
        if (p.type === 'ult') f.ult = Math.min(100, f.ult + 35);
        if (p.type === 'rage') f.buffs.rage = { t: 8 };
        if (p.type === 'haste') f.buffs.haste = { t: 8 };
        this.emit('pickup', { side: f.side, pk: p.type, x: p.x, z: p.z });
        break;
      }
    }
    this.pickups = this.pickups.filter((p) => !p.dead);
  }
  stepChaos(dt) {
    const c = this.chaos;
    c.pickupT -= dt; c.eventT -= dt;
    if (c.lowGravT > 0) { c.lowGravT -= dt; if (c.lowGravT <= 0) this.gravityMult = 1; }
    if (c.pickupT <= 0 && this.pickups.length < 3) {
      c.pickupT = 7 + this.rng() * 4;
      const a = this.rng() * TAU, r = 2 + this.rng() * (this.R - 4);
      const p = this.clampToArena(Math.sin(a) * r, Math.cos(a) * r, 1.5);
      const type = this.rng.pick(['heal', 'energy', 'ult', 'rage', 'haste']);
      this.pickups.push({ uid: this.uid('pu'), type, x: p.x, z: p.z, t: 0, life: 12 });
      this.emit('pickupSpawn', { pk: type, x: p.x, z: p.z });
    }
    if (c.eventT <= 0) {
      c.eventT = 14 + this.rng() * 6;
      const name = this.rng.pick(['meteorShower', 'lowGravity', 'storm', 'giantMode', 'energySurge']);
      this.emit('chaosEvent', { name });
      if (name === 'meteorShower') {
        for (let i = 0; i < 7; i++) {
          const a = this.rng() * TAU, r = this.rng() * (this.R - 2);
          this.addZone({ kind: 'strike', sub: 'meteor', owner: null, x: Math.sin(a) * r, z: Math.cos(a) * r, t: -i * 0.35, delay: 1.2, radius: 2.4, dmg: 70, tags: ['fire', 'meteor'], burn: 1, color: '#ff9a3c' });
        }
      } else if (name === 'lowGravity') { this.gravityMult = 0.35; c.lowGravT = 8; }
      else if (name === 'storm') {
        for (const f of this.fighters) {
          if (f.state === 'ko') continue;
          f.buffs.wet = { t: 8 };
          this.addZone({ kind: 'strike', sub: 'lightning', owner: null, x: f.pos.x, z: f.pos.z, t: 0, delay: 1.3, radius: 1.8, dmg: 45, tags: ['electric'], color: '#bfefff' });
        }
      } else if (name === 'giantMode') {
        const alive = this.fighters.filter((x) => x.state !== 'ko');
        const f = this.rng.pick(alive.length === this.fighters.length ? this.fighters : alive);
        f.buffs.size = { t: 7, scale: 1.6 };
        this.emit('size', { side: f.side, by: -1, scale: 1.6 });
      } else if (name === 'energySurge') {
        for (const f of this.fighters) { f.energy = 100; f.ult = Math.min(100, f.ult + 30); }
      }
    }
  }

  // ---- perception + snapshots -------------------------------------------------------------
  recordHistory() {
    for (const f of this.fighters) {
      const a = f.action;
      const h = this.history[f.side] || (this.history[f.side] = []);
      h.push({
        t: this.time, x: f.pos.x, y: f.pos.y, z: f.pos.z, vx: f.vel.x, vz: f.vel.z, facing: f.facing, state: f.state,
        move: a && a.kind === 'move' ? a.id : null, mt: a && a.kind === 'move' ? a.t : 0,
        phase: a && a.kind === 'move' ? (a.t < a.m.startup ? 'startup' : a.t < a.m.startup + a.m.active ? 'active' : 'recovery') : null,
        cast: a && a.kind === 'cast' ? a.ab : null, castT: a && a.kind === 'cast' ? a.t : 0, fired: a && a.kind === 'cast' ? a.fired : false,
        invis: !!f.buffs.invis, hp: f.hp, maxHp: f.maxHp, stamina: f.stamina, energy: f.energy, ult: f.ult,
        tags: f.stateTags(), scale: f.scale(),
      });
      if (h.length > HISTORY) h.shift();
    }
  }
  observe(side, delay) {
    const h = this.history[side];
    if (!h || !h.length) return null;
    const t = this.time - delay;
    for (let i = h.length - 1; i >= 0; i--) if (h[i].t <= t) return h[i];
    return h[0];
  }

  snapshot() {
    const F = this.fighters.map((f) => {
      const a = f.action;
      return {
        x: f.pos.x, y: f.pos.y, z: f.pos.z, face: f.facing, st: f.state, stt: f.stateTime, stride: f.stride,
        tm: f.team, tg: f.target ? f.target.side : this.targetOf(f)?.side ?? -1,
        mv: a ? (a.kind === 'move' ? a.id : a.kind === 'cast' ? a.ab.mech : a.kind) : null,
        at: a ? (a.kind === 'cast' ? (a.fired ? a.ab.castTime + a.t2 : a.t) : a.t ?? 0) : 0,
        ...(f.flags.desperateUntil>this.time?{desperate:f.flags.desperateUntil-this.time}:{}),
        ...(f.flags.wallUntil>this.time?{wall:true}:{}),
        ...(f.flags.setup?.until>this.time?{assist:f.flags.setup.side}:{}),
        ...(a?.id==='jumpSlam'&&a.m.startup<.2?{dive:true}:{}),
        ...(a?.finisher ? {fin:true}:{}),
        ...(a?.cancel ? {cancel:true}:{}),
        ...(f.reaction ? {rx:[f.reaction.kind,f.reaction.age,f.reaction.side]}:{}),
        skill: a?.kind==='cast' ? a.key : null,
        ct: a && a.kind === 'cast' ? a.ab.castTime : 0, ult: a && a.kind === 'cast' && a.key === 'ult',
        hp: f.hp, mhp: f.maxHp, sta: f.stamina, en: f.energy, um: f.ult, sc: f.scale(),
        inv: !!f.buffs.invis, sh: f.buffs.shield ? f.buffs.shield.hp / f.buffs.shield.max : 0, fly: !!f.buffs.flight,
        wet: !!f.buffs.wet, burn: !!f.buffs.burning, spd: !!(f.buffs.speed || f.buffs.haste), rage: !!f.buffs.rage,
        refl: !!f.buffs.reflect, abs: !!f.buffs.absorb, rg: !!f.buffs.regen, dil: !!f.buffs.dilated, tr: f.transformed,
        combo: f.comboHits, cw: f.counterWindow > 0,
        cds: f.abilities.map((ab, i) => [f.cooldowns[i] || 0, ab.cooldown, f.energy >= ab.energyCost]),
      };
    });
    const struggles=[];
    for(const ray of this.beams){
      const c=ray.clash;
      if(c&&c.a===ray&&!ray.dead&&!c.b.dead)
        struggles.push([ray.owner.side,c.b.owner.side,c.pos,c.dur-c.t]);
    }
    return {
      ...(struggles.length?{struggles}:{}),
      t: this.time, phase: this.phase, f: F,
      p: this.projectiles.map((p) => ({ id: p.uid, x: p.x, y: p.y, z: p.z, vx: p.vx, vz: p.vz, r: p.r, c: p.color, k: p.kind, s: p.owner.side ?? p.owner.owner?.side ?? -1 })),
      b: this.beams.map((b) => ({ id: b.uid, x: b.ox, y: b.oy, z: b.oz, dx: b.dx, dz: b.dz, len: b.len, r: b.r, c: b.color, cl: !!b.clash, s: b.owner.side })),
      z: this.zones.map((z) => ({ id: z.uid, k: z.kind, s: z.sub, x: z.x, z: z.z, r: z.radius ?? z.r, t: z.t, d: z.dur ?? z.delay, c: z.color, a: z.a, b: z.b, o: z.owner ? z.owner.side : -1, u: !!z.ult })),
      cl: this.clones.map((c) => ({ id: c.uid, x: c.pos.x, z: c.pos.z, face: c.facing, stride: c.stride, o: c.owner.side, t: c.t })),
      dr: this.drones.map((d) => ({ id: d.uid, x: d.pos.x, y: d.pos.y, z: d.pos.z, c: d.color, o: d.owner.side })),
      ...(this.station ? {station:{...this.station}} : {}),
      scars:this.scars.slice(),
      broken:this.covers.map(c=>c.destroyed?Math.round(c.brokenAt*100)/100:null),
      cv: this.covers.map((c) => (c.destroyed ? null : [c.x, c.z, c.hp / c.maxHp])),
      pu: this.pickups.map((p) => ({ id: p.uid, x: p.x, z: p.z, k: p.type, t: p.t })),
    };
  }
}
