const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const {forecastCode}=await import('../src/data/climate.js');
 const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--enable-unsafe-swiftshader']});
 try{
  const p=await b.newPage({viewport:{width:960,height:560}});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-450))});
  await p.addInitScript(()=>{localStorage.setItem('mm.v1.settings',JSON.stringify({quality:'low',attract:false}));Object.defineProperty(window,'__app',{set(a){window.app=a;a.frame=()=>{}},get(){return window.app}})});
  await p.goto('file://'+require('path').resolve('Multiverse-Mayhem-3.2.1.html')+'#menu');
  await p.waitForSelector('.featured',{timeout:150000});
  const wx=forecastCode({seed:0,mood:'day',weather:'Dynamic'});
  for(const [id,kind] of Object.entries({grass:1,summit:2,mesa:4,volcano:3,shrine:0,court:4,valley:0})){
    const images=await p.evaluate(({id,wx,kind})=>{
      const v=app.view,a=v.arena;
      a.landscape(id);
      v.camera.position.set(0,4,15);v.camera.lookAt(0,3,0);
      const sample=(t,scale=1)=>{
        a.update(.025,{wx,t},v.camera.position,scale);
        v.aimSun(v.camera.position);
        return [a.sun.color.getHex(),a.scene.fog.color.getHex(),a.scene.fog.density,a.climate.night,a.weather.u.strength.value,a.weather.mesh.visible].join('/');
      };
      const render=()=>{
        v.renderer.render(v.scene,v.camera);
        return v.renderer.domElement.toDataURL('image/jpeg',.9);
      };
      const day=sample(0);
      if(a.weather.mesh.visible||a.climate.night)throw Error('Daylight');
      const clear=render();
      const storm=sample(14);
      if(!a.weather.mesh.visible||a.weather.u.typeId.value!==kind||storm===day)throw Error('Missing '+id);
      const wet=render(),count=a.weather.mesh.geometry.instanceCount;
      if(sample(14,.6)!==storm||a.weather.mesh.geometry.instanceCount>=count)throw Error('Quality');
      const night=sample(48);
      if(night===day||a.climate.night!==1)throw Error('Moonlight');
      const dark=render();
      if(sample(14)!==storm||sample(0)!==day)throw Error('Seek');
      a.endWeather();
      if(a.weather.mesh.visible||a.moodName!=='gold'||a.sky.material.uniforms.uNight.value)throw Error('Reset');
      return {clear,wet,dark};
    },{id,wx,kind});
    assert.equal(new Set(Object.values(images)).size,3);
    if(process.env.SHOTS)for(const [name,data] of Object.entries(images))
      require('fs').writeFileSync(process.env.SHOTS+'/'+id+'-'+name+'.jpg',Buffer.from(data.split(',')[1],'base64'));
    console.log(id,'day, storm, night, seeking and reset passed');
    assert.deepEqual(errors,[]);
  }
  await p.emulateMedia({reducedMotion:'reduce'});
  assert(await p.evaluate(wx=>{
    const a=app.view.arena;a.syncWeather({wx,t:14});
    return !a.weather.mesh.visible&&a.climate.strength===1;
  },wx));
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
