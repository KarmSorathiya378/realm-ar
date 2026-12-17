# On-device player tracking

The camera worker sees the same landscape crop as the user. Camera frames, landmarks, masks and the temporary shirt sample stay on the phone. The server receives the player selection, roster, round and reported age of a hit observation. It enforces those conditions and game rules. It cannot verify a modified client’s camera.

## How it works

1. PoseNet estimates landmarks. The game checks shoulders and hips for a torso and groups nearby peaks before testing for multiple people. Partial landmarks can support a region when a player is cropped. Camera check shows this unpaired detection only. It cannot score.
2. For Friend and two-player matches, center the dot on a plain area of the other player’s shirt while their upper body is visible. Three consistent frames give a median sample of brightness and relative color near the dot. The user confirms the player and the live image is checked again. In a duel both phones have to confirm against the current roster before the host can start. A replacement or rematch resets the selection.
3. The stored color stays fixed until the round ends, a rescan or exit. A worker restart preserves it. Each observation compares that reference with clustered pixels inside visible person regions. The optional MediaPipe mask runs even for a complete pose. If unavailable, supported landmarks provide a less precise fallback. Multiple matching regions cause uncertainty. Separate people can be distinguished if a single region matches. No facial comparison, GPS, printed code or depth sensor is required.
4. When the wider image misses a partial view, a second crop covering 29% of the width and 76% of the height is taken from the camera around the sight. It gives a narrow strip of fabric more horizontal samples while keeping vertical context. Each axis maps back independently. A clear nonmatching torso or ambiguous scene blocks a crop override. Only the measured, color-matching pixels can register hits. Background holes remain empty. A sleeve may qualify with enough fabric and human evidence. A head alone, an unrecognized sliver or an old position cannot establish a shirt match.
5. A new match requires two consistent observations. Lost, mismatched or ambiguous frames cannot score. At firing time a shot must intersect the current mask, match the small live patch at the same recoil-adjusted coordinates and have a reported observation age of at most 275 ms. The game allows misses to keep firing normally. Reported age runs from sampling the video and excludes camera hardware delay and network transit.
6. If prediction is consistently slow the tracker can reduce input size. A worker error or 3.5-second stall triggers automatic recovery with a lighter model without segmentation. After two attempts, tap to retry. Slower devices may miss brief peeks.

This is a game estimate and cannot authenticate a person or recover depth. Use different shirt colors in good light. Keep spectators out of the area. A similar shirt, screen, photo or reflection may fool the camera. If the match is unreliable, stop and change the setup.

## Models

- TensorFlow PoseNet MobileNet V1 0.75, stride 16, two-byte quantized [graph](https://storage.googleapis.com/tfjs-models/savedmodel/posenet/mobilenet/quant2/075/model-stride16.json) and [weights](https://storage.googleapis.com/tfjs-models/savedmodel/posenet/mobilenet/quant2/075/group1-shard1of1.bin), stored as pose75.json and pose75.bin.
- The original 0.50 [graph](https://storage.googleapis.com/tfjs-models/savedmodel/posenet/mobilenet/quant2/050/model-stride16.json) and [weights](https://storage.googleapis.com/tfjs-models/savedmodel/posenet/mobilenet/quant2/050/group1-shard1of1.bin) are served as posenet.json and posenet.bin. The worker switches to them after repeated slow predictions or if the larger model fails to load. The matrix kernel uses WebAssembly SIMD when available, with a JavaScript fallback.
- Google [MediaPipe Selfie Segmenter landscape](https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter_landscape/float16/1/selfie_segmenter_landscape.tflite) is stored as segment.tflite. The build bundles the pinned MediaPipe Tasks Vision runtime and serves its WebAssembly files locally. The runtime loads one of the two WASM variants depending on browser support. This adds a download on the first tracked session. Plates mode does not load the detector.
- [PoseNet source](https://github.com/tensorflow/tfjs-models/tree/master/pose-detection/src/posenet), [MediaPipe source](https://github.com/google-ai-edge/mediapipe) and the [Apache 2.0 license](LICENSE-posenet.txt).

## Checks

Run `npm test` and `npm run build` from the repository root. Follow the [field checks](PLAYER-MATCHING.md#field-acceptance) in landscape. Test on actual phones because inference speed and lighting vary.
