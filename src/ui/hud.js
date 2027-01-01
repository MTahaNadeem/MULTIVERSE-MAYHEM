// In-fight display drawn on a 2D canvas (so reels record it). Thin lines and real portraits at the
// top edge; the middle of the picture stays clear except for the round call.
import { TEAM_COLORS } from '../render/view.js';

const F_UI = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif';
const F_BIG = 'Anton, Impact, "Arial Black", sans-serif';
const F_UR = '"Noto Nastaliq Urdu", "Jameel Noori Nastaleeq", "Segoe UI", Tahoma, sans-serif';
const INK = '#fff9ed', DIM = 'rgba(244,239,228,.66)', COAL = 'rgba(9,17,23,.84)', LINE = 'rgba(244,239,228,.2)', GOLD = '#ffc18a', AMBER = '#ffad68', CLAY = '#fc623a';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const easeOut = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
const PLAYER_COLORS = ['#e0b25a', '#8fb8b0', '#a9bf6a', '#d98a66', '#bfa2c0', '#93b4c9', '#d3b98a', '#c98a84'];
const PAD_KEYS = ['X', 'Y', 'B', 'A', 'RT']; // with LB held
const cased = (s) => String(s || '').replace(/[A-ZÀ-Þ]{3,}/g, (w) => w[0] + w.slice(1).toLowerCase());

function rr(g, x, y, w, h, r) { r = Math.min(r, h / 2, w / 2); g.beginPath(); g.roundRect(x, y, w, h, r); }
function skew(g, x, y, w, h, s) { g.beginPath(); g.moveTo(x + s, y); g.lineTo(x + w, y); g.lineTo(x + w - s, y + h); g.lineTo(x, y + h); g.closePath(); }
function soft(g, u, k = 1) { g.shadowColor = 'rgba(18,20,15,.75)'; g.shadowBlur = 0.9 * u * k; }

export class HUD {
  // info: { names, ids, teams, teamCount, defs, controls: ['ai'|'human'|'remote'], devices }
  constructor(info, settings = {}) {
    this.info = info; this.settings = { lang: 'en', damageNumbers: true, watermark: '', ...settings };
    this.trail = info.names.map(() => 1); this.announce = null; this.banner = null;
    this.callouts = []; this.combos = new Map(); this.time = 0; this.overlay = null; this.koMarks = new Set();
    this.lastHp = info.names.map(() => 1);
  }

  onEvent(e, snap, ctx) {
    const I = this.info, name = (s) => I.names[s] || '?';
    const teamName = (t) => {
      const m = I.teams.map((tm, i) => (tm === t ? i : -1)).filter((i) => i >= 0);
      return m.length === 1 ? name(m[0]) : m.length === 2 ? `${name(m[0])} & ${name(m[1])}` : `Team ${t + 1}`;
    };
    switch (e.type) {
      case 'roundStart': this.say(e.sudden ? 'Sudden death' : `Round ${e.round}`, { sub: e.sudden ? 'Next hit counts double' : snap?.objective?.rule==='hill' ? 'Hold the circle alone for 15 seconds' : I.teamCount > 2 ? 'Last one standing wins' : '', color: e.sudden ? CLAY : INK, dur: 1.5 }); this.koMarks.clear(); break;
      case 'countdown': this.say(String(e.n), { dur: 0.95, size: 1.1, plain: true }); break;
      case 'fightStart': this.say('Fight', { dur: 0.9, color: AMBER, size: 1.35 }); break;
      case 'ko': {
        if (ctx.isRoundEndingKo(e)) this.say('Knockout', { dur: 1.9, color: INK, size: 1.35 });
        else this.banner = { text: `${name(e.side)} is out`, t: this.time, dur: 1.8, color: TEAM_COLORS[I.teams[e.side] % 8] };
        this.koMarks.add(e.side);
        break;
      }
      case 'roundEnd': {
        const sub = e.method === 'TIME' ? 'Time up' : e.method === 'TIEBREAK' ? 'Decided on tiebreak' : '';
        if (e.winner < 0) this.say('Draw', { sub: 'Sudden death next', dur: 2.4, delay: 1.0 });
        else this.say(e.final ? `${teamName(e.winner)} wins` : `${teamName(e.winner)} takes the round`, { sub: sub || (e.comeback ? 'What a comeback' : ''), dur: e.final ? 3.2 : 2.4, delay: e.method === 'TIME' ? 0.2 : 1.3, color: INK, size: e.final ? 1.1 : 0.8 });
        break;
      }
      case 'chaosEvent': this.banner = { text: 'Chaos: ' + e.name, t: this.time, dur: 2.4, color: AMBER }; break;
      case 'comeback': this.banner = { text: 'Comeback', t: this.time + 1.6, dur: 2, color: AMBER }; break;
      case 'cast': this.callouts.push({ side: e.side, text: e.name, color: e.color, ult: e.ult, t: this.time }); if (this.callouts.length > 8) this.callouts.shift(); break;
      case 'transformStart': this.callouts.push({ side: e.side, text: e.name, color: e.color, ult: true, t: this.time }); break;
      case 'hit': if (e.side >= 0 && e.combo >= 3) this.combos.set(e.side, { n: e.combo, t: this.time }); break;
      default: break;
    }
  }
  say(text, o = {}) { this.announce = { text, sub: o.sub || '', t: this.time + (o.delay || 0), dur: o.dur || 1.2, color: o.color || INK, size: o.size || 1, plain: o.plain }; }

