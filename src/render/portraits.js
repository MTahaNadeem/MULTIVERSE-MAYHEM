import { slots } from '../models/files.js';
// Portraits taken from the fighters' own models: the same mesh, clothes and colours that fight.
// Each is rendered once, kept in this browser and reused by selection, the fight display and the
// results. Changing a fighter's look or model gives it a new portrait.
import * as THREE from 'three';

const W = 240, H = 300, VERSION = 'p5:';
let db = null;
const open = () => db || (db = new Promise((ok) => {
  try { const r = indexedDB.open('mm-portraits', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); } catch { ok(null); }
}));
const get = async (k) => { const d = await open(); if (!d) return null; return new Promise((ok) => { const q = d.transaction('p').objectStore('p').get(k); q.onsuccess = () => ok(q.result || null); q.onerror = () => ok(null); }); };
const put = async (k, v) => { const d = await open(); if (d) try { d.transaction('p', 'readwrite').objectStore('p').put(v, k); } catch { /* full or private window: keep it in memory only */ } };

export class Portraits {
  constructor(view) {
    this.view = view; this.done = new Map(); this.jobs = new Map(); this.queue = []; this.busy = false; this.images = new Map();
    const s = this.scene = new THREE.Scene();
    s.add(new THREE.HemisphereLight('#f3ead8', '#77705c', 1.5));
    const key = new THREE.DirectionalLight('#ffe2b8', 3.0); key.position.set(-2.2, 2.6, 3); const back = new THREE.DirectionalLight('#ffd19a', 2.2); back.position.set(2.5, 2.2, -2.5); s.add(key, back);
    this.camera = new THREE.PerspectiveCamera(22, W / H, 0.05, 30);
    this.target = new THREE.WebGLRenderTarget(W, H, { samples: 4 });
    // drawn with the screen's tone curve and colours, so a portrait matches the fighter in the scene
    this.target.isXRRenderTarget = true; this.target.texture.colorSpace = THREE.SRGBColorSpace;
    this.target.texture.internalFormat = 'RGBA8'; // same storage as the multisampled buffer: otherwise the copy between them is refused and the picture stays empty
  }
  key(def) { return VERSION + this.view.pool.key(def); }
  // The finished picture if there is one already (a blob address), else null.
  ready(def) { return this.done.get(this.key(def)) || null; }
  // An <img> for canvas drawing (the fight display).
  image(def) {
    const k = this.key(def); let im = this.images.get(k);
    if (!im) { im = new Image(); this.images.set(k, im); this.of(def).then((u) => { im.src = u; }).catch(() => {}); }
    return im.complete && im.naturalWidth ? im : null;
  }
  of(def, first = false) {
    const asset = slots.get(def.id);
    if (asset?.packaged && asset.portrait?.startsWith("data:image/webp;base64,")) { this.done.set(this.key(def), asset.portrait); return Promise.resolve(asset.portrait); }
    const k = this.key(def); if (this.done.has(k)) return Promise.resolve(this.done.get(k));
    if (this.jobs.has(k)) { const j = this.jobs.get(k); if (first) { const i = this.queue.indexOf(j); if (i > 0) { this.queue.splice(i, 1); this.queue.unshift(j); } } return j.promise; }
    const j = { k, def }; j.promise = new Promise((ok, no) => { j.ok = ok; j.no = no; }); this.jobs.set(k, j);
    get(k).then((blob) => { if (blob) this.finish(j, blob, false); else { this.queue[first ? 'unshift' : 'push'](j); this.pump(); } });
    return j.promise;
  }
  finish(j, blob, save) { const u = URL.createObjectURL(blob); this.done.set(j.k, u); this.jobs.delete(j.k); if (save) put(j.k, blob); j.ok(u); }
  async pump() {
    if (this.busy) return; this.busy = true;
    while (this.queue.length) {
      const j = this.queue.shift();
      try { this.finish(j, await this.shoot(j.def), true); } catch (e) { this.jobs.delete(j.k); j.no(e); }
      await new Promise((r) => setTimeout(r, this.gap ?? 60)); // leave room for the frame loop
    }
    this.busy = false;
  }
  async shoot(def) {
    const { pool, renderer } = this.view; await pool.load(def);
    const fv = pool.take(def); if (!fv) throw Error(def.name + ' has no model to photograph.');
    const c = this.camera, blob = fv.blob.visible; this.scene.add(fv.root); fv.blob.visible = false;
    const f = { st: 'idle', mv: null, at: 0, ct: 0, tm: 0, stt: 0, stride: 0, x: 0, y: 0, z: 0, sc: 1, tg: -1, tr: false, face: 0 };
    for (let i = 0; i < 14; i++) fv.update(f, 1 / 24, { phase: 'portrait' }, 2, null);
    fv.root.updateMatrixWorld(true);
    const head = new THREE.Vector3(), ch = fv.ch, tall = 1.83 * (def.look?.height ?? 1);
    if (ch.anchor) ch.anchor('Head', head); else ch.bones.Head.getWorldPosition(head);
    const fraction = ({doraemon: .45, shinchan: .43, 'ben-10': .32, naruto: .21, sasuke: .21, goku: .22, luffy: .23})[def.id] || .16;
    const span = tall * Math.max(.37, fraction * 1.66), mid = head.y + tall * fraction * .31;
    const d = span / (2 * Math.tan((22 * Math.PI) / 360)), yaw = -0.42;
    c.position.set(head.x + Math.sin(yaw) * d, mid + 0.03, head.z + Math.cos(yaw) * d); c.lookAt(head.x, mid, head.z); c.updateMatrixWorld();
    const was = renderer.getRenderTarget(), col = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha(), sh = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(this.target); renderer.clear(); renderer.render(this.scene, c);
    renderer.setRenderTarget(was); renderer.setClearColor(col, al); renderer.shadowMap.autoUpdate = sh;
    fv.blob.visible = blob; pool.give(fv);
    const px = new Uint8Array(W * H * 4); await renderer.readRenderTargetPixelsAsync(this.target, 0, 0, W, H, px);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), img = g.createImageData(W, H);
    let seen = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = (y * W + x) * 4, b = ((H - 1 - y) * W + x) * 4, k = px[a + 3]; if (k > 8) seen++; const u = k ? 255 / k : 0; img.data[b] = Math.min(255, px[a] * u); img.data[b + 1] = Math.min(255, px[a + 1] * u); img.data[b + 2] = Math.min(255, px[a + 2] * u); img.data[b + 3] = k; }
    if (seen < W * H * 0.08) throw Error(`${def.name}: the portrait came out empty (${seen} pixels).`);
    g.putImageData(img, 0, 0);
    return new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(Error('No picture'))), 'image/webp', 0.92));
  }
}
