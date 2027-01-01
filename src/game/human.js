import {escapeCombo,recover,pushBeam} from '../sim/advanced.js';
// Player controller: turns one input frame per simulation step into fighter actions. It has
// no randomness, so a match replays exactly from its seed plus the recorded input frames.
import { BTN } from '../input/input.js';
import { len2, angleTo, wrapAngle } from '../sim/util.js';

const STRING = { jab: 'cross', cross: 'kick', uppercut: 'airKick' };
const BUFFER = 0.22; // seconds a press waits for the fighter to become free

export class HumanController {
  // source(): returns { mx, mz, held, pressed } for this step (world-space move vector)
  constructor(fighter, world, source) { this.f = fighter; this.w = world; this.source = source; this.buf = null; this.isHuman = true; }

  onEvent() {}

  update(dt) {
    const f = this.f, w = this.w;
    const inp = this.source() || { mx: 0, mz: 0, held: 0, pressed: 0 };
    const { held, pressed } = inp;
    if (f.target && f.target.state === 'ko') f.target = null;
    if (pressed & BTN.TARGET) this.cycleTarget();
    f.intent.mx = inp.mx; f.intent.mz = inp.mz; f.intent.run = true;
    // holding dash after the burst keeps sprinting
    f.intent.sprint = !!(held & BTN.DASH) && (inp.mx || inp.mz) !== 0;

    if(((pressed&BTN.LIGHT)&&pushBeam(f))||
       ((pressed&BTN.DODGE)&&(held&BTN.BLOCK)&&escapeCombo(f))||
       ((pressed&(BTN.DODGE|BTN.HEAVY))&&recover(f,!!(pressed&BTN.DODGE)))){
      this.buf=null;return;
    }

    // newest press goes into a short buffer so inputs during recovery are not lost
    const actionBits = pressed & ~(BTN.TARGET | BTN.PAUSE | BTN.BLOCK | BTN.LOCK);
    if (actionBits) this.buf = { bits: actionBits, t: BUFFER };
    else if (this.buf) { this.buf.t -= dt; if (this.buf.t <= 0) this.buf = null; }

    if ((held & BTN.BLOCK) && !(this.buf && this.buf.bits & BTN.DODGE)) {
      if (f.state === 'block' || f.canAct()) { f.startBlock(0.1); this.buf = null; return; }
    }
    if (!this.buf) return;
    if (this.tryAction(this.buf.bits)) this.buf = null;
  }

  tryAction(bits) {
    const f = this.f, w = this.w, opp = w.targetOf(f);
    const dist = opp ? len2(opp.pos.x - f.pos.x, opp.pos.z - f.pos.z) : 99;
    // chaining inside an attack string
    if (f.state === 'attack' && f.action?.kind === 'move' && !f.action.queue.length) {
      const cur = f.action.id;
      if((bits&BTN.HEAVY)&&cur==='airKick'){f.action.queue.push('jumpSlam');return true}
      if ((bits & BTN.GRAB) && cur === 'cross') { f.action.queue.push('sweep'); return true; }
      if ((bits & BTN.LIGHT) && STRING[cur]) { f.action.queue.push(STRING[cur]); return true; }
      if ((bits & BTN.HEAVY) && (cur === 'jab' || cur === 'cross')) { f.action.queue.push(cur === 'jab' ? 'uppercut' : 'heavy'); return true; }
    }
    if (bits & BTN.DODGE) {
      let dx = f.intent.mx, dz = f.intent.mz;
      if (Math.abs(dx) + Math.abs(dz) < 0.05 && opp) { dx = f.pos.x - opp.pos.x; dz = f.pos.z - opp.pos.z; } // back-step
      return f.startDodge(dx, dz);
    }
    if (bits & BTN.JUMP) { if (!f.canAct()) return false; f.startJump(); return true; }
    if (bits & BTN.DASH) {
      if (!f.canAct()) return false;
      let dx = f.intent.mx, dz = f.intent.mz;
      if (Math.abs(dx) + Math.abs(dz) < 0.05 && opp) { dx = opp.pos.x - f.pos.x; dz = opp.pos.z - f.pos.z; }
      f.startDash(dx, dz); return true;
    }
    if (!f.canAct()) return false;
    const airborne = f.pos.y > 0.5;
    if (airborne && (bits & BTN.LIGHT)) return f.startAttack('airKick');
    if (airborne && (bits & BTN.HEAVY)) return f.startAttack('jumpSlam');
    if (bits & BTN.ULT) return f.startCast('ult');
    if (bits & BTN.TRANSFORM) return f.startCast('transform');
    const abs = [BTN.AB1, BTN.AB2, BTN.AB3, BTN.AB4];
    for (let k = 0; k < 4; k++) if (bits & abs[k]) return f.startCast(k);
    if (bits & BTN.LIGHT) return f.startAttack(opp && opp.pos.y > 0.8 && dist < 2.6 ? 'airKick' : 'jab');
    if (bits & BTN.HEAVY) return f.startAttack(dist > 3.4 ? 'dashStrike' : opp && opp.state === 'down' && dist < 3 ? 'jumpSlam' : 'heavy');
    if (bits & BTN.GRAB) return f.startAttack(dist < 1.9 ? 'grab' : 'sweep');
    if (bits & BTN.TAUNT) return f.startTaunt();
    return true; // nothing usable in this press
  }

  // next enemy clockwise from the current target (by angle around the player)
  cycleTarget() {
    const f = this.f, list = this.w.enemiesOf(f);
    if (list.length < 2) { f.target = null; return; }
    const cur = this.w.targetOf(f);
    const a0 = angleTo(f.pos, cur.pos);
    const sorted = list.filter((e) => e !== cur).map((e) => ({ e, d: (wrapAngle(angleTo(f.pos, e.pos) - a0) + Math.PI * 2) % (Math.PI * 2) })).sort((a, b) => a.d - b.d);
    f.target = sorted[0].e;
  }
}
