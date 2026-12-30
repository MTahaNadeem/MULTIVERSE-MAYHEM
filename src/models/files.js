// Imported characters: reading GLB / glTF / FBX files, checking them, and keeping them in this
// browser. Asset bytes stay out of fighter JSON, replays and room messages.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { TGALoader } from 'three/addons/loaders/TGALoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { unzipSync, zipSync, strToU8, strFromU8 } from 'three/addons/libs/fflate.module.js';
import { unifyBones, toBindPose, mapBones, uprightRotation, roleLabel, ROLES } from './skeleton.js';
import { ACTIONS, findExpressions, morphNames, impactTimes } from './retarget.js';

export const slots = new Map();    // fighter id -> asset with its settings
export const issues = new Map();   // fighter id -> why its saved model could not load
export const packaged = new Map(); // fighter id -> fighter definition from assets/characters/<id>
export const allowed = '.glb,.gltf,.fbx,.zip,.bin,.png,.jpg,.jpeg,.webp,.tga,.bmp,.avif';
export const LIMITS = { bytes: 192 * 1024 * 1024, files: 200, vertices: 1500000 };
const MODEL = /\.(glb|gltf|fbx)$/i;

// Clip names -> actions. The first pattern that matches a free clip wins.
const GUESS = {
  idle: /(^|[^a-z])idle|breath|standby|stance/i, walk: /walk/i, run: /run|jog|sprint/i, jump: /jump|leap/i, dash: /dash|lunge/i, dodge: /dodge|roll|evade|step ?back/i,
  heavy: /heavy|uppercut|hook|haymaker|smash|strong/i, light: /jab|punch|light|boxing|cross|^attack/i, air: /air.*(kick|attack|punch)|flying.*kick/i, kick: /kick|sweep/i, grab: /grab|throw|grapple/i,
  block: /guard|block/i, ultimate: /ultimate|super|finisher/i, transform: /transform|power ?up/i, cast: /spell|cast|magic|skill|special|beam|shoot/i,
  launch: /knock ?back|launch|fly.*back/i, hurt: /hit ?react|impact|damage|hurt|hit/i, getup: /get(ting)? ?up|stand(ing)? ?up/i, defeat: /defeat|lose|kneel/i, down: /death|die|dying|knock ?(out|down)|fall/i,
  intro: /intro|entrance/i, taunt: /taunt|provoke/i, victory: /victory|celebrat|win|cheer/i,
};
export function guessActions(clips) {
  const out = Object.fromEntries(Object.keys(ACTIONS).map((k) => [k, -1])), used = new Set();
  for (const [k, re] of Object.entries(GUESS)) {
    // plainest name first: "Idle" before "Crouch_Idle_Loop"
    const odd = (n) => n.length + (/crouch|sit|swim|driv|pistol|rifle|gun|ladder|climb|zombie|carry|formal|injured/i.test(n) ? 40 : 0);
    const i = clips.map((c, n) => n).filter((n) => !used.has(n) && re.test(clips[n].name)).sort((a, b) => odd(clips[a].name) - odd(clips[b].name))[0] ?? -1;
    if (i >= 0) { out[k] = i; used.add(i); }
  }
  return out;
}

// ---- browser storage ------------------------------------------------------------------------------
let db;
function openDB() {
  if (!db) db = new Promise((ok, fail) => {
    const req = indexedDB.open('mayhem.private.fighters.1', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('outfits', { keyPath: 'id' });
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
    req.onblocked = () => fail(Error('Close other game tabs, then reload.'));
  });
  return db;
}
async function transaction(action, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('outfits', action === 'getAll' ? 'readonly' : 'readwrite');
    const req = tx.objectStore('outfits')[action](value);
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error || Error('Local storage is unavailable.'));
  });
}

