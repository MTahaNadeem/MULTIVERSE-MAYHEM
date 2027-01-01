import { card } from '../game/career.js';
// A star of WebRTC data channels. Only the host runs physics. Signaling sees
// a derived peer ID, while the invite itself travels inside the data channel.
export const invite = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), n => 'abcdefghijkmnpqrstuvwxyz23456789'[n & 31]).join('');
export async function directRoom(name, hosting, options = {}, {signal,progress} = {}) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(name)));
  const target = 'valley32-' + Array.from(hash.slice(0,16), n=>n.toString(16).padStart(2,'0')).join('');
  const id = hosting ? target : 'p-' + invite();
  if(signal?.aborted)throw Error("Cancelled");
  const peer = new Peer(id, options);
  const users = new Map(), links = new Map(), listeners = new Set();
  const me = {peer:id, isMe:true, sameTab:true, presence:{}};
  users.set(id,me);
  let closed=false, joined=false, timer, heartbeat, retry, deadline=0, ticket, dialing=false;
  const seats=new Map();
  const grace=30000;
  let attempts=0, pending, recoveryTimer;
  const cancel=()=>fail('Cancelled');
  function fail(msg){
    if(closed)return;
    if(!joined)rejectJoin(Error(msg));
    else room.onClose?.(msg);
    room.leave();
  }
  let rejectJoin;
  function release(key){
    clearTimeout(seats.get(key)?.expiry);
    seats.delete(key);users.delete(key);notify();
  }
  const notify=()=>listeners.forEach(fn=>fn());
  const send=(c,data)=>{
    if(closed||!c.open)return;
    // A busy link gets just the latest state as soon as it drains. Never let
    // queued frames delay control traffic or leak into the next bout.
    if('mms' in data){
      clearTimeout(c.flushState);
      if(data.mms && (c.dataChannel?.bufferedAmount>24000 || c.bufferSize>2)){
        c.flushState=setTimeout(()=>{
          if(links.get(c.peer)===c && me.presence.mms===data.mms)send(c,data);
        },16);
        return;
      }
    }
    try { c.send(data); } catch { c.close(); }
  };
  // Only the host admits participants and attributes signaling messages.
  // No voice packets are stored in presence, snapshots or playtest reports.
  const members=new Map();
  function roster(){
    const list=[...members.values()];
    links.forEach(c=>send(c,{voiceList:list}));
    room.voice?.sync(list);
  }
  function member(key,entry){
    if(entry && /^[a-z0-9]{12}$/.test(entry.generation)){
      members.set(key,{id:key,generation:entry.generation,name:String(entry.name||'Player').slice(0,22)});
    }else members.delete(key);
    roster();
  }
  function route(from,to,signal){
    if(!members.has(from)||!members.has(to)||from===to)return;
    if(to===id)room.voice?.receive(from,signal);
    else if(links.has(to))send(links.get(to),{voiceFrom:from,signal});
  }
  const room={
    voiceId:id, iceConfig:options.config||peer.options?.config,
    voiceJoin(entry){
      if(hosting)member(id,entry);
      else if(links.has(target))send(links.get(target),{voiceJoin:entry});
    },
    voiceSend(to,signal){
      if(hosting)route(id,to,signal);
      else if(links.has(target))send(links.get(target),{voiceTo:to,signal});
    },
    offlineCount(){return hosting?seats.size-links.size:0},
    releaseOffline(){
      for(const key of seats.keys())if(!links.has(key))release(key);
    },
    peers:()=>Array.from(users.values()),
    onPeers(fn){listeners.add(fn);queueMicrotask(()=>{if(listeners.has(fn))fn()});return ()=>listeners.delete(fn)},
    async presence(patch){
      if(closed)return;
      Object.assign(me.presence,patch);
      links.forEach(c=>send(c,patch));
    },
    async leave(){if(closed)return;closed=true;room.voice?.destroy();clearTimeout(timer);clearInterval(heartbeat);clearTimeout(retry);
      signal?.removeEventListener("abort",cancel);clearTimeout(recoveryTimer);pending?.retire();
      seats.forEach(s=>clearTimeout(s.expiry));seats.clear();listeners.clear();links.clear();peer.destroy()}
  };
  return new Promise((resolve,reject)=>{
    rejectJoin=reject;
    signal?.addEventListener('abort',cancel,{once:true});
    function ready(){
      joined=true;clearTimeout(timer);signal?.removeEventListener('abort',cancel);
      heartbeat=setInterval(()=>{
        for(const c of links.values()){
          // A single long rendering task can delay both timers and incoming
          // messages. Probe again before closing a potentially healthy link.
          if(performance.now()-c.lastSeen>9000){
            if(c.probedAt===c.lastSeen){c.retire();continue}
            c.probedAt=c.lastSeen;
          }
          send(c,{ping:performance.now()});
        }
      },2000);
      resolve(room);
    }
    function retryGuest(){
      if(closed||hosting||retry||links.size)return;
      if(!joined){
        if(attempts>=3)return fail('Could not reach the host after 3 attempts. Check the code and network, then try again.');
        progress?.('Retrying connection · Attempt '+(attempts+1)+' of 3');
        retry=setTimeout(()=>{retry=null;dial()},600*Math.max(1,attempts));
        return;
      }
      if(!deadline){
        deadline=performance.now()+grace;
        recoveryTimer=setTimeout(()=>fail('Reconnection expired. Rejoin from the lobby.'),grace);
        room.onStatus?.('Connection lost. Reconnecting for up to 30 seconds…');
      }
      if(performance.now()>=deadline)return fail('Could not reconnect. Rejoin from the lobby.');
      retry=setTimeout(()=>{retry=null;dial()},500);
    }
    function dial(){
      if(closed||dialing||links.size)return;
      if(peer.disconnected)return retryGuest();
      dialing=true;attempts++;
      try{wire(peer.connect(target,{serialization:'json',reliable:true}))}
      catch{dialing=false;retryGuest()}
    }
    timer=setTimeout(()=>fail('No connection. Check the code, firewall or try a different network.'),30000);
    peer.on('error',e=>{
      if(closed)return;
      if(!hosting && !peer.destroyed && ['peer-unavailable','webrtc','network','socket-error'].includes(e.type)){
        if(pending)pending.retire();
        else retryGuest();
      }
      else if(!joined || peer.destroyed)fail('Room service unavailable. Check your connection and retry.');
    });
    peer.on('disconnected',()=>{if(!closed&&!peer.destroyed)setTimeout(()=>{if(!closed&&peer.disconnected&&!peer.destroyed)peer.reconnect()},1400)});
    const wire=c=>{
      let accepted=false, retired=false;
      c.retire=()=>{drop();c.close()};
      // PeerJS can keep the data channel open while ICE has lost its route.
      // Give short disruptions a chance to heal, then use the existing ticket
      // handshake. Only the guest dials, even when both ends notice the loss.
      const pc=c.peerConnection;
      let iceTimer;
      function checkRoute(){
        if(!accepted || retired || closed)return;
        const state=pc?.iceConnectionState;
        if(state==='failed' || state==='closed')return c.retire();
        if(state==='disconnected'){
          iceTimer ??= setTimeout(()=>{
            iceTimer=null;
            if(!retired && !closed && pc.iceConnectionState==='disconnected')c.retire();
          },1200);
        }else{
          clearTimeout(iceTimer);
          iceTimer=null;
        }
      }
      pc?.addEventListener('iceconnectionstatechange',checkRoute);
      if(!hosting)pending=c;
      const expires=setTimeout(()=>{if(!accepted)c.retire()},hosting?15000:joined?6000:8000);
      c.on('open',()=>{if(!hosting&&!closed&&!retired)send(c,{invite:name,ticket})});
      c.on('data',packet=>{
        if(!packet||typeof packet!=='object'||closed||retired)return;
        c.lastSeen=performance.now();
        if(!accepted){
          if(hosting){
            if(packet.invite!==name||!/^p-[a-z0-9]{12}$/.test(c.peer)){c.close();return}
            const seat=seats.get(c.peer);
            if(seat && seat.ticket!==packet.ticket){c.close();return}
            if(!seat && (seats.size>=4||me.presence.mmh?.st==='play')){
              send(c,{error:seats.size>=4?'Room full. Five players maximum.':'Match in progress. Join in the next lobby.'});
              setTimeout(()=>c.close(),400);return;
            }
            if(seat){
              clearTimeout(seat.expiry);
              const user=users.get(c.peer);user.reconnects=(user.reconnects||0)+1;
              const old=links.get(c.peer);
              links.delete(c.peer);old?.retire();
              if(members.delete(c.peer))roster();
              room.onStatus?.('Player reconnected.');
            }else seats.set(c.peer,{ticket:invite()+invite()});
          }else if(!packet.welcome){fail(packet.error||'Could not enter the room.');return}
          clearTimeout(expires);accepted=true;links.set(c.peer,c);
          queueMicrotask(checkRoute);
          if(!hosting||!users.has(c.peer))users.set(c.peer,{peer:c.peer,presence:{}});
          users.get(c.peer).offline=false;
          if(hosting){
            send(c,{welcome:true,ticket:seats.get(c.peer).ticket,mmh:me.presence.mmh});
            if(me.presence.mms?.n===me.presence.mmh?.n && me.presence.mms)send(c,{mms:me.presence.mms});
            return;
          }
          pending=null;dialing=false;ticket=packet.ticket;clearTimeout(recoveryTimer);
          if(!joined)ready();
          else {
            deadline=0;
            send(c,{mmp:me.presence.mmp});
            room.voice?.rejoin();
            room.onStatus?.('Reconnected to the host.');
          }
        }
        if(links.get(c.peer)!==c)return;
        if(Number.isFinite(packet.ping)){send(c,{pong:packet.ping});return}
        if(Number.isFinite(packet.pong)){
          c.rtt=Math.max(0,Math.round(performance.now()-packet.pong));
          room.rtt=Math.max(...Array.from(links.values(),link=>link.rtt||0));
          room.onPing?.(room.rtt);
          return;
        }
        const other=users.get(c.peer)?.presence;
        if(!other)return;
        if(hosting){
          if('voiceJoin' in packet){member(c.peer,packet.voiceJoin);return}
          if(packet.voiceTo){route(c.peer,packet.voiceTo,packet.signal);return}
          if(packet.metrics)room.onMetrics?.(c.peer,packet.metrics);
          if(packet.mmp){other.mmp={card:card(packet.mmp.card),name:String(packet.mmp.name||'').slice(0,22),pick:String(packet.mmp.pick||'').slice(0,32)};notify()}
          if('mmi' in packet){other.mmi=packet.mmi;users.get(c.peer).inputAt=performance.now()}
        }else{
          if(packet.voiceList)room.voice?.sync(packet.voiceList);
          if(packet.voiceFrom)room.voice?.receive(packet.voiceFrom,packet.signal);
          if(packet.mmh){other.mmh=packet.mmh;notify()}
          if('mms' in packet)other.mms=packet.mms;
        }
      });
      function drop(){
        clearTimeout(expires);clearTimeout(c.flushState);clearTimeout(iceTimer);
        pc?.removeEventListener('iceconnectionstatechange',checkRoute);
        if(retired||closed)return;
        retired=true;
        if(!hosting){
          pending=null;dialing=false;
          if(!joined)return retryGuest();
          links.delete(target);room.voice?.disconnect();
          users.get(target).presence.mms=null;
          return retryGuest();
        }
        if(links.get(c.peer)!==c)return;
        links.delete(c.peer);
        if(members.delete(c.peer))roster();
        const user=users.get(c.peer);
        user.presence.mmi=null;
        // A connection can drop between the results and the next bout.
        // Keep the same identity and assignment until the ticket expires.
        user.offline=true;
        notify();
        room.onStatus?.('Player disconnected. Holding their seat for 30 seconds.');
        seats.get(c.peer).expiry=setTimeout(()=>release(c.peer),grace);
      }
      c.on('close',drop);c.on('error',drop);
    };
    peer.on('call',call=>call.close());
    peer.on('connection',c=>hosting?wire(c):c.close());
    peer.on('open',()=>{if(closed||joined)return;if(hosting)ready();else if(!retry)dial()});
  });
}
