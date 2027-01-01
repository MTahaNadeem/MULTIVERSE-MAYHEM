import {openCheckpoint,checkpoint} from './checkpoint.js';
// One local career. The host reports the outcome, never a replacement save or XP total.
export const KEY='mm.career.1';
export const icons=['◆','♛','★','☀','♞','⚡','☯','♜'];
export const gear=['Original','Brawler wraps','Champion armour'];
export const colors=['Original','Ember','Ocean','Jade','Royal gold'];
export const poses=['Signature','Challenge','Guard','Entrance'];
export const level=xp=>1+Math.floor(xp/250);
export const rank=rating=>['Bronze','Silver','Gold','Platinum','Diamond'][Math.min(4,Math.floor(rating/100))];
export const mastery=xp=>1+Math.floor(xp/150);
export const number=(x,max=99999999)=>Number.isSafeInteger(x)&&x>=0?Math.min(x,max):0;
export const title=s=>typeof s==='string'?s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,20):'';
export const fresh=()=>({v:1,name:'',avatar:0,gear:0,color:0,pose:0,xp:0,wins:0,games:0,streak:0,best:0,peak:0,rating:0,kos:0,damage:0,combo:0,rankGames:0,rankWins:0,rankStreak:0,rankBest:0,rankDamage:0,rankKos:0,rankCombo:0,rankHeroes:{},heroes:{},history:[],seen:[]});
export const requirements={gear:[0,100,500],color:[0,0,0,250,750],pose:[0,0,100,500]};
export function card(p={}){
  const xp=number(p?.xp), out={xp,rankGames:number(p?.rankGames),rankWins:number(p?.rankWins),rating:number(p?.rating),wins:number(p?.wins),avatar:number(p?.avatar,icons.length-1)};
  for(const [key,steps] of Object.entries(requirements)){
    const i=number(p?.[key],steps.length-1);
    out[key]=xp>=steps[i]?i:0;
  }
  return out;
}
export const badges=p=>[
  ['First blood','Win a match',p.wins>=1],['Hat trick','Win three in a row',p.best>=3],
  ['Finisher','Score 10 knockouts',p.kos>=10],['Specialist','Reach mastery 5',Object.values(p.heroes).some(x=>x>=600)],
  ['Explorer','Use five different fighters',Object.keys(p.heroes).length>=5],['Contender','Earn Silver in private rooms',p.peak>=100]
];
export function decode(raw){
  if(raw?.v!==1||!Array.isArray(raw.history)||!Array.isArray(raw.seen)||!raw.heroes)throw Error('Invalid career');
  const p=fresh();
  for(const k in p)if(typeof p[k]==='number')p[k]=number(raw[k]);
  if(p.wins>p.games||p.streak>p.best||p.best>p.wins)throw Error('Invalid statistics');
  Object.assign(p,card(raw),{name:title(raw.name)});
  for(const [id,xp] of Object.entries(raw.heroes).slice(0,128))if(validId(id))p.heroes[id]=number(xp);
  if(p.rankWins>p.rankGames||p.rankGames>p.games||p.rankStreak>p.rankBest||p.rankBest>p.rankWins)throw Error('Invalid ranked totals');
  for(const [id,r] of Object.entries(raw.rankHeroes||{}).slice(0,128)){
    if(validId(id)&&number(r?.games))p.rankHeroes[id]={games:number(r.games),wins:number(r.wins,r.games),damage:number(r.damage),kos:number(r.kos)};
  }
  p.seen=raw.seen.filter(x=>typeof x==='string'&&x.length<=64).slice(0,128);
  p.history=raw.history.filter(r=>r&&validId(r.id)).slice(0,50).map(r=>({
    id:r.id,ranked:r.ranked===true,won:r.won===true,mode:title(r.mode),at:number(r.at,9e12),xp:number(r.xp),kos:number(r.kos),damage:number(r.damage),delta:Math.max(-20,Math.min(33,Number(r.delta)||0))
  }));
  return p;
}
function validId(id){return typeof id==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(id)&&!Object.hasOwn(Object.prototype,id)}
let memory, revision=0;
function mirror(){
  try {
    localStorage.setItem(KEY,JSON.stringify(memory));
    localStorage.setItem(KEY+'.revision',String(revision));
    return true;
  }catch{return false}
}
export async function restoreCareer(){
  const backup=await openCheckpoint().catch(()=>null);
  let local;
  try {
    local=decode(JSON.parse(localStorage.getItem(KEY)));
    revision=number(Number(localStorage.getItem(KEY+'.revision')),9e15);
  }catch{}
  if(backup && (!local || backup.revision>revision)){
    try {
      memory=decode(backup.profile);
      revision=backup.revision;
      mirror();
      return 'Career recovered from the browser backup.';
    }catch{}
  }
  memory=local||fresh();
  if(local&&(!backup||revision>backup.revision))save(local);
  return local||!backup ? '' : 'Could not restore your career. Import a backup.';
}
export function career(){
  if(!memory)try{memory=decode(JSON.parse(localStorage.getItem(KEY)))}catch{memory=fresh()}
  return memory;
}
export function save(p){
  memory=decode(p);
  revision=Math.max(Date.now(),revision+1);
  const local=mirror();
  return checkpoint(memory,revision,local)||local;
}
export function award(p,receipt,who){
  if(!receipt||typeof receipt.key!=='string'||receipt.key.length>64||p.seen.includes(receipt.key)||!Array.isArray(receipt.rows))return;
  const r=receipt.rows.find(row=>row?.who===who);
  if(!r||!validId(r.id)||typeof r.won!=='boolean')return;
  const won=r.won,kos=number(r.kos,100),damage=number(r.damage,1000000);
  const xp=100+(won?75:0)+Math.min(kos,5)*10;
  const ranked=receipt.ranked===true;
  let delta=0;
  if(ranked){
    if(!Number.isInteger(r.delta)||(won?(r.delta<17||r.delta>33):(r.delta>0||r.delta< -18)))return;
    delta=Math.max(-p.rating,r.delta)||0;
    p.rankGames++;p.rankWins+=Number(won);
    p.rankStreak=won?p.rankStreak+1:0;
    p.rankBest=Math.max(p.rankBest,p.rankStreak);
    p.rankDamage+=damage;p.rankKos+=kos;
    p.rankCombo=Math.max(p.rankCombo,number(r.combo,999));
    const stats=p.rankHeroes[r.id]??={games:0,wins:0,damage:0,kos:0};
    stats.games++;stats.wins+=Number(won);stats.damage+=damage;stats.kos+=kos;
  }
  p.rating+=delta;p.peak=Math.max(p.peak,p.rating);p.xp+=xp;p.games++;p.wins+=Number(won);p.kos+=kos;p.damage+=damage;
  p.streak=won?p.streak+1:0;p.best=Math.max(p.best,p.streak);
  p.combo=Math.max(p.combo,number(r.combo,999));
  p.heroes[r.id]=(p.heroes[r.id]||0)+xp;
  p.seen=[receipt.key,...p.seen].slice(0,128);
  const entry={ranked,at:Date.now(),mode:title(receipt.mode),id:r.id,won,kos,damage,xp,delta};
  p.history=[entry,...p.history].slice(0,50);
  return entry;
}
export function collect(rows,lineup,s){
  lineup.forEach(({who,id},i)=>{
    if(!who||who==='a')return;
    const r=rows.find(x=>x.who===who)||{who,id,kos:0,damage:0,combo:0};
    if(!rows.includes(r))rows.push(r);
    r.kos+=s.kos?.[i]||0;r.damage+=Math.round(s.stats[i].dmgDealt);
    r.combo=Math.max(r.combo,s.stats[i].maxCombo);
  });
}
export function record(receipt,who){
  const p=career(),entry=award(p,receipt,who);
  if(entry)return {...entry,saved:save(p)};
}
