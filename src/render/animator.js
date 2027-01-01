import {stylePose} from './fighting-styles.js';
// Turns the simulation's fighter state into skeletal animation: a locomotion blend (idle, walk,
// jog, sprint) with hips turned toward the travel direction, one-shot clips for attacks and
// reactions whose impact frame is pinned to the simulation's hit time, and procedural layers
// (guard, kicks, look-at, flinch, lean, breathing) applied on top of the clips.
import * as THREE from 'three';
import { MOVES } from '../sim/moves.js';
import { ARMS } from './character.js';

const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const ease = (t) => t * t * (3 - 2 * t);

// Clip per basic move, and the clip time at which its blow lands (measured from the clips).
const MOVE_ANIM = {
  jab: { clip: 'Punch_Jab', hit: 0.22 },
  cross: { clip: 'Punch_Cross', hit: 0.33 },
  heavy: { clip: 'Melee_Hook', hit: 0.28, then: 'Melee_Hook_Rec' },
  uppercut: { clip: 'Melee_Hook', hit: 0.28, then: 'Melee_Hook_Rec', proc: 'uppercut' },
  dashStrike: { clip: 'Shield_Dash', hit: 0.28 },
  grab: { clip: 'OverhandThrow', hit: 0.37 },
  kick: { proc: 'kick' },
  sweep: { proc: 'sweep' },
  airKick: { proc: 'airKick' },
  jumpSlam: { clip: 'NinjaJump_Land', hit: 0.35, proc: 'slam' },
};
// Ability animations by mechanic.
const CAST_ANIM = {
  projectile: 'shoot', beam: 'beam', fireExplosion: 'shoot', meteor: 'raise', throwObject: 'throw', aoe: 'slam', shockwave: 'slam',
  gravity: 'raise', timeDilation: 'raise', shield: 'brace', regen: 'power', speed: 'power', size: 'power', transform: 'power',
  teleport: 'vanish', flurry: 'flurry', clones: 'power', pull: 'shoot', drones: 'raise', reflect: 'brace', absorb: 'brace',
  flight: 'power', invisibility: 'vanish', freeze: 'shoot', ice: 'shoot', summon: 'raise',
};

// Personal style: which idle, walk and celebration a fighter uses, and how they stand.
export function styleFor(def) {
  const p = def.personality || 'ADAPTIVE';
  const s = { guard: 0.85, crouch: 0.05, walk: 'Walk_Loop', victory: 'Yes', taunt: 'Idle_No_Loop', intro: 'Idle_FoldArms_Loop', lean: 1 };
  if (p === 'ARROGANT') Object.assign(s, { guard: 0.35, walk: 'Walk_Formal_Loop', victory: 'Idle_FoldArms_Loop', taunt: 'Idle_No_Loop' });
  if (p === 'AGGRESSIVE') Object.assign(s, { guard: 1, crouch: 0.1, victory: 'Yes', lean: 1.3 });
  if (p === 'UNPREDICTABLE') Object.assign(s, { guard: 0.6, victory: 'Dance_Loop', taunt: 'Dance_Loop' });
  if (p === 'DEFENSIVE') Object.assign(s, { guard: 1, crouch: 0.12, victory: 'Idle_FoldArms_Loop' });
  if (p === 'TACTICAL') Object.assign(s, { guard: 0.8, victory: 'Idle_FoldArms_Loop' });
  return s;
}

export class FighterAnimator {
  constructor(ch, def) {
    this.ch = ch; this.def = def; this.style = styleFor(def);
    this.mode = null; this.modeKey = ''; this.phase = 0; this.time = Math.random() * 10;
    this.air = false; this.landT = 0; this.flinch = 0; this.flinchV = 0; this.flinchDir = 1;
    this.leanF = 0; this.leanS = 0; this.hipYaw = 0; this.guardW = 0; this.proc = null;
    this.R = new THREE.Vector3(); this.U = new THREE.Vector3(0, 1, 0); this.F = new THREE.Vector3();
    this.tmp = new THREE.Vector3(); this.tmp2 = new THREE.Vector3(); this.q = new THREE.Quaternion();

    // Three only rewrites tracks whose sampled values changed. Keep the
    // clean mixer pose separate so procedural offsets cannot accumulate
    // on static bones or when a network frame is displayed twice.
    this.basePose=Object.values(ch.bones).map(b=>[b.quaternion,b.quaternion.clone()]);
    ch.play('Idle_Loop', { loop: true, fade: 0.01 });
  }

