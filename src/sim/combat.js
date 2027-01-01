import {cue,linkStrike} from './advanced.js';
// Hit detection for melee and the single damage resolver every attack goes through.
import { finishers } from './finishers.js';
import { matchInteractions } from '../data/interactions.js';
import { wrapAngle, len2, norm, fwd } from './util.js';

export const PARRY_WINDOW = 0.12;
const STUN_BUDGET = 2.6; // seconds of stun allowed in any 3 s window before a forced breakout

// Melee: called every step of an attack's active frames. Each target can be hit once per swing.
export function meleeCheck(w, att, a) {
  const m = a.m;
  if(m.grab&&a.connected)return;
  const sc = att.scale();
  const reach = m.reach * (sc > 1 ? 1 + (sc - 1) * 0.8 : 1 - (1 - sc) * 0.5);
  if(a.id==='jumpSlam'&&!a.groundHit){
    a.groundHit=true;
    w.impact(att.pos.x,att.pos.z,2.1,true);
  }
  for (const t of w.targetsOf(att)) {
    if (a.hits.has(t.uid) || t.dead) continue;
    const dx = t.pos.x - att.pos.x, dz = t.pos.z - att.pos.z;
    const d = len2(dx, dz) - t.radius();
    if (d > reach) continue;
    const ang = Math.abs(wrapAngle(Math.atan2(dx, dz) - att.facing));
    if (ang > m.arc / 2 + (d < 0.2 ? 0.8 : 0)) continue;
    const dy = t.pos.y - att.pos.y;
    const tol = m.air || m.jump ? 2.8 : att.buffs.flight ? 3 : 1.3;
    if (Math.abs(dy) > tol) continue;
    const cov = w.coverBetween(att.pos, t.pos);
    if (cov) {
      if (!a.hits.has(cov.uid)) { a.hits.add(cov.uid); w.damageCover(cov, m.dmg * 0.9 * att.powerMult()); a.blocked = true; }
      continue;
    }
    a.hits.add(t.uid);
    if (t.kind === 'clone') { w.popClone(t); a.connected = true; continue; }
    if (t.kind === 'drone') { w.damageDrone(t, m.dmg); a.connected = true; continue; }
    const tags = ['melee', 'physical'];
    if (m.heavy) tags.push('heavy');
    if (m.tags) tags.push(...m.tags);
    const depth = (a.prior?.get(t.uid)||0)+1;
    const finish = a.finisher && depth===3 ? finishers[att.def.id] : null;
    const res = applyHit(w, att, t, {
      kind: 'melee', finish, dmg: m.dmg, kb: m.kb, launch: m.launch || 0, stun: m.stun, knockdown: !!m.knockdown,
      guardBreak: !!m.guardBreak, unblockable: !!m.unblockable, grab: !!m.grab, heavy: !!m.heavy,
      tags, dir: norm(dx, dz), move: a.id, throwDir:a.throwDir,
    });
    if (res.result === 'hit') {
      a.connected = true;
      if(res.dmg>0)a.contacts.set(t.uid,depth);
    }
    if(m.grab&&res.result==='hit')return;
    if (att.action !== a) return; // a parry interrupts the entire swing
    if (!['hit','dodged','none'].includes(res.result)) a.blocked = true;
  }
  // Punching cover directly in front breaks it eventually.
  if (!a.coverChecked && !a.connected) {
    a.coverChecked = true;
    const f = fwd(att.facing);
    const end={y:att.pos.y,x:att.pos.x+f.x*reach,z:att.pos.z+f.z*reach};
    if(a.blocked)return;
    const obstacle=w.coverBetween(att.pos,end);
    if(obstacle && a.hits.has(obstacle.uid))return;
    if(obstacle && att.pos.y<obstacle.h){
      w.damageCover(obstacle,m.dmg*.9*att.powerMult());
      a.hits.add(obstacle.uid);
      return;
    }
    const px=end.x,pz=end.z;
    for (const c of w.covers) {
      if (c.destroyed || a.hits.has(c.uid) || att.pos.y>=c.h) continue;
      if (Math.abs(px - c.x) < c.w / 2 + 0.3 && Math.abs(pz - c.z) < c.d / 2 + 0.3) { w.damageCover(c, m.dmg * 0.9 * att.powerMult()); break; }
    }
  }
}

