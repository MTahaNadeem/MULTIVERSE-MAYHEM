// Host snapshots and guest controls travel over WebRTC. Repeated event IDs and press counters keep inputs reliable.
import { DialogueDirector } from '../game/dialogue.js';
import { HUD } from '../ui/hud.js';
import { BTN, toWorld } from '../input/input.js';

export const PRESENCE_LIMIT = 4096;
const BUDGET = 48000; // leave room for the small fields that share the object
import { bytes, packSnap, unpackSnap, round } from './codec.js';
export { bytes, packSnap, unpackSnap };

// ---- host ---------------------------------------------------------------------------------
export class NetHost {
  // room: a joined (named) room; slotPeers: [peer label or null per slot]
  constructor(room, slotPeers, matchNo) {
    this.room = room; this.slotPeers = slotPeers; this.matchNo = matchNo;
    this.events = []; this.nextId = 1; this.lastPc = {}; this.seq = 0; this.lastSend = 0;
    this.stats = { maxBytes: 0, trimmed: 0, sent: 0 };
  }
  onSimEvent(e) { this.events.push({ id: this.nextId++, e: JSON.parse(JSON.stringify(e, round)) }); }

  // input for a remote-controlled slot, from that peer's presence (untrusted: clamp everything)
  inputFor(side) {
    const peer = this.slotPeers[side];
    const p = peer && this.room.peers().find((x) => x.peer === peer);
    const inp = p?.presence?.mmi;
    if (!inp || inp.match!==this.matchNo || typeof inp !== 'object' || (p.inputAt && performance.now()-p.inputAt>1250)) return { mx: 0, mz: 0, held: 0, pressed: 0 };
    const q = (v) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, Math.round(v * 32) / 32)) : 0);
    let mx = q(inp.mx), mz = q(inp.mz); const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    const held = (inp.h | 0) & 0xdfff;
    const pc = Array.isArray(inp.pc) ? inp.pc : [];
    const last = this.lastPc[side] || [];
    let pressed = 0;
    BITS.forEach((bit, i) => { const c = pc[i] | 0, was = last[i] | 0; if (c !== was) pressed |= bit; });
    this.lastPc[side] = BITS.map((b, i) => pc[i] | 0);
    return { mx: Math.round(mx * 32) / 32, mz: Math.round(mz * 32) / 32, held: held & ~BTN.PAUSE, pressed: pressed & ~BTN.PAUSE };
  }

  // publish the newest state (called every rendered frame; the platform coalesces)
  send(session) {
    const now = performance.now();
    const step = 1000 / 30;
    if (this.lastSend && now < this.nextSend - 1) return;
    this.nextSend = this.lastSend && now < this.nextSend + step ? this.nextSend + step : now + step;
    this.lastSend = now;
    const m = session.match;
    const snap = packSnap(session.display?.cine && session.display.t === m.time ? session.display : m.snapshot());
    const cues=session.dialogue?.encode?.(m.time);
    if(cues?.length)snap.vo=cues;
    if(session.playback)snap.playback={...session.playback,paused:session.paused||m.done};
    const cutoff = m.time - 0.45;
    this.events = this.events.filter((x) => x.e.t >= cutoff);
    let ev = this.events.slice();
    let pkt = { n: this.matchNo, q: ++this.seq, s: snap, e: ev };
    let size = bytes({ mms: pkt });
    while (size > BUDGET && ev.length) { ev = ev.slice(Math.ceil(ev.length / 4)); pkt.e = ev; size = bytes({ mms: pkt }); this.stats.trimmed++; }
    if (size > BUDGET) { for (const f of snap.f.v || []) { const i = snap.f.k.indexOf('cds'); if (i >= 0) f[i] = null; } size = bytes({ mms: pkt }); }
    this.stats.maxBytes = Math.max(this.stats.maxBytes, size); this.stats.sent++;
    if (size <= BUDGET) this.room.presence({ mms: pkt }).catch(() => {});
  }
  stop() { this.room.presence({ mms: null }).catch(() => {}); }
}
const BITS = Object.values(BTN);

// ---- player -------------------------------------------------------------------------------
// Sends this viewer's controls: held buttons, a world-space move vector and a press counter
// per button (so a press is never lost between two presence updates).
export class NetInput {
  constructor(room, device, match) { this.match=match; this.room = room; this.device = device; this.pc = BITS.map(() => 0); this.last = ''; }
  update(state, view) {
    const raw = state[this.device]; if (!raw) return;
    BITS.forEach((b, i) => { if (raw.pressed & b) this.pc[i]++; });
    if(raw.pressed & BTN.LOCK)view.director.toggleLock();
    const cf = view.director.controlFrame();
    const w = toWorld(raw.x, raw.y, cf.pos, cf.look);
    const msg = { match:this.match, mx: w.mx, mz: w.mz, h: raw.held, pc: this.pc };
    const key = JSON.stringify(msg);
    if (key !== this.last || performance.now() - (this.lastAt||0)>250) { this.lastAt=performance.now(); this.last = key; this.room.presence({ mmi: msg }).catch(() => {}); }
  }
}

