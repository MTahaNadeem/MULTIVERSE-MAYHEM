// Mirror career saves in a separate browser database. Only acknowledge a
// checkpoint when its transaction completes, not when the put request starts.
let db, indicator, hide, pending = 0;
export async function openCheckpoint() {
  if (!globalThis.indexedDB) return;
  return new Promise(resolve => {
    let done = false;
    const request = indexedDB.open('mayhem-career', 1);
    const timeout = setTimeout(finish, 3000);
    function finish(value) {
      clearTimeout(timeout);
      done = true;
      resolve(value);
    }
    request.onupgradeneeded = () => request.result.createObjectStore('profiles');
    request.onerror = request.onblocked = () => finish();
    request.onsuccess = () => {
      if (done) return request.result.close();
      db = request.result;
      db.onversionchange = () => { db.close(); db = null; };
      const read = db.transaction('profiles').objectStore('profiles').get('latest');
      read.onsuccess = () => finish(read.result);
      read.onerror = () => finish();
    };
  });
}
function status(kind, message) {
  if (!globalThis.document) return;
  if (!indicator) {
    indicator = document.createElement('output');
    indicator.id = 'career-sync';
    indicator.setAttribute('aria-live','polite');
    document.body.append(indicator);
  }
  clearTimeout(hide);
  indicator.dataset.state = kind;
  indicator.textContent = message;
  indicator.hidden = false;
  if (kind === 'saved') hide = setTimeout(() => { indicator.hidden = true; }, 2400);
}
function guard(event) {
  if (pending) { event.preventDefault(); event.returnValue = true; }
}
export function checkpoint(profile, revision, local) {
  const fallback = () => status('warning', local ? 'Local copy only · Export a backup' : 'Unsaved · Export your career before leaving');
  if (!db) { fallback(); return false; }
  let tx;
  try {
    tx = db.transaction('profiles','readwrite',{durability:'strict'});
    tx.objectStore('profiles').put({profile,revision},'latest');
  } catch { fallback(); return false; }
  pending = revision;
  status('writing','Saving career…');
  window.addEventListener('beforeunload',guard);
  tx.oncomplete = tx.onabort = event => {
    if (pending !== revision) return;
    pending = 0;
    window.removeEventListener('beforeunload',guard);
    if (event.type === 'complete') status('saved','✓ Career saved');
    else fallback();
  };
  return true;
}
