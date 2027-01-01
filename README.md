# Multiverse Mayhem 3.2.1

Download **Multiverse-Mayhem-3.2.1.html** on each laptop. Open the saved file in current desktop Chrome or Edge with hardware acceleration enabled. The game does not require a public website. Start with **Automatic** in Settings. Existing graphics preferences are preserved. Automatic adjusts resolution and grass density to your frame rate cap, up to a target of 60 fps. Try **Laptop** on slower machines and restart after changing presets to apply canvas anti-aliasing. Press **F3** to see frame times, draw calls, resolution and connection latency. Guests see their round trip to the host. Hosts see the highest guest ping once heartbeat samples arrive.

All five players must use v3.2.1. Export your career from your old build before moving to the new file, then import it in v3.2.1.

## Connection recovery in 3.2.1

If the game briefly freezes, keep the room open. A disconnected WebRTC route has 1.2 seconds to recover before the game replaces the channel. A failed route triggers recovery immediately. The guest uses its current seat ticket and the host holds that seat for 30 seconds. The host keeps simulating the match during the gap. Guests resume from the latest state, so moves and spoken lines during the interruption may be missed. Leaving or refreshing the tab discards the ticket.

To test sustained traffic locally, serve the repository on port 8951 and run `node tests/sustained321.cjs` with the same dependencies as the room traffic test. It checks the final snapshot, guest input, seat identity and longest gap in both directions over 2,700 updates. Use `node tests/connection.mjs` to exercise temporary and persistent failures.

## Battle dialogue in 3.2

Leave the opening cinematic on to hear two opponents trade lines. Fighters can also speak during dodges, counters, taunts, low health, transformations, ultimates and victories. Each fighter has seven English captions. Seventeen have original synthetic voices. Sasuke has captions only. Additional reactions can appear as text. Choose **Settings → Fighter speech** for captions. New lines use English where translations are missing. **Settings → Voices** sets the volume.

The host chooses speakers and sends timed cues with the match state. Each laptop plays its own bundled clips. Dialogue works offline without microphone permission or installed system voices. Announcer calls take priority. A client that receives a cue over 650 ms into the line skips the audio to avoid playing it over the next move. Local mute, browser audio restrictions and network delay can affect what players hear.

Run `node tests/voices32.mjs` for cue coverage and `node tests/sound.cjs` with Playwright and CHROME set for packaged audio. Set FULL=1, MODES=1 and FORMATS=squads for the five-player dialogue check in tests/five-player.cjs.

## Weather and daylight in 3.1

In **Private multiplayer**, the host picks **Starting light** and **Weather** beside the arena choices. Guests see both settings in the lobby. For local matches, use the arena screen’s light arrows and click the weather button or press **W**. Try Moonlight and Storm on Ember Caldera to start surrounded by rising embers.

| Weather | During the fight |
|---|---|
| Dynamic | Clear skies give way to the arena’s weather and clear again every 28 seconds. The match seed shifts the start of the storm. |
| Clear | The sky changes through the day with no weather particles. |
| Storm | The arena’s weather stays at full strength as the light changes. |
| Fixed | Lock the starting light with clear weather. |

Each 80 seconds of match time takes you through golden hour, dusk, moonlight, dawn and midday. Lighting and weather are visual only. Your damage, movement, targeting and hitboxes stay the same. Replays use the original clock, including when you seek.

| Green Valley · rain | Frost Peak · snow |
|---|---|
| ![Moonlit rain in Green Valley](docs/weather-3.1/valley-dark.jpg) | ![Snowfall on Frost Peak](docs/weather-3.1/summit-wet.jpg) |
| **Ember Caldera · embers** | **Tide Shrine · sea squall** |
| ![Embers at night](docs/weather-3.1/volcano-dark.jpg) | ![Rain and mist by the shrine](docs/weather-3.1/shrine-wet.jpg) |
| **Red Canyon · sandstorm** | **Open Meadow · blowing leaves** |
| ![Sandstorm among the mesas](docs/weather-3.1/mesa-wet.jpg) | ![Windblown leaves in the meadow](docs/weather-3.1/grass-wet.jpg) |

