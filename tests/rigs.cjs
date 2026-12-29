const {chromium}=require('playwright');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--enable-unsafe-swiftshader']});
 try {
  const p=await b.newPage({viewport:{width:800,height:480}});
  p.on('pageerror',console.error);
  await p.addInitScript(()=>{localStorage.setItem('mm.v1.settings',JSON.stringify({quality:'low',attract:false}));Object.defineProperty(window,'__app',{set(a){window.app=a;a.frame=()=>{}},get(){return window.app}})});
  await p.goto('http://127.0.0.1:8952/index.html#menu');
  await p.waitForFunction(()=>window.app&&!document.querySelector('#bootmsg'),null,{timeout:150000});
  console.log(await p.evaluate(async()=>{
    const {FIGHTERS}=await import('/src/data/fighters.js');
    const {MOVES}=await import('/src/sim/moves.js');
    const {buildAbility}=await import('/src/data/abilities.js');
    const pool=app.view.pool,poses=new Set(),marks=new Set();
    for(const d of FIGHTERS){
      await pool.load(d);
      const v=pool.take(d);
      const frame=(st,mv,at,ct,skill,tr=false)=>{
        v.update({st,mv,at,ct,skill,tr,ult:skill==='ult',stt:at,x:0,y:0,z:0,face:0,sc:1},1/60,{phase:'fight'},5,null);
        v.root.updateMatrixWorld(true);
        v.root.traverse(o=>{if(!o.matrixWorld.elements.every(Number.isFinite))throw Error(d.id+' '+mv)});
        if(v.marks.group.visible!==(st==='cast'||tr))throw Error('effect '+d.id);
      };
      for(const [id,m] of Object.entries(MOVES))for(const t of [.4,1,1.25])frame('attack',id,t*m.startup,0);
      frame('attack','heavy',.2,0);
      poses.add(v.ch.bones.spine_02.quaternion.toArray().map(x=>x.toFixed(4)).join());
      for(const [i,a] of [...d.abilities,d.ultimate,d.transform].entries()){
        const ct=buildAbility(a).castTime;
        for(const k of [.3,.7,1.1])frame('cast',a.mech,ct*k,ct,i===4?'ult':i===5?'transform':i);
      }
      frame('idle',null,0,0,null,true);marks.add(v.marks.kind);
      frame('idle',null,0,0);pool.give(v);
    }
    if(poses.size!==18||marks.size!==18)throw Error([poses.size,marks.size].join());
    return [FIGHTERS.length,poses.size,marks.size,'rigs, poses, effects'];
  }));
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
