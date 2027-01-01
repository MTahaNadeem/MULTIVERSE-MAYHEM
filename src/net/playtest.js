// Room-local, bounded samples. Never export invites, peer IDs or career stats.
import {h} from '../ui/dom.js';

export function playtest(room,host) {
  let elapsed=0,frames=0,worst=0;
  const history=new Map();
  function add(peer,data) {
    if(!Array.isArray(data)||data.length!==3||!data.every(Number.isFinite))return;
    const [fps,ms,rtt]=data;
    if(fps<0||fps>1000||ms<0||ms>60000||rtt< -1||rtt>60000)return;
    if(!history.has(peer)){
      if(history.size>=32)history.delete(history.keys().next().value);
      history.set(peer,[]);
    }
    const rows=history.get(peer);
    rows.push(data);
    if(rows.length>600)rows.shift();
  }
  if(host)room.onMetrics=add;
  function frame(dt) {
    if(!(dt>0&&dt<60)||document.hidden)return;
    elapsed+=dt;frames++;worst=Math.max(worst,dt);
    if(elapsed<1)return;
    const sample=[Math.round(frames/elapsed),Math.round(worst*1000),room.rtt??-1];
    elapsed=frames=worst=0;
    if(host)add('host',sample);
    else room.presence({metrics:sample});
  }
  function rows(){
    return room.peers().map((p,i)=>{
      const samples=history.get(p.isMe?'host':p.peer)||[];
      const values=k=>samples.map(s=>s[k]).filter(n=>n>=0).sort((a,b)=>a-b);
      const median=a=>a[Math.floor(a.length/2)]??null;
      const fps=values(0),ping=values(2);
      return {player:p.isMe?'Host':p.presence.mmp?.name||'Guest '+i,samples:samples.length,
        fps:median(fps),lowFPS:fps[0]??null,worstFrameMs:values(1).at(-1)??null,
        pingMs:median(ping),peakPingMs:ping.at(-1)??null,reconnects:p.reconnects||0};
    });
  }
  function panel(){
    const output=h('div',{class:'test-table'});
    function refresh(){
      const data=rows();
      const table=h('table',{},h('thead',{},h('tr',{},['Player','Samples','FPS','Low FPS','Worst ms','Ping ms','Peak ms','Rejoins'].map(x=>h('th',{},x)))),
        h('tbody',{},data.map(r=>h('tr',{},Object.values(r).map(x=>h('td',{},String(x??'—')))))));
      output.replaceChildren(h('p',{class:'sub'},data.filter(r=>r.samples>=60).length+' / 5 players with at least 60 samples'),table);
    }
    const details=h('details',{class:'panel playtest'},h('summary',{},'Five-player performance report'),
      h('p',{class:'sub'},'Play for at least one minute. Each active game window reports about once a second. FPS and ping show medians. Low FPS is the slowest sample. Host ping uses the slowest guest. The report keeps up to 600 samples per connected player.'),
      output,h('button',{class:'btn small',onclick:()=>{
        const url=URL.createObjectURL(new Blob([JSON.stringify({version:'3.2.1',time:new Date().toISOString(),players:rows()},null,2)],{type:'application/json'}));
        h('a',{href:url,download:'Mayhem-playtest.json'}).click();
        setTimeout(()=>URL.revokeObjectURL(url),2000);
      }},'Export report'));
    details.ontoggle=refresh;
    return details;
  }
  return {frame,rows,panel};
}
