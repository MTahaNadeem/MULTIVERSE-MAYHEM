// Fighters screen: browse the roster and create or edit fighters (look, stats, abilities).
// Edits are saved in this browser; a built-in fighter can be edited and reset to its original.
import { studio } from '../models/studio.js';
import { store } from '../game/store.js';
import { FIGHTERS, ROSTER_SLOTS, PERSONALITY_NAMES, blankFighter } from '../data/fighters.js';
import { MECHANICS } from '../data/abilities.js';
import { sanitizeFighter, HEADS, EXTRAS, STAT_RANGES, ABILITY_MECHS, ULT_MECHS } from '../data/custom.js';
import { h, toast, select, field, fighterSwatch, saveFile } from './dom.js';

const cap = (s) => s[0].toUpperCase() + s.slice(1).toLowerCase();

export function fightersScreen(app) {
  app.startAttract();
  const roster = store.roster();
  const builtIn = new Set(FIGHTERS.map((f) => f.id));
  const card = (d) => h('button', { class: 'card', type: 'button', onclick: () => editor(app, d) },
    app.face(d, 'sw'), h('div', { class: 'nm' }, d.name),
    h('div', { class: 'st' }, `${d.style} · ${cap(d.personality)}${d.custom ? (builtIn.has(d.id) ? ' · edited' : ' · custom') : ''}`),
    h('div', { class: 'st' }, d.description || ''));
  const importBox = h('textarea', { 'aria-label': 'Fighter JSON to import', placeholder: 'Paste fighter JSON here (one fighter or a list)' });
  app.show(h('div', { class: 'screen' },
    h('div', { class: 'top' }, h('button', { class: 'btn ghost small', onclick: () => app.home() }, '← Back'), h('h2', {}, 'Fighters'), h('div', { class: 'grow' }),
      h('button', { class: 'btn small', onclick: () => studio(app) }, 'Import 3D model'),
      h('span', { class: 'muted' }, `${roster.length} of ${ROSTER_SLOTS} slots`)),
    h('p', { class: 'sub' }, 'Use Fighter Studio to assign local models. Stats count in Power Scaling mode; Balanced mode evens them out so skill and abilities decide the fight.'),
    h('div', { class: 'grid' }, roster.map(card),
      roster.length < ROSTER_SLOTS ? h('button', { class: 'card empty', type: 'button', onclick: () => { const n = nextCustomNumber(); editor(app, sanitizeFighter(blankFighter(n), n), true); } }, '+ New fighter') : null),
    h('div', { class: 'panel', style: { display: 'grid', gap: '10px' } }, h('h3', {}, 'Import and export'),
      importBox,
      h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: () => importFighters(app, importBox.value) }, 'Import'),
        h('button', { class: 'btn ghost', onclick: () => { const list = store.customFighters(); if (!list.length) { toast('No custom or edited fighters to export yet.'); return; } saveFile('multiverse-mayhem-fighters.json', new Blob([JSON.stringify(list, null, 2)], { type: 'application/json' })).then((r) => toast(r.ok ? 'Fighters exported.' : r.reason)); } }, 'Export my fighters'))),
  ));
}

function nextCustomNumber() { const ids = new Set(store.roster().map((d) => d.id)); let n = 1; while (ids.has('custom' + n)) n++; return n; }

function importFighters(app, textValue) {
  let data;
  try { data = JSON.parse(textValue); } catch { toast('That is not valid JSON.'); return; }
  const list = (Array.isArray(data) ? data : [data]).map((f, i) => sanitizeFighter(f, nextCustomNumber() + i)).filter(Boolean);
  if (!list.length) { toast('No fighters found in that JSON.'); return; }
  const custom = store.customFighters();
  for (const f of list) { const i = custom.findIndex((c) => c.id === f.id); if (i >= 0) custom[i] = f; else custom.push(f); }
  const ids = new Set(custom.map((c) => c.id));
  if (FIGHTERS.filter((x) => !ids.has(x.id)).length + custom.length > ROSTER_SLOTS) { toast(`The roster holds ${ROSTER_SLOTS} fighters.`); return; }
  if (!store.saveCustomFighters(custom)) { toast('Could not save: browser storage is full or blocked.'); return; }
  toast(`Imported ${list.length} fighter${list.length > 1 ? 's' : ''}.`);
  fightersScreen(app);
}

