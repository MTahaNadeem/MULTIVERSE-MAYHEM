// Fighter Studio: turn a rigged model file into a playable fighter. Everything it sets is stored
// with the model: which bone is which, which clip plays when, size, hitbox, look, second form.
import { h, select, field, toast, saveFile } from '../ui/dom.js';
import { store } from '../game/store.js';
import { FIGHTERS, ROSTER_SLOTS } from '../data/fighters.js';
import { sanitizeFighter } from '../data/custom.js';
import { ensureModel, slots, issues, packaged, parseFiles, saveSlot, removeSlot, disposeSource, allowed, analyse, suggestHitbox, report, exportPackage, readPackageZip } from './files.js';
import { ACTIONS, morphNames } from './retarget.js';
import { ROLE_GROUPS, roleLabel } from './skeleton.js';
import { Preview, MOTIONS } from './preview.js';
import { sampleFile } from './samples.js';

const el = (tag, cls, ...kids) => h(tag, { class: cls }, ...kids);
const btn = (cls, text, fn) => h('button', { type: 'button', class: cls, onclick: fn }, text);
const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28) || 'fighter';
const sampleNames = ['Pepper', 'Sprig'];
const NEW = '+new';
const FACES = { blink: 'Blink', angry: 'Angry', hurt: 'Hurt', smile: 'Smile', open: 'Mouth open' };

// Characters still waiting for a model file (assets/characters/requested.json).
let requested = [];
export const requestedList = () => requested;
export async function loadRequested() {
  try { requested = (await (await fetch(new URL('../../assets/characters/requested.json', import.meta.url))).json()).characters || []; } catch { requested = []; }
  return requested;
}
export const pendingList = () => requested.filter((r) => !slots.has(r.id));

