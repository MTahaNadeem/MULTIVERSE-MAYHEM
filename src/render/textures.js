// Procedural textures drawn on 2D canvases, so the game ships with no image files.
import * as THREE from 'three';

export function prng(seed = 1) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvasTex(w, h, draw, { repeat = null, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  t.anisotropy = 8;
  return t;
}

const cache = {};
const once = (k, f) => cache[k] || (cache[k] = f());

// Soft round glow for sprites and particles.
export const glowTex = () => once('glow', () => canvasTex(128, 128, (g, w) => {
  const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.18, 'rgba(255,255,255,0.75)');
  r.addColorStop(0.45, 'rgba(255,255,255,0.22)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, w);
}));

// Four-point star flare for impacts.
export const flareTex = () => once('flare', () => canvasTex(256, 256, (g, w) => {
  const c = w / 2;
  const r = g.createRadialGradient(c, c, 0, c, c, c);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.12, 'rgba(255,255,255,0.8)');
  r.addColorStop(0.3, 'rgba(255,255,255,0.15)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, w);
  g.globalCompositeOperation = 'lighter';
  for (const [sx, sy] of [[1, 0.035], [0.035, 1]]) {
    const lg = g.createRadialGradient(c, c, 0, c, c, c);
    lg.addColorStop(0, 'rgba(255,255,255,0.9)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
    g.save(); g.translate(c, c); g.scale(sx, sy); g.translate(-c, -c);
    g.fillStyle = lg; g.beginPath(); g.arc(c, c, c, 0, Math.PI * 2); g.fill(); g.restore();
  }
}));

// Ring texture for shockwaves and telegraphs.
export const ringTex = () => once('ring', () => canvasTex(256, 256, (g, w) => {
  const c = w / 2;
  const r = g.createRadialGradient(c, c, c * 0.62, c, c, c);
  r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.55, 'rgba(255,255,255,0.9)');
  r.addColorStop(0.7, 'rgba(255,255,255,0.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, w);
}));

// Telegraph: dashed target circle on the ground.
export const targetTex = () => once('target', () => canvasTex(256, 256, (g, w) => {
  const c = w / 2;
  g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 10;
  g.setLineDash([22, 14]); g.beginPath(); g.arc(c, c, c - 10, 0, Math.PI * 2); g.stroke();
  g.setLineDash([]); g.lineWidth = 4; g.globalAlpha = 0.5;
  g.beginPath(); g.arc(c, c, c * 0.55, 0, Math.PI * 2); g.stroke();
  const r = g.createRadialGradient(c, c, 0, c, c, c);
  r.addColorStop(0, 'rgba(255,255,255,0.25)'); r.addColorStop(1, 'rgba(255,255,255,0.05)');
  g.globalAlpha = 1; g.fillStyle = r; g.beginPath(); g.arc(c, c, c - 10, 0, Math.PI * 2); g.fill();
}));

// Hexagon grid for shields and the arena barrier.
export const hexTex = () => once('hex', () => canvasTex(256, 256, (g, w) => {
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3;
  const s = 22, hgt = Math.sqrt(3) * s;
  for (let row = -1; row < w / hgt + 1; row++) {
    for (let col = -1; col < w / (s * 1.5) + 1; col++) {
      const x = col * s * 1.5, y = row * hgt + (col % 2 ? hgt / 2 : 0);
      g.beginPath();
      for (let i = 0; i <= 6; i++) { const a = (Math.PI / 3) * i; g.lineTo(x + s * Math.cos(a), y + s * Math.sin(a)); }
      g.stroke();
    }
  }
}, { repeat: [1, 1] }));

// Lit office windows for the skyline (emissive map) and its darker colour map.
export function windowTex(seed = 7) {
  return once('win' + seed, () => {
    const rnd = prng(seed);
    const lit = ['#ffd9a0', '#ffe7c2', '#cfe8ff', '#9fdcff', '#ff9ee8', '#fff4d6'];
    return canvasTex(256, 512, (g, w, h) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      const cw = w / 8, ch = h / 24;
      for (let y = 0; y < 24; y++) {
        const rowOn = rnd() < 0.85;
        for (let x = 0; x < 8; x++) {
          if (!rowOn || rnd() < 0.55) continue;
          g.globalAlpha = 0.35 + rnd() * 0.65;
          g.fillStyle = lit[(rnd() * lit.length) | 0];
          g.fillRect(x * cw + 4, y * ch + 4, cw - 8, ch - 7);
        }
      }
      g.globalAlpha = 1;
    }, { repeat: [1, 1] });
  });
}

// Rooftop floor: concrete panels, helipad markings, hazard ring. World size S metres.
export function floorTextures(arena, S) {
  const N = 2048, px = N / S, R = arena.radius;
  const rnd = prng(42);
  const toPx = (m) => (m + S / 2) * px;
  const map = canvasTex(N, N, (g) => {
    g.fillStyle = '#17191f'; g.fillRect(0, 0, N, N);
    for (let i = 0; i < 26000; i++) {
      const v = 18 + rnd() * 26;
      g.fillStyle = `rgba(${v},${v + 2},${v + 8},${0.25 + rnd() * 0.35})`;
      const s = 1 + rnd() * 5;
      g.fillRect(rnd() * N, rnd() * N, s, s);
    }
    g.strokeStyle = 'rgba(5,6,9,0.9)'; g.lineWidth = 3;
    for (let m = -S / 2; m <= S / 2; m += 2.5) {
      g.beginPath(); g.moveTo(toPx(m), 0); g.lineTo(toPx(m), N); g.stroke();
      g.beginPath(); g.moveTo(0, toPx(m)); g.lineTo(N, toPx(m)); g.stroke();
    }
    const c = toPx(0);
    g.fillStyle = 'rgba(40,44,62,0.35)'; g.beginPath(); g.arc(c, c, R * px, 0, Math.PI * 2); g.fill();
    // skid marks
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineCap = 'round';
    for (let i = 0; i < 18; i++) {
      g.lineWidth = 6 + rnd() * 14; g.beginPath();
      const a = rnd() * 6.28, r = rnd() * R * px * 0.9;
      g.arc(c, c, r, a, a + 0.2 + rnd() * 0.6); g.stroke();
    }
    // helipad
    g.strokeStyle = 'rgba(232,185,35,0.55)'; g.lineWidth = 0.32 * px;
    g.beginPath(); g.arc(c, c, 5.4 * px, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(232,185,35,0.5)';
    g.fillRect(c - 1.6 * px, c - 2.1 * px, 0.55 * px, 4.2 * px);
    g.fillRect(c + 1.05 * px, c - 2.1 * px, 0.55 * px, 4.2 * px);
    g.fillRect(c - 1.6 * px, c - 0.28 * px, 3.2 * px, 0.56 * px);
    // hazard ring just inside the arena edge
    const segs = 96;
    for (let i = 0; i < segs; i++) {
      g.strokeStyle = i % 2 ? 'rgba(232,185,35,0.6)' : 'rgba(10,10,10,0.7)';
      g.lineWidth = 0.42 * px;
      g.beginPath(); g.arc(c, c, (R - 0.55) * px, (i / segs) * 6.283, ((i + 1) / segs) * 6.283); g.stroke();
    }
    g.font = `bold ${0.9 * px}px Arial`; g.fillStyle = 'rgba(255,255,255,0.18)'; g.textAlign = 'center';
    g.fillText('PAD 07  •  KEEP INSIDE THE BARRIER', c, c + (R - 1.6) * px);
    for (const p of arena.puddles || []) {
      g.fillStyle = 'rgba(4,5,9,0.55)';
      g.beginPath(); g.ellipse(toPx(p.x), toPx(p.z), p.r * px, p.r * px * 0.82, rnd() * 3, 0, Math.PI * 2); g.fill();
    }
  }, {});
  const rough = canvasTex(512, 512, (g, w) => {
    const k = w / S;
    g.fillStyle = 'rgb(175,175,175)'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 900; i++) {
      const v = 90 + rnd() * 120; g.fillStyle = `rgb(${v},${v},${v})`;
      g.beginPath(); g.ellipse(rnd() * w, rnd() * w, 2 + rnd() * 18, 2 + rnd() * 6, rnd() * 3, 0, 6.3); g.fill();
    }
    for (const p of arena.puddles || []) {
      const r = g.createRadialGradient((p.x + S / 2) * k, (p.z + S / 2) * k, 0, (p.x + S / 2) * k, (p.z + S / 2) * k, p.r * k * 1.25);
      r.addColorStop(0, 'rgb(10,10,10)'); r.addColorStop(0.75, 'rgb(25,25,25)'); r.addColorStop(1, 'rgba(120,120,120,0)');
      g.fillStyle = r; g.fillRect(0, 0, w, w);
    }
  }, { srgb: false });
  return { map, rough };
}

export function crateTex(accent = '#ff3355', label = 'MM-07') {
  return once('crate' + accent + label, () => canvasTex(256, 256, (g, w) => {
    g.fillStyle = '#2a2f3a'; g.fillRect(0, 0, w, w);
    g.fillStyle = '#353b48';
    for (let x = 12; x < w; x += 30) g.fillRect(x, 10, 16, w - 20);
    g.strokeStyle = '#151820'; g.lineWidth = 12; g.strokeRect(6, 6, w - 12, w - 12);
    g.fillStyle = accent; g.fillRect(6, w * 0.7, w - 12, 18);
    g.fillStyle = 'rgba(255,255,255,0.75)'; g.font = 'bold 30px Arial'; g.textAlign = 'center';
    g.fillText(label, w / 2, w * 0.45);
  }));
}

export function hazardTex() {
  return once('hazard', () => canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#8d8f94'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e8b923';
    for (let x = -h; x < w + h; x += 48) { g.beginPath(); g.moveTo(x, h * 0.25); g.lineTo(x + 24, h * 0.25); g.lineTo(x + 24 + h * 0.5, h * 0.75); g.lineTo(x + h * 0.5, h * 0.75); g.fill(); }
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, h * 0.75, w, h * 0.25);
  }));
}

