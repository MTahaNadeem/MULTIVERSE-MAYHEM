import * as T from 'three';
import {finishers} from '../sim/finishers.js';
import {MOVES} from '../sim/moves.js';

// Angles in degrees. Each row defines guard pitch, leading shoulder, wind-up,
// strike follow-through, off-hand lift, cast gesture and power-mode silhouette.
const styles={
  doraemon:[4,-6,9,7,10,'pocket','bell'],
  goku:[11,-17,21,16,14,'cup','flame'],
  thanos:[-3,14,-23,-16,6,'gauntlet','stones'],
  'spider-man':[21,16,-18,-24,-12,'web','web'],
  saitama:[0,-2,6,24,-23,'straight','shock'],
  superman:[-6,-10,17,11,-8,'sight','sun'],
  naruto:[16,-15,16,20,-15,'spiral','scroll'],
  'iron-man':[-2,8,-13,-10,8,'palm','reactor'],
  gojo:[-5,15,-8,-14,-17,'pinch','void'],
  thor:[2,-19,26,18,3,'hammer','bolt'],
  batman:[12,19,-22,-17,17,'cloak','wings'],
  'ben-10':[8,-12,12,14,20,'watch','dial'],
  deadpool:[9,22,-26,-23,-4,'cross','blades'],
  luffy:[15,-23,32,25,-19,'coil','steam'],
  kratos:[14,11,-30,-19,11,'axes','embers'],
  shinchan:[-7,9,-15,-22,16,'dance','stars'],
  homelander:[-8,4,-11,-13,-12,'glare','flare'],
  sasuke:[13,-21,18,23,5,'thrust','eye']
};
const rad=Math.PI/180, sat=x=>Math.min(1,Math.max(0,x));
export function stylePose(anim,f){
  const row=styles[anim.def.id];if(!row)return;
  const [lean,lead,wind,finish,guard,gesture]=row;
  const {ch,R,U,F}=anim;
  const turn=(name,axis,degrees)=>ch.rotateWorld(ch.bones[name],axis,degrees*rad);
  const t=f.at||0;
  const pose=finishers[anim.def.id];
  if(f.rx && pose && !['ko','down','defeat'].includes(f.st)){
    // Attack direction, kind and time come from the same host snapshot.
    const [kind,age,side]=f.rx;
    const pulse=Math.sin(Math.PI*Math.sqrt(sat(age/.32)));
    if(kind==='guard'||kind==='parry'){
      const deflect=kind==='parry';
      turn('spine_02',U,side*pulse*(deflect?18:6));
      turn('spine_01',R,(deflect?4:-8)*pulse);
      turn('lowerarm_'+(side>0?'r':'l'),F,side*(deflect?34:12)*pulse);
    }else{
      const weight=(kind==='hard'?1.25:kind==='lift'?1.05:.7)*pulse;
      turn('spine_02',U,side*(9+Math.abs(pose.hip)*.33)*weight);
      turn('spine_03',F,side*7*weight);
      turn('Head',R,(kind==='lift'?-17:-6)*weight);
      turn('upperarm_'+(side>0?'r':'l'),R,12*weight);
    }
  }
  if(f.st==='dodge'&&f.cancel&&pose){
    const leanOut=Math.sin(Math.PI*sat(t/.34));
    turn('spine_01',F,pose.roll*.7*leanOut);
    turn('spine_02',U,-pose.hip*.6*leanOut);
  }
  if(f.st==='attack' && MOVES[f.mv]){
    const m=MOVES[f.mv], u=t/m.startup;
    const load=Math.sin(Math.PI*sat(u)), snap=Math.sin(Math.PI*sat((t-m.startup*.65)/(m.active+m.recovery+.35*m.startup)));
    const sign=['jab','sweep'].includes(f.mv)?-1:1;
    const drive=(f.tr?1.16:1)*(f.mv==='heavy'?1:.74);
    turn('spine_02',U,sign*drive*(wind*load-finish*snap));
    turn('spine_01',R,drive*(lean*snap-5*load));
    turn('upperarm_'+(sign>0?'l':'r'),R,-guard*load);
    turn('spine_03',F,lead*(load-snap)*.42);
    if(f.fin&&pose){
      // Gather, extend at first contact and release back toward guard.
      const gather=Math.sin(Math.PI*sat(t/m.startup));
      const strike=t<m.startup ? sat(t/m.startup)**3 :
        .5+.5*Math.cos(Math.PI*sat((t-m.startup)/(m.active+m.recovery)));
      const twist=strike-.42*gather;
      turn('pelvis',U,pose.hip*.38*twist);
      turn('spine_01',R,pose.pitch*twist);
      turn('spine_02',U,pose.hip*.62*twist);
      turn('spine_03',F,pose.roll*strike);
      turn('upperarm_r',R,-pose.reach*twist);
      turn('upperarm_l',F,pose.guard*strike);
      turn('Head',U,-pose.hip*.4*twist);
    }
    if(gesture==='dance')turn('pelvis',U,25*load);
    if(gesture==='coil')turn('upperarm_r',F,30*load);
    if(gesture==='hammer'||gesture==='axes')turn('upperarm_r',R,-32*load);
    if(gesture==='web'||gesture==='cloak')turn('spine_01',F,15*snap*sign);
  }else if(f.st==='cast'){
    const k=sat(t/Math.max(.05,f.ct||.4)), charge=Math.sin(Math.PI*k);
    const hit=Math.sin(Math.PI*sat((t-(f.ct||0)+.06)/.34));
    const pose=(pitch,yaw,left,right,spread=0)=>{
      turn('spine_01',R,pitch*k);turn('spine_02',U,yaw*(charge-hit));
      turn('upperarm_l',R,left*charge);turn('upperarm_r',R,right*charge);
      turn('upperarm_l',F,spread*charge);turn('upperarm_r',F,-spread*charge);
    };
    switch(gesture){
      case 'pocket': pose(10,15,20,35,-18);turn('upperarm_r',R,-20*hit);break;
      case 'cup': pose(8,36,-12,-12,-26);break;
      case 'gauntlet': pose(-6,-20,-42,12,9);turn('hand_l',U,45*k);break;
      case 'web': pose(17,24,18,-19,22);turn('hand_r',R,40*k);break;
      case 'straight': pose(4,30,30,7);turn('spine_03',R,17*hit);break;
      case 'sight': pose(-4,0,34,34,10);turn('Head',R,8*hit);break;
      case 'spiral': pose(14,32,0,17,-15);turn('lowerarm_r',U,34*Math.sin(18*t));break;
      case 'palm': pose(-8,12,12,-25,15);turn('hand_r',R,-45*k);break;
      case 'pinch': pose(-5,-14,22,-16,-8);turn('hand_r',U,65*charge);break;
      case 'hammer': pose(-10,23,10,-60,12);turn('upperarm_r',R,32*hit);break;
      case 'cloak': pose(11,-28,6,12,44);break;
      case 'watch': pose(16,12,-18,10,-35);turn('Head',R,20*charge);break;
      case 'cross': pose(7,27,-20,-18,-40);break;
      case 'coil': pose(13,43,15,35,28);break;
      case 'axes': pose(18,31,-34,-42,29);break;
      case 'dance': pose(-9,20,-25,-25,31);turn('pelvis',U,28*Math.sin(t*16));break;
      case 'glare': pose(-10,-5,40,40,-6);turn('Head',F,13*charge);break;
      case 'thrust': pose(22,34,15,28,5);turn('upperarm_r',R,-28*hit);break;
    }
    if(f.mv==='flurry'){
      const pulse=Math.sin(Math.max(0,t-f.ct)*Math.PI/.12);
      turn('spine_03',U,finish*pulse);turn('upperarm_l',R,26*pulse);turn('upperarm_r',R,-26*pulse);
    }
  }else if(anim.modeKey==='loco'||f.st==='block'){
    const sway=Math.sin((f.stt||0)*(3+Math.abs(lead)*.07));
    turn('spine_01',R,lean*.58+sway*1.5);
    turn('spine_02',U,lead*.7);
    turn('upperarm_l',R,-guard*.85);turn('upperarm_r',R,guard*.4);
    turn('spine_03',F,sway*lead*.14);
  }
}

