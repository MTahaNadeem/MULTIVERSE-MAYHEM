// The menu side of the valley: the rock the fighters stand on, drifting leaves and light shafts,
// the fighters themselves with their warm-up routines, and one eased camera that carries the
// player from the title to the menu, through selection and the arena, into the match. Nothing
// here cuts or fades to black: screens only move the camera and change who is standing there.
import * as THREE from 'three';
import { heightAt, STAGE } from './valley.js';
import { loadGLTF, ARMS } from './character.js';
import { buildAbility } from '../data/abilities.js';
import { MOVES } from '../sim/moves.js';
import { TOON } from './toon.js';

const clamp = THREE.MathUtils.clamp, TAU = Math.PI * 2;
const wrap = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const bell = (t, d, edge = 0.5) => ease(t / edge) * ease((d - t) / edge); // up, hold, down

// ---- the camera -------------------------------------------------------------------------------
// Every value is a critically damped spring, so a new shot starts gently and can be interrupted
// at any moment without a jump. Described round a target: azimuth, pitch, distance, field of view
// and how far the subject is pushed to the side of the picture.
const KEYS = ['tx', 'ty', 'tz', 'az', 'pitch', 'dist', 'fov', 'shift', 'shiftY'];
export class StageCamera {
  constructor(camera) {
    this.camera = camera; this.time = 0; this.speed = 1;
    this.s = { tx: 0, ty: 1, tz: 0, az: 0, pitch: 0.1, dist: 8, fov: 34, shift: 0, shiftY: 0 }; this.v = Object.fromEntries(KEYS.map((k) => [k, 0]));
    this.goal = { ...this.s }; this.fresh = true;
    this.pos = new THREE.Vector3(); this.target = new THREE.Vector3(); this.fov = 34; this.shift = 0; this.shiftY = 0;
    this.reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    this.pan=0; this.lift=0; this.lookX=0; this.lookY=0;
    this.smooth = 0.75; this.sway = 1;
  }
  // Start from a camera that is already somewhere (the match camera, say).
  from(pos, look, fov) {
    const d = pos.clone().sub(look), dist = Math.max(0.5, d.length()), s = this.s;
    s.tx = look.x; s.ty = look.y; s.tz = look.z; s.dist = dist; s.az = Math.atan2(d.x, d.z); s.pitch = Math.asin(clamp(d.y / dist, -1, 1)); s.fov = fov; s.shift = s.shiftY = 0;
    for (const k of KEYS) this.v[k] = 0; this.fresh = false;
  }
  aim(goal, smooth) { Object.assign(this.goal, goal); if (smooth) this.smooth = smooth; }
  update(dt) {
    this.time += dt;
    const s = this.s, v = this.v, g = this.goal, T = Math.max(0.05, this.smooth);
    const w = 2 / T, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    for (const k of KEYS) {
      let goal = g[k]; if (k === 'az') goal = s.az + wrap(g.az - s.az);
      if (this.fresh || this.reduced.matches) { s[k] = goal; v[k] = 0; continue; }
      const c = s[k] - goal, m = (v[k] + w * c) * dt;
      v[k] = (v[k] - w * m) * e; s[k] = goal + (c + m) * e;
    }
    this.fresh = false; s.az = wrap(s.az);
    // a hand-held breath, never quite still
    const still=this.reduced.matches, blend=1-Math.exp(-dt*4.6);
    this.pan=still?0:this.pan+(this.lookX-this.pan)*blend;
    this.lift=still?0:this.lift+(this.lookY-this.lift)*blend;
    const t = this.time, k = still?0:this.sway, az = s.az + this.pan + Math.sin(t * 0.23) * 0.022 * k, pitch = s.pitch + this.lift + Math.sin(t * 0.31 + 1) * 0.008 * k, dist = s.dist * (1 + Math.sin(t * 0.17) * 0.012 * k);
    this.target.set(s.tx, s.ty, s.tz);
    this.pos.set(s.tx + Math.sin(az) * Math.cos(pitch) * dist, s.ty + Math.sin(pitch) * dist, s.tz + Math.cos(az) * Math.cos(pitch) * dist);
    this.pos.y = Math.max(this.pos.y, heightAt(this.pos.x, this.pos.z) + 0.35);
    this.fov = s.fov; this.shift = s.shift; this.shiftY = s.shiftY;
    const c = this.camera; c.position.copy(this.pos); c.lookAt(this.target); c.fov = s.fov; c.updateProjectionMatrix();
  }
}

