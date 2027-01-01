import { Color } from 'three';

// Local bounce, atmospheric scattering and direct light. Mix from the current
// time of day each frame so repeated transitions never accumulate a tint.
const profiles = {
  valley:  [0x86bcdf,0xd7e5e4,0x89a151,0xffedd1,1.48],
  grass:   [0x71baff,0xd0eee7,0x90b457,0xfff2cf,1.26],
  summit:  [0x527ad3,0xc4eaff,0xafcdea,0xe1f5ff,2.25],
  mesa:    [0x639ace,0xffc492,0xc27857,0xffd491,1.95],
  volcano: [0x493750,0xde8668,0xe54722,0xff955f,2.75],
  shrine:  [0x4e99bf,0xa6e4e1,0x458891,0xdffbff,2.1],
  court:   [0x7386cb,0xffd9a5,0xc88848,0xffda88,1.65]
};
for (const p of Object.values(profiles)) for(let i=0;i<4;i++) p[i]=new Color(p[i]);

export function lightLandscape(arena, toon){
  const id=arena.field?.id||'valley';
  const [sky,haze,bounce,key,density]=profiles[id]||profiles.valley;
  const u=arena.sky.material.uniforms, scene=arena.scene;
  u.uZenith.value.lerp(sky,.48).multiplyScalar(.76);
  u.uHorizon.value.lerp(haze,.53);
  u.uGlow.value.lerp(key,.36);
  u.uGround.value.lerp(bounce,.4);
  scene.fog.color.lerp(haze,.55);
  scene.fog.density*=density;
  scene.backgroundIntensity*=.91;
  arena.sun.color.lerp(key,.47);
  arena.hemi.color.lerp(sky,.38);
  arena.hemi.groundColor.lerp(bounce,.39);
  arena.hemi.intensity=arena.hemiK*=1.12;
  toon.rimColor.value.lerp(key,.45);
  toon.rimStrength.value*=1.18;
}

// Paint the repeating material once on selection. Texture detail follows
// the existing floor, with no extra meshes, texture reads or shadow passes.
export function finishFloor(c,id){
  c.save();
  const line=(color,w)=>{c.strokeStyle=color;c.lineWidth=w;c.stroke()};
  if(id==='shrine'||id==='court'){
    const step=id==='court'?128:64;
    for(let y=0;y<512;y+=step)for(let x=0;x<512;x+=step){
      c.beginPath();c.rect(x,y,step,step);line('#241d2466',2.5);
      c.beginPath();c.moveTo(x+2,y+step-2);c.lineTo(x+2,y+2);c.lineTo(x+step-2,y+2);line('#fff6d765',1.7);
      if(id==='court'){
        c.beginPath();c.rect(x+9,y+9,step-18,step-18);line('#7f4b3233',1.5);
        c.save();c.translate(x,y);c.rotate(Math.PI/4);c.fillStyle='#895331';c.fillRect(-7,-7,14,14);c.restore();
      }
    }
  }else if(id==='volcano'){
    for(let i=-1;i<=8;i++)for(let j=-1;j<=8;j++){
      c.beginPath();
      for(let k=0;k<6;k++){
        const a=k*Math.PI/3;
        c.lineTo(i*64+42.66*Math.cos(a),j*64+(i&1)*32+36.95*Math.sin(a));
      }
      c.closePath();line('#170f1c99',4);line('#df5f273d',1.5);
    }
  }else if(id==='summit'||id==='mesa'){
    for(let j=-1;j<=32;j++){
      c.beginPath();
      for(let x=0;x<=512;x+=4)c.lineTo(x,j*16+7*Math.sin(x*Math.PI/128+Math.sin(j*Math.PI/8))+3*Math.sin(x*Math.PI/64));
      line(id==='summit'?'#ffffff36':'#8249302b',2);
    }
  }
  c.restore();
}
