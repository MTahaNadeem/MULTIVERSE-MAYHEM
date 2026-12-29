# Multiverse Mayhem 1.2

Download **Multiverse-Mayhem-1.2.html** on each laptop. Open the saved file in current desktop Chrome or Edge with hardware acceleration enabled. The game does not require a public website. Use Low graphics on slower hardware.

## Arenas and sound

Use left and right in arena selection to preview Open Meadow (flat grass), Red Canyon, Frost Peak or Green Valley. Use up and down for the time of day. In a private room, the host chooses the arena for everyone. Each landscape has its own ambience and opening music. Listen for new movement and ability cues during combat.

## Five laptops

1. Everyone should use the same build. Pick **Private multiplayer** on the main menu.
2. The host enters a name and selects **Create room**. Copy the 12-character code and send it privately to the other four players.
3. Each friend enters a name and the code, selects **Join room** and clicks their portrait. Each laptop can use the default keyboard layout.
4. Wait for **5 / 5 online** and check the assigned players. Select **5-way free-for-all** or **Co-op vs boss** with **5 heroes**. Unoccupied slots are computer controlled.
5. The host clicks **Start match**. Keep that laptop plugged in, awake and on the game tab. The host runs the simulation and sends everyone the match state.

Anyone with the invite can join a lobby until the four guest connections fill. Joining during a match is disabled. Use v1.2 on every laptop. Older builds use a different room protocol. Guests see round-trip latency in milliseconds during play. If the connection drops, keep the tab open. The host holds the seat for 30 seconds during the fight while the guest retries automatically. The fighter stands still and the match continues. Reloading loses the recovery ticket. If recovery fails, rejoin between games with the same code while the host stays in the room. Leaving as host closes the room. If a code fails, check the network, try another host or switch networks. Browser firewalls, NAT and relay availability can affect connectivity.

The online mode uses PeerJS 1.5.5 and WebRTC. The browser contacts the PeerJS cloud for signaling when you create or join a room. ICE uses the library's configured STUN and TURN services. Network peers can learn network addresses. Game assets are loaded locally. No account, paid server or public game deployment is needed. Offline play and same-laptop multiplayer work without a connection.

## Solo or one keyboard per laptop

| Action | Keys |
|---|---|
| Move and jump | WASD and Space |
| Light, heavy, guard | Numpad 4, 5, 6 |
| Dodge, grab, transform if available | Numpad 1, 2, 3 |
| Dash | Numpad 0 |
| Four powers | Numpad 7, 8, 9, + |
| Ultimate | Numpad Enter |
| Pause locally | Esc |

Change bindings in Settings on laptops without a numpad. Local multiplayer supports up to four humans with keyboards and gamepads.

## Editable source

Extract the source ZIP. On Windows with Python 3, double-click Play-local.cmd. Alternatively run `python3 -m http.server 8080 --bind 127.0.0.1` in this directory and open http://127.0.0.1:8080/. Close the terminal to stop serving.

To rebuild the HTML, install Node.js and run `npm install --no-save esbuild@0.25.12`, then `node tools/standalone.cjs Multiverse-Mayhem-1.2.html`. Source assets are in assets/characters. Keep src/data/fighters.js in sync with the fighter definitions when editing their moves. The original RAR remains the backup for unmodified source models. See ROSTER-CREDITS.md.

Run `node tests/run-sims.mjs --quick --packaged` for the 153 roster pairings and `npm run test:quick` for the team and replay suite. The local network test uses Playwright, peer, and node-turn as optional test dependencies. Serve this folder on 127.0.0.1 port 8951 and run `node tests/five-player.cjs` alongside the built HTML. It uses local signaling and a temporary loopback relay.