// ---- routines ------------------------------------------------------------------------------------
// What a fighter does while waiting. state(t) gives the same kind of state a match gives; gesture
// adds small body language on top of it (rolling the neck, cracking knuckles, stretching).
const strike = (mv, at0 = 0) => (t) => { const M = MOVES[mv], D = M.startup + M.active + M.recovery, at = t - at0; return at >= 0 && at < D ? { st: 'attack', mv, at } : null; };
const combo = (...list) => (t) => { for (const [mv, at] of list) { const s = strike(mv, at)(t); if (s) return s; } return { st: 'idle' }; };
export const ROUTINES = {
  stand: { d: 4.2 },
  neck: { d: 4.2, gesture(ch, t, k, A) { const a = t * 1.9; ch.rotateWorld(ch.bones.neck_01, A.F, Math.sin(a) * 0.22 * k); ch.rotateWorld(ch.bones.Head, A.R, Math.cos(a) * 0.2 * k); ch.rotateWorld(ch.bones.Head, A.F, Math.sin(a) * 0.2 * k); } },
  shoulders: { d: 3.6, gesture(ch, t, k, A) { const a = Math.sin(t * 3.4) * k, b = Math.sin(t * 3.4 + 1.6) * k; ch.rotateWorld(ch.bones.clavicle_l, A.F, a * 0.16 + 0.05 * k); ch.rotateWorld(ch.bones.clavicle_r, A.F, -b * 0.16 - 0.05 * k); ch.rotateWorld(ch.bones.spine_02, A.U, Math.sin(t * 1.7) * 0.12 * k); } },
  knuckles: { d: 3.4, gesture(ch, t, k, A) {
    ch.blendToPose(ch.guardPose, ARMS, k * 0.92); ch.root.updateMatrixWorld(true);
    const push = (Math.sin(t * 5) * 0.5 + 0.5) * 0.12;
    ch.rotateWorld(ch.bones.upperarm_l, A.U, (-0.28 - push) * k); ch.rotateWorld(ch.bones.upperarm_r, A.U, (0.28 + push) * k); ch.rotateWorld(ch.bones.Head, A.R, 0.12 * k);
  } },
  stretch: { d: 4.6, gesture(ch, t, k, A) {
    const lean = Math.sin(t * 1.3) * 0.2 * k;
    ch.rotateWorld(ch.bones.spine_01, A.F, lean); ch.rotateWorld(ch.bones.spine_02, A.F, lean * 0.7); ch.rotateWorld(ch.bones.spine_03, A.R, -0.1 * k); ch.root.updateMatrixWorld(true);
    ch.rotateWorld(ch.bones.upperarm_l, A.F, 2.35 * k); ch.rotateWorld(ch.bones.upperarm_r, A.F, -2.35 * k); ch.root.updateMatrixWorld(true);
    ch.rotateWorld(ch.bones.lowerarm_l, A.F, 0.75 * k); ch.rotateWorld(ch.bones.lowerarm_r, A.F, -0.75 * k);
  } },
  shadowbox: { d: 4.4, guard: true, state: combo(['jab', 0.5], ['jab', 0.95], ['cross', 1.4], ['jab', 2.45], ['heavy', 2.9]) },
  kicks: { d: 3.8, guard: true, state: combo(['jab', 0.4], ['cross', 0.8], ['kick', 1.5], ['kick', 2.5]) },
  guard: { d: 3.4, guard: true },
  bounce: { d: 3.6, guard: true, gesture(ch, t, k, A) { const b = Math.abs(Math.sin(t * 5.2)) * k; ch.rotateWorld(ch.bones.thigh_l, A.R, -b * 0.16); ch.rotateWorld(ch.bones.calf_l, A.R, b * 0.3); ch.rotateWorld(ch.bones.thigh_r, A.R, -b * 0.16); ch.rotateWorld(ch.bones.calf_r, A.R, b * 0.3); } },
  power: { d: 3.4, power: true, state: (t) => (t < 2.6 ? { st: 'cast', mv: 'transform', at: t * 0.55, ct: 0.9 } : { st: 'idle' }) },
  fold: { d: 5, state: () => ({ st: 'intro' }) },
  cheer: { d: 2.8, state: () => ({ st: 'victory' }) },
  taunt: { d: 2.6, state: () => ({ st: 'taunt' }) },
  chain: { d: 1.65, guard:true, state(t){
    if(t<.12)return {st:'idle'};
    if(t<.30)return strike('jab',.12)(t);
    if(t<.49)return strike('cross',.30)(t);
    const kick=strike('kick',.49)(t);
    return kick?{...kick,fin:true}:{st:'idle'};
  }},
  punch: { d: 1.5, guard: true, state: combo(['jab', 0.1], ['cross', 0.5]) },
  heavy: { d: 1.5, guard: true, state: combo(['heavy', 0.1]) },
  kick: { d: 1.4, guard: true, state: combo(['kick', 0.1]) },
  block: { d: 1.6, guard: true, state: (t) => (t < 1.2 ? { st: 'block' } : { st: 'idle' }) },
  special: { d: 1.9, power: true, state: (t) => (t < 1.5 ? { st: 'cast', mv: 'projectile', at: t, ct: 0.45 } : { st: 'idle' }) },
};
const WARMUPS = ['shadowbox', 'neck', 'guard', 'kicks', 'stretch', 'shoulders', 'knuckles', 'power', 'bounce', 'fold'];
const CALM = ['stand', 'neck', 'stand', 'shoulders', 'stand', 'knuckles'];

