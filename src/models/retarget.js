// An imported model in the game. A hidden standard skeleton plays the shared fighting animations
// (FighterAnimator drives it exactly as it drives a built-in character); every frame that motion
// is copied to the model's own skeleton as a change from rest pose to rest pose, so T-poses,
// A-poses, other bone axes and other proportions all work. The model's own clips play on its own
// skeleton and are blended over the shared motion, action by action.
import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { AnimatedRig, standardSkeleton } from '../render/character.js';
import { toonFrom, outlineMaterial, addOutline, addWisp } from '../render/toon.js';
import { MOVES } from '../sim/moves.js';
import { mapBones } from './skeleton.js';

const Q = () => new T.Quaternion(), V = () => new T.Vector3();

// Limbs whose rest direction is lined up with the standard skeleton's: bone -> the joint it points at.
const AIM = { upperarm: 'lowerarm', lowerarm: 'hand', thigh: 'calf', calf: 'foot' };
const aimOf = (role) => {
  const side = role.slice(-2), part = role.slice(0, -2);
  if (AIM[part]) return AIM[part] + side;
  if (part === 'hand') return 'middle_01' + side;
  const f = /^(thumb|index|middle|ring|pinky)_0([12])$/.exec(part);
  return f ? `${f[1]}_0${+f[2] + 1}${side}` : null;
};

// ---- which of the model's own clips belongs to what the fighter is doing ------------------------
export const ACTIONS = {
  idle: 'Idle', walk: 'Walk', run: 'Run', jump: 'Jump', dash: 'Dash', dodge: 'Dodge',
  light: 'Light attack', heavy: 'Heavy attack', kick: 'Kick', air: 'Air attack', grab: 'Grab and throw', block: 'Block',
  cast: 'Any special', special1: 'Special 1', special2: 'Special 2', special3: 'Special 3', special4: 'Special 4', ultimate: 'Ultimate', transform: 'Transform',
  hurt: 'Hit', launch: 'Knocked back', down: 'Knocked down', getup: 'Get up', intro: 'Entrance', taunt: 'Taunt', victory: 'Victory', defeat: 'Defeat',
};
const MOVE_KEY = { jab: 'light', cross: 'light', kick: 'kick', sweep: 'kick', heavy: 'heavy', uppercut: 'heavy', dashStrike: 'dash', airKick: 'air', jumpSlam: 'air', grab: 'grab' };
const OTHERWISE = { special1: 'cast', special2: 'cast', special3: 'cast', special4: 'cast', ultimate: 'cast', transform: 'cast', launch: 'hurt', defeat: 'down' };
// Used only when the skeleton cannot follow the shared animations: something has to play.
const LAST_RESORT = { walk: 'run', run: 'walk', dash: 'run', dodge: 'run', jump: 'run', heavy: 'light', kick: 'light', air: 'kick', grab: 'light', light: 'heavy', cast: 'light', block: 'idle', hurt: 'idle', down: 'hurt', getup: 'idle', intro: 'idle', taunt: 'victory', victory: 'idle' };
const ONCE = new Set(['jump', 'dash', 'dodge', 'hurt', 'launch', 'down', 'getup', 'defeat', 'intro', 'taunt']);

export function actionFor(f, info, def) {
  switch (f.st) {
    case 'attack': return MOVE_KEY[f.mv] || 'light';
    case 'cast': {
      if (f.ult) return 'ultimate';
      if (f.mv === 'transform') return 'transform';
      const i = (def.abilities || []).findIndex((a) => a.mech === f.mv);
      return i >= 0 ? 'special' + (i + 1) : 'cast';
    }
    case 'block': case 'dodge': case 'getup': case 'intro': case 'taunt': case 'victory': case 'defeat': return f.st;
    case 'hitstun': return f.y > 0.4 ? 'launch' : 'hurt';
    case 'down': case 'ko': return 'down';
    case 'frozen': return null; // hold whatever is playing
    default: return f.y > 0.05 && !f.fly ? 'jump' : info.speed > 4 ? 'run' : info.speed > 0.4 ? 'walk' : 'idle';
  }
}
function clipFor(asset, key) {
  const seen = new Set();
  for (let k = key; k && !seen.has(k); k = OTHERWISE[k] || (asset.driven ? null : LAST_RESORT[k] || (k !== 'idle' ? 'idle' : null))) {
    seen.add(k); const i = asset.actions?.[k]; if (i >= 0 && asset.clips[i]) return i;
  }
  return asset.driven ? -1 : 0;
}

