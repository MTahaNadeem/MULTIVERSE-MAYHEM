const Turn=require('node-turn');new Turn({listeningIps:['127.0.0.1'],relayIps:['127.0.0.1'],authMech:'long-term',credentials:{local:'test'}}).start();
const {PeerServer}=require('peer'),{chromium}=require('playwright'),assert=require('assert');
(async()=>{PeerServer({port:9345,path:'/games'});let b=await chromium.launch({executablePath:process.env.CHROME,args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--no-sandbox','--allow-loopback-in-peer-connection','--disable-background-timer-throttling','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding','--disable-features=WebRtcHideLocalIpsWithMdns','--enable-unsafe-swiftshader']});try{
const run=async i=>{
let p=await b.newPage({viewport:{width:800,height:500}});
const wait=p.waitForFunction.bind(p);
p.waitForFunction=(f,arg,opts)=>wait(f,arg,{polling:60,...opts});p.setDefaultTimeout(150000);p.on('pageerror',e=>console.log('error',e.message));p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))});p.on('request',r=>{if(/^http/.test(r.url()))console.log('external',r.url())})
await p.addInitScript(()=>{localStorage.setItem('mm.v1.settings',JSON.stringify({quality:'low',attract:false}));let a;Object.defineProperty(window,'__app',{configurable:true,get:()=>a,set:x=>{a=x;window.step=a.frame.bind(a);a.frame=()=>{};window.app=a}})})
await p.addInitScript(i=>localStorage.setItem('mm.career.1',JSON.stringify({
 v:1,xp:800,avatar:i,color:i,pose:i%4,gear:2,heroes:{},history:[],seen:[]
})),i);
await p.goto('file://'+require('path').resolve('Multiverse-Mayhem-3.2.1.html')+'#menu');await p.waitForFunction(()=>window.app&&!document.querySelector('#bootmsg'));
await p.evaluate(i=>{let Original=window.Peer;window.Peer=class extends Original{constructor(id){super(id,{host:'127.0.0.1',port:9345,path:'/games',secure:false,config:{iceServers:[{urls:'turn:127.0.0.1:3478',username:'local',credential:'test'}],iceTransportPolicy:'relay'}});window.testPeer=this}
  connect(...args){
    window.dials=(window.dials||0)+1;
    // Force the first guest handshake to stall without touching the host.
    if(i===1&&window.dials===1)return {on(){},close(){}};
    return super.connect(...args);
  }};app.settings.nick='Hero'+i;document.querySelectorAll('.nav')[1].click()},i);
await p.waitForSelector('.room-entry');console.log('UI ready',i);return p}
let h=await run(0),g=await run(1);
const full=!!process.env.FULL;
const extra=[];
if(full)for(let i=2;i<5;i++)extra.push(await run(i));
await h.evaluate(()=>document.querySelector('.room-entry .hot').click());await h.waitForFunction(()=>app.net?.code);let code=await h.evaluate(()=>app.net.code);console.log('host ready')
await g.locator('.join-line input').fill(code);
assert.equal(await g.locator('.join-line input').inputValue(),code.toUpperCase().match(/.{4}/g).join(' '));
await g.locator('.join-line input').press('Enter');
await g.waitForFunction(()=>app.net?.meta,null,{timeout:35000});
assert.equal(await g.evaluate(()=>window.dials),2);
console.log('Guest recovered from a stalled first handshake')
let tabs=[];
for(const p of extra){
  await p.evaluate(code=>{document.querySelector('.join-line input').value=code;document.querySelector('.join-line button').click()},code);
  await p.waitForFunction(()=>app.net?.meta || document.querySelector('.join-line button')?.disabled===false,null,{timeout:30000,polling:150});
  assert(await p.evaluate(()=>!!app.net?.meta),await p.locator('body').innerText().then(t=>t.slice(-200)));
  console.log('Guest ready',extra.indexOf(p)+2);
}
if(!full)for(let i=2;i<5;i++){let p=await b.newPage();tabs.push(p);await p.goto('http://127.0.0.1:8951/tests/net.html');await p.evaluate(async({i,code})=>{let {directRoom}=await import('../src/net/direct.js');window.room=await directRoom('mm-'+code,false,{host:'127.0.0.1',port:9345,path:'/games',secure:false,config:{iceServers:[{urls:'turn:127.0.0.1:3478',username:'local',credential:'test'}],iceTransportPolicy:'relay'}});await room.presence({mmp:{name:'P'+i,pick:['','','thor','naruto','spider-man'][i]}})},{i,code})}
for (const [i,page] of [h,g,...extra].entries()){
  page.on('console',m=>{if(m.text().startsWith('Room event'))console.log(i,m.text())});
  await page.evaluate(()=>{
    const original=app.net.room.onStatus;
    app.net.room.onStatus=msg=>{console.log('Room event',msg);original(msg)};
  });
}
await h.waitForFunction(()=>app.net.cfg.slots.every(s=>s.who!=='a'));console.log('all seated');
if(full){
  const group=[h,g,...extra];
  await Promise.all(group.map(async page=>{
    await page.locator('.room-voice summary').click();
    await page.getByRole('button',{name:'Join voice',exact:true}).click();
  }));
  await Promise.all(group.map(page=>page.waitForFunction(()=>document.querySelectorAll('.voice-row').length===4 &&
    [...document.querySelectorAll('.voice-row small')].every(x=>x.textContent==='Connected'),null,{timeout:45000})));
  await h.keyboard.down('v');
  assert.equal(await h.locator('.room-voice.live').count(),1);
  await h.keyboard.up('v');
  assert.equal(await h.locator('.room-voice.live').count(),0);
  await Promise.all(group.map(page=>page.locator('.room-voice summary').click()));
  console.log('Five standalone clients joined voice');
}
for(const page of [h,g,...extra]){
  await page.waitForFunction(()=>Number.isFinite(app.net.room.rtt),null,{timeout:12000});
  console.log('Local ping',await page.evaluate(()=>app.net.room.rtt));
}
// Recover in the lobby before a series, including the original assignment.
const seats=await h.evaluate(()=>app.net.cfg.slots.map(s=>s.who));
await g.evaluate(()=>Object.values(testPeer.connections).flat().find(c=>c.open).close());
// Polling can miss the brief offline interval. Verify a new authenticated
// connection for the original session before checking the seat assignment.
const guestId=await g.evaluate(()=>app.net.room.voiceId);
await h.waitForFunction(id=>app.net.room.peers().some(p=>p.peer===id&&p.reconnects>=1),guestId,{timeout:30000});
if(full)await g.waitForFunction(()=>document.querySelectorAll('.voice-row small').length===4 &&
  [...document.querySelectorAll('.voice-row small')].every(x=>x.textContent==='Connected'),null,{timeout:45000});
