# REALM AR · How to keep the right player in view

Research and engineering plan, 17 December 2026

## What the published material supports

| Area | Finding | Implication for REALM |
| --- | --- | --- |
| Match setup | The [Light Wars AR guide](https://lightwarsar.com/how-to-play/) describes a host, nearby discovery or a room code, camera and motion access, up to four in free-for-all and six in teams. Its [store listing](https://apps.apple.com/us/app/light-wars-ar-laser-tag-party/id6508168951) describes a private server room and an internet connection. | Network membership establishes who can take part. A server seat alone says nothing about who occupies a pixel. Keep the two-player limit until every extra seat can be distinguished. |
| Sensing | The developer’s [privacy policy, sections 2.2–2.4](https://lightwarsar.com/privacy-policy/) describes local image processing, motion and compass input, active location use, optional depth and nearby signals, estimated person positions and distances, body landmarks and coarse clothing color counts for the chest and legs. | Body detection, association with a player and checking a hit are separate problems. A person detector alone solves only the first. |
| Association | The same policy describes a short-lived local color summary, a similarity score sent to the server and optional research diagnostics. It gives no exact matching equations, model weights, device-specific fallbacks, or measured accuracy for bystanders and peeks. | Light Wars AR explicitly excludes facial geometry. REALM uses its own opt-in on-device face comparison to support same-color outfits and head-only peeks. No face data is sent to a server. |
| Feel | [Version history](https://apps.apple.com/ae/app/light-wars-ar-laser-tag-party/id6508168951) describes revisions to recoil, optics, hand placement, tracers, sound, hit fairness and thermal behavior. | Sample independently of weapon rendering. Use the same projected aim point for feedback and scoring. Keep weapon cadence while vision catches up. |
| Location | [GPS.gov](https://www.gps.gov/gps-accuracy) reports a typical smartphone error radius around 4.9 metres under open sky, worse near obstructions. [Browser location accuracy](https://developer.mozilla.org/en-US/docs/Web/API/GeolocationCoordinates/accuracy) is reported in metres. A phone position cannot tell whether a sleeve is visible around a corner. | Skip the location prompt. Use the image for line of sight. A shared spatial map would need calibration and uncertainty bounds before it could even help. |
| Occlusion | [MediaPipe’s landscape segmenter](https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter) separates foreground people from background. It assigns no player IDs. [WebXR depth](https://developer.mozilla.org/en-US/docs/Web/API/XRCPUDepthInformation/getDepthInMeters) has limited availability. | Use the camera image and a local model. Treat the mask as an estimate, keep holes, and check the current image at shot time. |

This is a study of public documentation. The developer has not disclosed the exact vision pipeline in the sources above. The following design is specific to REALM.

## Why shirt matching failed

A similar shirt could act like the linked player, particularly when only the bystander remained on screen. A visible face without the sampled shirt could never score. A phone coordinate would not resolve those pixels or show which side of an obstacle was visible.

## Implementation

1. Both players agree to local face matching. On each phone only one face should be in view during setup. The first stable, centered face becomes the reference for this round. The host can start when both clients report a link. Friend practice starts automatically. Anyone who linked the wrong person should rescan before starting or exit and restart practice.
2. Each camera compares new faces to its fixed reference, including when someone reappears after cover. The room has two seats. The app cannot prove that the person in front of the camera owns the other seat.
3. An inner face region can register without a torso. A second worker estimates visible body pixels on that same frame. Ambiguous matches and missing observations suppress damage. A wall is never filled in using the last known position. See [model details](MODEL.md) for thresholds and fallback behavior.
4. The trigger stays responsive while searching. Live image checks at the face and the sight guard against changes during inference. The room server enforces membership, the current roster and round, health, shield, age, cadence and ammunition. Hits are client-reported.
5. Clear the reference at round end, on rescan, on player replacement or on leaving. Never add the reference to room messages, browser storage or analytics.

## Browser test results

These are engineering checks on 17 December 2026. They used Chromium with real matching models, local game servers and simulated rear-camera streams. Two stock portraits were drawn over matching red clothing patches. For a peek, a solid block covered the body. The smaller view used a scaled portrait. Two copies of a single face tested ambiguity. No camera images are included in this repository. These are controlled checks, not an estimate of accuracy in the field.

| Check | Observed result |
| --- | --- |
| One-phone Friend practice | In an 11-shot sequence, six expected tags and five expected misses. Both the bystander alone and a centered bystander with the linked face to one side scored zero. Swapping their positions registered the linked player. |
| Two browser clients in one shared room | Create, join, opt in, auto-link, rescan, host start, countdown and exit worked. The two-client test used the low-graphics path with camera inference enabled. |
| Eight multiplayer shots | Four tags for the linked face, peek, torso and small face. Four misses for the same-color bystander, covered torso, blank wall and duplicate face. The target ended at 20 HP. The firing player had 22 rounds. |
| UI at 640 × 320, 740 × 360 and 844 × 390 | The create and join dialogs originally overflowed by 27 pixels on the shortest view. With the fields side by side the measured overflow was zero. Home, Friend settings, room forms, lobby, linked screen and gameplay controls passed bounds and center-tap checks. |
| Slow tracking | Early runs lost valid tags between frames. One slow model startup could also break body scoring. Added an extra live comparison for steady views and separated body inference from face matching. The eight-shot result above is from the rerun. |
| 3D rendering under load | An initial run with software WebGL missed a torso shot while the body mask was late. Reducing idle weapon redraws let the next run score all six expected hits and reject all five misses. The tracker still had some face-only frames. |
| Automated checks | The production build and all seven test scripts passed, including backgrounding, stale frames, worker recovery, wrong roster, rematch, shooting, reloading and reconnect. |

## Remaining issues players may notice

- **First link can be wrong.** A passerby alone in the guide during setup could be linked. Keep only your friend in view. A photograph, reflection or lookalike can also fool the model. There is no liveness or ownership check.
- **A face must remain readable.** A phone covering the face, the back of a head, hair alone or a hand through a doorway may produce no tag. A very short peek can occur between frames. Poor light, movement, camera noise and distance reduce reliability.
- **Body coverage varies.** A slow or unsupported segmentation worker leaves face-only scoring. The mask can miss limbs, join nearby people or spill onto an obstacle. There is no depth map. The HUD uses a face-only label when the body model is unavailable.
- **First use takes time.** The face scripts, weights and selected WASM runtime total about 8.5 MB before compression. The optional body pass can load about 11 MB more. Low-memory phones may warm up, throttle or lose camera access.
- **Room reliability depends on hosting.** Without Redis, players routed to different function instances may see a missing room. A fresh room can help. For deployment configuration see the [README](../README.md).
- **Camera check and Friend do different things.** Camera check detects people in general. To check player-specific scoring with one phone, choose Solo practice → Friend.

## Field acceptance

Repeat on two consenting players’ devices in a clear private area. Real Android and iOS hardware, physical movement, heat and network handover have not been verified in these browser checks.

1. Link in even indoor lighting, with just the intended player facing each camera. Repeat with the same color tops. Verify rescan, cancel, pause, exit and rematch.
2. With consent from everyone in view, have a third person cross the frame and then stand alone while the linked player moves out of sight. Check the remote HP as well as the shooter’s feedback. Any bystander damage is a failure.
3. Try left, right and above-cover peeks at several distances. Alternate between the exposed region, the wall and empty space. Record the delay to reacquire, missed clear views and any hits on cover.
4. Repeat with the phone close to the face, in dim light and after a few rounds. Background and resume each browser. Check that a replaced player cannot inherit a link.
5. Test the invite from separate mobile networks. Verify that allowed hits and misses change ammunition on both screens and that a full round, exit and rematch finish cleanly.
