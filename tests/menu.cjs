const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--enable-unsafe-swiftshader']});
 try{
 const p=await b.newPage({viewport:{width:1100,height:650}});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.setDefaultTimeout(120000);
 await p.addInitScript(()=>{localStorage.setItem('mm.v1.settings',JSON.stringify({quality:'low',attract:false}));Object.defineProperty(window,'__app',{set(a){window.app=a;a.frame=()=>{}},get(){return window.app}})});
 await p.goto('file://'+require('path').resolve('Multiverse-Mayhem-2.8.html')+'#menu');
 await p.waitForSelector('.featured');
 const click=s=>p.evaluate(sel=>document.querySelector(sel).click(),s);
 const shot=async name=>{
   await p.evaluate(()=>{for(let i=0;i<50;i++)app.view.stage.update(.05);app.view.frame(.04)});
   await p.waitForTimeout(800);
   await p.screenshot({path:'/tmp/'+name+'.jpg'});
   console.log(name);
 };
 await p.waitForFunction(()=>app.view.stage.shotName==='play');await shot('home14');
 await p.evaluate(()=>document.querySelectorAll('.nav')[1].click());
 await p.waitForSelector('.join-line input');
 await p.locator('.join-line input').fill('abcd-efgh-jkmn');
 await shot('room20');
 await click('.room-screen .btn.ghost');
 await p.waitForSelector('.featured');
 await click('.nav');await click('.nav');
 await p.waitForFunction(()=>app.select?.shown&&!app.select.busy);
 assert.equal(await p.evaluate(()=>app.select.roster.filter(d=>d.transform?.bonus).length),18);
 await p.waitForSelector('.sel-form button');
 await shot('pick14');
 const pose=await p.evaluate(()=>{
   const a=app.view.stage.lead;
   return [a.def.id,a.name,a.f.st,a.fv.ch.tree.find(n=>n.o.name==='Head')?.q.x];
 });
 assert.deepEqual(pose.slice(0,3),['doraemon','stand','idle']);
 assert(Math.abs(pose[3])<.3,'Unexpected forward tilt after returning to selection');
 await click('.roster-step.next');
 await p.waitForFunction(()=>app.select.shown==='goku'&&!app.select.busy);
 await p.evaluate(()=>{for(let i=0;i<40;i++)app.view.stage.update(.05)});
 await p.getByRole('button',{name:'Combo',exact:true}).click();
 assert(await p.evaluate(()=>{
   for(let i=0;i<13;i++)app.view.stage.update(.05);
   const f=app.view.stage.lead.f;
   return f.mv==='kick' && f.fin;
 }));
 for(let i=0;i<5;i++){
   const k=await p.evaluate(i=>{document.querySelectorAll('.try-skill')[i].click();app.view.stage.update(.05);return app.view.stage.lead.f.skill},i);
   assert.equal(k,i===4?'ult':i);
 }
 await click('.sel-form button');
 assert(await p.evaluate(()=>app.view.stage.lead.f.tr));
 await click('.sel-right .go');await click('.sel-right .go');
 await p.waitForFunction(()=>app.select.shown!=='goku'&&app.select.shown&&!app.select.busy);
 assert(!await p.evaluate(()=>app.select.versus));
 await click('.sel-right .go');await p.waitForSelector('.versus');
 await click('.sel-right .go');await p.waitForSelector('.locations');
 for(const id of ['volcano','shrine','court','grass','mesa','summit','valley']){
   await click('[data-map="'+id+'"]');
   assert.equal(await p.evaluate(()=>app.settings.field),id);
 }
 await shot('map14');assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
