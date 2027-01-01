// Dialogue director: turns combat events into short spoken lines (shown as speech bubbles and
// subtitles). Seeded from the match seed and event times, so a replay shows the same lines.
import { GENERIC, CONVERSATIONS, RIVALRIES, SIGNATURE, CATEGORY_RULES } from '../data/dialogue.js';

import { VOICE_LINES, hasRecording } from '../data/voice-lines.js';

const clips = {__proto__:null,intro:0, reply:1, counter:2, dodge:2, taunt:2, lowHp:3, comeback:3, transform:4, ultimate:5, victory:6, roundWin:6};
function voice(id, slot) {
  const en = VOICE_LINES[id]?.[slot];
  return typeof en === 'string' ? {clip:hasRecording(id)?'fighters/'+id+'-'+slot:null, text:{en}} : null;
}

function hashRng(a, b) {
  let h = (Math.imul(a | 0, 2654435761) ^ Math.imul(Math.round(b * 1000), 1597334677)) >>> 0;
  return () => { h = (h + 0x6d2b79f5) >>> 0; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class DialogueDirector {
  // info: { ids: [fighter id per side], teams: [team per side], seed }
  constructor(info) {
    this.info = info; this.lines = []; this.cool = new Map(); this.queue = [];
  }

  pick(side, cat, rng) {
    const id = this.info.ids[side];
    const sig = SIGNATURE[id]?.[cat];
    const pool = sig && sig.length && (rng() < 0.7 || !GENERIC[cat]) ? sig : GENERIC[cat];
    if (!pool || !pool.length) return null;
    return pool[Math.floor(rng() * pool.length)];
  }

  say(side, cat, t, opts = {}) {
    if (side == null || side < 0 || side >= this.info.ids.length) return;
    const rule = CATEGORY_RULES[cat==='reply'?'intro':cat] || { priority: 1, cooldown: 6, chance: 0.5 };
    const rng = hashRng(this.info.seed + side * 977 + cat.length * 31, t);
    if (!opts.force && rng() > rule.chance) return;
    const slot = clips[cat];
    const cue = voice(this.info.ids[side],slot);
    const key = side + ':' + (cue ? slot : cat);
    if (!opts.force && (this.cool.get(key) ?? -99) > t) return;
    const text = cue?.text || opts.text || this.pick(side, cat, rng);
    if (!text) return;
    this.lines = this.lines.filter(l => l.t+l.dur>t);
    const start = Math.round((t+(opts.delay||0))*100)/100;
    if(cue){
      const conflict=this.lines.find(l=>l.clip && start<l.t+l.dur && start+2.35>l.t);
      if(conflict){
        if(conflict.priority>=rule.priority)return;
        this.lines.splice(this.lines.indexOf(conflict),1);
      }
    }
    // One caption per speaker.
    const cur = this.lines.find((l) => l.side === side && t < l.t + l.dur);
    if (cur && (cur.priority > rule.priority || (cur.clip && !cue))) return;
    if (cur) this.lines.splice(this.lines.indexOf(cur), 1);
    const busy = this.lines.filter((l) => t < l.t + l.dur);
    if (busy.length >= 2) {
      const lowest=busy.reduce((a,b)=>a.priority<b.priority?a:b);
      if(lowest.priority>=rule.priority)return;
      this.lines.splice(this.lines.indexOf(lowest),1);
    }
    const words = (text.en || '').split(' ').length;
    this.lines.push({ side, text, ...cue, t: start, dur: cue ? 2.35 : Math.min(4, 1.3 + words * 0.28), priority: rule.priority, cat });
    this.cool.set(key, t + (rule.cooldown || 0));
  }

  onEvent(e) {
    const t = e.t, I = this.info;
    switch (e.type) {
      case 'introStart': {
        const n = I.ids.length;
        const rng = hashRng(I.seed, 0.5);
        if(e.dur===0)break;
        if(n>=2 && I.ids.every(id=>VOICE_LINES[id])){
          const first=Math.floor(rng()*n);
          const opponents=I.teams.map((team,i)=>i).filter(i=>I.teams[i]!==I.teams[first]);
          const second=opponents[Math.floor(rng()*opponents.length)] ?? (first+1)%n;
          this.say(first,'intro',t,{force:true,delay:.3});
          if((e.dur??6.5)>3)this.say(second,'reply',t,{force:true,delay:2.65});
          break;
        }
        const rival = n === 2 && RIVALRIES.find((r) => (r.ids[0] === I.ids[0] && r.ids[1] === I.ids[1]) || (r.ids[0] === I.ids[1] && r.ids[1] === I.ids[0]));
        if (rival && rng() < 0.85) {
          const first = rival.ids[0] === I.ids[0] ? 0 : 1;
          this.say(first, 'convo', t, { force: true, text: rival.a, delay: 1.5 });
          this.say(1 - first, 'convo', t, { force: true, text: rival.b, delay: 3.6 });
        } else if (n === 2 && rng() < 0.55) {
          const c = CONVERSATIONS[Math.floor(rng() * CONVERSATIONS.length)];
          const first = rng() < 0.5 ? 0 : 1;
          this.say(first, 'convo', t, { force: true, text: c.a, delay: 1.5 });
          this.say(1 - first, 'convo', t, { force: true, text: c.b, delay: 3.6 });
        } else {
          const wide = 1.3, each = Math.max(0.8, ((e.dur || 6.5) - wide - 0.7) / n);
          for (let i = 0; i < n; i++) this.say(i, 'intro', t + 0.001 * i, { force: true, delay: wide + i * each + 0.15 });
        }
        break;
      }
      case 'ultimate': this.say(e.side, 'ultimate', t, { force: true }); break;
      case 'transformStart': this.say(e.side, 'transform', t, { force: true }); break;
      case 'counter': this.say(e.side, 'counter', t); break;
      case 'perfectDodge': this.say(e.side, 'dodge', t); break;
      case 'whiff': {
        // the fighter who was swung at mocks the miss, the attacker may answer
        const tgt = this.lastTarget?.[e.side];
        if (tgt != null) { this.say(tgt, 'miss', t); this.say(e.side, 'missReply', t, { delay: 1.4 }); }
        break;
      }
      case 'attackStart': break;
      case 'lowHp': this.say(e.side, 'lowHp', t); break;
      case 'taunt': this.say(e.side, 'taunt', t); break;
      case 'reflect': case 'shieldBreak': case 'portalWarp': this.say(e.type === 'shieldBreak' ? e.side : this.opposite(e.side), 'unexpected', t); break;
      case 'hit': if (e.dmg >= 95 && e.side >= 0) this.say(e.side, 'hitBig', t); break;
      case 'comeback': this.say(e.side, 'comeback', t, { force: true, delay: 0.6 }); break;
      case 'roundEnd': {
        if (e.winner < 0) break;
        const win = e.winners || [];
        if (e.final) { if (win.length) this.say(win[0], 'victory', t, { force: true, delay: 1.2 }); }
        else if (win.length) this.say(win[0], 'roundWin', t, { delay: 1.0 });
        const loser = I.teams.findIndex((tm) => tm !== e.winner);
        if (loser >= 0 && !e.final) this.say(loser, 'roundLose', t, { delay: 2.2 });
        break;
      }
      default: break;
    }
  }
  // remember who each fighter is fighting, for "miss" replies
  track(snap) { this.lastTarget = snap.f.map((f) => f.tg); }
  opposite(side) { return this.lastTarget?.[side] ?? -1; }

  active(t) { return this.lines.filter(l=>t>=l.t && t<l.t+l.dur); }

  // Replicate active and upcoming cues so one lost frame never loses a whole line.
  encode(t) {
    return this.lines.filter(l=>t<l.t+l.dur).map(l=>
      [l.side,l.cat,Math.round(l.t*100),Math.round(l.dur*100),l.priority,...(l.clip?[]:[l.text])]);
  }
  receive(rows) {
    this.lines=[];
    if(!Array.isArray(rows))return;
    for(const row of rows.slice(0,2)){
      if(!Array.isArray(row))continue;
      const [side,cat,time,duration,priority,text]=row;
      if(!Number.isInteger(side)||!this.info.ids[side]||typeof cat!=='string'||!Number.isFinite(time)||!(duration>0&&duration<=400))continue;
      const cue=voice(this.info.ids[side],clips[cat]);
      if(!cue && (typeof text?.en!=='string'||Object.values(text).some(v=>typeof v!=='string'||v.length>250)))continue;
      this.lines.push({side,cat,t:time/100,dur:duration/100,priority,...(cue||{text})});
    }
  }
}
