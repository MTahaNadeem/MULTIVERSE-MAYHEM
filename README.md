# MULTIVERSE MAYHEM: Who Would Win?

A browser fighting game where original heroes battle on a neon rooftop. Let the AI fight (made for vertical clips on Reels, Shorts and TikTok), or play yourself with up to 4 people on one computer.

- 28 original fighters, each with 4 abilities and an ultimate; 13 can also transform
- Balanced, Power Scaling and Chaos modes
- 1v1, 2v2, free-for-all, 2v1 handicap, and co-op against a boss
- Up to 4 local players on keyboard and gamepads, plus any number of AI fighters (8 per match)
- Speech bubbles in English, Roman Urdu and Urdu
- Replays, highlights, tournaments, a fighter editor, and Reel Studio for recording clips

Plain JavaScript modules and three.js. There is no build step and nothing to install.

## Run it

The game must be served over HTTP; opening `index.html` straight from disk does not work. From this folder:

```
python -m http.server 8080
```

Then open http://localhost:8080. Any static file server works, and so does GitHub Pages (Settings → Pages → deploy from the main branch, root folder).

## Controls

| Player | Controls |
|---|---|
| Keyboard, left | Move W A S D · Light F · Heavy G · Grab H · Dodge Space · Block hold Left Shift · Abilities 1 2 3 4 · Ultimate 5 · Transform 6 · Taunt T · Switch target Q |
| Keyboard, right | Move arrows · Light . · Heavy / · Grab ; · Dodge Enter · Block hold Right Shift · Abilities 7 8 9 0 · Ultimate - · Transform = · Taunt ' · Switch target \ |
| Gamepad | Move left stick · Light X · Heavy Y · Grab B · Dodge A · Block hold RB · Abilities LB + X/Y/B/A · Ultimate RT · Transform LT · Taunt Back · Switch target right stick click |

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

Online play uses the room service of a Claude artifact, so it only works when the game is hosted as a Claude artifact, with every player signed in to Claude. On GitHub Pages or a local server the "Play online" screen cannot connect.

To test the online code locally, add `?localnet` to the address. Other tabs of the page on the same computer then act as the other players.

## Tests

The tests run AI matches in Node (version 18 or newer) and check for stuck fights, broken damage counts, bad positions and replay mismatches.

```
npm test
```

The full run takes several minutes. `npm run test:quick` takes about a minute. Reports are written to `tests/last-report.txt` and `tests/last-team-report.txt`.

## Folders

- `src/sim/`: the deterministic simulation (match rules, fighters, combat, AI, ability mechanics, highlights). Runs in Node and the browser.
- `src/data/`: fighters, abilities, power interactions, dialogue, arenas.
- `src/render/`: three.js view (arena, character models, effects, camera).
- `src/game/`: match session, human controls, tournaments, saved data.
- `src/input/`: keyboard and gamepad mapping.
- `src/net/`: online play.
- `src/reel/`: Reel Studio recording.
- `src/ui/`: menus, HUD and screens.
- `tests/`: Node test scripts.
- `vendor/three/`: three.js 0.170 (MIT licence, see `vendor/three/LICENSE`).

`DEVELOPMENT_STATUS.md` lists what has been tested, what hasn't, and known issues.

## Licence

No licence has been chosen for the game code yet. three.js in `vendor/three` is under the MIT licence.
