import {FrameBudget, preset} from './performance.js';
import {dress} from './wardrobe.js';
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
import { preloadSpec, preloadStandard } from './character.js';
import { autoSpec } from './autospec.js';
import { loadRoster } from './roster-models.js';
import { slots as modelSlots, issues as modelIssues } from '../models/files.js';
import { FighterView, makeModel } from './fighter-view.js';
import { FighterPool } from './fighter-pool.js';
import { Stage, ROUTINES } from './stage.js';
import { ARENAS } from '../data/arenas.js';
import { dressSpec } from '../data/costumes.js';
import { VFX } from './vfx.js';
import { Director } from './camera.js';
import { QUALITY } from '../config.js';

export const TEAM_COLORS = ['#cf6f47', '#5d9088', '#c9a45c', '#83964f', '#9c7f9a', '#b98a4a', '#6d92a8', '#a8635c'];
const lerpA = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * t; };

function blobTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.42)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class BattleView {
  constructor(canvas, qualityKey = 'high') {
    this.canvas = canvas; this.qualityKey = qualityKey; this.q = QUALITY[preset(qualityKey, navigator)] || QUALITY.high; this.auto = new FrameBudget();
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.q.pixelRatio >= 1, powerPreference: 'high-performance', preserveDrawingBuffer: false, stencil: false });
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
    this.pool = new FighterPool(this, this.q.pixelRatio < 1 ? 3 : 9); this.projected = new THREE.Vector3(); this.shift = 0; this.shiftY = 0;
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
  specKey(def) { return def.id + JSON.stringify([def.look, def.personality, def.model, def.costume]); }
  async specFor(def) {
    const key = this.specKey(def);
    if (this.specs.has(key)) return this.specs.get(key);
    const roster = await loadRoster();
    const own = roster[def.id]?.model;
    const spec = dressSpec(own ? { ...own, scale: own.scale ?? def.look?.height ?? 1, bulk: own.bulk ?? def.look?.bulk ?? 1 } : autoSpec(def), def.costume);
    this.specs.set(key, spec);
    return spec;
  }
  async preload(defs, onProgress) {
    const uniq = [...new Map(defs.map((d) => [d.id, d])).values()];
    let done = 0;
    await Promise.all(uniq.map(async (d) => {
      if (modelIssues.has(d.id)) throw Error('Open Fighter Studio to repair the model for ' + d.name);
      if (modelSlots.has(d.id)) { await this.pool.load(d); onProgress?.(++done / uniq.length); return; }
      const spec = await this.specFor(d);
      await preloadSpec(spec);
      onProgress?.(++done / uniq.length);
    }));
  }

  // ---- match binding --------------------------------------------------------------------------
  // info: { defs: [fighter defs], teams: [team per fighter], sizes: [handicap size], arena }
  // The place itself: built once and kept for the title, the menus, selection and every match.
  ensureWorld(arena = ARENAS[0]) {
    if (this.arena && this.arena.def.id === arena.id) return;
    this.dropWorld();
    this.arena = new Valley(this.scene, arena, this.q, this.renderer);
    this.trimGrass();
    this.env = this.arena.makeEnvironment(this.renderer);
    this.scene.environment = this.env;
    this.vfx = new VFX(this.scene, this.q);
    this.stage = new Stage(this);
    this.camera.near = 0.1; this.camera.updateProjectionMatrix();
  }
  dropWorld() {
    if (!this.arena) return;
    this.detach(); this.stage.dispose(); this.pool.clear();
    this.arena.dispose();
    // shared character geometry and textures stay cached; dispose the rest
    this.scene.traverse((o) => { if (!o.isSkinnedMesh && o.geometry && !o.geometry.userData?.shared) o.geometry.dispose(); });
    this.env?.dispose();
    this.scene = new THREE.Scene(); this.arena = this.vfx = this.stage = null;
    if (this.renderPass) this.renderPass.scene = this.scene; if (this.ao) this.ao.scene = this.scene;
  }

  attach(info) {
    this.detach();
    this.ensureWorld(); this.arena.landscape(info.arena.id);
    this.info = info;
    // the director picks up from wherever the menu camera is, so there is no cut
    this.director = new Director(this.camera); this.director.setAspect(this.size.w / this.size.h);
    const from = this.stage.handOver(info.defs, info.sizes);
    if (from) this.director.takeOver(this.stage.cam);
    this.waiting = from || [];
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
      fighterId: i => info.defs[i]?.id, snap: null, rigs: this.rigs, arena: this.arena, phase: 'intro',
      color: (s) => this.teamColors[s] || '#fff',
      glowOf: (s) => info.defs[s]?.look?.glow || '#fff',
      glowColor: (i) => this.glowCols[i] || this.glowCols[0],
      transformColor: (i) => this.trCols[i] || this.glowCols[0],
      heightOf: (i) => this.heights[i] ?? 1,
      coverIndex: (uid) => parseInt(String(uid).slice(1), 10),
      isRoundEndingKo: (e) => this.isRoundEndingKo(e),
      ghost: () => {},
      groundAt: (x, z) => info.arena.id!=='valley'?0:heightAt(x, z, info.arena.radius || 19),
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
    if (modelIssues.has(def.id)) throw Error('Could not load the assigned model for ' + def.name);
    const make = (sp) => {
      if (!this.info || this.info.defs[i] !== def || this.fighters[i]) return true; // match changed, or already built
      const size = this.info.sizes?.[i] ?? 1;
      let fv = this.waiting?.[i] || null;
      if (fv) { this.waiting[i] = null; fv.i = i; fv.size = size; fv.first = true; } else fv = this.pool.take(def, size, i);
      if (!fv) return false;
      this.scene.add(fv.root);
      dress(fv,this.info.looks?.[i]);
      this.fighters[i] = fv;
      return true;
    };
    if (modelSlots.has(def.id)) {
      if (!make(null)) this.pool.load(def).then(() => make(null)).catch((e) => console.warn('imported model failed', def.id, e));
      return;
    }
    const spec = this.specs.get(this.specKey(def));
    if (spec && make(spec)) return;
    // not loaded yet: load, then add
    this.specFor(def).then(async (sp) => { await preloadSpec(sp); make(sp); }).catch((e) => console.warn('fighter model failed', def.id, e));
  }

  // End a match but keep the valley: fighters go back to the pool, effects and scars are cleared.
  detach() {
    if (!this.info) return;
    for (const f of this.fighters) if (f) this.pool.give(f);
    for (const c of this.clones.values()) { c.root.removeFromParent(); c.dispose(); }
    this.vfx.clear(); this.arena.endWeather(); this.arena.landscape(); this.arena.reset();
    this.stage.resume(this.director);
    this.fighters = []; this.rigs = []; this.clones = new Map();
    this.cur = this.prev = this.snap = this.info = this.ctx = null;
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
    this.vfx.setDetail(snap.f.length,this.auto.scale);
    const replay = snap.cine?.kind === 'replay';
    const wasReplay = this.cur?.cine?.kind === 'replay';
    if (replay !== wasReplay) this.vfx.clear();
    this.prev = replay !== wasReplay ? snap : this.cur || snap;
    if (replay && snap.cine.offset >= 0 && (!wasReplay || this.prev.cine.offset < 0)) {
      const f = snap.f[snap.cine.side];
      this.vfx.ring(f.x, .08, f.z, { r:5, color:'#ffd795', life:.55 });
      this.vfx.flash(f.x, f.y+1, f.z, { size:5, color:'#fff4dd', life:.24 });
      this.director.addTrauma(.7);
    }
    this.cur = snap;
    this.ctx.snap = snap; this.ctx.phase = snap.mp || snap.phase;
    for (const e of events) {
      this.vfx.onEvent(e, this.ctx);
      this.director.onEvent(e, this.ctx);
      if (e.type === 'hit') this.onHitEvent(e);
      if (e.type === 'jump' || e.type === 'dash' || (e.type === 'land' && e.soft)) this.vfx.smokePuff?.(e.x, e.z, e.type === 'dash' ? 5 : 3);
    }
  }
  onHitEvent(e) {
    // a short freeze on impact so blows land with weight
    const involved = this.director.follow < 0 || e.side === this.director.follow || e.tgt === this.director.follow;
    if (involved) this.director.hitStop?.(e.ult ? 0.11 : e.heavy || e.crit ? 0.074 : 0.028);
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
    if(this.stage?.active)this.stage.reframe();
    const ceiling=this.qualityKey==='auto'?Math.sqrt(1280*720/Math.max(1,w*h)):Infinity;
    const pr = pixelRatio ?? Math.min(window.devicePixelRatio || 1, this.q.pixelRatio, ceiling) * this.auto.scale;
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
    if (!this.cur) {
      if (this.arena) {
        this.stage.update(dt);
        this.arena.update(dt, null, this.camera.position);
        this.vfx.update(dt, null, null, this.camera, this.pixelH || this.size.h);
        this.aimSun(this.stage.cam.target);
      }
      this.applyShift(dt, this.stage?.cam.shift || 0, this.stage?.cam.shiftY || 0);
      this.render(); this.tally(dt, t0);
      return;
    }
    this.applyShift(dt, 0, 0);
    const snap = this.interp(alpha);
    this.snap = snap;
    const cue = snap.cine;
    const visualDt = dt * (cue?.speed ?? cue?.rate ?? 1);
    const sceneFrame = cue?.kind === 'replay' ? { ...snap, t:cue.start+cue.offset } : snap;
    // Interpolate decorative motion between guest updates, never across cuts.
    let skyTime=sceneFrame.t;
    if(!cue && this.prev && !snap.playback?.paused && snap.t>this.prev.t && snap.t-this.prev.t<.25)
      skyTime=this.prev.t+(snap.t-this.prev.t)*Math.max(0,Math.min(1,alpha));
    snap.f.forEach((f, i) => {
      const fv = this.fighters[i]; if (!fv) return;
      // the opening: whoever the camera is on shows off a little (picture only, not the match)
      if (snap.mp === 'intro') f = this.showOff(f, i, dt);
      const t = f.tg >= 0 ? snap.f[f.tg] : null;
      const target = t ? this.tmpT || (this.tmpT = new THREE.Vector3()) : null;
      if (t) target.set(t.x, t.y + 1.5 * (this.heights[f.tg] ?? 1) * (t.sc || 1), t.z);
      // Resolve the pose once after a seek, even if the replay is paused.
      if(this.poseCut)fv.first=true;
      fv.update(f, this.poseCut||(!visualDt&&fv.first) ? .16 : visualDt, this.ctx, Math.max(2, this.camera.position.distanceTo(fv.root.position)), target);
    });
    this.poseCut=false;
    this.syncClones(snap, visualDt);
    this.director.update(dt, snap, this.ctx);
    this.arena.update(visualDt, sceneFrame, this.camera.position, this.auto.scale,skyTime);
    this.vfx.update(visualDt, sceneFrame, this.ctx, this.camera, this.pixelH || this.size.h);
    // keep the sun's shadow box on the action
    this.aimSun(this.director.look);
    this.stage.time += dt; this.stage.dress(0.16, this.director.look);
    this.render(); this.tally(dt, t0);
  }
  // Keep the shadow box on the action, moved in whole shadow texels so edges do not shimmer.
  aimSun(L) {
    const sun = this.arena.sun, S = this.sunV || (this.sunV = { p: new THREE.Vector3(), q: new THREE.Quaternion(), i: new THREE.Quaternion(), m: new THREE.Matrix4(), o: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) });
    S.m.lookAt(this.arena.sunDir, S.o, S.up); S.q.setFromRotationMatrix(S.m); S.i.copy(S.q).invert();
    const texel = sun.castShadow ? 68 / sun.shadow.mapSize.x : 0.05;
    S.p.set(L.x, 0, L.z).applyQuaternion(S.i); S.p.x = Math.round(S.p.x / texel) * texel; S.p.y = Math.round(S.p.y / texel) * texel; S.p.applyQuaternion(S.q);
    sun.target.position.copy(S.p); sun.position.copy(S.p).addScaledVector(this.arena.sunDir, 60);
  }
  // Slide the picture sideways so a fighter can stand beside the menu instead of under it.
  applyShift(dt, x, y) {
    if (this.cur) { const k = Math.min(1, dt * 2.2); this.shift += (0 - this.shift) * k; this.shiftY += (0 - this.shiftY) * k; if (Math.abs(this.shift) < 0.001) this.shift = this.shiftY = 0; }
    else { this.shift = x; this.shiftY = y; }
    const { w, h } = this.size;
    if (this.shift || this.shiftY) this.camera.setViewOffset(w, h, -this.shift * w, this.shiftY * h, w, h);
    else if (this.camera.view?.enabled) this.camera.clearViewOffset();
  }
  // Measured frame cost (CPU side) and frame rate, for the settings screen and the status file.
  tally(dt, t0) {
    const now = performance.now(), real = this.lastTally ? (now - this.lastTally) / 1000 : dt; this.lastTally = now; dt = real; // real time: never capped, so slow frames count in full
    const st = this.stats; st.frames++; st.t += dt; st.ms = st.ms * 0.95 + (performance.now() - t0) * 0.05;
    st.worstAcc = Math.max(st.worstAcc, dt * 1000);
    if (st.t >= 1) { st.fps = st.frames / st.t; st.worst = st.worstAcc; st.worstAcc = 0; st.frames = 0; st.t = 0; }
  }

  showOff(f, i, dt) {
    const on = this.director.featured === i, T = this.showT || (this.showT = []);
    if (!on) { T[i] = 0; return this.director.shot?.kind === 'intro' ? { ...f, st: 'idle' } : f; }
    T[i] = (T[i] || 0) + dt;
    const r = ROUTINES[{ AGGRESSIVE: 'punch', ARROGANT: 'fold', TACTICAL: 'power', DEFENSIVE: 'block', UNPREDICTABLE: 'taunt', ADAPTIVE: 'kick' }[this.info.defs[i].personality] || 'punch'];
    return r.state ? { ...f, ...r.state(T[i]) } : f;
  }

  syncClones(snap, dt) {
    const seen = new Set();
    for (const c of snap.cl || []) {
      seen.add(c.id);
      let fv = this.clones.get(c.id);
      if (!fv) {
        const def = this.info.defs[c.o], model = makeModel(def, this.specs.get(this.specKey(def)), false);
        if (!model) continue;
        fv = new FighterView(model, def, this, c.o, { size: this.info.sizes?.[c.o] ?? 1 });
        fv.ch.setOpacity(0.55); fv.lastOp = 0.55; fv.opacity = 0.55;
        this.scene.add(fv.root); this.clones.set(c.id, fv);
      }
      fv.update({ x: c.x, y: 0, z: c.z, face: c.face, st: 'move', stride: c.stride, sc: 1, inv: false, tg: -1 }, dt, this.ctx, 8, null);
      fv.ch.setOpacity(0.45 + Math.sin(this.time * 10 + c.x) * 0.1);
    }
    for (const [id, fv] of this.clones) if (!seen.has(id)) { this.scene.remove(fv.root); fv.dispose(); this.clones.delete(id); }
  }

  render() {
    this.arena?.propFilter?.update(this.camera);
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
    const v = this.projected.set(x, y, z).project(this.camera);
    if (v.z > 1) return null;
    out.x = (v.x * 0.5 + 0.5) * this.size.w; out.y = (-v.y * 0.5 + 0.5) * this.size.h;
    return out;
  }

  setQuality(key) {
    // Quality changes rebuild the renderer-level settings; the caller re-attaches the match.
    this.qualityKey = key; this.q = QUALITY[preset(key, navigator)] || QUALITY.high; this.auto = new FrameBudget();
    this.pool.max = this.q.pixelRatio < 1 ? 3 : 9;
    this.renderer.shadowMap.enabled = this.q.shadows > 0;
    this.renderer.shadowMap.type = this.q.softShadows ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.setupPost();
    this.resize(this.size.w, this.size.h);
    this.dropWorld(); // grass, shadows and distant forest depend on the preset: build the valley again
  }

  // Compile every shader now on screen without blocking, then upload its textures.
  async compile() {
    const r = this.renderer; r.shadowMap.needsUpdate = true;
    await Promise.race([r.compileAsync(this.scene, this.camera), new Promise((ok) => setTimeout(ok, 15000))]).catch((e) => console.warn('shader preparation', e));
    const seen = new Set(); this.scene.traverse((o) => { for (const m of [o.material].flat()) if (m) for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap', 'alphaMap']) if (m[k]?.image && !seen.has(m[k])) { seen.add(m[k]); r.initTexture(m[k]); } });
  }
  // Automatic quality: nudge the resolution to hold the frame rate. Small steps, with rests between them.
  adapt(dt, cap) {
    if (!this.auto.sample(dt, cap)) return;
    this.resize(this.size.w, this.size.h);
    this.trimGrass();
  }
  trimGrass() {
    for (const mesh of this.arena?.grass?.children || []) {
      mesh.count = Math.ceil(mesh.instanceMatrix.count * this.auto.scale ** 2);
    }
  }

  dispose() { this.dropWorld(); this.renderer.dispose(); }
}