// Neon sign text. Returns a texture sized to the text.
export function signTex(lines, { color = '#ff3fd8', bg = 'rgba(0,0,0,0)', font = 'Arial Black, Arial', w = 1024, h = 384, glow = 28 } = {}) {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const n = lines.length;
    lines.forEach((ln, i) => {
      const t = typeof ln === 'string' ? { text: ln } : ln;
      const size = t.size || (h / n) * 0.62;
      g.font = `900 ${size}px ${font}`;
      g.shadowColor = t.color || color; g.shadowBlur = glow;
      g.fillStyle = t.color || color;
      const y = (h / n) * (i + 0.5);
      g.fillText(t.text, w / 2, y);
      g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,0.85)';
      g.font = `900 ${size * 0.985}px ${font}`;
      g.fillText(t.text, w / 2, y);
    });
  });
}

export function streetTex() {
  return once('street', () => canvasTex(1024, 1024, (g, w) => {
    const rnd = prng(99);
    g.fillStyle = '#030306'; g.fillRect(0, 0, w, w);
    for (let i = 0; i <= 16; i++) {
      const p = (i / 16) * w;
      g.strokeStyle = i % 4 ? 'rgba(255,170,70,0.45)' : 'rgba(255,190,110,0.85)';
      g.lineWidth = i % 4 ? 2 : 5;
      g.beginPath(); g.moveTo(p, 0); g.lineTo(p, w); g.stroke();
      g.beginPath(); g.moveTo(0, p); g.lineTo(w, p); g.stroke();
    }
    for (let i = 0; i < 500; i++) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(255,80,60,0.9)' : 'rgba(255,240,200,0.9)';
      const on = (rnd() * 17 | 0) * (w / 16), along = rnd() * w;
      if (rnd() < 0.5) g.fillRect(on - 1, along, 3, 3); else g.fillRect(along, on - 1, 3, 3);
    }
  }, { repeat: [3, 3] }));
}
