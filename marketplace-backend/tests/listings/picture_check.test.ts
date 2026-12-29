import assert from 'node:assert/strict';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import test from 'node:test';
import jpeg from 'jpeg-js';
import {
  judgePicture,
  PictureChecker,
} from '../../src/modules/listings/picture_check';

test('pictures are rejected only when the check is certain', () => {
  const judge = (nudity: number[], gun = 0) => judgePicture({ nudity, gun });
  assert.equal(judge([0.1, 0.2]), null);
  assert.equal(judge([0.9, 0.8])?.certain, true);
  assert.equal(judge([0.05, 0.05], 0.8)?.certain, true);
  // One model alone is often wrong.
  assert.equal(judge([0.95, 0.1])?.certain, false);
  assert.equal(judge([0.5, 0.6])?.certain, false);
  assert.equal(judge([0, 0], 0.3)?.certain, false);
});

test('the picture check process loads its models and answers', async () => {
  const [width, height] = [300, 200];
  const picture = jpeg.encode(
    { width, height, data: Buffer.alloc(width * height * 4, 180) },
    90,
  ).data;
  let downloads = 0;
  const server = http.createServer((req, res) => {
    downloads += 1;
    if (req.url === '/missing.jpg') res.statusCode = 404;
    res.end(req.url === '/broken.jpg' ? 'not a picture' : picture);
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const checker = new PictureChecker();
  try {
    assert.equal(await checker.check(`${base}/plain.jpg`), null);
    assert.equal(await checker.check(`${base}/plain.jpg`), null);
    assert.equal(downloads, 1, 'a picture is checked once');
    await assert.rejects(checker.check(`${base}/missing.jpg`), /404/);
    await assert.rejects(checker.check(`${base}/broken.jpg`));
    assert.equal(await checker.check(`${base}/other.jpg`), null);
  } finally {
    checker.stop();
    server.close();
  }
});