[Sun Court · golden dust at night](docs/weather-3.1/court-dark.jpg)

Laptop and Low draw fewer particles. Automatic reduces particle density as the rendering budget falls. Reduced motion hides the weather particles locally while keeping the shared lighting and fog.

## Interface in 3.0

The opening menu keeps the selected fighter on the live stage. Hover over a mode or use the arrow keys to change the shot. Select the name at the lower right to change your fighter, or open the career panel at the top right to manage your profile and saves.

| Main menu | Fighter selection |
|---|---|
| ![Main menu with selected fighter and career progress](docs/interface-3.0/home.jpg) | ![Fighter selection with all 18 portraits](docs/interface-3.0/pick.jpg) |
| **Private room** | **Arena selection** |
| ![Create or join a room with a code](docs/interface-3.0/room.jpg) | ![Arena preview with lighting controls](docs/interface-3.0/map.jpg) |

| In fighter selection | Action |
|---|---|
| H or Inspect | Hide the panels for a close view. H or Esc restores them. |
| Drag and scroll | Turn the fighter and zoom. Double-click the stage to reset. |
| Left and Right | Browse one fighter at a time. Page Up and Page Down move five slots. |
| 1 through 8 | Preview a stance, strike, block, special, victory or combo. |
| Ability name or transformation | Preview that fighter’s power or form. |

The operating system’s reduced-motion preference removes menu transitions and camera sway. Fighter animations and combat remain active. For private multiplayer, everyone needs the same 3.2.1 build.

## Graphics in 2.9

Each arena now has its own sunlight, sky, ground bounce and haze. Sun Court and Tide Shrine use different stone patterns. Look for wind marks on the snow and sand, basalt underfoot in Ember Caldera and deeper shade around Green Valley. Open Meadow stays flat and clear.

| Sun Court · impact | Tide Shrine · stone | Ember Caldera · basalt |
|---|---|---|
| ![A heavy hit over the court](docs/graphics-2.9/court.jpg) | ![Tiled floor and sea haze](docs/graphics-2.9/shrine.jpg) | ![Basalt and warm haze](docs/graphics-2.9/volcano.jpg) |

In five-fighter matches the renderer reduces decorative sparks and smoke. Automatic can reduce them further when a laptop falls behind. Laptop and Low use a soft directional shadow for each fighter. Medium and above keep shadow maps. Each player can choose a different preset in the same room.

For a useful performance check, play one five-player round in Green Valley, then repeat in Open Meadow. Compare the private room reports. If only one player sees long frames with stable ping, try Laptop on that machine. If guest ping rises together while frame times hold steady, try another host.

## Advanced combat in 2.8

Open **Change keys → Advanced combat** to review the moves. The inputs below use action names so custom bindings and controllers work too. By default, Punch, Heavy, Block, Dodge and Grab use numpad 4, 5, 6, 1 and 2 respectively.

| Move | How to use it | Result |
|---|---|---|
| Air dive | Jump, press Punch for an air kick and queue Heavy during the kick. | A clean kick lets you dive into a slam. Misses and blocks stop the chain. |
| Wall combo | Strike with a melee attack within 0.85 seconds after an opponent slams into the boundary or cover. | One 25% damage bonus and a relaunch. |
| Throw or slam | Grab within 1.9 metres. Hold a direction to throw or release movement to slam. | A throw launches the enemy in the chosen direction. A stationary slam deals 10% extra damage and leaves a crater. |
| Combo breaker | Hold Block and press Dodge in hitstun after at least two hits. | Spend 40 energy for a pushback and 0.48 seconds of protection. |
| Perfect block | Face the attack and start blocking less than 0.12 seconds before impact. | Parry blockable melee and ordinary projectiles, stagger the attacker, gain 8 energy and open a counter window. |
| Beam struggle | Tap Punch when opposing beams lock. | Each pulse spends 3 energy and adds 6 power. Pulses are limited to one per 0.15 seconds. Watch the shared meter. |
| Ground recovery | From 0.12 seconds after falling, press Dodge to roll or Heavy to sweep. | The roll costs 22 stamina. The sweep costs 20. |
| Ultimate clash | Start opposing ultimates within 10 metres and clear sight while both are winding up. | Both casts cancel in a cinematic shockwave. Both players keep 35 ultimate charge. Two beam casts can lock into a beam struggle instead. |
| Desperate mode | Fall below 15% HP and survive. | Once per round, gain up to 20 energy and 15% extra power for six seconds. |
| Team strike | An ally lands a clean melee attack. Land a heavy melee strike on the same opponent within 0.8 seconds. | A 55% damage bonus and knockdown with a three-second cooldown per target. |

