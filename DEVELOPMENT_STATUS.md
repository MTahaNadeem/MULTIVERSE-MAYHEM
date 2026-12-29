# Multiverse Mayhem 1.5

- Completed the destructible environments milestone. All four arenas support ground marks. Three have breakable cover. Background props remain decorative.
- The host sends the latest 24 marks plus cover health and break times. Local rendering reconstructs fragments and falls from match time. Dust and sparks are cosmetic.
- tests/destruction.mjs covers melee damage, collision removal, impact limits and round reset. tests/terrain.cjs checks all four landscapes in the standalone browser build. tests/five-player.cjs checks missed destruction after reconnect on a local relay.
- Tests passed for 153 duels, 30 team matches, 12 replays and all 22 objects. Five separate laptops on external networks remain untested.
- Next planned milestone is v1.6, additional multiplayer modes.

# Multiverse Mayhem 1.4

- Updated title, main menu, fighter selection and arena controls. Added a selected fighter shortcut, motion previews for individual powers and a guard against duplicate seat confirmation.
- Fixed a v1.3 packaging issue. The model folders contained older move definitions that superseded the source roster. The packaged data now matches the source. The powers test checks parity and runs the sanitized definitions.
- Run tests/menu.cjs with Playwright and CHROME set to a Chromium executable. It opens the standalone HTML, checks all 18 power modes are present, previews one fighter's five skills, checks double confirmation and selects all four arenas.
- Next planned milestone is v1.5, destructible environments.

# Multiverse Mayhem 1.3

- Added 18 skeletal motion profiles and animated power effects, with a round-long power mode for every fighter. See README for individual changes and controls. The supplied rigs still share base clips. No alternate body meshes were added.
- Added tests/powers.mjs for 108 casts and hammer recall. tests/rigs.cjs uses Playwright with CHROME set to the browser executable and the project served on localhost port 8952. It checks finite pose matrices, distinct heavy poses and effect visibility.
- Passed 153 duels, 450 team matches and 18 deterministic replays. Visual clipping, competitive balance and five physical laptops still need playtesting.

# Multiverse Mayhem 1.2

- All players need v1.2. Guest tabs retry a dropped WebRTC link with a per-seat ticket. The host holds a disconnected seat for up to 30 seconds during play. Returning to the lobby releases offline seats.
- Added heartbeat checks, guest ping display and disconnect notices. The host rejects inputs from previous matches.
- The five-seat regression test uses two browser game instances and three protocol peers through a local relay. It forces a disconnect, checks recovery and input filtering, and checks offline seat cleanup.
- Still pending: five physical laptops across different networks, host migration and reconnect after a page reload.

# Multiverse Mayhem 1.1

Added three arenas, private room arena synchronization, environmental audio, surface footsteps and combat cues. Tested a five-seat room with two browser clients and three simulated peers on a local relay.

# Green Valley 1.0

- 18 selectable supplied models including Sasuke. Removed the old 28 fighters from the roster. The shared animation skeleton is still required. No source model was provided for Hulk, John Wick or Sukuna.
- Updated Doraemon's uploaded rig with a fitted face, pupils, smile, whiskers, collar, bell and pocket. The fighter strip includes a new model portrait. Hand, cloth and accessory clipping can still occur.
- Updated move tuning, signature projectiles, teleport doors, dual heat beams, input buffering, hit timing and selection screens. Forms still use auras and stat changes. The fighters share combat clips and some effects.
- Verified five browser sessions with local signaling and a loopback TURN server. Two full game instances and three protocol clients ran together. The test covered lobby, start, host snapshots, guest camera and keyboard control. Separate physical laptops and the production signaling service have not been tested.
- All 153 balanced matchups, 30 team simulations and eight replay checks passed. These checks cover simulation consistency and completion, not competitive balance.
