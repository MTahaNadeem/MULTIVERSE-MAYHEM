// Works out which bone is which on an imported skeleton and stands the model up in the game's
// frame: feet on the ground, facing +z, in its bind pose. Role names are the ones the game's own
// skeleton uses (pelvis, spine_01, upperarm_l ...), so the animation code speaks one language.
import * as T from 'three';

const SIDES = ['l', 'r'];
const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'];
export const ROLE_GROUPS = [
  ['Body', ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head']],
  ...SIDES.map((s) => [s === 'l' ? 'Left arm' : 'Right arm', ['clavicle_', 'upperarm_', 'lowerarm_', 'hand_'].map((r) => r + s)]),
  ...SIDES.map((s) => [s === 'l' ? 'Left leg' : 'Right leg', ['thigh_', 'calf_', 'foot_', 'ball_'].map((r) => r + s)]),
];
export const FINGER_ROLES = SIDES.flatMap((s) => FINGERS.flatMap((f) => [1, 2, 3].map((n) => `${f}_0${n}_${s}`)));
export const ROLES = [...ROLE_GROUPS.flatMap((g) => g[1]), ...FINGER_ROLES];
// Without these the shared fighting animations cannot drive the model.
export const REQUIRED = ['pelvis', 'spine_03', 'Head', ...SIDES.flatMap((s) => ['upperarm_' + s, 'lowerarm_' + s, 'thigh_' + s, 'calf_' + s])];
const LABEL = { pelvis: 'Hips', spine_01: 'Spine', spine_02: 'Mid spine', spine_03: 'Chest', neck_01: 'Neck', Head: 'Head', clavicle: 'Shoulder', upperarm: 'Upper arm', lowerarm: 'Forearm', hand: 'Hand', thigh: 'Thigh', calf: 'Shin', foot: 'Foot', ball: 'Toes' };
export const roleLabel = (r) => LABEL[r] || (LABEL[r.slice(0, -2)] ? (r.endsWith('_l') ? 'Left ' : 'Right ') + LABEL[r.slice(0, -2)].toLowerCase() : r);

const originalName = (b) => b.userData?.originalName || b.userData?.name || b.name || '';
const bonesOf = (scene) => { const list = []; scene.traverse((o) => { if (o.isBone) list.push(o); }); return list; };
const isUnder = (b, a) => { for (let p = b; p; p = p.parent) if (p === a) return true; return false; };
const depthOf = (b) => { let d = 0; for (let p = b.parent; p; p = p.parent) d++; return d; };
const worldPos = (o) => new T.Vector3().setFromMatrixPosition(o.matrixWorld);

// ---- clean-up of the loaded scene ------------------------------------------------------------
// FBXLoader makes one copy of a bone for every mesh that uses it and nests the copies inside each
// other. Point every mesh at the outermost copy, so moving a bone moves all parts together.
export function unifyBones(scene) {
  let merged = 0;
  const outer = (b) => { while (b.parent?.isBone && b.parent.name === b.name && b.parent.ID === b.ID && b.ID !== undefined) b = b.parent; return b; };
  const spare = new Set();
  scene.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    o.skeleton.bones.forEach((b, i) => { const m = outer(b); if (m !== b) { o.skeleton.bones[i] = m; spare.add(b); merged++; } });
  });
  for (const b of spare) {
    for (const c of [...b.children]) if (!spare.has(c)) outer(b).attach(c);
    b.removeFromParent();
  }
  return merged;
}