// Draws the host's match: no simulation here, only snapshots and events.
export class ClientSession {
  // info: { defs, teams, sizes, arena, names, ids, teamCount, controls, devices, bestOf, playerLabels, heights, seed }
  constructor({ view, audio, info, hudSettings, matchNo }) {
    this.hudSettings=hudSettings;this.view = view; this.audio = audio; this.info = info; this.matchNo = matchNo;
    view.attach({ looks:info.looks, defs: info.defs, teams: info.teams, sizes: info.sizes, arena: info.arena });
    this.hud = new HUD(info, hudSettings);
    this.dialogue = new DialogueDirector({ ids: info.ids, teams: info.teams, seed: info.seed });
    audio?.prepareCast?.(info.ids);
    this.lastId = 0; this.lastQ = 0; this.gotAt = 0; this.interval = 50; this.time = 0; this.snap = null; this.introT = 0;
    if (audio) { audio.setMusic(true, 0.8); audio.ambience(true); }
  }
  receive(pkt) {
    if (!pkt || pkt.n !== this.matchNo || !(pkt.q > this.lastQ)) return;
    this.lastQ = pkt.q;
    let snap;
    try { snap = unpackSnap(pkt.s); } catch { return; }
    if (!Array.isArray(snap.f) || snap.f.length !== this.info.defs.length) return;
    const events = (Array.isArray(pkt.e) ? pkt.e : []).filter((x) => x && x.id > this.lastId && x.e && typeof x.e.type === 'string').map((x) => { this.lastId = Math.max(this.lastId, x.id); return x.e; });
    const now = performance.now();
    if (this.gotAt) this.interval = this.interval * 0.8 + Math.min(200, now - this.gotAt) * 0.2;
    this.gotAt = now; this.snap = snap; this.time = snap.t;
    const r=snap.playback;
    const cut=r&&r.cut!==this.lastCut;
    if(r){
      const d=this.view.director;
      if(cut||this.camera!==r.camera){d.snapNext=true;d.chaseInit=false}
      this.camera=r.camera;
      d.playerCam=r.camera!==-1;
      d.follow=r.camera>=0&&r.camera<snap.f.length?r.camera:-1;
      if(cut){
        this.view.vfx.clear();d.cut(null);this.audio?.stopAllBeams();
        this.hud=new HUD(this.info,this.hudSettings);
        this.dialogue=new DialogueDirector({ids:this.info.ids,teams:this.info.teams,seed:this.info.seed});
        this.audio?.resetDialogue?.();this.lastCut=r.cut;
      }
    }
    this.view.push(snap, events);
    if(cut){this.view.prev=this.view.cur;this.view.poseCut=true;this.introT=snap.t}
    this.dialogue.receive(snap.vo);
    for (const e of events) {
      this.hud.onEvent(e, snap, this.view.ctx);

      if (this.audio) { this.audio.onEvent(e, (x, z) => this.pan(x, z)); if (e.type === 'explosion' && e.sub === 'lightning') this.audio.thunder(); }
    }
    if (this.audio) this.audio.syncBeams(snap);
    if(r?.paused)this.audio?.stopLine?.();
    else this.audio?.dialogue?.(this.dialogue.lines,snap.t);
  }
  pan(x, z) { const p = this.view.project(x, 1, z); return p ? Math.max(-0.8, Math.min(0.8, (p.x / this.view.size.w) * 2 - 1)) : 0; }
  tick(dt) {
    if (this.snap?.mp === 'intro'&&!this.snap.playback?.paused) this.introT += dt;
    const alpha = this.gotAt ? Math.min(1, (performance.now() - this.gotAt) / Math.max(16, this.interval)) : 1;
    const paused=this.snap?.playback?.paused;
    this.view.frame(paused?0:dt,paused?1:alpha);
  }
  drawHud(g, W, H) {
    if (!this.snap||this.snap.playback?.clean){g.clearRect(0,0,W,H);return}
    this.hud.draw(g, W, H, this.view.snap || this.snap, this.view, { time: this.time, featured: this.view.director.featured, introT: this.introT, lines: this.dialogue.active(this.time), calm: this.view.director.playerCam });
  }
  end() { this.audio?.stopAllBeams(); }
}
