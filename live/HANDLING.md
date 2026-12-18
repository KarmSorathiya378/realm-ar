# REALM weapon and control study

## Landscape revision, 18 December 2026

The indoor recording shows a blue loadout with a side view, a cyan SMG and red damage feedback. The outdoor recording shows two camera perspectives, an open-sight pistol, 350 HP, 17 rounds, 23-point damage steps, a throw, a magazine pickup and a tilted reload. Each phone renders its own perspective. The split screen and the recording app controls belong to the edit.

The [current balance table](../README.md#play) uses those visible counts. The 225 ms pistol interval and roughly two-second reload are estimates. The rifle and SMG keep their previous cadences. A full-health knockout without shields now takes 16 hits with P17, 18 with R7 or 24 with V9. Aim is on the left and Fire is on the right. Tap the top-right weapon name to switch fire mode.

Personal pickups follow local camera movement. The optional printed station anchors a shared pickup to a single wall with a room-wide cooldown. The game has no shared depth map and displays no meter distances. The pulse checks visibility at detonation. Face + body can briefly follow visible texture on an already linked person when the face disappears. An unlinked hand alone is insufficient. Camera check shows general body segmentation and cannot establish identity.

For a device check, try all three weapons in Plates. Compare the sights, partial and empty reloads and low-ammo colors. Collect a magazine by aiming, then by tapping. With two phones, link a player, fire once, check that both devices agree on 327 HP for a P17 hit, then cover the target before the next pulse lands. Confirm that the hidden target takes no damage. Test both one life and respawns.

## Earlier rifle and SMG study, 17 December 2026

The remaining notes describe the earlier 100 HP build and its original control positions.

## What changed the most

The old rifle waited 185 ms between shots. At 60 frames per second the next rendering opportunity usually came after 12 frames, or about 200 ms. Hitting a practice target also blocked all shots for 230 ms while it fell. In multiplayer the server enforced its own 115 ms rule. Changing the animation alone would have left these delays in place.

The new game shares a [weapon table](public/weapons.js) across the trigger, local drill and multiplayer server. The live camera remains the game world. A player can see the movement of their friend through the sight, even during a burst.

## Reference research

- [KRAFTON’s BGMI 4.6 notes](https://www.battlegroundsmobileindia.com/en/news/11066) discuss camera shake, firing animation speed, recoil in both axes and stability during bursts separately. The examples concern the ACE32 and several 7.62 mm rifles. They establish which properties to tune. They do not specify an M416 timing curve.
- [BGMI 4.7 notes](https://battlegroundsmobileindia.com/en/news/11408) discuss the accuracy of the first two shots of the ASM Abakan separately from its horizontal recoil. REALM uses a smaller first impulse, bounded sideways variation and a gradual return to center after release.
- [TalkEsport’s BGMI table](https://www.talkesport.com/guides/bgmi-gun-damage-list-know-your-weapons/) lists 30-round magazines, single and automatic fire, and values of 0.085 and 0.067 for the M416 and MP5K respectively. [BlueStacks’ BGMI guide](https://www.bluestacks.com/blog/game-guides/battlegrounds-mobile-india/bgmi-weapon-guide-en.html) also lists the M416 with 30 rounds and 0.085. The notation in these tables is ambiguous. We interpreted the decimal values as **seconds between shots** and used them as design benchmarks. [Liquipedia’s mobile M416 entry](https://liquipedia.net/pubgmobile/M416) also lists 0.085 and a 2.1-second reload. These are secondary sources. The comparison does not claim exact timing for a current BGMI build.
- [BGMI’s sensitivity help](https://bgmi.helpshift.com/hc/en/6-bgmi/faq/609-can-player-customize-the-specific-sensitivity-of-the-firearm/?p=ios) confirms per-weapon tuning. [A competitive player's published setup](https://khelnow.com/gaming/bgmi-scout-control-settings-sensitivity-202412) shows left-side firing and hold-to-scope. These are player choices. REALM supports firing with either thumb, a tap or hold for the sight, and slower drag input while aiming in solo. The physical camera keeps its actual field of view.

## Comparison and design decisions

| Property | Previous REALM | R7 rifle | V9 SMG |
| --- | --- | --- | --- |
| Target interval | 185 ms | 85 ms | 67 ms |
| Nominal rounds per minute | 324 | 706 | 896 |
| Magazine | 16 | 30 | 30 |
| First to last round, ideal | 2.775 s | 2.465 s | 1.943 s |
| Reload with ammo left | 1.35 s | 1.68 s | 1.48 s |
| Reload from empty | 1.35 s | 2.10 s | 1.80 s |
| Sight raise | 175 ms | 162 ms | 128 ms |
| Sight | Open | Tube | Open reflex |
| Trigger | Auto | Auto or Single | Auto or Single |
| Damage in a duel | 20 | 20 | 15 |

A magazine of 30 has 29 intervals between the first and last shot. Nominal rate is 60,000 divided by the interval in milliseconds. The two new weapons have distinct original models and animation timings. We chose a faster partial reload and adjusted damage for two-player rounds. At full health with no shield, five R7 hits or seven V9 hits score a knockout.

## How it feels in play

- **Shot timing.** A trigger press fires immediately when available. A monotonic timer carries small scheduling delays into the next deadline. A long stall discards missed shots. Releasing the button or leaving the window stops held fire. During a tracking gap or an ambiguous scene, shots count as misses while the button stays down. The server allows bounded packet jitter while enforcing the long-run interval and the sequence of inputs.
- **Animation.** A short recoil pulse moves the receiver back. The bolt and trigger finger cycle, a case spins away under gravity, and the support arm follows the grip. A projected flash and a short tracer start at the barrel. The sight housing occludes the flash when raised. Multiple shots accumulate vertical movement and a small horizontal drift. Aiming reduces the displacement by 63%. The targeting test and reticle use the same displacement.
- **Reload and sound.** A remaining round lets the support hand return to the grip after the magazine seats. Empty reloads add the bolt action. Metallic sounds follow those contacts, and a second shot reduces the prior sound's tail. The UI shows the remaining reload time, a circular indicator and a magazine bar.
- **Multiplayer.** The local display accounts for unacknowledged shots and reconciles with the server. The other player remains visible through the rear camera. A brief flash can appear near their hands when both wrists are detected close together. This is an estimate of hand position, independent of scoring. Camera frames and joint coordinates stay local.

## Verification

Run `npm test` and `npm run build`. The [timing tests](tests/weapons.mjs) cover 30-shot magazines, single mode, release, a stalled callback, both reloads, recoil recovery, invalid timing and jittered server arrivals. The room tests cover joining, damage, reloading and reconnecting.

A separate headless Chromium run used a simulated 844 × 390 camera and WebGL disabled to isolate trigger and audio timing. It counted 30 Web Audio shot starts for each weapon. The measured first-to-last times were 2,464.7 ms and 1,942.8 ms. With competing graphics workloads an earlier run measured 2,770.1 ms and 2,391.8 ms. The runs used different workloads and cannot isolate the effect of the code changes. The 3D pass was also inspected separately with simulated input. These measurements do not guarantee a phone's frame rate or network latency.

For a device check, open Solo practice in landscape. Hold Fire for one magazine, check the empty reload, then tap the weapon strip and hold Fire in Single. It should consume one round. Reload early and check the shorter animation. Repeat with the other weapon. For multiplayer use two phones in a clear space with only the other player in view.
