// Checks that player-controlled matches replay exactly: a scripted "player" mashes random
// inputs through the HumanController, the inputs are logged per simulation step, and the match
// is re-run from its seed with the logged inputs. Summaries must be identical.
// Usage: node tests/run-replay.mjs [--matches 12]
import { Match } from '../src/sim/match.js';
import { DT, makeRng } from '../src/sim/util.js';
import { HumanController } from '../src/game/human.js';
import { BTN } from '../src/input/input.js';
import { FIGHTERS } from '../src/data/fighters.js';

const argv = process.argv.slice(2);
const N = +(argv[argv.indexOf('--matches') + 1] || 12) || 12;
const FORMATS = [[0, 1], [0, 0, 1, 1], [0, 1, 2, 3], [0, 0, 0, 1]];
const BITS = Object.values(BTN).filter((b) => b !== BTN.PAUSE);

function run(slots, settings, humans, script, log) {
  const m = new Match(slots, settings);
  let step = 0;
  humans.forEach((i) => m.setController(i, new HumanController(m.fighters[i], m.world, () => {
    let v;
    if (log.replay) { const r = log.inputs[i][step]; v = r ? { mx: r[0], mz: r[1], held: r[2], pressed: r[3] } : { mx: 0, mz: 0, held: 0, pressed: 0 }; }
    else { v = script(i, step); (log.inputs[i] ||= [])[step] = [v.mx, v.mz, v.held, v.pressed]; }
    return v;
  })));
  while (!m.done && step < 60 * 60 * 20) { m.step(DT); step++; }
  const s = m.summary();
  return { s, steps: step, events: m.eventLog.length };
}

let fails = 0, playerHits = 0, playerAbilities = 0;
const t0 = Date.now();
for (let k = 0; k < N; k++) {
  const rng = makeRng(1000 + k);
  const teams = FORMATS[k % FORMATS.length];
  const pool = FIGHTERS.slice().sort(() => rng() - 0.5);
  const humans = teams.length === 4 && teams[3] === 1 && teams[0] === 0 && teams[2] === 0 ? [0, 1, 2] : [0, teams.length > 2 ? 2 : 1].slice(0, k % 3 === 0 ? 2 : 1);
  const slots = teams.map((t, i) => ({ def: pool[i], team: t, control: humans.includes(i) ? 'human' : 'ai', difficulty: 'normal', handicap: teams[3] === 1 && i === 3 && teams[0] === 0 && teams[2] === 0 ? { hp: 3.2, power: 1.35, size: 1.25 } : undefined }));
  const settings = { arena: ['volcano','shrine','court','valley'][k % 4], mode: ['balanced', 'power', 'chaos'][k % 3], bestOf: 3, seed: 5000 + k * 31 };
  // scripted player: holds a direction for a while, presses random buttons, sometimes blocks
  const srng = makeRng(77 + k), state = {};
  const script = (i, step) => {
    const st = state[i] ||= { mx: 0, mz: 0, t: 0, block: 0 };
    if (--st.t <= 0) { const a = srng() * Math.PI * 2, go = srng() < 0.75; st.mx = go ? Math.round(Math.sin(a) * 32) / 32 : 0; st.mz = go ? Math.round(Math.cos(a) * 32) / 32 : 0; st.t = 10 + Math.floor(srng() * 40); }
    if (st.block > 0) st.block--; else if (srng() < 0.004) st.block = 20 + Math.floor(srng() * 30);
    const pressed = srng() < 0.09 ? BITS[Math.floor(srng() * BITS.length)] : 0;
    return { mx: st.mx, mz: st.mz, held: (st.block ? BTN.BLOCK : 0) | pressed, pressed };
  };
  const log = { inputs: [] };
  const a = run(slots, settings, humans, script, log);
  const b = run(slots, settings, humans, null, { replay: true, inputs: log.inputs });
  const same = JSON.stringify(a.s) === JSON.stringify(b.s) && a.steps === b.steps && a.events === b.events;
  for (const i of humans) { playerHits += a.s.stats[i].hits; playerAbilities += a.s.stats[i].abilities + a.s.stats[i].ults; }
  if (!same) fails++;
  console.log(`${String(k + 1).padStart(2)} ${teams.length === 2 ? '1v1' : teams.join('')} ${settings.mode.padEnd(8)} humans ${humans.join(',')}  ${same ? 'identical' : 'DIFFERENT'}  ${a.steps} steps, winner team ${a.s.winner} (${a.s.wins.join('-')})`);
}
console.log(`\n${N} matches in ${((Date.now() - t0) / 1000).toFixed(1)} s; replay mismatches: ${fails}; scripted players landed ${playerHits} hits and used ${playerAbilities} abilities/ultimates`);
process.exit(fails ? 1 : 0);
