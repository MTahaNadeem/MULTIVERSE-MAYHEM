# MULTIVERSE MAYHEM: Who Would Win?

A private browser fighting game for a small group of friends, version 0.7.0-dev. Stylised daylight 3D: the first arena is Green Valley, with rigged and animated fighters and a third-person camera. You can play yourself or let the AI fight.

- 28 original fighters, each with 4 abilities and an ultimate; 13 can also transform
- Balanced, Power Scaling and Chaos modes
- 1v1, 2v2, free-for-all, 2v1 handicap, and co-op against a boss
- Up to 4 local players on keyboard + mouse, a second keyboard layout and gamepads, plus AI fighters (up to 8 per match)
- Speech bubbles in English, Roman Urdu and Urdu
- Replays, tournaments and a fighter editor

Plain JavaScript modules and three.js. There is no build step and nothing to install. See `DEVELOPMENT_STATUS.md` for what works, what doesn't yet, measured performance, and the files needed to add your own character models.

This project is private. Don't host it publicly.

## Run it

The game must be served over HTTP; opening `index.html` straight from disk does not work. From this folder:

```
python -m http.server 8080
```

Then open http://localhost:8080.

To let friends on the same home network open it, run `python -m http.server 8080 --bind 0.0.0.0` and give them `http://<your IPv4 from ipconfig>:8080`. Online matches between computers need the private server, which is not built yet.

Press **F3** in game for the measured fps and frame times.

## Controls

| Player | Controls |
|---|---|
| Keyboard + mouse | Move W A S D · Camera mouse (click the game to capture the mouse; Esc releases it) · Light left click (or J) · Heavy right click (or K) · Jump Space (press again in the air to double jump) · Dash Left Shift (hold to sprint) · Dodge Left Ctrl · Block hold F · Grab R · Specials Q E C V · Ultimate X · Transform T · Switch target Tab · Lock-on middle click or Z · Taunt G · Pause Esc |
| Keyboard, arrows | Move arrows · Light . · Heavy / · Grab ; · Jump Enter · Dash Right Ctrl · Dodge Num 0 · Block hold Right Shift · Abilities 7 8 9 0 · Ultimate - · Transform = · Taunt ' · Switch target \ |
| Gamepad (Xbox) | Move left stick · Camera right stick · Light X · Heavy Y · Jump A · Dodge B · Block hold RB · Dash RT (hold to sprint) · Grab LT · Specials LB + X/Y/B/A · Ultimate LB + RT · Transform LB + LT · Target R3 · Lock-on L3 · Taunt View · Pause Menu |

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

All fighters are original characters. Fighter data is in `src/data/fighters.js` and their lines are in `src/data/dialogue.js`. You can also make your own in the game's Fighters screen (saved in your browser).

## Online play

The current online code is the old one from 0.6.0: it uses a Claude artifact's room service, or `?localnet` (other tabs on the same computer act as the other players). It is being replaced by a private WebSocket server for LAN and a private remote server; see `DEVELOPMENT_STATUS.md`.

## Tests

The tests run AI matches in Node (version 18 or newer) and check for stuck fights, broken damage counts, bad positions and replay mismatches.

```
npm test
```

The full run takes several minutes. `npm run test:quick` takes about a minute. Reports are written to `tests/last-report.txt` and `tests/last-team-report.txt`.

## Folders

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