  // Drop whatever was playing and stand.
  rest() {
    this.mode = null; this.modeKey = ''; this.air = false; this.landT = this.flinch = this.flinchV = this.leanF = this.leanS = this.hipYaw = this.guardW = 0; this.proc = null; this.castFired = false; this.lastMv = null;
    this.ch.stopAllExcept(['Idle_Loop'], 0.15); this.ch.play('Idle_Loop', { loop: true, fade: 0.1 });
  }

  // Called for sim events that concern this fighter.
  onHit(e) {
    this.flinchV += (e.heavy || e.kb > 6 ? 9 : 5);
  }

  setMode(key, fn) { if (this.modeKey !== key) { this.modeKey = key; fn(); } }

  // f: interpolated fighter snapshot; info: { speed, moveYaw, target (Vector3|null), phase, dt }
  update(f, dt, info) {
    const ch = this.ch, st = f.st;
    for(const [q,base] of this.basePose)q.copy(base);
    this.time += dt;
    const grounded = f.y < 0.05;
    let procW = 0; this.proc = null;
    // ---- choose clips -------------------------------------------------------------------
    if (st === 'attack' && f.mv && MOVE_ANIM[f.mv]) {
      const A = MOVE_ANIM[f.mv], M = f.dive?{...MOVES[f.mv],startup:.15}:MOVES[f.mv];
      if (A.clip) {
        this.setMode('atk:' + f.mv + ':' + (this.atkCount = (this.lastMv === f.mv && f.at < this.lastAt ? (this.atkCount || 0) + 1 : this.atkCount || 0)), () => {
          ch.stopAllExcept([], 0.1);
          ch.play(A.clip, { fade: 0.08, manual: true, restart: true });
        });
        const a = ch.action(A.clip), dur = a.getClip().duration;
        const t = f.at, su = M.startup, rest = M.active + M.recovery;
        a.time = t < su ? (t / su) * A.hit : Math.min(dur - 0.001, A.hit + ((t - su) / rest) * (dur - A.hit) * 0.85);
      } else {
        this.setMode('atk:' + f.mv, () => { ch.stopAllExcept(['Idle_Loop'], 0.12); ch.play('Idle_Loop', { loop: true, fade: 0.12 }); });
      }
      if (A.proc) { this.proc = { kind: A.proc, t: f.at, M }; procW = 1; }
      this.lastMv = f.mv; this.lastAt = f.at;
    } else if (st === 'cast') {
      const kind = f.ult ? 'ult' : CAST_ANIM[f.mv] || 'shoot';
      this.castAnim(kind, f);
    } else if (st === 'block') {
      this.setMode('block', () => { ch.stopAllExcept([], 0.08); const a = ch.play('Sword_Block', { fade: 0.08, manual: true, restart: true }); a.time = 0.35; });
    } else if (st === 'dodge') {
      this.setMode('dodge', () => { ch.stopAllExcept([], 0.06); ch.play('Roll', { fade: 0.06, manual:true, restart:true }); });
      const roll=ch.action('Roll');
      roll.time=Math.min(roll.getClip().duration-.001,.12+(f.at||0)*2.6);
    } else if (st === 'hitstun') {
      const airborne=!grounded && f.y>.4;
      const clip=airborne?'Hit_Knockback':(f.combo%2)?'Hit_Head':'Hit_Chest';
      this.setMode(airborne?'launch':clip,()=>{
        ch.stopAllExcept([], .055); ch.play(clip,{fade:.055,restart:true,manual:true});
      });
      const reaction=ch.action(clip);
      reaction.time=Math.min(reaction.getClip().duration-.001,(f.stt||0)*(airborne ? .9 : 1.1));
    } else if (st === 'down' || st === 'ko' || st === 'defeat') {
      if (st === 'defeat' && this.modeKey !== 'down') this.setMode('defeat', () => { ch.stopAllExcept([], 0.3); ch.play('Fixing_Kneeling', { fade: 0.4, loop: true, speed: 0.4 }); });
      else this.setMode('down', () => {
        const fromLaunch = this.modeKey === 'launch';
        ch.stopAllExcept([], 0.12);
        if (fromLaunch) { const a = ch.play('Hit_Knockback', { fade: 0.05, restart: true, at: 0.45 }); a.clampWhenFinished = true; }
        else ch.play('Death01', { fade: 0.12, restart: true, at: 0.35, speed: 1.6 });
      });
    } else if (st === 'getup') {
      this.setMode('getup', () => { ch.stopAllExcept([], 0.1); ch.play('LayToIdle', { fade: 0.1, restart: true, at: 0.45, speed: 2.4 }); });
    } else if (st === 'frozen') {
      this.setMode('frozen', () => {});
    } else if (st === 'taunt') {
      this.setMode('taunt', () => { ch.stopAllExcept([], 0.2); ch.play(this.style.taunt, { fade: 0.2, loop: true }); });
    } else if (st === 'victory') {
      this.setMode('victory', () => { ch.stopAllExcept([], 0.35); ch.play(this.style.victory, { fade: 0.35, loop: true }); });
    } else if (st === 'intro') {
      this.setMode('intro', () => { ch.stopAllExcept([], 0.3); ch.play(this.style.intro, { fade: 0.3, loop: true }); });
    } else {
      // idle / move / airborne
      if (!grounded && !f.fly) {
        this.setMode('air', () => { ch.stopAllExcept([], 0.12); ch.play('Jump_Start', { fade: 0.08, restart: true, speed: 1.6 }); ch.play('Jump_Loop', { fade: 0.35, loop: true, weight: 0.0001 }); });
        const js = ch.layers.get('Jump_Start'), jl = ch.layers.get('Jump_Loop');
        if (js && js.action.time > 0.5 && jl) { jl.target = 1; jl.rate = 4; js.target = 0; js.rate = 4; }
        this.air = true;
      } else if (f.fly && !grounded) {
        this.setMode('fly', () => { ch.stopAllExcept([], 0.25); ch.play('NinjaJump_Idle_Loop', { fade: 0.25, loop: true }); });
      } else {
        if (this.air) { this.air = false; this.landT = 0.25; }
        this.locomotion(f, dt, info);
      }
    }
    this.lastSt = st;

    // ---- advance clips, then procedural layers ---------------------------------------------
    ch.updateMixer(st === 'frozen' ? 0 : dt);
    for(const [q,base] of this.basePose)base.copy(q);
    this.procedural(f, dt, info, procW);
    stylePose(this,f);
  }