// ---- one fighter on the rock or in the meadow --------------------------------------------------------
class Actor {
  constructor(stage, fv, def) {
    this.stage = stage; this.fv = fv; this.def = def; this.holder = new THREE.Group(); this.holder.add(fv.root);
    this.spin = 0; this.spinV = 0; this.wisp = 0; this.wispTo = 0; this.wispRate = 2.2; this.x = 0; this.z = 0; this.y = 0; this.face = 0; this.baseFace = 0;
    this.list = CALM; this.n = 0; this.t = 0; this.routine = ROUTINES.stand; this.enter = null; this.guard = false; this.age = 0; this.fight = false;
    this.f = { st: 'idle', mv: null, at: 0, ct: 0, ult: false, tm: 0, stt: 0, stride: 0, x: 0, y: 0, z: 0, sc: 1, tg: -1, tr: false, face: 0, inv: false, spd: 0 };
    this.ctx = { phase: 'menu' }; this.A = { R: new THREE.Vector3(), U: new THREE.Vector3(0, 1, 0), F: new THREE.Vector3() };
    fv.overlay = (ch, anim, dt) => this.overlay(ch, anim, dt);
    stage.group.add(this.holder);
  }
  get height() { return 1.83 * (this.def.look?.height ?? 1); }
  place(p, face) { this.holder.position.copy(p); this.baseFace = face; }
  play(name) { const r = ROUTINES[name]; if (!r) return; this.routine = r; this.name = name; this.t = 0; }
  previewSkill(def,key) {
    const ab=buildAbility(def); if(!ab)return;
    const ct=Math.max(.36,ab.castTime);
    const hold=ab.mech==='flurry'?ab.hits*.12:ab.mech==='beam'?ab.duration:.38;
    this.t=0;
    this.routine={d:ct+hold+.45,power:true,state:t=>t<ct+hold?
      {st:'cast',mv:ab.mech,at:t,ct,skill:key,ult:key==='ult'}:{}};
  }
  next() { this.n = (this.n + 1) % this.list.length; this.play(this.list[this.n]); }
  overlay(ch) {
    const r = this.routine; if (!r.gesture || this.enter) return;
    const yaw = ch.root.rotation.y; this.A.F.set(Math.sin(yaw), 0, Math.cos(yaw)); this.A.R.set(Math.cos(yaw), 0, -Math.sin(yaw));
    ch.root.updateMatrixWorld(true);
    r.gesture(ch, this.t, bell(this.t, r.d, 0.7), this.A);
  }
  update(dt, camPos) {
    this.t += dt; this.age += dt;
    const f = this.f, r = this.routine;
    if (this.t >= r.d && !this.enter) this.next();
    // the wind takes or brings the fighter
    if (this.wisp !== this.wispTo) { const d = this.wispTo - this.wisp, s = this.wispRate * dt; this.wisp = Math.abs(d) <= s ? this.wispTo : this.wisp + Math.sign(d) * s; }
    this.fv.setWisp(this.wisp);
    // turned by the player, with a little momentum
    if (!this.held) { this.spin += this.spinV * dt; this.spinV *= Math.exp(-dt * 3.2); if (Math.abs(this.spinV) < 0.02) this.spinV = 0; }
    f.fin=false; f.skill=null; f.ult=false; f.tm += dt; f.stt = this.t; f.mv = null; f.at = 0; f.ct = 0; f.st = 'idle'; f.x = this.x; f.z = this.z; f.y = 0;
    let face = this.baseFace + this.spin, guard = !!r.guard || this.fight;
    const e = this.enter;
    if (e) {
      const k = clamp(this.t / e.d, 0, 1);
      e.fn(this, f, k, this.t); if (f.facing !== undefined) { face = f.facing; f.facing = undefined; }
      if (k >= 1) { this.enter = null; this.x = this.z = 0; if (e.gone) this.gone = true; else this.play(e.then || this.list[this.n]); }
    } else if (r.state) Object.assign(f, r.state(this.t));
    // turn smoothly toward where the fighter should look
    const d = wrap(face - this.face); this.face = this.held || this.spinV || this.age < 0.05 ? face : wrap(this.face + d * Math.min(1, dt * 7)); f.face = this.face;
    this.ctx.phase = guard ? 'fight' : 'menu';
    this.fv.update(f, dt, this.ctx, Math.max(2, camPos.distanceTo(this.holder.position)), this.look);
    if (r.power && !e && this.t < 2.4) this.stage.aura(this, dt);
  }
}

// How fighters come and go. dir: which side of the picture (+1 or -1).
const side = (dir, m) => { const a = STAGE.face + Math.PI / 2; return [Math.sin(a) * dir * m, Math.cos(a) * dir * m, a]; };
const ENTER = {
  stride: (dir) => ({ d: 1.05, fn(a, f, k) { const [x, z, s] = side(dir, 2.1 * (1 - ease(k))); f.x = x; f.z = z; f.st = 'move'; f.facing = k < 0.62 ? s + (dir > 0 ? Math.PI : 0) : a.baseFace + a.spin; } }),
  leap: (dir) => ({ d: 0.95, then: 'guard', fn(a, f, k) { const [x, z] = side(dir, 1.5 * (1 - ease(Math.min(1, k * 1.5)))); f.x = x; f.z = z; const u = Math.min(1, k * 1.5); f.y = 2.1 * (1 - u) * (0.35 + u) * 1.2; if (u >= 1 && !a.landed) { a.landed = true; a.stage.dust(a); } } }),
  strike: () => ({ d: 1.0, then: 'guard', fn(a, f, k, t) { f.st = 'idle'; Object.assign(f, combo(['cross', 0.12], ['heavy', 0.5])(t)); } }),
  leave: (dir) => ({ d: 0.55, gone: true, fn(a, f, k) { const [x, z, s] = side(dir, 1.6 * k * k); f.x = a.x0 + x; f.z = a.z0 + z; f.st = 'move'; f.facing = s + (dir > 0 ? 0 : Math.PI); } }),
};
ENTER.step = (from) => ({ d: Math.max(0.35, from.length() * 0.55), fn(a, f, k) { const e = 1 - ease(k); f.x = from.x * e; f.z = from.z * e; f.st = 'move'; if (k < 0.7 && from.lengthSq() > 0.05) f.facing = Math.atan2(-from.x, -from.z); } });
const ENTRANCES = ['stride', 'leap', 'strike'];