await h.waitForFunction(()=>app.net.room.offlineCount()===0&&app.net.room.peers().length===5,null,{timeout:30000});
assert.deepEqual(await h.evaluate(()=>app.net.cfg.slots.map(s=>s.who)),seats);
console.log('Lobby seat restored');
if(process.env.MODES){
const {PRIVATE}=await import('../src/net/modes.js');
for(const [format,rule] of Object.entries(PRIVATE)){
  if(process.env.FORMATS && !process.env.FORMATS.split(',').includes(format))continue;
  console.log('testing',format);
  const scene=({squads:['Ember Caldera','volcano'],hill:['Tide Shrine','shrine'],last:['Sun Court','court']})[format];
  if(full&&format==='squads'){
    await h.evaluate(()=>{
      for(const label of ['Moonlight','Storm'])
        [...document.querySelectorAll('.chip')].find(b=>b.textContent===label).click();
    });
    await Promise.all([g,...extra].map(p=>p.waitForFunction(()=>app.net.meta.cfg.mood==='night'&&app.net.meta.cfg.weather==='Storm')));
  }
  if(scene){
    await h.evaluate(label=>[...document.querySelectorAll('.chip')].find(b=>b.textContent===label).click(),scene[0]);
    await Promise.all([g,...extra].map(p=>p.waitForFunction(id=>app.net.meta.cfg.arena===id,scene[1],{timeout:15000})));
  }
  await h.evaluate(label=>[...document.querySelectorAll('.chip')].find(b=>b.textContent===label).click(),rule.label);
  const ranked=full&&['squads','last','tag','cup'].includes(format);
  if(ranked)await h.evaluate(()=>[...document.querySelectorAll('.chip')].find(b=>b.textContent==='Ranked').click());
  if(format==='custom')await h.evaluate(()=>{
    const controls=document.querySelectorAll('.custom-rules select');
    ['1.5','2','60'].forEach((v,i)=>{controls[i].value=v;controls[i].dispatchEvent(new Event('change'))});
  });
  try {
    await Promise.all([g,...extra].map(page=>page.waitForFunction(k=>app.net.meta.cfg.format===k,format,{timeout:32000})));
    await Promise.all([g,...extra].map(page=>page.waitForFunction(v=>app.net.meta.cfg.ranked===v,ranked,{timeout:15000})));
    await h.waitForFunction(()=>app.net.room.offlineCount()===0,null,{timeout:32000});
  }catch(error){
    for(const page of [h,g,...extra])console.log(await page.evaluate(()=>[app.net?.meta?.cfg.format,app.net?.room.peers().length,app.net?.room.rtt,window.dials]));
    throw error;
  }
  await h.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Start match').click());
  let count=0;
  do{
    await h.waitForFunction(()=>app.mode==='live'&&app.session?.match&&!app.session.match.done,null,{timeout:25000});
    const info=await h.evaluate(()=>{
      const s=app.session,m=s.match;
      while(m.phase!=='fight')s.simStep();
      s.push(m.snapshot(),[]); app.net.host.lastSend=0;app.net.tick();
      return [app.net.matchNo,m.fighters.length,m.settings.rule];
    });
    // The frame loop is paused. Repeat state during transitions as in a live
    // room, including after transport recovery. Stop before injecting cues.
    await h.evaluate(()=>window.syncTimer=setInterval(()=>app.net.tick(),100));
    try{
      // A reconnect can clear presence between arrival and the next frame.
      // Wait for the client to consume a snapshot before pausing broadcasts.
      await Promise.all([g,...extra].map(p=>p.waitForFunction(n=>{
        if(app.net.n!==n||!app.net.client)return false;
        app.net.tick(.02,{});
        return app.net.client.matchNo===n&&!!app.net.client.snap;
      },info[0],{timeout:32000})));
    }finally{await h.evaluate(()=>clearInterval(window.syncTimer))}
    const guest=await g.evaluate(()=>{
      app.net.tick(.02,{});
      const s=app.net.client.snap;
      return [app.net.n,s.f.length,s.objective.rule];
    });
    if(format==='custom')assert.deepEqual(await h.evaluate(()=>[app.session.match.fighters[0].maxHp,app.session.match.settings.roundTime]),[1500,60]);
    for(const p of extra){

      const other=await p.evaluate(()=>{
        app.net.tick(.02,{});
        const s=app.net.client.snap;
        app.net.client.hud.draw(app.g,app.W,app.H,s,app.view);
        return [app.net.n,s.f.length,s.objective.rule];
      });
      assert.deepEqual(other,info);
    }
    assert.deepEqual(guest,info);assert.equal(info[2],format);
    if(full&&format==='squads'){
      const readSky=()=>{
        const s=app.net.client?.snap||app.session.match.snapshot(),a=app.view.arena;
        a.syncWeather(s);
        return [s.wx,a.climate,a.sun.color.getHex(),a.scene.fog.color.getHex(),a.weather.u.typeId.value,a.weather.mesh.visible];
      };
      const sky=await h.evaluate(readSky);
      assert.equal(sky[1].from,'night');assert.equal(sky[1].strength,1);assert.equal(sky[4],3);
      for(const peer of [g,...extra])assert.deepEqual(await peer.evaluate(readSky),sky);
      console.log('Weather, light and ember positions share the same inputs on five clients');
    }
    if(scene){
      const expected=await h.evaluate(()=>{
        const s=app.session,m=s.match,w=m.world,rule=w.arena.station;
        const [x,z]=rule.sites[0],f=m.fighters[0];
        Object.assign(f.pos,{x,y:0,z});f.energy=20;f.iframes=0;
        w.stationTime=rule.period-.81;w.station=null;
        if(rule.kind==='sun'){
          w.stationTime=1.4;
          w.station={index:0,phase:'ready',owner:0,progress:.999};
        }
        const ev=s.simStep(),snap=m.snapshot();
        s.push(snap,ev);app.net.host.lastSend=0;app.net.tick();
        return [w.arena.id,snap.station.phase,snap.station.index,snap.f[0].wet,Math.round(snap.f[0].en*100)];
      });
      assert.equal(expected[0],scene[1]);
      assert.equal(expected[1],scene[1]==='court'?'spent':'active');
      assert.equal(expected[3],scene[1]==='shrine');
      if(scene[1]==='court')assert(expected[4]>=5000);
      for(const p of [g,...extra]){
        await p.waitForFunction(ph=>app.net.room.peers().some(x=>x.presence.mms?.s.station?.phase===ph),expected[1],{timeout:12000});
        assert.deepEqual(await p.evaluate(()=>{
          app.net.tick(.02,{});
          const snap=app.net.client.snap,a=app.view.arena;
          a.update(.03,snap,app.view.camera.position);
          return [a.field.id,snap.station.phase,snap.station.index,snap.f[0].wet,Math.round(snap.f[0].en*100)];
        }),expected);
      }
      console.log('arena synced',expected);
    }
    if(full&&format==='squads'){
      // Drive the actual simulation, then deliver one authoritative frame
      // per scenario with the normal host event queue and client decoder.
      for(const kind of ['dive','wall','throw','breaker','perfect','pulse','roll','ultimate','desperate','team']){
        const expected=await h.evaluate(kind=>{
          const s=app.session,m=s.match,w=m.world,[a,ally,b]=m.fighters;
          const original=m.controllers;
          m.controllers=original.map(()=>null);
          w.beams=[];w.stationTime=0;
          m.fighters.forEach((f,i)=>f.reset({x:i===0||i===2?0:6+i,z:i===0?-.65:.65},i===2?Math.PI:0));
          const events=[];
          function step(n=1){
            for(let i=0;i<n;i++){
              const es=s.simStep();events.push(...es);s.push(m.snapshot(),es);
              if(es.some(e=>e.type==='technique'&&e.kind===kind))break;
            }
          }
          function input(bits){
            const ctrl=original[0],old=ctrl.source;
            ctrl.buf=null;ctrl.source=()=>({held:bits,pressed:bits,mx:0,mz:0});
            ctrl.update(1/60);ctrl.source=old;
          }
          switch(kind){
            case 'dive':a.pos.y=1;input(1);input(2);break;
            case 'wall':w.wallSlam(b,null);a.startAttack('jab');break;
            case 'throw':a.intent.mx=1;a.startAttack('grab');break;
            case 'breaker':a.stunFor(.5);a.comboHits=2;input(24);break;
            case 'perfect':b.startAttack('jab');step(3);a.startBlock(.3);break;
            case 'pulse':
              for(const f of [a,b]){
                f.pos.z=f===a?-4:4;
                const ab={duration:2,range:15,radius:.5,damage:180,tags:['energy'],color:'#ffeedd',mech:'beam',castTime:.2,recovery:.3};
                f.setState('cast',{kind:'cast',key:0,ab,fired:true,channel:2,t2:0});
                w.spawnBeam(f,ab,f.action,false);
              }
              step();input(1);break;
            case 'roll':a.stunFor(.5,'down');a.stateTime=.2;input(8);break;
            case 'ultimate':
              for(const f of [a,b]){
                f.ult=100;f.startCast('ult');
                f.action.ab={...f.action.ab,mech:'aoe'};
              }
              break;
            case 'desperate':a.hp=a.maxHp*.12;break;
            case 'team':
              Object.assign(ally.pos,{x:0,z:2});ally.facing=Math.PI;
              a.startAttack('jab');ally.startAttack('heavy');break;
          }
          step(48);m.controllers=original;
          if(!events.some(e=>e.type==='technique'&&e.kind===kind))throw Error('Missing '+kind);
          app.net.host.lastSend=0;app.net.tick();
          const snap=s.display;
          return [app.net.host.seq,Math.round(snap.t*100),snap.f.map(f=>[f.st,Math.round(f.hp*100),Math.round(f.en*100),!!f.desperate]),snap.struggles?.length||0,snap.cine?.label||''];
        },kind);
        await Promise.all([g,...extra].map(async page=>{
          await page.waitForFunction(q=>app.net.room.peers().some(x=>x.presence.mms?.q===q),expected[0],{timeout:20000});
          assert.deepEqual(await page.evaluate(kind=>{
            const c=app.net.client,old=c.hud.onEvent.bind(c.hud);
            let received=0;
            c.hud.onEvent=(e,...args)=>{if(e.type==='technique'&&e.kind===kind)received++;old(e,...args)};
            app.net.tick(.02,{});c.hud.onEvent=old;
            if(kind==='team'){
              const fx=app.view.vfx;
              fx.impacts.update(.03,app.view.camera);
              if(!fx.impacts.mesh.visible||fx.detail>=.68)throw Error('Guest missing budgeted team impact');
            }
            if(received!==1)throw Error(kind+' received '+received);
            const snap=c.snap;
            c.hud.draw(app.g,app.W,app.H,snap,app.view);
            return [c.lastQ,Math.round(snap.t*100),snap.f.map(f=>[f.st,Math.round(f.hp*100),Math.round(f.en*100),!!f.desperate]),snap.struggles?.length||0,snap.cine?.label||''];
          },kind),expected);
        }));
        console.log('Technique synced',kind);
      }
      const voice=await h.evaluate(()=>{
        const s=app.session;
        s.dialogue.lines=[];
        s.dialogue.onEvent({type:'ultimate',side:2,t:s.match.time});
        app.net.host.lastSend=0;app.net.tick();
        return [app.net.host.seq,s.dialogue.lines];
      });
      assert.equal(voice[1][0].cat,'ultimate');
      await Promise.all([g,...extra].map(async page=>{
        await page.waitForFunction(q=>app.net.room.peers().some(x=>x.presence.mms?.q===q),voice[0],{timeout:20000});
        assert.deepEqual(await page.evaluate(()=>{
          app.net.tick(.02,{});
          return app.net.client.dialogue.lines;
        }),voice[1]);
      }));
      console.log('Five synced dialogue cues',voice[1][0].clip);
    }
    if(format==='custom'){
      for (const kind of ['ult','evade','clash','ko','replay','victory']) {
        const expected=await h.evaluate(kind=>{
          const s=app.session,m=s.match,w=m.world;
          if(kind==='ult') w.emit('cast',{side:0,ult:true,name:'Test',castTime:.5,color:'#ffffff'});
          if(kind==='evade') w.emit('perfectDodge',{side:1,by:0,x:0,z:0});
          if(kind==='clash') w.emit('beamClash',{a:0,b:1,x:0,z:0});
          if(kind==='ko'){
            m.wins[0]=m.needed-1;
            for(const f of m.fighters.slice(2)) f.setState('ko');
            const [a,b]=m.fighters;
            Object.assign(a.pos,{x:0,z:0});Object.assign(b.pos,{x:0,z:1.45});
            a.facing=0;b.hp=1;
            for(let i=0;i<60;i++){const ev=s.simStep();s.push(m.snapshot(),ev)}
            if(!a.startAttack('heavy'))throw Error('Heavy attack unavailable');
          }
          for(let i=0;i<240;i++){
            const ev=s.simStep();s.push(m.snapshot(),ev);
            if(s.display.cine?.kind===kind && (kind!=='replay'||m.phaseT>2.13))break;
          }
          const snap=s.display;
          if(kind==="replay" && snap.f[0].mv!=="heavy")throw Error("Missing finishing strike");
          app.view.director.update(.03,snap,app.view.ctx);
          app.net.host.lastSend=0;app.net.tick();
          return [app.view.director.shot?.kind,Math.round(snap.t*100),Math.round(snap.f[1].x*100),snap.f[1].st];
        },kind);
        assert.equal(expected[0],kind);
        if(process.env.SHOTS){
          await h.evaluate(()=>{
            app.view.frame(.033,1);
            app.session.drawHud(app.g,app.W,app.H);
          });
          await h.screenshot({path:process.env.SHOTS+'/'+kind+'.jpg'});
        }
        for(const p of [g,...extra]){
          await p.waitForFunction(k=>app.net.room.peers().some(x=>x.presence.mms?.s.cine?.kind===k),kind,{timeout:10000});
          assert.deepEqual(await p.evaluate(()=>{
            app.net.tick(.02,{});
            const s=app.net.client.snap;
            app.view.director.update(.03,s,app.view.ctx);
            app.net.client.hud.draw(app.g,app.W,app.H,s,app.view);
            if (!Number.isFinite(app.view.camera.position.x))throw Error('camera');
            return [app.view.director.shot.kind,Math.round(s.t*100),Math.round(s.f[1].x*100),s.f[1].st];
          }),expected);
        }
        console.log('Cinematic sync OK',kind);
      }
    }
    for(const t of tabs)await t.waitForFunction(n=>room.peers().some(p=>p.presence.mms?.n===n),info[0],{timeout:5000});
    if(format==='custom'){
      for(const p of [h,g,...extra]){
        const looks=await p.evaluate(()=>app.view.info.looks.map(c=>[c.avatar,c.gear,c.color,c.pose]));
        assert.deepEqual(looks,await h.evaluate(()=>app.view.info.looks.map(c=>[c.avatar,c.gear,c.color,c.pose])));
        if(full)assert.deepEqual(looks.map(c=>c[0]).sort(),[0,1,2,3,4]);
      }
    }
    // Fast-forward result transitions, independently test full combat in modes.mjs.
    await h.evaluate(()=>{
      const s=app.session,m=s.match;
      if(m.phase==='fight'){m.wins[0]=m.needed-1;m.endRound(0,'KO');}
      for(let i=0;i<700&&!m.done;i++)s.simStep();
      s.o.onEnd(s.result());
    });
    assert(++count<=5);
  }while(await h.evaluate(()=>app.net.view==='play'));
  await g.waitForFunction(()=>app.net.view==='lobby'&&app.net.meta.cfg.result,null,{timeout:10000});
  const receipt=await h.evaluate(()=>app.net.receipt);
  assert.equal(receipt.ranked,ranked);
  if(ranked)assert.equal(receipt.rows.length,5);
  for(const p of [h,g,...extra]){
    const who=p===h?'h:kbA':await p.evaluate(()=>app.net.room.peers().find(x=>x.isMe).peer);
    const row=receipt.rows.find(r=>r.who===who);
    if(!row)continue;
    await p.waitForFunction(key=>JSON.parse(localStorage.getItem('mm.career.1')).seen.includes(key),receipt.key,{timeout:10000});
    const data=await p.evaluate(()=>JSON.parse(localStorage.getItem('mm.career.1')));
    assert.equal(data.history[0].ranked,ranked);
    assert.equal(data.history[0].delta,ranked?row.delta:0);
    assert.equal(data.rating,data.history.reduce((n,r)=>n+r.delta,0));
    assert.equal(data.rankGames,data.history.filter(r=>r.ranked).length);
    assert.equal(data.rankWins,data.history.filter(r=>r.ranked&&r.won).length);
    if(ranked)assert(data.rankHeroes[row.id].games>=1);
    assert.equal(data.history[0].won,row.won);
    assert.equal(data.history[0].id,row.id);
    assert.equal(data.games,data.history.length);
    assert.equal(data.games,new Set(data.seen).size);
    assert(data.heroes[row.id]>=100);
    if(format==='custom')assert.equal(await p.locator('.standings>div').count(),5);
  }
  console.log(format,count,'bouts OK');
  if(full&&format==='squads'){
    const viewers=[g,...extra];
    const saved=()=>Promise.all([h,...viewers].map(p=>p.evaluate(()=>localStorage.getItem('mm.career.1'))));
    const before=await saved();
    await h.getByText('Room highlights',{exact:true}).evaluate(b=>b.click());
    await h.waitForFunction(()=>app.mode==='replay'&&app.session.playback.label.startsWith('Highlight'));
    await h.evaluate(()=>{
      const click=t=>[...document.querySelectorAll('.review button')].find(b=>b.textContent===t).click();
      click('Pause');click('Hide HUD');
      for(const [label,value] of [['Camera','1'],['Replay speed','0.5']]){
        const s=document.querySelector('[aria-label="'+label+'"]');
        s.value=value;s.dispatchEvent(new Event('change'));
      }
      window.replayTimer=setInterval(()=>app.net.tick(),90);
    });
    for(const action of ['highlight','−5s','+1f','−1f']){
      const expected=await h.evaluate(t=>{
        if(t!=='highlight')[...document.querySelectorAll('.review button')].find(b=>b.textContent===t).click();
        const s=app.session;
        return [s.playback.cut,Math.round(s.match.time*100),s.playback.label,s.match.snapshot().wx];
      },action);
      await Promise.all(viewers.map(async page=>{
        await page.waitForFunction(c=>{
          if(!app.net?.meta?.cfg.replay||!app.net.client)return false;
          app.net.tick(.02,{});
          return app.net.client.snap?.playback?.cut===c;
        },expected[0],{timeout:30000});
        const actual=await page.evaluate(()=>{
          const s=app.net.client.snap,r=s.playback;
          app.screenTick();
          return [r.cut,Math.round(s.t*100),r.label,s.wx,r.speed,r.paused,r.clean,app.view.director.follow,app.net.input===null];
        });
        assert.deepEqual(actual,[...expected,.5,true,true,1,true]);
      }));
    }
    await h.evaluate(()=>clearInterval(window.replayTimer));
    await h.getByText('Back to lobby',{exact:true}).evaluate(b=>b.click());
    await Promise.all(viewers.map(p=>p.waitForFunction(()=>app.net.view==='lobby'&&!app.net.client)));
    assert.deepEqual(await saved(),before);
    console.log('Room highlights, seeking, camera, HUD, speed and unchanged saves passed');
  }
}
await g.evaluate(()=>window.beforeReconnect=localStorage.getItem('mm.career.1'));
await h.evaluate(()=>[...document.querySelectorAll('.chip')].find(b=>b.textContent==='5-way free-for-all').click());
}
await h.evaluate(()=>[...document.querySelectorAll('.chip')].find(b=>b.textContent==='Frost Peak').click());await g.waitForFunction(()=>app.net.meta.cfg.arena==='summit');
await h.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Start match').click());await h.waitForFunction(()=>app.mode==='live');await g.waitForFunction(()=>app.mode==='online')
await h.evaluate(()=>{let s=app.session;for(let i=0;i<655;i++){let ev=s.simStep();s.push(s.match.snapshot(),ev)}app.net.tick()});
// The test disables requestAnimationFrame. Keep publishing the host's
// current state during the arena transition, as the real match loop does.
await h.evaluate(()=>window.publishTimer=setInterval(()=>app.net.tick(),34));
try {
  await g.waitForFunction(()=>app.net.room.peers().some(x=>x.presence.mms?.n===app.net.n),null,{timeout:12000,polling:100});
} finally {
  console.log('Guest states',await Promise.all([g,...extra].map(p=>p.evaluate(()=>[app.net?.n,app.net?.room.peers().find(x=>!x.isMe)?.presence.mms?.n,app.net?.view,window.dials,app.net?.room.rtt]))));
  console.log('Frost Peak snapshot stats',await h.evaluate(()=>{
    clearInterval(window.publishTimer);return [app.net.matchNo,app.net.host.stats,app.net.room.peers().length];
  }));
}
await g.waitForFunction(()=>app.view.fighters.filter(Boolean).length===5,null,{polling:100,timeout:15000});
console.log(await g.evaluate(()=>{app.net.tick(.03,{kbA:{x:1,y:0,held:49152,pressed:0,lx:0,ly:0}});app.view.director.update(.03,app.session.snap,app.view.ctx);app.session.drawHud(app.g,app.W,app.H);return [app.session.snap.f.length,app.view.fighters.map(f=>f.ch.asset.label),app.view.director.follow]}))
await h.waitForFunction(()=>app.net.room.peers().some(x=>x.presence.mmi));await h.evaluate(()=>app.net.host.inputFor(1));await g.keyboard.down('w');await g.keyboard.down('Space');await g.keyboard.down('Numpad4');await g.evaluate(()=>app.net.tick(.02,app.input.poll()));
await h.waitForFunction(()=>app.net.room.peers().some(x=>x.presence.mmi?.h & 16384),null,{timeout:5000});const input=await h.evaluate(()=>app.net.host.inputFor(1));console.log('keyboard',input);assert(input.pressed&16384);assert(input.pressed&1);assert(Math.hypot(input.mx,input.mz)>.8);assert.equal(await g.evaluate(()=>app.session.snap.f.length),5); assert.equal(await g.evaluate(()=>app.view.arena.field.id),"summit");await g.evaluate(()=>{window.oldLink=Object.values(testPeer.connections).flat().find(c=>c.open);oldLink.close()});
await h.waitForFunction(()=>!app.net.host.inputFor(1).held);
// Destroy two objects while the guest cannot receive the events.
const expected=await h.evaluate(()=>{
  const w=app.session.match.world;
  w.damageCover(w.covers[0],1000);w.damageCover(w.covers[4],1000);
  w.impact(0,0,2,true); w.impact(4,2,1,false);
  return w.snapshot().scars;
});
await g.waitForFunction(()=>Object.values(testPeer.connections).flat().some(c=>c!==oldLink&&c.open),null,{timeout:18000});
await g.waitForFunction(()=>document.querySelector('#room-ping')?.textContent.endsWith(' ms'));
await h.evaluate(()=>{app.net.host.lastSend=0;app.net.tick()});
await g.waitForFunction(()=>app.net.room.peers().some(p=>p.presence.mms?.s?.broken?.[4]!=null));
const restored=await g.evaluate(()=>{
  app.net.tick(.02,{});
  const snap=app.net.client.snap,arena=app.view.arena;
  arena.update(.03,snap,app.view.camera.position);
  return [snap.scars,arena.damage.marks.size,arena.field.covers[0].alive,arena.field.covers[4].alive];
});
assert.deepEqual(restored,[expected,expected.length,false,false]);
assert.deepEqual(await g.evaluate(()=>[app.net.client.snap.wx,app.view.arena.climate.time]),
  await h.evaluate(()=>{const s=app.session.match.snapshot();return [s.wx,Math.round(s.t*100)/100]}));