Grabs cannot trigger team or wall bonuses. Wall follow-ups take priority. Replays mark combo breakers, wall combos, dives, team strikes and ultimate clashes. Keep every laptop on the same build to share the new combat rules.

## Replay and highlights in 2.7

After a fight, choose **Watch replay** or **Watch highlights** on the results screen. For private series, open **Watch together** in the host lobby and pick a bout from the last completed series. The host can replay it again until another series replaces it or the room closes. Recordings stay in memory.

The host controls playback. Guests watch the same simulation position, selected camera mode, HUD setting and highlight sequence over the existing room connection. Playback never awards match credit. **Back to lobby** returns everyone to the room. In solo play, **Back to results** reopens the scorecard.

| Control | Action |
|---|---|
| Space or Play / Pause | Pause, resume or restart a completed replay |
| Left / right arrow or −5s / +5s | Jump five seconds |
| Comma / period or −1f / +1f | Pause and move by one simulation frame (1/60 second) |
| Timeline | Drag and release to seek. Select a gold diamond to start the reel at that moment. |
| Replay speed | Choose 0.25×, 0.5×, 1×, 1.5×, 2× or 4× |
| Camera | Use the cinematic director, a wide view or a fighter perspective |
| Hide HUD | Hide combat information while keeping playback controls |
| Highlights / Full replay | Switch between selected moments and continuous playback |
| Escape | Leave playback |

The reel takes up to eight high-scoring moments in chronological order and slows down near each peak. It includes knockouts, perfect dodges, parries, combo finishers, beam clashes and deciding rounds. Seeking reconstructs the fight from its seed and recorded inputs. A long rewind may take a moment on slower laptops.

## Private ranked matches in 2.6

1. Open **Private multiplayer**, create a room and share the code. Casual is the default.
2. Pick a competitive format. With five laptops, choose **5-way free-for-all**, **2v3 Team Battle**, **Last Man Standing**, **Tag Team** or **Private Tournament**. Smaller groups can play 1v1, 2v2 or three- and four-way free-for-all.
3. Under **Match stakes**, choose **Ranked**. Every seat needs a separate connected player, including one host. The game selects Balanced mode. Guests can see the stakes before play. Switching to an unsupported format returns the room to Casual.
4. Finish the match or series and wait for the result to save. Open **Career → Ranked** for division progress, peak rating, record, streaks, damage, KOs, best combo and fighter breakdowns. Recent form shows up to ten ranked results from the last 50 career matches.

Your previous rating carries over. Ranked statistics start with your first v2.6 ranked result. Casual matches still award XP and mastery, leaving ranked points and streaks alone. Each completed ranked series counts once, including for a Tag Team member who stayed on the bench.

A win starts at +25 and a loss at −10. For each 25 points of difference between your starting rating and the average on the other side of the result, the adjustment is about one point, rounded and capped at ±8. Stronger opposition increases the reward or reduces the loss. Ratings stop at zero. With multiple losing players, each compares their rating with the winning side. This ladder is for trusted friends. A host who closes the game early can prevent results from arriving.

## Interactive arenas in 2.5

