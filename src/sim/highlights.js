// Highlight detection from a match's event log. Each highlight is a time window with a score;
// the Reel Studio picks the best ones that fit a template length.
const RULES = {
  technique:e=>{
    const label={ultimate:'Ultimate clash',team:'Team strike',wall:'Wall combo',breaker:'Combo break',dive:'Aerial dive'}[e.kind];
    return label?{score:e.kind==='ultimate'?88:58,pre:1.5,post:1.2,label}:null;
  },
  perfectDodge:()=>({score:52,pre:1,post:1,label:'Perfect dodge'}),
  parry:()=>({score:42,pre:1,post:1,label:'Parry'}),
  roundEnd:e=>e.final?{score:85,pre:2,post:1,label:'Deciding round'}:null,
  ko:            (e, ctx) => ({ score: ctx.finalKo(e) ? 100 : 70, pre: 2.2, post: 2.2, label: ctx.finalKo(e) ? 'Final knockout' : 'Knockout' }),
  ultimate:      () => ({ score: 60, pre: 0.6, post: 3.0, label: 'Ultimate' }),
  transformStart:() => ({ score: 50, pre: 0.4, post: 2.4, label: 'Transformation' }),
  counter:       () => ({ score: 55, pre: 1.6, post: 1.0, label: 'Perfect counter' }),
  reflect:       () => ({ score: 45, pre: 1.2, post: 1.2, label: 'Projectile reflected' }),
  beamClash:     () => ({ score: 75, pre: 1.0, post: 3.0, label: 'Beam clash' }),
  comeback:      () => ({ score: 75, pre: 3.0, post: 1.5, label: 'Comeback' }),
  survival:      () => ({ score: 50, pre: 3.0, post: 1.5, label: 'Near-death survival' }),
  coverDestroyed:() => ({ score: 20, pre: 1.0, post: 1.0, label: 'Cover destroyed' }),
  wallSlam:      () => ({ score: 25, pre: 1.0, post: 1.0, label: 'Wall slam' }),
  chaosEvent:    (e) => ({ score: 30, pre: 0.5, post: 3.0, label: 'Chaos: ' + e.name }),
  beamClashEnd:  () => ({ score: 40, pre: 0.5, post: 1.5, label: 'Clash winner' }),
  interaction:   (e) => (['electric-wet', 'fire-thaws-ice', 'portal-redirect', 'gravity-debris'].includes(e.rule) ? { score: 35, pre: 1.2, post: 1.2, label: 'Power interaction' } : null),
  hit:           (e) => (e.finish ? {score:68,pre:2,post:1,label:'Combo finisher'} : e.dmg >= 110 ? { score: 35, pre: 1.2, post: 1.0, label: 'Massive hit' } : e.combo >= 5 ? { score: 30, pre: 1.8, post: 0.8, label: e.combo + '-hit combo' } : e.crit && e.dmg >= 60 ? { score: 22, pre: 1.0, post: 0.8, label: 'Critical hit' } : null),
};

export function detectHighlights(events) {
  const finals = new Set();
  // the ko right before a final roundEnd is the finisher
  let lastKo = null;
  for (const e of events) {
    if (e.type === 'ko') lastKo = e;
    if (e.type === 'roundEnd' && e.final && lastKo && e.t - lastKo.t < 2) finals.add(lastKo);
  }
  const ctx = { finalKo: (e) => finals.has(e) };
  const raw = [];
  for (const e of events) {
    const r = RULES[e.type];
    if (!r) continue;
    const h = r(e, ctx);
    if (!h) continue;
    raw.push({ t0: Math.max(0, e.t - h.pre), t1: e.t + h.post, peak: e.t, score: h.score, label: h.label, type: e.type, side: e.side ?? e.winner ?? -1 });
  }
  raw.sort((a, b) => a.t0 - b.t0);
  // merge overlaps: keep the best label, add a little score for stacked moments
  const out = [];
  for (const h of raw) {
    const last = out[out.length - 1];
    if (last && h.t0 <= last.t1 - 0.3) {
      last.t1 = Math.max(last.t1, h.t1);
      if (h.score > last.score) { last.label = h.label; last.type = h.type; last.peak = h.peak; last.score = h.score + last.score * 0.25; }
      else last.score += h.score * 0.25;
      last.parts = (last.parts || 1) + 1;
    } else out.push({ ...h, parts: 1 });
  }
  return out;
}

// Choose highlights for a reel of `seconds` (fight footage only), always ending on the final KO.
export function pickForReel(highlights, seconds) {
  const sorted = [...highlights].sort((a, b) => b.score - a.score);
  const final = highlights.find((h) => h.type === 'ko' && h.score >= 100) || sorted[0];
  const chosen = final ? [final] : [];
  let used = final ? final.t1 - final.t0 : 0;
  for (const h of sorted) {
    if (chosen.includes(h)) continue;
    const len = h.t1 - h.t0;
    if (used + len > seconds) continue;
    chosen.push(h); used += len;
  }
  return chosen.sort((a, b) => a.t0 - b.t0);
}

// Bound the viewing time even when many attacks merge into a long combo.
export function reelClips(highlights,duration){
  return highlights.filter(h=>h.peak>=0&&h.peak<=duration)
    .sort((a,b)=>b.score-a.score).slice(0,8).sort((a,b)=>a.peak-b.peak)
    .map(h=>({...h,t0:Math.max(0,h.peak-2.4),t1:Math.min(duration,h.peak+1.7)}));
}
