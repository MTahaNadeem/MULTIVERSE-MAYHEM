# Multiverse Mayhem · Green Valley 0.9

Use the separate Multiverse-Mayhem-0.9.html for offline play. Open the downloaded file in desktop Chrome or Edge with hardware acceleration enabled. Select **Character selection**, choose your fighter, and open **Play** or **Local multiplayer**. The first 18 portraits are from Caracters.rar. The original 28 fighters remain available.

## Running this source copy

On Windows with Python 3 installed, double-click Play-local.cmd. On other systems run `python3 -m http.server 8080 --bind 127.0.0.1` from this folder and open http://127.0.0.1:8080/. Close the terminal to stop serving. The game uses WebGL 2. Use Low graphics if the valley runs slowly.

## Solo keyboard

| Action | Keys |
|---|---|
| Move and jump | WASD and Space |
| Light, heavy, guard | Numpad 4, 5, 6 |
| Dodge, grab, transform if available | Numpad 1, 2, 3 |
| Dash | Numpad 0 |
| Four powers | Numpad 7, 8, 9, + |
| Ultimate | Numpad Enter |
| Pause | Esc |

Local multiplayer supports up to four humans using keyboard and gamepads. See Controls for the shared layout. A fifth human on a separate PC needs networking infrastructure. The included Private multiplayer menu requires a compatible room provider. Opening the downloaded HTML alone does not create internet rooms.

## Roster and maintenance

Fighter Studio tracks three missing models, Hulk, Sukuna and John Wick. They can be added using rigged files. Sasuke was included with Naruto and has his own slot. Each package in assets/characters contains an optimized model, a portrait, rig settings, collision dimensions and a fighter definition. The original RAR is the backup for the raw asset files. Keep this build private. See ROSTER-CREDITS.md for the supplied model sources.

The game runs without npm dependencies. To regenerate the single HTML with Node.js installed, run `npm install --no-save esbuild@0.25.12` and then `node tools/standalone.cjs Multiverse-Mayhem-0.9.html`. Run `node tests/run-sims.mjs --quick --packaged` for the 153 new matchups and `npm run test:quick` for the existing suite. The optional browser smoke check uses Playwright Chromium and takes the HTML path as its argument.

Earlier development notes in docs refer to older builds.
