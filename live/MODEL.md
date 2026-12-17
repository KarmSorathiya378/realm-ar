# On-device tracking

The shipped model is TensorFlow PoseNet MobileNet V1 0.50, stride 16, with two-byte weight quantization. The original [graph](https://storage.googleapis.com/tfjs-models/savedmodel/posenet/mobilenet/quant2/050/model-stride16.json) and [weights](https://storage.googleapis.com/tfjs-models/savedmodel/posenet/mobilenet/quant2/050/group1-shard1of1.bin) are served locally under public/posenet.json and public/posenet.bin. See the [TensorFlow PoseNet project](https://github.com/tensorflow/tfjs-models/tree/master/pose-detection/src/posenet) and [Apache 2.0 license](LICENSE-posenet.txt).

The custom pose worker reads the manifest and weights, computes landmark heatmaps and offsets and estimates the torso. It uses WebAssembly SIMD when supported and falls back to JavaScript. It only receives the visible crop of the video. It has no face recognition or identity matching.

This is a two-player game. One visible pose is mapped to the other player in the room. Multiple separated landmark peaks pause play, but detection can miss an additional person, a partial body or an occlusion. A photograph or screen can also trigger detection. Keep other people and screens out of view. Preview the scene in Camera check before starting. No images, landmarks or audio are sent to the room server. Hit reports are computed locally and can be spoofed.

Run `node tests/pose.mjs` and `node tests/rules.mjs` from this folder.
