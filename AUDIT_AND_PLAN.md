# Multiverse Mayhem: audit and development plan

Date: 28 December 2026. Status: **waiting for approval. No game code has been changed.**

Audited: the attached `Multiverse-Mayhem-v0.7.1-Source.zip` (called v0.7.1 below), the local project (v0.7.0-dev), and `Multiverse_Mayhem_Model_Sources.md`.

## 1. Result in short

- None of the 20 requested characters exists in either build. No model files for them were supplied.
- v0.7.1 is my 0.7.0-dev plus a working Fighter Studio. It is the right base to continue from.
- Fighter Studio handles its own two sample rigs and a standard glTF body. It broke a standard FBX body, and it uses the old, simpler animation system.
- Five people cannot play together yet. There is no private server and no format for five human players.

## 2. What exists

| Area | State | How I know |
|---|---|---|
| Fight simulation | Works | v0.7.1 tests run today: 378 duels, 30 team/free-for-all/co-op matches and 8 replays, 0 issues, 0 mismatches |
| Combat moves | Light, heavy, air attacks, grab, block, parry, dodge, perfect dodge, dash, 4 specials, ultimate, transformation | Code and tests |
| Fighters | 28 original stand-ins, 26 of them built from the same human parts | Code and files |
| Fighter Studio | Opens, previews, equips; sample match runs | Seen in the browser |
| glTF import | A 65-bone CC0 body loads at 1.82 m and fights | Seen in the browser |
| FBX import | **Broken** for the same CC0 body | Seen in the browser |
| Local storage | Stores models in the browser (IndexedDB) | Code only |
| Portraits | Made from the preview, 256 x 256 | Code only |
| Models in replays and victory screens | Should work, same drawing code | Code only |
| Green Valley | One real map with daylight, grass, trees, rocks, water, shadows | Seen in the browser |
| Local play | Keyboard, mouse, up to 4 gamepads | Code; no physical gamepad tested |
| Online play | Old version, tied to Claude's page service or tabs on one PC | Code |

Screenshots: `docs/audit/01-fighter-studio-v0.7.1.jpg`, `02-sample-match-opponent-blocked.jpg`, `03-same-body-gltf-ok-fbx-broken.jpg`.

## 3. Technical problems found

**Blocks the roster**

1. **FBX models can collapse.** The test body measured 0.29 m as FBX and 1.82 m as glTF, so it was enlarged 6.3 times and turned into a stretched sheet. The FBX also reported 195 bones instead of 65, so its skeleton is probably being counted once per mesh part. Cause not confirmed yet.
2. **Imported models use the old animation system.** They follow the early primitive figure, not the newer blended animation library.
3. **Only 14 joints are mapped.** Hips, neck, shoulders, fingers and toes are ignored. There is no manual bone mapping, so an unusual skeleton cannot be corrected.
4. **Only 9 animation slots,** with no blending. Jump, air attack, dash, dodge, grab, each special and the ultimate have no slot of their own.
5. **A model only changes the look of an existing fighter.** Moves, stats, voice lines and hitbox stay those of the original slot.

**Missing from your brief**

6. Custom hitboxes, facial expressions, transformation models and per-character ability sets.
7. Cel shading and outlines on imported models. They keep their original materials and do not match the rest of the game.
8. Separate animation files, Draco and KTX2 compressed models.
9. A full list of missing textures for FBX. It names only the first one.

**Gameplay**

10. The player's own body can hide the opponent in the follow camera (screenshot 2).
11. There are no kick clips in the CC0 animation library.
12. Menus and HUD still have neon styling.

**Multiplayer**

13. No private WebSocket server.
14. The largest format is four heroes against an AI boss. There is no five-player free-for-all and no human boss.
15. Only the character's id is sent online. A friend without the same model file would see the original stand-in.
16. No co-op missions.

**Tools and performance**

17. Blender is not installed on this PC.
18. **Correction:** I earlier reported High improving from 185 to about 37 ms and Medium from 123 to 31 ms. Those compared different measurements. The closest fair figures are Medium whole-frame 122.7 to 54.6 ms, and Medium GPU time 53 to about 31 ms, on Intel graphics. `DEVELOPMENT_STATUS.md` needs the same correction.
19. No RTX 3050 measurement exists. Live play on High on the Intel chip ran at 18 to 21 fps.

## 4. Character status and the files needed

Every row is currently **Pending: no file supplied**. "Rig" is what the listing claims; nothing has been downloaded or tested.

