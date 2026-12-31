// Run against the same localhost server as room-traffic.cjs. Fake devices only.
const {chromium}=require('playwright'),{PeerServer}=require('peer');
const Turn=require('node-turn'),assert=require('node:assert/strict');
(async()=>{
  new Turn({listeningPort:3487,listeningIps:['127.0.0.1'],relayIps:['127.0.0.1'],authMech:'long-term',credentials:{local:'test'}}).start();
  PeerServer({port:9348,path:'/games'});
  const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--allow-loopback-in-peer-connection','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling']});
  try{
    const pages=[],errors=[];
    const code=await (async()=>{
      const p=await b.newPage();
      await p.goto('http://127.0.0.1:8951/tests/net.html');
      const code=await p.evaluate(async()=> (await import('../src/net/direct.js')).invite());
      await p.close();return code;
    })();
    for(let i=0;i<5;i++){
      const p=await b.newPage();pages.push(p);
      p.on('pageerror',e=>{console.error(e);errors.push(e.message)});
      await p.goto('http://127.0.0.1:8951/tests/net.html');
      await p.evaluate(async({code,i})=>{
        const {directRoom}=await import('../src/net/direct.js'),{voiceChat}=await import('../src/net/voice.js');
        window.Peer=class extends window.Peer {constructor(...args){super(...args);window.peer=this}};
        window.room=await directRoom(code,!i,{host:'127.0.0.1',port:9348,path:'/games',secure:false,config:{
          iceServers:[{urls:'turn:127.0.0.1:3487',username:'local',credential:'test'}],iceTransportPolicy:'relay'}});
        window.audio=[];
        window.Audio=class extends Audio{constructor(){super();audio.push(this)}};
        const devices=navigator.mediaDevices,get=devices.getUserMedia.bind(devices);
        devices.getUserMedia=async opt=>{
          if(window.deny)throw new DOMException('blocked','NotAllowedError');
          const s=await get(opt);window.mic=s.getAudioTracks()[0];return s;
        };
        window.pcs=[];
        window.RTCPeerConnection=class extends RTCPeerConnection{constructor(...args){super(...args);pcs.push(this)}};
        room.voice=voiceChat(room,'Player '+i);
        window.energy=async()=>{
          let total=0;
          for(const pc of pcs)if(pc.connectionState==='connected'){
            (await pc.getStats()).forEach(s=>{if(s.type==='inbound-rtp')total+=s.totalAudioEnergy||0});
          }
          return total;
        };
      },{code,i});
      await p.locator('summary').click();
      assert(await p.evaluate(()=>!window.mic));
    }
    const [host,one,two,three,four]=pages;
    const click=(p,name)=>p.getByRole('button',{name,exact:true}).click();
    await host.evaluate(()=>window.deny=true);
    await click(host,'Join voice');await host.getByText(/Microphone blocked/).waitFor();
    await host.evaluate(()=>window.deny=false);
    const ready=async(p,n=4)=>p.waitForFunction(n=>document.querySelectorAll('.voice-row').length===n &&
      [...document.querySelectorAll('small')].every(e=>e.textContent==='Connected') &&
      audio.filter(a=>a.srcObject&&!a.paused).length===n,n,{timeout:40000});
    await Promise.all(pages.map(p=>click(p,'Join voice')));
    await Promise.all(pages.map(p=>ready(p)));
    console.log('Five clients, ten calls connected');
    for(const p of pages)assert(await p.evaluate(()=>mic.enabled===false));
    await host.keyboard.down('v');
    assert(await host.evaluate(()=>mic.enabled));
    await Promise.all(pages.slice(1).map(p=>p.waitForFunction(async()=>await energy()>.00001)));
    await host.keyboard.up('v');assert(await host.evaluate(()=>!mic.enabled));
    await host.waitForTimeout(900);
    const quiet=await one.evaluate(()=>energy());
    await host.waitForTimeout(1100);
    assert((await one.evaluate(()=>energy()))-quiet<.00001);
    await click(one,'Mute Player 0');
    assert.equal(await one.evaluate(()=>audio.filter(a=>a.muted).length),1);
    assert.equal(await two.evaluate(()=>audio.filter(a=>a.muted).length),0);
    await click(one,'Unmute Player 0');
    await click(host,'Use open mic');assert(await host.evaluate(()=>mic.enabled));
    await click(host,'Mute mic');assert(await host.evaluate(()=>!mic.enabled));
    await click(host,'Use push-to-talk');await click(host,'Unmute mic');
    await host.keyboard.down('v');await host.evaluate(()=>window.dispatchEvent(new Event('blur')));
    assert(await host.evaluate(()=>!mic.enabled));await host.keyboard.up('v');
    console.log('Audio energy, PTT silence, blur, open mic and individual mute passed');
    await click(four,'Leave voice');assert(await four.evaluate(()=>mic.readyState==='ended'));
    await ready(host,3);await click(four,'Join voice');
    await Promise.all(pages.map(p=>ready(p)));
    await three.evaluate(()=>Object.values(peer.connections).flat().find(c=>c.open).close());
    await ready(host,3);
    await Promise.all(pages.map(p=>ready(p)));
    await click(host,'Leave voice');
    await Promise.all(pages.slice(1).map(p=>ready(p,3)));
    const before=await two.evaluate(()=>energy());
    await one.keyboard.down('v');
    await two.waitForFunction(async n=>await energy()>n+.00001,before);
    await one.keyboard.up('v');
    await one.locator('.voice-controls button').nth(2).hover();
    await one.mouse.down();assert(await one.evaluate(()=>mic.enabled));
    await one.mouse.up();assert(await one.evaluate(()=>!mic.enabled));
    console.log('Guest-to-guest audio with host opted out and pointer hold passed');
    await Promise.all(pages.map(p=>p.evaluate(()=>room.leave())));
    for(const p of pages)assert(await p.evaluate(()=>mic.readyState==='ended'&&!document.querySelector('summary')&&pcs.every(pc=>pc.connectionState==='closed')));
    assert.deepEqual(errors,[]);
    console.log('Voice rejoin, game channel reconnect and cleanup passed');
  }finally{await b.close()}
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