// ---- reading files ----------------------------------------------------------------------------------
function basename(s) {
  try { s = decodeURIComponent(s); } catch { /* keep as is */ }
  return s.replaceAll('\\', '/').split('/').pop().toLowerCase();
}
// A ZIP from a model site: use what is inside it.
async function unpack(files) {
  const out = [];
  for (const f of files) {
    if (!/\.zip$/i.test(f.name)) { out.push(f); continue; }
    if (f.size > LIMITS.bytes) throw Error('That ZIP is over ' + LIMITS.bytes / 1048576 + ' MB.');
    let total = 0;
    const inside = unzipSync(new Uint8Array(await f.arrayBuffer()), { filter: (x) => { total += x.originalSize; return total < LIMITS.bytes * 2 && allowed.split(',').some((e) => e !== '.zip' && x.name.toLowerCase().endsWith(e)) && !/(^|\/)(__MACOSX|\.)/.test(x.name); } });
    for (const [n, data] of Object.entries(inside)) out.push(new File([data], n.split('/').pop()));
  }
  return out;
}
export function checkFiles(files) {
  const roots = files.filter((f) => MODEL.test(f.name));
  if (!roots.length) throw Error('Choose a GLB, glTF or FBX model, with its textures or .bin file.');
  const size = files.reduce((n, f) => n + f.size, 0);
  if (files.length > LIMITS.files || size > LIMITS.bytes) throw Error(`This import is ${Math.round(size / 1048576)} MB in ${files.length} files. The limit is ${LIMITS.bytes / 1048576} MB and ${LIMITS.files} files: export a smaller model for the browser.`);
  return roots;
}
async function loadOne(root, byName) {
  const urls = new Map(), missing = new Set();
  const manager = new T.LoadingManager();
  let started = false, ready;
  const done = new Promise((r) => { ready = r; });
  manager.onStart = () => { started = true; };
  manager.onLoad = ready;
  manager.onError = (url) => missing.add([...urls].find(([, u]) => u === url)?.[0] || basename(url));
  manager.addHandler(/\.tga$/i, new TGALoader(manager));
  // A missing file loads an empty image instead of stopping, so the report can list all of them.
  const BLANK = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  manager.setURLModifier((raw) => {
    if (/^(blob:|data:)/i.test(raw)) return raw;
    if (/^([a-z]+:)?\/\//i.test(raw)) throw Error('This model loads files from the internet. Pack the model and its textures locally.');
    const key = basename(raw);
    if (!byName.has(key)) { missing.add(key); if (/\.bin$/i.test(key)) throw Error('missing buffer'); return BLANK; }
    if (!urls.has(key)) urls.set(key, URL.createObjectURL(byName.get(key)));
    return urls.get(key);
  });
  try {
    const data = await root.arrayBuffer();
    let scene, clips;
    if (/\.fbx$/i.test(root.name)) { scene = new FBXLoader(manager).parse(data, ''); clips = scene.animations; }
    else { const g = await new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).parseAsync(data, ''); scene = g.scene; clips = g.animations; }
    if (started) await done;
    if (missing.size) throw Error('missing');
    return { scene, clips };
  } catch (e) {
    if (missing.size) throw Error(`${root.name} needs ${missing.size === 1 ? 'a file that was not selected' : missing.size + ' files that were not selected'}: ${[...missing].join(', ')}. Select them together with the model.`);
    if (/draco/i.test(e?.message)) throw Error('This GLB uses Draco compression. Export it again without compression.');
    if (/ktx2|basisu/i.test(e?.message)) throw Error('This model uses KTX2 textures. Export it with PNG or JPEG textures.');
    throw Error(root.name + ': ' + (e?.message || 'could not read this file.'));
  } finally { urls.forEach((u) => URL.revokeObjectURL(u)); }
}
const countSkins = (scene) => { let v = 0; scene.traverse((o) => { if (o.isSkinnedMesh && o.geometry.attributes.skinWeight) v += o.geometry.attributes.position?.count || 0; }); return v; };
const plain = (n) => n.toLowerCase().replace(/^.*:/, '').replace(/mixamorig\d*/, '').replace(/[^a-z0-9]/g, '');

// Clips from a separate animation file, renamed to this model's bones.
function adoptClips(from, clips, file, scene) {
  const own = new Map(), rest = new Map(); scene.traverse((o) => { if (o.name) { own.set(o.name, o); const k = plain(o.name); if (!own.has('~' + k)) own.set('~' + k, o); } });
  from.traverse((o) => { if (o.name) rest.set(o.name, o); });
  const stem = file.replace(/\.[^.]*$/, ''), out = [];
  clips.forEach((c, n) => {
    let hit = 0; const tracks = [];
    for (const t of c.tracks) {
      const dot = t.name.lastIndexOf('.'), node = t.name.slice(0, dot), prop = t.name.slice(dot), to = own.get(node) || own.get('~' + plain(node));
      if (!to || prop === '.scale') continue;
      const k = t.clone(); k.name = to.name + prop; hit++;
      if (prop === '.position') { const a = rest.get(node)?.position.length() || 0, b = to.position.length(); if (a > 1e-6 && b > 1e-6) for (let i = 0; i < k.values.length; i++) k.values[i] *= b / a; }
      tracks.push(k);
    }
    if (hit > 4) out.push(new T.AnimationClip(/^(mixamo\.com|take ?\d*|animation ?\d*|armature.*|scene)$/i.test(c.name.trim()) || !c.name ? stem + (clips.length > 1 ? ' ' + (n + 1) : '') : c.name, c.duration, tracks));
  });
  return out;
}

