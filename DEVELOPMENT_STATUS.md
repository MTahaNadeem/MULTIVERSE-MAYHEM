# Multiverse Mayhem • 0.8.1-local

Private build. Nothing has been published, uploaded or pushed. The comparison with Strada and the roadmap are in `docs/STRADA_COMPARISON.md`.

## What changed in 0.8.1

- **Attacks are on the number pad.** The mouse, Q, E, X, C and V no longer do anything in a fight.
- **Every key can be changed** in Settings, Local multiplayer or the pause menu. Choosing a key that is already used swaps the two moves. Changes are saved in the browser.
- Two people sharing a keyboard each have their own keys: player 1 on the left, player 2 on the arrows and number pad.
- The mouse no longer turns the camera unless you switch that on in Settings.

| Check (0.8.1, installed Chrome) | Result |
|---|---|
| Every number-pad move in a fight; old keys and mouse do nothing | PASSED |
| Changing, swapping, cancelling, refused keys, mouse buttons, saved after a refresh | PASSED |
| Changing a key from the pause menu; Esc returns to it | PASSED |
| Two people on one keyboard: moving, attacking and abilities, also at the same moment | PASSED |
| Selection, versus and arena screens | PASSED |
| "I have no number pad" and "Reset these keys" buttons; using an ability on a key changed in mid-fight | PASSED |
| No key used twice in any layout | PASSED |
| Change keys screen looked at in a 1600×900 screenshot | PASSED |
| Full match to the statistics screen, tournament, Fighter Studio | NOT REPEATED since 0.8.0 |

## What changed in 0.8.0

- **Character selection was broken and is fixed.** The old screen never drew a 3D fighter, only colour cards. The new one shows the real model in the middle, with turning, zoom, move previews, costumes, portraits and a two-player face-off.
- **New title, main menu, arena screen and fight opening**, all inside one Green Valley that never unloads.
- **New fight display:** portraits, thin bars with delayed damage, stamina, energy, ultimate, round diamonds and the real keys for each ability.
- **Training mode** now works: no clock, no knock-out, and health refills.
- **New sound engine:** continuous score, valley ambience, interface sounds and footsteps, with six volume controls.
- **Camera:** swings to the side up close, so your fighter doesn't hide the opponent. Shared-screen play is now seen from low down instead of from above.

### Faults found by testing, and fixed

| Fault | Cause |
|---|---|
| Game crashed when a match ended, so no victory or statistics screen | The match was released while its display was still being drawn |
| Escape closed the pause menu and reopened it | One key press was handled twice |
| Enter did nothing in the pause menu | It is also player 2's jump key |
| Ability buttons showed 1–5 | The dials ignored the real key settings |
| Mouse attacks did nothing in shared-keyboard play | The mouse was only read in single-player |
| Some portraits had black faces | They were taken before the skin texture had loaded |
| Every other grass blade was black | The back of each blade was lit from below |
| The 60 fps limit gave 48 on a 144 Hz screen | It could only skip whole screen refreshes |
| Sound effects failed in fights and move previews | Two parts of the sound engine used the same name |

## Functional checklist (0.8.0)

Checked with scripts driving installed Chrome on this PC (HP Victus 15, i5-13420H, RTX 3050 6GB Laptop GPU, Windows 11).

| Check | Result |
|---|---|
| Game launches; title and main menu render; menu fighter visible | PASSED |
| Character selection opens and the fighter is visible at once | PASSED |
| All 28 built-in fighters render: visible pixels counted, feet on the rock, no T-pose | PASSED. Pictures looked at before the last lighting and outfit-colour changes; not repeated since |
| Switching, rapid switching, turning, zoom | PASSED |
| Punch, kick, block and special previews | PASSED |
| Portraits come from the fighters' own models | PASSED, 28 of 28 |
| Imported FBX shows with its textures, survives a refresh and fights | PASSED with one test body |
| Chosen fighter survives a refresh | PASSED |
| Arena selection; both chosen fighters appear in the match | PASSED |
| Both players move; attacks lower health; ability, ultimate and transformation start | PASSED for the fighters tried, not all 28 |
| Camera follows; pause, resume, restart; victory, statistics, menu, second match | PASSED |
| Two players on one keyboard: both move, attack and use an ability | PASSED |
| Four fighters on one screen, two of them people | PASSED (87–93 fps at 1600×900 on High, worst frame 28–58 ms) |
| Training mode | PASSED |
| Sound engine runs; six volumes change separately | PASSED. How it sounds: NOT TESTED by ear |
| Graphics levels switch | PASSED |
| Memory over 8 matches in a row | PASSED: 95 to 97 MB, then level |
| Console errors and missing files in the final flow runs | PASSED: none |
| Match rules: 378 duels, 30 team matches, 12 replays | PASSED: no issues, no mismatches |
| Frame limit options (30/60/90/120) | PASSED: 30.0, 60.0, 90.5 and 120.5 drawn per second |
| Three or four people on one computer | NOT TESTED (needs gamepads) |
| Real gamepad | NOT TESTED |
| Firefox, Safari | NOT TESTED |
| Five players online | NOT BUILT. The old online screen says it isn't available locally |
| Your 20 named characters | WAITING for model files |
| Gameplay recording | SKIPPED at your request |