// ---- facial expressions (morph targets) ----------------------------------------------------------
const FACE = {
  blink: /blink|eyes?_?clos|eye_close$|eyeclosed/i, angry: /angry|anger|brow_?down|all_angry/i, hurt: /pain|hurt|sorrow|sad\b|all_sorrow/i,
  smile: /smile|joy|happy|all_joy|\bfun\b/i, open: /mouth_?open|jaw_?open|(^|_)aa?$/i,
};
export function findExpressions(scene) {
  const out = {};
  scene.traverse((o) => {
    for (const name of Object.keys(o.morphTargetDictionary || {})) for (const [k, re] of Object.entries(FACE)) if (re.test(name)) { (out[k] ||= new Set()).add(name); break; }
  });
  return Object.fromEntries(Object.entries(out).map(([k, s]) => [k, [...s].slice(0, 6)]));
}
const morphNames = (scene) => { const s = new Set(); scene.traverse((o) => Object.keys(o.morphTargetDictionary || {}).forEach((n) => s.add(n))); return [...s]; };
export { morphNames };

export class ImportedCharacter extends AnimatedRig {
  // asset: a parsed import (models/files.js) with its settings. def: the fighter using it.
  constructor(asset, def) {
    super();
    const std = standardSkeleton();
    if (!std) throw Error('The animation library has not loaded yet.');
    this.asset = asset; this.def = def; this.spec = { scale: 1 };
    this.root = new T.Group(); this.root.name = 'imported ' + asset.file;
    const proxy = new T.Group(); proxy.name = 'Armature'; proxy.add(std.root); this.root.add(proxy);
    this.initRig(std.boneMap, proxy, {}, std.lib);

    // the model itself: file axes -> game axes -> metres
    const k = this.k = (asset.height || 1.83) / asset.size;
    const mount = this.mount = new T.Group(), turn = new T.Group(), body = this.body = clone(asset.scene);
    mount.rotation.y = ((asset.yaw || 0) * Math.PI) / 180; mount.scale.setScalar(k);
    turn.quaternion.copy(asset.upright);
    turn.position.copy(asset.origin).negate();
    turn.add(body); mount.add(turn); this.root.add(mount);
    this.root.updateMatrixWorld(true);

    this.dress(asset);
    this.nodes = []; body.traverse((o) => { if (!o.userData.isOutline) this.nodes.push(o); });
    this.rest = this.nodes.map((o) => ({ p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() }));
    this.index = new Map(this.nodes.map((o, i) => [o, i]));
    this.setupRetarget(asset);
    this.setupClips(asset);
    this.setupFace(asset);
  }

  // ---- materials --------------------------------------------------------------------------------
  dress(asset) {
    this.materials = []; this.outlines = []; this.outlineMats = []; this.skeletons = new Set(); this.wisp = { value: 0 };
    const toon = asset.look !== 'original', cache = new Map(), meshes = [];
    this.body.traverse((o) => { if (o.isMesh) meshes.push(o); });
    const convert = (m, unit) => {
      if (cache.has(m)) return cache.get(m);
      let out;
      if (toon) {
        out = toonFrom(m, { rim: 0.7 });
        out.name = m.name; out.vertexColors = m.vertexColors; out.alphaMap = m.alphaMap || null; out.depthWrite = m.depthWrite; out.opacity = m.opacity;
        if (m.emissive) { out.emissive.copy(m.emissive); out.emissiveMap = m.emissiveMap || null; out.emissiveIntensity = Math.min(1.5, m.emissiveIntensity ?? 1); }
      } else { out = m.clone(); if (out.emissive) out.userData.glow = out.emissive.clone(); }
      out.userData.base = { opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite };
      addWisp(out, this.wisp, unit);
      cache.set(m, out); this.materials.push(out);
      return out;
    };
    for (const o of meshes) {
      const me = o.matrixWorld.elements, unit = Math.hypot(me[0], me[1], me[2]) || 1;
      o.material = Array.isArray(o.material) ? o.material.map((m) => convert(m, unit)) : convert(o.material, unit);
      o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
      if (o.skeleton) this.skeletons.add(o.skeleton);
      if (!asset.outline) continue;
      // outline width is set in metres; each mesh may be stored in its own units
      const e = o.matrixWorld.elements, size = Math.hypot(e[0], e[1], e[2]) || 1;
      let mat = this.outlineMats.find((x) => Math.abs(x.userData.unit / size - 1) < 0.01);
      if (!mat) { mat = addWisp(outlineMaterial('#201a22', 0.004), this.wisp, size); mat.userData.unit = size; this.outlineMats.push(mat); }
      const all = [o.material].flat(); if (all.every((m) => m.transparent)) continue; // glass, lashes, glow cards
      const line = addOutline(o, mat);
      if (o.morphTargetInfluences) line.morphTargetInfluences = o.morphTargetInfluences;
      this.outlines.push(line);
    }
  }

