// Decisions only run on the simulation that owns the bout. Timers use match time.
import {norm,fwd} from './util.js';

export function cue(f,kind,extra={}){
  f.world.emit('technique',{kind,side:f.side,x:f.pos.x,y:f.chestY(),z:f.pos.z,...extra});
}

export function escapeCombo(f){
  if(f.state!=='hitstun'||f.comboHits<2||f.energy<40||f.hp<=0)return false;
  f.energy-=40;
  f.stunLog=[];f.comboHits=0;f.stunLeft=0;f.launched=false;
  f.flags.wallUntil=0;f.flags.setup=null;
  f.setState('idle');f.iframes=.48;
  f.vel.x=f.vel.z=0;f.vel.y=Math.max(0,f.vel.y);
  for(const enemy of f.world.fighters){
    if(enemy.team===f.team||enemy.hp<=0)continue;
    const dx=enemy.pos.x-f.pos.x,dz=enemy.pos.z-f.pos.z;
    if(Math.hypot(dx,dz)>3||f.world.coverBetween(f.pos,enemy.pos))continue;
    const d=norm(dx,dz);
    enemy.vel.x=d.x*9;enemy.vel.z=d.z*9;
  }
  cue(f,'breaker');
  return true;
}

export function recover(f,roll){
  if(f.state!=='down'||f.stateTime<.12||f.pos.y>.05||f.hp<=0||f.stamina<(roll?22:20))return false;
  f.launched=false;f.stunLeft=0;f.comboHits=0;
  f.flags.wallUntil=0;f.flags.setup=null;
  f.setState('idle');
  if(roll){
    const d=fwd(f.facing);
    const moving=Math.hypot(f.intent.mx,f.intent.mz)>.05;
    f.startDodge(moving?f.intent.mx:-d.x,moving?f.intent.mz:-d.z);
  }else{
    f.stamina-=20;f.iframes=.13;
    f._beginAttack('sweep',[],null,true);
  }
  cue(f,roll?'roll':'wake');
  return true;
}

export function pushBeam(f){
  const ray=f.world.beams.find(b=>b.owner===f&&b.clash&&!b.dead);
  if(!ray)return false;
  const c=ray.clash,side=c.a===ray?'pa':'pb';
  if(f.energy>=3&&!(f.flags.beatUntil>f.world.time)){
    f.flags.beatUntil=f.world.time+.15;
    f.energy-=3;c[side]+=6;
    cue(f,'pulse');
  }
  return true;
}

// Opposing wind-ups cancel each other before either ability can fire.
// Two beams keep their interactive struggle instead.
export function collideUltimates(w){
  if(w.phase!=='fight')return;
  const primed=f=>f.state==='cast'&&f.action.key==='ult'&&!f.action.fired;
  for(const a of w.fighters){
    if(!primed(a))continue;
    const b=w.fighters.find(b=>b.team!==a.team&&primed(b)&&
      !(a.action.ab.mech==='beam'&&b.action.ab.mech==='beam')&&
      Math.hypot(a.pos.x-b.pos.x,a.pos.z-b.pos.z)<=10&&!w.coverBetween(a.pos,b.pos));
    if(!b)continue;
    const x=(a.pos.x+b.pos.x)/2,z=(a.pos.z+b.pos.z)/2;
    const d=norm(a.pos.x-b.pos.x,a.pos.z-b.pos.z);
    for(const f of [a,b]){
      const sign=f===a?1:-1;
      f.stunFor(.55);f.iframes=.25;f.ult=35;
      f.vel.x=d.x*sign*11;f.vel.z=(d.x||d.z?d.z:1)*sign*11;f.vel.y=4;
    }
    w.impact(x,z,3,true);
    cue(a,'ultimate',{x,z,a:a.side,b:b.side});
  }
}

// Only real contacts qualify. A guarded strike cannot consume a setup.
export function linkStrike(w,att,tgt,hit){
  if(!att||hit.kind!=='melee'||hit.grab)return 1;
  const flags=tgt.flags;
  if(flags.wallUntil>w.time){
    flags.wallUntil=0;
    hit.launch=7;hit.knockdown=false;
    cue(att,'wall',{tgt:tgt.side});
    return 1.25;
  }
  const setup=flags.setup;
  if(setup&&setup.until>w.time&&setup.team===att.team&&setup.side!==att.side&&hit.heavy){
    flags.setup=null;flags.linkUntil=w.time+3;
    hit.kb=Math.max(12,hit.kb);hit.knockdown=true;
    cue(att,'team',{partner:setup.side,tgt:tgt.side,x:tgt.pos.x,z:tgt.pos.z});
    return 1.55;
  }
  if(!(flags.linkUntil>w.time))flags.setup={team:att.team,side:att.side,until:w.time+.8};
  return 1;
}
