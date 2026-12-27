// Reusable ability mechanics. A fighter's ability is { mech, name, desc, color, ...overrides }.
// Every number here can be overridden per fighter in src/data/fighters.js or in the Character Manager.
// ai.use: offense | zone | defense | mobility | buff | heal
export const MECHANICS = {
  projectile: {
    label: 'Energy projectile',
    defaults: { damage: 70, speed: 20, radius: 0.35, range: 22, count: 1, spread: 0, homing: 0, energyCost: 18, cooldown: 3.2, castTime: 0.22, recovery: 0.25, tags: ['energy', 'projectile'] },
    ai: { use: 'offense', minRange: 3, maxRange: 18, priority: 1 },
    counters: 'Sidestep, shield, reflect, absorb, portals or cover',
  },
  beam: {
    label: 'Charged energy beam',
    defaults: { damage: 170, duration: 0.8, range: 20, radius: 0.55, energyCost: 34, cooldown: 9, castTime: 0.85, recovery: 0.4, tags: ['energy', 'beam'] },
    ai: { use: 'offense', minRange: 4, maxRange: 18, priority: 1.3 },
    counters: 'Interrupt the charge, sidestep, cover, reflect, absorb, beam clash',
  },
  shockwave: {
    label: 'Ground shockwave',
    defaults: { damage: 85, radius: 5, duration: 0.45, energyCost: 24, cooldown: 7, castTime: 0.32, recovery: 0.35, tags: ['shockwave', 'ground'] },
    ai: { use: 'zone', minRange: 0, maxRange: 4.6, priority: 1.1, interrupt: true },
    counters: 'Jump, fly or dodge out of the ring',
  },
  teleport: {
    label: 'Short teleport',
    defaults: { range: 8, mode: 'behind', energyCost: 14, cooldown: 5, castTime: 0.08, recovery: 0.12, tags: ['mobility'] },
    ai: { use: 'mobility', minRange: 3, maxRange: 12, priority: 0.9 },
    counters: 'Turn and block; teleport leaves a short opening',
  },
  portal: {
    label: 'Paired portals',
    defaults: { duration: 7, radius: 1.1, energyCost: 22, cooldown: 12, castTime: 0.3, recovery: 0.25, tags: ['portal'] },
    ai: { use: 'defense', vsProjectile: true, priority: 1 },
    counters: 'Melee pressure; portals only bend projectiles',
  },
  gravity: {
    label: 'Gravity well',
    defaults: { damage: 95, radius: 5, duration: 2.4, strength: 9, energyCost: 30, cooldown: 11, castTime: 0.45, recovery: 0.35, tags: ['gravity'] },
    ai: { use: 'zone', minRange: 2, maxRange: 14, priority: 1.1 },
    counters: 'Dash outward early, teleport out',
  },
  shield: {
    label: 'Energy shield',
    defaults: { amount: 220, duration: 5, energyCost: 24, cooldown: 12, castTime: 0.2, recovery: 0.15, tags: ['shield'] },
    ai: { use: 'defense', vsProjectile: true, lowHp: true, priority: 1 },
    counters: 'Grabs and heavy hits break it fast',
  },
  invisibility: {
    label: 'Temporary invisibility',
    defaults: { duration: 4.5, energyCost: 24, cooldown: 14, castTime: 0.3, recovery: 0.1, tags: ['stealth'] },
    ai: { use: 'buff', priority: 0.8 },
    counters: 'Area attacks; attacking reveals the user',
  },
  speed: {
    label: 'Speed boost',
    defaults: { duration: 5, mult: 1.55, energyCost: 18, cooldown: 12, castTime: 0.15, recovery: 0.05, tags: ['buff'] },
    ai: { use: 'buff', priority: 0.85 },
    counters: 'Block and wait it out',
  },
  clones: {
    label: 'Defensive clones',
    defaults: { count: 2, duration: 6, damage: 45, energyCost: 24, cooldown: 13, castTime: 0.3, recovery: 0.15, tags: ['clone'] },
    ai: { use: 'defense', priority: 0.9 },
    counters: 'High intelligence spots the real one; area attacks pop clones',
  },
  meteor: {
    label: 'Meteor strike',
    defaults: { damage: 150, radius: 3, delay: 1.1, count: 1, spread: 0, track: 0, kind: 'meteor', energyCost: 30, cooldown: 10, castTime: 0.5, recovery: 0.3, tags: ['fire', 'meteor'] },
    ai: { use: 'zone', minRange: 3, maxRange: 22, priority: 1.1 },
    counters: 'Watch the marker and move out',
  },
  electricAoe: {
    label: 'Electric field',
    defaults: { damage: 110, radius: 3.8, duration: 1.6, energyCost: 26, cooldown: 9, castTime: 0.3, recovery: 0.3, tags: ['electric', 'aoe'] },
    ai: { use: 'zone', minRange: 0, maxRange: 3.6, priority: 1.1 },
    counters: 'Back off; wet targets take 50% more',
  },
  ice: {
    label: 'Ice immobilization',
    defaults: { damage: 55, speed: 17, radius: 0.4, range: 20, freeze: 1.2, energyCost: 20, cooldown: 7, castTime: 0.25, recovery: 0.25, tags: ['ice', 'projectile'] },
    ai: { use: 'offense', minRange: 2, maxRange: 16, priority: 1.1 },
    counters: 'Fire thaws ice instantly; freeze has a cooldown on the same target',
  },
  fireExplosion: {
    label: 'Fire explosion',
    defaults: { damage: 120, radius: 3.2, delay: 0.6, burn: 2, count: 1, spread: 0, target: 'enemy', energyCost: 28, cooldown: 9, castTime: 0.35, recovery: 0.3, tags: ['fire', 'explosion'] },
    ai: { use: 'zone', minRange: 2, maxRange: 14, priority: 1.05 },
    counters: 'Move off the marker; ice extinguishes burning',
  },
  regen: {
    label: 'Health regeneration',
    defaults: { amount: 160, duration: 4, energyCost: 30, cooldown: 16, castTime: 0.35, recovery: 0.1, tags: ['heal'] },
    ai: { use: 'heal', lowHp: true, priority: 1 },
    counters: 'Big hits cancel it; capped per round',
  },
  flight: {
    label: 'Flight',
    defaults: { duration: 6, height: 2.4, energyCost: 20, cooldown: 14, castTime: 0.25, recovery: 0.05, tags: ['flight'] },
    ai: { use: 'mobility', priority: 0.8 },
    counters: 'Projectiles, jump attacks and pulls bring flyers down',
  },
  pull: {
    label: 'Enemy pull',
    defaults: { damage: 30, range: 12, speed: 28, radius: 0.4, stun: 0.5, energyCost: 14, cooldown: 6, castTime: 0.18, recovery: 0.2, tags: ['pull', 'projectile'] },
    ai: { use: 'offense', minRange: 4, maxRange: 11, priority: 1 },
    counters: 'Sidestep the tether',
  },
  reflect: {
    label: 'Projectile reflection',
    defaults: { duration: 0.9, energyCost: 12, cooldown: 6, castTime: 0.04, recovery: 0.12, tags: ['reflect'] },
    ai: { use: 'defense', vsProjectile: true, vsMelee: true, priority: 1.2 },
    counters: 'Wait it out, then grab',
  },
  timeDilation: {
    label: 'Time dilation',
    defaults: { duration: 2.5, factor: 0.4, energyCost: 34, cooldown: 18, castTime: 0.4, recovery: 0.2, tags: ['time'] },
    ai: { use: 'buff', priority: 1 },
    counters: 'Keep distance until it ends',
  },
  transform: {
    label: 'Transformation',
    defaults: { power: 1.25, speed: 1.12, defense: 1.15, heal: 0.08, castTime: 1.2, recovery: 0.2, energyCost: 0, cooldown: 0, tags: ['transform'] },
    ai: { use: 'buff', priority: 1 },
    counters: 'The transformation has i-frames: back off until the buff ends',
  },
  size: {
    label: 'Size alteration',
    defaults: { duration: 7, scale: 1.7, target: 'self', energyCost: 28, cooldown: 15, castTime: 0.4, recovery: 0.2, tags: ['size'] },
    ai: { use: 'buff', priority: 0.9 },
    counters: 'Giants are slower and easier to hit',
  },
  drones: {
    label: 'Combat drones',
    defaults: { count: 2, duration: 9, damage: 16, fireRate: 1.1, energyCost: 26, cooldown: 14, castTime: 0.35, recovery: 0.15, tags: ['drone'] },
    ai: { use: 'buff', priority: 0.95 },
    counters: 'Any hit or area attack destroys drones',
  },
  absorb: {
    label: 'Energy absorption',
    defaults: { duration: 1.6, ratio: 0.5, energyCost: 8, cooldown: 7, castTime: 0.05, recovery: 0.1, tags: ['absorb'] },
    ai: { use: 'defense', vsProjectile: true, priority: 1.15 },
    counters: 'Physical attacks are not absorbed',
  },
  aoe: {
    label: 'Area attack',
    defaults: { damage: 110, radius: 4, freeze: 0, knockdown: true, energyCost: 28, cooldown: 9, castTime: 0.5, recovery: 0.4, tags: ['aoe'] },
    ai: { use: 'zone', minRange: 0, maxRange: 4, priority: 1.05 },
    counters: 'The wind-up is long: dodge out',
  },
  throwObject: {
    label: 'Environmental throw',
    defaults: { damage: 120, speed: 16, radius: 0.9, range: 16, energyCost: 15, cooldown: 8, castTime: 0.45, recovery: 0.3, tags: ['physical', 'projectile', 'heavy'] },
    ai: { use: 'offense', minRange: 3, maxRange: 14, priority: 1.05 },
    counters: 'Cannot be absorbed; dodge or block',
  },
  flurry: {
    label: 'Rush flurry',
    defaults: { hits: 8, damage: 200, dilate: 0, dilateTime: 0, energyCost: 30, cooldown: 12, castTime: 0.1, recovery: 0.4, tags: ['melee'] },
    ai: { use: 'offense', minRange: 0, maxRange: 9, priority: 1.2 },
    counters: 'Block the first hit and the rest fail',
  },
};

export function buildAbility(def) {
  const m = MECHANICS[def.mech];
  if (!m) return null;
  const a = { ...m.defaults, ...def };
  a.tags = def.tags || m.defaults.tags || [];
  a.ai = { ...m.ai, ...(def.ai || {}) };
  a.label = m.label;
  a.counters = def.counters || m.counters;
  a.color = def.color || '#8cf';
  a.desc = def.desc || m.label;
  return a;
}

export const MECHANIC_LIST = Object.keys(MECHANICS);

// Passive traits a fighter can list in `passives`.
export const PASSIVES = {
  armor: { name: 'Unstoppable', desc: 'Heavy attacks shrug off light hits during their wind-up.' },
  plating: { name: 'Armour Plating', desc: 'Takes 15% less damage from projectiles and beams.' },
  lastStand: { name: 'Last Stand', desc: 'Deals 20% more damage below 25% health.' },
  quickCooldowns: { name: 'Quick Thinker', desc: 'Ability cooldowns recover 25% faster.' },
};