## Measured performance (0.8.0)

Installed Chrome without a visible window, RTX 3050 6GB Laptop GPU, 1920×1080. The screen refresh caps results at 144 fps. The run was stopped at your request, so the last two rows have no 1080p result.

| Scene | Level | Average fps | Worst frame | GPU time |
|---|---|---|---|---|
| Main menu | High | 129 | 28.3 ms | 6.7 ms |
| Character selection | High | 141 | 13.6 ms | 5.7 ms |
| Fight, 2 fighters | Low | 144 | 9.0 ms | 4.9 ms |
| Fight, 2 fighters | Medium | 144 | 18.8 ms | 4.9 ms |
| Fight, 2 fighters | High | NOT TESTED at 1080p (129 fps at 1600×900, worst 15.5 ms) | | |
| Fight, 2 fighters | Ultra | NOT TESTED | | |

First load takes about 11 seconds. Long fights, many fighters and running on battery have not been measured.

**Correction to 0.7.0:** the older table below compared a whole frame before with GPU time only after, which made the gain look bigger. Like for like: Medium whole frame 122.7 → 54.6 ms; High 185.6 → 143.4 ms before ambient occlusion moved to Ultra.

## Known issues (0.8.0)

- Built-in fighters are human bodies in recoloured outfits, so several look alike.
- Fighter Studio has the new colours but still has its own page and painted backdrop.
- Capes and scarves don't move with the wind.
- Some boulders can stand in front of a fighter in the opening shot.
- The one-file version (`tools/standalone.cjs`) has not been rebuilt or tested since the new menus.

# 0.7.1 notes (history)

This private working copy uses the uploaded Green Valley v0.7.0-dev project. The previous version’s notes are retained below as history.

## Fighter imports

- Fighter Studio accepts a GLB, glTF with companion files, or FBX. It shows an animated preview, a saved portrait and a local display name. Saved assignments override the original model in the actual renderer and in clones. A failed import shows an error. The original outfit system still handles unassigned slots.
- The animation adapter detects common humanoid bone names and can use the old procedural combat pose channels to drive recognized bones. Otherwise, map embedded clips to actions. Unmapped actions on clip-only skeletons use the idle clip. Unusual proportions or joint orientations may need adjustment in a 3D editor.
- Model scale is visual. Collision, stats, voice lines, powers, co-op rules and replay simulation remain tied to the original slot. This version adds no private network server or cross-device file sharing.
- Individual imports are limited to 128 MB, 150 files and 1.5 million vertices. Duplicate filenames are rejected. Separate model and animation files, Draco compression, KTX2 textures and Blender source files should be converted to a single uncompressed GLB before import. Large saved collections can use significant memory at startup.
- The standalone build embeds the local game assets and fonts. Rebuild it using the steps in README.md. Build tooling and browser automation are optional.

## Verification

The quick simulation suite completed 378 one-on-one matches and 30 team or multiplayer matches with zero reported issues. Eight replay checks matched. Browser checks used Chromium with software WebGL. Two original test rigs were used to check local file selection, preview, save, reload, portraits, names, visibility in Green Valley and a combat hit. The FBX and separate glTF previews used Blender exports of Sprig. Missing buffers and a static tree were rejected. No claim is made about performance on a particular device, compatibility with untested third-party rigs or networked play.

# Previous build notes

Version **0.7.0-dev**, 2026-12-28. Private build for the owner and four friends. Nothing has been published or uploaded. The old Claude artifact still serves v0.6.0 and has not been updated.

