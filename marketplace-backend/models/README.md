# Picture check

`picture_check.cjs` runs in its own process and scores pictures of ads.
`src/modules/listings/picture_check.ts` turns the scores into a decision.

- `objects/`: MobileNet V2 (ImageNet), published by Google under Apache 2.0 at
  `storage.googleapis.com/tfjs-models/savedmodel/mobilenet_v2_1.0_224`.
  Used to recognise guns.
- `nudity_a/`, `nudity_b/`: the MobileNetV2 and MobileNetV2Mid models of the
  `nsfwjs` 4.4.0 package, unpacked. MIT, see `NSFWJS_LICENSE`.
