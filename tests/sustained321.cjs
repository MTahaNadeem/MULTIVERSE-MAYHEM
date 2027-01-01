// Run alongside the repository HTTP server on port 8951. Exercise the real
// relay, including replacement channels, without rendering or GPU dependencies.
const {chromium}=require('playwright');
const {PeerServer}=require('peer');
const Turn=require('node-turn');
const assert=require('node:assert/strict');

(async()=>{
  new Turn({listeningPort:3491,listeningIps:['127.0.0.1'],relayIps:['127.0.0.1'],
    authMech:'long-term',credentials:{local:'test'}}).start();
  PeerServer({port:9351,path:'/games'});
  const browser=await chromium.launch({executablePath:process.env.CHROME,
    args:['--no-sandbox','--allow-loopback-in-peer-connection']});
  try{
    const page=await browser.newPage();
    await page.goto('http://127.0.0.1:8951/tests/net.html');
    const result=await page.evaluate(async()=>{
      const {directRoom,invite}=await import('../src/net/direct.js');
      const options={host:'127.0.0.1',port:9351,path:'/games',secure:false,config:{
        iceServers:[{urls:'turn:127.0.0.1:3491',username:'local',credential:'test'}],iceTransportPolicy:'relay'}};
      const code=invite(),host=await directRoom(code,true,options);
      const guests=await Promise.all(Array.from({length:4},()=>directRoom(code,false,options)));
      const start=performance.now(),payload='x'.repeat(3600);
      const measure=()=>({last:0,at:start,gap:0,updates:0});
      const stats=guests.map(()=>({out:measure(),back:measure()}));
      const seats=guests.map(g=>host.peers().find(p=>p.peer===g.voiceId));
      function sample(s,q){
        if(!q||s.last===q)return;
        if(q<s.last)throw Error('Stale packet');
        const now=performance.now();
        s.gap=Math.max(s.gap,Math.round(now-s.at));
        s.last=q;s.at=now;s.updates++;
      }
      const wait=ms=>new Promise(r=>setTimeout(r,ms));
      const total=2700;
      for(let q=1;q<=total;q++){
        await host.presence({mms:{n:1,q,payload}});
        guests.forEach((g,i)=>g.presence({mmi:{match:1,q,mx:i/5}}));
        await wait(33);
        guests.forEach((g,i)=>{
          sample(stats[i].out,g.peers().find(p=>!p.isMe).presence.mms?.q);
          sample(stats[i].back,seats[i].presence.mmi?.q);
        });
      }
      await wait(500);
      guests.forEach((g,i)=>{
        sample(stats[i].out,g.peers().find(p=>!p.isMe).presence.mms?.q);
        sample(stats[i].back,seats[i].presence.mmi?.q);
        if(!host.peers().includes(seats[i])||seats[i].offline)throw Error('Seat lost');
      });
      const reconnects=seats.map(p=>p.reconnects||0);
      await Promise.all([...guests,host].map(r=>r.leave()));
      return {total,reconnects,stats};
    });
    console.log(JSON.stringify(result));
    for(const s of result.stats)for(const stream of [s.out,s.back]){
      assert.equal(stream.last,result.total);
      assert(stream.gap<6000);
      assert(stream.updates>result.total*.8);
    }
  }finally{await browser.close()}
})().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});