Choose any of seven maps in the arena screen or private lobby. The host runs the arena clock. The highlighted circle moves between fixed locations, and its white arc shows warning or capture progress.

| Arena preview | Interaction | How to play |
|---|---|---|
| [Ember Caldera](docs/volcano25.jpg) | A vent erupts every 5 seconds. | Jump or dodge at the end of the 1.6 second warning, or take the launch to set up an aerial attack. |
| [Tide Shrine](docs/shrine25.jpg) | A surge strikes every 6 seconds. | Step clear to avoid knockback, or take the wave to clear burning. You stay wet for four seconds. |
| [Sun Court](docs/court25.jpg) | A gold seal opens every 9 seconds. | Hold it uncontested for 1.25 seconds to gain 30 energy and 25 stamina. Only one fighter can claim each seal. An eligible opponent turns it red and resets progress. |

The effects do no direct damage. Knockback can still move you out of a scoring zone. Open Meadow stays flat and free of hazards.

## Combat in 2.4

Choose **Combo** on the character selection screen for a preview of the selected fighter's signature finish. Start close and tap each input while the preceding attack is playing. The first two hits must land cleanly on the same opponent to prime a finish.

| Sequence | Default numpad | Xbox | Result |
|---|---|---|---|
| Punch → Punch → Punch | 4 → 4 → 4 | X → X → X | Kick |
| Punch → Punch → Heavy | 4 → 4 → 5 | X → X → Y | Heavy strike |
| Punch → Punch → Grab | 4 → 4 → 2 | X → X → LT | Low sweep |
| Punch → Heavy → Punch | 4 → 5 → 4 | X → Y → X | Uppercut into air kick |

The third clean hit on that opponent gains 12% damage and 18% knockback. The bonus cannot transfer to a bystander and does not increase guard chip damage. A named impact and a colored ring confirm the finish. A defender can still block or evade when free.

**Dodge cancel** lets you abandon recovery after hitting a fighter with a jab or cross. Tap Dodge (Numpad 1 or B) as the punch lands, with a direction or without one to retreat. The first 140 ms of recovery allow this for 30 stamina. It cannot interrupt a miss or a blocked punch. Ordinary dodges remain available once recovery ends.

## Private room checklist

1. Have everyone open the same v3.2.1 file. Pick the player with the most stable connection to host.
2. Select **Private multiplayer → Create room**. Share the 12-character code privately. Guests can paste the code and press Enter. Back cancels a pending attempt.
3. Check all five names before starting. Lobby latency is the highest guest round trip for the host and the individual round trip for each guest. A gold indicator means over 180 ms.
4. Keep the host window active. For choppy rendering try **Laptop** in Settings. Use **F3** to distinguish slow rendering from a high network round trip.
5. After a result, wait for **✓ Career saved**. If storage is unavailable, open Career and export a backup before leaving.

## Private room voice chat

1. Open **Voice chat** at the lower left of the room and choose **Join voice**. Allow microphone access. Everyone who wants to talk or listen joins individually, including the host. You can play without joining voice.
2. Hold **V** to talk and release to stop. You can also hold the on-screen talk button. A green **Mic live** badge means your microphone is transmitting. Choose **Use open mic** for hands-free chat. Switching tabs or reconnecting returns you to push-to-talk.
3. **Mute mic** silences you for everyone. **Mute** beside a friend's name silences only that person for you. **Unmute** restores them. If the mouse is locked to the fight, press Escape to release it before using the panel.
4. **Leave voice** releases your mic and keeps you in the match. Leaving the private room also closes voice. The in-game Voices slider controls commentary and fighter dialogue separately.

Headphones help avoid echo. If the browser blocks playback, select **Play incoming audio**. If mic access is blocked, allow it in your browser and operating system, then join voice again. If local files cannot use the mic on your browser, run the game from localhost on each laptop using the source checkout and Play-local.cmd.

