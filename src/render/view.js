// The 3D battle view: renderer + post-processing, arena, fighter rigs, effects and the camera
// director. It only reads snapshots and events, so it can draw a live match, a replay or a
// match streamed from another player's browser.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Arena } from './arena.js';
import { FighterRig } from './rig.js';
import { VFX } from './vfx.js';
import { Director } from './camera.js';
import { QUALITY } from '../config.js';

export const TEAM_COLORS = ['#ff3b5c', '#2ea8ff', '#ffd23f', '#7cff9b', '#c58bff', '#ff9a3c', '#3fffe0', '#ff6bd5'];
const lerpA = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * t; };

function neonEnvironment(renderer) {
  const s = new THREE.Scene();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vP; void main(){ float h = vP.y; vec3 c = mix(vec3(0.12,0.05,0.2), vec3(0.02,0.02,0.06), smoothstep(-0.2,0.6,h)); c += vec3(0.35,0.1,0.3) * pow(max(0.0,1.0-abs(h)*3.0),3.0); gl_FragColor = vec4(c,1.0); }',
  }));
  s.add(sky);
  const panel = (color, x, y, z, w, h, k = 6) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  panel('#ff2fd0', -7, 1.5, -5, 4, 1.2); panel('#22e4ff', 7, 1.2, 4, 4, 1); panel('#8a5cff', 2, 2, -8, 5, 1); panel('#ff8a3c', -5, 0.8, 7, 3, 0.8); panel('#c8d4ff', 0, 9, 0, 6, 6, 1.2);
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(s, 0.03).texture;
  pm.dispose();
  return env;
}