  // ---- retargeting --------------------------------------------------------------------------------
  setupRetarget(asset) {
    const { map, spine } = mapBones(this.body, asset.bones || {});
    this.map = map;
    const inv = this.root.matrixWorld.clone().invert(), at = (o) => V().setFromMatrixPosition(o.matrixWorld).applyMatrix4(inv);
    // rotation of a node relative to this.root, built from local rotations (scale cannot disturb it)
    const turnOf = (o) => { const q = Q(); for (let p = o; p && p !== this.root; p = p.parent) q.premultiply(p.quaternion); return q; };
    this.src = []; const srcIndex = new Map();
    this.model.traverse((o) => { srcIndex.set(o, this.src.length); this.src.push({ o, parent: srcIndex.get(o.parent) ?? -1, q: Q(), p: V() }); });
    this.srcRest = {}; for (const [n, b] of Object.entries(this.bones)) this.srcRest[n] = { q: turnOf(b), p: at(b), i: srcIndex.get(b) };
    const align = {};
    const links = [];
    const roles = [...Object.entries(map).filter(([r]) => !/^spine/.test(r)), ...spine];
    for (const [role, bone] of roles) {
      const S = this.srcRest[role]; if (!S) continue;
      // turn the resting limb to the direction it has on the standard skeleton
      let R = Q();
      const next = aimOf(role), nb = next && map[next], ns = next && this.srcRest[next];
      if (nb && ns) {
        const a = at(nb).sub(at(bone)), b = ns.p.clone().sub(S.p);
        if (a.lengthSq() > 1e-10 && b.lengthSq() > 1e-10) R.setFromUnitVectors(a.normalize(), b.normalize());
      } else if (/^(hand|thumb|index|middle|ring|pinky)/.test(role)) {
        // no joint to aim at: go along with the limb it hangs from
        const side = role.slice(-2); R = (align[role.replace(/_0[23]/, (m) => (m === '_03' ? '_02' : '_01'))] || align['hand' + side] || align['lowerarm' + side] || R).clone();
      }
      align[role] = R;
      links.push({ role, bone, i: this.index.get(bone), s: S.i, k: S.q.clone().invert().multiply(R.clone().multiply(turnOf(bone))) });
    }
    // parents before children
    const depth = (b) => { let d = 0; for (let p = b; p; p = p.parent) d++; return d; };
    this.links = links.sort((a, b) => depth(a.bone) - depth(b.bone));
    this.linkOf = new Map(this.links.map((l) => [l.bone, l]));
    this.tree = this.nodes.map((o) => ({ o, parent: this.index.get(o.parent) ?? -1, link: this.linkOf.get(o) || null, q: Q() }));
    this.outerQ = turnOf(this.body.parent);
    // which bone carries the body up, down and forward, and how much of the motion fits these legs
    const legs = ['l', 'r'].map((s) => map['foot_' + s] || map['calf_' + s]).filter(Boolean);
    let mover = map.pelvis || null;
    if (mover) for (const b of [map.thigh_l, map.thigh_r, map.Head].filter(Boolean)) while (mover?.isBone && !contains(mover, b)) mover = mover.parent;
    this.mover = mover?.isBone ? mover : map.pelvis || null;
    if (this.mover) {
      this.moverIndex = this.index.get(this.mover);
      this.moverRest = at(this.mover); this.moverInv = this.mover.parent.matrixWorld.clone().premultiply(inv).invert();
      // bones above it stay at rest; what a clip does to them is folded into the hips
      this.above = []; for (let p = this.mover.parent; p && this.index.has(p); p = p.parent) this.above.unshift(this.index.get(p));
      this.above.forEach((i) => { this.tree[i].fixed = true; });
      this.outerM = this.body.parent.matrixWorld.clone().premultiply(inv);
      this.hipQ = Q(); this.hipM = new T.Matrix4(); this.hipInvQ = turnOf(this.mover.parent).invert();
      this.hipRest = this.srcRest.pelvis.p.clone();
      this.legRatio = legs.length ? T.MathUtils.clamp(at(map.pelvis).y / this.hipRest.y, 0.15, 6) : 1;
      this.feet = legs.map((b) => ({ b, y: at(b).y })); this.srcFeet = ['foot_l', 'foot_r'].map((r) => ({ i: this.srcRest[r].i, y: this.srcRest[r].p.y }));
    }
    this.lift = 0; this.tQ = Q(); this.tQ2 = Q(); this.tV = V(); this.tV2 = V(); this.tM = new T.Matrix4();
  }

