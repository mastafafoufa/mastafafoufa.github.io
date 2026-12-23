// Paints the two atlases on canvases: signs + blade icons (4 x 24 cells), and shopfronts (4 x 6 cells of 512 x 320, blades in the strip below).
import { canvasTexture, rng } from '../../lib.js';
import { NAMES } from './names.js';
const AR = '"Geeza Pro","Segoe UI","Noto Naskh Arabic","Noto Sans Arabic",Tahoma,sans-serif';
const FONTS = ['700 % Georgia,"Times New Roman",serif', '800 % "Avenir Next","Segoe UI",Roboto,Arial,sans-serif', 'italic 700 % Georgia,serif', '900 % "Arial Black",Impact,sans-serif', '700 % "Trebuchet MS",Verdana,sans-serif', '700 % Futura,"Century Gothic",Arial,sans-serif'];
// [ground, letters] per trade
const STYLE = {
  cafe: [['#6b1420', '#f6e3b4'], ['#1d3b2c', '#f3e6c0'], ['#3a2418', '#f2cf8a'], ['#f1e7d0', '#7a1f1f'], ['#14324a', '#f5e9cd']], restaurant: [['#b3231d', '#fff3d6'], ['#f4c542', '#7c1712'], ['#0f5a72', '#ffffff'], ['#fbf4e4', '#b3231d'], ['#20402b', '#f7dd8f']],
  bakery: [['#f6e4c1', '#7b4214'], ['#8a4a1c', '#fff1d2'], ['#f3c6cf', '#6d2033']], pharmacy: [['#f7fbf7', '#0b8a43'], ['#0b8a43', '#ffffff']], grocery: [['#1f7a3d', '#ffffff'], ['#f7c631', '#9b1c1c'], ['#c9302c', '#ffffff'], ['#f4f1e6', '#1f5f9c']],
  bank: [['#12355e', '#ffffff'], ['#f4f4f0', '#8a5a12'], ['#0e4c44', '#f2dfa4'], ['#5b1f3c', '#ffffff'], ['#1c6ea4', '#ffffff']], clothes: [['#1c1c1e', '#ead7a4'], ['#f5efe6', '#1c1c1e'], ['#7d2450', '#ffe9f1'], ['#efe0cf', '#7a3b1c']], hair: [['#1b1b22', '#f49ac1'], ['#f7f1f4', '#a3246a'], ['#26445c', '#ffffff'], ['#54256b', '#f8e6ff']],
  hotel: [['#123a5c', '#f6e2a8'], ['#5a1a1a', '#f7e6bd'], ['#f3ecdb', '#1d3f63']], electronics: [['#0d2f8a', '#ffffff'], ['#e8541b', '#ffffff'], ['#141a24', '#49d6e8'], ['#ffffff', '#c41e3a']], books: [['#1f4e79', '#ffffff'], ['#f3ead2', '#3b2a1a'], ['#2d5b3a', '#f5e8c4']], home: [['#7a2e1a', '#f8dfb0'], ['#f2b632', '#26221c'], ['#2a5caa', '#ffffff'], ['#3e2a1c', '#f0d8ae']],
  clinic: [['#ffffff', '#12708f'], ['#12708f', '#ffffff']], office: [['#174f86', '#ffffff'], ['#f5f5f2', '#1f5d9b'], ['#d8451f', '#ffffff'], ['#2a7a57', '#ffffff'], ['#f3f0e6', '#39424e']], shop: [['#8c1d3f', '#ffe8c9'], ['#f7f0df', '#a33a12'], ['#1b6b73', '#ffffff'], ['#5e3b86', '#ffffff'], ['#f3b63a', '#3a2412'], ['#23364d', '#f4d9a0']],
};
export const SIGN = {};      // trade -> [cells]
{ let n = 0; for (const t in NAMES) SIGN[t] = NAMES[t].map(() => n++); }
// front cells per trade; the last four are closed: grey, painted and worn shutters, old wooden doors
export const FRONT = { cafe: [0, 1], restaurant: [2, 3], bakery: [4], pharmacy: [5], grocery: [6], bank: [7], clothes: [8, 9], hair: [10], hotel: [11], electronics: [12], books: [13], home: [14], clinic: [15], office: [16], shop: [17, 18, 19] };
export const SHUT = [20, 21, 22, 23], BLADE = Object.keys(NAMES);

