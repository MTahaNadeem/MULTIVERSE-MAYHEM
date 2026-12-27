// Reel Studio: cuts a finished match into a short vertical (or wide/square) video. It replays
// the chosen highlights by re-simulating the match, composites the 3D view and the HUD into a
// canvas at the target size, adds title and end cards, and records canvas + game audio with
// MediaRecorder in real time. Pauses the recorder while it skips between highlights.
import { Session } from '../game/session.js';
import { pickForReel } from '../sim/highlights.js';

export const REEL_FORMATS = {
  '9:16': { w: 1080, h: 1920, label: 'Vertical 9:16 (Reels, Shorts, TikTok)' },
  '16:9': { w: 1920, h: 1080, label: 'Wide 16:9 (YouTube)' },
  '1:1': { w: 1080, h: 1080, label: 'Square 1:1 (feed post)' },
};
export const REEL_LENGTHS = [15, 30, 45, 60];

export function videoMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  const list = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  return list.find((t) => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } }) || null;
}

export function defaultTexts(result) {
  const s = result.summary, T = s.teamCount;
  const groups = [...new Array(T).keys()].map((t) => s.names.filter((n, i) => s.teams[i] === t).join(' & '));
  const champ = groups[s.winner] || '';
  return {
    title: 'WHO WOULD WIN?',
    subtitle: groups.join(' vs '),
    question: 'Who should fight next?',
    cta: 'Comment your matchup',
    caption: `${groups.join(' vs ')}: ${champ} took it ${s.wins[s.winner] ?? ''}-${Math.max(...s.wins.filter((w, i) => i !== s.winner), 0)}. Bro really thought this was going to be an easy fight 💀 Who should fight next?\n\n#whowouldwin #multiversemayhem #aibattle #gaming #shorts`,
  };
}

// Choose clips that fill the fight part of a reel. Slow motion stretches clips a little.
export function planClips(result, seconds, { titleDur = 2.4, endDur = 3.2 } = {}) {
  const fight = Math.max(6, seconds - titleDur - endDur);
  const clips = pickForReel(result.highlights, fight / 1.15);
  if (!clips.length) { const d = result.summary.duration; clips.push({ t0: Math.max(0, d - 14), t1: d - 3, label: 'Finish', score: 1 }); }
  return { clips, titleDur, endDur, fight };
}

export class ReelRecorder {
  // o: { view, audio, canvas (the 3D canvas), result, format, fps, length, clips, texts, hudSettings, renderScale, onProgress, onDone, onError }
  constructor(o) {
    this.o = o; this.state = 'idle';
    const f = REEL_FORMATS[o.format] || REEL_FORMATS['9:16'];
    this.W = f.w; this.H = f.h;
    this.comp = document.createElement('canvas'); this.comp.width = this.W; this.comp.height = this.H;
    this.g = this.comp.getContext('2d');
  }

