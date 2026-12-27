// Single-elimination tournaments between AI fighters. A match can be watched or simulated
// instantly: both run the same deterministic simulation from the same seed, so the result is
// identical either way.
import { Match } from '../sim/match.js';
import { DT, makeRng } from '../sim/util.js';
import { detectHighlights } from '../sim/highlights.js';

export function createTournament(defs, { mode = 'balanced', bestOf = 3, difficulty = 'hard', seed = (Math.random() * 1e9) >>> 0 } = {}) {
  const rng = makeRng(seed);
  const order = defs.slice();
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const rounds = [];
  let n = order.length;
  rounds.push(Array.from({ length: n / 2 }, (_, i) => ({ a: order[i * 2].id, b: order[i * 2 + 1].id, winner: null, score: null, seed: (seed + i * 7919) >>> 0 })));
  for (let r = 1; n > 2; r++) { n /= 2; rounds.push(Array.from({ length: n / 2 }, (_, i) => ({ a: null, b: null, winner: null, score: null, seed: (seed + r * 104729 + i * 7919) >>> 0 }))); }
  return { defs: Object.fromEntries(defs.map((d) => [d.id, d])), rounds, mode, bestOf, difficulty, seed, champion: null, results: {} };
}

export function nextMatch(t) {
  for (let r = 0; r < t.rounds.length; r++) for (let m = 0; m < t.rounds[r].length; m++) {
    const x = t.rounds[r][m];
    if (!x.winner && x.a && x.b) return { r, m, match: x };
  }
  return null;
}

export function matchSlots(t, x) {
  return [{ def: t.defs[x.a], team: 0, control: 'ai', difficulty: t.difficulty }, { def: t.defs[x.b], team: 1, control: 'ai', difficulty: t.difficulty }];
}
export function matchSettings(t, x) { return { mode: t.mode, bestOf: t.bestOf, seed: x.seed }; }

export function report(t, r, m, result) {
  const x = t.rounds[r][m], s = result.summary;
  x.winner = s.winner === 0 ? x.a : x.b;
  x.score = s.wins.join('-');
  t.results[`${r}.${m}`] = result;
  if (r + 1 < t.rounds.length) { const nx = t.rounds[r + 1][Math.floor(m / 2)]; if (m % 2 === 0) nx.a = x.winner; else nx.b = x.winner; }
  else t.champion = x.winner;
}

// Run a whole match without rendering; returns the same shape as a watched match's result.
export function simulate(slots, settings) {
  const m = new Match(slots, settings);
  let steps = 0;
  while (!m.done && steps < 60 * 60 * 20) { m.step(DT); steps++; }
  const s = m.summary();
  s.kos = s.ids.map(() => 0);
  for (const e of m.eventLog) if (e.type === 'ko' && e.by >= 0 && e.by !== e.side) s.kos[e.by]++;
  return { summary: s, highlights: detectHighlights(m.eventLog), replay: { slots, settings: { ...settings, seed: m.settings.seed }, inputs: slots.map(() => []), steps, devices: slots.map(() => null) } };
}

export const ROUND_NAMES = (n) => (n === 1 ? ['Final'] : n === 2 ? ['Semi-finals', 'Final'] : ['Quarter-finals', 'Semi-finals', 'Final']);