  // g: 2D context; W,H: pixel size; snap: interpolated snapshot; view: for projection
  draw(g, W, H, snap, view, extra = {}) {
    const was = this.time; this.time = extra.time ?? this.time; this.frameDt = clamp(this.time - was, 0, 0.1);
    if (!extra.noClear) g.clearRect(0, 0, W, H);
    if (!snap) return;
    const u = Math.min(W, H) / 100, portrait = H > W * 1.15;
    this.u = u; this.W = W; this.H = H; this.portrait = portrait; this.calm = !!extra.calm;
    const pxScale = W / view.size.w;
    const proj = (x, y, z) => { const p = view.project(x, y, z); return p ? { x: p.x * pxScale, y: p.y * pxScale } : null; };
    if (snap.mp !== 'intro' && this.shown === undefined) this.shown = this.time; this.enter = this.shown === undefined ? 0 : easeOut((this.time - this.shown) / 0.9);
    const fight = snap.mp === 'fight' || snap.mp === 'countdown' || snap.mp === 'roundEnd' || snap.mp === 'matchEnd';
    if (extra.hideHud) { this.drawOverlay(g, W, H, u); return; }
    // Full state is present on every snapshot, including after a reconnect.
    if(snap.mp==='fight'&&snap.struggles?.length){
      g.save();
      g.textAlign='center';g.font='700 '+2.2*u+'px '+F_UI;
      snap.struggles.forEach(([a,b,pos,remaining],i)=>{
        const y=H*.23+i*8*u,x=W*.28,width=W*.44;
        g.fillStyle='#15160fea';g.fillRect(x-2*u,y-4*u,width+4*u,7*u);
        g.fillStyle=INK;
        g.fillText(this.info.names[a]+'   ·   TAP PUNCH   ·   '+this.info.names[b],W/2,y-u,width);
        g.fillStyle='#72b6cc';g.fillRect(x,y,width,u);
        g.fillStyle=AMBER;g.fillRect(x,y,width*pos,u);
        g.fillStyle=INK;g.fillRect(x+width*pos-.2*u,y-.3*u,.4*u,1.6*u);
        g.fillRect(x,y+1.8*u,width*Math.max(0,remaining/1.8),.2*u);
      });
      g.restore();
    }
    const c = snap.cine;
    if (c) {
      const replay = c.kind === 'replay', victory = c.kind === 'victory';
      const title = replay ? 'FINAL HIT   /   REPLAY' : victory ? c.label :
        c.kind === 'ko' ? 'KNOCKOUT' : c.kind === 'evade' ? 'PERFECT DODGE' :
        c.kind === 'clash' ? (c.label||'POWER CLASH') : c.label;
      const names = victory ? c.sides.map(i => this.info.names[i]).join('   /   ') :
        replay && c.by >= 0 ? this.info.names[c.by] : '';
      g.save();
      const bar = (victory || replay ? 8 : 5)*u;
      g.fillStyle = '#10120ff5';
      g.fillRect(0,0,W,bar); g.fillRect(0,H-bar,W,bar);
      g.fillStyle = AMBER; g.textBaseline = 'middle';
      g.font = '700 '+2.7*u+'px '+F_UI;
      g.textAlign = 'left'; g.fillText(String(title).toUpperCase(),4*u,H-bar/2,W*.42);
      g.fillStyle = INK; g.textAlign = 'right'; g.fillText(names,W-4*u,H-bar/2,W*.46);
      if (replay) {
        g.fillStyle = GOLD; g.fillRect(0,H-bar,W*c.age/c.dur,.35*u);
        g.fillRect(W*c.marker,H-bar-.4*u,.3*u,1.2*u);
      }
      g.restore();
      return;
    }
    if(fight&&snap.objective){
      const o=snap.objective;
      g.save();
      if(o.r>0){
        g.beginPath();let pen=false;
        for(let i=0;i<=96;i++){
          const a=i*Math.PI/48,p=proj(Math.sin(a)*o.r,.12,Math.cos(a)*o.r);
          if(!p){pen=false;continue}
          if(pen)g.lineTo(p.x,p.y);else g.moveTo(p.x,p.y);
          pen=true;
        }
        g.lineWidth=.52*u;g.strokeStyle=o.rule==='last'?'#ff7755':'#ffcf64';g.stroke();
      }
      const text=o.banner+(o.rule==='raid'?'  ·  Phase '+o.stage:o.rule==='last'?'  ·  Safe radius '+o.r.toFixed(1)+' m':'');
      const scores=o.scores?.map((s,i)=>(this.info.playerLabels?.[i]||this.info.names[i])+' '+s.toFixed(1)).join('   ·   ');
      g.textAlign='center';g.textBaseline='middle';g.font='600 '+2.1*u+'px '+F_UI;
      const width=Math.min(W*.86,Math.max(g.measureText(text).width,g.measureText(scores||'').width)+4*u);
      g.fillStyle='#101a1ede';g.fillRect((W-width)/2,H*.762,width,(scores?6:3.4)*u);
      g.fillStyle='#ffdc95';g.fillText(text,W/2,H*.779,width-2*u);
      if(scores){g.fillStyle='#fff';g.fillText(scores,W/2,H*.804,width-2*u)}
      g.restore();
    }
    if (this.settings.damageNumbers) this.drawFloaters(g, view, proj, u);
    if (fight) this.drawPlayerTags(g, snap, proj, u);
    this.drawBubbles(g, snap, proj, u, extra.lines || []);
    if (fight) this.drawBars(g, snap, u, W, H, portrait);
    this.drawAnnounce(g, W, H, u);
    if (snap.mp === 'intro') this.drawLetterbox(g, W, H, extra.introT ?? 0);
    if (extra.featured >= 0 && snap.mp === 'intro') this.drawNameCard(g, W, H, u, extra.featured, portrait);
    if (snap.mp === 'intro' && extra.featured < 0 && this.info.names.length >= 2) this.drawVersus(g, W, H, u, extra.introT ?? 0);
    if (this.settings.watermark) { g.font = `600 ${2.2 * u}px ${F_UI}`; g.textAlign = 'right'; g.textBaseline = 'bottom'; g.fillStyle = DIM; g.fillText(this.settings.watermark, W - 2.2 * u, H - 1.8 * u); }
    this.drawOverlay(g, W, H, u);
  }