This is a browser game. three.js r170 is vendored in `vendor/three`, and the game is plain ES modules with no build step.

Every claim below says how it was checked. **Tested** means it was run and the result was looked at. **Not tested** means the code exists but has not been run the way a player would.

## How to run (private)

- **On your own PC:** in this folder run `python -m http.server 8080`, then open http://localhost:8080.
- **On your home network (LAN):** run `python -m http.server 8080 --bind 0.0.0.0`. Friends on the same Wi-Fi open `http://<your PC's IPv4>:8080` (find the address with `ipconfig`). Windows may ask to allow Python through the firewall: allow it on *private* networks only.
  - This only serves the files.
  - Online play between PCs needs the private WebSocket server, which is **not built yet** (Phase 5, below).
- **Private remote server:** not set up yet (it comes with Phase 5).
- **Tests:** `npm run test:quick` takes about a minute; `npm test` runs the full suite and takes several minutes.
- **Performance readout:** press **F3** in game, or turn it on in Settings. It shows measured fps, the worst frame of the last second, CPU and GPU time per frame, resolution, draw calls and the GPU name. Use it on the HP Victus to get real numbers.

## Overhaul progress by phase

| Phase | State |
|---|---|
| 1 Audit | Done. v0.6.0 is backed up in `backups/multiverse-mayhem-v0.6.0-before-overhaul.zip`. |
| 2 Visual prototype | **Mostly done**; details below. Still open: the menu and HUD restyle (they still use neon colours), and a few effects not yet re-checked by eye. |
| 3 Character import system | Started. Characters load from `assets/characters/<id>/character.json` built on the shared skeleton. Importing your own GLB/FBX with its own skeleton, and Mixamo bone mapping, are **not built**. |
| 4 Advanced combat | Partly done. Jump, double jump, dash, sprint, aerial light (air kick), aerial heavy (slam) and hit-stop were added. The combos, grab, parry, specials, ultimates and transforms already in the sim are kept. |
| 5 Private multiplayer (WebSocket) | **Not started.** The old online code still uses the Claude artifact room, or `?localnet` for single-PC tests. Per the brief, multiplayer is not complete until several independent browser clients have joined one match and interacted. |
| 6 Modes | The existing ones (1v1, 2v2, FFA, 2v1, co-op boss, AI vs AI, tournament) still work: the tests below cover them. Survival and Training are not built. |
| 7 Maps | Green Valley only. Japanese Neighbourhood, Destroyed City, Ancient Temple and Desert Canyon are not built. The old Neon Rooftop is retired. |
| 8 Polish | Not started. Still to do: the remapping UI, menus and audio pass. |

## Phase 2: what was built, and how it was checked

**Green Valley** (`src/render/valley.js`). Tested in the browser; screenshots in `docs/screenshots/`.
- Daylight lighting: a warm sun with soft shadows that follow the action, a sky and ground hemisphere light, and fog.
- A sky with drifting clouds, a sun disc and a gradient. It is baked into a cube map; one face is refreshed every 4 frames.
- Terrain with meadow swells, a cliff arc to the north, far mountains, worn paths, and dirt, sand and rock colours by slope.
- About 20k–130k grass blades (depending on the preset) that sway in the wind and bend away from fighters.
- A river, a waterfall with mist, birds, pollen motes, and craters left by heavy impacts.
- Nature-kit trees, rocks, bushes, ferns and flowers, at measured sizes.
- Breakable cover: 4 rocks and 4 trees in the arena. They shake when hit; destroyed trees topple and destroyed rocks crumble.
- Not yet verified by eye: the waterfall area up close, and craters and cover breaking during a fight.

**Fighters**
- Rigged CC0 humanoid bodies (65-bone skeleton) with modular outfits, hair, toon shading, outlines and recolouring.
- Kenzo Flare and Kaida Volt have hand-made `character.json` files. The other 26 built-in fighters get automatic stand-in looks from the same kit (see Known issues).
- Tested: both render in game, Kenzo in a teal shirt and Kaida in blue with blonde buns.

