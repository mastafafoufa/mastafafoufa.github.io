// Paints the ornament of the Hassan II Mosque: eight squares that repeat both ways. No imports, so it also runs as a worker and the ride never stutters.
// Red, green, blue = colour, alpha = height (0..1), which drives the relief.
const U = 512, TAU = Math.PI * 2;      // painters think in 512 units whatever the real size
const noise = n => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };
const shade = (hex, k) => { const f = v => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(hex >> 16)},${f(hex >> 8 & 255)},${f(hex & 255)})`; };

// One stepped-and-curved side of a lozenge ("darj w ktaf"), from its lower tip to its side tip. a = 0..1 across, b = 0..1 up.
function side(g, x, y, sx, sy) { const X = a => x + a * sx, Y = b => y + b * sy; g.moveTo(X(0), Y(0)); g.lineTo(X(0), Y(.13)); g.quadraticCurveTo(X(.03), Y(.4), X(.4), Y(.42)); g.lineTo(X(.4), Y(.58)); g.quadraticCurveTo(X(.52), Y(.84), X(1), Y(.87)); g.lineTo(X(1), Y(1)); }
function net(g, cols, rows, passes) { const w = U / cols, h = U / rows; g.lineJoin = 'round'; g.lineCap = 'round';
  for (const [width, style] of passes) { g.beginPath(); for (let i = -1; i <= cols; i++) for (let j = -1; j <= rows; j++) { const x = (i + .5) * w, y = j * h; for (const s of [-1, 1]) { side(g, x, y, s * w / 2, h / 2); side(g, x, y + h, s * w / 2, -h / 2); } } g.lineWidth = width; g.strokeStyle = style; g.stroke(); } }
const star = (g, x, y, a, turn = 0) => { g.beginPath(); for (let k = 0; k < 16; k++) { const t = turn + k * TAU / 16, r = k % 2 ? a * 1.0824 : a * Math.SQRT2; g.lineTo(x + Math.cos(t) * r, y + Math.sin(t) * r); } g.closePath(); };      // two crossed squares of half side a
const flower = (g, x, y, r, n, fill) => { g.fillStyle = fill; for (let k = 0; k < n; k++) { const t = k * TAU / n; g.beginPath(); g.ellipse(x + Math.cos(t) * r * .55, y + Math.sin(t) * r * .55, r * .5, r * .2, t, 0, TAU); g.fill(); } g.beginPath(); g.arc(x, y, r * .2, 0, TAU); g.fill(); };
const disc = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };

// Each painter runs twice: c(colour, height) gives the colour the first time and the height the second time. photo(which, x, y, w, h, n) lays a cut of real stone (first time only).
const PAINT = [
  function ashlar(g, c, photo) {      // 4 m: courses of half a metre, every block its own cut of travertine
    for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) { const id = j * 7 + ((i + 4) % 4) * 31, n = noise(id), x = i * 128 + (j % 2) * 64, y = j * 64; g.fillStyle = c(shade(0xfdf6ec, .955 + n * .045), .8 + n * .12); g.fillRect(x, y, 128, 64); photo(0, x, y, 128, 64, id);
      g.fillStyle = c('rgba(120,100,76,.5)', .2); g.fillRect(x, y, 1.3, 64); g.fillRect(x, y, 128, 1.4); g.fillStyle = c('rgba(255,252,244,.5)', .8); g.fillRect(x + 1.3, y + 1.4, 127, 1.2); }
  },
  function sebka(g, c) {      // 6 m: interlaced lozenges of carved stone
    g.fillStyle = c('#d6c9b5', .1); g.fillRect(0, 0, U, U);
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const x = i * 128 + (j % 2) * 64, y = j * 128; flower(g, x, y, 26, 8, c('#e6dac7', .5)); g.fillStyle = c('#6f9c8b', .5); disc(g, x, y, 5); }
    net(g, 4, 2, [[25, c('#dfd2bf', .55)], [20, c('#f8f1e5', 1)], [4.5, c('#d2c3ab', .5)]]);
  },
  function zellij(g, c) {      // 3 m: eight-pointed stars and crosses of glazed tile
    g.fillStyle = c('#168a5c', .8); g.fillRect(0, 0, U, U); const P = 128;
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const x = i * P, y = j * P, even = (i + j) % 2;
      star(g, x, y, 45); g.fillStyle = c(even ? '#0f6f52' : '#27a67a', .8); g.fill(); g.lineWidth = 5; g.strokeStyle = c('#f1f4e8', 1); g.stroke();
      star(g, x, y, 27, TAU / 16); g.fillStyle = c(even ? '#eaf0e0' : '#0b5947', .85); g.fill(); star(g, x, y, 15); g.fillStyle = c(even ? '#1b7ba3' : '#e6eddb', .85); g.fill(); g.fillStyle = c(even ? '#eaf0e0' : '#168a5c', .85); disc(g, x, y, 6);
      g.save(); g.translate(x + P / 2, y + P / 2); g.rotate(TAU / 8); g.fillStyle = c('#f1f4e8', .95); g.fillRect(-16, -16, 32, 32); g.fillStyle = c('#0f6f52', .8); g.fillRect(-11, -11, 22, 22); g.fillStyle = c('#eaf0e0', .85); g.fillRect(-4, -4, 8, 8); g.restore(); }
  },
  function carved(g, c) {      // 2 m: rosettes in crossing circles, for friezes and the bands round arches
    g.fillStyle = c('#cabba4', .1); g.fillRect(0, 0, U, U); const P = 128;
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { flower(g, i * P, j * P, 42, 8, c('#f1e8d9', .8)); flower(g, (i + .5) * P, (j + .5) * P, 27, 6, c('#e6dac7', .7)); }
    for (const [w, s] of [[13, c('#f8f1e6', 1)], [3, c('#c6b599', .55)]]) { g.lineWidth = w; g.strokeStyle = s; for (let i = -1; i <= 5; i++) for (let j = -1; j <= 5; j++) { g.beginPath(); g.arc(i * P, j * P, P * .62, 0, TAU); g.stroke(); } }
  },
  function tiles(g, c) {      // 3 m: half-round green glazed tiles, eight ribs, laps every 75 cm
    for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) { const n = noise(i * 13 + j * 57), x = i * 64, y = j * 128; for (let k = 0; k < 64; k += 2) { const rib = k < 40, u = rib ? Math.sin(k / 40 * Math.PI) : 0; g.fillStyle = c(shade(rib ? 0x4a8d5e : 0x21513a, .8 + n * .34 + u * .18), rib ? .35 + .65 * u : .08); g.fillRect(x + k, y, 2.2, 128); }
      g.fillStyle = c('rgba(8,40,29,.6)', .1); g.fillRect(x, y + 119, 64, 9); g.fillStyle = c('rgba(190,226,200,.35)', .6); g.fillRect(x + 6, y, 28, 5); }
  },
  function slabs(g, c, photo) {      // 4 m: polished marble slabs
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const id = i * 17 + j * 5 + 3, n = noise(id), x = i * 128, y = j * 128; g.fillStyle = c(shade(0xfffaf0, .88 + n * .12), .8 + .1 * n); g.fillRect(x, y, 128, 128); photo(1, x, y, 128, 128, id); g.fillStyle = c('rgba(110,96,78,.55)', .2); g.fillRect(x, y, 128, 1.3); g.fillRect(x, y, 1.3, 128); }
  },
  function bronze(g, c) {      // 2.4 m: doors, star strapwork with bosses
    g.fillStyle = c('#7d6545', .3); g.fillRect(0, 0, U, U); const P = 128;
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const x = i * P, y = j * P; star(g, x, y, 45); g.fillStyle = c('#a2875c', .5); g.fill(); g.lineWidth = 9; g.strokeStyle = c('#dcc794', 1); g.stroke(); star(g, x, y, 23, TAU / 16); g.lineWidth = 5; g.strokeStyle = c('#cdb685', .9); g.stroke(); g.fillStyle = c('#efdfb0', 1); disc(g, x, y, 8); disc(g, x + P / 2, y + P / 2, 11); }
  },
  function greenNet(g, c) {      // 7 m: pale interlace over celadon, the great band under the top of the minaret
    g.fillStyle = c('#62a98a', .2); g.fillRect(0, 0, U, U);
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const x = i * 128 + (j % 2) * 64, y = j * 128; star(g, x, y, 18); g.fillStyle = c('#2f8a69', .4); g.fill(); g.fillStyle = c('#e9f1e1', .6); disc(g, x, y, 8); }
    net(g, 4, 2, [[21, c('#418f6f', .5)], [14, c('#d3e6d8', 1)], [3.5, c('#68ab91', .6)]]);
  },
];
export const LAYERS = PAINT.length;

// Returns one Uint8Array, S x S x 4 x LAYERS, rows from the bottom up. stone: ImageBitmap with travertine (left) and marble (right), or null.
export async function paint(S, stone, breathe) {
  const data = new Uint8Array(S * S * 4 * LAYERS), can = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(S, S) : Object.assign(document.createElement('canvas'), { width: S, height: S });
  const g = can.getContext('2d', { willReadFrequently: true }), h = new Float32Array(S * S), M = S - 1, z = S / 512, r5 = 5 * z | 0, r9 = 9 * z | 0, r2 = 2 * z | 0;
  for (let l = 0; l < LAYERS; l++) {
    const run = colour => { g.setTransform(z, 0, 0, z, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, U, U);
      const cut = (which, x, y, w, k, n) => { if (!colour || !stone) return; g.globalCompositeOperation = 'multiply'; g.globalAlpha = which ? .5 : .55; g.drawImage(stone, which * 512 + noise(n + .3) * (512 - w * 1.4), noise(n + .8) * (512 - k * 1.4), w * 1.4, k * 1.4, x, y, w, k); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; };
      PAINT[l](g, colour ? a => a : (a, b) => { const v = Math.round(b * 255); return `rgb(${v},${v},${v})`; }, cut);
      if (colour && stone && (l === 1 || l === 3)) { g.globalCompositeOperation = 'multiply'; g.drawImage(stone, 0, 0, 512, 512, 0, 0, U, U); }
      return g.getImageData(0, 0, S, S).data; };
    const col = run(true).slice(), hi = run(false), deep = l === 0 || l === 4 || l === 5 ? .12 : .32;
    for (let i = 0; i < S * S; i++) h[i] = hi[i * 4] / 255;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, v = h[i], row = y * S, up = (y - r5 & M) * S, dn = (y + r5 & M) * S, up9 = (y - r9 & M) * S, dn9 = (y + r9 & M) * S;
      const round = (h[row + (x + r5 & M)] + h[row + (x - r5 & M)] + h[up + x] + h[dn + x] + h[dn9 + (x + r9 & M)] + h[up9 + (x - r9 & M)] + h[up9 + (x + r9 & M)] + h[dn9 + (x - r9 & M)]) / 8;
      const lit = h[(y + r2 & M) * S + x] - h[(y - r2 & M) * S + x], k = 1 + deep * (v - round) - .16 * lit;      // hollows darker, top edges lit
      const o = (l * S * S + (M - y) * S + x) * 4; for (let q = 0; q < 3; q++) data[o + q] = Math.max(0, Math.min(255, col[i * 4 + q] * k));
      data[o + 3] = (v * 2 + h[row + (x + 1 & M)] + h[row + (x - 1 & M)] + h[(y + 1 & M) * S + x] + h[(y - 1 & M) * S + x]) / 6 * 255;
    }
    await breathe?.();
  }
  return data;
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = async e => { const d = await paint(e.data.S, e.data.stone); self.postMessage(d, [d.buffer]); };