// hit: { kind: melee|projectile|beam|aoe|dot, dmg, kb, launch, stun, knockdown, guardBreak,
//        unblockable, grab, heavy, tags[], dir{x,z}, freeze, burn, pull, ult, from{x,z} }
// Returns { result: hit|blocked|parried|dodged|absorbed|shielded|negated|reflect|none, dmg }
export function applyHit(w, att, tgt, hit) {
  if (!tgt || tgt.state === 'ko' || w.phase !== 'fight') return { result: 'none', dmg: 0 };
  if (att && att.state === 'ko' && hit.kind === 'melee') return { result: 'none', dmg: 0 };
  if (att && att !== tgt && att.team === tgt.team) return { result: 'none', dmg: 0 }; // no friendly fire
  if (hit.grab && (tgt.state === 'attack' || tgt.pos.y > 0.3 || tgt.state === 'down')) return { result: 'none', dmg: 0 };
  const dir = hit.dir && (hit.dir.x || hit.dir.z) ? hit.dir : (att ? norm(tgt.pos.x - att.pos.x, tgt.pos.z - att.pos.z) : { x: 0, z: 1 });

  // Invulnerability frames (dodges, get-ups, ultimate start-up).
  if (tgt.iframes > 0 && hit.kind !== 'dot') {
    if (tgt.state === 'dodge' && tgt.action && !tgt.action.perfectUsed && tgt.action.t < 0.2) {
      tgt.action.perfectUsed = true;
      tgt.counterWindow = 1.1;
      tgt.stats.perfectDodges++;
      w.emit('perfectDodge', { side: tgt.side, by: att ? att.side : -1, x: tgt.pos.x, z: tgt.pos.z });
    }
    return { result: 'dodged', dmg: 0 };
  }

  const tags = hit.tags || [];
  const states = tgt.stateTags();
  let mult = 1, extraStun = 0, shieldMult = 1;
  for (const r of matchInteractions(tags, states)) {
    switch (r.effect) {
      case 'negate': w.emit('negated', { side: tgt.side, rule: r.id }); return { result: 'negated', dmg: 0 };
      case 'reflect':
        if (hit.kind === 'projectile') { tgt.stats.reflects++; return { result: 'reflect', dmg: 0 }; }
        break;
      case 'convert':
        if (hit.kind !== 'melee' && !tags.includes('physical')) {
          const gain = hit.dmg * r.ratio;
          tgt.energy = Math.min(100, tgt.energy + gain);
          tgt.ult = Math.min(100, tgt.ult + gain * 0.4);
          w.emit('absorb', { side: tgt.side, amount: gain, x: tgt.pos.x, z: tgt.pos.z });
          w.emit('interaction', { rule: r.id, side: tgt.side });
          return { result: 'absorbed', dmg: 0 };
        }
        break;
      case 'shieldAbsorb':
        if (hit.kind === 'projectile') {
          const s = tgt.buffs.shield;
          s.hp -= hit.dmg * (tags.includes('heavy') || tags.includes('physical') ? 2 : 1);
          w.emit('shieldHit', { side: tgt.side, x: tgt.pos.x, z: tgt.pos.z });
          if (s.hp <= 0) { tgt.endBuff('shield'); w.emit('shieldBreak', { side: tgt.side }); }
          w.emit('interaction', { rule: r.id, side: tgt.side });
          return { result: 'shielded', dmg: 0 };
        }
        break;
      case 'shieldBreaker': shieldMult = r.mult; break;
      case 'interrupt':
        mult *= r.mult;
        if (!tgt.flags.interruptSent) { tgt.flags.interruptSent = true; w.emit('interrupt', { side: tgt.side, name: tgt.action?.ab?.name, by: att ? att.side : -1 }); }
        break;
      case 'amplify': mult *= r.mult; extraStun = Math.max(extraStun, r.stun || 0); w.emit('interaction', { rule: r.id, side: tgt.side }); break;
      case 'thaw':
        mult *= r.mult;
        if (tgt.state === 'frozen') { tgt.setState('idle'); w.emit('thaw', { side: tgt.side, shatter: true }); }
        w.emit('interaction', { rule: r.id, side: tgt.side });
        break;
      case 'extinguish': if (tgt.buffs.burning) { tgt.endBuff('burning'); w.emit('interaction', { rule: r.id, side: tgt.side }); } break;
      case 'dry': mult *= r.mult; if (tgt.buffs.wet) tgt.endBuff('wet'); break;
    }
  }
  tgt.flags.interruptSent = false;

  // Mirror stance parries melee.
  if (hit.kind === 'melee' && tgt.buffs.reflect && att) return parry(w, att, tgt);

  let dmg = hit.dmg * mult * (att ? att.powerMult() : 1) / tgt.defenseMult() * w.dmgMult;
  if ((hit.kind === 'projectile' || hit.kind === 'beam') && tgt.passives.includes('plating')) dmg *= 0.85;
  // Balanced mode rubber band: whoever is behind on health hits up to 20% harder.
  if (att && w.settings.mode === 'balanced') {
    const lead = tgt.hp / tgt.maxHp - att.hp / att.maxHp;
    if (lead > 0) dmg *= 1 + 0.4 * Math.min(lead, 0.5);
  }
  if (hit.kind !== 'dot') dmg *= Math.max(0.45, 1 - 0.07 * tgt.comboHits);
  // Free-for-all gang-up protection: hit by fighters of two different teams within 2 s, the
  // second (and third) attacker does 30% less. Team modes focus fire as normal.
  if (att && hit.kind !== 'dot' && w.fighters.length > 2) {
    const rec = tgt.recentHits || (tgt.recentHits = new Map());
    rec.set(att.team, w.time);
    let others = 0;
    for (const [team, at] of rec) if (team !== att.team && w.time - at < 2) others++;
    if (others > 0) dmg *= 0.7;
  }
  let crit = !!hit.crit, counter = false;
  if (att && hit.kind !== 'dot') {
    if (att.counterWindow > 0) { crit = true; counter = true; att.counterWindow = 0; att.stats.counters++; }
    else if (hit.kind === 'melee' && w.rng() < 0.06) crit = true;
  }
  if (crit) dmg *= 1.5;

  // Block (front 220 degrees). Grabs and damage-over-time ignore it.
  const facingDot = -(Math.sin(tgt.facing) * dir.x + Math.cos(tgt.facing) * dir.z);
  if (tgt.state === 'block' && !hit.unblockable && hit.kind !== 'dot' && facingDot > -0.34) {
    if(att&&tgt.blockTime<PARRY_WINDOW&&(hit.kind==='melee'||(hit.kind==='projectile'&&!hit.ult))){
      tgt.energy=Math.min(100,tgt.energy+8);
      cue(tgt,'perfect');
      return parry(w,att,tgt);
    }
    if (hit.guardBreak && tgt.stamina < 30) {
      dmg *= 0.6;
      w.emit('guardBreak', { side: tgt.side });
    } else {
      const chip = dmg * (hit.ult ? 0.3 : hit.kind === 'melee' ? 0.12 : 0.2);
      tgt.stamina -= hit.dmg * 0.18;
      tgt.vel.x += dir.x * (hit.kb || 2) * 0.35; tgt.vel.z += dir.z * (hit.kb || 2) * 0.35;
      const real = dealDamage(w, att, tgt, chip);
      tgt.ult = Math.min(100, tgt.ult + 2);
      tgt.stats.blocks++;
      tgt.reaction={kind:'guard',age:0,side:Math.sign(dir.x*Math.cos(tgt.facing)-dir.z*Math.sin(tgt.facing))||1};
      w.emit('block', { side: tgt.side, by: att ? att.side : -1, dmg: real, x: tgt.pos.x, y: tgt.chestY(), z: tgt.pos.z, kind: hit.kind });
      if (tgt.stamina <= 0) { tgt.stunFor(0.7); w.emit('guardBreak', { side: tgt.side }); }
      checkKo(w, att, tgt, dir);
      return { result: 'blocked', dmg: real };
    }
  }

  // Shield soaks the rest.
  const sh = tgt.buffs.shield;
  if (sh && sh.hp > 0 && hit.kind !== 'dot') {
    const soak = Math.min(sh.hp, dmg * shieldMult);
    sh.hp -= soak; dmg -= soak / shieldMult;
    w.emit('shieldHit', { side: tgt.side, x: tgt.pos.x, z: tgt.pos.z });
    if (sh.hp <= 0) { tgt.endBuff('shield'); w.emit('shieldBreak', { side: tgt.side }); }
    if (dmg <= 0.5) return { result: 'shielded', dmg: 0 };
  }

  // Apply after guarding and shield absorption, never to chip damage.
  if(dmg>0)dmg*=linkStrike(w,att,tgt,hit);
  if(hit.grab){
    if(hit.throwDir){
      hit.kb=16;hit.launch=6;
      cue(att,'throw',{tgt:tgt.side});
    }else{
      hit.kb=1;hit.launch=0;hit.knockdown=true;dmg*=1.1;
      w.impact(tgt.pos.x,tgt.pos.z,1.6,true);
      cue(att,'slam',{tgt:tgt.side});
    }
  }
  if(hit.finish && dmg>0){dmg*=1.12;hit.kb*=1.18}
  if(w.settings.rule==='onehit' && dmg>0 && hit.kind!=='dot')dmg=tgt.hp;
  const real = dealDamage(w, att, tgt, dmg);
  if (att) { att.ult = Math.min(100, att.ult + real * 0.07); att.stats.hits++; att.lastDealtAt = w.time; tgt.lastAttacker = att; tgt.lastHitAt = w.time; }
  tgt.ult = Math.min(100, tgt.ult + real * 0.045);
  if (tgt.buffs.invis) tgt.endBuff('invis');
  if (att && att.buffs.invis && hit.kind !== 'dot') att.endBuff('invis');
  if (tgt.buffs.regen && real > 60) tgt.endBuff('regen');
  if (hit.burn) tgt.buffs.burning = { t: hit.burn, dps: 13, owner: att };
  // Water attacks soak the target, as standing in a puddle does (electricity then hits harder).
  if (tags.includes('water')) tgt.buffs.wet = { t: 6 };
  w.timeSinceHit = 0;

  if (hit.kind !== 'dot') {
    tgt.comboHits++;
    if (att) att.stats.maxCombo = Math.max(att.stats.maxCombo, tgt.comboHits);
    const lateral=dir.x*Math.cos(tgt.facing)-dir.z*Math.sin(tgt.facing);
    tgt.reaction={kind:hit.launch?'lift':hit.finish||hit.heavy||hit.knockdown?'hard':'light',age:0,
      side:Math.abs(lateral)>.1?Math.sign(lateral):tgt.comboHits%2?1:-1};
    react(w, att, tgt, hit, hit.throwDir||dir, extraStun);
  }
  w.emit('hit', {
    side: att ? att.side : -1, tgt: tgt.side, dmg: real, finish:real>0&&hit.finish?att.def.id:undefined, crit, counter, kind: hit.kind, move: hit.move,
    heavy: real >= 80 || !!hit.heavy, ult: !!hit.ult, combo: tgt.comboHits, tags,
    x: tgt.pos.x, y: tgt.chestY(), z: tgt.pos.z,
  });
  if (counter) w.emit('counter', { side: att.side, tgt: tgt.side, dmg: real });
  checkKo(w, att, tgt, dir);
  return { result: 'hit', dmg: real };
}

