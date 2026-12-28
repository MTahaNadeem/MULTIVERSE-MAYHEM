// The game shell: render loop, the background match behind the menus, and the main screens
// (home, battle setup, fighter picker, fight, pause, results, replay, settings).
import { BattleView, TEAM_COLORS } from '../render/view.js';
import { AudioEngine } from '../audio/audio.js';
import { InputManager, CONTROL_HELP } from '../input/input.js';
import { Session } from '../game/session.js';
import { store } from '../game/store.js';
import { GAME, QUALITY } from '../config.js';
import { MODES } from '../sim/match.js';
import { PERSONALITY_NAMES } from '../data/fighters.js';
import { h, $, toast, chips, select, field, fighterSwatch, fmtTime, shuffle } from './dom.js';

// Tuned so a hard-AI boss beats normal-AI heroes about 30% of the time (60 simulated matches each).
const BOSS_BY_HEROES = { 2: { hp: 2.1, power: 1.25, size: 1.15 }, 3: { hp: 3.6, power: 1.4, size: 1.25 }, 4: { hp: 4.6, power: 1.55, size: 1.32 } };
export const FORMATS = {
  '1v1':  { label: '1 vs 1', teams: () => [0, 1] },
  '2v2':  { label: '2 vs 2', teams: () => [0, 0, 1, 1] },
  'ffa3': { label: '3-way free-for-all', teams: () => [0, 1, 2] },
  'ffa4': { label: '4-way free-for-all', teams: () => [0, 1, 2, 3] },
  '2v1':  { label: '2 vs 1', teams: () => [0, 0, 1], handicap: () => ({ 2: { hp: 2.45, power: 1.25 } }) },
  'coop': { label: 'Co-op vs boss', teams: (n) => [...new Array(n).fill(0), 1], handicap: (n) => ({ [n]: BOSS_BY_HEROES[n] }), boss: true },
};
export const DEVICES = [['ai', 'AI'], ['kbA', 'Keyboard left'], ['kbB', 'Keyboard right'], ['pad0', 'Gamepad 1'], ['pad1', 'Gamepad 2'], ['pad2', 'Gamepad 3'], ['pad3', 'Gamepad 4']];
const DIFFS = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard'], ['expert', 'Expert'], ['legendary', 'Legendary']];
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
    this.setup = this.defaultSetup();
    this.resize();
    addEventListener('resize', () => this.resize());
    const unlock = () => this.audio.start().then(() => { this.audio.setMusic(this.mode !== 'menu', 0.5); this.audio.ambience(true); });
    addEventListener('pointerdown', unlock, { once: true }); addEventListener('keydown', unlock, { once: true });
    this.last = performance.now();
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
      el.textContent = `${Math.round(st.fps)} fps · worst ${Math.round(st.worst)} ms · CPU ${st.ms.toFixed(1)} ms · GPU ${v.gpuExt ? st.gpu.toFixed(1) + ' ms' : 'n/a'}\n${v.q.label} · ${c.drawingBufferWidth}×${c.drawingBufferHeight} · ${v.renderer.info.render.calls} draws · ${this.gpuName}`;
    }, 500);
  }

  hudSettings(extra = {}) { return { lang: this.settings.lang, damageNumbers: this.settings.damageNumbers, watermark: '', ...extra }; }

  resize() {
    if (this.mode === 'reel') return;
    const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2);
    this.view.resize(w, h);
    this.hudCanvas.width = Math.round(w * dpr); this.hudCanvas.height = Math.round(h * dpr);
    this.hudDpr = dpr; this.W = w; this.H = h;
  }

  frame(t) {
    const dt = Math.min(0.05, Math.max(0, (t - this.last) / 1000)); this.last = t;
    const inp = this.input.poll();
    const g = this.g;
    try {
      if (this.recorder) { this.recorder.tick(dt); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.hudCanvas.width, this.hudCanvas.height); }
      else if (this.session) {
        if (this.mode === 'live' && this.input.anyPause(inp)) this.togglePause();
        this.session.tick(dt, inp);
        g.setTransform(this.hudDpr, 0, 0, this.hudDpr, 0, 0);
        this.session.drawHud(g, this.W, this.H, { hideHud: this.mode === 'attract' });
      } else { this.view.frame(dt); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.hudCanvas.width, this.hudCanvas.height); }
      if (this.net?.tick) this.net.tick(dt, inp);
      if (this.screenTick) this.screenTick(dt);
    } catch (e) { console.error(e); this.fatal(e); }
    requestAnimationFrame((t2) => this.frame(t2));
  }

  fatal(e) {
    if (this.failed) return; this.failed = true;
    this.session = null; this.recorder = null;
    this.show(h('div', { class: 'screen' }, h('div', { class: 'panel' }, h('h3', {}, 'Something went wrong'), h('p', { class: 'sub' }, String(e?.message || e)), h('button', { class: 'btn hot', onclick: () => location.reload() }, 'Reload'))));
  }

  show(content, { ingame = false } = {}) {
    this.ui.replaceChildren(...[content].flat());
    this.ui.scrollTop = 0;
    document.body.classList.toggle('ingame', ingame);
    this.screenTick = null;
    const f = this.ui.querySelector('[autofocus]') || this.ui.querySelector('.btn.hot');
    if (f) f.focus({ preventScroll: true });
  }
  click() { this.audio.ui('click'); }

  // ---- background match ---------------------------------------------------------------------
  startAttract() {
    if (!this.settings.attract) { this.endSession(); this.view.detach(); return; }
    if (this.mode === 'attract' && this.session) return;
    const roster = store.roster();
    const pick = shuffle(roster);
    const fmt = Math.random() < 0.5 ? [0, 1] : Math.random() < 0.5 ? [0, 0, 1, 1] : [0, 1, 2];
    const slots = fmt.map((t, i) => ({ def: pick[i % pick.length], team: t, control: 'ai', difficulty: 'hard' }));
    this.endSession();
    this.mode = 'attract';
    const token = this.loadToken = {};
    this.view.preload(slots.map((x) => x.def)).then(() => {
      if (this.loadToken !== token || this.mode !== 'attract' || this.session) return;
      this.attractSession(slots);
    }).catch((e) => console.warn('attract preload', e));
  }
  attractSession(slots) {
    this.session = new Session({ slots, settings: { mode: 'balanced', bestOf: 1, introTime: 5 }, view: this.view, audio: null, attract: true, hudSettings: this.hudSettings(), onEnd: () => setTimeout(() => { if (this.mode === 'attract') { this.session = null; this.startAttract(); } }, 600) });
    this.view.director.shakeScale = 0.4;
  }
  endSession() {
    if (this.session) this.session.end();
    this.session = null; this.input.enabled = false; this.input.setCapture(null);
    removeEventListener('beforeunload', this.leaveGuard);
  }
  // Ctrl is the dodge key and Ctrl+W closes a tab, so ask before leaving a match.
  leaveGuard = (e) => { e.preventDefault(); e.returnValue = ''; };

  // ---- home ---------------------------------------------------------------------------------
  home() {
    this.startAttract();
    if (this.audio.ctx) this.audio.setMusic(false);
    const item = (label, small, fn, cls = '') => h('button', { class: 'btn ' + cls, onclick: () => { this.click(); fn(); } }, label, small ? h('small', {}, small) : null);
    const last = this.results[0];
    this.show(h('div', { class: 'screen home' },
      h('div', { class: 'logo' }, h('h1', {}, GAME.title.split(' ')[0], h('span', {}, GAME.title.split(' ').slice(1).join(' '))), h('p', {}, GAME.tagline)),
      h('div', { class: 'menu' },
        item('Play now', 'you vs AI in Green Valley · keyboard + mouse', () => this.quickPlay(), 'hot'),
        item('Battle setup', '1v1 · teams · free-for-all · co-op', () => this.setupScreen()),
        item('Watch AI battle', 'random 1 vs 1', () => this.quickBattle()),
        item('Tournament', '4 or 8 fighters', () => import('./tournament-screen.js').then((m) => m.tournamentScreen(this))),
        item('Play online', 'host or join a room', () => import('../net/online.js').then((m) => m.onlineScreen(this))),
        item('Fighters', 'roster and character editor', () => import('./fighters-screen.js').then((m) => m.fightersScreen(this))),
        item('Settings', null, () => this.settingsScreen()),
      ),
      h('p', { class: 'now' }, `${GAME.title} ${GAME.version} · private build · local players on keyboard, mouse and gamepads`),
    ));
  }

  quickPlay() {
    const r = store.roster(), me = r.find((d) => d.id === 'kenzo') || r[0], foe = r.find((d) => d.id === 'kaida') || r[1];
    this.startMatch({ slots: [{ def: me, team: 0, control: 'human' }, { def: foe, team: 1, control: 'ai', difficulty: 'normal' }], settings: { mode: 'balanced', bestOf: 3, arena: 'valley' }, devices: ['kbA', null] });
  }

  quickBattle() {
    const p = shuffle(store.roster());
    this.startMatch({ slots: [{ def: p[0], team: 0, control: 'ai', difficulty: 'hard' }, { def: p[1], team: 1, control: 'ai', difficulty: 'hard' }], settings: { mode: 'balanced', bestOf: 3 }, devices: [null, null] });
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
    const free = shuffle(roster.filter((d) => !used.has(d.id)));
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
          h('div', { class: 'dot', style: { background: fighterSwatch(d) } }), h('div', {}, h('b', {}, d.name), h('span', {}, d.style))),
        field('Controlled by', select(DEVICES.map(([v, l]) => [v, v === 'ai' ? 'AI' : l]), x.device, (v) => { x.device = v; rerender(); })),
        x.device === 'ai' ? h('div', { class: 'row' },
          h('div', { style: { flex: 1 } }, field('Skill', select(DIFFS, x.difficulty, (v) => (x.difficulty = v)))),
          h('div', { style: { flex: 1 } }, field('Personality', select([['', 'Own'], ...PERSONALITY_NAMES.map((p) => [p, p[0] + p.slice(1).toLowerCase()])], x.personality, (v) => (x.personality = v))))) : h('p', { class: 'sub' }, 'Player: ' + deviceLabel(x.device)),
      );
    };
    this.show(h('div', { class: 'screen' },
      h('div', { class: 'top' }, h('button', { class: 'btn ghost small', onclick: () => this.home() }, '← Back'), h('h2', {}, 'Battle setup'), h('div', { class: 'grow' }),
        h('button', { class: 'btn small', onclick: () => { const p = shuffle(roster); s.slots.forEach((x, i) => (x.id = p[i % p.length].id)); rerender(); } }, 'Shuffle fighters')),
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
    this.startMatch({ slots, settings, devices: s.slots.map((x) => (x.device === 'ai' ? null : x.device)) });
  }

  picker(current, onPick) {
    const roster = store.roster();
    const close = () => ov.remove();
    const card = (d) => h('button', { class: 'card' + (d.id === current ? ' sel' : ''), type: 'button', onclick: () => { this.click(); close(); onPick(d.id); } },
      h('div', { class: 'sw', style: { background: fighterSwatch(d) } }), h('div', { class: 'nm' }, d.name), h('div', { class: 'st' }, `${d.style} · ${d.personality[0] + d.personality.slice(1).toLowerCase()}`),
      h('div', { class: 'st' }, [...d.abilities.map((a) => a.name), d.ultimate?.name].filter(Boolean).join(' · ')));
    const ov = h('div', { class: 'overlay', onclick: (e) => { if (e.target === ov) close(); } },
      h('div', { class: 'panel', style: { width: 'min(1100px, 100%)', maxHeight: '90vh', overflow: 'auto' } },
        h('div', { class: 'top' }, h('h3', { style: { margin: 0 } }, 'Choose a fighter'), h('div', { class: 'grow' }),
          h('button', { class: 'btn small', onclick: () => { close(); onPick(shuffle(roster)[0].id); } }, 'Random'), h('button', { class: 'btn ghost small', onclick: close }, 'Close')),
        h('div', { class: 'grid' }, roster.map(card))));
    ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    this.ui.append(ov);
    ov.querySelector('.card.sel, .card')?.focus();
  }

  // ---- live match ---------------------------------------------------------------------------
  // cfg: { slots, settings, devices, onEnd?(result), backLabel?, remote? }
  async startMatch(cfg) {
    this.endSession();
    this.audio.start();
    this.mode = 'loading'; this.lastCfg = cfg; this.failed = false;
    const token = this.loadToken = {};
    const bar = h('div', { class: 'loadbar' }, h('i', { style: { width: '0%' } }));
    this.show(h('div', { class: 'screen loading' }, h('div', { class: 'panel' }, h('h3', {}, 'Loading fighters'), h('p', { class: 'sub' }, cfg.slots.map((x) => x.def.name).join(' · ')), bar)));
    try { await this.view.preload(cfg.slots.map((x) => x.def), (k) => { bar.firstChild.style.width = Math.round(k * 100) + '%'; }); }
    catch (e) { console.warn('preload', e); }
    if (this.loadToken !== token) return;
    this.mode = 'live';
    const humans = cfg.devices.map((d, i) => (d ? i : -1)).filter((i) => i >= 0);
    const cam = this.settings.camera;
    const follow = humans.length === 1 && cam !== 'cinematic' && cam !== 'overhead' ? humans[0] : -1;
    this.session = new Session({
      slots: cfg.slots, settings: cfg.settings, view: this.view, audio: this.audio, devices: cfg.devices,
      hudSettings: this.hudSettings(), remoteInput: cfg.remoteInput, onSimEvent: cfg.onSimEvent, playerLabels: cfg.playerLabels,
      playerCam: humans.length > 0 && cam !== 'cinematic', follow, followDev: follow >= 0 ? cfg.devices[follow] : null,
      onEnd: (r) => this.onMatchEnd(r, cfg),
    });
    this.view.director.shakeScale = this.settings.shake;
    this.view.director.sens = this.settings.mouseSens ?? 1;
    this.view.director.followFov = this.settings.fov ?? 55;
    this.input.enabled = true;
    if (follow >= 0 && cfg.devices[follow] === 'kbA') this.input.setCapture($('#gl'));
    if (humans.length) addEventListener('beforeunload', this.leaveGuard);
    cfg.onStart?.(this.session);
    this.fightScreen(cfg);
  }

  fightScreen(cfg) {
    const humans = cfg.devices.map((d, i) => (d ? { d, i } : null)).filter(Boolean);
    const spectate = !humans.length;
    const names = cfg.slots.map((s) => s.def.name);
    const help = h('div', { class: 'helpwrap' }, humans.map(({ d, i }, k) => h('div', { class: 'help' }, h('b', {}, `P${k + 1} · ${names[i]} · ${deviceLabel(d)}: `), CONTROL_HELP[d.startsWith('pad') ? 'pad' : d])));
    const bar = h('div', { class: 'ingame-bar live' },
      h('button', { class: 'btn small', onclick: () => this.togglePause() }, 'Pause'),
      spectate && !cfg.remote ? chips([[1, '1×'], [2, '2×'], [4, '4×']], 1, (v) => { if (this.session) this.session.speed = v; }, 'Speed') : null,
      humans.length ? h('button', { class: 'btn small ghost', onclick: () => help.style.opacity = help.style.opacity === '0' ? '1' : '0' }, 'Controls') : null);
    this.show([bar, help], { ingame: true });
    if (humans.length) setTimeout(() => { if (help.isConnected) help.style.opacity = '0'; }, 14000);
  }

  togglePause() {
    const s = this.session; if (!s || this.mode !== 'live') return;
    if (this.lastCfg?.remote) { toast('Online matches cannot be paused.'); return; }
    const existing = this.ui.querySelector('.overlay.pause');
    if (existing) { existing.remove(); s.paused = false; return; }
    s.paused = true;
    const resume = () => { ov.remove(); s.paused = false; };
    const humans = this.lastCfg.devices.filter(Boolean);
    const ov = h('div', { class: 'overlay pause live' }, h('div', { class: 'panel' },
      h('h3', {}, 'Paused'),
      h('button', { class: 'btn hot', onclick: resume }, 'Resume'),
      h('button', { class: 'btn', onclick: () => { ov.remove(); this.startMatch({ ...this.lastCfg, settings: { ...this.lastCfg.settings, seed: undefined } }); } }, 'Restart match'),
      h('button', { class: 'btn', onclick: () => { ov.remove(); this.endSession(); this.mode = 'menu'; (this.lastCfg.onQuit || (() => this.home()))(); } }, 'Quit to menu'),
      humans.length ? h('div', { class: 'sub' }, [...new Set(humans.map((d) => (d.startsWith('pad') ? 'pad' : d)))].map((d) => h('p', {}, h('b', {}, (d === 'pad' ? 'Gamepad' : deviceLabel(d)) + ': '), CONTROL_HELP[d]))) : null));
    this.ui.append(ov);
  }

  onMatchEnd(result, cfg) {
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
        h('h2', { class: 'winner', style: { color: s.winner >= 0 ? TEAM_COLORS[s.winner % TEAM_COLORS.length] : '#fff' } }, `${win} ${plural ? 'win' : 'wins'}`),
        h('p', { class: 'score', style: { font: '700 26px var(--ui)', margin: '6px 0 0' } }, teams.map((t, i) => `${t} ${s.wins[i]}`).join('  ·  ')),
        h('div', { style: { marginTop: '10px' } }, s.rounds.map((r) => h('div', { class: 'muted' }, `Round ${r.round}: ${r.winner >= 0 ? teams[r.winner] : 'Draw'} · ${r.method.toLowerCase()} · ${fmtTime(r.time)}${r.comeback ? ' · comeback' : ''}`)))),
      h('div', { class: 'row' },
        h('button', { class: 'btn hot', onclick: () => this.replayScreen(result, 0, back) }, 'Watch replay'),
        this.lastCfg && !this.lastCfg.onEnd && !this.lastCfg.remote ? h('button', { class: 'btn', onclick: () => this.startMatch({ ...this.lastCfg, settings: { ...this.lastCfg.settings, seed: undefined } }) }, 'Rematch') : null,
        h('button', { class: 'btn', onclick: () => this.setupScreen() }, 'Battle setup'),
        h('button', { class: 'btn ghost', onclick: goBack }, back ? 'Back' : 'Home')),
      h('div', { class: 'panel' }, h('h3', {}, 'Highlights'),
        best.length ? best.map((x) => h('div', { class: 'hl' }, h('time', {}, fmtTime(x.peak)), h('span', {}, x.label), h('button', { class: 'btn small', onclick: () => this.replayScreen(result, Math.max(0, x.t0 - 0.5), back) }, 'Watch'))) : h('p', { class: 'sub' }, 'No standout moments were detected.')),
      h('div', { class: 'panel scroll' }, h('table', {},
        h('thead', {}, h('tr', {}, h('th', {}, ''), s.names.map((n, i) => h('th', { class: 'n', style: { color: col(i) } }, n)))),
        h('tbody', {}, rows.map(([label, fn]) => h('tr', {}, h('th', {}, label), st.map((x, i) => h('td', { class: 'n' }, String(fn(x, i) ?? 0)))))))),
    ));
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
    this.startAttract();
    const S = this.settings;
    const save = () => store.saveSettings(S);
    const vol = (k, label) => field(`${label}: ${Math.round(S.volume[k] * 100)}%`, h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: S.volume[k], oninput: (e) => { S.volume[k] = +e.target.value; e.target.parentElement.firstChild.textContent = `${label}: ${Math.round(S.volume[k] * 100)}%`; this.audio.setVolumes(S.volume); save(); } }));
    this.show(h('div', { class: 'screen' },
      h('div', { class: 'top' }, h('button', { class: 'btn ghost small', onclick: () => this.home() }, '← Back'), h('h2', {}, 'Settings')),
      h('div', { class: 'panel' }, h('p', { class: 'label' }, 'Graphics quality'),
        chips(Object.entries(QUALITY).map(([k, q]) => [k, q.label]), S.quality, (v) => { S.quality = v; save(); this.view.setQuality(v); this.resize(); this.endSession(); this.mode = 'menu'; this.startAttract(); }),
        h('p', { class: 'sub', style: { marginTop: '8px' } }, 'Low: 75% resolution, hard shadows, sparse grass. Medium: full resolution, no post effects. High: soft shadows, more grass and trees. Ultra: 125% resolution, 4K shadows, ambient occlusion and light bloom.'),
        h('div', { style: { marginTop: '8px' } }, h('p', { class: 'label' }, 'Performance readout (F3)'), chips([[true, 'On'], [false, 'Off']], !!S.showPerf, (v) => this.setPerf(v)))),
      h('div', { class: 'panel' }, h('p', { class: 'label' }, 'Fighter speech'),
        chips([['en', 'English'], ['ru', 'Roman Urdu'], ['ur', 'Urdu'], ['en+ur', 'English + Urdu'], ['en+ru', 'English + Roman Urdu'], ['off', 'Off']], S.lang, (v) => { S.lang = v; save(); })),
      h('div', { class: 'panel grid' },
        h('div', {}, h('p', { class: 'label' }, 'Damage numbers'), chips([[true, 'On'], [false, 'Off']], S.damageNumbers, (v) => { S.damageNumbers = v; save(); })),
        h('div', {}, h('p', { class: 'label' }, 'Camera when you play'), chips([['steady', 'Third-person'], ['overhead', 'Overhead'], ['cinematic', 'Cinematic']], S.camera, (v) => { S.camera = v; save(); })),
        h('div', {}, h('p', { class: 'label' }, 'Mouse / stick sensitivity'), chips([[0.5, 'Low'], [1, 'Normal'], [1.6, 'High'], [2.4, 'Very high']], S.mouseSens ?? 1, (v) => { S.mouseSens = v; save(); })),
        h('div', {}, h('p', { class: 'label' }, 'Field of view'), chips([[48, 'Narrow'], [55, 'Normal'], [64, 'Wide'], [72, 'Very wide']], S.fov ?? 55, (v) => { S.fov = v; save(); })),
        h('div', {}, h('p', { class: 'label' }, 'Camera shake'), chips([[0, 'Off'], [0.5, 'Low'], [1, 'Full']], S.shake, (v) => { S.shake = v; save(); })),
        h('div', {}, h('p', { class: 'label' }, 'Match behind the menus'), chips([[true, 'On'], [false, 'Off']], S.attract, (v) => { S.attract = v; save(); this.endSession(); this.mode = 'menu'; this.startAttract(); }))),
      h('div', { class: 'panel grid' }, vol('master', 'Master volume'), vol('music', 'Music'), vol('sfx', 'Effects')),
      h('div', { class: 'panel' }, h('h3', {}, 'Controls'),
        h('p', {}, h('b', {}, 'Keyboard + mouse: '), CONTROL_HELP.kbA), h('p', {}, h('b', {}, 'Keyboard (arrows): '), CONTROL_HELP.kbB), h('p', {}, h('b', {}, 'Xbox controller: '), CONTROL_HELP.pad),
        h('p', { class: 'sub' }, 'Click the game to capture the mouse; Esc releases it and pauses. Ctrl is dodge: the browser asks before Ctrl+W can close the tab during a match. With one local player the camera follows you from behind with lock-on; with several it switches to the overhead camera.')),
      h('div', { class: 'panel row' }, h('button', { class: 'btn', onclick: () => { store.clearRecords(); toast('Records cleared.'); } }, 'Clear match records')),
    ));
  }
}