**Animation** (`src/render/animator.js`)
- Mixer blending of the CC0 Universal Animation Library clips, chosen by fighter state.
- Attack clips are timed so the impact frame lands on the sim's hit frame.
- Locomotion blends idle, walk, jog and sprint by speed, and plays reversed when backpedalling.
- Procedural layers on top: guard pose, hip twist toward travel, lean, landing squash, procedural kicks, hit flinch, head look-at and breathing.
- Tested: the fists-up guard, intro poses (arms folded) and hit reactions were seen in screenshots.
- Not built yet: IK foot placement on slopes.

**Third-person camera** (`src/render/camera.js`)
- Behind and over the shoulder, locked on to the target, with mouse or right-stick look, wheel zoom, and collision with terrain and cover.
- Settings for sensitivity and field of view. Tab switches the lock-on target.
- Tested: screenshots 01 and 02.
- Not tested with a real mouse in pointer lock: input in testing was sent by script.

**Controls** (`src/input/input.js`)
- WASD move; mouse look; LMB light attack; RMB heavy attack; Space jump; Shift dash or sprint; Ctrl dodge.
- F block; R grab; Q, E, C and V specials; X ultimate; T transform; Tab target; middle mouse or Z lock-on; Esc pause.
- Xbox layout for pads.
- Bindings are saved in the browser, but the remapping screen is not built yet.
- Tested by script: moving and attacking made Kenzo walk in and land hits (damage numbers and the HUD updated).

**Effects**
- Hit-stop, dust puffs on jump, dash and landing, and craters.
- The neon leftovers were removed or toned down:
  - The holographic hex shield dome became a scorched, crackling ground patch.
  - The pink KO ring became a dust ring.
  - Flashes and sparks are about 40% smaller and now tone-mapped.
- Tested: the hex dome was seen in screenshot 05, which was taken before the change. The replacement has **not** been seen in game yet.

## Measured performance

Measured in the Claude app's built-in browser on **this test PC's Intel UHD integrated GPU (0xA7A8)**. This is not your RTX 3050, so these numbers say nothing directly about the Victus. Press F3 on it to measure.

**GPU time per frame at 1920×1080 render size**

How measured: WebGL timer query, median of 12 frames, the same third-person camera pose each time.

| Preset | Render size | GPU ms | Notes |
|---|---|---|---|
| Low | 1440×810 | 18.7 | 75% resolution, hard shadows, 20k grass |
| Medium | 1920×1080 | 31.3 | no post effects, hard shadows, 50k grass |
| High | 1920×1080 | 35–38 | soft shadows, 80k grass, more far trees |
| Ultra | 2400×1350 | 217 | AO, bloom, 4K shadows, 130k grass (meant for strong GPUs) |

**Before and after this session's optimisation** (whole frame with a GPU wait, 1080p, same iGPU)

| Preset | Before | After |
|---|---|---|
| Medium | 122.7 ms | 31.3 ms GPU |
| High | 185.6 ms | 35–38 ms GPU |

What changed:
- No post-processing composer unless AO or bloom is on.
- The sky is baked into a cube map.
- Ambient occlusion runs at half resolution, skips grass and far props, and moved to Ultra only.
- Only props near the arena cast shadows.
- Grass and props are split into chunks so off-screen ones are culled.
- The distant forest is thinned on lower presets.

**Real-time play, High, 1080p, on the same iGPU:** 18–21 fps, with CPU at about 20 ms per frame. The CPU cost (animation and draw submission) has not been profiled yet.

## Missing assets: the 20 characters you named

These characters are **not** in the game. I did not make or download models of copyrighted characters, and I did not rename stand-ins to pass them off as those characters.

The character system loads whatever you supply for your private copy. For each character, put these in `assets/characters/<id>/`:

| File | Needed | What it is |
|---|---|---|
| `model.glb` (or `.gltf`) | yes | Rigged model. Best: a humanoid on the Quaternius/UE-style skeleton used here (`pelvis, spine_01..03, neck_01, head, clavicle_l/r, upperarm_l/r, lowerarm_l/r, hand_l/r, thigh_l/r, calf_l/r, foot_l/r, ball_l/r`). A Mixamo skeleton will need the bone-mapping step from Phase 3, which is not built yet. FBX also has to wait for that step. |
| `textures/` | if not embedded | Base colour textures (normal and emissive optional) |
| `animations/` | optional | Signature move clips (GLB). Without them, the shared library is used. |
| `portrait.webp` | yes | 512×512 select-screen portrait |
| `character.json` | yes | Name, scale, which model and parts, colours, and which fighter data it uses |
| `abilities.json` | yes | 4 specials, ultimate, optional transform: mechanics, damage, cooldowns, names |
| `audio/` | optional | Voice lines and move sounds (ogg or mp3) |
| `effects/` | optional | Textures for that character's effects |

