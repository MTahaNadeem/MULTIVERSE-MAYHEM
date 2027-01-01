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
      const {playtest}=await import('../src/net/playtest.js');
      const {directRoom,invite}=await import('../src/net/direct.js');
      const options={host:'127.0.0.1',port:9345,path:'/games',secure:false,config:{
        iceServers:[{urls:'turn:127.0.0.1:3478',username:'local',credential:'test'}],iceTransportPolicy:'relay'}};
      const peers=[];
      window.Peer=class extends window.Peer {
        constructor(...args){super(...args);peers.push(this)}
      };
      const code=invite(),host=await directRoom(code,true,options);
      const guests=await Promise.all(Array.from({length:4},()=>directRoom(code,false,options)));
      const report=playtest(host,true),clients=guests.map(g=>playtest(g,false));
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
      // Exercise the first six frames of each 70-frame cue. Clients reconstruct the same script from their own assets.
      const {DialogueDirector}=await import('../src/game/dialogue.js');
      const {VOICE_LINES}=await import('../src/data/voice-lines.js');
      const ids=Object.keys(VOICE_LINES);
      const cats=['intro','reply','taunt','lowHp','transform','ultimate','victory'];
      const info={ids,teams:ids.map((_,i)=>i%2),seed:42};
      const director=new DialogueDirector(info);
      const repeats=6;
      const seen=guests.map(()=>new Set());
      // Observe the incoming PeerJS messages on these local test connections.
      peers.slice(1,5).forEach((peer,i)=>{
        const link=Object.values(peer.connections).flat().find(c=>c.open);
        link.on('data',frame=>{
          if(frame.mms){
            const packet=frame.mms,seq=packet.q;
            delivered[i].push(seq);
            const client=new DialogueDirector(info);
            client.receive(packet.vo);
            const cue=client.active(3*Math.floor((seq-1)/repeats))[0];
            const n=Math.floor((seq-1)/repeats)%126;
            if(cue?.text.en!==VOICE_LINES[ids[Math.floor(n/7)]][n%7])return;
            seen[i].add(n);
          }
        });
      });
      const payload='x'.repeat(3600),received=[0,0,0,0],last=[0,0,0,0];
      for(let q=1;q<=126*repeats;q++){
        report.frame(1/30);
        clients.forEach((client,i)=>client.frame(1/(30+i)));
        const index=Math.floor((q-1)/repeats)%126,side=Math.floor(index/7),slot=index%7;
        const t=3*Math.floor((q-1)/repeats);
        if((q-1)%repeats===0)director.say(side,cats[slot],t,{force:true});
        await host.presence({mms:{q,payload,vo:director.encode(t+((q-1)%repeats)/30)}});
        guests.forEach((g,i)=>{
          g.presence({mmi:{match:1,q,mx:Math.sin(q+i),mz:Math.cos(q+i)}});
          const packet=g.peers().find(p=>!p.isMe).presence.mms;
          const seq=packet?.q;
          if(seq>last[i]){last[i]=seq;received[i]++}
        });
        await wait(33);
      }
      await wait(500);
      const inputs=host.peers().filter(p=>!p.isMe).map(p=>p.presence.mmi?.q);
      const snapshots=guests.map(g=>g.peers().find(p=>!p.isMe).presence.mms?.q);
      // Exercise the same report panel and export action the host sees.
      const panel=report.panel();document.body.append(panel);panel.open=true;
      await wait(150);
      const rows=report.rows();
      if(panel.querySelectorAll('tbody tr').length!==5)throw Error('Report rows missing');
      await Promise.all([...guests,host].map(r=>r.leave()));
      return {cueCounts:seen.map(s=>s.size),rows,rejected,inputs,snapshots,sent,delivered,sampled:received};
    });
    console.log({...result,sent:result.sent.map(a=>a.length),delivered:result.delivered.map(a=>a.length)});
    if(process.env.SHOT){
      await page.addStyleTag({url:'/vendor/fonts/offline.css'});
      await page.addStyleTag({url:'/styles.css'});
      await page.evaluate(async()=>{
        document.body.style.background='#14221e';
        const main=document.createElement('main');
        main.className='screen';
        document.body.append(main);
        const title=document.createElement('h2');
        title.textContent='Hosting · Local test';
        main.append(title,document.querySelector('details'));
        await document.fonts.ready;
      });
      await page.waitForTimeout(800);
      await page.screenshot({path:process.env.SHOT});
    }
    const download=page.waitForEvent('download');
    await page.getByText('Export report').click();
    const file=await (await download).path();
    const report=JSON.parse(require('node:fs').readFileSync(file,'utf8'));
    assert.equal(report.version,"3.2.1");
    assert.deepEqual(report.players,result.rows);
    assert.equal(report.players.length,5);
    assert(report.players.every(p=>p.samples>=8 && p.pingMs!==null));
    assert.deepEqual(report.players.map(p=>p.fps).sort(),[30,30,31,32,33]);
    assert(result.rejected);
    assert.deepEqual(result.cueCounts,[126,126,126,126]);
    for(const list of [result.inputs,result.snapshots])assert.deepEqual(list,[756,756,756,756]);
    assert.deepEqual(result.delivered,result.sent);
    for(const ids of result.delivered){
      assert(ids.length>=681,'More than 10% of states coalesced');
      assert(ids.every((n,i)=>n>(ids[i-1]||0)),'Stale state');
    }
  }finally{await b.close()}
})().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});