// Put the skeleton in the pose the mesh was skinned in. Downloads are often saved part-way
// through an animation, and retargeting needs a neutral reference.
export function toBindPose(scene) {
  scene.updateMatrixWorld(true);
  const bind = new Map(), size = new T.Vector3(), check = new T.Vector3();
  scene.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const { bones, boneInverses } = o.skeleton;
    // the inverse bind matrices fix the pose up to one common transform: take it from the topmost bone
    let top = -1, best = Infinity;
    bones.forEach((b, i) => { const d = depthOf(b); if (d < best) { best = d; top = i; } });
    if (top < 0) return;
    const S = bones[top].matrixWorld.clone().multiply(boneInverses[top]);
    bones.forEach((b, i) => { if (!bind.has(b)) bind.set(b, S.clone().multiply(boneInverses[i].clone().invert())); });
  });
  const before = new Map(bonesOf(scene).map((b) => [b, [b.position.clone(), b.quaternion.clone(), b.scale.clone()]]));
  let moved = 0, ok = bind.size > 0;
  for (const [b, [, q]] of before) {
    const W = bind.get(b);
    b.parent.updateMatrixWorld(false); // parents come first in traversal order
    if (W) {
      const L = b.parent.matrixWorld.clone().invert().multiply(W);
      if (!L.elements.every(Number.isFinite) || Math.abs(L.determinant()) < 1e-12) { ok = false; break; }
      L.decompose(b.position, b.quaternion, b.scale);
      size.copy(b.scale); if (Math.min(size.x, size.y, size.z) <= 0) { ok = false; break; }
      if (b.quaternion.angleTo(q) > 0.05) moved++;
    }
    b.updateMatrix(); b.matrixWorld.multiplyMatrices(b.parent.matrixWorld, b.matrix);
    if (!Number.isFinite(check.setFromMatrixPosition(b.matrixWorld).lengthSq())) { ok = false; break; }
  }
  if (!ok) { for (const [b, [p, q, s]] of before) { b.position.copy(p); b.quaternion.copy(q); b.scale.copy(s); } moved = 0; }
  scene.updateMatrixWorld(true);
  return moved;
}

