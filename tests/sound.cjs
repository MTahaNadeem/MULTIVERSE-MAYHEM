const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required','--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:960,height:540}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',msg=>{if(msg.text().includes('Audio unavailable'))console.log(msg.text().slice(0,135))});
  await page.addInitScript(()=>{
    localStorage.setItem('mm.v1.settings',JSON.stringify({quality:'lite',attract:false}));
    Object.defineProperty(window,'__app',{get(){return window.app},set(a){window.app=a;a.frame=()=>{}}});
  });
  await page.goto('file://'+path.resolve('Multiverse-Mayhem-3.2.1.html')+'#menu');
  await page.waitForSelector('.featured',{timeout:150000});
  const ids=Object.keys((await import('../src/data/voice-lines.js')).VOICE_LINES);
  const result=await page.evaluate(async ids=>{
    const a=app.audio;await a.start();await a.samples.ready;
    const clips=[...a.samples.buffers].filter(([,b])=>b.duration>.1&&b.getChannelData(0).some(x=>Math.abs(x)>.08));
    const calls=[];
    const emit=(type,data={})=>a.onEvent({type,...data},()=>0);
    a.ui('ready');calls.push(a.lastCall);
    for(const [type,opts] of [['roundStart',{round:1}],['fightStart'],['roundEnd',{method:'KO'}],['matchEnd']]){
      emit(type,opts);calls.push(a.lastCall);
    }
    a.scene('fight');
    for(const field of ['volcano','shrine','court','grass','summit','valley','mesa']){
      a.setField(field);a.world.next=0;a.update(.02);
      if(!a.world.current)throw Error(field);
    }
    for(const kind of ['vent','tide','sun']){
      if(kind!=='sun')emit('stationWarn',{kind,x:1,z:0});
      emit('stationBurst',{kind,x:1,z:0});
    }
    emit('hit',{dmg:100,heavy:true});
    a.setVolumes({voice:0});a.announce('fight');
    const muted=a.lastCall==='victory';
    a.setVolumes({voice:1});
    const meter=a.ctx.createAnalyser();a.voice.connect(meter);a.announce('fight');
    const data=new Float32Array(meter.fftSize);
    let peak=0;
    for(let i=0;i<25;i++){await new Promise(r=>setTimeout(r,40));meter.getFloatTimeDomainData(data);peak=Math.max(peak,...data)}
    await a.prepareCast(ids);
    const keys=[...a.samples.buffers.keys()].filter(k=>k.startsWith('fighters/'));
    if(keys.length!==119)throw Error('Missing clips '+keys.length);
    for(const key of keys){
      const b=a.samples.buffers.get(key);
      if(b.duration<.35||b.duration>2.5||!b.getChannelData(0).some(x=>Math.abs(x)>.08))throw Error(key);
    }
    const lines=[{side:1,t:8,clip:'fighters/doraemon-0'}];
    a.setVolumes({voice:0});a.dialogue(lines,8);
    if(a.line)throw Error('muted fighter');
    a.setVolumes({voice:1});a.dialogue(lines,9);
    if(a.line)throw Error('stale cue');
    a.dialogue(lines,8);
    const first=a.line;
    a.dialogue(lines,8.11);
    if(!first||a.line!==first)throw Error('cue missing or played twice');
    let fighterPeak=0;
    for(let i=0;i<15;i++){await new Promise(r=>setTimeout(r,40));meter.getFloatTimeDomainData(data);fighterPeak=Math.max(fighterPeak,...data)}
    const music=a.score.playing;
    a.scene('menu');
    if(a.line||fighterPeak<.01)throw Error('playback or cleanup');
    return {clips:clips.length,fighterClips:keys.length,fighterPeak,calls,muted,peak,music};
  },ids);
  console.log(result);
  assert.equal(result.clips,26);assert.deepEqual(result.calls,['ready','one','fight','ko','victory']);
  assert(result.muted&&result.peak>.01&&result.music==='fight');assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
