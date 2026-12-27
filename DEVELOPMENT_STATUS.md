# MULTIVERSE MAYHEM: development status

Working title (it can be changed in `src/config.js`). Version 0.6.0, 2026-12-28.

This is a browser game: three.js 0.170 is vendored in `vendor/three`, and the game itself is plain ES modules with no build step. The Unreal Engine 5 plan from the original brief was dropped at the owner's request ("I just want the browser version").

Every claim below says how it was checked. "Tested" means I ran it and looked at the result. "Not tested" means the code exists but nobody has run it the way a player would.

## How to run

- **Locally:** run `python -m http.server 8080` in this folder, then open http://localhost:8080. Opening `index.html` straight from disk does not work, because the modules need a server.
- **Hosted:** the Claude artifact "MULTIVERSE MAYHEM", https://claude.ai/artifact/DDVSXqf8umuBXCtuvxrBAg. It is private to its owner until shared. Online play needs everyone signed in to Claude and able to open it.
- **Tests:** `npm test` runs the full suite (takes several minutes). `npm run test:quick` is about a minute.
- **Online test mode:** add `?localnet` to the local address. Other tabs of the page on the same computer then act as the other players. It uses a BroadcastChannel stand-in for the platform room and has the same 4 KiB presence limit.

## What is in the game

| Area | State |
|---|---|
| Fighters | 28 original fighters, out of 40 roster slots (12 free for custom fighters). Each has 4 abilities and an ultimate; 13 can also transform. The first 8: Kaida Volt, Brick Bastion, Professor Pockets, Ronin Zero, Nova Rex, Frost Vex, Chacha Chaos, Sentinel MK-7. The 20 added in 0.6.0 have the same kinds of powers as the characters in the brief, with their own names, looks, move names and lines: Kiko Cargo, Kenzo Flare, Overlord Zaruk, Tangle Jett, Gym Jim, Sunward, Ren Tempest, Rampage Rocco, Ace Alloy, Sorin Vale, Skarn Thunderjarl, Nightjar, Zeke Shift, Vorgath the Cursed, Quip Malone, Bounce Bao, Tarkon the Exile, Vincent Steel, Tiny Tito, Golden Paragon. The copyrighted characters themselves are **not** included. |
| Fighter editor | Create, edit, delete, import and export custom fighters (saved in the browser). Covers look, stats, 4 abilities plus ultimate (any of 26 mechanics) and transform. Imported JSON is cleaned and range-checked. |
| Match rules | Best of 1, 3 or 5; 90 s rounds (adjustable); intro and countdown; HP, stamina, energy and ult meter; crits; sudden death, then a tiebreak; KO finisher camera. No gore. |
| Modes | Balanced, Power Scaling, Chaos |
| Formats | 1v1, 2v2, free-for-all with 3 or 4 fighters, 2v1 handicap, co-op of 2 to 4 heroes against a boss. Up to 8 fighters in a match. |
| AI | Utility AI with 6 personalities and 5 skill levels (Easy to Legendary). Reaction delay and mistakes per level; the AI uses no hidden information. |
| Power interactions | Tag-based (for example, being wet doubles electric damage; beam clashes). Data in `src/data/interactions.js`. |
| Arena | **Only Neon Rooftop is built** (rain, puddles, destructible cover, neon city). The other 10 arenas in `src/data/arenas.js` are names only (`ready: false`). |
| Dialogue | Speech bubbles in English, Roman Urdu and Urdu (Urdu uses the Noto Nastaliq font). Every fighter has its own intro, ultimate and victory lines. 12 rival pairs open with their own exchange when they meet 1v1. No voice acting. |
| Audio | All synthesised with WebAudio, no asset files. Separate SFX, music and rain buses; music ducks under big moments. |
| Local multiplayer | Up to 4 humans on one computer: two keyboard layouts (left and right halves) plus gamepads. Any slot can be human or AI. |
| Player camera | Matches with at least one person playing use a steady camera (Settings, "Camera when you play": Steady or Cinematic).<br>• It always looks from the same side and higher up, so up always moves you up the screen.<br>• No cutaways or slow motion until the round-ending KO; shake reduced to 40%.<br>• Fewer, fainter rain streaks, lighter puddles and less glow.<br>• A coloured P1–P4 tag sits over each player's fighter.<br>AI-only matches, the background match, replays and reels keep the cinematic camera. |
| Online multiplayer | Host-authoritative over the artifact's room, using presence only. The host runs the match; players send their inputs and see the host's state. Up to 8 slots, each filled by the host's local players, online players or AI. Built-in fighters only. |
| Replays | Re-simulated from the seed plus the recorded inputs. Has a timeline with highlight markers, seeking and speed control, plus a "Replay check" that confirms the replay matches the original result. |
| Reel Studio | 9:16, 16:9 and 1:1 output; 30 or 60 fps; 15, 30, 45 or 60 s. Picks highlights automatically, or you choose them. Adds a title card, end question card, watermark and caption text. Records with MediaRecorder (MP4 where the browser supports it, otherwise WebM) and can save a cover PNG. |
| Tournaments | 4- or 8-fighter brackets that you watch or simulate, a champion screen, "make a reel of the final", and a leaderboard of saved records (this browser only). |
| Settings | Quality presets, language, damage numbers, screen shake, watermark text, volumes, background demo match, sim speed. |