// ---- names -------------------------------------------------------------------------------------
function tokenise(name) {
  return name.replace(/^.*:/, '').replace(/mixamorig\d*/i, '').replace(/ValveBiped[._]?/i, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
    .replace(/([a-zA-Z])(\d)/g, '$1 $2').replace(/(\d)([a-zA-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
}
const NOISE = new Set(['bip', 'bip001', 'def', 'org', 'jnt', 'joint', 'j', 'jt', 'bone', 'b', 'cc', 'base', 'sk', 'rig', 'skel', 'bn', 'c', 'm', 'bind', 'skin', 'char', 'character', 'armature', 'f']);
const SKIP = new Set(['twist', 'roll', 'helper', 'ik', 'fk', 'pole', 'target', 'ctrl', 'control', 'nub', 'end', 'tip', 'socket', 'weapon', 'prop', 'mch', 'tweak', 'metacarpal', 'palm', 'master', 'parent', 'dummy', 'corrective', 'share', 'offset', 'attach', 'top', 'eye', 'eyes', 'jaw', 'ear', 'hair', 'tongue', 'teeth', 'brow', 'cheek', 'lip', 'nose', 'cape', 'cloth', 'skirt', 'tail', 'breast', 'physics', 'muscle', 'sleeve', 'belt', 'kneecap']);

function classify(name) {
  let tok = tokenise(name);
  // short glued side letters, as in "lShldr", "rThigh", "armL"
  tok = tok.flatMap((t) => { const m = /^([lr])(shldr|shoulder|thigh|shin|foot|hand|forearm|arm|leg|toe|calf|hip|elbow|knee|collar|thumb|index|mid|ring|pinky)$/.exec(t); return m ? [m[1], m[2]] : [t]; });
  let side = '';
  const rest = [], nums = [];
  for (const t of tok) {
    if (t === 'l' || t === 'left' || t === 'lft' || t === 'lf') side ||= 'l';
    else if (t === 'r' || t === 'right' || t === 'rgt' || t === 'rt') side ||= 'r';
    else if (/^\d+$/.test(t)) nums.push(t);
    else if (SKIP.has(t)) return null;
    else if (!NOISE.has(t)) rest.push(t);
  }
  const s = rest.join('').replace(/bend$/, '');
  if (!s) return null;
  const n = nums.length ? parseInt(nums[nums.length - 1], 10) : 0;
  if (side) {
    const bipedFinger = /^finger$/.test(s) && nums.length;
    let f = bipedFinger ? FINGERS[+nums[nums.length - 1][0]] : /thumb/.test(s) ? 'thumb' : /index|pointer/.test(s) ? 'index' : /middle|^(hand)?mid(finger)?$/.test(s) ? 'middle' : /ring/.test(s) ? 'ring' : /pinky|little/.test(s) ? 'pinky' : null;
    if (f && !/toe/.test(s)) {
      let k = bipedFinger ? (nums[nums.length - 1].length > 1 ? +nums[nums.length - 1][1] + 1 : 1) : /proximal/.test(s) ? 1 : /intermediate/.test(s) ? 2 : /distal/.test(s) ? 3 : n || 1;
      return { role: 'finger', finger: f, side, k };
    }
    if (/^(hand|wrist)$/.test(s)) return { role: 'hand', side };
    if (/^(forearm|lowerarm|lowarm|elbow|larm|armlower)$/.test(s)) return { role: 'lowerarm', side };
    if (/^(upperarm|uparm|uarm|shldr|bicep|armupper)$/.test(s)) return { role: 'upperarm', side };
    if (s === 'arm') return { role: 'arm', side };
    if (/^(clavicle|collar|clav|collarbone)$/.test(s)) return { role: 'clavicle', side };
    if (s === 'shoulder') return { role: 'shoulder', side };
    if (/^(thigh|upleg|upperleg|hip|uleg|legupper)$/.test(s)) return { role: 'thigh', side };
    if (/^(calf|shin|lowerleg|lowleg|knee|lleg|leglower)$/.test(s)) return { role: 'calf', side };
    if (s === 'leg') return { role: 'leg', side };
    if (/^(foot|ankle)$/.test(s)) return { role: 'foot', side };
    if (/^(toe|toes|ball|toebase|foottoe|football)$/.test(s)) return { role: 'ball', side };
    return null;
  }
  if (/^(pelvis|hips?|cog)$/.test(s)) return { role: 'pelvis' };
  if (/^neck$/.test(s)) return { role: 'neck', n };
  if (/^head$/.test(s)) return { role: 'head', n };
  if (/^(spine|chest|torso|abdomen|abdomenlower|abdomenupper|waist|upperchest|chestlower|chestupper|ribcage|stomach|upperbody|body)$/.test(s)) return { role: 'spine', n };
  return null;
}

const lca = (...bones) => { for (let p = bones[0]; p; p = p.parent) if (bones.every((b) => isUnder(b, p))) return p; return null; };
const chainTo = (bone, top) => { const out = []; for (let p = bone; p && p !== top; p = p.parent) out.unshift(p); return out; };

function fromNames(bones) {
  // Sketchfab adds a running number to every node name ("Hips_01", "spine_01_05"): drop it
  const names = new Map(bones.map((b) => [b, originalName(b)]));
  const tails = [...names.values()].map((n) => /_(\d+)$/.exec(n)?.[1]).filter(Boolean);
  if (tails.length > bones.length * 0.7 && new Set(tails).size > tails.length * 0.8) for (const [b, n] of names) names.set(b, n.replace(/_\d+$/, ''));
  const found = {}, put = (role, b, k = 0) => {
    // several candidates (deform segments, duplicates): the one nearest the root wins
    const rank = k * 100 + depthOf(b) + (/^(ORG|MCH)/.test(names.get(b)) ? 1000 : 0);
    if (!found[role] || rank < found[role].rank) found[role] = { b, rank };
  };
  const seen = bones.map((b) => [b, classify(names.get(b))]).filter((x) => x[1]);
  const has = (role, side) => seen.some(([, c]) => c.role === role && c.side === side);
  const fingers = {};
  for (const [b, c] of seen) {
    const sd = '_' + c.side;
    switch (c.role) {
      case 'finger': (fingers[c.finger + sd] ||= []).push([c.k, b]); break;
      case 'arm': put('upperarm' + sd, b); break;
      case 'shoulder': put((has('arm', c.side) || has('upperarm', c.side) ? 'clavicle' : 'upperarm') + sd, b); break;
      case 'leg': put((has('thigh', c.side) ? 'calf' : has('calf', c.side) ? 'thigh' : 'calf') + sd, b); break;
      case 'pelvis': put('pelvis', b); break;
      case 'neck': put('neck_01', b, c.n > 1 ? 1 : 0); break;
      case 'head': put('Head', b, c.n > 1 ? 1 : 0); break;
      case 'spine': break; // the spine is read from the hierarchy below
      default: put(c.role + sd, b);
    }
  }
  for (const [k, list] of Object.entries(fingers)) {
    const [f, s] = k.split('_');
    list.sort((a, b) => a[0] - b[0] || depthOf(a[1]) - depthOf(b[1]));
    list.slice(0, 3).forEach(([, b], i) => { found[`${f}_0${i + 1}_${s}`] = { b }; });
  }
  return Object.fromEntries(Object.entries(found).map(([r, v]) => [r, v.b]));
}

// Nameless rigs ("Bone.001"): find the limbs from the shape of the skeleton. Assumes +y is up.
function fromShape(bones) {
  const P = new Map(bones.map((b) => [b, worldPos(b)]));
  const box = new T.Box3().setFromPoints([...P.values()]), size = box.getSize(new T.Vector3());
  if (size.y < 1e-6) return {};
  const wideX = size.x >= size.z, lat = (b) => (wideX ? P.get(b).x - (box.min.x + box.max.x) / 2 : P.get(b).z - (box.min.z + box.max.z) / 2), up = (b) => (P.get(b).y - box.min.y) / size.y;
  const leaves = bones.filter((b) => !b.children.some((c) => c.isBone));
  const pick = (list, score) => list.reduce((a, b) => (a && score(a) >= score(b) ? a : b), null);
  const low = leaves.filter((b) => up(b) < 0.2), hi = leaves.filter((b) => up(b) >= 0.35);
  const footA = pick(low.filter((b) => lat(b) > 0), (b) => -up(b)), footB = pick(low.filter((b) => lat(b) < 0), (b) => -up(b));
  const handA = pick(hi, lat), handB = pick(hi, (b) => -lat(b));
  if (!footA || !footB || !handA || !handB || handA === handB) return {};
  const pelvis = lca(footA, footB), chest = lca(handA, handB);
  const head = pick(leaves.filter((b) => isUnder(b, chest) && Math.abs(lat(b)) < size[wideX ? 'x' : 'z'] * 0.12), up);
  if (!pelvis?.isBone || !chest?.isBone || !head) return {};
  // the two longest neighbouring segments of a limb are thigh + shin, or upper arm + forearm
  const limb = (end, top) => {
    const c = chainTo(end, top), len = (i) => P.get(c[i]).distanceTo(P.get(c[i + 1]));
    let best = -1, at = 0;
    for (let i = 0; i + 2 < c.length; i++) { const v = Math.min(len(i), len(i + 1)); if (v > best) { best = v; at = i; } }
    return best > 0 ? { pre: c[at - 1], a: c[at], b: c[at + 1], c: c[at + 2], d: c[at + 3] } : null;
  };
  const LA = limb(footA, pelvis), LB = limb(footB, pelvis), AA = limb(handA, chest), AB = limb(handB, chest);
  if (!LA || !LB || !AA || !AB) return {};
  // left or right: the toes show which way it faces
  const fwd = new T.Vector3(); for (const L of [LA, LB]) if (L.d) fwd.add(P.get(L.d)).sub(P.get(L.c));
  const latDir = wideX ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 0, 1), left = new T.Vector3(0, 1, 0).cross(fwd);
  const aIsLeft = left.lengthSq() > 1e-10 ? left.dot(latDir) > 0 : wideX;
  const out = { pelvis }, neck = chainTo(head, chest);
  for (const [L, A, s] of [[LA, AA, aIsLeft ? 'l' : 'r'], [LB, AB, aIsLeft ? 'r' : 'l']]) {
    Object.assign(out, { ['thigh_' + s]: L.a, ['calf_' + s]: L.b, ['foot_' + s]: L.c, ['upperarm_' + s]: A.a, ['lowerarm_' + s]: A.b, ['hand_' + s]: A.c });
    if (L.d) out['ball_' + s] = L.d; if (A.pre) out['clavicle_' + s] = A.pre;
  }
  if (neck.length > 1) { out.neck_01 = neck[0]; out.Head = neck[1]; } else out.Head = neck[0] || head;
  return out;
}

// role -> bone. `manual` (role -> bone name, '' = none) overrides what was recognised.
export function mapBones(scene, manual = {}) {
  scene.updateMatrixWorld(true);
  const bones = bonesOf(scene), skinned = new Set();
  scene.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.bones.forEach((b) => skinned.add(b)); });
  let map = fromNames(bones), method = 'names';
  const essential = ['pelvis', 'upperarm_l', 'upperarm_r', 'thigh_l', 'thigh_r', 'lowerarm_l', 'lowerarm_r', 'calf_l', 'calf_r'];
  if (essential.filter((r) => map[r]).length < 5) { const s = fromShape(bones.filter((b) => skinned.has(b))); if (Object.keys(s).length) { map = s; method = 'shape'; } }
  for (const [r, n] of Object.entries(manual)) { if (!ROLES.includes(r)) continue; const b = n && bones.find((x) => x.name === n); if (b) map[r] = b; else if (n === '') delete map[r]; }
  if (!map.pelvis && map.thigh_l && map.thigh_r) { const p = lca(map.thigh_l, map.thigh_r); if (p?.isBone) map.pelvis = p; }
  // spine: the bones between hips and neck, whatever they are called
  const headTop = map.neck_01 || map.Head, reach = headTop || (map.upperarm_l && map.upperarm_r && lca(map.upperarm_l, map.upperarm_r));
  let spine = [];
  if (map.pelvis && reach) { const top = lca(map.pelvis, reach); spine = chainTo(reach, top).filter((b) => b !== map.pelvis && b.isBone); if (headTop) spine = spine.filter((b) => b !== headTop); }
  const manualSpine = ['spine_01', 'spine_02', 'spine_03'].some((r) => manual[r]);
  const spineAll = [];
  if (!manualSpine) {
    delete map.spine_01; delete map.spine_02; delete map.spine_03;
    const n = spine.length;
    spine.forEach((b, i) => { const k = n === 1 ? 3 : n === 2 ? i + 2 : Math.min(3, 1 + Math.round((i * 2) / (n - 1))); spineAll.push(['spine_0' + k, b]); });
    for (const [r, b] of spineAll) map[r] = b;
  } else for (const r of ['spine_01', 'spine_02', 'spine_03']) if (map[r]) spineAll.push([r, map[r]]);
  const notes = [];
  const chains = SIDES.flatMap((s) => [['upperarm_' + s, 'lowerarm_' + s], ['lowerarm_' + s, 'hand_' + s], ['thigh_' + s, 'calf_' + s], ['calf_' + s, 'foot_' + s]]);
  const loose = chains.filter(([a, b]) => map[a] && map[b] && !isUnder(map[b], map[a]));
  if (loose.length) notes.push('Some limb bones are not connected to each other; those limbs may stretch.');
  if (method === 'shape') notes.push('Bone names were not recognised. Limbs were found from the skeleton’s shape: check the bone mapping.');
  return { map, spine: spineAll, method, notes, missing: REQUIRED.filter((r) => !map[r]) };
}

// ---- standing the model up ---------------------------------------------------------------------
const AXES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((a) => new T.Vector3(...a));
const snap = (v, limit) => { let best = null, d = -2; for (const a of AXES) { const k = a.dot(v); if (k > d) { d = k; best = a; } } return d > Math.cos(limit) ? best.clone() : v.clone(); };

// Rotation that takes the model from the file's axes to the game's (up = +y, facing = +z).
export function uprightRotation(map) {
  const mid = (a, b) => (a && b ? worldPos(a).add(worldPos(b)).multiplyScalar(0.5) : null);
  const low = map.pelvis ? worldPos(map.pelvis) : mid(map.thigh_l, map.thigh_r), high = map.Head ? worldPos(map.Head) : mid(map.upperarm_l, map.upperarm_r);
  if (!low || !high || high.distanceToSquared(low) < 1e-12) return { q: new T.Quaternion(), known: false };
  const up = snap(high.clone().sub(low).normalize(), 0.45);
  const left = new T.Vector3();
  for (const r of ['upperarm_', 'thigh_']) if (map[r + 'l'] && map[r + 'r']) left.add(worldPos(map[r + 'l']).sub(worldPos(map[r + 'r'])));
  left.addScaledVector(up, -left.dot(up));
  if (left.lengthSq() < 1e-12) return { q: new T.Quaternion().setFromUnitVectors(up, AXES[2]), known: false };
  const x = snap(left.normalize(), 0.26); x.addScaledVector(up, -x.dot(up)).normalize();
  const z = x.clone().cross(up).normalize();
  // the toes should point forward; if they point back, left and right are swapped in the file
  let toes = 0;
  for (const s of SIDES) if (map['foot_' + s] && map['ball_' + s]) toes += worldPos(map['ball_' + s]).sub(worldPos(map['foot_' + s])).normalize().dot(z);
  const flipped = toes < -0.6;
  return { q: new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, up, z)).invert(), known: true, flipped };
}