  locomotion(f, dt, info) {
    const ch = this.ch, s = info.speed;
    this.setMode('loco', () => {
      ch.stopAllExcept(['Idle_Loop', this.style.walk, 'Jog_Fwd_Loop', 'Sprint_Loop'], 0.18);
      ch.play('Idle_Loop', { loop: true, fade: 0.18 });
      for (const n of [this.style.walk, 'Jog_Fwd_Loop', 'Sprint_Loop']) ch.play(n, { loop: true, fade: 0.18, manual: true });
    });
    // weights by speed; phase shared so the feet line up across the blend
    const wIdle = 1 - smooth(s, 0.15, 1.2), wWalk = smooth(s, 0.15, 1.2) * (1 - smooth(s, 2.2, 4.0)), wJog = smooth(s, 2.2, 4.0) * (1 - smooth(s, 6.6, 8.5)), wSprint = smooth(s, 6.6, 8.5);
    const stride = wWalk * 1.9 + wJog * 3.4 + wSprint * 5.0 + wIdle * 2;
    const back = Math.abs(info.rel) > 1.9;
    this.phase += (dt * s / Math.max(0.5, stride)) * (back ? -1 : 1);
    this.phase -= Math.floor(this.phase);
    const set = (n, w) => { const L = ch.layers.get(n); if (!L) return; L.scale = w; if (n !== 'Idle_Loop') L.action.time = this.phase * L.action.getClip().duration; };
    set('Idle_Loop', Math.max(0.001, wIdle)); set(this.style.walk, wWalk); set('Jog_Fwd_Loop', wJog); set('Sprint_Loop', wSprint);
  }

