// glTF fighters: one skinned body, outfit pieces and hair bound to a single skeleton, cel-shaded
// with outlines, and animated from a shared library of skeletal clips. The model data lives in
// assets/characters/<id>/character.json, so a new fighter needs files, not engine changes.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { toonFrom, outlineMaterial, addOutline, addWisp } from './toon.js';

export const ASSETS = new URL('../../assets/', import.meta.url).href;
const loader = new GLTFLoader();
const gltfCache = new Map(), gltfReady = new Map();
export function loadGLTF(path) {
  const url = new URL(path, ASSETS).href;
  if (!gltfCache.has(url)) gltfCache.set(url, loader.loadAsync(url).then((g) => { gltfReady.set(url, g); return g; }));
  return gltfCache.get(url);
}
const readyGLTF = (path) => gltfReady.get(new URL(path, ASSETS).href) || null;
const texLoader = new THREE.TextureLoader();
const texCache = new Map();
function loadTex(path) {
  const url = new URL(path, ASSETS).href;
  if (!texCache.has(url)) {
    let ok; const done = new Promise((r) => { ok = r; }), t = texLoader.load(url, ok, undefined, () => { console.error('Texture did not load: ' + path); ok(); }); t.userData.done = done; t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4;
    texCache.set(url, t);
  }
  return texCache.get(url);
}

// ---- animation library -----------------------------------------------------------------------
const ANIM_FILES = ['animations/ual1.glb', 'animations/ual2.glb'];
let libPromise = null, libReady = null;
export function loadAnimationLibrary() {
  if (!libPromise) libPromise = (async () => {
    const lib = {};
    for (const g of await Promise.all(ANIM_FILES.map(loadGLTF))) for (const c of g.animations) lib[c.name] = c;
    libReady = lib;
    return lib;
  })();
  return libPromise;
}
// Keep bone rotations from the source clips; translation only for the pelvis (scaled to this
// body's hip height) so a clip made on one body keeps another body's proportions.
const retargetCache = new Map();
function retarget(clip, pelvisScale) {
  const key = clip.uuid + ':' + pelvisScale.toFixed(3);
  if (retargetCache.has(key)) return retargetCache.get(key);
  const tracks = [];
  for (const t of clip.tracks) {
    const dot = t.name.lastIndexOf('.'), node = t.name.slice(0, dot), prop = t.name.slice(dot + 1);
    if (prop === 'quaternion') tracks.push(t);
    else if (prop === 'position' && node === 'pelvis') { const c = t.clone(); for (let i = 0; i < c.values.length; i++) c.values[i] *= pelvisScale; tracks.push(c); }
  }
  const out = new THREE.AnimationClip(clip.name, clip.duration, tracks);
  retargetCache.set(key, out);
  return out;
}
// First-frame rotations of a clip, as a pose (bone name -> quaternion).
function poseOf(clip, time = 0) {
  const pose = {};
  for (const t of clip.tracks) {
    if (!t.name.endsWith('.quaternion')) continue;
    const name = t.name.slice(0, -11);
    const times = t.times; let i = 0;
    while (i < times.length - 1 && times[i + 1] <= time) i++;
    pose[name] = new THREE.Quaternion().fromArray(t.values, i * 4);
  }
  return pose;
}

// ---- body regions (for hiding skin under clothes) ---------------------------------------------
function regionOf(bone) {
  if (/^(Head|neck)/.test(bone)) return 'head';
  if (/^upperarm/.test(bone)) return 'upperarm';
  if (/^lowerarm/.test(bone)) return 'forearm';
  if (/^(hand|index|middle|pinky|ring|thumb)/.test(bone)) return 'hand';
  if (/^thigh/.test(bone)) return 'thigh';
  if (/^calf/.test(bone)) return 'calf';
  if (/^(foot|ball)/.test(bone)) return 'foot';
  if (/^spine_0[23]|^clavicle/.test(bone)) return 'chest';
  return 'hips';
}
const hideCache = new Map();
// Drop triangles whose vertices are mostly weighted to hidden regions. Shares the vertex data.
function hiddenGeometry(mesh, hide) {
  const key = mesh.geometry.uuid + ':' + hide.slice().sort().join(',');
  if (hideCache.has(key)) return hideCache.get(key);
  const g = mesh.geometry, ji = g.attributes.skinIndex, wi = g.attributes.skinWeight;
  const names = mesh.skeleton.bones.map((b) => b.name);
  const hidden = new Uint8Array(ji.count);
  const H = new Set(hide);
  for (let v = 0; v < ji.count; v++) {
    let best = 0, bw = -1;
    for (let k = 0; k < 4; k++) { const w = wi.getComponent(v, k); if (w > bw) { bw = w; best = ji.getComponent(v, k); } }
    hidden[v] = H.has(regionOf(names[best])) ? 1 : 0;
  }
  const src = g.index ? g.index.array : [...Array(ji.count).keys()];
  const keep = [];
  for (let i = 0; i < src.length; i += 3) {
    const n = hidden[src[i]] + hidden[src[i + 1]] + hidden[src[i + 2]];
    if (n < 2) keep.push(src[i], src[i + 1], src[i + 2]);
  }
  const out = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(g.attributes)) out.setAttribute(k, a);
  out.setIndex(keep); out.boundingSphere = g.boundingSphere; out.boundingBox = g.boundingBox;
  hideCache.set(key, out);
  return out;
}

