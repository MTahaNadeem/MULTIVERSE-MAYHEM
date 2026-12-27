// Procedural fighter: a jointed figure built from primitives in the fighter's colours, posed
// every frame from the simulation snapshot (state, action, timing, stride). No model files.
import * as THREE from 'three';
import { MOVES } from '../sim/moves.js';
import { glowTex, hexTex } from './textures.js';

// Pose channels. Arms/legs: x = swing (negative = forward/up), z = outward, e/k = elbow/knee bend.
const KEYS = ['y', 'pitch', 'roll', 'yaw', 'lean', 'twist', 'tilt', 'hx', 'hy',
  'sLx', 'sLz', 'eL', 'sRx', 'sRz', 'eR', 'hLx', 'hLz', 'kL', 'hRx', 'hRz', 'kR'];
const STANCE = { y: 0, pitch: 0, roll: 0, yaw: 0, lean: 0.12, twist: -0.25, tilt: 0, hx: -0.05, hy: 0.22,
  sLx: -1.05, sLz: 0.25, eL: 1.85, sRx: -0.75, sRz: 0.3, eR: 2.05, hLx: -0.32, hLz: 0.12, kL: 0.5, hRx: 0.18, hRz: 0.1, kR: 0.38 };
const NEUTRAL = { ...STANCE, lean: 0.02, twist: 0, hy: 0, sLx: 0.05, sLz: 0.12, eL: 0.2, sRx: 0.05, sRz: 0.12, eR: 0.2, hLx: 0, hLz: 0.05, kL: 0.05, hRx: 0, hRz: 0.05, kR: 0.05 };
const P = (o) => ({ ...STANCE, ...o });

// Melee moves: wind-up (W) and strike (K) poses.
const MOVE_POSES = {
  jab: { W: P({ twist: -0.35, sLx: -1.2, eL: 2.2 }), K: P({ twist: 0.25, lean: 0.2, sLx: -1.55, sLz: 0.05, eL: 0.05 }) },
  cross: { W: P({ twist: -0.55, sRx: -0.6, eR: 2.3 }), K: P({ twist: 0.65, lean: 0.25, sRx: -1.6, sRz: -0.05, eR: 0.05, hRx: 0.35, kR: 0.2 }) },
  kick: { W: P({ lean: -0.15, hRx: -0.9, kR: 1.9, sLx: -0.6, sRx: -0.3 }), K: P({ lean: -0.3, tilt: 0.1, hRx: -1.55, kR: 0.05, sLx: -0.3, sLz: 0.6, sRz: 0.7, eR: 1 }) },
  heavy: { W: P({ y: -0.12, lean: -0.15, twist: -0.8, sRx: 0.9, eR: 1.3, sLx: -1.2, kL: 0.8, kR: 0.7 }), K: P({ y: -0.08, lean: 0.45, twist: 0.8, sRx: -1.75, eR: 0.15, sLx: 0.4, hRx: 0.4, kR: 0.4, hLx: -0.6 }) },
  uppercut: { W: P({ y: -0.22, lean: 0.35, sRx: 0.3, eR: 2.3, kL: 1.1, kR: 1.0 }), K: P({ y: 0.05, lean: -0.25, twist: 0.4, sRx: -2.9, eR: 0.5, hx: -0.4, kL: 0.1, kR: 0.1 }) },
  airKick: { W: P({ lean: -0.1, hLx: -1.2, kL: 2.0, hRx: -0.6, kR: 1.6 }), K: P({ lean: -0.45, hRx: -1.7, kR: 0.05, hLx: -0.4, kL: 1.8, sLz: 1.0, sRz: 1.0, eL: 0.5, eR: 0.5 }) },
  dashStrike: { W: P({ y: -0.1, lean: 0.55, sRx: 0.6, eR: 1.6, sLx: -1.2 }), K: P({ y: -0.12, lean: 0.6, twist: 0.4, sRx: -1.65, eR: 0.0, sLx: 0.7, eL: 0.6, hLx: -0.7, kL: 0.9, hRx: 0.6, kR: 0.3 }) },
  jumpSlam: { W: P({ lean: -0.2, sLx: -3.0, sRx: -3.0, eL: 0.6, eR: 0.6, hLx: -0.8, kL: 1.6, hRx: -0.7, kR: 1.6, sLz: 0.2, sRz: 0.2 }), K: P({ y: -0.28, lean: 0.7, sLx: -1.2, sRx: -1.2, eL: 0.2, eR: 0.2, sLz: 0.1, sRz: 0.1, kL: 1.3, kR: 1.3, hLx: -1.0, hRx: -1.0 }) },
  sweep: { W: P({ y: -0.35, lean: 0.4, kL: 1.8, hLx: -1.1, kR: 1.4, hRx: -0.4 }), K: P({ y: -0.45, lean: 0.35, kL: 1.9, hLx: -1.2, hRx: -0.9, hRz: 1.1, kR: 0.05, sLx: -0.6, sLz: 0.9, sRz: 0.8, yaw: -2.2 }) },
  grab: { W: P({ lean: 0.35, sLx: -1.4, sRx: -1.4, sLz: 0.5, sRz: 0.5, eL: 0.4, eR: 0.4 }), K: P({ lean: -0.1, twist: 1.2, sLx: -1.3, sRx: -0.6, sLz: -0.1, sRz: 0.6, eL: 1.2, eR: 1.6 }) },
};

