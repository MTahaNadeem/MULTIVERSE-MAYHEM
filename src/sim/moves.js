// Shared basic move set. Times in seconds. reach is from the attacker's centre to the target's
// hurtbox edge; arc is the full hit cone in radians. Damage is before power/defence scaling.
export const MOVES = {
  jab:        { startup: 0.10, active: 0.07, recovery: 0.16, dmg: 30, reach: 1.45, arc: 1.5, kb: 1.6, stun: 0.30, stamina: 4, chain: 0.24, lunge: 2.5 },
  cross:      { startup: 0.11, active: 0.07, recovery: 0.20, dmg: 36, reach: 1.55, arc: 1.4, kb: 2.2, stun: 0.32, stamina: 5, chain: 0.24, lunge: 2.5 },
  kick:       { startup: 0.17, active: 0.09, recovery: 0.32, dmg: 52, reach: 1.85, arc: 1.7, kb: 7, stun: 0.46, stamina: 8, chain: 0.2, lunge: 2 },
  heavy:      { startup: 0.36, active: 0.10, recovery: 0.44, dmg: 92, reach: 1.85, arc: 1.3, kb: 10, stun: 0.6, knockdown: true, guardBreak: true, heavy: true, stamina: 15, lunge: 4 },
  uppercut:   { startup: 0.19, active: 0.09, recovery: 0.40, dmg: 58, reach: 1.4, arc: 1.3, kb: 1, launch: 10.5, stun: 0.75, stamina: 10, chain: 0.4, lunge: 2 },
  airKick:    { startup: 0.12, active: 0.12, recovery: 0.30, dmg: 50, reach: 1.9, arc: 1.8, kb: 9, stun: 0.5, knockdown: true, air: true, stamina: 6, lunge: 6 },
  dashStrike: { startup: 0.15, active: 0.14, recovery: 0.36, dmg: 58, reach: 2.0, arc: 1.1, kb: 7, stun: 0.45, stamina: 12, lunge: 11 },
  jumpSlam:   { startup: 0.36, active: 0.10, recovery: 0.40, dmg: 74, reach: 2.2, arc: 6.3, kb: 8, stun: 0.55, knockdown: true, jump: true, heavy: true, stamina: 14, lunge: 5, tags: ['ground'] },
  sweep:      { startup: 0.16, active: 0.09, recovery: 0.34, dmg: 44, reach: 1.7, arc: 1.9, kb: 2, stun: 0.5, knockdown: true, stamina: 8, lunge: 1.5, tags: ['ground'] },
  grab:       { startup: 0.13, active: 0.07, recovery: 0.50, dmg: 82, reach: 1.25, arc: 1.2, kb: 9, stun: 0.6, knockdown: true, grab: true, unblockable: true, stamina: 10, lunge: 3 },
};

export const COMBO_STRINGS = [
  ['jab', 'cross', 'kick'],
  ['jab', 'cross', 'heavy'],
  ['jab', 'uppercut', 'airKick'],
  ['cross', 'sweep'],
  ['jab', 'jab', 'kick'],
];