  setupClips(asset) {
    this.own = null; this.ownW = 0; this.ownKey = null;
    if (!asset.clips.length || !Object.values(asset.actions || {}).some((i) => i >= 0)) return;
    const mixer = new T.AnimationMixer(this.body);
    this.own = { mixer, index: -1, action: null, pose: this.rest.map((r) => ({ p: r.p.clone(), q: r.q.clone(), s: r.s.clone() })) };
  }

  setupFace(asset) {
    this.faces = []; this.faceW = {}; this.blinkAt = 1 + Math.random() * 3;
    const use = asset.expressions || {};
    this.body.traverse((o) => {
      if (!o.morphTargetDictionary || o.userData.isOutline) return;
      for (const [k, names] of Object.entries(use)) for (const n of [names].flat()) { const i = o.morphTargetDictionary[n]; if (i !== undefined) this.faces.push({ k, inf: o.morphTargetInfluences, i }); }
    });
  }

  // Called after FighterAnimator has posed the standard skeleton.
  follow(f, dt, info) {
    this.ownClip(f, dt, info);
    const driven = this.asset.driven, w = driven ? this.ownW : 1, own = this.own?.pose;
    // 1. the standard skeleton's pose, relative to this fighter
    if (driven) for (const s of this.src) {
      const P = s.parent >= 0 ? this.src[s.parent] : null;
      if (!P) { s.q.copy(s.o.quaternion); s.p.copy(s.o.position); continue; }
      s.q.multiplyQuaternions(P.q, s.o.quaternion); s.p.copy(s.o.position).applyQuaternion(P.q).add(P.p);
    }
    // 2. copy it over, blending in the model's own clip
    const { tQ, tV } = this;
    if (w > 0 && own && this.mover) {
      this.hipQ.copy(this.outerQ); this.hipM.copy(this.outerM);
      for (const i of [...this.above, this.moverIndex]) { this.hipQ.multiply(own[i].q); this.hipM.multiply(this.tM.compose(own[i].p, own[i].q, own[i].s)); }
      this.hipQ.premultiply(this.hipInvQ);
    }
    this.tree.forEach((n, i) => {
      const r = this.rest[i], parentQ = n.parent >= 0 ? this.tree[n.parent].q : this.outerQ;
      if (n.link && driven) tQ.copy(parentQ).invert().multiply(this.src[n.link.s].q).multiply(n.link.k); else tQ.copy(r.q);
      n.o.position.copy(r.p); n.o.scale.copy(r.s);
      if (w > 0 && own && !n.fixed) { tQ.slerp(i === this.moverIndex ? this.hipQ : own[i].q, w); n.o.position.lerp(own[i].p, w); n.o.scale.lerp(own[i].s, w); }
      n.o.quaternion.copy(tQ);
      n.q.multiplyQuaternions(parentQ, tQ);
    });
    // 3. the hips carry the body; footwork across the ground stays with the simulation
    if (this.mover) {
      const hips = this.src[this.srcRest.pelvis.i], P = tV.copy(this.moverRest);
      if (driven) P.addScaledVector(this.tV2.copy(hips.p).sub(this.hipRest), this.legRatio);
      if (w > 0 && own) {
        const o = this.tV2.setFromMatrixPosition(this.hipM);
        o.x = this.moverRest.x; o.z = this.moverRest.z; P.lerp(o, w);
      }
      P.y += this.lift;
      this.mover.position.copy(P).applyMatrix4(this.moverInv);
      this.plant(dt, driven ? 1 - w : 0);
    }
    this.face(f, dt);
  }