The room host passes connection setup messages between opted-in participants. Each pair establishes a WebRTC audio connection, up to four per player. Participants may learn one another's network addresses. Use private codes only with people you trust. Some networks block direct calls even when the host connection works. The game does not supply a dedicated TURN relay. Voice audio is excluded from the game recorder, career saves and performance report.

## Five-laptop internet playtest

First check that each player sees four connected friends. Take turns holding V, verify silence after release and test muting one player while the others can still hear them. Compare a round with voice on and one with voice off in separate rooms. Note any dropped audio separately.

The report starts automatically when a private fight begins. Everyone needs the same v3.2.1 file. Keep the game visible and play at least one minute, ideally several rounds. Each guest shares frame rate, worst frame duration and round-trip time with the host about once per second during play. The host keeps the latest 600 samples per player in memory.

Return to the host lobby in the same room. Expand **Five-player performance report** above the leaderboard and check that all five players have at least 60 samples. Choose **Export report** before leaving the room. The resulting Mayhem-playtest.json contains display names and measurements. It omits invite codes, network addresses, peer IDs and save files.

- A low median FPS or high worst-frame time with normal ping suggests rendering or device stalls. Use Automatic or Laptop graphics. Restart the file after switching from High or Ultra.
- High ping with steady FPS points to the connection. If several guests see spikes together, repeat with another host. Host ping uses the slowest guest.
- Low FPS is the lowest sampled interval. Peak ping is the largest sampled round trip. Rejoins count successful guest reconnections. Missing data is shown with a dash.
- To compare settings, start a fresh room for each run. Test on the same map with the same five fighters.

## Career and customization

Open **Career** at the top right of the home screen. Save a name and avatar, then use **Locker** to equip a colour, outfit and victory pose for all your fighters. Changes appear in your next match. **Mastery**, **Badges** and **History** show fighter progress, achievements and the last 50 results. Stats include win rate, best streak, knockouts, damage and best combo.

| Reward | How to earn it |
|---|---|
| Match XP | 100 per completed match, 75 more for winning and 10 per KO up to five |
| Career level | Every 250 XP |
| Fighter mastery | Every 150 XP with that fighter |
| Brawler wraps and Guard pose | 100 total XP |
| Jade colour | 250 total XP |
| Champion armour and Entrance pose | 500 total XP |
| Royal gold colour | 750 total XP |
| Private rating | Ranked only. Wins add 17–33 and losses cost up to 18. Bronze, Silver, Gold, Platinum and Diamond start at 0, 100, 200, 300 and 400. |

One profile per browser. The first local player earns rewards on a shared laptop. Training, AI viewing, replays and quitting early do not award XP. Multi-bout private formats award one result per participating player at the end of the series, combining their stats across bouts. Players who only spectate receive no result. Team wins count for participants even if they were knocked out.

The leaderboard compares the current room's players by saved rating, then ranked wins and XP. It uses locally saved profiles and trusts the host to report results. Friends see your avatar, loadout, level, XP, rating, total wins, ranked record and room results. Your full save stays local. Keep the host open until everyone receives the result.

The game writes a local copy immediately and confirms the second copy when the browser database commits. It checks both at startup and can restore a missing or damaged local copy. Both copies live in the same browser profile. They do not protect against clearing site data, disk failure or quitting before confirmation. Play in one tab per profile to avoid conflicting writes.

**Keep your save** by reopening the same file in the same browser profile. Local storage can be tied to the file path. Before renaming the game, clearing browser data, changing browsers or updating to a new file, choose **Career → Export save**. Use **Import save** in the new copy to restore the JSON backup. Import replaces the current career after confirmation. There is no cloud account or automatic cross-device sync. Careers start in v1.8.

## Cinematic combat

Everyone in the room needs **3.2.1**. Ultimates, perfect dodges, projectile collisions and beam clashes trigger short camera cuts with slowed action. Movement stays relative to your normal follow direction during the cut. Normal attacks leave short trails, and heavy hits trigger a zoom, ground shockwave and camera shake. Use the shake setting to reduce motion.

