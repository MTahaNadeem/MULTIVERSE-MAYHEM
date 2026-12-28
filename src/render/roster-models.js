// Reads the character folders: assets/characters/index.json lists the ids, and each folder's
// character.json says which body, outfit pieces, hair and colours make up that fighter.
import { ASSETS } from './character.js';

let cache = null;
export function loadRoster() {
  if (!cache) cache = (async () => {
    const out = {};
    let idx;
    try { idx = await (await fetch(new URL('characters/index.json', ASSETS))).json(); } catch (e) { console.warn('No character index', e); return out; }
    await Promise.all(idx.characters.map(async (id) => {
      try { out[id] = await (await fetch(new URL(`characters/${id}/character.json`, ASSETS))).json(); }
      catch (e) { console.warn('Could not read character', id, e); }
    }));
    return Object.fromEntries(idx.characters.filter((id) => out[id]).map((id) => [id, out[id]]));
  })();
  return cache;
}
