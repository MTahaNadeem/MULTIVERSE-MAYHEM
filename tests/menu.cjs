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
 const click=s=>p.evaluate(sel=>document.querySelector(sel).click(),s);
 const shot=async name=>{
   await p.evaluate(()=>{for(let i=0;i<50;i++)app.view.stage.update(.05);app.view.frame(.04)});
   await p.waitForTimeout(800);
   await p.screenshot({path:'/tmp/'+name+'.jpg'});
   console.log(name);
 };
 await p.waitForFunction(()=>app.view.stage.shotName==='play');await shot('home30');
 assert.match(await p.locator('.fine').innerText(),/18 fighters +\/ +7 arenas +\/ +v3.2.1/i);
 assert.equal(await p.locator('.nav svg').count(),10);
 await p.keyboard.press('ArrowDown');
 assert.equal(await p.locator('.nav.chosen').textContent(),'Private multiplayer');
 await p.keyboard.press('ArrowUp');
 await p.emulateMedia({reducedMotion:'reduce'});
 assert(await p.evaluate(()=>{
   const s=app.view.stage;
   s.frameShot('online');s.update(.016);
   return s.cam.reduced.matches && s.cam.s.dist===s.cam.goal.dist && !s.cam.pan;
 }));
 await p.emulateMedia({reducedMotion:'no-preference'});
 await p.evaluate(()=>document.querySelectorAll('.nav')[1].click());
 await p.waitForSelector('.join-line input');
 await p.locator('.join-line input').fill('abcd-efgh-jkmn');
 await shot('room30');
 await click('.room-screen .btn.ghost');
 await p.waitForSelector('.featured');
 await click('.nav');await click('.nav');
 await p.waitForFunction(()=>app.select?.shown&&!app.select.busy);
 assert.equal(await p.evaluate(()=>app.select.roster.filter(d=>d.transform?.bonus).length),18);
 await p.waitForSelector('.sel-form button');
 await shot('pick30');
 const pose=await p.evaluate(()=>{
   const a=app.view.stage.lead;
   return [a.def.id,a.name,a.f.st,a.fv.ch.tree.find(n=>n.o.name==='Head')?.q.x];
 });
 assert.deepEqual(pose.slice(0,3),['doraemon','stand','idle']);
 assert(Math.abs(pose[3])<.3,'Unexpected forward tilt after returning to selection');
 await p.keyboard.press('h');
 await p.waitForSelector('.inspecting');
 assert(await p.locator('.sel-left').isHidden());
 await p.keyboard.press('Escape');
 assert(await p.locator('.sel-left').isVisible());
 assert.equal(await p.evaluate(()=>app.view.stage.shotName),'select');
 for(const [width,height] of [[800,500],[1366,768],[1920,1080],[1100,650]]){
   await p.setViewportSize({width,height});
   const layout=await p.evaluate(()=>{
     const rect=s=>document.querySelector(s).getBoundingClientRect();
     const go=rect('.sel-right .go'),rail=rect('.strip');
     return [rect('.sel-left').right<innerWidth*.4,rect('.sel-right').left>innerWidth*.6,
       go.bottom<=rail.top,go.width>0,rect('.move').width>0];
   });
   assert(layout.every(Boolean),width+' '+layout);
 }
 await p.evaluate(async()=>{
   const sel=app.select;
   for(let i=1;i<=sel.roster.length;i++){
     const j=i%sel.roster.length;
     sel.go(j);
     const until=performance.now()+20000;
     while(sel.busy&&performance.now()<until)await new Promise(done=>setTimeout(done,30));
     for(let step=0;step<32;step++)app.view.stage.update(.05);
     const lead=app.view.stage.lead;
     if(sel.shown!==sel.roster[j].id || lead.def.id!==sel.shown || !lead.fv.ch.asset || !lead.holder.visible ||
       document.querySelector('.tile.on').getAttribute('aria-label')!==sel.roster[j].name) throw Error('Preview mismatch '+j);
   }
   sel.go(4);sel.go(8);sel.go(0);
 });
 await p.waitForFunction(()=>app.select.shown==='doraemon'&&!app.select.busy);
 console.log('18 model selections, rapid switching, four layouts and inspection passed');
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
 await shot('map31');
 for(const mode of ['Clear','Storm','Fixed','Dynamic']){
   await p.keyboard.press('w');
   assert.equal(await p.evaluate(()=>app.settings.weather),mode);
 }
 await click('[aria-label="Later light"]');
 await click('[aria-label="Later light"]');
 assert.equal(await p.evaluate(()=>app.settings.mood),'night');
 await click('.forecast');await click('.forecast');
 await click('.arena .go');
 await p.waitForFunction(()=>app.mode==='live'&&app.session?.match);
 const first=await p.evaluate(()=>{
   const s=app.session.match.snapshot(),v=app.view;
   v.frame(1/60,1);
   return [s.wx,v.arena.climate.from,v.arena.climate.strength,v.arena.weather.mesh.visible];
 });
 assert.deepEqual(first.slice(1),['night',1,true]);
 assert.deepEqual(errors,[]);
 console.log('Starting light, weather keyboard and mouse controls, and first live frame passed');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
