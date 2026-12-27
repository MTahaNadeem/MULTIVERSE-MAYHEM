// Tournament screen: set up a bracket, watch or simulate each match, see the champion and the
// all-time leaderboard kept in this browser.
import { createTournament, nextMatch, report, simulate, matchSlots, matchSettings, ROUND_NAMES } from '../game/tournament.js';
import { store } from '../game/store.js';
import { MODES } from '../sim/match.js';
import { h, toast, chips, fighterSwatch, shuffle } from './dom.js';

export function tournamentScreen(app) {
  app.startAttract();
  const t = app.tour;
  if (!t) return setupView(app);
  const name = (id) => (id ? t.defs[id].name : 'TBD');
  const names = ROUND_NAMES(t.rounds.length);
  const nx = nextMatch(t);
  const watch = () => {
    const { r, m, match } = nx;
    app.startMatch({
      slots: matchSlots(t, match), settings: matchSettings(t, match), devices: [null, null],
      onEnd: (result) => { report(t, r, m, result); app.endSession(); tournamentScreen(app); },
      onQuit: () => tournamentScreen(app),
    });
  };
  const simOne = () => {
    const { r, m, match } = nx;
    const res = simulate(matchSlots(t, match), matchSettings(t, match));
    store.recordMatch(res.summary);
    report(t, r, m, res);
  };
  const simAll = async (btn) => {
    btn.disabled = true;
    while (nextMatch(t)) { const n = nextMatch(t); const res = simulate(matchSlots(t, n.match), matchSettings(t, n.match)); store.recordMatch(res.summary); report(t, n.r, n.m, res); await new Promise((r) => setTimeout(r, 0)); }
    tournamentScreen(app);
  };
  const bracket = h('div', { class: 'bracket' }, t.rounds.map((round, r) => h('div', { class: 'bround' }, h('p', { class: 'label' }, names[r]),
    round.map((x, m) => {
      const res = t.results[`${r}.${m}`];
      const side = (id, k) => h('div', { class: x.winner ? (x.winner === id ? 'w' : 'l') : '' }, h('span', {}, name(id)), h('span', {}, x.score ? x.score.split('-')[k] : ''));
      return h('div', { class: 'bm' }, side(x.a, 0), side(x.b, 1),
        res ? h('div', {}, h('button', { class: 'btn small ghost', onclick: () => app.resultsScreen(res, () => tournamentScreen(app)) }, 'Results'), h('button', { class: 'btn small ghost', onclick: () => app.replayScreen(res, 0, () => tournamentScreen(app)) }, 'Replay')) : null);
    }))));
  const finalRes = t.results[`${t.rounds.length - 1}.0`];
  app.show(h('div', { class: 'screen wide' },
    h('div', { class: 'top' }, h('button', { class: 'btn ghost small', onclick: () => app.home() }, '← Back'), h('h2', {}, 'Tournament'), h('div', { class: 'grow' }),
      h('span', { class: 'muted' }, `${MODES[t.mode]} · best of ${t.bestOf} · seed ${t.seed}`),
      h('button', { class: 'btn small', onclick: () => { app.tour = null; tournamentScreen(app); } }, 'New tournament')),
    t.champion ? h('div', { class: 'panel' }, h('p', { class: 'label' }, 'Champion'), h('h2', { class: 'winner', style: { color: 'var(--gold)' } }, name(t.champion)),
      h('div', { class: 'row', style: { marginTop: '12px' } }, finalRes ? h('button', { class: 'btn hot', onclick: () => import('./studio-screen.js').then((mod) => mod.studioScreen(app, finalRes)) }, 'Make a reel of the final') : null))
      : h('div', { class: 'panel' }, h('p', { class: 'label' }, `Next: ${names[nx.r]}`), h('h3', {}, `${name(nx.match.a)} vs ${name(nx.match.b)}`),
        h('div', { class: 'row' }, h('button', { class: 'btn hot', onclick: watch }, 'Watch'), h('button', { class: 'btn', onclick: () => { simOne(); tournamentScreen(app); } }, 'Simulate'), h('button', { class: 'btn ghost', onclick: (e) => simAll(e.currentTarget) }, 'Simulate the rest')),
        h('p', { class: 'sub', style: { marginTop: '8px' } }, 'Watching and simulating give the same result: both run the same match from the same seed.')),
    h('div', { class: 'panel' }, bracket),
    leaderboard(),
  ));
}

