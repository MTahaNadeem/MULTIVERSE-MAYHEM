import assert from 'node:assert/strict';
import {Match} from '../src/sim/match.js';
import {meleeCheck} from '../src/sim/combat.js';
import {MOVES} from '../src/sim/moves.js';
import {FIGHTERS} from '../src/data/fighters.js';
import {ARENAS} from '../src/data/arenas.js';
for(const map of ARENAS.filter(a=>a.ready)){
 const m=new Match(FIGHTERS[0],FIGHTERS[1],{arena:map.id,introTime:0,seed:50});
 const w=m.world,[a,b]=w.fighters;
 b.pos.x=0;b.pos.z=0;
 const initial=w.snapshot();
 for(const [i,c] of w.covers.entries()){
   a.pos.x=c.x;a.pos.z=c.z-c.d/2-.7;a.pos.y=0;a.facing=0;
   const end={x:c.x,z:c.z+2,y:0};
   assert.equal(w.coverBetween(a.pos,end),c);
   const swing={id:'heavy',m:MOVES.heavy,hits:new Set()};
   meleeCheck(w,a,swing);
   assert(c.hp<c.maxHp);
   const hp=c.hp;meleeCheck(w,a,swing);assert.equal(c.hp,hp);
   w.areaBlast(a,c.x,c.z,2,{dmg:600,tags:['physical'],kb:2});
   assert.equal(w.snapshot().cv[i],null);
   assert.equal(w.coverBetween(a.pos,end),null);
   assert.equal(w.snapshot().broken[i],0);
 }
 assert.equal(w.events.filter(e=>e.type==='coverDestroyed').length,w.covers.length);
 assert.equal(initial.scars.length,0);
 w.emit('explosion',{x:0,z:0,radius:4});
 assert.equal(w.snapshot().scars.at(-1)[4],1);
 w.emit('wallSlam',{x:4,z:5});
 assert.equal(w.snapshot().scars.at(-1)[4],0);
 for(let j=0;j<40;j++)w.impact(j%10,Math.floor(j/10),1,true);
 assert.equal(w.snapshot().scars.length,24);
 w.resetRound();
 assert.deepEqual(w.snapshot().cv,initial.cv);
 assert.deepEqual(w.snapshot().scars,[]);
 assert(w.snapshot().broken.every(t=>t===null));
 console.log(map.id,w.covers.length,'objects passed');
}
