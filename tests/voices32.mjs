import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {FIGHTERS} from '../src/data/fighters.js';
import {VOICE_LINES,hasRecording} from '../src/data/voice-lines.js';
import {DialogueDirector} from '../src/game/dialogue.js';

const ids=FIGHTERS.map(d=>d.id), unique=new Set();
assert.deepEqual(Object.keys(VOICE_LINES),ids);
assert.deepEqual(ids.filter(id=>!hasRecording(id)),['sasuke']);
const cats=['intro','reply','taunt','lowHp','transform','ultimate','victory'];
for(const id of ids){
  const info={ids:['goku',id],teams:[0,1],seed:529};
  const host=new DialogueDirector(info),guest=new DialogueDirector(info);
  for(const [i,cat] of cats.entries()){
    const t=i*5+.014;
    host.say(1,cat,t,{force:true});
    const line=host.active(t)[0];
    assert.equal(line.text.en,VOICE_LINES[id][i]);
    assert(line.text.en.length);
    if(hasRecording(id)){
      assert.equal(line.clip,'fighters/'+id+'-'+i);
      const bytes=readFileSync('assets/sound/'+line.clip+'.mp3');
      unique.add(createHash('sha256').update(bytes).digest('hex'));
    }else assert.equal(line.clip,null);
    // Miss the initial packet, then receive the same update twice.
    const packet=JSON.parse(JSON.stringify(host.encode(t+.15)));
    guest.receive(packet);guest.receive(packet);
    assert.deepEqual(guest.active(t+.15),[line]);
    guest.receive(host.encode(t+3));
    assert.deepEqual(guest.lines,[]);
  }
}
assert.equal(unique.size,119);
for(let seed=1;seed<=100;seed++){
  const info={seed,ids:ids.slice(0,5),teams:[0,0,1,1,1]};
  const d=new DialogueDirector(info);
  d.onEvent({type:'introStart',t:0,dur:7});
  const [a,b]=d.lines;
  assert.notEqual(info.teams[a.side],info.teams[b.side]);
  assert(a.t+a.dur<=b.t);
  const replay=new DialogueDirector(info);
  replay.onEvent({type:'introStart',t:0,dur:7});
  assert.deepEqual(d.lines,replay.lines);
  for(const [type,cat,t] of [['lowHp','lowHp',9],['transformStart','transform',12],['ultimate','ultimate',15],['roundEnd','victory',18]]){
    d.onEvent({type,side:0,t,final:true,winners:[0],winner:0});
    assert.equal(d.active(t+1.4)[0].cat,cat);
  }
}
console.log('126 synced captions, 119 distinct recordings, 100 seeded openings and event sequences passed');
