// ARENA 1: GREEN VALLEY. A sunny meadow in a basin: rolling hills, cliffs to the north with a
// waterfall, a river curling round the east side, groves of trees, boulders and far mountains.
// The fighting floor is flat inside the simulation's radius; everything else is scenery.
// Breakable boulders and trees are the simulation's cover objects.
import * as THREE from 'three';
import { loadGLTF } from './character.js';
import {conditions} from '../data/climate.js';
import {Weather} from './weather.js';
import { lightLandscape } from './lighting.js';
import { TOON } from './toon.js';
import { propFilter } from './prop-visibility.js';

// Times of day. Everything here can be eased from one to the next while the game runs.
export const MOODS = {
  night: { label:'Moonlight',night:1,sunDir:[.32,.63,-.72],sun:'#a6c8ff',sunK:1.48,sky:'#87a3e2',ground:'#393457',hemi:.91,fog:'#334779',fogK:.006,
    zenith:'#09122e',horizon:'#415483',below:'#18203b',glow:'#c1d9ff',rim:'#b8ddff',rimK:.84,shadow:[.53,.62,.87],env:.24,bright:.84 },
  dawn: { label:'Dawn',sunDir:[.85,.22,.12],sun:'#ffb994',sunK:2.8,sky:'#beaadd',ground:'#725161',hemi:1.08,fog:'#eab6bb',fogK:.0067,
    zenith:'#5c75b8',horizon:'#ffc4a6',below:'#ad8690',glow:'#ffbf9c',rim:'#ffdbab',rimK:.68,shadow:[.64,.58,.8],env:.38,bright:1.24 },
  gold: { label: 'Golden hour', sunDir: [-0.86, 0.36, 0.2], sun: '#ffc583', sunK: 3.7, sky: '#c9d3ea', ground: '#6f6a3a', hemi: 0.95, fog: '#e3c8a4', fogK: 0.0052,
    zenith: '#5d8fc4', horizon: '#ffd3a8', below: '#c9b08c', glow: '#ffc08a', rim: '#ffd6a0', rimK: 0.6, shadow: [0.66, 0.63, 0.8], env: 0.5, bright: 1.75 },
  day: { label: 'Midday', sunDir: [-0.55, 0.62, 0.56], sun: '#fff0d6', sunK: 3.1, sky: '#c3ddff', ground: '#5f7537', hemi: 1.05, fog: '#b4d2ea', fogK: 0.0042,
    zenith: '#2f6fd0', horizon: '#b9d8f2', below: '#8fa889', glow: '#ffdc9e', rim: '#ffeecc', rimK: 0.35, shadow: [0.62, 0.66, 0.86], env: 0.5, bright: 1.35 },
  dusk: { label: 'Dusk', sunDir: [-0.9, 0.2, -0.1], sun: '#ff9c66', sunK: 2.7, sky: '#9aa6d6', ground: '#4b4a3c', hemi: 1.0, fog: '#b79ba6', fogK: 0.0062,
    zenith: '#2c437c', horizon: '#eba27c', below: '#7a6a66', glow: '#ff9d6a', rim: '#ffb98c', rimK: 0.7, shadow: [0.62, 0.6, 0.86], env: 0.42, bright: 1.45 },
};
const moodOf = (m) => ({ night:m.night||0, dir: new THREE.Vector3(...m.sunDir).normalize(), sun: new THREE.Color(m.sun), sky: new THREE.Color(m.sky), ground: new THREE.Color(m.ground), fog: new THREE.Color(m.fog),
  zenith: new THREE.Color(m.zenith), horizon: new THREE.Color(m.horizon), below: new THREE.Color(m.below), glow: new THREE.Color(m.glow), rim: new THREE.Color(m.rim),
  shadow: new THREE.Color(...m.shadow), sunK: m.sunK, hemi: m.hemi, fogK: m.fogK, rimK: m.rimK, env: m.env, bright: m.bright });

const keyframes=Object.fromEntries(Object.entries(MOODS).map(([name,m])=>[name,moodOf(m)]));
function blendMood(m,a,b,k){
  for(const key in b){
    if(b[key].isColor)m[key].copy(a[key]).lerp(b[key],k);
    else if(key==='dir')m.dir.copy(a.dir).lerp(b.dir,k).normalize();
    else m[key]=a[key]+(b[key]-a[key])*k;
  }
}

// The rock the menu fighters stand on, at the south-west edge of the meadow. Behind it lie the
// arena, the cliffs and the waterfall. Scenery keeps clear
// of it, of the view behind it and of where the menu camera stands.
export const STAGE = { x: -15, z: 21, r: 3.1, top: 2.1, face: -0.584 };
const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
function stageClear(x, z, tall) {
  const S = STAGE, d = Math.hypot(x - S.x, z - S.z);
  if (d < S.r + (tall ? 5.5 : 0.6)) return false;
  const fx = Math.sin(S.face), fz = Math.cos(S.face);
  if (segDist(x, z, S.x, S.z, S.x + fx * 13, S.z + fz * 13) < (tall ? 6 : 2.6)) return false; // the camera's side
  return !(tall && segDist(x, z, S.x, S.z, 20, -31) < 7.5); // the view to the waterfall
}