export class Stage {
  constructor(view) {
    this.view = view; this.scene = view.scene; this.arena = view.arena; this.group = new THREE.Group(); this.scene.add(this.group);
    this.cam = new StageCamera(view.camera); this.time = 0; this.token = 0; this.alive = true;
    this.y = heightAt(STAGE.x, STAGE.z) + STAGE.top;
    this.home = new THREE.Vector3(STAGE.x, this.y, STAGE.z);
    this.actors = []; this.leaving = []; this.mode = 'solo'; this.shot = null; this.zoom = 0; this.zoomV = 0; this.fill = 0.34;
    this.tmp = new THREE.Vector3(); this.tmpC = new THREE.Color();
    this.buildRock(); this.buildLeaves(); this.buildShafts();
    this.frameShot('title', 0.01);
  }

  // ---- scenery ------------------------------------------------------------------------------------
  // A flat-topped outcrop: layered, irregular, lit flat so it matches the kit's rocks.
  buildRock() {
    const N = 22, R = STAGE.r, P = [], C = [], I = [], rnd = (i, k) => { const s = Math.sin(i * 91.7 + k * 37.3) * 43758.5; return s - Math.floor(s); };
    const base = heightAt(STAGE.x, STAGE.z), top = this.y - base;
    const layers = [[0.0, 0.0], [0.55, 0.0], [0.9, 0.0], [1.0, -0.1], [1.06, -0.5], [0.98, -0.78], [1.16, -0.95], [1.22, -1.5], [1.4, -2.4]];
    const c = new THREE.Color(), stone = new THREE.Color('#8d8472'), dark = new THREE.Color('#5c564c'), moss = new THREE.Color('#6f7d3c'), pale = new THREE.Color('#a89a80');
    const push = (i, k) => {
      const [r, y] = layers[k], a = ((i % N) / N) * TAU, edge = 0.9 + rnd(i % N, 0) * 0.2 + Math.sin(a * 3 + 1) * 0.05;
      const rr = R * r * edge * (1 + (k > 3 ? (rnd(i % N, k) - 0.5) * 0.12 : 0)), yy = top + y * (0.9 + rnd(i % N, k + 9) * 0.2) - (k === 2 ? rnd(i % N, 4) * 0.03 : 0);
      P.push(Math.sin(a) * rr, yy, Math.cos(a) * rr);
      const n = rnd(i % N, k + 3); c.copy(k < 3 ? pale : stone).lerp(dark, k > 4 ? 0.35 + n * 0.3 : n * 0.18).lerp(moss, k > 1 && k < 5 ? n * 0.55 : k <= 1 ? 0.12 : k > 6 ? 0.45 : 0.1);
      C.push(c.r, c.g, c.b);
    };
    for (let k = 0; k < layers.length; k++) for (let i = 0; i <= N; i++) push(i, k);
    for (let k = 0; k < layers.length - 1; k++) for (let i = 0; i < N; i++) { const a = k * (N + 1) + i, b = a + N + 1; if (k > 0) I.push(a, b, a + 1); I.push(a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setIndex(I); const flat = g.toNonIndexed(); flat.computeVertexNormals(); g.dispose();
    // stone detail laid on from the side each face looks to, so nothing is stretched
    const fp = flat.attributes.position, fn = flat.attributes.normal, uv = new Float32Array(fp.count * 2), k = 1 / 160 / 2.4;
    for (let i = 0; i < fp.count; i++) { const x = fp.getX(i), y = fp.getY(i), z = fp.getZ(i), nx = Math.abs(fn.getX(i)), ny = Math.abs(fn.getY(i)), nz = Math.abs(fn.getZ(i)); uv[i * 2] = (ny > nx && ny > nz ? x : nx > nz ? z : x) * k; uv[i * 2 + 1] = (ny > nx && ny > nz ? z : y) * k; }
    flat.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const rock = this.rock = new THREE.Mesh(flat, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0, map: this.arena.detail }));
    rock.position.set(STAGE.x, base, STAGE.z); rock.castShadow = rock.receiveShadow = true; this.group.add(rock);
    // the kit's own boulders gathered round its foot
    const names = ['Rock_Medium_1', 'Rock_Medium_2', 'Rock_Medium_3'];
    Promise.all(names.map((n) => loadGLTF(`nature/${n}.gltf`))).then((g3) => {
      if (!this.alive) return;
      const around = [[2.6, 3.7, 0.6, 0.4], [-2.4, 3.3, 0.8, 1.9], [1.3, 3.75, 0.62, 3.1], [-0.4, 3.9, 0.5, 4.4], [3.7, 3.8, 0.55, 5.2], [-1.4, 4.4, 0.46, 0.9], [2.05, 4.35, 0.42, 2.2]];
      around.forEach(([a, r, s, rot], i) => {
        const o = g3[i % 3].scene.clone(true), x = STAGE.x + Math.sin(STAGE.face + a) * r, z = STAGE.z + Math.cos(STAGE.face + a) * r;
        o.position.set(x, heightAt(x, z) - 0.25 * s, z); o.rotation.y = rot; o.scale.setScalar(s); o.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.geometry.userData.shared = true; } });
        this.group.add(o);
      });
    }).catch((e) => console.warn('stage rocks', e));
  }

  // Leaves on the wind, moved entirely on the graphics card. A few are kept back for gusts when a
  // fighter arrives or leaves.
  buildLeaves() {
    const N = this.view.q.particles > 2000 ? 170 : 90, B = this.burstN = 54, all = N + B;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -1, 0.42, 0.08, -0.25, 0, 0, 0, -0.42, 0.08, -0.25, 0.34, 0.06, 0.4, -0.34, 0.06, 0.4, 0, 0, 1], 3));
    g.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 3, 2, 5, 4, 6, 2, 2, 6, 5]);
    const seed = new Float32Array(all * 4), from = this.leafFrom = new Float32Array(all * 4).fill(-1e3), col = new Float32Array(all * 3), c = new THREE.Color(), pal = ['#c98f2e', '#d9b04c', '#a9662a', '#8a9a3a', '#6f8a34', '#e0c070'];
    for (let i = 0; i < all; i++) { for (let k = 0; k < 4; k++) seed[i * 4 + k] = Math.random(); c.set(pal[i % pal.length]); col.set([c.r, c.g, c.b], i * 3); from[i * 4 + 3] = i < N ? -1 : -1e3; }
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4)); g.setAttribute('tint', new THREE.InstancedBufferAttribute(col, 3));
    this.leafAttr = new THREE.InstancedBufferAttribute(from, 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('origin', this.leafAttr);
    const m = this.leafMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uC: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color() }, uSky: { value: new THREE.Color() } },
      vertexShader: `attribute vec4 seed; attribute vec4 origin; attribute vec3 tint; uniform float uTime; uniform vec3 uC; uniform vec3 uSun; uniform vec3 uCol; uniform vec3 uSky; varying vec3 vCol;
        mat3 rot(vec3 a, float t){ a = normalize(a); float s = sin(t), c = cos(t), o = 1.0 - c; return mat3(o*a.x*a.x+c, o*a.x*a.y+a.z*s, o*a.z*a.x-a.y*s, o*a.x*a.y-a.z*s, o*a.y*a.y+c, o*a.y*a.z+a.x*s, o*a.z*a.x+a.y*s, o*a.y*a.z-a.x*s, o*a.z*a.z+c); }
        void main(){
          float t = uTime; vec3 p; float size = 0.045 + seed.w * 0.05;
          if (origin.w < -0.5) { // drifting for ever through a box that follows the scene
            vec3 box = vec3(30.0, 9.0, 30.0);
            vec3 q = seed.xyz * box + vec3(0.95, -0.34 - seed.w * 0.25, 0.5) * t * (0.7 + seed.x * 0.6);
            p = mod(q - uC, box) - box * 0.5 + uC; p.y += 1.6;
            p += vec3(sin(t * 0.9 + seed.y * 40.0), sin(t * 1.3 + seed.x * 30.0) * 0.4, cos(t * 0.8 + seed.z * 50.0)) * 0.55;
            vec3 d = abs(p - uC) / (box * 0.5); size *= 1.0 - smoothstep(0.75, 1.0, max(d.x, d.z));
          } else { // a gust: up and round, then away
            float a = t - origin.w, life = 1.5 + seed.w * 1.1, k = a / life;
            float an = seed.x * 6.283 + a * (2.6 + seed.y * 2.4), r = (0.25 + seed.z * 0.55) * (1.0 + k * 2.4);
            p = origin.xyz + vec3(sin(an) * r, 0.1 + seed.y * 1.4 + k * (0.7 + seed.x * 1.1), cos(an) * r) + vec3(1.0, 0.1, 0.5) * k * k * 2.4;
            size *= smoothstep(0.0, 0.08, k) * (1.0 - smoothstep(0.7, 1.0, k)) * step(k, 1.0) * step(0.0, a);
          }
          size *= smoothstep(1.6, 4.2, distance(p, cameraPosition)); // never a leaf right in front of the lens
          mat3 R = rot(seed.xyz - 0.45, t * (1.4 + seed.w * 2.6) + seed.y * 20.0);
          vec3 n = R * vec3(0.0, 1.0, 0.0); float l = abs(dot(n, uSun)) * 0.75 + 0.25;
          vCol = tint * (uSky * 0.45 + uCol * l);
          gl_Position = projectionMatrix * viewMatrix * vec4(p + R * (position * size), 1.0);
        }`,
      fragmentShader: `varying vec3 vCol; void main(){ gl_FragColor = vec4(vCol, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    g.instanceCount = all; this.leafN = N; this.leafI = 0;
    const mesh = this.leaves = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.userData.noAO = true; this.scene.add(mesh);
  }
  gust(x, y, z, n = 26) {
    const a = this.leafFrom; for (let i = 0; i < n; i++) { const k = (this.leafN + this.leafI) * 4; this.leafI = (this.leafI + 1) % this.burstN; a[k] = x; a[k + 1] = y; a[k + 2] = z; a[k + 3] = this.time + Math.random() * 0.25; }
    this.leafAttr.needsUpdate = true;
  }

  // Sunlight coming through the trees beside the rock.
  buildShafts() {
    const at = [[-7.5, 2, 5.5, 2.6], [-9, 3, 1, 3.4], [-5.5, 1.5, -5.5, 2.2], [5.5, 2, -7.5, 2.8], [9, 2, -12, 4], [-12, 3, -3.5, 3.6], [2, 2, -13, 3]];
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(at.flatMap(([x, y, z, w]) => [STAGE.x + x, heightAt(STAGE.x + x, STAGE.z + z) + y - 2.5, STAGE.z + z, w])), 4)); g.instanceCount = at.length;
    this.shaftMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uSun: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color() }, uTime: { value: 0 }, uK: { value: 0.1 } },
      vertexShader: `attribute vec4 at; uniform vec3 uSun; varying vec2 vP; varying float vS; void main(){
        vec3 c = at.xyz, s = normalize(cross(uSun, cameraPosition - c)); vP = position.xy; vS = at.x * 3.1 + at.z;
        gl_Position = projectionMatrix * viewMatrix * vec4(c + uSun * position.y * 24.0 + s * position.x * at.w * (0.55 + position.y * 0.45), 1.0); }`,
      fragmentShader: `uniform vec3 uCol; uniform float uTime; uniform float uK; varying vec2 vP; varying float vS; void main(){
        float e = 1.0 - vP.x * vP.x; float bands = 0.55 + 0.45 * sin(vP.x * 7.0 + vS + sin(uTime * 0.21 + vS) * 1.4) * sin(vP.x * 3.1 - uTime * 0.13 + vS);
        float a = e * e * bands * smoothstep(0.0, 0.14, vP.y) * (1.0 - smoothstep(0.45, 1.0, vP.y)) * (0.8 + 0.2 * sin(uTime * 0.4 + vS)) * uK;
        gl_FragColor = vec4(uCol * a, 1.0);
        #include <colorspace_fragment>
      }`,
    });
    const mesh = this.shafts = new THREE.Mesh(g, this.shaftMat); mesh.frustumCulled = false; mesh.renderOrder = 50; mesh.userData.noAO = true; this.scene.add(mesh);
  }

  // ---- small effects ---------------------------------------------------------------------------------
  aura(a, dt) {
    const v = this.view.vfx, p = a.holder.position, c = this.tmpC.set(a.def.look?.glow || '#ffd9a0'); a.auraT = (a.auraT || 0) + dt;
    while (a.auraT > 0.03) { a.auraT -= 0.03; const n = Math.random() * TAU, r = 0.35 + Math.random() * 0.45; v.glow.spawn(p.x + Math.sin(n) * r, p.y + Math.random() * 0.4, p.z + Math.cos(n) * r, Math.cos(n) * 0.5, 1.1 + Math.random() * 1.3, -Math.sin(n) * 0.5, c, 0.07 + Math.random() * 0.06, 0.9, -0.4, 0.6, -0.4); }
  }
  dust(a) { const p = a.holder.position; this.onLand?.(a); this.gust(p.x, p.y, p.z, 14); }

  // ---- who is standing there ----------------------------------------------------------------------------
  get lead() { return this.actors[0] || null; }
  spot(slot, count) { // slot 0..count-1 on the rock
    if (count < 2) return { p: this.home.clone(), face: STAGE.face };
    const s = slot === 0 ? -1 : 1, [x, z] = side(s, 1.12), face = STAGE.face + Math.PI / 2 * -s * 0.62;
    return { p: this.home.clone().add(this.tmp.set(x, 0, z)), face };
  }
  // Show one fighter. Resolves when they are on screen; the one before stays until then.
  async show(def, { dir = 1, enter, list = CALM, slot = 0, count = 1, quiet = false } = {}) {
    const token = (this['token' + slot] = (this['token' + slot] || 0) + 1), pool = this.view.pool, key = pool.key(def);
    const now = this.actors[slot];
    if (now && now.fv.poolKey === key && this.mode === 'solo') {
      now.list = list; now.def = def; if (now.count === count) return now;
      // same fighter, new place: walk there
      const { p, face } = this.spot(slot, count), from = now.holder.position.clone().add(this.tmp.set(now.f.x, 0, now.f.z)).sub(p);
      if (count === 1) for (let i = 1; i < this.actors.length; i++) this.drop(i, dir);
      now.count = count; now.fight = count > 1; now.place(p, face); now.fv.first = true; now.enter = ENTER.step(from); now.t = 0; now.spin = now.spinV = 0; this.reframe();
      return now;
    }
    // someone who is still on their way out can simply turn round
    const back = this.leaving.find((a) => a.fv.poolKey === key);
    let fv = null;
    if (!back) { fv = pool.take(def); if (!fv) { await pool.load(def); if (!this.alive || this['token' + slot] !== token) return null; fv = pool.take(def); } if (!fv) throw Error(`${def.name} could not be built.`); }
    if (this['token' + slot] !== token || !this.alive) { if (fv) pool.give(fv); return null; }
    if (this.mode === 'field') this.clear(true);
    this.mode = 'solo';
    if (count === 1) for (let i = 1; i < this.actors.length; i++) this.drop(i, dir);
    if (this.actors[slot]) this.drop(slot, dir);
    const { p, face } = this.spot(slot, count);
    const a = back || new Actor(this, fv, def); if (back) this.leaving.splice(this.leaving.indexOf(back), 1);
    a.count = count; a.def = def; a.gone = false; a.place(p, face); a.spin = a.spinV = 0; a.x = a.z = 0; a.landed = false; a.list = list; a.n = 0; a.fight = count > 1; a.look = null;
    a.wispRate = 2.3; if (!back) { a.wisp = quiet ? 0 : 1; a.age = 0; a.face = face; } a.wispTo = 0; a.t = 0;
    const kind = enter || ENTRANCES[(def.id.length + def.id.charCodeAt(0)) % ENTRANCES.length];
    a.enter = quiet ? null : ENTER[kind](count > 1 ? (slot === 0 ? -1 : 1) : dir); a.play(list[0]);
    this.actors[slot] = a;
    if (!quiet) { this.gust(p.x, p.y, p.z); this.onEnter?.(def); }
    this.reframe();
    return a;
  }
  drop(slot, dir = 1) {
    const a = this.actors[slot]; if (!a) return; this.actors[slot] = null;
    while (this.actors.length && !this.actors[this.actors.length - 1]) this.actors.pop();
    a.x0 = a.f.x; a.z0 = a.f.z; a.enter = ENTER.leave(-dir); a.t = 0; a.wispTo = 1; a.wispRate = 2.4; a.held = false; this.leaving.push(a);
  }
  // Two fighters facing each other on the rock.
  async pair(a, b) { this.zoom = 0; await Promise.all([this.show(a, { slot: 0, count: 2, list: ['guard', 'bounce'] }), this.show(b, { slot: 1, count: 2, list: ['bounce', 'guard'] })]); }
  // Everyone at their starting places in the meadow. spots: [{ def, x, z, face, size }]
  async field(spots) {
    const pool = this.view.pool; await Promise.all(spots.map((s) => pool.load(s.def)));
    if (!this.alive) return;
    // take fighters off the rock and set them down in the meadow (the camera is elsewhere)
    let ready = [];
    if (this.tour) { ready = [...this.actors, ...this.leaving].filter(Boolean); this.leaving = []; } // out of sight: move them over
    else for (let i = this.actors.length - 1; i >= 0; i--) this.drop(i, i ? -1 : 1);
    this.actors = [];
    this.mode = 'field';
    this.actors = spots.map((s, i) => {
      const k = pool.key(s.def), at = ready.findIndex((a) => a.fv.poolKey === k);
      let a = at >= 0 ? ready.splice(at, 1)[0] : null;
      if (!a) { const fv = pool.take(s.def, s.size ?? 1, i); if (!fv) throw Error(`${s.def.name} could not be built.`); a = new Actor(this, fv, s.def); }
      a.place(new THREE.Vector3(s.x, 0, s.z), s.face); a.fv.size = s.size ?? 1; a.fv.first = true; a.face = s.face; a.spin = a.spinV = a.x = a.z = 0; a.enter = null; a.wisp = a.wispTo = 0; a.age = 0; a.list = ['guard', 'stand', 'bounce']; a.n = i % 3; a.play(a.list[a.n]); a.fight = true; a.count = 0; a.look = null;
      return a;
    });
    for (const a of ready) this.free(a);
  }
  free(a) { a.holder.removeFromParent(); a.fv.overlay = null; this.view.pool.give(a.fv); }
  clear(all = false) { for (const a of [...this.actors, ...(all ? this.leaving : [])]) if (a) this.free(a); this.actors = []; if (all) this.leaving = []; }

  // The match starts: give it the fighters who are already standing at their places.
  handOver(defs, sizes) {
    this.active = false; const pool = this.view.pool, out = defs.map(() => null);
    if (this.mode === 'field') defs.forEach((d, i) => { const a = this.actors[i]; if (a && a.fv.poolKey === pool.key(d)) { out[i] = a.fv; a.holder.removeFromParent(); a.fv.overlay = null; a.fv.def = d; a.fv.size = sizes?.[i] ?? 1; a.fv.setWisp(0); this.actors[i] = null; } });
    this.clear(true); this.mode = 'solo'; this.leaves.visible = true;
    TOON.fillColor.value.setRGB(0.1, 0.1, 0.1);
    return out;
  }
  resume(director) { this.active = true; if (director) this.cam.from(director.pos, director.look, director.fov); this.reframe(1.6); }

  // ---- shots ------------------------------------------------------------------------------------------------
  // az is measured from the way the fighter faces; h is a height on the body (1 = top of the head).
  frameShot(name, smooth = 0.8) { const s = typeof name === 'string' ? SHOTS[name] : name; if (!s) return; this.shot = s; this.shotName = typeof name === 'string' ? name : ''; this.zoom = 0; this.tour = null; this.reframe(smooth); }
  reframe(smooth) {
    const s = this.shot; if (!s || this.tour) return;
    const H = this.actors.length > 1 && this.mode === 'solo' ? Math.max(...this.actors.map((a) => a?.height || 1.8)) : this.lead?.height || 1.83, k = Math.max(0.82, H / 1.83);
    const narrow = clamp((1.5 - this.view.size.w / Math.max(1, this.view.size.h)) / 0.9, 0, 1), z = this.zoom;
    this.cam.aim({ tx: STAGE.x, tz: STAGE.z, ty: this.y + H * (s.h + (0.86 - s.h) * Math.max(0, z) * 0.9), az: STAGE.face + s.az, pitch: s.pitch, dist: s.dist * k * (1 + narrow * (s.narrow ?? 0.35)) * (1 - z * 0.62), fov: s.fov, shift: (s.shift || 0) * (1 - narrow), shiftY: (s.shiftY || 0) }, smooth);
  }
  setZoom(z) { this.zoom = clamp(z, -0.35, 1); this.reframe(0.35); }
  // A slow flight over the arena. The player can look round by dragging.
  startTour() { this.tour = { t: 0, yaw: 0, pitch: 0 }; this.cam.smooth = 1.5; }
  tourGoal(dt) {
    const T = this.tour; T.t += dt * 0.045; T.free = Math.max(0, (T.free || 0) - dt);
    if (!T.free) { T.yaw *= Math.exp(-dt * 0.8); T.pitch *= Math.exp(-dt * 0.8); }
    if (!this.path) {
      const P = (l) => new THREE.CatmullRomCurve3(l.map((p) => new THREE.Vector3(...p)), true, 'catmullrom', 0.4);
      this.path = { pos: P([[-9, 2.6, 13], [-19, 5.5, 2], [-14, 9, -17], [6, 6, -21], [21, 5, -12], [22, 8, 9], [8, 4, 19]]), look: P([[1, 1.2, 0], [4, 1.5, -4], [18, 5, -34], [2, 1.2, 2], [-3, 1, 2], [-2, 1.4, -3], [0, 1.2, 0]]) };
    }
    const u = T.t % 1, p = this.path.pos.getPoint(u, this.tmp), l = this.path.look.getPoint(u, this.tmpL || (this.tmpL = new THREE.Vector3())); p.y = Math.max(p.y, heightAt(p.x, p.z) + 1.4);
    const dx = p.x - l.x, dy = p.y - l.y, dz = p.z - l.z, d = Math.hypot(dx, dy, dz);
    this.cam.aim({ tx: l.x, ty: l.y, tz: l.z, dist: d, az: Math.atan2(dx, dz) + T.yaw, pitch: clamp(Math.asin(dy / d) + T.pitch, 0.02, 1.2), fov: 44, shift: 0, shiftY: 0 });
  }

  // ---- per frame --------------------------------------------------------------------------------------------
  update(dt) {
    this.time += dt;
    if (this.tour) this.tourGoal(this.cam.reduced.matches?0:dt);
    this.cam.update(dt);
    const cp = this.cam.pos;
    for (const a of this.actors) if (a) a.update(dt, cp);
    for (let i = this.leaving.length - 1; i >= 0; i--) { const a = this.leaving[i]; a.update(dt, cp); if (a.gone) { this.leaving.splice(i, 1); this.free(a); } }
    this.dress(this.mode === 'field' ? 0.16 : this.fill);
  }
  // Scenery that keeps moving during matches too.
  dress(fill, centre = this.cam.target) {
    const m = this.arena.mood, u = this.leafMat.uniforms, s = this.shaftMat.uniforms;
    u.uTime.value = this.time; u.uC.value.copy(centre); u.uSun.value.copy(m.dir); u.uCol.value.copy(m.sun).multiplyScalar(1.15); u.uSky.value.copy(m.sky);
    s.uTime.value = this.time; s.uSun.value.copy(m.dir); s.uCol.value.copy(m.glow); s.uK.value = 0.115 * clamp(m.rimK * 1.5, 0.3, 1);
    TOON.fillColor.value.copy(m.horizon).multiplyScalar(fill);
  }
  dispose() { this.alive = false; this.clear(true); this.group.removeFromParent(); this.scene.remove(this.leaves, this.shafts); this.leafMat.dispose(); this.shaftMat.dispose(); this.leaves.geometry.dispose(); this.shafts.geometry.dispose(); }
}

export const SHOTS = {
  title: { az: -0.02, pitch: 0.085, dist: 14.5, h: 1.5, fov: 40, shift: 0.17, narrow: 0.1 },
  menu: { az: -0.12, pitch: 0.035, dist: 5.6, h: 0.62, fov: 34, shift: 0.17 },
  play: { az: -0.3, pitch: 0.02, dist: 4.25, h: 0.55, fov: 32, shift: 0.14 },
  online: { az: 0.3, pitch: 0.08, dist: 5.25, h: 0.56, fov: 32, shift: 0.14 },
  local: { az: -0.42, pitch: 0.04, dist: 5.9, h: 0.6, fov: 34, shift: 0.17 },
  roster: { az: 0.04, pitch: 0.035, dist: 3.8, h: 0.74, fov: 31, shift: 0.17 },
  training: { az: 0.42, pitch: 0.01, dist: 5, h: 0.6, fov: 34, shift: 0.17 },
  tournament: { az: 0.14, pitch: -0.02, dist: 5.3, h: 0.7, fov: 36, shift: 0.17 },
  watch: { az: -0.55, pitch: 0.08, dist: 6.6, h: 0.6, fov: 34, shift: 0.16 },
  studio: { az: -0.06, pitch: 0.02, dist: 2.6, h: 0.86, fov: 29, shift: 0.18 },
  settings: { az: 0.36, pitch: 0.11, dist: 9, h: 0.8, fov: 36, shift: 0.16 },
  exit: { az: 0.02, pitch: 0.07, dist: 9.5, h: 1.0, fov: 37, shift: 0.16 },
  inspect: { az: 0.12, pitch: 0.015, dist: 4.6, h: 0.51, fov: 31, shift: 0 },
  select: { az: -0.1, pitch: 0.045, dist: 5.85, h: 0.51, fov: 32, shift: 0, shiftY: 0.085 },
  pair: { az: -0.04, pitch: 0.035, dist: 7.4, h: 0.55, fov: 32, shift: 0, shiftY: 0.03 },
  far: { az: 0.34, pitch: 0.13, dist: 11, h: 0.9, fov: 38, shift: 0.17 },
};
