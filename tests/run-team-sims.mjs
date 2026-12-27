// Headless multi-fighter simulations: 2v2, 3- and 4-way free-for-all, 2v1 and a 3-player
// co-op boss fight, all AI-controlled. Checks the same things as run-sims.mjs plus team rules:
// no friendly fire, knocked-out fighters stay down, nobody stands around doing nothing.
// Usage: node tests/run-team-sims.mjs [--quick] [--seeds N] [--modes balanced,power,chaos]
import { writeFileSync } from 'node:fs';
import { Match } from '../src/sim/match.js';
import { FIGHTERS } from '../src/data/fighters.js';
import { detectHighlights } from '../src/sim/highlights.js';
import { DT, makeRng } from '../src/sim/util.js';

const argv = process.argv.slice(2);
const quick = argv.includes('--quick');
const seedsArg = argv.indexOf('--seeds');
const N = seedsArg >= 0 ? +argv[seedsArg + 1] : quick ? 6 : 30;
const modesArg = argv.indexOf('--modes');
const MODES = modesArg >= 0 ? argv[modesArg + 1].split(',') : quick ? ['balanced'] : ['balanced', 'power', 'chaos'];
const MAX_STEPS = 60 * 60 * 15;
const BOSS = { hp: 3.6, power: 1.4, size: 1.25 }; // same as the game's 3-hero boss (src/ui/app.js)

const FORMATS = {
  '2v2':      { teams: [0, 0, 1, 1] },
  'ffa3':     { teams: [0, 1, 2] },
  'ffa4':     { teams: [0, 1, 2, 3] },
  '2v1':      { teams: [0, 0, 1], handicap: { 2: { hp: 2.45, power: 1.25 } } },
  'coop-boss':{ teams: [0, 0, 0, 1], handicap: { 3: BOSS }, difficulty: { 3: 'hard' } },
};

function lineup(fmt, rng) {
  const pool = [...FIGHTERS];
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return fmt.teams.map((team, i) => ({ def: pool[i], team, difficulty: fmt.difficulty?.[i] || 'normal', handicap: fmt.handicap?.[i] }));
}

function run(slots, settings) {
  const m = new Match(slots, { ...settings, introTime: 0 });
  const issues = [];
  const prev = m.fighters.map((f) => f.state);
  const lastAct = m.fighters.map(() => 0), lastLen = m.fighters.map(() => 0);
  let steps = 0;
  while (!m.done && steps < MAX_STEPS) {
    m.step(DT); steps++;
    m.fighters.forEach((f, i) => {
      if (m.phase === 'fight' && prev[i] === 'ko' && f.state !== 'ko') issues.push(`${f.def.id} got up from a KO mid-round`);
      prev[i] = f.state;
      if (f.actionLog.length !== lastLen[i] || m.phase !== 'fight' || f.state === 'ko') { lastLen[i] = f.actionLog.length; lastAct[i] = m.time; }
      else if (m.time - lastAct[i] > 15) { issues.push(`${f.def.id} did nothing for 15 s`); lastAct[i] = m.time; }
    });
    if (steps % 30 === 0) {
      for (const f of m.fighters) {
        if (![f.pos.x, f.pos.y, f.pos.z, f.hp, f.vel.x, f.vel.z].every(Number.isFinite)) { issues.push(`NaN state on ${f.def.id}`); steps = MAX_STEPS; break; }
        if (f.hp < -0.001 || f.hp > f.maxHp + 0.001) issues.push(`hp out of range on ${f.def.id}`);
        if (Math.hypot(f.pos.x, f.pos.z) > m.world.R + 0.5) issues.push(`${f.def.id} left the arena`);
      }
    }
  }
  if (!m.done) issues.push('match did not finish');
  const s = m.summary();
  if (m.done && (s.winner < 0 || s.winner >= s.teamCount || s.wins[s.winner] < m.needed)) issues.push('bad winner');
  let friendly = 0;
  for (const e of m.eventLog) {
    if (e.type === 'hit' && e.side >= 0 && e.side !== e.tgt && m.fighters[e.side].team === m.fighters[e.tgt].team) friendly++;
  }
  if (friendly) issues.push(`${friendly} friendly-fire hits`);
  const dealt = s.stats.reduce((a, x) => a + x.dmgDealt, 0), taken = s.stats.reduce((a, x) => a + x.dmgTaken, 0);
  if (settings.mode !== 'chaos' && Math.abs(dealt - taken) > 1) issues.push(`unattributed damage ${(taken - dealt).toFixed(1)}`);
  if (taken + 0.5 < dealt) issues.push('more damage dealt than taken');
  const ev = {};
  for (const e of m.eventLog) ev[e.type] = (ev[e.type] || 0) + 1;
  return { s, issues: [...new Set(issues)], ev, friendly, hl: detectHighlights(m.eventLog).length, idle: s.stats.filter((x) => x.hits === 0).length };
}