A round-ending knockout automatically plays in slow motion, followed by a 2.2-second replay from a second angle and a victory shot. The gold bar marks progress through the replay. No additional input is needed. Objective and timer wins go directly to the winners.

The host sends the shot, timing and displayed poses in normal match snapshots. Guests joining back into a match can pick up a cut in progress. A replay never re-applies inputs, damage or scoring. Particle patterns, shake intensity and frame delivery can vary by device.

## Destructible arenas

Hit the trees and rocks inside the fighting ring with melee strikes, projectiles, beams, shockwaves and explosions. Damaged trees lean, then topple and leave a stump. Rocks break into rubble. Once cover breaks it no longer blocks movement or attacks. Distant scenery stays intact.

| Arena | Breakable trees | Breakable rocks |
|---|---:|---:|
| Green Valley | 4 | 4 |
| Frost Peak | 4 | 4 |
| Red Canyon | 0 | 6 |
| Open Meadow | 0 | 0 |
| Ember Caldera | 0 | 6 |
| Tide Shrine | 0 | 6 |
| Sun Court | 0 | 4 |

Heavy hits and wall slams leave branching cracks. Hard landings, jump slams and blasts create raised crater rims. These marks leave movement level. All arenas retain up to 24 impact sites. Each round starts with fresh cover and ground.

The host sends the damage state with every match snapshot. A guest who reconnects can recover missed destruction. All players must run v3.2.1.

## Menu and previews

Choose the fighter name on the home screen to open the roster. Use the portrait strip or arrows to switch fighters. Drag the model to rotate it and scroll to zoom. Select a power or ultimate to preview its casting animation. The preview does not run combat physics. Select the transformation name to toggle its appearance.

In arena selection, click a location to move straight to it or cycle with left and right. Use up and down for lighting. All players should run the same build.

## Fighter guide

Use Numpad 7, 8, 9 and + for powers, Numpad Enter for the ultimate and Numpad 3 to transform once per round. Hover over a transformation on the selection screen to see its bonuses. Select its name to preview it.

Each fighter uses the supplied model with individual pose adjustments over shared motion clips. Transformations are gameplay modes with animated visual effects on these rigs. Fighters without a separate transformation use a themed power boost.

