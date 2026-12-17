# REALM AR

A landscape mobile game with a 60-second solo shooting range and a 90-second two-player camera duel.

## Deploy on Vercel

[Import REALM from GitHub](https://vercel.com/new/import?s=https%3A%2F%2Fgithub.com%2FKarmSorathiya378%2Frealm-ar)

1. Import **KarmSorathiya378/realm-ar** from **main**. Keep the repository root as the Root Directory and choose **Other** if Vercel asks for a framework. The checked-in vercel.json builds with `npm run build` and serves `dist`.
2. For multiplayer, connect a Redis database near the function region. Set the server-only environment variable `REDIS_URL` to its Redis connection string, preferably `rediss://...`. Use the TCP connection string with credentials, not the REST endpoint. The database must allow GET, SET, DEL, EVAL, PUBLISH and SUBSCRIBE. Redeploy after changing environment variables. Never commit secrets.
3. Open the HTTPS deployment in a phone browser. For multiplayer, share the public production URL with the second phone. Both devices need access to the same deployment.

**Solo practice and Camera check work without Redis.** Without REDIS_URL the room service explains what is missing. The game serves its own assets. There is no external game host, embed or hosting badge.

## Play

- **Solo practice** gives you moving plates, 16 rounds per magazine, automatic and manual reloads, center-hit bonuses, streaks, accuracy and a personal best on this device. Choose Camera practice for a rear-camera backdrop or Virtual range to play without camera access. Drag the scene to aim, hold Fire and tap Center to reset. Motion aiming is optional on supported phones. Pause freezes the timer. Use the × on the pause menu to resume or Exit practice to leave.
- **Camera check** previews body detection on the device. Tap × to stop the camera and return home.
- **Live duel** takes two consenting players in the same clear space. Create a room, copy the invite link or share the six-character room code, then enable both cameras. The host starts the match. Live Duel includes respawns. Last Standing gives each player one life. Fire, reload and shield are also bound to Space, R and S.

Only keep your friend in frame. The camera maps one detected upper body to the other seat and cannot verify anyone's identity. The detector can miss bystanders, occlusion or partial poses. Keep shoulders and hips visible. Camera frames stay on the device. See [model details](live/MODEL.md).

## Development

Use Node 22 or 24. Run `npm ci`, `npm test`, `npm run build` and `npm run dev`. Open http://127.0.0.1:3000 on the same computer. Camera access on phones needs HTTPS. Local development uses one in-memory room server unless REDIS_URL is supplied. To test separate servers, use a disposable Redis database and run `TEST_REDIS_URL=redis://127.0.0.1:6379 npm test`.

The active client is in [live/public](live/public) and the Node WebSocket endpoint is [api/ws.js](api/ws.js). The room service uses atomic state changes and Redis pub/sub to share updates across instances. Idle room records expire after 90 seconds without a write. The server validates membership, cooldowns and scores. Hit detection is client-reported for casual play. The older root prototype and Worker entry points are excluded from this deployment.
