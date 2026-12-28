// The 3D battle view: renderer and post-processing, the arena, skinned cel-shaded fighters,
// effects and the camera director. It only reads snapshots and events, so it can draw a live
// match, a replay or a match streamed from another player's browser.
//
// Fighters are glTF characters (see character.js). Their files must be loaded before a match
// is attached: call `await view.preload(defs)` first. Anything not loaded by then is built when
// its files arrive.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Valley, heightAt } from './valley.js';
import { preloadSpec, buildCharacterSync } from './character.js';
import { FighterAnimator } from './animator.js';
import { autoSpec } from './autospec.js';
import { loadRoster } from './roster-models.js';
import { VFX } from './vfx.js';
import { Director } from './camera.js';
import { QUALITY } from '../config.js';

export const TEAM_COLORS = ['#e04a3a', '#2f7de1', '#e8b730', '#3fa34d', '#8d5cd6', '#e5832e', '#2bb3a6', '#d9518f'];
const lerpA = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * t; };
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

function blobTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.42)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// One fighter on screen: the character model, its animator and a soft contact shadow.
class FighterView {
  constructor(ch, def, view, i, opts = {}) {
    this.ch = ch; this.def = def; this.i = i; this.view = view;
    this.root = new THREE.Group(); this.root.add(ch.root);
    this.anim = new FighterAnimator(ch, def);
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: view.blobTex, transparent: true, depthWrite: false, opacity: 0.9, polygonOffset: true, polygonOffsetFactor: -4 }));
    this.blob.renderOrder = 2; this.root.add(this.blob);
    this.size = opts.size ?? 1;
    this.prevX = 0; this.prevZ = 0; this.vx = 0; this.vz = 0; this.speed = 0; this.ax = 0; this.az = 0; this.first = true;
    this.yaw = 0; this.opacity = 1;
  }
  hitFlash(k = 1) { this.ch.setFlash('#ffffff', Math.min(1, 0.6 * k)); this.anim.onHit({ heavy: k > 1.2 }); }

  update(f, dt, ctx, camDist, target) {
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
    this.anim.update(f, dt, { speed, rel, accF, accS, target, phaseFight: ctx.phase === 'fight' || ctx.phase === 'countdown' });
    ch.applyFrameUniforms(dt, camDist);
    // contact shadow shrinks and fades with height
    const h = Math.max(0, f.y);
    this.blob.position.set(0, -f.y + 0.02, 0);
    const bs = (0.95 + (this.def.look?.bulk ?? 1) * 0.25) * sc * Math.max(0.35, 1 - h * 0.25);
    this.blob.scale.set(bs, 1, bs); this.blob.material.opacity = 0.85 * Math.max(0.15, 1 - h * 0.3);
    // invisibility and KO fade
    const want = f.inv ? 0.18 : 1;
    this.opacity += (want - this.opacity) * Math.min(1, dt * 6);
    if (Math.abs(this.opacity - (this.lastOp ?? 1)) > 0.01) { ch.setOpacity(this.opacity); this.lastOp = this.opacity; }
  }
  dispose() { this.ch.dispose(); this.blob.geometry.dispose(); this.blob.material.dispose(); }
}

