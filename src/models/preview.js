// The Fighter Studio's stage: shows a model with the same fighter view a match uses, so what you
// see here is what fights.
import * as T from 'three';
import { FighterView, makeImported } from '../render/fighter-view.js';
import { preloadStandard } from '../render/character.js';
import { MOVES } from '../sim/moves.js';

// Preview buttons: label, and the fighter state each one plays (t = seconds since it started).
const attack = (mv) => (t) => { const M = MOVES[mv], D = M.startup + M.active + M.recovery, at = t % (D + 0.45); return at < D ? { st: 'attack', mv, at } : { st: 'idle' }; };
const cast = (mv, ult, ct = 0.45) => (t) => { const at = t % (ct + 1.1); return at < ct + 0.6 ? { st: 'cast', mv, ult, at, ct } : { st: 'idle' }; };
export const MOTIONS = {
  idle: ['Idle', () => ({ st: 'idle' })], walk: ['Walk', () => ({ st: 'move', speed: 1.8 })], run: ['Run', () => ({ st: 'move', speed: 6 })],
  punch: ['Punch', attack('jab')], heavy: ['Heavy', attack('heavy')], kick: ['Kick', attack('kick')], grab: ['Grab', attack('grab')], block: ['Block', () => ({ st: 'block' })],
  special: ['Special', cast('projectile', false)], ultimate: ['Ultimate', cast('beam', true, 0.85)], hurt: ['Hit', (t) => (t % 1.1 < 0.5 ? { st: 'hitstun' } : { st: 'idle' })],
  down: ['Down', (t) => (t % 3.4 < 2.2 ? { st: 'down' } : { st: 'getup' })], win: ['Win', () => ({ st: 'victory' })],
};