export function studio(app, notice = '') {
  app.endSession(); app.mode = 'studio'; app.view.detach();
  const roster = () => { const own = store.customFighters(), ids = new Set(own.map((f) => f.id)); const more = [...packaged.values()].filter((f) => !ids.has(f.id)); more.forEach((f) => ids.add(f.id)); return [...own, ...more, ...FIGHTERS.filter((f) => !ids.has(f.id))]; };
  const first = roster().find((f) => issues.has(f.id)) || roster().find((f) => slots.has(f.id));
  let id = first?.id || NEW, moves = FIGHTERS[0].id, draft = null, token = 0, busy = false, dirty = false;
  const def = () => { const r = roster(); return r.find((d) => d.id === id) || { ...r.find((d) => d.id === moves), name: name.value }; };

  const canvas = h('canvas', { tabindex: 0, 'aria-label': '3D fighter preview. Drag or use left and right arrows to rotate.' });
  const preview = new Preview(canvas);
  const msg = h('div', { class: 'fs-message', role: 'status' });
  const title = el('h2', 'fs-name', 'Preview'), kind = el('span', 'fs-tag', 'Sample'), info = el('span', 'fs-info');
  const pickInput = (fn) => { const i = h('input', { type: 'file', multiple: true, accept: allowed, hidden: true, onchange: () => { if (i.files.length) fn([...i.files]); i.value = ''; } }); return i; };
  const input = pickInput((f) => load(f)), formInput = pickInput((f) => loadForm(f));
  const useFile = btn('fs-upload', '', () => input.click());
  useFile.append(el('b', 'fs-uploadicon', '↑'), el('span', '', el('strong', '', 'Choose model files'), el('small', '', 'GLB, glTF, FBX or ZIP, with textures and animation files')));
  const name = h('input', { type: 'text', maxlength: 24, placeholder: 'Fighter name', 'aria-label': 'Display name', oninput: () => { title.textContent = name.value || 'Preview'; dirty = true; } });
  const target = h('select', { 'aria-label': 'Fighter', onchange: () => changeTarget(target.value) });
  const moveSet = h('select', { 'aria-label': 'Starting moves', onchange: () => { moves = moveSet.value; redraw(); } });
  const moveField = field('Starting moves · edit later in Fighters', moveSet);
  const memory = h('input', { type: 'checkbox', checked: true });
  const persist = h('label', { class: 'fs-check' }, memory, 'Remember in this browser');
  const setup = el('div', 'fs-setup');
  const count = el('span', 'fs-total', '');
  const pick = btn('fs-button fs-start', 'Battle setup  →', () => leave(true));
  const equip = btn('fs-button fs-equip', 'Equip fighter', save);
  const clear = btn('fs-link', 'Remove model', remove);
  const pack = btn('fs-link', 'Save as package', savePackage);
  const actions = el('div', 'fs-motion');
  for (const [v, [n]] of Object.entries(MOTIONS)) {
    const b = btn('', n, () => { preview.play(v); for (const l of actions.children) l.setAttribute('aria-pressed', String(l === b)); });
    b.setAttribute('aria-pressed', String(v === 'idle')); actions.append(b);
  }
  const samples = sampleNames.map((n) => btn('fs-sample', n, () => load([sampleFile(n)], n)));
  const demoFight = btn('fs-link fs-demo', 'Play sample match  →', playSamples);
  const waiting = el('div', 'fs-waiting');
  const panel = el('div', 'fs-panel',
    el('div', 'fs-heading', el('h3', '', 'Model setup'), count), input, formInput, useFile,
    field('Fighter', target), moveField, field('Display name', name), setup, persist,
    el('div', 'fs-submit', equip, pack, clear), msg);
  const left = el('section', 'fs-viewport', el('div', 'fs-land'), el('div', 'fs-ground'), canvas,
    el('div', 'fs-topline', kind, el('span', 'fs-drag', '↔   Drag to rotate')), el('div', 'fs-title', title, info), el('div', 'fs-tools', actions));
  const root = el('div', 'fs',
    el('header', 'fs-header', el('div', 'fs-brand', el('span', 'fs-mark', 'M'), el('div', '', 'MULTIVERSE', el('strong', '', 'MAYHEM'))), el('div', 'fs-nav', btn('fs-link', 'Game menu', () => leave(false)), pick)),
    el('div', 'fs-main', el('div', 'fs-caption', el('h1', '', 'Fighter Studio'), el('span', 'fs-private', '●  Local only')),
      el('div', 'fs-panels', left, panel),
      el('div', 'fs-footer', el('div', 'fs-try', el('span', '', 'Samples'), ...samples, demoFight), el('small', '', 'Your model files stay on this device.')), waiting));

  function say(text = '', warn = false) { msg.textContent = text; msg.dataset.warn = String(warn); }
  const redraw = () => { if (draft) preview.show(draft, def()).catch((e) => say(e.message, true)); };

  // ---- the settings panel ---------------------------------------------------------------------------
  const slider = (label, value, lo, hi, step, unit, fn) => {
    const out = el('b', '', value.toFixed(2) + unit);
    return field(el('span', '', label + '  ', out), h('input', { type: 'range', min: lo, max: hi, step, value, 'aria-label': label, oninput: (e) => { out.textContent = (+e.target.value).toFixed(2) + unit; dirty = true; fn(+e.target.value); } }));
  };
  const check = (label, on, fn) => h('label', { class: 'fs-check' }, h('input', { type: 'checkbox', checked: on, onchange: (e) => fn(e.target.checked) }), label);
  const section = (key, label, build) => { const d = el('details', 'fs-clips', el('summary', '', label)); d.open = open.has(key); d.ontoggle = () => { if (d.open) open.add(key); else open.delete(key); }; d.append(...build()); return d; };
  const open = new Set(['size']);
  let resize = 0;

  function drawSetup() {
    if (!draft) { setup.replaceChildren(); return; }
    const a = draft, r = report(a);
    const boneNames = []; a.scene.traverse((o) => { if (o.isBone) boneNames.push(o.name); });
    const clipOptions = [[-1, a.driven ? 'Shared animation' : 'Closest clip'], ...a.clips.map((c, i) => [i, `${c.name || 'Clip ' + (i + 1)} (${c.duration.toFixed(1)} s)`])];
    const faces = morphNames(a.scene);
    setup.replaceChildren(
      section('size', `Size and hitbox  ·  ${a.height.toFixed(2)} m`, () => [
        slider('Height', a.height, 0.5, 4, 0.01, ' m', (v) => { a.height = v; a.hitbox = suggestHitbox(a); clearTimeout(resize); resize = setTimeout(() => { drawSetup(); redraw(); }, 160); }),
        slider('Hitbox width', a.hitbox.radius * 2, 0.5, 3.2, 0.02, ' m', (v) => { a.hitbox.radius = +(v / 2).toFixed(2); preview.setHelpers(); }),
        slider('Hitbox height', a.hitbox.height, 0.5, 4.5, 0.02, ' m', (v) => { a.hitbox.height = v; preview.setHelpers(); }),
        field('Facing', select([[0, 'As detected'], [90, 'Turn 90°'], [180, 'Turn 180°'], [270, 'Turn 270°']], a.yaw, (v) => { a.yaw = +v; dirty = true; redraw(); }, { 'aria-label': 'Facing' })),
        check('Show hitbox', !!preview.showBox, (v) => { preview.showBox = v; preview.setHelpers(); }),
      ]),
      section('look', 'Look  ·  ' + (a.look === 'toon' ? 'cel shaded' : 'original materials'), () => [
        field('Shading', select([['toon', 'Cel shaded, like the game'], ['original', 'Original materials']], a.look, (v) => { a.look = v; dirty = true; drawSetup(); redraw(); }, { 'aria-label': 'Shading' })),
        check('Ink outline', a.outline, (v) => { a.outline = v; dirty = true; redraw(); }),
      ]),
      section('bones', `Bone mapping  ·  ${a.driven ? 'complete' : a.missing.length + ' missing'}`, () => [
        check('Show skeleton', !!preview.showBones, (v) => { preview.showBones = v; preview.setHelpers(); }),
        ...ROLE_GROUPS.flatMap(([g, roles]) => [el('h4', '', g), ...roles.map((role) => field(roleLabel(role) + (a.missing.includes(role) ? ' !' : ''), select([['', 'None'], ...boneNames.map((n) => [n, n])], a.mapped[role] || '', (v) => {
          dirty = true;
          try { analyse(a, { ...a.bones, [role]: v }); a.hitbox = suggestHitbox(a); say('Bone mapping updated.'); } catch (e) { say(e.message, true); }
          drawSetup(); refresh(); redraw();
        }, { 'aria-label': roleLabel(role) })))]),
        Object.keys(a.bones).length ? btn('fs-link', 'Back to automatic mapping', () => { analyse(a, {}); dirty = true; drawSetup(); refresh(); redraw(); }) : '',
      ]),
      section('clips', `Animations  ·  ${a.clips.length} own clip${a.clips.length === 1 ? '' : 's'}`, () => (a.clips.length
        ? [el('p', 'fs-note', 'Anything left on “Shared animation” uses the game’s own fighting moves.'), ...Object.entries(ACTIONS).map(([k, l]) => field(l, select(clipOptions, a.actions[k] ?? -1, (v) => { a.actions[k] = +v; dirty = true; redraw(); }, { 'aria-label': l })))]
        : [el('p', 'fs-note', 'This file has no clips, so it uses the game’s fighting moves. To add its own, select the model and its animation files together.')])),
      section('face', `Expressions  ·  ${faces.length ? Object.keys(a.expressions).length + ' of ' + Object.keys(FACES).length : 'none in this file'}`, () => (faces.length
        ? Object.entries(FACES).map(([k, l]) => field(l, select([['', 'None'], ...faces.map((n) => [n, n])], a.expressions[k]?.[0] || '', (v) => { if (v) a.expressions[k] = [v]; else delete a.expressions[k]; dirty = true; redraw(); }, { 'aria-label': l })))
        : [el('p', 'fs-note', 'Facial expressions need face shapes (morph targets) in the model.')])),
      section('form', `Transformation  ·  ${a.form ? 'second model' : 'same model'}`, () => [
        el('p', 'fs-note', a.form ? `${a.form.file}, ${a.form.height.toFixed(2)} m. It appears while the fighter is transformed.` : 'Optional: a second model shown while the fighter is transformed.'),
        a.form ? slider('Its height', a.form.height, 0.5, 4, 0.01, ' m', (v) => { a.form.height = v; clearTimeout(resize); resize = setTimeout(redraw, 160); }) : '',
        a.form ? check('Preview transformed', preview.turned, (v) => { preview.turned = v; redraw(); }) : '',
        el('div', 'fs-submit', btn('fs-link', a.form ? 'Replace second model' : 'Add second model', () => formInput.click()), a.form ? btn('fs-link', 'Remove it', () => { const f = a.form; a.form = null; preview.turned = false; dirty = true; preview.show(a, def(), false).then(() => { if (slots.get(id)?.form !== f) disposeSource(f); }); drawSetup(); }) : ''),
      ]),
      section('report', `Import report  ·  ${r.bad.length ? 'needs attention' : r.notes.length ? r.notes.length + ' note' + (r.notes.length > 1 ? 's' : '') : 'all checks passed'}`, () => [
        el('ul', 'fs-report', ...r.ok.map((t) => el('li', 'ok', t)), ...r.bad.map((t) => el('li', 'bad', t)), ...r.notes.map((t) => el('li', 'note', t)), ...r.open.map((t) => el('li', 'open', 'Not checked: ' + t)))]));
  }

  function refresh() {
    const saved = slots.get(id), pend = pendingList(), r = roster();
    demoFight.hidden = !!slots.size || !!issues.size || !!(draft && !draft.demo); demoFight.disabled = busy;
    count.textContent = slots.size + ' equipped';
    const opt = (v, t) => h('option', { value: v }, t), mark = (f) => (issues.has(f.id) ? '! ' : slots.has(f.id) ? '✓ ' : '') + (slots.get(f.id)?.label || f.name);
    const mine = r.filter((f) => f.custom || packaged.has(f.id)), built = r.filter((f) => !f.custom && !packaged.has(f.id));
    target.replaceChildren(opt(NEW, '+ New fighter'), ...(pend.length ? [h('optgroup', { label: 'Waiting for a model' }, pend.map((p) => opt(p.id, p.name)))] : []),
      ...(mine.length ? [h('optgroup', { label: 'Your fighters' }, mine.map((f) => opt(f.id, mark(f))))] : []), h('optgroup', { label: 'Replace a built-in look' }, built.map((f) => opt(f.id, mark(f)))));
    target.value = id;
    moveSet.replaceChildren(...FIGHTERS.map((f) => opt(f.id, `${f.name} · ${f.style}`))); moveSet.value = moves;
    moveField.hidden = r.some((f) => f.id === id);
    for (const b of [target, moveSet, equip, useFile, clear, pack, pick, name, memory, ...samples, ...root.querySelectorAll('.fs-header button')]) b.disabled = busy;
    equip.disabled = busy || !draft || (!draft.driven && !draft.clips.length);
    equip.textContent = busy ? 'Working…' : saved ? 'Update fighter' : 'Equip fighter';
    clear.hidden = !(saved && !saved.packaged) && !issues.has(id); pack.hidden = !saved;
    kind.textContent = busy ? 'Loading' : draft && draft.scene === saved?.scene ? 'Equipped' : draft?.demo ? 'Sample rig' : draft ? 'Local model' : 'Empty';
    info.textContent = draft ? [draft.stats.bones + ' bones', draft.clips.length + (draft.clips.length === 1 ? ' clip' : ' clips'), draft.driven ? 'Full fighting motion' : 'Own clips only'].join('   •   ') : '';
    for (const [i, b] of samples.entries()) b.setAttribute('aria-pressed', String(draft?.demo === sampleNames[i]));
    waiting.replaceChildren(...(requested.length ? [el('h3', '', `Requested roster  ·  ${requested.length - pend.length} of ${requested.length} ready`),
      el('p', 'fs-note', 'A character stays here until its own model is added. Nothing stands in for it.'),
      el('div', 'fs-chips', ...requested.map((p) => { const b = btn('fs-chip', (slots.has(p.id) ? '✓ ' : '') + p.name, () => { target.value = p.id; changeTarget(p.id); window.scrollTo({ top: 0 }); }); b.title = p.note || ''; b.dataset.ready = String(slots.has(p.id)); b.disabled = busy; return b; }))] : []));
  }

  // ---- loading and saving ------------------------------------------------------------------------------
  const owned = (a) => [...slots.values()].some((s) => s.scene === a?.scene || (a && s.form === a));
  function dropDraft() {
    preview.clear();
    if (draft?.form && !owned(draft.form)) disposeSource(draft.form);
    if (draft && !owned(draft)) disposeSource(draft);
    draft = null;
  }
  async function display(asset) {
    dropDraft();
    draft = { ...asset, actions: { ...asset.actions }, expressions: { ...asset.expressions }, hitbox: { ...asset.hitbox } }; dirty = false;
    const wait = requested.find((p) => p.id === id);
    name.value = asset.label || (wait && !asset.demo ? wait.name : '') || asset.file.replace(/\.[^.]*$/, '').replace(/[_-]/g, ' ').slice(0, 24);
    title.textContent = name.value; memory.checked = asset.saved ?? true;
    preview.angle = -0.28; preview.turned = false; actions.firstChild.click();
    drawSetup(); refresh();
    await preview.show(draft, def(), false);
  }
  async function openTarget() {
    const request=++token; busy=true; say();
    try{await ensureModel(id)}finally{if(token===request)busy=false}
    if(token!==request)return;
    const slot = slots.get(id), wait = requested.find((p) => p.id === id);
    if (slot) { await display(slot); say(slot.file + (slot.packaged ? '  ·  From assets/characters' : slot.saved ? '  ·  Saved in this browser' : '  ·  This session only')); }
    else if (issues.has(id)) { dropDraft(); drawSetup(); title.textContent = 'Repair model'; name.value = ''; refresh(); say(issues.get(id), true); }
    else if (wait) { dropDraft(); drawSetup(); name.value = title.textContent = wait.name; refresh(); kind.textContent = 'Pending'; say('Waiting for a model file. ' + (wait.note || '')); }
    else await load([sampleFile(sampleNames[0])], sampleNames[0]);
  }
  function changeTarget(v) {
    const keep = draft && !draft.demo && !owned(draft);
    id = v;
    if (keep) { const wait = requested.find((p) => p.id === id); if (wait) name.value = title.textContent = wait.name; refresh(); redraw(); return; }
    openTarget().catch((e) => say(e.message, true));
  }
  async function load(files, demo) {
    const request = ++token; busy = true; refresh(); say('Reading files…');
    try {
      const packed = files.length === 1 && /\.zip$/i.test(files[0].name) ? await readPackageZip(files[0]) : null;
      const asset = packed?.asset || await parseFiles(files);
      if (request !== token) { disposeSource(asset); return; }
      if (packed?.def) await adopt(packed);
      asset.demo = demo; busy = false; await display(asset);
      say(notice || (demo ? 'Sample only. Choose your own files above.' : asset.driven ? asset.file + '  ·  Ready to equip.' : 'Some joints were not recognised. Open Bone mapping to set them.'), !!notice || !asset.driven);
      if (!asset.driven) { open.add('bones'); drawSetup(); }
      notice = '';
    } catch (e) {
      if (request !== token) return;
      busy = false; refresh(); say(e.message, true);
    }
  }
  async function adopt(p) { // a package brings its fighter along
    const d = sanitizeFighter({ ...p.def, id: slug(p.id || p.def.name) }); if (!d) return;
    if (!roster().some((f) => f.id === d.id)) addFighter(d);
    id = d.id;
  }
  function addFighter(d) {
    const list = store.customFighters();
    if (store.roster().length >= ROSTER_SLOTS) throw Error(`The roster holds ${ROSTER_SLOTS} fighters. Delete one first.`);
    if (!store.saveCustomFighters([...list.filter((f) => f.id !== d.id), d])) throw Error('Browser storage is full or blocked.');
  }
  async function loadForm(files) {
    if (!draft || busy) return;
    busy = true; refresh(); say('Reading second model…');
    try {
      const f = await parseFiles(files); f.height = Math.min(4, draft.height * 1.1); f.look = draft.look; f.outline = draft.outline; f.hitbox = suggestHitbox(f);
      if (!f.driven && !f.clips.length) { disposeSource(f); throw Error('The second model’s skeleton was not recognised.'); }
      const old = draft.form; draft.form = f; dirty = true; preview.turned = true; open.add('form');
      busy = false; drawSetup(); refresh(); await preview.show(draft, def(), true); if (old && !owned(old)) disposeSource(old);
      say(def().transform ? f.file + '  ·  Shown while transformed.' : 'Added, but this fighter has no transformation move yet. Turn it on in Fighters.', !def().transform);
    } catch (e) { busy = false; refresh(); say(e.message, true); }
  }
  async function save() {
    if (busy || !draft) return;
    const label = name.value.trim().slice(0, 24);
    if (!label) { say('Enter a fighter name.', true); name.focus(); return; }
    busy = true; refresh();
    try {
      if (!roster().some((f) => f.id === id)) { // a new fighter: its own entry, starting from a chosen move set
        const base = FIGHTERS.find((f) => f.id === moves), wait = requested.some((p) => p.id === id);
        let nid = wait ? id : slug(label); const taken = new Set(roster().map((f) => f.id)); if (!wait) for (let n = 2; taken.has(nid); n++) nid = slug(label).slice(0, 25) + '-' + n;
        const d = sanitizeFighter({ ...JSON.parse(JSON.stringify(base)), id: nid, name: label, description: '' });
        addFighter(d); id = nid;
      }
      const turned = preview.turned; if (turned) await preview.show(draft, def(), false);
      const asset = { ...draft, label, portrait: preview.portrait() };
      await saveSlot(id, asset, memory.checked);
      draft = { ...slots.get(id) }; dirty = false; busy = false; drawSetup(); refresh();
      say(label + ' equipped. Use Battle setup to play, or choose another fighter.');
    } catch (e) { busy = false; refresh(); say('Could not save. ' + e.message, true); }
  }
  async function remove() {
    if (busy || !confirm('Remove this model from the game? The original file on your device will be kept.')) return;
    try { busy = true; refresh(); preview.clear(); draft = null; await removeSlot(id); busy = false; await openTarget(); say('The model has been removed.'); }
    catch (e) { busy = false; refresh(); say(e.message, true); }
  }
  async function savePackage() {
    const a = slots.get(id); if (!a || busy) return;
    if (!a.files) { say('This model’s files are not available.', true); return; }
    try { const zip = await exportPackage(id, a, roster().find((f) => f.id === id)); saveFile(id + '.zip', new Blob([zip], { type: 'application/zip' })); say(`Saved ${id}.zip. Unzip it into assets/characters and add "${id}" to index.json, or open the ZIP here on another computer.`); }
    catch (e) { say(e.message, true); }
  }
  async function playSamples() {
    if (busy || slots.size || issues.size) return;
    busy = true; refresh();
    try {
      for (const [i, n] of sampleNames.entries()) {
        const asset = await parseFiles([sampleFile(n)]), f = FIGHTERS[i];
        preview.play('idle'); await preview.show(asset, f, false);
        const portrait = preview.portrait(); preview.clear();
        await saveSlot(f.id, { ...asset, label: n, demo: n, portrait }, false);
      }
      dropDraft(); preview.dispose(); app.quickPlay();
    } catch (e) { busy = false; refresh(); say(e.message, true); }
  }
  function leave(battle) {
    if (busy) return;
    if (issues.size) { say('Remove or repair the fighters marked ! first.', true); return; }
    if (draft && !draft.demo && (!owned(draft) || dirty)) {
      if (battle && !owned(draft)) { say('Equip the model first to use it in battle.', true); return; }
      if (!confirm('Leave without saving your changes to this fighter?')) return;
    }
    ++token; dropDraft(); preview.dispose();
    if (!battle) { app.home(); return; }
    const s = app.setup = app.defaultSetup(), ids = new Set(store.roster().map((f) => f.id));
    const chosen = [...slots.keys()].filter((k) => ids.has(k));
    if (chosen.includes(id)) chosen.unshift(chosen.splice(chosen.indexOf(id), 1)[0]);
    if (chosen.length) { s.slots[0].id = chosen[0]; s.slots[1].id = chosen[1] || chosen[0]; s.slots[0].device = 'kbA'; }
    app.setupScreen();
    if (chosen.length === 1) toast('One model equipped. Both players use it until you pick another fighter.', 5200);
  }
  root.ondragover = (e) => { e.preventDefault(); useFile.classList.add('over'); };
  root.ondragleave = (e) => { if (!root.contains(e.relatedTarget)) useFile.classList.remove('over'); };
  root.ondrop = (e) => { e.preventDefault(); useFile.classList.remove('over'); if (!busy) load([...e.dataTransfer.files]); };
  app.show(root);
  app.screenTick = (dt) => preview.tick(dt);
  app.studio = { preview, get draft() { return draft; }, load, loadForm, save, changeTarget }; // for tests
  refresh(); openTarget().catch((e) => say(e.message, true));
  if (!requested.length) loadRequested().then(() => { if (app.mode === 'studio') refresh(); });
}
