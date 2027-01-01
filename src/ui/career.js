import {h,toast,field} from './dom.js';
import {store} from '../game/store.js';
import {career,save,decode,badges,level,rank,mastery,icons,gear,poses,colors,requirements,title} from '../game/career.js';

const button=(text,fn,cls='')=>h('button',{class:'btn '+cls,onclick:fn},text);
const bar=value=>h('div',{class:'career-track'},h('div',{style:{width:value+'%'}}));
const panel=(...items)=>h('section',{class:'panel'},...items);
const label=text=>h('p',{class:'label'},text);
const caption=text=>h('p',{class:'sub'},text);
export function standings(rows){
  return h('div',{class:'panel standings'},label('Room leaderboard  /  Ranked'),
    rows.sort((a,b)=>b.rating-a.rating||b.rankWins-a.rankWins||b.xp-a.xp).map((p,i)=>
      h('div',{},h('b',{},i+1+'   '+icons[p.avatar]+'  '+p.name),h('span',{},rank(p.rating)+' · '+p.rating),h('span',{},p.rankWins+' W · '+(p.rankGames-p.rankWins)+' L'))));
}
export function careerScreen(app,tab='Profile'){
  const p=career(),back=()=>app.home(),roster=store.roster(),refresh=()=>careerScreen(app,tab);
  const name=p.name||app.settings.nick||'Player';
  const persist=next=>{
    const ok=save(next);
    app.settings.nick=career().name;store.saveSettings(app.settings);
    refresh();if(!ok)toast('Storage unavailable. Export your save before leaving.');
  };
  const tabs=['Profile','Ranked','Locker','Mastery','Badges','History'];
  const content=[];
  if(tab==='Profile'){
    const input=h('input',{maxlength:20,value:name,'aria-label':'Player name'});
    const avatars=h('div',{class:'row'});
    let chosen=p.avatar;
    icons.forEach((icon,i)=>avatars.append(button(icon,()=>{
      chosen=i;[...avatars.children].forEach((b,j)=>b.classList.toggle('hot',j===i));
    },i===chosen?'hot':'')));
    const transfer=h('input',{type:'file',accept:'.json',hidden:true,onchange:async()=>{
      try{
        const file=transfer.files[0];if(!file)return;
        if(file.size>150000)throw Error();
        const data=decode(JSON.parse(await file.text()));
        if(confirm('Replace this career with '+(data.name||'Player')+' at level '+level(data.xp)+'?'))persist(data);
      }catch{toast('Could not read this career save.')}
      transfer.value='';
    }});
    content.push(h('div',{class:'career-stats'},[
      ['Matches',p.games],['Wins',p.wins],['Win rate',Math.round(100*p.wins/(p.games||1))+'%'],['Streak',p.streak],['Best streak',p.best],['Knockouts',p.kos],['Best combo',p.combo],['Damage',p.damage.toLocaleString()]
    ].map(([k,v])=>panel(label(k),h('strong',{},v)))),
    panel(field('Display name',input),label('Avatar'),avatars,button('Save profile',()=>persist({...p,name:title(input.value)||'Player',avatar:chosen}),'hot')),
    panel(label('Save data'),caption('Wait for the saved checkmark before closing. Export before changing devices or updating the game.'),
      h('div',{class:'row'},button('Export save',()=>{
        const url=URL.createObjectURL(new Blob([JSON.stringify(p)],{type:'application/json'}));
        h('a',{href:url,download:'Mayhem-career.json'}).click();setTimeout(()=>URL.revokeObjectURL(url),2000);
      }),button('Import save',()=>transfer.click()),transfer)));
  }
  if(tab==='Locker'){
    content.push(caption('Equip one set for all fighters. Gear and colours are cosmetic. Your friends see them in battle.'));
    for(const [key,heading,options] of [['gear','Outfit',gear],['color','Colour',colors],['pose','Victory pose',poses]]){
      content.push(panel(label(heading),h('div',{class:'row'},options.map((text,i)=>{
        const cost=requirements[key][i],locked=p.xp<cost;
        const b=button(text+(locked?'  ·  '+cost+' XP':''),()=>persist({...p,[key]:i}),i===p[key]?'hot':'');
        b.disabled=locked;b.dataset.item=key+i;return b;
      }))));
    }
  }
  if(tab==='Mastery')content.push(caption('Every 150 fighter XP adds a mastery level.'),
    h('div',{class:'career-grid'},roster.map(d=>{
      const xp=p.heroes[d.id]||0;
      return panel(h('div',{class:'row'},app.face(d,'small'),h('b',{},d.name)),caption('Mastery '+mastery(xp)+'   ·   '+xp+' XP'),bar(xp%150/1.5));
    })));
  if(tab==='Badges')content.push(h('div',{class:'career-grid'},badges(p).map(([n,how,done])=>
    panel(label(done?'★  Earned':'Locked'),h('h3',{},n),caption(how)))));
  if(tab==='Ranked'){
    const rate=(wins,games)=>games?Math.round(100*wins/games)+'%':'—';
    const next=(Math.floor(p.rating/100)+1)*100;
    const recent=p.history.filter(r=>r.ranked).slice(0,10);
    content.push(panel(label('Private ladder'),h('h2',{},rank(p.rating)+' · '+p.rating),
      bar(p.rating>=400?100:p.rating%100),
      caption((p.rating>=400?'Highest division':(next-p.rating)+' points to '+rank(next))+'   /   Peak '+p.peak),
      caption('Choose Ranked in a private room. Wins against stronger opponents earn more points. Casual games leave your rank unchanged.')),
      h('div',{class:'career-stats'},[
        ['Record',p.rankWins+' W · '+(p.rankGames-p.rankWins)+' L'],['Win rate',rate(p.rankWins,p.rankGames)],
        ['Win streak',p.rankStreak],['Best streak',p.rankBest],['Knockouts',p.rankKos],
        ['Best combo',p.rankCombo],['Damage',p.rankDamage.toLocaleString()],['Damage per match',Math.round(p.rankDamage/(p.rankGames||1))]
      ].map(([k,v])=>panel(label(k),h('strong',{},v)))));
    if(recent.length)content.push(panel(label('Recent ranked results · newest first'),
      h('div',{class:'row'},recent.map(r=>h('b',{title:r.mode,style:{color:r.won?'#bce6ab':'#ffb79c'}},(r.won?'W +':'L ')+r.delta)))));
    const heroes=Object.entries(p.rankHeroes).sort((a,b)=>b[1].games-a[1].games);
    content.push(label('Ranked fighters'),heroes.length?h('div',{class:'career-grid'},heroes.map(([id,s])=>panel(
      h('h3',{},roster.find(d=>d.id===id)?.name||id),label(rate(s.wins,s.games)+' wins · '+s.games+' matches'),
      bar(100*s.wins/s.games),caption(s.kos+' KOs · '+s.damage.toLocaleString()+' damage')))):
      caption('Finish a ranked match to see your fighter breakdown here.'));
  }
  if(tab==='History')content.push(p.history.length?p.history.map(r=>
    panel(label(new Date(r.at).toLocaleString()+'   /   '+(r.ranked?'Ranked · ':'')+r.mode),h('h3',{},(r.won?'Win':'Loss')+'   ·   '+(roster.find(d=>d.id===r.id)?.name||r.id)),
      caption(r.kos+' KOs   ·   '+r.damage+' damage   ·   +'+r.xp+' XP'+(r.delta?'   ·   '+(r.delta>0?'+':'')+r.delta+' rating':'')))):caption('Complete a match to start your history.'));
  app.show(h('div',{class:'screen career'},
    h('div',{class:'top'},button('← Back',back,'ghost'),h('h2',{},icons[p.avatar]+'  '+name)),
    panel(label('Level '+level(p.xp)+'   /   '+p.xp+' XP   ·   '+rank(p.rating)+'   /   '+p.rating+' rating'),
      bar(p.xp%250/2.5),caption((250-p.xp%250)+' XP to next level   ·   Choose Ranked in a private room to change your rating.')),
    h('div',{class:'row'},tabs.map(t=>button(t,()=>careerScreen(app,t),t===tab?'hot':''))),content),{back});
}
