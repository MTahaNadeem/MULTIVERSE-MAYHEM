import {finishFloor} from './lighting.js';
import {landmarks,palette} from './landmarks.js';
import * as T from 'three';
import {ARENAS} from '../data/arenas.js';

// Keep sky and sunlight continuous during selection. Only build the active landscape.
export function field(scene,id){
  const group=new T.Group();scene.add(group);
  const arena=ARENAS.find(a=>a.id===id), theme=palette[id];
  const snow=id==='summit', sand=id==='mesa';
  let seed=815;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function mesh(geo,color,x,y,z){
    const obj=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:1}));
    obj.position.set(x,y,z);obj.receiveShadow=true;group.add(obj);return obj;
  }
  const ground=mesh(new T.PlaneGeometry(400,400).rotateX(-Math.PI/2),0xffffff,0,-.012,0);
  const cv=document.createElement('canvas');cv.width=cv.height=512;
  const c=cv.getContext('2d'), img=c.createImageData(512,512);
  const base=theme?.floor ?? (snow?[203,219,232]:sand?[216,154,99]:[102,151,62]);
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){
    const a=x*Math.PI/256,b=y*Math.PI/256;
    const n=(rand()-.5)*(snow?15:34)+7*Math.sin(a*2+Math.cos(b*3))+4*Math.cos(3*b-a)+3*Math.sin(22*b+Math.sin(a)*3);
    img.data.set([...base.map(v=>v+n),255],4*(y*512+x));
  }
  c.putImageData(img,0,0);
  finishFloor(c,id);
  const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(31,31);map.anisotropy=4;ground.material.map=map;
  const ring=mesh(new T.RingGeometry(18.84,19,160).rotateX(-Math.PI/2),snow?0x709abb:0xffedba,0,.004,0);
  Object.assign(ring.material,{transparent:true,opacity:.63});
  let sync;
  if(theme) sync=landmarks(group,arena,rand);
  else if(!sand&&!snow){
    const points=[],colors=[];
    for(let i=0;i<42000;i++){
      const x=rand()*58-29,z=rand()*58-29,h=.025+rand()*.073,k=.6+rand()*.4;
      points.push(x-.014,-.01,z,x+.014,-.01,z,x+.046,h,z+.023);
      colors.push(.09,.19,.026,.09,.19,.026,.32*k,.55*k,.08);
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    group.add(new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})));
  }else for(let i=0;i<36;i++){
    const a=i*2.4,r=39+rand()*44,x=r*Math.cos(a),z=r*Math.sin(a),h=6+rand()*(snow?35:23),w=5+rand()*10;
    if(snow){
      mesh(new T.ConeGeometry(w*1.65,h,7),0x778ba1,x,h/2-1,z);
      mesh(new T.ConeGeometry(w*.72,h*.43,7),0xeef8ff,x,h*.785-1,z);
    }else{
      mesh(new T.CylinderGeometry(w*.66,w,h,8),i%2?0xa14c34:0xbe6744,x,h/2-1,z);
      mesh(new T.CylinderGeometry(w*.72,w*.76,h*.12,8),0x813b29,x,h*.85-1,z);
      mesh(new T.CylinderGeometry(w*.68,w*.7,1,8),0xe09556,x,h-.9,z);
    }
  }
  if(snow)for(let i=0;i<60;i++){
    const a=rand()*6.283,r=25+rand()*17,x=r*Math.sin(a),z=r*Math.cos(a),h=3+rand()*6;
    mesh(new T.CylinderGeometry(.13,.25,h*.5,6),0x513934,x,h*.25,z);
    for(let j=0;j<3;j++){
      const w=h*(.25-.044*j),y=h*(.42+j*.21);
      mesh(new T.ConeGeometry(w,.56*h,8),0x16473f,x,y,z);
      mesh(new T.ConeGeometry(w*.87,.48*h,8),0xe4f2ff,x,y+.045*h,z);
    }
  }
  const dust=new T.BufferGeometry(),arr=new Float32Array(2400);
  for(let i=0;i<arr.length;i+=3){arr[i]=rand()*55-27.5;arr[i+1]=rand()*16;arr[i+2]=rand()*55-27.5}
  dust.setAttribute('position',new T.BufferAttribute(arr,3));
  const flakes=new T.Points(dust,new T.PointsMaterial({size:snow?.075:.037,color:snow?0xffffff:0xffde90,transparent:true,opacity:snow?.82:.38,depthWrite:false}));
  if(snow||sand)group.add(flakes);
  const covers=ARENAS.find(a=>a.id===id).covers.map((c,i)=>{
    const holder=new T.Group(),obj=new T.Group();
    group.add(holder);holder.position.set(c.x,0,c.z);holder.add(obj);
    function part(geo,col,y){
      const m=mesh(geo,col,0,y,0);obj.add(m);m.castShadow=true;return m;
    }
    if(c.kind==='tree'){
      part(new T.CylinderGeometry(.15,.38,c.h*.78,8),0x604432,c.h*.39);
      for(let j=0;j<3;j++){
        const w=1.55-j*.32,h=c.h*.41,y=c.h*(.46+.165*j);
        part(new T.ConeGeometry(w,h,9),0x214a42,y);
        part(new T.ConeGeometry(w*.84,h*.88,9),0xe9f5ff,y+.22);
      }
    }else{
      const stone=part(new T.DodecahedronGeometry(1),theme?.rock??(snow?0x687f91:0xb75d38),c.h*.39);
      stone.scale.set(c.w*.59,c.h*.65,c.d*.64);stone.rotation.y=i*1.7;
      if(snow){
        const cap=part(stone.geometry.clone(),0xeaf7ff,c.h*.71);
        cap.scale.set(c.w*.49,c.h*.35,c.d*.52);cap.rotation.y=stone.rotation.y;
      }
    }
    return {holder,obj,kind:c.kind,base:c,size:obj.scale.clone(),shake:0,alive:true};
  });
  return {id,covers,update(dt,snap){
    sync?.(snap?.station);
    if(!flakes.parent)return;
    for(let i=0;i<arr.length;i+=3){arr[i]=(arr[i]+27.5+dt*(snow?.55:4))%55-27.5;arr[i+1]=(arr[i+1]+16-dt*(snow?1.4:.22))%16}
    dust.attributes.position.needsUpdate=true;
  },dispose(){group.removeFromParent();map.dispose();group.traverse(o=>{if(o.isInstancedMesh)o.dispose();o.geometry?.dispose();o.material?.dispose()})}};
}
