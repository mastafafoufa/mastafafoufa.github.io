// The worker of pixels.js.
// Firefox unpacks for createImageBitmap on the page's own thread, even when a worker asks (0.13 s for the ground). ImageDecoder does not.
async function whole(blob) {
  if (/firefox/i.test(navigator.userAgent) && typeof ImageDecoder !== 'undefined') try { const d = new ImageDecoder({ type: 'image/webp', data: await blob.arrayBuffer(), colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), { image } = await d.decode(); d.close(); return Object.assign(image, { size: [image.displayWidth, image.displayHeight] }); } catch { /* the usual way */ }
  return createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
}
export async function read(url, S, N) {
  const r = await fetch(url); if (!r.ok) throw new Error(r.status + ' ' + url); const blob = new Blob([await r.arrayBuffer()]);
  let i = await whole(blob); if (S && (i.size?.[0] || i.width) !== S * 2) { const small = await createImageBitmap(i, { resizeWidth: S * 2, resizeHeight: S * 2, resizeQuality: 'high' }); i.close(); i = small; }
  if (N) { const w = i.size?.[0] || i.width, L = (i.size?.[1] || i.height) / w, data = new Uint8Array(N * N * 4 * L), c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(N, N) : Object.assign(document.createElement('canvas'), { width: N, height: N }), g = c.getContext('2d', { willReadFrequently: true });
    for (let l = 0; l < L; l++) { g.drawImage(i, 0, w * l, w, w, 0, 0, N, N); const q = g.getImageData(0, 0, N, N).data; for (let y = 0; y < N; y++) data.set(q.subarray((N - 1 - y) * N * 4, (N - y) * N * 4), (l * N + y) * N * 4); } i.close(); return { width: N, height: N * L, data }; }
  const [width, height] = i.size || [i.width, i.height], n = Math.min(height, 1024), data = new Uint8Array(S ? S * S * 4 : width * height * 4), c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(width, n) : Object.assign(document.createElement('canvas'), { width, height: n }), g = c.getContext('2d', { willReadFrequently: true });
  for (let y = 0; y < height; y += n) {
    g.clearRect(0, 0, width, n); g.drawImage(i, 0, -y); const h = Math.min(n, height - y), px = g.getImageData(0, 0, width, h).data; if (!S) { data.set(px, y * width * 4); continue; }
    for (let v = 0; v < h; v++) for (let u = 0; u < width; u++) { const q = (u >= S) + (y + v >= S) * 2; data[((y + v) % S * S + u % S) * 4 + q] = px[(v * width + u) * 4]; }
  }
  i.close(); return { width, height, data };
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = ({ data: [id, ...what] }) => read(...what).then(d => self.postMessage([id, d], [d.data.buffer]), e => self.postMessage([id, null, String(e)]));