function editor(app, orig, isNew = false) {
  const f = JSON.parse(JSON.stringify(orig));
  const builtIn = FIGHTERS.find((x) => x.id === f.id);
  const swatch = h('div', { class: 'sw', style: { height: '90px', borderRadius: '10px', background: fighterSwatch(f) } });
  const refresh = () => { swatch.style.background = fighterSwatch(f); };
  const txt = (obj, k, label, max) => field(label, h('input', { type: 'text', maxlength: max, value: obj[k] || '', oninput: (e) => (obj[k] = e.target.value) }));
  const col = (obj, k, label) => field(label, h('input', { type: 'color', value: obj[k] || '#888888', style: { height: '44px', padding: '2px', width: '100%' }, oninput: (e) => { obj[k] = e.target.value; refresh(); } }));
  const range = (obj, k, label, lo, hi, step) => {
    const out = h('span', {}, String(obj[k]));
    return field(h('span', {}, label, ': ', out), h('input', { type: 'range', min: lo, max: hi, step, value: obj[k], oninput: (e) => { obj[k] = +e.target.value; out.textContent = e.target.value; } }));
  };
  const abilityRow = (a, list, label) => {
    const hint = h('span', {}, MECHANICS[a.mech].counters);
    return h('div', { class: 'panel', style: { display: 'grid', gap: '8px', padding: '12px' } },
      h('p', { class: 'label', style: { margin: 0 } }, label),
      field('Power', select(list.map((m) => [m, MECHANICS[m].label]), a.mech, (v) => { a.mech = v; hint.textContent = MECHANICS[v].counters; })),
      txt(a, 'name', 'Name', 24), col(a, 'color', 'Colour'),
      h('p', { class: 'sub', style: { fontSize: '14px', margin: 0 } }, 'Countered by: ', hint));
  };
  const save = () => {
    const clean = sanitizeFighter(f, 1);
    if (isNew && store.roster().some((d) => d.id === clean.id)) clean.id = 'custom' + nextCustomNumber();
    const list = store.customFighters();
    const i = list.findIndex((c) => c.id === clean.id);
    if (i >= 0) list[i] = clean; else list.push(clean);
    if (!store.saveCustomFighters(list)) { toast('Could not save: browser storage is full or blocked.'); return null; }
    toast(`${clean.name} saved.`);
    return clean;
  };
  const extras = h('div', { class: 'row' }, EXTRAS.map((e) => h('label', { class: 'chip', style: { display: 'inline-flex', gap: '6px', alignItems: 'center' } },
    h('input', { type: 'checkbox', checked: f.look.extra.includes(e), onchange: (ev) => { f.look.extra = ev.target.checked ? [...f.look.extra, e] : f.look.extra.filter((x) => x !== e); } }), cap(e))));
  app.show(h('div', { class: 'screen' },
    h('div', { class: 'top' }, h('button', { class: 'btn ghost small', onclick: () => fightersScreen(app) }, '← Fighters'), h('h2', {}, isNew ? 'New fighter' : 'Edit ' + orig.name), h('div', { class: 'grow' }),
      h('button', { class: 'btn hot', onclick: () => { if (save()) fightersScreen(app); } }, 'Save'),
      h('button', { class: 'btn', onclick: () => {
        const clean = save(); if (!clean) return;
        const others = store.roster().filter((d) => d.id !== clean.id);
        const opp = others[Math.floor(Math.random() * others.length)];
        app.startMatch({ slots: [{ def: clean, team: 0, control: 'ai', difficulty: 'hard' }, { def: opp, team: 1, control: 'ai', difficulty: 'hard' }], settings: { mode: 'power', bestOf: 1 }, devices: [null, null] });
      } }, 'Save and test fight'),
      !isNew && orig.custom ? h('button', { class: 'btn ghost', onclick: () => {
        store.saveCustomFighters(store.customFighters().filter((c) => c.id !== orig.id));
        toast(builtIn ? `${builtIn.name} reset to the original.` : `${orig.name} deleted.`); fightersScreen(app);
      } }, builtIn ? 'Reset to original' : 'Delete') : null),
    h('div', { class: 'panel', style: { display: 'grid', gap: '10px' } }, swatch,
      h('div', { class: 'grid' }, txt(f, 'name', 'Name', 24), txt(f, 'style', 'Fighting style', 32),
        field('Personality', select(PERSONALITY_NAMES.map((p) => [p, cap(p)]), f.personality, (v) => (f.personality = v)))),
      field('Description', h('input', { type: 'text', maxlength: 200, value: f.description || '', oninput: (e) => (f.description = e.target.value) }))),
    h('div', { class: 'panel', style: { display: 'grid', gap: '10px' } }, h('h3', {}, 'Look'),
      h('div', { class: 'grid' }, col(f.look, 'body', 'Outfit'), col(f.look, 'accent', 'Accent'), col(f.look, 'skin', 'Skin'), col(f.look, 'glow', 'Energy glow'), col(f.look, 'hair', 'Hair'),
        field('Head', select(HEADS.map((x) => [x, cap(x)]), f.look.head, (v) => (f.look.head = v)))),
      h('div', { class: 'grid' }, range(f.look, 'height', 'Height', 0.75, 1.25, 0.01), range(f.look, 'bulk', 'Build', 0.8, 1.5, 0.01)),
      h('p', { class: 'label' }, 'Extras'), extras),
    h('div', { class: 'panel', style: { display: 'grid', gap: '10px' } }, h('h3', {}, 'Stats (Power Scaling mode)'),
      h('div', { class: 'grid' }, Object.entries(STAT_RANGES).map(([k, [lo, hi, step, label]]) => range(f.stats, k, label, lo, hi, step)))),
    h('div', { class: 'panel', style: { display: 'grid', gap: '10px' } }, h('h3', {}, 'Abilities'),
      h('div', { class: 'grid' }, f.abilities.map((a, i) => abilityRow(a, ABILITY_MECHS, `Ability ${i + 1}`)), abilityRow(f.ultimate, ULT_MECHS, 'Ultimate')),
      h('label', { class: 'row' }, h('input', { type: 'checkbox', checked: !!f.transform, onchange: (e) => { f.transform = e.target.checked ? { mech: 'transform', name: 'Power Up', color: f.look.glow } : null; } }), ' Can transform once per match (more power, speed and defence)')),
    h('div', { class: 'panel' }, h('h3', {}, 'JSON'), h('textarea', { readonly: true, 'aria-label': 'Fighter JSON', value: JSON.stringify(sanitizeFighter(f), null, 2), onfocus: (e) => { e.target.value = JSON.stringify(sanitizeFighter(f), null, 2); e.target.select(); } })),
  ));
}