// ---- small deterministic helpers --------------------------------------------------------------
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, oct = 5) { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f); n += a; a *= 0.5; f *= 2.03; } return s / n; }
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// The river: a polyline from the waterfall pool round the east side and away to the south-west.
const RIVER = [[30, -47], [30, -36], [35, -24], [37, -10], [36, 4], [38, 16], [33, 29], [22, 41], [6, 50], [-14, 60], [-36, 78], [-58, 104], [-80, 140], [-104, 190], [-130, 260]];
function riverDist(x, z) {
  let best = 1e9, along = 0, acc = 0, bestAlong = 0;
  for (let i = 0; i < RIVER.length - 1; i++) {
    const [ax, az] = RIVER[i], [bx, bz] = RIVER[i + 1];
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz, L = Math.sqrt(L2);
    let t = ((x - ax) * dx + (z - az) * dz) / L2; t = Math.max(0, Math.min(1, t));
    const px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < best) { best = d; bestAlong = acc + t * L; }
    acc += L;
  }
  along = bestAlong;
  return { d: best, along };
}
// The dirt path: from the south-west meadow through the arena to the river ford in the east.
const PATH = [[-70, 40], [-44, 26], [-22, 12], [-6, 3], [8, -4], [22, -8], [33, -9]];
function pathDist(x, z) {
  let best = 1e9;
  for (let i = 0; i < PATH.length - 1; i++) {
    const [ax, az] = PATH[i], [bx, bz] = PATH[i + 1];
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
    let t = ((x - ax) * dx + (z - az) * dz) / L2; t = Math.max(0, Math.min(1, t));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

// Terrain height. Flat for the fight, then meadow swells, hills, the northern cliffs and the
// mountain range far away.
// What a foot lands on, for the sound of the step.
export const groundKind = (x, z) => (riverDist(x, z).d < 4 ? 'water' : pathDist(x, z) < 1.9 ? 'dirt' : 'grass');
export function heightAt(x, z, R = 19) {
  const r = Math.hypot(x, z);
  let h = 0;
  h += sstep(R + 2, R + 12, r) * (fbm(x * 0.06 + 3, z * 0.06 - 7, 3) - 0.35) * 1.6;      // meadow swells
  h += sstep(R + 10, 75, r) * (3 + fbm(x * 0.018, z * 0.018, 4) * 16);                       // hills
  const north = sstep(0.2, 0.85, -z / Math.max(1, r));                                        // cliff arc to the north
  h += north * sstep(R + 18, R + 27, r) * (17 + fbm(x * 0.05, z * 0.05, 3) * 9);
  const m = sstep(170, 420, r);                                                               // mountains
  if (m > 0) { const ridge = 1 - Math.abs(fbm(x * 0.004 + 11, z * 0.004 + 5, 5) * 2 - 1); h += m * (60 + ridge * ridge * 230); }
  // river channel
  const rv = riverDist(x, z);
  const bank = 1 - sstep(3.2, 8.5, rv.d);
  if (bank > 0) h = lerp(h, Math.min(h, -1.6 - sstep(0, 4, 4 - rv.d) * 0.6), bank);
  return h;
}

// ---- shaders ------------------------------------------------------------------------------------
const NOISE_GLSL = /* glsl */`
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),u.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),u.x), u.y); }
float fbm5(vec2 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+vec2(1.7,9.2); a*=.5; } return s/0.97; }
float fbm3(vec2 p){ float s=0., a=.5; for(int i=0;i<3;i++){ s+=a*vn(p); p=p*2.03+vec2(1.7,9.2); a*=.5; } return s/0.875; }
`;

function makeSky(sunDir) {
  const uniforms = {
    uNight:{value:0}, uStorm:{value:0}, uSun: { value: sunDir.clone() }, uTime: { value: 0 },
    uGlow: { value: new THREE.Color(1.0, 0.86, 0.62) }, uZenith: { value: new THREE.Color('#2f6fd0') }, uHorizon: { value: new THREE.Color('#b9d8f2') }, uGround: { value: new THREE.Color('#8fa889') },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */`
      uniform float uNight,uStorm; uniform vec3 uSun; uniform float uTime; uniform vec3 uGlow; uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uGround;
      varying vec3 vDir;
      ${NOISE_GLSL}
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.5));
        col = mix(col, uGround, (1.0-smoothstep(-0.08,0.0,h)));
        if(uNight>.01 && h>.06){
          vec2 st=d.xz/(h+.55)*63.;
          float star=step(.968,h21(floor(st)))*(1.-smoothstep(.025,.17,length(fract(st)-.5)));
          col+=vec3(.79,.86,1.)*star*uNight*(1.-uStorm)*smoothstep(.06,.32,h);
        }
        float sd = max(dot(d, normalize(uSun)), 0.0);
        col += uGlow * pow(sd, 10.0) * 0.35 + mix(uGlow, vec3(1.0), 0.6) * smoothstep(0.99955, 0.9998, sd) * 6.0 * (1.-.94*uStorm);
        col += uGlow * pow(sd, 3.0) * 0.12 * (1.0 - clamp(h * 1.6, 0.0, 1.0));
        if (h > 0.0) {
          vec2 p = d.xz / (h + 0.09) * 0.9 + uTime * vec2(0.006, 0.0025);
          float n = fbm5(p * 1.4);
          float n2 = fbm3(p * 1.4 + normalize(uSun.xz) * 0.06);
          float cov = smoothstep(0.5, 0.78, n+uStorm*.26) * smoothstep(0.0, 0.18, h);
          float shade = clamp(0.72 + (n - n2) * 4.0, 0.5, 1.15);
          vec3 cc = mix(vec3(0.62, 0.68, 0.8), vec3(1.0, 0.99, 0.97), shade);
          cc = mix(cc, cc * mix(uHorizon, vec3(1.0), 0.35) * 1.12, 0.75);
          cc += uGlow * pow(sd, 5.0) * 0.4;
          cc *= mix(vec3(1.),vec3(.092,.14,.26),uNight)*(1.-uStorm*.5);
          col = mix(col, cc, cov * 0.95);
          // thin high streaks
          float s = smoothstep(0.62, 0.8, fbm3(vec2(p.x * 0.35, p.y * 3.0) + 20.0)) * 0.25 * smoothstep(0.1, 0.5, h);
          col = mix(col, vec3(1.0), s*(1.-uNight));
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
  sky.scale.setScalar(1500); sky.frustumCulled = false; sky.renderOrder = 100;
  return sky;
}

// Grey detail noise multiplied into the terrain colours so close ground does not look flat.
function detailTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n = fbm(x / 16, y / 16, 4) * 0.6 + vnoise(x / 3, y / 3) * 0.4;
    const v = Math.floor(200 + (n - 0.5) * 90);
    const i = (y * S + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function softDisc(inner = '#ffffff') {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, inner); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const C = (h) => new THREE.Color(h);
const GRASS_A = C('#55803a'), GRASS_B = C('#7d9e45'), GRASS_DRY = C('#a9a957'), DIRT = C('#9a7a52'), DIRT2 = C('#b39467'), ROCK = C('#8b8579'), ROCK2 = C('#6f6a62'), SAND = C('#c7b58a'), SNOW = C('#f2f5f8'), MUD = C('#5e5440');

function buildTerrain(size, seg, R, sinkInside = 0) {
  const geo = new THREE.PlaneGeometry(size, size, seg, seg); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, n = pos.count;
  for (let i = 0; i < n; i++) { const x = pos.getX(i), z = pos.getZ(i); let h = heightAt(x, z, R); const inside = sinkInside - Math.max(Math.abs(x), Math.abs(z)); if (sinkInside && inside > 0) h -= 0.6 + Math.min(1, inside / 26) * 22; pos.setY(i, h); } // the coarse distant ground must stay well under the detailed one, or it shows through the cliffs
  geo.computeVertexNormals();
  const nor = geo.attributes.normal, col = new Float32Array(n * 3), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), r = Math.hypot(x, z);
    const slope = 1 - nor.getY(i);
    const nn = fbm(x * 0.05, z * 0.05, 3), fine = vnoise(x * 0.4, z * 0.4);
    c.copy(GRASS_A).lerp(GRASS_B, sstep(0.35, 0.7, nn)).lerp(GRASS_DRY, sstep(0.68, 0.85, fbm(x * 0.02 + 40, z * 0.02, 3)) * 0.6);
    // worn ground in the fighting area and along the path
    const worn = (1 - sstep(2, 8, r)) * sstep(0.45, 0.7, fbm(x * 0.25, z * 0.25, 3)) * 0.8;
    const pd = pathDist(x, z), path = (1 - sstep(1.2, 2.6 + fine * 1.4, pd));
    c.lerp(DIRT, Math.max(worn, path * 0.92)).lerp(DIRT2, path * fine * 0.4);
    // rock on steep slopes, sand and mud by the water, snow high up
    c.lerp(ROCK, sstep(0.22, 0.42, slope)).lerp(ROCK2, sstep(0.5, 0.7, slope) * 0.6);
    const rv = riverDist(x, z).d;
    c.lerp(SAND, (1 - sstep(4.5, 8, rv)) * 0.8).lerp(MUD, (1 - sstep(2.5, 4.5, rv)) * 0.6);
    c.lerp(SNOW, sstep(150, 190, y + nn * 30) * sstep(0.1, 0.0, slope - 0.45));
    // Broad pools of shade beyond the centre keep the combat floor bright.
    const shade=sstep(6,28,r)*sstep(.27,.71,nn);
    c.r*=1-.36*shade; c.g*=1-.29*shade; c.b*=1-.13*shade;
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

// Wind for vegetation: displacement grows with height above the root, gusts travel across.
const WIND_GLSL = /* glsl */`
uniform float uTime; uniform vec3 uPush[6];
vec3 windAt(vec3 root, float k){
  float g = sin(uTime * 1.3 + root.x * 0.11 + root.z * 0.07) * 0.5 + 0.5;
  float w = sin(uTime * 2.4 + root.x * 0.6 + root.z * 0.4) * 0.6 + sin(uTime * 4.1 + root.z * 0.9) * 0.25;
  return vec3(0.7, 0.0, 0.45) * (w + g * 1.2) * k;
}`;
export const WIND = { uTime: { value: 0 }, uPush: { value: Array.from({ length: 6 }, () => new THREE.Vector3(999, 0, 999)) } };

function grassMaterial() {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = WIND.uTime; sh.uniforms.uPush = WIND.uPush;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + WIND_GLSL + '\nvarying float vT; varying vec3 vTint;')
      .replace('#include <project_vertex>', `
        vT = clamp(position.y, 0.0, 1.0);
        vec4 mvPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition;
        vec3 root = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        #else
        vec3 root = vec3(0.0);
        #endif
        float k = vT * vT;
        mvPosition.xyz += windAt(root, k * 0.12);
        for (int i = 0; i < 6; i++) {
          vec2 d = root.xz - uPush[i].xz; float dist = length(d);
          float s = (1.0 - smoothstep(0.3, 1.3, dist)) * step(uPush[i].y, 2.0);
          mvPosition.xz += normalize(d + 1e-4) * s * k * 0.45; mvPosition.y -= s * k * 0.25;
        }
        #ifdef USE_INSTANCING_COLOR
        vTint = instanceColor;
        #else
        vTint = vec3(1.0);
        #endif
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vT; varying vec3 vTint;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = mix(vec3(0.17, 0.3, 0.09), vec3(0.5, 0.64, 0.25), pow(vT, 0.9)) * vTint;`)
      // both sides of a blade take the light from above; flipping the normal made every other blade black
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  m.customProgramCacheKey = () => 'grass';
  return m;
}
function bladeGeometry(simple) {
  // a clump of tapered, slightly curved blades; normals point up so a field shades softly
  // like painted grass
  const P = [], I = [], rand = rng(9);
  const B = 5;
  for (let b = 0; b < B; b++) {
    const a = rand() * Math.PI * 2, r = b ? 0.05 + rand() * 0.1 : 0, ox = Math.sin(a) * r, oz = Math.cos(a) * r;
    const rot = rand() * Math.PI, c = Math.cos(rot), sn = Math.sin(rot), hgt = 0.7 + rand() * 0.45, lean = (rand() - 0.3) * 0.18, w = 0.032 + rand() * 0.014;
    const base = P.length / 3;
    const pt = (x, y, z) => { P.push(ox + x * c - z * sn, y * hgt, oz + x * sn + z * c); };
    if(simple){
      // Keep five blades per clump and compensate for the narrower triangular tip.
      pt(-w*1.2,0,0); pt(w*1.2,0,0); pt(0,1,lean);
      I.push(base,base+1,base+2);
      continue;
    }
    pt(-w, 0, 0); pt(w, 0, 0); pt(-w * 0.75, 0.4, lean * 0.3); pt(w * 0.75, 0.4, lean * 0.3); pt(-w * 0.4, 0.75, lean * 0.7); pt(w * 0.4, 0.75, lean * 0.7); pt(0, 1, lean);
    I.push(base, base + 1, base + 2, base + 2, base + 1, base + 3, base + 2, base + 3, base + 4, base + 4, base + 3, base + 5, base + 4, base + 5, base + 6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: P.length / 3 }, () => [0, 1, 0]).flat(), 3));
  g.setIndex(I);
  return g;
}

// Sway for tree and bush materials from the nature kit.
function swayMaterial(src, amount) {
  const m = src.clone();
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = WIND.uTime; sh.uniforms.uPush = WIND.uPush;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + WIND_GLSL)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        vec3 root = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        #else
        vec3 root = vec3(0.0);
        #endif
        float hk = max(0.0, transformed.y) * ${amount.toFixed(4)};
        transformed += windAt(root, hk * hk) + vec3(sin(uTime * 3.1 + transformed.x * 2.0 + root.x), 0.0, cos(uTime * 2.7 + transformed.z * 2.0)) * hk * 0.08;`);
  };
  m.customProgramCacheKey = () => 'sway' + amount;
  return m;
}

// The rock texture is half moss: scaled up into cliffs that reads as a green wall, so turn
// most of the green into warm grey stone (amount 0..1).
function demoss(src, amount) {
  const m = src.clone();
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 c = diffuseColor.rgb; float l = dot(c, vec3(0.3, 0.59, 0.11));
        float green = clamp((c.g - max(c.r, c.b)) * 9.0, 0.0, 1.0);
        diffuseColor.rgb = mix(c, vec3(l) * vec3(1.12, 1.03, 0.9) * 1.25, green * ${amount.toFixed(2)}); }`);
  };
  m.customProgramCacheKey = () => 'demoss' + amount;
  return m;
}

// ---- the arena ------------------------------------------------------------------------------
import { GroundDamage, updateCover } from './destruction.js';
import { field } from './fields.js';
export class Valley {
  landscape(id='valley'){
    if((this.field?.id||'valley')===id)return;
    this.damage.clear();
    this.field?.dispose();
    this.field=id==='valley'?null:field(this.scene,id);
    for(const o of this.group.children)if(!o.isLight && o!==this.sun.target){
      if(this.field){o.userData.fieldHidden=true;o.visible=false}
      else if(o.userData.fieldHidden){o.visible=true;delete o.userData.fieldHidden}
    }
    if(!this.field)this.reset();
    this.applyMood();
    if(this.renderer)this.cubeCam.update(this.renderer,this.skyScene);
  }
  constructor(scene, arena, q, renderer) {
    this.scene = scene; this.def = arena; this.q = q; this.R = arena.radius || 19;
    this.group = new THREE.Group(); scene.add(this.group);
    if (!q.shadows) this.propFilter = propFilter(THREE);
    this.calm = false; this.time = 0; this.disposed = false;
    this.rand = rng(1234);
    // sun: warm mid-afternoon light from the south-west
    this.mood = moodOf(MOODS.gold); this.moodTo = this.mood; this.moodName = 'gold';
    this.sunDir = this.mood.dir.clone();
    this.weather=new Weather(scene,q);
    this.buildLights();
    this.renderer = renderer;
    this.buildSky(renderer);
    scene.fog = new THREE.FogExp2(new THREE.Color('#b4d2ea'), 0.0042);
    this.buildGround();
    this.buildGrass();
    this.buildWater();
    this.buildBirds();
    this.buildMotes();
    this.damage = new GroundDamage(scene);
    this.covers = [];
    this.applyMood();
    this.ready = this.loadProps().catch((e) => console.warn('valley props', e));
  }

  // The sky shader (gradient, sun, three layers of cloud noise) is costly per pixel, so it is
  // rendered into a cube map that the scene uses as its background. Clouds drift slowly: one
  // face is re-rendered every few frames.
  buildSky(renderer) {
    this.sky = makeSky(this.sunDir); this.sky.scale.setScalar(10);
    this.skyScene = new THREE.Scene(); this.skyScene.add(this.sky);
    this.skyRT = new THREE.WebGLCubeRenderTarget(this.q.pixelRatio > 1 ? 512 : this.q.pixelRatio < 1 ? 192 : 384, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.cubeCam = new THREE.CubeCamera(0.1, 100, this.skyRT);
    this.skyFace = 0; this.skyTick = 0;
    if (renderer) this.cubeCam.update(renderer, this.skyScene);
    this.scene.background = this.skyRT.texture;
  }

  // Ease the light to another time of day (seconds; 0 changes it at once).
  setMood(name, seconds = 2.5) {
    const m = MOODS[name] || MOODS.gold; if (this.moodName === name) return;
    this.moodName = name; this.moodFrom = { ...this.mood, dir: this.mood.dir.clone() };
    for (const k in this.moodFrom) if (this.moodFrom[k]?.isColor) this.moodFrom[k] = this.moodFrom[k].clone();
    this.mood = { ...this.moodFrom, dir: this.moodFrom.dir.clone() };
    for (const k in this.mood) if (this.mood[k]?.isColor) this.mood[k] = this.mood[k].clone();
    this.moodTo = moodOf(m); this.moodT = 0; this.moodDur = Math.max(0.001, seconds);
    if (seconds <= 0) { this.stepMood(1); this.cubeCam.update(this.renderer, this.skyScene); }
  }
  stepMood(dt) {
    if (!this.moodFrom) return;
    this.moodT = Math.min(1, this.moodT + dt / this.moodDur);
    const k = this.moodT * this.moodT * (3 - 2 * this.moodT), a = this.moodFrom, b = this.moodTo, m = this.mood;
    blendMood(m,a,b,k);
    if (this.moodT >= 1) this.moodFrom = null;
    this.applyMood();
  }
  applyMood() {
    const m = this.mood, u = this.sky.material.uniforms;
    this.sunDir.copy(m.dir); this.sun.color.copy(m.sun); this.sun.intensity = m.sunK;
    this.hemi.color.copy(m.sky); this.hemi.groundColor.copy(m.ground); this.hemiK = m.hemi; this.hemi.intensity = m.hemi;
    this.scene.backgroundIntensity = m.bright; this.scene.fog.color.copy(m.fog).multiplyScalar(0.5 + m.bright * 0.5); this.scene.fog.density = m.fogK; this.scene.environmentIntensity = m.env;
    u.uSun.value.copy(m.dir); u.uGlow.value.copy(m.glow); u.uZenith.value.copy(m.zenith); u.uHorizon.value.copy(m.horizon); u.uGround.value.copy(m.below);
    TOON.rimColor.value.copy(m.rim); TOON.rimStrength.value = m.rimK; TOON.shadowTint.value.copy(m.shadow);
    lightLandscape(this, TOON);
    // Fade the daylight-specific palette at night, keeping silhouettes readable.
    const dark=m.night, rain=this.climate?.strength||0;
    u.uNight.value=dark;u.uStorm.value=rain;
    u.uZenith.value.lerp(m.zenith,dark).lerp(this.weather.haze,rain*.46);
    u.uHorizon.value.lerp(m.horizon,dark).lerp(this.weather.haze,rain*.72);
    u.uGround.value.lerp(m.below,dark);
    this.scene.fog.color.lerp(m.fog,dark).lerp(this.weather.haze,rain*.75);
    this.scene.fog.density*=1+rain*1.25;
    this.sun.color.lerp(m.sun,dark);
    this.sun.intensity*=1-rain*.39;
    this.hemi.color.lerp(m.sky,dark);
    this.hemi.groundColor.lerp(m.ground,dark*.8);
    this.scene.backgroundIntensity*=1-rain*.24;
  }

  endWeather(){
    if(!this.climate)return;
    this.climate=null;
    this.weather.mesh.visible=false;
    this.moodName='';
    this.setMood('gold',0);
  }

  syncWeather(snap,scale=1,clock=snap?.t){
    if(!Number.isInteger(snap?.wx)||!Number.isFinite(snap.t))return;
    const old=this.climate, next=conditions(snap.wx,clock);
    this.climate=next;
    this.moodFrom=null;
    this.moodName='cycle';
    blendMood(this.mood,keyframes[next.from],keyframes[next.to],next.mix);
    this.weather.update(this.field?.id||'valley',next,scale);
    this.applyMood();
    this.sky.material.uniforms.uTime.value=next.time;
    // Refresh all six faces after a time cut. During play amortize the sky
    // across frames using the usual cube camera.
    if(this.renderer&&(!old||Math.abs(next.time-old.time)>1))
      this.cubeCam.update(this.renderer,this.skyScene);
  }

  refreshSky() {
    const r = this.renderer; if (!r || (this.skyTick++ & (this.moodFrom ? 0 : 3))) return;
    const prev = r.getRenderTarget(), face = this.skyFace = (this.skyFace + 1) % 6;
    r.setRenderTarget(this.skyRT, face); r.render(this.skyScene, this.cubeCam.children[face]);
    r.setRenderTarget(prev);
  }

  // An environment map rendered from the sky, for the PBR scenery and the characters' eyes.
  makeEnvironment(renderer) {
    const s = new THREE.Scene(); const sky = makeSky(this.sunDir); sky.scale.setScalar(10); s.add(sky);
    for (const k of ['uGlow', 'uZenith', 'uHorizon', 'uGround']) sky.material.uniforms[k].value.copy(this.sky.material.uniforms[k].value);
    s.add(new THREE.Mesh(new THREE.CircleGeometry(9, 32).rotateX(-Math.PI / 2).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: '#5d7d3a' })));
    const pm = new THREE.PMREMGenerator(renderer); const env = pm.fromScene(s, 0.02).texture; pm.dispose();
    sky.geometry.dispose(); sky.material.dispose();
    return env;
  }

  buildLights() {
    const q = this.q;
    const sun = this.sun = new THREE.DirectionalLight('#fff0d6', 3.1);
    sun.position.copy(this.sunDir).multiplyScalar(60); sun.target.position.set(0, 0, 0);
    sun.castShadow = q.shadows > 0;
    if (sun.castShadow) {
      sun.shadow.mapSize.set(q.shadows, q.shadows);
      const S = 34; Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 5, far: 160 });
      sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035; sun.shadow.radius = 2.5;
    }
    this.group.add(sun, sun.target);
    this.hemi = new THREE.HemisphereLight('#c3ddff', '#5f7537', 1.05); this.group.add(this.hemi);
  }

  buildGround() {
    const q = this.q;
    const det = this.detail = detailTexture(); det.repeat.set(160, 160);
    const mat = this.groundMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, map: det });
    // Steep ground is textured from the side and gets uneven layers, so cliffs read as rock, not as
    // the meadow's texture pulled downwards.
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGP; varying vec3 vGN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGP = position; vGN = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGP; varying vec3 vGN;').replace('#include <map_fragment>', `
        vec3 gn = normalize(vGN); float steep = 1.0 - smoothstep(0.52, 0.80, gn.y); vec3 flatC = texture2D(map, vMapUv).rgb;
        if (steep > 0.0) {
          vec2 wuv = abs(gn.x) > abs(gn.z) ? vGP.zy : vGP.xy; vec3 a = texture2D(map, wuv * 0.16).rgb, b = texture2D(map, wuv.yx * vec2(0.031, 0.043)).rgb;
          float wob = (b.r - 0.6) * 5.0 + sin(wuv.x * 0.21) * 0.7, y = vGP.y * 0.62 + wob, l = fract(y), band = smoothstep(0.0, 0.1, l) * (1.0 - smoothstep(0.82, 1.0, l) * 0.55), tone = fract(sin(floor(y) * 12.99) * 43.7);
          vec3 rock = a * mix(0.72, 1.18, b.g * 1.25 - 0.2) * mix(0.5, 1.0, band) * mix(0.84, 1.12, tone); flatC = mix(flatC, rock * vec3(1.02, 1.0, 0.97), steep);
        }
        diffuseColor.rgb *= flatC;`);
    };
    const near = buildTerrain(320, q.terrainSeg || 256, this.R);
    const nearMesh = new THREE.Mesh(near, mat); nearMesh.receiveShadow = true; this.group.add(nearMesh);
    const farMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
    const far = new THREE.Mesh(buildTerrain(2400, q.pixelRatio < 1 ? 88 : 168, this.R, 158), farMat); far.receiveShadow = false; far.userData.noAO = true; this.group.add(far);
    this.groundMeshes = [nearMesh, far];
  }

  buildGrass() {
    const q = this.q, N = q.grass ?? 90000, R = this.R;
    if (!N) return;
    const geo = bladeGeometry(q.pixelRatio<1), mat = this.grassMat = grassMaterial();
    const all = [];
    const m = new THREE.Matrix4(), qt = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
    const rand = rng(77); let k = 0, tries = 0;
    while (k < N && tries < N * 4) {
      tries++;
      // denser near the arena, thinning out to 70 m
      const r = Math.pow(rand(), 0.8) * 58, a = rand() * Math.PI * 2;
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      const rv = riverDist(x, z).d; if (rv < 6.5) continue;
      if (Math.hypot(x - STAGE.x, z - STAGE.z) < STAGE.r - 0.35) continue; // under the stage rock
      const pd = pathDist(x, z); if (pd < 1.6 && rand() < 0.85) continue;
      if (r < 7 && fbm(x * 0.25, z * 0.25, 3) > 0.5 && rand() < 0.8) continue; // worn centre
      const h = heightAt(x, z, R);
      if (h > 9) continue; // not on the cliffs
      const tall = r < R - 1 ? 0.13 + rand() * 0.1 + sstep(R - 6, R - 1, r) * 0.12 : 0.3 + rand() * 0.45 * sstep(R - 1, R + 10, r);
      p.set(x, h - 0.02, z); qt.setFromAxisAngle(up, rand() * Math.PI * 2);
      const wide = 0.9 + rand() * 0.5;
      s.set(wide, tall, wide);
      m.compose(p, qt, s);
      const v = fbm(x * 0.05, z * 0.05, 3);
      col.setRGB(0.85 + v * 0.3, 0.9 + v * 0.2, 0.75 + rand() * 0.2);
      // sector by angle, with the blades inside the arena in a chunk of their own
      const key = r < R + 2 ? 8 : Math.floor((a / (Math.PI * 2)) * 8) % 8;
      all.push([key, m.clone(), col.clone()]);
      k++;
    }
    const grass = this.grass = new THREE.Group(); grass.userData.noAO = true;
    for (let key = 0; key <= 8; key++) {
      const part = all.filter((e) => e[0] === key); if (!part.length) continue;
      const mesh = new THREE.InstancedMesh(geo, mat, part.length);
      part.forEach((e, i) => { mesh.setMatrixAt(i, e[1]); mesh.setColorAt(i, e[2]); });
      mesh.receiveShadow = true; mesh.castShadow = false;
      mesh.computeBoundingSphere(); mesh.boundingSphere.radius += 1.5; // room for the wind sway
      grass.add(mesh);
    }
    this.group.add(grass);
  }

  buildWater() {
    // river ribbon following the polyline, slightly below the banks
    const pts = RIVER.map(([x, z]) => new THREE.Vector3(x, 0, z));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.3);
    const S = 260, W = 6.4, P = [], U = [], I = [];
    let along = 0, prev = null;
    for (let i = 0; i <= S; i++) {
      const t = i / S, c = curve.getPointAt(t), tan = curve.getTangentAt(t);
      const nx = -tan.z, nz = tan.x;
      if (prev) along += c.distanceTo(prev); prev = c;
      const w = W * (0.85 + 0.3 * Math.sin(t * 17));
      P.push(c.x + nx * w, -0.55, c.z + nz * w, c.x - nx * w, -0.55, c.z - nz * w);
      U.push(along / 8, 0, along / 8, 1);
      if (i < S) { const b = i * 2; I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I); geo.computeVertexNormals();
    const mat = this.waterMat = new THREE.MeshStandardMaterial({ color: '#2f7f95', roughness: 0.08, metalness: 0.0, transparent: true, opacity: 0.88, envMapIntensity: 1.2 });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = WIND.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vUv2;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvUv2 = uv;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uTime; varying vec2 vUv2;\n' + NOISE_GLSL)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec2 fp = vec2(vUv2.x * 6.0 - uTime * 0.9, vUv2.y * 3.0);
          float e = 0.05; float n0 = fbm5(fp), nx = fbm5(fp + vec2(e, 0.0)), ny = fbm5(fp + vec2(0.0, e));
          normal = normalize(normal + (vec3((n0 - nx), 0.0, (n0 - ny)) / e) * 0.08 * mat3(viewMatrix));`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float edge = min(vUv2.y, 1.0 - vUv2.y);
          float foam = (1.0 - smoothstep(0.02, 0.12, edge)) * (0.5 + 0.5 * fbm5(vec2(vUv2.x * 12.0 - uTime * 1.2, vUv2.y * 20.0)));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.97, 1.0), foam * 0.8);
          diffuseColor.rgb = mix(diffuseColor.rgb * 0.75, diffuseColor.rgb, smoothstep(0.0, 0.35, edge));`);
    };
    const river = new THREE.Mesh(geo, mat); river.receiveShadow = true; this.group.add(river);

    // waterfall from the cliff above the pool
    const fallMat = this.fallMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]),
      vertexShader: '#include <fog_pars_vertex>\nvarying vec2 vUv; void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition; \n#include <fog_vertex>\n }',
      fragmentShader: `#include <fog_pars_fragment>
        uniform float uTime; varying vec2 vUv; ${NOISE_GLSL}
        void main(){
          float streak = fbm5(vec2(vUv.x * 14.0, vUv.y * 2.0 + uTime * 2.2));
          float fine = vn(vec2(vUv.x * 60.0, vUv.y * 8.0 + uTime * 5.0));
          vec3 c = mix(vec3(0.55, 0.78, 0.88), vec3(0.97, 0.99, 1.0), smoothstep(0.35, 0.75, streak * 0.7 + fine * 0.4));
          float a = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x) * (0.78 + 0.22 * streak);
          a *= smoothstep(0.0, 0.05, vUv.y);
          gl_FragColor = vec4(c, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    const fallTop = heightAt(31, -56, this.R) + 1;
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(7, fallTop + 1.5, 1, 8), fallMat);
    fall.position.set(30.5, (fallTop - 1.5) / 2, -50.5); fall.lookAt(0, fall.position.y, 0);
    this.group.add(fall); this.fall = fall;
    // pool and mist at its foot
    const pool = new THREE.Mesh(new THREE.CircleGeometry(7.5, 40).rotateX(-Math.PI / 2), mat);
    pool.position.set(30, -0.5, -46); this.group.add(pool);
    const mistTex = softDisc('rgba(255,255,255,0.9)');
    this.mist = [];
    for (let i = 0; i < (this.q.shadows ? 14 : 6); i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTex, transparent: true, opacity: 0.0, depthWrite: false, color: '#eef7ff' }));
      sp.userData = { t: i / (this.q.shadows ? 14 : 6), x: 30.5 + (this.rand() - 0.5) * 5, z: -48.5 + (this.rand() - 0.5) * 3 };
      this.group.add(sp); this.mist.push(sp);
    }
  }

  buildBirds() {
    this.birds = [];
    const wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.25, 0, 0, -0.2, 0.9, 0.05, -0.05], 3));
    wingGeo.computeVertexNormals();
    const mat = new THREE.MeshBasicMaterial({ color: '#2b2f38', side: THREE.DoubleSide });
    for (let i = 0; i < 9; i++) {
      const b = new THREE.Group(); const l = new THREE.Mesh(wingGeo, mat), r = new THREE.Mesh(wingGeo, mat); r.scale.x = -1;
      b.add(l, r); b.userData = { l, r, rad: 60 + this.rand() * 90, h: 28 + this.rand() * 30, sp: 0.06 + this.rand() * 0.05, ph: this.rand() * 6.28, cx: (this.rand() - 0.5) * 80, cz: -40 - this.rand() * 60 };
      b.scale.setScalar(1.3); this.group.add(b); this.birds.push(b);
    }
  }

  buildMotes() {
    // pollen and seeds drifting in the sunlight
    const N = this.q.particles > 2000 ? 70 : 35, P = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { P[i * 3] = (this.rand() - 0.5) * 50; P[i * 3 + 1] = 0.5 + this.rand() * 3.5; P[i * 3 + 2] = (this.rand() - 0.5) * 50; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    this.motes = new THREE.Points(g, new THREE.PointsMaterial({ color: '#f3ecd0', size: 0.022, transparent: true, opacity: 0.5, depthWrite: false, map: softDisc('rgba(255,255,255,1)') }));
    this.group.add(this.motes);
  }

  // Trees, rocks, bushes and flowers from the Quaternius Stylized Nature MegaKit (CC0).
  async loadProps() {
    const names = ['CommonTree_1', 'CommonTree_2', 'CommonTree_3', 'CommonTree_4', 'CommonTree_5', 'Pine_1', 'Pine_2', 'Pine_3', 'Pine_5', 'TwistedTree_1', 'TwistedTree_3',
      'Rock_Medium_1', 'Rock_Medium_2', 'Rock_Medium_3', 'Bush_Common', 'Bush_Common_Flowers', 'Fern_1', 'Flower_3_Group', 'Flower_4_Group', 'Grass_Common_Tall', 'Grass_Wispy_Tall', 'Clover_1', 'Pebble_Round_2', 'Pebble_Round_4', 'Mushroom_Common', 'Plant_1_Big', 'DeadTree_2'];
    const g = {};
    await Promise.all(names.map(async (n) => { g[n] = await loadGLTF(`nature/${n}.gltf`); }));
    if (this.disposed) return;
    this.models = g;
    const rand = rng(4242), R = this.R;
    const place = {};
    const add = (n, x, z, s, rot, sink = 0.05, foot = 0) => {
      if (!stageClear(x, z, /Tree|Pine/.test(n) || s > 1.6)) return;
      let y = heightAt(x, z, R);
      if (foot) for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; y = Math.min(y, heightAt(x + Math.sin(a) * foot, z + Math.cos(a) * foot, R)); }
      (place[n] || (place[n] = [])).push({ x, y: y - sink * s, z, s, rot });
    };
    const free = (x, z, pad) => riverDist(x, z).d > 7 + pad && pathDist(x, z) > 2.5 + pad;
    // groves of broadleaf trees round the basin, pines on the hills, twisted trees on the cliff tops
    const trees = ['CommonTree_1', 'CommonTree_2', 'CommonTree_3', 'CommonTree_4', 'CommonTree_5'];
    for (let i = 0; i < 70; i++) {
      const a = rand() * Math.PI * 2, r = R + 9 + Math.pow(rand(), 1.4) * 60, x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (!free(x, z, 1) || heightAt(x, z, R) > 14) continue;
      add(trees[Math.floor(rand() * trees.length)], x, z, 0.85 + rand() * 0.5, rand() * 6.28);
    }
    for (let i = 0; i < 160; i++) {
      const a = rand() * Math.PI * 2, r = 55 + rand() * 120, x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (!free(x, z, 2)) continue;
      add(['Pine_1', 'Pine_2', 'Pine_3', 'Pine_5'][Math.floor(rand() * 4)], x, z, 1.1 + rand() * 0.9, rand() * 6.28);
    }
    for (let i = 0; i < 14; i++) { const a = Math.PI + (rand() - 0.5) * 1.6, r = R + 30 + rand() * 14, x = Math.sin(a) * r, z = Math.cos(a) * r; add(rand() < 0.5 ? 'TwistedTree_1' : 'TwistedTree_3', x, z, 0.45 + rand() * 0.2, rand() * 6.28); }
    add('DeadTree_2', -27, 18, 0.6, 0.7);
    // cliffs: big rocks stacked along the northern arc and round the waterfall
    const rocks = ['Rock_Medium_1', 'Rock_Medium_2', 'Rock_Medium_3'];
    // rocks: a band along the foot of the slope and a second, bigger band on the face
    for (let i = 0; i < 52; i++) {
      const a = Math.PI + (i / 51 - 0.5) * 2.3 + (rand() - 0.5) * 0.04, r = R + 17 + rand() * 4, x = Math.sin(a) * r, z = Math.cos(a) * r;
      const sc = 2.2 + rand() * 2.6; add(rocks[i % 3], x, z, sc, rand() * 6.28, 0.3, sc * 1.4);
    }
    for (let i = 0; i < 34; i++) {
      const a = Math.PI + (i / 33 - 0.5) * 2.2 + (rand() - 0.5) * 0.05, r = R + 22 + rand() * 5, x = Math.sin(a) * r, z = Math.cos(a) * r;
      const sc = 4 + rand() * 3.5; add(rocks[(i + 1) % 3], x, z, sc, rand() * 6.28, 0.35, sc * 1.4);
    }
    for (const [x, z, sc] of [[26, -51, 5], [35, -51, 5.5], [24, -46.5, 3.2], [37.5, -45, 3.6], [31, -55, 6], [21, -54, 4.5]]) add(rocks[Math.floor(rand() * 3)], x, z, sc, rand() * 6.28, 0.3, sc * 1.4);
    // boulders and stones scattered in the meadow and along the river
    for (let i = 0; i < 40; i++) {
      const a = rand() * Math.PI * 2, r = R + 3 + rand() * 40, x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (riverDist(x, z).d < 4 || heightAt(x, z, R) > 6) continue; // none stuck to the cliff faces
      add(rocks[Math.floor(rand() * 3)], x, z, 1 + rand() * 3, rand() * 6.28, 0.15);
    }
    for (let i = 0; i < 90; i++) { const a = rand() * 6.28, r = 3 + rand() * 50, x = Math.sin(a) * r, z = Math.cos(a) * r; add(rand() < 0.5 ? 'Pebble_Round_2' : 'Pebble_Round_4', x, z, 0.8 + rand() * 1.6, rand() * 6.28, 0); }
    // undergrowth: bushes, ferns, flowers, tall grass clumps (thinner inside the fighting area)
    const under = [['Bush_Common', 50, R + 1.5, 48, 0.55, 0.9], ['Bush_Common_Flowers', 34, R + 1, 42, 0.55, 0.85], ['Fern_1', 70, R + 1, 48, 0.18, 0.28],
      ['Flower_3_Group', 120, 3, 50, 0.2, 0.3], ['Flower_4_Group', 120, 3, 50, 0.18, 0.28], ['Grass_Common_Tall', 320, R - 1, 60, 0.32, 0.5], ['Grass_Wispy_Tall', 240, R, 60, 0.32, 0.5],
      ['Clover_1', 160, 2, 40, 0.22, 0.32], ['Mushroom_Common', 40, R + 2, 40, 0.5, 0.8], ['Plant_1_Big', 36, R + 2, 45, 0.22, 0.32]];
    for (const [n, count, r0, r1, s0, s1] of under) for (let i = 0; i < count * Math.min(1, this.q.farProps * 1.8); i++) {
      const a = rand() * 6.28, r = r0 + rand() * (r1 - r0), x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (!free(x, z, -2) || heightAt(x, z, R) > 10) continue;
      add(n, x, z, s0 + rand() * (s1 - s0), rand() * 6.28, 0);
    }
    // build one instanced mesh per model part
    const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3();
    for (const [n, list] of Object.entries(place)) {
      const isTree = /Tree|Pine/.test(n), isPlant = /Bush|Fern|Flower|Grass|Clover|Plant|Mushroom/.test(n), isRock = /Rock|Pebble/.test(n);
      g[n].scene.updateMatrixWorld(true);
      g[n].scene.traverse((o) => {
        if (!o.isMesh) return;
        let mat = o.material;
        const leafy = /Leaf|Leaves|Flower|Grass|Bush|Fern|Clover|Plant/i.test(mat.name + (mat.map?.name || '') + n) && !/Bark|Trunk|Wood/i.test(mat.name);
        mat = mat.clone(); mat.side = THREE.DoubleSide; if (mat.map) { mat.alphaTest = 0.45; mat.transparent = false; }
        if (isRock) { mat.roughness = 0.9; mat = demoss(mat, list[0].s > 2 ? 0.8 : 0.35); }
        if (isTree || isPlant) mat = swayMaterial(mat, leafy ? (isTree ? 0.06 : 0.6) : 0.015);
        // Split into chunks so the camera can cull what is behind it, and only props near the
        // arena (inside the moving shadow box) are drawn into the shadow map.
        const casts = isTree || (isRock && list[0].s > 0.8) || /Bush/.test(n);
        const chunks = new Map();
        for (const p of list) {
          const d = Math.hypot(p.x, p.z), sector = Math.floor((Math.atan2(p.x, p.z) + Math.PI) / (Math.PI / 2)) % 4;
          const key = d < 32 ? 'near' : (d < 50 ? 'mid' : 'far') + sector;
          if (!chunks.has(key)) chunks.set(key, []);
          chunks.get(key).push(p);
        }
        for (let [key, part] of chunks) {
          // thin the distant forest on lower presets (deterministic, so every client agrees)
          const keep = this.q.farProps ?? 1;
          if (this.q.pixelRatio<1 && key.startsWith('mid')) part=part.filter((_,i)=>i%2===0);
          if (this.q.pixelRatio<=.6 && key.startsWith('far')) continue;
          if (keep < 1 && key.startsWith('far')) part = part.filter((p) => ((Math.sin(p.x * 12.9898 + p.z * 78.233) * 43758.5453) % 1 + 1) % 1 < keep);
          if (!part.length) continue;
          const im = new THREE.InstancedMesh(o.geometry, mat, part.length);
          part.forEach((p, i) => { qt.setFromAxisAngle(up, p.rot); m4.compose(v.set(p.x, p.y, p.z), qt, sc.setScalar(p.s)); m4.multiply(o.matrixWorld); im.setMatrixAt(i, m4); });
          im.castShadow = casts && key === 'near'; im.receiveShadow = !key.startsWith('far'); im.userData.noAO = key.startsWith('far');
          im.computeBoundingSphere();
          this.propFilter?.register(im);
          this.group.add(im);
        }
      });
    }
    this.buildCovers();
  }

  // Breakable cover from the simulation's arena list: boulders and trees.
  buildCovers() {
    const g = this.models; if (!g) return;
    for (const [i, c] of (this.def.covers || []).entries()) {
      const holder = new THREE.Group(); holder.position.set(c.x, 0, c.z);
      const src = c.kind === 'tree' ? g['CommonTree_' + (1 + (i % 3))] : g['Rock_Medium_' + (1 + (i % 3))];
      const obj = src.scene.clone(true);
      obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.material = o.material.clone(); if (o.material.map) o.material.alphaTest = 0.45; o.material.side = THREE.DoubleSide; } });
      const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3());
      if (c.kind === 'tree') obj.scale.setScalar(c.h / Math.max(0.1, size.y));
      else obj.scale.set(c.w / Math.max(0.1, size.x) * 1.15, c.h / Math.max(0.1, size.y) * 1.1, c.d / Math.max(0.1, size.z) * 1.15);
      obj.rotation.y = i * 1.7;
      holder.add(obj); this.group.add(holder);
      this.covers[i] = { holder, obj, kind: c.kind, alive: true, fall: 0, fallDir: 0, shake: 0, base: { x: c.x, z: c.z }, size: obj.scale.clone() };
    }
  }

  coverHit(i) { const c = (this.field?.covers||this.covers)[i]; if (c) c.shake = 0.25; }
  barrierPulse() {}
  lightning() { this.flashT = 0.25; }
  setCalm(on) { this.calm = on; }

  update(dt, snap, camPos, scale=1,clock=snap?.t) {
    this.time += dt;
    this.stepMood(dt);
    this.syncWeather(snap,scale,clock);
    const skyTime=this.climate?.time??this.time;
    if(snap?.cv){
      const id=this.field?.id||'valley';
      this.damage.sync(snap.scars||[],id);
      (this.field?.covers||this.covers).forEach((c,i)=>updateCover(c,i,snap,dt,id));
    }
    if(this.field){
      this.field.update(dt,snap);
      for(const o of this.group.children)if(!o.isLight&&o!==this.sun.target){o.visible=false;o.userData.fieldHidden=true}
      this.sky.material.uniforms.uTime.value=skyTime;this.refreshSky();return;
    }
    WIND.uTime.value = skyTime;
    this.sky.material.uniforms.uTime.value = skyTime;
    this.refreshSky();
    if (this.fallMat) this.fallMat.uniforms.uTime.value = this.time;
    // fighters push the grass aside
    const F = snap?.f || [];
    for (let i = 0; i < 6; i++) { const f = F[i], p = WIND.uPush.value[i]; if (f) p.set(f.x, f.y, f.z); else p.set(999, 99, 999); }
    // mist at the waterfall's foot
    for (const m of this.mist) {
      const u = m.userData; u.t = (u.t + dt * 0.18) % 1;
      m.position.set(u.x + Math.sin(u.t * 6 + u.x) * 0.6, -0.2 + u.t * 4.5, u.z + u.t * 2.5);
      m.scale.setScalar(2 + u.t * 6); m.material.opacity = Math.sin(u.t * Math.PI) * 0.45;
    }
    for (const b of this.birds) {
      const u = b.userData, a = u.ph + this.time * u.sp;
      b.position.set(u.cx + Math.sin(a) * u.rad, u.h + Math.sin(a * 3) * 2, u.cz + Math.cos(a) * u.rad);
      b.rotation.y = a + Math.PI / 2;
      const flap = Math.sin(this.time * 9 + u.ph) * 0.6; u.l.rotation.z = flap; u.r.rotation.z = -flap;
    }
    if (this.motes) { const p = this.motes.geometry.attributes.position; for (let i = 0; i < p.count; i++) { p.setY(i, p.getY(i) + Math.sin(this.time * 0.7 + i) * dt * 0.15); p.setX(i, p.getX(i) + dt * 0.25); if (p.getX(i) > 25) p.setX(i, -25); } p.needsUpdate = true; }
    if (this.flashT > 0) { this.flashT -= dt; this.hemi.intensity = this.hemiK + this.flashT * 8; } else this.hemi.intensity = this.hemiK;
  }

  // Put the arena back as it was before a match.
  reset() {
    this.damage.clear();
    for (const c of this.covers) { if (!c) continue; if(c.rubble)c.rubble.visible=false; c.alive = true; c.fall = 0; c.shake = 0; c.holder.visible = true; c.holder.rotation.set(0, 0, 0); c.holder.position.set(c.base.x, 0, c.base.z); c.obj.position.set(0, 0, 0); if (c.size) c.obj.scale.copy(c.size); }
  }

  dispose() {
    this.damage.clear();
    this.weather.dispose();
    this.field?.dispose();
    for(const c of this.covers){c.rubble?.dispose();c.rubble?.material.dispose()}
    this.disposed = true;
    this.scene.remove(this.group);
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    this.scene.fog = null;
    if (this.scene.background === this.skyRT?.texture) this.scene.background = null;
    this.skyRT?.dispose(); this.sky.geometry.dispose(); this.sky.material.dispose();
  }
}
