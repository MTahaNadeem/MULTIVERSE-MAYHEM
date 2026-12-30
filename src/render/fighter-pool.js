// Built fighters, kept and reused. Menus, character selection and matches all take their fighters
// from here, so a fighter picked on screen is the same object that then fights, and nothing has to
// be built or compiled at the moment a match starts.
import { FighterView, makeModel } from './fighter-view.js';
import { preloadSpec, preloadStandard } from './character.js';
import { ensureModel, slots as modelSlots, issues as modelIssues } from '../models/files.js';

const ids = new WeakMap(); let next = 1;
const uid = (o) => { if (!ids.has(o)) ids.set(o, next++); return ids.get(o); };

export class FighterPool {
  constructor(view, max = 9) { this.view = view; this.max = max; this.free = []; this.out = new Set(); this.building = new Map(); this.stats = { built: 0, reused: 0, ms: 0 }; }
  // What decides a fighter's looks: change any of it and an older copy no longer matches.
  key(def) { const m = modelSlots.get(def.id); return m ? `${def.id}#${uid(m)}#${m.form ? uid(m.form) : ''}#${m.height}` : `${def.id}#${JSON.stringify([def.look, def.personality, def.model, def.description, def.costume])}`; }

  // Load the files a fighter needs (nothing is built yet).
  async load(def) {
    if (modelIssues.has(def.id)) throw Error('Open Fighter Studio to repair the model for ' + def.name);
    if (modelSlots.has(def.id)) { await Promise.all([ensureModel(def.id),preloadStandard()]); return null; }
    const spec = await this.view.specFor(def); await preloadSpec(spec); return spec;
  }
  has(def) { const k = this.key(def); return this.free.some((f) => f.poolKey === k); }

  // A fighter ready to draw, or null while its files are still loading.
  take(def, size = 1, i = 0) {
    const k = this.key(def), at = this.free.findIndex((f) => f.poolKey === k);
    let fv;
    if (at >= 0) { fv = this.free.splice(at, 1)[0]; fv.def = def; this.stats.reused++; }
    else {
      const t0 = performance.now(), model = makeModel(def, this.view.specs.get(this.view.specKey(def)));
      if (!model) return null;
      fv = new FighterView(model, def, this.view, i, { size }); fv.poolKey = k; this.stats.built++; this.stats.ms = performance.now() - t0;
    }
    fv.reset(size, i); this.out.add(fv);
    return fv;
  }
  give(fv) {
    if (!fv || !this.out.delete(fv)) return;
    fv.root.removeFromParent(); fv.reset(); this.free.push(fv);
    while (this.free.length > this.max) this.free.shift().dispose();
  }
  // Load and build one spare ahead of time, so switching to this fighter is instant.
  async warm(def) {
    const k = this.key(def);
    if (this.has(def) || this.building.has(k)) return;
    this.building.set(k, true);
    try { await this.load(def); if (!this.has(def)) { const fv = this.take(def); if (fv) this.give(fv); } } finally { this.building.delete(k); }
  }
  clear() { for (const f of this.free) f.dispose(); this.free = []; }
}
