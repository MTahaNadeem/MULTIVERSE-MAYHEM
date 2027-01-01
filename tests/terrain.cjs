const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--enable-unsafe-swiftshader']});
 try{
  const p=await b.newPage({viewport:{width:840,height:510}});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error'&&/shader|WebGL/i.test(m.text()))errors.push(m.text())});
  const grades=new Set();
  await p.addInitScript(()=>{localStorage.setItem('mm.v1.settings',JSON.stringify({quality:'low',attract:false}));Object.defineProperty(window,'__app',{set(a){window.app=a;a.frame=()=>{}},get(){return window.app}})});
  await p.goto('file://'+require('path').resolve('Multiverse-Mayhem-3.2.1.html')+'#menu');
  await p.waitForSelector('.featured',{timeout:150000});
  for(const id of ['volcano','shrine','court','summit','mesa','grass','valley']){
    const result=await p.evaluate(id=>{
      const v=app.view,a=v.arena; a.landscape(id);
      const grade=()=>[a.sun.color.getHex(),a.scene.fog.color.getHex(),a.scene.fog.density,a.hemi.intensity].join('/');
      const before=grade();
      a.applyMood();
      if(before!==grade())throw Error('Lighting accumulates on '+id);
      const covers=a.field?.covers||a.covers;
      const cv=covers.map(c=>[c.base.x,c.base.z,1]);
      const broken={t:5,cv:cv.map(()=>null),broken:cv.map(()=>1),scars:[[1,-1,0,2.5,1],[2,2,0,1.7,0]]};
      a.update(.05,{...broken,station:{index:0,phase:id==='court'?'ready':'active',progress:.52}},v.camera.position);
      const ok=covers.every(c=>!c.holder.visible&&c.rubble.visible)&&a.damage.marks.size===2;
      v.camera.position.set(0,7,17);v.camera.lookAt(0,2,0);
      if(id==='court'){
        const fx=v.vfx;
        fx.setDetail(5,1);
        const low=fx.detail;
        fx.setDetail(2,1);
        if(!(low<fx.detail))throw Error('Five-player budget');
        for(let i=0;i<30;i++)fx.impacts.add(0,2,0,'#ffdb89',2,1);
        fx.impacts.update(.02,v.camera);
        const mesh=fx.impacts.mesh;
        if(mesh.geometry.drawRange.count!==12*16*3)throw Error('Pool cap');
        fx.impacts.update(.8,v.camera);
        if(mesh.visible)throw Error('Expired effect');
        fx.hitFx({x:0,y:2,z:0,kind:'melee',dmg:36,heavy:true});
        fx.impacts.update(.04,v.camera);
        if(!mesh.visible||!mesh.geometry.attributes.position.array.every(Number.isFinite))throw Error('Hit effect');
        const buf=mesh.geometry.attributes.position.array.slice();
        fx.impacts.update(0,v.camera);
        if(!buf.every((x,i)=>x===mesh.geometry.attributes.position.array[i]))throw Error('Paused effects');
      }
      v.renderer.render(v.scene,v.camera);
      const image=v.renderer.domElement.toDataURL('image/jpeg',.86);
      a.update(.05,{t:6,cv,scars:[]},v.camera.position);
      v.vfx.clear();
      if(v.vfx.impacts.mesh.visible)throw Error('Replay reset');
      return [before,ok,covers.length,a.damage.marks.size===0&&covers.every(c=>c.holder.visible&&!c.rubble.visible),image];
    },id);
    grades.add(result.shift());const image=result.pop();assert.deepEqual(result,[true,{volcano:6,shrine:6,court:4,summit:8,mesa:6,grass:0,valley:8}[id],true]);
    if(process.env.SHOTS)require('fs').writeFileSync(process.env.SHOTS+'/'+id+'25.jpg',Buffer.from(image.split(',')[1],'base64'));
    console.log(id,'break and reset OK');
  }
  assert.equal(grades.size,7);assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