const rect = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const disc = (g, c, x, y, r, ry = r) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, ry, 0, 0, 7); g.fill(); };
const poly = (g, c, ...p) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
const pick = (r, a) => a[Math.floor(r() * a.length)];
const dark = (g, a, x, y, w, h) => rect(g, `rgba(0,0,0,${a})`, x, y, w, h);
// Largest size that fits the width
function text(g, s, font, size, x, y, w, color) { g.font = font.replace('%', size + 'px'); const m = g.measureText(s).width; if (m > w) g.font = font.replace('%', Math.floor(size * w / m) + 'px'); g.fillStyle = color; g.fillText(s, x, y); }

// Brush lettering: each letter a little off, with a painted shadow. Arabic joins its letters, so it is only tilted as a whole.
function brush(g, s, font, size, x, y, w, color, shade) {
  g.font = font.replace('%', size + 'px'); let m = g.measureText(s).width; if (m > w) { g.font = font.replace('%', Math.floor(size * w / m) + 'px'); m = g.measureText(s).width; } g.textAlign = 'left'; let a = x - m / 2, n = 0;
  for (const c of s) { const j = Math.sin(++n * 12.9 + s.length * 7.3); g.save(); g.translate(a, y + j * 1.3); g.rotate(j * .035); g.fillStyle = shade; g.fillText(c, 2.2, 2.4); g.fillStyle = color; g.fillText(c, 0, 0); g.restore(); a += g.measureText(c).width; } g.textAlign = 'center';
}
// Weather: sun bleaching, chips, rust from the screws, rain streaks
function wear(g, r, W, H, a) {
  const s = g.createLinearGradient(0, 0, W, H); s.addColorStop(r() * .4, `rgba(244,234,212,${.26 * a})`); s.addColorStop(.5 + r() * .4, 'rgba(244,234,212,0)'); rect(g, s, 0, 0, W, H);
  for (let q = 0; q < 34 * a; q++) rect(g, `rgba(60,46,32,${.05 + r() * .1})`, r() * W, 0, 1 + r() * 4, H * (.2 + r() * .8));
  for (let q = 0; q < 46 * a; q++) { const x = r() * W, y = r() < .6 ? (r() < .5 ? r() * 9 : H - r() * 9) : r() * H; disc(g, r() < .5 ? 'rgba(226,216,194,.75)' : 'rgba(92,62,40,.6)', x, y, 1 + r() * 3.4, .7 + r() * 2); }
  for (const x of [12, W - 12]) for (const y of [11, H - 11]) { rect(g, `rgba(128,66,26,${.45 * a})`, x - 1.5, y, 3, 8 + r() * 16); disc(g, '#6d6a62', x, y, 2.6); }
}
let grainTile; const grain = (g, a, w, h) => { if (!grainTile) { const c = grainTile = document.createElement('canvas'); c.width = c.height = 128; const q = c.getContext('2d'), d = q.createImageData(128, 128), r = rng(77); for (let i = 0; i < d.data.length; i += 4) { const v = r() < .5 ? 0 : 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = r() * 60; } q.putImageData(d, 0, 0); } g.globalAlpha = a; g.fillStyle = g.createPattern(grainTile, 'repeat'); g.fillRect(0, 0, w, h); g.globalAlpha = 1; };
const NEW = ['pharmacy', 'bank', 'clinic', 'electronics'];      // these keep clean printed signs

