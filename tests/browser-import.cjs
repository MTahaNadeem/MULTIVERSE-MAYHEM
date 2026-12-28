const {chromium}=require('playwright'), path=require('path'), assert=require('assert').strict,fs=require('fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||undefined, args:['--enable-unsafe-swiftshader']});
 try{
 const page=await browser.newPage({viewport:{width:850,height:570}});
 const errs=[],network=[];
 page.on('console',m=>{if(['error','warning'].includes(m.type())){console.log(m.type(),m.text().slice(0,170));if(m.type()==='error')errs.push(m.text())}});
 page.on('pageerror',e=>{console.log(e.stack?.slice(0,500));errs.push(e.message)});
 page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
 page.setDefaultTimeout(120000);
 await page.goto('file://'+path.resolve('Green-Valley.html'));
 await page.waitForFunction(()=>document.querySelector('.fs-info')?.textContent.length>0);
 console.log('Studio loaded');
 await page.evaluate(()=>{
  const a=window.__app; a.settings.attract=false;a.view.setQuality('low');
  // The test drives simulation ticks directly to sample a fight on a software renderer.
  window.originalFrame=a.frame.bind(a); a.frame=()=>{};
 });
 const file=page.locator('input[type=file]');
 async function load(files){
   await file.setInputFiles(files);
   await page.waitForFunction(()=>!document.querySelector('.fs-upload').disabled);
   return await page.locator('.fs-message').textContent();
 }
 const msg=await load(['assets/nature/Pine_1.gltf','assets/nature/Pine_1.bin',...fs.readdirSync('assets/textures/nature').map(n=>'assets/textures/nature/'+n)]);
 console.log('Invalid import rejected',msg);
 assert(/skinned/i.test(msg));
 assert(await page.locator('.fs-equip').isDisabled());
 for(const [id,n] of [['kaida','Pepper'],['brick','Sprig']]){
   if(id==='brick')await page.getByLabel('Fighter slot',{exact:true}).selectOption(id);
   await page.waitForFunction(()=>!document.querySelector('.fs-upload').disabled);
   const m=await load('tests/samples/'+n+'.glb');
   assert(/Ready to equip/.test(m));console.log(m);
   await page.locator('.fs-equip').evaluate(b=>b.click());
   await page.waitForFunction(()=>document.querySelector('.fs-message').textContent.includes('equipped.'));
 }
 await page.reload();
 await page.waitForFunction(()=>document.querySelector('.fs-total')?.textContent==='2 equipped'&&!document.querySelector('.fs-upload').disabled);
 console.log('Restored both stored files');
 await page.evaluate(()=>{
  const a=window.__app; a.settings.attract=false; a.view.setQuality('low');
  window.originalFrame=a.frame.bind(a);a.frame=()=>{};document.querySelector('.fs-start').click();
 });
 const names=await page.locator('.who b').allTextContents();
 assert.deepEqual(names.sort(),['Pepper','Sprig']);
 console.log('Names and portraits',names,await page.locator('.who .dot').evaluateAll(els=>els.map(el=>el.style.background.includes('data:image'))));
 await page.getByText('Start fight',{exact:true}).evaluate(b=>b.click());
 await page.waitForFunction(()=>window.__app.session && window.__app.mode==='live');
 const m=await page.evaluate(async()=>{
  const a=window.__app, s=a.session;
  const rig=a.view.fighters[0].rig;
  const q=rig.imported.bones.upperL.quaternion.clone();
  rig.update({st:'attack',mv:'jab',at:.145,stt:.145,x:0,y:0,z:0,sc:1,face:0},.07);
  const angle=q.angleTo(rig.imported.bones.upperL.quaternion);
  for(let i=0;i<1200;i++){
    const ev=s.simStep(); s.push(s.match.snapshot(),ev);
    if(ev.some(e=>e.type==='hit'))break;
  }
  return {angle,mode:s.match.phase,time:s.match.time,hits:s.match.eventLog.filter(e=>e.type==='hit').length,assets:a.view.fighters.map(f=>f.rig.imported.asset.file)};
 });
 console.log('Combat',m);
 assert(m.angle>.1);assert.equal(m.mode,'fight');assert(m.hits>0);
 await page.evaluate(()=>{const a=window.__app;document.querySelector('.helpwrap').style.opacity='0'; window.originalFrame(performance.now()+55);});
 if(process.env.CAPTURE) await page.screenshot({path:'actual-fight.jpg',quality:90,timeout:120000});
 await page.evaluate(async()=>{const a=window.__app; a.endSession();a.view.detach(); a.mode='menu';a.home();
  document.querySelector('.menu button').click();
 });
 await page.waitForFunction(()=>document.querySelector('.fs-total')?.textContent==='2 equipped');
 console.log('Returned to studio',await page.locator('.fs-name').textContent());
 console.log('External requests',network,'errors',errs);
 assert.equal(errs.length,0); assert.equal(network.length,0);
 } finally {await browser.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
