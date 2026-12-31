import assert from 'node:assert/strict';
import {FIGHTERS} from '../src/data/fighters.js';
import {finishers} from '../src/sim/finishers.js';
import {HumanController} from '../src/game/human.js';
import {BTN} from '../src/input/input.js';
import {Match} from '../src/sim/match.js';
import {packSnap,unpackSnap} from '../src/net/codec.js';
const {LIGHT:L,HEAVY:H,GRAB:G,DODGE:D}=BTN;
const dt=1/60;
function setup(def){
  const m=new Match(def,FIGHTERS[0],{seed:27,introTime:0});
  m.controllers.fill(null);
  while(m.phase!=='fight')m.step(dt);
  const [a,b]=m.fighters;
  Object.assign(a.pos,{x:0,z:-.7});Object.assign(b.pos,{x:0,z:.7});
  a.facing=0;b.facing=Math.PI;
  let press=0;
  m.setController(0,new HumanController(a,m.world,()=>({mx:0,mz:0,pressed:press,held:press})));
  const step=(bits=0)=>{press=bits;m.step(dt)};
  return {m,a,b,step};
}
assert.equal(FIGHTERS.length,18);
assert.equal(new Set(FIGHTERS.map(d=>finishers[d.id].name)).size,18);
for(const def of FIGHTERS){
  for(const [second,third,end] of [[L,L,'kick'],[L,H,'heavy'],[L,G,'sweep'],[H,L,'airKick']]){
    const {m,a,step}=setup(def);
    step(L);step(second);
    for(let i=0;i<30&&a.action?.id==='jab';i++)step();
    step(third);
    for(let i=0;i<70&&!m.world.events.some(e=>e.finish);i++)step();
    const hits=m.world.events.filter(e=>e.type==='hit');
    assert.deepEqual(hits.map(e=>e.move),['jab',second===L?'cross':'uppercut',end],def.id+' '+end);
    assert.equal(hits[2].finish,def.id);
    const snap=unpackSnap(packSnap(m.snapshot()));
    assert(snap.f[0].fin);assert.equal(snap.f[1].rx[0],'hard');
    assert.equal(snap.f[1].combo,3);
  }
  const {step,m,a}=setup(def);
  step(L);for(let i=0;i<7;i++)step();
  step(D);for(let i=0;i<5;i++)step();
  assert.equal(a.state,'dodge');assert(unpackSnap(packSnap(m.snapshot())).f[0].cancel);
}
for(const mode of ['parry','guard','miss','low stamina']){
  const {a,b,m,step}=setup(FIGHTERS[0]);
  if(mode==='miss')b.pos.z=8;
  if(mode==='guard'||mode==='parry'){b.startBlock(2);if(mode==='guard')for(let i=0;i<14;i++)step()}
  step(L);for(let i=0;i<10;i++)step();
  if(mode==='low stamina')a.stamina=8;
  step(D);
  assert.notEqual(a.state,'dodge',mode);
  if(b.reaction)assert.equal(b.reaction.kind,mode==='low stamina'?'light':mode);
  assert(!m.world.events.some(e=>e.finish));
}
console.log('18 fighters × 4 finishing routes, hit cancels, parry, guard, misses and stamina passed');
// A third swing can catch a bystander, but the first target owns the chain.
function impact(prior,guard=false){
  const {m,a,b,step}=setup(FIGHTERS[1]);
  if(guard){b.startBlock(2);for(let i=0;i<13;i++)step()}
  assert(a._beginAttack('kick',[],{contacts:new Map([[prior,2]])}));
  for(let i=0;i<14;i++)step();
  return m.world.events.find(e=>e.type===(guard?'block':'hit'));
}
const third=impact('f1'), stray=impact('f2');
assert.equal(stray.finish,undefined);
assert.equal(third.finish,FIGHTERS[1].id);
assert(Math.abs(third.dmg/stray.dmg-1.12)<.0001);
assert.equal(impact('f1',true).dmg,impact('f2',true).dmg);
console.log('Same-target bonus verified. No bonus for a different target or block.');
