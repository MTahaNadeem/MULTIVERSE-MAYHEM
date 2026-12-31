import {h} from '../ui/dom.js';
import {invite} from './direct.js';

// The lower ID offers. Each mic session has its own generation so that late
// candidates and answers cannot cross a leave/rejoin boundary.
export function voiceChat(room,name) {
  const self=room.voiceId, calls=new Map(), muted=new Set();
  let members=new Map(), stream, generation, pending=false, closed=false, online=true;
  let openMic=false, held=false, silent=false, error='', request=0;
  const events=new AbortController();
  const listen=(target,type,fn)=>target.addEventListener(type,fn,{signal:events.signal});
  const button=(text,onclick)=>h('button',{type:'button',onclick},text);
  const summary=h('summary'), message=h('div',{role:'status'}), rows=h('div');
  const join=button('Join voice',()=>stream||pending?stop():start());
  const mode=button('',()=>{openMic=!openMic;held=false;gate()});
  const mic=button('',()=>{silent=!silent;held=false;gate()});
  const talk=button('Hold V or press and hold here');
  const retry=button('Play incoming audio',()=>{
    for(const link of calls.values())if(link.audio.srcObject)play(link);
  });
  const controls=h('div',{class:'voice-controls'},mic,mode,talk,retry,rows);
  const panel=h('details',{class:'room-voice'},summary,h('div',{class:'voice-body'},message,controls,join));
  document.body.append(panel);
  const track=()=>stream?.getAudioTracks()[0];
  function gate(){
    const live=!!stream && online && !silent && (held||openMic) && !document.hidden;
    if(track())track().enabled=live;
    summary.textContent=!stream?'Voice chat':live?'Voice · Mic live':silent?'Voice · Muted':'Voice · Hold V';
    panel.classList.toggle('live',live);
    mic.textContent=silent?'Unmute mic':'Mute mic';
    mode.textContent=openMic?'Use push-to-talk':'Use open mic';
    talk.hidden=openMic||silent;
  }
  function draw(){
    gate();
    join.textContent=pending?'Cancel':stream?'Leave voice':'Join voice';
    controls.hidden=!stream;
    message.textContent=error||(!online?'Reconnecting…':pending?'Waiting for microphone permission…':
      !stream?'Join with your microphone. Push-to-talk starts muted.':
      calls.size?'Mute controls affect only you.':'Waiting for friends to join voice.');
    retry.hidden=![...calls.values()].some(l=>l.blocked);
    rows.replaceChildren();
    for(const [id,user] of members){
      const link=calls.get(id);
      const toggle=button(muted.has(id)?'Unmute':'Mute',()=>{
        if(muted.has(id))muted.delete(id);else muted.add(id);
        const current=calls.get(id);
        if(current)current.audio.muted=muted.has(id);
        draw();
      });
      toggle.setAttribute('aria-label',toggle.textContent+' '+user.name);
      const state=link?.pc.connectionState;
      rows.append(h('div',{class:'voice-row'},h('span',{},user.name,h('small',{},
        state==='connected'?'Connected':link?.failed?'Retrying…':'Connecting…')),toggle));
    }
  }
  async function start(){
    if(pending||!online||closed)return;
    const token=++request;
    pending=true;error='';draw();
    try{
      if(!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection)throw Error();
      const s=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1},video:false});
      if(closed||request!==token){s.getTracks().forEach(t=>t.stop());return}
      stream=s;pending=false;
      track().enabled=false;
      track().onended=()=>stop('Microphone disconnected. Join again to retry.');
      rejoin();
    }catch(e){
      if(request===token)stop(e.name==='NotAllowedError'?'Microphone blocked. Allow access in browser settings and retry.':'Microphone unavailable. Check your input device and browser permissions.');
    }
  }
  function drop(id){
    const l=calls.get(id);
    if(!l)return;
    calls.delete(id);
    clearTimeout(l.timeout);
    l.pc.close();l.audio.pause();l.audio.srcObject=null;
  }
  function disconnect(){
    online=false;held=openMic=false;
    for(const id of calls.keys())drop(id);
    members.clear();draw();
  }
  function rejoin(){
    online=true;draw();
    if(stream){generation=invite();room.voiceJoin({name,generation})}
  }
  function stop(reason=''){
    request++;pending=false;error=reason;
    if(stream){
      for(const t of stream.getTracks()){t.onended=null;t.stop()}
      stream=null;
      if(!closed)room.voiceJoin(null);
    }
    for(const id of calls.keys())drop(id);
    members.clear();held=openMic=silent=false;draw();
  }
  function sync(list){
    if(!online||!stream||!Array.isArray(list)||list.length>5||
       !list.some(u=>u?.id===self&&u.generation===generation))return;
    members=new Map(list.filter(u=>u&&u.id!==self).map(u=>[u.id,u]));
    for(const [id,l] of calls)if(l.remote!==members.get(id)?.generation)drop(id);
    for(const id of members.keys())if(self<id&&!calls.has(id))connect(id,invite());
    draw();
  }
  async function play(l){
    try{await l.audio.play();l.blocked=false}catch{l.blocked=true}
    if(!closed)draw();
  }
  function connect(id,key){
    drop(id);
    const remote=members.get(id).generation;
    const pc=new RTCPeerConnection(room.iceConfig);
    const l={pc,key,remote,audio:new Audio(),queue:[],chain:Promise.resolve()};
    calls.set(id,l);
    const current=()=>calls.get(id)===l;
    l.audio.muted=muted.has(id);
    l.send=payload=>{if(current())room.voiceSend(id,{key,from:generation,to:remote,...payload})};
    l.fail=()=>{
      if(!current()||l.failed)return;
      l.failed=true;clearTimeout(l.timeout);draw();
      if(self<id)l.timeout=setTimeout(()=>{if(current())connect(id,invite())},2500);
      else l.send({retry:true});
    };
    l.timeout=setTimeout(l.fail,16000);
    pc.onconnectionstatechange=()=>{
      if(!current())return;
      if(pc.connectionState==='connected'){clearTimeout(l.timeout);l.failed=false}
      if(pc.connectionState==='failed')l.fail();
      if(pc.connectionState==='disconnected'){clearTimeout(l.timeout);l.timeout=setTimeout(l.fail,5000)}
      draw();
    };
    pc.ontrack=e=>{
      if(!current()||e.track.kind!=='audio')return;
      l.audio.srcObject=new MediaStream([e.track]);play(l);
    };
    pc.onicecandidate=e=>{if(e.candidate)l.send({ice:e.candidate.toJSON()})};
    pc.addTrack(track(),stream);
    if(self<id)l.chain=pc.createOffer().then(async offer=>{
      if(!current())return;
      await pc.setLocalDescription(offer);l.send({description:offer});
    }).catch(l.fail);
    return l;
  }
  function receive(id,msg){
    if(!stream||!members.has(id)||!msg||msg.from!==members.get(id).generation||msg.to!==generation||
       !/^[a-z0-9]{12}$/.test(msg.key))return;
    let l=calls.get(id);
    if(msg.description?.type==='offer'&&id<self)l=connect(id,msg.key);
    if(!l||l.key!==msg.key)return;
    if(msg.retry&&self<id)return l.fail();
    const {pc}=l;
    l.chain=l.chain.then(async()=>{
      if(calls.get(id)!==l)return;
      if(msg.ice){
        if(pc.remoteDescription)await pc.addIceCandidate(msg.ice);
        else if(l.queue.length<64)l.queue.push(msg.ice);
      }else if(msg.description?.type===(self<id?'answer':'offer')){
        await pc.setRemoteDescription(msg.description);
        if(self>id){
          const answer=await pc.createAnswer();
          await pc.setLocalDescription(answer);l.send({description:answer});
        }
        for(const c of l.queue.splice(0))await pc.addIceCandidate(c);
      }
    }).catch(l.fail);
  }
  function release(){held=false;gate()}
  listen(window,'keydown',e=>{
    if(e.code!=='KeyV'||!stream||e.repeat||e.ctrlKey||e.metaKey||e.altKey||
      e.target?.isContentEditable||/INPUT|SELECT|TEXTAREA/.test(e.target?.tagName))return;
    held=true;gate();
  });
  listen(window,'keyup',e=>{if(e.code==='KeyV')release()});
  listen(talk,'pointerdown',e=>{talk.setPointerCapture(e.pointerId);held=true;gate()});
  for(const key of ['pointerup','pointercancel','lostpointercapture'])listen(talk,key,release);
  listen(window,'blur',release);
  listen(document,'visibilitychange',()=>{if(document.hidden)openMic=false;release()});
  function destroy(){closed=true;events.abort();stop();panel.remove()}
  listen(window,'pagehide',()=>stop());
  draw();
  return {sync,receive,rejoin,disconnect,destroy};
}
