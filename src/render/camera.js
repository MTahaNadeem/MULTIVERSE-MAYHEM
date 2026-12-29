// Camera director: keeps every standing fighter in frame for any aspect ratio (9:16 reels,
// 16:9, 1:1), cuts to cinematic shots for intros, ultimates, KOs and victories, and adds
// trauma-based shake, zoom punches and slow motion requests. Matches that people play use the
// steady player camera instead (playerCam): one fixed viewing side, so the controls never turn.

import * as THREE from 'three';

const V = () => new THREE.Vector3();
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const smooth = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));

export class Director {
  constructor(camera) {
    this.cam = camera; this.aspect = camera.aspect;
    this.pos = new THREE.Vector3(0, 7, 16); this.look = new THREE.Vector3(0, 1, 0);
    this.az = 0; this.dist = 14; this.elev = 0.38; this.baseFov = 42; this.fov = 42;
    this.trauma = 0; this.punch = 0; this.t = 0;
    this.shot = null; this.shotT = 0;
    this.timeScale = 1; this.slowT = 0; this.slowTo = 1;
    this.featured = -1; this.introOrder = [];
    this.auto = true; this.free = null;
    this.playerCam = false; this.fixedAz = 0;
    // third-person follow camera (one local player): orbit by mouse / right stick, lock-on
    this.follow = -1; this.lockOn = true; this.yaw = 0; this.pitch = 0.2; this.zoom = 1; this.lockOff = 0;
    this.sens = 1; this.invertY = false; this.followFov = 55; this.lookIdle = 9; this.chaseInit = false;
  }
  // Camera input for the follow camera: mouse pixels or stick deflection, plus zoom steps.
  lookInput(inp, dt) {
    if (!inp || this.follow < 0) return;
    let dx = 0, dy = 0;
    if (inp.mouse) { dx = inp.lx * 0.0032 * this.sens; dy = inp.ly * 0.0026 * this.sens; }
    else { dx = inp.lx * 3.2 * this.sens * dt; dy = inp.ly * 2.2 * this.sens * dt; }
    if (this.invertY) dy = -dy;
    if (dx || dy) this.lookIdle = 0; else this.lookIdle += dt;
    if (this.lockOn) this.lockOff = wrap(this.lockOff - dx); else this.yaw = wrap(this.yaw - dx);
    this.pitch = Math.max(-0.25, Math.min(1.05, this.pitch + dy));
    if (inp.zoom) this.zoom = Math.max(0.6, Math.min(2.2, this.zoom * (inp.zoom > 0 ? 1.12 : 1 / 1.12)));
  }
  toggleLock() { this.lockOn = !this.lockOn; if (!this.lockOn) { this.yaw = wrap(this.yaw); } this.lockOff = 0; }
  setAspect(a) { this.aspect = a; }
  portrait() { return this.aspect < 0.9; }

  // Reduce shake for active players. Session handles the shared slow-motion cues.
  addTrauma(k) { this.trauma = Math.min(1, this.trauma + k * (this.playerCam ? 0.4 : 1)); }
  zoomPunch(k) { this.punch = Math.min(6, this.punch + k * (this.playerCam ? 0.3 : 1)); }
  slowMo(scale, dur, force) { if ((this.playerCam || this.follow >= 0) && !force) return; this.slowTo = scale; this.slowT = dur; }
  // a very short freeze when a blow lands (hit-stop)
  hitStop(d) { this.stopT = Math.max(this.stopT || 0, d); }

  // Continue from a menu camera without a cut: same position, then ease away from it.
  takeOver(cam) {
    this.pos.copy(cam.pos); this.look.copy(cam.target); this.fov = cam.fov; this.snapNext = false; this.carry = true; this.ramp = 0;
  }
  cut(shot) { this.shot = shot; this.shotT = 0; this.snapNext = true; }

