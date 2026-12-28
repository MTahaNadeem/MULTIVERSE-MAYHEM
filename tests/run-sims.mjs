// Headless AI-vs-AI simulation tests. Runs every pairing in every mode and checks for
// infinite fights, frozen AI, repeated attacks, broken damage accounting, NaN positions,
// winner detection and determinism. Usage: node tests/run-sims.mjs [--quick] [--seeds N]
import { sanitizeFighter } from "../src/data/custom.js";
import { readFileSync, writeFileSync } from 'node:fs';
import { Match } from '../src/sim/match.js';
import { FIGHTERS } from '../src/data/fighters.js';
import { detectHighlights } from '../src/sim/highlights.js';
import { DT } from '../src/sim/util.js';

const argv = process.argv.slice(2);
const quick = argv.includes('--quick');
const seedsArg = argv.indexOf('--seeds');
const SEEDS = seedsArg >= 0 ? +argv[seedsArg + 1] : quick ? 1 : 2;
const MODES = quick ? ['balanced'] : ['balanced', 'power', 'chaos'];
const DIFFS = quick ? [['normal', 'normal']] : [['normal', 'normal'], ['hard', 'expert']];
const MAX_STEPS = 60 * 60 * 15; // 15 simulated minutes

const MOVEMENT = new Set(['block', 'dodge']);

function runMatch(a, b, settings) {
  const m = new Match(a, b, { ...settings, introTime: 0 });
  const issues = [];
  let steps = 0;
  while (!m.done && steps < MAX_STEPS) {
    m.step(DT);
    steps++;
    if (steps % 30 === 0) {
      for (const f of m.fighters) {
        if (![f.pos.x, f.pos.y, f.pos.z, f.hp, f.vel.x, f.vel.z].every(Number.isFinite)) { issues.push(`NaN state on ${f.def.id}`); steps = MAX_STEPS; break; }
        if (f.hp < -0.001 || f.hp > f.maxHp + 0.001) issues.push(`hp out of range on ${f.def.id}: ${f.hp}`);
        if (Math.hypot(f.pos.x, f.pos.z) > m.world.R + 0.5) issues.push(`${f.def.id} left the arena`);
      }
    }
  }
  if (!m.done) issues.push('match did not finish');
  const s = m.summary();
  if (m.done) {
    if (s.winner !== 0 && s.winner !== 1) issues.push('no winner');
    else if (s.wins[s.winner] < m.needed) issues.push('winner without enough round wins');
  }
  const chaos = settings.mode === 'chaos';
  for (let i = 0; i < 2; i++) {
    const dealtByOpp = s.stats[1 - i].dmgDealt, taken = s.stats[i].dmgTaken;
    if (taken + 0.5 < dealtByOpp) issues.push(`damage mismatch: ${s.ids[i]} took ${taken.toFixed(1)} but opponent dealt ${dealtByOpp.toFixed(1)}`);
    if (!chaos && Math.abs(taken - dealtByOpp) > 1) issues.push(`unattributed damage on ${s.ids[i]}: ${(taken - dealtByOpp).toFixed(1)}`);
  }
  // repeated attack loops: longest identical run of attack/ability decisions
  const loops = m.fighters.map((f) => {
    let best = 0, cur = 0, prev = null;
    for (const a of f.actionLog) {
      if (MOVEMENT.has(a)) continue;
      if (a === prev) cur++; else { cur = 1; prev = a; }
      best = Math.max(best, cur);
    }
    const counts = {};
    for (const a of f.actionLog) counts[a] = (counts[a] || 0) + 1;
    const total = f.actionLog.length || 1;
    const top = Object.entries(counts).sort((x, y) => y[1] - x[1])[0] || ['-', 0];
    return { longestRun: best, topAction: top[0], topShare: top[1] / total, actions: total };
  });
  const ev = {};
  for (const e of m.eventLog) ev[e.type] = (ev[e.type] || 0) + 1;
  const interactions = {};
  for (const e of m.eventLog) if (e.type === 'interaction') interactions[e.rule] = (interactions[e.rule] || 0) + 1;
  const decisions = m.controllers.map((c) => (c ? c.decisions : {}));
  return { s, issues, steps, loops, ev, interactions, decisions, highlights: detectHighlights(m.eventLog), watchdog: ev.aiWatchdog || 0 };
}

const t0 = Date.now();
const results = [];
function packagedRoster() {
  const read = (name) => JSON.parse(readFileSync(new URL('../assets/characters/' + name, import.meta.url), 'utf8'));
  return read('index.json').characters.map(id => read(id+'/character.json')).filter(row => row.import && row.fighter).map(row => {
    const d = sanitizeFighter(row.fighter);
    d.look.height = row.import.height / 1.8;
    d.hitbox = row.import.hitbox;
    return d;
  });
}
const roster = argv.includes('--packaged') ? packagedRoster() : FIGHTERS;
for (const mode of MODES) {
  for (const diff of DIFFS) {
    for (let i = 0; i < roster.length; i++) {
      for (let j = i + 1; j < roster.length; j++) {
        for (let k = 0; k < SEEDS; k++) {
          const seed = 1000 + i * 97 + j * 13 + k * 7919 + MODES.indexOf(mode) * 31;
          const [a, b] = k % 2 ? [roster[j], roster[i]] : [roster[i], roster[j]];
          const r = runMatch(a, b, { mode, difficulty: diff, seed });
          r.mode = mode; r.diff = diff.join('/'); r.seed = seed;
          results.push(r);
        }
      }
    }
  }
}
const elapsed = (Date.now() - t0) / 1000;

