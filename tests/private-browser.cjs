const fs=require('fs'),{chromium}=require('playwright'),path=require('path');
(async()=>{let b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']});try{
let p=await b.newPage({viewport:{width:960,height:580}});p.setDefaultTimeout(150000);p.on('pageerror',e=>console.log('error',e.message));p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))});p.on('request',r=>{if(/^http/.test(r.url()))console.log('external',r.url())})
await p.addInitScript(()=>{localStorage.setItem('mm.v1.settings',JSON.stringify({quality:'low',attract:false}));let a;Object.defineProperty(window,'__app',{configurable:true,get:()=>a,set:x=>{a=x;window.step=a.frame.bind(a);a.frame=()=>{};window.app=a}})})
await p.goto('file://'+path.resolve(process.argv[2])+'#menu');console.log('loaded')
await p.waitForFunction(()=>window.app&& !document.querySelector('#bootmsg'));console.log(await p.evaluate(()=>[app.heroDef().id,app.bootTimes,document.body.innerText.slice(0,130)]))
await p.evaluate(()=>app.browse());await p.waitForFunction(()=>app.select?.shown&&!app.select.busy);
console.log(await p.evaluate(async()=>{let s=app.select;let views=[];for(let i of [...Array.from({length:18},(_,i)=>i),1]){s.go(i);for(let k=0;k<100&&s.busy;k++)await new Promise(r=>setTimeout(r,10));for(let k=0;k<65;k++)app.view.stage.update(1/30);views.push([s.shown,app.view.stage.lead?.fv.ch.asset?.label]);}step(performance.now()+50);return [s.roster.length,views]}))
await p.screenshot({path:'selection.jpg',quality:90})
console.log(await p.evaluate(async()=>{let r=app.select.roster;await app.startMatch(app.duel([{def:r[1]},{def:r[6]}],{watch:true}));let s=app.session;for(let i=0;i<1800;i++){let ev=s.simStep();s.push(s.match.snapshot(),ev);if(ev.some(e=>e.type==='hit'))break}for(let j=0;j<85;j++)app.view.director.update(1/30,app.view.cur,app.view.ctx);step(performance.now()+100);return [app.mode,s.match.phase,s.match.eventLog.filter(e=>e.type==='hit').length,app.view.fighters.map(f=>f.ch.asset?.label)]}))
await p.screenshot({path:'duel.jpg',quality:90})
}finally{await b.close()}})()