## Tested, with evidence

**Automated tests (Node), full `npm test` with all 28 fighters:**
- `tests/run-sims.mjs` (1v1 AI vs AI, every pairing in every mode, 2 skill pairs, 2 seeds): 4536 matches, 4536 finished, 0 with issues, deterministic, frozen-AI watchdog 0, no fighter with zero hits.
- `tests/run-team-sims.mjs`: 450 matches across 2v2, ffa3, ffa4, 2v1 and co-op, 0 with issues (matches finish, no friendly fire, watchdog never fires, every fighter lands hits).
- `tests/run-replay.mjs`: scripted "human" inputs drove 1v1, 2v2, ffa4 and co-op matches; every replay re-simulated identically (0 mismatches).
- Balanced-mode 1v1 tuning (every pairing, 4 seeds): every one of the 28 fighters wins between 35% and 65%.
- 2v1 handicap retuned for the larger roster to 2.45× HP and 1.25× power: the lone fighter wins 51% of 450 random matches (it was 60% at the old values).
- The new fighters' 3D looks were checked in the browser (all 20 rendered side by side).

**In the browser (Chrome engine, local server):**
- Home screen with the background demo match, battle setup, fighter editor (saved a fighter and launched a test fight with it, then deleted it), and settings.
- Two-player keyboard 1v1: both players move, attack, use abilities, and pause and resume. It then goes to the results screen.
- The replay of that keyboard match reported "identical to the original match".
- 4-player co-op against the boss, with all 4 hero slots set to human devices: the HUD shows all 4 players and their ability strips. Only the keyboards actually sent input (see gamepads below).
- **Reel Studio:** a 15 s 9:16 reel was recorded and read back as 14.9 s, 1080×1920, MP4 (H.264 + AAC), 2.3 MB. Frames pulled from the file show the title card, HUD, KO label, victory scene with speech bubble, end card and watermark.
- **Tournament:** an 8-fighter bracket simulated in under a second, with the bracket and leaderboard shown.
- **Online, through the `?localnet` stand-in room in one tab:**
  - Host and one player: the player's fighter moved and attacked from inputs sent through presence. The player's own view (a second 3D view) followed the host within a frame or two.
  - Host and 3 players in co-op against the boss: each online player's fighter moved and attacked.
  - The largest packed snapshot was 3.3 KB with 5 fighters. The budget is 3.9 KB, and older events are dropped first if it would be exceeded.
  - The host sent no lobby updates during the fight, which leaves the send budget for snapshots.
  - Player names are shown as text. A name containing `<b>` showed literally.

