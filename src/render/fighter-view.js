import {fit,undress} from './wardrobe.js';
import {PowerMarks} from './fighting-styles.js';
// One fighter on screen: the character model, its animator and a soft contact shadow. Built-in
// characters and imported models both go through here, in matches, replays, cinematics and the
// Fighter Studio preview.
import * as THREE from 'three';
import { FighterAnimator } from './animator.js';
import { buildCharacterSync } from './character.js';
import { ImportedCharacter } from '../models/retarget.js';
import { slots } from '../models/files.js';

const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

// The model for a fighter: { base, form } where form (optional) is shown while transformed.
// Returns null while files are still loading.
export function makeModel(def, spec, withForm = true) {
  const asset = slots.get(def.id);
  if (asset?.load) return null;
  if (!asset) { const ch = spec && buildCharacterSync(spec); return ch ? { base: ch } : null; }
  return makeImported(asset, def, withForm);
}
export function makeImported(asset, def, withForm = true) {
  try { return { base: new ImportedCharacter(asset, def), form: withForm && asset.form ? new ImportedCharacter(asset.form, def) : null }; }
  catch (e) { if (/not loaded yet/.test(e.message)) return null; throw e; }
}

export class FighterView {
  constructor(model, def, view, i, opts = {}) {
    this.def = def; this.i = i; this.view = view;
    this.root = new THREE.Group();
    this.marks = new PowerMarks(def,this.root);
    this.looks = [model.base, model.form].filter(Boolean).map((ch) => ({ ch, anim: new FighterAnimator(ch, def) }));
    this.looks.forEach((l, n) => { l.ch.root.visible = n === 0; this.root.add(l.ch.root); });
    this.ch = this.looks[0].ch; this.anim = this.looks[0].anim;
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: view.blobTex, transparent: true, depthWrite: false, opacity: 0.9, polygonOffset: true, polygonOffsetFactor: -4 }));
    this.blob.renderOrder = 2; this.root.add(this.blob);
    this.size = opts.size ?? 1;
    this.prevX = 0; this.prevZ = 0; this.vx = 0; this.vz = 0; this.speed = 0; this.ax = 0; this.az = 0; this.first = true;
    this.yaw = 0; this.opacity = 1;
  }
  // Back to a neutral state, so a cached fighter can be used again (menus, next match).
  reset(size = 1, i = this.i) {
    undress(this);
    this.i = i; this.size = size; this.first = true; this.vx = this.vz = this.speed = 0; this.overlay = null; this.setWisp(0);
    this.setForm(false); this.opacity = 1; this.lastOp = undefined; this.root.position.set(0, 0, 0);
    for (const l of this.looks) { l.ch.setOpacity(1); l.ch.flash = 0; l.anim.rest(); }
  }
  // Models already uploaded keep their size; only the wind dissolve changes (0 solid, 1 gone).
  setWisp(k) {
    if (this.wispK === k) return; this.wispK = k;
    for (const l of this.looks) l.ch.wisp.value = k;
    this.blob.visible = k < 0.6; const cast = k < 0.5;
    if (cast !== this.casts) { this.casts = cast; for (const l of this.looks) l.ch.root.traverse((o) => { if (o.isMesh && !o.userData.isOutline) o.castShadow = cast; }); }
  }
  // Swap to the transformed model and back.
  setForm(on) {
    const next = this.looks[on && this.looks[1] ? 1 : 0];
    if (next.ch === this.ch) return;
    this.ch.root.visible = false; next.ch.root.visible = true;
    this.ch = next.ch; this.anim = next.anim; this.lastOp = undefined; this.ch.setOpacity(this.opacity);
    this.ch.setFlash('#ffffff', 1);
  }
  hitFlash(k = 1) { this.ch.setFlash('#ffffff', Math.min(1, 0.6 * k)); this.anim.onHit({ heavy: k > 1.2 }); }

  update(f, dt, ctx, camDist, target) {
    if (this.looks.length > 1) this.setForm(!!f.tr);
    const ch = this.ch;
    if (this.first) { this.prevX = f.x; this.prevZ = f.z; this.first = false; this.yaw = f.face; }
    // velocity from the interpolated positions (smoothed)
    const vx = dt > 0 ? (f.x - this.prevX) / dt : 0, vz = dt > 0 ? (f.z - this.prevZ) / dt : 0;
    this.prevX = f.x; this.prevZ = f.z;
    const k = Math.min(1, dt * 14), nvx = this.vx + (vx - this.vx) * k, nvz = this.vz + (vz - this.vz) * k;
    const ax = dt > 0 ? (nvx - this.vx) / dt : 0, az = dt > 0 ? (nvz - this.vz) / dt : 0;
    this.vx = nvx; this.vz = nvz;
    let speed = Math.hypot(this.vx, this.vz); if (speed > 40) speed = 0;
    this.speed = speed;
    this.yaw = f.face;
    const sc = (f.sc || 1) * this.size;
    this.root.position.set(f.x, f.y, f.z);
    ch.root.rotation.y = this.yaw;
    ch.root.scale.setScalar(sc);
    // relative travel direction (for strafing) and acceleration in the fighter's frame
    const moveYaw = Math.atan2(this.vx, this.vz), rel = speed > 0.5 ? wrap(moveYaw - this.yaw) : 0;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const accF = ax * s + az * c, accS = ax * c - az * s;
    const info = { speed, rel, accF, accS, target, phaseFight: ctx.phase === 'fight' || ctx.phase === 'countdown' };
    if(f.st==="victory" && this.loadout?.pose)f={...f,st:["victory","taunt","block","intro"][this.loadout.pose]};
    this.anim.update(f, dt, info);
    this.marks.update(f,this.def,dt);
    this.overlay?.(ch, this.anim, dt); // menu gestures on top of the fight animation
    ch.follow?.(f, dt, info); // imported models copy the pose onto their own skeleton
    fit(this,sc,f.inv);
    ch.applyFrameUniforms(dt, camDist);
    // contact shadow shrinks and fades with height
    const h = Math.max(0, f.y);
    this.blob.position.set(0, -f.y + 0.02, 0);
    const bs = (0.95 + (this.def.look?.bulk ?? 1) * 0.25) * sc * Math.max(0.35, 1 - h * 0.25);
    this.blob.scale.set(bs, 1, bs); this.blob.material.opacity = 0.85 * Math.max(0.15, 1 - h * 0.3);
    // Reuse the contact quad for a soft sun projection on shadowless presets.
    const sun=this.view.arena?.sunDir;
    if(sun && !this.view.q.shadows){
      const length=Math.min(1.9, .57/Math.max(.25,sun.y))*bs;
      this.blob.rotation.y=Math.atan2(sun.x,sun.z);
      this.blob.scale.z+=length;
      this.blob.position.addScaledVector(sun,-.36*length);
      this.blob.position.y=.02-f.y;
      this.blob.material.opacity*=.83;
    }
    // invisibility and KO fade
    const want = f.inv ? 0.18 : 1;
    this.opacity += (want - this.opacity) * Math.min(1, dt * 6);
    if (Math.abs(this.opacity - (this.lastOp ?? 1)) > 0.01) { ch.setOpacity(this.opacity); this.lastOp = this.opacity; }
    // Skip the second skinned mesh pass when the outline is subpixel.
    if(this.view.q?.pixelRatio<1 && ch.outlines){
      const ink=this.opacity>.6 && (this.view.stage?.active || camDist<8);
      for(const line of ch.outlines)line.visible=!!ink;
    }
  }
  dispose() { undress(this); this.marks.dispose(); for (const l of this.looks) l.ch.dispose(); this.blob.geometry.dispose(); this.blob.material.dispose(); }
}