  async start() {
    const o = this.o, record = o.record !== false;
    const mime = videoMime();
    if (record && !mime) throw new Error('This browser cannot record video (MediaRecorder is missing).');
    if (record && !this.comp.captureStream) throw new Error('This browser cannot capture a canvas stream.');
    const rp = o.result.replay;
    this.session = new Session({ slots: rp.slots, settings: rp.settings, view: o.view, audio: o.audio, devices: rp.devices, replay: { inputs: rp.inputs }, hudSettings: o.hudSettings, maxSteps: 40 });
    o.view.resize(this.W, this.H, o.renderScale || 1);
    this.clipI = 0; this.t = 0; this.clipT = 0; this.flash = 0;
    const first = o.clips[0];
    this.session.seek(Math.max(0, first.t0 - o.titleDur * 0.6));
    this.view = o.view;
    if (!record) { this.state = 'recording'; this.phase = 'title'; this.rec = null; this.lastT = performance.now(); return; }
    const stream = this.comp.captureStream(o.fps || 30);
    const at = o.audio?.stream?.();
    if (at) for (const tr of at.getAudioTracks()) stream.addTrack(tr);
    this.chunks = [];
    const bps = this.W * this.H >= 1920 * 1080 ? 10_000_000 : 6_000_000;
    this.rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bps, audioBitsPerSecond: 160_000 });
    this.mime = mime;
    this.rec.ondataavailable = (e) => { if (e.data && e.data.size) this.chunks.push(e.data); };
    this.rec.onstop = () => this.finish();
    this.rec.onerror = (e) => { this.state = 'error'; o.onError?.(e.error || new Error('Recording failed')); };
    this.rec.start(500);
    this.startedAt = this.lastT = performance.now();
    this.state = 'recording';
    this.phase = 'title';
  }

  // one rendered frame while recording. Time comes from the wall clock, not the caller, so the
  // reel stays in step with the recorder even when frames are slow (it gets choppier, not slower).
  tick() {
    if (this.state !== 'recording') return;
    const now = performance.now(), dt = Math.min(0.5, Math.max(0, (now - this.lastT) / 1000));
    this.lastT = now;
    const o = this.o, s = this.session, m = s.match;
    this.t += dt;
    const total = o.length, endStart = total - o.endDur;
    const clip = o.clips[this.clipI];
    // move to the next clip when this one is over (and we are not in the end card)
    if (this.t < endStart && clip && m.time >= clip.t1) {
      const next = o.clips[this.clipI + 1];
      if (next) {
        this.clipI++;
        if (next.t0 > m.time + 0.6) {
          this.rec?.pause();
          s.seek(next.t0);
          this.rec?.resume();
          this.lastT = performance.now(); // the seek itself is not part of the video
          this.flash = 1;
        }
        this.labelT = this.t;
      } else if (!this.holdEnd) this.holdEnd = true;
    }
    if (this.phase === 'title' && this.t >= o.titleDur) { this.phase = 'clips'; this.labelT = this.t; }
    s.tick(dt, {});
    // composite
    const g = this.g, W = this.W, H = this.H;
    g.drawImage(o.view.canvas, 0, 0, W, H);
    s.hud.overlay = {
      title: o.texts.title, subtitle: o.texts.subtitle, question: o.texts.question, cta: o.texts.cta,
      label: this.phase === 'clips' ? o.clips[this.clipI]?.label : null, labelT: this.labelT ?? 0,
      t: this.t, dur: total, titleDur: o.titleDur, endDur: o.endDur,
    };
    s.drawHud(g, W, H, { noClear: true });
    if (this.flash > 0) { g.fillStyle = `rgba(255,255,255,${this.flash * 0.8})`; g.fillRect(0, 0, W, H); this.flash = Math.max(0, this.flash - dt * 6); }
    o.onProgress?.(Math.min(1, this.t / total), this.t);
    if (this.t >= total) this.stop();
  }

  stop() {
    if (this.state !== 'recording') return;
    this.state = 'stopping';
    if (!this.rec) { this.state = 'done'; this.session?.end(); this.o.onDone?.(null); return; }
    try { this.rec.stop(); } catch { this.finish(); }
  }

  finish() {
    if (this.state === 'done') return;
    this.state = 'done';
    this.session?.end();
    if (this.cancelled) { this.o.onDone?.(null); return; }
    const blob = new Blob(this.chunks, { type: this.mime.split(';')[0] });
    this.o.onDone?.({ blob, mime: this.mime, seconds: this.t, width: this.W, height: this.H, ext: this.mime.includes('mp4') ? 'mp4' : 'webm' });
  }
  cancel() { this.cancelled = true; this.stop(); }
}

// Load a recorded blob into a <video> to check it really plays: duration and frame size.
export function probeVideo(blob) {
  return new Promise((resolve) => {
    const v = document.createElement('video'); v.muted = true; v.preload = 'metadata';
    const url = URL.createObjectURL(blob);
    const done = (r) => { URL.revokeObjectURL(url); resolve(r); };
    v.onloadedmetadata = () => {
      if (v.duration === Infinity || isNaN(v.duration)) { v.currentTime = 1e6; v.ontimeupdate = () => { v.ontimeupdate = null; done({ ok: true, duration: v.duration, w: v.videoWidth, h: v.videoHeight }); }; }
      else done({ ok: true, duration: v.duration, w: v.videoWidth, h: v.videoHeight });
    };
    v.onerror = () => done({ ok: false });
    setTimeout(() => done({ ok: false, timeout: true }), 8000);
    v.src = url;
  });
}
