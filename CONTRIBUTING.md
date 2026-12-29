# Contributing to Multiverse Mayhem

Thanks for your interest in contributing to **Multiverse Mayhem**! Pull requests of all sizes—from small bug fixes and UI polish to new game modes, arenas, and fighter improvements—are welcome.

## Quick Start (Under 1 Minute)

The development build runs directly in the browser with zero build step required (Three.js and PeerJS are vendored under `vendor/`).

1. **Fork and clone** the repository:
   ```bash
   git clone https://github.com/<your-username>/MULTIVERSE-MAYHEM.git
   cd MULTIVERSE-MAYHEM
   ```
2. **Start a local static server** (choose any option):
   - **Cross-platform (Python 3):**
     ```bash
     python -m http.server 8080 --bind 127.0.0.1
     ```
     *(or `npm run serve`)*
   - **Windows shortcut:** Double-click `Play-local.cmd`.
3. Open `http://127.0.0.1:8080/` in desktop **Chrome** or **Edge** with hardware acceleration enabled.

## Project Structure

- `index.html` / `styles.css` — Entry point and global stylesheet for the modular source build
- `src/data/` — Fighter stats, movesets, abilities, arenas, costumes, and dialogue (`fighters.js`, `abilities.js`, `arenas.js`)
- `src/sim/` — Deterministic combat simulation, physics, hitboxes, match rules, and AI (`combat.js`, `fighter.js`, `ai.js`, `world.js`)
- `src/render/` — Three.js rendering, skeletal animation, VFX, camera, and destructible terrain
- `src/net/` — PeerJS / WebRTC peer-to-peer room lobbies, host snapshots, and reconnect recovery
- `src/ui/` — Menus, roster screen, HUD, Fighter Studio UI, and input remapping
- `src/audio/` — Procedural / world audio and combat sound cues
- `src/models/` — Custom GLB/FBX model importer, skeleton retargeting, and Fighter Studio
- `tests/` — Node.js simulation, determinism, powers, and destruction test suites
- `tools/standalone.cjs` — Single-file HTML bundler (embeds `src/`, `vendor/`, and `assets/`)

## Important Guidelines

### 1. Do Not Commit Re-bundled `Multiverse-Mayhem-1.5.html`
`Multiverse-Mayhem-1.5.html` (~73 MB) is a generated single-file release artifact produced by `tools/standalone.cjs`.
- **Make all changes in `src/`, `index.html`, `styles.css`, or `tests/`.**
- Please **do not** include regenerated `Multiverse-Mayhem-*.html` files in feature or bug-fix pull requests unless a maintainer specifically asks for a release bundle update. Keeping PRs focused on modular source files makes code review fast and clean.
- When modifying fighter definitions in `src/data/fighters.js`, ensure they stay consistent with `assets/characters/<fighter>/character.json` if move metadata overlaps.

### 2. Run the Simulation Tests Before Opening a PR
Requires **Node.js 18+** (no `npm install` needed for core simulation checks):

```bash
# Fast suite: 153 roster duels (quick), team sims, and 8 deterministic replay checks
npm run test:quick

# Targeted checks for fighter powers and arena destruction
node tests/powers.mjs
node tests/destruction.mjs
```

If you changed core simulation logic in `src/sim/` or `src/data/`, run the full suite:
```bash
npm test
```

## Ways to Contribute

Looking for something to work on? Check open issues labeled **`good first issue`** or **`help wanted`**, or propose an improvement in areas like:
- **Multiplayer modes (v1.6 roadmap):** King of the Hill, tournament brackets online, spectator refinements, or lobby UX
- **Combat & AI:** Move balance tuning, smarter AI spacing/reaction profiles in `src/sim/ai.js`, or new arena hazards
- **UI & Accessibility:** Controller/gamepad navigation polish, HUD readability, keybind presets, or audio sliders
- **Rendering & VFX:** Shader polish, performance optimizations on Low/Medium graphics presets, or reduced rig clipping

## Pull Request Workflow

1. Create a focused branch from `main` (for example, `feat/arena-hazards` or `fix/lobby-reconnect`).
2. Test your changes locally in the browser (`http://127.0.0.1:8080/`) and run `npm run test:quick`.
3. Open a Pull Request against `main` and fill out the PR template.

## License & Third-Party Assets

- **Source Code:** By submitting a pull request, you agree that your code contributions are licensed under the [MIT License](./LICENSE).
- **3D Models, Animations, Fonts & Vendored Libraries:** Third-party assets under `assets/` and `vendor/` retain their original licenses and attributions documented in [`ROSTER-CREDITS.md`](./ROSTER-CREDITS.md), `assets/**/LICENSE*.txt`, and `vendor/**/LICENSE*`.
- If a contribution introduces new 3D models, textures, fonts, or audio, they must use a permissive open license (such as **CC0** or **CC-BY-4.0**) and include full creator attribution and source URLs in `ROSTER-CREDITS.md`.