// An atlas painted cell by cell: `jobs(g)` yields after each cell and we stop for a frame once a few milliseconds are spent.
async function atlas(k, jobs) {
  let q; const t = canvasTexture(2048 * k, 2048 * k, g => { g.scale(k, k); q = jobs(g); }); let from = performance.now();
  while (!q.next().done) if (performance.now() - from > 4) { await new Promise(r => setTimeout(r)); from = performance.now(); }
  t.needsUpdate = true; return t;
}
export function signAtlas(k) {
  return atlas(k, function* (g) {
    g.textAlign = 'center'; g.textBaseline = 'middle'; const W = 512, H = 85.333; let n = 0;
    for (const trade in NAMES) for (const [fr, ar] of NAMES[trade]) {
      const r = rng(n * 7 + 3), [bg, fg] = STYLE[trade][n % STYLE[trade].length], font = FONTS[Math.floor(r() * FONTS.length)]; g.save(); g.translate((n % 4) * W, Math.floor(n / 4) * H);
      g.beginPath(); g.rect(0, 0, W, H); g.clip(); rect(g, bg, 0, 0, W, H); const sh = g.createLinearGradient(0, 0, 0, H); sh.addColorStop(0, 'rgba(255,255,255,.10)'); sh.addColorStop(1, 'rgba(0,0,0,.14)'); rect(g, sh, 0, 0, W, H);
      const style = n % 3, hand = !NEW.includes(trade) && r() < .7, dim = 'rgba(0,0,0,.42)', put = (s, f, z, x, y, w) => hand ? brush(g, s, f, z, x, y, w, fg, dim) : text(g, s, f, z, x, y, w, fg), arab = (s, z, x, y, w) => { if (hand) { text(g, s, '700 % ' + AR, z, x + 2, y + 2.4, w, dim); } text(g, s, '700 % ' + AR, z, x, y, w, fg); }; let a = 8, b = W - 8; if (style === 1) { g.strokeStyle = fg; g.lineWidth = 2; g.strokeRect(6, 6, W - 12, H - 12); a = b = 0; a = 14; b = W - 14; }
      if (trade === 'pharmacy') { for (const x of [36, W - 36]) { rect(g, fg, x - 8, 18, 16, 48); rect(g, fg, x - 24, 34, 48, 16); } a = 66; b = W - 66; } else if (style === 2) { icon(g, trade, 40, H / 2, 27, fg, bg); a = 74; }
      const mid = (a + b) / 2, w = b - a;
      if (fr.length < 21 && style !== 1) { const s = a + w * .53; g.direction = 'ltr'; put(fr, font, 34, (a + s) / 2, H / 2 + 1, s - a - 8); g.direction = 'rtl'; arab(ar, 36, (s + b) / 2, H / 2 - 1, b - s - 10); }
      else { g.direction = 'rtl'; arab(ar, 32, mid, H * .29, w - 10); g.direction = 'ltr'; put(fr, font, 31, mid, H * .69, w - 10); }
      wear(g, r, W, H, NEW.includes(trade) ? .3 : .6 + r() * .6); grain(g, .3, W, H); g.restore(); n++; yield;
    } });
}
// Small pictograms, about r high
function icon(g, t, x, y, r, c, bg) {
  g.save(); g.translate(x, y); g.scale(r / 30, r / 30); g.strokeStyle = g.fillStyle = c; g.lineWidth = 5; g.lineCap = g.lineJoin = 'round'; const line = (...p) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); }, arc = (a, b, q, s = 0, e = 7) => { g.beginPath(); g.arc(a, b, q, s, e); g.stroke(); };
  ({
    cafe() { poly(g, c, -22, -6, 14, -6, 10, 20, -18, 20); arc(16, 4, 8, -1.5, 1.7); line(-26, 27, 20, 27); line(-12, -26, -8, -14); line(2, -26, 6, -14); },
    restaurant() { line(-14, -26, -14, 28); line(-22, -26, -22, -10, -6, -10, -6, -26); line(14, 28, 14, -26); poly(g, c, 14, -28, 24, -14, 24, 4, 14, 4); },
    bakery() { g.lineWidth = 15; arc(0, 14, 20, 3.3, 6.1); g.lineWidth = 3; g.strokeStyle = bg; line(-8, -16, -4, 0); line(8, -16, 4, 0); },
    pharmacy() { rect(g, c, -9, -28, 18, 56); rect(g, c, -28, -9, 56, 18); },
    grocery() { disc(g, c, 0, 6, 21); line(0, -14, 4, -26); disc(g, c, 13, -21, 9, 5); },
    bank() { poly(g, c, -28, -10, 0, -28, 28, -10); for (const a of [-18, 0, 18]) line(a, -4, a, 16); line(-26, 24, 26, 24); },
    clothes() { poly(g, c, -9, -26, 9, -26, 28, -12, 20, 0, 12, -5, 18, 28, -18, 28, -12, -5, -20, 0, -28, -12); },
    hair() { line(-14, -26, 10, 14); line(14, -26, -10, 14); arc(-14, 20, 7); arc(14, 20, 7); },
    hotel() { line(-14, -24, -14, 24); line(14, -24, 14, 24); line(-14, 0, 14, 0); },
    electronics() { g.strokeRect(-13, -27, 26, 54); line(-3, 19, 3, 19); },
    books() { poly(g, c, -28, -18, -3, -12, -3, 24, -28, 18); poly(g, c, 28, -18, 3, -12, 3, 24, 28, 18); },
    home() { poly(g, c, -30, 0, 0, -28, 30, 0); rect(g, c, -20, 0, 40, 26); rect(g, bg, -6, 8, 12, 18); },
    clinic() { arc(-14, 2, 12); arc(14, 2, 12); line(-26, -2, -29, -12); line(26, -2, 29, -12); },
    office() { rect(g, c, -27, -12, 54, 36); g.strokeRect(-10, -23, 20, 11); rect(g, bg, -27, 3, 54, 4); },
    shop() { poly(g, c, -20, -8, 20, -8, 25, 28, -25, 28); arc(0, -10, 11, 3.14, 6.28); },
  })[t](); g.restore();
}
export function frontAtlas(k) {
  return atlas(k, function* (g) {
    const kinds = Object.keys(FRONT).flatMap(t => FRONT[t].map((c, i) => [c, t, i]));
    for (const [c, t, i] of kinds) { g.save(); g.translate((c % 4) * 512, Math.floor(c / 4) * 320); g.beginPath(); g.rect(0, 0, 512, 320); g.clip(); front(g, t, i, rng(c + 40)); g.restore(); yield; }
    for (const [i, c] of SHUT.entries()) { g.save(); g.translate((c % 4) * 512, Math.floor(c / 4) * 320); g.beginPath(); g.rect(0, 0, 512, 320); g.clip(); shut(g, i, rng(c + 90)); g.restore(); yield; }
    BLADE.forEach((t, i) => { const [bg, fg] = STYLE[t][0]; g.save(); g.translate(i * 128, 1920); rect(g, bg, 0, 0, 128, 128); g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(7, 7, 114, 114); icon(g, t, 64, 64, 38, fg, bg); g.restore(); });
  });
}
// ---- one open shopfront, 512 x 320 px = 4.4 x 2.75 m: window on the left, door on the right
const FRAME = { cafe: '#4a2c1a', restaurant: '#7a2018', bakery: '#8a5a30', pharmacy: '#e8efe9', grocery: '#3f6f4a', bank: '#9aa3ab', clothes: '#22201f', hair: '#c9b7c0', hotel: '#6a4a2a', electronics: '#c9ced3', books: '#2f4a3a', home: '#6e5236', clinic: '#dfe6e8', office: '#aab2b8', shop: '#8c8f90' };
const BASE = { cafe: '#7c4b2c', restaurant: '#a8402c', bakery: '#d9c19a', pharmacy: '#f2f5f0', grocery: '#c9c2ae', bank: '#7f8890', clothes: '#cfc6b8', hair: '#e9dfe3', hotel: '#a58b68', electronics: '#5b6670', books: '#46604e', home: '#a58c6b', clinic: '#e6ecec', office: '#8e979c', shop: '#b9ae9a' };
const WARM = '#f3d9a6', BRIGHT = ['#c8372d', '#e9a52b', '#2e7d4f', '#2b64a8', '#f1ead8', '#8b3a75', '#d9692a', '#2aa0a0'];
function front(g, t, i, r) {
  const F = FRAME[t]; rect(g, F, 0, 0, 512, 320);
  const win = [16, 22, 326, 222], door = [364, 22, 132, 290], cool = ['pharmacy', 'bank', 'electronics', 'clinic', 'office'].includes(t);
  for (const [x, y, w, h] of [win, door]) { const s = g.createLinearGradient(0, y, 0, y + h); s.addColorStop(0, cool ? '#a9bfc4' : '#a88a5e'); s.addColorStop(.3, cool ? '#5d7379' : '#6b5236'); s.addColorStop(1, cool ? '#28343a' : '#2a1e15'); rect(g, s, x, y, w, h); }
  for (let q = 0; q < 6; q++) disc(g, cool ? '#f4fbff' : '#ffe9b8', 40 + q * 56 + (q > 4 ? 90 : 0), 34, 9, 4);      // ceiling lamps
  g.save(); g.beginPath(); g.rect(...win); g.clip(); (GOODS[t])(g, r, i); g.restore();
  // stall riser: tiles or stone
  rect(g, BASE[t], 10, 250, 338, 64); g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = 1.5; for (let x = 10; x < 348; x += t === 'cafe' || t === 'grocery' || t === 'hair' ? 21 : 84) { g.beginPath(); g.moveTo(x, 250); g.lineTo(x, 314); g.stroke(); } g.beginPath(); g.moveTo(10, 282); g.lineTo(348, 282); g.stroke(); dark(g, .25, 0, 306, 512, 14);
  // behind the door: a floor running back, a counter, a lamp. Glass, reflections, bars and handles are not painted: see shops.js
  if (['books', 'grocery', 'pharmacy', 'bakery', 'shop', 'electronics', 'cafe'].includes(t)) for (const y of [128, 166, 204]) { rect(g, cool ? '#c3cfd2' : '#7a5836', 364, y, 132, 4); for (let x = 368; x < 488;) { const w = 7 + r() * 12, h = 14 + r() * 16; rect(g, pick(r, t === 'cafe' ? ['#e9e2d2', '#c98f3a', '#8a3b22'] : t === 'pharmacy' ? ['#fff', '#7cc49a', '#cfe0ea'] : t === 'bakery' ? ['#c9853f', '#e0ab62', '#f0dcb4'] : BRIGHT), x, y - h, w, h); dark(g, .3, x + w * .65, y - h, w * .35, h); x += w + 2; } }
  else { rect(g, cool ? '#dfe6e6' : '#d9c39c', 364, 78, 132, 140); rect(g, cool ? '#8fa7b0' : '#8c5a34', 364, 160, 132, 58); const c = pick(r, BRIGHT); rect(g, '#3a2a1c', 378, 98, 46, 40); rect(g, c, 382, 102, 38, 32); disc(g, '#f3ead6', 401, 116, 8); rect(g, '#6d4a2c', 446, 96, 34, 122); rect(g, '#2b1f16', 451, 102, 24, 112); } dark(g, .3, 364, 90, 132, 118); const c = g.createLinearGradient(0, 216, 0, 312); c.addColorStop(0, cool ? '#d5dee0' : '#a87644'); c.addColorStop(1, cool ? '#6b797d' : '#4a301a'); rect(g, c, 364, 218, 132, 94); rect(g, cool ? '#f2f6f6' : '#d8b98a', 364, 214, 132, 6); disc(g, cool ? '#f4fbff' : '#ffe2a0', 430, 62, 12, 7);
  const w = g.createLinearGradient(0, 0, 0, 320); w.addColorStop(.7, 'rgba(70,52,34,0)'); w.addColorStop(1, 'rgba(70,52,34,.42)'); rect(g, w, 0, 250, 364, 70); g.save(); g.beginPath(); g.rect(0, 250, 352, 70); g.clip(); grain(g, .4, 512, 320); g.restore();
}
const shelf = (g, y, c = '#8d6b45') => { rect(g, c, 16, y, 326, 5); const s = g.createLinearGradient(0, y + 5, 0, y + 24); s.addColorStop(0, 'rgba(0,0,0,.55)'); s.addColorStop(1, 'rgba(0,0,0,0)'); rect(g, s, 16, y + 5, 326, 19); rect(g, 'rgba(255,240,210,.35)', 16, y, 326, 1.5); };
const row = (g, r, y, min, max, w, colors = BRIGHT, gap = 2) => { for (let x = 20; x < 338;) { const q = w * (.7 + r() * .6), h = min + r() * (max - min); rect(g, pick(r, colors), x, y - h, q, h); const s = g.createLinearGradient(x, 0, x + q, 0); s.addColorStop(0, 'rgba(255,255,255,.3)'); s.addColorStop(.35, 'rgba(255,255,255,0)'); s.addColorStop(1, 'rgba(0,0,0,.45)'); rect(g, s, x, y - h, q, h); rect(g, 'rgba(255,250,235,.55)', x + q * .2, y - h * .62, q * .55, h * .22); dark(g, .3, x, y - 3, q, 3); x += q + gap; } };
const dummy = (g, x, y, s, c, c2) => { disc(g, '#d9b48e', x, y, 9 * s, 11 * s); poly(g, c, x - 18 * s, y + 16 * s, x + 18 * s, y + 16 * s, x + 14 * s, y + 60 * s, x + 32 * s, y + 158 * s, x - 32 * s, y + 158 * s, x - 14 * s, y + 60 * s); rect(g, c2, x - 2 * s, y + 16 * s, 4 * s, 142 * s); rect(g, c2, x - 15 * s, y + 58 * s, 30 * s, 6 * s); };
const poster = (g, x, y, w, h, c, c2) => { rect(g, '#f6f3ea', x, y, w, h); rect(g, c, x + 5, y + 5, w - 10, h * .55); disc(g, c2, x + w * .62, y + h * .3, w * .14); for (let q = 0; q < 3; q++) rect(g, '#8a8f94', x + 7, y + h * .68 + q * h * .1, (w - 14) * (1 - q * .2), h * .04); };
const GOODS = {
  cafe(g, r, i) { if (i) { shelf(g, 96); row(g, r, 96, 20, 42, 11, ['#c9e3d4', '#e0b25a', '#8a3b22', '#dfe6e6']); shelf(g, 150); row(g, r, 150, 12, 26, 18, ['#f4efe4', '#d9cbb0']); } else { rect(g, '#c8a56a', 22, 60, 312, 84); rect(g, '#6b8a93', 30, 67, 296, 70); }
    rect(g, '#d9dee0', 212, 146, 78, 42); rect(g, '#7a1f1f', 212, 146, 78, 8); for (let x = 222; x < 285; x += 20) rect(g, '#333', x, 172, 6, 12); rect(g, '#5a341e', 16, 188, 326, 60); rect(g, '#d8c3a0', 16, 184, 326, 7); for (const x of [50, 84, 120]) { disc(g, '#efe9dc', x, 178, 12, 5); poly(g, '#c98f3a', x - 6, 162, x + 6, 162, x + 5, 178, x - 5, 178); } },
  restaurant(g, r, i) { rect(g, '#efe4cc', 16, 60, 326, 60); for (let x = 16; x < 342; x += 24) poly(g, i ? '#1f6f86' : '#b8482a', x, 90, x + 12, 66, x + 24, 90, x + 12, 114); rect(g, '#c7ccce', 16, 176, 326, 8); rect(g, i ? '#d7e6ea' : '#8c3b20', 16, 184, 326, 64); for (let q = 0; q < 5; q++) { const x = 46 + q * 64; disc(g, '#9a4f2a', x, 170, 24, 8); if (i) { for (let w = -1; w < 2; w++) disc(g, '#9fb4bf', x + w * 12, 164, 10, 4); } else { poly(g, '#b5602f', x - 21, 166, x + 21, 166, x + 4, 130, x - 4, 130); disc(g, '#8a431f', x, 128, 6); } } },
  bakery(g, r) { for (const [y, c] of [[108, 0], [166, 1], [226, 2]]) { shelf(g, y, '#c79a5e'); for (let x = 32; x < 338; x += c === 1 ? 30 : 38) { if (c === 0) { disc(g, '#c9853f', x, y - 9, 17, 9); disc(g, '#e0ab62', x, y - 12, 13, 5); } else if (c === 1) { rect(g, pick(r, ['#f6e2e6', '#7a3d20', '#f2cf74', '#cfe0b0']), x - 11, y - 20, 22, 20); disc(g, '#b3202c', x, y - 23, 4); } else { disc(g, '#d99a4e', x, y - 7, 15, 8); disc(g, '#5a3a20', x, y - 3, 7, 4); } } } for (let x = 40; x < 330; x += 13) { g.save(); g.translate(x, 60); g.rotate(.12); rect(g, '#cf924b', -4, -26, 8, 52); g.restore(); } },
  pharmacy(g, r) { for (const y of [90, 136, 182, 232]) { shelf(g, y, '#eef3f0'); row(g, r, y, 14, 32, 15, ['#ffffff', '#cfe8da', '#7cc49a', '#e8f1f5', '#8fb9d6', '#f2c9b8']); } rect(g, '#0b8a43', 86, 62, 20, 60); rect(g, '#0b8a43', 66, 82, 60, 20); },
  grocery(g, r) { for (const y of [74, 112, 150]) { shelf(g, y); row(g, r, y, 16, 28, 13); } for (let q = 0; q < 4; q++) { const x = 20 + q * 81; rect(g, '#8a6a42', x, 204, 76, 44); let P; for (let n = 0; n < 40; n++) disc(g, [['#e8891c', '#f09a30'], ['#c9342a', '#dd4b3a'], ['#4c8f35', '#6fae48'], ['#e4c23c', '#f0d35e']][q][n & 1], ...(P = [x + 6 + r() * 64, 184 + r() * 22]), 7.5), disc(g, 'rgba(0,0,0,.22)', P[0] + 1, P[1] + 3, 6, 4), disc(g, 'rgba(255,255,255,.5)', P[0] - 2, P[1] - 3, 2); } for (let x = 30; x < 330; x += 26) disc(g, pick(r, ['#c9e04a', '#d43f2f', '#f0b429']), x, 46, 7, 13); },
  bank(g) { rect(g, '#d8e2e6', 16, 60, 326, 188); rect(g, '#5b7f96', 16, 60, 326, 12); poster(g, 34, 84, 92, 130, '#2f6d94', '#f5d17a'); rect(g, '#39444d', 206, 92, 108, 156); rect(g, '#9fe0ef', 222, 108, 76, 46); rect(g, '#aab4ba', 222, 166, 76, 30); for (let q = 0; q < 12; q++) rect(g, '#39444d', 228 + (q % 4) * 17, 170 + Math.floor(q / 4) * 8, 11, 5); rect(g, '#101417', 236, 206, 48, 6); },
  clothes(g, r, i) { rect(g, i ? '#e8d6bd' : '#d8d2c8', 16, 56, 326, 192); rect(g, '#7b6b58', 16, 232, 326, 16); const c = i ? [['#8c1d3f', '#e8c25a'], ['#1f6b5c', '#f0dda0'], ['#2c3f8c', '#e8c25a'], ['#d9a441', '#7a1f2a']] : [['#26364f', '#c9d2dc'], ['#b8452f', '#f1e3c8'], ['#e9e2d2', '#7d6a50'], ['#3c5c47', '#d8c79a']]; c.forEach((q, n) => dummy(g, 58 + n * 80, 70, .98, q[0], q[1])); },
  hair(g, r) { rect(g, '#efe3e8', 16, 56, 326, 192); for (const x of [70, 180, 290]) { rect(g, '#d6b56a', x - 38, 72, 76, 96); rect(g, '#9fb8c2', x - 32, 78, 64, 84); poly(g, '#c8dbe2', x - 32, 130, x + 10, 78, x + 32, 78, x - 32, 160); rect(g, '#2a2228', x - 24, 186, 48, 34); rect(g, '#8c2d55', x - 20, 168, 40, 26); rect(g, '#777', x - 3, 220, 6, 24); } row(g, r, 176, 8, 14, 9, ['#e06a92', '#f4d3a0', '#7fb3c4']); },
  hotel(g) { rect(g, '#c9a878', 16, 56, 326, 192); for (const x of [40, 260]) { rect(g, '#7a1f2a', x - 24, 56, 68, 150); for (let q = 0; q < 5; q++) dark(g, .2, x - 20 + q * 14, 56, 5, 150); } rect(g, '#5a341c', 100, 168, 150, 80); rect(g, '#e2c896', 94, 160, 162, 9); for (let q = 0; q < 12; q++) { rect(g, '#3c2616', 122 + (q % 6) * 18, 92 + Math.floor(q / 6) * 26, 13, 18); disc(g, '#e6c558', 128 + (q % 6) * 18, 100 + Math.floor(q / 6) * 26, 3); } for (const x of [66, 304]) { rect(g, '#8a4a2a', x - 14, 214, 28, 34); for (let q = -3; q < 4; q++) { g.strokeStyle = '#3f7a3c'; g.lineWidth = 5; g.beginPath(); g.moveTo(x, 214); g.quadraticCurveTo(x + q * 8, 170, x + q * 14, 184); g.stroke(); } } },
  electronics(g, r) { rect(g, '#dfe6ea', 16, 56, 326, 192); for (let q = 0; q < 3; q++) { rect(g, '#15181c', 30 + q * 104, 68, 94, 58); const s = g.createLinearGradient(30 + q * 104, 68, 124 + q * 104, 126); s.addColorStop(0, ['#2b64a8', '#d9692a', '#2aa07a'][q]); s.addColorStop(1, ['#7fd0e8', '#f5cf5a', '#1b3f6b'][q]); rect(g, s, 34 + q * 104, 72, 86, 50); } shelf(g, 178, '#9aa7b0'); shelf(g, 234, '#9aa7b0'); for (let x = 32; x < 330; x += 25) { rect(g, '#1a1d22', x, 144, 17, 33); rect(g, pick(r, ['#6fb7e0', '#e07a5a', '#8bd0a0', '#d0b0e8']), x + 2, 147, 13, 26); rect(g, pick(r, BRIGHT), x - 1, 204, 20, 29); } },
  books(g, r) { for (const y of [102, 150, 198, 246]) { shelf(g, y, '#6d4a2c'); row(g, r, y, 26, 38, 9, ['#8c2f2a', '#2f5d8c', '#3d6b46', '#d8b45a', '#efe6d0', '#5c3a6b', '#c96a2f', '#23323f'], 1); } },
  home(g, r) { for (let q = 0; q < 4; q++) { const x = 20 + q * 80, c = ['#9c2a24', '#22527a', '#b5662a', '#4c5f34'][q]; rect(g, c, x, 58, 72, 150); g.strokeStyle = '#f0ddb0'; g.lineWidth = 3; g.strokeRect(x + 6, 64, 60, 138); for (let n = 0; n < 4; n++) poly(g, n & 1 ? '#f0ddb0' : '#e3a63c', x + 36, 68 + n * 33, x + 58, 84 + n * 33, x + 36, 100 + n * 33, x + 14, 84 + n * 33); } for (let x = 30; x < 330; x += 30) disc(g, pick(r, BRIGHT), x, 232, 14); for (const x of [98, 180, 260]) { rect(g, '#2a2018', x, 22, 2, 26); disc(g, '#ffd98a', x + 1, 54, 9, 12); } },
  clinic(g) { rect(g, '#eef4f4', 16, 56, 326, 192); rect(g, '#cfe3e6', 16, 170, 326, 78); for (const y of [90, 128]) { shelf(g, y, '#a9c3c8'); for (let x = 40; x < 330; x += 44) { g.strokeStyle = '#2a3a44'; g.lineWidth = 3; g.beginPath(); g.arc(x - 8, y - 9, 7, 0, 7); g.moveTo(x + 15, y - 9); g.arc(x + 8, y - 9, 7, 0, 7); g.stroke(); } } poster(g, 40, 150, 70, 90, '#59a7b8', '#ffffff'); rect(g, '#5d8791', 180, 196, 140, 52); },
  office(g, r) { rect(g, '#dce3e4', 16, 56, 326, 192); for (let q = 0; q < 4; q++) poster(g, 26 + q * 79, 66, 68, 84, ['#2a8fb8', '#e0862f', '#3d8a5a', '#b8423a'][q], ['#ffe28a', '#fff2cf', '#f2f2f2', '#ffd9a0'][q]); rect(g, '#8a6a48', 40, 196, 260, 10); rect(g, '#6e5338', 48, 206, 244, 42); rect(g, '#22282d', 90, 164, 44, 30); rect(g, '#22282d', 220, 164, 44, 30); },
  shop(g, r, i) { if (i === 0) { for (const y of [92, 138, 184, 234]) { shelf(g, y); for (let x = 32; x < 334; x += 28) { const c = pick(r, BRIGHT); if (r() < .4) disc(g, c, x, y - 13, 12, 13); else if (r() < .5) poly(g, c, x - 10, y, x + 10, y, x + 5, y - 30, x - 5, y - 30); else rect(g, c, x - 11, y - 24, 22, 24); } } }
    else if (i === 1) { rect(g, '#e9dcc6', 16, 56, 326, 192); shelf(g, 140); shelf(g, 234); for (let x = 36; x < 334; x += 34) { rect(g, pick(r, ['#c98f3a', '#8fb9a8', '#d9a6b0', '#6f8fae']), x - 9, 112, 18, 28); rect(g, '#d8c58a', x - 4, 104, 8, 8); rect(g, pick(r, BRIGHT), x - 13, 206, 26, 27); rect(g, '#f5ecd8', x - 2, 206, 4, 27); rect(g, '#f5ecd8', x - 13, 217, 26, 4); } }
    else { rect(g, '#cdbf9f', 16, 56, 326, 192); for (let q = 0; q < 6; q++) { const x = 42 + q * 54, c = BRIGHT[(q * 3 + 1) % 8]; rect(g, '#7c5a3a', x - 18, 206, 36, 42); for (let n = 0; n < 16; n++) disc(g, n % 3 ? c : '#4d8a45', x - 20 + r() * 40, 172 + r() * 36, 7); } shelf(g, 130); row(g, r, 130, 18, 44, 20, ['#d9b08a', '#f1ead8', '#a35a3a', '#8aa0a8']); } },
};
function shut(g, i, r) {
  if (i === 3) { rect(g, '#cbbfa6', 0, 0, 512, 320); for (const x of [60, 292]) { rect(g, '#4b6b63', x, 24, 160, 296); for (let q = 0; q < 4; q++) dark(g, .18, x + q * 40, 24, 3, 296); for (let y = 50; y < 310; y += 44) for (let q = 0; q < 6; q++) disc(g, '#2e2a22', x + 16 + q * 26, y, 4); dark(g, .4, x + 78, 24, 5, 296); disc(g, '#c9a24a', x + 96, 180, 8); } return; }
  const c = ['#a9abaa', '#5d7f8e', '#8d8a80'][i]; rect(g, '#6f6d68', 0, 0, 512, 320); for (const [x, w] of [[14, 330], [362, 136]]) { rect(g, c, x, 8, w, 304); for (let y = 8; y < 312; y += 9) { rect(g, 'rgba(255,255,255,.16)', x, y, w, 2); dark(g, .22, x, y + 6, w, 3); } rect(g, '#55534e', x, 304, w, 8); disc(g, '#2b2a27', x + w / 2, 292, 5); }
  for (let q = 0; q < 26; q++) { const x = r() * 500, h = 20 + r() * 90; rect(g, i === 2 ? 'rgba(110,64,30,.10)' : 'rgba(40,36,30,.07)', x, 310 - h, 4 + r() * 22, h); } grain(g, .3, 512, 320);
}
