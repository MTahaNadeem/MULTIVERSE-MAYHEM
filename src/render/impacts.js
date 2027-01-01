import * as T from 'three';

// Cap decorative sparks only. Damage, projectiles and attack tells always
// follow the same event stream regardless of a guest's graphics settings.
export function detailBudget(ratio, players, scale){
  const base=ratio<.7?.44:ratio<1?.68:1;
  return Math.max(.25,base * (players>=5?.78:1) * Math.min(1,scale));
}

// All simultaneous impacts share one dynamic triangle buffer. Tips travel
// outward while the coloured tails catch up to them and taper away.
export class Impacts {
  constructor(scene){
    this.pool=Array.from({length:12},()=>({age:1,color:new T.Color()}));
    this.cursor=0;
    const geometry=new T.BufferGeometry();
    for(const name of ['position','color']){
      geometry.setAttribute(name,new T.BufferAttribute(new Float32Array(this.pool.length*16*9),3).setUsage(T.DynamicDrawUsage));
    }
    this.mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({
      transparent:true,depthWrite:false,vertexColors:true,blending:T.AdditiveBlending,
      side:T.DoubleSide,forceSinglePass:true,toneMapped:false
    }));
    this.mesh.frustumCulled=false;
    this.mesh.renderOrder=3;
    scene.add(this.mesh);
    this.clear();
    this.axisX=new T.Vector3();
    this.axisY=new T.Vector3();
  }
  add(x,y,z,tint,radius,detail){
    const p=this.pool[this.cursor++%this.pool.length];
    p.x=x;p.y=y;p.z=z;p.age=0;p.radius=radius;p.life=.13+.048*radius;
    p.color.set(tint);
    p.count=Math.max(5,Math.round((radius>1.25?16:10)*detail));
  }
  clear(){
    for(const p of this.pool)p.age=1;
    this.mesh.visible=false;
    this.mesh.geometry.setDrawRange(0,0);
  }
  update(dt,camera){
    const g=this.mesh.geometry,{position,color}=g.attributes;
    const u=this.axisX.set(1,0,0).applyQuaternion(camera.quaternion);
    const v=this.axisY.set(0,1,0).applyQuaternion(camera.quaternion);
    let n=0;
    for(const p of this.pool){
      if(p.age>=1)continue;
      const t=p.age=Math.min(1,p.age+dt/p.life);
      if(t===1)continue;
      const fade=1-t, c=p.color;
      for(let i=0;i<p.count;i++){
        const a=i*6.283185/p.count+.15*Math.sin(i*17)+.21;
        const x=Math.cos(a),y=Math.sin(a);
        const dx=u.x*x+v.x*y, dy=u.y*x+v.y*y, dz=u.z*x+v.z*y;
        const width=p.radius*.043*fade;
        const wx=(v.x*x-u.x*y)*width,wy=(v.y*x-u.y*y)*width,wz=(v.z*x-u.z*y)*width;
        const r=p.radius*(.8+.2*Math.cos(i*7.8));
        const end=r*(1-.62*fade*fade), start=end*(.22+.78*t);
        const bx=p.x+dx*start,by=p.y+dy*start,bz=p.z+dz*start;
        position.setXYZ(n,bx-wx,by-wy,bz-wz);
        position.setXYZ(n+1,bx+wx,by+wy,bz+wz);
        position.setXYZ(n+2,p.x+dx*end,p.y+dy*end,p.z+dz*end);
        for(let j=0;j<2;j++)color.setXYZ(n+j,fade*(c.r+.35),fade*(c.g+.35),fade*(c.b+.35));
        color.setXYZ(n+2,0,0,0);
        n+=3;
      }
    }
    g.setDrawRange(0,n);
    this.mesh.visible=n>0;
    if(n)position.needsUpdate=color.needsUpdate=true;
  }
}