// Body size from the vertices, by which bone they follow: a cape, tail or weapon should not
// change how tall or how wide the fighter is.
function measure(scene, map, spine, q) {
  const torso = new Set([map.pelvis, ...spine.map((s) => s[1])]), body = new Set(Object.values(map)), v = new T.Vector3();
  const box = new T.Box3(), all = new T.Box3(), wide = [], hip = map.pelvis ? new T.Vector3().setFromMatrixPosition(map.pelvis.matrixWorld).applyQuaternion(q) : null;
  let total = 0; scene.traverse((o) => { if (o.isMesh) total += o.geometry.attributes.position?.count || 0; });
  const step = Math.max(1, Math.floor(total / 24000));
  scene.traverse((o) => {
    if (!o.isMesh || !o.geometry.attributes.position) return;
    const { skinIndex: ji, skinWeight: wi, position } = o.geometry.attributes;
    for (let i = 0; i < position.count; i += step) {
      o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld).applyQuaternion(q); if (!Number.isFinite(v.x + v.y + v.z)) continue;
      all.expandByPoint(v);
      if (!o.isSkinnedMesh || !ji) continue;
      let b = 0, w = -1; for (let k = 0; k < 4; k++) if (wi.getComponent(i, k) > w) { w = wi.getComponent(i, k); b = ji.getComponent(i, k); }
      const bone = o.skeleton.bones[b]; if (!body.has(bone)) continue;
      box.expandByPoint(v); if (hip && torso.has(bone)) wide.push(Math.abs(v.x - hip.x));
    }
  });
  const use = box.isEmpty() || box.max.y - box.min.y < (all.max.y - all.min.y) * 0.3 ? all : box;
  wide.sort((a, b) => a - b);
  const c = use.getCenter(new T.Vector3()), joint = (r) => new T.Vector3().setFromMatrixPosition(map[r].matrixWorld);
  // side to side only, and never wider than the shoulders allow: tails and coats hang from the hips too
  let girth = wide.length ? wide[Math.floor(wide.length * 0.92)] : (use.max.x - use.min.x) * 0.2;
  if (map.upperarm_l && map.upperarm_r) girth = Math.min(girth, joint('upperarm_l').distanceTo(joint('upperarm_r')) * 0.85);
  return { size: use.max.y - use.min.y, origin: new T.Vector3(hip ? hip.x : c.x, use.min.y, hip ? hip.z : c.z), girth };
}

// Everything that depends on the bone mapping; run again when the mapping is changed by hand.
export function analyse(asset, bones = asset.bones || {}) {
  const { scene } = asset, m = mapBones(scene, bones), up = uprightRotation(m.map);
  const body = measure(scene, m.map, m.spine, up.q);
  if (!Number.isFinite(body.size) || body.size < 1e-6) throw Error('This model has no measurable size. Check its bind pose and export scale.');
  const notes = [...m.notes];
  if (!up.known) notes.push('Could not tell which way it faces. Set Facing by hand.');
  if (up.flipped) notes.push('Its toes point backwards: left and right may be swapped. Check Facing.');
  if (asset.stats.triangles > 60000) notes.push(`${Math.round(asset.stats.triangles / 1000)}k triangles is heavy for a five-fighter match. Aim for under 40k.`);
  if (asset.stats.maxTexture > 2048) notes.push(`Its largest texture is ${asset.stats.maxTexture} px. 2048 is enough here.`);
  Object.assign(asset, { bones, driven: m.missing.length === 0, missing: m.missing, method: m.method, mapped: Object.fromEntries(Object.entries(m.map).map(([r, b]) => [r, b.name])), upright: up.q, notes, ...body });
  asset.impact = impactTimes(scene, asset.clips, m.map);
  return asset;
}
export const suggestHitbox = (a, height = a.height) => ({ radius: +T.MathUtils.clamp((a.girth * height) / a.size * 1.35 + 0.14, 0.3, 1.2).toFixed(2), height: +height.toFixed(2) });

