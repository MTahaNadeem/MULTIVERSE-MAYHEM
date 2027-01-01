import assert from 'node:assert/strict';
import {FIGHTERS} from '../src/data/fighters.js';
import {Match} from '../src/sim/match.js';
import {advanceArena} from '../src/sim/arena-actions.js';
import {packSnap,unpackSnap} from '../src/net/codec.js';

const dt=1/60;
for(const arena of ['volcano','shrine','court']){
  const m=new Match(FIGHTERS[0],FIGHTERS[1],{arena,seed:25,introTime:0});
  m.controllers.fill(null);
  const w=m.world, [a,b]=m.fighters;
  advanceArena(w,dt);
  assert.equal(w.station,null);
  while(m.phase!=='fight')m.step(dt);
  const {sites,period}=w.arena.station;
  const [x,z]=sites[0];
  Object.assign(a.pos,{x:x+1,y:0,z});
  Object.assign(b.pos,{x:x-1,y:0,z});
  const step=()=>advanceArena(w,dt);
  if(arena==='court'){
    a.energy=10;a.stamina=60;
    step();assert.equal(w.station.phase,'contested');
    b.pos.x=12;
    for(let i=0;i<60;i++)step();
    assert(w.station.progress>.79&&w.station.progress<.81);
    b.pos.x=x-1;step();assert.equal(w.station.progress,0);
    b.pos.x=12;
    for(let i=0;i<90;i++)step();
    assert.equal(w.station.phase,'spent');
    assert.deepEqual([a.energy,a.stamina],[40,85]);
  }else{
    w.stationTime=period-2.41;step();
    assert.equal(w.station.phase,'warn');
    a.buffs.burning={t:4};b.iframes=.5;
    w.stationTime=period-.81;step();
    assert.equal(w.station.phase,'active');
    assert.equal(b.vel.y,0);
    if(arena==='shrine'){
      assert.equal(a.vel.x,13);assert.equal(a.buffs.wet.t,4);assert(!a.buffs.burning);
    }else assert.equal(a.vel.y,12);
    a.vel.y=0;step();assert.equal(a.vel.y,0);
  }
  assert.equal(w.events.filter(e=>e.type==='stationBurst').length,1);
  const remote=unpackSnap(packSnap(m.snapshot()));
  for(const k of ['phase','owner','index'])assert.equal(remote.station[k],w.station[k]);
  assert(Math.abs(remote.station.progress-w.station.progress)<.006);
  w.stationTime=period;step();assert.equal(w.station.index,1);
  w.stationTime=period*sites.length;step();assert.equal(w.station.index,0);
  if(arena!=='court'){
    a.pos.y=2;w.stationTime+=period-.81;step();assert.equal(a.vel.y,0);
  }
  w.resetRound();assert.equal(w.station,null);assert.equal(w.stationTime,0);
  console.log(arena,'passed');
}
