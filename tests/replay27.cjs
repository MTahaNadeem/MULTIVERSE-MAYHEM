const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--enable-unsafe-swiftshader']});
 try{
 const p=await b.newPage({viewport:{width:1100,height:650}});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.setDefaultTimeout(120000);
 await p.addInitScript(()=>{localStorage.setItem('mm.v1.settings',JSON.stringify({quality:'low',attract:false}));Object.defineProperty(window,'__app',{set(a){window.app=a;a.frame=()=>{}},get(){return window.app}})});
 await p.goto('file://'+require('path').resolve('Multiverse-Mayhem-3.2.1.html')+'#menu');
 await p.waitForSelector('.featured');
 const button=name=>p.getByRole('button',{name,exact:true}).evaluate(b=>b.click());
 const summary=await p.evaluate(async()=>{
   app.browse();
   const r=app.select.roster;
   const config=app.duel([{def:r[1]},{def:r[6]}],{watch:true});
   Object.assign(config.settings,{bestOf:1,roundTime:25,arena:'shrine',seed:721});
   await app.startMatch(config);
   const s=app.session;
   while(!s.match.done&&s.step<10000)s.simStep();
   if(!s.match.done)throw Error('Bout did not finish');
   const result=s.result();s.o.onEnd(result);
   return [result.summary.duration,result.highlights.length,localStorage.getItem('mm.career.1')];
 });
 assert(summary[1]>0);
 await button('Watch highlights');
 await p.waitForSelector('.review');
 assert(await p.locator('.cue').count()>0);
 const time=()=>p.evaluate(()=>app.session.match.time);
 const t=await time();
 await button('Pause');
 await p.keyboard.press('Period');
 assert(Math.abs(await time()-t-1/60)<1e-5);
 await p.keyboard.press('Comma');
 assert(Math.abs(await time()-t)<1e-5);
 await p.getByLabel('Camera',{exact:true}).selectOption('0');
 await p.getByLabel('Replay speed').selectOption('2');
 await button('Hide HUD');
 await p.evaluate(()=>{app.session.tick(.016,{});app.screenTick();app.session.drawHud(app.g,app.W,app.H)});
 assert.deepEqual(await p.evaluate(()=>[app.view.director.follow,app.session.speed,app.session.playback.clean,app.session.paused]),[0,2,true,true]);
 if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/review.jpg'});
 await button('Show HUD');
 await p.getByLabel('Replay position').evaluate(s=>{s.value=s.max;s.dispatchEvent(new Event('change'))});
 assert.equal(await p.locator('.replay-note').textContent(),'Replay verified');
 await button('Play');
 assert.equal(await time(),0);
 await button('Highlights');
 const endings=await p.evaluate(()=>{
   const s=app.session;
   let count=0;
   while(!s.paused&&count<10){
     const t=s.match.time;
     while(!s.match.done&&s.match.time<t+4.2)s.simStep();
     app.screenTick();count++;
   }
   return [count,s.paused,document.querySelectorAll('.cue').length];
 });
 assert.deepEqual(endings,[endings[2],true,endings[2]]);
 await p.keyboard.press('Escape');
 await p.waitForSelector('.winner');
 assert.equal(await p.evaluate(()=>localStorage.getItem('mm.career.1')),summary[2]);
 assert.deepEqual(errors,[]);
 console.log('Replay verified, controls, highlight completion and unchanged save passed',summary.slice(0,2));
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
