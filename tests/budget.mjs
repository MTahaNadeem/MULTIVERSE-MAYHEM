import assert from 'node:assert/strict';
import {FrameBudget,preset} from '../src/render/performance.js';
assert.equal(preset('auto',{deviceMemory:4}),'low');
assert.equal(preset('auto',{hardwareConcurrency:8}),'medium');
assert.equal(preset('ultra',{deviceMemory:2}),'ultra');
const b=new FrameBudget();
function run(dt,cap,n) {for(let i=0;i<n;i++) b.sample(dt,cap)}
run(1/30,30,400);
run(3,60,100);
assert.equal(b.scale,1);
run(.075,60,300);
assert.equal(b.scale,.55);
run(1/60,60,150);
assert.equal(b.scale,.55);
run(1/60,60,4000);
assert.equal(b.scale,1);
console.log('Budget passed preset choice, caps, stalls, overload and recovery');
