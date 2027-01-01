// Fetch through the standalone asset resolver in the single-file build.
const names = 'select ready fight one two three final ko time victory sudden parry jab thump snap slam menu battle wild0 wild1 wild2 wild3 wild4 wild5 wild6 wild7'.split(' ');
export class Samples {
  constructor(ctx) {
    this.ctx = ctx;
    this.buffers = new Map();
    this.ready = this.load();
  }
  async load(keys=names) {
    // Limit concurrent decodes on machines already loading meshes.
    const pending = [...new Set(keys)].filter(k=>!this.buffers.has(k));
    const worker = async () => {
      while (pending.length) {
        const key = pending.shift();
        try {
          const path = 'assets/sound/' + key + '.mp3';
          const data = await fetch(globalThis.__soundAsset?.('file:///' + path) ?? path);
          this.buffers.set(key, await this.ctx.decodeAudioData(await data.arrayBuffer()));
        } catch (err) { console.warn('Audio unavailable', key, err); }
      }
    };
    await Promise.all([worker(),worker()]);
  }
  play(key, bus, volume, rate=1, pan=0, loop=false) {
    const buffer = this.buffers.get(key);
    if (!buffer) return;
    const ctx=this.ctx, s=ctx.createBufferSource(), g=ctx.createGain();
    s.buffer=buffer; s.loop=loop; s.playbackRate.value=rate;
    s.connect(g);
    g.gain.value=volume;
    if (pan && ctx.createStereoPanner) {
      const p=ctx.createStereoPanner();
      p.pan.value=Math.max(-1,Math.min(1,pan));
      g.connect(p);p.connect(bus);
    } else g.connect(bus);
    s.start();
    return {source:s,gain:g.gain,stop(seconds=.04){
      g.gain.cancelScheduledValues(ctx.currentTime);
      g.gain.setTargetAtTime(0,ctx.currentTime,seconds/4);
      s.stop(ctx.currentTime+seconds);
    }};
  }
}
