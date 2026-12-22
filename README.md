# REALM AR

Your surroundings are the play space. Play in landscape for solo practice or host a live camera match for two to six people. Free for all and teams both support respawns and one life.

[Play REALM](https://realm-ar.vercel.app/) in landscape. The production game uses Redis for shared rooms.

[Read the implementation plan and test procedure](live/ARENA-PLAN.md).

## Deploy on Vercel

[Import REALM from GitHub](https://vercel.com/new/import?s=https%3A%2F%2Fgithub.com%2FKarmSorathiya378%2Frealm-ar)

1. Import **KarmSorathiya378/realm-ar** from **main**. Keep the repository root as the Root Directory and choose **Other** if Vercel asks for a framework. The checked-in vercel.json builds with `npm run build` and serves `dist`.
2. For reliable multiplayer across server instances, connect a Redis database near the function region. Set the server-only environment variable `REDIS_URL` to its Redis connection string, preferably `rediss://...`. Use the TCP connection string with credentials, not the REST endpoint. The database must allow GET, SET, DEL, EVAL, PUBLISH and SUBSCRIBE. Redeploy after changing environment variables. Never commit secrets.
3. Open the HTTPS deployment in a phone browser. For multiplayer, share the public production URL with everyone playing. All devices need access to the same deployment.

**You can try a match without Redis.** All two to six connections must land on the same server instance. Keep the game open on every phone. Joining retries up to four times if the room is missing. A different instance or a server restart can make the room unavailable. For public play, set `REDIS_URL` to let instances share room state. Solo practice and Camera check run entirely on the device. The game serves its own assets. There is no external game host, embed or hosting badge.

## Play

- **Solo practice → Plates** overlays moving steel plates on your camera view. Turn the phone or drag to aim. Use Center if a plate drifts out of reach. Hits near the center earn bonus points. The game tracks streaks, accuracy and your personal best. Pause freezes the timer. Tap × on the pause menu to resume.
- **Solo practice → Friend** runs a 60-second drill with a consenting friend. Center their face and ask them to tilt about 15° toward the indicated shoulder, then straighten. Each hit earns 100 points.
- **Camera check** previews general body detection without player matching or scoring.
- **Create room** lets a host select 1–30 whole minutes, free for all or teams, and respawns or one life. Copy the invitation or share the six-character code. Other players choose **Join room**. Everyone plays in the same clear, private space.
- **Lobby** shows the host with a star. Players may switch sides while space is available. The host can move people or swap two full teams’ members by tapping both team labels. Each team has up to three seats. The host can edit the timer and format in **Rules**.
- **Hand signal · no face** is the default in the Create room screen. After everyone enables their camera, the host taps **Start match**. Show your two signs in order toward each camera, holding each for about a second with the same hand. Your own signal appears at the top of your screen. A V sign uses the index and middle fingers. Each observing phone follows the linked hand automatically, including when your face is hidden. If tracking is lost, repeat the signal. No printed markers or location permission are needed.
- **Link players** in **Face + body** is available to the host once everyone has agreed and enabled their cameras. The roster then locks. Look toward the group while **Hold still** is displayed. When everyone has you centered, tilt about 15° toward the indicated shoulder. Return upright when **Straighten** appears. Keep your phone below your chin. If a camera misses the movement, repeat it. Other players keep your face in their guides with phones level. Everyone takes one turn. The host can return to the lobby to invite someone else or redo setup.
- **Player badges** is available under **Player detection** when creating a room. Print the six reusable badges from the lobby. Wear the badge shown beside your name and keep its white border clear. During linking, show that badge to the other cameras on your turn. During play, aim inside an opponent’s readable badge to tag them. A covered badge gives the opponent cover, even if you can see their face. The scanner runs locally without face recognition or model downloads. Give each seat its own badge pattern.
- **Start match** begins a synchronized countdown. In respawns, a player who reaches zero HP returns after three seconds with 1.2 seconds of protection. In one life, eliminated players can follow the standings but cannot shoot, reload, shield or respawn. The last player or team wins. The clock can also end the match. Friendly fire is disabled.
- **Standings** are accessible from pause and elimination. The clock keeps running. The next remaining player becomes host after a host leaves. The host can reopen the lobby after results. Each new round requires fresh camera consent and linking.
- **Loadout** lets each player swipe the preview or tap the arrows to choose a P17 pistol, an R7 rifle with a tube sight or a V9 SMG with a reflex sight. The selection is saved on this device.
- Hold **Fire** on the right for automatic fire. Tap the weapon name at the top right to switch between Auto and Single. Tap **Aim** on the left to toggle the sight or hold it for a quick look. The left meter shows health in a match or hits in practice. The right meter shows rounds and spare magazines.
- Tap the circular arrow to reload early. An empty magazine automatically reloads if a spare is available. Tap the blue magazine or center it briefly to restock. You can carry two spares.
- **Resupply** defaults to **Personal**. For a shared pickup, the host can select **Printed station**. [Print one supply square](https://realm-ar.vercel.app/station.html) and place it where everyone can safely see it. Once you have room for a spare, aim at the square briefly or tap the blue magazine. The first successful claim starts a 3.3-second cooldown for the whole room. This optional square is independent of player detection.
- The grenade above **Aim** throws a pulse with a two-second fuse. Keep your opponent in view until it lands. A pulse can affect a plate or a visible, linked opponent. The shield is available in multiplayer.
- Keyboard controls are Space to fire, B to change fire mode, Q for sights, R to reload, G for a pulse and S for the shield.

| Loadout | Rounds | Damage per hit | Shot interval | Partial / empty reload |
| --- | ---: | ---: | ---: | ---: |
| P17 | 17 | 23 | 225 ms | 1.92 / 2.14 s |
| R7 | 30 | 20 | 85 ms | 1.68 / 2.10 s |
| V9 | 30 | 15 | 67 ms | 1.48 / 1.80 s |

Use **Inspect** in Loadout to rotate a weapon by dragging or pressing the arrow keys. Double tap to reset. The preview and first-person view share the same 3D assemblies.

A player starts with 350 HP. Damage numbers add up for consecutive confirmed hits on the same player. Practice displays points instead. The [weapon table](live/public/weapons.js) controls the local and multiplayer timings.

Rounds leave the weapon immediately. Their travel time varies by weapon and the apparent size of the linked face. The P17 takes 56, 88 or 135 ms, the R7 takes 42, 67 or 108 ms and the V9 takes 50, 82 or 124 ms. A tracked hand, body patch or badge uses the middle timing. Practice plates move during flight.

In multiplayer the shooter needs one linked opponent under the shot at launch and the same opponent at its projected landing point. Keep the player visible until the shot lands. The marker appears at the landing point after confirmation. Damage numbers include the opponent’s name. A shield block has its own cue. A miss still costs ammunition.

See [how room recovery, collision timing and phone checks work](live/PLAYER-MATCHING.md#room-recovery-and-shot-timing).

See the [research, timing comparison and test procedure](live/HANDLING.md).

Only play in a clear area with the consent of everyone in view. Friend practice and Face mode compare visible faces with a temporary face reference on each phone. Upright readings before and after the directed tilt must match, and the same face cannot occupy two local slots. Camera images and face measurements stay local. The app clears its reference when the round ends, when you rescan or when you leave. Choose Plates for practice without face matching.

You can fire while searching. Misses spend ammunition. Green corners mark the current visible target. Blue allies cannot take friendly fire. In **Face + body**, first get a clear view of the linked player. A visible face can score even when the body is hidden. Amber **TRACK** means the camera is still following visible parts of that player after losing the face. Aim at the visible detail. The full rectangle does not count as a hit.

In **Hand signal**, aim at the visible hand or connected foreground. The worker can briefly reacquire a hand after cover using position, scale and a small local texture sample. A missing hand by itself gives no hit area. A sufficiently textured attached sleeve or torso may remain playable for up to 2.2 seconds while still visible. A new hand with no prior signal cannot be assigned reliably. Gestures can be copied. Crossing hands, merged people, poor light, small targets, reflections or replayed images can cause errors. Use a private play space and avoid bystanders.

In **Face + body**, the camera can follow a torso, sleeve or hand for up to 2.2 seconds from the last clear match, or about one second for a small detail the body model misses. An isolated hand cannot start a new lock. After losing the player, bring the face back into view. If you see **Face only**, aim at the visible face. **Person in view** means the camera needs a clear view of the face before it can tell which player is there. Move closer and keep phones below chin level. In a live match, **Pause → Restart tracking** reloads the detector without leaving the room. The match clock continues. Lookalikes, photos, reflections, poor light, distance, occlusion and fast movement can cause errors.

See [research, implementation plan and field checks](live/PLAYER-MATCHING.md) and [model details](live/MODEL.md).

## Optional outdoor check

Turn this on individually in the lobby or pause menu. Grant location access when the match begins. The check needs two fresh readings and can only veto a distant match. Leave it off indoors. Denying permission keeps camera play available. A location reading cannot identify a face, hand or bystander.

Each opted-in phone watches location during active play, rounds it to an 8 m grid and sends at most one sample per second with its accuracy and age. Readings with uncertainty over 18 m are ignored. The server keeps only the latest sample per seat in a separate expiring key for at most eight seconds. It sends no coordinates to players. The check rejects a separation above 45 m plus both uncertainty estimates, grid error and a motion allowance. The server can infer approximate location from the grid cell. Play only with people you trust.

Pause, hide the page or leave the match to stop the watch. Uncheck **Outdoor check** to keep it off when you resume. Death, connection loss and match end also stop the watch. The choice clears at the end of each round. Solo mode and camera check never request location.

## Camera and rendering

The game requests the rear camera and processes the visible crop on the device. Frame-to-frame motion estimates move the plates, personal magazine pickups, pulse and short-lived shot effects with the scene. The weapon follows phone movement and responds to the brightness, color and direction of light sampled from the video. On low-detail surfaces, solo practice can use the phone's gyroscope when available. Drag and Center work independently of motion permission.

These are short-term estimates. Fast pans, low light and blank walls can cause drift. There is no persistent 3D room scan, shared spatial map, wall collision or depth occlusion. The live video remains visible throughout play. No prerecorded play space is bundled.

The 3D model uses WebGL 2. Slower devices can lower the resolution of the 3D overlay automatically. If WebGL is unavailable, the game keeps the camera, reticle, effects and gameplay available without the weapon model or sight. The game requests no microphone access.

## Audio credits

The locally served sound bank combines edited CC0 recordings from [Gunshots by kurt](https://opengameart.org/content/gunshots) and [Gun Reload Sound Effects by BMacZero](https://opengameart.org/content/gun-reload-sound-effects). The mix includes pitch and filter changes, transient layers, reflections, three shot variations, timed reload sounds, synthetic brass clinks and plate resonance. The speaker button on the home screen toggles the audio.

## Development

Use Node 22 or 24. Run `npm ci`, `npm test`, `npm run build` and `npm run dev`. Open http://127.0.0.1:3000 on the same computer. Camera access on phones needs HTTPS. Local development uses one in-memory room server unless REDIS_URL is supplied. To test separate servers, use a disposable Redis database and run `TEST_REDIS_URL=redis://127.0.0.1:6379 npm test`.

The active client is in [live/public](live/public) and the Node WebSocket endpoint is [api/ws.js](api/ws.js). The room service uses atomic state changes and Redis pub/sub to share updates across instances. Idle room records expire after 90 seconds without a write. The server validates membership, host-only changes, team limits, timer, cooldowns, deaths and scores. Hit detection is client-reported for casual play. The older root prototype and Worker entry points are excluded from this deployment.
