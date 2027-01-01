import assert from 'node:assert/strict';
import {detectHighlights,reelClips} from '../src/sim/highlights.js';
const events=[
  {t:.2,type:'perfectDodge'},{t:5,type:'parry'},
  {t:11,type:'hit',finish:'test'},{t:17,type:'beamClash'},
  {t:23,type:'ko'},{t:23,type:'roundEnd',final:true}
];
const clips=reelClips(detectHighlights(events),24);
assert.deepEqual(clips.map(c=>c.label),['Perfect dodge','Parry','Combo finisher','Beam clash','Final knockout']);
assert.equal(clips[0].t0,0);
assert.equal(clips.at(-1).t1,24);
const many=Array.from({length:20},(_,i)=>({peak:i*6,score:i}));
assert.deepEqual(reelClips(many,115).map(c=>c.score),[12,13,14,15,16,17,18,19]);
assert.equal(many[0].score,0);
assert.deepEqual(reelClips([],10),[]);
console.log('Highlight priority, labels, clip bounds, order and limit passed');
