import fs from 'node:fs';
import {sanitizeFighter} from '../src/data/custom.js';
import assert from 'node:assert/strict';
import { FIGHTERS } from '../src/data/fighters.js';
import { Match } from '../src/sim/match.js';
let casts=0;
for (const source of FIGHTERS) {
  const row=JSON.parse(fs.readFileSync(new URL('../assets/characters/'+source.id+'/character.json',import.meta.url)));
  assert.deepEqual(row.fighter,source);
  const def=sanitizeFighter(row.fighter);
  assert.equal(def.transform?.bonus,source.transform.bonus);
  for (const key of [0,1,2,3,'ult','transform']) {
    const m=new Match(def,FIGHTERS[0],{seed:23,introTime:0});
    m.controllers.fill(null);
    for(let i=0;i<220;i++)m.step(1/60);
    const [f,t]=m.fighters;
    f.energy=f.ult=100;
    const events=[], emit=m.world.emit.bind(m.world);
    m.world.emit=(name,data)=>{events.push([name,data]);return emit(name,data)};
    assert(f.startCast(key),def.id+' '+key+' '+f.state);
    assert.equal(m.snapshot().f[0].skill,key);
    for(let i=0;i<240;i++)m.step(1/60);
    assert(events.some(([name,d])=>name==='abilityFire'&&d.key===key),def.id+' '+key);
    if(key==='transform')assert(f.transformed&&!f.abilityReady(key));
    if(def.id==='deadpool'&&key===1)assert.equal(events.filter(([e])=>e==='projectileSpawn').length,2);
    for(const player of [f,t])assert([player.hp,player.pos.x,player.pos.y,player.pos.z].every(Number.isFinite));
    casts++;
  }
}
console.log(casts,'casts passed');
const hammer=new Match(FIGHTERS.find(d=>d.id==='thor'),FIGHTERS[0],{seed:23,introTime:0,arena:'grass'});
hammer.controllers.fill(null);
for(let i=0;i<220;i++)hammer.step(1/60);
assert(hammer.fighters[0].startCast(1));
let recalled=false;
for(let i=0;i<150;i++){
  hammer.step(1/60);
  recalled ||= hammer.world.projectiles.some(p=>p.recalled);
}
assert(recalled,'hammer failed to return');
assert(!hammer.world.projectiles.some(p=>p.returning));
console.log('Hammer returned and cleared');
