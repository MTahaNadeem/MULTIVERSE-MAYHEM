import assert from 'node:assert/strict';
import {PRIVATE,series} from '../src/net/modes.js';
import {FIGHTERS} from '../src/data/fighters.js';
import {Match} from '../src/sim/match.js';
import {applyHit} from '../src/sim/combat.js';
const deck=FIGHTERS.map(d=>d.id);
function create(format){
 return series({format,slots:PRIVATE[format].teams().map((team,i)=>({team,id:deck[i],who:'p'+i})),seconds:30,health:.5,damage:2,bestOf:1},deck.slice(6));
}
function match(rule,bout=create(rule).next()){
 const {slots,label,bestOf,roundTime,startHP}=bout;
 return new Match(slots.map(s=>({...s,def:FIGHTERS.find(d=>d.id===s.id)})),{banner:label,rule,roundTime,startHP,bestOf,seed:19,introTime:0});
}
let total=0;
for(const key of Object.keys(PRIVATE)){
 const game=create(key);let count=0,winners;
 do{
  const bout=game.next(),m=match(key,bout);
  assert.equal(m.settings.rule,key);
  if(key==='custom'){assert.equal(m.roundLeft,30);assert.equal(m.fighters[0].maxHp,500)}
  if(key==='random'){assert.equal(new Set(bout.slots.map(s=>s.id)).size,5);assert.equal(bout.slots[0].id,deck[6])}
  for(let i=0;i<30000&&!m.done;i++)m.step(1/60);
  assert(m.done,key);assert(m.fighters.every(f=>Number.isFinite(f.hp)&&Number.isFinite(f.pos.x)));
  winners=game.finish(m.winner,m.fighters.map(f=>f.hp/f.maxHp));
  total++;assert(++count<=5);
 }while(!winners);
 assert(winners.length);console.log(key,count,'completed');
}
const hill=match('hill');hill.controllers.fill(null);
for(let i=0;i<190;i++)hill.step(1/60);
hill.fighters[0].pos.x=hill.fighters[0].pos.z=0;
hill.fighters[1].pos.x=hill.fighters[1].pos.z=2;
hill.objective(1);assert.equal(hill.hold[0],0);
hill.fighters[1].pos.x=9;hill.objective(15);assert.equal(hill.wins[0],1);
const last=match('last');last.phaseT=80;last.objective(1);assert(last.fighters[0].hp<last.fighters[0].maxHp);
const hit=match('onehit');hit.controllers.fill(null);
for(let i=0;i<200;i++)hit.step(1/60);
applyHit(hit.world,hit.fighters[0],hit.fighters[1],{kind:'melee',dmg:1,kb:0,stun:0,tags:['physical']});
assert.equal(hit.fighters[1].hp,0);
const raid=match('raid'),boss=raid.fighters.at(-1);
for(const ratio of [.69,.34]){boss.hp=boss.maxHp*ratio;raid.objective(.1)}
assert.equal(raid.stageNo,3);assert.equal(raid.world.zones.length,2);
const pairs=create('pairs'),seen=new Set();
for(let i=0;i<5;i++){
 const line=pairs.next().slots;
 for(const team of [0,1])seen.add(line.filter(s=>s.team===team).map(s=>s.index).sort().join());
 pairs.finish(0,[]);
}
assert.equal(seen.size,10);
console.log(total,'full bouts and targeted rules passed');
const relay=create('tag');
assert.deepEqual(relay.next().slots.map(s=>s.index),[0,2]);
assert.equal(relay.finish(1,[0,.42]),null);
const tag=relay.next();
assert.deepEqual(tag.slots.map(s=>s.index),[1,2]);
assert.deepEqual(tag.startHP,[1,.42]);
assert.deepEqual(relay.finish(1,[0,.1]).map(s=>s.index),[2,3,4]);
const survival=create('waves');
assert.equal(survival.next().slots.length,6);
assert.equal(survival.finish(0,[0,.2,.6,.9,1,0]),null);
const waveTwo=survival.next();
assert.deepEqual(waveTwo.startHP,[.25,.45,.85,1,1,1,1]);
assert.equal(survival.finish(1,[0,0,0,0,0,.6,.9]).length,2);
const cup=create('cup');
for(const [a,b,w] of [[0,1,1],[2,3,0],[4,1,1],[2,1,1]]){
 const bout=cup.next();assert.deepEqual(bout.slots.map(s=>s.index),[a,b]);
 const won=cup.finish(w,[]);
 if(a===2&&b===1)assert.equal(won[0].index,1);else assert.equal(won,null);
}
console.log('Tag substitutions, survival recovery, wave defeat and tournament bracket passed');
