// Host-only edit decisions. One displayed frame travels per snapshot, never the
// whole replay buffer. Live time, events, scores and simulation stay monotonic.
export class Cinema {
  constructor() { this.frames = []; }

  capture(s, events) {
    const t = s.t;
    if (s.mp === 'countdown' || s.mp === 'intro') {
      this.frames.length = 0;
      this.finish = this.active = this.winners = null;
      return s;
    }
    if (s.mp === 'fight') {
      this.frames.push(s);
      while (this.frames.length > 72) this.frames.shift();
      for (const e of events) {
        let shot;
        if (e.type === 'cast' && e.ult)
          shot = { kind:'ult', side:e.side, side0:e.side % 2 ? -1 : 1, dur:Math.min(.65, e.castTime || .4), rate:.65, label:e.name };
        if (e.type === 'perfectDodge')
          shot = { kind:'evade', side:e.side, dur:.15, rate:.35 };
        if (e.type === 'clash' || e.type === 'beamClash')
          shot = { kind:'clash', x:e.x, z:e.z, a:e.a, b:e.b, dur:e.type==='clash'?.18:.42, rate:.52 };
        if(e.type==='technique'&&e.kind==='ultimate')
          shot={kind:'clash',label:'Ultimate clash',x:e.x,z:e.z,a:e.a,b:e.b,dur:.5,rate:.4};
        if (shot) this.active = { ...shot, start:t };
      }
      const c = this.active;
      return c && t-c.start < c.dur ? { ...s, cine:{ ...c, age:t-c.start } } : s;
    }

    const result = events.find(e => e.type === 'roundEnd');
    if (result) {
      this.winners = result.winners;
      this.title = result.final ? 'Victory' : 'Round won';
      if (result.method === 'TIME') this.title += '  /  Time';
      if (result.method === 'HILL') this.title += '  /  Hill';
      const ko = events.findLast(e => e.type === 'ko');
      if (ko && result.method === 'KO') this.finish = { side:ko.side, by:ko.by, a0:s.f[ko.side].face + Math.PI/2, start:t };
    }
    const end = this.finish;
    if (s.mp === 'roundEnd' && end) {
      const age = s.pt;
      if (age < .65) {
        if (age <= .26) this.frames.push(s);
        return { ...s, cine:{ ...end, kind:'ko', age, dur:.65, rate:age < .24 ? .24 : 1 } };
      }
      if (age < 2.85 && this.frames.length >= 3) {
        const frames = this.frames, dur = 2.2;
        const first = Math.max(frames[0].t, end.start-.95);
        const last = frames[frames.length-1].t;
        const span = Math.max(.001,last-first);
        const target = first+span*(age-.65)/dur;
        const frame = frames.find(f => f.t >= target) || frames[frames.length-1];
        return { ...frame, t, mp:s.mp, pt:age, phase:s.phase, wins:s.wins,
          cine:{ ...end, kind:'replay', age:age-.65, dur, rate:1, speed:span/dur, marker:(end.start-first)/span, offset:frame.t-end.start } };
      }
    }
    const sides = this.winners?.filter(i => s.f[i]?.st !== 'ko');
    if (sides?.length) return { ...s, cine:{ kind:'victory', label:this.title, sides, dur:10, rate:1,
      age:s.mp==='matchEnd' ? s.pt : s.pt-(end ? 2.85 : 0), start:t-s.pt } };
    return s;
  }
}
