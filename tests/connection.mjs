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

// An open PeerJS channel may be backed by a disconnected ICE transport.
// A transient interruption must not cost a seat or interrupt mic chat.
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const original=Peer.prototype.connect;
Peer.prototype.connect=function(target){
  const c=original.call(this,target);
  c.peerConnection=Object.assign(new EventTarget(),{iceConnectionState:'connected'});
  return c;
};
let current;
outcome=c=>{
  current=c;
  c.emit('data',{welcome:true,ticket:'seat'});
};
const session=await connect();
const change=state=>{
  current.peerConnection.iceConnectionState=state;
  current.peerConnection.dispatchEvent(new Event('iceconnectionstatechange'));
};
let stopped=0,resumed=0;
session.voice={disconnect(){stopped++},rejoin(){resumed++},destroy(){}};
change('disconnected');
await sleep(100);
change('connected');
await sleep(1250);
assert.equal(dials,1);
assert.equal(stopped,0);
change('disconnected');
await sleep(1900);
assert.equal(dials,2);
assert.equal(resumed,1);
change('failed');
await sleep(650);
assert.equal(dials,3);
assert.equal(stopped,2);
assert.equal(resumed,2);
change('disconnected');
await session.leave();
await sleep(1350);
assert.equal(dials,3);
console.log('Transient route loss, persistent disconnection, immediate failure, voice rejoin and leave passed');
