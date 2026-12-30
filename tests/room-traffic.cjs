// Run with the same local HTTP server and dependencies as five-player.cjs.
// Five real WebRTC endpoints, isolated from the software renderer.
const {chromium}=require('playwright'),{PeerServer}=require('peer');
const Turn=require('node-turn'),assert=require('node:assert/strict');
(async()=>{
  new Turn({listeningIps:['127.0.0.1'],relayIps:['127.0.0.1'],authMech:'long-term',credentials:{local:'test'}}).start();
  PeerServer({port:9345,path:'/games'});
  const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--allow-loopback-in-peer-connection']});
  try{
    const page=await b.newPage();
    await page.goto('http://127.0.0.1:8951/tests/net.html');
    const result=await page.evaluate(async()=>{
      const {directRoom,invite}=await import('../src/net/direct.js');
      const options={host:'127.0.0.1',port:9345,path:'/games',secure:false,config:{
        iceServers:[{urls:'turn:127.0.0.1:3478',username:'local',credential:'test'}],iceTransportPolicy:'relay'}};
      const peers=[];
      window.Peer=class extends window.Peer {
        constructor(...args){super(...args);peers.push(this)}
      };
      const code=invite(),host=await directRoom(code,true,options);
      const guests=await Promise.all(Array.from({length:4},()=>directRoom(code,false,options)));
      const rejected=await directRoom(code,false,options).then(()=>false,e=>e.message.includes('Room full'));
      const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
      // Count actual deliveries separately from sampled states. Each guest keeps
      // the newest snapshot, so two arriving between polls appear as one.
      const delivered=guests.map(()=>[]),sent=guests.map(()=>[]);
      // A congested link deliberately coalesces obsolete snapshots. Record
      // exactly which sequence numbers the host actually put on each link.
      peers.slice(1,5).forEach((peer,i)=>{
        const outgoing=peers[0].connections[peer.id].find(c=>c.open);
        const send=outgoing.send.bind(outgoing);
        outgoing.send=packet=>{
          if(packet.mms)sent[i].push(packet.mms.q);
          return send(packet);
        };
      });
      // Observe the incoming PeerJS messages on these local test connections.
      peers.slice(1,5).forEach((peer,i)=>{
        const link=Object.values(peer.connections).flat().find(c=>c.open);
        link.on('data',packet=>{if(packet.mms)delivered[i].push(packet.mms.q)});
      });
      const payload='x'.repeat(3600),received=[0,0,0,0],last=[0,0,0,0];
      for(let q=1;q<=300;q++){
        await host.presence({mms:{q,payload}});
        guests.forEach((g,i)=>{
          g.presence({mmi:{match:1,q,mx:Math.sin(q+i),mz:Math.cos(q+i)}});
          const seq=g.peers().find(p=>!p.isMe).presence.mms?.q;
          if(seq>last[i]){last[i]=seq;received[i]++}
        });
        await wait(33);
      }
      await wait(500);
      const inputs=host.peers().filter(p=>!p.isMe).map(p=>p.presence.mmi?.q);
      const snapshots=guests.map(g=>g.peers().find(p=>!p.isMe).presence.mms?.q);
      await Promise.all([...guests,host].map(r=>r.leave()));
      return {rejected,inputs,snapshots,sent,delivered,sampled:received};
    });
    console.log({...result,sent:result.sent.map(a=>a.length),delivered:result.delivered.map(a=>a.length)});
    assert(result.rejected);
    for(const list of [result.inputs,result.snapshots])assert.deepEqual(list,[300,300,300,300]);
    assert.deepEqual(result.delivered,result.sent);
    for(const ids of result.delivered){
      assert(ids.length>=270,'More than 10% of states coalesced');
      assert(ids.every((n,i)=>n>(ids[i-1]||0)),'Stale state');
    }
  }finally{await b.close()}
})().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});
