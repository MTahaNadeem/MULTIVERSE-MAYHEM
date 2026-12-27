// The Neon Rooftop: wet helipad, parapet, props, destructible cover, energy barrier at the
// arena edge, a fogged city skyline, street grid far below, rain and lightning.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { floorTextures, windowTex, crateTex, hazardTex, signTex, streetTex, glowTex, hexTex, prng } from './textures.js';
import { GAME } from '../config.js';

const S = 36; // roof size in metres

function std(color, o = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, ...o }); }
function glow(color, k = 2.2) { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: false }); return m; }

export class Arena {
  constructor(scene, arena, quality) {
    this.scene = scene; this.def = arena; this.q = quality;
    this.group = new THREE.Group(); scene.add(this.group);
    this.time = 0; this.flash = 0; this.nextBolt = 8 + Math.random() * 10;
    this.buildSky();
    this.buildRoof();
    this.buildBarrier();
    this.buildProps();
    this.buildCovers();
    this.buildSkyline();
    this.buildRain();
    this.buildLights();
  }

  // ---- sky and fog ------------------------------------------------------------------------
  buildSky() {
    const geo = new THREE.SphereGeometry(500, 32, 16);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { flash: { value: 0 } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vP; uniform float flash;
        void main(){
          float h = vP.y;
          vec3 zen = vec3(0.012,0.014,0.04), hor = vec3(0.16,0.06,0.22), glowc = vec3(0.55,0.18,0.42);
          vec3 c = mix(hor, zen, smoothstep(-0.05, 0.55, h));
          c += glowc * pow(max(0.0, 1.0 - abs(h + 0.02) * 6.0), 3.0) * 0.6;
          c += vec3(0.55,0.6,0.8) * flash * smoothstep(-0.1, 0.5, h);
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.sky = new THREE.Mesh(geo, this.skyMat);
    this.group.add(this.sky);
    // stars
    const rnd = prng(5), n = 600, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, y = 0.25 + rnd() * 0.75, r = Math.sqrt(1 - y * y);
      pos.set([Math.cos(a) * r * 480, y * 480, Math.sin(a) * r * 480], i * 3);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.group.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0x9aa6ff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.7 })));
    // moon
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xc8d4ff, fog: false, depthWrite: false, transparent: true }));
    moon.position.set(-160, 170, -300); moon.scale.set(90, 90, 1); this.group.add(moon);
    this.scene.fog = new THREE.FogExp2(0x1a0d2a, 0.0105);
    this.scene.background = new THREE.Color(0x05060f);
  }

  // ---- roof -------------------------------------------------------------------------------
  buildRoof() {
    const { map, rough } = floorTextures(this.def, S);
    this.floorMat = new THREE.MeshStandardMaterial({ map, roughnessMap: rough, roughness: 1, metalness: 0.15, envMapIntensity: 1.1, color: 0xffffff });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(S, S), this.floorMat);
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
    this.group.add(floor);
    // puddles: mirror-smooth discs
    this.puddleMat = new THREE.MeshStandardMaterial({ color: 0x05060a, roughness: 0.04, metalness: 0.9, envMapIntensity: 2.2, transparent: true, opacity: 0.85 });
    this.ripples = [];
    const rippleMat = new THREE.MeshBasicMaterial({ color: 0x8fa8ff, transparent: true, opacity: 0.3, depthWrite: false });
    for (const p of this.def.puddles || []) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(p.r, 40), this.puddleMat);
      m.rotation.x = -Math.PI / 2; m.position.set(p.x, 0.012, p.z); m.scale.set(1, 0.82, 1); m.receiveShadow = true;
      this.group.add(m);
      for (let k = 0; k < 3; k++) {
        const r = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 28), rippleMat.clone());
        r.rotation.x = -Math.PI / 2; r.position.set(p.x + (Math.random() - 0.5) * p.r, 0.02, p.z + (Math.random() - 0.5) * p.r);
        r.userData = { p, t: Math.random() * 1.2 };
        this.group.add(r); this.ripples.push(r);
      }
    }
    // the tower below the roof
    const wt = windowTex(11).clone(); wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(5, 9); wt.needsUpdate = true;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(S, 120, S), new THREE.MeshStandardMaterial({ color: 0x0b0d14, roughness: 0.4, metalness: 0.6, emissiveMap: wt, emissive: 0xffffff, emissiveIntensity: 0.9 }));
    tower.position.y = -60.05; this.group.add(tower);
    // parapet with neon trim
    const pm = std(0x1a1d27, { roughness: 0.8 });
    const trim = [glow('#ff2fd0', 2.6), glow('#22e4ff', 2.6)];
    for (let i = 0; i < 4; i++) {
      const horiz = i < 2, sgn = i % 2 ? 1 : -1;
      const w = horiz ? S + 0.8 : 0.4, d = horiz ? 0.4 : S + 0.8;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 1.0, d), pm);
      wall.position.set(horiz ? 0 : sgn * S / 2, 0.5, horiz ? sgn * S / 2 : 0); wall.castShadow = true; wall.receiveShadow = true;
      this.group.add(wall);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(horiz ? S : 0.06, 0.06, horiz ? 0.06 : S), trim[i % 2]);
      strip.position.set(horiz ? 0 : sgn * (S / 2 - 0.22), 1.02, horiz ? sgn * (S / 2 - 0.22) : 0);
      this.group.add(strip);
    }
  }

  // ---- energy barrier at the fight boundary -------------------------------------------------
  buildBarrier() {
    const R = this.def.radius;
    const ring = new THREE.Mesh(new THREE.RingGeometry(R - 0.06, R + 0.06, 128), glow('#22e4ff', 2.4));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; this.group.add(ring);
    const hex = hexTex().clone(); hex.wrapS = hex.wrapT = THREE.RepeatWrapping; hex.repeat.set(24, 2); hex.needsUpdate = true;
    this.barrierMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { map: { value: hex }, time: { value: 0 }, hit: { value: new THREE.Vector3(0, 0, -10) }, color: { value: new THREE.Color('#22e4ff') }, rep: { value: new THREE.Vector2(24, 2) } },
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform sampler2D map; uniform float time; uniform vec3 hit; uniform vec3 color; uniform vec2 rep; varying vec2 vUv; varying vec3 vW;
        void main(){
          float h = vUv.y;
          float base = (1.0 - h) * 0.08 + pow(1.0 - h, 6.0) * 0.25;
          float scan = smoothstep(0.0, 0.02, abs(fract(h * 3.0 - time * 0.35) - 0.5) - 0.47) * 0.0;
          float hx = texture2D(map, vUv * rep + vec2(time * 0.01, 0.0)).r;
          float d = distance(vW.xz, hit.xy);
          float pulse = hit.z > 0.0 ? exp(-d * 0.9) * hit.z : 0.0;
          float a = base * (0.35 + hx * 0.65) + pulse * (0.5 + hx) + scan;
          a *= smoothstep(1.5, 7.0, distance(vW, cameraPosition)); // fade when the camera is near or outside
          gl_FragColor = vec4(color * a, a);
        }`,
    });
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.05, R + 0.05, 3.2, 128, 1, true), this.barrierMat);
    wall.position.y = 1.6; wall.renderOrder = 2; this.group.add(wall);
    this.barrierHit = new THREE.Vector3(0, 0, -10);
  }
  barrierPulse(x, z) { this.barrierMat.uniforms.hit.value.set(x, z, 1.6); }

  // ---- props outside the fight circle --------------------------------------------------------
  buildProps() {
    const g = this.group;
    // billboard behind the arena (north)
    const frameMat = std(0x111318, { metalness: 0.7, roughness: 0.4 });
    const board = new THREE.Group();
    const signA = new THREE.Mesh(new THREE.PlaneGeometry(11, 4.1), new THREE.MeshBasicMaterial({ map: signTex([{ text: GAME.tagline.toUpperCase(), color: '#ff3fd8' }, { text: GAME.title, color: '#22e4ff', size: 92 }], { w: 1024, h: 384, bg: 'rgba(8,4,16,0.92)' }), toneMapped: false }));
    signA.position.y = 4.6; board.add(signA);
    const fr = new THREE.Mesh(new THREE.BoxGeometry(11.5, 4.6, 0.25), frameMat); fr.position.set(0, 4.6, -0.16); board.add(fr);
    for (const x of [-4, 4]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.6, 0.25), frameMat); leg.position.set(x, 1.3, -0.2); board.add(leg); }
    board.position.set(0, 0, -16.6); g.add(board); this.board = board;
    this.signLight = new THREE.PointLight(0xff3fd8, 60, 22, 2); this.signLight.position.set(0, 4.6, -15.2); g.add(this.signLight);
    // second neon sign (east), playful
    const s2 = new THREE.Mesh(new THREE.PlaneGeometry(6, 2.2), new THREE.MeshBasicMaterial({ map: signTex([{ text: 'CHAI 24/7', color: '#ffb347' }], { w: 768, h: 256, bg: 'rgba(10,6,2,0.9)' }), toneMapped: false }));
    s2.position.set(17.4, 2.9, 7); s2.rotation.y = -Math.PI / 2; g.add(s2);
    const s2f = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.5, 6.3), frameMat); s2f.position.set(17.55, 2.9, 7); g.add(s2f);
    // water tower (south-west)
    const tank = new THREE.Group();
    const tm = std(0x3a2f2a, { roughness: 0.9 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 3.4, 20), tm); body.position.y = 4.6; body.castShadow = true; tank.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.2, 20), tm); roof.position.y = 6.9; tank.add(roof);
    for (const [x, z] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3, 6), frameMat); l.position.set(x, 1.5, z); tank.add(l); }
    tank.position.set(-15, 0, 14.5); g.add(tank);
    // antenna mast with blinking light (north-east)
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 14, 6), frameMat); mast.position.set(15, 7, -14.5); g.add(mast);
    this.beacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), glow('#ff2a2a', 3)); this.beacon.position.set(15, 14.1, -14.5); g.add(this.beacon);
    // AC vents and pipes along the parapet
    const vm = std(0x2b2f38, { metalness: 0.6, roughness: 0.5 });
    const rnd = prng(3);
    for (let i = 0; i < 10; i++) {
      const side = i % 4, t = -14 + rnd() * 28, w = 1 + rnd() * 1.5;
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, 0.6 + rnd() * 0.8, 1 + rnd()), vm);
      const off = S / 2 - 1.3;
      box.position.set(side === 0 ? t : side === 1 ? t : side === 2 ? -off : off, 0.5, side === 0 ? -off : side === 1 ? off : t);
      if (Math.hypot(box.position.x, box.position.z) < this.def.radius + 1.5) continue;
      if (Math.abs(box.position.x) < 6 && box.position.z < -14) continue;
      box.castShadow = true; g.add(box);
    }
    // lamp posts ringing the pad
    const lampMat = glow('#fff1d6', 2.5);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2, r = this.def.radius + 2.2;
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (Math.abs(x) < 6.5 && z < -14) continue;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.6, 6), frameMat); pole.position.set(x, 1.3, z); g.add(pole);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.12, 0.35), lampMat); head.position.set(x, 2.65, z); g.add(head);
    }
  }

  // ---- destructible cover -------------------------------------------------------------------
  buildCovers() {
    this.covers = this.def.covers.map((c, i) => {
      const grp = new THREE.Group();
      let mesh;
      if (c.kind === 'crate') {
        const tex = crateTex(i % 2 ? '#22e4ff' : '#ff3355', 'MM-0' + (i + 1));
        mesh = new THREE.Mesh(new THREE.BoxGeometry(c.w, c.h, c.d), std(0xffffff, { map: tex, metalness: 0.45, roughness: 0.45 }));
      } else if (c.kind === 'acunit') {
        mesh = new THREE.Mesh(new THREE.BoxGeometry(c.w, c.h, c.d), std(0x8a919e, { metalness: 0.7, roughness: 0.35 }));
        const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.1, 18), std(0x15171d));
        fan.position.y = c.h / 2 + 0.02; mesh.add(fan);
        const blades = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.04, 0.16), std(0x4a4f5a));
        blades.position.y = c.h / 2 + 0.09; mesh.add(blades); grp.userData.spin = blades;
        const blades2 = blades.clone(); blades2.rotation.y = Math.PI / 2; blades.add(blades2);
      } else if (c.kind === 'pillar') {
        mesh = new THREE.Mesh(new THREE.BoxGeometry(c.w, c.h, c.d), std(0x464a55, { roughness: 0.85 }));
        for (const sx of [-1, 1]) {
          const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, c.h * 0.86, 0.05), glow('#ff2fd0', 2.4));
          strip.position.set(sx * (c.w / 2 + 0.01), 0, c.d / 2 + 0.01); mesh.add(strip);
        }
      } else {
        const tex = hazardTex();
        mesh = new THREE.Mesh(new THREE.BoxGeometry(c.w, c.h, c.d), std(0xffffff, { map: tex, roughness: 0.8 }));
      }
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.position.y = c.h / 2;
      grp.add(mesh); grp.position.set(c.x, 0, c.z);
      grp.userData.mesh = mesh; grp.userData.def = c; grp.userData.shake = 0; grp.userData.base = mesh.material.color.clone();
      this.group.add(grp);
      return grp;
    });
  }
  coverHit(i) { const c = this.covers[i]; if (c) c.userData.shake = 0.25; }
  // Covers between the camera and a fighter fade out so nobody fights behind a crate unseen.
  fadeOccluders(camPos, snap, dt) {
    for (const g of this.covers) {
      const u = g.userData, c = u.def;
      let hide = false;
      if (g.visible && snap) for (const f of snap.f) {
        if (f.st === 'ko') continue;
        const ax = camPos.x, az = camPos.z, bx = f.x, bz = f.z, dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((g.position.x - ax) * dx + (g.position.z - az) * dz) / L2));
        if (t > 0.97) continue;
        const px = ax + dx * t - g.position.x, pz = az + dz * t - g.position.z;
        const reach = Math.max(c.w, c.d) * 0.6 + 0.35;
        const lineY = camPos.y + (1.0 - camPos.y) * t;
        if (px * px + pz * pz < reach * reach && lineY < c.h + 0.3) { hide = true; break; }
      }
      const want = hide ? 0.25 : 1;
      u.fade = (u.fade ?? 1) + (want - (u.fade ?? 1)) * Math.min(1, dt * 8);
      const m = u.mesh.material, tr = u.fade < 0.98;
      if (m.transparent !== tr) { m.transparent = tr; m.depthWrite = !tr; m.needsUpdate = true; }
      m.opacity = u.fade;
      u.mesh.castShadow = true;
    }
  }

  // ---- city ---------------------------------------------------------------------------------
  buildSkyline() {
    const rnd = prng(2024), geos = [];
    const n = this.q.buildings;
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, d = 34 + Math.pow(rnd(), 0.7) * 190;
      const w = 7 + rnd() * 16, dep = 7 + rnd() * 16;
      const top = -45 + rnd() * (d > 90 ? 150 : 70) - (d < 50 ? 30 : 0);
      const h = top + 140;
      const g = new THREE.BoxGeometry(w, h, dep);
      const uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++) {
        const face = Math.floor(k / 4);
        const ww = face < 2 ? dep : w;
        uv.setXY(k, uv.getX(k) * (ww / 10), uv.getY(k) * (h / 22));
      }
      g.translate(Math.cos(a) * d, top - h / 2, Math.sin(a) * d);
      geos.push(g);
    }
    const geo = mergeGeometries(geos);
    const wt = windowTex(7);
    const mat = new THREE.MeshStandardMaterial({ color: 0x0c0e16, roughness: 0.5, metalness: 0.5, emissive: 0xffffff, emissiveMap: wt, emissiveIntensity: 1.25 });
    this.city = new THREE.Mesh(geo, mat); this.group.add(this.city);
    // rooftop aircraft lights on some buildings
    const blink = [], pos = [];
    for (let i = 0; i < 60; i++) {
      const a = rnd() * Math.PI * 2, d = 40 + rnd() * 160, y = -10 + rnd() * 90;
      pos.push(Math.cos(a) * d, y, Math.sin(a) * d);
    }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.blinkers = new THREE.Points(bg, new THREE.PointsMaterial({ color: 0xff3030, size: 3, sizeAttenuation: false, transparent: true, opacity: 1 }));
    this.group.add(this.blinkers);
    // neon billboards on nearby towers
    const words = [['NEO-KARACHI', '#22e4ff'], ['FIGHT CLUB 99', '#ff3fd8'], ['ZAP ENERGY', '#c6ff3f'], ['MAYHEM TV', '#ffb347'], ['NOODLES', '#ff5e5b']];
    words.forEach(([t, c], i) => {
      const a = 0.6 + i * 1.25, d = 48 + i * 9;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(14, 4), new THREE.MeshBasicMaterial({ map: signTex([{ text: t, color: c }], { w: 1024, h: 288, bg: 'rgba(0,0,0,0.85)' }), toneMapped: false, fog: true }));
      m.position.set(Math.cos(a) * d, 4 + i * 5, Math.sin(a) * d); m.lookAt(0, m.position.y, 0);
      this.group.add(m);
    });
    // street grid far below
    const st = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshBasicMaterial({ map: streetTex(), color: 0xffffff, toneMapped: false }));
    st.rotation.x = -Math.PI / 2; st.position.y = -110; this.group.add(st);
  }

  // ---- rain ---------------------------------------------------------------------------------
  // Calmer rain while people play: about a third of the streaks, and fainter.
  setCalm(on) {
    this.calm = on;
    // puddles read as black holes from the player camera's higher angle: make them shallow water
    if (this.puddleMat) { this.puddleMat.color.set(on ? 0x34466e : 0x05060a); this.puddleMat.metalness = on ? 0.5 : 0.9; this.puddleMat.opacity = on ? 0.45 : 0.85; }
    if (!this.rain) return;
    this.rain.material.opacity = on ? 0.15 : 0.32;
    this.rain.geometry.setDrawRange(0, Math.floor(this.rainN * (on ? 0.35 : 1)) * 2);
  }
  buildRain() {
    const n = this.def.rain ? this.q.rain : 0;
    this.rainN = n;
    if (!n) return;
    const pos = new Float32Array(n * 6);
    this.drops = new Float32Array(n * 4); // x, y, z, speed
    for (let i = 0; i < n; i++) this.respawnDrop(i, true);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xa8b8ff, transparent: true, opacity: 0.32, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.group.add(this.rain);
    // splashes
    const sn = 160; this.splashN = sn; this.splashT = new Float32Array(sn).fill(1);
    const sp = new Float32Array(sn * 3);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.splashes = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xc8d4ff, size: 0.08, transparent: true, opacity: 0.6, depthWrite: false }));
    this.splashes.frustumCulled = false; this.group.add(this.splashes); this.splashI = 0;
  }
  respondDrop() {}
  respawnDrop(i, initial) {
    const d = this.drops, c = this.rainCenter || { x: 0, z: 0 };
    d[i * 4] = c.x + (Math.random() - 0.5) * 40;
    d[i * 4 + 1] = initial ? Math.random() * 24 : 20 + Math.random() * 6;
    d[i * 4 + 2] = c.z + (Math.random() - 0.5) * 40;
    d[i * 4 + 3] = 24 + Math.random() * 10;
  }

  buildLights() {
    const s = this.scene;
    this.hemi = new THREE.HemisphereLight(0x5a4a9a, 0x0a0c16, 0.9); s.add(this.hemi);
    this.moon = new THREE.DirectionalLight(0xa8b8ff, 1.5);
    this.moon.position.set(-14, 26, 12);
    if (this.q.shadows) {
      this.moon.castShadow = true;
      const sh = this.moon.shadow; sh.mapSize.set(this.q.shadows, this.q.shadows);
      sh.camera.left = -18; sh.camera.right = 18; sh.camera.top = 18; sh.camera.bottom = -18; sh.camera.near = 1; sh.camera.far = 70;
      sh.bias = -0.0004; sh.normalBias = 0.03;
    }
    s.add(this.moon); s.add(this.moon.target);
    const neon = [[0xff2fd0, -15, -15], [0x22e4ff, 15, 15], [0x8a5cff, -15, 15], [0xff8a3c, 15, -15]];
    this.neon = neon.map(([c, x, z]) => { const l = new THREE.PointLight(c, 140, 34, 1.8); l.position.set(x, 3.2, z); s.add(l); return l; });
  }

  lightning() { this.flash = 1; this.boltAt = this.time; }

  update(dt, snap, camPos) {
    this.time += dt;
    const t = this.time;
    if (camPos) { this.board.visible = camPos.z > -15.4 || Math.abs(camPos.x) > 6.5; this.fadeOccluders(camPos, snap, dt); }
    this.barrierMat.uniforms.time.value = t;
    const hit = this.barrierMat.uniforms.hit.value; if (hit.z > 0) hit.z = Math.max(0, hit.z - dt * 2.2);
    this.beacon.material.color.setScalar(Math.sin(t * 3) > 0.6 ? 3 : 0.15).multiply(new THREE.Color(1, 0.1, 0.1));
    this.blinkers.material.opacity = 0.35 + 0.65 * (Math.sin(t * 2.4) > 0 ? 1 : 0);
    // lightning
    if (this.def.rain) { this.nextBolt -= dt; if (this.nextBolt <= 0) { this.nextBolt = 14 + Math.random() * 18; this.lightning(); } }
    if (this.flash > 0) {
      const f = this.flash * (0.6 + 0.4 * Math.sin((t - this.boltAt) * 60));
      this.skyMat.uniforms.flash.value = Math.max(0, f);
      this.moon.intensity = 1.5 + 5 * Math.max(0, f);
      this.flash = Math.max(0, this.flash - dt * 2.5);
    } else { this.skyMat.uniforms.flash.value = 0; this.moon.intensity = 1.5; }
    // puddle ripples
    for (const r of this.ripples) {
      r.userData.t += dt;
      const k = r.userData.t / 1.2;
      if (k >= 1) { r.userData.t = 0; const p = r.userData.p; r.position.x = p.x + (Math.random() - 0.5) * p.r * 1.2; r.position.z = p.z + (Math.random() - 0.5) * p.r; }
      const s = 0.05 + k * 0.45; r.scale.set(s, s, s); r.material.opacity = 0.35 * (1 - k);
    }
    // rain around the camera
    if (this.rainN) {
      this.rainCenter = camPos ? { x: camPos.x * 0.6, z: camPos.z * 0.6 } : { x: 0, z: 0 };
      const d = this.drops, p = this.rain.geometry.attributes.position.array, wind = 3.2;
      for (let i = 0; i < this.rainN; i++) {
        const s = d[i * 4 + 3];
        d[i * 4 + 1] -= s * dt; d[i * 4] += wind * dt;
        if (d[i * 4 + 1] < 0) {
          if (Math.abs(d[i * 4]) < S / 2 && Math.abs(d[i * 4 + 2]) < S / 2 && Math.random() < 0.15) this.splash(d[i * 4], d[i * 4 + 2]);
          this.respawnDrop(i, false);
        }
        const x = d[i * 4], y = d[i * 4 + 1], z = d[i * 4 + 2];
        p[i * 6] = x; p[i * 6 + 1] = y; p[i * 6 + 2] = z;
        p[i * 6 + 3] = x - wind * 0.025; p[i * 6 + 4] = y + s * 0.025; p[i * 6 + 5] = z;
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
      const sp = this.splashes.geometry.attributes.position.array;
      for (let i = 0; i < this.splashN; i++) {
        this.splashT[i] += dt;
        if (this.splashT[i] > 0.25) sp[i * 3 + 1] = -100; else sp[i * 3 + 1] = 0.03 + this.splashT[i] * 0.4;
      }
      this.splashes.geometry.attributes.position.needsUpdate = true;
    }
    // cover state
    if (snap && snap.cv) {
      snap.cv.forEach((c, i) => {
        const g = this.covers[i]; if (!g) return;
        if (!c) { g.visible = false; return; }
        g.visible = true; g.position.x = c[0]; g.position.z = c[1];
        const u = g.userData;
        if (u.shake > 0) { u.shake -= dt; const k = u.shake * 0.3; u.mesh.position.x = (Math.random() - 0.5) * k; u.mesh.position.z = (Math.random() - 0.5) * k; }
        else { u.mesh.position.x = 0; u.mesh.position.z = 0; }
        const hp = c[2];
        u.mesh.material.color.copy(u.base).multiplyScalar(0.45 + 0.55 * hp);
        if (u.spin) u.spin.rotation.y += dt * 9;
      });
    }
  }
  splash(x, z) {
    const i = this.splashI = (this.splashI + 1) % this.splashN;
    const sp = this.splashes.geometry.attributes.position.array;
    sp[i * 3] = x; sp[i * 3 + 2] = z; this.splashT[i] = 0;
  }
}
