// Runtime for every ability mechanic. fireAbility runs when a cast finishes its wind-up and
// returns how long the caster stays channelling (beams, flurries, barrages).
import { applyHit } from './combat.js';
import { angleTo, fwd, len2, norm, TAU, clamp } from './util.js';

export function fireAbility(w, f, ab, action) {
  const h = HANDLERS[ab.mech];
  if (!h) return 0;
  const opp = w.opponentOf(f);
  const isUlt = action.key === 'ult';
  const ch = h(w, f, ab, opp, action.opts || {}, action, isUlt) || 0;
  w.emit('abilityFire', { side: f.side, mech: ab.mech, name: ab.name, key: action.key, ult: isUlt, color: ab.color });
  return ch;
}

function projKind(ab) {
  if (ab.mech === 'ice') return 'ice';
  if (ab.mech === 'pull') return 'tether';
  if (ab.tags.includes('slash')) return 'slash';
  if (ab.tags.includes('explosive')) return 'rocket';
  if (ab.tags.includes('physical')) return 'thrown';
  if (ab.tags.includes('electric')) return 'spark';
  return 'orb';
}

const HANDLERS = {
  projectile(w, f, ab, opp, o, action, ult) {
    const n = ab.count || 1;
    const fireOne = (i) => {
      if (f.state === 'ko' || w.phase !== 'fight') return;
      let yaw = w.aimYaw(f, opp, ab.speed);
      if (n > 1) yaw += (w.rng() - 0.5) * (ab.spread || 0.6) * 2;
      w.spawnProjectile(f, {
        returning: ab.returning, yaw, speed: ab.speed * (n > 1 ? 0.85 + 0.3 * w.rng() : 1), r: ab.radius, dmg: ab.damage, tags: ab.tags,
        homing: ab.homing, life: (ab.range || 22) / ab.speed + (ab.homing ? 1.5 : 0.6), color: ab.color, kind: projKind(ab),
        stun: ab.stun ?? 0.35, kb: ab.kb ?? (n > 1 ? 3 : 4.5), ult, side: i % 2 ? 1 : -1,
      });
    };
    if (n === 1) { fireOne(0); return 0; }
    for (let i = 0; i < n; i++) w.schedule(i * 0.08, () => fireOne(i));
    return n * 0.08;
  },
  ice(w, f, ab, opp) {
    w.spawnProjectile(f, { yaw: w.aimYaw(f, opp, ab.speed), speed: ab.speed, r: ab.radius, dmg: ab.damage, tags: ab.tags, life: ab.range / ab.speed + 0.5, color: ab.color, kind: 'ice', freeze: ab.freeze, stun: 0.3, kb: 2 });
  },
  pull(w, f, ab, opp) {
    w.spawnProjectile(f, { yaw: w.aimYaw(f, opp, ab.speed), speed: ab.speed, r: ab.radius, dmg: ab.damage, tags: ab.tags, life: ab.range / ab.speed, color: ab.color, kind: 'tether', pull: true, stun: ab.stun, kb: 0 });
  },
  throwObject(w, f, ab, opp) {
    const c = f.def.id === 'doraemon' ? null : w.nearestCover(f.pos, 3.8);
    let r = ab.radius;
    if (c) { r = clamp((c.w + c.d) / 3.2, 0.55, 1.1); w.destroyCover(c, true); }
    w.emit('lift', { side: f.side, fromCover: !!c });
    w.spawnProjectile(f, { yaw: w.aimYaw(f, opp, ab.speed), speed: ab.speed, r, dmg: ab.damage, tags: ab.tags, life: ab.range / ab.speed + 0.4, color: ab.color, kind: 'rock', kb: 9, knockdown: true, stun: 0.6, y: f.pos.y + 1.6 * f.scale() });
  },
  beam(w, f, ab, opp, o, action, ult) {
    w.spawnBeam(f, ab, action, ult);
    return ab.duration;
  },
  shockwave(w, f, ab, opp, o, action, ult) {
    w.addZone({ kind: 'shockwave', owner: f, x: f.pos.x, z: f.pos.z, t: 0, dur: ab.duration, radius: ab.radius, dmg: ab.damage, tags: ab.tags, hit: new Set(), color: ab.color, ult });
  },
  teleport(w, f, ab, opp, o) {
    const mode = o.mode || ab.mode;
    let x, z;
    if (mode === 'away') {
      const d = norm(f.pos.x - opp.pos.x, f.pos.z - opp.pos.z);
      const c = norm(-f.pos.x, -f.pos.z); // toward centre so we never teleport off the roof
      const dir = norm(d.x * 0.6 + c.x * 0.4, d.z * 0.6 + c.z * 0.4);
      x = f.pos.x + dir.x * ab.range; z = f.pos.z + dir.z * ab.range;
    } else if (mode === 'flank') {
      const s = w.rng() < 0.5 ? 1 : -1, yaw = opp.facing + s * Math.PI / 2;
      x = opp.pos.x + Math.sin(yaw) * 2.0; z = opp.pos.z + Math.cos(yaw) * 2.0;
    } else {
      x = opp.pos.x - Math.sin(opp.facing) * 1.5; z = opp.pos.z - Math.cos(opp.facing) * 1.5;
    }
    w.teleport(f, x, z);
    f.iframes = Math.max(f.iframes, 0.22);
    f.facing = angleTo(f.pos, opp.pos);
  },
  portal(w, f, ab, opp) {
    const fw = fwd(f.facing);
    const a = { x: f.pos.x + fw.x * 1.8, z: f.pos.z + fw.z * 1.8 };
    const s = w.rng() < 0.5 ? 1 : -1, yaw = angleTo(f.pos, opp.pos) + s * Math.PI / 2;
    const b = w.clampToArena(opp.pos.x + Math.sin(yaw) * 3.2, opp.pos.z + Math.cos(yaw) * 3.2, 1.5);
    w.zones = w.zones.filter((zn) => !(zn.kind === 'portal' && zn.owner === f));
    w.addZone({ kind: 'portal', owner: f, a: w.clampToArena(a.x, a.z, 1.5), b, t: 0, dur: ab.duration, r: ab.radius, color: ab.color });
  },
  gravity(w, f, ab, opp) {
    const p = w.leadPoint(f, opp, 0.35);
    w.addZone({ kind: 'gravity', owner: f, x: p.x, z: p.z, t: 0, dur: ab.duration, radius: ab.radius, strength: ab.strength, dmg: ab.damage, tags: ab.tags, color: ab.color });
  },
  shield(w, f, ab) { f.buffs.shield = { t: ab.duration, hp: ab.amount, max: ab.amount, color: ab.color }; },
  invisibility(w, f, ab) { f.buffs.invis = { t: ab.duration }; },
  speed(w, f, ab) { f.buffs.speed = { t: ab.duration, mult: ab.mult }; },
  clones(w, f, ab, opp) {
    const n = ab.count || 2;
    for (let i = 0; i < n; i++) w.spawnClone(f, { angle: (i / n) * TAU + w.rng(), life: ab.duration, dmg: ab.damage });
    // The real fighter side-steps so the opponent has to guess.
    const side = angleTo(f.pos, opp.pos) + (w.rng() < 0.5 ? 1 : -1) * Math.PI / 2;
    w.teleport(f, f.pos.x + Math.sin(side) * 2.2, f.pos.z + Math.cos(side) * 2.2, true);
  },
  meteor(w, f, ab, opp, o, action, ult) {
    const n = ab.count || 1;
    const base = w.leadPoint(f, opp, 0.6);
    for (let i = 0; i < n; i++) {
      let x = base.x, z = base.z;
      if (i > 0) { const a = w.rng() * TAU, r = Math.sqrt(w.rng()) * (ab.spread || 3); x += Math.sin(a) * r; z += Math.cos(a) * r; }
      const p = w.clampToArena(x, z, 0.5);
      w.addZone({ kind: 'strike', dive: ab.dive || (ult && f.def.id==='superman'), sub: ab.kind || 'meteor', owner: f, x: p.x, z: p.z, t: 0, delay: ab.delay + i * 0.14, radius: ab.radius, dmg: ab.damage, tags: ab.tags, track: ab.track || 0, burn: ab.tags.includes('fire') ? 1.5 : 0, color: ab.color, ult });
    }
  },
  electricAoe(w, f, ab, opp, o, action, ult) {
    w.addZone({ kind: 'field', owner: f, follow: f, x: f.pos.x, z: f.pos.z, t: 0, dur: ab.duration, radius: ab.radius, dps: ab.damage / ab.duration, tick: 0, tags: ab.tags, color: ab.color, ult });
  },
  fireExplosion(w, f, ab, opp, o, action, ult) {
    const n = ab.count || 1;
    const self = ab.target === 'self';
    const base = self ? { x: f.pos.x, z: f.pos.z } : w.leadPoint(f, opp, 0.5);
    for (let i = 0; i < n; i++) {
      let x = base.x, z = base.z;
      if (i > 0) { const a = w.rng() * TAU, r = Math.sqrt(w.rng()) * (ab.spread || 3); x += Math.sin(a) * r; z += Math.cos(a) * r; }
      const p = w.clampToArena(x, z, 0.5);
      w.addZone({ kind: 'strike', sub: self ? 'nova' : 'fire', owner: f, follow: self ? f : null, x: p.x, z: p.z, t: 0, delay: ab.delay + i * 0.22, radius: ab.radius, dmg: ab.damage, tags: ab.tags, burn: ab.burn || 1.5, color: ab.color, ult });
    }
    if (self) f.iframes = Math.max(f.iframes, ab.delay + 0.1);
  },
  regen(w, f, ab) { f.buffs.regen = { t: ab.duration, rate: ab.amount / ab.duration }; },
  flight(w, f, ab) { f.buffs.flight = { t: ab.duration, h: ab.height }; },
  reflect(w, f, ab) { f.buffs.reflect = { t: ab.duration }; },
  absorb(w, f, ab) { f.buffs.absorb = { t: ab.duration, ratio: ab.ratio }; },
  timeDilation(w, f, ab, opp) {
    opp.buffs.dilated = { t: ab.duration, factor: ab.factor };
    w.emit('timeDilation', { side: f.side, tgt: opp.side, dur: ab.duration });
  },
  transform(w, f, ab) {
    f.transformed = true;
    switch(ab.bonus){
      case 'energy': f.energy=100; break;
      case 'stamina': f.stamina=100; break;
      case 'regen': f.buffs.regen={t:5,rate:f.maxHp*.022}; break;
      case 'shield': f.buffs.shield={t:6,hp:130,max:130,color:ab.color}; break;
      case 'reflect': f.buffs.reflect={t:1.7}; break;
      case 'evade': f.iframes=Math.max(f.iframes,1); break;
    }
    f.hp = Math.min(f.maxHp, f.hp + f.maxHp * (ab.heal || 0));
    w.emit('transform', { side: f.side, name: ab.name, color: ab.color });
  },
  size(w, f, ab, opp) {
    const tgt = ab.target === 'enemy' ? opp : f;
    tgt.buffs.size = { t: ab.duration, scale: ab.scale };
    w.emit('size', { side: tgt.side, by: f.side, scale: ab.scale });
  },
  drones(w, f, ab) {
    w.drones = w.drones.filter((d) => d.owner !== f);
    const n = ab.count || 2;
    for (let i = 0; i < n; i++) w.spawnDrone(f, { angle: (i / n) * TAU, life: ab.duration, dmg: ab.damage, rate: ab.fireRate, color: ab.color });
  },
  absorbStub() {},
  aoe(w, f, ab, opp, o, action, ult) {
    w.areaBlast(f, f.pos.x, f.pos.z, ab.radius, { dmg: ab.damage, kb: ab.repel ?? 9, knockdown: ab.knockdown !== false, freeze: ab.freeze || 0, tags: ab.tags, ult, stun: 0.5 });
    w.emit('aoe', { side: f.side, x: f.pos.x, z: f.pos.z, radius: ab.radius, color: ab.color, tags: ab.tags, ult });
  },
  flurry(w, f, ab, opp, o, action, ult) {
    if (ab.dilate) { opp.buffs.dilated = { t: ab.dilateTime, factor: ab.dilate }; w.emit('timeDilation', { side: f.side, tgt: opp.side, dur: ab.dilateTime }); }
    const hits = ab.hits || 8, per = ab.damage / (hits + 1), gap = 0.12;
    const entry = angleTo(opp.pos,f.pos);
    const step = (i) => {
      if (f.state !== 'cast' || f.action !== action || action.cancelled || opp.state === 'ko' || w.phase !== 'fight') return;
      const yaw = ab.pattern==='orbit' ? entry + TAU*i/hits :
        ab.pattern==='straight' ? entry :
        ab.pattern==='zigzag' ? entry+(i%2?1:-1)*.95 : w.rng()*TAU;
      const p = w.clampToArena(opp.pos.x + Math.sin(yaw) * 1.1, opp.pos.z + Math.cos(yaw) * 1.1, 0.8);
      f.pos.x = p.x; f.pos.z = p.z; f.pos.y = opp.pos.y; f.facing = angleTo(f.pos, opp.pos);
      w.emit('flurryHit', { side: f.side, i, x: f.pos.x, z: f.pos.z });
      const last = i === hits - 1;
      const res = applyHit(w, f, opp, { kind: 'melee', dmg: last ? per * 2 : per, kb: last ? 11 : 0.5, stun: last ? 0.6 : 0.25, knockdown: last, tags: ['melee','physical',f.def.id==='sasuke'?'electric':['kratos','deadpool'].includes(f.def.id)?'slash':'blunt'], ult, dir: norm(opp.pos.x - f.pos.x, opp.pos.z - f.pos.z) });
      if (res.result === 'blocked' || res.result === 'parried' || res.result === 'negated') { action.cancelled = true; action.channel = 0; }
    };
    for (let i = 0; i < hits; i++) w.schedule(0.05 + i * gap, () => step(i));
    f.iframes = Math.max(f.iframes, hits * gap * 0.5);
    return hits * gap + 0.1;
  },
};