## Built but not tested

- **Online play on the real Claude room.** Everything online above used the local stand-in. Not tried yet:
  - two different computers;
  - real network delay;
  - the platform's presence rate limits (about 30 updates a second, and about 40 sends a second shared between presence and events).
  - Expect some input delay for online players: their input goes to the host and the result comes back. There is no rollback or prediction.
- **Gamepads.** The code follows the standard mapping, but no physical controller has been connected.
- **Reel Studio extras:** 60 fps, 16:9, 1:1, preview mode, "Save video" through the artifact's downloads permission, the cover PNG, and whether the sound actually ends up in the recorded file.
- **The hosted artifact itself.** The browser used for testing was not signed in to Claude, so the claude.ai copy has not been opened yet. The same files load locally.
- Browsers other than Chromium: Firefox and Safari (Safari's MediaRecorder formats differ).
- Phones and touch: there are no touch controls. Phones can watch AI matches and record reels, but cannot play.

## Known issues and limits

- **Memory:** each new match leaves one texture behind, about 1 per match. Geometry count stays flat. Harmless for a session of dozens of matches; not fixed yet.
- **Seeking backwards in a replay** rebuilds the scene (about 0.6 s).
- **Balance:**
  - Power Scaling mode is uneven on purpose (raw stats): big fighters such as Rampage Rocco win over 90% there, Tiny Tito about 2%.
  - Several new fighters need a large Balanced-mode power factor (`stats.balance` up to 1.45 for Tangle Jett, Sorin Vale, Quip Malone and Tiny Tito; down to 0.87 for Rampage Rocco and Zeke Shift). Their moves could be reworked so the factor can come closer to 1.
  - **Co-op boss is now too strong for the 28-fighter roster** and has not been retuned yet: with normal-skill heroes against a hard boss, the boss wins 40% with 2 heroes, 49% with 3 and 41% with 4 (330 random matches each). With 8 fighters it was about 28–33%. The values are `BOSS_BY_HEROES` in `src/ui/app.js`.
  - Team and free-for-all win rates per fighter have not been tuned for the new roster; the test samples per fighter are too small to judge.
- **Online:**
  - If the host leaves, the match ends for everyone.
  - A player who drops mid-match stands still until the round ends.
  - Custom fighters are not available online.
  - People who open a public link, or are signed out, cannot join online games (a platform rule), but they can still play locally.
  - Updating the artifact reloads everyone's page and empties the room.
- The tournament leaderboard and saved fighters live in this browser's local storage. They are not shared between computers or players.
- Audio starts only after the first click or key press (a browser rule).

## Next steps (suggested)

1. Test online on two computers with the real room, and adjust the snapshot rate and interpolation from what that shows.
2. Try a real gamepad.
3. Test the remaining Reel Studio formats and confirm audio is in the file.
4. Retune the co-op boss for the 28-fighter roster (see Balance above).
5. Build more arenas (10 are named in `src/data/arenas.js`).
6. Fix the per-match texture leak; tune team and free-for-all balance.

## File map

- `src/sim/`: deterministic simulation (match rules, fighters, combat, AI, ability mechanics, highlights). Runs in Node and the browser.
- `src/data/`: fighters, abilities, power interactions, dialogue, arenas, custom-fighter cleaning.
- `src/render/`: three.js view: arena, character rigs, effects, camera director.
- `src/game/`: session (sim plus view plus input), human controls, tournaments, saved data.
- `src/input/`: keyboard and gamepad mapping.
- `src/net/`: online play (`netplay.js` packing and sync, `online.js` screens, `localroom.js` test room).
- `src/reel/`: Reel Studio recording.
- `src/ui/`: menus, HUD, results, replay, studio, tournament and fighter editor screens.
- `tests/`: Node test scripts. `dev/view-test.html` is a renderer test page.
