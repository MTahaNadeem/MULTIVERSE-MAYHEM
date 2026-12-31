import {career,card,record,collect} from '../game/career.js';
// The game shell: render loop, the background match behind the menus, and the main screens
// (home, battle setup, fighter picker, fight, pause, results, replay, settings).
import { studio } from '../models/studio.js';
import { slots as modelSlots } from '../models/files.js';
import { BattleView, TEAM_COLORS } from '../render/view.js';
import { AudioEngine, CHANNELS } from '../audio/audio.js';
import { InputManager, KEYNAME, KEYCAP } from '../input/input.js';
import { controlsScreen, controlsOverlay } from './controls.js';
import { Session } from '../game/session.js';
import { store } from '../game/store.js';
import { GAME, QUALITY } from '../config.js';
import { MODES } from '../sim/match.js';
import { PERSONALITY_NAMES } from '../data/fighters.js';
import { dressed } from '../data/costumes.js';
import { h, $, toast, chips, select, field, fmtTime, shuffle } from './dom.js';
import { Nav } from './nav.js';
import { Portraits } from '../render/portraits.js';
import { titleScreen, mainMenu, arenaScreen, spotsFor } from './menus.js';
import { selectScreen } from './select.js';

// Tuned so a hard-AI boss beats normal-AI heroes about 30% of the time (60 simulated matches each).
const BOSS_BY_HEROES = { 2: { hp: 2.1, power: 1.25, size: 1.15 }, 3: { hp: 3.6, power: 1.4, size: 1.25 }, 4: { hp: 4.6, power: 1.55, size: 1.32 }, 5: { hp: 5.6, power: 1.65, size: 1.38 } };
export const FORMATS = {
  '1v1':  { label: '1 vs 1', teams: () => [0, 1] },
  '2v2':  { label: '2 vs 2', teams: () => [0, 0, 1, 1] },
  'ffa3': { label: '3-way free-for-all', teams: () => [0, 1, 2] },
  'ffa5': { label: '5-way free-for-all', teams: () => [0, 1, 2, 3, 4] },
  'ffa4': { label: '4-way free-for-all', teams: () => [0, 1, 2, 3] },
  '2v1':  { label: '2 vs 1', teams: () => [0, 0, 1], handicap: () => ({ 2: { hp: 2.45, power: 1.25 } }) },
  'coop': { label: 'Co-op vs boss', teams: (n) => [...new Array(n).fill(0), 1], handicap: (n) => ({ [n]: BOSS_BY_HEROES[n] }), boss: true },
};
export const DEVICES = [['ai', 'AI'], ['kbA', 'Keyboard, player 1'], ['kbB', 'Keyboard, player 2'], ['pad0', 'Gamepad 1'], ['pad1', 'Gamepad 2'], ['pad2', 'Gamepad 3'], ['pad3', 'Gamepad 4']];
const DIFFS = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard'], ['expert', 'Expert'], ['legendary', 'Legendary']];
const WARMUPS = ['stand', 'shadowbox', 'neck', 'guard', 'kicks', 'stretch', 'stand', 'shoulders', 'knuckles', 'power', 'bounce', 'fold'];
const PLAYER_ORDER = ['kbA', 'kbB', 'pad0', 'pad1'];
export const deviceLabel = (d) => (DEVICES.find((x) => x[0] === d) || [d, d])[1];

