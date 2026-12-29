import * as T from 'three';

// Separate from gameplay RNG. A single vertex-coloured mesh per impact.
function scar([id,x,z,r,bowl],map){
  let seed=id;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const palette=map==='summit'?[0x273648,0x567592,0xbdd9e9,0xeaf7ff]:
    map==='mesa'?[0x391c1a,0x753c28,0xb9673e,0xe89d62]:[0x241a16,0x503729,0x856141,0xae8c5a];
  const tones=palette.map(c=>new T.Color(c)),points=[],colors=[];
  function tri(a,b,c,t){
    points.push(...a,...b,...c);
    for(let i=0;i<3;i++)colors.push(...tones[t].toArray());
  }
  const radial=(a,d,h)=>[Math.cos(a)*d,h,Math.sin(a)*d];
  if(bowl){
    const rings=[];
    for(let i=0;i<30;i++){
      const a=i*Math.PI/15,k=.87+rand()*.22;
      rings.push([radial(a,.38*k,.005),radial(a,.60*k,.05+rand()*.084),radial(a,.76*k,0)]);
    }
    rings.forEach(([a,b,c],i)=>{
      const [u,v,w]=rings[(i+1)%rings.length];
      tri([0,.003,0],a,u,0);tri(a,b,u,1);tri(u,b,v,i%3?1:2);
      tri(b,c,v,i%4?2:3);tri(v,c,w,2);
    });
  }
  function fissure(a,p,n,width){
    for(let j=0;j<n;j++){
      const dir=a+(rand()-.5)*1.18,d=.09+rand()*.09;
      const dx=Math.cos(dir),dz=Math.sin(dir),q=[p[0]+d*dx,.012,p[2]+d*dz];
      const edge=(o,k)=>[o[0]-k*dz,.012,o[2]+k*dx];
      const w=width*(1-j/n),v=width*(1-(j+1)/n);
      tri(edge(p,w),edge(p,-w),edge(q,v),0);tri(edge(q,v),edge(p,-w),edge(q,-v),0);
      if(j===2&&n>4)fissure(a+(rand()>.5?.85:-.85),q,3,width*.58);
      p=q;
    }
  }
  for(let j=0;j<9;j++){
    const a=j*.698+rand()*.36;
    fissure(a,radial(a,bowl?.63:0,0),bowl?5:7,.023+rand()*.017);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  mesh.scale.setScalar(r);mesh.position.set(x,.009+(id%24)*.0004,z);
  return mesh;
}
export class GroundDamage{
  constructor(scene){this.scene=scene;this.marks=new Map()}
  sync(rows,map){
    if(!rows.length&&!this.marks.size)return;
    const live=new Set(rows.map(s=>s[0]));
    for(const [id,m] of this.marks)if(!live.has(id)){
      m.removeFromParent();m.geometry.dispose();m.material.dispose();this.marks.delete(id);
    }
    for(const row of rows)if(!this.marks.has(row[0])){
      const m=scar(row,map);this.marks.set(row[0],m);this.scene.add(m);
    }
  }
  clear(){this.sync([])}
}

// Flight and final fragment placement both derive from host time.
export function updateCover(c,i,snap,dt,map){
  const state=snap.cv[i],tree=c.kind==='tree';
  const age=Math.max(0,snap.t-(snap.broken?.[i]??snap.t-6));
  const alive=!!state;
  if(!alive&&!c.rubble){
    const geo=tree?new T.CylinderGeometry(.78,1,1,8):new T.DodecahedronGeometry(1);
    const color=tree?0x805035:map==='mesa'?0xb66a48:map==='summit'?0x7992ac:0x797769;
    c.rubble=new T.InstancedMesh(geo,new T.MeshStandardMaterial({color}),tree?7:11);
    c.rubble.frustumCulled=false;c.rubble.castShadow=true;
    c.holder.parent.add(c.rubble);
  }
  if(c.rubble)c.rubble.visible=!alive;
  if(alive){
    c.holder.visible=true;c.holder.rotation.set(0,0,0);
    c.holder.position.set(state[0],0,state[1]);
    c.shake=Math.max(0,c.shake-dt);
    c.obj.position.set(Math.sin(77*snap.t)*c.shake*.28,0,0);
    c.obj.scale.copy(c.size);
    if(state[2]<.55){
      if(tree)c.holder.rotation.z=.12*Math.sign(state[0]);
      else c.obj.scale.y*=.78;
    }
    c.alive=true;return;
  }
  c.alive=false;c.obj.position.set(0,0,0);
  const angle=Math.atan2(c.base.x,c.base.z);
  c.holder.visible=tree&&age<2;
  if(tree){
    const k=Math.min(1,age*age*1.6);
    c.holder.rotation.set(Math.cos(angle)*k*1.53,0,-Math.sin(angle)*k*1.53);
    c.holder.position.y=-Math.max(0,age-1.4)*7;
  }
  const o=c.piece||(c.piece=new T.Object3D());
  for(let j=0;j<c.rubble.count;j++){
    const a=i*1.39+j*2.4,t=Math.min(1,age/(.52+j*.038));
    const d=(.4+(j*7%11)*.136)*t,k=.10+(j*3%5)*.046;
    o.position.set(c.base.x+Math.sin(a)*d,k*.35+4*t*(1-t)*(1+j*.1),c.base.z+Math.cos(a)*d);
    o.rotation.set(t*5,a,tree?Math.PI*.5:t*3);
    o.scale.set(k,tree?.62:k*.7,k);
    if(tree&&j===0){o.position.set(c.base.x,.18,c.base.z);o.scale.set(.32,.4,.32);o.rotation.set(0,0,0)}
    o.updateMatrix();c.rubble.setMatrixAt(j,o.matrix);
  }
  c.rubble.instanceMatrix.needsUpdate=true;
}
