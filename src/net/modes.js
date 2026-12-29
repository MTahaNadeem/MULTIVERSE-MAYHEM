// A private-room series keeps lobby assignments separate from the active bout.
const solo=()=>[0,1,2,3,4], sides=()=>[0,0,1,1,1];
export const PRIVATE={
  pairs:{label:'Rotating 2v2',teams:solo,help:'Five bouts. Everyone sits out once and partners with each friend once. Most wins takes the series.'},
  squads:{label:'2v3 Team Battle',teams:sides,help:'The pair gets 50% extra health to face the trio.'},
  hill:{label:'King of the Hill',teams:solo,help:'Hold the gold circle alone for 15 seconds in total. Contested time does not count. Most time wins at the bell.'},
  last:{label:'Last Man Standing',teams:solo,help:'One life. Stay inside the shrinking safe zone or lose health.'},
  waves:{label:'Survival Waves',teams:()=>[0,0,0,0,0],help:'Five allies face three increasingly strong waves. Surviving heroes recover 25% between waves. Fallen heroes return at 25%.'},
  random:{label:'Random Character',teams:solo,help:'The host draws five different fighters when the match starts.'},
  onehit:{label:'One-Hit Knockout',teams:solo,help:'One clean damaging hit eliminates a fighter. Guard, parry and shields still work.'},
  tag:{label:'Tag Team',teams:sides,help:'Automatic relay. One fighter per team duels. After a loss the next teammate tags in. Winners keep remaining health. The pair gets 50% extra health.'},
  custom:{label:'Custom Match',teams:solo,help:'Choose health, damage, time, combat settings and rounds.'},
  raid:{label:'Boss Raid',teams:()=>[0,0,0,0,0,1],boss:true,help:'Five heroes against an AI boss. At 70% and 35% health it gains power and fires a shockwave.'},
  cup:{label:'Private Tournament',teams:solo,help:'Five-player single elimination. Opening duel, two semifinals, then a final. Waiting players watch.'}
};
export function series(c,deck){
  const seats=c.slots.map((s,i)=>({...s,index:i}));
  const mode=c.format, queue=seats.slice(), points=seats.map(()=>0), carry=seats.map(()=>1);
  const teams=[seats.slice(0,2),seats.slice(2)];
  let turn=0,active;
  function next(){
    const rule=PRIVATE[mode];
    let slots=seats, label=rule?.label, bestOf=c.bestOf, roundTime=90;
    if(['pairs','last','waves','tag','cup','raid'].includes(mode))bestOf=1;
    if(mode==='random')slots=seats.map((s,i)=>({...s,id:deck[i]}));
    if(mode==='pairs'){
      slots=[1,4,2,3].map((k,i)=>({...seats[(k+turn)%5],team:i>>1}));
      label+=' · '+(turn+1)+'/5 · wins '+points.join(' / ');
    }
    if(mode==='cup'){
      slots=queue.splice(0,2).map((s,team)=>({...s,team}));
      label=['Opening duel','Semifinal 1','Semifinal 2','Final'][turn]+' · Tournament';
    }
    if(mode==='tag'){
      slots=teams.map((line,team)=>({...line[0],team}));
      label+=' · remaining '+teams.map(line=>line.length).join(' vs ');
    }
    if(mode==='waves'){
      label+=' · '+(turn+1)+'/3';
      slots=[...seats,...Array.from({length:turn+1},(_,i)=>({id:deck[turn*3+i],team:1,who:'a',difficulty:['normal','hard','expert'][turn]}))];
    }
    if(mode==='custom')roundTime=c.seconds;
    active=slots.map(s=>{
      let handicap;
      if(['tag','squads'].includes(mode)&&s.team===0)handicap={hp:1.5};
      if(mode==='custom')handicap={hp:c.health,power:c.damage};
      if(mode==='raid'&&s.team===1)handicap={hp:6,power:1.5,size:1.45};
      if(mode==='waves'&&s.team===1)handicap={hp:1.6+turn*.3,power:1+turn*.18};
      return {...s,handicap};
    });
    const startHP=active.map(s=>carry[s.index]??1);
    return {slots:active,label,bestOf,roundTime,startHP};
  }
  function finish(winner,hp){
    turn++;
    if(mode==='pairs'){
      for(const s of active)if(s.team===winner)points[s.index]++;
      if(turn<5)return null;
      return seats.filter(s=>points[s.index]===Math.max(...points));
    }
    if(mode==='cup'){queue.push(active[winner]);if(queue.length>1)return null}
    if(mode==='tag'){
      teams[1-winner].shift();
      carry[active[winner].index]=Math.max(.01,hp[winner]);
      if(teams[1-winner].length)return null;
      return seats.filter(s=>s.team===winner);
    }
    if(mode==='waves'&&winner===0&&turn<3){
      seats.forEach((s,i)=>carry[i]=Math.min(1,hp[i]+.25));return null;
    }
    return active.filter(s=>s.team===winner);
  }
  return {next,finish};
}
