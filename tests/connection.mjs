import {EventEmitter} from 'node:events';
import assert from 'node:assert/strict';
import {directRoom} from '../src/net/direct.js';

let dials, outcome, peer;
globalThis.Peer=class extends EventEmitter {
  constructor(){
    super();
    peer=this;
    dials=0;
    setImmediate(()=>this.emit('open'));
  }
  destroy(){this.destroyed=true}
  connect(target){
    dials++;
    const c=Object.assign(new EventEmitter(),{
      peer:target,open:true,close(){this.open=false;this.emit('close')},
      send(data){
        if(data.invite)outcome(c);
      }
    });
    setImmediate(()=>c.emit('open'));
    return c;
  }
};
const connect=(options={})=>directRoom('mm-test',false,{},options);
outcome=c=>c.close();
await assert.rejects(connect(),/3 attempts/);
assert.equal(dials,3);
assert(peer.destroyed);
outcome=c=>c.emit('data',{error:'Room full.'});
await assert.rejects(connect(),/Room full/);
assert.equal(dials,1);
const ctrl=new AbortController();
outcome=()=>ctrl.abort();
await assert.rejects(connect({signal:ctrl.signal}),/Cancelled/);
assert(peer.destroyed);
const retries=[];
outcome=c=>{
  if(dials===1)peer.emit('error',{type:'peer-unavailable'});
  else c.emit('data',{welcome:true,ticket:'test',mmh:{st:'lobby'}});
};
const room=await connect({progress:msg=>retries.push(msg)});
assert.equal(dials,2);
assert.equal(retries.length,1);
assert.equal(room.peers().length,2);
await room.leave();
assert(peer.destroyed);
console.log('Retry limit, full lobby, cancellation and retry after unavailable host passed');

// A stalled data channel must eventually send the most recent state even
// if the game pauses and never submits a replacement.
let link;
outcome=c=>{
  link=c;
  c.emit('data',{welcome:true,ticket:'test'});
};
const busy=await connect();
const sent=[];
link.send=packet=>sent.push(packet);
link.dataChannel={bufferedAmount:45000};
await busy.presence({mms:{q:1}});
await busy.presence({mms:{q:2}});
assert.equal(sent.length,0);
link.dataChannel.bufferedAmount=0;
await new Promise(resolve=>setTimeout(resolve,70));
assert.deepEqual(sent,[{mms:{q:2}}]);
link.dataChannel.bufferedAmount=45000;
await busy.presence({mms:{q:3}});
await busy.presence({mms:null});
link.dataChannel.bufferedAmount=0;
await new Promise(resolve=>setTimeout(resolve,70));
assert.deepEqual(sent,[{mms:{q:2}},{mms:null}]);
await busy.leave();
console.log('Congestion recovery and discarding obsolete frames passed');