| Fighter | Powers in key order | Ultimate | Form or power mode | Bonuses |
|---|---|---|---|---|
| Doraemon | Anywhere Door, Air Cannon, Small Light, Four-Dimensional Pocket | Gadget Storm | Gadget Overdrive | +12% power, +12% speed, +15% defense for this round. Refills energy. |
| Goku | Kamehameha, Instant Transmission, Sky Dance, Meteor Combination | Spirit Bomb | Ultra Instinct | +15% power, +23% speed, +10% defense for this round. Brief invulnerability. |
| Thanos | Space Stone, Time Stone, Reality Shift, Power Stone | The Snap | Infinity Gauntlet | +25% power, +4% speed, +19% defense for this round. Grants a temporary barrier. |
| Spider-Man | Web Yank, Web Shot, Spider Reflexes, Spider Slam | Web Barrage | Spider-Sense | +10% power, +25% speed, +11% defense for this round. Brief invulnerability. |
| Saitama | Consecutive Normal Punches, Serious Side Steps, Normal Punch, Unfazed | Serious Punch | Serious Mode | +32% power, +6% speed, +9% defense for this round. Refills stamina. |
| Superman | Heat Vision, Freeze Breath, Sonic Clap, Solar Recovery | Kryptonian Comet | Solar Charge | +17% power, +10% speed, +18% defense for this round. Restores health over time. |
| Naruto Uzumaki | Shadow Clone Jutsu, Rasengan, Body Flicker, Chakra Rush | Rasenshuriken | Sage Mode | +17% power, +17% speed, +9% defense for this round. Refills energy. |
| Iron Man | Repulsor, Micro Missiles, Boot Thrusters, Drone Swarm | Unibeam | Arc Reactor Overdrive | +19% power, +12% speed, +10% defense for this round. Refills energy. |
| Satoru Gojo | Infinity, Blue, Red, Unlimited Void | Hollow Purple | Six Eyes | +15% power, +13% speed, +17% defense for this round. Briefly reflects projectiles. |
| Thor | Lightning Strike, Hammer Throw, Hammer Flight, Storm Surge | Bifrost | Thunder God | +22% power, +10% speed, +12% defense for this round. Grants a temporary barrier. |
| Batman | Batarang, Explosive Gel, Smoke Pellet, Grapnel | Dark Knight Combo | Tactical Armor | +11% power, +10% speed, +24% defense for this round. Grants a temporary barrier. |
| Ben 10 | Way Big, XLR8, Diamondhead, Heatblast | Omnitrix Overload | Alien Power | +16% power, +16% speed, +14% defense for this round. Refills energy. |
| Deadpool | Healing Factor, Double Tap, Teleporter, Frag Grenade | Maximum Effort | Maximum Regeneration | +10% power, +15% speed, +10% defense for this round. Restores health over time. |
| Monkey D. Luffy | Gum-Gum Grab, Gum-Gum Pistol, Gum-Gum Stamp, Gum-Gum Balloon | Gum-Gum Bazooka | Gear Second | +18% power, +24% speed, +4% defense for this round. Refills stamina. |
| Kratos | Blades of Chaos, Cyclone of Chaos, Guardian Shield, Spartan Stomp | Wrath of Sparta | Spartan Rage | +26% power, +6% speed, +12% defense for this round. Restores health over time. |
| Shinchan | Action Mask Squad, Hide and Seek, Chocobi Toss, Butt Bump | Kasukabe Chaos | Action Mask Spirit | +12% power, +21% speed, +9% defense for this round. Brief invulnerability. |
| Homelander | Laser Vision, Flight, Sonic Boom, Heat Burst | Supersonic Dive | Overdrive | +24% power, +13% speed, +6% defense for this round. Refills stamina. |
| Sasuke | Shuriken, Fireball Jutsu, Sharingan Feint, Chakra Pull | Chidori Rush | Mangekyo Sharingan | +19% power, +17% speed, +7% defense for this round. Briefly reflects projectiles. |

## Arenas and sound

Use left and right in arena selection to preview all seven arenas. Use up and down for the time of day. In a private room, the host chooses the arena for everyone. The menu and combat tracks are separate. Arena ambience uses spaced natural sounds with quiet gaps. Impacts use sampled hits. The announcer and music are embedded in the HTML. Select **Settings → Test announcer** to check the voice mix. The Voices slider controls the announcer and fighter dialogue in the game and its recording mix. Microphone chat has separate controls.

## Private room modes

Choose **Private multiplayer**. The host picks the arena and format, then checks the five player assignments. The lobby shows who controls each fighter. The game automatically advances to the next bout and returns everyone to the same room with the result. Keep the host tab active even while watching.

| Format | Rules for five friends |
|---|---|
| Team Battle | **2v3 Team Battle** gives the pair 50% more health each. **Rotating 2v2** runs five bouts, rotating one spectator. Everyone partners with every other friend once. Most wins takes the series, including shared first place. For four players use standard **2 vs 2**. |
| King of the Hill | Stand alone in the gold circle to score. Hold it for 15 cumulative seconds or lead at timeout. A contested circle gives nobody points. Eliminating everyone else also wins. |
| Last Man Standing | One round. Leaving the shrinking red circle costs 14% of maximum health per second. |
| Survival Waves | Five heroes fight one, then two, then three increasingly tough AI enemies. Recover 25 percentage points between waves, capped at full health. Defeated allies return at 25%. A lost wave ends the run. |
| Random Character | Five unique fighters drawn at the start, shared by all clients. |
| One-Hit Knockout | A clean damaging hit eliminates the target. Blocks, shields and parries remain useful. |
| Tag Team | Automatic knockout relay with two versus three. A team sends its next fighter after a loss. The winner keeps their remaining health. The pair receives the same health bonus as in 2v3. |
| Custom Match | Five-way free-for-all. Set health and damage from 0.5× to 2×, choose 30, 60, 90 or 180 seconds, and select combat mode and rounds. |
| Boss Raid | Five players face a giant AI opponent with six times normal health. At 70% and 35% health the boss gets stronger and sends out an expanding shockwave. |
| Private Tournament | Five-entry knockout bracket. Seats 1 and 2 play the opener. Seats 3 and 4 play one semifinal. Seat 5 faces the opening winner in the other semifinal. The winners meet in the final. Waiting players spectate. |

