// A round-local clock in the authoritative simulation. Only the active
// station changes. Renderers can reconstruct every phase from a snapshot.
export function advanceArena(w,dt){
  const rule=w.arena.station;
  if(!rule||w.phase!=='fight')return;
  const {kind,sites,radius,period}=rule;
  const age=w.stationTime+=dt;
  const tick=Math.floor(age/period), index=tick%sites.length;
  const t=age-tick*period, [x,z]=sites[index];
  const before=w.station;
  const phase=t<period-2.4?'rest':t<period-.8?'warn':'active';
  // The court stays open for the entire cycle, until somebody claims it.
  const state=w.station={index,phase:kind==='sun'?'ready':phase,progress:0,owner:-1};
  const event=(type,extra={})=>w.emit(type,{x,z,kind,radius,...extra});
  if(kind!=='sun'){
    if(phase==='warn'&&before?.phase!=='warn')event('stationWarn');
    state.progress=phase==='warn'?(t-period+2.4)/1.6:phase==='active'?(t-period+.8)/.8:0;
    if(phase!=='active'||before?.phase==='active')return;
  }
  const inside=w.fighters.filter(f=>f.hp>0&&f.state!=='ko'&&f.pos.y<.35&&
    Math.hypot(f.pos.x-x,f.pos.z-z)<=radius);
  if(kind==='sun'){
    const last=before?.index===index?before:null;
    if(last?.phase==='spent'){w.station=last;return}
    const eligible=inside.filter(f=>f.canAct()||f.state==='block');
    if(!eligible.length)return;
    if(eligible.some(f=>f.team!==eligible[0].team)){state.phase='contested';return}
    const owner=eligible.find(f=>f.side===last?.owner)||eligible[0];
    state.owner=owner.side;
    state.progress=Math.min(1,(last?.owner===owner.side?last.progress:0)+dt/1.25);
    if(state.progress<1)return;
    owner.energy=Math.min(100,owner.energy+30);
    owner.stamina=Math.min(100,owner.stamina+25);
    state.phase='spent';
    event('stationBurst',{side:owner.side});
    return;
  }
  event('stationBurst');
  for(const f of inside){
    if(f.iframes>0||f.state==='down'||f.state==='frozen')continue;
    if(kind==='vent'){
      f.vel.y=12;
      f.airJumps=0;
    }else{
      if(f.buffs.burning)f.endBuff('burning');
      f.buffs.wet={t:4};
      const dx=f.pos.x-x,dz=f.pos.z-z,d=Math.hypot(dx,dz);
      f.vel.x=d>.01?dx/d*13:0;
      f.vel.z=d>.01?dz/d*13:(z>0?-13:13);
      f.vel.y=4;
    }
  }
}