  // ---- health bars -----------------------------------------------------------------------------
  drawBars(g, snap, u, W, H, portrait) {
    const I = this.info, F = snap.f, top = (portrait ? 4 : 3) * u, edge = 3.2 * u;
    g.save(); g.globalAlpha = this.enter; g.translate(0, (this.enter - 1) * 5 * u);
    if (I.teamCount === 2) {
      const bw = Math.min((W - (portrait ? 16 : 20) * u) / 2 - edge, 78 * u);
      for (let side = 0; side < 2; side++) {
        let y = top, k = 0;
        for (let i = 0; i < F.length; i++) { if (I.teams[i] !== side) continue; const s = k ? 0.72 : 1, w = bw * (k ? 0.74 : 1); this.bar(g, i, F[i], side ? W - edge - w : edge, y, w, u * s, side === 1); y += (k ? 9.4 : 12) * u * (k ? 0.86 : 1); k++; }
      }
      this.drawTimer(g, snap, W / 2, top, u);
    } else {
      const n = F.length, cols = portrait ? Math.min(n, 2) : n, gap = 2.4 * u, mid = portrait ? 0 : 15 * u, bw = (W - 2 * edge - gap * (cols - 1) - mid) / cols;
      for (let i = 0; i < n; i++) { const c = i % cols; let x = edge + c * (bw + gap); if (!portrait && c >= cols / 2) x += mid; this.bar(g, i, F[i], x, top + Math.floor(i / cols) * 11 * u + (portrait ? 11 * u : 0), bw, u * 0.84, false); }
      this.drawTimer(g, snap, W / 2, top, u);
    }
    g.restore();
    // the player's own abilities sit in the lower right corner, or under each player's bar when several share the screen
    const me = I.controls.reduce((a, c, i) => (c === 'human' ? [...a, i] : a), []);
    if (me.length === 1 && snap.mp !== 'matchEnd' && F[me[0]].cds) this.abilityDials(g, F[me[0]], W - 3.6 * u, H - 7 * u, u * 1.15, true, I.devices?.[me[0]], I.defs[me[0]]);
    // combo counter
    for (const [side, c] of this.combos) {
      const age = this.time - c.t; if (age > 1.5) { this.combos.delete(side); continue; }
      const right = I.teamCount === 2 && I.teams[side] === 1, x = right ? W - 4 * u : 4 * u, y = H * 0.36, s = 1 + Math.max(0, 0.18 - age) * 1.4, d = right ? -1 : 1;
      g.save(); g.globalAlpha = clamp((1.5 - age) * 3, 0, 1); g.textAlign = right ? 'right' : 'left'; g.textBaseline = 'alphabetic'; soft(g, u);
      g.font = `400 ${7.2 * u * s}px ${F_BIG}`; g.fillStyle = INK; const t = String(c.n), tw = g.measureText(t).width; g.fillText(t, x, y);
      g.font = `500 ${2.6 * u}px ${F_UI}`; g.fillStyle = AMBER; g.fillText('hits', x + d * (tw + 0.9 * u), y);
      g.shadowBlur = 0; g.fillStyle = GOLD; const lw = 11 * u * clamp(1 - age / 1.5, 0, 1); g.fillRect(right ? x - lw : x, y + 1.1 * u, lw, 0.2 * u);
      g.restore();
    }
  }

