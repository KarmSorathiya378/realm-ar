# REALM AR

[Play on Higgsfield](https://realm-ar.higgsfield.app) · [Community listing](https://higgsfield.ai/supercomputer/apps/68908166-59cb-49cf-9ff7-a32858fd9d31/view)

The current WebSocket game lives in **live/**. The older HTTP prototype at the root is kept for development history.

## Play in landscape

Turn your phone sideways and choose a room or practice. If the browser cannot lock orientation, enable auto-rotate. Stay stationary in a clear area. Use the thumb pad or A/D to move your avatar, then drag or turn the phone to aim. Hold Fire for a burst. Reload refills 16 shots and Shield blocks pulses. Desktop shortcuts are Space, R and S.

For multiplayer, share the six-character code or QR invite. Each person chooses camera or simulation before the host starts. Arena Duel has respawns and Last Standing gives you one life. The four players have distinct full-body sprites, names and health bars. Movement is virtual. Position, firing and shields are synchronized with the room server.

Badge Duel tracks one printed marker at a time. Print each player's marker from the lobby and place it on a stationary surface. Camera frames stay on-device. The marker identifies a player slot and does not provide face recognition or body tracking.

## Development

The live folder mirrors the game client, rules and room controller with a portable Worker entry point. Run node live/tests/rules.mjs for game logic checks. To serve with Cloudflare Wrangler, change directory to live and run wrangler dev. The browser runtime includes Three.js, jsQR and qrcode-generator. The active first-person rig is in live/public/view.js. The server validates membership, targets, timestamps, cooldowns, movement and scores. Aim and hit detection are client-reported for casual play.
