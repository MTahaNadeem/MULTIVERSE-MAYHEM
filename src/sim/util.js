// Small math + deterministic RNG helpers shared by the simulation (no rendering code here).
export const DT = 1 / 60;
export const TAU = Math.PI * 2;

export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  const r = () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.chance = (p) => r() < p;
  r.sign = () => (r() < 0.5 ? -1 : 1);
  return r;
}

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const len2 = (x, z) => Math.sqrt(x * x + z * z);
export const dist2 = (a, b) => len2(b.x - a.x, b.z - a.z);
export const angleTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z); // yaw: 0 = +z
export function wrapAngle(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }
export function turnToward(cur, target, maxStep) {
  const d = wrapAngle(target - cur);
  return cur + clamp(d, -maxStep, maxStep);
}
export function norm(x, z) { const l = len2(x, z); return l > 1e-6 ? { x: x / l, z: z / l } : { x: 0, z: 0 }; }
export const fwd = (yaw) => ({ x: Math.sin(yaw), z: Math.cos(yaw) });

// Segment (ax,az)->(bx,bz) against an axis-aligned box. Returns entry fraction 0..1 or -1.
export function segBox(ax, az, bx, bz, box, pad = 0) {
  const minX = box.x - box.w / 2 - pad, maxX = box.x + box.w / 2 + pad;
  const minZ = box.z - box.d / 2 - pad, maxZ = box.z + box.d / 2 + pad;
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dz = bz - az;
  for (const [p, d, lo, hi] of [[ax, dx, minX, maxX], [az, dz, minZ, maxZ]]) {
    if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return -1; continue; }
    let ta = (lo - p) / d, tb = (hi - p) / d;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 > t1) return -1;
  }
  return t0;
}

// Push a circle out of a box. Returns {x,z,hit,nx,nz}.
export function circleBox(px, pz, r, box) {
  const cx = clamp(px, box.x - box.w / 2, box.x + box.w / 2);
  const cz = clamp(pz, box.z - box.d / 2, box.z + box.d / 2);
  let dx = px - cx, dz = pz - cz;
  const d = len2(dx, dz);
  if (d >= r) return { x: px, z: pz, hit: false };
  if (d < 1e-6) { // centre inside the box: push out along the smallest axis
    const ox = box.w / 2 - Math.abs(px - box.x), oz = box.d / 2 - Math.abs(pz - box.z);
    if (ox < oz) { const s = Math.sign(px - box.x) || 1; return { x: box.x + s * (box.w / 2 + r), z: pz, hit: true, nx: s, nz: 0 }; }
    const s = Math.sign(pz - box.z) || 1; return { x: px, z: box.z + s * (box.d / 2 + r), hit: true, nx: 0, nz: s };
  }
  dx /= d; dz /= d;
  return { x: cx + dx * r, z: cz + dz * r, hit: true, nx: dx, nz: dz };
}

// Closest approach of a moving point to a fixed point: returns {t, d} for t >= 0.
export function closestApproach(px, pz, vx, vz, qx, qz) {
  const rx = qx - px, rz = qz - pz;
  const vv = vx * vx + vz * vz;
  const t = vv > 1e-6 ? Math.max(0, (rx * vx + rz * vz) / vv) : 0;
  const cx = px + vx * t - qx, cz = pz + vz * t - qz;
  return { t, d: len2(cx, cz) };
}
