// Cleans up a fighter definition that came from the editor, storage or an imported file, so
// only known mechanics, safe colours and in-range numbers reach the simulation and renderer.
import { MECHANICS, MECHANIC_LIST, PASSIVES } from './abilities.js';
import { PERSONALITY_NAMES } from './fighters.js';

export const HEADS = ['bald', 'spiky', 'cap', 'crown', 'goggles', 'visor', 'witch', 'robot', 'topknot', 'hood', 'cowl', 'ponytail', 'mohawk', 'longhair', 'slick', 'viking', 'helmet', 'bucket', 'chef'];
export const EXTRAS = ['scarf', 'goggles', 'cape', 'sword', 'backpack', 'antenna', 'pads', 'moustache', 'belly', 'robot', 'headband', 'horns', 'facemask', 'shades', 'beard', 'crystals', 'axe', 'blades', 'chains', 'gauntlet', 'tail'];
export const STAT_RANGES = {
  hp: [700, 1600, 10, 'Health'], power: [0.7, 1.4, 0.01, 'Power'], defense: [0.7, 1.4, 0.01, 'Defence'], speed: [4.5, 8.5, 0.1, 'Speed'],
  intelligence: [0.4, 1, 0.01, 'Intelligence'], reaction: [0.4, 1, 0.01, 'Reaction'], energyRegen: [4, 9, 0.1, 'Energy regen'],
};
export const ABILITY_MECHS = MECHANIC_LIST.filter((k) => k !== 'transform');
export const ULT_MECHS = MECHANIC_LIST.filter((k) => MECHANICS[k].defaults.damage);

const color = (c, d) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c.toLowerCase() : d);
const num = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d);
const text = (v, max, d) => (typeof v === 'string' && v.trim() ? v.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max) : d);

export function sanitizeFighter(f, n = 1) {
  if (!f || typeof f !== 'object') return null;
  const id = typeof f.id === 'string' && /^[a-z0-9_-]{1,32}$/.test(f.id) ? f.id : 'custom' + n;
  const L = f.look || {};
  const stats = {};
  for (const [k, [lo, hi]] of Object.entries(STAT_RANGES)) stats[k] = num(f.stats?.[k], lo, hi, k === 'hp' ? 1000 : k === 'speed' ? 6.2 : k === 'energyRegen' ? 6 : k === 'intelligence' || k === 'reaction' ? 0.7 : 1);
  if (f.stats?.balance != null) stats.balance = num(f.stats.balance, 0.8, 1.25, 1);
  const glow = color(L.glow, '#9bf6ff');
  const ability = (a, i, list) => {
    const mech = list.includes(a?.mech) ? a.mech : list[i % list.length];
    const out = { mech, name: text(a?.name, 24, MECHANICS[mech].label), color: color(a?.color, glow) };
    if (a?.desc) out.desc = text(a.desc, 120, undefined);
    // keep the tuning values built-in fighters carry (numbers, short words, flags) within limits
    for (const [k, v] of Object.entries(a || {})) {
      if (['mech', 'name', 'color', 'desc', 'tags'].includes(k) || !/^[a-zA-Z]{1,24}$/.test(k)) continue;
      if (typeof v === 'number' && Number.isFinite(v)) out[k] = num(v, -100, k === 'damage' ? 500 : 1000, 0);
      else if (typeof v === 'string' && /^[a-zA-Z]{1,16}$/.test(v)) out[k] = v;
      else if (typeof v === 'boolean') out[k] = v;
    }
    if (Array.isArray(a?.tags)) out.tags = a.tags.filter((t) => typeof t === 'string' && /^[a-z]{1,16}$/.test(t)).slice(0, 6);
    return out;
  };
  const abilities = [0, 1, 2, 3].map((i) => ability(f.abilities?.[i], i, ABILITY_MECHS));
  let ultimate = ability(f.ultimate || { mech: 'beam' }, 0, ULT_MECHS);
  if (!f.ultimate?.damage) ultimate.damage = Math.round(MECHANICS[ultimate.mech].defaults.damage * 2.4);
  if (!f.ultimate?.castTime) ultimate.castTime = 0.85;
  const transform = f.transform ? { ...ability(f.transform, 0, ['transform']), mech: 'transform' } : null;
  return {
    id, name: text(f.name, 24, 'Fighter ' + n), style: text(f.style, 32, 'Custom'), description: text(f.description, 200, ''),
    personality: PERSONALITY_NAMES.includes(f.personality) ? f.personality : 'ADAPTIVE',
    stats,
    look: {
      body: color(L.body, '#444b6e'), accent: color(L.accent, '#f4a259'), skin: color(L.skin, '#c98b62'), glow, hair: color(L.hair, undefined),
      height: num(L.height, 0.75, 1.25, 1), bulk: num(L.bulk, 0.8, 1.5, 1), head: HEADS.includes(L.head) ? L.head : 'bald',
      extra: Array.isArray(L.extra) ? [...new Set(L.extra.filter((e) => EXTRAS.includes(e)))] : [],
    },
    abilities, ultimate, transform,
    passives: Array.isArray(f.passives) ? f.passives.filter((p) => PASSIVES[p]).slice(0, 2) : [],
    custom: true,
    ...(Array.isArray(f.costume?.hsv) ? { costume: { i: num(f.costume.i, 0, 20, 0), hsv: [0, 1, 2].map((k) => num(f.costume.hsv[k], 0, 2, k ? 1 : 0)) } } : {}),
  };
}