  // One fighter: portrait, name, health, then energy, stamina and the ultimate in thin lines.
  bar(g, i, f, x, y, w, u, right) {
    const I = this.info, hp = clamp(f.hp / f.mhp, 0, 1), ko = f.st === 'ko', dt = clamp(this.time - (this.barT ?? this.time), 0, 0.1); if (i === 0 || this.lastBar === i) this.barT = this.time; this.lastBar = i;
    const S = this.smooth || (this.smooth = []), a = S[i] || (S[i] = { hp, trail: hp, wait: 0, en: 0, um: 0, sta: 1, flash: 0 });
    const step = this.frameDt ?? 1 / 60; void dt;
    if (hp < a.last - 0.0005) { a.wait = 0.55; a.flash = 1; } a.last = hp;
    a.hp += (hp - a.hp) * Math.min(1, step * 16); a.wait -= step; if (a.trail < a.hp) a.trail = a.hp; else if (a.wait <= 0) a.trail += (a.hp - a.trail) * Math.min(1, step * 4.2); a.flash = Math.max(0, a.flash - step * 3.5);
    a.en += (clamp(f.en / 100, 0, 1) - a.en) * Math.min(1, step * 9); a.um += (clamp(f.um / 100, 0, 1) - a.um) * Math.min(1, step * 9); a.sta += (clamp((f.sta ?? 100) / 100, 0, 1) - a.sta) * Math.min(1, step * 9);
    const pw = 7.2 * u, ph = 9 * u, px = right ? x + w - pw : x, d = right ? -1 : 1, bx = right ? x : x + pw + 1.4 * u, bw = w - pw - 1.4 * u, ready = f.um >= 100;
    const from = right ? bx + bw : bx, seg = (k) => (right ? [bx + bw * (1 - k), bw * k] : [bx, bw * k]);
    g.save();
    // portrait
    g.fillStyle = 'rgba(31,51,38,.72)'; g.fillRect(px, y, pw, ph);
    const im = this.settings.portrait?.(I.defs[i]);
    if (im) { g.save(); g.beginPath(); g.rect(px, y, pw, ph); g.clip(); if (right) { g.translate(px + pw, y); g.scale(-1, 1); } else g.translate(px, y); if (ko) g.globalAlpha *= 0.4; g.drawImage(im, 0, 0, pw, pw * (im.naturalHeight / im.naturalWidth)); g.restore(); }
    if (a.flash > 0) { g.fillStyle = `rgba(216,100,60,${0.45 * a.flash})`; g.fillRect(px, y, pw, ph); }
    // the ultimate fills the edge of the portrait
    g.fillStyle = LINE; g.fillRect(px, y + ph + 0.3 * u, pw, 0.32 * u); g.fillStyle = ready ? AMBER : GOLD; g.fillRect(right ? px + pw * (1 - a.um) : px, y + ph + 0.3 * u, pw * a.um, 0.32 * u);
    if (ready && !ko) { g.strokeStyle = AMBER; g.globalAlpha *= 0.65 + 0.35 * Math.sin(this.time * 4); g.lineWidth = 0.24 * u; g.strokeRect(px, y, pw, ph); g.globalAlpha = this.enter; }
    // name
    g.textAlign = right ? 'right' : 'left'; g.textBaseline = 'alphabetic'; soft(g, u);
    g.font = `600 ${2.9 * u}px ${F_UI}`; g.fillStyle = ko ? DIM : INK; const nm = I.names[i] || ''; g.fillText(nm, from, y + 2.3 * u); let nx = from + d * (g.measureText(nm).width + 1.1 * u);
    const ctl = I.controls[i] === 'human' ? I.playerLabels?.[i] || (I.controls.filter((c) => c === 'human').length > 1 ? 'P' + (I.controls.slice(0, i + 1).filter((c) => c === 'human').length) : 'You') : I.controls[i] === 'remote' ? I.playerLabels?.[i] || 'Online' : '';
    g.font = `500 ${2 * u}px ${F_UI}`; if (ctl) { g.fillStyle = this.playerColor(i) || GOLD; g.fillText(ctl, nx, y + 2.3 * u); nx += d * (g.measureText(ctl).width + 1.1 * u); }
    const tags = [];
    if(f.desperate)tags.push(['Desperate '+Math.ceil(f.desperate)+'s',CLAY]);
    if(f.wall)tags.push(['Wall combo',AMBER]);
    else if(f.assist!=null&&I.controls.some((c,j)=>c==='human'&&j!==f.assist&&I.teams[j]===I.teams[f.assist]))
      tags.push(['Team heavy',AMBER]);
    if(f.st==='hitstun'&&f.combo>=2&&f.en>=40)tags.push(['Block + Dodge',INK]);
    if(f.st==='down')tags.push(['Dodge / Heavy',INK]);
    if (f.tr) tags.push([I.defs[i]?.transform?.name || 'Transformed', AMBER]); if (f.burn) tags.push(['Burning', '#e08a4e']); if (f.st === 'frozen') tags.push(['Frozen', '#b9d3d6']); if (f.wet) tags.push(['Wet', '#8fb0c0']); if (f.rage) tags.push(['Rage', CLAY]); if (f.dil) tags.push(['Slowed', '#b4b9c4']); if (f.inv) tags.push(['Hidden', DIM]);
    for (const [t, c] of ko ? [] : tags.slice(0, 2)) { g.fillStyle = c; g.fillText(t, nx, y + 2.3 * u); nx += d * (g.measureText(t).width + u); }
    if (ko) { g.fillStyle = CLAY; g.fillText('Out', nx, y + 2.3 * u); }
    g.shadowBlur = 0;
    // health
    const hy = y + 3.5 * u, hh = 1.7 * u, low = hp < 0.25; g.fillStyle = COAL; g.fillRect(bx - 0.18 * u, hy - 0.18 * u, bw + 0.36 * u, hh + 0.36 * u);
    let q = seg(a.trail); g.fillStyle = CLAY; g.fillRect(q[0], hy, q[1], hh);
    q = seg(a.hp); g.fillStyle = low ? (Math.sin(this.time * 7) > 0 ? '#e58a5e' : CLAY) : INK; g.fillRect(q[0], hy, q[1], hh); if (!low) { g.fillStyle = 'rgba(107,90,67,.32)'; g.fillRect(q[0], hy + hh * 0.62, q[1], hh * 0.38); }
    // Quarter marks remain legible through damage trails and team colours.
    g.fillStyle='rgba(10,21,28,.55)';
    for(let tick=1;tick<4;tick++)g.fillRect(bx+bw*tick/4,hy,Math.max(1,.13*u),hh);
    if (f.sh > 0) { const k = Math.min(1, f.sh * 0.35); q = seg(Math.min(1, k)); g.fillStyle = 'rgba(143,184,176,.85)'; g.fillRect(q[0], hy, q[1], 0.36 * u); }
    // energy, stamina
    const ey = hy + hh + 0.75 * u, line = (yy, h, k, c, part) => { const L = bw * part; g.fillStyle = COAL; g.fillRect(right ? bx + bw - L : bx, yy, L, h); g.fillStyle = c; g.fillRect(right ? bx + bw - L * k : bx, yy, L * k, h); };
    line(ey, 0.55 * u, a.en, GOLD, 0.66); line(ey + 0.95 * u, 0.34 * u, a.sta, '#8fa05e', 0.66);
    if (ready && !ko) { g.font = `600 ${1.95 * u}px ${F_UI}`; g.textBaseline = 'middle'; g.fillStyle = AMBER; soft(g, u); g.textAlign = right ? 'left' : 'right'; g.fillText('Ultimate ready', right ? bx : bx + bw, ey + 0.7 * u); g.shadowBlur = 0; g.textAlign = right ? 'right' : 'left'; }
    const humans = I.controls.filter((c) => c === 'human').length; if (humans > 1 && I.controls[i] === 'human' && f.cds) this.abilityDials(g, f, from, ey + 3.4 * u, u * 0.72, right, I.devices?.[i]);
    // the name of the move being used
    let c = null; for (const k of this.callouts) if (k.side === i && this.time - k.t < 1.8) c = k;
    if (c) { const age = this.time - c.t; g.globalAlpha = clamp((1.8 - age) * 2.5, 0, 1) * clamp(age * 8, 0, 1); g.font = `${c.ult ? 400 : 500} ${(c.ult ? 3.6 : 2.7) * u}px ${c.ult ? F_BIG : F_UI}`; g.textBaseline = 'top'; g.fillStyle = c.ult ? AMBER : INK; soft(g, u); g.fillText(c.text, from - d * (1 - easeOut(age * 4)) * 2 * u, ey + (humans > 1 && I.controls[i] === 'human' ? 5.6 : 2.3) * u); }
    g.restore();
  }

