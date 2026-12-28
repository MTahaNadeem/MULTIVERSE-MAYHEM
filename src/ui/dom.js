// Tiny DOM helpers. Text always goes in as text nodes, never as markup.

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  let value;
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'value') value = v;
    else if (k === 'style' && typeof v === 'object') { for (const [p, x] of Object.entries(v)) if (p.startsWith('--')) el.style.setProperty(p, x); else el.style[p] = x; }
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'checked' || k === 'disabled' || k === 'selected') el[k] = !!v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  if (value !== undefined) el.value = value;
  return el;
}

export const $ = (s, root = document) => root.querySelector(s);

let toastT = 0;
export function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms);
}

// A row of toggle chips. options: [[value, label], ...]
export function chips(options, current, onChange, label) {
  const row = h('div', { class: 'row', role: 'group', 'aria-label': label || null });
  const btns = options.map(([v, l]) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(v === current), onclick: () => { for (const b of btns) b.setAttribute('aria-pressed', String(b === btn(v))); onChange(v); } }, l));
  const btn = (v) => btns[options.findIndex((o) => o[0] === v)];
  row.append(...btns);
  return row;
}

export function select(options, value, onChange, attrs = {}) {
  return h('select', { ...attrs, value: String(value), onchange: (e) => onChange(e.target.value) }, options.map(([v, l]) => h('option', { value: String(v) }, l)));
}

export function field(label, control) { return h('label', { class: 'field' }, label, control); }

import { slots } from '../models/files.js';
export function fighterSwatch(def) {
  const photo = slots.get(def.id)?.portrait;
  if (photo) return 'url("' + photo + '") center 37% / cover #c9dac4';
  const L = def.look || {};
  return `linear-gradient(135deg, ${safeColor(L.body)} 0%, ${safeColor(L.body)} 45%, ${safeColor(L.accent)} 45%, ${safeColor(L.accent)} 70%, ${safeColor(L.glow)} 100%)`;
}
export function safeColor(c) { return /^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '#888888'; }

export function fmtTime(t) { const m = Math.floor(t / 60), s = Math.floor(t % 60); return `${m}:${String(s).padStart(2, '0')}`; }

export function shuffle(a, rnd = Math.random) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// Offer a generated file to the viewer. Inside a Claude artifact this goes through the page's
// downloads capability; on a plain web server it uses a normal download link.
export async function saveFile(filename, blob) {
  const c = window.claude;
  if (c && typeof c.use === 'function') {
    const dl = await c.use('downloads').catch(() => null);
    if (!dl) return { ok: false, reason: 'Saving files is not available in this view.' };
    try { await dl.save({ filename, data: blob }); return { ok: true }; }
    catch (e) { return { ok: false, reason: e?.code === 'declined' || e?.code === 'cancelled' ? 'Save cancelled.' : 'The file could not be saved.' }; }
  }
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename, style: { display: 'none' } });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return { ok: true };
}