  // ---- reacting to the fight ----------------------------------------------------------------
  onEvent(e, ctx) {
    switch (e.type) {
      case 'introStart': this.startIntro(e.dur, ctx); break;
      case 'roundStart': { const flow = this.shot?.carry; this.shot = null; this.featured = -1; if (flow) this.ramp = 0; else this.snapNext = true; break; }
      case 'hit': {
        const k = e.ult ? 0.85 : e.heavy ? 0.68 : e.crit ? 0.25 : Math.min(0.18, e.dmg / 400);
        this.addTrauma(k);
        if (e.heavy || e.crit || e.ult) this.zoomPunch(e.ult ? 6 : 4);
        break;
      }
      case 'parry': this.addTrauma(0.15); this.zoomPunch(1.5); this.slowMo(0.35, 0.35); break;
      case 'explosion': this.addTrauma(Math.min(0.6, 0.15 + (e.radius || 2) * 0.06)); break;
      case 'implode': case 'beamClashEnd': this.addTrauma(0.5); break;
      case 'beamClash': this.addTrauma(0.3); break;
      case 'wallSlam': this.addTrauma(0.25); break;
      case 'coverDestroyed': this.addTrauma(0.2); break;
      case 'land': if (e.hard) this.addTrauma(0.15); break;
      case 'transform': this.addTrauma(0.4); break;
      case 'ko': this.addTrauma(.8); this.zoomPunch(5); break;
      case 'clash': this.addTrauma(.5); this.zoomPunch(3); break;
      case 'perfectDodge': this.zoomPunch(3); break;
      default: break;
    }
  }

  startIntro(dur, ctx) {
    const n = ctx.snap.f.length;
    const wide = 1.3, outro = 0.7;
    const each = Math.max(0.8, (dur - wide - outro) / n);
    this.cut({ kind: 'intro', dur, wide: this.carry ? 2.5 : wide, each: this.carry ? Math.max(0.7, (dur - 2.5 - 0.4) / n) : each, n, carry: this.carry, versus: true });
    if (this.carry) { this.snapNext = false; this.carry = false; }
  }

  // ---- per frame -----------------------------------------------------------------------------
  update(dt, snap, ctx) {
    this.t += dt;
    if (this.stopT > 0) { this.stopT -= dt; this.timeScale = 0.03; if (this.stopT <= 0) this.timeScale = this.slowT > 0 ? this.slowTo : 1; }
    else if (this.slowT > 0) { this.slowT -= dt; this.timeScale = smooth(this.timeScale, this.slowTo, 20, dt); }
    else this.timeScale = smooth(this.timeScale, 1, 6, dt);
    const want = { pos: V(), look: V(), fov: this.baseFov, rate: 3.2 };
    const cue = snap?.cine;
    if (cue) {
      if (this.shot?.start !== cue.start || this.shot.kind !== cue.kind) this.snapNext = true;
      this.shot = cue;
      this.shotT = cue.age;
    } else if (this.shot?.start != null) {
      this.shot = null;
      this.snapNext = true;
    }
    let shot = this.shot;
    if (shot && !cue) { this.shotT += dt; if (this.shotT > shot.dur) { this.shot = shot = null; } }
    if (snap && (snap.mp === 'countdown' || snap.mp === 'fight') && shot && (shot.kind === 'victory' || shot.kind === 'intro')) this.shot = shot = null;
    this.featured = -1;
    if (this.free) this.freeCam(want);
    else if (shot && snap) this.shotCam(shot, snap, ctx, want);
    else if (snap) this.playCam(dt, snap, ctx, want);
    if (this.snapNext) { this.pos.copy(want.pos); this.look.copy(want.look); this.fov = want.fov; this.snapNext = false; }
    else {
      if (this.ramp !== undefined) { this.ramp = Math.min(1, this.ramp + dt / 1.4); want.rate *= this.ramp * this.ramp; if (this.ramp >= 1) this.ramp = undefined; }
      const a = 1 - Math.exp(-want.rate * dt);
      this.pos.lerp(want.pos, a); this.look.lerp(want.look, Math.min(1, a * 1.4)); this.fov += (want.fov - this.fov) * a;
    }
    // shake and punch
    this.trauma = Math.max(0, this.trauma - dt * 1.5);
    this.punch = Math.max(0, this.punch - dt * 14);
    const s = this.trauma * this.trauma * (this.shakeScale ?? 1), T = this.t * 28;
    const nx = Math.sin(T * 1.1) * 0.6 + Math.sin(T * 2.3 + 1.3) * 0.4, ny = Math.sin(T * 1.7 + 0.7) * 0.6 + Math.sin(T * 2.9 + 2.1) * 0.4;
    const cam = this.cam;
    cam.position.copy(this.pos);
    cam.lookAt(this.look);
    cam.translateX(nx * s * 0.35); cam.translateY(ny * s * 0.25);
    cam.rotateZ(Math.sin(T * 1.3 + 0.4) * s * 0.04);
    cam.fov = this.fov - this.punch;
    cam.aspect = this.aspect; cam.updateProjectionMatrix();
  }

