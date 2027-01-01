import assert from 'node:assert/strict';
import {competitive,rankedIssue,scoreRows} from '../src/game/ranked.js';
import {award,decode,card,rank} from '../src/game/career.js';

const legacy={v:1,heroes:{hero:900},history:[],seen:[],games:8,wins:4,rating:90,peak:105};
const p=decode(legacy);
assert.equal(p.rankGames,0);
assert.equal(p.rating,90);
assert.equal(p.heroes.hero,900);

for(const format of competitive){
  const n=({'1v1':2,'2v2':4,ffa3:3,ffa4:4})[format]||5;
  const players=Array.from({length:n-1},(_,i)=>({peer:'p-'+i}));
  const slots=[{who:'h:kbA'},...players.map(x=>({who:x.peer}))];
  const cfg={format,mode:'balanced',slots};
  assert.equal(rankedIssue(cfg,players),'');
  assert(rankedIssue({...cfg,format:'coop'},players));
  assert(rankedIssue({...cfg,mode:'chaos'},players));
  players[0].offline=true;assert(rankedIssue(cfg,players));players[0].offline=false;
  for(const who of ['a','h:kbA','h:pad','unknown']){
    slots[1].who=who;assert(rankedIssue(cfg,players));
  }
}
const rows=[{who:'h',id:'hero',won:true,kos:2,combo:7,damage:920},
  {who:'a1',id:'ally',won:true},...['b','c','d'].map(who=>({who,id:'hero',won:false}))];
const looks=new Map(rows.map((r,i)=>[r.who,{rating:[90,500,340,350,360][i]}]));
scoreRows(rows,looks);
assert.deepEqual(rows.map(r=>r.delta),[33,19,-12,-12,-13]);
const result={key:'season1',ranked:true,mode:'Squads',rows};
assert.equal(award(p,result,'h').delta,33);
assert.equal(award(p,result,'h'),undefined);
assert.equal(award(p,result,'guest'),undefined);
assert.equal(rank(p.rating),'Silver');
assert.deepEqual(p.rankHeroes.hero,{games:1,wins:1,kos:2,damage:920});
assert.equal(p.rankCombo,7);
assert.equal(p.rankBest,1);
award(p,{...result,key:'casual',ranked:false},'b');
assert.equal(p.rankStreak,1);
assert.equal(p.rating,123);
award(p,{...result,key:'loss'},'b');
assert.equal(p.rating,111);
assert.equal(p.rankStreak,0);
assert.equal(p.rankGames,2);
assert.deepEqual(decode(JSON.parse(JSON.stringify(p))),p);
assert.equal(card(p).rankWins,1);
assert.equal(award(p,{...result,key:'bad',rows:[{...rows[0],delta:999}]},'h'),undefined);
const novice=decode({...legacy,rating:0});
assert.equal(award(novice,result,'b').delta,0);
assert.equal(novice.rankGames,1);
console.log('Ranked eligibility, opponent strength, score floor, legacy saves, stats and duplicate results passed');

// Run the real series logic for every eligible bracket, including three
// different lobby sizes for free-for-all.
const {series}=await import('../src/net/modes.js');
for(const format of competitive){
  const n=({'1v1':2,'2v2':4,ffa3:3,ffa4:4})[format]||5;
  const slots=Array.from({length:n},(_,i)=>({
    id:'hero'+i,who:i?'p-'+i:'h:kbA',
    team:['tag','squads','2v2'].includes(format)?Number(i>=2):i
  }));
  const tournament=series({format,slots,bestOf:3},[]);
  let winners;
  for(let i=0;i<5&&!winners;i++){
    const bout=tournament.next();
    winners=tournament.finish(0,bout.slots.map(()=>.7));
  }
  assert(winners.length>0&&winners.length<n);
  const profiles=slots.map(()=>decode(legacy));
  const cards=new Map(slots.map((s,i)=>[s.who,card(profiles[i])]));
  const scores=scoreRows(slots.map(s=>({...s,won:winners.some(w=>w.who===s.who)})),cards);
  for(const [i,profile] of profiles.entries()){
    const receipt={key:format,ranked:true,mode:format,rows:scores};
    const entry=award(profile,receipt,slots[i].who);
    assert.equal(entry.delta,entry.won?25:-10);
    assert.equal(decode(profile).rankGames,1);
    assert.equal(award(profile,receipt,slots[i].who),undefined);
  }
}
console.log('All nine competitive formats passed series scoring and save checks');