function setupView(app) {
  const roster = store.roster();
  const st = app.tourSetup || (app.tourSetup = { size: 8, mode: 'balanced', bestOf: 3, difficulty: 'hard', picked: new Set(shuffle(roster).slice(0, Math.min(8, roster.length)).map((d) => d.id)) });
  const rerender = () => setupView(app);
  const count = h('span', { class: 'muted' });
  const upd = () => { count.textContent = `${st.picked.size} of ${st.size} picked`; };
  upd();
  const card = (d) => {
    const b = h('button', { class: 'card' + (st.picked.has(d.id) ? ' sel' : ''), type: 'button', 'aria-pressed': String(st.picked.has(d.id)), onclick: () => {
      if (st.picked.has(d.id)) st.picked.delete(d.id); else if (st.picked.size < st.size) st.picked.add(d.id); else { toast(`The bracket is full: ${st.size} fighters.`); return; }
      b.classList.toggle('sel', st.picked.has(d.id)); b.setAttribute('aria-pressed', String(st.picked.has(d.id))); upd();
    } }, h('div', { class: 'sw', style: { background: fighterSwatch(d) } }), h('div', { class: 'nm' }, d.name), h('div', { class: 'st' }, d.style));
    return b;
  };
  app.show(h('div', { class: 'screen' },
    h('div', { class: 'top' }, h('button', { class: 'btn ghost small', onclick: () => app.home() }, '← Back'), h('h2', {}, 'New tournament')),
    h('div', { class: 'panel row', style: { gap: '24px' } },
      h('div', {}, h('p', { class: 'label' }, 'Size'), chips([[4, '4 fighters'], [8, '8 fighters']], st.size, (v) => { st.size = v; if (st.picked.size > v) st.picked = new Set([...st.picked].slice(0, v)); rerender(); })),
      h('div', {}, h('p', { class: 'label' }, 'Mode'), chips(Object.entries(MODES), st.mode, (v) => (st.mode = v))),
      h('div', {}, h('p', { class: 'label' }, 'Matches'), chips([[1, 'Best of 1'], [3, 'Best of 3']], st.bestOf, (v) => (st.bestOf = v))),
      h('div', {}, h('p', { class: 'label' }, 'AI skill'), chips([['normal', 'Normal'], ['hard', 'Hard'], ['legendary', 'Legendary']], st.difficulty, (v) => (st.difficulty = v)))),
    h('div', { class: 'top' }, h('h3', { style: { margin: 0 } }, 'Fighters'), count, h('div', { class: 'grow' }),
      h('button', { class: 'btn small', onclick: () => { st.picked = new Set(shuffle(roster).slice(0, st.size).map((d) => d.id)); rerender(); } }, 'Random pick')),
    roster.length < st.size ? h('p', { class: 'sub' }, `The roster has ${roster.length} fighters. Add more in the Fighters screen for an 8-fighter bracket.`) : null,
    h('div', { class: 'grid' }, roster.map(card)),
    h('div', { class: 'row' }, h('button', { class: 'btn hot', onclick: () => {
      if (st.picked.size !== st.size) { toast(`Pick exactly ${st.size} fighters.`); return; }
      app.tour = createTournament(roster.filter((d) => st.picked.has(d.id)), { mode: st.mode, bestOf: st.bestOf, difficulty: st.difficulty });
      tournamentScreen(app);
    } }, 'Start tournament')),
    leaderboard(),
  ));
}

function leaderboard() {
  const r = store.records();
  const rows = Object.entries(r.fighters).map(([id, f]) => ({ id, ...f, pct: f.matches ? f.wins / f.matches : 0 })).sort((a, b) => b.pct - a.pct || b.wins - a.wins);
  return h('div', { class: 'panel scroll' }, h('h3', {}, 'Leaderboard'),
    rows.length ? h('table', {},
      h('thead', {}, h('tr', {}, ['#', 'Fighter', 'Matches', 'Wins', 'Losses', 'Win %', 'Knockouts', 'Damage', 'Ultimates'].map((x, i) => h('th', { class: i > 1 ? 'n' : '' }, x)))),
      h('tbody', {}, rows.map((f, i) => h('tr', {}, h('td', {}, String(i + 1)), h('td', {}, f.name), h('td', { class: 'n' }, String(f.matches)), h('td', { class: 'n' }, String(f.wins)), h('td', { class: 'n' }, String(f.losses)), h('td', { class: 'n' }, Math.round(f.pct * 100) + '%'), h('td', { class: 'n' }, String(f.kos)), h('td', { class: 'n' }, f.dmg.toLocaleString()), h('td', { class: 'n' }, String(f.ults))))))
      : h('p', { class: 'sub' }, 'No matches recorded yet in this browser. Every finished match counts, in teams and free-for-all too.'));
}
