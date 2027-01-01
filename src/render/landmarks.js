import * as T from 'three';

const tau=2*Math.PI;
export const palette={
  volcano:{floor:[69,61,62],rock:0x3b3338,accent:0xff9438},
  shrine:{floor:[133,153,144],rock:0x556760,accent:0x84eeff},
  court:{floor:[203,168,112],rock:0xaf7142,accent:0xffdd70}
};

// Scenery outside the combat radius is decorative and batched by shape.
export function landmarks(group,arena,random){
  const {id,station}=arena, {accent}=palette[id];
  const batches=new Map(), dummy=new T.Object3D();
  const shapes={
    box:()=>new T.BoxGeometry(), basalt:()=>new T.CylinderGeometry(.44,.55,1,6),
    peak:()=>new T.CylinderGeometry(.12,.55,1,9),
    roof:()=>new T.CylinderGeometry(.31,.72,1,4).rotateY(Math.PI/4),
    pillar:()=>new T.CylinderGeometry(.45,.5,1,12),
    boulder:()=>new T.DodecahedronGeometry(.5)
  };
  function add(shape,color,x,y,z,w,h,d,yaw=0,tilt=0,lit=false){
    const key=shape+(lit?'!':'');
    if(!batches.has(key))batches.set(key,{shape,lit,items:[]});
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(0,yaw,tilt,'YXZ');dummy.updateMatrix();
    batches.get(key).items.push([dummy.matrix.clone(),new T.Color(color)]);
  }
  function radial(n,fn){
    for(let i=0;i<n;i++){
      const a=i*tau/n;
      fn((r,dx=0)=>[Math.sin(a)*r+Math.cos(a)*dx,Math.cos(a)*r-Math.sin(a)*dx],a,i);
    }
  }
  function disc(geo,color,y,opacity=1){
    const obj=new T.Mesh(geo.rotateX(-Math.PI/2),new T.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:opacity===1}));
    obj.position.y=y;group.add(obj);return obj;
  }
  if(id==='volcano'){
    disc(new T.RingGeometry(20,65,100),0xf75b1c,.002);
    radial(145,(at,a,i)=>{
      const r=22+random()*12,[x,z]=at(r),h=1+random()*(r-20)*1.3;
      add('basalt',[0x312b31,0x504146,0x292830][i%3],x,h/2-.5,z,3,h,3,a);
      if(i%4===0)add('basalt',0xff7524,x,h*.65,z,3.05,.14,3.05,a,0,true);
    });
    radial(19,(at,a,i)=>{
      const [x,z]=at(62+random()*26),h=16+random()*27;
      add('peak',0x544147,x,h/2-2,z,42,h,42,a);
      add('peak',0xff8b35,x,h-2,z,10,1.4,10,a,0,true);
      for(let j=0;j<5;j++)add('boulder',0x695858,x+j*1.6,h+j*3,z,6+j,5+j,6+j,j);
    });
    radial(42,(at,a,i)=>{
      const [x,z]=at(20.2);
      add('boulder',0x423637,x,.12,z,3.4,1+random(),2,a);
    });
  }else if(id==='shrine'){
    disc(new T.RingGeometry(19.4,170,128),0x377a80,.001);
    for(let j=0;j<13;j++)disc(new T.RingGeometry(20+j*1.8,20.08+j*1.8,100),0x9fd6cb,.003,.43);
    radial(22,(at,a,i)=>{
      const [x,z]=at(56+random()*53),h=10+random()*25;
      add('peak',0x40665d,x,h/2-2,z,23,h,22,a);
      add('boulder',0x496f4e,x,h-2,z,8,4,8,a);
    });
    radial(4,(at,a,i)=>{
      const [x,z]=at(25);
      for(const side of [-1,1]){
        const [px,pz]=at(25,side*4);
        add('pillar',0xbb4328,px,4,pz,.75,8,.75,a);
        add('pillar',0x2a3739,px,.85,pz,.91,1.7,.91,a);
      }
      add('box',0xb23a22,x,6,z,11,.44,.45,a);
      add('box',0xd7502d,x,7.65,z,13,.6,1.1,a);
      add('box',0x233237,x,8.16,z,14,.5,1.45,a);
      add('box',0xc79850,x,6.9,z,1.25,1.5,.6,a);
      const [u,v]=at(47);
      for(let j=0;j<4;j++){
        const w=12-j*1.7;
        add('box',0x9b422d,u,2+j*4,v,w,4,w,a);
        add('roof',0x283e42,u,4.5+j*4,v,w+7,2.6,w+7,a);
        add('box',0xe2bb77,u,2.8+j*4,v,w+.1,.5,w+.1,a);
      }
      add('pillar',0xab8648,u,18,v,.32,6,.32);
    });
    radial(26,(at,a)=>{
      const [x,z]=at(19.7);
      add('box',0x384542,x,.4,z,.46,.8,.46,a);
      add('box',0xffcd81,x,1,z,.56,.56,.56,a,0,true);
      add('roof',0x32434a,x,1.47,z,1,.42,1,a);
    });
  }else{
    radial(24,(at,a,i)=>{
      const [x,z]=at(25),h=i%7===1?4.8:10;
      add('pillar',0xdabb83,x,h/2,z,1.8,h,1.8,a);
      for(const y of [.4,h-.35])add('box',0xb88750,x,y,z,2.35,.8,2.35,a);
      for(const y of [1,h-1])add('pillar',0x5c807e,x,y,z,1.95,.33,1.95,a);
      if(h===10){
        add('box',0xf1cb88,x,10.64,z,6.7,1.32,2.6,a);
        add('box',0x8a482f,x,11.45,z,6.8,.35,2.8,a);
      }
      if(i%3===0){
        const [u,v]=at(24,3.2);
        add('box',0x943829,u,7.2,v,2.5,5.8,.12,a);
        add('box',0xffcb70,u,4.65,v,2.55,.25,.14,a);
      }
      const [u,v]=at(58+random()*18),s=16+random()*16;
      add('roof',0xb97847,u,s*.5,v,31,s,31,a);
      add('roof',0xe7bb74,u,s+2,v,14,4,14,a);
    });
    for(const r of [5,5.3,15.8,16.1,18.3])disc(new T.RingGeometry(r,r+.11,96),0x73462e,.003,.65);
    radial(32,(at,a)=>{
      const [x,z]=at(17.25);
      add('box',0x926544,x,.003,z,.58,.008,1.25,a+.55);
    });
  }
  for(const {shape,lit,items} of batches.values()){
    const mat=lit?new T.MeshBasicMaterial():new T.MeshStandardMaterial({roughness:.94,flatShading:true});
    const batch=new T.InstancedMesh(shapes[shape](),mat,items.length);
    items.forEach(([matrix,color],i)=>{batch.setMatrixAt(i,matrix);batch.setColorAt(i,color)});
    batch.receiveShadow=!lit;group.add(batch);
  }

  // Only snapshots drive active indicators. Preview shows the first site.
  const r=station.radius;
  const sites=station.sites.map(([x,z])=>{
    const put=(geo,color,y,alpha)=>{
      const o=disc(geo,color,y,alpha);o.position.set(x,y,z);return o;
    };
    put(new T.CircleGeometry(r,48),0x251e20,.015,.46);
    put(new T.RingGeometry(r-.27,r-.22,48),accent,.018,.48);
    const edge=put(new T.RingGeometry(r-.14,r,56),accent,.024,.95);
    const fill=put(new T.CircleGeometry(r-.16,48),accent,.021,.45);
    const gauge=put(new T.RingGeometry(r-.42,r-.31,64),0xfff7d7,.03,.92);
    const post=new T.Mesh(new T.CylinderGeometry(.85*r,.97*r,1,32,1,true),new T.MeshBasicMaterial({color:accent,transparent:true,opacity:.24,side:T.DoubleSide,depthWrite:false}));
    group.add(post);post.position.set(x,0,z);
    return {edge,fill,gauge,post};
  });
  return (state)=>{
    const {index=0,phase='ready',progress=0}=state||{};
    sites.forEach(({edge,fill,gauge,post},i)=>{
      const on=i===index&&phase!=='spent';
      edge.visible=fill.visible=on;
      gauge.visible=on&&progress>0;
      post.visible=on&&phase==='active';
      if(!on)return;
      edge.material.color.setHex(phase==='contested'?0xff7950:accent);
      fill.material.opacity=phase==='rest'?.12:phase==='warn'?.25+progress*.38:.38;
      gauge.geometry.setDrawRange(0,Math.round(progress*64)*6);
      if(post.visible){
        post.scale.y=.1+Math.sin(progress*Math.PI)*(id==='volcano'?4:1.45);
        post.position.y=post.scale.y/2;
      }
    });
  };
}
