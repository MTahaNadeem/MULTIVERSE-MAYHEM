// In-fight HUD drawn on a 2D canvas (so reels record it): health/energy/ultimate bars for up
// to eight fighters grouped by team, timer and round pips, announcer, combos, damage numbers,
// speech bubbles, intro name cards, ability callouts and reel title/end cards.
import { TEAM_COLORS } from '../render/view.js';

const F_UI = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif';
const F_BIG = 'Anton, Impact, "Arial Black", sans-serif';
const F_UR = '"Noto Nastaliq Urdu", "Jameel Noori Nastaleeq", "Segoe UI", Tahoma, sans-serif';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const easeOut = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
// Over-head tag colours for players, in slot order (P1 red, P2 blue, P3 green, P4 yellow).
const PLAYER_COLORS = ['#ff4d6d', '#3fb4ff', '#53f08a', '#ffd23f', '#c58bff', '#ff9a3c', '#3fffe0', '#ff6bd5'];
const ABILITY_KEYS = { kbA: ['1', '2', '3', '4', '5'], kbB: ['7', '8', '9', '0', '-'], pad: ['LB+X', 'LB+Y', 'LB+B', 'LB+A', 'RT'] };

function rr(g, x, y, w, h, r) { r = Math.min(r, h / 2, w / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function skew(g, x, y, w, h, s) { g.beginPath(); g.moveTo(x + s, y); g.lineTo(x + w, y); g.lineTo(x + w - s, y + h); g.lineTo(x, y + h); g.closePath(); }

export class HUD {
  // info: { names, ids, teams, teamCount, defs, controls: ['ai'|'human'|'remote'], devices }
  constructor(info, settings = {}) {
    this.info = info; this.settings = { lang: 'en', damageNumbers: true, watermark: '', ...settings };
    this.trail = info.names.map(() => 1); this.announce = null; this.banner = null;
    this.callouts = []; this.combos = new Map(); this.time = 0; this.overlay = null; this.koMarks = new Set();
    this.lastHp = info.names.map(() => 1);
  }

  onEvent(e, snap, ctx) {
    const I = this.info, name = (s) => (I.names[s] || '?').toUpperCase();
    const teamName = (t) => {
      const m = I.teams.map((tm, i) => (tm === t ? i : -1)).filter((i) => i >= 0);
      return m.length === 1 ? name(m[0]) : m.length === 2 ? `${name(m[0])} & ${name(m[1])}` : `TEAM ${t + 1}`;
    };
    switch (e.type) {
      case 'roundStart': this.say(e.sudden ? 'SUDDEN DEATH' : `ROUND ${e.round}`, { sub: e.sudden ? 'Next hit counts double' : I.teamCount > 2 ? 'Last one standing wins' : '', color: e.sudden ? '#ff3b5c' : '#ffffff', dur: 1.4 }); this.koMarks.clear(); break;
      case 'countdown': this.say(String(e.n), { dur: 0.9, size: 1.3 }); break;
      case 'fightStart': this.say('FIGHT!', { dur: 0.9, color: '#ffd23f', size: 1.3 }); break;
      case 'ko': {
        if (ctx.isRoundEndingKo(e)) this.say('K.O.', { dur: 1.8, color: '#ff3b5c', size: 1.5 });
        else this.banner = { text: `${name(e.side)} IS OUT`, t: this.time, dur: 1.8, color: TEAM_COLORS[I.teams[e.side] % 8] };
        this.koMarks.add(e.side);
        break;
      }
      case 'roundEnd': {
        const sub = e.method === 'TIME' ? 'Time up' : e.method === 'TIEBREAK' ? 'Decided on tiebreak' : '';
        if (e.winner < 0) this.say('DRAW', { sub: 'Sudden death next', dur: 2.4, delay: 1.0 });
        else this.say(e.final ? `${teamName(e.winner)} WINS!` : `${teamName(e.winner)} TAKES THE ROUND`, { sub: sub || (e.comeback ? 'What a comeback' : ''), dur: e.final ? 3.2 : 2.4, delay: e.method === 'TIME' ? 0.2 : 1.1, color: TEAM_COLORS[e.winner % 8], size: e.final ? 1.1 : 0.8 });
        break;
      }
      case 'chaosEvent': this.banner = { text: 'CHAOS: ' + e.name.toUpperCase(), t: this.time, dur: 2.4, color: '#c6ff3f' }; break;
      case 'comeback': this.banner = { text: 'COMEBACK!', t: this.time + 1.6, dur: 2, color: '#ffd23f' }; break;
      case 'cast': this.callouts.push({ side: e.side, text: e.name, color: e.color, ult: e.ult, t: this.time }); if (this.callouts.length > 8) this.callouts.shift(); break;
      case 'transformStart': this.callouts.push({ side: e.side, text: e.name, color: e.color, ult: true, t: this.time }); break;
      case 'hit': if (e.side >= 0 && e.combo >= 3) this.combos.set(e.side, { n: e.combo, t: this.time }); break;
      default: break;
    }
  }
  say(text, o = {}) { this.announce = { text, sub: o.sub || '', t: this.time + (o.delay || 0), dur: o.dur || 1.2, color: o.color || '#fff', size: o.size || 1 }; }

  // g: 2D context; W,H: pixel size; snap: interpolated snapshot; view: for projection
  draw(g, W, H, snap, view, extra = {}) {
    this.time = extra.time ?? this.time;
    if (!extra.noClear) g.clearRect(0, 0, W, H);
    if (!snap) return;
    const u = Math.min(W, H) / 100, portrait = H > W * 1.15;
    this.u = u; this.W = W; this.H = H; this.portrait = portrait; this.calm = !!extra.calm;
    const pxScale = W / view.size.w;
    const proj = (x, y, z) => { const p = view.project(x, y, z); return p ? { x: p.x * pxScale, y: p.y * pxScale } : null; };
    const fight = snap.mp === 'fight' || snap.mp === 'countdown' || snap.mp === 'roundEnd' || snap.mp === 'matchEnd';
    if (extra.hideHud) { this.drawOverlay(g, W, H, u); return; }
    if (this.settings.damageNumbers) this.drawFloaters(g, view, proj, u);
    if (fight) this.drawPlayerTags(g, snap, proj, u);
    this.drawBubbles(g, snap, proj, u, extra.lines || []);
    if (fight) this.drawBars(g, snap, u, W, H, portrait);
    this.drawAnnounce(g, W, H, u);
    if (extra.featured >= 0 && snap.mp === 'intro') this.drawNameCard(g, W, H, u, extra.featured, portrait);
    if (snap.mp === 'intro' && extra.featured < 0 && this.info.names.length >= 2) this.drawVersus(g, W, H, u, extra.introT ?? 0);
    if (this.settings.watermark) { g.font = `600 ${2.2 * u}px ${F_UI}`; g.textAlign = 'right'; g.textBaseline = 'bottom'; g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillText(this.settings.watermark, W - 2.2 * u, H - 1.8 * u); }
    this.drawOverlay(g, W, H, u);
  }

  // ---- health bars -----------------------------------------------------------------------------
  drawBars(g, snap, u, W, H, portrait) {
    const I = this.info, F = snap.f;
    const top = portrait ? 4.5 * u : 2.4 * u;
    const teams = [...new Array(I.teamCount).keys()].map((t) => F.map((f, i) => i).filter((i) => I.teams[i] === t));
    const timerW = (portrait ? 13 : 9) * u;
    if (I.teamCount === 2) {
      const bw = (W - timerW - 6 * u) / 2;
      teams.forEach((mem, side) => {
        const right = side === 1;
        let y = top;
        mem.forEach((i, k) => {
          const h = k === 0 ? 2.6 * u : 1.9 * u;
          const w = k === 0 ? bw : bw * 0.8;
          const x = right ? W - 2 * u - w : 2 * u;
          this.bar(g, i, F[i], x, y, w, h, right, u, k === 0);
          // players get room under their bar for the ability strip
          y += h + (k === 0 ? 3.6 * u : 3.1 * u) + (I.controls[i] === 'human' ? 4.4 * u : 0);
        });
      });
      this.drawTimer(g, snap, W / 2, top - 0.6 * u, u, teams.length);
    } else {
      const n = F.length, cols = portrait ? Math.min(n, 2) : n, rows = Math.ceil(n / cols);
      const gap = 1.6 * u, timerSpace = portrait ? 0 : timerW + gap;
      const bw = (W - 4 * u - gap * (cols - 1) - timerSpace) / cols, h = 2.1 * u;
      F.forEach((f, i) => {
        const c = i % cols, r = Math.floor(i / cols);
        let x = 2 * u + c * (bw + gap); if (!portrait && c >= cols / 2) x += timerSpace;
        const y = top + r * (h + 4.8 * u + (I.controls.includes('human') ? 4.4 * u : 0)) + (portrait ? 11 * u : 0);
        this.bar(g, i, f, x, y, bw, h, false, u, true);
      });
      this.drawTimer(g, snap, W / 2, top - 0.6 * u, u, I.teamCount);
      void rows;
    }
    // combo counters near the attacker's bar position (screen side by team)
    for (const [side, c] of this.combos) {
      const age = this.time - c.t; if (age > 1.3) { this.combos.delete(side); continue; }
      const right = I.teamCount === 2 && I.teams[side] === 1;
      const x = right ? W - 4 * u : 4 * u, y = H * (portrait ? 0.3 : 0.32);
      g.save(); g.globalAlpha = clamp(1.3 - age, 0, 1) * 1; g.textAlign = right ? 'right' : 'left'; g.textBaseline = 'middle';
      const s = 1 + Math.max(0, 0.3 - age) * 1.2;
      g.font = `${7 * u * s}px ${F_BIG}`; g.fillStyle = '#ffd23f'; g.shadowColor = 'rgba(40,20,0,0.75)'; g.shadowBlur = 0.5 * u;
      g.fillText(String(c.n), x, y);
      const nw = g.measureText(String(c.n)).width;
      g.font = `700 ${2.6 * u}px ${F_UI}`; g.fillStyle = '#fff'; g.shadowBlur = 0;
      g.fillText('HIT COMBO', right ? x - nw - u : x + nw + u, y + 1.2 * u);
      g.restore();
    }
  }

  bar(g, i, f, x, y, w, h, right, u, main) {
    const I = this.info, team = I.teams[i], col = TEAM_COLORS[team % 8];
    const hpR = clamp(f.hp / f.mhp, 0, 1);
    this.trail[i] = hpR > this.trail[i] ? hpR : this.trail[i] + (hpR - this.trail[i]) * (this.lastHp[i] - hpR > 0.001 ? 0 : 0.04);
    if (Math.abs(this.trail[i] - hpR) < 0.002) this.trail[i] = hpR;
    this.lastHp[i] = hpR;
    const ko = f.st === 'ko';
    g.save();
    // name + tags
    g.font = `700 ${(main ? 2.4 : 2) * u}px ${F_UI}`; g.textBaseline = 'bottom'; g.textAlign = right ? 'right' : 'left';
    g.fillStyle = ko ? 'rgba(255,255,255,0.4)' : '#fff';
    g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 0.6 * u;
    const nm = (I.names[i] || '').toUpperCase();
    const ctl = I.controls[i] === 'human' ? (I.playerLabels?.[i] || 'P') : I.controls[i] === 'remote' ? 'ONLINE' : '';
    g.fillText(nm, right ? x + w : x, y - 0.3 * u);
    if (ctl) {
      const nwid = g.measureText(nm).width; g.font = `700 ${1.5 * u}px ${F_UI}`;
      const tw = g.measureText(ctl).width + 1.2 * u, tx = right ? x + w - nwid - tw - 0.8 * u : x + nwid + 0.8 * u;
      g.shadowBlur = 0; g.fillStyle = this.playerColor(i) || col; rr(g, tx, y - 2.5 * u, tw, 1.9 * u, 0.4 * u); g.fill();
      g.fillStyle = '#0b0b12'; g.textAlign = 'center'; g.fillText(ctl, tx + tw / 2, y - 0.75 * u); g.textAlign = right ? 'right' : 'left';
    }
    g.shadowBlur = 0;
    // frame
    const s = h * 0.55;
    skew(g, x - 0.25 * u, y - 0.25 * u, w + 0.5 * u, h + 0.5 * u, s); g.fillStyle = 'rgba(8,8,16,0.78)'; g.fill();
    g.save(); skew(g, x, y, w, h, s); g.clip();
    g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(x, y, w, h);
    const fillW = (r) => w * r;
    // damage trail
    g.fillStyle = 'rgba(255,240,240,0.85)';
    if (right) g.fillRect(x + w - fillW(this.trail[i]), y, fillW(this.trail[i]), h); else g.fillRect(x, y, fillW(this.trail[i]), h);
    const gr = g.createLinearGradient(x, y, x, y + h);
    const low = hpR < 0.25;
    gr.addColorStop(0, low ? '#ff9a9a' : '#ffffff'); gr.addColorStop(0.18, low ? '#ff3b3b' : col); gr.addColorStop(1, low ? '#8a0a0a' : shade(col, 0.55));
    g.fillStyle = gr;
    if (right) g.fillRect(x + w - fillW(hpR), y, fillW(hpR), h); else g.fillRect(x, y, fillW(hpR), h);
    // shield overlay
    if (f.sh > 0) { g.fillStyle = 'rgba(160,230,255,0.35)'; const sw = fillW(Math.min(1, f.sh * 0.35)); if (right) g.fillRect(x + w - fillW(hpR), y, sw, h * 0.4); else g.fillRect(x + fillW(hpR) - sw, y, sw, h * 0.4); }
    // ticks every 10%
    g.fillStyle = 'rgba(0,0,0,0.25)'; for (let k = 1; k < 10; k++) g.fillRect(x + (w * k) / 10, y + h * 0.55, Math.max(1, 0.12 * u), h * 0.45);
    g.restore();
    // hp number
    g.font = `700 ${h * 0.62}px ${F_UI}`; g.textBaseline = 'middle'; g.textAlign = right ? 'left' : 'right'; g.fillStyle = 'rgba(255,255,255,0.92)';
    g.shadowColor = 'rgba(0,0,0,0.9)'; g.shadowBlur = 0.4 * u;
    g.fillText(String(Math.ceil(f.hp)), right ? x + s + 0.8 * u : x + w - s - 0.8 * u, y + h / 2 + 0.1 * u);
    g.shadowBlur = 0;
    // energy + ultimate meters
    const ey = y + h + 0.45 * u, eh = (main ? 0.55 : 0.45) * u, ew = w * 0.62;
    const ex = right ? x + w - ew - s * 0.4 : x + s * 0.4;
    g.fillStyle = 'rgba(8,8,16,0.7)'; g.fillRect(ex, ey, ew, eh);
    g.fillStyle = '#3fb8ff'; const en = clamp(f.en / 100, 0, 1); if (right) g.fillRect(ex + ew - ew * en, ey, ew * en, eh); else g.fillRect(ex, ey, ew * en, eh);
    const uy = ey + eh + 0.35 * u, uh = (main ? 0.9 : 0.7) * u, seg = 5, uw = w * 0.62, gap = 0.3 * u, sw = (uw - gap * (seg - 1)) / seg;
    const ult = clamp(f.um / 100, 0, 1), ready = ult >= 1;
    for (let k = 0; k < seg; k++) {
      const fx = right ? x + w - s * 0.4 - (k + 1) * sw - k * gap : x + s * 0.4 + k * (sw + gap);
      const fill = clamp(ult * seg - k, 0, 1);
      g.fillStyle = 'rgba(8,8,16,0.7)'; g.fillRect(fx, uy, sw, uh);
      g.fillStyle = ready ? (Math.sin(this.time * 10) > 0 ? '#ff7be5' : '#ffd23f') : '#d94ac0';
      if (right) g.fillRect(fx + sw * (1 - fill), uy, sw * fill, uh); else g.fillRect(fx, uy, sw * fill, uh);
    }
    if (ready) { g.font = `700 ${1.5 * u}px ${F_UI}`; g.textBaseline = 'middle'; g.textAlign = right ? 'right' : 'left'; g.fillStyle = '#ffd23f'; g.fillText('ULT READY', right ? x + w - s * 0.4 - uw - 0.8 * u : x + s * 0.4 + uw + 0.8 * u, uy + uh / 2); }
    // human players get their ability cooldowns
    if (this.info.controls[i] === 'human' && f.cds) this.abilityStrip(g, f, right ? x + w - s * 0.4 : x + s * 0.4, uy + uh + 0.6 * u, u, right, this.info.devices?.[i]);
    // status chips
    const chips = [];
    if (f.burn) chips.push(['BURN', '#ff8a3c']); if (f.st === 'frozen') chips.push(['FROZEN', '#bfefff']); if (f.wet) chips.push(['WET', '#58b6ff']);
    if (f.tr) chips.push(['TRANSFORMED', '#ffd23f']); if (f.rage) chips.push(['RAGE', '#ff3b5c']); if (f.dil) chips.push(['SLOWED', '#9ab8ff']); if (f.inv) chips.push(['HIDDEN', '#c58bff']);
    if (chips.length && !ko) {
      g.font = `700 ${1.4 * u}px ${F_UI}`; g.textBaseline = 'middle';
      let cx = right ? x + w - s * 0.4 - uw - 0.8 * u - (ready ? 8 * u : 0) : x + s * 0.4 + uw + 0.8 * u + (ready ? 8 * u : 0);
      for (const [t, c] of chips) {
        const tw = g.measureText(t).width + u;
        const bx = right ? cx - tw : cx;
        g.fillStyle = c; g.globalAlpha = 0.9; rr(g, bx, ey - 0.1 * u, tw, 1.7 * u, 0.4 * u); g.fill(); g.globalAlpha = 1;
        g.fillStyle = '#0b0b12'; g.textAlign = 'center'; g.fillText(t, bx + tw / 2, ey + 0.75 * u);
        cx = right ? cx - tw - 0.5 * u : cx + tw + 0.5 * u;
      }
    }
    if (ko) { g.font = `${h * 1.1}px ${F_BIG}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(255,59,92,0.95)'; g.fillText('KO', x + w / 2, y + h / 2 + 0.1 * u); }
    // ability callouts below the bar
    const cs = this.callouts.filter((c) => c.side === i && this.time - c.t < 1.8);
    if (cs.length) {
      const c = cs[cs.length - 1], age = this.time - c.t;
      g.globalAlpha = clamp(1.8 - age, 0, 1) * clamp(age * 8, 0, 1);
      g.font = `${(c.ult ? 3.2 : 2.3) * u}px ${F_BIG}`; g.textBaseline = 'top'; g.textAlign = right ? 'right' : 'left';
      g.fillStyle = c.color || '#fff'; g.shadowColor = 'rgba(0,0,0,0.75)'; g.shadowBlur = 0.4 * u;
      const ty = uy + uh + (this.info.controls[i] === 'human' ? 4.6 * u : 0.9 * u);
      g.fillText(c.text.toUpperCase(), (right ? x + w : x) + (right ? -1 : 1) * (1 - easeOut(age * 4)) * 3 * u, ty);
      g.shadowBlur = 0; g.globalAlpha = 1;
    }
    g.restore();
  }

  abilityStrip(g, f, x, y, u, right, device) {
    const keys = ABILITY_KEYS[device?.startsWith('pad') ? 'pad' : device] || ABILITY_KEYS.kbA;
    const n = Math.min(4, f.cds.length), sz = 2.6 * u, gap = 0.5 * u;
    const items = [...f.cds.slice(0, n).map((c, k) => ({ cd: c[0], max: c[1], ok: c[2], key: keys[k] })), { cd: 0, max: 1, ok: f.um >= 100, key: keys[4], ult: true }];
    items.forEach((it, k) => {
      const bx = right ? x - (k + 1) * sz - k * gap : x + k * (sz + gap);
      g.fillStyle = 'rgba(8,8,16,0.8)'; rr(g, bx, y, sz, sz, 0.5 * u); g.fill();
      const ready = it.cd <= 0 && it.ok;
      g.strokeStyle = ready ? (it.ult ? '#ffd23f' : '#3fb8ff') : 'rgba(255,255,255,0.2)'; g.lineWidth = 0.25 * u; rr(g, bx, y, sz, sz, 0.5 * u); g.stroke();
      if (it.cd > 0) { const k2 = clamp(it.cd / it.max, 0, 1); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(bx, y + sz * (1 - k2), sz, sz * k2); }
      g.font = `700 ${1.35 * u}px ${F_UI}`; g.fillStyle = ready ? '#fff' : 'rgba(255,255,255,0.45)'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(it.cd > 0 ? Math.ceil(it.cd) + 's' : it.key, bx + sz / 2, y + sz / 2);
    });
  }

  drawTimer(g, snap, cx, top, u, teamCount) {
    const t = Math.max(0, Math.ceil(snap.timer ?? 0)), sd = snap.sd;
    const w = (this.portrait ? 11 : 8.4) * u, h = 6.2 * u, x = cx - w / 2, y = top + 0.4 * u;
    if (this.portrait && teamCount !== 2) { /* timer sits above the 2x2 grid */ }
    g.save();
    skew(g, x, y, w, h, 1.2 * u); g.fillStyle = 'rgba(8,8,16,0.85)'; g.fill();
    g.strokeStyle = sd ? '#ff3b5c' : 'rgba(255,255,255,0.18)'; g.lineWidth = 0.2 * u; g.stroke();
    g.font = `${4.6 * u}px ${F_BIG}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = t <= 10 && snap.mp === 'fight' ? (Math.sin(this.time * 12) > 0 ? '#ff3b5c' : '#fff') : '#fff';
    g.fillText(String(t), cx, y + h * 0.47);
    // round pips per team
    const need = Math.ceil((this.info.bestOf || 3) / 2), wins = snap.wins || [];
    g.font = `700 ${1.5 * u}px ${F_UI}`; g.fillStyle = 'rgba(255,255,255,0.7)'; g.textBaseline = 'top';
    g.fillText(sd ? 'SUDDEN DEATH' : `ROUND ${snap.round || 1}`, cx, y + h + 0.4 * u);
    const pr = 0.65 * u, rowY = y + h + 2.6 * u;
    const T = wins.length, totalW = T * (need * pr * 2.6) + (T - 1) * 1.4 * u;
    let px = cx - totalW / 2;
    for (let tm = 0; tm < T; tm++) {
      for (let k = 0; k < need; k++) {
        g.beginPath(); g.arc(px + pr, rowY + pr, pr, 0, Math.PI * 2);
        g.fillStyle = k < wins[tm] ? TEAM_COLORS[tm % 8] : 'rgba(255,255,255,0.15)'; g.fill();
        px += pr * 2.6;
      }
      px += 1.4 * u;
    }
    g.restore();
  }

  // ---- centre announcer --------------------------------------------------------------------------
  drawAnnounce(g, W, H, u) {
    const a = this.announce;
    if (a) {
      const age = this.time - a.t;
      if (age > a.dur) this.announce = null;
      else if (age >= 0) {
        const k = easeOut(age * 5), fade = clamp((a.dur - age) * 4, 0, 1);
        const size = 12 * u * a.size * (1.6 - 0.6 * k) * (this.portrait ? 0.9 : 1);
        g.save(); g.globalAlpha = fade * clamp(age * 8, 0, 1);
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${size}px ${F_BIG}`;
        const maxW = W * 0.9, mw = g.measureText(a.text).width;
        if (mw > maxW) g.font = `${size * maxW / mw}px ${F_BIG}`;
        const cy = H * (this.portrait ? 0.44 : 0.42);
        g.lineWidth = 0.9 * u; g.strokeStyle = 'rgba(0,0,0,0.85)'; g.lineJoin = 'round'; g.strokeText(a.text, W / 2, cy);
        g.fillStyle = a.color; g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 0.6 * u; g.lineWidth = 0.5 * u; g.strokeStyle = 'rgba(30,20,10,0.9)'; g.strokeText(a.text, W / 2, cy); g.fillText(a.text, W / 2, cy);
        if (a.sub) { g.shadowBlur = 0; g.font = `700 ${3.2 * u}px ${F_UI}`; g.fillStyle = '#fff'; g.fillText(a.sub, W / 2, cy + size * 0.62); }
        g.restore();
      }
    }
    const b = this.banner;
    if (b) {
      const age = this.time - b.t;
      if (age > b.dur) this.banner = null;
      else if (age >= 0) {
        const k = easeOut(age * 6), fade = clamp((b.dur - age) * 4, 0, 1);
        const y = H * (this.portrait ? 0.62 : 0.66), h = 6 * u;
        g.save(); g.globalAlpha = fade;
        const w = W * 0.75 * k;
        skew(g, W / 2 - w / 2, y, w, h, 2 * u); g.fillStyle = 'rgba(8,8,16,0.85)'; g.fill(); g.strokeStyle = b.color; g.lineWidth = 0.3 * u; g.stroke();
        g.font = `${3.6 * u}px ${F_BIG}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = b.color;
        g.fillText(b.text, W / 2, y + h / 2);
        g.restore();
      }
    }
  }

  drawFloaters(g, view, proj, u) {
    for (const f of view.vfx?.floaters || []) {
      const p = proj(f.x + f.dx * f.t, f.y + f.rise * easeOut(f.t / f.life), f.z); if (!p) continue;
      const k = f.t / f.life, pop = 1 + Math.max(0, 0.15 - f.t) * 4;
      g.save(); g.globalAlpha = clamp((1 - k) * 2.5, 0, 1);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const sz = (f.kind === 'tag' ? 3.0 : 3.6) * u * f.size * pop;
      g.font = f.kind === 'tag' ? `${sz}px ${F_BIG}` : `${sz}px ${F_BIG}`;
      g.lineWidth = 0.55 * u; g.strokeStyle = 'rgba(0,0,0,0.85)'; g.lineJoin = 'round'; g.strokeText(f.text, p.x, p.y);
      g.fillStyle = f.color; g.fillText(f.text, p.x, p.y);
      g.restore();
    }
  }

  // Players' colour, by their order among the slots people control (null for AI fighters).
  playerColor(i) {
    const c = this.info.controls;
    if (c[i] !== 'human' && c[i] !== 'remote') return null;
    let k = 0; for (let j = 0; j < i; j++) if (c[j] === 'human' || c[j] === 'remote') k++;
    return PLAYER_COLORS[k % PLAYER_COLORS.length];
  }

  // A coloured tag over each player's fighter (P1, P2 ... or YOU online), so everyone finds
  // themselves at a glance, even when several heroes share a team colour.
  drawPlayerTags(g, snap, proj, u) {
    const I = this.info;
    I.controls.forEach((c, i) => {
      const col = this.playerColor(i); if (!col) return;
      const f = snap.f[i]; if (!f || f.st === 'ko') return;
      if (i === this.followed) return; // the third-person camera is already behind you
      const h = 1.8 * (I.heights?.[i] ?? 1) * (f.sc || 1);
      const p = proj(f.x, f.y + h + 0.3, f.z); if (!p) return;
      const label = String(I.playerLabels?.[i] || (c === 'remote' ? 'ONLINE' : 'P')).toUpperCase();
      g.save();
      g.font = `700 ${2.3 * u}px ${F_UI}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      const tw = g.measureText(label).width + 1.6 * u, th = 2.8 * u, x = p.x - tw / 2, y = p.y - th - 1.2 * u;
      g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 0.8 * u; g.fillStyle = col;
      rr(g, x, y, tw, th, 0.6 * u); g.fill();
      g.beginPath(); g.moveTo(p.x - 0.9 * u, y + th); g.lineTo(p.x, y + th + 1.1 * u); g.lineTo(p.x + 0.9 * u, y + th); g.closePath(); g.fill();
      g.shadowBlur = 0; g.fillStyle = '#0b0b12'; g.fillText(label, p.x, y + th / 2 + 0.1 * u);
      g.restore();
    });
  }

  drawBubbles(g, snap, proj, u, lines) {
    const lang = this.settings.lang;
    if (lang === 'off') return;
    for (const l of lines) {
      const f = snap.f[l.side]; if (!f) continue;
      const h = 1.8 * (this.info.heights?.[l.side] ?? 1) * (f.sc || 1);
      const p = proj(f.x, f.y + h + 0.55, f.z); if (!p) continue;
      const parts = lang === 'en+ur' ? [[l.text.en, 'en'], [l.text.ur, 'ur']] : lang === 'en+ru' ? [[l.text.en, 'en'], [l.text.ru, 'ru']] : [[l.text[lang] || l.text.en, lang]];
      const age = this.time - l.t;
      const alpha = clamp(age * 6, 0, 1) * clamp((l.t + l.dur - this.time) * 3, 0, 1);
      if (alpha <= 0) continue;
      g.save(); g.globalAlpha = alpha;
      const fs = 2.5 * u * (this.calm ? 0.8 : 1), maxW = Math.min(this.W * (this.portrait ? 0.62 : this.calm ? 0.26 : 0.34), 46 * u);
      const rows = [];
      for (const [txt, lg] of parts) {
        if (!txt) continue;
        g.font = lg === 'ur' ? `${fs * 1.05}px ${F_UR}` : `600 ${fs}px ${F_UI}`;
        for (const r of wrap(g, txt, maxW)) rows.push({ r, lg, w: g.measureText(r).width });
      }
      const lh = (lg) => (lg === 'ur' ? fs * 1.9 : fs * 1.2);
      const bw = Math.max(...rows.map((r) => r.w)) + 2.4 * u, bh = rows.reduce((a, r) => a + lh(r.lg), 0) + 1.6 * u;
      const tagUp = this.playerColor(l.side) && snap.mp !== 'intro' ? 4.4 * u : 0; // sit above the player tag
      let bx = clamp(p.x - bw / 2, u, this.W - bw - u), by = clamp(p.y - bh - 1.6 * u - tagUp, 14 * u, this.H - bh - u);
      const col = TEAM_COLORS[this.info.teams[l.side] % 8];
      rr(g, bx, by, bw, bh, 1.2 * u); g.fillStyle = 'rgba(250,250,255,0.95)'; g.fill();
      g.strokeStyle = col; g.lineWidth = 0.35 * u; g.stroke();
      // tail
      const tx = clamp(p.x, bx + 2 * u, bx + bw - 2 * u);
      g.beginPath(); g.moveTo(tx - u, by + bh); g.lineTo(tx, by + bh + 1.4 * u); g.lineTo(tx + u, by + bh); g.closePath(); g.fillStyle = 'rgba(250,250,255,0.95)'; g.fill();
      let ty = by + 0.8 * u;
      for (const row of rows) {
        g.font = row.lg === 'ur' ? `${fs * 1.05}px ${F_UR}` : `600 ${fs}px ${F_UI}`;
        g.direction = row.lg === 'ur' ? 'rtl' : 'ltr';
        g.fillStyle = '#12121c'; g.textAlign = 'center'; g.textBaseline = 'top';
        g.fillText(row.r, bx + bw / 2, ty + (row.lg === 'ur' ? fs * 0.25 : 0));
        ty += lh(row.lg);
      }
      g.restore();
    }
  }

  drawNameCard(g, W, H, u, i, portrait) {
    const d = this.info.defs[i]; if (!d) return;
    const col = TEAM_COLORS[this.info.teams[i] % 8];
    const x = portrait ? 5 * u : 6 * u, y = portrait ? H * 0.7 : H * 0.62;
    g.save();
    g.font = `${(portrait ? 11 : 10) * u}px ${F_BIG}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    const name = d.name.toUpperCase();
    g.lineWidth = 0.8 * u; g.strokeStyle = 'rgba(0,0,0,0.8)'; g.strokeText(name, x, y);
    g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,0.75)'; g.shadowBlur = 0.6 * u; g.fillText(name, x, y);
    g.shadowBlur = 0;
    g.font = `700 ${3.2 * u}px ${F_UI}`; g.fillStyle = d.look?.glow || col;
    g.fillText(d.style || '', x + 0.4 * u, y + 4.2 * u);
    g.font = `600 ${2.3 * u}px ${F_UI}`; g.fillStyle = 'rgba(255,255,255,0.85)';
    const w = wrap(g, d.description || '', portrait ? W - 10 * u : W * 0.4);
    w.slice(0, 2).forEach((r, k) => g.fillText(r, x + 0.4 * u, y + 7.6 * u + k * 2.9 * u));
    const tag = (d.personality || '').toLowerCase(); g.font = `700 ${1.8 * u}px ${F_UI}`;
    const tw = g.measureText(tag).width + 2 * u; g.fillStyle = col; rr(g, x + 0.4 * u, y - 12.5 * u, tw, 2.6 * u, 0.6 * u); g.fill();
    g.fillStyle = '#0b0b12'; g.textBaseline = 'middle'; g.fillText(tag, x + 1.4 * u, y - 11.2 * u);
    g.restore();
  }

  drawVersus(g, W, H, u, t) {
    const I = this.info;
    if (t > 1.3) return;
    const k = easeOut(t * 2.5), fade = clamp((1.3 - t) * 4, 0, 1);
    g.save(); g.globalAlpha = fade; g.textAlign = 'center'; g.textBaseline = 'middle';
    const groups = [...new Array(I.teamCount).keys()].map((tm) => I.names.filter((n, i) => I.teams[i] === tm).map((n) => n.toUpperCase()).join(' & '));
    const text = groups.join('  VS  ');
    g.font = `${8 * u}px ${F_BIG}`;
    const mw = g.measureText(text).width; if (mw > W * 0.9) g.font = `${8 * u * W * 0.9 / mw}px ${F_BIG}`;
    g.lineWidth = 0.8 * u; g.strokeStyle = 'rgba(0,0,0,0.85)'; g.strokeText(text, W / 2 + (1 - k) * 10 * u, H * 0.5);
    g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,0.75)'; g.shadowBlur = 0.6 * u; g.fillText(text, W / 2 + (1 - k) * 10 * u, H * 0.5);
    g.restore();
  }

  // Reel overlays: { title, subtitle, question, label, t (seconds into reel), dur, titleDur, endDur }
  drawOverlay(g, W, H, u) {
    const o = this.overlay; if (!o) return;
    const portrait = this.portrait;
    if (o.t < o.titleDur) {
      const t = o.t, k = easeOut(t * 2.2), fade = clamp((o.titleDur - t) * 3, 0, 1);
      g.save(); g.globalAlpha = fade;
      g.fillStyle = `rgba(6,4,14,${0.55 * fade})`; g.fillRect(0, 0, W, H);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `${(portrait ? 12 : 11) * u}px ${F_BIG}`;
      g.fillStyle = '#ffd23f'; g.shadowColor = 'rgba(40,20,0,0.75)'; g.shadowBlur = 0.6 * u;
      g.fillText(o.title, W / 2, H * 0.4 - (1 - k) * 6 * u);
      g.shadowBlur = 0;
      g.font = `${(portrait ? 6.5 : 5.5) * u}px ${F_BIG}`; g.fillStyle = '#fff';
      const lines = wrap(g, o.subtitle, W * 0.88);
      lines.forEach((r, i) => g.fillText(r, W / 2, H * 0.4 + 10 * u + i * 7 * u + (1 - k) * 6 * u));
      g.restore();
    }
    if (o.label && o.t >= o.titleDur && o.t < o.dur - o.endDur) {
      const lt = o.t - o.labelT;
      if (lt >= 0 && lt < 1.8) {
        const k = easeOut(lt * 4), fade = clamp((1.8 - lt) * 3, 0, 1);
        g.save(); g.globalAlpha = fade; g.font = `${4.2 * u}px ${F_BIG}`; g.textAlign = 'left'; g.textBaseline = 'middle';
        const tw = g.measureText(o.label.toUpperCase()).width + 4 * u, y = H * (portrait ? 0.78 : 0.82), x = -tw + (tw + 3 * u) * k;
        skew(g, x, y, tw, 6.5 * u, 2 * u); g.fillStyle = '#ffd23f'; g.fill();
        g.fillStyle = '#0b0b12'; g.fillText(o.label.toUpperCase(), x + 2 * u, y + 3.3 * u);
        g.restore();
      }
    }
    const endStart = o.dur - o.endDur;
    if (o.t >= endStart) {
      const t = o.t - endStart, k = easeOut(t * 2.5);
      g.save();
      g.fillStyle = `rgba(6,4,14,${0.7 * k})`; g.fillRect(0, 0, W, H);
      g.globalAlpha = k; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `${(portrait ? 9 : 8) * u}px ${F_BIG}`; g.fillStyle = '#fff';
      const lines = wrap(g, o.question, W * 0.86);
      lines.forEach((r, i) => g.fillText(r, W / 2, H * 0.42 + i * 10 * u - (lines.length - 1) * 5 * u));
      g.font = `700 ${3.6 * u}px ${F_UI}`; g.fillStyle = '#ffd23f';
      g.fillText(o.cta || 'Comment below', W / 2, H * 0.42 + lines.length * 5 * u + 6 * u);
      g.restore();
    }
  }
}

function wrap(g, text, maxW) {
  const words = String(text).split(' '), out = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t; }
  if (cur) out.push(cur);
  return out;
}
function shade(hex, k) { const n = parseInt(hex.slice(1), 16); const r = ((n >> 16) & 255) * k, gg = ((n >> 8) & 255) * k, b = (n & 255) * k; return `rgb(${r | 0},${gg | 0},${b | 0})`; }
