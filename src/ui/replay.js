import {h,select,fmtTime} from './dom.js';
import {Session} from '../game/session.js';
import {DT} from '../sim/util.js';
import {reelClips} from '../sim/highlights.js';

export async function replay(app,result,start,back,reel){
  const rp=result.replay, duration=result.summary.duration;
  const clips=reelClips(result.highlights,duration);
  app.endSession();
  app.audio.start();
  app.mode='loading';
  const token=app.loadToken={};
  app.show(h('div',{class:'loading'},'Preparing replay…'));
  await app.view.preload(rp.slots.map(x=>x.def)).catch(()=>{});
  if(app.loadToken!==token)return;
  const room=app.net?.startReplay?.(result);
  app.mode='replay';
  app.audio.setField(rp.settings.arena);
  app.audio.scene('fight');
  const s=app.session=new Session({...rp,view:app.view,audio:app.audio,replay:{inputs:rp.inputs},
    hudSettings:app.hudSettings(),onSimEvent:room?.onEvent,beforeDraw:room?.send});
  const state=s.playback={duration,paused:false,speed:1,camera:-1,clean:false,cut:0,label:''};
  let index=-1, checked=false;
  const btn=(text,fn,title=text)=>h('button',{class:'btn small',onclick:fn,title},text);
  const pause=btn('Pause',toggle,'Play or pause (Space)');
  const clock=h('span',{class:'kbd'});
  const status=h('span',{class:'replay-note',role:'status'});
  const clean=btn('Hide HUD',()=>{
    state.clean=!state.clean;
    clean.textContent=state.clean?'Show HUD':'Hide HUD';
  });
  const seek=h('input',{type:'range',min:0,max:rp.steps,step:1,value:0,'aria-label':'Replay position',
    oninput:()=>{clock.textContent=fmtTime(+seek.value*DT)},onchange:()=>jump(+seek.value*DT)});
  const camera=select([[-1,'Director'],[-2,'Wide'],...result.summary.names.map((n,i)=>[i,(i+1)+' · '+n])],-1,
    v=>{state.camera=+v;applyCamera()}, {'aria-label':'Camera'});
  function applyCamera(){
    const d=app.view.director;
    d.shakeScale=app.settings.shake;
    d.playerCam=state.camera!==-1;
    d.follow=state.camera>=0?state.camera:-1;
    d.chaseInit=false;d.snapNext=true;
  }
  function jump(t,clip=-1){
    index=clip;
    state.cut++;checked=false;
    room?.cut();
    s.seek(Math.max(0,Math.min(duration,t)));
    app.view.poseCut=true;
    applyCamera();
    sync();
  }
  function playClip(i){
    s.paused=false;
    jump(clips[i].t0,i);
  }
  function toggle(){
    if(s.match.done){s.paused=false;jump(0)}
    else if(s.paused&&index>=0&&s.match.time>=clips[index].t1)playClip(0);
    else s.paused=!s.paused;
    sync();
  }
  function step(n){s.paused=true;jump(s.match.time+n*DT)}
  function skip(n){jump(s.match.time+n)}
  function leave(){
    app.endSession();app.mode='menu';
    if(room)room.leave();
    else app.resultsScreen(result,back);
  }
  const reelBtn=btn('Highlights',()=>index<0?playClip(0):jump(s.match.time));
  const markers=clips.map((c,i)=>h('button',{class:'cue',title:c.label+' · '+fmtTime(c.peak),
    'aria-label':c.label,style:{left:100*c.peak/duration+'%'},onclick:()=>playClip(i)}));
  function sync(){
    const t=s.match.time,c=clips[index];
    if(c && t>=c.t1 && !s.paused){
      if(index+1<clips.length)return playClip(index+1);
      s.paused=true;
    }
    state.paused=s.paused||s.match.done;
    state.label=c?('Highlight '+(index+1)+' / '+clips.length+' · '+c.label):'Full replay';
    s.speed=state.speed*(c&&Math.abs(t-c.peak)<.38?.45:1);
    if(!seek.matches(':active'))seek.value=s.step;
    clock.textContent=fmtTime(t)+' / '+fmtTime(duration);
    pause.textContent=state.paused?'Play':'Pause';
    reelBtn.textContent=c?'Full replay':'Highlights';
    if(!checked)status.textContent=state.label;
    if(s.match.done&&!checked){
      checked=true;
      const a=s.match.summary(),b=result.summary;
      const same=a.winner===b.winner&&a.wins.join()===b.wins.join()&&Math.abs(a.duration-b.duration)<1e-6&&a.stats.every((x,i)=>Math.abs(x.dmgDealt-b.stats[i].dmgDealt)<1e-6);
      status.textContent=same?'Replay verified':'Result differs from original';
    }
  }
  app.show(h('div',{class:'rbar live review'},
    h('div',{class:'row'},h('b',{},room?'Room replay':'Replay'),clock,status),
    h('div',{class:'scrub'},seek,markers),
    h('div',{class:'row'},pause,btn('−5s',()=>skip(-5)),btn('+5s',()=>skip(5)),
      btn('−1f',()=>step(-1),'Previous frame (comma)'),btn('+1f',()=>step(1),'Next frame (period)'),
      select([.25,.5,1,1.5,2,4].map(x=>[x,x+'×']),1,v=>{state.speed=+v;sync()},{'aria-label':'Replay speed'}),
      camera,clips.length?reelBtn:null,clean,btn(room?'Back to lobby':'Back to results',leave))),
    {ingame:true,back:leave,key:e=>{
      if(e.target.tagName==='SELECT')return false;
      const fn=({Space:toggle,Comma:()=>step(-1),Period:()=>step(1),ArrowLeft:()=>skip(-5),ArrowRight:()=>skip(5)})[e.code];
      if(fn){fn();return true}
    }});
  app.screenTick=sync;
  applyCamera();
  if(reel&&clips.length)playClip(0);
  else if(start>0)jump(start);
  else sync();
}
