// A stand-in for the page's room, for testing online play without the platform: tabs of this
// page on the same computer share a BroadcastChannel. Only used with ?localnet in the address.
// It mirrors the parts of the room API the game uses: join(name) -> presence, peers, onPeers,
// connected, leave; and it enforces the same 4 KiB presence limit.
import { bytes, PRESENCE_LIMIT } from './netplay.js';

export function localRoomProvider() {
  const me = 'p' + Math.random().toString(36).slice(2, 10);
  return {
    local: true,
    async join(name) {
      const ch = new BroadcastChannel('mm-localnet-' + name);
      let mine = {}, myAt = Date.now();
      const others = new Map();
      const subs = new Set();
      let pending = null;
      const view = () => Object.freeze([
        Object.freeze({ peer: me, by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: mine, updatedAt: myAt }),
        ...[...others].map(([peer, v]) => Object.freeze({ peer, by: null, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: v.presence, updatedAt: v.at })),
      ]);
      let snap = view();
      const change = (kind, peer) => {
        snap = view();
        pending = pending || { joined: new Set(), left: new Set(), updated: new Set() };
        pending[kind].add(peer);
        if (pending.timer) return;
        pending.timer = setTimeout(() => {
          const p = pending; pending = null;
          const pick = (set) => snap.filter((x) => set.has(x.peer));
          const c = { peers: snap, joined: pick(p.joined), left: [...p.left].map((peer) => ({ peer, presence: {}, isMe: false, sameTab: false, kind: 'viewer', by: null, guest: false, updatedAt: Date.now() })), updated: pick(p.updated) };
          for (const fn of subs) try { fn(c); } catch (e) { console.error(e); }
        }, 0);
      };
      ch.onmessage = ({ data }) => {
        if (!data || data.peer === me) return;
        if (data.t === 'p') { const had = others.has(data.peer); others.set(data.peer, { presence: Object.freeze(data.presence || {}), at: Date.now() }); change(had ? 'updated' : 'joined', data.peer); if (!had) ch.postMessage({ t: 'p', peer: me, presence: mine }); }
        else if (data.t === 'hello') ch.postMessage({ t: 'p', peer: me, presence: mine });
        else if (data.t === 'bye') { if (others.delete(data.peer)) change('left', data.peer); }
      };
      const bye = () => ch.postMessage({ t: 'bye', peer: me });
      addEventListener('pagehide', bye);
      ch.postMessage({ t: 'hello', peer: me });
      ch.postMessage({ t: 'p', peer: me, presence: mine });
      let open = true;
      return {
        name,
        async presence(patch) {
          if (!open) throw Object.assign(new Error('left'), { code: 'invalid_argument' });
          const next = { ...mine };
          for (const [k, v] of Object.entries(patch)) { if (v === null) delete next[k]; else next[k] = v; }
          if (bytes(next) > PRESENCE_LIMIT) throw Object.assign(new Error('presence over 4 KiB'), { code: 'invalid_argument' });
          mine = Object.freeze(next); myAt = Date.now();
          ch.postMessage({ t: 'p', peer: me, presence: mine });
          change('updated', me);
        },
        peers: () => snap,
        onPeers(fn) { subs.add(fn); setTimeout(() => fn({ peers: snap, joined: snap, left: [], updated: [] }), 0); return () => subs.delete(fn); },
        connected: () => open,
        onConnection(fn) { setTimeout(() => fn(open), 0); return () => {}; },
        async leave() { if (!open) return; open = false; bye(); removeEventListener('pagehide', bye); ch.close(); subs.clear(); },
      };
    },
  };
}
