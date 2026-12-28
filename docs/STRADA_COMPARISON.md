# Strada compared with Multiverse Mayhem, and the roadmap

Reference: https://github.com/Leonxlnx/Strada (MIT licence, © 2026 Leonxlnx and contributors). I read its source and opened its live version (pause menu and garage). I took ideas and wrote my own code. No Strada code, models, textures or sounds are in this project, and nothing here has vehicles, roads or driving.

## Comparison

| # | Topic | What Strada does | Before (0.7.1) | Now (0.8.0) |
|---|---|---|---|---|
| 1 | Rendering | One three.js renderer and one scene serve loading, menus, garage and game | Menus hid the 3D view; matches rebuilt it | One valley and one renderer stay alive for the whole visit |
| 2 | Menus | Plain page text over the live scene, dark gradient on the left, subject on the right | Colour cards on panels | Same principle, own look: warm white, charcoal, muted gold, square corners |
| 3 | Animation | Mostly mechanical motion and eased cameras | Combat animation only | Combat animation kept; menu routines added (warm-ups, shadowboxing, stretching, stances) and entrances |
| 4 | Camera | A preset angle per menu page; drag to orbit | Hard cuts | Spring camera with a preset per screen; the same camera carries on into the fight |
| 5 | Environment | Dense roadside scenery with levels of detail | Green Valley, with black-looking grass and a stretched cliff texture | Grass lighting fixed, cliffs textured from the side, leaves, light shafts, three times of day |
| 6 | Sound | Layered generated ambience that never restarts | One music loop, restarted per screen | Continuous score, wind, grass, leaves, birds, positioned waterfall, footsteps by surface, six volume controls |
| 7 | Performance | Frame pacing, resolution that adapts to GPU time | Fixed presets | Presets plus Automatic resolution, frame limit, fighters reused between screens |
| 8 | Loading | Shaders and textures prepared behind a loading page | Hitches on first use | Valley, first fighter, shaders and first portraits prepared behind a progress line |
| 9 | Selection | A large car you can turn; one stored model per car | **Broken: it never drew a 3D fighter** | Large animated fighter, turn, zoom, move previews, costumes, real portraits, two-player face-off |
| 10 | Limits | One browser tab, one player | Same | See "Limits" |

## Techniques I adapted

- One world that never unloads, with menus as text on top of it.
- Camera presets per screen, with the picture shifted sideways to leave room for text.
- Drag with inertia, wheel zoom, and one highlight shared by mouse, keyboard and controller.
- Compiling shaders and uploading textures before they are needed.
- Adjusting resolution from measured GPU time instead of guessing.
- Smooth volume changes on separate channels, so sound never cuts.

## Not adapted

Road building, traffic, vehicle physics, speed displays and weather driving effects. They don't belong in a fighting game.

## Limits

- A browser can't draw faster than the screen refreshes, so "Unlimited" means the screen's rate.
- Sound can't start until the first key press or click. Browsers enforce this.
- The built-in fighters are human bodies in recoloured outfits. They won't look as distinctive as real character models until those are supplied.
- Capes and scarves have no cloth physics yet.
- Five players on different computers needs a small private server that isn't built yet.

## Roadmap

1. **Visual direction (this version).** Menu, selection, arena, fight transition. Waiting for approval.
2. **Your characters.** The first two model files, checked, repaired, animated and tested in a real match, then the rest one at a time.
3. **Combat.** Clearer hit reactions, foot placement on slopes, more finishing moves.
4. **Menus and arena polish.** Cloth movement, a closer look at the waterfall, more ambience.
5. **Private five-player server.** Rooms and codes, tested with five separate browsers.
6. **Final optimisation.** High and Ultra at 1080p in long fights, and slower computers.
