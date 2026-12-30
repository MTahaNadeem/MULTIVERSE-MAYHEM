import { card } from '../game/career.js';
// A star of WebRTC data channels. Only the host runs physics. Signaling sees
// a derived peer ID, while the invite itself travels inside the data channel.
export const invite = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), n => 'abcdefghijkmnpqrstuvwxyz23456789'[n & 31]).join('');
export async function directRoom(name, hosting, options = {}) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(name)));
  const target = 'valley19-' + Array.from(hash.slice(0,16), n=>n.toString(16).padStart(2,'0')).join('');
  const id = hosting ? target : 'p-' + invite();
  const peer = new Peer(id, options);
  const users = new Map(), links = new Map(), listeners = new Set();
  const me = {peer:id, isMe:true, sameTab:true, presence:{}};
  users.set(id,me);
  let closed=false, joined=false, timer, heartbeat, retry, deadline=0, ticket, dialing=false;
  const seats=new Map();
  const grace=30000;
  function release(key){
    clearTimeout(seats.get(key)?.expiry);
    seats.delete(key);users.delete(key);notify();
  }
  const notify=()=>listeners.forEach(fn=>fn());
  const send=(c,data)=>{
    if(!c.open) return;
    if(data.mms && (c.dataChannel?.bufferedAmount>24000 || c.bufferSize>2)) return;
    try { c.send(data); } catch { c.close(); }
  };
  const room={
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
    async leave(){if(closed)return;closed=true;clearTimeout(timer);clearInterval(heartbeat);clearTimeout(retry);
      seats.forEach(s=>clearTimeout(s.expiry));seats.clear();listeners.clear();links.clear();peer.destroy()}
  };
  return new Promise((resolve,reject)=>{
    function fail(msg){
      if(closed)return;
      if(!joined)reject(Error(msg));
      else room.onClose?.(msg);
      room.leave();
    }
    function ready(){
      joined=true;clearTimeout(timer);
      heartbeat=setInterval(()=>{
        for(const c of links.values()){
          if(performance.now()-c.lastSeen>9000){c.retire();continue}
          send(c,{ping:performance.now()});
        }
      },2000);
      resolve(room);
    }
    function retryGuest(){
      if(closed||hosting||!joined||retry||links.size)return;
      if(!deadline){
        deadline=performance.now()+grace;
        room.onStatus?.('Connection lost. Reconnecting for up to 30 seconds…');
      }
      if(performance.now()>=deadline)return fail('Could not reconnect. Rejoin from the lobby.');
      retry=setTimeout(()=>{retry=null;dial()},1200);
    }
    function dial(){
      if(closed||dialing||links.size)return;
      if(peer.disconnected)return retryGuest();
      dialing=true;
      try{wire(peer.connect(target,{serialization:'json',reliable:true}))}
      catch{dialing=false;retryGuest()}
    }
    timer=setTimeout(()=>fail('No connection. Check the code, firewall or try a different network.'),22000);
    peer.on('error',e=>{
      if(!joined&&e.type==='peer-unavailable')fail('Room not found. Check the invite and whether the host is online.');
      else if(!joined || peer.destroyed)fail('Room service unavailable. Check your connection and retry.');
    });
    peer.on('disconnected',()=>{if(!closed&&!peer.destroyed)setTimeout(()=>{if(!closed&&peer.disconnected&&!peer.destroyed)peer.reconnect()},1400)});
    const wire=c=>{
      let accepted=false, retired=false;
      c.retire=()=>{drop();c.close()};
      const expires=setTimeout(()=>{if(!accepted)c.retire()},joined?4500:15000);
      c.on('open',()=>{if(!hosting)send(c,{invite:name,ticket})});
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
              const old=links.get(c.peer);
              links.delete(c.peer);old?.retire();
              room.onStatus?.('Player reconnected.');
            }else seats.set(c.peer,{ticket:invite()+invite()});
          }else if(!packet.welcome){fail(packet.error||'Could not enter the room.');return}
          clearTimeout(expires);accepted=true;links.set(c.peer,c);users.set(c.peer,{peer:c.peer,presence:{}});
          if(hosting){send(c,{welcome:true,ticket:seats.get(c.peer).ticket,mmh:me.presence.mmh});return}
          dialing=false;ticket=packet.ticket;
          if(!joined)ready();
          else {
            deadline=0;
            send(c,{mmp:me.presence.mmp});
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
          if(packet.mmp){other.mmp={card:card(packet.mmp.card),name:String(packet.mmp.name||'').slice(0,22),pick:String(packet.mmp.pick||'').slice(0,32)};notify()}
          if('mmi' in packet){other.mmi=packet.mmi;users.get(c.peer).inputAt=performance.now()}
        }else{
          if(packet.mmh){other.mmh=packet.mmh;notify()}
          if('mms' in packet)other.mms=packet.mms;
        }
      });
      function drop(){
        clearTimeout(expires);
        if(retired||closed)return;
        retired=true;
        if(!hosting){
          dialing=false;
          if(!joined)return fail('Connection to the host closed.');
          links.delete(target);
          users.get(target).presence.mms=null;
          return retryGuest();
        }
        if(links.get(c.peer)!==c)return;
        links.delete(c.peer);
        const user=users.get(c.peer);
        user.presence.mmi=null;
        if(me.presence.mmh?.st!=='play')return release(c.peer);
        room.onStatus?.('Player disconnected. Holding their seat for 30 seconds.');
        seats.get(c.peer).expiry=setTimeout(()=>release(c.peer),grace);
      }
      c.on('close',drop);c.on('error',drop);
    };
    peer.on('connection',c=>hosting?wire(c):c.close());
    peer.on('open',()=>{if(joined)return;if(hosting)ready();else dial()});
  });
}
