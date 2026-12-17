# REALM AR

Your surroundings are the play space. Hold your phone in landscape for a 60-second solo drill or a 90-second two-player duel. Both use a live camera feed.

## Deploy on Vercel

[Import REALM from GitHub](https://vercel.com/new/import?s=https%3A%2F%2Fgithub.com%2FKarmSorathiya378%2Frealm-ar)

1. Import **KarmSorathiya378/realm-ar** from **main**. Keep the repository root as the Root Directory and choose **Other** if Vercel asks for a framework. The checked-in vercel.json builds with `npm run build` and serves `dist`.
2. For reliable multiplayer across server instances, connect a Redis database near the function region. Set the server-only environment variable `REDIS_URL` to its Redis connection string, preferably `rediss://...`. Use the TCP connection string with credentials, not the REST endpoint. The database must allow GET, SET, DEL, EVAL, PUBLISH and SUBSCRIBE. Redeploy after changing environment variables. Never commit secrets.
3. Open the HTTPS deployment in a phone browser. For multiplayer, share the public production URL with the second phone. Both devices need access to the same deployment.

**You can try a two-player game without Redis.** Rooms then live in memory on one server instance. Keep both tabs open. Joining retries twice if the room is missing. A different instance or a server restart can make the room unavailable. For public play, set `REDIS_URL` to let instances share room state. Solo practice and Camera check run entirely on the device. The game serves its own assets. There is no external game host, embed or hosting badge.

## Play

- **Solo practice → Plates** overlays moving steel plates on your camera view. Turn the phone or drag to aim. Use Center if a plate drifts out of reach. Hits near the center earn bonus points. Each magazine holds 30 rounds. The game tracks streaks, accuracy and your personal best. Pause freezes the timer. Tap × on the pause menu to resume.
- **Solo practice → Friend** is a one-phone, 60-second drill with a consenting friend. Center the dot on a plain area of your friend’s shirt, tap **Confirm**, then aim at the matching fabric inside the green corners. Each tag earns 100 points. There is no room, second phone or QR code required. The two practice modes have separate high scores.
- **[Camera check](https://realm-ar.vercel.app/?check=1)** previews body detection on your phone. Allow camera access and hold the phone in landscape. Green corners and a label indicate a confirmed player. Partial View means only part of the person was recognized. Tap × to stop the camera and return home.
- **Live duel** takes two consenting players in the same clear space. Create a room, copy the invite link or share the six-character room code, then enable both cameras. Center the dot on the other player’s shirt while their upper body is visible. Check the displayed name and tap **Confirm** on each phone. Use **Rescan** if necessary. The host taps **Start match** after both confirmations. Live Duel includes respawns. Last Standing gives each player one life. The name and health bar follow your friend's upper body.
- Choose the **R7 rifle** for the tube sight or the **V9 SMG** for faster bursts. The game remembers your selection for the next match. Both players can choose independently.
- Hold either **Fire** button in Auto. Tap the bottom weapon strip to switch between Auto and Single. Tap the sight above right Fire to toggle aiming, or hold and release it for a quick look. The circular arrow reloads early. An empty magazine triggers a longer reload. The shield is available in multiplayer.
- Keyboard controls are Space to fire, B to change fire mode, Q for sights, R to reload and S for shield.

See the [research, timing comparison and test procedure](live/HANDLING.md).

Choose a clear, private play area and distinct shirt colors. Keep others out of play. Each phone samples clothing for this round only. A differently dressed person should be rejected even if they are alone in the image. This is a visual estimate. Similar outfits, lighting changes, very small exposures and reflections can still cause false or missed hits.

You can fire while the camera looks for your friend. Shots use ammo. Only a fresh match at the reticle can score. After cover, show some of the sampled fabric. A face, hand or the last known position alone is insufficient. The tracker retries automatically if it stalls. Camera frames and shirt colors stay on the device. Camera check previews the raw person detector without pairing. Use **Solo practice → Friend** to test matching.

See [research, implementation plan and field checks](live/PLAYER-MATCHING.md) and [model details](live/MODEL.md).

## Camera and rendering

The game requests the rear camera and processes the visible crop on the device. Frame-to-frame motion estimates move the plates and short-lived shot effects with the scene. The weapon follows phone movement and responds to the brightness, color and direction of light sampled from the video. On low-detail surfaces, solo practice can use the phone's gyroscope when available. Drag and Center work independently of motion permission.

These are short-term estimates. Fast pans, low light and blank walls can cause drift. There is no persistent 3D room scan, shared spatial map, wall collision or depth occlusion. The live video remains visible throughout play. No prerecorded play space is bundled.

The 3D model uses WebGL 2. Slower devices can lower the resolution of the 3D overlay automatically. If WebGL is unavailable, the game keeps the camera, reticle, effects and gameplay available without the weapon model or sight. The game requests no microphone access.

## Audio credits

The locally served sound bank combines edited CC0 recordings from [Gunshots by kurt](https://opengameart.org/content/gunshots) and [Gun Reload Sound Effects by BMacZero](https://opengameart.org/content/gun-reload-sound-effects). The mix includes pitch and filter changes, transient layers, reflections, three shot variations, timed reload sounds, synthetic brass clinks and plate resonance. The speaker button on the home screen toggles the audio.

## Development

Use Node 22 or 24. Run `npm ci`, `npm test`, `npm run build` and `npm run dev`. Open http://127.0.0.1:3000 on the same computer. Camera access on phones needs HTTPS. Local development uses one in-memory room server unless REDIS_URL is supplied. To test separate servers, use a disposable Redis database and run `TEST_REDIS_URL=redis://127.0.0.1:6379 npm test`.

The active client is in [live/public](live/public) and the Node WebSocket endpoint is [api/ws.js](api/ws.js). The room service uses atomic state changes and Redis pub/sub to share updates across instances. Idle room records expire after 90 seconds without a write. The server validates membership, cooldowns and scores. Hit detection is client-reported for casual play. The older root prototype and Worker entry points are excluded from this deployment.