export class BattleView {
  constructor(canvas, qualityKey = 'high') {
    this.canvas = canvas; this.qualityKey = qualityKey; this.q = QUALITY[qualityKey] || QUALITY.high;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false, stencil: false });
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = this.q.shadows > 0; r.shadowMap.type = this.q.softShadows ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 3000);
    this.director = new Director(this.camera);
    this.fighters = []; this.rigs = []; this.clones = new Map();
    this.prev = null; this.cur = null; this.snap = null;
    this.size = { w: 1, h: 1 };
    this.time = 0; this.specs = new Map(); this.blobTex = blobTexture();
    this.stats = { frames: 0, t: 0, fps: 0, ms: 0, gpu: 0, worst: 0, worstAcc: 0 };
    // GPU time per frame, measured with a timer query where the browser offers one
    this.gpuExt = r.getContext().getExtension('EXT_disjoint_timer_query_webgl2'); this.gpuQ = []; this.measureGpu = false;
    this.setupPost();
  }

  setupPost() {
    const r = this.renderer, q = this.q;
    if (this.composer) { this.composer.dispose?.(); this.composer = null; }
    this.ao = null; this.bloom = null;
    // Without AO or bloom there is nothing to post-process: draw straight to the (multisampled)
    // canvas. The composer's HDR target, its resolve and the output pass cost a lot of fill.
    this.usePost = !!(q.ao || q.bloom);
    if (!this.usePost) return;
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q.msaa || 0 });
    const comp = this.composer = new EffectComposer(r, rt);
    this.renderPass = new RenderPass(this.scene, this.camera); comp.addPass(this.renderPass);
    this.ao = null;
    if (q.ao) {
      this.ao = new GTAOPass(this.scene, this.camera, 4, 4);
      this.ao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.5, thickness: 1.2, scale: 1.0, samples: 8, distanceFallOff: 1, screenSpaceRadius: false });
      this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 8 });
      this.ao.blendIntensity = 0.85;
      // AO at half resolution, and without grass, sky, water or effects: those would cost a
      // second full scene render for little visible gain (grass also sways in its own shader)
      const ao = this.ao, setSize = ao.setSize.bind(ao);
      ao.setSize = (w, h) => setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
      ao.overrideVisibility = function () {
        const cache = this._visibilityCache;
        this.scene.traverse((o) => {
          cache.set(o, o.visible);
          if (o.isPoints || o.isLine || o.isSprite || o.userData.noAO || (o.material && !Array.isArray(o.material) && o.material.transparent)) o.visible = false;
        });
      };
      comp.addPass(this.ao);
    }
    this.bloom = null;
    if (q.bloom) {
      // drop NaN/inf pixels before bloom: a single one would otherwise smear across the frame
      comp.addPass(new ShaderPass({
        uniforms: { tDiffuse: { value: null } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0); gl_FragColor = min(c, vec4(40.0)); }',
      }));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.16, 0.35, 0.95); comp.addPass(this.bloom);
    }
    comp.addPass(new OutputPass());
  }

  // ---- loading -------------------------------------------------------------------------------
  // The model spec for a fighter: its own character folder if it has one, else built from look.
  async specFor(def) {
    if (this.specs.has(def.id)) return this.specs.get(def.id);
    const roster = await loadRoster();
    const own = roster[def.id]?.model;
    const spec = own ? { ...own, scale: own.scale ?? def.look?.height ?? 1, bulk: own.bulk ?? def.look?.bulk ?? 1 } : autoSpec(def);
    this.specs.set(def.id, spec);
    return spec;
  }
  async preload(defs, onProgress) {
    const uniq = [...new Map(defs.map((d) => [d.id, d])).values()];
    let done = 0;
    await Promise.all(uniq.map(async (d) => {
      const spec = await this.specFor(d);
      await preloadSpec(spec);
      onProgress?.(++done / uniq.length);
    }));
  }

  // ---- match binding --------------------------------------------------------------------------
  // info: { defs: [fighter defs], teams: [team per fighter], sizes: [handicap size], arena }
  attach(info) {
    this.detach();
    this.info = info;
    this.arena = new Valley(this.scene, info.arena, this.q, this.renderer);
    this.env = this.arena.makeEnvironment(this.renderer);
    this.scene.environment = this.env; this.scene.environmentIntensity = 0.5;
    this.vfx = new VFX(this.scene, this.q);
    this.teamColors = info.teams.map((t) => TEAM_COLORS[t % TEAM_COLORS.length]);
    this.heights = info.defs.map((d, i) => (d.look?.height ?? 1) * (info.sizes?.[i] ?? 1));
    this.fighters = info.defs.map(() => null);
    this.rigs = new Proxy([], { get: (t, k) => (/^\d+$/.test(k) ? this.fighters[k] || { hitFlash() {} } : this.fighters[k]) });
    info.defs.forEach((d, i) => this.buildFighter(d, i));
    this.glowCols = info.defs.map((d) => new THREE.Color(d.look?.glow || '#fff'));
    this.trCols = info.defs.map((d) => new THREE.Color(d.transform?.color || d.look?.glow || '#fff'));
    this.prev = this.cur = null;
    const covers = info.arena.covers || [];
    this.ctx = {
      snap: null, rigs: this.rigs, arena: this.arena, phase: 'intro',
      color: (s) => this.teamColors[s] || '#fff',
      glowOf: (s) => info.defs[s]?.look?.glow || '#fff',
      glowColor: (i) => this.glowCols[i] || this.glowCols[0],
      transformColor: (i) => this.trCols[i] || this.glowCols[0],
      heightOf: (i) => this.heights[i] ?? 1,
      coverIndex: (uid) => parseInt(String(uid).slice(1), 10),
      isRoundEndingKo: (e) => this.isRoundEndingKo(e),
      ghost: () => {},
      groundAt: (x, z) => heightAt(x, z, info.arena.radius || 19),
      // is a point inside a standing cover object (camera collision)?
      covers: (x, y, z, pad) => {
        const cv = this.cur?.cv; if (!cv) return false;
        for (let k = 0; k < covers.length; k++) {
          const s = cv[k]; if (!s) continue;
          const c = covers[k], hx = c.w / 2 + pad + (c.kind === 'tree' ? 1.2 : 0.2), hz = c.d / 2 + pad + (c.kind === 'tree' ? 1.2 : 0.2);
          if (Math.abs(x - s[0]) < hx && Math.abs(z - s[1]) < hz && y < c.h + (c.kind === 'tree' ? 0 : 0.4)) return true;
        }
        return false;
      },
    };
  }

  buildFighter(def, i) {
    const make = (sp) => {
      if (!this.info || this.info.defs[i] !== def || this.fighters[i]) return true; // match changed, or already built
      const ch = buildCharacterSync(sp);
      if (!ch) return false;
      const fv = new FighterView(ch, def, this, i, { size: this.info.sizes?.[i] ?? 1 });
      this.scene.add(fv.root);
      this.fighters[i] = fv;
      return true;
    };
    const spec = this.specs.get(def.id);
    if (spec && make(spec)) return;
    // not loaded yet: load, then add
    this.specFor(def).then(async (sp) => { await preloadSpec(sp); make(sp); }).catch((e) => console.warn('fighter model failed', def.id, e));
  }

  detach() {
    if (!this.arena) return;
    for (const f of this.fighters) if (f) f.dispose();
    for (const c of this.clones.values()) c.dispose();
    this.arena.dispose();
    // shared geometry and textures stay cached for the next match; dispose the per-match rest
    this.scene.traverse((o) => {
      if (o.isSkinnedMesh) return;
      if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
    });
    this.env?.dispose();
    this.scene = new THREE.Scene();
    this.fighters = []; this.rigs = []; this.clones = new Map(); this.arena = null; this.vfx = null;
    this.director = new Director(this.camera); this.director.setAspect(this.size.w / this.size.h);
    this.renderPass.scene = this.scene; if (this.ao) this.ao.scene = this.scene;
  }

  isRoundEndingKo(e) {
    const s = this.cur; if (!s) return false;
    const teams = this.info.teams;
    const standing = new Set();
    s.f.forEach((f, i) => { if (f.st !== 'ko' && i !== e.side) standing.add(teams[i]); });
    return standing.size <= 1;
  }

  // ---- input from the simulation -------------------------------------------------------------
  // Push the newest snapshot (call once per sim step); events are the ones that step produced.
  push(snap, events) {
    this.prev = this.cur || snap; this.cur = snap;
    this.ctx.snap = snap; this.ctx.phase = snap.mp || snap.phase;
    for (const e of events) {
      this.vfx.onEvent(e, this.ctx);
      this.director.onEvent(e, this.ctx);
      if (e.type === 'hit') this.onHitEvent(e);
      if (e.type === 'explosion' || (e.type === 'land' && e.hard)) this.arena.crater?.(e.x, e.z, e.type === 'explosion' ? Math.min(3.2, 0.6 + (e.radius || 2) * 0.45) : 0.9);
      if (e.type === 'jump' || e.type === 'dash' || (e.type === 'land' && e.soft)) this.vfx.smokePuff?.(e.x, e.z, e.type === 'dash' ? 5 : 3);
    }
  }
  onHitEvent(e) {
    // a short freeze on impact so blows land with weight
    const involved = this.director.follow < 0 || e.side === this.director.follow || e.tgt === this.director.follow;
    if (involved) this.director.hitStop?.(e.ult ? 0.11 : e.heavy || e.crit ? 0.085 : 0.045);
  }

  interp(alpha) {
    const a = this.prev, b = this.cur;
    if (!a || !b) return b;
    if (a === b || a.f.length !== b.f.length) return b;
    const f = b.f.map((fb, i) => {
      const fa = a.f[i];
      const jump = Math.abs(fb.x - fa.x) + Math.abs(fb.z - fa.z) > 2.5; // teleports: no smear
      if (jump) return fb;
      return { ...fb, x: fa.x + (fb.x - fa.x) * alpha, y: fa.y + (fb.y - fa.y) * alpha, z: fa.z + (fb.z - fa.z) * alpha, face: lerpA(fa.face, fb.face, alpha), stride: fa.stride + (fb.stride - fa.stride) * alpha, at: fb.mv === fa.mv && fb.st === fa.st ? fa.at + (fb.at - fa.at) * alpha : fb.at };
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
    const t0 = performance.now();
    if (!this.cur) { this.render(); return; }
    const snap = this.interp(alpha);
    this.snap = snap;
    const camDist = this.camera.position.distanceTo(this.director.look);
    snap.f.forEach((f, i) => {
      const fv = this.fighters[i]; if (!fv) return;
      const t = f.tg >= 0 ? snap.f[f.tg] : null;
      const target = t ? this.tmpT || (this.tmpT = new THREE.Vector3()) : null;
      if (t) target.set(t.x, t.y + 1.5 * (this.heights[f.tg] ?? 1) * (t.sc || 1), t.z);
      fv.update(f, dt, this.ctx, Math.max(2, this.camera.position.distanceTo(fv.root.position)), target);
    });
    this.syncClones(snap, dt);
    this.director.update(dt, snap, this.ctx);
    this.arena.update(dt, snap, this.camera.position);
    this.vfx.update(dt, snap, this.ctx, this.camera, this.pixelH || this.size.h);
    // keep the sun's shadow box on the action
    const sun = this.arena.sun;
    if (sun) { const L = this.director.look; sun.target.position.set(L.x, 0, L.z); sun.position.copy(sun.target.position).addScaledVector(this.arena.sunDir, 60); }
    this.render();
    // measured frame cost (CPU side) and frame rate, for the settings screen and the status file
    const st = this.stats; st.frames++; st.t += dt; st.ms = st.ms * 0.95 + (performance.now() - t0) * 0.05;
    st.worstAcc = Math.max(st.worstAcc, dt * 1000);
    if (st.t >= 1) { st.fps = st.frames / st.t; st.worst = st.worstAcc; st.worstAcc = 0; st.frames = 0; st.t = 0; }
  }

  syncClones(snap, dt) {
    const seen = new Set();
    for (const c of snap.cl || []) {
      seen.add(c.id);
      let fv = this.clones.get(c.id);
      if (!fv) {
        const def = this.info.defs[c.o], spec = this.specs.get(def.id);
        const ch = spec && buildCharacterSync(spec);
        if (!ch) continue;
        fv = new FighterView(ch, def, this, c.o, { size: this.info.sizes?.[c.o] ?? 1 });
        ch.setOpacity(0.55); fv.lastOp = 0.55; fv.opacity = 0.55;
        this.scene.add(fv.root); this.clones.set(c.id, fv);
      }
      fv.update({ x: c.x, y: 0, z: c.z, face: c.face, st: 'move', stride: c.stride, sc: 1, inv: false, tg: -1 }, dt, this.ctx, 8, null);
      fv.ch.setOpacity(0.45 + Math.sin(this.time * 10 + c.x) * 0.1);
    }
    for (const [id, fv] of this.clones) if (!seen.has(id)) { this.scene.remove(fv.root); fv.dispose(); this.clones.delete(id); }
  }

  render() {
    const ext = this.measureGpu && this.gpuExt, gl = this.renderer.getContext();
    let q = null;
    if (ext && this.gpuQ.length < 5) { q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); }
    if (this.usePost) this.composer.render();
    else { this.renderer.setRenderTarget(null); this.renderer.render(this.scene, this.camera); }
    if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); this.gpuQ.push(q); }
    while (ext && this.gpuQ.length && gl.getQueryParameter(this.gpuQ[0], gl.QUERY_RESULT_AVAILABLE)) {
      const done = this.gpuQ.shift();
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(done, gl.QUERY_RESULT) / 1e6; this.stats.gpu = this.stats.gpu ? this.stats.gpu * 0.9 + ms * 0.1 : ms; }
      gl.deleteQuery(done);
    }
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
    this.renderer.shadowMap.type = this.q.softShadows ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.setupPost();
    this.resize(this.size.w, this.size.h);
  }

  dispose() { this.detach(); this.renderer.dispose(); }
}
