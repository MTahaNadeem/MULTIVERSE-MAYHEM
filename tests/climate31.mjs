import assert from 'node:assert/strict';
import {Match} from '../src/sim/match.js';
import {ARENAS} from '../src/data/arenas.js';
import {FIGHTERS} from '../src/data/fighters.js';
import {forecastCode,conditions,LIGHTS,WEATHER,climates} from '../src/data/climate.js';
import {packSnap,unpackSnap} from '../src/net/codec.js';

const maps=ARENAS.filter(a=>a.ready).map(a=>a.id);
assert.deepEqual(maps.slice().sort(),Object.keys(climates).sort());
let count=0;
for(const arena of maps)for(const mood of LIGHTS)for(const weather of WEATHER){
  const options={arena,mood,weather,seed:65432, introTime:0};
  const match=new Match(FIGHTERS[0],FIGHTERS[1],options);
  const code=forecastCode(options);
  const snapshot=match.snapshot();
  assert.equal(snapshot.wx,code);
  assert.equal(conditions(code,0).from,mood);
  const phases=new Set(),intensity=new Set();
  for(const time of [0,1/60,6.75,12,16,32,48,64,80,160,7.12,1/60]){
    const guest=unpackSnap(packSnap({...snapshot,t:time}));
    const sky=conditions(guest.wx,guest.t);
    assert.deepEqual(sky,conditions(snapshot.wx,time));
    phases.add(sky.from);intensity.add(sky.strength);
    assert(sky.strength>=0&&sky.strength<=1&&sky.night>=0&&sky.night<=1);
  }
  assert.equal(phases.size,weather==='Fixed'?1:5);
  if(weather==='Dynamic')assert(intensity.has(1)&&intensity.has(0));
  else assert.deepEqual([...intensity],[weather==='Storm'?1:0]);
  count++;
}
assert.equal(conditions(forecastCode({mood:'day'}),48).night,1);
console.log(count,'arena, starting light and weather combinations passed, including network rounding and rewinds');
