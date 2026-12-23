// Pictures into bytes, off the main thread: unpacking a big one there stops the ride for 0.1 s in Safari and Firefox. pixels-read.js does the work, in one worker that stays:
// a new one each time has to open the graphics card again, which stopped Chrome for 0.15 s in the middle of a ride.
// pixels(url) -> { width, height, data }, rows from the top. pixels(url, S) -> the four quarters of the picture as the channels of one S x S texture.
// pixels(url, 0, N) -> squares that stand on top of each other in the picture as the layers of an N x N array texture, rows from the bottom.
let worker, count = 0; const jobs = new Map();
const stop = () => { worker = null; for (const [, no] of jobs.values()) no(); jobs.clear(); };
export async function pixels(url, S = 0, N = 0) {
  try {
    if (worker === undefined) { worker = typeof OffscreenCanvas === 'undefined' ? null : new Worker(new URL('pixels-read.js', import.meta.url), { type: 'module' }); if (worker) { worker.onerror = stop; worker.onmessage = ({ data: [id, d, error] }) => { const [ok, no] = jobs.get(id); jobs.delete(id); d ? ok(d) : no(error); }; } }
    if (worker) return await new Promise((ok, no) => { jobs.set(++count, [ok, no]); worker.postMessage([count, String(url), S, N]); });
  } catch { /* here, then */ }
  return (await import('./pixels-read.js')).read(url, S, N);
}