export class Preview {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(30, 1, 0.05, 60);
    this.scene.add(new T.HemisphereLight(0xfff9ee, 0xffdfd6, 1.78));
    for (const [x, y, z, color, k] of [[-3, 6, 5, 0xffedd5, 2.25], [2, 3, -3, 0xffe5ac, 3.5], [2, 1, 4, 0xe8faff, 0.65]]) {
      const light = new T.DirectionalLight(color, k); light.position.set(x, y, z); this.scene.add(light);
    }
    // the hitbox the simulation uses, as a wire cylinder
    this.box = new T.LineSegments(new T.EdgesGeometry(new T.CylinderGeometry(1, 1, 1, 20, 1), 20), new T.LineBasicMaterial({ color: 0x3b6cff, transparent: true, opacity: 0.8 }));
    this.box.visible = false; this.scene.add(this.box);
    this.bones = null; this.showBones = false;
    this.angle = -0.28; this.motion = 'idle'; this.turned = false; this.time = 0; this.token = 0;
    let last = null;
    canvas.onpointerdown = (e) => { canvas.setPointerCapture(e.pointerId); last = e.clientX; };
    canvas.onpointermove = (e) => { if (last !== null) { this.angle += (e.clientX - last) * 0.015; last = e.clientX; } };
    canvas.onlostpointercapture = () => { last = null; };
    canvas.onkeydown = (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') this.angle += e.key === 'ArrowRight' ? 0.2 : -0.2; };
  }
  clear() {
    this.token++;
    if (this.bones) { this.scene.remove(this.bones); this.bones.dispose(); this.bones = null; }
    if (this.view) { this.scene.remove(this.view.root); this.view.dispose(); this.view = null; }
    this.renderer.clear();
  }
  // asset: a parsed model; def: the fighter whose moves it will use; turned: show its second form
  async show(asset, def, turned = this.turned) {
    const token = ++this.token;
    await preloadStandard();
    if (token !== this.token) return false;
    const model = makeImported(asset, def);
    this.clear(); this.token = token;
    this.asset = asset; this.def = def; this.turned = turned;
    this.view = new FighterView(model, def, { blobTex: null }, 0);
    this.view.blob.visible = false;
    this.scene.add(this.view.root);
    this.setHelpers();
    for (let i = 0; i < 12; i++) this.tick(1 / 30, false);
    this.tick(0);
    return true;
  }
  setHelpers() {
    const a = this.turned && this.asset?.form ? this.asset.form : this.asset; if (!a) return;
    const { radius, height } = this.asset.hitbox; this.box.scale.set(radius, height, radius); this.box.position.y = height / 2; this.box.visible = !!this.showBox;
    if (this.bones) { this.scene.remove(this.bones); this.bones.dispose(); this.bones = null; }
    if (this.showBones && this.view) { const ch = this.view.looks[this.turned && this.view.looks[1] ? 1 : 0].ch; this.bones = new T.SkeletonHelper(ch.body); this.bones.material.depthTest = false; this.scene.add(this.bones); }
  }
  play(motion) { this.motion = motion; this.time = 0; }
  tick(dt, draw = true) {
    if (!this.view) return;
    const { canvas, camera, renderer } = this;
    this.time += dt;
    const w = Math.max(canvas.clientWidth, 1), h = Math.max(canvas.clientHeight, 1);
    if (w !== this.w || h !== this.h) { this.w = w; this.h = h; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    const tall = Math.max(this.asset.height, 1), look = tall * 0.52;
    camera.position.set(0, tall * 0.67, Math.max(tall * 2.85, (tall * 2) / camera.aspect));
    camera.lookAt(0, look, 0);
    const s = MOTIONS[this.motion][1](this.time), speed = s.speed || 0, v = this.view;
    const f = { st: 'idle', mv: null, at: 0, ct: 0, ult: false, tm: 0, stt: this.time, stride: 0, y: 0, sc: 1, tg: -1, tr: this.turned, ...s, face: this.angle, x: 0, z: 0 };
    // run on the spot: move the view's idea of where it was, not the model
    if (!v.first) { v.prevX = -Math.sin(this.angle) * speed * dt; v.prevZ = -Math.cos(this.angle) * speed * dt; }
    v.update(f, dt, { phase: 'fight' }, camera.position.z, null);
    if (draw) renderer.render(this.scene, camera);
  }
  portrait() {
    const box = this.box.visible, bones = this.bones?.visible; this.box.visible = false; if (this.bones) this.bones.visible = false;
    this.renderer.render(this.scene, this.camera);
    const img = document.createElement('canvas'); img.width = img.height = 256;
    const g = img.getContext('2d'), c = this.canvas, grad = g.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, '#fee0a5'); grad.addColorStop(1, '#c37f54'); g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
    // head and shoulders: find the head on screen
    const v = new T.Vector3(), ch = this.view.ch, head = ch.anchor?.('Head', v), top = v.clone();
    let k = Math.min(c.height * 0.83, c.width), x = (c.width - k) / 2, y = Math.max(0, (c.height - k) * 0.25);
    if (head) {
      top.y = this.asset.height; const mid = head.clone().lerp(top, 0.35).project(this.camera), a = new T.Vector3(0, this.asset.height, 0).project(this.camera), b = new T.Vector3(0, 0, 0).project(this.camera);
      k = Math.min(c.width, c.height, Math.abs(a.y - b.y) * 0.5 * c.height * 0.52); x = (mid.x * 0.5 + 0.5) * c.width - k / 2; y = (-mid.y * 0.5 + 0.5) * c.height - k * 0.46;
      x = Math.max(0, Math.min(c.width - k, x)); y = Math.max(0, Math.min(c.height - k, y));
    }
    g.drawImage(c, x, y, k, k, 0, 0, 256, 256);
    this.box.visible = box; if (this.bones) this.bones.visible = bones;
    return img.toDataURL('image/webp', 0.87);
  }
  dispose() { this.clear(); this.renderer.dispose(); this.renderer.forceContextLoss(); }
}