// determinism: same seed twice must give the same result
const d1 = runMatch(roster[0], roster[4], { mode: 'chaos', difficulty: ['hard', 'normal'], seed: 4242 }).s;
const d2 = runMatch(roster[0], roster[4], { mode: 'chaos', difficulty: ['hard', 'normal'], seed: 4242 }).s;
const deterministic = JSON.stringify(d1) === JSON.stringify(d2);

// ---- report -------------------------------------------------------------------------------
const all = results.length;
const withIssues = results.filter((r) => r.issues.length);
const rounds = results.flatMap((r) => r.s.rounds);
const roundTimes = rounds.map((r) => r.time);
const avg = (xs) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
const pct = (n) => ((100 * n) / all).toFixed(1) + '%';
const methods = {};
for (const r of rounds) methods[r.method] = (methods[r.method] || 0) + 1;
const evTotals = {};
const interTotals = {};
for (const r of results) {
  for (const [k, v] of Object.entries(r.ev)) evTotals[k] = (evTotals[k] || 0) + v;
  for (const [k, v] of Object.entries(r.interactions)) interTotals[k] = (interTotals[k] || 0) + v;
}
const winTable = {};
for (const f of roster) winTable[f.id] = { w: 0, l: 0 };
for (const r of results) {
  if (r.mode !== 'balanced' || r.s.winner < 0) continue;
  winTable[r.s.ids[r.s.winner]].w++; winTable[r.s.ids[1 - r.s.winner]].l++;
}
const worstLoop = Math.max(...results.flatMap((r) => r.loops.map((l) => l.longestRun)));
const worstShare = Math.max(...results.flatMap((r) => r.loops.map((l) => l.topShare)));
const noHitMatches = results.filter((r) => r.s.stats.some((st) => st.hits === 0)).length;
const watchdogs = results.reduce((a, r) => a + r.watchdog, 0);
const hlCounts = results.map((r) => r.highlights.length);

const lines = [];
lines.push(`MULTIVERSE MAYHEM headless simulation report`);
lines.push(`matches: ${all} (${MODES.join(', ')}; difficulties ${DIFFS.map((d) => d.join('/')).join(', ')}; ${SEEDS} seed(s) per pairing) in ${elapsed.toFixed(1)} s`);
lines.push(`finished: ${all - results.filter((r) => r.issues.includes('match did not finish')).length}/${all}`);
lines.push(`matches with issues: ${withIssues.length}`);
for (const r of withIssues.slice(0, 15)) lines.push(`  - ${r.s.ids.join(' vs ')} [${r.mode} ${r.diff} seed ${r.seed}]: ${[...new Set(r.issues)].join('; ')}`);
lines.push(`deterministic replay of a seed: ${deterministic ? 'yes' : 'NO'}`);
lines.push(`rounds: ${rounds.length}; avg ${avg(roundTimes).toFixed(1)} s, min ${Math.min(...roundTimes).toFixed(1)} s, max ${Math.max(...roundTimes).toFixed(1)} s`);
lines.push(`round endings: ${Object.entries(methods).map(([k, v]) => `${k} ${v}`).join(', ')}`);
lines.push(`avg match length: ${avg(results.map((r) => r.s.duration)).toFixed(1)} s`);
lines.push(`frozen-AI watchdog triggers: ${watchdogs} total (${(watchdogs / all).toFixed(2)} per match)`);
lines.push(`longest identical attack/ability run: ${worstLoop}; highest single-action share: ${(worstShare * 100).toFixed(0)}%`);
lines.push(`matches where a fighter landed zero hits: ${noHitMatches}`);
lines.push(`highlights per match: avg ${avg(hlCounts).toFixed(1)}, min ${Math.min(...hlCounts)}`);
lines.push(`events per match (avg): ` + ['hit', 'block', 'parry', 'dodge', 'perfectDodge', 'counter', 'reflect', 'absorb', 'ultimate', 'transform', 'beamClash', 'coverDestroyed', 'wallSlam', 'burst', 'interrupt', 'freeze', 'taunt', 'chaosEvent', 'pickup']
  .map((k) => `${k} ${((evTotals[k] || 0) / all).toFixed(2)}`).join(', '));
lines.push(`interaction rules fired (total): ${Object.entries(interTotals).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}`);
lines.push(`balanced-mode wins: ${Object.entries(winTable).map(([k, v]) => `${k} ${v.w}-${v.l} (${v.w + v.l ? Math.round((100 * v.w) / (v.w + v.l)) : 0}%)`).join(', ')}`);
const dec = {};
for (const r of results) r.s.ids.forEach((id, i) => { dec[id] = dec[id] || {}; for (const [k, v] of Object.entries(r.decisions[i])) dec[id][k] = (dec[id][k] || 0) + v; });
lines.push('AI decision mix per fighter (top 7):');
for (const [id, d] of Object.entries(dec)) {
  const tot = Object.values(d).reduce((a, b) => a + b, 0) || 1;
  lines.push(`  ${id.padEnd(9)} ` + Object.entries(d).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([k, v]) => `${k} ${Math.round((100 * v) / tot)}%`).join(', '));
}
const report = lines.join('\n');
console.log(report);
writeFileSync(new URL(argv.includes('--packaged') ? './private-report.txt' : './last-report.txt', import.meta.url), report + '\n');
process.exitCode = withIssues.length || !deterministic ? 1 : 0;
