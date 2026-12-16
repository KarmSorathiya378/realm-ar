# REALM AR

[Play on Higgsfield](https://realm-ar.higgsfield.app)

The current WebSocket game is in **live/**. The root project is the earlier HTTP implementation, retained for development history. The live game has no dependency on ChatGPT Sites.

## Play
Open in a mobile browser over HTTPS. Stay stationary in a clear space. In Solo practice choose camera or simulation, then turn the phone or drag to aim. Hold fire for a burst, tap shield to block incoming pulses and reload to refill 16 shots. Desktop shortcuts are Space, S and R.

For multiplayer, create a room, send an invite or share the six-character code. Each person chooses camera or simulation before the host starts. Drone Duel has respawns, Last Standing has one life and Badge Duel tracks one printed rival QR marker at a time. Print each marker from its own lobby and place it on a stationary surface. Use only game markers with consenting friends. A dropped socket reconnects automatically while the page stays open.

## Development
The live folder mirrors the deployed client, game logic and room controller with a portable Worker entry point. Run node live/tests/rules.mjs to exercise all three rule sets. To serve with Cloudflare Wrangler, change directory to live and run wrangler dev. The marketplace cover is hosted on the production game. The existing browser engine contains Three.js, jsQR, qrcode-generator and the original rig from src/rig.js. Browser assets are bundled locally, camera frames stay on-device.

## Limits
Drone location is a game simulation relative to each camera. No physical person tracking or room mesh. Hit selection is client reported. The server checks membership, targets, timers, damage, cooldowns and results. Designed for casual play, without ranked anti-cheat. Nicknames and room state are shared with participants. No microphone or GPS access.