  freeCam(want) { want.pos.copy(this.free.pos); want.look.copy(this.free.look); want.rate = 12; }

  living(snap) { const out = []; snap.f.forEach((f, i) => { if (f.st !== 'ko') out.push(i); }); return out.length ? out : snap.f.map((f, i) => i); }

  fightCam(dt, snap, ctx, want) {
    const idx = this.living(snap), F = snap.f;
    const pts = idx.map((i) => new THREE.Vector3(F[i].x, Math.max(0, F[i].y) + 0.9 * (F[i].sc || 1) * ctx.heightOf(i), F[i].z));
    // include big active hazards (gravity wells, beams) so they stay readable
    for (const b of snap.b) pts.push(new THREE.Vector3(b.x + b.dx * b.len * 0.5, 1, b.z + b.dz * b.len * 0.5));
    const c = V(); for (const p of pts) c.add(p); c.multiplyScalar(1 / pts.length);
    // principal axis of the spread (ground plane)
    let sxx = 0, szz = 0, sxz = 0;
    for (const p of pts) { const dx = p.x - c.x, dz = p.z - c.z; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
    const spread = Math.sqrt((sxx + szz) / pts.length);
    const axis = 0.5 * Math.atan2(2 * sxz, sxx - szz); // angle of the main axis from +x toward +z
    // camera looks across the main axis; portrait shots look more along it so fighters stack
    const off = this.portrait() ? 0.62 : 0.22;
    const perpA = Math.atan2(-Math.sin(axis), Math.cos(axis)); // yaw (atan2(x,z)) of the axis normal
    const cands = [perpA + off, perpA - off, perpA + Math.PI + off, perpA + Math.PI - off];
    if (spread < 1.2) cands.push(this.az);
    let best = this.az, bd = 1e9;
    for (const a of cands) { const d = Math.abs(wrap(a - this.az)); if (d < bd) { bd = d; best = a; } }
    const maxTurn = (spread < 1.5 ? 0.25 : 0.7) * dt;
    this.az += Math.max(-maxTurn, Math.min(maxTurn, wrap(best - this.az)));
    this.az = wrap(this.az);
    const elev = (this.portrait() ? 0.5 : 0.36) + Math.min(0.12, (idx.length - 2) * 0.05);
    const dir = new THREE.Vector3(Math.sin(this.az) * Math.cos(elev), Math.sin(elev), Math.cos(this.az) * Math.cos(elev));
    // fit all points: distance so each point plus a margin is inside both half-angles
    const fov = this.baseFov * (this.portrait() ? 1.08 : 1);
    const tanV = Math.tan((fov * Math.PI) / 360), tanH = tanV * this.aspect;
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize();
    const up = new THREE.Vector3().crossVectors(dir, right).normalize();
    // centre the frame on the points' extents in camera space
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const p of pts) { const r = V().subVectors(p, c); const x = r.dot(right), y = r.dot(up); minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    const look = c.clone().addScaledVector(right, (minX + maxX) / 2).addScaledVector(up, (minY + maxY) / 2);
    const mx = 1.6, my = 1.3;
    let d = 0;
    for (const p of pts) {
      const r = V().subVectors(p, look);
      const x = Math.abs(r.dot(right)) + mx, y = Math.abs(r.dot(up)) + my, z = r.dot(dir);
      d = Math.max(d, x / tanH + z, y / tanV + z);
    }
    const minD = this.portrait() ? 9 : 7.5;
    d = Math.max(minD, Math.min(30, d));
    this.dist = smooth(this.dist, d, d > this.dist ? 4 : 1.6, dt);
    look.y = Math.max(0.9, Math.min(look.y, 2.2));
    want.look.copy(look); want.pos.copy(look).addScaledVector(dir, this.dist);
    want.pos.y = Math.max(1.2, want.pos.y);
    want.fov = fov; want.rate = 3.4;
  }

  playCam(dt, snap, ctx, want) {
    if (this.follow >= 0 && snap.f[this.follow]) this.chaseCam(dt, snap, ctx, want);
    else if (this.playerCam) this.steadyCam(dt, snap, ctx, want);
    else this.fightCam(dt, snap, ctx, want);
  }

  // Third-person camera behind the player's fighter, over the right shoulder. With lock-on it
  // stays on the line from the target through the player (mouse adds an offset that eases back),
  // pulls back as the two separate, and rises to keep jumps and launches in frame.
  chaseCam(dt, snap, ctx, want) {
    const F = snap.f, f = F[this.follow];
    const h = ctx.heightOf(this.follow) * (f.sc || 1);
    const tg = f.tg >= 0 && F[f.tg] && F[f.tg].st !== 'ko' ? F[f.tg] : null;
    const pivot = V().set(f.x, f.y * 0.85 + 1.45 * h, f.z);
    let sep = 0;
    if (tg) sep = Math.hypot(tg.x - f.x, tg.z - f.z);
    if (this.lockOn && tg) {
      const base = Math.atan2(f.x - tg.x, f.z - tg.z);
      if (!this.chaseInit) { this.yaw = base; this.chaseInit = true; }
      if (this.lookIdle > 1.2) this.lockOff *= Math.exp(-dt * 1.4);
      // follow the lock line, but turn smoothly so circling targets do not whip the view
      const goal = wrap(base + this.lockOff);
      const maxTurn = (sep < 2 ? 2.2 : 5) * dt;
      this.yaw = wrap(this.yaw + Math.max(-maxTurn, Math.min(maxTurn, wrap(goal - this.yaw) * Math.min(1, dt * 8))));
    } else if (!this.chaseInit) { this.yaw = f.face + Math.PI; this.chaseInit = true; }
    else if (this.lookIdle > 1.2 && this.ran && dt > 0) {
      // unlocked and nobody is turning the camera: drift round behind the way the fighter runs
      const dx = f.x - this.ran.x, dz = f.z - this.ran.z, v = Math.hypot(dx, dz) / dt, g = wrap(Math.atan2(-dx, -dz) - this.yaw);
      if (v > 1 && v < 40 && Math.abs(g) < 2.3) this.yaw = wrap(this.yaw + g * Math.min(1, dt * 0.9));
    }
    this.ran = { x: f.x, z: f.z };
    const pitch = this.pitch + (tg ? Math.max(0, tg.y - f.y) * 0.03 : 0);
    let dist = (3.3 + Math.max(0, Math.min(sep - 3, 10)) * 0.22) * this.zoom * Math.max(0.85, h);
    // Up close, swing round to the side so that your own fighter never hides the other one.
    this.swing = smooth(this.swing || 0, this.lockOn && tg ? 0.62 * Math.max(0, Math.min(1, 1.35 - sep / 4)) : 0, 2.6, dt);
    const yaw = this.yaw + this.swing;
    const dir = V().set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const right = V().set(Math.cos(yaw), 0, -Math.sin(yaw));
    const shoulder = (0.55 + this.swing * 0.3) * Math.max(0.85, h) * Math.min(1, this.zoom);
    // collision: shorten the boom if a boulder or tree (cover box) is in the way
    if (ctx.covers) {
      const p = V();
      for (let k = 1; k <= 12; k++) {
        const t = (k / 12) * dist;
        p.copy(pivot).addScaledVector(dir, t).addScaledVector(right, shoulder);
        if (ctx.covers(p.x, p.y, p.z, 0.35)) { dist = Math.max(1.2, t - dist / 12); break; }
      }
    }
    const pos = V().copy(pivot).addScaledVector(dir, dist).addScaledVector(right, shoulder);
    if (ctx.groundAt) pos.y = Math.max(pos.y, ctx.groundAt(pos.x, pos.z) + 0.45);
    let look;
    if (this.lockOn && tg) {
      const tc = V().set(tg.x, tg.y + 1.1 * ctx.heightOf(f.tg) * (tg.sc || 1), tg.z);
      look = V().copy(pivot).lerp(tc, Math.min(0.42, 0.18 + sep * 0.02)).addScaledVector(right, shoulder * 0.6);
      look.y = Math.max(pivot.y - 0.25, look.y);
    } else {
      look = V().copy(pivot).addScaledVector(dir, -3).addScaledVector(right, shoulder * 0.6); look.y = pivot.y - 0.1;
    }
    want.pos.copy(pos); want.look.copy(look); want.fov = this.followFov; want.rate = 16;
  }

  // Player camera: always looks from the same side, from higher up, and only pans and zooms to
  // keep every standing fighter in frame. Up on a stick or key is always up the screen.
  steadyCam(dt, snap, ctx, want) {
    const idx = this.living(snap), F = snap.f;
    // each fighter's feet (with the ring round them) and head (with the player tag above);
    // jumps count half, so a leap does not yank the frame
    const pts = [];
    for (const i of idx) {
      const y0 = Math.max(0, F[i].y) * 0.5, h = 1.8 * (F[i].sc || 1) * ctx.heightOf(i);
      pts.push(new THREE.Vector3(F[i].x, y0, F[i].z), new THREE.Vector3(F[i].x, y0 + h + 0.7, F[i].z));
    }
    const az = (this.az = this.fixedAz);
    // Low and close for two fighters, higher when there are more, or when one stands behind the other.
    let near = 0; if (idx.length === 2) { const a = F[idx[0]], b = F[idx[1]], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1; near = Math.abs(dx * Math.sin(az) + dz * Math.cos(az)) / L; near *= near; }
    const wantE = (idx.length <= 2 ? 0.27 + near * 0.2 : idx.length === 3 ? 0.42 : 0.52) + (this.portrait() ? 0.14 : 0);
    const elev = this.elev = smooth(this.elev ?? wantE, wantE, 1.6, dt);
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(elev), Math.sin(elev), Math.cos(az) * Math.cos(elev));
    const fov = this.baseFov * (this.portrait() ? 1.08 : 1);
    const tanV = Math.tan((fov * Math.PI) / 360), tanH = tanV * this.aspect;
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize();
    const up = new THREE.Vector3().crossVectors(dir, right).normalize();
    const c = V(); for (const p of pts) c.add(p); c.multiplyScalar(1 / pts.length);
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const p of pts) { const r = V().subVectors(p, c); const x = r.dot(right), y = r.dot(up); minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    const look = c.clone().addScaledVector(right, (minX + maxX) / 2).addScaledVector(up, (minY + maxY) / 2);
    const mx = 1.8, my = 0.9;
    let d = 0;
    for (const p of pts) {
      const r = V().subVectors(p, look), z = r.dot(dir);
      d = Math.max(d, (Math.abs(r.dot(right)) + mx) / tanH + z, (Math.abs(r.dot(up)) + my) / tanV + z);
    }
    d = Math.max(this.portrait() ? 10 : 7.4, Math.min(34, d));
    // widen fast (a fighter running at the edge of the frame), close in slowly
    this.dist = smooth(this.dist, d, d > this.dist ? 6 : 1, dt);
    look.y = Math.max(0.6, Math.min(look.y, 1.6));
    want.look.copy(look); want.pos.copy(look).addScaledVector(dir, this.dist);
    want.fov = fov; want.rate = 4.5;
  }