console.log('Guest recovered missed terrain changes and weather clock');
await g.evaluate(()=>app.net.tick(.02,{kbA:{x:1,y:0,held:1,pressed:0,lx:0,ly:0}}));
await h.waitForFunction(()=>app.net.host.inputFor(1).held===1,null,{timeout:5000});
assert.equal(await h.evaluate(()=>app.net.room.peers().length),5);
await g.evaluate(()=>app.net.room.presence({mmi:{match:0,h:16384,pc:[2]}}));
await h.waitForFunction(()=>app.net.room.peers().some(x=>x.presence.mmi?.match===0));
assert.deepEqual(await h.evaluate(()=>app.net.host.inputFor(1)),{mx:0,mz:0,held:0,pressed:0});
if(process.env.MODES)assert(await g.evaluate(()=>window.beforeReconnect===localStorage.getItem('mm.career.1')));
console.log("Reconnected, seat retained, stale controls rejected")
if(full){
  // Drive a real three-hit chain on the authoritative simulation. Publish
  // once after impact to check recovery from missing the wind-up frames.
  const state=await h.evaluate(()=>{
    const s=app.session,m=s.match;
    m.controllers.fill(null);
    for(let i=0;i<1200&&m.phase!=="fight";i++)s.simStep();
    if(m.phase!=="fight")throw Error("Expected active fight, got "+m.phase);
    m.fighters.forEach((f,i)=>f.reset({x:i<2?0:5+i*2,z:i===0?-.7:.7},i?Math.PI:0));
    const a=m.fighters[0];
    if(!a.startAttack('jab',['cross','kick']))throw Error('Chain did not start');
    for(let i=0;i<90;i++){
      const events=s.simStep();s.push(m.snapshot(),events);
      const hit=events.find(e=>e.finish);
      if(hit){
        const [src,dst]=m.snapshot().f;
        app.net.host.lastSend=0;app.net.tick();
        return [src.fin,src.mv,Math.round(src.at*100),dst.rx[0],dst.rx[2],dst.combo,Math.round(dst.hp*100),hit.finish];
      }
    }
    throw Error('Finishing hit missing');
  });
  assert.equal(state[5],3);
  for(const page of [g,...extra]){
    await page.waitForFunction(()=>app.net.room.peers().some(x=>x.presence.mms?.e?.some(y=>y.e.finish)),null,{timeout:15000});
    const actual=await page.evaluate(()=>{
      const client=app.net.client,events=[];
      const original=client.hud.onEvent.bind(client.hud);
      client.hud.onEvent=(e,...rest)=>{if(e.finish)events.push(e.finish);original(e,...rest)};
      app.net.tick(.02,{});
      const packet=app.net.lastPkt;
      client.receive({...packet,q:packet.q+1}); // repeated events in the next snapshot
      if(events.length!==1)throw Error('Duplicate or missing finish');
      const [src,dst]=client.snap.f;
      return [src.fin,src.mv,Math.round(src.at*100),dst.rx[0],dst.rx[2],dst.combo,Math.round(dst.hp*100),events[0]];
    });
    assert.deepEqual(actual,state);
  }
  console.log('Four guests matched host chain, pose time, recoil, HP and single finish event');
}
await g.evaluate(()=>Object.values(testPeer.connections).flat().find(c=>c.open).close());
await h.waitForFunction(()=>app.net.room.peers().some(p=>p.presence.mmi===null));
await h.evaluate(()=>app.net.room.releaseOffline());
assert.equal(await h.evaluate(()=>app.net.room.peers().length),4);
console.log("Offline seat released");
}finally{await b.close()}})().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)})
