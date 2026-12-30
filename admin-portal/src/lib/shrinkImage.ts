/** Makes a chosen picture small enough to upload and to load fast in the app. */
export async function shrinkImage(file: File, maxSide = 1200): Promise<Blob> {
  const picture = await createImageBitmap(file).catch(() => null);
  if (!picture) {
    throw new Error('This picture cannot be opened. Please choose a JPG or PNG.');
  }
  const scale = Math.min(1, maxSide / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Upload failed'))),
      'image/jpeg',
      0.85,
    ),
  );
}