// Ability casts by mechanic: C = charging, F = fired / channelling.
const POWER_UP = { C: P({ y: -0.16, lean: 0.2, hx: 0.3, sLx: 0.25, sRx: 0.25, sLz: 0.35, sRz: 0.35, eL: 1.2, eR: 1.2, kL: 0.9, kR: 0.9 }), F: P({ y: 0.02, lean: -0.25, hx: -0.45, sLx: -0.4, sRx: -0.4, sLz: 1.35, sRz: 1.35, eL: 0.3, eR: 0.3, kL: 0.2, kR: 0.2 }) };
const THROW = { C: P({ twist: -0.9, sRx: 0.9, eR: 1.4, sLx: -1.4, eL: 0.4 }), F: P({ twist: 0.6, lean: 0.25, sRx: -1.6, eR: 0, sLx: 0.2, eL: 0.5 }) };
const TWO_HAND = { C: P({ twist: -0.7, lean: 0.05, sRx: -0.2, sLx: -0.4, sRz: -0.4, sLz: 0.9, eL: 1.6, eR: 1.6 }), F: P({ twist: 0.05, lean: 0.18, sLx: -1.55, sRx: -1.55, sLz: -0.18, sRz: -0.18, eL: 0.1, eR: 0.1, hLx: -0.5, kL: 0.6, hRx: 0.4 }) };
const SKY = { C: P({ hx: -0.3, sRx: -2.4, eR: 0.6, sLx: -0.8 }), F: P({ hx: -0.5, sRx: -3.05, sRz: 0.1, eR: 0, sLx: -0.4, sLz: 0.5 }) };
const STOMP = { C: P({ y: 0.05, lean: -0.1, hRx: -1.3, kR: 1.8, sLz: 0.8, sRz: 0.8 }), F: P({ y: -0.25, lean: 0.35, hRx: -0.2, kR: 1.0, kL: 1.2, hLx: -0.7, sLz: 1.0, sRz: 1.0, sLx: -0.4, sRx: -0.4 }) };
const GROUND_PUNCH = { C: P({ y: 0.05, sLx: -3.0, sRx: -3.0, eL: 0.5, eR: 0.5 }), F: P({ y: -0.42, lean: 0.85, sLx: -1.0, sRx: -1.0, eL: 0.1, eR: 0.1, kL: 1.6, kR: 1.6, hLx: -1.1, hRx: -1.1 }) };
const PALMS = { C: P({ twist: 0, lean: -0.1, sLx: -1.3, sRx: -1.3, sLz: 0.6, sRz: 0.6, eL: 0.9, eR: 0.9 }), F: P({ lean: 0.15, sLx: -1.55, sRx: -1.55, sLz: 0.25, sRz: 0.25, eL: 0.05, eR: 0.05 }) };
const SLASH = { C: P({ twist: -1.0, sRx: 0.4, sRz: 0.9, eR: 0.4 }), F: P({ twist: 0.9, lean: 0.3, sRx: -1.3, sRz: -0.6, eR: 0.1, hLx: -0.6, kL: 0.8 }) };
const CAST_POSES = {
  projectile: THROW, ice: THROW, pull: THROW, throwObject: { C: P({ y: -0.3, lean: 0.6, sLx: -1.2, sRx: -1.2, kL: 1.4, kR: 1.4 }), F: THROW.F },
  beam: TWO_HAND, shockwave: STOMP, aoe: GROUND_PUNCH, electricAoe: POWER_UP, fireExplosion: PALMS,
  meteor: SKY, gravity: PALMS, teleport: { C: P({ y: -0.2, kL: 1.1, kR: 1.1, sLz: 0.7, sRz: 0.7 }), F: P({}) }, portal: SKY,
  shield: POWER_UP, invisibility: POWER_UP, speed: { C: P({ y: -0.25, lean: 0.5, kL: 1.3, kR: 1.0, sLx: 0.6, sRx: -1.2 }), F: P({ lean: 0.3 }) },
  clones: POWER_UP, regen: { C: P({ hx: 0.3, sLx: -1.2, sRx: -1.2, sLz: -0.3, sRz: -0.3, eL: 1.9, eR: 1.9 }), F: P({ hx: -0.3, sLz: 0.6, sRz: 0.6 }) },
  flight: { C: P({ y: -0.2, kL: 1.2, kR: 1.2 }), F: P({ lean: 0.1, hLx: -0.2, hRx: 0.1, kL: 0.6, kR: 0.5, sLz: 0.5, sRz: 0.5, eL: 0.6, eR: 0.6 }) },
  reflect: PALMS, timeDilation: SKY, transform: POWER_UP, size: POWER_UP, drones: SKY, absorb: PALMS, flurry: SLASH,
};

const TAUNTS = {
  AGGRESSIVE: (t) => P({ lean: -0.1, hx: -0.3, sLx: -1.3, sRx: -1.3, sLz: -0.4, sRz: -0.4, eL: 2.3, eR: 2.3, y: Math.abs(Math.sin(t * 9)) * 0.04 }),
  DEFENSIVE: (t) => P({ lean: -0.05, hx: Math.sin(t * 6) * 0.15, sLx: -1.2, sRx: -1.2, sLz: -0.5, sRz: -0.5, eL: 2.2, eR: 2.2, twist: 0 }),
  TACTICAL: () => P({ twist: 0.3, sRx: -1.55, eR: 0, sRz: 0, sLx: 0.3, sLz: 0.2, eL: 1.8 }),
  UNPREDICTABLE: (t) => P({ y: Math.abs(Math.sin(t * 8)) * 0.08, tilt: Math.sin(t * 8) * 0.25, sLx: -2.6 + Math.sin(t * 8) * 0.4, sRx: -2.6 - Math.sin(t * 8) * 0.4, eL: 0.8, eR: 0.8, hLx: Math.sin(t * 8) * 0.4, hRx: -Math.sin(t * 8) * 0.4 }),
  ARROGANT: (t) => P({ lean: -0.2, hx: -0.25, twist: 0.2, sLx: 0.1, sLz: 0.6, eL: 2.2, sRx: -1.4, eR: 0.6 + Math.max(0, Math.sin(t * 7)) * 1.4 }),
  ADAPTIVE: (t) => P({ sRx: -1.4, eR: 0.6 + Math.max(0, Math.sin(t * 7)) * 1.4, sLx: -0.9 }),
};
const VICTORY = {
  AGGRESSIVE: (t) => P({ y: Math.abs(Math.sin(t * 5)) * 0.06, lean: -0.2, hx: -0.4, sLx: -2.8, sRx: -2.8, sLz: 0.4, sRz: 0.4, eL: 0.3, eR: 0.3, kL: 0.1, kR: 0.1, hLx: 0, hRx: 0 }),
  ARROGANT: () => P({ lean: -0.15, hx: -0.3, twist: 0, sLx: -1.25, sRx: -1.25, sLz: -0.5, sRz: -0.5, eL: 2.2, eR: 2.2, hLx: 0, hRx: 0, kL: 0.05, kR: 0.05, hLz: 0.2, hRz: 0.2 }),
  DEFENSIVE: () => P({ lean: 0, twist: 0, sLx: 0.1, sRx: 0.1, sLz: 0.1, sRz: 0.1, eL: 0.2, eR: 0.2, hLx: 0, hRx: 0, kL: 0.05, kR: 0.05, hx: 0.1 }),
  default: (t) => P({ twist: 0, lean: -0.05, hx: -0.2, sRx: -2.9 + Math.sin(t * 6) * 0.15, eR: 0.4, sLx: 0.1, sLz: 0.3, eL: 0.6, hLx: 0, hRx: 0, kL: 0.05, kR: 0.05 }),
};
const DEFEAT = P({ y: -0.42, lean: 0.55, hx: 0.5, twist: 0, sLx: -0.4, sRx: -0.3, sLz: 0.1, sRz: 0.1, eL: 0.6, eR: 0.5, hLx: -1.5, kL: 1.6, hRx: 0.3, kR: 2.2 });
const LYING = P({ pitch: -Math.PI / 2, y: 0, lean: 0, twist: 0, hx: 0.1, sLx: -2.2, sRx: -2.6, sLz: 0.6, sRz: 0.4, eL: 0.6, eR: 0.3, hLx: -0.15, kL: 0.4, hRx: 0.05, kR: 0.1, hLz: 0.2, hRz: 0.15 });
const INTRO = P({ twist: 0, lean: -0.05, hx: -0.1, hy: 0, sLx: -1.25, sRx: -1.25, sLz: -0.5, sRz: -0.5, eL: 2.25, eR: 2.25, hLx: 0, hRx: 0, kL: 0.05, kR: 0.05, hLz: 0.15, hRz: 0.15 });

