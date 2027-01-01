import assert from 'node:assert/strict';
import {FIGHTERS} from '../src/data/fighters.js';
import {HumanController} from '../src/game/human.js';
import {BTN} from '../src/input/input.js';
import {Match} from '../src/sim/match.js';
import {applyHit} from '../src/sim/combat.js';
import {packSnap,unpackSnap} from '../src/net/codec.js';
import {Cinema} from '../src/game/cinema.js';
const {LIGHT:L,HEAVY:H,DODGE:D,BLOCK:B,GRAB:G}=BTN;
function setup(def=FIGHTERS[0]){
  const m=new Match([{def,team:0},{def,team:1},{def,team:0}],{arena:'grass',seed:28,introTime:0});
  m.controllers.fill(null);
  const tick=()=>m.step(1/60);
  while(m.phase!=='fight')tick();
  const [a,b,c]=m.fighters,w=m.world;
  a.reset({x:0,z:-.65},0);b.reset({x:0,z:.65},Math.PI);c.reset({x:8,z:0},0);
  const ctrl=new HumanController(a,w,()=>({}));
  function input(pressed,mx=0){
    ctrl.source=()=>({pressed,held:pressed,mx,mz:0});ctrl.update(1/60);
  }
  const run=n=>{for(let i=0;i<n;i++)tick()};
  const count=k=>m.eventLog.filter(e=>e.type==='technique'&&e.kind===k).length;
  const snap=()=>unpackSnap(packSnap(m.snapshot()));
  return {a,b,c,w,m,tick,run,input,count,snap};
}
for(const def of FIGHTERS){
  const {a,input,run,count,m}=setup(def);
  a.pos.y=1;input(L);input(H);run(35);
  assert.equal(count('dive'),1,def.id);
  assert.deepEqual(m.eventLog.filter(e=>e.type==='hit').map(e=>e.move),['airKick','jumpSlam'],def.id);
}
{
  const {a,b,input,run,count}=setup();
  a.pos.y=1;b.pos.z=9;input(L);input(H);run(60);assert.equal(count('dive'),0);
}
{
  const {a,b,w,count,run,snap}=setup();
  b.pos.z=w.R;b.vel.z=12;b.stunFor(.4);w.resolveFighter(b);
  assert(snap().f[1].wall);
  a.pos.z=b.pos.z-1.4;a.startAttack('jab');run(10);
  assert.equal(count('wall'),1);assert(!snap().f[1].wall);assert(b.vel.y>0);
}
for(const dx of [0,1]){
  const {b,input,run,count}=setup();
  input(G,dx);run(10);
  assert.equal(count(dx?'throw':'slam'),1);assert.equal(b.vel.x>9,!!dx);
}
{
  const {a,b,input,tick,count}=setup();
  a.energy=39;a.stunFor(1);a.comboHits=2;input(B|D);assert.equal(a.state,'hitstun');
  a.energy=40;input(B|D);assert.equal(a.energy,0);assert.equal(a.comboHits,0);
  assert(b.vel.z>0);tick();assert.equal(count('breaker'),1);
}
for(const kind of ['projectile','melee']){
  const {a,b,input,tick,count}=setup();
  input(B);const hit=applyHit(a.world,b,a,{kind,dmg:50,kb:4});
  assert.equal(hit.result,'parried');assert.equal(b.state,'hitstun');
  assert.equal(a.hp,a.maxHp);assert.equal(a.energy,58);tick();assert.equal(count('perfect'),1);
}
{
  const {a,b,w,tick,run,input,count,snap}=setup(FIGHTERS.find(f=>f.id==='goku'));
  for(const f of [a,b]){
    f.energy=100;f.pos.z=f===a?-4:4;
    f.startCast(f.abilities.findIndex(ability=>ability.mech==='beam'));
  }
  for(let i=0;i<120&&!w.beams[0]?.clash;i++)tick();
  assert.equal(snap().struggles.length,1);
  const clash=w.beams[0].clash,power=clash.pa;
  input(L);input(L);assert.equal(clash.pa,power+6);
  run(11);input(L);assert.equal(clash.pa,power+12);
  run(150);assert.equal(count('pulse'),2);assert(!snap().struggles);
}
for(const move of [D,H]){
  const {a,input,count,tick}=setup();
  a.stunFor(.8,'down');input(move);assert.equal(a.state,'down');
  a.stateTime=.2;input(move);tick();assert.equal(count(move===D?'roll':'wake'),1);
  assert.equal(a.state,move===D?'dodge':'attack');
}
{
  const {a,b,m,tick,count,snap}=setup();
  for(const f of [a,b]){f.ult=100;assert(f.startCast('ult'))}
  tick();assert.equal(count('ultimate'),1);assert.equal(a.ult,35);assert.equal(b.ult,35);
  const s=new Cinema().capture(snap(),m.eventLog.slice(-6));assert.equal(s.cine.label,'Ultimate clash');
}
{
  const {a,run,count,snap}=setup();
  const power=a.powerMult();a.hp=a.maxHp*.15;run(1);assert.equal(count('desperate'),0);
  a.hp--;run(1);assert(a.powerMult()>power);assert(snap().f[0].desperate);
  run(370);assert.equal(count('desperate'),1);assert.equal(a.powerMult(),power);
  a.reset({x:0,z:0},0,.1);run(1);assert.equal(count('desperate'),2);
}
for(const delay of [0,60]){
  const {a,c,run,count}=setup();
  c.reset({x:0,z:2},Math.PI);a.startAttack('jab');run(delay);c.startAttack('heavy');run(40);
  assert.equal(count('team'),delay?0:1);
}
console.log('Ten advanced mechanics, 18 aerial chains, cooldowns and snapshot checks passed');
{
  const {a,b,c,w,tick,count}=setup();
  const strike=(f,heavy)=>applyHit(w,f,b,{kind:'melee',heavy,dmg:10,kb:1,stun:.1});
  strike(a,false);strike(c,true);strike(a,false);strike(c,true);tick();
  assert.equal(count('team'),1,'cooldown suppresses repeat strikes');
  b.reset({x:0,z:.65},Math.PI);
  strike(a,false);strike(a,true);tick();
  assert.equal(count('team'),1,'solo heavy cannot create team strike');
  b.reset({x:0,z:.65},Math.PI);b.startBlock(2);b.blockTime=.2;
  assert.equal(strike(a,false).result,'blocked');
  assert(!b.flags.setup,'guarded opener cannot create assist');
}
{
  const {a,b,tick,count}=setup();
  a.pos.z=-7;b.pos.z=7;
  for(const f of [a,b]){f.ult=100;f.startCast('ult')}
  tick();assert.equal(count('ultimate'),0);
}
{
  const {a,b,run,snap,count}=setup(FIGHTERS.find(d=>d.id==='thor'));
  for(const f of [a,b]){f.ult=100;f.startCast('ult')}
  for(let i=0;i<100&&!snap().struggles;i++)run(1);
  assert.equal(count('ultimate'),0);assert(snap().struggles);
}
console.log('Team cooldown, guarded setup, ultimate range and double ultimate beams passed');
