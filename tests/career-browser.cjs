const {chromium}=require('playwright'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'),os=require('node:os');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mm-career-'));
const url='file://'+path.resolve('Multiverse-Mayhem-3.2.1.html')+'#menu';
const errors=[];
let browser;
async function boot(){
  browser=await chromium.launchPersistentContext(dir,{executablePath:process.env.CHROME,
    args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage'],viewport:{width:1100,height:700}});
  const p=await browser.newPage();
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(180000);
  await p.addInitScript(()=>{
    localStorage.setItem('mm.v1.settings',JSON.stringify({quality:'low',attract:false}));
    Object.defineProperty(window,'__app',{get(){return window.app},set(a){window.app=a;a.frame=()=>{}}});
  });
  await p.goto(url);
  await p.waitForSelector('.career-link');
  return p;
}
const click=(p,text)=>p.getByRole('button',{name:text,exact:true}).evaluate(b=>b.click());
const read=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('mm.career.1')));
(async()=>{
  const p=await boot();
  await p.locator('.career-link').evaluate(b=>b.click());
  await p.locator('.career input[maxlength]').fill('Player One');
  await click(p,'♛');await click(p,'Save profile');
  assert.equal((await read(p)).avatar,1);
  await click(p,'Locker');
  assert(await p.locator('[data-item=gear1]').isDisabled());
  await click(p,'Ocean');await click(p,'Challenge');
  const fight=async()=>p.evaluate(async()=>{
    app.home();app.browse();
    const r=app.select.roster;
    await app.startMatch(app.duel([{def:r[1]},{def:r[6]}]));
    const s=app.session,m=s.match;
    while(m.phase!=='fight')s.simStep();
    m.wins[0]=m.needed-1;m.endRound(0,'KO');
    const fv=app.view.fighters[0];
    fv.update(m.snapshot().f[0],.03,app.view.ctx,6,null);
    const data=[fv.loadout.color,fv.loadout.pose,fv.outfit?.parts.length||0,fv.ch.materials.some(mat=>!!mat.userData.careerBase)];
    while(!m.done)s.simStep();
    s.o.onEnd(s.result());
    return data;
  });
  assert.deepEqual(await fight(),[2,1,0,true]);
  assert.equal((await read(p)).games,1);
  await p.evaluate(()=>app.home());
  await p.locator('.career-link').evaluate(b=>b.click());await click(p,'Locker');await click(p,'Brawler wraps');
  assert.deepEqual(await fight(),[2,1,6,true]);
  const expected=await read(p);assert.equal(expected.games,2);
  assert.equal(expected.rankGames,0);
  await p.waitForSelector('#career-sync[data-state=saved]',{state:'attached'});
  // Force recovery from the committed copy and close immediately without a sleep.
  await p.evaluate(()=>localStorage.removeItem('mm.career.1'));
  await browser.close();
  const q=await boot();
  if(process.env.SHOTS)await q.evaluate(()=>{for(let i=0;i<60;i++)app.view.stage.update(.05);app.view.frame(.04)});
  assert.deepEqual(await read(q),expected);
  await q.locator('.career-link').evaluate(b=>b.click());
  const download=q.waitForEvent('download');
  await click(q,'Export save');
  const file=await (await download).path();
  assert.deepEqual(JSON.parse(fs.readFileSync(file)),expected);
  await q.locator('.career input[maxlength]').fill('Other');await click(q,'Save profile');
  q.once('dialog',d=>d.accept());
  await q.locator('.career input[type=file]').setInputFiles(file);
  await q.waitForFunction(()=>JSON.parse(localStorage.getItem('mm.career.1')).name==='Player One');
  for(const tab of ['Profile','Ranked','Locker','Mastery','Badges','History']){
    await click(q,tab);if(process.env.SHOTS)await q.waitForTimeout(800);
    if(process.env.SHOTS)await q.screenshot({animations:'disabled',path:path.join(process.env.SHOTS,tab+'.jpg')});
  }
  assert.deepEqual(await read(q),expected);
  // Import a populated profile and verify the actual Ranked dashboard.
  const {award}=await import('../src/game/career.js');
  const id=expected.history[0].id;
  award(expected,{key:'ranked-test',mode:'Duel',ranked:true,
    rows:[{who:'me',id,won:true,delta:25,damage:807,combo:6,kos:1}]},'me');
  await click(q,'Profile');
  q.once('dialog',d=>d.accept());
  await q.locator('.career input[type=file]').setInputFiles({
    name:'ranked.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(expected))
  });
  await q.waitForFunction(()=>JSON.parse(localStorage.getItem('mm.career.1')).rankGames===1);
  await click(q,'Ranked');
  const dashboard=await q.locator('.career').innerText();
  for(const item of ['Bronze · 25','1 W · 0 L','100%','807','W +25'])assert(dashboard.toLowerCase().includes(item.toLowerCase()),item);
  assert.deepEqual(await read(q),expected);
  assert.deepEqual(errors,[]);
  console.log('Profile, local victories, wardrobe, browser restart, export/import and all career tabs passed');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();fs.rmSync(dir,{recursive:true,force:true})});
