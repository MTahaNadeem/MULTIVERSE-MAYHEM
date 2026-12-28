# MULTIVERSE MAYHEM: Who Would Win?

A private browser fighting game for a small group of friends, version 0.8.1-local. The first arena, Green Valley, has stylised daylight, rigged fighters and a third-person camera. You can play yourself or let the AI fight.

- 28 built-in fighters and a local 3D model importer. Each fighter has 4 abilities and an ultimate. 13 can also transform
- Balanced, Power Scaling and Chaos modes
- 1v1, 2v2, free-for-all, 2v1 handicap, and co-op against a boss
- Up to 4 local players on one shared keyboard and gamepads, plus AI fighters (up to 8 per match)
- Speech bubbles in English, Roman Urdu and Urdu
- Replays, tournaments and a fighter editor

Plain JavaScript modules and three.js. There is no build step and nothing to install. See `DEVELOPMENT_STATUS.md` for what works, what doesn't yet, measured performance, and the files needed to add your own character models.

This project is private. Don't host it publicly.

## Fighter Studio

Open the separate **Green-Valley.html** file directly in desktop Chrome or Edge for offline play. It contains the game and the assets. The steps below for serving the source project are optional.

Choose **Play sample match** on a fresh start to play Pepper against Sprig. These two original sample rigs load for the current session only. You can also import their individual GLB files from `tests/samples`.

1. Choose **Fighter slot** for the moves you want to keep. The imported model inherits the slot’s stats, hitboxes, voice lines and powers.
2. Click **Choose model files**. Select a rigged GLB or FBX, or select the glTF, its .bin and textures together. The model needs a skinned mesh. Use uncompressed GLB with embedded PNG or JPG textures for the easiest transfer.
3. Drag the preview to rotate it. Adjust **Facing** to correct its forward direction in a fight. Try the motion buttons and set **Animation mapping** if the file contains clips. Adjust the display name and size.
4. Click **Equip fighter**. Use another slot for a second model. **Battle setup** selects the equipped fighters. With just one equipped model, the game sets up a mirror match. Click either fighter to pick another opponent.
5. Choose **Start fight**. For local co-op, select the co-op format and choose input devices for each player. Press Escape to pause. Use **Game menu → Fighter Studio** to make changes or remove an assignment.

**Remember in this browser** stores files in IndexedDB. Saving is local to the current browser profile and origin. Changing the browser, moving between the standalone and localhost versions, or clearing site data can make saved assignments unavailable. Keep the original files. Uncheck Remember if local storage is blocked. Imported model bytes are excluded from fighter JSON and multiplayer messages.

The supplied game archive had two outfit definitions and no custom franchise models. The source project includes the two original test rigs. No private cross-computer server is included.

## Run the editable source


The game must be served over HTTP; opening `index.html` straight from disk does not work. From this folder:

```
python -m http.server 8080 --bind 127.0.0.1
```

Then open http://127.0.0.1:8080. Use the same address each time to keep your saved models available.

To let friends on the same home network open it, run `python -m http.server 8080 --bind 0.0.0.0` and give them `http://<your IPv4 from ipconfig>:8080`. Online matches between computers need the private server, which is not built yet.

Press **F3** in game for the measured fps and frame times.

## Controls

| Player | Controls |
|---|---|
| Keyboard, playing alone | Move W A S D · Jump Space (press again in the air to double jump) · Dash Num 0 (hold to sprint) · Punch Num 4 · Heavy Num 5 · Block hold Num 6 · Dodge Num 1 · Grab Num 2 · Transform Num 3 · Abilities Num 7 8 9 + · Ultimate Num Enter · Next opponent Num * · Lock camera Num / · Taunt Num . · Pause Esc |
| Shared keyboard, player 1 | Move W A S D · Jump Space · Dash B · Punch F · Heavy G · Block hold H · Grab R · Dodge T · Transform Y · Abilities 1 2 3 4 · Ultimate N · Next opponent Tab · Lock camera 6 · Taunt 5 · Pause Esc |
| Shared keyboard, player 2 | Move arrows · Jump Num 0 · Dash Num . · Punch Num 4 · Heavy Num 5 · Block hold Num 6 · Dodge Num 1 · Grab Num 2 · Transform Num 3 · Abilities Num 7 8 9 + · Ultimate Num Enter · Next opponent Num * · Lock camera Num / · Taunt Num - |
| Gamepad (Xbox) | Move left stick · Camera right stick · Light X · Heavy Y · Jump A · Dodge B · Block hold RB · Dash RT (hold to sprint) · Grab LT · Specials LB + X/Y/B/A · Ultimate LB + RT · Transform LB + LT · Target R3 · Lock-on L3 · Taunt View · Pause Menu |

