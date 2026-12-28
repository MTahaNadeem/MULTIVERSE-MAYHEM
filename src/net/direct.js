// A star of WebRTC data channels. Only the host runs physics. Signaling sees
// a derived peer ID, while the invite itself travels inside the data channel.
export const invite = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), n => 'abcdefghijkmnpqrstuvwxyz23456789'[n & 31]).join('');
export async function directRoom(name, hosting, options = {}) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(name)));
  const target = 'valley10-' + Array.from(hash.slice(0,16), n=>n.toString(16).padStart(2,'0')).join('');
  const id = hosting ? target : 'p-' + invite();
  const peer = new Peer(id, options);
  const users = new Map(), links = new Map(), listeners = new Set();
  const me = {peer:id, isMe:true, sameTab:true, presence:{}};
  users.set(id,me);
  let closed=false, joined=false, timer;
  const notify=()=>listeners.forEach(fn=>fn());
  const send=(c,data)=>{
    if(!c.open) return;
    if(data.mms && (c.dataChannel?.bufferedAmount>90000 || c.bufferSize>2)) return;
    c.send(data);
  };
  const room={
    peers:()=>Array.from(users.values()),
    onPeers(fn){listeners.add(fn);queueMicrotask(()=>{if(listeners.has(fn))fn()});return ()=>listeners.delete(fn)},
    async presence(patch){
      if(closed)return;
      Object.assign(me.presence,patch);
      links.forEach(c=>send(c,patch));
    },
    async leave(){if(closed)return;closed=true;clearTimeout(timer);listeners.clear();links.clear();peer.destroy()}
  };
  return new Promise((resolve,reject)=>{
    function fail(msg){
      if(closed)return;
      if(!joined)reject(Error(msg));
      else room.onClose?.(msg);
      room.leave();
    }
    function ready(){joined=true;clearTimeout(timer);resolve(room)}
    timer=setTimeout(()=>fail('No connection. Check the code, firewall or try a different network.'),22000);
    peer.on('error',e=>{
      if(e.type==='peer-unavailable')fail('Room not found. Check the invite and whether the host is online.');
      else if(!joined || peer.destroyed)fail('Room service unavailable. Check your connection and retry.');
    });
    peer.on('disconnected',()=>{if(!closed&&!peer.destroyed)setTimeout(()=>{if(!closed&&peer.disconnected&&!peer.destroyed)peer.reconnect()},1400)});
    const wire=c=>{
      let accepted=false;
      const expires=setTimeout(()=>{if(!accepted)c.close()},15000);
      c.on('open',()=>{if(!hosting)send(c,{invite:name})});
      c.on('data',packet=>{
        if(!packet||typeof packet!=='object'||closed)return;
        if(!accepted){
          if(hosting){
            if(packet.invite!==name||!/^p-[a-z0-9]{12}$/.test(c.peer)||links.has(c.peer)){c.close();return}
            if(links.size>=4||me.presence.mmh?.st==='play'){
              send(c,{error:links.size>=4?'Room full. Five players maximum.':'Match in progress. Join in the next lobby.'});
              setTimeout(()=>c.close(),400);return;
            }
          }else if(!packet.welcome){fail(packet.error||'Could not enter the room.');return}
          clearTimeout(expires);accepted=true;links.set(c.peer,c);users.set(c.peer,{peer:c.peer,presence:{}});
          if(hosting){send(c,{welcome:true,mmh:me.presence.mmh});return}
          ready();
        }
        const other=users.get(c.peer)?.presence;
        if(!other)return;
        if(hosting){
          if(packet.mmp){other.mmp={name:String(packet.mmp.name||'').slice(0,22),pick:String(packet.mmp.pick||'').slice(0,32)};notify()}
          if('mmi' in packet){other.mmi=packet.mmi;users.get(c.peer).inputAt=performance.now()}
        }else{
          if(packet.mmh){other.mmh=packet.mmh;notify()}
          if('mms' in packet)other.mms=packet.mms;
        }
      });
      function drop(){clearTimeout(expires);if(closed)return;if(!hosting){fail('Connection to the host closed.');return}
        if(links.get(c.peer)===c){links.delete(c.peer);users.delete(c.peer);notify()}}
      c.on('close',drop);c.on('error',drop);
    };
    peer.on('connection',c=>hosting?wire(c):c.close());
    peer.on('open',()=>{if(joined)return;if(hosting)ready();else wire(peer.connect(target,{serialization:'json',reliable:true}))});
  });
}