// ---- assembly -------------------------------------------------------------------------------
const COLORIZE = (mat, color, amount = 1) => { mat.userData.colorize = { color: new THREE.Color(color), amount }; };

// spec: the "model" block of a character.json (see assets/characters/README.md)
export async function buildCharacter(spec) {
  await preloadSpec(spec);
  return buildCharacterSync(spec);
}
// Fetch everything a spec needs; afterwards buildCharacterSync can assemble it at once.
export function preloadSpec(spec) {
  return Promise.all([loadAnimationLibrary(), loadGLTF(spec.body.src), ...(spec.parts || []).map((p) => loadGLTF(p.src)), spec.hair ? loadGLTF(spec.hair.src) : null,
    // the pictures too: a fighter shown before its skin has arrived is a black shape
    ...[spec.body.skinTexture, spec.hair?.texture, ...(spec.parts || []).map((p) => p.texture)].filter(Boolean).map((p) => loadTex(p).userData.done)]);
}
export function specReady(spec) {
  return !!libReady && !!readyGLTF(spec.body.src) && (spec.parts || []).every((p) => readyGLTF(p.src)) && (!spec.hair || !!readyGLTF(spec.hair.src));
}
export function buildCharacterSync(spec) {
  if (!specReady(spec)) return null;
  return new Character(spec, readyGLTF(spec.body.src), (spec.parts || []).map((p) => readyGLTF(p.src)), spec.hair ? readyGLTF(spec.hair.src) : null, libReady);
}

// The animated standard skeleton: clips from the shared library, cross-faded, with bones that the
// procedural layers can rotate. Built-in characters are skinned straight to it; imported models
// follow it (see models/retarget.js).
export class AnimatedRig {
  initRig(boneMap, model, spec, lib) {
    this.lib = lib; this.model = model;
    this.bones = Object.fromEntries(boneMap);
    this.restPelvisZ = this.bones.pelvis.position.z;
    this.mixer = new THREE.AnimationMixer(model);
    this.pelvisScale = this.restPelvisZ / 0.9167;
    this.actions = new Map();
    this.layers = new Map();   // name -> { action, w, target, rate }
    this.guardPose = poseOf(lib[spec.anim?.guardFrom || 'Punch_Jab'], spec.anim?.guardTime ?? 0);
    this.phase = 0; this.time = 0;
    this.tmpQ = new THREE.Quaternion(); this.tmpQ2 = new THREE.Quaternion(); this.tmpV = new THREE.Vector3();
    this.flash = 0; this.flashColor = new THREE.Color(1, 1, 1);
    this.lookTarget = null;
  }

