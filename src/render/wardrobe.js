import * as T from 'three';
import {card} from '../game/career.js';

const palette=[0xffffff,0xff986a,0x7cbcff,0x7ce6af,0xffd061];
const up=new T.Vector3(0,1,0);
const point=new T.Vector3(),axis=new T.Vector3();
function joint(ch,key,out){
  const node=ch.map?.[key]||ch.bones?.[key];
  return node?.getWorldPosition(out);
}

// Cosmetics are per fighter instance. Never recolour the shared model or texture.
export function dress(fv,options){
  undress(fv);
  const c=card(options);
  fv.loadout=c;
  if(c.color)for(const {ch} of fv.looks)for(const mat of ch.materials||[]){
    if(!mat.color?.isColor)continue;
    mat.userData.careerBase=mat.color.clone();
    mat.color.multiply(new T.Color(palette[c.color]));
  }
  if(!c.gear)return;
  const metal=new T.MeshStandardMaterial({color:c.color?palette[c.color]:0xc68b4b,roughness:.4,metalness:.32});
  const band=new T.MeshStandardMaterial({color:0x292422,roughness:.83});
  const parts=[];
  function piece(geo,mat,from,to,t){
    const mesh=new T.Mesh(geo,mat);
    mesh.name='Career gear';
    fv.root.add(mesh);
    parts.push({mesh,from,to,t});
  }
  for(const side of ['_l','_r']){
    const arm='lowerarm'+side,hand='hand'+side;
    piece(new T.CylinderGeometry(.092,.082,.17,12),band,hand,arm,.36);
    for(const k of [.16,.56])piece(new T.CylinderGeometry(.096,.096,.034,12),metal,hand,arm,k);
    if(c.gear===2){
      const shoulder='upperarm'+side;
      piece(new T.SphereGeometry(.161,12,8),metal,shoulder,arm,.14);
      piece(new T.CylinderGeometry(.136,.141,.07,12),band,shoulder,arm,.47);
    }
  }
  fv.outfit={parts,metal,band};
}

export function fit(fv,scale,hidden){
  if(!fv.outfit)return;
  const k=scale*(fv.ch.asset?.height||1.83)/1.83;
  for(const {mesh,from,to,t} of fv.outfit.parts){
    mesh.visible=!hidden;
    if(hidden)continue;
    if(!joint(fv.ch,from,point)||!joint(fv.ch,to,axis)){mesh.visible=false;continue}
    axis.sub(point);
    mesh.position.copy(point).addScaledVector(axis,t).sub(fv.root.position);
    mesh.quaternion.setFromUnitVectors(up,axis.normalize());
    mesh.scale.setScalar(k);
  }
}
export function undress(fv){
  if(fv.loadout?.color)for(const {ch} of fv.looks)for(const mat of ch.materials||[]){
    if(mat.userData?.careerBase){mat.color.copy(mat.userData.careerBase);delete mat.userData.careerBase}
  }
  fv.loadout=null;
  if(!fv.outfit)return;
  for(const {mesh} of fv.outfit.parts){mesh.removeFromParent();mesh.geometry.dispose()}
  fv.outfit.metal.dispose();fv.outfit.band.dispose();fv.outfit=null;
}
