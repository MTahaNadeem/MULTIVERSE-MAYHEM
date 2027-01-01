const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const file=path.resolve(process.argv[2]||'Multiverse-Mayhem-3.2.1.html');
 const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 try{
 const page=await browser.newPage({viewport:{width:800,height:500}});
 page.setDefaultTimeout(180000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(quality=>{
  localStorage.setItem('mm.v1.settings',JSON.stringify({quality,attract:false}));
  Object.defineProperty(window,'__app',{get(){return window.app},set(a){window.app=a;a.frame=()=>{}}});
 },process.env.QUALITY||'low');
 await page.goto('file://'+file+'#menu');
 await page.waitForSelector('.featured');
 const boot=await page.evaluate(()=>({menu:Math.round(performance.now()),times:app.bootTimes,heap:performance.memory?.usedJSHeapSize}));
 console.log({bytes:fs.statSync(file).size,boot});
 if(process.env.SHOT) await page.evaluate(()=>window.capture=true);
 const measurements=await page.evaluate(async()=>{
   app.browse();
   const roster=window.testRoster=app.select.roster;
   const slots=['doraemon','goku','naruto','thor','spider-man'].map((id,team)=>({def:roster.find(x=>x.id===id),team,control:'ai'}));
   await app.startMatch({slots,devices:slots.map(()=>null),settings:{seed:123,arena:'valley',introTime:0}});
   const v=app.view,s=app.session;
   for(let i=0;i<220;i++){const e=s.simStep();s.push(s.match.snapshot(),e)}
   const gl=v.renderer.getContext(),times=[];
   const pixel=new Uint8Array(4);
   for(let i=0;i<7;i++){
     const t=performance.now(),e=s.simStep();s.push(s.match.snapshot(),e);
     v.frame(1/60,1);
     gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
     times.push(Math.round(performance.now()-t));
   }
   if (window.capture) s.drawHud(app.g,app.W,app.H);
   app.setPerf(true);
   await new Promise(r=>setTimeout(r,600));
   return {fighters:v.fighters.filter(Boolean).length,quality:v.q.label,draws:v.renderer.info.render.calls,triangles:v.renderer.info.render.triangles,memory:v.renderer.info.memory,times,monitor:app.perfEl.textContent};
 });
 console.log(measurements);
 if(process.env.SHOT)await page.screenshot({path:process.env.SHOT});
 assert.equal(measurements.fighters,5);assert(measurements.draws>0);assert.match(measurements.monitor,/fps.*CPU.*GPU[\s\S]*draws/);
 const rigs=await page.evaluate(async()=>{
   const pool=app.view.pool, roster=window.testRoster;
   for(const def of roster){
     await pool.load(def);
     const fv=pool.take(def);
     if(!fv?.ch?.asset) throw Error('Missing model '+def.id);
     const pose=f=>{
       fv.update({stt:.1,x:0,y:0,z:0,face:0,sc:1,...f},1/60,{phase:'fight'},5,null);
       fv.root.updateMatrixWorld(true);
       fv.root.traverse(o=>{if(!o.matrixWorld.elements.every(Number.isFinite))throw Error(def.id+' '+f.st)});
     };
     pose({st:'idle'});
     const guard=()=>pose({st:'block',stt:1,at:1});
     for(let i=0;i<18;i++)guard();
     const spine=fv.ch.bones.spine_02.quaternion.clone();
     for(let i=0;i<18;i++)guard();
     if(spine.angleTo(fv.ch.bones.spine_02.quaternion)>.01)throw Error('Guard pose drift '+def.id);
     for(const [mv,impact] of Object.entries({jab:.10,cross:.11,uppercut:.19,heavy:.36,kick:.17,sweep:.16,airKick:.12})){
       for(const at of [impact*.5,impact,impact+.1])pose({st:'attack',mv,at,fin:!['jab','cross','uppercut'].includes(mv)});
     }
     pose({st:'block',rx:['guard',.1,1]});
     pose({st:'idle',rx:['parry',.12,-1]});
     pose({st:'hitstun',combo:1,rx:['light',.08,1]});
     pose({st:'hitstun',combo:2,rx:['hard',.08,-1]});
     pose({st:'hitstun',combo:3,y:1,rx:['lift',.1,1]});
     pose({st:'dodge',at:.15,cancel:true});
     if(!fv.ch.asset.driven)throw Error('Unmapped rig '+def.id);
     pool.give(fv);
   }
   return roster.length;
 });
 console.log('Packaged rigs',rigs);
 assert.equal(rigs,18);assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
