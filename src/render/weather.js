import * as T from 'three';
import { climates } from '../data/climate.js';

// One transparent batch. Positions are evaluated from match time, so no
// integrator, respawn list or particle history is required when seeking.
export class Weather {
  constructor(scene,q){
    const geo=new T.InstancedBufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute([-1,0,0, 0,-1,0, 1,0,0, -1,0,0, 1,0,0, 0,1,0],3));
    this.limit=q.pixelRatio<.7?450:q.pixelRatio<1?850:q.pixelRatio>1?2600:1600;
    let seed=729;
    geo.setAttribute('spawn',new T.InstancedBufferAttribute(Float32Array.from({length:this.limit*4},()=>{
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/4294967296;
    }),4));
    this.u={clock:{value:0},wind:{value:0},typeId:{value:0},strength:{value:0},tint:{value:new T.Color()},offset:{value:0}};
    const mat=new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:this.u,
      vertexShader:`
        attribute vec4 spawn;
        uniform float clock,wind,typeId,strength,offset;
        varying float alpha;
        void main(){
          float t=clock, phi=spawn.w*6.283+offset;
          bool rain=typeId==0., ember=typeId==3., dust=typeId==4.;
          float speed=(rain?13.:ember?-2.2:dust?.35:1.7)*(.7+spawn.w*.5);
          vec3 p=spawn.xyz*vec3(48.,14.,48.)-vec3(24.,0.,24.);
          p.y=mod(p.y-speed*t,14.);
          p.x=mod(p.x+24.+t*(dust?4.:rain?2.:1.3)+sin(t+phi)*.6+wind,48.)-24.;
          p.z=mod(p.z+24.+offset+sin(phi+.6*t)*1.4,48.)-24.;
          vec4 eye=modelViewMatrix*vec4(p,1.);
          float size=(.65+spawn.w*.65);
          vec2 v=position.xy;
          if(rain) v=vec2(v.x*.014-v.y*.042,v.y*.245);
          else {
            v*=dust?vec2(.15,.025):typeId==1.?vec2(.078,.035):vec2(.04,.044);
            float a=phi+2.*t;
            if(!dust)v=mat2(cos(a),sin(a),-sin(a),cos(a))*v;
          }
          eye.xy+=v*size;
          alpha=strength*(rain?.53:dust?.38:.83)*smoothstep(1.6,5.,-eye.z)
            *(1.-smoothstep(20.,24.,max(abs(p.x),abs(p.z))))
            *smoothstep(0.,.55,p.y)*(1.-smoothstep(11.,14.,p.y));
          gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:`
        uniform vec3 tint;
        varying float alpha;
        void main(){
          gl_FragColor=vec4(tint,alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    this.mesh=new T.Mesh(geo,mat);
    this.mesh.frustumCulled=false;
    this.mesh.visible=false;
    this.mesh.userData.noAO=true;
    this.mesh.name='Arena weather';
    scene.add(this.mesh);
    this.reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    this.haze=new T.Color();
  }
  update(id,state,scale){
    const [,type,tint,haze]=climates[id]||climates.valley;
    const u=this.u;
    u.typeId.value=['rain','leaf','snow','ember','dust'].indexOf(type);
    u.tint.value.setHex(tint).multiplyScalar(type==='ember'?2.4:1-.42*state.night);
    this.haze.setHex(haze).multiplyScalar(1-.87*state.night);
    u.clock.value=state.time;
    u.wind.value=state.wind;
    u.strength.value=state.strength;
    u.offset.value=state.seed%47;
    this.mesh.visible=state.strength>.005&&!this.reduced.matches;
    this.mesh.geometry.instanceCount=Math.ceil(this.limit*scale*scale);
  }
  dispose(){
    this.mesh.removeFromParent();
    this.mesh.material.dispose();
    this.mesh.geometry.dispose();
  }
}