const t0 = Date.now();
const lines = ['MULTIVERSE MAYHEM multi-fighter simulation report'];
let total = 0, bad = 0;
const allIssues = [];
for (const [name, fmt] of Object.entries(FORMATS)) {
  const res = [];
  for (const mode of MODES) {
    for (let k = 0; k < N; k++) {
      const seed = 5000 + k * 131 + MODES.indexOf(mode) * 17 + name.length * 7;
      const slots = lineup(fmt, makeRng(seed));
      const r = run(slots, { mode, seed });
      r.mode = mode; r.seed = seed; r.slots = slots;
      res.push(r);
      if (r.issues.length) allIssues.push(`  - ${name} ${mode} seed ${seed} (${slots.map((x) => x.def.id + '/' + x.team).join(' ')}): ${r.issues.join('; ')}`);
    }
  }
  total += res.length; bad += res.filter((r) => r.issues.length).length;
  const rounds = res.flatMap((r) => r.s.rounds), times = rounds.map((r) => r.time);
  const avg = (xs) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
  const methods = {};
  for (const r of rounds) methods[r.method] = (methods[r.method] || 0) + 1;
  lines.push('');
  lines.push(`[${name}] ${res.length} matches, ${res.filter((r) => !r.issues.includes('match did not finish')).length} finished, ${res.filter((r) => r.issues.length).length} with issues`);
  lines.push(`  rounds ${rounds.length}: avg ${avg(times).toFixed(1)} s, min ${Math.min(...times).toFixed(1)} s, max ${Math.max(...times).toFixed(1)} s; endings ${Object.entries(methods).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  lines.push(`  avg match ${avg(res.map((r) => r.s.duration)).toFixed(1)} s; friendly-fire hits ${res.reduce((a, r) => a + r.friendly, 0)}; watchdog ${res.reduce((a, r) => a + (r.ev.aiWatchdog || 0), 0)}; fighters with zero hits ${res.reduce((a, r) => a + r.idle, 0)}; highlights avg ${avg(res.map((r) => r.hl)).toFixed(1)}`);
  lines.push(`  per match: ` + ['hit', 'ko', 'block', 'parry', 'dodge', 'ultimate', 'beamClash', 'interaction', 'pickup'].map((k) => `${k} ${(res.reduce((a, r) => a + (r.ev[k] || 0), 0) / res.length).toFixed(1)}`).join(', '));
  if (name === 'coop-boss' || name === '2v1') {
    const solo = res.filter((r) => r.s.winner === r.s.teamCount - 1).length;
    lines.push(`  lone side (team ${FORMATS[name].teams.at(-1)}) won ${solo}/${res.length} (${Math.round((100 * solo) / res.length)}%)`);
  } else {
    for (const only of [null, 'balanced']) {
      const wt = {};
      for (const r of res) {
        if (only && r.mode !== only) continue;
        r.s.ids.forEach((id, i) => { wt[id] = wt[id] || { w: 0, n: 0 }; wt[id].n++; if (r.s.teams[i] === r.s.winner) wt[id].w++; });
      }
      lines.push(`  win rate by fighter${only ? ' (balanced only)' : ''}: ` + Object.entries(wt).sort((a, b) => b[1].w / b[1].n - a[1].w / a[1].n).map(([id, v]) => `${id} ${Math.round((100 * v.w) / v.n)}%`).join(', '));
    }
  }
}
// determinism across a 4-way game
const slots = lineup(FORMATS.ffa4, makeRng(77));
const d1 = run(slots, { mode: 'chaos', seed: 9191 }).s, d2 = run(slots, { mode: 'chaos', seed: 9191 }).s;
const det = JSON.stringify(d1) === JSON.stringify(d2);
lines.splice(1, 0, `matches: ${total} in ${((Date.now() - t0) / 1000).toFixed(1)} s; with issues: ${bad}; deterministic 4-way replay: ${det ? 'yes' : 'NO'}`);
if (allIssues.length) lines.push('', 'issues:', ...allIssues.slice(0, 25));
const report = lines.join('\n');
console.log(report);
writeFileSync(new URL('./last-team-report.txt', import.meta.url), report + '\n');
process.exitCode = bad || !det ? 1 : 0;
