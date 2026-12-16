# REALM AR

Mobile-first camera arena beta for 1–4 players. Open in Safari or Chrome over HTTPS, use landscape, and remain stationary in a clear space. Camera and motion permissions are optional for drones. Frames are processed locally. Room codes, nicknames, actions and game state go to the server. Rooms expire after one hour and are purged on later room creation.

## Play

- Solo practice is a 60-second drone challenge. Drag or rotate to aim. Hold Fire, use Reload and tap Shield to block incoming pulses. Desktop shortcuts are Space, R and S.
- Create a room and share the code or QR invite. Each participant should enable the camera or select simulation before the host starts. Drone duel uses moving avatars and respawns. Last standing gives each player one life. Ties use remaining HP for duels and KOs for last standing.
- Badge duel uses a different printed QR marker per player from the lobby. Put each marker on a stationary surface and face it toward other cameras. The decoder reads one visible marker at a time. No face or body recognition, depth sensing or persistent world mapping.

## Run

Use Node 22.13+ or 24. Run npm ci, then npm run dev and open http://127.0.0.1:3000. Local rooms live in memory. npm test runs room integration tests. npm run build generates a single Cloudflare Worker bundle and npm run validate checks its exports. The deployed Worker needs a D1 binding named DB with drizzle/0000_rooms.sql applied. The build uses .openai/hosting.json when supplied by Sites, otherwise a blank local manifest.

## Beta limits

The server validates membership, health, cooldowns, timing and scores. Client-side hit reports are trusted. The client uses frequent HTTP polling and optimistic concurrency, so latency varies. Use private friend matches. Before a public competitive launch, add abuse controls, anti-cheat, reconnect persistence, load testing and a wider physical device test matrix. The original energy effects simulate projectiles visually and use instant hit checks.

Three.js, jsQR, qrcode-generator and Fontsource assets are bundled during build. See the respective package licenses in node_modules. No reference footage is distributed.
