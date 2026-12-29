const enc = new TextEncoder();
export const bytes = (o) => enc.encode(JSON.stringify(o)).length;
const r2 = (v) => Math.round(v * 100) / 100;
export const round = (k, v) => (typeof v === 'number' ? r2(v) : v);

// arrays of same-shaped objects -> { k: keys (boolean columns end in "!"), v: rows }
function packTable(list) {
  if (!list || !list.length) return 0;
  const keys = [];
  for (const o of list) for (const k of Object.keys(o)) if (!keys.includes(k)) keys.push(k);
  const isBool = keys.map((k) => list.some((o) => typeof o[k] === 'boolean'));
  return { k: keys.map((k, i) => (isBool[i] ? k + '!' : k)), v: list.map((o) => keys.map((k, i) => (isBool[i] ? (o[k] ? 1 : 0) : o[k] === undefined ? null : o[k]))) };
}
function unpackTable(t) {
  if (!t) return [];
  const keys = t.k.map((k) => k.replace(/!$/, '')), bool = t.k.map((k) => k.endsWith('!'));
  return t.v.map((row) => { const o = {}; keys.forEach((k, i) => { const v = row[i]; if (v === null) return; o[k] = bool[i] ? !!v : v; }); return o; });
}

export function packSnap(s) {
  const out = { ...s };
  for (const k of ['f', 'p', 'b', 'z', 'cl', 'dr', 'pu']) out[k] = packTable(s[k]);
  return JSON.parse(JSON.stringify(out, round));
}
export function unpackSnap(p) {
  const s = { ...p };
  for (const k of ['f', 'p', 'b', 'z', 'cl', 'dr', 'pu']) s[k] = unpackTable(p[k]);
  return s;
}