  // Four abilities and the ultimate as small dials that refill.
  abilityDials(g, f, x, y, u, right, device, def) {
    const keys = device?.startsWith('pad') ? PAD_KEYS : this.settings.keys?.[device] || ['', '', '', '', ''], n = Math.min(4, f.cds.length), r = 2.1 * u, step = 5.3 * u, all = n + 1;
    g.save(); g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let k = 0; k < all; k++) {
      const ult = k === n, cd = ult ? null : f.cds[k], cx = right ? x - r - (all - 1 - k) * step : x + r + k * step, left = ult ? 1 - clamp(f.um / 100, 0, 1) : cd[0] > 0 ? clamp(cd[0] / cd[1], 0, 1) : 0, ok = ult ? f.um >= 100 : cd[0] <= 0 && cd[2];
      g.fillStyle = COAL; g.beginPath(); g.arc(cx, y, r, 0, 7); g.fill(); g.lineWidth = 0.26 * u; g.strokeStyle = LINE; g.stroke();
      g.strokeStyle = ok ? (ult ? AMBER : INK) : 'rgba(244,239,228,.5)'; g.beginPath(); g.arc(cx, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - left)); g.stroke();
      const cap = !ult && cd[0] > 0.95 ? String(Math.ceil(cd[0])) : String(keys[k] ?? '');
      g.font = `600 ${(cap.length > 3 ? 1.1 : cap.length > 1 ? 1.55 : 2.1) * u}px ${F_UI}`; g.fillStyle = ok ? (ult ? AMBER : INK) : 'rgba(244,239,228,.45)'; g.fillText(cap, cx, y + 0.1 * u);
    }
    g.restore();
  }

  // Time in plain figures; a diamond for every round won.
  drawTimer(g, snap, cx, top, u) {
    const t = Math.max(0, Math.ceil(snap.timer ?? 0)), late = t <= 10 && snap.mp === 'fight', need = Math.ceil((this.info.bestOf || 3) / 2), wins = snap.wins || [], y = top + 3 * u;
    g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; soft(g, u);
    skew(g,cx-4.7*u,y-3.1*u,9.4*u,6.3*u,.8*u);
    g.fillStyle=COAL;g.fill();g.shadowBlur=0;
    g.fillStyle=late?CLAY:AMBER;g.fillRect(cx-2.1*u,y+3.05*u,4.2*u,.17*u);
    g.font = `500 ${(late ? 6.8 + 0.5 * Math.max(0, Math.sin(this.time * 6.28)) : 6.4) * u}px ${F_UI}`; g.fillStyle = late || snap.sd ? '#e58a5e' : INK; g.fillText(this.settings.training ? '∞' : String(t), cx, y);
    g.font = `500 ${1.9 * u}px ${F_UI}`; g.fillStyle = DIM; g.fillText(this.settings.training ? 'Training' : snap.sd ? 'Sudden death' : `Round ${snap.round || 1}`, cx, y + 4.4 * u); g.shadowBlur = 0;
    if (!this.settings.training && need > 0) {
      const pip = (x, on, c) => { g.save(); g.translate(x, y); g.rotate(Math.PI / 4); const s = 1.05 * u; g.fillStyle = on ? c : COAL; g.fillRect(-s / 2, -s / 2, s, s); g.strokeStyle = on ? c : 'rgba(244,239,228,.5)'; g.lineWidth = 0.14 * u; g.strokeRect(-s / 2, -s / 2, s, s); g.restore(); };
      if (wins.length === 2) for (let s = 0; s < 2; s++) for (let k = 0; k < need; k++) pip(cx + (s ? 1 : -1) * (5.4 + k * 1.9) * u, k < wins[s], AMBER);
      else wins.forEach((w, s) => { for (let k = 0; k < w; k++) pip(cx + (s - (wins.length - 1) / 2) * 2.4 * u, true, TEAM_COLORS[s % 8]); });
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
        const k = easeOut(age * 3.2), out = clamp((a.dur - age) * 4, 0, 1); let size = 11 * u * a.size;
        g.save(); g.globalAlpha = out * clamp(age * 7, 0, 1); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `400 ${size}px ${F_BIG}`; g.letterSpacing = '0px';
        const mw = g.measureText(a.text).width, max = W * 0.8; if (mw > max) { size *= max / mw; g.font = `400 ${size}px ${F_BIG}`; }
        const cy = H * 0.4, half = Math.min(mw, max) / 2; soft(g, u, 3); g.fillStyle = a.color;
        const grow = 1.08 - 0.08 * k; g.translate(W / 2, cy); g.scale(grow, grow); g.fillText(a.text, 0, 0); g.shadowBlur = 0;
        if (!a.plain) { g.fillStyle = GOLD; const L = 13 * u * k; g.fillRect(-half - 2.5 * u - L, -0.1 * u, L, 0.2 * u); g.fillRect(half + 2.5 * u, -0.1 * u, L, 0.2 * u); }
        if (a.sub) { soft(g, u, 2); g.font = `500 ${3.1 * u}px ${F_UI}`; g.fillStyle = INK; g.fillText(a.sub, 0, size * 0.74); }
        g.restore();
      }
    }
    const b = this.banner;
    if (b) {
      const age = this.time - b.t;
      if (age > b.dur) this.banner = null;
      else if (age >= 0) { g.save(); g.globalAlpha = clamp((b.dur - age) * 4, 0, 1) * clamp(age * 6, 0, 1); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 ${4 * u}px ${F_UI}`; g.fillStyle = b.color; soft(g, u, 2); g.fillText(b.text, W / 2, H * 0.2 + (1 - easeOut(age * 4)) * u); g.restore(); }
    }
  }

  // Two soft bars during the opening, drawn back as the fight begins.
  drawLetterbox(g, W, H, t) { const h = H * 0.075 * easeOut(t * 1.4); g.fillStyle = 'rgba(18,20,15,.94)'; g.fillRect(0, 0, W, h); g.fillRect(0, H - h, W, h); }

  drawFloaters(g, view, proj, u) {
    for (const f of view.vfx?.floaters || []) {
      const p = proj(f.x + f.dx * f.t, f.y + f.rise * easeOut(f.t / f.life), f.z); if (!p) continue;
      const k = f.t / f.life, pop = 1 + Math.max(0, 0.15 - f.t) * 4;
      g.save(); g.globalAlpha = clamp((1 - k) * 2.5, 0, 1);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const sz = (f.kind === 'tag' ? 2.7 : 3.1) * u * f.size * pop;
      g.font = f.kind === 'tag' ? `600 ${sz}px ${F_UI}` : `400 ${sz}px ${F_BIG}`;
      soft(g, u);
      g.fillStyle = f.color; g.fillText(f.kind === 'tag' ? cased(f.text) : f.text, p.x, p.y);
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
      const label = String(I.playerLabels?.[i] || (c === 'remote' ? 'Online' : 'P' + (I.controls.slice(0, i + 1).filter((q) => q === 'human').length)));
      g.save();
      g.font = `700 ${2.3 * u}px ${F_UI}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      const tw = g.measureText(label).width + 1.6 * u, th = 2.8 * u, x = p.x - tw / 2, y = p.y - th - 1.2 * u;
      g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 0.8 * u; g.fillStyle = col;
      rr(g, x, y, tw, th, 0.2 * u); g.fill();
      g.beginPath(); g.moveTo(p.x - 0.9 * u, y + th); g.lineTo(p.x, y + th + 1.1 * u); g.lineTo(p.x + 0.9 * u, y + th); g.closePath(); g.fill();
      g.shadowBlur = 0; g.fillStyle = '#12140f'; g.fillText(label, p.x, y + th / 2 + 0.1 * u);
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
      rr(g, bx, by, bw, bh, 0.3 * u); g.fillStyle = 'rgba(18,20,15,.74)'; g.fill(); void col;
      // tail
      const tx = clamp(p.x, bx + 2 * u, bx + bw - 2 * u);
      g.beginPath(); g.moveTo(tx - u, by + bh); g.lineTo(tx, by + bh + 1.4 * u); g.lineTo(tx + u, by + bh); g.closePath(); g.fill();
      let ty = by + 0.8 * u;
      for (const row of rows) {
        g.font = row.lg === 'ur' ? `${fs * 1.05}px ${F_UR}` : `600 ${fs}px ${F_UI}`;
        g.direction = row.lg === 'ur' ? 'rtl' : 'ltr';
        g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'top';
        g.fillText(row.r, bx + bw / 2, ty + (row.lg === 'ur' ? fs * 0.25 : 0));
        ty += lh(row.lg);
      }
      g.restore();
    }
  }

  drawNameCard(g, W, H, u, i, portrait) {
    const d = this.info.defs[i]; if (!d) return;
    if (this.cardI !== i) { this.cardI = i; this.cardT = this.time; }
    const age = this.time - this.cardT, k = easeOut(age * 2.4), right = this.info.teamCount === 2 && this.info.teams[i] === 1, x = right ? W - 6 * u : 6 * u, y = H * (portrait ? 0.76 : 0.8), s = (1 - k) * 4 * u * (right ? 1 : -1);
    g.save(); g.globalAlpha = clamp(age * 4, 0, 1); g.textAlign = right ? 'right' : 'left'; g.textBaseline = 'alphabetic'; soft(g, u, 2);
    let sz = 11 * u; g.font = `400 ${sz}px ${F_BIG}`; const mw = g.measureText(d.name).width; if (mw > W * 0.5) { sz *= (W * 0.5) / mw; g.font = `400 ${sz}px ${F_BIG}`; }
    g.fillStyle = INK; g.fillText(d.name, x + s, y); g.shadowBlur = 0; g.fillStyle = GOLD; const L = 16 * u * k; g.fillRect(right ? x - L : x, y + 1.8 * u, L, 0.2 * u);
    soft(g, u, 2); g.font = `500 ${3 * u}px ${F_UI}`; g.fillStyle = INK; g.fillText(d.style || '', x + s * 0.5, y + 5.6 * u);
    g.restore();
  }

  // The opening two-shot: each name on its own side.
  drawVersus(g, W, H, u, t) {
    const I = this.info, a = clamp(t * 2.4, 0, 1) * clamp((2.5 - t) * 3, 0, 1); if (a <= 0) return;
    const groups = [...new Array(I.teamCount).keys()].map((tm) => I.names.filter((n, i) => I.teams[i] === tm).join(' and ')), k = easeOut(t * 1.5), n = groups.length;
    g.save(); g.globalAlpha = a; g.textBaseline = 'middle'; soft(g, u, 2.4); g.fillStyle = INK;
    const y = H * 0.81;
    groups.forEach((name, j) => { const two = n === 2, x = two ? (j ? W - 6 * u : 6 * u) : W * ((j + 0.5) / n), max = two ? W * 0.4 : (W / n) * 0.86; g.textAlign = two ? (j ? 'right' : 'left') : 'center'; let sz = (two ? 9 : 6) * u; g.font = `400 ${sz}px ${F_BIG}`; const m = g.measureText(name).width; if (m > max) { sz *= max / m; g.font = `400 ${sz}px ${F_BIG}`; } g.fillText(name, x + (two ? (j ? 1 : -1) * (1 - k) * 5 * u : 0), y); });
    if (n === 2) { g.textAlign = 'center'; g.font = `500 ${3.4 * u}px ${F_UI}`; g.fillStyle = AMBER; g.fillText('versus', W / 2, y); }
    g.restore();
  }

  // Reel overlays: { title, subtitle, question, label, t (seconds into reel), dur, titleDur, endDur }
  drawOverlay(g, W, H, u) {
    const o = this.overlay; if (!o) return;
    const portrait = this.portrait;
    if (o.t < o.titleDur) {
      const t = o.t, k = easeOut(t * 2.2), fade = clamp((o.titleDur - t) * 3, 0, 1);
      g.save(); g.globalAlpha = fade;
      g.fillStyle = `rgba(18,20,15,${0.55 * fade})`; g.fillRect(0, 0, W, H);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `${(portrait ? 12 : 11) * u}px ${F_BIG}`;
      g.fillStyle = AMBER; g.shadowColor = 'rgba(40,20,0,0.75)'; g.shadowBlur = 0.6 * u;
      g.fillText(o.title, W / 2, H * 0.4 - (1 - k) * 6 * u);
      g.shadowBlur = 0;
      g.font = `${(portrait ? 6.5 : 5.5) * u}px ${F_BIG}`; g.fillStyle = INK;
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
        skew(g, x, y, tw, 6.5 * u, 2 * u); g.fillStyle = AMBER; g.fill();
        g.fillStyle = '#12140f'; g.fillText(o.label.toUpperCase(), x + 2 * u, y + 3.3 * u);
        g.restore();
      }
    }
    const endStart = o.dur - o.endDur;
    if (o.t >= endStart) {
      const t = o.t - endStart, k = easeOut(t * 2.5);
      g.save();
      g.fillStyle = `rgba(18,20,15,${0.7 * k})`; g.fillRect(0, 0, W, H);
      g.globalAlpha = k; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `${(portrait ? 9 : 8) * u}px ${F_BIG}`; g.fillStyle = INK;
      const lines = wrap(g, o.question, W * 0.86);
      lines.forEach((r, i) => g.fillText(r, W / 2, H * 0.42 + i * 10 * u - (lines.length - 1) * 5 * u));
      g.font = `700 ${3.6 * u}px ${F_UI}`; g.fillStyle = AMBER;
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
