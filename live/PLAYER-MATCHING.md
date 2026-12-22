# REALM AR · How to keep the right player in view

Research from 17 December 2026, updated 19 December 2026

## Playing through brief occlusion

Face + body uses two recent, unambiguous face observations with a connected body mask to start following a player. Amber **TRACK** means a previously seen detail remains visible. Aim at the actual visible pixels. If tracking drops, get the face back into view. The local worker compares texture and movement, so a shirt color or a previously occupied location cannot start a match. See [model details](MODEL.md) for limits.

## What the published material supports

| Area | Finding | Implication for REALM |
| --- | --- | --- |
| Match setup | The [Light Wars AR guide](https://lightwarsar.com/how-to-play/) describes a host, nearby discovery or a room code, camera and motion access, up to four in free-for-all and six in teams. Its [store listing](https://apps.apple.com/us/app/light-wars-ar-laser-tag-party/id6508168951) describes a private server room and an internet connection. | Network membership establishes who can take part. A server seat alone says nothing about who occupies a pixel. Bind each visible match to its own seat and prohibit friendly fire. |
| Sensing | The developer’s [privacy policy, sections 2.2–2.4](https://lightwarsar.com/privacy-policy/) describes local image processing, motion and compass input, active location use, optional depth and nearby signals, estimated person positions and distances, body landmarks and coarse clothing color counts for the chest and legs. | Body detection, association with a player and checking a hit are separate problems. A person detector alone solves only the first. |
| Association | The same policy describes a short-lived local color summary, a similarity score sent to the server and optional research diagnostics. It gives no exact matching equations, model weights, device-specific fallbacks, or measured accuracy for bystanders and peeks. | Light Wars AR explicitly excludes facial geometry. REALM uses its own opt-in on-device face comparison to support same-color outfits and head-only peeks. No face data is sent to a server. |
| Feel | [Version history](https://apps.apple.com/ae/app/light-wars-ar-laser-tag-party/id6508168951) describes revisions to recoil, optics, hand placement, tracers, sound, hit fairness and thermal behavior. | Sample independently of weapon rendering. Use the same projected aim point for feedback and scoring. Keep weapon cadence while vision catches up. |
| Location | [GPS.gov](https://www.gps.gov/gps-accuracy) reports a typical smartphone error radius around 4.9 metres under open sky, worse near obstructions. [Browser location accuracy](https://developer.mozilla.org/en-US/docs/Web/API/GeolocationCoordinates/accuracy) is reported in metres. A phone position cannot tell whether a sleeve is visible around a corner. | Offer a separate opt-in proximity check. Only suppress distant matches when both readings clear the uncertainty test. Require the image for line of sight. |
| Occlusion | [MediaPipe’s landscape segmenter](https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter) separates foreground people from background. It assigns no player IDs. [WebXR depth](https://developer.mozilla.org/en-US/docs/Web/API/XRCPUDepthInformation/getDepthInMeters) has limited availability. | Use the camera image and a local model. Treat the mask as an estimate, keep holes, and check the current image at shot time. |

This is a study of public documentation. The developer has not disclosed the exact vision pipeline in the sources above. The following design is specific to REALM.

## Why shirt matching failed

A similar shirt could act like the linked player, particularly when only the bystander remained on screen. A visible face without the sampled shirt could never score. A phone coordinate would not resolve those pixels or show which side of an obstacle was visible.

## Implementation

1. Everyone opts in. The host locks the roster. Each participant in turn tilts their head as prompted and returns upright while the other phones link that person. The roster is limited to six. A replacement or a return to the lobby resets the links.
2. Each camera compares its new observations with separate local references. A single face must match one seat unambiguously. The sight selects a visible target. Team, HP and shield rules apply on the server. The game cannot prove the person who follows the cue owns that phone.
3. An inner face region can register without a torso. A second worker estimates visible body pixels on that same frame. Ambiguous matches and missing observations suppress damage. A wall is never filled in using the last known position. See [model details](MODEL.md) for thresholds and fallback behavior.
4. The trigger stays responsive while searching. Live image checks at the face or tracked detail and the sight guard against changes during inference. The room server enforces membership, the current roster and round, health, shield, age, cadence and ammunition. Hits are client-reported.
5. Clear the reference at round end, on rescan, on player replacement or on leaving. Never add the reference to room messages, browser storage or analytics.

6. A recently matched face can guide one of the alternating detail searches for 1.1 seconds when both the full frame and foreground pass are empty. Recheck the new frame against the original reference. The previous rectangle can never authorize damage.
7. Reserve each shot at launch, resample its projected point at arrival, then check the same seat again. See [the implementation plan](ARENA-PLAN.md) for timing and the optional outdoor check.

## Room recovery and shot timing

The active client is `live/public/client.js`. Each phone runs its own rear camera, local detector and weapon overlay. The WebSocket endpoint in `api/ws.js` uses `live/src/arena.js` for rooms and `live/src/logic.js` for rules. A host creates a room and every other phone joins that code on the same service. In-memory rooms are confined to one server instance. Separate instances need the existing shared room store.

The lobby names the players still waiting for camera readiness. If camera permission or model loading finishes while offline, the client resends readiness after resuming its original seat. Unanswered WebSocket pings stop the server from keeping a disconnected seat alive indefinitely. A reconnect without the original seat fails. A page reload loses the in-memory session key and local identity references. The host may need to reopen the lobby. Hand signals must be repeated after a tracking reset.

Previously a worker could discard every match except the one closest to screen center. Recoil and camera movement can put the shot on a different player. A delayed timer could also sample a much later view or reuse launch evidence. The updated multiplayer bullet path works as follows.

1. Select a single visible mask or badge polygon at the pre-recoil shot point. Reject overlapping candidates. Reserve a shot against that seat with its weapon and range band. A trigger pull without a usable target consumes ammunition without reserving damage.
2. Use the weapon’s game travel time and a small downward acceleration of 0.85 viewport heights per second squared. The tracer and collision share the same endpoint. Scene motion adjusts its screen projection. Later recoil cannot steer it. Only the estimated target plane has a collision test. This deliberately excludes leading a player who was outside the shot at launch.
3. Check a newer camera frame within 50 ms of the local deadline. Reuse a scan of that frame if available. A busy detector can hold one extra local crop for inference. Drop excess requests that need another frame. A failed match, lost identity, wrong seat, overlap, expired result or missing frame cannot confirm damage. Movement is measured from the new visible region. There is no extrapolation across missing observations.
4. The server starts its timer on receipt of the launch, buffers early confirmations, and accepts at most one matching impact up to 550 ms after its deadline. It checks the round, roster, team, life and tracking age. Shield coverage uses the server’s scheduled arrival time. Damage is committed in message order. A death or round end can invalidate an outstanding shot. There is no rewind of the entire match.

The times and drop are game tuning. Browser playback counters and media time approximate frame availability. Neither supplies precise sensor exposure time or physical distance. The tracker can miss a person, confuse identities, drift with a pan or merge foreground pixels. Movement between frames, long inference and asymmetric network delay can produce missed or disputed hits. No shared 3D map, measured depth or wall geometry is available. The room trusts client reports of what was visible.

Pixels, masks and face references stay on the observing phone. The shot messages carry seat, sequence, round, roster, timing band and observation age as applicable. The separate optional outdoor check sends a rounded location only when opted in. It can veto a hit and cannot establish identity.

Run `node live/tests/collision.mjs` for a dependency-free simulation with synthetic masks and a controlled clock. For field validation, use two phones and then a third. Check the code and invite, concurrent camera readiness, interruption during permission, host migration, reconnect, rematch and each player’s independent view. Repeat with hand signals, face links and printed badges. Have one opponent sidestep during a burst while the other crosses behind. Compare the name on confirmed damage with HP on all screens. Check cover, allies, shield expiry, stationary and panning aim, and weak connections. Check safe-area spacing, sustained fire, empty and partial reloads, heat and battery on both iOS and Android. These checks need actual devices.

## Wrong-player damage check

In Hand signal mode, two similar hands can pass between scans without overlapping in either image. If the apparent position match disagrees with the palm texture and a nearby hand matches that texture, the camera drops the competing links. Repeat both signals to link again. A separate clear hand stays playable. Pixels shared with an unlinked hand are excluded. For 1.4 seconds after seeing multiple hands, the camera uses hand pixels alone to avoid assigning a merged body to the last visible hand. Older observations must pass the inner and surrounding palm checks for each target.

The tests in `live/tests/hands.mjs` and `live/tests/collision.mjs` use synthetic observations. They cannot establish what happened in the reported match. Similar or poorly lit hands can still trade places without producing a detectable conflict.

**Pending field check** — Use three consenting players on separate phones running the same build. Note the tracking mode, call signs and starting HP. Use free-for-all with shields off, then repeat in teams with an ally crossing the shot.

1. Have both opponents signal to the shooter. Fire single shots at each in turn, then pan while firing a burst. Compare the intended player, the name shown on confirmed damage and the HP changes on all three phones.
2. Cross slowly, then quickly between scans. Briefly hide one hand, then both. Try a shared silhouette and an unlinked hand over the sight. Ambiguous shots should do no damage. Repeat signals after a lost link and switch sides.
3. Rotate the shooter. With a fourth phone, keep one target clear while the other two overlap. Verify the clear player alone can take damage. Record misses separately from wrong-player damage. Any HP loss on the wrong phone fails the check.

## Earlier multiplayer validation

The current tests exercise room capacity, host-only settings, a synchronized timer, six concurrent shooters, target identity, protected teammates, full-team swaps, one-life elimination, three-second respawns, host migration, disconnect, rejoin and rematch. The same room test ran on one in-memory server and two local server instances sharing Redis.

Browser checks use Chromium and simulated camera input. Scenes use stock portraits, colored patches, cover and a directed movement in the input feed. No camera images are published. One camera client linked two simulated opponents, registered separate eliminations and reopened the lobby. A separate run verified the player’s own elimination and standings. Checks at 640, 740 and 844 pixels wide covered the six-player lobby. Automated results do not measure real-world accuracy. Three camera tabs on the same test machine overloaded it and one renderer crashed. The individual camera and multiplayer server checks have different resource requirements.

On 17 December, six scripted WebSocket clients joined the public Vercel deployment. In one-life mode the host changed seven minutes to four. All six landed a hit, then one player was eliminated with five still active. A second six-client test ran a full one-minute team round. The server recorded a knockout, restored the player with protection, ended the match 1–0 and reset all six seats. These clients sent scripted link acknowledgements and hit events. The live service reported in-memory storage. A long match crossing a server restart remains unverified.

### Follow-up on 18 December

- Model startup now overlaps the camera prompt. The identity checks run before and after a tilt. Intermediate frames use landmarks alone. Each observer reports when the face is centered and again when the tilt registers, so the player knows when to start and stop moving.
- On the same three cropped test portraits with simulated head angles, the earlier build enrolled only one within 22 observations per face. The revised build enrolled three in five to six observations each. A scripted sequence with three face sizes per portrait and six observations per size matched the correct seat on 53 of 54 frames. One small face was initially missed and recovered in the following frame. These numbers describe a small regression test, not an accuracy estimate.
- Two Chromium pages used separate local servers backed by one Redis database, with a simulated camera stream on each. They completed both tilt directions across two runs. The observed setup times were about 0.9–1.25 seconds per turn after loading, with scripted movement and no human reaction time. Bursts on a bystander and a wall caused no damage. The correct player was eliminated and respawned. The test disabled the weapon renderer to isolate camera and network behavior.
- A six-seat test stopped two server instances at once and moved all six connections to a fresh third server. One early run failed during concurrent reconnection. The server now shares one pending room subscription among arriving connections. Three consecutive runs passed after this change. The test checks the clock, player seats, completed links, live combat, ammunition, reloading and exit. Run it locally using the TEST_REDIS_URL instructions in the README.

## Remaining issues players may notice

- **Linking takes time.** Each person gets one turn. If one camera misses a turn, keep the phone level and repeat the head tilt. The host can go back to the lobby. A bystander imitating the challenge, animated replay or moving photo can still fool it. Ask everyone in view for consent.
- **Initial identification needs a readable face.** A phone across the eyes, the back of a head or a hand alone cannot reliably identify a player. A brief peek can occur between camera checks. Dim light and rapid movement reduce reliability.
- **Coverage varies.** A slow or unsupported segmentation worker leaves face-only scoring. The mask may miss limbs or merge people. Only one target is scored per shot. The game never uses a stored location to award damage through a wall.
- **First use takes time.** The face scripts, weights and selected WASM runtime total about 8.5 MB before compression. The optional body pass can load about 11 MB more after linking. Pinned models and runtime files have a seven-day browser cache policy. Browser storage pressure can evict them.
- **Room reliability depends on hosting.** Without Redis, separate function instances cannot share a room. Long matches need reconnect support across function lifetimes. Configure a Redis connection in Vercel as described in the [README](../README.md).
- **Camera check** is a general detector. Test actual matching in Solo practice → Friend.

## Field acceptance

Repeat on two consenting players’ devices in a clear private area. Real Android and iOS hardware, physical movement, heat and network handover have not been verified in these browser checks.

1. Link in even indoor lighting, with just the intended player facing each camera. Repeat with the same color tops. Verify rescan, cancel, pause, exit and rematch.
2. With consent from everyone in view, have a third person cross the frame and then stand alone while the linked player moves out of sight. Check the remote HP as well as the shooter’s feedback. Any bystander damage is a failure.
3. After a steady view of the linked face and body, hide just the face, then leave a sleeve or hand visible. Check for TRACK, followed by expiry. After complete cover, an isolated hand must not reacquire. Try left, right and above-cover peeks at several distances. Alternate between the exposed region, the wall and empty space. Record the delay to reacquire, missed clear views and any hits on cover.
4. Repeat with the phone close to the face, in dim light and after a few rounds. Background and resume each browser. Check that a replaced player cannot inherit a link.
5. Test the invite from separate mobile networks. Verify that allowed hits and misses change ammunition on both screens and that a full round, exit and rematch finish cleanly.
