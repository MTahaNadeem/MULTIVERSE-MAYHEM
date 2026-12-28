# Multiverse Mayhem 1.1

Added three arenas, private room arena synchronization, environmental audio, surface footsteps and combat cues. Tested a five-seat room with two browser clients and three simulated peers on a local relay.

# Green Valley 1.0

- 18 selectable supplied models including Sasuke. Removed the old 28 fighters from the roster. The shared animation skeleton is still required. No source model was provided for Hulk, John Wick or Sukuna.
- Updated Doraemon's uploaded rig with a fitted face, pupils, smile, whiskers, collar, bell and pocket. The fighter strip includes a new model portrait. Hand, cloth and accessory clipping can still occur.
- Updated move tuning, signature projectiles, teleport doors, dual heat beams, input buffering, hit timing and selection screens. Forms still use auras and stat changes. The fighters share combat clips and some effects.
- Verified five browser sessions with local signaling and a loopback TURN server. Two full game instances and three protocol clients ran together. The test covered lobby, start, host snapshots, guest camera and keyboard control. Separate physical laptops and the production signaling service have not been tested.
- All 153 balanced matchups, 30 team simulations and eight replay checks passed. These checks cover simulation consistency and completion, not competitive balance.