  castAnim(kind, f) {
    const ch = this.ch, key = 'cast:' + kind;
    const play = (name, o) => ch.play(name, { fade: 0.12, restart: true, ...o });
    this.setMode(key, () => {
      ch.stopAllExcept([], 0.12);
      if (kind === 'shoot' || kind === 'beam') play('Spell_Simple_Enter', { speed: 1.4 });
      else if (kind === 'throw') play('OverhandThrow', { speed: 1.1 });
      else if (kind === 'slam') play('NinjaJump_Start', { speed: 1.2 });
      else if (kind === 'raise' || kind === 'ult') play('Spell_Simple_Enter', { speed: 1.0 });
      else if (kind === 'brace') play('Idle_Shield_Loop', { loop: true });
      else if (kind === 'power') play('Crouch_Idle_Loop', { loop: true, speed: 0.8 });
      else if (kind === 'vanish') play('Roll', { speed: 2.4, at: 0.1 });
      else if (kind === 'flurry') play('Punch_Jab', { loop: true, speed: 3 });
      else play('Spell_Simple_Enter');
    });
    // once the ability fires, switch to the release
    const fired = f.at > f.ct;
    if (fired && !this.castFired) {
      this.castFired = true;
      if (kind === 'shoot' || kind === 'raise' || kind === 'ult') { ch.stopAllExcept([], 0.06); play('Spell_Simple_Shoot', { speed: 1.2 }); }
      if (kind === 'beam') { ch.stopAllExcept([], 0.06); play('Spell_Simple_Shoot', { speed: 1.4 }); }
      if (kind === 'slam') { ch.stopAllExcept([], 0.05); play('NinjaJump_Land', { at: 0.2, speed: 1.3 }); }
      if (kind === 'power') { ch.stopAllExcept([], 0.1); play('Idle_FoldArms_Loop', { loop: true }); }
      if (kind === 'flurry') { ch.stopAllExcept([], 0.05); play('Punch_Cross', { loop: true, speed: 3.2 }); }
    }
    if (!fired) this.castFired = false;
  }

  procedural(f, dt, info, procW) {
    const ch = this.ch, B = ch.bones, st = f.st;
    ch.root.updateMatrixWorld(true);
    // character frame axes in world space
    const yaw = ch.root.rotation.y;
    this.F.set(Math.sin(yaw), 0, Math.cos(yaw)); this.R.set(Math.cos(yaw), 0, -Math.sin(yaw));
    const U = this.U, R = this.R;
    const loco = this.modeKey === 'loco';

    // guard: arms up in a fighting stance while standing, walking and blocking
    const wantGuard = (loco ? this.style.guard * (1 - smooth(info.speed, 5.5, 8)) : 0) * (info.phaseFight ? 1 : 0.15);
    this.guardW += (wantGuard - this.guardW) * Math.min(1, dt * 8);
    if (this.guardW > 0.01) ch.blendToPose(ch.guardPose, ARMS, this.guardW);

    // hips toward the travel direction, chest back toward the target (strafing)
    let wantHip = 0;
    if (loco && info.speed > 0.6) { let r = info.rel; if (Math.abs(r) > 1.9) r = wrap(r - Math.PI); wantHip = clamp(r, -1.25, 1.25) * 0.85; }
    this.hipYaw += (wantHip - this.hipYaw) * Math.min(1, dt * 10);
    if (Math.abs(this.hipYaw) > 0.01) {
      ch.rotateWorld(B.pelvis, U, this.hipYaw);
      ch.root.updateMatrixWorld(true);
      ch.rotateWorld(B.spine_01, U, -this.hipYaw * 0.4); ch.rotateWorld(B.spine_02, U, -this.hipYaw * 0.35); ch.rotateWorld(B.spine_03, U, -this.hipYaw * 0.25);
    }
    // lean into acceleration and turns
    const wantLeanF = loco ? clamp(info.accF * 0.03, -0.18, 0.22) * this.style.lean + smooth(info.speed, 3, 8) * 0.12 : 0;
    const wantLeanS = loco ? clamp(info.accS * 0.02, -0.15, 0.15) : 0;
    this.leanF += (wantLeanF - this.leanF) * Math.min(1, dt * 6); this.leanS += (wantLeanS - this.leanS) * Math.min(1, dt * 6);
    ch.root.updateMatrixWorld(true);
    if (Math.abs(this.leanF) > 0.002) ch.rotateWorld(B.spine_01, R, this.leanF);
    if (Math.abs(this.leanS) > 0.002) ch.rotateWorld(B.spine_01, this.F, -this.leanS);

    // landing squash
    if (this.landT > 0) { this.landT -= dt; const k = Math.sin((this.landT / 0.25) * Math.PI) * 0.35; ch.rotateWorld(B.thigh_l, R, -k); ch.rotateWorld(B.thigh_r, R, -k); }

    // kicks and other procedural moves
    if (this.proc) this.kick(this.proc, R, U);

    // flinch spring (weight shift when hit)
    this.flinchV += (-this.flinch * 160 - this.flinchV * 14) * dt; this.flinch += this.flinchV * dt;
    if (Math.abs(this.flinch) > 0.002) { ch.root.updateMatrixWorld(true); ch.rotateWorld(B.spine_02, R, -this.flinch * 0.08); ch.rotateWorld(B.Head, R, -this.flinch * 0.05); }

    // head and chest look toward the target
    if (info.target && (loco || st === 'block' || st === 'cast')) {
      ch.root.updateMatrixWorld(true);
      B.Head.getWorldPosition(this.tmp);
      this.tmp2.copy(info.target).sub(this.tmp);
      const ty = Math.atan2(this.tmp2.x, this.tmp2.z);
      const dy = clamp(wrap(ty - yaw), -0.9, 0.9), dp = clamp(Math.atan2(this.tmp2.y, Math.hypot(this.tmp2.x, this.tmp2.z)), -0.5, 0.4);
      ch.rotateWorld(B.neck_01, U, dy * 0.35); ch.rotateWorld(B.Head, U, dy * 0.4);
      ch.root.updateMatrixWorld(true);
      ch.rotateWorld(B.Head, R, -dp * 0.6);
    }
    // breathing when standing
    if (loco && info.speed < 0.5) { const b = Math.sin(this.time * 2.1) * 0.018; ch.rotateWorld(B.spine_03, R, b); }
  }