const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const out = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
function mix(a, b, t, o = {}) { for (const k of KEYS) o[k] = a[k] + (b[k] - a[k]) * t; return o; }

export class FighterRig {
  // def: fighter definition (look, personality, transform). opts: { ghost: colour, opacity }
  constructor(def, opts = {}) {
    this.def = def; this.look = def.look || {}; this.opts = opts;
    this.pname = def.personality || 'ADAPTIVE';
    this.root = new THREE.Group();
    this.pose = { ...STANCE }; this.target = { ...STANCE };
    this.flash = 0; this.time = Math.random() * 10; this.lastState = null;
    this.u = (this.look.height ?? 1); this.bulk = this.look.bulk ?? 1;
    this.mats = []; this.meshes = [];
    this.buildMaterials();
    this.build();
    if (!opts.ghost) this.buildStatus();
  }

  buildMaterials() {
    const L = this.look, o = this.opts;
    if (o.ghost) {
      const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(o.ghost).multiplyScalar(1.6), transparent: true, opacity: o.opacity ?? 0.35, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
      this.m = { body: m, body2: m, accent: m, skin: m, hair: m, glow: m, dark: m };
      this.mats = [m];
      return;
    }
    const std = (c, r = 0.55, mt = 0.12) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: mt, envMapIntensity: 0.6 }); m.userData.r = r; this.mats.push(m); return m; };
    const body = new THREE.Color(o.tint || L.body || '#444');
    this.m = {
      body: std(body), body2: std(body.clone().multiplyScalar(0.62), 0.6), accent: std(L.accent || '#f4a259', 0.4, 0.35),
      skin: std(L.skin || '#c98b62', 0.7, 0.02), hair: std(L.hair || '#222', 0.75, 0.05), dark: std('#14161c', 0.5, 0.3),
      glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(L.glow || '#9bf6ff').multiplyScalar(2.2), toneMapped: false }),
    };
    this.glowBase = this.m.glow.color.clone();
    if (o.opacity != null) for (const m of this.mats) { m.transparent = true; m.opacity = o.opacity; }
  }

  // An extra material for one part (ghost copies share their single see-through material).
  xm(color, r = 0.55, mt = 0.15) {
    if (this.opts.ghost) return this.m.body;
    const m = new THREE.MeshStandardMaterial({ color, roughness: r, metalness: mt, envMapIntensity: 0.6 });
    m.userData.r = r; this.mats.push(m); return m;
  }

  mesh(geo, mat, parent, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.castShadow = !this.opts.ghost; m.receiveShadow = false;
    parent.add(m); this.meshes.push(m);
    return m;
  }

  build() {
    const L = this.look, b = this.bulk, m = this.m, ex = L.extra || [];
    const cap = (r, len, seg = 8) => new THREE.CapsuleGeometry(r, len, 4, seg);
    // dimensions for a 1.8 m figure; the root is scaled by height
    this.d = { hipY: 0.9, thigh: 0.42, shin: 0.4, upper: 0.3, fore: 0.28 };
    const d = this.d;
    this.body = new THREE.Group(); this.root.add(this.body);
    this.pelvis = new THREE.Group(); this.pelvis.position.y = d.hipY; this.body.add(this.pelvis);
    this.mesh(new THREE.SphereGeometry(0.19, 14, 10), m.body2, this.pelvis).scale.set(1.05 * b, 0.62, 0.72 * b);
    // spine + chest
    this.spine = new THREE.Group(); this.spine.position.y = 0.06; this.pelvis.add(this.spine);
    const belly = ex.includes('belly');
    this.mesh(cap(0.16, 0.12, 12), m.body, this.spine, 0, 0.12, belly ? 0.03 : 0).scale.set(1.05 * b * (belly ? 1.25 : 1), 1, 0.78 * b * (belly ? 1.45 : 1));
    const belt = this.mesh(new THREE.TorusGeometry(0.165, 0.025, 6, 20), m.accent, this.spine, 0, 0.02, 0);
    belt.scale.set(1.08 * b * (belly ? 1.25 : 1), 0.78 * b * (belly ? 1.45 : 1), 1); belt.rotation.x = Math.PI / 2;
    this.chest = new THREE.Group(); this.chest.position.y = 0.24; this.spine.add(this.chest);
    this.mesh(cap(0.2, 0.14, 14), m.body, this.chest, 0, 0.12, 0).scale.set(1.12 * b, 1, 0.68 * b);
    const emblem = this.mesh(new THREE.OctahedronGeometry(0.055, 0), m.glow, this.chest, 0, 0.16, 0.135 * b + 0.02);
    emblem.scale.set(1, 1.3, 0.3); emblem.castShadow = false;
    // neck + head
    this.neck = new THREE.Group(); this.neck.position.y = 0.34; this.chest.add(this.neck);
    this.mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 8), m.skin, this.neck, 0, 0.03, 0);
    this.head = new THREE.Group(); this.head.position.y = 0.15; this.neck.add(this.head);
    this.buildHead(L.head || 'bald');
    // arms
    this.arms = {};
    for (const s of ['L', 'R']) {
      const sx = s === 'L' ? 1 : -1;
      const sh = new THREE.Group(); sh.position.set(sx * 0.23 * b, 0.27, 0); this.chest.add(sh);
      this.mesh(cap(0.068 * b, d.upper - 0.08), m.body, sh, 0, -d.upper / 2, 0);
      const el = new THREE.Group(); el.position.y = -d.upper; sh.add(el);
      this.mesh(cap(0.058 * b, d.fore - 0.08), ex.includes('robot') || L.head === 'robot' ? m.body2 : m.skin, el, 0, -d.fore / 2, 0);
      const hand = new THREE.Group(); hand.position.y = -d.fore; el.add(hand);
      this.mesh(new THREE.SphereGeometry(0.07 * Math.max(1, b * 0.9), 10, 8), m.accent, hand, 0, -0.03, 0);
      if (ex.includes('pads')) this.mesh(new THREE.SphereGeometry(0.11 * b, 10, 8), m.accent, sh, 0, 0.03, 0).scale.set(1.1, 0.7, 1.1);
      this.arms[s] = { sh, el, hand, sx };
    }
    // legs
    this.legs = {};
    for (const s of ['L', 'R']) {
      const sx = s === 'L' ? 1 : -1;
      const hip = new THREE.Group(); hip.position.set(sx * 0.1 * b, -0.02, 0); this.pelvis.add(hip);
      this.mesh(cap(0.085 * b, d.thigh - 0.1), m.body2, hip, 0, -d.thigh / 2, 0);
      const kn = new THREE.Group(); kn.position.y = -d.thigh; hip.add(kn);
      this.mesh(cap(0.07 * b, d.shin - 0.09), m.body, kn, 0, -d.shin / 2, 0);
      const foot = this.mesh(new THREE.BoxGeometry(0.11 * b, 0.08, 0.24), m.accent, kn, 0, -d.shin + 0.0, 0.05);
      this.legs[s] = { hip, kn, foot, sx };
    }
    // extras
    if (ex.includes('scarf')) {
      this.mesh(new THREE.TorusGeometry(0.085, 0.035, 6, 14), m.accent, this.neck, 0, 0.02, 0).rotation.x = Math.PI / 2;
      this.scarf = new THREE.Group(); this.scarf.position.set(0.04, 0.02, -0.08); this.neck.add(this.scarf);
      this.mesh(new THREE.BoxGeometry(0.09, 0.45, 0.02), m.accent, this.scarf, 0, -0.22, 0);
    }
    if (ex.includes('cape')) {
      this.cape = new THREE.Group(); this.cape.position.set(0, 0.32, -0.13 * b); this.chest.add(this.cape);
      let cm = this.m.body;
      if (!this.opts.ghost) { cm = new THREE.MeshStandardMaterial({ color: L.accent, roughness: 0.6, side: THREE.DoubleSide, envMapIntensity: 0.5 }); cm.userData.r = 0.6; this.mats.push(cm); }
      // a half-cylinder hangs like cloth instead of a flat board
      const capeGeo = new THREE.CylinderGeometry(0.2 * b, 0.3 * b, 1.0, 12, 1, true, Math.PI * 0.5, Math.PI);
      this.mesh(capeGeo, cm, this.cape, 0, -0.5, 0.06);
    }
    if (ex.includes('backpack')) {
      this.mesh(new THREE.BoxGeometry(0.3 * b, 0.34, 0.16), m.accent, this.chest, 0, 0.14, -0.17 * b);
      this.mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 4), m.dark, this.chest, 0.1, 0.42, -0.2 * b);
      this.mesh(new THREE.SphereGeometry(0.03, 6, 6), m.glow, this.chest, 0.1, 0.58, -0.2 * b);
    }
    if (ex.includes('sword')) {
      const sw = new THREE.Group(); sw.position.set(0, 0.18, -0.16 * b); sw.rotation.z = 0.8; this.chest.add(sw);
      this.mesh(new THREE.BoxGeometry(0.04, 0.95, 0.012), m.glow, sw, 0, 0.3, 0);
      this.mesh(new THREE.BoxGeometry(0.16, 0.03, 0.05), m.dark, sw, 0, -0.18, 0);
      this.mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.2, 6), m.dark, sw, 0, -0.29, 0);
    }
    if (ex.includes('antenna')) {
      this.mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.26, 4), m.dark, this.head, 0.07, 0.26, 0);
      this.antennaTip = this.mesh(new THREE.SphereGeometry(0.035, 8, 6), m.glow, this.head, 0.07, 0.4, 0);
    }
    if (ex.includes('crystals')) {
      this.crystals = new THREE.Group(); this.crystals.position.y = 0.36; this.head.add(this.crystals);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2, c = this.mesh(new THREE.OctahedronGeometry(0.05, 0), m.glow, this.crystals, Math.sin(a) * 0.26, 0, Math.cos(a) * 0.26);
        c.scale.set(0.8, 1.4, 0.8); c.castShadow = false;
      }
    }
    if (ex.includes('axe')) {
      const ax = new THREE.Group(); ax.position.set(0, 0.16, -0.16 * b); ax.rotation.z = -0.7; this.chest.add(ax);
      this.mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.8, 6), m.dark, ax, 0, 0.05, 0);
      this.mesh(new THREE.BoxGeometry(0.26, 0.2, 0.02), this.xm('#adb5bd', 0.3, 0.85), ax, 0.1, 0.38, 0);
      this.mesh(new THREE.BoxGeometry(0.03, 0.2, 0.025), m.glow, ax, 0.23, 0.38, 0);
    }
    if (ex.includes('blades')) {
      const steel = this.xm('#dee2e6', 0.25, 0.9);
      for (const rz of [0.75, -0.75]) {
        const sw = new THREE.Group(); sw.position.set(0, 0.18, -0.16 * b); sw.rotation.z = rz; this.chest.add(sw);
        this.mesh(new THREE.BoxGeometry(0.035, 0.85, 0.012), steel, sw, 0, 0.28, 0);
        this.mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.18, 6), m.dark, sw, 0, -0.22, 0);
      }
    }
    if (ex.includes('chains')) for (const s of ['L', 'R']) for (let k = 0; k < 3; k++) {
      this.mesh(new THREE.TorusGeometry(0.068 * b, 0.014, 5, 12), m.dark, this.arms[s].el, 0, -0.06 - k * 0.07, 0).rotation.x = Math.PI / 2;
    }
    if (ex.includes('gauntlet')) {
      this.mesh(new THREE.CylinderGeometry(0.08 * b, 0.08 * b, 0.1, 12), m.dark, this.arms.L.el, 0, -d.fore * 0.6, 0);
      this.mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.02, 12), m.glow, this.arms.L.el, 0, -d.fore * 0.6, 0.078 * b).rotation.x = Math.PI / 2;
    }
    if (ex.includes('tail')) {
      this.tail = new THREE.Group(); this.tail.position.set(0, -0.02, -0.15 * b); this.tail.rotation.x = 1.0; this.pelvis.add(this.tail);
      this.mesh(new THREE.CapsuleGeometry(0.075 * b, 0.32, 4, 8), m.body, this.tail, 0, -0.2, 0);
    }
    this.root.scale.setScalar(this.u);
  }

  buildHead(type) {
    const m = this.m, h = this.head, L = this.look, ex = L.extra || [];
    const robot = type === 'robot';
    if (robot) {
      const hm = this.mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), m.body, h, 0, 0.0, 0);
      hm.geometry.translate(0, 0, 0);
      this.mesh(new THREE.BoxGeometry(0.24, 0.05, 0.02), m.glow, h, 0, 0.02, 0.155);
    } else {
      const helmet = type === 'visor';
      this.mesh(new THREE.SphereGeometry(0.16, 18, 14), helmet ? m.body2 : m.skin, h, 0, 0, 0).scale.set(1, 1.08, 1.02);
      if (helmet) this.mesh(new THREE.BoxGeometry(0.27, 0.06, 0.08), m.glow, h, 0, 0.02, 0.12);
      else {
        for (const sx of [-1, 1]) this.mesh(new THREE.BoxGeometry(0.035, 0.05, 0.02), m.glow, h, sx * 0.06, 0.02, 0.152);
      }
    }
    if (type === 'spiky') {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 1.6 - 0.8;
        const c = this.mesh(new THREE.ConeGeometry(0.06, 0.24, 6), m.hair, h, Math.sin(a) * 0.1, 0.16, -0.02 + Math.cos(a) * -0.06);
        c.rotation.set(-0.5 - Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.7);
      }
    } else if (type === 'goggles') {
      for (let i = 0; i < 6; i++) this.mesh(new THREE.SphereGeometry(0.07, 8, 6), m.hair, h, (Math.random() - 0.5) * 0.2, 0.13 + Math.random() * 0.05, -0.04 - Math.random() * 0.06);
      this.mesh(new THREE.TorusGeometry(0.163, 0.018, 6, 20), m.dark, h, 0, 0.07, 0).rotation.x = Math.PI / 2 - 0.15;
      for (const sx of [-1, 1]) this.mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 12), m.glow, h, sx * 0.065, 0.09, 0.15).rotation.x = Math.PI / 2;
    } else if (type === 'crown') {
      this.mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.07, 14, 1, true), m.accent, h, 0, 0.16, 0);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; this.mesh(new THREE.ConeGeometry(0.025, 0.09, 4), m.accent, h, Math.sin(a) * 0.125, 0.23, Math.cos(a) * 0.125); }
      this.mesh(new THREE.SphereGeometry(0.025, 6, 6), m.glow, h, 0, 0.17, 0.13);
    } else if (type === 'witch') {
      this.mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.02, 20), m.accent, h, 0, 0.12, 0);
      const cone = this.mesh(new THREE.ConeGeometry(0.15, 0.42, 14), m.accent, h, 0, 0.33, -0.03); cone.rotation.x = -0.25;
      for (let i = 0; i < 5; i++) this.mesh(new THREE.BoxGeometry(0.06, 0.24, 0.03), m.hair, h, -0.13 + i * 0.065, -0.04, -0.12);
    } else if (type === 'cap') {
      this.mesh(new THREE.SphereGeometry(0.165, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), m.accent, h, 0, 0.04, 0);
      this.mesh(new THREE.BoxGeometry(0.22, 0.02, 0.14), m.accent, h, 0, 0.06, 0.17);
    } else if (type === 'topknot') {
      this.mesh(new THREE.SphereGeometry(0.168, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), m.hair, h, 0, 0.02, -0.01);
      this.mesh(new THREE.SphereGeometry(0.065, 10, 8), m.hair, h, 0, 0.21, -0.04);
    } else if (type === 'hood' || type === 'cowl') {
      // a shell open at the front (+z, where phi = pi/2)
      this.mesh(new THREE.SphereGeometry(0.205, 18, 12, Math.PI * 0.82, Math.PI * 1.36, 0, Math.PI * 0.66), m.body, h, 0, 0.01, -0.01).scale.set(1, 1.08, 1.05);
      if (type === 'cowl') this.mesh(new THREE.ConeGeometry(0.05, 0.14, 4), m.accent, h, 0, 0.06, 0.17).rotation.x = Math.PI / 2;
      else if (ex.includes('tail')) { for (const [y, z] of [[0.21, 0.0], [0.18, -0.11], [0.1, -0.19]]) this.mesh(new THREE.ConeGeometry(0.035, 0.09, 6), m.accent, h, 0, y, z).rotation.x = -0.4; }
      else this.mesh(new THREE.ConeGeometry(0.07, 0.16, 8), m.body, h, 0, 0.12, -0.17).rotation.x = -2.0;
    } else if (type === 'ponytail') {
      this.mesh(new THREE.SphereGeometry(0.168, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), m.hair, h, 0, 0.02, -0.01);
      this.mesh(new THREE.CapsuleGeometry(0.045, 0.2, 4, 8), m.hair, h, 0, -0.02, -0.19).rotation.x = 0.45;
    } else if (type === 'mohawk') {
      this.mesh(new THREE.BoxGeometry(0.05, 0.12, 0.3), m.hair, h, 0, 0.17, -0.01);
    } else if (type === 'longhair') {
      this.mesh(new THREE.SphereGeometry(0.17, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), m.hair, h, 0, 0.02, -0.01);
      this.mesh(new THREE.BoxGeometry(0.3, 0.42, 0.07), m.hair, h, 0, -0.12, -0.12);
    } else if (type === 'slick') {
      this.mesh(new THREE.SphereGeometry(0.168, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.4), m.hair, h, 0, 0.03, -0.01);
      this.mesh(new THREE.BoxGeometry(0.2, 0.06, 0.12), m.hair, h, 0, 0.15, 0.07).rotation.x = -0.35;
    } else if (type === 'viking') {
      this.mesh(new THREE.SphereGeometry(0.175, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), this.xm('#8d99ae', 0.35, 0.8), h, 0, 0.03, 0);
      const bone = this.xm('#efe6d2', 0.5, 0.05);
      for (const sx of [-1, 1]) this.mesh(new THREE.ConeGeometry(0.04, 0.2, 8), bone, h, sx * 0.17, 0.14, 0).rotation.z = -sx * 0.9;
    } else if (type === 'helmet') {
      this.mesh(new THREE.SphereGeometry(0.19, 18, 12, Math.PI * 0.78, Math.PI * 1.44, 0, Math.PI * 0.7), m.accent, h, 0, 0.01, 0).scale.set(1, 1.08, 1.04);
      this.mesh(new THREE.BoxGeometry(0.035, 0.12, 0.36), m.hair, h, 0, 0.2, -0.02);
    } else if (type === 'bucket') {
      this.mesh(new THREE.CylinderGeometry(0.13, 0.165, 0.11, 16), m.accent, h, 0, 0.15, 0);
      this.mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.015, 20), m.accent, h, 0, 0.1, 0);
    } else if (type === 'chef') {
      const white = this.xm('#ffffff', 0.8, 0);
      this.mesh(new THREE.CylinderGeometry(0.15, 0.14, 0.2, 16), white, h, 0, 0.22, 0);
      this.mesh(new THREE.SphereGeometry(0.18, 14, 10), white, h, 0, 0.36, 0).scale.set(1, 0.6, 1);
    }
    if (ex.includes('goggles') && type !== 'goggles') {
      this.mesh(new THREE.TorusGeometry(0.163, 0.016, 6, 20), m.dark, h, 0, 0.1, 0).rotation.x = Math.PI / 2 - 0.2;
      for (const sx of [-1, 1]) this.mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.035, 12), m.accent, h, sx * 0.06, 0.12, 0.145).rotation.x = Math.PI / 2;
    }
    if (ex.includes('moustache')) this.mesh(new THREE.BoxGeometry(0.13, 0.03, 0.03), m.hair, h, 0, -0.04, 0.155);
    if (ex.includes('headband')) {
      this.mesh(new THREE.TorusGeometry(0.162, 0.022, 6, 22), m.accent, h, 0, 0.08, 0).rotation.x = Math.PI / 2 - 0.12;
      for (const sx of [-1, 1]) this.mesh(new THREE.BoxGeometry(0.04, 0.16, 0.012), m.accent, h, sx * 0.03, 0.0, -0.17).rotation.z = sx * 0.3;
    }
    if (ex.includes('horns')) for (const sx of [-1, 1]) this.mesh(new THREE.ConeGeometry(0.038, 0.22, 8), m.dark, h, sx * 0.1, 0.17, 0.03).rotation.set(-0.35, 0, -sx * 0.55);
    if (ex.includes('facemask')) this.mesh(new THREE.BoxGeometry(0.24, 0.1, 0.06), m.body2, h, 0, -0.06, 0.13);
    if (ex.includes('shades')) this.mesh(new THREE.BoxGeometry(0.24, 0.05, 0.025), m.dark, h, 0, 0.025, 0.158);
    if (ex.includes('beard')) this.mesh(new THREE.SphereGeometry(0.11, 12, 10), m.hair, h, 0, -0.11, 0.08).scale.set(1.05, 1.15, 0.65);
  }

  buildStatus() {
    const glowM = (c, o = 1) => new THREE.SpriteMaterial({ map: glowTex(), color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending });
    this.aura = new THREE.Sprite(glowM(this.look.glow || '#fff', 0)); this.aura.scale.set(2.6, 3.2, 1); this.aura.position.y = 0.95; this.root.add(this.aura);
    // shield bubble
    const hex = hexTex().clone(); hex.wrapS = hex.wrapT = THREE.RepeatWrapping; hex.repeat.set(6, 4); hex.needsUpdate = true;
    this.shieldMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { color: { value: new THREE.Color(this.look.glow || '#9bf6ff') }, strength: { value: 0 }, map: { value: hex }, time: { value: 0 } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec2 vUv; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 color; uniform float strength; uniform sampler2D map; uniform float time; varying vec3 vN; varying vec3 vV; varying vec2 vUv; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 2.2); float h = texture2D(map, vUv + vec2(time*0.05, 0.0)).r; float a = (f * 0.9 + h * 0.25) * strength; gl_FragColor = vec4(color * a * 1.6, a); }',
    });
    this.shield = new THREE.Mesh(new THREE.SphereGeometry(1.05, 24, 16), this.shieldMat); this.shield.position.y = 0.95; this.shield.visible = false; this.root.add(this.shield);
    // ice block
    this.ice = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 1), new THREE.MeshStandardMaterial({ color: 0xbfefff, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.55, envMapIntensity: 2 }));
    this.ice.scale.set(0.8, 1.25, 0.8); this.ice.position.y = 0.95; this.ice.visible = false; this.root.add(this.ice);
    // marker ring under the feet (player / team colour)
    this.marker = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.68, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.0, depthWrite: false, toneMapped: false }));
    this.marker.rotation.x = -Math.PI / 2; this.marker.position.y = 0.03; this.root.add(this.marker);
    this.mirror = new THREE.Mesh(new THREE.CircleGeometry(0.55, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(this.look.glow || '#fff').multiplyScalar(1.8), transparent: true, opacity: 0.35, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.mirror.position.set(0, 1.15, 0.6); this.mirror.visible = false; this.root.add(this.mirror);
  }

  setMarker(color, opacity = 0.75) { if (this.marker) { this.marker.material.color.set(color).multiplyScalar(1.6); this.marker.material.opacity = opacity; } }
  hitFlash(k = 1) { this.flash = 0.09 * k; }

  // World position of a body part (for effects): 'handR', 'handL', 'head', 'chest', 'footL', 'footR'.
  part(name, v = new THREE.Vector3()) {
    const o = name === 'handR' ? this.arms.R.hand : name === 'handL' ? this.arms.L.hand : name === 'head' ? this.head : name === 'footL' ? this.legs.L.foot : name === 'footR' ? this.legs.R.foot : this.chest;
    return o.getWorldPosition(v);
  }

  // ---- pose selection ---------------------------------------------------------------------
  computeTarget(s, speed, latV) {
    const t = this.time, st = s.st, at = s.at || 0;
    let p;
    switch (st) {
      case 'intro': p = INTRO; break;
      case 'idle': case 'move': {
        const amp = Math.min(1, speed / 6.5);
        if (amp < 0.08) {
          const br = Math.sin(t * 2.2) * 0.03;
          p = P({ lean: STANCE.lean + br, y: br * 0.3, sLx: STANCE.sLx + br, sRx: STANCE.sRx - br });
        } else {
          const ph = (s.stride || 0) * (Math.PI * 2 / 2.2);
          const sn = Math.sin(ph), cs = Math.cos(ph);
          p = P({
            y: -0.04 * amp + Math.abs(sn) * 0.05 * amp, lean: 0.1 + 0.25 * amp, twist: -sn * 0.18 * amp, tilt: -latV * 0.25,
            hLx: -sn * 0.85 * amp, hRx: sn * 0.85 * amp, kL: 0.25 + Math.max(0, -cs) * 1.2 * amp, kR: 0.25 + Math.max(0, cs) * 1.2 * amp,
            hLz: 0.05, hRz: 0.05,
            sLx: sn * 0.8 * amp - 0.25, sRx: -sn * 0.8 * amp - 0.25, eL: 1.2 + 0.3 * amp, eR: 1.2 + 0.3 * amp, sLz: 0.15, sRz: 0.15,
          });
        }
        break;
      }
      case 'attack': {
        const mv = MOVES[s.mv], P2 = MOVE_POSES[s.mv];
        if (!mv || !P2) { p = STANCE; break; }
        const a = mv.startup, b = a + mv.active, c = b + mv.recovery;
        if (at < a) p = mix(STANCE, P2.W, ease(at / a));
        else if (at < b) p = mix(P2.W, P2.K, out((at - a) / mv.active * 1.6));
        else p = mix(P2.K, STANCE, ease((at - b) / (c - b)));
        p = { ...p };
        break;
      }
      case 'cast': {
        const cp = s.ult && s.mv !== 'flurry' && s.mv !== 'beam' ? (CAST_POSES[s.mv] || POWER_UP) : CAST_POSES[s.mv] || POWER_UP;
        const ct = s.ct || 0.3;
        if (at < ct) p = mix(STANCE, cp.C, ease(at / Math.max(0.05, ct)));
        else {
          const k = (at - ct);
          p = { ...cp.F };
          if (s.mv === 'flurry') { p.twist = Math.sin(k * 30) * 1.1; p.sRx = -1.2 + Math.cos(k * 30) * 0.6; p.sRz = Math.sin(k * 30) * 0.7; }
          if (s.mv === 'beam') { p.y = -0.05 + Math.sin(k * 40) * 0.01; }
        }
        if (s.ult && at < ct) { p = { ...p, y: p.y + Math.sin(t * 30) * 0.01 }; }
        break;
      }
      case 'block': p = P({ y: -0.06, lean: 0.15, twist: 0, hx: 0.25, sLx: -1.45, sRx: -1.45, sLz: -0.35, sRz: -0.35, eL: 2.35, eR: 2.25, kL: 0.6, kR: 0.5 }); break;
      case 'dodge': {
        const k = Math.min(1, (s.stt || 0) / 0.34);
        p = P({ y: -0.22 * Math.sin(k * Math.PI), lean: 0.3, tilt: -latV * 0.6, kL: 1.3, kR: 1.3, hLx: -0.9, hRx: -0.5, sLx: -0.6, sRx: -0.6, sLz: -0.2, sRz: -0.2, eL: 2.2, eR: 2.2 });
        break;
      }
      case 'hitstun': {
        const k = Math.max(0, 1 - (s.stt || 0) * 3);
        if (s.y > 0.3) p = P({ pitch: -0.6, lean: -0.4, hx: -0.5, sLx: -2.5, sRx: -2.2, sLz: 0.8, sRz: 0.9, eL: 0.4, eR: 0.5, hLx: -0.6, kL: 1.2, hRx: 0.2, kR: 0.6 });
        else p = P({ y: -0.05, lean: -0.35 * (0.4 + k), hx: -0.45 * (0.3 + k), twist: 0.3 * k, sLx: -0.4, sRx: -0.2, sLz: 0.6 * (0.3 + k), sRz: 0.7 * (0.3 + k), eL: 0.8, eR: 0.7, kL: 0.4, kR: 0.4 });
        break;
      }
      case 'down': case 'ko': {
        const k = Math.min(1, (s.stt || 0) / 0.45);
        p = s.y > 0.25 ? mix(STANCE, P({ pitch: -1.0, lean: -0.6, sLx: -2.7, sRx: -2.5, sLz: 0.9, sRz: 0.7, hLx: -0.8, kL: 1.0 }), out(k)) : mix(P({ pitch: -1.0, lean: -0.6, sLx: -2.7, sRx: -2.5 }), LYING, out(k * 1.5));
        p = { ...p }; p.y = 0;
        break;
      }
      case 'getup': {
        const k = Math.min(1, (s.stt || 0) / 0.45);
        p = mix(LYING, P({ y: -0.2, lean: 0.5, kL: 1.4, kR: 1.2, hLx: -1.0, hRx: -0.4 }), ease(k));
        break;
      }
      case 'frozen': return this.pose; // hold the pose; the ice block is drawn over it
      case 'taunt': p = (TAUNTS[this.pname] || TAUNTS.ADAPTIVE)(t); break;
      case 'victory': p = (VICTORY[this.pname] || VICTORY.default)(t); break;
      case 'defeat': p = DEFEAT; break;
      default: p = STANCE;
    }
    if (s.fly && s.y > 0.6 && (st === 'idle' || st === 'move')) p = { ...p, kL: 0.7, kR: 0.5, hLx: -0.3, hRx: 0.1, y: Math.sin(t * 3) * 0.03 };
    return p;
  }

  // s: snapshot fighter (interpolated), speed m/s, latV: sideways speed fraction (-1..1)
  update(s, dt, speed = 0, latV = 0) {
    this.time += dt; this.speed = speed;
    const pose = this.computeTarget(s, speed, latV);
    const st = s.st;
    const fast = st === 'attack' || st === 'hitstun' || st === 'dodge' || st === 'block' ? 34 : st === 'cast' ? 20 : st === 'down' || st === 'ko' || st === 'getup' ? 16 : 12;
    if (st !== this.lastState && (st === 'hitstun')) { for (const k of KEYS) this.pose[k] += (pose[k] - this.pose[k]) * 0.6; }
    this.lastState = st;
    if (pose !== this.pose) {
      const a = 1 - Math.exp(-fast * dt);
      for (const k of KEYS) { const v = pose[k]; if (v !== undefined) this.pose[k] += (v - this.pose[k]) * a; }
    }
    this.apply(s);
    this.updateStatus(s, dt);
  }

  apply(s) {
    const q = this.pose, d = this.d;
    this.root.position.set(s.x, s.y, s.z);
    this.root.rotation.y = s.face;
    this.root.scale.setScalar(this.u * (s.sc || 1));
    // keep the feet on the floor when standing
    let lift = 0;
    if (Math.abs(q.pitch) < 0.3) {
      const legY = (hx, k) => d.thigh * Math.cos(hx) + d.shin * Math.cos(hx + k);
      const minLeg = Math.max(legY(q.hLx, q.kL), legY(q.hRx, q.kR));
      lift = minLeg - (d.thigh + d.shin);
    }
    const lying = Math.min(1, Math.abs(q.pitch) / (Math.PI / 2));
    this.body.position.y = q.y + lift * (1 - lying) + lying * 0.17;
    this.body.rotation.set(q.pitch, q.yaw, q.roll);
    this.spine.rotation.set(q.lean, q.twist, q.tilt);
    this.head.rotation.set(q.hx, q.hy, 0);
    const A = this.arms;
    A.L.sh.rotation.set(q.sLx, 0, q.sLz); A.L.el.rotation.x = -q.eL;
    A.R.sh.rotation.set(q.sRx, 0, -q.sRz); A.R.el.rotation.x = -q.eR;
    const G = this.legs;
    G.L.hip.rotation.set(q.hLx, 0, q.hLz); G.L.kn.rotation.x = q.kL;
    G.R.hip.rotation.set(q.hRx, 0, -q.hRz); G.R.kn.rotation.x = q.kR;
    G.L.foot.rotation.x = -(q.hLx + q.kL) * 0.6; G.R.foot.rotation.x = -(q.hRx + q.kR) * 0.6;
    if (this.cape) this.cape.rotation.x = 0.15 + Math.min(0.9, (this.speed || 0) * 0.12) + Math.sin(this.time * 7) * 0.05 - q.lean * 0.5;
    if (this.scarf) this.scarf.rotation.x = 0.4 + Math.min(1.1, (this.speed || 0) * 0.15) + Math.sin(this.time * 9) * 0.1;
    if (this.tail) this.tail.rotation.set(1.0 - Math.min(0.5, (this.speed || 0) * 0.06), Math.sin(this.time * 5) * 0.35, 0);
    if (this.crystals) this.crystals.rotation.y = this.time * 1.4;
  }

  updateStatus(s, dt) {
    if (this.opts.ghost) return;
    // hit flash
    if (this.flash > 0) this.flash -= dt;
    const fl = this.flash > 0 ? 1 : 0;
    const frozen = s.st === 'frozen';
    for (const m of this.mats) {
      if (!m.emissive) continue;
      const tr = s.tr ? 0.18 : 0;
      if (fl) m.emissive.setRGB(1.4, 1.4, 1.4);
      else if (frozen) m.emissive.setRGB(0.1, 0.25, 0.35);
      else if (s.rage) m.emissive.setRGB(0.35, 0.02, 0.02);
      else if (tr) m.emissive.copy(this.trColor || this.glowBase).multiplyScalar(0.12);
      else m.emissive.setRGB(0, 0, 0);
      const wantT = s.inv ? 0.13 : this.opts.opacity ?? 1;
      if (Math.abs(m.opacity - wantT) > 0.01 || (wantT < 1) !== m.transparent) { m.transparent = wantT < 1; m.opacity = wantT; m.depthWrite = wantT >= 1; m.needsUpdate = true; }
      if (m.userData.r != null) m.roughness = s.wet ? Math.min(m.userData.r, 0.22) : m.userData.r;
    }
    // transformation glow
    if (s.tr && !this.trColor) this.trColor = new THREE.Color(this.def.transform?.color || this.look.glow || '#fff');
    const g = this.m.glow.color;
    if (s.tr) g.copy(this.trColor).multiplyScalar(3.2 + Math.sin(this.time * 8) * 0.6);
    else g.copy(this.glowBase);
    // aura: transformed, ultimate charge, rage, low hp
    let auraA = 0, auraC = this.look.glow || '#fff';
    if (s.tr) { auraA = 0.5 + Math.sin(this.time * 10) * 0.12; auraC = this.def.transform?.color || auraC; }
    if (s.st === 'cast' && (s.ult || s.mv === 'transform') && s.at < (s.ct || 0)) { auraA = 0.5; }
    if (s.rage) { auraA = Math.max(auraA, 0.6); auraC = '#ff2a2a'; }
    if (s.inv) auraA = 0;
    this.aura.material.opacity += (auraA - this.aura.material.opacity) * Math.min(1, dt * 8);
    this.aura.material.color.set(auraC);
    // shield, ice, mirror
    this.shield.visible = s.sh > 0;
    if (s.sh > 0) { this.shieldMat.uniforms.strength.value = 0.35 + 0.65 * s.sh; this.shieldMat.uniforms.time.value = this.time; this.shield.rotation.y += dt; }
    this.ice.visible = frozen;
    this.mirror.visible = !!s.refl;
    if (s.refl) this.mirror.rotation.z += dt * 2;
    if (this.antennaTip) this.antennaTip.visible = Math.sin(this.time * 4) > 0;
  }

  copyPoseFrom(rig) {
    for (const k of KEYS) this.pose[k] = rig.pose[k];
    this.root.position.copy(rig.root.position); this.root.rotation.copy(rig.root.rotation); this.root.scale.copy(rig.root.scale);
    this.apply({ x: rig.root.position.x, y: rig.root.position.y, z: rig.root.position.z, face: rig.root.rotation.y, sc: rig.root.scale.x / rig.u });
  }

  dispose() {
    this.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    for (const m of this.mats) m.dispose();
    if (this.m.glow && this.m.glow.dispose) this.m.glow.dispose();
  }
}
