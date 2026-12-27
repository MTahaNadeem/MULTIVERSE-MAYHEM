// Power interaction matrix. `attack` is a tag on the incoming hit, `state` is a status tag on the
// defender. The combat resolver applies every matching rule in order. Nothing here grants
// permanent immunity: each state that blocks something is timed.
//
// Attack tags come from the ability (energy, fire, ice, electric, physical, heavy, ground,
// shockwave, projectile, beam, aoe, melee). Defender states: shielded, charging, casting, wet,
// frozen, burning, reflecting, absorbing, flying, blocking, transforming.
export const INTERACTIONS = [
  { id: 'reflect-projectile', attack: 'projectile', state: 'reflecting', effect: 'reflect', note: 'A reflected projectile flies back and can hit its original attacker.' },
  { id: 'reflect-beam', attack: 'beam', state: 'reflecting', effect: 'negate', note: 'Mirror stances split beams harmlessly.' },
  { id: 'absorb-energy', attack: 'energy', state: 'absorbing', effect: 'convert', ratio: 0.5, note: 'Energy absorption turns energy damage into energy and ultimate charge.' },
  { id: 'shield-eats-energy-projectile', attack: 'projectile', state: 'shielded', effect: 'shieldAbsorb', note: 'A shield absorbs a projectile completely while it holds.' },
  { id: 'heavy-cracks-shield', attack: 'heavy', state: 'shielded', effect: 'shieldBreaker', mult: 2, note: 'Heavy and physical hits drain shields twice as fast.' },
  { id: 'shockwave-interrupts-charge', attack: 'shockwave', state: 'charging', effect: 'interrupt', mult: 1.2, note: 'A shockwave interrupts a charging attack.' },
  { id: 'any-hit-interrupts-charge', attack: 'any', state: 'charging', effect: 'interrupt', mult: 1, note: 'Getting hit cancels a charge.' },
  { id: 'ground-misses-flyer', attack: 'ground', state: 'flying', effect: 'negate', note: 'Ground attacks pass under flying fighters.' },
  { id: 'electric-wet', attack: 'electric', state: 'wet', effect: 'amplify', mult: 1.5, stun: 0.4, note: 'Electricity on a wet target does 50% more damage and stuns.' },
  { id: 'fire-thaws-ice', attack: 'fire', state: 'frozen', effect: 'thaw', mult: 1.3, note: 'Fire shatters ice for bonus damage and frees the target.' },
  { id: 'ice-extinguishes', attack: 'ice', state: 'burning', effect: 'extinguish', note: 'Ice puts out burning.' },
  { id: 'fire-dries', attack: 'fire', state: 'wet', effect: 'dry', mult: 0.85, note: 'Water dampens fire, and the target dries off.' },
];

// Interactions that do not go through the damage resolver, listed so the UI can show them.
export const WORLD_INTERACTIONS = [
  { id: 'portal-redirect', note: 'A portal redirects an incoming projectile toward its owner\'s opponent.' },
  { id: 'projectile-clash', note: 'Two energy projectiles that meet explode against each other.' },
  { id: 'beam-clash', note: 'Two beams pointed at each other lock in a clash; the stronger side wins.' },
  { id: 'gravity-debris', note: 'A gravity well drags crates and projectiles toward its centre.' },
  { id: 'cover-absorbs', note: 'Destructible cover absorbs projectiles and beams until it breaks.' },
  { id: 'perfect-dodge', note: 'Dodging at the last moment opens a counter window: the next hit is a critical.' },
  { id: 'parry', note: 'Blocking right before a melee hit lands staggers the attacker.' },
  { id: 'wall-slam', note: 'Getting knocked into cover hurts both you and the cover.' },
  { id: 'area-pops-clones', note: 'Area attacks pop clones and destroy drones.' },
];

export function matchInteractions(attackTags, stateTags) {
  const out = [];
  for (const r of INTERACTIONS) {
    if ((r.attack === 'any' || attackTags.includes(r.attack)) && stateTags.includes(r.state)) out.push(r);
  }
  return out;
}