export async function parseFiles(input) {
  const files = await unpack(Array.from(input)), roots = checkFiles(files), byName = new Map();
  for (const f of files) {
    const key = basename(f.name);
    if (byName.has(key)) throw Error('Two files are called ' + key + '. Rename one, or pack the textures into a GLB.');
    byName.set(key, f);
  }
  const loaded = [];
  for (const r of roots) loaded.push({ file: r.name, ...(await loadOne(r, byName)) });
  // the character is the skinned file with textures; animation files often carry a plain dummy
  const texturesIn = (scene) => { const s = new Set(); scene.traverse((o) => { if (o.isMesh) for (const m of [o.material].flat()) if (m.map) s.add(m.map); }); return s.size; };
  for (const l of loaded) { l.skin = countSkins(l.scene); l.maps = texturesIn(l.scene); }
  loaded.sort((a, b) => (b.skin > 0) - (a.skin > 0) || b.maps - a.maps || a.clips.length - b.clips.length || b.skin - a.skin);
  const main = loaded[0], { scene } = main;
  if (!countSkins(scene)) {
    loaded.forEach((l) => disposeSource(l));
    throw Error('No skinned mesh found: this model has no working skeleton. Export the character with its bones and vertex weights.');
  }
  const bones = new Set(), mats = new Set(), maps = new Set(), drop = [];
  let vertices = 0, triangles = 0, skins = 0, maxTexture = 0;
  const merged = unifyBones(scene);
  scene.traverse((o) => {
    if (o.isLight || o.isCamera) drop.push(o);
    if (!o.isMesh) return;
    const g = o.geometry; vertices += g.attributes.position?.count || 0; triangles += (g.index ? g.index.count : g.attributes.position?.count || 0) / 3;
    if (!g.attributes.normal) g.computeVertexNormals();
    if (o.isSkinnedMesh) { skins++; o.skeleton.bones.forEach((b) => bones.add(b)); }
    for (const m of [o.material].flat()) { mats.add(m); for (const t of Object.values(m)) if (t?.isTexture) { maps.add(t); maxTexture = Math.max(maxTexture, t.image?.width || 0, t.image?.height || 0); } }
  });
  drop.forEach((o) => o.removeFromParent());
  // in an FBX a connected texture replaces the base colour; the loader would multiply the two
  if (/\.fbx$/i.test(main.file)) for (const m of mats) if (m.map && m.color) m.color.set(1, 1, 1);
  if (vertices > LIMITS.vertices) { loaded.forEach((l) => disposeSource(l)); throw Error(`This mesh has ${Math.round(vertices / 1000)}k vertices. The limit is ${LIMITS.vertices / 1000}k: export a lower-detail version.`); }
  const clips = [...main.clips], animFiles = [];
  for (const l of loaded.slice(1)) {
    const add = adoptClips(l.scene, l.clips, l.file, scene); clips.push(...add); animFiles.push(`${l.file}: ${add.length} clip${add.length === 1 ? '' : 's'}`);
    disposeSource(l);
  }
  const reposed = toBindPose(scene);
  const asset = {
    files, file: main.file, scene, clips: clips.filter((c) => c.duration > 0 && c.tracks.length), bones: {}, yaw: 0, look: 'toon', outline: true, height: 1.8,
    stats: { bytes: files.reduce((n, f) => n + f.size, 0), files: files.length, vertices, triangles: Math.round(triangles), skins, bones: bones.size, merged, reposed, materials: mats.size, textures: maps.size, maxTexture, morphs: morphNames(scene).length, animFiles },
  };
  analyse(asset);
  asset.actions = guessActions(asset.clips); asset.expressions = findExpressions(scene); asset.hitbox = suggestHitbox(asset);
  if (!asset.driven && !asset.clips.length) asset.notes.unshift('Set the missing bones below: without them, and without clips of its own, this model cannot move.');
  if (!asset.driven && asset.clips.length && asset.actions.idle < 0) asset.actions.idle = 0;
  return asset;
}

