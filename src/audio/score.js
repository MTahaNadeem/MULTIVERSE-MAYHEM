export class Score {
  constructor(ctx,bus,samples) {
    this.c=ctx; this.bus=bus; this.samples=samples;
    this.mode='menu';
  }
  start(){this.samples.ready.then(()=>this.scene(this.mode))}
  scene(mode){
    this.mode=mode;
    if(this.playing===mode)return;
    const track=this.samples.play(mode==='fight'?'battle':'menu',this.bus,0,1,0,true);
    if(!track)return;
    this.track?.stop(.65);
    track.gain.setTargetAtTime(mode==='fight'?.39:.48,this.c.currentTime,.22);
    this.track=track;this.playing=mode;
  }
  drum(t,v,f){
    const o=this.c.createOscillator(), g=this.c.createGain();
    o.frequency.setValueAtTime(f*1.8,t);o.frequency.exponentialRampToValueAtTime(f*.6,t+.14);
    g.gain.setValueAtTime(v*.28,t);g.gain.exponentialRampToValueAtTime(.0001,t+.24);
    o.connect(g);g.connect(this.bus);o.start(t);o.stop(t+.25);
  }
}
