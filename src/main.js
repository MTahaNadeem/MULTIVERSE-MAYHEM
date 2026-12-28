// Entry point: load the page's own files, build the valley once, then show the title over it.
import { restore, issues } from './models/files.js';
import { studio, loadRequested } from './models/studio.js';
import { sanitizeFighter } from './data/custom.js';
import { App } from './ui/app.js';
import { toast } from './ui/dom.js';
import { loadAnimationLibrary } from './render/character.js';

loadAnimationLibrary().catch(() => {}); // the biggest download: start it before anything else

const msg = document.getElementById('bootmsg'), bar = document.getElementById('bootbar');
const say = (t, k) => { if (msg && t) msg.textContent = t; if (bar && k != null) bar.style.transform = `scaleX(${k})`; };
const paint = () => new Promise((r) => { const t = setTimeout(r, 120); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r, 0); }); });
async function boot() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) throw new Error('This browser has no WebGL 2, which the 3D arena needs. Try a current Chrome, Edge, Firefox or Safari.');
    say('Loading saved fighters', 0.12);
    await loadRequested();
    const notice = await restore((t) => say(t), sanitizeFighter);
    say('Growing the valley', 0.3); await paint();
    const app = new App();
    window.__app = app;
    await app.prepare((t, k) => say(t, 0.3 + k * 0.7));
    if (location.hash.includes('studio')) studio(app, notice);
    else { if (location.hash.includes('menu')) app.home(); else app.title(); if (notice || issues.size) toast(notice || 'A saved model needs attention. Open Fighter Studio.', 6000); }
    // Start connecting to the page's room now: it can take a while to answer, and Play online
    // waits for it. Only asks; nothing is sent until someone hosts or joins.
    if (!new URLSearchParams(location.search).has('localnet') && typeof window.claude?.use === 'function') window.claude.use('room').catch(() => null);
  } catch (e) {
    console.error(e);
    say(e.message || String(e));
  }
}
boot();