Then add the id to `assets/characters/index.json`.

Ids to use:
- doraemon, goku, thanos, spiderman, saitama, superman, naruto, hulk, ironman, gojo
- thor, batman, ben10, sukuna, deadpool, luffy, kratos, johnwick, shinchan, homelander

Check the licence of anything you use, and keep it private, as you said.

## Third-party assets and licences

All CC0 (public domain) from Quaternius. Each pack's licence text is next to it:
- Universal Base Characters: `assets/bodies/LICENSE-UBC.txt`
- Universal Animation Library: `assets/animations/LICENSE-UAL.txt`
- Modular outfits (hair and outfit textures come from the same pack): `assets/outfits/LICENSE-OUTFITS.txt`
- Stylized Nature MegaKit: `assets/nature/LICENSE-NATURE.txt`

Nothing was bought. The only other library is three.js (MIT, `vendor/three`).

## Tests run this session

- `npm run test:quick`, Node: all passed.
  - 1v1: 378 matches, 0 with issues, deterministic replay of a seed: yes, watchdog 0, no fighter with zero hits.
  - Team, FFA, 2v1 and co-op runs: 0 with issues, 0 friendly-fire hits.
  - Replay: 8 matches with scripted humans, 0 mismatches.
- `node --check` passes on every changed module.
- In-browser checks are in the Phase 2 section and `docs/screenshots/`:
  - `01-third-person-countdown.jpg`: gameplay camera behind Kenzo, in guard.
  - `02-intro-over-shoulder.jpg`
  - `03-intro-closeup-kaida.jpg`
  - `04-intro-high-wide-1080p.jpg`: taken after the performance changes.
  - `05-combat-old-shield-dome.jpg`: combat with a 4-hit combo. It shows the old hex dome, since replaced.

## Known issues

- **Menus and HUD are still neon-styled:** pink and cyan buttons, a glowing title, cyan ability boxes. The restyle is next.
- **The 26 other built-in fighters use automatic stand-ins:** human bodies in peasant or ranger outfits, coloured from their old palettes. Robots, monsters and animals therefore look human for now.
- No kick clips exist in the CC0 library, so kicks are procedural.
- Loading a match fetches about 48 MB, in about 7 s on localhost.
  - Leaves.png is loaded 4 times; caching it would fix that.
  - This will be slower over LAN.
- CPU time is about 20 ms per frame on the test PC, not yet profiled.
- `src/render/arena.js` and `src/render/rig.js` (the old neon arena and primitive rigs) are unused and can be deleted.
- Not tested:
  - The shield and gravity effects in the new style.
  - Real gamepads.
  - Real mouse pointer lock.
  - Browsers other than Chromium.
- The old online and Reel Studio code is still in the repository, but its menu entries were removed (Reel Studio) or left as they were (Play online). Phase 5 replaces the online code.

## Next steps

1. Restyle menus and HUD (no neon, no glass), with the 20-slot character select.
2. Check the new effects in a real fight; IK foot placement; profile the CPU.
3. Phase 3: GLB import with its own skeleton plus Mixamo bone mapping, the portrait and abilities files, and a sample with a made-up character.
4. Phase 5: private WebSocket server (Node) with rooms, codes, reconnect, spectators and bots, plus prediction and interpolation. Test it with several real browser clients.

## File map

- `src/sim/`: deterministic simulation (rules, fighters, combat, AI, abilities). Runs in Node and the browser.
- `src/render/`:
  - `valley.js`: the Green Valley
  - `character.js`, `toon.js`, `autospec.js`, `roster-models.js`: characters
  - `animator.js`: animation
  - `camera.js`: cameras
  - `vfx.js`: effects
  - `view.js`: the renderer
- `src/game/`: session, human controls, tournaments, saved data.
- `src/input/`: keyboard, mouse and gamepad.
- `src/ui/`: menus, HUD, results, replay, tournament and fighter editor.
- `src/net/`: old online code (to be replaced).
- `assets/`: CC0 models, animations and textures; `assets/characters/` holds the character definitions.
- `dev/char-lab.html`: character test page.
- `tests/`: Node tests.
- `docs/screenshots/`: in-game screenshots.
