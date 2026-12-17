# REALM AR

[Play on Higgsfield](https://realm-ar.higgsfield.app) · [Community listing](https://higgsfield.ai/supercomputer/apps/68908166-59cb-49cf-9ff7-a32858fd9d31/view)

The current WebSocket game lives in **live/**. The older HTTP prototype at the root is kept for development history.

## Play in landscape

1. Stand in a clear, well-lit space with one consenting friend. Turn each phone sideways. If needed, enable auto-rotate. Use **Camera check** to preview the local detector without a room.
2. Choose **Create room**, then copy the invite link and send it to your friend. They can also use **Join room** and enter the six-character code.
3. Both players tap **Enable camera**. The host taps **Start match**. Keep each other's shoulders and hips visible. The name and health bar follow the visible person. No QR code or printed marker is needed.
4. Use the center reticle and tap or hold Fire to tag. Reload refills 16 shots. Shield gives temporary protection. Live Duel includes respawns. Last Standing gives each player one life. Desktop shortcuts are Space, R and S.

## What the camera sees

You see the real camera feed. Tracking runs on your device and the room receives game actions. The game assumes the person in view is the other player. It cannot verify who they are. Keep bystanders and screens out of the frame. If tracking pauses, return to one clearly visible player and allow a moment to reacquire. This mode is for two people in the same space.

## Development

The live folder mirrors the game client, rules and room controller with a portable Worker entry point. From live, run `node tests/pose.mjs` and `node tests/rules.mjs`. Serve locally with `wrangler dev`. Phones require HTTPS for camera access. See [the tracking notes](live/MODEL.md) for the model, license and limitations. The first-person rig is in live/public/view.js. The server checks membership, cooldowns, timestamps, target IDs and scores. Hit detection is client-reported for casual matches.
