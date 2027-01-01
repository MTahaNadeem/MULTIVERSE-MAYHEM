// Sparse wildlife and stone ticks. No continuous noise layer.
const cues = {volcano:[7,5],shrine:[0,4,1],court:[3,5,2],valley:[0,1,2],grass:[3,4,0],mesa:[5,7],summit:[6,7]};
export class WorldSound {
  constructor(c,bus,samples) {
    this.c=c;this.samples=samples;
    this.out=c.createGain();this.out.connect(bus);
    this.setField('valley');
  }
  fade(to,sec){this.out.gain.setTargetAtTime(to,this.c.currentTime,sec/3)}
  setField(field) {
    if(this.field===field)return;
    this.current?.stop(.25);
    this.field=field;this.next=this.c.currentTime+1;this.index=0;
  }
  update(){
    if(this.c.currentTime<this.next)return;
    const list=cues[this.field]||cues.valley;
    const key='wild'+list[this.index++%list.length];
    const rate=this.field==='mesa'?.72:this.field==='summit'?.54:1;
    this.current=this.samples.play(key,this.out,.18,rate*(.94+Math.random()*.12),Math.random()-.5);
    this.next=this.c.currentTime+(this.current?8+Math.random()*9:1);
  }
}