export class BattleView {
  constructor(canvas, qualityKey = 'high') {
    this.canvas = canvas; this.qualityKey = qualityKey; this.q = QUALITY[qualityKey] || QUALITY.high;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !this.q.bloom, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = this.q.shadows > 0; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 1200);
    this.scene.environment = neonEnvironment(r);
    this.scene.environmentIntensity = 0.55;
    this.director = new Director(this.camera);
    this.rigs = []; this.ghosts = []; this.clones = new Map();
    this.prev = null; this.cur = null; this.snap = null;
    this.size = { w: 1, h: 1 };
    this.time = 0;
    this.setupPost();
  }

  setupPost() {
    const r = this.renderer;
    if (!this.q.bloom) { this.composer = null; return; }
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(r, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.85, 0.55, 0.82);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  // ---- match binding --------------------------------------------------------------------------
  // info: { defs: [fighter defs], teams: [team per fighter], sizes: [handicap size], arena }
  attach(info) {
    this.detach();
    this.info = info;
    this.arena = new Arena(this.scene, info.arena, this.q);
    this.vfx = new VFX(this.scene, this.q);
    this.teamColors = info.teams.map((t) => TEAM_COLORS[t % TEAM_COLORS.length]);
    this.rigs = info.defs.map((d, i) => {
      const rig = new FighterRig(d);
      rig.u *= info.sizes?.[i] ?? 1;
      rig.setMarker(this.teamColors[i], 0.8);
      this.scene.add(rig.root);
      return rig;
    });
    this.ghosts = info.defs.map((d, i) => {
      const list = [];
      for (let k = 0; k < this.q.ghosts * 2; k++) {
        const g = new FighterRig(d, { ghost: d.look?.glow || '#fff', opacity: 0.35 });
        g.u = this.rigs[i].u; g.root.visible = false; g.life = 0; this.scene.add(g.root); list.push(g);
      }
      return { list, i: 0, t: 0 };
    });
    this.glowCols = info.defs.map((d) => new THREE.Color(d.look?.glow || '#fff'));
    this.trCols = info.defs.map((d) => new THREE.Color(d.transform?.color || d.look?.glow || '#fff'));
    this.heights = info.defs.map((d, i) => (d.look?.height ?? 1) * (info.sizes?.[i] ?? 1));
    this.prev = this.cur = null;
    this.ctx = {
      snap: null, rigs: this.rigs, arena: this.arena, phase: 'intro',
      color: (s) => this.teamColors[s] || '#fff',
      glowOf: (s) => info.defs[s]?.look?.glow || '#fff',
      glowColor: (i) => this.glowCols[i] || this.glowCols[0],
      transformColor: (i) => this.trCols[i] || this.glowCols[0],
      heightOf: (i) => this.heights[i] ?? 1,
      coverIndex: (uid) => parseInt(String(uid).slice(1), 10),
      isRoundEndingKo: (e) => this.isRoundEndingKo(e),
      ghost: (side, color) => this.spawnGhost(side, color),
    };
  }

  detach() {
    if (!this.arena) return;
    // rebuild the scene from scratch: simplest reliable cleanup between matches
    // textures too: cached ones are uploaded again the next time a material uses them
    const env = this.scene.environment, texs = new Set();
    const grab = (v) => { if (v && v.isTexture && v !== env && !v.isRenderTargetTexture) texs.add(v); };
    this.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (!o.material) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        for (const v of Object.values(m)) grab(v);
        if (m.uniforms) for (const u of Object.values(m.uniforms)) grab(u?.value);
        m.dispose();
      }
    });
    if (this.scene.background) grab(this.scene.background);
    for (const t of texs) t.dispose();
    this.scene = new THREE.Scene(); this.scene.environment = env; this.scene.environmentIntensity = 0.55;
    this.rigs = []; this.ghosts = []; this.clones = new Map(); this.arena = null; this.vfx = null;
    this.director = new Director(this.camera); this.director.setAspect(this.size.w / this.size.h);
    if (this.composer) this.composer.passes[0].scene = this.scene;
  }

  isRoundEndingKo(e) {
    const s = this.cur; if (!s) return false;
    const teams = this.info.teams;
    const standing = new Set();
    s.f.forEach((f, i) => { if (f.st !== 'ko' && i !== e.side) standing.add(teams[i]); });
    return standing.size <= 1;
  }

  spawnGhost(side, color) {
    const G = this.ghosts[side], rig = this.rigs[side];
    if (!G || !G.list.length || !rig) return;
    const g = G.list[G.i]; G.i = (G.i + 1) % G.list.length;
    g.copyPoseFrom(rig); g.root.visible = true; g.life = 0.35;
    const m = g.mats[0]; m.color.set(color || this.info.defs[side].look?.glow || '#fff').multiplyScalar(1.6); m.opacity = 0.4;
  }

  // ---- input from the simulation -------------------------------------------------------------
  // Push the newest snapshot (call once per sim step); events are the ones that step produced.
  push(snap, events) {
    this.prev = this.cur || snap; this.cur = snap;
    this.ctx.snap = snap; this.ctx.phase = snap.mp || snap.phase;
    for (const e of events) {
      this.vfx.onEvent(e, this.ctx);
      this.director.onEvent(e, this.ctx);
      if (e.type === 'cloneSpawn') { /* created lazily from the snapshot */ }
    }
  }

  interp(alpha) {
    const a = this.prev, b = this.cur;
    if (!a || !b) return b;
    if (a === b || a.f.length !== b.f.length) return b;
    const f = b.f.map((fb, i) => {
      const fa = a.f[i];
      const jump = Math.abs(fb.x - fa.x) + Math.abs(fb.z - fa.z) > 2.5; // teleports: no smear
      if (jump) return fb;
      return { ...fb, x: fa.x + (fb.x - fa.x) * alpha, y: fa.y + (fb.y - fa.y) * alpha, z: fa.z + (fb.z - fa.z) * alpha, face: lerpA(fa.face, fb.face, alpha), stride: fa.stride + (fb.stride - fa.stride) * alpha };
    });
    return { ...b, f };
  }

  resize(w, h, pixelRatio) {
    this.size = { w, h };
    const pr = pixelRatio ?? Math.min(window.devicePixelRatio || 1, this.q.pixelRatio);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    if (this.composer) { this.composer.setPixelRatio(pr); this.composer.setSize(w, h); }
    this.director.setAspect(w / h);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.pixelH = h * pr;
  }

  // ---- per frame ------------------------------------------------------------------------------
  frame(dt, alpha = 1) {
    this.time += dt;
    if (!this.cur) { this.render(); return; }
    const snap = this.interp(alpha);
    this.snap = snap;
    // fighters
    snap.f.forEach((f, i) => {
      const rig = this.rigs[i]; if (!rig) return;
      const p = this.prev?.f[i], c = this.cur.f[i];
      let speed = 0, lat = 0;
      if (p && c) {
        const vx = (c.x - p.x) * 60, vz = (c.z - p.z) * 60;
        speed = Math.hypot(vx, vz); if (speed > 30) speed = 0;
        lat = speed > 0.5 ? (vx * Math.cos(f.face) - vz * Math.sin(f.face)) / speed : 0;
      }
      rig.speedS = (rig.speedS ?? 0) + (speed - (rig.speedS ?? 0)) * Math.min(1, dt * 12);
      rig.update(f, dt, rig.speedS, lat);
      rig.root.visible = true;
      if (rig.marker) rig.marker.visible = f.st !== 'ko';
      // speed after-images
      const G = this.ghosts[i];
      if (G && (f.spd || f.st === 'dodge') && rig.speedS > 4) { G.t -= dt; if (G.t <= 0) { G.t = 0.06; this.spawnGhost(i); } }
    });
    for (const G of this.ghosts) for (const g of G.list) {
      if (!g.root.visible) continue;
      g.life -= dt; if (g.life <= 0) { g.root.visible = false; continue; }
      g.mats[0].opacity = Math.max(0, g.life / 0.35) * 0.4;
    }
    this.syncClones(snap, dt);
    this.director.update(dt, snap, this.ctx);
    if (this.arena.calm !== this.director.playerCam) this.arena.setCalm(this.director.playerCam);
    this.arena.update(dt, snap, this.camera.position);
    this.vfx.update(dt, snap, this.ctx, this.camera, this.pixelH || this.size.h);
    this.render();
  }

  syncClones(snap, dt) {
    const seen = new Set();
    for (const c of snap.cl) {
      seen.add(c.id);
      let rig = this.clones.get(c.id);
      if (!rig) {
        const def = this.info.defs[c.o];
        rig = new FighterRig(def, { ghost: def.look?.glow || '#fff', opacity: 0.5 });
        rig.u = this.rigs[c.o]?.u ?? 1;
        this.scene.add(rig.root); this.clones.set(c.id, rig);
      }
      rig.update({ x: c.x, y: 0, z: c.z, face: c.face, st: 'move', stride: c.stride, sc: 1 }, dt, 5.5, 0);
      rig.mats[0].opacity = 0.35 + Math.sin(this.time * 14 + c.x) * 0.12;
    }
    for (const [id, rig] of this.clones) if (!seen.has(id)) { this.scene.remove(rig.root); rig.dispose(); this.clones.delete(id); }
  }

  render() {
    if (this.composer) {
      if (this.bloom) { this.bloom.strength = this.director.playerCam ? 0.5 : 0.85; }
      this.composer.render();
    } else this.renderer.render(this.scene, this.camera);
  }

  // Project a world point to canvas pixels (CSS size). Returns null when behind the camera.
  project(x, y, z, out = {}) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    if (v.z > 1) return null;
    out.x = (v.x * 0.5 + 0.5) * this.size.w; out.y = (-v.y * 0.5 + 0.5) * this.size.h;
    return out;
  }

  setQuality(key) {
    // Quality changes rebuild the renderer-level settings; the caller re-attaches the match.
    this.qualityKey = key; this.q = QUALITY[key] || QUALITY.high;
    this.renderer.shadowMap.enabled = this.q.shadows > 0;
    this.setupPost();
    this.resize(this.size.w, this.size.h);
  }

  dispose() { this.detach(); this.renderer.dispose(); }
}
