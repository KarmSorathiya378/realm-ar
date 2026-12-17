# On-device player tracking

## Which models run

| Mode | Camera analysis | Scoring |
| --- | --- | --- |
| Plates | Scene motion and brightness | Moving game targets |
| Camera check | PoseNet, with optional segmentation | Preview only |
| Friend and multiplayer | Local face comparison and optional segmentation | Visible regions associated with the linked face |

In a duel the app waits for both clients to opt in before it sends camera frames to their own local workers. In Friend practice the device owner must obtain consent from their friend before starting. When others enter the scene, the comparison can process their faces too. Play privately. This is a biometric comparison for a short game session. Do not use it for authentication.

## Pipeline

1. Each browser samples the same crop its rear camera displays. The tracker allows one outstanding job. The worker runs Tiny Face Detector, a 68-point landmark model and a 128-value face descriptor using a single-threaded TensorFlow.js WASM backend. A fallback center crop helps with a small subject after a full-view miss.
2. A single centered face must pass the size, confidence, position and consistency tests for at least four observations spanning at least 510 ms. The app keeps the first stable reference fixed. It never updates that reference from later bystanders. No shirt sample, GPS or printed marker is needed. A room code only connects devices.
3. During a round the closest descriptor must be within 0.48 Euclidean distance, with a margin of at least 0.085 over a second face. Two plausible matches, overlapping heads, more than two detected faces and invalid measurements suppress scoring. These parameters are tuning choices, not a measured accuracy rate.
4. Eye and mouth landmarks define a small inner face region. The optional person mask can add contiguous body pixels near and below the identified face. Separate regions and mask holes remain excluded. A shared foreground component containing two faces cannot add a torso. Without a usable body model, the HUD indicates **Face only**. There is no inferred body behind a wall.
5. A shot must pass the recoil-adjusted sight test and compare fresh 11 × 11 samples of both the face and the sight against the source frame. After 275 ms stricter image checks apply. A result older than 480 ms cannot score even with an unchanged picture. The client reports elapsed time since browser sampling. Camera hardware and network delay are extra. The server validates reported age, current room seats, roster, round and game rules. It cannot independently verify the camera or an altered client.
6. Slow frames reduce the input size. Repeated severe delays, a worker error or a 3.5-second stall can restart the worker. A separate worker warms up and runs segmentation in parallel on the same frame. If segmentation is missing or more than 25 ms behind the face comparison, only the face can score. The body worker retries up to twice after a failure. Browsers without nested workers or OffscreenCanvas can still use face matching. The app discards old observations on pause, rotation and backgrounding. Rescan, a roster change, results and exit drop the temporary reference. In-flight results from earlier scans are ignored.

The browser caches model assets. The app does not write face references or camera frames to storage or put them in room messages. Game settings, call sign and local high scores can persist. The server receives room and combat events, including the selected opponent seat and observation age. There is no photo upload or server-side identity gallery.

## Models

- [Vladmandic face-api](https://github.com/vladmandic/face-api) 1.7.15 and [TensorFlow.js WASM](https://github.com/tensorflow/tfjs/tree/master/tfjs-backend-wasm) 4.22.0. The build copies pinned weights, manifests, scripts and runtime files onto the same origin. License texts are included in the build.
- TensorFlow PoseNet MobileNet V1 0.75, stride 16, two-byte quantized [graph](https://storage.googleapis.com/tfjs-models/savedmodel/posenet/mobilenet/quant2/075/model-stride16.json) and [weights](https://storage.googleapis.com/tfjs-models/savedmodel/posenet/mobilenet/quant2/075/group1-shard1of1.bin), stored as pose75.json and pose75.bin.
- The original 0.50 [graph](https://storage.googleapis.com/tfjs-models/savedmodel/posenet/mobilenet/quant2/050/model-stride16.json) and [weights](https://storage.googleapis.com/tfjs-models/savedmodel/posenet/mobilenet/quant2/050/group1-shard1of1.bin) are served as posenet.json and posenet.bin. The worker switches to them after repeated slow predictions or if the larger model fails to load. The matrix kernel uses WebAssembly SIMD when available, with a JavaScript fallback.
- Google [MediaPipe Selfie Segmenter landscape](https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter_landscape/float16/1/selfie_segmenter_landscape.tflite) is stored as segment.tflite. The build bundles the pinned MediaPipe Tasks Vision runtime and serves its WebAssembly files locally. The runtime loads one of the two WASM variants depending on browser support. This adds a download on the first tracked session. Plates mode does not load the detector.
- [PoseNet source](https://github.com/tensorflow/tfjs-models/tree/master/pose-detection/src/posenet), [MediaPipe source](https://github.com/google-ai-edge/mediapipe) and the [Apache 2.0 license](LICENSE-posenet.txt).

## Checks

Run `npm test` and `npm run build` from the repository root. Follow the [field checks](PLAYER-MATCHING.md#field-acceptance) in landscape. Test on actual phones because inference speed and lighting vary.
