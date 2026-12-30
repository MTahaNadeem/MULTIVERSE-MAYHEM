import assert from 'node:assert/strict';
import { Cinema } from '../src/game/cinema.js';
import { Match } from '../src/sim/match.js';
import { FIGHTERS } from '../src/data/fighters.js';
import { packSnap, unpackSnap, bytes } from '../src/net/codec.js';

const m = new Match(FIGHTERS.slice(0,2).map((def,team)=>({def,team,control:'human'})),
  {seed:1717, bestOf:1, introTime:0});
const edit = new Cinema();
const seen = new Set();
let before, after, last = -1;
function tick(){
  const n = m.eventLog.length;
  m.step(1/60);
  const live = m.snapshot(), snap = edit.capture(live,m.eventLog.slice(n));
  const packed = packSnap(snap), guest = unpackSnap(packed);
  assert(bytes(packed)<48000);
  assert(snap.t>last); last=snap.t;
  const c = snap.cine;
  if(!c)return;
  seen.add(c.kind);
  assert.equal(guest.cine.kind,c.kind);
  assert(Math.abs(guest.cine.age-c.age)<.006);
  if(c.kind==='replay'){
    assert.equal(live.f[1].st,'ko');
    if(c.offset<0 && guest.f[0].mv==='heavy')before=true;
    if(c.offset>=0 && guest.f[1].st==='ko')after=true;
  }
}
while(m.phase!=='fight')tick();
for(let i=0;i<75;i++)tick();
const [a,b]=m.fighters;
Object.assign(a.pos,{x:0,z:0});Object.assign(b.pos,{x:0,z:1.4});
a.facing=0;b.hp=1;
assert(a.startAttack('heavy'));
for(let i=0;i<750&&!m.done;i++)tick();
assert(m.done && before && after);
assert.equal(m.eventLog.filter(e=>e.type==='ko').length,1);
assert.equal(m.winner,0);
assert.deepEqual([...seen],['ko','replay','victory']);
const frame={...m.snapshot(),mp:'fight'};
edit.capture({...frame,mp:'countdown'},[]);
for(const [type,kind] of [['cast','ult'],['perfectDodge','evade'],['beamClash','clash'],['clash','clash']]){
  const c=edit.capture(frame,[{type,ult:true,side:0,x:0,z:0}]).cine;
  assert.equal(c.kind,kind);assert(c.rate<1);
}
assert.equal(edit.capture({...frame,mp:'roundEnd',pt:1},[{type:'roundEnd',winners:[0],method:'TIME'}]).cine.kind,'victory');
assert(!edit.capture({...frame,mp:'countdown'},[]).cine);
console.log('Heavy KO, before/after replay frames, single scoring, victory, slowdowns, reset and timeout passed');

// Run unattended five-way combat and consume only a subset of the snapshots.
// A guest must be able to render from the current packet without an event log.
const room = new Match(FIGHTERS.slice(0,5).map((def,team)=>({def,team,control:'ai'})),
  {seed:771, bestOf:3, introTime:0, roundTime:60});
const timeline = new Cinema(), counts = {};
let peak=0, cuts=0, stops=0;
for(let i=0;i<70000&&!room.done;i++){
  const n=room.eventLog.length;
  room.step(1/60);
  const events=room.eventLog.slice(n);
  const snap=timeline.capture(room.snapshot(),events);
  if(events.some(e=>e.type==='ko') && snap.mp==='fight'){
    assert(!['ko','replay','victory'].includes(snap.cine?.kind));
    stops++;
  }
  if(i%5 || !snap.cine)continue;
  const packed=packSnap(snap), guest=unpackSnap(packed);
  peak=Math.max(peak,bytes(packed));
  assert.equal(guest.f.length,5);
  assert.equal(guest.cine.kind,snap.cine.kind);
  counts[guest.cine.kind]=(counts[guest.cine.kind]||0)+1;
  if(guest.cine.kind==='replay')cuts++;
}
assert(room.done && stops>0 && cuts>0 && peak<48000);
console.log('Five-way combat',counts,'peak sampled bytes',peak,'non-final eliminations',stops);

// Opposing rays on the same tick must pair before the first damage check.
for (const def of FIGHTERS.filter(d => ['goku','superman','homelander'].includes(d.id))) {
  const duel = new Match(def,def,{seed:42,introTime:0,arena:'grass'});
  duel.controllers.fill(null);
  const director = new Cinema();
  for(let i=0;i<220;i++)duel.step(1/60);
  for(const [i,f] of duel.fighters.entries()){
    f.energy=f.ult=100;
    Object.assign(f.pos,{x:0,z:i?4:-4});
    f.facing=i?Math.PI:0;
    assert(f.startCast(f.abilities.findIndex(ab=>ab.mech==='beam')));
  }
  let shown=false;
  for(let i=0;i<300;i++){
    const n=duel.eventLog.length;
    duel.step(1/60);
    const snap=director.capture(duel.snapshot(),duel.eventLog.slice(n));
    if(snap.cine?.kind==='clash'){
      assert.equal(unpackSnap(packSnap(snap)).b.length,2);
      shown=true;
    }
  }
  assert(shown,def.id);
  assert.equal(duel.eventLog.filter(e=>e.type==='beamClashEnd').length,1);
  assert.equal(duel.world.beams.length,0);
  console.log(def.id,'simultaneous beams resolved');
}
