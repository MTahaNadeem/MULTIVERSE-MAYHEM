// Stylised shading: banded (cel) light with a soft terminator, a rim light, and inverted-hull
// outlines that work on skinned meshes. Characters use these; the world uses lit PBR materials
// with the same sun so both sit in one picture.
import * as THREE from 'three';

let ramp = null;
// Three soft bands: shadow, half-tone, lit. Linear filtering keeps the steps soft at the edges.
export function toonRamp() {
  if (ramp) return ramp;
  const data = new Uint8Array([70, 70, 70, 255, 150, 150, 150, 255, 225, 225, 225, 255, 255, 255, 255, 255]);
  ramp = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  ramp.minFilter = THREE.LinearFilter; ramp.magFilter = THREE.LinearFilter; ramp.generateMipmaps = false;
  ramp.colorSpace = THREE.NoColorSpace;
  ramp.needsUpdate = true;
  return ramp;
}

// Shared uniforms so every character reacts to the same sun and time of day.
export const TOON = {
  rimColor: { value: new THREE.Color(1.0, 0.93, 0.8) },
  rimStrength: { value: 0.35 },
  shadowTint: { value: new THREE.Color(0.62, 0.66, 0.86) },
  // soft light from the camera's side, so faces read when the sun is behind a fighter
  fillColor: { value: new THREE.Color(0, 0, 0) },
  fillDir: { value: new THREE.Vector3(0.35, 0.35, 0.87) }, // in view space
};