// Body-relative marks use the fighter's own scale. Each mesh is reused between casts.
export class PowerMarks{
  constructor(def,root){
    const row=styles[def.id];if(!row)return;
    const kind=row[6],g=this.group=new T.Group();root.add(g);g.visible=false;
    this.kind=kind;this.height=def.hitbox?.height||1.8;
    this.mat=new T.MeshBasicMaterial({color:def.transform?.color||'#fff',transparent:true,opacity:.8,depthWrite:false,side:T.DoubleSide});
    const mesh=(geo,x,y,z)=>{
      const m=new T.Mesh(geo,this.mat);g.add(m);m.position.set(x,y,z);return m;
    };
    const ring=(r,y,s=40)=>{const m=mesh(new T.TorusGeometry(r,.008,5,s),0,y,0);m.rotation.x=Math.PI/2;return m};
    const rays=(n,r,y,length,width,twist=0)=>{
      for(let i=0;i<n;i++){
        const a=i*2*Math.PI/n;
        const m=mesh(new T.ConeGeometry(width,length,5),Math.sin(a)*r,y,Math.cos(a)*r);
        m.rotation.order='YXZ';m.rotation.y=a;m.rotation.x=twist;
      }
    };
    switch(kind){
      case 'bell':ring(.38,.12);rays(4,.38,.17,.09,.037);break;
      case 'flame':rays(13,.32,.27,.46,.033,.15);break;
      case 'stones':rays(6,.43,.52,.17,.055,Math.PI);ring(.43,.59,6);break;
      case 'web':for(const r of [.19,.29,.39])ring(r,.03,8);rays(8,.29,.03,.36,.008,1.57);break;
      case 'shock':ring(.36,.12);ring(.45,.04);break;
      case 'sun':rays(14,.38,.04,.18,.031,1.57);ring(.3,.04);break;
      case 'scroll':ring(.36,.23,6);ring(.36,.28,6);break;
      case 'reactor':ring(.36,.08,3);ring(.23,.08);break;
      case 'void':for(let i=0;i<3;i++)ring(.43,.5).rotation.set(.4+i*.8,i,0);break;
      case 'bolt':rays(7,.38,.4,.53,.018,.38);rays(7,.39,.67,.23,.016,-.7);break;
      case 'wings':for(const s of [-1,1])for(let i=0;i<3;i++)mesh(new T.ConeGeometry(.07,.45-i*.07,4),s*(.18+i*.085),.65-i*.04,-.2).rotation.z=s*(2.85-i*.26);break;
      case 'dial':ring(.38,.04);ring(.31,.04,4);rays(4,.35,.04,.1,.055,1.57);break;
      case 'blades':for(const s of [-1,1])mesh(new T.ConeGeometry(.035,.88,4),s*.11,.57,-.22).rotation.z=s*.72;break;
      case 'steam':for(let i=0;i<5;i++)ring(.11+i*.018,.24+i*.14).position.x=(i%2?1:-1)*.25;break;
      case 'embers':rays(9,.32,.22,.34,.047,-.22);ring(.38,.035,9);break;
      case 'stars':rays(5,.32,1.04,.12,.058,1.57);break;
      case 'flare':ring(.31,.18);rays(6,.31,.37,.36,.025);break;
      case 'eye':ring(.38,.04);rays(3,.26,.04,.18,.066,1.57);break;
    }
  }
  update(f,def,dt){
    const g=this.group;if(!g)return;
    const cast=f.st==='cast',form=f.tr||f.mv==='transform';
    g.visible=!!(cast||form)&&!f.inv&&f.st!=='ko';if(!g.visible)return;
    const a=form?def.transform:f.ult?def.ultimate:def.abilities?.[f.skill];
    this.mat.color.set(a?.color||def.look.glow);
    this.mat.opacity=cast?.79:.44;
    const age=cast?f.at:f.stt;
    const k=cast?sat((age||0)/Math.max(f.ct||.3,.05)):1;
    g.scale.setScalar(this.height*(f.sc||1)*(.66+.34*k)*(f.ult?1.25:1));
    if(['wings','blades'].includes(this.kind))g.rotation.y=f.face;
    else g.rotation.y+=dt*(cast?3:.85);
    g.position.y=this.kind==='steam'?Math.sin((age||0)*5)*.12:0;
  }
  dispose(){this.group?.children.forEach(m=>m.geometry.dispose());this.mat?.dispose();this.group?.removeFromParent()}
}