  // The frame player input is read in: fixed in the player camera, otherwise the live camera.
  controlFrame() {
    if (this.follow >= 0 && ((this.swing > 0.01 && !this.shot) || this.shot?.start != null)) return { pos: { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }, look: { x: 0, z: 0 } }; // forward still means towards the opponent
    if (this.follow >= 0 || !this.playerCam) return { pos: this.pos, look: this.look };
    return { pos: { x: Math.sin(this.fixedAz), z: Math.cos(this.fixedAz) }, look: { x: 0, z: 0 } };
  }

  shotCam(shot, snap, ctx, want) {
    const F = snap.f, k = this.shotT / shot.dur;
    if (shot.kind === 'intro') {
      const t = this.shotT;
      if (t < shot.wide && shot.carry && F.length === 2) {
        // both fighters, face to face, seen from the side
        const A = F[0], B = F[1], mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2, dx = B.x - A.x, dz = B.z - A.z, sep = Math.hypot(dx, dz) || 1;
        const h = Math.max(ctx.heightOf(0), ctx.heightOf(1)), wide = Math.max(sep * 0.5 + 2.2, 4.5) / Math.min(1.6, this.aspect), D = wide / Math.tan((36 * Math.PI) / 360) * 0.92;
        const px = -dz / sep, pz = dx / sep, sw = 0.12 - t * 0.05, sgn = pz >= 0 ? 1 : -1;
        want.pos.set(mx + (px * sgn + (dx / sep) * sw) * D, 1.15 * h + 0.35, mz + (pz * sgn + (dz / sep) * sw) * D);
        want.look.set(mx, 1.05 * h, mz); want.fov = 36; want.rate = 2.9;
        return;
      }
      if (t < shot.wide) {
        const a = -0.6 + t * 0.35;
        want.pos.set(Math.sin(a) * 15, 7 - t * 1.2, Math.cos(a) * 15); want.look.set(0, 1.2, 0); want.fov = 46; want.rate = 2.5;
        if (t < 0.05 && !shot.carry) this.snapNext = true;
        return;
      }
      const i = Math.floor((t - shot.wide) / shot.each);
      if (i < shot.n) {
        const f = F[i], lt = (t - shot.wide - i * shot.each) / shot.each;
        this.featured = i;
        const h = ctx.heightOf(i) * (f.sc || 1);
        const yaw = f.face + 0.35 - lt * 0.25;
        const dist = 3.0 * h + 0.6 - lt * 0.5;
        want.pos.set(f.x + Math.sin(yaw) * dist, 1.0 * h + 0.25 + lt * 0.15, f.z + Math.cos(yaw) * dist);
        want.look.set(f.x, 1.15 * h, f.z); want.fov = 34; want.rate = shot.carry ? 4.2 : 6;
        if (shot.cutAt !== i) { shot.cutAt = i; if (!shot.carry) this.snapNext = true; }
        return;
      }
      this.playCam(1 / 60, snap, ctx, want); want.rate = 2.2;
      return;
    }
    if (shot.kind === 'ult') {
      const f = F[shot.side]; if (!f) return;
      const h = ctx.heightOf(shot.side) * (f.sc || 1);
      // from the side-front, so the target in front of the caster stays out of the lens
      const yaw = f.face + shot.side0 * (1.15 - k * 0.2);
      const dist = 2.2 * h + 1.2 - k * 0.6;
      want.pos.set(f.x + Math.sin(yaw) * dist, f.y + 0.5 * h + k * 0.25, f.z + Math.cos(yaw) * dist);
      want.look.set(f.x, f.y + 1.25 * h, f.z); want.fov = 38; want.rate = 7;
      return;
    }
    if (shot.kind === 'evade' || shot.kind === 'clash') {
      const f = F[shot.side], a = F[shot.a], b = F[shot.b];
      const x = f?.x ?? shot.x, z = f?.z ?? shot.z;
      const angle = (f?.face ?? (a && b ? Math.atan2(a.x-b.x,a.z-b.z) : 0)) + 1.3 + k*.45;
      const r = a && b ? Math.max(5,Math.hypot(a.x-b.x,a.z-b.z)*.85) : 5;
      want.look.set(x, (f?.y || 0)+1, z);
      want.pos.set(x+Math.sin(angle)*r, 1.6+r*.16, z+Math.cos(angle)*r);
      want.fov = 48-7*Math.sin(Math.PI*k); want.rate = 12;
      return;
    }
    if (shot.kind === 'replay' || shot.kind === 'ko') {
      const f = F[shot.side]; if (!f) return;
      const replay = shot.kind === 'replay', attacker = F[shot.by];
      const dx = (attacker?.x ?? f.x)-f.x, dz = (attacker?.z ?? f.z)-f.z;
      const weight = replay ? Math.min(.5,2/Math.max(.01,Math.hypot(dx,dz))) : .13;
      const angle = shot.a0 + (replay ? Math.PI-.5+k*.8 : .65-k*1.1);
      const r = (replay ? 7-k*1.8 : 4.1+k*1.5) * (this.portrait()?1.4:1);
      want.look.set(f.x+dx*weight,Math.max(.7,f.y+.75),f.z+dz*weight);
      want.pos.set(want.look.x+Math.sin(angle)*r,1.15+k*1.6+f.y,want.look.z+Math.cos(angle)*r);
      want.fov = replay ? 44 : 37; want.rate = 10;
      return;
    }
    if (shot.kind === 'victory') {
      const s = shot.sides.filter((i) => F[i]);
      if (!s.length) return;
      const c = V(); let face = 0;
      for (const i of s) { c.x += F[i].x; c.z += F[i].z; face += F[i].face; }
      c.multiplyScalar(1 / s.length); face /= s.length;
      const h = Math.max(...s.map((i) => ctx.heightOf(i) * (F[i].sc || 1)));
      const a = face + 0.3 + Math.sin(this.shotT * 0.3) * 0.35;
      const spread = Math.max(...s.map(i => Math.hypot(F[i].x-c.x,F[i].z-c.z)));
      const dist = (s.length > 1 ? Math.max(5,spread*2.3+3) : 4.2-.8*Math.min(1,this.shotT/4)) * Math.max(1, h) * (this.portrait() ? 1.25 : 1);
      want.pos.set(c.x + Math.sin(a) * dist, 0.9 * h + 0.2, c.z + Math.cos(a) * dist);
      want.look.set(c.x, 1.05 * h, c.z); want.fov = 38; want.rate = 2.5;
      if (this.shotT < 0.02) this.snapNext = true;
    }
  }
}
