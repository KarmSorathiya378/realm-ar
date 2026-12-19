# REALM · camera, timing and handling

## 1. Keep the camera in charge of identity

During setup each phone links the other seats individually. In play the camera has to match the linked player or follow a visible patch from a recent match. Only a fresh visible part under the original shot path can count. Keep the two local pixel checks for a hand, torso, face or badge. Recheck at arrival. Losing the link, crossing another person, going behind cover or leaving the screen cancels that hit. An unlinked hand cannot establish identity. The real camera feed remains the entire play space.

## 2. Offer an outdoor proximity check

Each player chooses independently in the lobby or pause menu. Leave it off by default. During visible, connected multiplayer play only, use the [browser location watch](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/watchPosition). Stop on pause, hidden tab, death, disconnect, end or exit. A denied permission, timeout or poor signal leaves camera play available.

Send only a rounded grid cell and uncertainty to the room service. Keep one short-lived value per seat, separate from the room and its public snapshots, with an eight-second maximum lifetime and no application history. Never show coordinates, bearings, trails or a radar. If both phones have recent reliable fixes, reject an obviously distant match after allowing for both error radii, grid rounding and motion. Close people can have overlapping estimates. [GPS.gov](https://www.gps.gov/gps-accuracy) describes typical open-sky error of about 4.9 metres and worse performance around buildings. See also [browser uncertainty](https://developer.mozilla.org/en-US/docs/Web/API/GeolocationCoordinates/accuracy) and [location privacy](https://www.w3.org/TR/geolocation/).

## 3. Separate launch from arrival

- Assign a sequence number, spend ammo, play the report, start the moving slide or bolt and store the pre-recoil screen ray. Use three visual size bands, with a neutral fallback for partial views. The three fictional weapon profiles set flight time in milliseconds. These values tune game feel and do not model real ammunition or reproduce proprietary game internals.
- Keep overlapping flights independent. Move their screen endpoints with camera motion. At arrival sample the live pixels along the original ray and require the same linked seat. A miss spends a round. In practice evaluate moving plates at arrival and preserve the plate identity.
- Reserve the shot on the room server. Check round, roster, team, ammo, cadence, target, age, expiry and shield. Wait out early confirmations before scoring. Consume each flight once. Never accept a second target or a later life for the same shot. Use the existing atomic Redis update so concurrent shooters see the same HP.
- Keep immediate trigger feedback separate from server-confirmed damage. Cancel pending local checks after pauses, disconnects and camera interruptions. Keep the pulse on its separate fuse.

## 4. Improve the first-person view

Refine the existing original Three.js assemblies for the P17, R7 and V9. Use shaped metal edges, recessed details, sight markings, textured grips, camera-matched light and distinct finishes. Coordinate the muzzle flash, timed tracer, case ejection, recoil recovery, empty lock and magazine insertion. Keep the sight clear, the live video stable and the adaptive rendering budget available to the camera workers.

## 5. Verify before and after deployment

1. Test weak, stale, denied, paused, distant and overlapping position samples. Inspect room messages for location leakage.
2. Exercise missed and overlapping shots, premature and duplicate reports, cover, changed targets, shields, death, reloads, moving plates and resets.
3. Run six concurrent WebSocket seats on two servers backed by disposable Redis. Replace both servers and verify reconnects and scores.
4. Inspect landscape renders of all weapons at rest, in sights and during reload. Run two browser cameras against the room service, including an unrelated person, a covered player, partial views and a tracking restart.
5. Compare production files with the build and test the live endpoint. A two-phone outdoor and indoor walk test is still needed to measure real device accuracy, temperature, battery draw and visibility under local lighting.