// Lets a fighter arrive and leave like leaves on the wind: a noise pattern eats the surface away
// (u.value 0 = solid, 1 = gone) with a warm edge. Works on any three.js material.
// unit: metres per unit of the mesh's own coordinates.
export function addWisp(m, u, unit = 1) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m);
  const k = { value: unit };
  m.onBeforeCompile = (sh, r) => {
    before?.call(m, sh, r);
    sh.uniforms.uWisp = u; sh.uniforms.uWispUnit = k;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uWisp; uniform float uWispUnit; varying vec3 vRest;
        float wh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float wn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(wh(i), wh(i + vec3(1,0,0)), f.x), mix(wh(i + vec3(0,1,0)), wh(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(wh(i + vec3(0,0,1)), wh(i + vec3(1,0,1)), f.x), mix(wh(i + vec3(0,1,1)), wh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float wispEdge = 0.0;
        if (uWisp > 0.001) {
          vec3 wp = vRest * uWispUnit; float wv = wn(wp * 7.0) * 0.65 + wn(wp * 23.0) * 0.35;
          float cut = uWisp * 1.1 - 0.05; if (wv < cut) discard;
          wispEdge = 1.0 - smoothstep(0.0, 0.07, wv - cut);
        }`)
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, vec3(1.0, 0.78, 0.42), wispEdge * 0.85);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => (key ? key() : '') + '+wisp';
  return m;
}

// Recolour helpers used in the fragment shader: hue rotation and saturation/value scaling,
// so one outfit texture can be dyed per fighter.
const RECOLOR_GLSL = /* glsl */`
uniform vec3 uHSV;      // hue shift (turns), saturation mult, value mult
uniform vec3 uTint;     // multiply tint
uniform vec3 uFlash;    // additive flash (hits, transformation)
uniform vec4 uColorize; // dye toward a colour, keeping the texture's light and dark
// Two selective dye rules: x = source hue (negative = greys/creams), y = hue width,
// z = minimum saturation, w = the source's typical brightness; *To = target rgb + strength.
uniform vec4 uDyeA; uniform vec4 uDyeATo; uniform vec4 uDyeB; uniform vec4 uDyeBTo;
vec3 rgb2hsv(vec3 c){ vec4 K=vec4(0.,-1./3.,2./3.,-1.); vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g)); vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r)); float d=q.x-min(q.w,q.y); float e=1.0e-10; return vec3(abs(q.z+(q.w-q.y)/(6.*d+e)),d/(q.x+e),q.x); }
vec3 hsv2rgb(vec3 c){ vec4 K=vec4(1.,2./3.,1./3.,3.); vec3 p=abs(fract(c.xxx+K.xyz)*6.-K.www); return c.z*mix(K.xxx,clamp(p-K.xxx,0.,1.),c.y); }
vec3 dyeRule(vec3 h, vec4 r, vec4 to){
  if (to.a <= 0.0) return h;
  float w;
  if (r.x < 0.0) w = (1.0 - smoothstep(r.z, r.z + 0.18, h.y)) * smoothstep(r.w * 0.55, r.w * 0.8, h.z);
  else { float d = abs(h.x - r.x); d = min(d, 1.0 - d); w = (1.0 - smoothstep(r.y * 0.6, r.y, d)) * smoothstep(r.z, r.z + 0.1, h.y); }
  vec3 t = rgb2hsv(to.rgb);
  vec3 o = vec3(t.x, t.y, clamp(h.z * t.z / max(r.w, 0.05), 0.0, 1.0));
  w *= to.a;
  return vec3(mix(h.x, o.x, step(0.5, w)), mix(h.y, o.y, w), mix(h.z, o.z, w));
}
vec3 recolor(vec3 c){ vec3 h=rgb2hsv(c); h=dyeRule(h,uDyeA,uDyeATo); h=dyeRule(h,uDyeB,uDyeBTo); h.x=fract(h.x+uHSV.x); h.y=clamp(h.y*uHSV.y,0.,1.); h.z=h.z*uHSV.z; c=hsv2rgb(h); float l=dot(c,vec3(0.299,0.587,0.114)); c=mix(c, uColorize.rgb*smoothstep(0.0,0.55,l)*(0.55+l*1.3), uColorize.a); return c*uTint; }
`;

// A cel-shaded material built from a glTF material (keeps its colour map and normal map).
// opts: { hsv:[h,s,v], tint:'#fff', rim, emissive, skin }
export function toonFrom(src, opts = {}) {
  const m = new THREE.MeshToonMaterial({
    color: src.color ? src.color.clone() : new THREE.Color(1, 1, 1),
    map: src.map || null,
    normalMap: src.normalMap || null,
    gradientMap: toonRamp(),
    transparent: !!src.transparent, alphaTest: src.alphaTest || 0,
    side: src.side ?? THREE.FrontSide,
  });
  if (src.normalMap) m.normalScale = new THREE.Vector2(1, 1).multiplyScalar(opts.normalScale ?? 1);
  m.userData.uHSV = { value: new THREE.Vector3(...(opts.hsv || [0, 1, 1])) };
  m.userData.uTint = { value: new THREE.Color(opts.tint || '#ffffff') };
  m.userData.uFlash = { value: new THREE.Color(0, 0, 0) };
  const cz = opts.colorize ? new THREE.Color(opts.colorize) : new THREE.Color(1, 1, 1);
  const dye = opts.dye || [];
  const rule = (d) => d ? new THREE.Vector4(d.hue ?? -1, d.width ?? 0.08, d.satMin ?? 0.15, d.ref ?? 0.6) : new THREE.Vector4(0, 0, 0, 1);
  const to = (d) => { if (!d) return new THREE.Vector4(0, 0, 0, 0); const c = new THREE.Color(d.to); return new THREE.Vector4(c.r, c.g, c.b, d.strength ?? 1); };
  m.userData.uDyeA = { value: rule(dye[0]) }; m.userData.uDyeATo = { value: to(dye[0]) };
  m.userData.uDyeB = { value: rule(dye[1]) }; m.userData.uDyeBTo = { value: to(dye[1]) };
  m.userData.uColorize = { value: new THREE.Vector4(cz.r, cz.g, cz.b, opts.colorize ? (opts.colorizeAmount ?? 1) : 0) };
  const rim = opts.rim ?? 1;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHSV = m.userData.uHSV; sh.uniforms.uTint = m.userData.uTint; sh.uniforms.uFlash = m.userData.uFlash; sh.uniforms.uColorize = m.userData.uColorize;
    for (const k of ['uDyeA', 'uDyeATo', 'uDyeB', 'uDyeBTo']) sh.uniforms[k] = m.userData[k];
    sh.uniforms.rimColor = TOON.rimColor; sh.uniforms.rimStrength = TOON.rimStrength; sh.uniforms.shadowTint = TOON.shadowTint; sh.uniforms.fillColor = TOON.fillColor; sh.uniforms.fillDir = TOON.fillDir;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + RECOLOR_GLSL + '\nuniform vec3 rimColor; uniform float rimStrength; uniform vec3 shadowTint; uniform vec3 fillColor; uniform vec3 fillDir;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = recolor(diffuseColor.rgb);')
      .replace('#include <opaque_fragment>', `
        // cool the shadowed side a little (anime-style coloured shadows) and add a rim light
        float lum = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
        float dl = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)) + 1e-3;
        float lit = clamp(lum / dl, 0.0, 1.5);
        outgoingLight = mix(outgoingLight * shadowTint * 1.25, outgoingLight, smoothstep(0.35, 0.8, lit));
        float fres = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
        outgoingLight += rimColor * fres * rimStrength * ${rim.toFixed(2)} * diffuseColor.rgb * 1.6;
        outgoingLight += diffuseColor.rgb * fillColor * (0.3 + 0.7 * max(0.0, dot(normal, normalize(fillDir))));
        outgoingLight += uFlash;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'toon' + rim.toFixed(2);
  return m;
}

// Inverted-hull outline: the mesh drawn again, pushed out along its normals, back faces only.
// Width is in metres and scaled by the caller with camera distance so lines stay even.
export function outlineMaterial(color = '#1d1a24', width = 0.006) {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.userData.width = { value: width };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uOutline = m.userData.width;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uOutline;')
      .replace('#include <skinning_vertex>', '#include <skinning_vertex>\n transformed += normalize(objectNormal) * uOutline;');
  };
  m.customProgramCacheKey = () => 'outline';
  return m;
}

export function addOutline(mesh, mat) {
  const o = mesh.isSkinnedMesh ? new THREE.SkinnedMesh(mesh.geometry, mat) : new THREE.Mesh(mesh.geometry, mat);
  if (mesh.isSkinnedMesh) o.bind(mesh.skeleton, mesh.bindMatrix);
  o.position.copy(mesh.position); o.quaternion.copy(mesh.quaternion); o.scale.copy(mesh.scale);
  o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; o.renderOrder = -1;
  o.userData.isOutline = true;
  mesh.parent.add(o);
  return o;
}
