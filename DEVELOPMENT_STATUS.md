# Multiverse Mayhem 3.2.1 | Private room recovery

Use **Multiverse-Mayhem-3.2.1.html** on all five laptops. Export your old career before switching files. [How recovery works](README.md#connection-recovery-in-321)

During the stalled relay test, Chromium reported a disconnected ICE route while the data channel still appeared open. The game now allows 1.2 seconds for a transient disconnection to clear, then replaces a stalled channel using the guest's seat ticket. Failed routes trigger immediate retirement. The 30-second seat reservation still applies.

## Verification for 3.2.1

- One host and four local WebRTC guests sent 2,700 updates through a forced TURN relay. Each guest reconnected twice, kept the same seat and reached the final input and snapshot. The longest observed gap was 2,716 ms. The underlying route drops still occurred. Moves and speech during a gap can be missed.
- The shorter test delivered all 756 updates and all 126 cues to every guest. The packaged sound test decoded 119 fighter clips. Simulated microphones passed ten voice connections, push-to-talk, mute, rejoin and cleanup checks.
- Tests cover short interruptions, failed connections, retry cancellation and the original traffic and dialogue checks. The sustained test is in tests/sustained321.cjs. Five physical laptops on separate networks remain untested.
- Sasuke remains caption-only. His recording is pending.

## 3.2 | Battle dialogue

[Dialogue controls](README.md#battle-dialogue-in-32)

- All 18 fighters have seven scripted English lines. Seventeen fighters have bundled synthetic recordings. Sasuke's seven lines are caption-only pending a recording.
- Each match preloads the selected cast. The host sends the fighter slot, line category and timing in repeated snapshots. Guests use the same local clips and captions even when the original event was missed. Old cues are skipped after 650 ms. This synchronizes decisions and match time. Audible playback can differ with latency and device settings.
- Voice chat is independent. The Voices slider controls game dialogue and the announcer.

## Verification for 3.2

- The roster test covered all 126 captions, 119 distinct audio files and 100 seeded openings. Chromium decoded all 119 recordings and measured output on the voice channel. Mute, duplicate, stale cue and menu cleanup checks passed.
- Fourteen regression suites passed. Twelve simulated replays had zero mismatches.
- In a local five-client Chromium room, all four guests matched the host's ultimate cue. The ranked 2v3 fight, ten combat techniques, shared replay controls and reconnection checks passed. Several connections dropped and recovered during the run. Two intros were trimmed afterwards and the packaged audio test passed again.
- The first accelerated relay test replaced each line after only two snapshots. Coalescing under load left 122 to 125 unique cues per guest. In play a scripted line lasts 2.35 match seconds, about 70 snapshots at normal speed.
- A separate 1,260-update local relay run stopped at update 1,107 on all guests. The cause remains open. In the shorter 756-update test, all four guests received every update and reconstructed all 126 captions. That run used six frames per cue and verified the five-player report export.
- The five-laptop internet playtest remains pending. Compare audible timing with the opening exchange and an ultimate on each laptop, then test with microphones enabled.

## 3.1 | Dynamic weather and daylight

[Weather controls and seven screenshots](README.md#weather-and-daylight-in-31)

- Every arena has a weather effect and five lighting phases. A day lasts 80 match seconds. Dynamic weather repeats every 28 match seconds with a seed-dependent offset.
- The host chooses the starting light and Dynamic, Clear, Storm or Fixed weather. The local arena picker also supports W. These options affect rendering only.
- Each snapshot carries one integer for the forecast. Clients reconstruct the light, fog, wind and particle motion from that number and the match clock. Quality controls change particle density locally.

## Verification for 3.1

- `node tests/climate31.mjs` checked 140 arena, light and weather combinations through the snapshot codec, including time rounding and rewinds.
- `node tests/weather31.cjs` rendered day, storm and night in all seven arenas. It checked effect selection, resolution scaling, time jumps, menu reset, reduced motion and shader errors.
- Thirteen regression suites passed. Twelve replay matches had zero mismatches.
- The local menu test selected moonlight and storm using the keyboard and mouse, then checked the first live frame. All 18 model selections and four viewport checks passed.
- Five local Chromium clients matched forecast state, sun color, fog color and particle type in Ember Caldera. The shared replay retained the forecast code while seeking. A reconnect on Frost Peak recovered both the host clock and forecast. A separate relay test delivered all retained updates and exported five report rows.
- The separate five-laptop internet test remains pending. Compare the same replay time on each machine and export the built-in performance reports.

## 3.0 | Cinematic interface

[Screenshots and controls](README.md#interface-in-30)

- The main menu follows the active choice with an eased camera move. Pointer movement shifts the view slightly. Reduced motion turns off automatic camera drift and menu transitions.
- The roster shows fighter portraits, segmented stats, ability previews, transformations and a two-column move panel. Press **H** to inspect the model, drag to rotate and scroll to zoom. Press **Esc** to restore the panels.
- The slate, ivory and orange styling carries through the title, arena picker, private rooms, settings, career, pause, replay and result screens. Health bars have quarter marks and the clock has a dark backing.

## Verification for 3.0

- The standalone Chromium test checked menu keys, reduced motion, inspection, all 18 model selections, rapid switching, combo and ability previews, transformation, versus confirmation and all seven map choices. It checked selection panel placement at 800 × 500, 1100 × 650, 1366 × 768 and 1920 × 1080.
- Thirteen regression suites passed across combat, connections, camera cues, game modes, rankings, arenas, saves and rendering budgets. Twelve replay matches had zero mismatches.
- Five local Chromium clients joined private rooms with simulated microphones. The host and guests matched on ten techniques, shared replay controls, reconnect recovery and combat state. A separate relay check delivered every retained packet and exported five report rows.
- The career browser test covered two local wins, equipped items, restart recovery, save export and import, ranked data and all six tabs.
- Physical laptop FPS, gamepad feel, microphones and connections across separate internet networks remain for the five-laptop test.

## 2.9 | Graphics and combat effects

See [graphics and comparison screenshots](README.md#graphics-in-29).

- All seven arenas blend their own lighting and atmospheric haze with the existing time of day. Floor patterns are baked into the existing textures when the arena loads.
- Hits and techniques share one batch of up to 12 simultaneous streak effects. Shorter flashes and capped light intensity help keep fighters visible. Replays clear these effects when seeking.
- Laptop and Low use directional contact shadows and lighter waterfall mist. Five-fighter matches reduce decorative particle counts locally. Combat decisions and network snapshots stay with the existing host simulation.

## Verification for 2.9

| Green Valley on Low, five fighters | 2.8 | 2.9 |
|---|---:|---:|
| Submitted triangles | 543,431 | 517,465 |
| Draw calls | 233 | 230 |
| Textures | 104 | 104 |

The same seeded fight ran in Chromium with SwiftShader at 600 × 375 internal resolution. These are final-frame counts from `node tests/performance.cjs`. All 18 rigs passed the pose checks. A short software render cannot predict laptop FPS.

- `node tests/terrain.cjs` checked all seven arena grades, destruction and resets. It also checked the impact pool limit, pause, expiry, replay cleanup and five-player effect budget.
- All 153 packaged fighter pairings and 30 multi-fighter matches finished in the balanced simulation with no reported issues. Twelve replay matches had zero mismatches. Combat, arenas, modes, cinematics, career, ranked play, connections, frame budgeting and visibility tests passed.
- Five local Chromium clients ran a controlled 2v3 room with simulated microphones. All ten techniques reached the guests. The team impact appeared in each guest’s effect buffer. Replay controls, unchanged saves, reconnects, terrain recovery and combat state checks passed. The separate voice test covered all ten calls, push-to-talk and individual mute.
- The local relay test sent 300 snapshot updates per guest. Each connection delivered all 296 or 297 packets retained after coalescing. The exported v2.9 report contained five rows using simulated frame intervals.
- Five physical laptops, internet latency, real microphones and sustained hardware frame rates still need a private room playtest. Use F3 and save each room report.

## 2.8 | Advanced combat

Read the [move guide](README.md#advanced-combat-in-28) or open **Change keys → Advanced combat**.

- Attack with a diving follow-up, wall relaunch, aimed throw or stationary slam. Coordinate with a teammate to land a heavy follow-up.
- Defend with an energy-powered combo breaker, a timed perfect block, or a recovery roll or sweep. Desperate mode activates once each round when a surviving fighter drops below 15% health.
- Tap Punch to push the beam meter. Overlapping ultimate wind-ups can now trigger a cinematic clash. The host resolves combat and sends fighter state, clash progress and numbered technique events to guests.

## Verification for 2.8

- The combat suite exercised all ten mechanics, aerial follow-ups across 18 fighters, resource limits, missed and guarded attacks, team timing, cooldowns, ultimate range and beam exceptions.
- Five local Chromium clients played a controlled 2v3 test with simulated microphones. The test set up each technique on the host, then compared the four guest snapshots and checked that each guest received each technique event once. It compared fighter states, health, energy, desperate status, beam meter count and cinematic labels.
- Twelve seeded matches replayed with zero mismatches. The mode suite completed 22 bouts. The shared highlight test checked camera controls, seeking and unchanged saves.
- Real latency, balance and voice quality on five separate laptops still need the [internet playtest](README.md#five-laptop-internet-playtest). Try a timed parry and a beam struggle with each player hosting in turn.

# Multiverse Mayhem 2.7 | Shared replays and cinematic highlights

Use **Multiverse-Mayhem-2.7.html** on all five laptops. Export your career from the old file and import it in the new one. [Replay controls and shortcuts](README.md#replay-and-highlights-in-27)

- Choose **Watch highlights** from results or **Watch together** in the host lobby. The lobby retains every bout of the latest completed series in memory. Leaving the room or finishing a new series replaces that list.
- The host reconstructs the bout from the recorded seed and inputs. Each guest receives the current scene, camera selection, playback position, pause state, speed and HUD visibility. Guests watch without fighter input. Returning to the lobby keeps the room open.
- Gold timeline markers jump to highlights. The reel plays up to eight moments in order with slow motion around the peak. Use comma and period to pause and step by one frame.
- Replays do not write match history or award progression. **Replay verified** compares the winner, round scores, duration and damage after continuous playback or a seek to the final frame.

## Verification for 2.7

- Twelve scripted matches replayed with identical outcomes. Highlight scoring, clip ordering and timing bounds passed. The combat, arena, ranked, career, connection and cinema regression suites passed.
- The [standalone browser test](docs/replay-2.7.jpg) replayed a seeded duel, reached its verified final frame, restarted, completed four highlights and left career data unchanged.
- Five local Chromium clients shared a replay after a ranked 2v3 bout. Guests followed highlight selection, rewind, frame steps, speed, camera selection and HUD visibility, then returned to the lobby with unchanged saves. The run also checked Last Man Standing, a four-bout tournament and connection recovery. Room tests used accelerated endings and simulated microphones.
- Pending on separate hardware. During the [five-laptop test](README.md#five-laptop-internet-playtest), pause and seek a room replay, switch cameras, then compare the room state and career totals after returning to the lobby.

# Multiverse Mayhem 2.6 | Private ranked matches

Export your career before changing files. Open **Multiverse-Mayhem-2.6.html** on every laptop, then import the save. Previous ratings, mastery and progression carry over. The separate ranked record starts from zero because old results did not distinguish opted-in ranked matches.

## Playing with friends

Select **Private multiplayer → Create room**. Pick a competitive format and switch **Match stakes** from **Casual** to **Ranked**. Guests see the stakes before play. Ranked locks Balanced mode and requires one human per laptop in every slot. [Formats and scoring](README.md#private-ranked-matches-in-26)

- Ratings depend on the starting strength of the opposing side. The host calculates one result per series. Tag teammates who stay on the bench get the team outcome with zero combat stats.
- **Career → Ranked** shows division progress, peak, wins, losses, win rate, streaks, KOs, damage, best combo, recent form and individual fighter records. The room leaderboard uses saved ratings, ranked wins and XP.
- Casual play awards XP and mastery without changing rating or ranked streaks. Saves stay on each laptop. The host and local profiles are trusted, so this is suitable for a private friend group.

## Verification for 2.6

- The ranked suite checks all nine eligible formats, eligibility restrictions, stronger and weaker opponents, the rating floor, old profiles, duplicate results and save round trips.
- The five-client test uses local WebRTC, simulated microphones and accelerated match endings. It compares host results against each player's saved history, rating changes and ranked totals.
- Real internet connections and five separate laptops remain on the [playtest checklist](README.md#five-laptop-internet-playtest).

# Multiverse Mayhem 2.5 | Interactive arenas

All five laptops need **Multiverse-Mayhem-2.5.html**. Export your career in the old file, then import it in this one. Private rooms use a new version prefix to keep older clients out of matches with unfamiliar terrain.

| Arena | Mechanic | Test with friends |
|---|---|---|
| [Ember Caldera](docs/volcano25.jpg) | A rotating vent launches grounded fighters every five seconds. | Leave one fighter inside and jump with another just before the white arc closes. Compare the launch on both screens. |
| [Tide Shrine](docs/shrine25.jpg) | Surges throw fighters outward, clear burning and apply wet for four seconds. | Take a surge while burning. Check the displacement and status on every laptop. |
| [Sun Court](docs/court25.jpg) | The first uncontested 1.25-second hold claims 30 energy and 25 stamina. | Interrupt the hold with an opponent. Step away and verify one reward before the seal moves. |

The host resolves interactions during fighting time and includes the current site, phase, owner and progress in snapshots. Warning and burst events use the existing numbered event stream. Each round resets the clock and cover. The [arena guide](README.md#interactive-arenas-in-25) lists controls and timings.

## Verification for 2.5

- Chromium loaded all seven maps from the standalone file. Breakable cover, rubble and crater resets passed. The sound test exercised warning and burst cues, 26 sampled clips, muting and announcer playback.
- Five local Chromium clients agreed on the active vent in Team Battle, the surge and wet status in King of the Hill, and the claimed seal and energy in Last Man Standing. These targeted checks advance the simulation to the trigger.
- A separate local relay test delivered 300 updates to each of four guests and verified the five-player report export. The report uses simulated frame samples.
- Twelve scripted matches replayed identically. Tests passed for arena rules, destruction, combat, powers, modes, cinematics, progression, connection recovery, scenery visibility and performance budgets.
- Pending the [five-laptop internet playtest](README.md#five-laptop-internet-playtest). Repeat the checks above on separate connections with real microphones, then export the report.

# Multiverse Mayhem 2.4 | Combat and animation

All players need **Multiverse-Mayhem-2.4.html**. Export your career before switching files. See the [combat inputs](README.md#combat-in-24) and [five-laptop checklist](README.md#five-laptop-internet-playtest).

[Character selection and Combo preview button](docs/selection-2.4.jpg)

- All 18 fighters have a named third strike with individual hip, shoulder, guard and torso motion layered over the shared animation clips. Choose **Combo** or press **8** on the character selection screen.
- Chain two punches into a kick, heavy or sweep. Punch, Heavy, Punch launches into an air kick. After two clean hits, the third hit on that same opponent gets 12% extra damage and 18% extra knockback. Early dodges after a clean jab or cross cost 30 stamina.
- Kicks reach extension at contact. Guard recoil, parry deflection, directional hit reactions, dodge timing and finish poses use the host's combat state. The mixer restores its unmodified pose before each update so repeated frames do not accumulate procedural rotations.
- Host snapshots carry the finishing pose, dodge cancel and reaction data. The existing numbered hit event triggers the named impact effect. Guests do not calculate additional damage.

## Verification for 2.4

The combat test covers 72 routes across 18 fighters, dodge cancels, stamina, misses, parries, blocks and target switching. The packaged rig test checks finite bone transforms through attack, guard, launch and dodge poses and checks held guards for drift. All 108 power casts, 153 roster pairings, 30 team matches and 12 replay checks passed.

The packaged five-client run with voice enabled passed all 11 private formats and six cinematic checks. After in-fight reconnection, four guests matched the host on a three-hit kick finish, including pose time, recoil direction, hit count and health. Replaying the event in the next packet did not duplicate the finish. The original test tried to attack during countdown. It now waits for the fight phase. Character selection starts a fresh standing pose when reusing the menu fighter.

Use `node tests/combat24.mjs` for the combat rules. Use `FULL=1 MODES=1 node tests/five-player.cjs` with the browser test dependencies described below. This test manually advances the simulation on five local clients. It cannot establish real internet latency or laptop frame rates.

# Multiverse Mayhem 2.3 | Private voice chat

All five players need **Multiverse-Mayhem-2.3.html**. Export your career before switching files. See [voice controls](README.md#private-room-voice-chat) and the [five-laptop checklist](README.md#five-laptop-internet-playtest).

Voice is optional. Each player joins separately. Hold V or the on-screen button to speak, or choose open mic. Local mute preferences survive voice reconnects within the room. Joining a new room starts with voice off. Leaving stops microphone capture.

## Verification for 2.3

Five Chromium clients using simulated microphones connected all ten pairs over a local TURN relay. The test measured incoming audio energy while the host spoke and checked silence after key release. It also covered permission denial, individual mute isolation, open mic, self mute, window blur, pointer hold, rejoining voice, reconnecting the game channel, a guest talking to another guest with the host out of voice and microphone shutdown on exit.

Five packaged clients joined voice and completed all 11 private formats in one local rerun. All six cinematic cues, lobby and fight recovery, terrain sync and stale control checks passed. The traffic test delivered 1,200 updates, rejected a sixth player and exported the five-row report. All 26 audio clips decoded.

Two earlier runs timed out. One missed a brief offline state. The other lost two guest links during the transition to Custom Match. The harness now checks the authenticated reconnect count and restored voice links, and repeats state during transitions while the normal frame loop is paused. The cause of the earlier link drops remains unconfirmed. Retest extended matches over the internet.

For the isolated voice test, serve the repository on localhost port 8951 and run `CHROME=/path/to/chromium node tests/voice.cjs` with Playwright, peer and node-turn installed. Use `FULL=1 MODES=1` for the packaged five-player suite. Local relay results cannot establish voice quality or reachability across five home networks.

# Multiverse Mayhem 2.2 | Green Valley performance

All five players need **Multiverse-Mayhem-2.2.html**. Back up your career before switching files. Read the [five-laptop test instructions](README.md#five-laptop-internet-playtest).

Low and Laptop now skip individual static props outside the camera view, simplify grass blades and reduce distant terrain detail. Automatic uses these presets. The shadowed presets retain their full scenery. Collision, destructible cover and player state are unchanged.

## Verification for 2.2

The five-fighter Green Valley benchmark on Low used the same 800 × 500 viewport and 600 × 375 drawing buffer for both builds. The final measured frame drew 543,431 triangles in 233 calls, down from 848,881 in 253 on v2.1. The median of the last five synchronous SwiftShader readbacks was 1,583 ms versus 1,831 ms. This is a small software-rendered sample with variable load. Laptop FPS and internet latency still need testing.

All 18 rigs loaded. Run `node tests/prop-visibility.mjs` for camera turns, empty views and full scenery restoration. The local five-endpoint relay test delivered 300 updates per guest, checked room capacity and exported five rows with simulated frame intervals. Connection, career, frame budget, combat, destruction and mode checks also passed.

## Audio and reporting introduced in 2.1

- The single HTML file includes 12 spoken calls, four impact samples, eight environmental clips and separate menu and battle music. These are original AI-generated clips edited for this game. The constant wind and leaf noise loops are gone. The announcer lowers the music briefly. Fighter text can use local English browser voices where installed.
- Automatic starts on Low or Laptop and caps the initial 3D buffer at approximately 0.92 megapixels. The HUD remains separate. Less grass geometry, fewer distant props and a distance threshold for skinned outlines reduce drawing work on those presets. Manual High and Ultra remain available.
- The host publishes game state before rendering. Online simulation can catch up after a frame of up to 100 ms. Longer stalls can still cause slowdowns.
- In private fights, the host collects frame and ping samples for the current room. Open **Five-player performance report** in the host lobby before leaving. Only the host exports the JSON. Use a new room for a new test.

## Verification for 2.1

Five local browser clients completed the mode checks, six cinematic cues, lobby and fight reconnection, terrain recovery and stale input rejection. The suite manually advances gameplay. All 18 packaged rigs loaded.

The five-fighter Low benchmark at 800 × 500 drew 848,881 triangles in 253 calls, down from 1,071,076 in 267 on v2.0. The software renderer’s median of five warm readbacks was 6,319 ms compared with 3,841 ms on an earlier workspace run. These variable runs do not establish faster laptop frame rates.

[Example report with simulated frame intervals](docs/report-2.1.jpg)

Chromium decoded 26 embedded clips. The sound test measured nonzero announcer output and verified event mapping, mute, four arena cues and battle music selection. Live operating-system speech quality varies by device.

The local relay test delivered 300 state updates to each guest, received final controls from all four and rejected a sixth participant. It exercised the actual report panel and JSON download with synthetic frame intervals and measured local ping. This verifies the report calculations, not internet or hardware performance.

Run `CHROME=/path/to/chromium node tests/sound.cjs` and the network and performance scripts below. Use the same build on all devices.

## Roadmap

| Version | Milestone | Status |
|---|---|---|
| 0.6 | Basic fighting engine | Complete |
| 0.7 | Green Valley | Complete |
| 0.9 | Character integration | Complete |
| 1.0 | Roster and private rooms | Complete |
| 1.1 | Arenas and sound | Complete |
| 1.2 | Connection recovery | Locally tested |
| 1.3 | Fighting styles and powers | Shared base clips |
| 1.4 | Menu and roster redesign | Complete |
| 1.5 | Destructible environments | Complete |
| 1.6 | Private multiplayer modes | Five local clients tested |
| 1.7 | Cinematic combat and finishers | Five local clients tested |
| 1.8 | Progression and customization | Five local clients and save recovery tested |
| 1.9 | Performance optimization | Five local clients tested, laptop testing pending |
| 2.0 | Polished private release | Five local clients passed with reconnects |
| 2.1 | Audio, rendering and report export | Five local clients and report export passed |
| 2.2 | Green Valley rendering | Local benchmark and five-endpoint report passed |
| 2.3 | Private voice, push-to-talk and per-listener mute | Five local clients tested with simulated microphones |
| 2.4 | Combat chains, dodge cancels and animation polish for 18 fighters | 18 rigs and five local clients passed |
| 2.5 | Ember Caldera, Tide Shrine and Sun Court | Seven arenas tested, three interactions synced with five local clients |
| 2.6 | Ranked private matches and fighter statistics | Nine formats scored, five local clients tested |
| 2.7 | Replay controls and cinematic highlights | Solo replay and five local clients passed |
| 2.8 | Ten advanced combat mechanics | Simulation and five local clients tested |
| 2.9 | Lighting, graphics and visual effects | Seven arenas, 18 rigs and five local clients tested |
| 3.0 | Cinematic menu, selection, inspection and shared interface | 18 selections, four layouts and five local clients tested |
| 3.1 | Dynamic weather and day/night cycles | 140 forecast combinations and five local clients tested |
| 3.2 | Shared battle dialogue and English fighter voices | 18 scripts, 17 voice packs, Sasuke audio pending |
| 3.2.1 | Recover stalled WebRTC connections and retain seats | Passed five local endpoints, interruptions still possible |
| Next | Sasuke recording and real-world recovery timing | Open |
| Next | Five-laptop internet playtest, real microphones and high-ping combat timing | Physical test pending |
| 3.3 | Adaptive AI | Proposed |
| 3.4 | Cooperative missions and bosses | Proposed |
| 3.5 | Arena transitions and large-scale destruction | Proposed |
| 3.6 | More cosmetics and customization | Proposed |
| 3.7 | Private friends and persistent profiles | Proposed |
| 3.8 | Spectating and tournament broadcasts | Proposed |
| 3.9 | Network optimization and lag compensation | Proposed |
| 4.0 | Release polish and validation | Proposed |

# Multiverse Mayhem 2.0 | Private room release

Use the same **Multiverse-Mayhem-2.0.html** on all five laptops. Export the previous career first, then import it in the new file. See the [room checklist](README.md#private-room-checklist).

- Private rooms retry a stalled initial handshake up to three times within 30 seconds. Back cancels a pending join. Reconnection after joining has its own 30-second deadline. Dropped lobby connections keep their assignments, and the host can release offline seats.
- The entry screen groups invite codes as you type. The lobby shows round-trip time and flags high latency.
- Career writes use an immediate local copy plus an IndexedDB checkpoint with strict durability. The saved checkmark follows transaction completion. Startup compares revisions and restores missing or damaged data. If storage fails, export before closing.
- Browser storage remains local. Closing before confirmation, deleting site data and losing the browser profile can still lose progress. The host must stay connected.

[Private room screenshot](docs/room-2.0.jpg)

## Verification for 2.0

The final packaged room run passed with five browser clients. The first guest recovered from a forced initial stall. A lobby disconnect preserved the slot. All tested series completed, including the switch from Cup to Frost Peak. All guests received match 23. Keyboard input, six cinematic cues, reward protection, missed terrain changes, stale input rejection and offline seat release passed.

Earlier runs stalled between matches. Logging revealed that disconnected lobby users immediately lost their seats. With seat retention enabled, the local relay still experienced unplanned drops, but all four guests rejoined automatically. The underlying transport interruptions remain unexplained. Do a sustained five-laptop internet playtest before assuming smooth remote performance. Keep the host active.

The browser career test deleted the primary copy after two victories and closed Chromium immediately after confirmation. Restart restored the career from the database. Profile changes, wardrobe, transfer and all career tabs passed. A separate storage test covered migration, 20 rapid edits, a corrupt primary copy, local quota errors and unavailable database transactions.

The isolated WebRTC test delivered 300 of 300 synthetic snapshots to each of four guests and returned the last input from each. The room rejected a sixth participant. Under concurrent load some intermediate states were coalesced. The test checks the exact ordered sequence placed on each link, at least 90% of generated snapshots and the final state. It distinguishes network deliveries from whichever latest state happened to be visible to a periodic poll.

All 18 packaged models loaded, the menu and arena selector worked, and destruction and reset passed in four arenas. Network tests use local signaling and a local TURN server. Software rendering does not measure FPS on five physical laptops.

The simulation suites passed 153 packaged duels, 30 team matches, 23 mode bouts, 12 deterministic replays, 108 ability casts and 22 breakable objects. The retry suite covered cancellation, full rooms, unavailable hosts and stopping after three attempts.

Run `node tests/connection.mjs`, `node tests/budget.mjs` and `node tests/career.mjs` for focused checks. For browser tests install Playwright, peer and node-turn. Supply the Chromium executable in CHROME. Use a local HTTP server on port 8951 for the storage and network scripts and run them separately.

- `node tests/checkpoint.cjs` checks migration and storage failures.
- `FULL=1 MODES=1 node tests/five-player.cjs` exercises the packaged game and forces a stalled first handshake. It manually advances matches and accelerates endings.
- `node tests/room-traffic.cjs` streams 300 synthetic states through a local TURN relay to four guest endpoints, with simultaneous inputs and a sixth-player rejection check.
- `node tests/career-browser.cjs`, `node tests/menu.cjs`, `node tests/terrain.cjs` and `node tests/performance.cjs` exercise the standalone file.

# Multiverse Mayhem 1.9

| Performance goal | Implementation |
|---|---|
| Faster startup | Read manifests first and load fighters on demand |
| RAM and GPU use | Smaller sky buffers and three idle rigs on Low and Laptop |
| Frame stability | Reduce foliage, terrain and shadow work on lower settings |
| Adaptive graphics | Scale resolution and grass with cooldowns and gradual recovery |
| Character models | Verify compressed vertices byte for byte and omit unused animation tracks |
| Multiplayer latency | Send guest input before rendering, pace host snapshots and limit queued state |
| Shaders and particles | Limit point lights and upload only live particles |
| Smaller game | Compact embedded models and increase compression |
| Older laptops | Add Laptop preset with reduced canvas and HUD resolution |
| Monitoring | F3 shows rendering counters, scale and room ping |

## Verification for 1.9

One local Chromium run per version, with the same five fighters, Low preset, 800 × 500 viewport and software WebGL. The benchmark forces a pixel readback per frame. Its first two frames warm up the renderer. The screenshot shows a paused test frame. This is a workload comparison, not a laptop FPS prediction.

| Measure | v1.8 | v1.9 |
|---|---:|---:|
| Standalone bytes | 73,482,977 | 68,919,826 |
| Menu ready | 25.47 s | 16.79 s |
| Approximate JS heap at menu | 254 MB | 188 MB |
| Last frame draw calls | 295 | 267 |
| Last frame triangles | 1,718,929 | 1,071,076 |
| Median of five warm readbacks | 8,248 ms | 7,480 ms |

Run `node tests/budget.mjs` to check automatic scaling and recovery. With Playwright available, run `CHROME=/path/to/chromium node tests/performance.cjs` to measure the standalone file, check the performance display and exercise all 18 packaged rigs. Supply a different HTML path as the first argument to compare versions.

The simulation suites passed 153 packaged duels, 30 team matches, 23 mode bouts, 12 deterministic replays, 108 casts and 22 breakable objects. Physical laptop and external network testing remains open.

The first five-browser test timed out joining an extra guest. With extra diagnostics, the full rerun passed all formats, five ping readings, six cinematic cues, input, progression, terrain recovery, reconnection and offline seat removal. The original timeout is unresolved. The suite uses a local relay and accelerated round endings. It does not measure five simultaneous hardware frame rates.

The career test lost its save on immediate browser shutdown. Closing the tab and allowing 2.5 seconds before shutting down Chromium passed restart, equipment, two local victories and JSON export/import. Immediate shutdown remains a risk. Export your save before switching files.

[Five-fighter benchmark capture](docs/performance-1.9.jpg)

# Multiverse Mayhem 1.8

- Career profiles and avatars, XP and levels, individual fighter mastery, unlockable gear and colours, selectable victory poses, achievement badges, recent results and statistics, room leaderboards, streaks and ranks, and local autosaves with JSON transfer.
- Private series use one host result, with per-participant totals and duplicate protection. Cosmetics follow active seats across series changes. All players need the 1.8 build.
- Saves are local and editable. Teams share the match outcome. Guest recovery depends on the host staying connected. Testing across separate physical laptops and external networks is still outstanding.

## Verification for 1.8

The five-client room suite passed all formats, reward receipts, loadouts, five leaderboard rows, cinematic cues, keyboard input, reconnect without duplicate XP and offline seat removal. Chromium also restored two wins after a browser restart and completed JSON export and import. Run these browser suites sequentially on memory-limited machines. Concurrent runs exhausted the test environment.

Simulation checks passed for 153 duels, 30 team matches, 23 mode bouts, 12 deterministic replays, 108 casts and 22 breakable objects. The quick suite also passed.

- Run `node tests/career.mjs` for rewards, duplicate and spectator checks, mastery, unlock thresholds, badge conditions, ranking, save validation and storage fallback.
- Run `CHROME=/path/to/chromium node tests/career-browser.cjs` with Playwright to exercise the packaged build, local results, equipment, a persistent browser restart and save transfer.
- Run the five-client command below to check the room, result receipt, mastery, loadouts, leaderboard, timing, inputs and reconnects. The automation advances bout endings and checks the separate fight simulation suites independently.

# Multiverse Mayhem 1.7

- Added shared camera cuts, zoom and slow motion for ultimate casts, perfect dodges, projectile collisions and beam clashes. Attack trails follow move timing. Heavy attacks add stronger shake and ground shockwaves.
- A round-ending KO triggers a slow-motion finish, a second angle on the final hit and a victory sequence. The host streams one historical frame per snapshot during playback. The live simulation and score continue forwards.
- Each player needs the same standalone HTML version. The room namespace separates v1.7 from older builds.

## Verification for 1.7

- Run `node tests/cinema.mjs` to check an actual heavy knockout, packed replay frames before and after impact, single scoring, timeout, reset and cinematic rates. The suite also checks five-way combat with skipped packets and simultaneous beams for all three beam fighters.
- The five-client test below compares the guest shot, match clock, position and fighter state with the host for ultimate, dodge, clash, KO, replay and victory. It injects the first three events and sets up a low-health target for the heavy strike. On slow software renderers, keep screenshot capture separate from the network checks. A combined run timed out at keyboard input after all six cues matched. The separate input and recovery run passed with two full browsers and three protocol peers.
- Regression suites cover 153 duels, 30 team matches, 23 private-mode bouts, 12 deterministic replays, 108 ability casts and 22 breakable objects. Five physical laptops on separate internet connections remain untested. Particle placement and camera shake are local effects.

# Multiverse Mayhem 1.6

The private-room format picker includes ten mode categories. Team Battle has both rotating 2v2 and 2v3. See README for seating, victory conditions, automatic tag substitutions and the tournament bracket.

## Verification

- `node tests/modes.mjs` completed 23 simulated bouts. Targeted checks covered hill scoring, shrinking borders, clean-hit elimination, raid phases, health carryover, survival defeat, rotating partners and tournament advancement.
- With the standalone file in the repository root, a local HTTP server on port 8951 and Chromium, Playwright, peer and node-turn installed, run `FULL=1 MODES=1 CHROME=/path/to/chromium node tests/five-player.cjs`. Five browser clients on a local relay checked format selection, snapshots, guest HUD, custom rules and automatic progress through the series. The network test advances bout endings artificially. The separate simulation suite plays out combat.
- Regression checks passed for 153 duels, 30 team matches, 12 deterministic replays, 108 casts, 22 breakables and guest recovery. Five physical laptops on different networks remain untested.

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
