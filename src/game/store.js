// Browser storage for one viewer's settings, records and custom fighters. Storage can be
// missing or full; every call fails soft and the game works without it.
import { slots, issues, packaged } from '../models/files.js';
import { FIGHTERS } from '../data/fighters.js';
import { sanitizeFighter } from '../data/custom.js';

const KEY = 'mm.v1.';
function load(k, fallback) { try { const v = localStorage.getItem(KEY + k); return v ? JSON.parse(v) : fallback; } catch { return fallback; } }
function save(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); return true; } catch { return false; } }

export const DEFAULT_SETTINGS = {
  quality: 'high', lang: 'en', damageNumbers: true, shake: 1, camera: 'steady', watermark: '@your_channel',
  volume: { master: 0.8, music: 0.6, env: 0.7, voice: 0.7, sfx: 0.9, ui: 0.7 }, attract: true, speed: 1,
};

export const store = {
  settings() { const s = load('settings', {}); return { ...DEFAULT_SETTINGS, ...s, volume: { ...DEFAULT_SETTINGS.volume, ...(s.volume || {}) } }; },
  saveSettings(s) { save('settings', s); },

  customFighters() { const list = load('fighters', []); return Array.isArray(list) ? list.map((f, i) => sanitizeFighter(f, i + 1)).filter(Boolean) : []; },
  saveCustomFighters(list) { return save('fighters', list); },
  roster() {
    const custom = this.customFighters(), ids = new Set(custom.map((f) => f.id));
    const extra = [...packaged.values()].filter((f) => !ids.has(f.id)); extra.forEach((f) => ids.add(f.id));
    return [...FIGHTERS.filter((f) => !ids.has(f.id)), ...custom, ...extra].filter((f) => !issues.has(f.id)).map((f) => {
      const m = slots.get(f.id);
      return m ? { ...f, name: m.label || f.name, look: { ...f.look, height: m.height / 1.8 }, hitbox: { ...m.hitbox } } : f;
    });
  },

  records() { return load('records', { fighters: {}, matches: [] }); },
  recordMatch(summary) {
    const r = this.records();
    const champs = new Set(summary.teams.map((t, i) => (t === summary.winner ? i : -1)).filter((i) => i >= 0));
    summary.ids.forEach((id, i) => {
      const s = summary.stats[i] || {};
      const f = r.fighters[id] || (r.fighters[id] = { name: summary.names[i], matches: 0, wins: 0, losses: 0, kos: 0, dmg: 0, ults: 0 });
      f.name = summary.names[i]; f.matches++;
      if (champs.has(i)) f.wins++; else f.losses++;
      f.kos += summary.kos?.[i] || 0; f.dmg += Math.round(s.dmgDealt || 0); f.ults += s.ults || 0;
    });
    r.matches.unshift({ at: Date.now(), names: summary.names, teams: summary.teams, winner: summary.winner, mode: summary.settings.mode, rounds: summary.rounds.length });
    r.matches = r.matches.slice(0, 40);
    save('records', r);
    return r;
  },
  clearRecords() { save('records', { fighters: {}, matches: [] }); },
};