export class App {
  constructor() {
    this.settings = store.settings();
    this.view = new BattleView($('#gl'), this.settings.quality);
    this.hudCanvas = $('#hud'); this.g = this.hudCanvas.getContext('2d');
    this.audio = new AudioEngine(); this.audio.setVolumes(this.settings.volume);
    this.input = new InputManager();
    this.ui = $('#ui');
    this.session = null; this.mode = 'menu'; this.results = []; this.screenTick = null; this.recorder = null;
    this.setup = this.defaultSetup(); this.last = null;
    this.nav = new Nav(this); this.portraits = new Portraits(this.view); this.hero = null;
    this.resize();
    addEventListener('resize', () => this.resize());
    const unlock = () => this.audio.start();
    addEventListener('pointerdown', unlock); addEventListener('keydown', unlock); // also wakes sound after the tab slept
    // While the mouse is captured, the browser itself uses Esc to let go of it, so that means "pause".
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && this.mode === 'live' && this.input.captureEl && this.session && !this.session.paused && !this.lastCfg?.remote && !/End/.test(this.session.match?.phase)) this.togglePause(); });
    addEventListener('visibilitychange', () => { this.audio.sleep?.(document.hidden); if (document.hidden && this.mode === 'live' && this.session && !this.session.paused && !this.lastCfg?.remote && this.lastCfg?.devices.some(Boolean)) this.togglePause(); });
    this.then = performance.now();
    this.buildPerf();
    requestAnimationFrame((t) => this.frame(t));
  }

  // Corner readout of measured performance (F3 or Settings): frame rate, worst frame in the
  // last second, CPU time of a frame and, where the browser allows, GPU time.
  buildPerf() {
    const el = this.perfEl = document.createElement('div'); el.id = 'perf'; document.body.appendChild(el);
    const gl = this.view.renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
    this.gpuName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)).replace(/^ANGLE \(|\)$/g, '').split(',').slice(0, 2).join(',') : 'GPU';
    const setOn = (on) => { this.settings.showPerf = on; store.saveSettings(this.settings); el.style.display = on ? 'block' : 'none'; this.view.measureGpu = on; };
    this.setPerf = setOn; setOn(!!this.settings.showPerf);
    addEventListener('keydown', (e) => { if (e.code === 'F3') { e.preventDefault(); setOn(!this.settings.showPerf); } });
    setInterval(() => {
      if (!this.settings.showPerf) return;
      const st = this.view.stats, v = this.view, c = v.renderer.getContext();
      el.textContent = `${Math.round(st.fps)} fps · worst ${Math.round(st.worst)} ms · CPU ${st.ms.toFixed(1)} ms · GPU ${v.gpuExt ? st.gpu.toFixed(1) + ' ms' : 'n/a'}\n${v.q.label} · ${Math.round(v.auto.scale*100)}% · ${c.drawingBufferWidth}×${c.drawingBufferHeight} · ${v.renderer.info.render.calls} draws · ${this.gpuName}\n${this.net ? (this.net.role === "host" ? "Highest ping" : "Host ping") + " · " + (this.net.room.rtt ?? "…") + " ms" : "Offline"}`;
    }, 500);
  }

  // Build everything the first screens need, and compile their shaders, while the loading page is up.
  async prepare(say) {
    const t0 = performance.now(), T = this.bootTimes = {}, lap = (k) => { T[k] = Math.round(performance.now() - t0); };
    const v = this.view; v.ensureWorld(); this.mode = 'menu'; lap('valley');
    v.stage.onLand = () => { this.audio.step('rock', 0.1, 2.6); this.audio.cloth(0.1, 2); }; v.stage.onEnter = () => this.audio.cloth(0, 2.4); say('Waking the fighters', 0.15);
    const hero = this.heroDef(); await v.pool.load(hero).catch((e) => console.error('menu fighter', e)); v.stage.frameShot('title', 0.01); await this.stageHero(true); lap('hero'); say('Lighting the scene', 0.45);
    v.stage.update(1 / 60); await v.arena.ready; lap('scenery'); v.stage.update(1 / 60); await v.compile(); lap('shaders'); say('Taking portraits', 0.8);
    const r = store.roster().filter(d => modelSlots.has(d.id)); this.portraits.gap = 0; let n = 0; const all = r.map((d) => this.portraits.of(d).then(() => { n++; say('', 0.8 + 0.2 * (n / r.length)); }).catch((e) => console.error('portrait', d.id, e)));
    await Promise.race([Promise.all(all), new Promise((ok) => setTimeout(ok, 1200))]); this.portraits.gap = 40; // the rest arrive while the menu is open
    lap('portraits');
  }

  // The key that is really bound to an action, so on-screen hints are always right.
  keyFor(id, action) { return KEYNAME(this.input.layout(id)?.[action]?.[0]); }
  hudKeys() { const keys = {}; for (const id of ['kbA', 'kbB']) keys[id] = ['AB1', 'AB2', 'AB3', 'AB4', 'ULT'].map((a) => KEYCAP(this.input.layout(id)[a][0])); return keys; }
  // After a key was changed during a match: show the new one straight away.
  keysChanged() { if (this.session?.hud) this.session.hud.settings.keys = this.hudKeys(); }
  hudSettings(extra = {}) { return { keys: this.hudKeys(), lang: this.settings.lang, damageNumbers: this.settings.damageNumbers, watermark: '', portrait: (def) => this.portraits.image(def), training: !!this.lastCfg?.training, ...extra }; }

  resize() {
    if (this.mode === 'reel') return;
    const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, this.view.q.pixelRatio < 1 ? 1 : 2);
    this.view.resize(w, h);
    this.hudCanvas.width = Math.round(w * dpr); this.hudCanvas.height = Math.round(h * dpr);
    this.hudDpr = dpr; this.W = w; this.H = h;
  }

  frame(t) {
    // an optional limit on drawing; the fight itself always advances by real time
    const cap = this.settings.fps || 0;
    if (cap && !this.recorder) {
      const gap = 1000 / cap; if (t < (this.due || 0) - 1.2 && this.due - t <= gap * 2) { requestAnimationFrame((t2) => this.frame(t2)); return; }
      this.due = Math.max((this.due || 0) + gap, t); // counted from when the picture was due, so the average is right on any screen
    }
    const elapsed = (t - this.then) / 1000, dt = Math.min(0.05, Math.max(0, elapsed)); this.then = t;
    this.nav.tick(dt);
    const inp = this.input.poll();
    const g = this.g;
    try {
      if (this.net?.role === 'client') this.net.tick(dt, inp);
      if (this.recorder) { this.recorder.tick(dt); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.hudCanvas.width, this.hudCanvas.height); }
      else if (this.session) {
        if (this.mode === 'live' && this.input.anyPause(inp) && !this.pauseSeen) this.togglePause();
        this.pauseSeen = false;
        if(this.net && (this.mode==='live'||this.mode==='online'))this.net.report?.frame(elapsed);
        this.session.tick(this.net?Math.min(.1,Math.max(0,elapsed)):dt, inp);
        g.setTransform(this.hudDpr, 0, 0, this.hudDpr, 0, 0);
        // the match may have finished inside tick(), which puts the results up and lets go of the session
        if (this.session) this.session.drawHud(g, this.W, this.H, { hideHud: this.mode === 'attract' }); else g.clearRect(0, 0, this.W, this.H);
      } else if (this.mode !== 'studio') { this.view.frame(dt); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.hudCanvas.width, this.hudCanvas.height); }
      if (this.net?.role === 'host' && !this.session) this.net.tick(dt, inp);
      if (this.screenTick) this.screenTick(dt);
      this.audio.update(dt, this.view.camera.position, this.session ? this.view.director.look : this.view.stage?.cam.target || this.view.camera.position);
      if (this.settings.quality === 'auto' && !document.hidden && !this.recorder) this.view.adapt(elapsed, cap);
    } catch (e) { console.error(e); this.fatal(e); }
    requestAnimationFrame((t2) => this.frame(t2));
  }

  fatal(e) {
    if (this.failed) return; this.failed = true;
    this.session = null; this.recorder = null;
    this.show(h('div', { class: 'screen' }, h('div', { class: 'panel' }, h('h3', {}, 'Something went wrong'), h('p', { class: 'sub' }, String(e?.message || e)), h('button', { class: 'btn hot', onclick: () => location.reload() }, 'Reload'))));
  }

  // Put a screen up. cls names the look (title, menu, select, arena, sheet); back is what Esc or B does.
  show(content, { ingame = false, cls = 'sheet', back = null, focus = null, on, key, stick, ownOk, shot = 'far' } = {}) {
    const list = [content].flat(); this.ui.replaceChildren(...list);
    this.ui.scrollTop = 0;
    document.body.dataset.screen = ingame ? 'ingame' : cls; document.body.classList.toggle('ingame', ingame);
    this.screenTick = null; this.nav.any = null; this.nav.set({ root: this.ui, back, on, key, stick, ownOk });
    if (!ingame && cls === 'sheet' && !this.session && this.view.stage && shot) this.view.stage.frameShot(shot, 1.1);
    if (!back && !ingame) { const b = this.ui.querySelector('.top > .back, .top > .btn.ghost'); if (b) this.nav.screen.back = () => b.click(); } // Esc and B do what the Back button does
    const f = focus || this.ui.querySelector('[autofocus]') || this.ui.querySelector('[data-first]') || this.ui.querySelector('.btn.hot');
    if (f) f.focus({ preventScroll: true });
  }
  click() { this.audio.ui('ok'); }

  // ---- the world behind the menus --------------------------------------------------------------
  // One valley stays alive for the title, the menus, selection and every match. Coming back from
  // a match, the camera simply travels from the meadow to the rock.
  menuWorld(keepField = false) {
    if (this.session) this.endSession();
    this.mode = 'menu'; this.view.detach(); this.view.ensureWorld();
    const stage = this.view.stage; stage.active = true;
    if (!keepField) { if (stage.tour) stage.tour = null; if (this.view.arena.moodName !== 'gold') this.view.arena.setMood('gold', 2); this.stageHero(); }
    this.view.arena.landscape(); this.audio.setField('valley');this.audio.scene?.('menu');
  }
  startAttract() { this.menuWorld(); } // the older screens call it by this name
  // Who stands on the rock in the menus: the fighter this player used last.
  heroDef() {
    const r = store.roster(), saved = this.settings.hero; if (this.hero && r.some((d) => d.id === this.hero.id)) return this.hero;
    const d = r.find((x) => x.id === saved?.id) || r.find((x) => modelSlots.has(x.id)) || r.find((x) => x.id === 'doraemon') || r[0];
    return (this.hero = dressed(d, saved?.costume || 0));
  }
  stageHero(quiet = false) {
    const stage = this.view.stage, now = stage.lead, d = this.heroDef();
    if (stage.mode === 'solo' && now && stage.actors.length === 1 && now.fv.poolKey === this.view.pool.key(d)) { now.list = WARMUPS; return Promise.resolve(now); }
    return stage.show(d, { list: WARMUPS, quiet: quiet || !stage.actors.length }).catch((e) => { console.error('menu fighter', e); toast(`${d.name} could not be shown: ${e.message}`, 5000); });
  }
  remember(seat, pick) {
    (this.last || (this.last = []))[seat] = pick;
    if (seat === 0) { this.hero = pick.def; this.settings.hero = { id: pick.id, costume: pick.costume }; store.saveSettings(this.settings); }
  }
  pick(o) { this.menuWorld(); selectScreen(this, { ...o, last: 'Choose arena', seats: o.seats.map((s, i) => ({ ...s, pick: this.last?.[i] && store.roster().some((d) => d.id === this.last[i].id) ? this.last[i] : i ? null : { id: this.heroDef().id, costume: this.heroDef().costume?.i || 0 } })) }); }
  browse() { this.menuWorld(); selectScreen(this, { browse: true, title: 'Character selection', seats: [{ label: 'Your fighter', pick: { id: this.heroDef().id, costume: this.heroDef().costume?.i || 0 } }], done: () => { toast(`${this.hero.name} is your fighter now.`); mainMenu(this); }, back: () => mainMenu(this) }); }
  studio(notice) { studio(this, notice); }
  duel(p, { training = false, watch = false } = {}) {
    return { slots: [{ def: p[0].def, team: 0, control: watch ? 'ai' : 'human', difficulty: 'hard' }, { def: p[1].def, team: 1, control: training ? 'human' : 'ai', difficulty: watch ? 'hard' : this.settings.difficulty || 'normal' }],
      settings: training ? { mode: 'balanced', bestOf: 1, roundTime: 3600, training: true } : { mode: 'balanced', bestOf: 3 }, devices: [watch ? null : 'kbA', null], training };
  }
  custom(format, players) {
    const s = this.setup; if (format) { s.format = format; this.fitSlots(s); }
    const me = s.slots[0]; if (this.heroDef()) me.id = this.heroDef().id; s.slots.forEach((x, i) => { x.device = i < (players ?? 1) ? PLAYER_ORDER[i] : 'ai'; });
    this.setupScreen();
  }
  endSession() {
    if (this.session) this.session.end();
    this.session = null; this.input.enabled = false; this.input.shared = false; this.input.setCapture(null);
    removeEventListener('beforeunload', this.leaveGuard);
  }
  // Ctrl is the dodge key and Ctrl+W closes a tab, so ask before leaving a match.
  leaveGuard = (e) => { e.preventDefault(); e.returnValue = ''; };

  // ---- home ---------------------------------------------------------------------------------
  home() { mainMenu(this); }
  title() { titleScreen(this); }

  quickPlay() {
    const r = store.roster(), me = this.heroDef(), foe = shuffle(r.filter((d) => d.id !== me.id)).sort((a,b) => Number(modelSlots.has(b.id))-Number(modelSlots.has(a.id)))[0] || r[0];
    this.startMatch(this.duel([{ def: me }, { def: foe }]));
  }

  quickBattle() {
    const p = shuffle(store.roster()).sort((a, b) => Number(modelSlots.has(b.id)) - Number(modelSlots.has(a.id)));
    this.startMatch(this.duel([{ def: p[0] }, { def: p[1] }], { watch: true }));
  }

  // ---- battle setup -------------------------------------------------------------------------
  defaultSetup() {
    const s = { format: '1v1', mode: 'balanced', bestOf: 3, roundTime: 90, heroes: 3, seed: '', slots: [] };
    this.fitSlots(s);
    return s;
  }
  fitSlots(s) {
    const F = FORMATS[s.format], teams = F.teams(s.heroes), roster = store.roster();
    const used = new Set(s.slots.map((x) => x.id));
    const free = shuffle(roster.filter((d) => !used.has(d.id))).sort((a,b) => Number(modelSlots.has(b.id))-Number(modelSlots.has(a.id)));
    const out = teams.map((t, i) => {
      const old = s.slots[i];
      const id = old && roster.find((d) => d.id === old.id) ? old.id : (free.shift() || roster[i % roster.length]).id;
      return { id, device: old?.device || 'ai', difficulty: old?.difficulty || 'normal', personality: old?.personality || '', team: t };
    });
    if (F.boss) out[out.length - 1].difficulty = s.slots[out.length - 1]?.difficulty && s.format === s.lastFormat ? out[out.length - 1].difficulty : 'hard';
    s.slots = out; s.lastFormat = s.format;
  }

  setupScreen() {
    this.startAttract();
    const s = this.setup, roster = store.roster();
    const byId = (id) => roster.find((d) => d.id === id) || roster[0];
    const F = FORMATS[s.format];
    const rerender = () => this.setupScreen();
    const players = s.slots.filter((x) => x.device !== 'ai').length;
    const setPlayers = (n) => {
      s.slots.forEach((x) => (x.device = 'ai'));
      const order = s.slots.map((x, i) => i).sort((a, b) => (s.slots[a].team === 0 ? 0 : 1) - (s.slots[b].team === 0 ? 0 : 1) || a - b);
      if (F.boss) order.splice(order.indexOf(s.slots.length - 1), 1);
      order.slice(0, n).forEach((i, k) => (s.slots[i].device = PLAYER_ORDER[k]));
      rerender();
    };
    const maxPlayers = F.boss ? s.heroes : s.slots.length;
    const slotCard = (x, i) => {
      const d = byId(x.id), col = TEAM_COLORS[x.team % TEAM_COLORS.length];
      const teamLabel = F.boss ? (x.team === 0 ? `HERO ${i + 1}` : 'BOSS') : s.format.startsWith('ffa') || s.format === '1v1' ? `FIGHTER ${i + 1}` : `TEAM ${x.team + 1}`;
      return h('div', { class: 'slot', style: { '--tc': col } },
        h('div', { class: 'teamtag' }, teamLabel),
        h('button', { class: 'who', type: 'button', onclick: () => this.picker(x.id, (id) => { x.id = id; rerender(); }) },
          this.face(d, 'small'), h('div', {}, h('b', {}, d.name), h('span', {}, d.style))),
        field('Controlled by', select(DEVICES.map(([v, l]) => [v, v === 'ai' ? 'AI' : l]), x.device, (v) => { x.device = v; rerender(); })),
        x.device === 'ai' ? h('div', { class: 'row' },
          h('div', { style: { flex: 1 } }, field('Skill', select(DIFFS, x.difficulty, (v) => (x.difficulty = v)))),
          h('div', { style: { flex: 1 } }, field('Personality', select([['', 'Own'], ...PERSONALITY_NAMES.map((p) => [p, p[0] + p.slice(1).toLowerCase()])], x.personality, (v) => (x.personality = v))))) : h('p', { class: 'sub' }, 'Player: ' + deviceLabel(x.device)),
      );
    };
    this.show(h('div', { class: 'screen' },
      h('div', { class: 'top' }, h('button', { class: 'btn ghost small', onclick: () => this.home() }, '← Back'), h('h2', {}, 'Battle setup'), h('div', { class: 'grow' }),
        h('button', { class: 'btn small', onclick: () => { const p = shuffle(roster).sort((a,b) => Number(modelSlots.has(b.id))-Number(modelSlots.has(a.id))); s.slots.forEach((x, i) => (x.id = p[i % p.length].id)); rerender(); } }, 'Shuffle fighters')),
      h('div', { class: 'panel' }, h('p', { class: 'label' }, 'Format'),
        chips(Object.entries(FORMATS).map(([k, f]) => [k, f.label]), s.format, (v) => { s.format = v; this.fitSlots(s); rerender(); }, 'Format'),
        F.boss ? h('div', { style: { marginTop: '12px' } }, h('p', { class: 'label' }, 'Heroes against the boss'), chips([[2, '2 heroes'], [3, '3 heroes'], [4, '4 heroes']], s.heroes, (v) => { s.heroes = v; this.fitSlots(s); rerender(); })) : null),
      h('div', { class: 'panel' }, h('p', { class: 'label' }, 'Players on this computer'),
        chips([...new Array(Math.min(4, maxPlayers) + 1).keys()].map((n) => [n, n === 0 ? 'AI only' : n + (n === 1 ? ' player' : ' players')]), Math.min(players, 4), setPlayers),
        h('p', { class: 'sub', style: { marginTop: '10px' } }, 'Two people can share one keyboard (left and right side). Gamepads appear after you press a button on them. ',
          F.boss || s.format === '2v2' || s.format === '2v1' ? 'Players on the same team fight together (co-op).' : 'Players fight each other.')),
      h('div', { class: 'slots' }, s.slots.map(slotCard)),
      h('div', { class: 'panel row', style: { gap: '24px' } },
        h('div', {}, h('p', { class: 'label' }, 'Mode'), chips(Object.entries(MODES), s.mode, (v) => (s.mode = v))),
        h('div', {}, h('p', { class: 'label' }, 'Rounds'), chips([[1, 'Best of 1'], [3, 'Best of 3'], [5, 'Best of 5']], s.bestOf, (v) => (s.bestOf = v))),
        h('div', {}, h('p', { class: 'label' }, 'Round time'), chips([[60, '60 s'], [90, '90 s'], [120, '120 s']], s.roundTime, (v) => (s.roundTime = v))),
        h('div', { style: { width: '160px' } }, field('Seed (optional)', h('input', { type: 'text', inputmode: 'numeric', value: s.seed, placeholder: 'random', oninput: (e) => (s.seed = e.target.value.replace(/\D/g, '').slice(0, 9)) })))),
      h('p', { class: 'sub' }, 'Balanced gives everyone equal health and power. Power Scaling uses each fighter\'s own stats. Chaos adds power-ups, low gravity and lightning strikes.'),
      h('div', { class: 'row' }, h('button', { class: 'btn hot', onclick: () => this.startFromSetup() }, 'Start fight')),
    ));
  }

  startFromSetup() {
    const s = this.setup, roster = store.roster(), F = FORMATS[s.format];
    const devs = s.slots.map((x) => x.device).filter((d) => d !== 'ai');
    const dup = devs.find((d, i) => devs.indexOf(d) !== i);
    if (dup) { toast(`${deviceLabel(dup)} is set for two fighters. Give each player their own controls.`); return; }
    const hc = F.handicap ? F.handicap(s.heroes) : {};
    const slots = s.slots.map((x, i) => ({
      def: roster.find((d) => d.id === x.id) || roster[0], team: x.team, control: x.device === 'ai' ? 'ai' : 'human', difficulty: x.difficulty,
      personality: x.personality || undefined, handicap: hc[i],
    }));
    const settings = { mode: s.mode, bestOf: s.bestOf, roundTime: s.roundTime };
    if (s.seed) settings.seed = Number(s.seed) >>> 0;
    arenaScreen(this,{cfg:{slots,settings,devices:s.slots.map(x=>x.device==='ai'?null:x.device)},back:()=>this.setupScreen()});
  }

  // Choose one fighter on the 3D selection screen, then return to the screen that asked.
  picker(current, onPick, back) {
    selectScreen(this, { seats: [{ label: 'Choose a fighter', pick: { id: current } }], title: 'Fighter', last: 'Choose', back: back || (() => this.setupScreen()), done: ([p]) => onPick(p.id, p) });
  }
  // A framed portrait of a fighter's own model.
  face(def, cls = '') { const el = h('span', { class: 'face ' + cls }); this.portraits.of(def).then((u) => { el.style.backgroundImage = `url("${u}")`; el.classList.add('on'); }).catch((e) => console.warn('portrait', def.id, e)); return el; }

  // ---- live match ---------------------------------------------------------------------------
  // cfg: { slots, settings, devices, onEnd?(result), backLabel?, remote? }
  async startMatch(cfg) {
    if (this.session) { this.endSession(); this.view.detach(); }
    this.audio.start();
    this.view.ensureWorld(); const stage = this.view.stage; stage.active = true;
    this.mode = 'loading'; this.lastCfg = cfg; this.failed = false;
    const token = this.loadToken = {}, defs = cfg.slots.map((x) => x.def);
    cfg.settings={arena:this.settings.field||'valley',...cfg.settings};
    this.view.arena.landscape(cfg.settings.arena);this.audio.setField(cfg.settings.arena);
    this.view.arena.setMood(this.settings.mood || 'gold', 1.6);
    // everyone takes their place in the meadow while the camera is on its way there
    if (stage.mode !== 'field' || stage.actors.length !== defs.length || defs.some((d, i) => stage.actors[i]?.fv.poolKey !== this.view.pool.key(d))) {
      const line = h('p', { class: 'loadline' }, 'Loading ' + [...new Set(defs.map((d) => d.name))].join(', '));
      this.show(h('div', { class: 'loading' }, line), { cls: 'loading' });
      try { await stage.field(spotsFor(cfg)); }
      catch (e) { console.error(e); if (this.loadToken === token) studio(this, 'Could not load a fighter. ' + e.message); return; }
      if (this.loadToken !== token) return;
    }
    this.mode = 'live';
    const humans = cfg.devices.map((d, i) => (d ? i : -1)).filter((i) => i >= 0);
    this.input.shared = cfg.devices.includes('kbA') && cfg.devices.includes('kbB');
    const cam = this.settings.camera;
    const follow = humans.length === 1 && cam !== 'cinematic' && cam !== 'overhead' ? humans[0] : -1;
    const n = cfg.slots.length;
    if(!cfg.remote)cfg.settings.looks=cfg.slots.map((_,i)=>i===humans[0]?card(career()):null);
    this.session = new Session({
      slots: cfg.slots, settings: { introTime: 2.9 + n * (n > 2 ? 1.1 : 1.6), ...cfg.settings }, view: this.view, audio: this.audio, devices: cfg.devices,
      hudSettings: this.hudSettings(), beforeDraw: cfg.remote ? ()=>this.net?.tick() : null, remoteInput: cfg.remoteInput, onSimEvent: cfg.onSimEvent, playerLabels: cfg.playerLabels,
      playerCam: humans.length > 0 && cam !== 'cinematic', follow, followDev: follow >= 0 ? cfg.devices[follow] : null,
      onEnd: (r) => this.onMatchEnd(r, cfg),
    });
    this.view.director.shakeScale = this.settings.shake;
    this.view.director.sens = this.settings.mouseSens ?? 1;
    this.view.director.followFov = this.settings.fov ?? 55;
    this.input.enabled = true;
    if (cfg.devices.some((d) => d?.startsWith('kb'))) this.input.setCapture($('#gl'), !!this.settings.mouseLook && follow >= 0 && cfg.devices[follow] === 'kbA');
    if (humans.length) addEventListener('beforeunload', this.leaveGuard);
    this.audio.scene?.('fight');
    cfg.onStart?.(this.session);
    this.fightScreen(cfg);
  }

  fightScreen(cfg) {
    const humans = cfg.devices.map((d, i) => (d ? { d, i } : null)).filter(Boolean), spectate = !humans.length;
    const bar = h('div', { class: 'ingame-bar live' }, spectate && !cfg.remote ? chips([[1, '1×'], [2, '2×'], [4, '4×']], 1, (v) => { if (this.session) this.session.speed = v; }, 'Speed') : null, spectate ? h('button', { class: 'btn small', onclick: () => this.togglePause() }, 'Pause') : null);
    const skip = cfg.remote ? null : h('button', { class: 'skip live', onclick: () => this.skipIntro() }, h('kbd', {}, humans.some((x) => x.d.startsWith('pad')) ? 'A' : 'Space'), 'Skip');
    this.show([bar, skip].filter(Boolean), { ingame: true });
    let taught = false; const S = this.settings;
    this.screenTick = () => {
      const m = this.session?.match; if (!m) return;
      if (skip && m.phase !== 'intro') skip.remove();
      else if (skip && !skip.armed) { skip.armed = true; const key = (e) => { if (!skip.isConnected) { removeEventListener('keydown', key, true); return; } if (['Space', 'Enter', 'NumpadEnter'].includes(e.code)) { e.preventDefault(); e.stopPropagation(); this.skipIntro(); } }; addEventListener('keydown', key, true); }
      if (skip?.isConnected && [...(navigator.getGamepads?.() || [])].some((p) => p?.buttons[0]?.pressed)) this.skipIntro();
      // the first three fights carry one line of help; after that it is in Settings and Pause
      if (!taught && m.phase === 'fight') {
        taught = true; if (!humans.length || (S.taughtKeys || 0) >= 3 || cfg.quiet) return;
        S.taughtKeys = (S.taughtKeys || 0) + 1; store.saveSettings(S);
        const kb = humans.filter((x) => x.d.startsWith('kb')), use = kb.length ? kb : humans.slice(0, 1);
        use.forEach(({ d }, n) => {
          const k = (a) => this.keyFor(d, a), T = d.startsWith('pad') ? [['X', 'Punch'], ['Y', 'Heavy'], ['RB', 'Block'], ['LB + X Y B A', 'Abilities'], ['LB + RT', 'Ultimate']]
            : [[k('LIGHT'), 'Punch'], [k('HEAVY'), 'Heavy'], [k('BLOCK'), 'Block'], [k('DODGE'), 'Dodge'], [['AB1', 'AB2', 'AB3', 'AB4'].map(k).join(' ').replace(/ Num /g, ' '), 'Abilities'], [k('ULT'), 'Ultimate']];
          const el = h('div', { class: 'teach' + (use.length > 1 ? (n ? ' p2' : ' p1') : '') }, T.map(([a, t]) => h('span', {}, h('kbd', {}, a), t)));
          this.ui.append(el); setTimeout(() => { el.style.opacity = 0; }, 9000); setTimeout(() => el.remove(), 9800);
        });
      }
    };
  }
  skipIntro() { if (this.session?.skipIntro?.()) this.audio.ui('ok'); }

  togglePause() {
    const s = this.session; if (!s || this.mode !== 'live') return;
    this.pauseSeen = true; // the same key press must not open and close it
    if (this.lastCfg?.remote) { toast('Online matches cannot be paused.'); return; }
    if (this.ui.querySelector('.overlay.keys')) return; // changing keys: that sheet closes first
    const existing = this.ui.querySelector('.overlay.pause');
    if (existing) { existing.remove(); s.paused = false; this.audio.ui('back'); return; }
    s.paused = true; document.exitPointerLock?.(); this.audio.ui('back');
    const resume = () => { ov.remove(); s.paused = false; this.pauseSeen = true; this.audio.ui('ok'); };
    const humans = this.lastCfg.devices.filter(Boolean), row = (t, fn, o = {}) => h('button', { class: 'nav', type: 'button', ...o, onpointerenter: (e) => e.currentTarget.focus({ preventScroll: true }), onclick: fn }, t);
    const keys = h('div', { class: 'sub keyhelp' }), help = () => keys.replaceChildren(...[...new Set(humans.map((d) => (d.startsWith('pad') ? 'pad' : d)))].map((d) => h('p', {}, h('b', {}, (d === 'pad' ? 'Gamepad' : deviceLabel(d)) + ': '), this.input.help(d))));
    const ov = h('div', { class: 'overlay pause live' }, h('div', { class: 'panel', 'data-loop': '' },
      h('h3', {}, 'Paused'),
      row('Resume', resume, { 'data-first': '', 'data-back': '' }),
      row('Restart match', () => { ov.remove(); this.startMatch({ ...this.lastCfg, settings: { ...this.lastCfg.settings, seed: undefined } }); }),
      row('Change keys', (e) => { const from = e.currentTarget; controlsOverlay(this, this.input.shared ? 'kbS' : humans.includes('kbB') ? 'kbB' : 'kbA', () => { help(); this.pauseSeen = true; from.focus({ preventScroll: true }); }); }),
      this.lastCfg.onQuit ? null : row('Change fighters', () => { ov.remove(); this.endSession(); this.lastCfg.slots.length === 2 ? mainMenu(this) : this.setupScreen(); }),
      row('Quit to menu', () => { ov.remove(); this.endSession(); this.mode = 'menu'; (this.lastCfg.onQuit || (() => this.home()))(); }),
      keys));
    help();
    this.ui.append(ov); ov.querySelector('.nav').focus({ preventScroll: true });
  }

  onMatchEnd(result, cfg) {
    const side=cfg.devices.findIndex(Boolean);
    if(!cfg.remote && side>=0 && !cfg.settings.training && result.summary.winner>=0){
      const rows=[];
      collect(rows,cfg.slots.map((s,i)=>({who:i===side?'local':'a',id:s.def.id})),result.summary);
      rows[0].won=result.summary.teams[side]===result.summary.winner;
      result.reward=record({key:crypto.randomUUID(),mode:'Local',rows},'local');
      if(!result.reward?.saved)toast('Progress in memory only. Export your save.');
    }
    store.recordMatch({ ...result.summary, kos: result.summary.kos });
    result.at = Date.now();
    this.results.unshift(result); this.results = this.results.slice(0, 8);
    this.mode = 'menu';
    if (cfg.onEnd) cfg.onEnd(result);
    else this.resultsScreen(result);
  }

  // ---- results ------------------------------------------------------------------------------
  teamNames(s) { return [...new Array(s.teamCount).keys()].map((t) => s.names.filter((n, i) => s.teams[i] === t).join(' & ')); }

  resultsScreen(result, back) {
    const s = result.summary, teams = this.teamNames(s);
    const win = s.winner >= 0 ? teams[s.winner] : 'Nobody';
    const plural = s.teams.filter((t) => t === s.winner).length > 1;
    const best = result.highlights.slice().sort((a, b) => b.score - a.score).slice(0, 8).sort((a, b) => a.t0 - b.t0);
    const st = s.stats;
    const col = (i) => TEAM_COLORS[s.teams[i] % TEAM_COLORS.length];
    const rows = [['Damage dealt', (x) => Math.round(x.dmgDealt)], ['Damage taken', (x) => Math.round(x.dmgTaken)], ['Hits', (x) => x.hits], ['Best combo', (x) => x.maxCombo], ['Knockouts', (x, i) => s.kos?.[i] ?? 0], ['Abilities', (x) => x.abilities], ['Ultimates', (x) => x.ults], ['Blocks', (x) => x.blocks], ['Parries', (x) => x.parries], ['Dodges', (x) => x.dodges], ['Counters', (x) => x.counters]];
    const goBack = back || (() => this.home());
    this.show(h('div', { class: 'screen' },
      h('div', { class: 'panel' },
        h('p', { class: 'label' }, `${MODES[s.settings.mode]} · best of ${s.settings.bestOf} · ${fmtTime(s.duration)} · seed ${s.settings.seed}`),
        result.reward?h('p',{class:'label'},'+'+result.reward.xp+' XP   /   '+result.reward.id+' mastery'):null,
        h('h2', { class: 'winner' }, `${win} ${plural ? 'win' : 'wins'}`),
        h('p', { class: 'score', style: { font: '700 26px var(--ui)', margin: '6px 0 0' } }, teams.map((t, i) => `${t} ${s.wins[i]}`).join('  ·  ')),
        h('div', { style: { marginTop: '10px' } }, s.rounds.map((r) => h('div', { class: 'muted' }, `Round ${r.round}: ${r.winner >= 0 ? teams[r.winner] : 'Draw'} · ${r.method.toLowerCase()} · ${fmtTime(r.time)}${r.comeback ? ' · comeback' : ''}`)))),
      h('div', { class: 'row' },
        h('button', { class: 'btn hot', onclick: () => this.replayScreen(result, 0, back) }, 'Watch replay'),
        this.lastCfg && !this.lastCfg.onEnd && !this.lastCfg.remote ? h('button', { class: 'btn', onclick: () => this.startMatch({ ...this.lastCfg, settings: { ...this.lastCfg.settings, seed: undefined } }) }, 'Rematch') : null,
        h('button', { class: 'btn', onclick: () => this.setupScreen() }, 'Battle setup'),
        h('button', { class: 'btn ghost', onclick: goBack }, back ? 'Back' : 'Main menu')),
      h('div', { class: 'panel' }, h('h3', {}, 'Highlights'),
        best.length ? best.map((x) => h('div', { class: 'hl' }, h('time', {}, fmtTime(x.peak)), h('span', {}, x.label), h('button', { class: 'btn small', onclick: () => this.replayScreen(result, Math.max(0, x.t0 - 0.5), back) }, 'Watch'))) : h('p', { class: 'sub' }, 'No standout moments were detected.')),
      h('div', { class: 'panel scroll' }, h('table', {},
        h('thead', {}, h('tr', {}, h('th', {}, ''), s.names.map((n, i) => h('th', { class: 'n', style: { color: col(i) } }, n)))),
        h('tbody', {}, rows.map(([label, fn]) => h('tr', {}, h('th', {}, label), st.map((x, i) => h('td', { class: 'n' }, String(fn(x, i) ?? 0)))))))),
    ), { back: goBack, shot: 'menu' });
    if (!this.lastCfg?.remote) this.podium(s);
  }

  // After the statistics open, the winner stands on the rock.
  podium(s) {
    const i = s.teams.findIndex((t) => t === s.winner), def = i >= 0 ? this.lastCfg?.slots[i]?.def : null; if (this.session || !this.view.stage) this.endSession();
    this.view.detach(); this.view.ensureWorld(); this.mode = 'menu'; const stage = this.view.stage; stage.active = true; stage.frameShot('menu', 1.8); this.audio.scene('menu');
    if (def) stage.show(def, { list: ['cheer', 'stand', 'fold', 'neck'], quiet: true }).catch((e) => console.error(e)); else this.stageHero(true);
  }

  // ---- replay -------------------------------------------------------------------------------
  async replayScreen(result, t0 = 0, back) {
    const rp = result.replay;
    this.endSession();
    this.audio.start();
    this.mode = 'loading';
    const token = this.loadToken = {};
    await this.view.preload(rp.slots.map((x) => x.def)).catch(() => {});
    if (this.loadToken !== token) return;
    this.mode = 'replay';
    const s = this.session = new Session({ slots: rp.slots, settings: rp.settings, view: this.view, audio: this.audio, devices: rp.devices, replay: { inputs: rp.inputs }, hudSettings: this.hudSettings() });
    this.view.director.shakeScale = this.settings.shake;
    if (t0 > 0) s.seek(t0);
    const dur = result.summary.duration;
    const pos = h('div', { class: 'pos' });
    const marks = result.highlights.map((x) => h('div', { class: 'mk', title: x.label, style: { left: (x.peak / dur) * 100 + '%' } }));
    const tl = h('div', { class: 'timeline', role: 'slider', 'aria-label': 'Replay position', tabindex: 0, onclick: (e) => { const r = tl.getBoundingClientRect(); s.seek(((e.clientX - r.left) / r.width) * dur); } }, marks, pos);
    const clock = h('span', { class: 'kbd' }, '0:00');
    const check = h('span', { class: 'muted' });
    let checked = false;
    const playBtn = h('button', { class: 'btn small', onclick: () => { s.paused = !s.paused; playBtn.textContent = s.paused ? 'Play' : 'Pause'; } }, 'Pause');
    tl.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') s.seek(Math.min(dur, s.match.time + 5)); if (e.key === 'ArrowLeft') s.seek(Math.max(0, s.match.time - 5)); });
    const leave = () => { this.endSession(); this.mode = 'menu'; this.resultsScreen(result, back); };
    this.show(h('div', { class: 'rbar live' },
      tl,
      h('div', { class: 'row' }, playBtn,
        chips([[0.25, '¼×'], [0.5, '½×'], [1, '1×'], [2, '2×']], 1, (v) => (s.speed = v), 'Replay speed'),
        clock, check, h('div', { style: { flex: 1 } }),
        h('button', { class: 'btn small ghost', onclick: leave }, 'Back to results'))), { ingame: true });
    this.screenTick = () => {
      const t = s.match.time;
      pos.style.left = Math.min(100, (t / dur) * 100) + '%';
      clock.textContent = `${fmtTime(t)} / ${fmtTime(dur)}`;
      if (s.match.done && !checked) {
        checked = true;
        const a = s.match.summary(), b = result.summary;
        const same = a.winner === b.winner && a.wins.join() === b.wins.join() && Math.abs(a.duration - b.duration) < 1e-6 && a.stats.every((x, i) => Math.abs(x.dmgDealt - b.stats[i].dmgDealt) < 1e-6);
        check.textContent = same ? 'Replay check: identical to the original match' : 'Replay check: this replay differs from the original match';
        if (!same) console.warn('Replay mismatch', a, b);
      }
    };
  }

  // ---- settings -----------------------------------------------------------------------------
  settingsScreen() {
    this.startAttract(); this.view.stage.frameShot('settings', 1.1);
    const S = this.settings;
    const save = () => store.saveSettings(S);
    const vol = (k, label) => field(`${label}: ${Math.round(S.volume[k] * 100)}%`, h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: S.volume[k], oninput: (e) => { S.volume[k] = +e.target.value; e.target.parentElement.firstChild.textContent = `${label}: ${Math.round(S.volume[k] * 100)}%`; this.audio.setVolumes(S.volume); save(); } }));
    this.show(h('div', { class: 'screen' },
      h('div', { class: 'top' }, h('button', { class: 'back', 'aria-label': 'Back', onclick: () => this.home() }, '‹'), h('h2', {}, 'Settings')),
      h('div', { class: 'panel row', style: { gap: '18px' } }, h('button', { class: 'btn hot', onclick: () => controlsScreen(this, () => this.settingsScreen()) }, 'Change keys'), h('p', { class: 'sub' }, 'Put every move on the key you like. Attacks start on the number pad.')),
      h('div', { class: 'panel' }, h('p', { class: 'label' }, 'Graphics quality'),
        chips([['auto', 'Automatic'], ...Object.entries(QUALITY).map(([k, q]) => [k, q.label])], S.quality, async (v) => { S.quality = v; save(); this.endSession(); this.view.setQuality(v); this.resize(); this.startAttract(); this.view.stage.frameShot('settings', 0.01); }),
        h('p', { class: 'sub', style: { marginTop: '8px' } }, 'Automatic: High, with the resolution lowered and raised to hold the frame rate. Low: 75% resolution, hard shadows, sparse grass. Medium: full resolution, no post effects. High: soft shadows, more grass and trees. Ultra: 125% resolution, 4K shadows, ambient occlusion and light bloom.'),
        h('div', { style: { marginTop: '14px' } }, h('p', { class: 'label' }, 'Frame rate limit'), chips([[30, '30'], [60, '60'], [90, '90'], [120, '120'], [0, 'Unlimited']], S.fps || 0, (v) => { S.fps = v; save(); }), h('p', { class: 'sub' }, 'Unlimited follows your screen: a browser never draws faster than the screen refreshes.')),
        h('div', { style: { marginTop: '14px' } }, h('p', { class: 'label' }, 'Performance readout (F3)'), chips([[true, 'On'], [false, 'Off']], !!S.showPerf, (v) => this.setPerf(v)))),
      h('div', { class: 'panel' }, h('p', { class: 'label' }, 'Fighter speech'),
        chips([['en', 'English'], ['ru', 'Roman Urdu'], ['ur', 'Urdu'], ['en+ur', 'English + Urdu'], ['en+ru', 'English + Roman Urdu'], ['off', 'Off']], S.lang, (v) => { S.lang = v; save(); })),
      h('div', { class: 'panel grid' },
        h('div', {}, h('p', { class: 'label' }, 'Damage numbers'), chips([[true, 'On'], [false, 'Off']], S.damageNumbers, (v) => { S.damageNumbers = v; save(); })),
        h('div', {}, h('p', { class: 'label' }, 'Camera when you play'), chips([['steady', 'Third-person'], ['overhead', 'Overhead'], ['cinematic', 'Cinematic']], S.camera, (v) => { S.camera = v; save(); })),
        h('div', {}, h('p', { class: 'label' }, 'Mouse turns the camera'), chips([[false, 'Off'], [true, 'On']], !!S.mouseLook, (v) => { S.mouseLook = v; save(); })),
        h('div', {}, h('p', { class: 'label' }, 'Mouse / stick sensitivity'), chips([[0.5, 'Low'], [1, 'Normal'], [1.6, 'High'], [2.4, 'Very high']], S.mouseSens ?? 1, (v) => { S.mouseSens = v; save(); })),
        h('div', {}, h('p', { class: 'label' }, 'Field of view'), chips([[48, 'Narrow'], [55, 'Normal'], [64, 'Wide'], [72, 'Very wide']], S.fov ?? 55, (v) => { S.fov = v; save(); })),
        h('div', {}, h('p', { class: 'label' }, 'Camera shake'), chips([[0, 'Off'], [0.5, 'Low'], [1, 'Full']], S.shake, (v) => { S.shake = v; save(); })),),
      h('div', { class: 'panel grid' }, vol('master', 'Master'), CHANNELS.map(([k, l]) => vol(k, l)), h('button',{class:'btn',onclick:()=>this.audio.announce('ready')},'Test announcer')),
      h('div', { class: 'panel' }, h('h3', {}, 'Controls'),
        h('p', {}, h('b', {}, 'Keyboard: '), this.input.help('kbA', false)), h('p', {}, h('b', {}, 'Xbox controller: '), this.input.help('pad')),
        h('p', { class: 'sub' }, 'Esc pauses. With one player the camera follows from behind; with several on one screen it shows everyone.')),
      h('div', { class: 'panel row' }, h('button', { class: 'btn', onclick: () => { store.clearRecords(); toast('Records cleared.'); } }, 'Clear match records')),
    ), { back: () => this.home(), shot: null });
  }
}
