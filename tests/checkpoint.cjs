// Serve the repository on localhost:8951. No game rendering or network peers required.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});
  try{
    const page=await browser.newPage();
    await page.goto('http://127.0.0.1:8951/tests/net.html');
    const boot=()=>page.evaluate(async()=>{
      const game=window.game=await import('../src/game/career.js');
      await game.restoreCareer();
      return game.career().name;
    });
    const committed=()=>page.waitForSelector('#career-sync[data-state=saved]',{state:'attached',timeout:6000});
    await page.evaluate(async()=>{
      const {fresh,KEY}=await import('../src/game/career.js');
      localStorage.setItem(KEY,JSON.stringify({...fresh(),name:'Legacy'}));
    });
    assert.equal(await boot(),'Legacy');
    await committed();
    await page.evaluate(()=>{
      for(let i=1;i<=20;i++)game.save({...game.career(),name:'Change '+i});
    });
    await committed();
    await page.evaluate(()=>localStorage.setItem(game.KEY,'{broken'));
    await page.reload();
    assert.equal(await boot(),'Change 20');
    await page.evaluate(()=>{
      Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError')};
      game.save({...game.career(),name:'Database only'});
    });
    await committed();
    await page.reload();
    assert.equal(await boot(),'Database only');
    await page.evaluate(()=>{
      IDBDatabase.prototype.transaction=()=>{throw Error('Database unavailable')};
      game.save({...game.career(),name:'Local only'});
    });
    assert.equal(await page.locator('#career-sync').getAttribute('data-state'),'warning');
    await page.reload();
    assert.equal(await boot(),'Local only');
    await committed();
    console.log('Legacy migration, rapid edits, corrupt primary, quota failure and database fallback passed');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