  // Procedural strikes, timed from the move's startup/active/recovery.
  kick(p, R, U) {
    const ch = this.ch, B = ch.bones, M = p.M, t = p.t;
    const su = M.startup, ac = M.active, rc = M.recovery;
    let chamber, extend, out;
    if (t < su) {
      const k = ease(t / su);
      chamber = k; extend = ease(clamp((t/su-.56)/.44,0,1)); out = k;
    }
    else if (t < su + ac) { chamber = extend = out = 1; }
    else { const k = ease(Math.min(1, (t - su - ac) / rc)); chamber = 1 - k; extend = 1 - k; out = 1 - k; }
    const upd = () => ch.root.updateMatrixWorld(true);
    if (p.kind === 'kick' || p.kind === 'airKick') {
      // front kick with the right leg: knee up, then snap the shin out; body leans back
      const hip = p.kind === 'airKick' ? 0.5 : 0.75;
      ch.rotateWorld(B.pelvis, U, out * hip);
      upd(); ch.rotateWorld(B.spine_01, U, -out * hip * 0.7); ch.rotateWorld(B.spine_01, R, out * 0.18);
      upd(); ch.rotateWorld(B.thigh_r, R, -(chamber * 1.15 + extend * 0.35));
      upd(); ch.rotateWorld(B.calf_r, R, chamber * (1 - extend) * 1.7 + 0.05);
      upd(); ch.rotateWorld(B.foot_r, R, -extend * 0.5);
      upd(); ch.rotateWorld(B.thigh_l, R, -out * 0.12); ch.rotateWorld(B.calf_l, R, out * 0.2);
    } else if (p.kind === 'sweep') {
      // low spinning sweep: drop the hips, swing the right leg out low
      ch.rotateWorld(B.pelvis, U, -out * 1.2);
      upd(); ch.rotateWorld(B.thigh_l, R, -out * 0.9); ch.rotateWorld(B.calf_l, R, out * 1.5);
      upd(); ch.rotateWorld(B.thigh_r, this.tmp.copy(R).applyAxisAngle(U, -0.9), -extend * 1.0 - chamber * 0.3);
      upd(); ch.rotateWorld(B.spine_01, R, -out * 0.35);
    } else if (p.kind === 'uppercut') {
      upd(); ch.rotateWorld(B.spine_01, R, -out * 0.25 + extend * 0.15);
      ch.rotateWorld(B.thigh_l, R, -out * 0.3); ch.rotateWorld(B.calf_l, R, out * 0.5);
    } else if (p.kind === 'slam') {
      upd(); ch.rotateWorld(B.spine_01, R, out * 0.3);
    }
  }
}