  // Legs of other proportions would sink into the ground or hover: move the body so that the lower
  // foot is as far from the ground as on the standard skeleton.
  plant(dt, weight) {
    let want = 0;
    const upright = this.tV2.set(0, 1, 0).applyQuaternion(this.tQ2.copy(this.src[this.srcRest.spine_03.i].q).multiply(this.tQ.copy(this.srcRest.spine_03.q).invert())).y;
    if (weight > 0 && upright > 0.5 && this.feet.length) {
      this.root.updateMatrixWorld(true);
      this.tM.copy(this.root.matrixWorld).invert();
      const low = Math.min(...this.feet.map((x) => this.tV.setFromMatrixPosition(x.b.matrixWorld).applyMatrix4(this.tM).y - x.y)) - this.lift;
      const std = Math.min(...this.srcFeet.map((x) => this.src[x.i].p.y - x.y)) * this.legRatio;
      want = T.MathUtils.clamp((std - low) * weight, -0.3, 0.3);
    }
    const d = (want - this.lift) * Math.min(1, dt * 20);
    this.lift += d;
    this.tV.copy(this.mover.position).applyMatrix4(this.tM.copy(this.moverInv).invert()); this.tV.y += d;
    this.mover.position.copy(this.tV).applyMatrix4(this.moverInv);
  }

  ownClip(f, dt, info) {
    const own = this.own; if (!own) { this.ownW = this.asset.driven ? 0 : 1; return; }
    const asset = this.asset;
    let key = actionFor(f, info, this.def); if (key === null) { dt = 0; key = this.ownKey || 'idle'; }
    const index = clipFor(asset, key), clip = asset.clips[index];
    const again = (f.st === 'attack' || f.st === 'cast') && (this.lastMv !== f.mv || f.at < this.lastAt);
    if (clip && (index !== own.index || again)) {
      const next = own.mixer.clipAction(clip), prev = own.action;
      const timed = f.st === 'attack' || f.st === 'cast', loop = !timed && !ONCE.has(key);
      next.reset(); next.setLoop(loop ? T.LoopRepeat : T.LoopOnce, Infinity); next.clampWhenFinished = true; next.play();
      if (prev && prev !== next && this.ownW > 0.05) { prev.fadeOut(0.12); next.fadeIn(0.12); } else if (prev && prev !== next) prev.stop();
      own.action = next; own.index = index;
    }
    this.lastMv = f.mv; this.lastAt = f.at; this.ownKey = key;
    if (clip) {
      const a = own.action, D = clip.duration, hit = Math.min(D * 0.9, asset.impact?.[index] ?? D * 0.4), M = f.st === 'attack' && MOVES[f.mv];
      // the blow lands when the simulation says it does
      if (M) { a.timeScale = 0; const t = f.at, rest = M.active + M.recovery; a.time = t < M.startup ? (t / M.startup) * hit : Math.min(D - 0.001, hit + ((t - M.startup) / rest) * (D - hit)); }
      else if (f.st === 'cast' && f.ct > 0) { a.timeScale = 0; a.time = f.at < f.ct ? (f.at / f.ct) * hit : Math.min(D - 0.001, hit + f.at - f.ct); }
      else a.timeScale = key === 'walk' ? T.MathUtils.clamp(info.speed / 1.9, 0.6, 1.8) : key === 'run' ? T.MathUtils.clamp(info.speed / 5.5, 0.6, 1.7) : 1;
    }
    const want = clip ? 1 : 0, step = dt * 9;
    this.ownW = Math.abs(want - this.ownW) <= step ? want : this.ownW + Math.sign(want - this.ownW) * step;
    if (!clip && this.ownW === 0) { own.mixer.stopAllAction(); own.action = null; own.index = -1; return; }
    // the mixer only writes values that changed, so give it back its own last pose first
    this.nodes.forEach((o, i) => { const p = own.pose[i]; o.position.copy(p.p); o.quaternion.copy(p.q); o.scale.copy(p.s); });
    own.mixer.update(dt);
    this.nodes.forEach((o, i) => { const p = own.pose[i]; p.p.copy(o.position); p.q.copy(o.quaternion); p.s.copy(o.scale); });
  }