// What was checked, in words, for the Studio and the asset status file.
export function report(a) {
  const s = a.stats, ok = [], bad = [], open = [];
  ok.push(`${(s.bytes / 1048576).toFixed(1)} MB in ${s.files} file${s.files === 1 ? '' : 's'}`, `${s.skins} skinned mesh${s.skins === 1 ? '' : 'es'}, ${s.bones} bones, ${s.triangles.toLocaleString('en')} triangles`, `${s.materials} material${s.materials === 1 ? '' : 's'}, ${s.textures} texture${s.textures === 1 ? '' : 's'}${s.maxTexture ? ` (largest ${s.maxTexture} px)` : ''}`);
  if (s.merged) ok.push(`Joined ${s.merged} duplicate bones`);
  if (s.reposed) ok.push(`Returned ${s.reposed} posed bones to the bind pose`);
  if (a.upright && Math.abs(a.upright.w) < 0.999) ok.push('Turned upright, facing forward');
  (a.driven ? ok : bad).push(a.driven ? `Fighting skeleton found (${Object.keys(a.mapped).length} of ${ROLES.length} joints, by ${a.method})` : 'Missing joints: ' + a.missing.map(roleLabel).join(', '));
  ok.push(a.clips.length ? `${a.clips.length} own clip${a.clips.length === 1 ? '' : 's'}` : 'No clips of its own: uses the shared fighting animations');
  for (const l of s.animFiles) ok.push('Animation file ' + l);
  ok.push(s.morphs ? `${s.morphs} face shapes, ${Object.keys(a.expressions).length} expressions matched` : 'No face shapes');
  open.push('How well it bends at the elbows, knees and shoulders: check with the preview buttons');
  return { ok, bad, notes: a.notes, open };
}

export function disposeSource(asset) {
  if (!asset?.scene) return;
  asset.scene.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.dispose(); o.skeleton?.dispose();
    for (const m of [o.material].flat()) { for (const t of Object.values(m)) if (t?.isTexture) { t.dispose(); t.image?.close?.(); } m.dispose(); }
  });
}

// ---- settings kept with a model ------------------------------------------------------------------------
const num = (v, lo, hi, d) => (Number.isFinite(+v) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, +v)) : d);
export const SETTINGS = ['yaw', 'height', 'look', 'outline', 'hitbox', 'bones', 'actions', 'expressions'];
// Applies saved settings to a freshly parsed model, keeping only what fits it.
export function applySettings(asset, r = {}) {
  asset.yaw = [0, 90, 180, 270].includes(+r.yaw) ? +r.yaw : 0;
  asset.height = num(r.height, 0.5, 4, 1.8);
  asset.look = r.look === 'original' ? 'original' : 'toon'; asset.outline = r.outline !== false;
  if (r.bones && Object.keys(r.bones).length) analyse(asset, r.bones);
  asset.hitbox = { radius: num(r.hitbox?.radius, 0.25, 1.6, suggestHitbox(asset).radius), height: num(r.hitbox?.height, 0.5, 4.5, asset.height) };
  if (r.actions) for (const k of Object.keys(ACTIONS)) { const v = r.actions[k], i = typeof v === 'string' ? asset.clips.findIndex((c) => c.name === v) : Number.isInteger(v) && v < asset.clips.length ? v : -1; asset.actions[k] = i; }
  if (r.expressions) { const have = new Set(morphNames(asset.scene)); asset.expressions = Object.fromEntries(Object.entries(r.expressions).map(([k, n]) => [k, [n].flat().filter((x) => have.has(x))]).filter(([, n]) => n.length)); }
  return asset;
}
const settingsOf = (a) => ({ ...Object.fromEntries(SETTINGS.map((k) => [k, a[k]])), actions: Object.fromEntries(Object.entries(a.actions || {}).filter(([, i]) => i >= 0).map(([k, i]) => [k, a.clips[i]?.name || i])) });
const recordOf = (a) => ({ files: a.files, ...settingsOf(a) });
// Records written by v0.7.1 held a size slider, a facing for the raw file and nine clip numbers.
function upgrade(r) {
  if (r.v === 2) return r;
  const old = r.map || {}, actions = {};
  for (const [a, b] of [['idle', 'idle'], ['move', 'run'], ['punch', 'light'], ['kick', 'kick'], ['block', 'block'], ['cast', 'cast'], ['hurt', 'hurt'], ['down', 'down'], ['victory', 'victory']]) if (old[a] >= 0) actions[b] = old[a];
  return { ...r, v: 2, height: 1.83 * (r.scale || 1), yaw: 0, actions: Object.keys(actions).length ? actions : undefined };
}
async function open(r) { const u = upgrade(r); return applySettings(await parseFiles(u.files), u); }

export async function saveSlot(id, asset, remember) {
  const old = slots.get(id), { label, portrait, demo, form } = asset;
  if (remember) await transaction('put', { id, v: 2, ...recordOf(asset), label, portrait, demo, form: form ? recordOf(form) : null });
  else if (old?.saved || issues.has(id)) await transaction('delete', id);
  if (old && old.scene !== asset.scene) disposeSource(old);
  if (old?.form && old.form.scene !== form?.scene) disposeSource(old.form);
  slots.set(id, { ...asset, saved: remember, packaged: false });
  issues.delete(id);
}
export async function removeSlot(id) {
  if (slots.get(id)?.saved || issues.has(id)) await transaction('delete', id);
  disposeSource(slots.get(id)); disposeSource(slots.get(id)?.form); slots.delete(id); issues.delete(id);
}

