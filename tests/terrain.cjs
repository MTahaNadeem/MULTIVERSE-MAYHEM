const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--enable-unsafe-swiftshader']});
 try{
  const p=await b.newPage({viewport:{width:840,height:510}});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{localStorage.setItem('mm.v1.settings',JSON.stringify({quality:'low',attract:false}));Object.defineProperty(window,'__app',{set(a){window.app=a;a.frame=()=>{}},get(){return window.app}})});
  await p.goto('file://'+require('path').resolve('Multiverse-Mayhem-2.7.html')+'#menu');
  await p.waitForSelector('.featured',{timeout:150000});
  for(const id of ['volcano','shrine','court','summit','mesa','grass','valley']){
    const result=await p.evaluate(id=>{
      const v=app.view,a=v.arena; a.landscape(id);
      const covers=a.field?.covers||a.covers;
      const cv=covers.map(c=>[c.base.x,c.base.z,1]);
      const broken={t:5,cv:cv.map(()=>null),broken:cv.map(()=>1),scars:[[1,-1,0,2.5,1],[2,2,0,1.7,0]]};
      a.update(.05,{...broken,station:{index:0,phase:id==='court'?'ready':'active',progress:.52}},v.camera.position);
      const ok=covers.every(c=>!c.holder.visible&&c.rubble.visible)&&a.damage.marks.size===2;
      v.camera.position.set(0,7,17);v.camera.lookAt(0,2,0);
      v.renderer.render(v.scene,v.camera);
      const image=v.renderer.domElement.toDataURL('image/jpeg',.86);
      a.update(.05,{t:6,cv,scars:[]},v.camera.position);
      return [ok,covers.length,a.damage.marks.size===0&&covers.every(c=>c.holder.visible&&!c.rubble.visible),image];
    },id);
    const image=result.pop();assert.deepEqual(result,[true,{volcano:6,shrine:6,court:4,summit:8,mesa:6,grass:0,valley:8}[id],true]);
    if(process.env.SHOTS)require('fs').writeFileSync(process.env.SHOTS+'/'+id+'25.jpg',Buffer.from(image.split(',')[1],'base64'));
    console.log(id,'break and reset OK');
  }
  assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
