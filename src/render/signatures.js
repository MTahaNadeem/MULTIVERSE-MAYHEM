import * as T from 'three';

function part(parent,geo,color,x=0,y=0,z=0,opacity=1) {
  const material = new T.MeshBasicMaterial({ color, side:T.DoubleSide, transparent:opacity<1, opacity, depthWrite:opacity===1 });
  const mesh = new T.Mesh(geo,material);
  mesh.position.set(x,y,z);parent.add(mesh);return mesh;
}
const hoop=(g,r,t,c,z=0)=>part(g,new T.TorusGeometry(r,t,6,36),c,0,0,z);
export function projectileSkin(id,p){
  if(['droneShot','tether','ice'].includes(p.k))return null;
  const g=new T.Group(),r=p.r||.35;
  if(id==='thor'){
    part(g,new T.BoxGeometry(.43,.27,.27),0x748698,0,.19);
    for(const x of [-.19,.19])part(g,new T.BoxGeometry(.04,.29,.29),0xdceaff,x,.19);
    part(g,new T.CylinderGeometry(.036,.036,.51,10),0x693820,0,-.14);
    for(let i=0;i<5;i++)part(g,new T.CylinderGeometry(.041,.041,.024,10),0xc09654,0,-.08*i);
  }else if(id==='doraemon'&&p.k==='rock'){
    part(g,new T.BoxGeometry(.76,.76,.76),0xe34a59);
    part(g,new T.BoxGeometry(.78,.105,.78),0xffca3e);
    part(g,new T.BoxGeometry(.105,.78,.78),0xffca3e);
  }else if(id==='doraemon'||id==='saitama'){
    for(let i=0;i<4;i++)hoop(g,r*(.86-i*.14),r*.044,i%2?0xbbe8ff:0xffffff,-i*r*.72);
  }else if(id==='naruto'||id==='gojo'){
    const c=id==='gojo'?0x7434da:0x49b7f6;
    part(g,new T.SphereGeometry(.63*r,20,16),c);
    for(let i=0;i<7;i++)hoop(g,r*(.71+i*.04),.016,i%2?c:0xf5faff).rotation.set(i*.58,i*.74,0);
    if(id==='naruto'&&r>.8)for(let i=0;i<4;i++){
      const blade=part(g,new T.ConeGeometry(.18,1.05,4),0xb5edff,Math.sin(i*1.57)*.88,Math.cos(i*1.57)*.88);blade.rotation.z=-i*1.57;
    }
  }else if(id==='batman'||id==='sasuke'){
    for(let i=0;i<(id==='sasuke'?4:2);i++){
      const a=i*(id==='sasuke'?1.571:3.142);
      part(g,new T.ConeGeometry(.105,.42,4),0x1c2838,Math.cos(a)*.18,Math.sin(a)*.18).rotation.z=a-1.25;
    }
    hoop(g,.09,.027,0xc5cbd4);
  }else if(id==='spider-man'){
    for(let i=1;i<=3;i++)hoop(g,i*.105,.014,0xf6faff);
    for(let i=0;i<4;i++)part(g,new T.BoxGeometry(.02,.72,.02),0xffffff).rotation.z=i*.785;
  }else if(id==='shinchan'){
    part(g,new T.BoxGeometry(.32,.45,.12),0x92c046);
    for(const y of [-.19,.19])part(g,new T.BoxGeometry(.34,.052,.14),0xffcd41,0,y);
    part(g,new T.OctahedronGeometry(.115),0xf47990,0,0,.075);
  }else if(id==='iron-man'){
    part(g,new T.SphereGeometry(r*.6,12,10),0xfffbe1);
    for(let i=0;i<3;i++)hoop(g,r*(1-i*.2),.021,0x99e6ff,-i*.18);
  }else if(id==='deadpool'){
    part(g,new T.CylinderGeometry(.053,.053,.46,8),0xffb132).rotation.x=Math.PI/2;
    part(g,new T.SphereGeometry(.067,8,6),0xfff7cd,0,0,.22);
  }else if(id==='luffy'){
    part(g,new T.SphereGeometry(r*.86,15,12),0xf3aa7a);
    for(let i=0;i<4;i++)part(g,new T.SphereGeometry(r*.25,9,6),0xffbc8e,(i-1.5)*r*.4,r*.24,r*.59);
  }else return null;
  return g;
}
export function door(x,z,face){
  const g=new T.Group();g.position.set(x,.02,z);g.rotation.y=face;
  for(const sign of [-1,1])part(g,new T.BoxGeometry(.09,2.16,.13),0xf5799b,.6*sign,1.08);
  part(g,new T.BoxGeometry(1.29,.1,.13),0xff9cb8,0,2.14);
  const hinge=new T.Group();hinge.position.x=-.56;g.add(hinge);
  part(hinge,new T.BoxGeometry(1.12,2.09,.06),0xd74f7e,.56,1.04);
  part(hinge,new T.SphereGeometry(.075,12,10),0xffdc63,.99,.98,.08);
  part(g,new T.PlaneGeometry(1.14,2.1),0xfce9fc,0,1.06,0,.44);
  g.userData.hinge=hinge;return g;
}
