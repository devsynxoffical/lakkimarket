'use strict';
// Runs as a child process, so that a heavy or failing check cannot slow down or
// stop the API. Receives JPEG pictures and answers with scores from 0 to 1.
const fs = require('node:fs');
const path = require('node:path');

// If the machine runs out of memory, this process should go first, not the API.
try {
  fs.writeFileSync('/proc/self/oom_score_adj', '1000');
} catch {
  // Not available on every system.
}

const jpeg = require('jpeg-js');
const tf = require('@tensorflow/tfjs-core');
const { loadGraphModel } = require('@tensorflow/tfjs-converter');
const { loadLayersModel } = require('@tensorflow/tfjs-layers');
const wasm = require('@tensorflow/tfjs-backend-wasm');

const SIZE = 224;
// ImageNet classes: assault rifle, revolver, rifle.
const GUN_CLASSES = [413, 763, 764];
// The nudity models answer: drawing, hentai, neutral, porn, sexy.
const NUDITY_CLASSES = [1, 3];

function readModel(name) {
  const dir = path.join(__dirname, name);
  const json = JSON.parse(fs.readFileSync(path.join(dir, 'model.json'), 'utf8'));
  const data = Buffer.concat(
    json.weightsManifest
      .flatMap((group) => group.paths)
      .map((file) => fs.readFileSync(path.join(dir, file))),
  );
  return tf.io.fromMemory({
    modelTopology: json.modelTopology,
    format: json.format,
    weightSpecs: json.weightsManifest.flatMap((group) => group.weights),
    weightData: data.buffer.slice(data.byteOffset, data.byteOffset + data.length),
  });
}

async function loadModels() {
  wasm.setWasmPaths(
    path.join(
      path.dirname(require.resolve('@tensorflow/tfjs-backend-wasm/package.json')),
      'dist',
      path.sep,
    ),
  );
  wasm.setThreadsCount(1);
  await tf.setBackend('wasm');
  return {
    nudity: [
      await loadLayersModel(readModel('nudity_a')),
      await loadGraphModel(readModel('nudity_b')),
    ],
    objects: await loadGraphModel(readModel('objects')),
  };
}

const models = loadModels();

async function scorePicture(bytes) {
  const { nudity, objects } = await models;
  const { data, width, height } = jpeg.decode(bytes, {
    useTArray: true,
    formatAsRGBA: false,
    maxMemoryUsageInMB: 128,
  });
  const sum = (scores, classes, offset = 0) =>
    classes.reduce((total, i) => total + scores[i + offset], 0);
  return tf.tidy(() => {
    const picture = tf.tensor3d(data, [height, width, 3], 'int32');
    // The whole picture, and its middle square seen closer.
    const side = Math.min(width, height);
    const middle = tf.slice(
      picture,
      [Math.floor((height - side) / 2), Math.floor((width - side) / 2), 0],
      [side, side, 3],
    );
    const [whole, close] = [picture, middle].map((part) =>
      tf.expandDims(
        tf.image.resizeBilinear(tf.cast(part, 'float32'), [SIZE, SIZE]),
      ),
    );
    return {
      nudity: nudity.map((model) =>
        sum(model.predict(tf.div(whole, 255)).dataSync(), NUDITY_CLASSES),
      ),
      gun: Math.max(
        ...[whole, close].map((part) => {
          const scores = tf
            .softmax(objects.predict(tf.sub(tf.div(part, 127.5), 1)))
            .dataSync();
          return sum(scores, GUN_CLASSES, scores.length - 1000);
        }),
      ),
    };
  });
}

process.on('message', async ({ id, picture }) => {
  try {
    process.send({ id, scores: await scorePicture(Buffer.from(picture)) });
  } catch (err) {
    process.send({ id, error: String((err && err.message) || err) });
  }
});
process.on('disconnect', () => process.exit(0));
