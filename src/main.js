// Entry point: start the app once the page modules have loaded.
import { App } from './ui/app.js';

const msg = document.getElementById('bootmsg');
try {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) throw new Error('This browser has no WebGL 2, which the 3D arena needs. Try a current Chrome, Edge, Firefox or Safari.');
  const app = new App();
  window.__app = app;
  app.home();
  // Start connecting to the page's room now: it can take a while to answer, and Play online
  // waits for it. Only asks; nothing is sent until someone hosts or joins.
  if (!new URLSearchParams(location.search).has('localnet') && typeof window.claude?.use === 'function') window.claude.use('room').catch(() => null);
} catch (e) {
  console.error(e);
  if (msg) msg.textContent = e.message || String(e);
}
