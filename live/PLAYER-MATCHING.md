# REALM AR · How to keep the right player in view

Research and engineering plan, 17 December 2026

## What the published material supports

| Area | Finding | Implication for REALM |
| --- | --- | --- |
| Match setup | The [Light Wars AR guide](https://lightwarsar.com/how-to-play/) describes a host, nearby discovery or a room code, camera and motion access, up to four in free-for-all and six in teams. Its [store listing](https://apps.apple.com/us/app/light-wars-ar-laser-tag-party/id6508168951) describes a private server room and an internet connection. | Network membership establishes who can take part. A server seat alone says nothing about who occupies a pixel. Keep the two-player limit until every extra seat can be distinguished. |
| Sensing | The developer’s [privacy policy, sections 2.2–2.4](https://lightwarsar.com/privacy-policy/) describes local image processing, motion and compass input, active location use, optional depth and nearby signals, estimated person positions and distances, body landmarks and coarse clothing color counts for the chest and legs. | Body detection, association with a player and checking a hit are separate problems. A person detector alone solves only the first. |
| Association | The same policy describes a short-lived local color summary, a similarity score sent to the server and optional research diagnostics. It gives no exact matching equations, model weights, device-specific fallbacks, or measured accuracy for bystanders and peeks. | Keep a temporary reference in memory on the observing phone. Use no persistent identity database or facial comparison. Send neither colors nor images. Never infer a guarantee of correct recognition from marketing. |
| Feel | [Version history](https://apps.apple.com/ae/app/light-wars-ar-laser-tag-party/id6508168951) describes revisions to recoil, optics, hand placement, tracers, sound, hit fairness and thermal behavior. | Sample independently of weapon rendering. Use the same projected aim point for feedback and scoring. Keep weapon cadence while vision catches up. |
| Location | [GPS.gov](https://www.gps.gov/gps-accuracy) reports a typical smartphone error radius around 4.9 metres under open sky, worse near obstructions. [Browser location accuracy](https://developer.mozilla.org/en-US/docs/Web/API/GeolocationCoordinates/accuracy) is reported in metres. A phone position cannot tell whether a sleeve is visible around a corner. | Skip the location prompt. Use the image for line of sight. A shared spatial map would need calibration and uncertainty bounds before it could even help. |
| Occlusion | [MediaPipe’s landscape segmenter](https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter) separates foreground people from background. It assigns no player IDs. [WebXR depth](https://developer.mozilla.org/en-US/docs/Web/API/XRCPUDepthInformation/getDepthInMeters) has limited availability. | Use the camera image and a local model. Treat the mask as an estimate, keep holes, and check the current image at shot time. |

This is a study of public documentation. The developer has not disclosed the exact vision pipeline in the sources above. The following design is specific to REALM.

## Fault in the earlier release

When a friend went behind a wall and a spectator stepped into view, a valid single-person observation was sufficient to send the other seat’s ID. A second problem was that a strong torso skipped segmentation. A guessed torso could cover the wall while a small visible sleeve might fail the landmark thresholds. Enlarging the target or keeping the old coordinates would make both problems worse.

## Implementation order

1. **Pair before play.** Start each round with both cameras ready. Center the consenting friend’s top, wait for several stable observations and confirm the named player on each phone. Keep the countdown stopped during setup. Repeat the same step in one-phone Friend practice. Let Plates run independently.
2. **Bind the round.** Require both confirmations against the current roster. Invalidate them on a replacement or rematch. Keep the clothing reference fixed for the round, including worker restarts. A new person entering alone must never automatically become the reference.
3. **Test the current view.** Compare visible colors with the reference inside human regions. Partition separate people, suppress ambiguous matches and reject mismatches. Require actual nearby supporting pixels. Use a tighter crop of the original camera image at the reticle when the full view misses a small exposure. Map detections back into the same landscape coordinates. Keep background and gaps outside the hit mask.
4. **Check each shot.** Require a fresh result and matching live pixels under the recoil-adjusted reticle. In multiplayer validate round, target, observation age, shield, health, sequence, ammunition and rate on the server. Allow unconfirmed shots to spend ammo with no damage. Never reuse a marker through cover.
5. **Test before release.** Exercise replacement players, ambiguous matches, a passerby alone, occlusions on each side, stale observations, slow workers, reconnects, exit, rematches and ordinary ammo behavior. Check the built files on Vercel.

## Browser test results

In a local two-client Chromium duel we fed simulated rear cameras from MediaPipe test photos ([source A](https://storage.googleapis.com/mediapipe-assets/pose.jpg) and [source B](https://storage.googleapis.com/mediapipe-assets/male_full_height_hands.jpg)). Rectangles simulated cover on either side. For this run the 3D weapon layer was disabled to isolate vision and networking. The real pose worker and local WebSocket server ran. We inspected the outgoing fire packets and the second player's health.

| Test view | Result in this run |
| --- | --- |
| Player at the start and after reappearing | Both shots scored. |
| Different person alone, changed shirt, empty scene | All three shots missed. |
| Left, right and narrower partial exposure | Three hits. The narrow view used the center crop. |
| Sight on the wall next to visible fabric | Miss. |
| Smallest fabric strip | Missed the intended player. |
| Two people with similar dark clothing | Unresolved. No damage. |

The five successful hits took the other player's health from 100 to 0. The server also required a new confirmation after a rescan. This small fixture set was used during tuning and cannot measure general accuracy. The repeatable source tests use synthetic masks and colors. Keep the photos out of the game bundle.

A separate stress run with software WebGL rendering on the shooting client registered the left and right exposures, but missed the narrow and smallest exposures and an initial clear shot. No stand-in or wall shot was sent as a hit. These tests used synthetic camera feeds. They do not establish performance on a phone. The rendering fallback now also reuses idle weapon frames when graphics are overloaded.

## Field acceptance

Use two consenting players in a private, clear area and an optional consenting test participant as a stand-in. Stop play if anyone else enters. Use distinct tops. For each phone, record correct tags, missed exposures and false tags separately.

| Scenario | Expected outcome |
| --- | --- |
| Friend moves away and a differently dressed stand-in occupies the same spot | Firing still uses ammo. No rival label or damage. |
| Friend and stand-in are visible separately | Only a uniquely matched region can score. Overlaps or competing matches may be rejected. |
| Friend leans out from the left and right after full cover | Reacquire visible matching fabric. Aim on the adjacent wall and the shot should miss. |
| Empty view, app switch, stalled inference | No saved hitbox. Reacquire after fresh frames. |
| Same or very similar shirts, mixed lighting, mirrors | Treat as a limitation. Change tops or clear the area if confusion occurs. |
| Room changes during setup or a rematch starts | Both players must confirm again. |

Before claiming device-wide reliability, repeat with different Android and iOS cameras, light levels, viewing distances and backgrounds. Record time to reacquire and false tags per attempt. A visual match is probabilistic. This design cannot prove who is wearing a shirt, see through a wall, establish line of sight from GPS, or prevent a modified client from lying about a camera observation.