## Five laptops

1. Everyone should use the same build. Pick **Private multiplayer** on the main menu.
2. The host enters a name and selects **Create room**. Copy the 12-character code and send it privately to the other four players.
3. Each friend enters a name and the code, selects **Join room** and clicks their portrait. Each laptop can use the default keyboard layout.
4. Wait for **5 / 5 online** and check the assigned players. Choose a format from the table below, **5-way free-for-all**, or **Co-op vs boss** with **5 heroes**. Unoccupied slots are computer controlled.
5. The host clicks **Start match**. Keep that laptop plugged in, awake and on the game tab. The host runs the simulation and sends everyone the match state.

If an initial handshake stalls, the guest retries automatically up to three total attempts within 30 seconds. Full rooms and matches in progress show an immediate reason. If you still cannot connect, check everyone’s version and code, then try another host or network.

Anyone with the invite can join a lobby until the four guest connections fill. Joining during a match is disabled. Use v3.2.1 on every laptop. Older builds use a different room protocol. Guests see round-trip latency in milliseconds during play. If the connection drops, keep the tab open. The host holds the seat for up to 30 seconds in both the lobby and the fight while the guest retries automatically. In the lobby, wait for friends marked as reconnecting before starting. Choose **Release offline seats** only if they are no longer playing. The fighter stands still and the match continues. Reloading loses the recovery ticket. If recovery fails, rejoin between games with the same code while the host stays in the room. Leaving as host closes the room. If a code fails, check the network, try another host or switch networks. Browser firewalls, NAT and relay availability can affect connectivity.

The online mode uses PeerJS 1.5.5 and WebRTC. The browser contacts the PeerJS cloud for signaling when you create or join a room. ICE uses the library's configured STUN and TURN services. Network peers can learn network addresses. Game assets are loaded locally. No account, paid server or public game deployment is needed. Offline play and same-laptop multiplayer work without a connection.

## Solo or one keyboard per laptop

| Action | Keys |
|---|---|
| Move and jump | WASD and Space |
| Light, heavy, guard | Numpad 4, 5, 6 |
| Dodge, grab, transform if available | Numpad 1, 2, 3 |
| Dash | Numpad 0 |
| Four powers | Numpad 7, 8, 9, + |
| Ultimate | Numpad Enter |
| Pause locally | Esc |

Change bindings in Settings on laptops without a numpad. Local multiplayer supports up to four humans with keyboards and gamepads.

## Editable source

Extract the source ZIP. On Windows with Python 3, double-click Play-local.cmd. Alternatively run `python3 -m http.server 8080 --bind 127.0.0.1` in this directory and open http://127.0.0.1:8080/. Close the terminal to stop serving.

To rebuild the HTML, install Node.js and run `npm install`, then `node tools/standalone.cjs Multiverse-Mayhem-3.2.1.html`. Source assets are in assets/characters. Keep src/data/fighters.js in sync with the fighter definitions when editing their moves. The original RAR remains the backup for unmodified source models. See ROSTER-CREDITS.md.

Run `node tests/run-sims.mjs --quick --packaged` for the 153 roster pairings and `npm run test:quick` for the team and replay suite. The local network test uses Playwright, peer, and node-turn as optional test dependencies. Serve this folder on 127.0.0.1 port 8951 and run `node tests/five-player.cjs` alongside the built HTML. It uses local signaling and a temporary loopback relay.
