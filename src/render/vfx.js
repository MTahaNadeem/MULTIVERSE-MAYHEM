import {Impacts,detailBudget} from './impacts.js';
import {finishers} from '../sim/finishers.js';
import { MOVES } from '../sim/moves.js';
import {projectileSkin,door} from './signatures.js';
// Visual effects: particles, impact flashes, shock rings, projectiles, beams, zones, drones,
// pickups, lightning bolts, debris and floating combat text. Driven by sim snapshots + events.
import * as THREE from 'three';
import { glowTex, flareTex, ringTex, targetTex, hexTex } from './textures.js';

const tmpC = new THREE.Color(), tmpV = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const rand = (a, b) => a + Math.random() * (b - a);
const TAG_COLORS = { fire: '#ff8a3c', electric: '#9fe8ff', ice: '#bfefff', energy: '#f0c878', water: '#58b6ff', physical: '#ffe0b0', slash: '#e8694a' };
export function tagColor(tags, fallback = '#ffffff') { for (const t of tags || []) if (TAG_COLORS[t]) return TAG_COLORS[t]; return fallback; }

// ---- GPU point particles ------------------------------------------------------------------
class Particles {
  constructor(n, blending, map) {
    this.n = n; this.i = this.count = 0;
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3); this.size = new Float32Array(n); this.alpha = new Float32Array(n);
    this.vel = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n).fill(1);
    this.grav = new Float32Array(n); this.drag = new Float32Array(n); this.s0 = new Float32Array(n); this.grow = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending, vertexColors: true,
      uniforms: { map: { value: map }, scale: { value: 600 } },
      vertexShader: `attribute float size; attribute float alpha; varying vec3 vC; varying float vA; uniform float scale;
        void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec3 vC; varying float vA;
        void main(){ vec4 t = texture2D(map, gl_PointCoord); if (vA <= 0.0) discard; gl_FragColor = vec4(vC * t.rgb, t.a * vA);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = this.points.visible = false;
  }
  spawn(x, y, z, vx, vy, vz, color, size, life, grav = 0, drag = 1, grow = 0) {
    const i = this.count < this.n ? this.count++ : this.i++ % this.n;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 3] = color.r; this.col[i * 3 + 1] = color.g; this.col[i * 3 + 2] = color.b;
    this.s0[i] = size; this.size[i] = size; this.life[i] = life; this.max[i] = life; this.alpha[i] = 1;
    this.grav[i] = grav; this.drag[i] = drag; this.grow[i] = grow;
  }
  update(dt) {
    const p = this.pos, v = this.vel;
    if (!this.count) return;
    for (let i = 0; i < this.count; i++) {
      if ((this.life[i] -= dt) <= 0) {
        // Keep the active vertices contiguous so idle slots cost no GPU bandwidth.
        const last = --this.count;
        if (last !== i) {
          for (const a of [p, v, this.col]) a.copyWithin(i*3, last*3, last*3+3);
          for (const a of [this.life,this.max,this.grav,this.drag,this.s0,this.grow]) a[i] = a[last];
        }
        i--;
        continue;
      }
      const k = Math.max(0, this.life[i] / this.max[i]);
      const dr = Math.exp(-this.drag[i] * dt);
      v[i * 3] *= dr; v[i * 3 + 2] *= dr; v[i * 3 + 1] = v[i * 3 + 1] * dr - this.grav[i] * dt;
      p[i * 3] += v[i * 3] * dt; p[i * 3 + 1] += v[i * 3 + 1] * dt; p[i * 3 + 2] += v[i * 3 + 2] * dt;
      if (p[i * 3 + 1] < 0.02 && this.grav[i] > 0) { p[i * 3 + 1] = 0.02; v[i * 3 + 1] *= -0.3; v[i * 3] *= 0.6; v[i * 3 + 2] *= 0.6; }
      this.alpha[i] = Math.min(1, k * 2.2);
      this.size[i] = this.s0[i] * (1 + this.grow[i] * (1 - k));
    }
    this.points.visible = this.count > 0;
    this.points.geometry.setDrawRange(0, this.count);
    if (this.count) for (const a of Object.values(this.points.geometry.attributes)) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.count * a.itemSize);
      a.needsUpdate = true;
    }
  }
}

function softTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---- pooled one-shot meshes -----------------------------------------------------------------
class Pool {
  constructor(scene, n, make) { this.items = []; for (let i = 0; i < n; i++) { const m = make(); m.visible = false; m.userData.t = 1; m.userData.life = 1; scene.add(m); this.items.push(m); } this.i = 0; }
  get() { const m = this.items[this.i]; this.i = (this.i + 1) % this.items.length; m.visible = true; return m; }
}

const addBlend = (o) => ({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: true, ...o });

export class VFX {
  constructor(scene, quality) {
    this.scene = scene; this.q = quality;
    this.impacts=new Impacts(scene);
    this.setDetail(2,1);
    this.glow = new Particles(quality.particles, THREE.AdditiveBlending, glowTex());
    this.smoke = new Particles(Math.max(300, quality.particles >> 2), THREE.NormalBlending, softTex());
    this.glow.mat.uniforms.scale.value = 360; // smaller sparks than the old night arena
    scene.add(this.glow.points); scene.add(this.smoke.points);
    this.rings = new Pool(scene, 24, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial(addBlend({ map: ringTex(), color: 0xffffff, side: THREE.DoubleSide }))); m.rotation.x = -Math.PI / 2; return m; });
    this.flashes = new Pool(scene, 24, () => new THREE.Sprite(new THREE.SpriteMaterial(addBlend({ map: flareTex(), color: 0xffffff }))));
    this.lights = []; for (let i = 0; i < (quality.pixelRatio < 1 ? 1 : quality.softShadows ? 4 : 2); i++) { const l = new THREE.PointLight(0xffffff, 0, 16, 2); scene.add(l); this.lights.push({ l, t: 0, life: 1, peak: 0 }); }
    this.li = 0;
    this.debris = new Pool(scene, 40, () => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x5a5f6a, roughness: 0.8 })); m.castShadow = true; m.userData.v = new THREE.Vector3(); m.userData.w = new THREE.Vector3(); return m; });
    this.doors = []; this.bolts = [];
    this.projectiles = new Map(); this.beams = new Map(); this.zones = new Map(); this.drones = new Map(); this.pickups = new Map();
    this.floaters = [];
    this.matCache = new Map();
    this.time = 0;
  }

  color(c) { return tmpC.set(c); }
  basic(color, k = 2) {
    const key = color + k;
    if (!this.matCache.has(key)) this.matCache.set(key, new THREE.MeshBasicMaterial(addBlend({ color: new THREE.Color(color).multiplyScalar(k) })));
    return this.matCache.get(key);
  }

  // ---- primitives ---------------------------------------------------------------------------
  setDetail(players,scale){this.detail=detailBudget(this.q.pixelRatio,players,scale)}
  burst(x, y, z, { n = 20, color = '#fff', speed = 6, size = 0.25, life = 0.5, grav = 6, drag = 2, up = 0.4, spread = 1, smoke = 0, smokeColor = '#2a2a33', grow = 0 } = {}) {
    n=Math.ceil(n*this.detail);
    smoke=Math.ceil(smoke*this.detail);
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, e = (Math.random() * 2 - 1) * spread;
      const s = speed * rand(0.35, 1);
      this.glow.spawn(x, y, z, Math.cos(a) * s * Math.cos(e), (Math.sin(e) * 0.6 + up) * s, Math.sin(a) * s * Math.cos(e), c, size * rand(0.6, 1.3), life * rand(0.6, 1.2), grav, drag, grow);
    }
    if (smoke) {
      const sc = new THREE.Color(smokeColor);
      for (let i = 0; i < smoke; i++) {
        const a = Math.random() * Math.PI * 2, s = speed * rand(0.1, 0.4);
        this.smoke.spawn(x + rand(-0.3, 0.3), y + rand(0, 0.4), z + rand(-0.3, 0.3), Math.cos(a) * s, rand(0.5, 2), Math.sin(a) * s, sc, rand(0.8, 1.6), rand(0.8, 1.6), -0.6, 1.5, 1.8);
      }
    }
  }
  ring(x, y, z, { r = 3, color = '#fff', life = 0.45, k = 2.2, vertical = false, face = 0 } = {}) {
    const m = this.rings.get();
    m.position.set(x, y, z); m.material.color.set(color).multiplyScalar(k); m.material.opacity = 1;
    if (vertical) m.rotation.set(0, face, 0); else m.rotation.set(-Math.PI / 2, 0, 0);
    m.userData = { t: 0, life, r };
    m.scale.setScalar(0.01);
  }
  flash(x, y, z, { size = 2, color = '#fff', life = 0.18, k = 2.5 } = {}) {
    const s = this.flashes.get();
    s.position.set(x, y, z); s.material.color.set(color).multiplyScalar(k); s.material.opacity = 1; s.material.rotation = Math.random() * 6;
    size *= 0.49; // daylight: smaller, tighter flashes
    s.userData = { t: 0, life, size };
    s.scale.setScalar(size);
  }
  light(x, y, z, color, peak = 40, life = 0.3) {
    peak=52*peak/(52+peak);
    const L = this.lights[this.li]; this.li = (this.li + 1) % this.lights.length;
    L.l.position.set(x, y, z); L.l.color.set(color); L.t = 0; L.life = life; L.peak = peak; L.l.intensity = peak;
  }
  float(x, y, z, text, { color = '#fff', size = 1, life = 0.9, rise = 1.4, kind = 'dmg' } = {}) {
    this.floaters.push({ x, y, z, text, color, size, life, t: 0, rise, kind, dx: rand(-0.4, 0.4) });
    if (this.floaters.length > 40) this.floaters.shift();
  }
  // Jagged lightning between two points, drawn as thin glowing boxes.
  bolt(a, b, { color = '#bfefff', width = 0.07, life = 0.16, segs = 9, jitter = 0.5 } = {}) {
    const grp = new THREE.Group(); const mat = this.basic(color, 3);
    let prev = a.clone();
    for (let i = 1; i <= segs; i++) {
      const p = a.clone().lerp(b, i / segs);
      if (i < segs) p.add(new THREE.Vector3(rand(-jitter, jitter), rand(-jitter, jitter) * 0.4, rand(-jitter, jitter)));
      const len = prev.distanceTo(p);
      const m = new THREE.Mesh(this.boxGeo || (this.boxGeo = new THREE.BoxGeometry(1, 1, 1)), mat);
      m.scale.set(width, width, len); m.position.copy(prev).lerp(p, 0.5); m.lookAt(p);
      grp.add(m); prev = p;
    }
    grp.userData = { t: 0, life };
    this.scene.add(grp); this.bolts.push(grp);
    return grp;
  }
  debrisBurst(x, z, { n = 8, w = 1, h = 1, d = 1, color = 0x5a5f6a } = {}) {
    for (let i = 0; i < n; i++) {
      const m = this.debris.get();
      const s = rand(0.15, 0.4) * Math.max(0.6, (w + h + d) / 3);
      m.scale.set(s * rand(0.6, 1.4), s * rand(0.6, 1.4), s * rand(0.6, 1.4));
      m.position.set(x + rand(-w / 2, w / 2), rand(0.2, h), z + rand(-d / 2, d / 2));
      m.material.color.set(color);
      m.userData.v.set(rand(-5, 5), rand(3, 9), rand(-5, 5)); m.userData.w.set(rand(-8, 8), rand(-8, 8), rand(-8, 8));
      m.userData.t = 0; m.userData.life = rand(1.4, 2.2);
    }
  }

  // ---- event-driven effects ---------------------------------------------------------------
  hitFx(e, rigPos) {
    const col = e.ult ? '#ffffff' : tagColor(e.tags, e.kind === 'melee' ? '#ffd9a8' : '#ffffff');
    const big = e.heavy || e.crit || e.ult, k = Math.min(2.2, 0.6 + e.dmg / 60);
    const y = e.y ?? 1.2;
    this.impacts.add(e.x,y,e.z,col,big?1.85:1.05,this.detail);
    this.burst(e.x, y, e.z, { n: Math.round(10 + 14 * k), color: col, speed: 5 + 4 * k, size: 0.16 + 0.06 * k, life: 0.35 + 0.1 * k, grav: 9, up: 0.25 });
    this.flash(e.x, y, e.z, { size: 1.2 + 1.2 * k, color: col, life: big ? 0.2 : 0.12 });
    if (big) { this.ring(e.x, y, e.z, { r: 1.6 + k, color: col, life: 0.3, vertical: true, face: Math.random() * 3 }); this.light(e.x, y, e.z, col, 30 * k, 0.2); }
    if ((e.tags || []).includes('fire')) this.burst(e.x, y, e.z, { n: 8, color: '#ff7a2a', speed: 2, size: 0.35, life: 0.6, grav: -2, up: 0.8 });
    const txt = Math.round(e.dmg).toString();
    this.float(e.x, y + 0.6, e.z, txt, { color: e.crit ? '#ffd23f' : e.ult ? '#e8b65c' : '#ffffff', size: e.crit || e.heavy ? 1.35 : 1, life: 0.85 });
    if (e.crit) this.float(e.x, y + 1.1, e.z, 'CRITICAL', { color: '#ffd23f', size: 0.9, life: 0.9, kind: 'tag' });
  }

  onEvent(e, ctx) {
    const R = ctx.rigs;
    const fp = (s) => ctx.snap.f[s];
    if(e.type==='teleport' && ctx.fighterId?.(e.side)==='doraemon'){
      for(const [x,z] of [[e.fx,e.fz],[e.x,e.z]]){
        const gate=door(x,z,fp(e.side)?.face||0);
        this.scene.add(gate);this.doors.push({gate,t:0});
      }
    }
    switch (e.type) {
      case 'cast': {
        const f=fp(e.side); if(!f)break;
        if(e.ult) this.float(f.x,2.9,f.z,e.name.toUpperCase(),{color:e.color,size:1.1,kind:'tag',life:1});
        if(e.mech==='beam'||e.mech==='projectile'){
          this.flash(f.x+Math.sin(f.face)*.48,f.y+1.2,f.z+Math.cos(f.face)*.48,{size:1.4,color:e.color,life:Math.min(e.castTime||.2,.6)});
        }
        break;
      }
      case 'technique': {
        const labels={dive:'Dive',throw:'Throw',slam:'Slam',wall:'Wall combo',team:'Team strike',
          roll:'Recovery',wake:'Wake-up sweep',desperate:'Desperate',breaker:'Combo break',ultimate:'Ultimate clash'};
        const big=['ultimate','team','breaker'].includes(e.kind);
        const color=e.kind==='desperate'?'#ff794c':e.kind==='breaker'||e.kind==='pulse'?'#99ddfa':'#ffda87';
        this.impacts.add(e.x,e.y,e.z,color,big?2.4:1.25,this.detail);
        if(labels[e.kind])this.float(e.x,e.y+.7,e.z,labels[e.kind],{color,size:big?1.25:1,kind:'tag'});
        if(e.kind==='pulse'||e.kind==='perfect'){
          this.flash(e.x,e.y,e.z,{size:1.7,color,life:.14});
          break;
        }
        this.ring(e.x,.08,e.z,{r:big?3.5:1.45,color,life:.38});
        this.burst(e.x,e.y,e.z,{n:big?26:9,color,speed:big?9:4,size:.13,life:.36});
        if(big)this.light(e.x,e.y,e.z,color,58,.32);
        if(e.kind==='ultimate')this.explosion({x:e.x,z:e.z,radius:3,color:'#fff0bd'});
        break;
      }
      case 'beamClash':
        this.ring(e.x, .06, e.z, {r:6, color:'#fff0bd', life:.7});
        this.light(e.x, 1, e.z, '#fff0bd', 75, .4);
        break;
      case 'stationWarn':
        this.float(e.x,1,e.z,'Jump!',{color:'#fff6c2',size:1,kind:'tag',life:1.4});
        break;
      case 'stationBurst': {
        const color=({vent:'#ff8838',sun:'#ffdb69',tide:'#90edff'})[e.kind];
        this.ring(e.x,.07,e.z,{r:e.radius,color,life:.45});
        this.burst(e.x,.35,e.z,{n:22,color,speed:6,size:.16,life:.4});
        if(e.kind==='sun')this.float(e.x,1.25,e.z,'Restored',{color,size:1,kind:'tag'});
        break;
      }
      case 'hit':
        if(e.finish && finishers[e.finish]){
          const {name,color}=finishers[e.finish];
          this.ring(e.x,e.y,e.z,{r:1.55,color,life:.24,vertical:true,face:fp(e.side)?.face||0});
          this.burst(e.x,e.y,e.z,{n:12,color,speed:6,size:.12,life:.24});
          this.float(e.x,e.y+1.05,e.z,name,{color,size:1.15,kind:'tag'});
        }
        if (e.heavy || e.ult) this.ring(e.x,.08,e.z,{r:e.ult?5:3,color:'#f5cd98',life:.4});
        this.hitFx(e); if (R[e.tgt]) R[e.tgt].hitFlash(e.heavy ? 1.4 : 1); break;
      case 'block': this.burst(e.x, e.y, e.z, { n: 10, color: '#7fd8ff', speed: 5, size: 0.14, life: 0.25 }); this.flash(e.x, e.y, e.z, { size: 1.3, color: '#7fd8ff', life: 0.1 }); break;
      case 'parry': this.flash(e.x, e.y, e.z, { size: 3.2, color: '#ffffff', life: 0.25, k: 3 }); this.ring(e.x, e.y, e.z, { r: 2.6, color: '#ffffff', vertical: true, face: fp(e.side)?.face || 0 }); this.float(e.x, e.y + 0.9, e.z, 'PARRY!', { color: '#9bf6ff', size: 1.2, kind: 'tag' }); this.light(e.x, e.y, e.z, '#ffffff', 50, 0.2); break;
      case 'counter': { const f = fp(e.tgt); if (f) this.float(f.x, 2.6, f.z, 'COUNTER!', { color: '#ffb347', size: 1.1, kind: 'tag' }); break; }
      case 'perfectDodge': this.float(e.x, 2.4, e.z, 'PERFECT DODGE', { color: '#c6ff3f', size: 0.9, kind: 'tag' }); this.ghostTrail(ctx, e.side, '#c6ff3f'); break;
      case 'dodge': this.ghostTrail(ctx, e.side); { const f = fp(e.side); if (f) {
        this.smokePuff(f.x, f.z, 4);
        if(e.cancel)this.ring(f.x,.08,f.z,{r:1.1,color:'#ffe6aa',life:.22});
      } } break;
      case 'guardBreak': { const f = fp(e.side); if (f) { this.burst(f.x, 1.3, f.z, { n: 26, color: '#ffdd55', speed: 7, size: 0.2, life: 0.5 }); this.float(f.x, 2.6, f.z, 'GUARD BREAK', { color: '#ffdd55', size: 1, kind: 'tag' }); } break; }
      case 'ko': this.flash(e.x, e.y, e.z, { size: 4, color: '#ffeac7', life: 0.18, k: 1.6 }); this.ring(e.x, 0.1, e.z, { r: 6, color: '#d8c7a0', life: 0.6, k: 0.9 }); this.smokePuff(e.x, e.z, 16, 2.2, '#9a8a70'); this.ring(e.x, e.y, e.z, { r: 4, color: '#ffffff', life: 0.5, vertical: true, face: Math.random() * 3 }); this.burst(e.x, e.y, e.z, { n: 70, color: '#ffffff', speed: 13, size: 0.25, life: 0.9, grav: 6 }); this.light(e.x, e.y, e.z, '#ffe8cb', 14, 0.18); break;
      case 'explosion': this.explosion(e); break;
      case 'implode': this.burst(e.x, 1.2, e.z, { n: 40, color: e.color, speed: 9, size: 0.3, life: 0.5, grav: 0 }); this.flash(e.x, 1.2, e.z, { size: 6, color: e.color, life: 0.35 }); break;
      case 'teleport': if (!e.quiet) { this.column(e.fx, e.fz, ctx.color(e.side)); this.column(e.x, e.z, ctx.color(e.side)); } else this.smokePuff(e.fx, e.fz, 6); break;
      case 'portalWarp': this.column(e.fx, e.fz, '#8fb9c4'); this.column(e.x, e.z, '#8fb9c4'); break;
      case 'wallSlam': this.burst(e.x, 1, e.z, { n: 24, color: '#22e4ff', speed: 6, size: 0.2, life: 0.4 }); ctx.arena.barrierPulse(e.x, e.z); this.smokePuff(e.x, e.z, 8); break;
      case 'land': if (e.hard) { this.ring(e.x, 0.05, e.z, { r: 2.2, color: '#c8c8d8', life: 0.35, k: 1 }); this.smokePuff(e.x, e.z, 10); } break;
      case 'coverHit': ctx.arena.coverHit(ctx.coverIndex(e.uid)); this.burst(e.x, 1, e.z, { n: 8, color: '#ffd9a8', speed: 4, size: 0.15, life: 0.3 }); break;
      case 'coverDestroyed': if (!e.lifted) { this.debrisBurst(e.x, e.z, { n: 12, w: e.w, h: e.h, d: e.d }); this.smokePuff(e.x, e.z, 18, 2); this.flash(e.x, 1, e.z, { size: 3, color: '#ffb070' }); } break;
      case 'lift': { const f = fp(e.side); if (f) this.smokePuff(f.x, f.z, 8); break; }
      case 'shieldBreak': { const f = fp(e.side); if (f) { this.burst(f.x, 1.2, f.z, { n: 40, color: ctx.glowOf(e.side), speed: 8, size: 0.22, life: 0.6, grav: 8 }); this.float(f.x, 2.6, f.z, 'SHIELD BROKEN', { color: '#9bf6ff', size: 0.9, kind: 'tag' }); } break; }
      case 'shieldHit': this.burst(e.x, 1.2, e.z, { n: 6, color: ctx.glowOf(e.side), speed: 4, size: 0.18, life: 0.25 }); break;
      case 'freeze': { const f = fp(e.side); if (f) this.burst(f.x, 1, f.z, { n: 30, color: '#bfefff', speed: 5, size: 0.18, life: 0.5, grav: 3 }); break; }
      case 'thaw': if (e.shatter) { const f = fp(e.side); if (f) { this.burst(f.x, 1, f.z, { n: 50, color: '#dff6ff', speed: 9, size: 0.22, life: 0.7, grav: 12 }); this.float(f.x, 2.6, f.z, 'SHATTER', { color: '#bfefff', size: 1, kind: 'tag' }); } } break;
      case 'transformStart': { const f = fp(e.side); if (f) { this.ring(f.x, 0.05, f.z, { r: 4, color: e.color, life: 0.8 }); } break; }
      case 'transform': { const f = fp(e.side); if (f) { this.flash(f.x, 1.2, f.z, { size: 8, color: e.color, life: 0.5 }); this.ring(f.x, 0.05, f.z, { r: 9, color: e.color, life: 0.8 }); this.burst(f.x, 1, f.z, { n: 80, color: e.color, speed: 10, size: 0.3, life: 1, grav: -1, up: 0.6 }); this.light(f.x, 1.5, f.z, e.color, 90, 0.8); this.float(f.x, 3, f.z, e.name.toUpperCase(), { color: e.color, size: 1.2, kind: 'tag', life: 1.3 }); } break; }
      case 'size': { const f = fp(e.side); if (f) { this.smokePuff(f.x, f.z, 10); this.burst(f.x, 1, f.z, { n: 20, color: '#ffffff', speed: 4, size: 0.2, life: 0.5 }); } break; }
      case 'pickup': this.burst(e.x, 0.8, e.z, { n: 30, color: PICKUP_COLORS[e.pk] || '#fff', speed: 5, size: 0.25, life: 0.6, grav: -2, up: 0.8 }); { const f = fp(e.side); if (f) this.float(f.x, 2.6, f.z, PICKUP_NAMES[e.pk] || e.pk, { color: PICKUP_COLORS[e.pk], size: 0.9, kind: 'tag' }); } break;
      case 'clash': this.flash(e.x, e.y, e.z, { size: 3, color: e.color, life: 0.2 }); this.burst(e.x, e.y, e.z, { n: 24, color: e.color, speed: 7, size: 0.2, life: 0.4 }); break;
      case 'reflect': this.flash(e.x, e.y, e.z, { size: 2, color: '#e6e6ff', life: 0.15 }); this.ring(e.x, e.y, e.z, { r: 1.6, color: '#e6e6ff', vertical: true, face: Math.random() * 3 }); break;
      case 'beamClashEnd': this.explosion({ x: e.x, z: e.z, radius: 3, color: '#ffffff' }); break;
      case 'cloneExplode': this.explosion({ x: e.x, z: e.z, radius: 1.8, color: ctx.glowOf(e.side) }); break;
      case 'clonePop': this.smokePuff(e.x, e.z, 10, 1, ctx.glowOf(e.side)); break;
      case 'droneDestroyed': if (!e.quiet) this.burst(e.x, e.y, e.z, { n: 16, color: '#ffb070', speed: 6, size: 0.2, life: 0.4, grav: 9 }); else this.flash(e.x, e.y, e.z, { size: 0.8, color: '#7cff9b' }); break;
      case 'flurryHit': { const f = fp(e.side); if (f) this.slashMark(f, ctx.glowOf(e.side)); break; }
      case 'absorb': this.float(e.x, 2.5, e.z, '+' + Math.round(e.amount) + ' EN', { color: '#8fb9c4', size: 0.8, kind: 'tag' }); break;
      case 'chaosEvent': break;
      case 'interrupt': { const f = fp(e.side); if (f) this.float(f.x, 2.7, f.z, 'INTERRUPTED', { color: '#ff8080', size: 0.85, kind: 'tag' }); break; }
      case 'armor': { const f = fp(e.side); if (f) this.flash(f.x, 1.3, f.z, { size: 1.6, color: '#ffae5c', life: 0.12 }); break; }
      case 'negated': { const f = fp(e.side); if (f) this.float(f.x, 2.5, f.z, 'NO EFFECT', { color: '#aaaaaa', size: 0.75, kind: 'tag' }); break; }
      case 'ultimate': { const f = fp(e.side); if (f) { this.ring(f.x, 0.05, f.z, { r: 5, color: e.color, life: 0.9 }); this.burst(f.x, 0.4, f.z, { n: 50, color: e.color, speed: 3, size: 0.3, life: 1.0, grav: -3, up: 1 }); this.light(f.x, 2, f.z, e.color, 70, 1.0); } break; }
      default: break;
    }
  }

  explosion(e) {
    const r = e.radius || 2, col = e.color || '#ff8a3c', y = 0.6;
    this.flash(e.x, 1.2, e.z, { size: r * 3, color: col, life: 0.3, k: 3 });
    this.flash(e.x, 1.0, e.z, { size: r * 1.6, color: '#ffffff', life: 0.12, k: 3 });
    this.ring(e.x, 0.06, e.z, { r: r * 1.6, color: col, life: 0.5 });
    this.burst(e.x, y, e.z, { n: Math.round(30 + r * 12), color: col, speed: 4 + r * 3, size: 0.32, life: 0.7, grav: 4, up: 0.7, smoke: Math.round(6 + r * 3), smokeColor: '#1e1a22' });
    this.burst(e.x, y, e.z, { n: 20, color: '#fff1c2', speed: 3 + r * 2, size: 0.5, life: 0.35, grav: 0, up: 0.5, grow: 1.5 });
    this.light(e.x, 1.5, e.z, col, 60 + r * 20, 0.4);
  }
  smokePuff(x, z, n = 8, spd = 1, color = '#a89878') {
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28; this.smoke.spawn(x + rand(-0.3, 0.3), 0.15, z + rand(-0.3, 0.3), Math.cos(a) * rand(1, 3) * spd, rand(0.2, 1.2), Math.sin(a) * rand(1, 3) * spd, c, rand(0.6, 1.2), rand(0.6, 1.2), -0.3, 2.5, 1.5); }
  }
  column(x, z, color) {
    const c = new THREE.Color(color);
    for (let i = 0; i < 30; i++) { const a = Math.random() * 6.28, r = rand(0.2, 0.6); this.glow.spawn(x + Math.cos(a) * r, rand(0, 0.5), z + Math.sin(a) * r, 0, rand(3, 8), 0, c, rand(0.15, 0.3), rand(0.3, 0.6), 0, 1.5); }
    this.flash(x, 1, z, { size: 2.5, color, life: 0.25 });
    this.ring(x, 0.05, z, { r: 1.5, color, life: 0.3 });
  }
  slashMark(f, color) {
    const m = this.rings.get();
    m.position.set(f.x + Math.sin(f.face) * 1.1, 1.2 + rand(-0.4, 0.4), f.z + Math.cos(f.face) * 1.1);
    m.rotation.set(rand(-1, 1), f.face + Math.PI / 2, rand(-1.5, 1.5));
    m.material.color.set(color).multiplyScalar(3); m.material.opacity = 1;
    m.userData = { t: 0, life: 0.18, r: 1.2 };
  }
  ghostTrail(ctx, side, color) { if (ctx.ghost) ctx.ghost(side, color); }

  // ---- persistent objects from the snapshot ---------------------------------------------
  projectileObj(p, ctx) {
    const g = new THREE.Group(); const col = p.c || '#8cf';
    const glowS = new THREE.Sprite(new THREE.SpriteMaterial(addBlend({ map: glowTex(), color: new THREE.Color(col).multiplyScalar(2) })));
    const r = p.r || 0.3;
    glowS.scale.setScalar(r * 5); g.add(glowS);
    let core=projectileSkin(ctx.fighterId?.(p.s),p);
    if(core){g.userData.signature=true;glowS.scale.setScalar(r*2);glowS.material.opacity=.42}
    else switch (p.k) {
      case 'slash': {
        core = new THREE.Mesh(new THREE.TorusGeometry(r * 1.8, r * 0.22, 6, 20, Math.PI), this.basic(col, 2.6));
        core.rotation.set(Math.PI / 2, 0, Math.PI); core.scale.set(1, 1, 0.35);
        break;
      }
      case 'rocket': {
        core = new THREE.Group();
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.45, 8), new THREE.MeshStandardMaterial({ color: col, roughness: 0.4, metalness: 0.5 }));
        body.rotation.x = Math.PI / 2; core.add(body);
        const nose = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.16, 8), new THREE.MeshStandardMaterial({ color: '#ffffff' })); nose.rotation.x = Math.PI / 2; nose.position.z = 0.3; core.add(nose);
        glowS.scale.setScalar(0.9); glowS.position.z = -0.3; glowS.material.color.set('#ffb35c').multiplyScalar(2.5);
        break;
      }
      case 'thrown': {
        core = new THREE.Mesh(new THREE.SphereGeometry(r * 0.75, 12, 10), new THREE.MeshStandardMaterial({ color: col, roughness: 0.5, emissive: new THREE.Color(col).multiplyScalar(0.25) }));
        glowS.scale.setScalar(r * 2.5);
        break;
      }
      case 'rock': {
        core = new THREE.Mesh(new THREE.BoxGeometry(r * 1.6, r * 1.3, r * 1.6), new THREE.MeshStandardMaterial({ color: '#6c6f7a', roughness: 0.8, metalness: 0.3 }));
        glowS.scale.setScalar(r * 2); glowS.material.opacity = 0.3;
        break;
      }
      case 'ice': {
        core = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.9, 0), new THREE.MeshStandardMaterial({ color: '#dff6ff', roughness: 0.05, metalness: 0.2, emissive: new THREE.Color('#5fc8ff').multiplyScalar(0.6), transparent: true, opacity: 0.9 }));
        core.scale.set(0.6, 0.6, 2.2);
        break;
      }
      case 'tether': {
        core = new THREE.Mesh(new THREE.SphereGeometry(r * 0.6, 10, 8), this.basic(col, 3));
        const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
        g.userData.line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial(addBlend({ color: new THREE.Color(col).multiplyScalar(3) })));
        g.userData.line.frustumCulled = false;
        this.scene.add(g.userData.line);
        break;
      }
      case 'droneShot': {
        core = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.4, 2, 6), this.basic(col, 3)); core.rotation.x = Math.PI / 2;
        glowS.scale.setScalar(0.7);
        break;
      }
      case 'spark': {
        core = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.55, 0), this.basic('#ffffff', 3));
        break;
      }
      default: core = new THREE.Mesh(new THREE.SphereGeometry(r * 0.6, 14, 10), this.basic('#ffffff', 2.5)); break;
    }
    g.add(core); g.userData.core = core; g.userData.kind = p.k; g.userData.col = new THREE.Color(col); g.userData.r = r;
    this.scene.add(g);
    return g;
  }

  beamObj(b,ctx) {
    const g = new THREE.Group();
    const geo = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true); geo.translate(0, 0.5, 0); geo.rotateX(Math.PI / 2);
    const mat = new THREE.ShaderMaterial(addBlend({
      side: THREE.DoubleSide,
      uniforms: { color: { value: new THREE.Color(b.c).multiplyScalar(1.6) }, time: { value: 0 }, core: { value: 0 } },
      vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform vec3 color; uniform float time; uniform float core; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){ float f = abs(dot(vN, vV)); float edge = mix(pow(f, 1.5), pow(f, 0.6), core);
          float n = 0.75 + 0.25 * sin(vUv.y * 60.0 - time * 40.0) * sin(vUv.x * 12.0 + time * 9.0);
          vec3 c = core > 0.5 ? mix(color, vec3(1.6), 0.7) : color; float a = edge * n * (core > 0.5 ? 1.0 : 0.55);
          gl_FragColor = vec4(c * a, a);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
    }));
    const outer = new THREE.Mesh(geo, mat); g.add(outer);
    const coreMat = mat.clone(); coreMat.uniforms = THREE.UniformsUtils.clone(mat.uniforms); coreMat.uniforms.core.value = 1;
    const inner = new THREE.Mesh(geo, coreMat); g.add(inner);
    const startF = new THREE.Sprite(new THREE.SpriteMaterial(addBlend({ map: flareTex(), color: new THREE.Color(b.c).multiplyScalar(2.5) })));
    const endF = new THREE.Sprite(new THREE.SpriteMaterial(addBlend({ map: flareTex(), color: new THREE.Color(b.c).multiplyScalar(2.5) })));
    g.add(startF); this.scene.add(endF);
    g.userData = { outer, inner, startF, endF, mats: [mat, coreMat], col: new THREE.Color(b.c) };
    if(['superman','homelander'].includes(ctx.fighterId?.(b.s))){
      const twin=inner.clone();g.add(twin);g.userData.twin=twin;inner.position.x=-.058;twin.position.x=.058;
    }
    this.scene.add(g);
    return g;
  }

  zoneObj(z) {
    const g = new THREE.Group(); const col = z.c || '#fff';
    g.userData.kind = z.k; g.userData.col = new THREE.Color(col);
    if (z.k === 'shockwave') {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial(addBlend({ map: ringTex(), color: new THREE.Color(col).multiplyScalar(2.2), side: THREE.DoubleSide })));
      m.rotation.x = -Math.PI / 2; m.position.y = 0.08; g.add(m); g.userData.ring = m;
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.8, 48, 1, true), new THREE.MeshBasicMaterial(addBlend({ color: new THREE.Color(col).multiplyScalar(1.2), opacity: 0.35, side: THREE.DoubleSide })));
      wall.position.y = 0.4; g.add(wall); g.userData.wall = wall;
    } else if (z.k === 'gravity') {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.ShaderMaterial(addBlend({
        uniforms: { color: { value: new THREE.Color(col).multiplyScalar(1.5) }, time: { value: 0 }, fade: { value: 1 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `uniform vec3 color; uniform float time; uniform float fade; varying vec2 vUv;
          void main(){ vec2 p = vUv - 0.5; float r = length(p) * 2.0; float a = atan(p.y, p.x);
            float sw = 0.5 + 0.5 * sin(a * 5.0 + r * 14.0 + time * 7.0);
            float m = smoothstep(1.0, 0.2, r) * (0.25 + 0.75 * sw) * smoothstep(0.0, 0.25, r);
            gl_FragColor = vec4(color * m * fade, m * fade);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      })));
      disc.rotation.x = -Math.PI / 2; disc.position.y = 0.06; g.add(disc); g.userData.disc = disc;
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 16), new THREE.ShaderMaterial({
        transparent: true, uniforms: { color: { value: new THREE.Color(col).multiplyScalar(2) } },
        vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform vec3 color; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 3.0); gl_FragColor = vec4(color * f, 1.0); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
      }));
      core.position.y = 3; g.add(core); g.userData.core = core;
    } else if (z.k === 'field') {
      // a crackling patch of scorched, charged ground (no dome): the arcs carry the effect
      const dome = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3,
        uniforms: { color: { value: new THREE.Color(col) }, time: { value: 0 }, fade: { value: 1 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `uniform vec3 color; uniform float time; uniform float fade; varying vec2 vUv;
          float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
          float n(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), u.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), u.x), u.y); }
          void main(){ vec2 p = vUv - 0.5; float r = length(p) * 2.0;
            float scorch = smoothstep(1.0, 0.35, r) * (0.55 + 0.45 * n(p * 9.0));
            float vein = smoothstep(0.08, 0.0, abs(n(p * 6.0 + time * 0.8) - 0.5)) * smoothstep(1.0, 0.5, r);
            vec3 c = mix(vec3(0.12, 0.1, 0.08), color, vein);
            float a = (scorch * 0.45 + vein * 0.6) * fade;
            gl_FragColor = vec4(c, a);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }));
      dome.rotation.x = -Math.PI / 2; dome.position.y = 0.04;
      g.add(dome); g.userData.dome = dome;
      g.userData.arcT = 0;
    } else if (z.k === 'strike') {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial(addBlend({ map: targetTex(), color: new THREE.Color(col).multiplyScalar(2), side: THREE.DoubleSide })));
      m.rotation.x = -Math.PI / 2; m.position.y = 0.07; g.add(m); g.userData.marker = m;
      if (z.s === 'meteor') {
        const rock = new THREE.Group();
        const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6, 1), new THREE.MeshStandardMaterial({ color: '#2a1a12', roughness: 0.9, emissive: new THREE.Color('#ff5a1a'), emissiveIntensity: 1.4 }));
        rock.add(body);
        const fl = new THREE.Sprite(new THREE.SpriteMaterial(addBlend({ map: glowTex(), color: new THREE.Color(col).multiplyScalar(2.5) }))); fl.scale.setScalar(3.4); rock.add(fl);
        rock.visible = false; this.scene.add(rock); g.userData.rock = rock;
      }
      if (z.s === 'nova' || z.s === 'fire') {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true), new THREE.MeshBasicMaterial(addBlend({ color: new THREE.Color(col).multiplyScalar(1.6), opacity: 0, side: THREE.DoubleSide })));
        pillar.position.y = 0.5; g.add(pillar); g.userData.pillar = pillar;
      }
    } else if (z.k === 'portal') {
      for (const key of ['a', 'b']) {
        const p = new THREE.Group();
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 8, 40), this.basic(col, 2.6)); p.add(ring);
        const inner = new THREE.Mesh(new THREE.CircleGeometry(0.95, 32), new THREE.ShaderMaterial(addBlend({
          side: THREE.DoubleSide, uniforms: { color: { value: new THREE.Color(col).multiplyScalar(1.4) }, time: { value: 0 } },
          vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
          fragmentShader: 'uniform vec3 color; uniform float time; varying vec2 vUv; void main(){ vec2 p = vUv - 0.5; float r = length(p) * 2.0; float a = atan(p.y, p.x); float s = 0.5 + 0.5 * sin(a * 4.0 - r * 10.0 + time * 6.0); float m = (0.3 + 0.7 * s) * smoothstep(1.0, 0.0, r) * 0.8; gl_FragColor = vec4(color * m, m); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
        })));
        p.add(inner); p.userData.inner = inner;
        p.position.y = 1.1; g.add(p); g.userData[key] = p;
      }
    }
    this.scene.add(g);
    return g;
  }

  droneObj(d) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), new THREE.MeshStandardMaterial({ color: '#d8dce6', metalness: 0.7, roughness: 0.3 }));
    body.scale.set(1, 0.6, 1); g.add(body);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), this.basic(d.c, 3)); eye.position.z = 0.17; g.add(eye);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.02, 4, 20), this.basic(d.c, 2)); ring.rotation.x = Math.PI / 2; g.add(ring);
    const gl = new THREE.Sprite(new THREE.SpriteMaterial(addBlend({ map: glowTex(), color: new THREE.Color(d.c).multiplyScalar(1.5) }))); gl.scale.setScalar(1.1); g.add(gl);
    g.userData.ring = ring;
    this.scene.add(g);
    return g;
  }

  pickupObj(p) {
    const g = new THREE.Group(); const col = PICKUP_COLORS[p.k] || '#fff';
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), new THREE.MeshStandardMaterial({ color: col, emissive: new THREE.Color(col), emissiveIntensity: 1.2, roughness: 0.2, metalness: 0.3 }));
    gem.position.y = 0.9; g.add(gem); g.userData.gem = gem;
    const gl = new THREE.Sprite(new THREE.SpriteMaterial(addBlend({ map: glowTex(), color: new THREE.Color(col).multiplyScalar(1.5) }))); gl.scale.setScalar(1.8); gl.position.y = 0.9; g.add(gl);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.6, 32), new THREE.MeshBasicMaterial(addBlend({ color: new THREE.Color(col).multiplyScalar(2) }))); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; g.add(ring);
    this.scene.add(g);
    return g;
  }

  dispose(o) {
    if (!o) return;
    this.scene.remove(o);
    if (o.userData.line) { this.scene.remove(o.userData.line); o.userData.line.geometry.dispose(); }
    if (o.userData.endF) this.scene.remove(o.userData.endF);
    if (o.userData.rock) this.scene.remove(o.userData.rock);
    o.traverse((c) => { if (c.geometry && c.geometry !== this.boxGeo) c.geometry.dispose(); if (c.material && !this.isCached(c.material)) c.material.dispose(); });
  }
  // Remove everything a match left behind.
  clear() {
    this.impacts.clear();
    for(const d of this.doors)this.dispose(d.gate);this.doors.length=0;
    for (const map of [this.projectiles, this.beams, this.zones, this.drones, this.pickups]) { for (const o of map.values()) this.dispose(o); map.clear(); }
    for (const p of [this.rings, this.flashes, this.debris]) for (const m of p.items) m.visible = false;
    for (const L of this.lights) L.l.intensity = 0;
    for (const b of this.bolts) this.scene.remove(b);
    this.bolts = []; this.floaters = []; for (const p of [this.glow,this.smoke]) { p.count = p.i = 0; p.points.visible = false; }
  }
  isCached(m) { for (const v of this.matCache.values()) if (v === m) return true; return false; }

  sync(map, list, make, update, ctx) {
    const seen = new Set();
    for (const it of list) {
      seen.add(it.id);
      let o = map.get(it.id);
      if (!o) { o = make.call(this, it, ctx); map.set(it.id, o); }
      update.call(this, o, it, ctx);
    }
    for (const [id, o] of map) if (!seen.has(id)) { this.dispose(o); map.delete(id); }
  }

  // ---- per frame ------------------------------------------------------------------------------
  update(dt, snap, ctx, camera, viewH) {
    this.impacts.update(dt,camera);
    this.time += dt;
    for(let i=this.doors.length-1;i>=0;i--){
      const d=this.doors[i];d.t+=dt;
      if(d.t>=.78){this.dispose(d.gate);this.doors.splice(i,1);continue}
      d.gate.scale.setScalar(Math.min(1,d.t*13,(.78-d.t)*5));
      d.gate.userData.hinge.rotation.y=-1.9*Math.sin(d.t/.78*Math.PI);
    }
    const t = this.time;
    this.glow.mat.uniforms.scale.value = this.smoke.mat.uniforms.scale.value = viewH / (2 * Math.tan((camera.fov * Math.PI) / 360));
    if (snap) {
      this.sync(this.projectiles, snap.p, this.projectileObj, this.updateProjectile, ctx);
      this.sync(this.beams, snap.b, this.beamObj, this.updateBeam, ctx);
      this.sync(this.zones, snap.z, this.zoneObj, this.updateZone, ctx);
      this.sync(this.drones, snap.dr, this.droneObj, this.updateDrone, ctx);
      this.sync(this.pickups, snap.pu, this.pickupObj, this.updatePickup, ctx);
      this.statusFx(dt, snap, ctx);
    }
    this.glow.update(dt); this.smoke.update(dt);
    for (const m of this.rings.items) {
      if (!m.visible) continue;
      const u = m.userData; u.t += dt; const k = u.t / u.life;
      if (k >= 1) { m.visible = false; continue; }
      m.scale.setScalar(Math.max(0.01, u.r * (0.15 + 0.85 * (1 - Math.pow(1 - k, 3)))));
      m.material.opacity = 1 - k;
    }
    for (const s of this.flashes.items) {
      if (!s.visible) continue;
      const u = s.userData; u.t += dt; const k = u.t / u.life;
      if (k >= 1) { s.visible = false; continue; }
      s.scale.setScalar(u.size * (0.7 + 0.5 * k)); s.material.opacity = 1 - k * k;
    }
    for (const L of this.lights) { if (L.l.intensity <= 0) continue; L.t += dt; L.l.intensity = Math.max(0, L.peak * (1 - L.t / L.life)); }
    for (const m of this.debris.items) {
      if (!m.visible) continue;
      const u = m.userData; u.t += dt;
      if (u.t > u.life) { m.visible = false; continue; }
      u.v.y -= 22 * dt; m.position.addScaledVector(u.v, dt);
      if (m.position.y < m.scale.y / 2) { m.position.y = m.scale.y / 2; u.v.y *= -0.35; u.v.x *= 0.7; u.v.z *= 0.7; u.w.multiplyScalar(0.7); }
      m.rotation.x += u.w.x * dt; m.rotation.y += u.w.y * dt; m.rotation.z += u.w.z * dt;
      if (u.t > u.life - 0.3) m.scale.multiplyScalar(0.92);
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i]; b.userData.t += dt;
      b.visible = Math.random() > 0.2;
      if (b.userData.t > b.userData.life) { this.scene.remove(b); this.bolts.splice(i, 1); }
    }
    for (let i = this.floaters.length - 1; i >= 0; i--) { const f = this.floaters[i]; f.t += dt; if (f.t > f.life) this.floaters.splice(i, 1); }
  }

  updateProjectile(o, p, ctx) {
    o.position.set(p.x, p.y, p.z);
    const yaw = Math.atan2(p.vx, p.vz); o.rotation.y = yaw;
    const u = o.userData, c = u.col, core = u.core;
    if(u.signature)core.rotation.z=this.time*12;
    if (u.kind === 'rock' || u.kind === 'thrown') { core.rotation.x += 0.25; core.rotation.z += 0.13; }
    if (u.kind === 'spark') { core.rotation.set(Math.random() * 6, Math.random() * 6, 0); o.children[0].scale.setScalar(u.r * (4 + Math.random() * 3)); }
    if (u.kind === 'ice') core.rotation.z += 0.2;
    // trails
    const back = 0.2;
    const tx = p.x - Math.sin(yaw) * back, tz = p.z - Math.cos(yaw) * back;
    if (u.kind === 'rocket') { this.glow.spawn(tx, p.y, tz, rand(-0.5, 0.5), rand(-0.2, 0.5), rand(-0.5, 0.5), tmpC.set('#ff9a3c'), 0.25, 0.25, 0, 3); this.smoke.spawn(tx, p.y, tz, rand(-0.3, 0.3), rand(0, 0.6), rand(-0.3, 0.3), tmpC.set('#55555f'), 0.35, 0.7, 0, 2, 2); }
    else if (u.kind === 'rock') { if (Math.random() < 0.5) this.smoke.spawn(tx, p.y, tz, 0, 0.3, 0, tmpC.set('#4a4038'), 0.4, 0.5, 0, 2, 1.5); }
    else if (u.kind === 'tether') {
      const f = ctx.snap.f[p.s] || null;
      const line = u.line;
      if (line && f) { const pa = line.geometry.attributes.position; pa.setXYZ(0, f.x, 1.3 * (f.sc || 1), f.z); pa.setXYZ(1, p.x, p.y, p.z); pa.needsUpdate = true; }
      this.glow.spawn(p.x, p.y, p.z, rand(-1, 1), rand(-1, 1), rand(-1, 1), c, 0.15, 0.2, 0, 2);
    } else {
      const n = u.kind === 'droneShot' ? 1 : 2;
      for (let i = 0; i < n; i++) this.glow.spawn(tx + rand(-0.05, 0.05), p.y + rand(-0.05, 0.05), tz + rand(-0.05, 0.05), rand(-0.6, 0.6), rand(-0.6, 0.6), rand(-0.6, 0.6), c, u.r * (u.kind === 'droneShot' ? 0.8 : 1.4), 0.25, 0, 3);
      if (u.kind === 'spark' && Math.random() < 0.3) this.glow.spawn(p.x, p.y, p.z, rand(-4, 4), rand(-4, 4), rand(-4, 4), tmpC.set('#ffffff'), 0.08, 0.12, 0, 1);
    }
  }

  updateBeam(o, b) {
    const u = o.userData;
    const yaw = Math.atan2(b.dx, b.dz);
    o.position.set(b.x, b.y, b.z); o.rotation.set(0, yaw, 0);
    const wob = 1 + Math.sin(this.time * 50) * 0.06;
    u.outer.scale.set(b.r * 1.5 * wob, b.r * 1.5 * wob, Math.max(0.01, b.len));
    u.inner.scale.set(b.r * 0.55, b.r * 0.55, Math.max(0.01, b.len));
    if(u.twin){
      o.position.y+=.34;u.outer.scale.x=u.outer.scale.y=.115;
      u.inner.scale.x=u.inner.scale.y=.033;u.twin.scale.copy(u.inner.scale);
    }
    for (const m of u.mats) m.uniforms.time.value = this.time;
    u.startF.scale.setScalar(b.r * 6 * wob); u.startF.material.rotation += 0.1;
    const ex = b.x + b.dx * b.len, ez = b.z + b.dz * b.len;
    u.endF.position.set(ex, b.y, ez); u.endF.scale.setScalar(b.r * (b.cl ? 14 : 7) * wob); u.endF.material.rotation -= 0.13;
    for (let i = 0; i < (b.cl ? 6 : 3); i++) this.glow.spawn(ex, b.y, ez, rand(-6, 6), rand(-2, 6), rand(-6, 6), b.cl ? tmpC.set('#ffffff') : u.col, rand(0.12, 0.3), rand(0.2, 0.4), 6, 2);
  }

  updateZone(o, z, ctx) {
    const u = o.userData, t = this.time;
    const k = z.d ? Math.min(1, Math.max(0, z.t / z.d)) : 0;
    if (z.k === 'shockwave') {
      o.position.set(z.x, 0, z.z);
      const r = Math.max(0.1, z.r * (1 - Math.pow(1 - k, 2)));
      u.ring.scale.setScalar(r * 1.08); u.ring.material.opacity = 1 - k * 0.8;
      u.wall.scale.set(r, 1 - k * 0.7, r); u.wall.material.opacity = 0.4 * (1 - k);
      for (let i = 0; i < 4; i++) { const a = Math.random() * 6.28; this.smoke.spawn(z.x + Math.sin(a) * r, 0.1, z.z + Math.cos(a) * r, Math.sin(a) * 2, rand(0.5, 1.5), Math.cos(a) * 2, tmpC.set('#4a4238'), rand(0.5, 0.9), 0.5, 0, 2, 1.5); }
    } else if (z.k === 'gravity') {
      o.position.set(z.x, 0, z.z);
      const fade = Math.min(1, z.t * 4, (z.d - z.t) * 3);
      u.disc.scale.setScalar(z.r); u.disc.material.uniforms.time.value = t; u.disc.material.uniforms.fade.value = Math.max(0, fade);
      u.core.scale.setScalar(Math.max(0.01, fade) * (1 + Math.sin(t * 12) * 0.06));
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * 6.28, r = z.r * rand(0.6, 1);
        const px = z.x + Math.sin(a) * r, pz = z.z + Math.cos(a) * r;
        this.glow.spawn(px, rand(0.1, 1.6), pz, (z.x - px) * 1.6 + Math.cos(a) * 3, rand(-0.3, 0.3), (z.z - pz) * 1.6 - Math.sin(a) * 3, u.col, 0.16, 0.55, 0, 0.5);
      }
    } else if (z.k === 'field') {
      const f = ctx.snap.f[z.o];
      const x = f ? f.x : z.x, zz = f ? f.z : z.z;
      o.position.set(x, 0, zz);
      const fade = Math.min(1, z.t * 5, (z.d - z.t) * 4);
      const s = z.r * (0.9 + 0.1 * Math.min(1, z.t * 5));
      o.scale.set(s, 1, s);
      u.dome.material.uniforms.time.value = t; u.dome.material.uniforms.fade.value = Math.max(0, fade);
      u.arcT -= 1 / 60;
      if (u.arcT <= 0) {
        u.arcT = 0.07;
        const a = Math.random() * 6.28, a2 = a + rand(-1.2, 1.2), r = z.r * rand(0.5, 1);
        this.bolt(new THREE.Vector3(x, 1.0, zz), new THREE.Vector3(x + Math.sin(a2) * r, rand(0.1, 1.2), zz + Math.cos(a2) * r), { color: z.c, width: 0.045, life: 0.1, segs: 6, jitter: 0.35 });
      }
    } else if (z.k === 'strike') {
      const f = z.s === 'nova' ? ctx.snap.f[z.o] : null;
      const x = f ? f.x : z.x, zz = f ? f.z : z.z;
      o.position.set(x, 0, zz);
      const kk = z.t < 0 ? 0 : Math.min(1, z.t / Math.max(0.01, z.d));
      u.marker.visible = z.t >= 0;
      u.marker.scale.setScalar(z.r * (1.25 - 0.25 * kk)); u.marker.rotation.z = t * 2;
      u.marker.material.opacity = 0.35 + 0.65 * kk * (0.6 + 0.4 * Math.sin(t * 30 * kk));
      if (u.rock) {
        const left = z.d - z.t, fall = 0.55;
        u.rock.visible = z.t >= 0 && left < fall;
        if (u.rock.visible) {
          const q = 1 - left / fall;
          u.rock.position.set(x - 9 * (1 - q), 26 * (1 - q) + 0.4, zz + 5 * (1 - q)); u.rock.rotation.x += 0.2; u.rock.rotation.y += 0.13;
          this.glow.spawn(u.rock.position.x, u.rock.position.y, u.rock.position.z, rand(-1, 1), rand(0, 2), rand(-1, 1), tmpC.set('#ff8a3c'), 0.7, 0.35, 0, 1.5);
          this.smoke.spawn(u.rock.position.x, u.rock.position.y, u.rock.position.z, 0, 0.5, 0, tmpC.set('#3a2a22'), 1.2, 0.9, 0, 1, 1.5);
        }
      }
      if (u.pillar) { u.pillar.scale.set(z.r * 0.35 * kk, 6 * kk, z.r * 0.35 * kk); u.pillar.position.y = 3 * kk; u.pillar.material.opacity = 0.35 * kk; }
      if (z.s === 'lightning' && z.d - z.t < 0.06 && !u.struck) {
        u.struck = true;
        this.bolt(new THREE.Vector3(x + rand(-2, 2), 30, zz + rand(-2, 2)), new THREE.Vector3(x, 0, zz), { color: z.c || '#bfefff', width: 0.14, life: 0.22, segs: 14, jitter: 1.2 });
        this.flash(x, 1, zz, { size: 5, color: '#e8f6ff', life: 0.25, k: 3 });
        this.light(x, 3, zz, '#bfefff', 120, 0.25);
        ctx.arena.lightning();
      }
    } else if (z.k === 'portal') {
      const fade = Math.min(1, z.t * 3, (z.d - z.t) * 3);
      for (const key of ['a', 'b']) {
        const p = u[key], pt = z[key];
        if (!pt) continue;
        p.position.set(pt.x, 1.1, pt.z); p.rotation.y = t * 0.5 + (key === 'b' ? 1 : 0);
        p.scale.setScalar(Math.max(0.01, (z.r || 1) * fade));
        p.userData.inner.material.uniforms.time.value = t;
        if (Math.random() < 0.4) this.glow.spawn(pt.x + rand(-0.6, 0.6), rand(0.3, 2), pt.z + rand(-0.6, 0.6), 0, rand(0.5, 1.5), 0, u.col, 0.12, 0.6, 0, 1);
      }
    }
  }

  updateDrone(o, d) {
    o.position.set(d.x, d.y + Math.sin(this.time * 5 + o.id) * 0.08, d.z);
    o.userData.ring.rotation.z += 0.2;
  }
  updatePickup(o, p) {
    o.position.set(p.x, 0, p.z);
    const g = o.userData.gem; g.rotation.y += 0.05; g.position.y = 0.9 + Math.sin(this.time * 3) * 0.12;
    o.visible = p.t < 9 || Math.sin(this.time * 20) > 0; // blinks before it expires
  }

  // Lingering status visuals for each fighter: fire, regen, speed lines, rage, time dilation.
  statusFx(dt, snap, ctx) {
    snap.f.forEach((f, i) => {
      if (f.st === 'ko' && !f.burn) return;
      const h = 1.8 * (ctx.heightOf(i)) * (f.sc || 1);
      const move = f.st === 'attack' && MOVES[f.mv];
      if (move && dt > 0 && f.at >= move.startup*.55 && f.at <= move.startup+move.active) {
        const progress = (f.at-move.startup*.55)/(move.startup*.45+move.active);
        for (let j=0; j<8; j++) {
          const k = progress-j*.025;
          const yaw = f.face+(k-.5)*move.arc*(f.mv==='cross' ? -1 : 1);
          const y = f.mv==='sweep' ? .18 : f.mv==='uppercut' ? .3+k*.65 : .62;
          const r = move.reach*.78;
          this.glow.spawn(f.x+Math.sin(yaw)*r,f.y+y*h,f.z+Math.cos(yaw)*r,
            0,.2,0,ctx.glowColor(i),(move.heavy?.19:.12)*(1-j/9),.13,0,0);
        }
      }
      if (f.burn && Math.random() < 0.7) this.glow.spawn(f.x + rand(-0.3, 0.3), f.y + rand(0.2, h * 0.8), f.z + rand(-0.3, 0.3), rand(-0.3, 0.3), rand(1.5, 3), rand(-0.3, 0.3), tmpC.set(Math.random() < 0.5 ? '#ff8a3c' : '#ffd23f'), rand(0.2, 0.4), rand(0.3, 0.5), -1, 1);
      if (f.rg && Math.random() < 0.4) this.glow.spawn(f.x + rand(-0.5, 0.5), f.y + rand(0, 0.5), f.z + rand(-0.5, 0.5), 0, rand(1, 2), 0, tmpC.set('#7cff9b'), 0.18, 0.8, 0, 0.5);
      if (f.rage && Math.random() < 0.4) this.glow.spawn(f.x + rand(-0.4, 0.4), f.y + rand(0, h), f.z + rand(-0.4, 0.4), 0, rand(0.5, 1.5), 0, tmpC.set('#ff2a2a'), 0.25, 0.4, 0, 1);
      if (f.abs && Math.random() < 0.5) { const a = Math.random() * 6.28; this.glow.spawn(f.x + Math.sin(a) * 1.4, f.y + rand(0.3, 1.8), f.z + Math.cos(a) * 1.4, -Math.sin(a) * 3, 0, -Math.cos(a) * 3, tmpC.set('#8fb9c4'), 0.14, 0.45, 0, 0.5); }
      if (f.dil && Math.random() < 0.3) { const a = Math.random() * 6.28; this.glow.spawn(f.x + Math.sin(a) * 1, f.y + 2.2, f.z + Math.cos(a) * 1, Math.cos(a) * 1.2, -0.3, -Math.sin(a) * 1.2, tmpC.set('#9ab8ff'), 0.12, 0.7, 0, 0); }
      if (f.wet && Math.random() < 0.12) this.glow.spawn(f.x + rand(-0.3, 0.3), f.y + rand(0.3, h), f.z + rand(-0.3, 0.3), 0, -1, 0, tmpC.set('#58b6ff'), 0.06, 0.4, 9, 0);
      if (f.spd && (f.st === 'move' || f.st === 'attack') && Math.random() < 0.6) this.glow.spawn(f.x + rand(-0.3, 0.3), f.y + rand(0.2, h), f.z + rand(-0.3, 0.3), 0, 0, 0, ctx.glowColor(i), 0.12, 0.25, 0, 0);
      if (f.st === 'cast' && f.ult && f.at < f.ct) { const a = Math.random() * 6.28, r = rand(1.2, 2.2); this.glow.spawn(f.x + Math.sin(a) * r, f.y + rand(0, 2), f.z + Math.cos(a) * r, -Math.sin(a) * r * 2.5, rand(0, 1), -Math.cos(a) * r * 2.5, ctx.glowColor(i), 0.2, 0.4, 0, 0); }
      if (f.tr && Math.random() < 0.35) this.glow.spawn(f.x + rand(-0.4, 0.4), f.y + rand(0, h), f.z + rand(-0.4, 0.4), 0, rand(0.8, 2), 0, ctx.transformColor(i), 0.16, 0.5, 0, 0.5);
    });
  }
}

export const PICKUP_COLORS = { heal: '#7cff9b', energy: '#58b6ff', ult: '#e8b65c', rage: '#ff3333', haste: '#ffe14a' };
export const PICKUP_NAMES = { heal: '+HEALTH', energy: 'FULL ENERGY', ult: '+ULTIMATE', rage: 'RAGE', haste: 'HASTE' };