  face(f, dt) {
    if (!this.faces.length) return;
    this.blinkAt -= dt; if (this.blinkAt < -0.14) this.blinkAt = 1.6 + Math.random() * 3.2;
    const st = f.st, want = {
      blink: this.blinkAt < 0 || st === 'down' || st === 'ko' ? 1 : 0, angry: st === 'attack' || st === 'cast' || st === 'block' ? 0.9 : 0,
      hurt: st === 'hitstun' || st === 'down' || st === 'ko' || st === 'defeat' ? 1 : 0, smile: st === 'victory' || st === 'taunt' ? 1 : 0,
      open: st === 'hitstun' || (st === 'cast' && f.ult) || (st === 'attack' && f.mv === 'heavy') ? 0.6 : 0,
    };
    for (const k of Object.keys(want)) this.faceW[k] = (this.faceW[k] || 0) + (want[k] - (this.faceW[k] || 0)) * Math.min(1, dt * (k === 'blink' ? 40 : 14));
    for (const x of this.faces) x.inf[x.i] = 0;
    for (const x of this.faces) x.inf[x.i] = Math.max(x.inf[x.i], this.faceW[x.k] || 0);
  }

  // World position of a body part (effects attach to hands, chest, head).
  anchor(name, v) { const b = this.map[name] || this.map.spine_03 || this.map.pelvis; return b ? b.getWorldPosition(v) : null; }

  // ---- the same interface as a built-in character ---------------------------------------------------
  setOpacity(o) {
    for (const m of this.materials) {
      const b = m.userData.base, t = b.transparent || o < 1;
      if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; }
      m.opacity = b.opacity * o; m.depthWrite = o >= 0.99 ? b.depthWrite : false;
    }
    for (const l of this.outlines) l.visible = o > 0.6;
  }
  applyFrameUniforms(dt, camDist) {
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 6);
    const f = this.flash * this.flash;
    for (const m of this.materials) {
      if (m.userData.uFlash) m.userData.uFlash.value.copy(this.flashColor).multiplyScalar(f * 0.9);
      else if (m.userData.glow) m.emissive.copy(m.userData.glow).addScalar(f * 0.7);
    }
    const w = T.MathUtils.clamp(0.0016 * camDist, 0.0025, 0.016);
    for (const m of this.outlineMats) m.userData.width.value = w / m.userData.unit;
  }
  dispose() {
    this.mixer.stopAllAction(); this.own?.mixer.stopAllAction(); this.own?.mixer.uncacheRoot(this.body);
    this.root.removeFromParent();
    for (const m of [...this.materials, ...this.outlineMats]) m.dispose();
    this.skeletons.forEach((s) => s.dispose());
  }
}
const contains = (a, b) => { for (let p = b; p; p = p.parent) if (p === a) return true; return false; };

// When does a clip's blow land? The moment a hand or foot is furthest from the hips.
export function impactTimes(scene, clips, map) {
  const ends = ['hand_l', 'hand_r', 'foot_l', 'foot_r'].map((r) => map[r]).filter(Boolean);
  if (!map.pelvis || !ends.length || !clips.length) return clips.map((c) => c.duration * 0.4);
  const nodes = []; scene.traverse((o) => nodes.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone()]));
  const mixer = new T.AnimationMixer(scene), hip = V(), p = V(), N = 24;
  const out = clips.slice(0, 80).map((clip) => {
    const a = mixer.clipAction(clip); a.play(); const reach = [];
    for (let i = 0; i <= N; i++) {
      mixer.setTime((i / N) * clip.duration * 0.999); scene.updateMatrixWorld(true); hip.setFromMatrixPosition(map.pelvis.matrixWorld);
      reach.push(ends.map((b) => p.setFromMatrixPosition(b.matrixWorld).distanceTo(hip)));
    }
    a.stop();
    // use the limb that extends the most from where it starts
    let best = 0, limb = 0;
    ends.forEach((_, j) => { const col = reach.map((r) => r[j]), d = Math.max(...col) - Math.min(col[0], col[N]); if (d > best) { best = d; limb = j; } });
    const col = reach.map((r) => r[limb]), top = Math.max(...col), at = col.findIndex((x) => x >= top - best * 0.05);
    return clip.duration * T.MathUtils.clamp(at / N, 0.1, 0.85);
  });
  mixer.uncacheRoot(scene);
  for (const [o, a, b, c] of nodes) { o.position.copy(a); o.quaternion.copy(b); o.scale.copy(c); }
  scene.updateMatrixWorld(true);
  return out;
}