// ---- character packages: a folder (or ZIP) with the model, its settings and its fighter --------------------
export function exportPackage(id, asset, def) {
  const files = {}, put = (a, dir) => { for (const f of a.files) files[dir + f.name] = f; return { files: a.files.map((f) => dir + f.name), ...settingsOf(a) }; };
  const json = { id, name: asset.label, import: { ...put(asset, 'model/'), label: asset.label, form: asset.form ? put(asset.form, 'form/') : undefined }, fighter: def };
  return Promise.all(Object.entries(files).map(async ([n, f]) => [`${id}/${n}`, [new Uint8Array(await f.arrayBuffer()), { level: 0 }]]))
    .then((list) => zipSync({ [`${id}/character.json`]: strToU8(JSON.stringify(json, null, 2)), ...Object.fromEntries(list) }));
}
async function openPackage(json, fetchFile) {
  const im = json.import, get = (list) => Promise.all(list.map(async (n) => new File([await fetchFile(n)], n.split('/').pop())));
  const asset = applySettings(await parseFiles(await get(im.files)), im);
  if (im.form?.files?.length) asset.form = applySettings(await parseFiles(await get(im.form.files)), im.form);
  return { ...asset, label: im.label || json.name, portrait: im.portrait || null };
}
export async function readPackageZip(file) {
  const inside = unzipSync(new Uint8Array(await file.arrayBuffer())), key = Object.keys(inside).find((n) => /(^|\/)character\.json$/.test(n));
  if (!key) return null;
  const base = key.slice(0, -'character.json'.length), json = JSON.parse(strFromU8(inside[key]));
  if (!json.import?.files?.length) return null;
  const asset = await openPackage(json, async (n) => { const d = inside[base + n]; if (!d) throw Error('The package is missing ' + n); return d; });
  return { id: json.id, def: json.fighter, asset };
}

// Loads saved models from this browser, then packages from assets/characters.
export async function restore(progress, clean = (d) => d) {
  let rows = [], notice = '';
  try { rows = await transaction('getAll'); }
  catch { notice = 'Local storage is unavailable. Uncheck “Remember” to use models for this session.'; }
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    progress(`Loading saved fighter ${i + 1} of ${rows.length}…`);
    try {
      const asset = await open(r);
      if (r.form) asset.form = await open({ v: 2, ...r.form });
      slots.set(r.id, { ...asset, label: r.label, portrait: r.portrait, demo: r.demo, saved: true });
    } catch (e) { issues.set(r.id, e.message); }
  }
  try {
    const base = new URL('../../assets/characters/', import.meta.url), idx = await (await fetch(new URL('index.json', base))).json();
    for (const id of idx.characters || []) {
      const dir = new URL(id + '/', base), json = await (await fetch(new URL('character.json', dir))).json();
      if (!json.import?.files?.length) continue;
      if (json.fighter) { const d = clean({ ...json.fighter, id }); if (d) packaged.set(id, d); }
      if (slots.has(id)) continue; // a model saved in this browser wins
      // Menus, hitboxes and room setup use the manifest. Parse the mesh on first use.
      const slot={...json.import,label:json.import.label||json.name,packaged:true,saved:false};
      slot.load=()=>openPackage(json,async n=>{
        const res=await fetch(new URL(n,dir));
        if(!res.ok)throw Error('Missing file assets/characters/'+id+'/'+n);
        return res.arrayBuffer();
      });
      slots.set(id,slot);
    }
  } catch (e) { console.warn('character packages', e); }
  if (issues.size) notice = 'Some models could not load. Open Fighter Studio to repair them.';
  return notice;
}


// Preserve the slot identity used by portrait and fighter caches. Multiple callers
// (lobby, preview, match) share a single in-flight decode per model.
export async function ensureModel(id){
  const slot=slots.get(id);
  if(!slot?.load)return slot;
  if(!slot.pending)slot.pending=slot.load().then(asset=>{
    Object.assign(slot,asset);
    delete slot.load;delete slot.pending;
    return slot;
  }).catch(error=>{delete slot.pending;throw error});
  return slot.pending;
}