| # | Character | Source in your list | Rig | Size | Terms shown | Check first |
|---|---|---|---|---|---|---|
| 1 | Doraemon | [Sketchfab, Kirati Pruyunwong](https://sketchfab.com/3d-models/664230004-doraemon-model-1d82dcc8d7764b9fb75b2d602e10ca9b) | Listed | 17.9k tris | Free Standard | Short limbs at full bend |
| 2 | Goku | [Sketchfab, Oup77](https://sketchfab.com/3d-models/goku-model-rig-75b88c3bf6a446df87680b8e7d4ba8e0) or [lighter, nitwit.friends](https://sketchfab.com/3d-models/hatch-goku-c9fc780937a94599960d4da3c810becb) | Listed | 77.9k / 6.4k | CC Attribution | First has face shapes, second is lighter |
| 3 | Thanos | [Sketchfab, mwayadsamwal](https://sketchfab.com/3d-models/thanos-rigged-4a22d35a550f491f84e6852b7e343d5a) | Listed | 27.7k | CC Attribution | Shoulder and hand weights |
| 4 | Spider-Man | [Sketchfab, Arjun P Krishna](https://sketchfab.com/3d-models/rigged-spider-man-3d-model-free-download-a84d93e9a85d4a09ac4794532c84286c) | Listed | 18.3k | CC Attribution | Contents of the free archive |
| 5 | Saitama | [Sketchfab, MMKH](https://sketchfab.com/3d-models/saitama-one-punch-man-revised-5933d345ad9441d499c93eb655a9b214) | Check export | 59.7k | CC Attribution | Whether joints survive the export |
| 6 | Superman | [Sketchfab, nitwit.friends](https://sketchfab.com/3d-models/hatch-superman-e023b533044a4c37a8f899c9517c9804) | Listed | 5.9k | CC Attribution | Cape |
| 7 | Naruto | [Sketchfab, ronildo.facanha](https://sketchfab.com/3d-models/naruto-sasuke-low-poly-rig-texture-b650b60a7bbd4f11b05a435e65116168) | Listed | 12k for two | CC Attribution | File holds two characters; one must be separated |
| 8 | Hulk | [Sketchfab, 3dworldz](https://sketchfab.com/3d-models/cartoonic-hulk-textured-rigged-6d73626ae53246fab5b267ca11bf59cd) | Listed | 12.5k | CC Attribution | Elbows and shoulders |
| 9 | Iron Man | [Sketchfab, 3dworldz](https://sketchfab.com/3d-models/iron-man-infinity-textured-rigged-7434cf03a4b34b4ca232a141fadad976) | Listed | 28k | CC Attribution | Textures included |
| 10 | Satoru Gojo | [Sketchfab, consistent_models](https://sketchfab.com/3d-models/satoru-gojo-shinjuku-battle-version-jjk-afb43273284848f79637f1bf71b9b361) | Listed | 29.2k | CC Attribution | Credit requested |
| 11 | Thor | [Sketchfab, 3dworldz](https://sketchfab.com/3d-models/thortexturedrigged-7fc395b9b26c4d40bafa0d5221b26e9c) | Listed | 12.2k | CC Attribution | FBX and PNG listed |
| 12 | Batman | [Sketchfab, nitwit.friends](https://sketchfab.com/3d-models/batman-rigged-hatchxr-d5bc7d94f9484df2be5029b2650f479e) | Listed | 21.9k | CC Attribution | Cape |
| 13 | Ben 10 | [Sketchfab, DemonBunnyBoi](https://sketchfab.com/3d-models/ben-10-model-rigged-f90b33c2a604413a9768d798dde2cef9) | Listed | 23.2k | CC Attribution | Alien forms: [Way Big](https://sketchfab.com/3d-models/waybig-ben-10-66d7fbfc5b684e358513aeac52b4a064), [Ultimate Echo Echo](https://sketchfab.com/3d-models/ultimate-echo-echo-ben-10-0941c5ba735f4589bde9eca9b7f67b07) |
| 14 | Sukuna | [Gumroad, Poojan Pandya](https://hipoojan.gumroad.com/l/sukuna) | Listed | 100k vertices | $0+, check terms | Read the terms at checkout; needs reducing |
| 15 | Deadpool | [Sketchfab, sapxBlend](https://sketchfab.com/3d-models/deadpool-rigged-fa3d85fb402549119ea1fa7a72479056) or [lighter X-Force version](https://sketchfab.com/3d-models/deadpool-x-forcetexturedrigged-37eff87a345049b78a09a8f898d85ed9) | Listed | 55.7k / 12.3k | CC Attribution | Lighter version lists FBX and PNG |
| 16 | Luffy | [Sketchfab, SteamySenpai](https://sketchfab.com/3d-models/monkey-d-luffy-3e4a93a4043e4f9ca38295cfd0407c36) | Listed | 312.1k | CC Attribution | Too heavy as is; must be reduced |
| 17 | Kratos | [CGTrader, trisasono44](https://www.cgtrader.com/free-3d-models/animal/other/kratos-3d-model-30d05c79-7021-42d6-85a5-a215e16e306e) | Listed | 337 MB | Royalty Free (**No AI**) | **Do not give me this file** unless the terms allow it. A different source is safer |
| 18 | John Wick | [Meshy community page](https://www.meshy.ai/tags/johnwick) | Unconfirmed | Varies | Check the item | Need one specific full-body file with a skeleton |
| 19 | Shinchan | [Fab, JuanG3D](https://www.fab.com/listings/454ad762-88bc-4d11-aef6-e626b6c28691) or [Sketchfab, Naashit_Ahmad](https://sketchfab.com/3d-models/shin-chan-4017fc4184ef4c2782a0231113258a17) | Unconfirmed | Unknown / 31k | Free, check / CC Attribution | Probably needs rigging |
| 20 | Homelander | [Sketchfab, Alex Zacares](https://sketchfab.com/3d-models/homelander-the-boys-94c6b61ca3bc46ee8e491a0a60c8cde0) | Listed | 68.2k | CC Attribution | Maya rig may not survive the export |

**How to supply a file.** Pick GLB if it is offered, otherwise FBX with all its textures. Keep the whole archive and any licence file. Put each one in its own folder under `assets/original-downloads/<character>/`.

## 5. What I will and will not do for these characters

- **I will** build the importer, and inspect, repair, reduce, retarget, integrate and test files you supply under terms that allow it.
- **I will not** do the automated downloading in your section 9, or model or animate these characters myself. They belong to other companies, and an uploader's free licence does not settle that. This replaces the "open links and download" step: you download, I do everything after it.
- **Abilities and ultimates** for supplied characters will be original moves built from the game's own mechanics, not recreations of scenes from the shows, films or games.
- A character with no usable file stays **Pending** and cannot be selected. Nothing will stand in for it.

## 6. Importer design (phase 3)

1. **Fix FBX first**: unify duplicate skeletons, handle unit scale, measure height from the posed skeleton as well as the mesh.
2. **Full bone mapping**: hips, spine, chest, neck, head, shoulders, arms, hands, fingers, legs, feet, toes. Automatic for Mixamo, Unreal, VRM/Unity and Rigify names, with a manual screen for the rest.
3. **Retargeting**: a hidden standard skeleton plays the shared animations, and each model copies the motion relative to its own rest pose. This handles T-pose, A-pose and different proportions.
4. **The model's own clips** use the same path, with blending and attacks timed to the hit frame. Separate animation files are accepted.
5. **One character package each**: model, scale, height, hitbox, materials, portrait, clip map, abilities, transformation models, expressions.
6. **Game look**: optional cel shading and outline per model, with the original textures kept.
7. **Import report**: format, size, meshes, bones, clips, textures, triangles, pose, scale, and what passed, failed or was not tested.
8. **Pending slots** for all 20 names, plus `CHARACTER_ASSET_STATUS.md` with the columns you listed.

## 7. Phases

| Phase | Work | Done when |
|---|---|---|
| 1-2 | Audit and report | This document |
| 3 | Back up, move the project to v0.7.1, correct the status file, build the importer above | The CC0 body behaves the same as FBX and glTF; all existing tests pass |
| 4 | Two supplied characters | Both fight in a real match with their own skeleton, textures, hitbox and moves |
| 5 | Browser screenshots | Select, fight, transformation, replay and victory shown for both |
| 6 | Remaining supplied characters, one at a time | Each has a row in the status file with real results |
| 7 | Combat and camera | Opponent never fully hidden; kicks, air combat, throws and counters animated |
| 8 | Environment and graphics | Water, wind, destruction, craters; neon removed from menus |
| 9 | Private five-player server | Five separate browser clients join one match by code and fight |
| 10 | Optimise and test | Measured frame times per preset, plus your F3 readings from the RTX 3050 |

Every phase ends with tests, screenshots, an updated `DEVELOPMENT_STATUS.md` and an editable ZIP. Nothing is published or pushed.

**Multiplayer design (phase 9).** A small Node server on your PC runs the match and gives out room codes. New formats: five-player free-for-all, and four against one with a human or AI boss. Empty slots get AI. Each player keeps the same character pack locally and the server checks that they match. LAN works directly; playing over the internet needs a private tunnel or VPN that you choose.

## 8. Main risks

- Listings may not contain what they claim. A missing skeleton is the most likely failure.
- Luffy, Sukuna and possibly Goku, Homelander and Saitama need reducing before five can fight at 60 fps.
- Reducing or rigging needs Blender, a free install that needs your permission. Automatic rigging may give poor results on Shinchan's proportions.
- 60 fps on the RTX 3050 is a target. It has not been measured.

## 9. Needed from you

1. Approval to start phase 3.
2. Two model files for phase 4. Suggested: **Thor** (FBX and PNG listed) and **Hulk**. Both are light, listed as rigged and textured, and have different builds.
3. Permission to install Blender, only when the first file needs it.
