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
  await page.goto('file://'+path.resolve('Multiverse-Mayhem-3.1.html')+'#menu');
  await page.waitForSelector('.featured',{timeout:150000});
  const result=await page.evaluate(async()=>{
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
    return {clips:clips.length,calls,muted,peak,music:a.score.playing};
  });
  console.log(result);
  assert.equal(result.clips,26);assert.deepEqual(result.calls,['ready','one','fight','ko','victory']);
  assert(result.muted&&result.peak>.01&&result.music==='fight');assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