  action(name) {
    let a = this.actions.get(name);
    if (!a) {
      const clip = this.lib[name];
      if (!clip) return null;
      a = this.mixer.clipAction(retarget(clip, this.pelvisScale));
      this.actions.set(name, a);
    }
    return a;
  }
  // Fade a clip in. opts: { fade, loop, speed, at (start time), clamp, weight }
  play(name, opts = {}) {
    const a = this.action(name); if (!a) return null;
    let L = this.layers.get(name);
    const fresh = !L || L.target === 0 || opts.restart;
    if (!L) { L = { action: a, w: 0 }; this.layers.set(name, L); }
    L.target = opts.weight ?? 1; L.rate = 1 / Math.max(0.01, opts.fade ?? 0.15); L.manual = !!opts.manual;
    if (fresh) {
      a.reset(); a.enabled = true;
      a.setLoop(opts.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
      a.clampWhenFinished = opts.clamp !== false;
      if (opts.at) a.time = opts.at;
      a.play();
    }
    a.timeScale = opts.manual ? 0 : (opts.speed ?? 1);
    return a;
  }
  stop(name, fade = 0.15) { const L = this.layers.get(name); if (L) { L.target = 0; L.rate = 1 / Math.max(0.01, fade); } }
  stopAllExcept(keep, fade = 0.15) { for (const [n, L] of this.layers) if (!keep.includes(n)) { L.target = 0; L.rate = 1 / Math.max(0.01, fade); } }

  // Advance the mixer and normalise layer weights to 1 so poses never sag toward the bind pose.
  updateMixer(dt) {
    let sum = 0;
    for (const [n, L] of this.layers) {
      const d = L.target - L.w, step = L.rate * dt;
      L.w = Math.abs(d) <= step ? L.target : L.w + Math.sign(d) * step;
      if (L.w <= 0 && L.target === 0) { L.action.stop(); this.layers.delete(n); continue; }
      sum += L.w * (L.scale ?? 1);
    }
    for (const L of this.layers.values()) L.action.setEffectiveWeight(sum > 0 ? (L.w * (L.scale ?? 1)) / sum : 0);
    this.mixer.update(dt);
  }

  // Rotate a bone about a world-space axis (applied after the clips, for procedural layers).
  rotateWorld(bone, axis, angle) {
    if (!bone || !angle) return;
    bone.parent.getWorldQuaternion(this.tmpQ);
    const q = this.tmpQ2.setFromAxisAngle(axis, angle);
    // local = parentInv * q * parent * local
    const inv = this.tmpQ.clone().invert();
    bone.quaternion.premultiply(inv.multiply(q).multiply(this.tmpQ));
  }
  blendToPose(pose, names, w) {
    if (w <= 0) return;
    for (const n of names) { const b = this.bones[n], q = pose[n]; if (b && q) b.quaternion.slerp(q, w); }
  }
  setFlash(color, k = 1) { this.flash = k; this.flashColor.set(color); }
}
export function cloneSkeleton(rootBone) {
  const boneMap = new Map();
  const copy = (b) => { const c = b.clone(false); boneMap.set(b.name, c); for (const k of b.children) if (k.isBone) c.add(copy(k)); return c; };
  return { root: copy(rootBone), boneMap };
}
// The standard skeleton on its own, for imported models to follow.
const STANDARD_BODY = 'bodies/hero_m/body.gltf';
export const preloadStandard = () => Promise.all([loadAnimationLibrary(), loadGLTF(STANDARD_BODY)]);
export function standardSkeleton() {
  const g = readyGLTF(STANDARD_BODY);
  return g && libReady ? { ...cloneSkeleton(g.scene.getObjectByName('root')), lib: libReady } : null;
}

export class Character extends AnimatedRig {
  constructor(spec, base, parts, hair, lib) {
    super();
    this.spec = spec;
    this.root = new THREE.Group(); this.root.name = 'character';
    this.model = new THREE.Group(); this.root.add(this.model);
    const scale = spec.scale ?? 1, wide = 1 + ((spec.bulk ?? 1) - 1) * 0.35;
    this.model.scale.set(scale * wide, scale, scale * wide);
    this.materials = []; this.outlines = []; this.meshes = [];
    this.wisp = { value: 0 };
    const outlineMat = this.outlineMat = addWisp(outlineMaterial(spec.outline || '#201a22', 0.0045), this.wisp);

    // the skeleton: cloned from the body file
    const src = base.scene.getObjectByProperty('isSkinnedMesh', true);
    const armature = new THREE.Group(); armature.name = 'Armature'; this.model.add(armature);
    const { root: rootBone, boneMap } = cloneSkeleton(base.scene.getObjectByName('root'));
    armature.add(rootBone);
    const masterInverse = {}; src.skeleton.bones.forEach((b, i) => { masterInverse[b.name] = src.skeleton.boneInverses[i]; });

    const bindMesh = (m, mat, mode, geometry) => {
      const bones = m.skeleton.bones.map((b) => boneMap.get(b.name));
      const inverses = m.skeleton.bones.map((b, i) => (mode === 'native' || !masterInverse[b.name] ? m.skeleton.boneInverses[i] : masterInverse[b.name]).clone());
      const sk = new THREE.Skeleton(bones, inverses);
      const mesh = new THREE.SkinnedMesh(geometry || m.geometry, mat);
      mesh.name = m.name; armature.add(mesh); mesh.bind(sk, m.bindMatrix.clone());
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
      this.meshes.push(mesh);
      return mesh;
    };
    const toonOf = (m, o = {}) => { const t = addWisp(toonFrom(m, o), this.wisp); this.materials.push(t); return t; };

    // body (skin, eyes, eyebrows)
    const skinMap = spec.body.skinTexture ? loadTex(spec.body.skinTexture) : null;
    base.scene.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      const name = o.material.name || '';
      if (/Eye/i.test(name)) {
        const em = new THREE.MeshStandardMaterial({ map: o.material.map, normalMap: o.material.normalMap, roughness: 0.18, metalness: 0 }); addWisp(em, this.wisp);
        if (spec.eyes) em.color.set(spec.eyes);
        this.materials.push(em); bindMesh(o, em, 'rest');
        return;
      }
      if (/Hair/i.test(name)) { // eyebrows use the hair material
        const hm = toonOf(o.material, { rim: 0.3, colorize: spec.hair?.color });
        bindMesh(o, hm, 'rest');
        return;
      }
      const sm = o.material.clone(); if (skinMap) sm.map = skinMap;
      const mat = toonOf(sm, { rim: 1, tint: spec.body.tint, hsv: spec.body.hsv, skin: true, colorize: spec.body.colorize, colorizeAmount: spec.body.colorizeAmount });
      this.skinMat = mat;
      const geo = spec.body.hide?.length ? hiddenGeometry(o, spec.body.hide) : o.geometry;
      const mesh = bindMesh(o, mat, 'rest', geo);
      this.outlines.push(addOutline(mesh, outlineMat));
    });
    // outfit pieces
    parts.forEach((g, i) => {
      const p = spec.parts[i];
      g.scene.traverse((o) => {
        if (!o.isSkinnedMesh) return;
        const mat = toonOf(p.texture ? Object.assign(o.material.clone(), { map: loadTex(p.texture) }) : o.material, { hsv: p.hsv, tint: p.tint, rim: p.kind === 'hair' ? 0.6 : 0.8, colorize: p.colorize, colorizeAmount: p.colorizeAmount, dye: p.dye });
        const mesh = bindMesh(o, mat, p.bind || 'rest');
        if (p.offset) mesh.position.fromArray(p.offset);
        this.outlines.push(addOutline(mesh, outlineMat));
      });
    });
    if (hair) hair.scene.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      const mat = toonOf(o.material, { rim: 0.6, colorize: spec.hair.color, hsv: spec.hair.hsv });
      const mesh = bindMesh(o, mat, 'rest');
      this.outlines.push(addOutline(mesh, outlineMat));
    });

    this.initRig(boneMap, this.model, spec, lib);
  }

  setOpacity(o) {
    for (const m of this.materials) { m.transparent = o < 1; m.opacity = o; m.depthWrite = o >= 0.99; }
    for (const ol of this.outlines) ol.visible = o > 0.6;
  }
  applyFrameUniforms(dt, camDist) {
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 6);
    const f = this.flash * this.flash;
    for (const m of this.materials) if (m.userData.uFlash) m.userData.uFlash.value.copy(this.flashColor).multiplyScalar(f * 0.9);
    this.outlineMat.userData.width.value = THREE.MathUtils.clamp(0.0016 * camDist, 0.0025, 0.016) / (this.spec.scale ?? 1);
  }
  dispose() {
    this.mixer.stopAllAction();
    for (const m of this.materials) m.dispose();
    this.outlineMat.dispose();
  }
}

export const UPPER = ['spine_02', 'spine_03', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r',
  'index_01_l', 'index_02_l', 'index_03_l', 'middle_01_l', 'middle_02_l', 'middle_03_l', 'ring_01_l', 'ring_02_l', 'ring_03_l', 'pinky_01_l', 'pinky_02_l', 'pinky_03_l', 'thumb_01_l', 'thumb_02_l', 'thumb_03_l',
  'index_01_r', 'index_02_r', 'index_03_r', 'middle_01_r', 'middle_02_r', 'middle_03_r', 'ring_01_r', 'ring_02_r', 'ring_03_r', 'pinky_01_r', 'pinky_02_r', 'pinky_03_r', 'thumb_01_r', 'thumb_02_r', 'thumb_03_r'];
export const ARMS = UPPER.filter((n) => !/^spine/.test(n));