Every key can be changed: Settings, then **Change keys** (also in Local multiplayer and in the pause menu). There is a ready-made layout for keyboards without a number pad. The mouse does nothing in a fight unless you put a move on it or turn on "Mouse turns the camera" in Settings.

In the air, light attack is an air kick and heavy attack is a slam.

## Fighters

| Fighter | Style | Fighter | Style |
|---|---|---|---|
| Kaida Volt | Electric brawler | Ace Alloy | Armoured inventor |
| Brick Bastion | Stone juggernaut | Sorin Vale | Untouchable sorcerer |
| Professor Pockets | Gadget tactician | Skarn Thunderjarl | Storm warlord |
| Ronin Zero | Cyber swordsman | Nightjar | Gadget vigilante |
| Nova Rex | Cosmic overlord | Zeke Shift | Shape-shifting kid |
| Frost Vex | Ice witch | Vorgath the Cursed | Cursed demon king |
| Chacha Chaos | Prankster uncle | Quip Malone | Mouthy mercenary |
| Sentinel MK-7 | Security robot | Bounce Bao | Stretchy noodle chef |
| Kiko Cargo | Gadget delivery robot | Tarkon the Exile | Exiled gladiator |
| Kenzo Flare | Sky martial artist | Vincent Steel | Retired stuntman |
| Overlord Zaruk | Titan conqueror | Tiny Tito | Mischief toddler |
| Tangle Jett | Thread-slinging acrobat | Golden Paragon | Celebrity superhero |
| Gym Jim | Bored strongman | Sunward | Solar guardian |
| Ren Tempest | Storm ninja | Rampage Rocco | Rage giant |

The built-in roster uses original characters. Fighter data is in `src/data/fighters.js` and their lines are in `src/data/dialogue.js`. You can also make your own in the game's Fighters screen (saved in your browser).

## Online play

The current online code is the old one from 0.6.0: it uses a Claude artifact's room service, or `?localnet` (other tabs on the same computer act as the other players). It is being replaced by a private WebSocket server for LAN and a private remote server; see `DEVELOPMENT_STATUS.md`.

## Tests

The tests run AI matches in Node (version 18 or newer) and check for stuck fights, broken damage counts, bad positions and replay mismatches.

```
npm test
```

The full run takes several minutes. `npm run test:quick` takes about a minute. Reports are written to `tests/last-report.txt` and `tests/last-team-report.txt`.

## Optional developer commands

From this directory, run `npm install --no-save esbuild@0.25.12 playwright` and `npx playwright install chromium` if you plan to rebuild and run the browser test. Then use `node tools/standalone.cjs` to generate Green-Valley.html. Run `node tests/browser-import.cjs` to exercise imports and combat. The test can use a local Chromium binary via the CHROME environment variable.

## Folders

- `src/models/` contains local file loading, browser storage, bone mapping, preview and the Fighter Studio screen.
- `src/sim/`: the deterministic simulation (match rules, fighters, combat, AI, ability mechanics, highlights). Runs in Node and the browser.
- `src/data/`: fighters, abilities, power interactions, dialogue, arenas.
- `src/render/`: three.js view (Green Valley, character models and animation, effects, camera).
- `src/game/`: match session, human controls, tournaments, saved data.
- `src/input/`: keyboard and gamepad mapping.
- `src/net/`: online play (old; being replaced).
- `src/reel/`: old Reel Studio recording code (its menu entry is removed).
- `src/ui/`: menus, HUD and screens.
- `tests/`: Node test scripts.
- `vendor/three/`: three.js 0.170 (MIT licence, see `vendor/three/LICENSE`).
- `assets/`: CC0 models, animations and textures by Quaternius (licence files beside each pack); `assets/characters/` holds the character definitions.
- `docs/screenshots/`: in-game screenshots.

`DEVELOPMENT_STATUS.md` lists what has been tested, what hasn't, and known issues.

## Licence

No licence has been chosen for the game code yet. three.js in `vendor/three` is under the MIT licence; the files in `assets/` are CC0.
