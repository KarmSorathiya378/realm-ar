# On-device player tracking

REALM runs the detector in a browser worker using the visible crop of the camera. Camera frames, landmarks and segmentation masks stay on the phone. The game uses no identity recognition. In a two-player room, one confirmed person represents the other seat. A client reports hits to the server and can spoof them.

## How it works

1. PoseNet estimates landmarks. A paired set of shoulders and plausible hips gives a torso. Local peaks are grouped before checking for a second person so duplicate peaks on one moving body do not automatically count as two players.
2. With a torso partly outside the frame or behind cover, the detector can use a cluster of face points, supported shoulders, or connected joints. A single isolated landmark is insufficient. The optional landscape segmentation pass starts in the background on compatible browsers. It can supply a person mask when there is no reliable torso. It is skipped for a confident torso or a multi-person result. If both checks find no player or the only mask is small and central, a second segmentation pass tries the central two-thirds of the image. Its mask is mapped back to camera coordinates without zooming the display. If segmentation is unavailable, landmark tracking continues.
3. Standard poses require two consistent observations. Partial regions require three for new acquisition. An ambiguous observation immediately prevents a hit. Two consecutive multi-person observations show a warning. Confirmation restarts as soon as a single person returns. A spare shoulder alone cannot establish a second player. Nearby pieces of one silhouette can be grouped without making the gap hittable. A lost or expired observation cannot score. A new camera crop, app switch or pause resets confirmation.
4. In Camera check, the green corners show the estimated region. In Friend practice and multiplayer, the reticle checks the same current observation on every shot. Mask hits use the foreground pixels, limb hits use the connected joints and torso hits use a tapered shape. These estimates cannot recover depth or guarantee correct occlusion. Small fragments, poor lighting, fast motion, screens, photos and nearby bystanders may cause missed or false detections. Only play with one consenting friend in view.

If the worker fails or a prediction stalls for 3.5 seconds, the game tries a lighter worker without segmentation. After two automatic attempts, tap the message to retry.

## Models

- TensorFlow PoseNet MobileNet V1 0.75, stride 16, two-byte quantized [graph](https://storage.googleapis.com/tfjs-models/savedmodel/posenet/mobilenet/quant2/075/model-stride16.json) and [weights](https://storage.googleapis.com/tfjs-models/savedmodel/posenet/mobilenet/quant2/075/group1-shard1of1.bin), stored as pose75.json and pose75.bin.
- The original 0.50 [graph](https://storage.googleapis.com/tfjs-models/savedmodel/posenet/mobilenet/quant2/050/model-stride16.json) and [weights](https://storage.googleapis.com/tfjs-models/savedmodel/posenet/mobilenet/quant2/050/group1-shard1of1.bin) are served as posenet.json and posenet.bin. The worker switches to them after repeated slow predictions or if the larger model fails to load. The matrix kernel uses WebAssembly SIMD when available, with a JavaScript fallback.
- Google [MediaPipe Selfie Segmenter landscape](https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter_landscape/float16/1/selfie_segmenter_landscape.tflite) is stored as segment.tflite. The build bundles the pinned MediaPipe Tasks Vision runtime and serves its WebAssembly files locally. The runtime loads one of the two WASM variants depending on browser support. This adds a download on the first tracked session. Plates mode does not load the detector.
- [PoseNet source](https://github.com/tensorflow/tfjs-models/tree/master/pose-detection/src/posenet), [MediaPipe source](https://github.com/google-ai-edge/mediapipe) and the [Apache 2.0 license](LICENSE-posenet.txt).

## Checks

Run `npm test` and `npm run build` from the repository root. Test in landscape using Camera check. Move sideways, duck behind a door, step out, then move fully out of view. Confirm that the marker disappears and the game stops counting hits. Verify the warning with a second visible person. Repeat in Friend practice and a two-phone room while holding Fire in Auto. Check that shots still use ammo during the gap and can score again once a single player returns. Test on the actual phones because inference speed and lighting vary.
