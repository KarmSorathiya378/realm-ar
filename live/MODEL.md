# On-device player tracking

## Which models run

| Mode | Camera analysis | Scoring |
| --- | --- | --- |
| Plates | Scene motion and brightness | Moving game targets |
| Camera check | PoseNet, with optional segmentation | Preview only |
| Friend and multiplayer | Local face comparison and optional segmentation | Visible regions associated with the linked face |

In multiplayer the app waits for all players to opt in before it sends camera frames to their own local workers. In Friend practice the device owner must obtain consent from their friend before starting. When others enter the scene, the comparison can process their faces too. Play privately. This is a biometric comparison for a short game session. Do not use it for authentication.

## Pipeline

1. Each browser samples the same crop its rear camera displays. The tracker allows one outstanding job. The worker runs Tiny Face Detector, a 68-point landmark model and a 128-value face descriptor using a single-threaded TensorFlow.js WASM backend. A fallback center crop helps with a small subject after a full-view miss.
2. The host locks the roster after everyone opts in. One participant at a time receives a random left or right head tilt cue. Observers first need four centered upright observations over at least 510 ms. They then need two frames with a directed roll of at least 10 degrees and two upright frames after the tilt. Tilt frames supply movement evidence within a limited position and size range. The neutral face must match the initial reference on return. If the detector misses during the tilt, the worker retries a cropped, rotated view and maps the angle back to camera coordinates. This is a challenge for a casual game, not proof of liveness.
3. Each observing phone keeps a separate fixed reference per other seat. Already linked faces are rejected during setup. During play, up to two detections nearest the horizontal sight position receive full descriptors per frame. Other detected heads still restrict body masks. The closest descriptor must be within 0.48 Euclidean distance with at least a 0.085 margin against competitors. A face matching several seats, or several plausible faces for one seat, cannot win that association. The closest eligible match to the sight is selected. These are tuning parameters, not accuracy figures.
4. Eye and mouth landmarks define a small inner face region. The optional person mask can add contiguous body pixels near and below the identified face. Separate regions and mask holes remain excluded. A shared foreground component containing two faces cannot add a torso. Without a usable body model, the HUD indicates **Face only**. There is no inferred body behind a wall.
5. A shot must pass the recoil-adjusted sight test and compare fresh 11 × 11 samples of both the face and the sight against the source frame. After 275 ms stricter image checks apply. A result older than 480 ms cannot score even with an unchanged picture. The client reports elapsed time since browser sampling. Camera hardware and network delay are extra. The server validates reported age, current room seats, roster, round and game rules. It cannot independently verify the camera or an altered client.
6. On slower devices, the game performs fewer fallback searches and keeps the face input at the same resolution used during setup. Repeated severe delays, a worker error or a 3.5-second stall can restart the worker. After linking, an optional worker warms up and runs body segmentation in parallel on the same frame. This defers the larger download until play. If segmentation is missing or more than 25 ms behind the face comparison, only the face can score. The body worker retries up to twice after a failure. Browsers without nested workers or OffscreenCanvas can still use face matching. The app discards old observations on pause, rotation and backgrounding. Rescan, a roster change, results and exit drop the temporary reference. In-flight results from earlier scans are ignored.

The browser caches model assets. The app does not write face references or camera frames to storage or put them in room messages. Game settings, call sign and local high scores can persist. The server receives room and combat events, including the selected opponent seat and observation age. There is no photo upload or server-side identity gallery.

## Models

- [Vladmandic face-api](https://github.com/vladmandic/face-api) 1.7.15 and [TensorFlow.js WASM](https://github.com/tensorflow/tfjs/tree/master/tfjs-backend-wasm) 4.22.0. The build copies pinned weights, manifests, scripts and runtime files onto the same origin. License texts are included in the build.
- TensorFlow PoseNet MobileNet V1 0.75, stride 16, two-byte quantized [graph](https://storage.googleapis.com/tfjs-models/savedmodel/posenet/mobilenet/quant2/075/model-stride16.json) and [weights](https://storage.googleapis.com/tfjs-models/savedmodel/posenet/mobilenet/quant2/075/group1-shard1of1.bin), stored as pose75.json and pose75.bin.
- The original 0.50 [graph](https://storage.googleapis.com/tfjs-models/savedmodel/posenet/mobilenet/quant2/050/model-stride16.json) and [weights](https://storage.googleapis.com/tfjs-models/savedmodel/posenet/mobilenet/quant2/050/group1-shard1of1.bin) are served as posenet.json and posenet.bin. The worker switches to them after repeated slow predictions or if the larger model fails to load. The matrix kernel uses WebAssembly SIMD when available, with a JavaScript fallback.
- Google [MediaPipe Selfie Segmenter landscape](https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter_landscape/float16/1/selfie_segmenter_landscape.tflite) is stored as segment.tflite. The build bundles the pinned MediaPipe Tasks Vision runtime and serves its WebAssembly files locally. The runtime loads one of the two WASM variants depending on browser support. This adds a download on the first tracked session. Plates mode does not load the detector.
- [PoseNet source](https://github.com/tensorflow/tfjs-models/tree/master/pose-detection/src/posenet), [MediaPipe source](https://github.com/google-ai-edge/mediapipe) and the [Apache 2.0 license](LICENSE-posenet.txt).

## Checks

Run `npm test` and `npm run build` from the repository root. Follow the [field checks](PLAYER-MATCHING.md#field-acceptance) in landscape. Test on actual phones because inference speed and lighting vary.
