// Clothing colours a fighter can wear. Only the outfit is dyed: skin, hair and eyes stay as made.
// Models imported in Fighter Studio keep their own textures, so they have the one costume.
import { slots } from '../models/files.js';

export const COSTUMES = [
  { name: 'Original', hsv: null, chip: null },
  { name: 'Charcoal', hsv: [0, 0.18, 0.62], chip: '#45443f' },
  { name: 'Forest', hsv: [0.33, 0.75, 0.85], chip: '#41603f' },
  { name: 'Sand', hsv: [0.09, 0.45, 1.35], chip: '#b79b6a' },
];
export const costumesOf = (def) => (slots.has(def.id) ? COSTUMES.slice(0, 1) : COSTUMES);
export function dressed(def, i) { const c = costumesOf(def)[i]; if (!c?.hsv) { if (!def.costume) return def; const { costume, ...rest } = def; return rest; } return { ...def, costume: { i, hsv: c.hsv } }; }
export function dressSpec(spec, costume) {
  if (!costume?.hsv) return spec;
  const [h, s, v] = costume.hsv;
  return { ...spec, parts: (spec.parts || []).map((p) => (p.kind === 'hair' ? p : { ...p, hsv: [((p.hsv?.[0] || 0) + h) % 1, (p.hsv?.[1] ?? 1) * s, (p.hsv?.[2] ?? 1) * v] })) };
}