function parry(w, att, tgt) {
  att.stunFor(0.7);
  att.vel.x *= 0.2; att.vel.z *= 0.2;
  tgt.counterWindow = 1.1;
  tgt.ult = Math.min(100, tgt.ult + 10);
  tgt.stats.parries++;
  tgt.reaction={kind:'parry',age:0,side:1};
  tgt.setState('idle');
  w.emit('parry', { side: tgt.side, by: att.side, x: tgt.pos.x, y: tgt.chestY(), z: tgt.pos.z });
  return { result: 'parried', dmg: 0 };
}

function dealDamage(w, att, tgt, dmg) {
  const before = tgt.hp;
  tgt.hp = Math.max(w.settings.training ? 1 : 0, tgt.hp - Math.max(0, dmg));
  const real = before - tgt.hp;
  tgt.stats.dmgTaken += real;
  if (att && att !== tgt) att.stats.dmgDealt += real;
  return real;
}

function react(w, att, tgt, hit, dir, extraStun) {
  if (hit.freeze && !tgt.buffs.freezeImmune && tgt.hp > 0) { tgt.freeze(hit.freeze); return; }
  if (tgt.state === 'frozen') return; // stays frozen, takes damage
  const a = tgt.action;
  if (tgt.passives.includes('armor') && tgt.state === 'attack' && a?.m?.heavy && a.t < a.m.startup + a.m.active && !hit.heavy && !hit.ult && !hit.knockdown && !hit.launch) {
    w.emit('armor', { side: tgt.side });
    return;
  }
  if (hit.pull && att) {
    const dx = att.pos.x - tgt.pos.x, dz = att.pos.z - tgt.pos.z, d = len2(dx, dz);
    const sp = Math.min(17, Math.max(0, d - 1.2) * 2.6);
    tgt.vel.x = (dx / (d || 1)) * sp; tgt.vel.z = (dz / (d || 1)) * sp;
    tgt.stunFor((hit.stun || 0.5) + extraStun);
    w.emit('pulled', { side: tgt.side, by: att.side });
    return;
  }
  // Stun budget: too much stun inside 3 s and the target breaks out with a knockdown + i-frames.
  const now = w.time;
  tgt.stunLog = tgt.stunLog.filter((s) => now - s.t < 3);
  const stun = (hit.stun || 0.3) + extraStun;
  const spent = tgt.stunLog.reduce((a, s) => a + s.d, 0);
  tgt.stunLog.push({ t: now, d: stun });
  const kb = hit.kb || 0;
  tgt.vel.x = dir.x * kb; tgt.vel.z = dir.z * kb;
  if (spent + stun > STUN_BUDGET) {
    tgt.stunLog = [];
    tgt.setState('down'); tgt.stunLeft = 0.45; tgt.iframes = 1.2;
    tgt.vel.x = dir.x * Math.max(kb, 6); tgt.vel.z = dir.z * Math.max(kb, 6);
    w.emit('burst', { side: tgt.side });
    return;
  }
  if (hit.knockdown && tgt.buffs.flight) tgt.endBuff('flight');
  if (hit.launch) { tgt.vel.y = hit.launch; tgt.launched = true; tgt.stunFor(stun); return; }
  if (hit.knockdown) { tgt.vel.y = 4; tgt.launched = true; tgt.stunFor(stun); return; }
  tgt.stunFor(stun);
}

export function ringDamage(w,f,dt){
  dealDamage(w,null,f,dt*f.maxHp*.14);
  checkKo(w,null,f,{x:0,z:0});
}
function checkKo(w, att, tgt, dir) {
  if (tgt.hp > 0 || tgt.state === 'ko') return;
  tgt.setState('ko');
  tgt.vel.x = dir.x * 9; tgt.vel.z = dir.z * 9; tgt.vel.y = 6; tgt.launched = true;
  for (const k of Object.keys(tgt.buffs)) delete tgt.buffs[k];
  w.emit('ko', { side: tgt.side, by: att ? att.side : -1, x: tgt.pos.x, y: tgt.chestY(), z: tgt.pos.z });
}

export function dotHit(w, att, tgt, dmg, tags) {
  return applyHit(w, att, tgt, { kind: 'dot', dmg, tags });
}
