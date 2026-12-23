// Street furniture: lamps, traffic lights, posts and rails, signs, adverts, benches, bus stops, flags, walls, scooters, cats.
// Everything shares ONE material and ONE texture sheet. A vertex attribute `kind` says how a vertex behaves, so a whole
// object (post, plate, lens, poster) is a single draw call, and all posters or signs differ only by a texture shift per copy.
import * as THREE from 'three';
import { scatter, piece, mergeGeometries, hash, rng, canvasTexture, myTurn } from '../lib.js';
import { distLine } from '../world.js';
import { pack } from '../level.js';

const PI = Math.PI, { sin, cos, hypot, floor, max, min, abs } = Math, KERB = .13;
// kind: TINT takes the copy's colour. PIC shifts its picture by the copy's (r,g). LIT = PIC that shines at night.
const TINT = 0, PIC = 1, PLAIN = 2, LAMP = 3, LIT = 4, RED = 5, AMBER = 6, GREEN = 7, STOP = 8, WALK = 9, FLAG = 10, SHINE = 11, BACK = 12;
const GO = 14, SLOW = 3, HALF = GO + SLOW + 2, CYCLE = HALF * 2;       // seconds: green, amber, a short all-red, then the other road
const DARK = 0x3d4247, STEEL = 0x858b90, CHROME = 0xc9cdd0, RUBBER = 0x19191a, BLACK = 0x1c1e20;
const METAL = new Map([[DARK, .35], [STEEL, .75], [CHROME, .95], [0xc3c8cc, .92]]);      // how metallic each colour is; the rest is paint

// ---------- the texture sheet (pixels of a 2048 sheet: x, y, w, h) ----------
const CELL = { wide: [0, 0, 512, 384], tall: [0, 768, 256, 384], sign: [0, 1152, 128, 128], flag: [512, 1280, 384, 256], rail: [896, 1280, 256, 256], plaster: [1152, 1280, 256, 256], stone: [1408, 1280, 256, 256], leaf: [1664, 1280, 256, 256],
  press: [0, 1408, 512, 128], tele: [0, 1536, 512, 128], stop: [0, 1664, 512, 128], shelf: [512, 1536, 512, 256], map: [1024, 1536, 256, 256], screen: [1280, 1536, 256, 256], door: [1536, 1536, 128, 256], stand: [1664, 1536, 64, 64], walk: [1728, 1536, 64, 64], white: [0, 1792, 256, 256], phones: [1024, 1792, 256, 256], soil: [256, 1792, 256, 256], fur: [512, 1792, 256, 256], wood: [768, 1792, 256, 256] };
const uvOf = ([x, y, w, h], u, v) => [(x + 3 + u * (w - 6)) / 2048, 1 - (y + 3 + (1 - v) * (h - 6)) / 2048];
const wideShift = i => [(i % 4) / 4, -floor(i / 4) * 384 / 2048], tallShift = i => [i / 8, 0], signShift = i => [i / 16, 0];
const N = { noPark: 0, noStop: 1, cross: 2, noEntry: 3, oneWay: 4, park: 5, bump: 6, stop: 7, forty: 8, children: 9, round: 10, bus: 11, faded: 12 };

function drawSheet(g, W) {
  g.scale(W / 2048, W / 2048); g.textAlign = 'center'; g.textBaseline = 'middle';
  const F = '"Helvetica Neue", Arial, "Geeza Pro", "Noto Sans Arabic", sans-serif';
  const text = (s, x, y, px, c, wide = 1e4, w = 700) => { g.direction = /[\u0600-\u06ff]/.test(s) ? 'rtl' : 'ltr'; g.font = `${w} ${px}px ${F}`; const m = g.measureText(s).width; if (m > wide) g.font = `${w} ${px * wide / m}px ${F}`; g.fillStyle = c; g.fillText(s, x, y); };
  const box = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const disc = (c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const poly = (c, p) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
  const line = (c, w, p) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  const cell = (x, y, w, h, f) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(w, h); g.restore(); };
  const bike = (x, y, s, c) => { g.strokeStyle = c; g.lineWidth = 5 * s; for (const k of [-44, 44]) { g.beginPath(); g.arc(x + k * s, y, 28 * s, 0, 7); g.stroke(); } line(c, 5 * s, [x - 44 * s, y, x - 20 * s, y - 42 * s, x + 28 * s, y - 42 * s, x + 2 * s, y, x - 44 * s, y]); line(c, 5 * s, [x + 44 * s, y, x + 24 * s, y - 58 * s, x + 38 * s, y - 62 * s]); line(c, 5 * s, [x + 2 * s, y, x - 24 * s, y - 54 * s]); line(c, 7 * s, [x - 36 * s, y - 55 * s, x - 14 * s, y - 55 * s]); };
  // invented adverts, no brands: [French, Arabic, ink, picture(w,h)]
  const ads = [
    ['Jus d’orange frais', 'عصير برتقال طازج', '#fff', (w, h) => { box('#f28c1e', 0, 0, w, h); disc('#ffb43a', w * .5, h * .42, h * .24); disc('#ffd98a', w * .5, h * .42, h * .2); for (let i = 0; i < 9; i++) { const a = i * 2 * PI / 9; line('#f7a42b', 5, [w * .5, h * .42, w * .5 + cos(a) * h * .19, h * .42 + sin(a) * h * .19]); } }],
    ['Thé à la menthe', 'أتاي بالنعناع', '#fff', (w, h) => { box('#0f6b4a', 0, 0, w, h); disc('#15805a', w * .5, h * .38, h * .3); const X = w * .5 - 34, Y = h * .4; g.strokeStyle = '#d5d9da'; g.lineWidth = 8; g.beginPath(); g.arc(X - 40, Y + 6, 24, 1.4, 4.9); g.stroke(); line('#d5d9da', 11, [X + 34, Y + 20, X + 56, Y - 6, X + 68, Y - 26]); g.fillStyle = '#e3e6e6'; g.beginPath(); g.ellipse(X, Y + 12, 44, 40, 0, 0, 7); g.fill(); poly('#cfd4d5', [X - 30, Y - 18, X, Y - 62, X + 30, Y - 18]); disc('#e3e6e6', X, Y - 66, 6); box('#b4babb', X - 34, Y + 46, 68, 8); g.fillStyle = '#fff6'; g.beginPath(); g.ellipse(X - 14, Y + 4, 9, 22, .3, 0, 7); g.fill();
      const q = w * .5 + 62; poly('#d08b2c', [q - 21, Y + 2, q + 21, Y + 2, q + 15, Y + 54, q - 15, Y + 54]); poly('#ffffff55', [q - 23, Y - 14, q + 23, Y - 14, q + 21, Y + 2, q - 21, Y + 2]); line('#e8c65a', 4, [q - 19, Y + 22, q + 19, Y + 22]); for (const [k, t] of [[-9, -.5], [2, 0], [11, .6]]) { g.fillStyle = '#6fd088'; g.beginPath(); g.ellipse(q + k, Y - 20, 6, 15, t, 0, 7); g.fill(); } }],
    ['Casablanca à vélo', 'الدار البيضاء بالدراجة', '#12384f', (w, h) => { box('#ffd23f', 0, 0, w, h); disc('#fff3c4', w * .5, h * .4, h * .28); bike(w * .5, h * .5, w > 300 ? 1.7 : 1.25, '#12384f'); }],
    ['Festival de la mer', 'مهرجان البحر', '#fff', (w, h) => { box('#1c4f9c', 0, 0, w, h); disc('#ffcf5c', w * .7, h * .24, 38); for (let k = 0; k < 4; k++) { g.fillStyle = ['#2f7cc4', '#4aa3d9', '#7cc7e8', '#1c4f9c'][k]; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, h * (.36 + k * .1) + sin(x / 26 + k * 2) * 12); g.lineTo(w, h); g.fill(); } }],
    ['Appartements vue mer', 'شقق مطلة على البحر', '#234', (w, h) => { const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#8fd0ee'); s.addColorStop(1, '#fbf6e8'); box(s, 0, 0, w, h); for (let k = 0; k < 3; k++) { const x = w * (.2 + k * .22), t = h * (.28 - (k % 2) * .1), b = w * .17; box('#fff', x, t, b, h * .62 - t); for (let y = t + 10; y < h * .58; y += 20) for (let q = 6; q < b - 8; q += 18) box('#5b8fae', x + q, y, 10, 11); } box('#3f8f5c', 0, h * .6, w, h * .05); }],
    ['Espace à louer', 'مساحة للإيجار', '#444', (w, h) => { box('#e9e5da', 0, 0, w, h); g.strokeStyle = '#c0392b'; g.lineWidth = 8; g.strokeRect(20, 20, w - 40, h - 40); line('#c9c2b2', 6, [w * .3, h * .5, w * .5, h * .24, w * .7, h * .5]); }],
    ['Le couscous du vendredi', 'كسكس الجمعة', '#fff', (w, h) => { box('#a93226', 0, 0, w, h); g.fillStyle = '#f4d58d'; g.beginPath(); g.ellipse(w * .5, h * .42, 90, 62, 0, PI, 0); g.fill(); poly('#1f5c99', [w * .5 - 112, h * .42, w * .5 + 112, h * .42, w * .5 + 62, h * .6, w * .5 - 62, h * .6]); for (const [k, c] of [[-40, '#e67e22'], [-6, '#7fb35a'], [32, '#f39c12'], [12, '#c0392b']]) disc(c, w * .5 + k, h * .32 + abs(k) * .25, 13); }],
    ['Cinéma en plein air', 'سينما في الهواء الطلق', '#ffe9a8', (w, h) => { box('#2b1b4d', 0, 0, w, h); for (let k = 0; k < 30; k++) disc('#fff', hash(k, 1) * w, hash(k, 2) * h * .6, 1 + hash(k, 3) * 1.6); poly('#fff3', [w * .2, h * .6, w * .8, h * .18, w * .8, h * .52]); box('#f5f1e6', w * .56, h * .16, w * .34, h * .34); disc('#ffcf5c', w * .2, h * .54, 20); }]];
  const creases = (w, h) => { for (let k = 1; k < 4; k++) { g.globalAlpha = .1; box('#000', 0, h * k / 4, w, 1.5); box('#fff', 0, h * k / 4 + 1.5, w, 1); box('#000', w * k / 4, 0, 1, h); g.globalAlpha = 1; } };      // printed sheets pasted side by side
  ads.forEach(([fr, ar, c, pic], i) => {
    cell(i % 4 * 512, floor(i / 4) * 384, 512, 384, (w, h) => { pic(w, h); text(ar, w / 2, h * .76, 50, c, w - 50); text(fr, w / 2, h * .9, 34, c, w - 50); creases(w, h); });
    cell(i * 256, 768, 256, 384, (w, h) => { pic(w, h); text(ar, w / 2, h * .76, 34, c, w - 30); text(fr, w / 2, h * .88, 23, c, w - 30); });
  });
  // signs
  const S = (i, f) => cell(i * 128, 1152, 128, 128, f), ring = (c, b) => { disc('#eee', 64, 64, 62); disc(c, 64, 64, 60); disc(b, 64, 64, 46); }, blue = '#1a56a8', red = '#c8202b';
  const man = (x, y, s, c) => { disc(c, x, y - 26 * s, 7 * s); line(c, 9 * s, [x, y - 14 * s, x, y + 4 * s]); line(c, 6 * s, [x - 12 * s, y + 26 * s, x, y + 4 * s, x + 12 * s, y + 26 * s]); line(c, 5 * s, [x - 13 * s, y + 2 * s, x, y - 13 * s, x + 13 * s, y]); };
  const tri = (c, b) => { poly('#eee', [64, 4, 126, 116, 2, 116]); poly(c, [64, 8, 122, 113, 6, 113]); poly(b, [64, 32, 101, 101, 27, 101]); }, square = c => { box('#eee', 4, 4, 120, 120); box(c, 8, 8, 112, 112); };
  S(0, () => { ring(red, blue); line(red, 13, [33, 33, 95, 95]); }); S(1, () => { ring(red, blue); line(red, 13, [33, 33, 95, 95]); line(red, 13, [95, 33, 33, 95]); });
  S(2, () => { square(blue); poly('#fff', [64, 18, 112, 106, 16, 106]); man(64, 74, .85, '#111'); for (const k of [34, 50, 70, 86]) box('#111', k, 98, 8, 5); });
  S(3, () => { disc('#eee', 64, 64, 62); disc(red, 64, 64, 58); box('#fff', 22, 53, 84, 22); }); S(4, () => { square(blue); poly('#fff', [64, 20, 96, 56, 75, 56, 75, 106, 53, 106, 53, 56, 32, 56]); });
  S(5, () => { square(blue); text('P', 64, 68, 96, '#fff'); }); S(6, () => { tri(red, '#fff'); g.fillStyle = '#111'; g.beginPath(); g.ellipse(64, 94, 24, 16, 0, PI, 0); g.fill(); });
  S(7, () => { const o = [], p = []; for (let k = 0; k < 8; k++) { const a = PI / 8 + k * PI / 4; o.push(64 + cos(a) * 63, 64 + sin(a) * 63); p.push(64 + cos(a) * 57, 64 + sin(a) * 57); } poly('#fff', o); poly(red, p); text('قف', 64, 60, 62, '#fff'); });
  S(8, () => { ring(red, '#fff'); text('40', 64, 67, 56, '#111'); }); S(9, () => { tri(red, '#fff'); man(54, 78, .6, '#111'); man(74, 80, .5, '#111'); });
  S(10, () => { disc('#eee', 64, 64, 62); disc(blue, 64, 64, 58); g.strokeStyle = '#fff'; g.lineWidth = 11; for (let k = 0; k < 3; k++) { const a = k * 2.094; g.beginPath(); g.arc(64, 64, 32, a, a + 1.4); g.stroke(); disc('#fff', 64 + cos(a) * 32, 64 + sin(a) * 32, 11); } });
  S(11, () => { square(blue); box('#fff', 26, 32, 76, 52); for (const k of [32, 56, 80]) box(blue, k, 40, 16, 18); disc('#fff', 42, 90, 10); disc('#fff', 86, 90, 10); });
  S(12, () => { ring('#b8323a', '#c94a50'); line('#3a2228', 12, [35, 35, 93, 93]); line('#3a2228', 12, [93, 35, 35, 93]); });
  // the national flag: a green five-pointed star drawn as one interlaced line
  cell(512, 1280, 384, 256, (w, h) => { box('#c1272d', 0, 0, w, h); const p = []; for (let k = 0; k < 6; k++) { const a = -PI / 2 + k * 4 * PI / 5; p.push(w / 2 + cos(a) * 62, h / 2 + 5 + sin(a) * 62); } line('#006233', 11, p); });
  // cast railing (cut out), plaster, coursed stone, leaves, pierced screen (cut out)
  cell(896, 1280, 256, 256, () => { g.clearRect(0, 0, 256, 256); const c = '#2b3034'; for (const y of [6, 44, 212, 248]) box(c, 0, y, 256, 9); for (let x = 0; x < 256; x += 64) { box(c, x, 0, 9, 256); g.strokeStyle = c; g.lineWidth = 8; g.beginPath(); g.arc(x + 36, 128, 24, 0, 7); g.stroke(); line(c, 7, [x + 6, 54, x + 36, 104, x + 66, 54]); line(c, 7, [x + 6, 208, x + 36, 152, x + 66, 208]); } });
  cell(1152, 1280, 256, 256, () => { box('#f6f3ea', 0, 0, 256, 256); for (let k = 0; k < 500; k++) { g.globalAlpha = .06; const y = hash(k, 5) * 256; box(y > 150 ? '#8a7a60' : '#b8ad98', hash(k, 4) * 256 - 20, y, 10 + hash(k, 6) * 50, 3 + hash(k, 7) * 14); } for (let k = 0; k < 14; k++) { g.globalAlpha = .1; box('#6d6250', hash(k, 8) * 256, 0, 3 + hash(k, 9) * 5, 30 + hash(k, 10) * 110); } });
  cell(1408, 1280, 256, 256, () => { box('#b3a58b', 0, 0, 256, 256); for (let r = 0; r < 10; r++) for (let k = -1; k < 6; k++) { const x = k * 50 + hash(r, 1) * 40, v = 192 + hash(k, r) * 34, y = r * 25.6 + 1, w = 44 + hash(k, r + 9) * 4; box(`rgb(${v},${v * .93 | 0},${v * .82 | 0})`, x, y, w, 23); box('#fff2', x, y, w, 2); box('#0002', x, y + 21, w, 2); for (let q = 0; q < 12; q++) box(hash(q, r) < .5 ? '#0002' : '#fff2', x + hash(k + q, r) * w, y + hash(r, k + q) * 20, 4, 2); } });
  cell(1664, 1280, 256, 256, () => { box('#2c4220', 0, 0, 256, 256); for (let k = 0; k < 2200; k++) { const v = hash(k, 11), d = k / 2200; g.fillStyle = `hsl(${84 + v * 24},${34 + v * 16}%,${14 + d * 26 + hash(k, 12) * 12}%)`; g.beginPath(); g.ellipse(hash(k, 13) * 256, hash(k, 14) * 256, 8, 4, v * 6, 0, 7); g.fill(); } });
  cell(1280, 1536, 256, 256, () => { g.clearRect(0, 0, 256, 256); for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) { box('#33383c', a * 32, b * 32, 32, 5); box('#33383c', a * 32, b * 32, 5, 32); if (hash(a, b) < .38) box(hash(b, a) < .25 ? '#8d2630' : '#4b5257', a * 32, b * 32, 32, 32); } });
  const band = (y, c, ink, fr, ar) => cell(0, y, 512, 128, () => { box(c, 0, 0, 512, 128); text(ar, 384, 66, 56, ink, 216); text(fr, 128, 66, 46, ink, 216); });
  band(1408, '#f1c232', '#222', 'JOURNAUX', 'جرائد'); band(1536, '#1f5fae', '#fff', 'TÉLÉBOUTIQUE', 'مخدع هاتفي'); band(1664, '#2b2f33', '#fff', 'ARRÊT DE BUS', 'محطة الحافلات');
  cell(512, 1536, 512, 256, () => { box('#2a231c', 0, 0, 512, 256); for (let r = 0; r < 4; r++) for (let k = 0; k < 15; k++) { const h = hash(k, r + 30); box('#0008', 8 + k * 34, 11 + r * 63, 30, 47); box(`hsl(${h * 360},${40 + hash(r, k) * 35}%,${50 + h * 30}%)`, 6 + k * 34, 8 + r * 63, 29, 46); box('#fffc', 9 + k * 34, 12 + r * 63, 23, 8); box('#0004', 10 + k * 34, 30 + r * 63, 20, 16); } });
  cell(1024, 1536, 256, 256, () => { box('#f4f2ea', 0, 0, 256, 256); box('#1f5fae', 0, 0, 256, 36); text('خطوط الحافلات', 128, 19, 22, '#fff'); for (const [c, p] of [['#c8202b', [20, 220, 90, 150, 160, 150, 236, 70]], ['#1f8f5c', [30, 70, 100, 110, 130, 190, 230, 210]], ['#e0a020', [20, 140, 120, 120, 200, 180, 240, 130]]]) { line(c, 7, p); for (let k = 0; k < p.length; k += 2) { disc('#fff', p[k], p[k + 1], 7); disc(c, p[k], p[k + 1], 4); } } });
  cell(1536, 1536, 128, 256, () => { box('#a9ada8', 0, 0, 128, 256); line('#6c706c', 3, [64, 6, 64, 250]); for (const x of [14, 78]) for (let y = 200; y < 240; y += 9) { box('#5f635e', x, y, 36, 4); box('#c4c8c3', x, y + 4, 36, 2); } for (const y of [30, 120, 210]) { box('#777b76', 2, y, 6, 16); box('#777b76', 120, y, 6, 16); } box('#4c504d', 54, 118, 6, 20); poly('#f0c419', [32, 40, 50, 72, 14, 72]); line('#222', 3, [33, 47, 28, 58, 36, 58, 31, 68]); g.globalAlpha = .75; box('#efe9d8', 74, 60, 44, 56); g.globalAlpha = 1; for (let y = 68; y < 108; y += 7) box('#8a8578', 79, y, 20 + hash(y, 1) * 14, 2); });
  cell(1664, 1536, 64, 64, () => { box('#111', 0, 0, 64, 64); disc('#ff4030', 32, 12, 6); line('#ff4030', 11, [32, 25, 32, 40]); line('#ff4030', 5, [29, 42, 29, 57]); line('#ff4030', 5, [35, 42, 35, 57]); }); cell(1728, 1536, 64, 64, () => { box('#111', 0, 0, 64, 64); man(32, 34, .85, '#38ff90'); });
  box('#fff', 0, 1792, 256, 256);
  cell(256, 1792, 256, 256, () => { box('#4a3625', 0, 0, 256, 256); for (let k = 0; k < 2600; k++) { const v = hash(k, 21); g.globalAlpha = .55; disc(`hsl(${22 + v * 14},${22 + v * 18}%,${10 + hash(k, 22) * 28}%)`, hash(k, 23) * 256, hash(k, 24) * 256, 1.5 + v * 4); } g.globalAlpha = 1; for (let k = 0; k < 46; k++) { g.fillStyle = ['#8a7a3a', '#a8894a', '#6d7a38', '#c9bd98'][k % 4]; g.beginPath(); g.ellipse(hash(k, 25) * 256, hash(k, 26) * 256, 8, 3.2, hash(k, 27) * 6, 0, 7); g.fill(); } });
  cell(512, 1792, 256, 256, () => { box('#fff', 0, 0, 256, 256); for (let k = 0; k < 1500; k++) { g.globalAlpha = .1; const v = hash(k, 31) * 256; line(hash(k, 32) < .5 ? '#000' : '#888', 2, [hash(k, 33) * 256, v, hash(k, 33) * 256 + 2, v + 10]); } for (let k = 0; k < 9; k++) { g.globalAlpha = .34; const x = 14 + k * 28; line('#3a2412', 9, [x, 30, x + 7, 90, x - 3, 150]); } g.globalAlpha = 1; });
  cell(1024, 1792, 256, 256, () => { box('#cfd8df', 0, 0, 256, 256); box('#1f5fae', 0, 0, 256, 30); text('هاتف  ·  FAX  ·  PHOTOCOPIE', 128, 16, 17, '#fff', 240, 600); for (let k = 0; k < 3; k++) { const x = 14 + k * 82; box('#8fa0ac', x - 4, 48, 72, 200); box('#2b3a46', x, 60, 64, 150); box('#d8a21e', x + 24, 70, 34, 24); for (let a = 0; a < 3; a++) for (let b = 0; b < 4; b++) box('#e8ecef', x + 26 + a * 11, 104 + b * 13, 8, 9); line('#0c0f12', 11, [x + 11, 76, x + 11, 150]); line('#0c0f12', 3, [x + 11, 154, x + 18, 190, x + 34, 200, x + 40, 170]); } });
  cell(768, 1792, 256, 256, () => { box('#8f6238', 0, 0, 256, 256); for (let k = 0; k < 420; k++) { g.globalAlpha = .22; const y = hash(k, 41) * 256, x = hash(k, 42) * 256; line(hash(k, 43) < .6 ? '#4d2f16' : '#c99a63', 1 + hash(k, 44) * 2, [x - 60, y, x + 60, y + 3]); } g.globalAlpha = 1; });
}
// A small tiling map of wear: r = blotches of dirt, g = scratches, b = where rust breaks through.
function wearTexture() {
  const S = 256, r = rng(31), d = new Uint8Array(S * S * 4), noise = f0 => { const o = new Float32Array(S * S); let a = .5; for (let f = f0; f <= 128; f *= 2, a *= .55) { const g = Float32Array.from({ length: f * f }, r); for (let y = 0, i = 0; y < S; y++) { const v = y * f / S, b = floor(v), t = (v - b) ** 2 * (3 - 2 * (v - b)), r0 = b * f, r1 = (b + 1) % f * f; for (let x = 0; x < S; x++, i++) { const u = x * f / S, c = floor(u), s = (u - c) ** 2 * (3 - 2 * (u - c)), c1 = (c + 1) % f; o[i] += a * ((g[r0 + c] * (1 - s) + g[r0 + c1] * s) * (1 - t) + (g[r1 + c] * (1 - s) + g[r1 + c1] * s) * t); } } } return o; };
  const a = noise(4), b = noise(8), sm = (l, h, v) => { v = max(0, min(1, (v - l) / (h - l))); return v * v * (3 - 2 * v); };
  for (let i = 0; i < S * S; i++) { d[i * 4] = 255 * sm(.35, .75, a[i]); d[i * 4 + 2] = 255 * sm(.62, .74, b[i]); d[i * 4 + 3] = 255; }
  for (let k = 0; k < 130; k++) { let x = r() * S, y = r() * S; const t = r() * 7, L = 6 + r() * 34, v = 90 + r() * 165; for (let s = 0; s < L; s++) { x += cos(t); y += sin(t); d[((y & 255) * S + (x & 255)) * 4 + 1] = v; } }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

function streetMaterial(map, u) {
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 1, metalness: 1, alphaTest: .5 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uNight: u.night, uClock: u.clock, uWear: u.wear });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float kind, metal; uniform float uNight, uClock; varying float vShine, vMetal, vWear, vLow; varying vec2 vRub;\nbool is(float k) { return abs(kind - k) < .5; }')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 an = abs(normal), at = position;
        #ifdef USE_INSTANCING
        if (is(${FLAG}.)) { float a = position.x * 3.4 - uClock * 6. + instanceMatrix[3].x + instanceMatrix[3].z; transformed.z += sin(a) * .13 * position.x; transformed.y -= .1 * position.x * position.x + cos(a * .7) * .03 * position.x; }
        at += vec3(instanceMatrix[3].x * .37, 0., instanceMatrix[3].z * .53);
        #endif
        #ifndef USE_INSTANCING
        vWear *= .4;
        #endif
        vRub = (an.y > .7 ? at.xz : an.x > an.z ? at.zy : at.xy) * .8; vLow = position.y; vMetal = metal;`)
      .replace('#include <color_vertex>', `vColor = vec4(color, 1.); vShine = 0.; vWear = is(${TINT}.) || is(${PLAIN}.) ? 1. : is(${PIC}.) ? .55 : 0.;
        #ifdef USE_INSTANCING_COLOR
        if (is(${TINT}.)) vColor.rgb *= instanceColor;
        if (is(${PIC}.) || is(${LIT}.) || is(${BACK}.)) vMapUv += instanceColor.rg;
        if (kind > 4.5 && kind < 9.5) {              // lights: r = where this junction is in its cycle, g = which road it faces
          float t = mod(uClock + (instanceColor.r + instanceColor.g * .5) * ${CYCLE}., ${CYCLE}.); bool green = t < ${GO}., amber = !green && t < ${GO + SLOW}., cross = t > ${GO + SLOW + 1}. && t < ${CYCLE - 4}.;
          bool on = is(${RED}.) ? !green && !amber : is(${AMBER}.) ? amber : is(${GREEN}.) ? green : is(${WALK}.) ? cross : !cross;
          vShine = on ? 1.7 : 0.; if (!on) vColor.rgb *= .1; }
        #endif
        if (is(${LAMP}.)) vShine = uNight * 2.6; if (is(${LIT}.) || is(${SHINE}.)) vShine = uNight * .85; if (is(${BACK}.)) vShine = -1.;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uWear; varying float vShine, vMetal, vWear, vLow; varying vec2 vRub;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vShine < -.5) diffuseColor.rgb = vec3(.32);                      // the back of a sign: its outline, in grey
        vec3 wear = texture2D(uWear, vRub).rgb; float low = 1. - smoothstep(0., .55, vLow);
        diffuseColor.rgb *= 1. - vWear * (wear.r * .26 + low * (.18 + .3 * wear.r));          // dirt, more of it near the ground
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + .05, wear.g * .45 * vWear);
        float rust = wear.b * vWear * (vMetal > .3 && vMetal < .9 ? .25 + .6 * low : 0.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .085, .035), rust);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(.74, .3, vMetal) + wear.r * .22 * vWear + rust * .4, .1, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMetal * (1. - rust);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * max(vShine, 0.);');
  };
  return m;
}

// ---------- models ----------
// A box with cut edges: every corner vertex keeps the normal of its face, so the cut shades like a rounded edge. uv.x = 1 on the cuts (lighter, worn).
function bevelBox(w, h, d, b = min(.018, min(w, h, d) * .22)) {
  const H = [w / 2, h / 2, d / 2], P = [], NN = [], U = [], v = (s, a) => ({ p: H.map((q, i) => s[i] * (i === a ? q : q - b)), n: [0, 1, 2].map(i => i === a ? s[i] : 0) });
  const tri = (a, c, e, edge) => { const u = c.p.map((q, i) => q - a.p[i]), t = e.p.map((q, i) => q - a.p[i]), x = [u[1] * t[2] - u[2] * t[1], u[2] * t[0] - u[0] * t[2], u[0] * t[1] - u[1] * t[0]], f = [0, 1, 2].reduce((k, i) => k + x[i] * (a.n[i] + c.n[i] + e.n[i]), 0); for (const q of f < 0 ? [a, e, c] : [a, c, e]) { P.push(...q.p); NN.push(...q.n); U.push(edge, .5); } }, quad = (a, c, e, f, k) => { tri(a, c, e, k); tri(a, e, f, k); };
  for (let a = 0; a < 3; a++) { const i = (a + 1) % 3, j = (a + 2) % 3, S = (x, y, z) => { const s = [0, 0, 0]; s[a] = x; s[i] = y; s[j] = z; return s; };
    for (const x of [-1, 1]) { quad(v(S(x, -1, -1), a), v(S(x, 1, -1), a), v(S(x, 1, 1), a), v(S(x, -1, 1), a), 0); for (const y of [-1, 1]) quad(v(S(x, y, -1), a), v(S(x, y, 1), a), v(S(x, y, 1), i), v(S(x, y, -1), i), 1); } }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(v([x, y, z], 0), v([x, y, z], 1), v([x, y, z], 2), 1);
  const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', f(P, 3)); g.setAttribute('normal', f(NN, 3)); g.setAttribute('uv', f(U, 2)); g.userData.bevel = true; return g;
}
const G = { box: bevelBox, raw: (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl: (a, b, h, n = 8, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open), ball: (r, a = 10, b = 7) => new THREE.SphereGeometry(r, a, b), flat: (w, h, a = 1, b = 1) => new THREE.PlaneGeometry(w, h, a, b), cone: (r, h, n = 6) => new THREE.ConeGeometry(r, h, n), ring: (r, t, a = 5, b = 14, arc = 2 * PI) => new THREE.TorusGeometry(r, t, a, b, arc),
  turn: (n, ...q) => { const l = []; for (let i = 0; i < q.length; i += 2) l.push(new THREE.Vector2(q[i], q[i + 1])); return new THREE.LatheGeometry(l, n); } };      // a turned profile: radius, height, radius, height ...
// p(geometry, colour, x,y,z, {k: kind, c: cell, m: metal 0..1, rx,ry,rz, sx,sy,sz})
const p = (g, c, x = 0, y = 0, z = 0, o = {}) => {
  const q = piece(g, c, x, y, z, o.rx, o.ry, o.rz, o.sx, o.sy, o.sz), uv = q.attributes.uv, n = uv.count, cell = CELL[o.c || 'white'], col = q.attributes.color;
  if (g.userData.bevel) for (let i = 0; i < n; i++) if (uv.getX(i) > .5) col.setXYZ(i, ...[col.getX(i), col.getY(i), col.getZ(i)].map(v => min(1, v * 1.35 + .012)));
  if (g.userData.bevel && o.c) { q.computeBoundingBox(); const b = q.boundingBox, s = b.getSize(new THREE.Vector3()), P = q.attributes.position, [i, j] = s.x > s.z ? ['x', s.y > s.z ? 'y' : 'z'] : ['z', s.y > s.x ? 'y' : 'x']; for (let k = 0; k < n; k++) { const at = new THREE.Vector3().fromBufferAttribute(P, k); uv.setXY(k, (at[i] - b.min[i]) / s[i], (at[j] - b.min[j]) / s[j]); } }
  for (let i = 0; i < n; i++) uv.setXY(i, ...uvOf(cell, uv.getX(i), uv.getY(i)));
  q.setAttribute('kind', new THREE.BufferAttribute(new Float32Array(n).fill(o.k ?? PLAIN), 1)); q.setAttribute('metal', new THREE.BufferAttribute(new Float32Array(n).fill(o.m ?? METAL.get(c) ?? 0), 1)); return q;
};
const bar = (c, a, b, r, k = PLAIN, n = 6) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length(), g = G.cyl(r, r, L, n, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(L))); A.add(B).multiplyScalar(.5); return p(g, c, A.x, A.y, A.z, { k }); };
const model = (list, turn) => { const g = mergeGeometries(list); turn?.(g); g.userData.shared = true; return g; };
const bolts = (r, y, n = 4) => Array.from({ length: n }, (_, i) => p(G.cyl(.016, .016, .03, 6), CHROME, cos((i + .5) * 2 * PI / n) * r, y, sin((i + .5) * 2 * PI / n) * r));

const lampHead = (y, z, w = .3, B = G.box) => [p(B(w, .09, .8), DARK, 0, y, z), p(B(w * .8, .07, .66), 0xffc978, 0, y - .06, z, { k: LAMP })];
const mast = (c, h, r0, r1, foot) => [p(G.turn(10, r0 * 2.1, 0, r0 * 2.1, .03, r0 * 1.55, .05, r0 * 1.5, foot - .06, r0 * 1.62, foot - .03, r0 * 1.62, foot, r0, foot + .05, (r0 + r1) / 2, h / 2, r1, h, 0, h + .02), c), ...bolts(r0 * 1.85, .045), p(G.box(.1, .34, .02), c, 0, foot * .6, r0 * 1.5)];
const lamps = {
  tall: [model([...mast(DARK, 11, .11, .055, 1), bar(DARK, [0, 10.8, 0], [0, 11.15, 2], .045), ...lampHead(11.18, 2.3), p(G.cyl(.08, .08, .3, 8), DARK, 0, 10.75), bar(DARK, [0, 5.6, 0], [0, 5.7, -1], .035), p(G.cyl(.105, .105, .16, 8), DARK, 0, 5.6), ...lampHead(5.72, -1.2, .22)]),
    model([p(G.cyl(.07, .13, 11, 3), DARK, 0, 5.5), p(G.raw(.09, .09, 2.2), DARK, 0, 11, 1), ...lampHead(11.15, 2.3, .3, G.raw)])],
  twin: [model([...mast(DARK, 10, .11, .055, 1), bar(DARK, [0, 9.7, 0], [0, 10.15, 1.7], .045), bar(DARK, [0, 9.7, 0], [0, 10.15, -1.7], .045), p(G.cyl(.085, .085, .3, 8), DARK, 0, 9.7), p(G.ball(.07, 8, 5), DARK, 0, 10.04), ...lampHead(10.18, 2), ...lampHead(10.18, -2)]),
    model([p(G.cyl(.07, .13, 10, 3), DARK, 0, 5), p(G.raw(.09, .09, 3.4), DARK, 0, 10, 0), ...lampHead(10.18, 2, .3, G.raw), ...lampHead(10.18, -2, .3, G.raw)])],
  small: [model([...mast(STEEL, 7.6, .08, .045, .75), bar(STEEL, [0, 7.5, 0], [0, 7.9, .5], .04), bar(STEEL, [0, 7.9, .5], [0, 8, 1.3], .04), ...lampHead(8, 1.6, .24)]),
    model([p(G.cyl(.05, .1, 7.7, 3), STEEL, 0, 3.8), p(G.raw(.08, .08, 1.4), STEEL, 0, 7.8, .7), ...lampHead(8, 1.6, .24, G.raw)])] };
const LAMP_AT = [[11.1, 2.3], [10.1, 2], [7.95, 1.6]];         // height and reach of the light, per variant

const LENS = [[RED, 0xff1006], [AMBER, 0xff8a00], [GREEN, 0x00e874]];
const head = (x, y, z, s, cheap) => [p((cheap ? G.raw : G.box)(.3 * s, .92 * s, .2 * s), 0x17191b, x, y, z), ...LENS.flatMap(([k, c], i) => { const ly = y + (1 - i) * .29 * s, lz = z + .105 * s; return cheap ? [p(G.flat(.2 * s, .2 * s), c, x, ly, lz, { k })] : [p(new THREE.CircleGeometry(.105 * s, 14), c, x, ly, lz, { k }), p(G.ring(.112 * s, .012 * s, 4, 14), 0x2a2d30, x, ly, lz), ...[0, .006].map(e => { const v = new THREE.CylinderGeometry((.122 - e) * s, (.122 - e) * s, .17 * s, 10, 1, true, PI / 2, PI); if (e) { v.scale(1, 1, 1); v.index.array.reverse(); } return p(v, 0x17191b, x, ly, lz + .085 * s, { rx: -PI / 2 }); })]; })];
const walker = [p(G.box(.12, .46, .26), 0x17191b, -.14, 2.2, 0), p(G.flat(.2, .2), 0xffffff, -.205, 2.31, 0, { k: STOP, c: 'stand', ry: -PI / 2 }), p(G.flat(.2, .2), 0xffffff, -.205, 2.09, 0, { k: WALK, c: 'walk', ry: -PI / 2 }), p(G.box(.1, .18, .08), 0xe0b020, 0, 1.12, .1)];
const lights = [
  [model([p(G.turn(10, .15, 0, .15, .025, .085, .05, .07, .4, .06, .42, .06, 3.85, .065, 3.9, 0, 3.94), STEEL), ...bolts(.12, .035), ...head(0, 3.35, .18, 1), ...head(0, 1.6, .13, .5), ...walker]), model([p(G.cyl(.06, .07, 3.9, 3), STEEL, 0, 1.95), ...head(0, 3.35, .18, 1, 1)])],
  [model([...mast(DARK, 6, .11, .08, .8), bar(DARK, [0, 5.9, 0], [-1.8, 6.35, 0], .06), bar(DARK, [-1.8, 6.35, 0], [-4.4, 6.4, 0], .05), ...head(-4.3, 5.85, .1, 1.15), ...head(0, 3.2, .2, 1), ...head(0, 1.6, .16, .5), ...walker]), model([p(G.cyl(.08, .12, 6, 3), DARK, 0, 3), p(G.raw(4.4, .1, .1), DARK, -2.2, 6.3, 0), ...head(-4.3, 5.85, .1, 1.15, 1), ...head(0, 3.2, .2, 1, 1)])]];

const wheel = (z, r, w) => [p(G.ring(r - w / 2, w / 2, 7, 18), RUBBER, 0, r, z, { ry: PI / 2 }), p(G.cyl(r * .62, r * .62, w * .7, 14), 0xa9adb0, 0, r, z, { rz: PI / 2, m: .8 }), p(G.cyl(r * .22, r * .22, w * 1.1, 8), DARK, 0, r, z, { rz: PI / 2 })];
const lean = g => g.rotateZ(.13);
const mirrors = [-1, 1].flatMap(s => [bar(CHROME, [s * .27, 1.03, .3], [s * .34, 1.24, .26], .009), p(G.ball(.055, 8, 6), BLACK, s * .345, 1.27, .26, { sz: .35 }), p(G.cyl(.024, .024, .12, 8), RUBBER, s * .3, 1.03, .3, { rz: PI / 2 })]);
const scooter = [model([...wheel(-.6, .24, .11), ...wheel(.62, .24, .1), p(G.ball(.3, 12, 9), 0xffffff, 0, .56, -.45, { k: TINT, m: .25, sx: .62, sy: .75, sz: 1.5 }), p(G.box(.27, .1, .74, .04), 0x222326, 0, .82, -.36), p(G.box(.3, .08, .5, .025), 0x2c2d30, 0, .33, .12), p(G.box(.42, .62, .08, .035), 0xffffff, 0, .62, .42, { k: TINT, m: .25, rx: -.25 }), p(G.box(.14, .09, .44, .04), 0xffffff, 0, .52, .63, { k: TINT, m: .25 }), bar(0x55585c, [0, .24, .62], [0, 1.02, .36], .03), bar(BLACK, [-.33, 1.03, .3], [.33, 1.03, .3], .018), p(G.box(.26, .17, .15, .045), 0xffffff, 0, .98, .4, { k: TINT, m: .25 }), p(G.ball(.075, 10, 7), 0xf5f1dc, 0, .97, .465, { m: .5, sz: .6 }), ...[-1, 1].map(s => p(G.ball(.03, 6, 5), 0xe8871e, s * .16, .84, .47)), p(G.box(.2, .13, .012), 0xe8e6de, 0, .5, -.93), p(G.box(.2, .06, .05), 0xb01818, 0, .68, -.88), bar(CHROME, [.17, .3, -.1], [.19, .34, -.85], .045), p(G.box(.12, .16, .3), DARK, -.12, .3, -.42), bar(DARK, [-.05, .33, .02], [-.24, .02, .08], .012), ...mirrors], lean),
  model([p(G.raw(.1, .48, 1.7), 0x1b1b1c, 0, .24, 0), p(G.raw(.32, .5, .85), 0xffffff, 0, .6, -.42, { k: TINT }), p(G.raw(.4, .75, .1), 0xffffff, 0, .65, .42, { k: TINT }), p(G.raw(.6, .05, .05), 0x222326, 0, 1.03, .3)], lean)];
const moped = [model([...[-.56, .58].flatMap(z => [p(G.ring(.27, .04, 6, 18), RUBBER, 0, .31, z, { ry: PI / 2 }), p(G.ring(.235, .012, 4, 16), CHROME, 0, .31, z, { ry: PI / 2 }), p(G.cyl(.045, .045, .14, 8), CHROME, 0, .31, z, { rz: PI / 2 }), ...[0, 1, 2, 3].map(i => p(G.raw(.008, .47, .008), CHROME, 0, .31, z, { rx: i * PI / 4 }))]), p(G.box(.17, .24, .62, .05), 0xffffff, 0, .52, -.1, { k: TINT, m: .2 }), bar(0xffffff, [0, .5, .1], [0, .8, .44], .055, TINT, 8), bar(CHROME, [.05, .31, .58], [.04, .95, .37], .02), bar(CHROME, [-.05, .31, .58], [-.04, .95, .37], .02), bar(0x55585c, [0, .5, -.2], [0, .84, -.26], .02), p(G.box(.22, .1, .34, .045), 0x26211d, 0, .88, -.3), ...[-.09, .09].flatMap(x => [bar(CHROME, [x, .64, -.36], [x, .64, -.84], .01), bar(CHROME, [x, .31, -.56], [x, .64, -.72], .01)]), ...[-.45, -.6, -.75].map(z => bar(CHROME, [-.09, .645, z], [.09, .645, z], .008)), p(G.box(.13, .2, .22, .03), DARK, 0, .3, 0), ...[.24, .28, .32, .36].map(y => p(G.raw(.15, .012, .2), STEEL, 0, y, 0)), bar(CHROME, [-.3, 1.04, .26], [0, .96, .38], .013), bar(CHROME, [.3, 1.04, .26], [0, .96, .38], .013), p(G.ball(.075, 9, 7), 0xf5f1dc, 0, .88, .46, { m: .5 }), p(G.ring(.315, .035, 4, 10, PI * .8), 0xffffff, 0, .33, -.56, { k: TINT, m: .2, ry: PI / 2, sz: 1.6 }), p(G.ring(.315, .035, 4, 8, PI * .6), 0xffffff, 0, .33, .58, { k: TINT, m: .2, ry: PI / 2, sz: 1.6 }), bar(CHROME, [.1, .28, -.05], [.12, .24, -.7], .03), ...mirrors], lean),
  model([p(G.raw(.06, .5, 1.6), 0x1b1b1c, 0, .3, 0), p(G.raw(.16, .35, .7), 0xffffff, 0, .6, -.1, { k: TINT }), p(G.raw(.6, .05, .05), 0x222326, 0, 1.04, .26), p(G.raw(.2, .1, .36), 0x26211d, 0, .88, -.3)], lean)];

const FURRY = { k: TINT, c: 'fur' }, ears = (x, y, z) => [-1, 1].flatMap(s => [p(G.cone(.028, .055, 5), 0xffffff, x + s * .036, y, z, FURRY), p(G.cone(.016, .036, 4), 0xc98a80, x + s * .036, y - .002, z + .012)]);
const cats = [      // curled up asleep; stretched out on one side; sitting
  model([p(G.ball(.16, 18, 12), 0xffffff, 0, .085, 0, { ...FURRY, sx: 1.25, sy: .62 }), p(G.ball(.1, 12, 9), 0xffffff, -.1, .1, -.03, { ...FURRY, sy: .85, sz: 1.1 }), p(G.ball(.072, 12, 9), 0xffffff, .13, .085, .1, FURRY), p(G.ball(.034, 8, 6), 0xf4efe6, .135, .066, .158, { sx: 1.2, sy: .75 }), ...ears(.13, .15, .095), p(G.ball(.01, 6, 5), 0xc97a78, .136, .078, .188), ...[-1, 1].map(s => p(G.raw(.026, .004, .004), 0x2a2220, .13 + s * .032, .098, .166, { rz: s * .25 })), p(G.ring(.175, .026, 7, 16, PI * 1.1), 0xffffff, 0, .035, .01, { ...FURRY, rx: PI / 2, ry: -.3 }), p(G.ball(.034, 7, 5), 0xf4efe6, .06, .028, .165, { sx: 1.7 })]),
  model([p(G.ball(.115, 16, 11), 0xffffff, .1, .078, 0, { ...FURRY, sx: 1.35, sy: .68, sz: .95 }), p(G.ball(.12, 16, 11), 0xffffff, -.1, .08, -.01, { ...FURRY, sx: 1.25, sy: .68 }), p(G.ball(.09, 12, 8), 0xf4efe6, 0, .05, .055, { sx: 2, sy: .5, sz: .7 }), p(G.ball(.055, 10, 8), 0xffffff, .22, .075, .01, FURRY), p(G.ball(.068, 14, 10), 0xffffff, .3, .07, .02, FURRY), p(G.ball(.034, 9, 7), 0xf4efe6, .34, .052, .055, { sy: .8 }), p(G.ball(.009, 6, 5), 0xc97a78, .362, .056, .083), ...[-.01, .045].map(k => p(G.raw(.024, .004, .004), 0x2a2220, .345 + k * .5, .086 - k * .3, .074 - k * .5, { ry: .9 })), ...ears(.29, .13, -.01), ...[[.17, .27, .1], [.09, .24, .06], [-.12, .22, -.05], [-.2, .2, -.09]].flatMap(([x, z, e], i) => [p(G.ball(.05, 9, 7), 0xffffff, x, .05, .06, { ...FURRY, sz: 1.5, sy: .8 }), bar(0xffffff, [x, .042, .09], [x + e * .5, .026, z], .024, TINT, 8), p(G.ball(.029, 8, 6), 0xf4efe6, x + e * .5, .025, z + .01, { sy: .8, sz: 1.35 })]), p(G.ring(.17, .02, 7, 12, PI * .75), 0xffffff, -.3, .024, .12, { ...FURRY, rx: PI / 2, rz: 0, ry: 0 })]),
  model([p(G.ball(.12, 14, 10), 0xffffff, 0, .13, -.04, { ...FURRY, sy: 1.1, sz: 1.15 }), p(G.ball(.085, 12, 9), 0xffffff, 0, .25, .03, { ...FURRY, sy: 1.35 }), p(G.ball(.07, 12, 9), 0xffffff, 0, .39, .07, FURRY), ...ears(0, .455, .06), p(G.ball(.05, 8, 6), 0xf4efe6, 0, .24, .09), p(G.ball(.03, 7, 5), 0xf4efe6, 0, .372, .125), p(G.ball(.01, 5, 4), 0xc97a78, 0, .385, .152), ...[-1, 1].flatMap(s => [bar(0xffffff, [s * .035, .2, .09], [s * .035, .02, .11], .022, TINT), p(G.ball(.026, 6, 5), 0xf4efe6, s * .035, .02, .125), p(G.ball(.012, 6, 5), 0x4c5f1e, s * .028, .41, .131)]), p(G.ring(.13, .02, 6, 12, PI), 0xffffff, 0, .025, -.02, { ...FURRY, rx: PI / 2 })])];

const poster = (w, h, y, z, c, k = LIT) => [p(G.flat(w, h), 0xffffff, 0, y, z, { k, c }), p(G.flat(w, h), 0xffffff, 0, y, -z, { k, c, ry: PI })];
const plank = (w, h, d, x, y, z, o) => p(G.box(w, h, d), 0xffffff, x, y, z, { c: 'wood', ...o });
const M = {
  bollard: [model([p(G.turn(12, .085, 0, .085, .015, .055, .03, .05, .06, .048, .8, .054, .81, .054, .87, .046, .88, .046, .96, .056, .975, .05, 1.01, .025, 1.035, 0, 1.04), STEEL), p(G.cyl(.0545, .0545, .045, 12, true), 0xe4e6e6, 0, .84), ...bolts(.07, .02, 3)]), model([p(G.raw(.09, 1.02, .09), STEEL, 0, .51)])],
  rail: [model([p(G.box(.09, 1.06, .07, .014), DARK, -.75, .53), p(G.box(.11, .03, .09), DARK, -.75, 1.07), p(G.box(.17, .025, .15), DARK, -.75, .012), ...bolts(.075, .03).map(b => b.translate(-.75, 0, 0)), ...[.3, .6].map(y => p(G.box(1.46, .045, .028, .01), DARK, 0, y)), p(G.box(1.46, .06, .05, .016), DARK, 0, .92), ...[.3, .6, .92].map(y => p(G.box(.03, .08, .085), DARK, -.69, y))]), model([p(G.raw(.09, 1.05, .07), DARK, -.75, .525), ...[.92, .45].flatMap(y => [p(G.flat(1.5, .055), DARK, 0, y, .02), p(G.flat(1.5, .055), DARK, 0, y, -.02, { ry: PI })])])],
  ball: model([p(G.ball(.21, 18, 12), 0xc3c8cc, 0, .235), p(G.turn(14, .17, 0, .17, .02, .13, .035, .1, .06), 0x8a8d90)]),
  hydrant: model([p(G.turn(12, .16, 0, .16, .05, .1, .07, .09, .5, .13, .53, .13, .57, .1, .59, .11, .66, .09, .74, .05, .79, .035, .8, .035, .85, 0, .855), 0xffffff, 0, 0, 0, { k: TINT }), p(G.cyl(.05, .05, .38, 10), 0xffffff, 0, .45, 0, { k: TINT, rz: PI / 2 }), ...[-1, 1].map(s => p(G.cyl(.062, .062, .05, 6), CHROME, s * .2, .45, 0, { rz: PI / 2 })), p(G.cyl(.07, .07, .12, 12), 0xffffff, 0, .36, .11, { k: TINT, rx: PI / 2 }), p(G.cyl(.08, .08, .04, 6), CHROME, 0, .36, .18, { rx: PI / 2 }), ...bolts(.125, .06, 6), ...bolts(.112, .585, 6)]),
  flex: model([p(G.turn(12, .15, 0, .15, .03, .1, .05, .09, .92, .07, .96, 0, .98), 0xf2dc1e), p(G.cyl(.098, .098, .1, 12, true), 0xffffff, 0, .7), p(G.cyl(.099, .099, .1, 12, true), 0xffffff, 0, .45)]),
  sign: model([p(G.turn(8, .05, 0, .05, .02, .03, .04, .028, 2.8, 0, 2.82), STEEL), ...[2.36, 2.64].map(y => p(G.box(.1, .035, .07), STEEL, 0, y, .005)), p(G.flat(.62, .62), 0xffffff, 0, 2.5, .055, { k: PIC, c: 'sign', m: .12 }), p(G.flat(.62, .62), 0xffffff, 0, 2.5, .045, { k: BACK, c: 'sign', ry: PI, m: .5 })]),
  planter: model([...[0, 1, 2, 3].map(i => { const a = i * PI / 2; return p(G.box(.95, .8, .05, .02), 0x7a4431, sin(a) * .45, .43, cos(a) * .45, { ry: a, m: .2 }); }), ...[0, 1, 2, 3].map(i => { const a = i * PI / 2; return p(G.box(1.02, .05, .09, .014), 0x5f3527, sin(a) * .46, .83, cos(a) * .46, { ry: a, m: .2 }); }), ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => p(G.box(.1, .06, .1), 0x2b2b2c, x * .38, .03, z * .38)), p(G.flat(.88, .88), 0xffffff, 0, .78, 0, { c: 'soil', rx: -PI / 2 }), ...[[0, 1.08, 0, .4], [.24, 1, .2, .28], [-.24, 1.02, .16, .3], [.12, 1, -.26, .28], [-.2, 1.22, -.14, .26], [.16, 1.3, .06, .2]].map(([x, y, z, r], i) => { const g = new THREE.IcosahedronGeometry(r, 2), q = g.attributes.position; for (let k = 0; k < q.count; k++) { const s = .8 + .4 * hash(floor(q.getX(k) * 90) + i, floor(q.getY(k) * 90) + floor(q.getZ(k) * 90) * 3); q.setXYZ(k, q.getX(k) * s, q.getY(k) * s, q.getZ(k) * s); } return p(g, 0xffffff, x, y, z, { k: TINT, c: 'leaf', ry: x * 9 }); })]),
  bin: model([p(G.turn(14, .04, 0, .16, .01, .16, .03, .05, .05, .05, .2, .17, .21, .18, .23, .22, .78, .245, .79, .245, .84, .21, .85, .2, .78, 0, .72), 0x3f5f52, 0, 0, 0, { m: .15 }), ...Array.from({ length: 12 }, (_, i) => p(G.box(.03, .5, .012), 0x35524a, sin(i * PI / 6) * .207, .5, cos(i * PI / 6) * .207, { ry: i * PI / 6 }))]),
  wheelie: model([p(G.box(1.2, .8, .7, .05), 0xffffff, 0, .64, 0, { k: TINT }), p(G.box(1.28, .07, .8, .025), 0xffffff, 0, 1.06, 0, { k: TINT }), p(G.cyl(.4, .4, 1.22, 14, false).scale(1, 1, 1), 0xffffff, 0, 1.03, 0, { k: TINT, rz: PI / 2, sx: .5 }), ...[-.45, -.15, .15, .45].map(x => p(G.box(.04, .7, .03), 0xffffff, x, .62, .355, { k: TINT })), ...[-1, 1].map(s => p(G.box(.03, .05, .3), BLACK, s * .64, .95, 0)), ...[[-.48, .25], [.48, .25], [-.48, -.25], [.48, -.25]].flatMap(([x, z]) => [p(G.cyl(.09, .09, .05, 12), RUBBER, x, .09, z, { rz: PI / 2 }), p(G.box(.07, .1, .05), STEEL, x, .2, z)])]),
  bench: model([...[-.16, -.02, .12].map(z => plank(1.8, .045, .12, 0, .46, z)), ...[.62, .78].map(y => plank(1.8, .12, .035, 0, y, -.24 - (y - .6) * .25, { rx: -.2 })), ...[-.72, .72].flatMap(x => [p(G.box(.05, .44, .06), DARK, x, .22, .14), p(G.box(.05, .44, .06), DARK, x, .22, -.18), p(G.box(.05, .04, .4), DARK, x, .42, -.02), p(G.box(.05, .5, .04), DARK, x, .65, -.27, { rx: -.2 }), p(G.box(.05, .035, .36), DARK, x, .66, -.03), p(G.box(.12, .02, .1), DARK, x, .01, .14), p(G.box(.12, .02, .1), DARK, x, .01, -.18)])]),
  shelter: [model([p(G.box(4.1, .12, 1.7, .03), DARK, 0, 2.55, .05, { rx: .05 }), p(G.box(3.6, .05, 1.2), 0xffe8c4, 0, 2.46, .05, { k: LAMP, rx: .05 }), ...[-1.8, .4, 1.8].map(x => p(G.box(.1, 2.5, .1), DARK, x, 1.25, -.6)), ...[-1.8, 1.8].flatMap(x => [bar(DARK, [x, 2.1, -.6], [x, 2.45, .5], .03), p(G.box(.2, .03, .2), DARK, x, .015, -.6)]), ...[1, -1].map(s => p(G.flat(2.1, 2), 0xffffff, -.7, 1.3, -.6 + s * .01, { c: 'screen', ry: s > 0 ? 0 : PI })), p(G.box(1.25, 2, .12, .03), DARK, 1.12, 1.3, -.6), p(G.flat(1.1, 1.75), 0xffffff, 1.12, 1.3, -.53, { k: LIT, c: 'tall' }), p(G.flat(1.1, 1.75), 0xffffff, 1.12, 1.3, -.67, { k: LIT, c: 'tall', ry: PI }), ...[-.42, -.3, -.18].map(z => p(G.box(2.1, .035, .1), CHROME, -.7, .5, z)), ...[-1.5, .1].map(x => p(G.box(.05, .5, .3), DARK, x, .25, -.3)), p(G.flat(2.4, .32), 0xffffff, 0, 2.78, .8, { k: SHINE, c: 'stop' }), p(G.box(2.46, .38, .05), 0x2b2f33, 0, 2.78, .77), p(G.box(.76, .76, .02), DARK, -1.2, 1.55, -.585), p(G.flat(.7, .7), 0xffffff, -1.2, 1.55, -.57, { c: 'map' })]),
    model([p(G.raw(4.1, .12, 1.7), DARK, 0, 2.55, .05), p(G.raw(3.7, 2.2, .1), 0x5a6066, 0, 1.3, -.6), p(G.flat(1.1, 1.75), 0xffffff, 1.15, 1.3, -.53, { k: LIT, c: 'tall' }), p(G.raw(2.44, .36, .05), 0x2b2f33, 0, 2.78, .77)])],
  board: model([p(G.turn(14, .34, 0, .34, .04, .22, .08, .2, .1, .16, 3.5), STEEL), ...bolts(.28, .05, 8), p(G.box(4.3, 3.3, .28, .04), 0x6d7378, 0, 5.1, 0, { m: .4 }), ...poster(4, 3, 5.1, .145, 'wide'), p(G.box(3.4, .06, .7), STEEL, 0, 3.4), ...[-1.3, 0, 1.3].flatMap(x => [bar(DARK, [x, 6.7, 0], [x, 7.05, .7], .02, PLAIN, 4), p(G.box(.3, .08, .14), 0xfff1d0, x, 7.05, .75, { k: LAMP })])]),
  mupi: model([p(G.box(1.32, 2.12, .2, .05), 0x3a4045, 0, 1.52, 0, { m: .4 }), p(G.box(.62, .5, .14), 0x3a4045, 0, .25, 0, { m: .4 }), p(G.box(.9, .03, .34), DARK, 0, .015), ...poster(1.16, 1.74, 1.5, .104, 'tall'), p(G.box(1.1, .1, .22), 0x2b6a55, 0, 2.62)]),
  column: model([p(G.turn(24, .72, 0, .72, .06, .66, .1, .66, .4, .7, .44, .6, .48, .6, 2.66, .7, 2.7, .78, 2.78, .78, 2.86, .66, 2.92, .55, 3.05, .3, 3.2, .1, 3.27, .05, 3.4, .08, 3.46, 0, 3.55), 0x2f5d4c, 0, 0, 0, { m: .15 }), ...[0, 1, 2].map(i => p(new THREE.CylinderGeometry(.612, .612, 2, 9, 1, true, i * 2 * PI / 3 + .05, 2 * PI / 3 - .1), 0xffffff, 0, 1.57, 0, { k: LIT, c: 'tall' }))]),
  kiosk: [['press', 0xf1c232, 0x2f6b4f, 'shelf'], ['tele', 0x1f5fae, 0xd9d5c8, 'phones']].map(([c, awn, body, inner]) => model([p(G.box(2.3, 2.45, 1.5, .03), body, 0, 1.22, -.1), p(G.box(2.6, .14, 1.9, .04), 0x3a4045, 0, 2.52, -.05), p(G.box(2.38, .12, 1.58), 0x55524c, 0, .06, -.1), p(G.box(2.36, .54, .06), 0x33383c, 0, 2.27, .655), p(G.flat(2.3, .48), 0xffffff, 0, 2.27, .69, { k: SHINE, c }), p(G.flat(2, 1), 0xffffff, 0, 1.46, .655, { k: SHINE, c: inner }), ...[-1.03, 1.03].map(x => p(G.box(.07, 1.1, .08), 0x33383c, x, 1.46, .67)), plank(2.2, .06, .42, 0, .92, .83), ...[-.7, 0, .7].map(x => p(G.raw(.4, .1, .28), [0xd8d2c0, 0xb84a3a, 0x4a7fb0][Math.round(x + 1)], x, 1, .85)), ...Array.from({ length: 8 }, (_, i) => p(G.raw(.3125, .03, .95), i % 2 ? 0xf4f0e4 : awn, -1.094 + i * .3125, 2.0, 1.1, { rx: .32 })), ...Array.from({ length: 8 }, (_, i) => p(G.raw(.3125, .14, .015), i % 2 ? 0xf4f0e4 : awn, -1.094 + i * .3125, 1.79, 1.55)), p(G.flat(1.2, 1.6), 0xffffff, 1.156, 1.3, -.1, { k: LIT, c: 'tall', ry: PI / 2 }), p(G.flat(1.2, 1.6), 0xffffff, -1.156, 1.3, -.1, { k: LIT, c: 'tall', ry: -PI / 2 })])),
  cabinet: model([p(G.box(.92, 1.3, .42, .02), 0xb3b7b1, 0, .77, 0, { m: .12 }), p(G.box(.99, .06, .5, .02), 0x9a9e98, 0, 1.44, 0, { m: .12 }), p(G.box(.98, .13, .48), 0x77746e, 0, .065), p(G.flat(.86, 1.2), 0xffffff, 0, .77, .213, { c: 'door' }), p(G.box(.03, .16, .03), DARK, .06, .8, .225)]),
  flag: model([p(G.turn(8, .11, 0, .11, .03, .05, .06, .045, .1, .028, 6.4, 0, 6.41), 0xd9dcde, 0, 0, 0, { m: .6 }), p(G.ball(.06, 8, 6), 0xc9a44a, 0, 6.45, 0, { m: .9 }), bar(0xe8e6de, [.05, 5.1, 0], [.05, 6.35, 0], .006, PLAIN, 3), ...[0, PI].map(ry => { const g = G.flat(1.8, 1.2, 12, 3); if (ry) g.rotateY(PI); return p(g.translate(.95, 0, 0), 0xffffff, 0, 5.75, ry ? -.004 : .004, { k: FLAG, c: 'flag' }); })])
};

// ---------- traffic lights: which junctions, where the poles stand, whose turn it is ----------
function planSignals(world, clear, zebras) {
  const { nodes, edges } = world.streets, inc = nodes.map(() => []), sites = [], poles = [];
  edges.forEach(e => { if (e[2] <= 5) { inc[e[0]].push([e, 1]); inc[e[1]].push([e, -1]); } });
  const big = nodes.map((_, i) => i).filter(i => inc[i].length > 2), nearest = (x, z, r) => { let b = -1; for (const i of big) { const d = hypot(nodes[i][0] - x, nodes[i][1] - z); if (d < r) { r = d; b = i; } } return b; };
  // heading of a road as it leaves a node (dir 1 = the road starts there)
  const out = ([e, dir]) => { const q = e[8], n = q.length; return dir > 0 ? Math.atan2(q[2] - q[0], q[3] - q[1]) : Math.atan2(q[n - 4] - q[n - 2], q[n - 3] - q[n - 1]); };
  const pole = (x, z, h, w, site) => {
    // stand just before the stripes, if there are any on this road here
    for (const c of zebras) { const dx = c[0] - x, dz = c[1] - z; if (abs(sin(h - c[2])) > .35 || abs(dx * sin(h) + dz * cos(h)) > 14 || abs(dx * cos(h) - dz * sin(h)) > c[3] / 2 + 3) continue; const X = c[0] - cos(h) * (c[3] / 2 + .6) - sin(h) * (c[5] + .7), Z = c[1] + sin(h) * (c[3] / 2 + .6) - cos(h) * (c[5] + .7); if (pave(X, Z) && clear(X, Z, .3) && !world.pushOut(X, Z, .3)) { x = X; z = Z; } break; }
    if (poles.some(o => hypot(o.x - x, o.z - z) < 7 && cos(o.h - h) > .5)) return; poles.push({ x, z, h, w, site }); };
  const siteOf = (x, z, h, w) => { let s = sites.find(s => s.at.some(a => hypot(a[0] - x, a[1] - z) < 34)); if (!s) sites.push(s = { at: [], ref: h, w: 0, off: hash(x, z) }); s.at.push([x, z]); if (w > s.w) { s.w = w; s.ref = h; } return s; };
  const pave = (x, z) => { const s = world.surfaceAt(x, z); return s === 'sidewalk' || s === 'plaza'; };
  const atNode = i => { const [x, z] = nodes[i]; let s; for (const a of inc[i]) s = siteOf(x, z, out(a), a[0][3]);
    for (const a of inc[i]) { const [e, dir] = a, other = dir > 0 ? e[1] : e[0]; if (e[4] && dir > 0) continue;       // one-way road leading away
      if (inc[other].length > 2 && hypot(nodes[other][0] - x, nodes[other][1] - z) < 26) continue;                   // a short piece inside the junction
      for (let d = 5; d < 22; d++) { const c = along(e[8], dir, d); if (!c) break; const h = c[2] + PI, px = c[0] - cos(h) * (e[3] / 2 + .6), pz = c[1] + sin(h) * (e[3] / 2 + .6); if (pave(px, pz) && clear(px, pz, d < 16 ? 1.5 : .35) && !world.pushOut(px, pz, .3)) { pole(px, pz, h, e[3], s); break; } } } return s; };
  const done = new Set();
  for (const [x, z, h, w, one] of world.props.signals) {
    const n = nearest(x, z, 10); if (n >= 0) { if (!done.has(n)) { done.add(n); atNode(n); } continue; }
    const s = siteOf(x, z, h, w), j = nearest(x, z, 45), ahead = j >= 0 && sin(h) * (nodes[j][0] - x) + cos(h) * (nodes[j][1] - z) < 0 ? h + PI : h;
    for (const t of one ? [h] : j >= 0 ? [ahead] : [h, h + PI]) for (const k of [.6, 1.2, 2]) { const px = x - cos(t) * (w / 2 + k), pz = z + sin(t) * (w / 2 + k); if (pave(px, pz) && clear(px, pz, .3)) { pole(px, pz, t, w, s); break; } }
  }
  // The map lacks lights at many big crossroads that have them, so add them where two main roads meet.
  const mapped = sites.slice(), extra = big.filter(i => { const [x, z] = nodes[i], hs = inc[i].filter(a => a[0][2] <= 2).map(out); return hs.length > 2 && hs.some(a => hs.some(b => abs(sin(a - b)) > .7)) && !mapped.some(s => s.at.some(a => hypot(a[0] - x, a[1] - z) < 70)); });
  for (const i of extra) atNode(i);
  for (const s of sites) { s.x = s.at.reduce((a, b) => a + b[0], 0) / s.at.length; s.z = s.at.reduce((a, b) => a + b[1], 0) / s.at.length; }
  return { sites, poles };
}
// point and heading d metres from one end of a line
function along(q, dir, d) { const n = q.length; for (let i = 0; i + 3 < n; i += 2) { const a = dir > 0 ? i : n - 2 - i, b = a + 2 * dir, dx = q[b] - q[a], dz = q[b + 1] - q[a + 1], L = hypot(dx, dz); if (d <= L) return [q[a] + dx * d / L, q[a + 1] + dz * d / L, Math.atan2(dx, dz)]; d -= L; } return null; }

// ---------- walls and fences: a few big meshes for the whole city ----------
async function buildWalls(ctx, mat, group, breathe) {
  const { world } = ctx, chunks = new Map(), col = new THREE.Color(), { edges } = world.streets, T = 160, ways = new Map();
  // footpaths and service roads by square, to find where one really passes through a wall (one that only runs beside it opens nothing)
  for (const e of edges) if (e[2] > 4) { const q = e[8]; for (let i = 0; i + 3 < q.length; i += 2) { const g = q.slice(i, i + 4); for (let a = floor(min(g[0], g[2]) / T); a <= floor(max(g[0], g[2]) / T); a++) for (let b = floor(min(g[1], g[3]) / T); b <= floor(max(g[1], g[3]) / T); b++) { const k = a * 1000 + b, l = ways.get(k); l ? l.push(g) : ways.set(k, [g]); } } }
  const gates = (ax, az, bx, bz) => { const o = [], dx = bx - ax, dz = bz - az, L = hypot(dx, dz), seen = new Set(); for (let a = floor(min(ax, bx) / T); a <= floor(max(ax, bx) / T); a++) for (let b = floor(min(az, bz) / T); b <= floor(max(az, bz) / T); b++) for (const g of ways.get(a * 1000 + b) || []) { if (seen.has(g)) continue; seen.add(g); const ex = g[2] - g[0], ez = g[3] - g[1], d = dx * ez - dz * ex; if (abs(d) < 1e-6) continue; const t = ((g[0] - ax) * ez - (g[1] - az) * ex) / d, v = ((g[0] - ax) * dz - (g[1] - az) * dx) / d; if (t > -.01 && t < 1.01 && v > -.01 && v < 1.01) o.push(t * L); } return o; };
  const open = (x, z) => { const s = world.surfaceAt(x, z); return s === 'road' || s === 'tram' || !!world.inside(x, z)?.landmark; };
  // Hardly any wall has a height in the map. By the sea, on squares and in parks it is a parapet you look over; only round private plots is it tall.
  const isPublic = q => { let c = 1e9, n = 0, m = 0; for (let i = 0; i + 3 < q.length; i += 2) { const x = (q[i] + q[i + 2]) / 2, z = (q[i + 1] + q[i + 3]) / 2, L = hypot(q[i + 2] - q[i], q[i + 3] - q[i + 1]) || 1, nx = -(q[i + 3] - q[i + 1]) / L * 2.5, nz = (q[i + 2] - q[i]) / L * 2.5; c = min(c, ...world.meta.coast.map(l => distLine(l, x, z))); m += L; if (![1, -1].some(k => world.surfaceAt(x + nx * k, z + nz * k) === 'block' || world.inside(x + nx * k, z + nz * k))) n += L; } return c < 170 || n > m * .6; };
  const LOOK = { wall: [2.3, .11, 'plaster', 0xf3eee0], retaining_wall: [.6, .2, 'stone', 0xf4ecdc], city_wall: [6.5, .6, 'stone', 0xf3e6d0], fence: [1.7, .03, 'rail', 0xffffff] };
  // can one ride on both sides of the wall here? Then it needs a way through every 20 m or so
  const paved = (x, z) => /sidewalk|plaza|path/.test(world.surfaceAt(x, z)) && !world.inside(x, z);
  const ride = (x, z) => { const s = world.surfaceAt(x, z); return s !== 'block' && s !== 'sea' && s !== 'water' && !world.inside(x, z); };
  await breathe();
  for (const [type, height, q] of world.props.walls) {
    if (type === 'hedge') continue;             // trees.js grows those
    await breathe();
    const [H0, T, cell, tone] = LOOK[type] || LOOK.wall, low = type === 'wall' && !height && isPublic(q), H = low ? .55 : height || H0, C = CELL[cell], tint = type === 'wall' ? [0xf3eee0, 0xffffff, 0xead9bb, 0xe8e2d6][floor(hash(q[0], q[1]) * 4)] : tone;
    let since = 6 + hash(q[1], q[0]) * 10, gap = 0, start = null; const end = () => { if (start) world.addWall(...start.slice(0, 4)); start = null; };
    for (let i = 0; i + 3 < q.length; i += 2) {
      const ax = q[i], az = q[i + 1], L = hypot(q[i + 2] - ax, q[i + 3] - az); if (L < .3) continue; const n = Math.ceil(L / 3.2), ux = (q[i + 2] - ax) / L, uz = (q[i + 3] - az) / L, w = L / n;
      const gate = gates(ax, az, q[i + 2], q[i + 3]), key = floor(ax / 420) + '_' + floor(az / 420); let o = chunks.get(key); if (!o) chunks.set(key, o = { p: [], n: [], u: [], c: [] });
      // a block from s0 to s1 along the wall, t to each side, y0 to y1 high; tex puts the wall's picture on its long faces
      const block = (s0, s1, t, y0, y1, c, tex) => { col.set(c); const P = (s, k, y) => [ax + ux * s - uz * k, y, az + uz * s + ux * k];
        const quad = (a, b, d, e, nx, ny, nz, tx) => { const v = [a, b, d, a, d, e], uv = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]; v.forEach((k, m) => { o.p.push(...k); o.n.push(nx, ny, nz); o.u.push(...uvOf(tx ? C : CELL.white, uv[m][0], uv[m][1] * (tx && cell === 'stone' ? min(1, (y1 - y0) / 2.6) : 1))); o.c.push(col.r, col.g, col.b); }); };
        quad(P(s0, t, y0), P(s1, t, y0), P(s1, t, y1), P(s0, t, y1), -uz, 0, ux, tex); quad(P(s1, -t, y0), P(s0, -t, y0), P(s0, -t, y1), P(s1, -t, y1), uz, 0, -ux, tex);
        if (cell === 'rail' && tex) return; quad(P(s0, t, y1), P(s1, t, y1), P(s1, -t, y1), P(s0, -t, y1), 0, 1, 0); quad(P(s0, -t, y0), P(s0, t, y0), P(s0, t, y1), P(s0, -t, y1), -ux, 0, -uz); quad(P(s1, t, y0), P(s1, -t, y0), P(s1, -t, y1), P(s1, t, y1), ux, 0, uz); };
      for (let k = 0; k < n; k++) {
        const s = k * w, at = t => [ax + ux * (s + t * w), az + uz * (s + t * w)]; if (open(...at(.1)) || open(...at(.5)) || open(...at(.9)) || gate.some(g => g > s - 1 && g < s + w + 1)) { end(); gap += w; if (gap >= 2.6) since = 0; continue; }
        const [mx, mz] = at(.5), both = (f, k) => f(mx - uz * k, mz + ux * k) && f(mx + uz * k, mz - ux * k); if ((since > 18 || gap > 0 && gap < 2.6) && (both(ride, T + .9) || both(paved, T + .5))) { end(); gap += w; if (gap >= 2.6) since = 0; if (type === 'city_wall') { block(s, s + w, T, 3.3, H, tint, true); block(s, s + w, T + .05, 3.1, 3.3, 0xd8c6a6); for (let m = .2; m < w - .5; m += 1.6) block(s + m, s + m + .9, .25, H, H + .8, 0xd8c6a6); } continue; }
        gap = 0; since += w;
        const a = at(0), b = at(1); if (start && start[4] === i) { start[2] = b[0]; start[3] = b[1]; } else { end(); start = [...a, ...b, i]; }
        if (type === 'fence') { block(s, s + w, .12, 0, .45, 0xd9d2c2); block(s, s + w, T, .45, H, 0xffffff, true); block(s, s + .1, .05, 0, H + .08, 0x23272a); continue; }
        block(s, s + w, T, 0, H, tint, true);
        if (type === 'city_wall') { for (let m = .2; m < w - .5; m += 1.6) block(s + m, s + m + .9, .25, H, H + .8, 0xd8c6a6); continue; }
        block(s, s + w, T + .06, H, H + .1, 0xe9e4d6); if (type === 'wall' && !low) block(s, s + .34, T + .07, 0, H + .22, tint);
      }
    }
    end();
  }
  const list = []; for (const o of chunks.values()) { if (!o.p.length) continue; await breathe(); const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n), n = o.p.length / 3; g.setAttribute('position', f(o.p, 3)); g.setAttribute('normal', f(o.n, 3)); g.setAttribute('uv', f(o.u, 2)); g.setAttribute('color', f(o.c, 3)); g.setAttribute('kind', f(new Float32Array(n).fill(PLAIN), 1)); g.setAttribute('metal', f(new Float32Array(n), 1)); g.computeBoundingSphere(); const m = new THREE.Mesh(pack(ctx, g), mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); list.push(m); }
  return () => { const { x, z } = ctx.rider; for (const m of list) { const s = m.geometry.boundingSphere, d = hypot(s.center.x - x, s.center.z - z) - s.radius; m.visible = d < 650 * ctx.quality.reach; m.castShadow = d < 40; } };
}

export async function create(ctx) {
  const { world, scene, solids, quality } = ctx, low = quality.level === 'low', rest = myTurn;
  let slice = performance.now(); const breathe = async () => { if (performance.now() - slice > 5) { await rest(); slice = performance.now(); } };       // hand the frame back every 5 ms while building
  const u = { night: { value: 0 }, clock: { value: 0 }, wear: { value: wearTexture() } }, sheet = low ? 1024 : 2048, map = canvasTexture(sheet, sheet, drawSheet); map.anisotropy = low ? 2 : 8;
  const mat = streetMaterial(map, u);
  const pave = (x, z) => { const s = world.surfaceAt(x, z); return s === 'sidewalk' || s === 'plaza'; };

  // what stands where, so nothing is put on top of something else
  const taken = new Map(), cellKey = (a, b) => a * 1e5 + b;
  const take = (x, z, r) => { const k = cellKey(floor(x / 4), floor(z / 4)), l = taken.get(k); l ? l.push(x, z, r) : taken.set(k, [x, z, r]); };
  const clear = (x, z, r) => { const a = floor(x / 4), b = floor(z / 4); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const l = taken.get(cellKey(a + i, b + j)); if (l) for (let k = 0; k < l.length; k += 3) if (hypot(l[k] - x, l[k + 1] - z) < l[k + 2] + r) return false; } return true; };
  for (const [x, z] of world.props.lamps) take(x, z, .2); for (const [x, z] of world.props.trees) take(x, z, .45);
  const around = (t, k) => { const l = []; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const q = world.tileMap.get((t.i + a) * 1000 + t.j + b); if (q) l.push(...q[k]); } return l; };

  // the zebra crossings as they are painted: [x, z, heading, road width, road class, half length]
  const painted = ctx.modules.markings?.zebras, zebras = painted ? painted.map(q => [q.x, q.z, q.h, q.w, q.road?.cls ?? 3, (q.len || 3.6) / 2]) : world.props.crossings.map(c => [...c, 1.8]), zebraTiles = new Map();
  for (const q of zebras) { const t = world.tileAt(q[0], q[1]); if (!t) continue; const l = zebraTiles.get(t); l ? l.push(q) : zebraTiles.set(t, [q]); }
  const zebrasNear = t => { const l = []; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const q = zebraTiles.get(world.tileMap.get((t.i + a) * 1000 + t.j + b)); if (q) l.push(...q); } return l; };
  const onZebra = (list, x, z, m) => list.some(c => { const dx = x - c[0], dz = z - c[1]; return abs(dx * sin(c[2]) + dz * cos(c[2])) < c[5] + m && abs(dx * cos(c[2]) - dz * sin(c[2])) < c[3] / 2 + 3; });
  // a lamp that would stand in the mouth of a crossing or on a footpath moves along the kerb
  const moved = new Map(), lampsOf = t => { let l = moved.get(t); if (l) return l; const zs = zebrasNear(t); l = t.lamps.map(q => { const [x, z, h, big] = q; if (!onZebra(zs, x, z, .3) && !onPath(x, z, .5)) return q; for (const k of [2.6, -2.6, 4.4, -4.4]) { const X = x + cos(h) * k, Z = z - sin(h) * k; if (pave(X, Z) && clear(X, Z, .4) && !onZebra(zs, X, Z, .3) && !onPath(X, Z, .5) && !world.pushOut(X, Z, .3)) return [X, Z, h, big]; } return q; }); moved.set(t, l); return l; };

  // traffic lights
  const { sites, poles } = planSignals(world, clear, zebras); for (const o of poles) { take(o.x, o.z, .35); solids.add({ x: o.x, z: o.z, r: .12 }); }
  const phase = (s, h) => abs(sin(h - s.ref)) > .707 ? 1 : 0, near = new Map();
  const siteAt = (x, z) => { const k = Math.round(x / 4) * 1e5 + Math.round(z / 4); let s = near.get(k); if (s === undefined) { let b = 48; s = null; for (const q of sites) { const d = min(hypot(q.x - x, q.z - z), ...q.at.map(a => hypot(a[0] - x, a[1] - z))); if (d < b) { b = d; s = q; } } near.set(k, s); } return s; };
  // state(node index, heading) or state(x, z, heading): heading is the way the rider or driver is going. No light there = green.
  // stops: where the poles stand {x, z, h: heading of the traffic that must obey, w: road width}.
  ctx.signals = { stops: poles, sites, at: siteAt, state(a, b, c) { if (c === undefined) { const n = world.streets.nodes[a]; c = b; a = n[0]; b = n[1]; } const s = siteAt(a, b); if (!s) return 'green'; const t = (ctx.time + (s.off + phase(s, c) * .5) * CYCLE) % CYCLE; return t < GO ? 'green' : t < GO + SLOW ? 'amber' : 'red'; } };
  const poleTiles = new Map(); for (const o of poles) { const t = world.tileAt(o.x, o.z); if (!t) continue; let l = poleTiles.get(t); if (!l) poleTiles.set(t, l = []); l.push([o.x, o.z, o]); }
  const all = [], plans = new Map(); let glow = null, cull = null, n = 0, tick = 0, ahead = null, hedgesKnown = () => true, onPath = () => false, jumped = false; ctx.events.on('teleport', () => { jumped = true; });

  // The ride need not wait for the rest: it is built in small steps while you already look around.
  const furnish = async () => {
  // bus stops go to the nearest pavement
  const stops = new Map();
  for (const [x, z] of world.streets.busstops) {
    await breathe();
    const t = world.tileAt(x, z); if (!t) continue; let best = null, bd = 32; for (const n of around(t, 'edges')) { const e = world.streets.edges[n]; if (e[2] > 4 || e[2] < 1) continue; const d = distLine(e[8], x, z); if (d < bd) { bd = d; best = e; } } if (!best) continue;
    const q = best[8]; let hit = null, hd = 1e9; for (let i = 0; i + 3 < q.length; i += 2) { const dx = q[i + 2] - q[i], dz = q[i + 3] - q[i + 1], L = hypot(dx, dz) || 1, s = max(0, min(L, ((x - q[i]) * dx + (z - q[i + 1]) * dz) / L)), cx = q[i] + dx * s / L, cz = q[i + 1] + dz * s / L, d = hypot(x - cx, z - cz); if (d < hd) { hd = d; hit = [cx, cz, dx / L, dz / L, (x - cx) * -dz + (z - cz) * dx > 0 ? 1 : -1]; } }
    search: for (const roomy of [true, false]) for (const sd of [hit[4], -hit[4]]) for (const slide of [0, 5, -5, 10, -10, 15, -15]) {
      const [cx, cz, ux, uz] = hit, nx = -uz * sd, nz = ux * sd, off = best[3] / 2 + (roomy ? 1.35 : .7), px = cx + nx * off + ux * slide, pz = cz + nz * off + uz * slide, h = Math.atan2(-nx, -nz);
      if (!pave(px, pz) || !clear(px, pz, roomy ? 1.4 : .3) || world.pushOut(px, pz, .3) || (roomy && (world.ray(px, pz, nx, nz, 4) < 2.4 || !pave(px + ux * 2, pz + uz * 2) || !pave(px - ux * 2, pz - uz * 2)))) continue;
      const k = world.tileAt(px, pz); if (!k) continue; if (!stops.has(k)) stops.set(k, []); stops.get(k).push([px, pz, h, roomy]); take(px, pz, roomy ? 2.6 : .4); break search; }
  }
  // points along the tram lines, by tile
  const tram = new Map(); for (const q of world.streets.tram) { let left = 6; for (let i = 0; i + 3 < q.length; i += 2) { const dx = q[i + 2] - q[i], dz = q[i + 3] - q[i + 1], L = hypot(dx, dz); for (; left < L; left += 9) { const x = q[i] + dx * left / L, z = q[i + 1] + dz * left / L, t = world.tileAt(x, z); if (t) { if (!tram.has(t)) tram.set(t, []); tram.get(t).push([x, z, dx / L, dz / L]); } } left -= L; } }
  const degree = new Uint8Array(world.streets.nodes.length); for (const e of world.streets.edges) if (e[2] < 7) { degree[e[0]]++; degree[e[1]]++; }
  const coast = t => min(...world.meta.coast.map(q => distLine(q, t.cx, t.cz)));
  const AVENUE = /Hassan II|Forces Armées|Moulay Youssef|Mohammed V|Moulay Hassan|Houphou|Corniche|Ben Abdellah|Anfa/;

  // footpaths by the metre: nothing solid may stand on one
  const paths = new Set(), pathKey = (x, z) => floor(x) * 1e5 + floor(z);
  for (const e of world.streets.edges) { if (e[2] < 6) continue; await breathe(); const q = e[8]; for (let i = 0; i + 3 < q.length; i += 2) { const L = hypot(q[i + 2] - q[i], q[i + 3] - q[i + 1]) || 1; for (let s = 0; s <= L; s += .8) paths.add(pathKey(q[i] + (q[i + 2] - q[i]) * s / L, q[i + 1] + (q[i + 3] - q[i + 1]) * s / L)); } }
  onPath = (x, z, m = 1) => { for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (paths.has(pathKey(x + a * m, z + b * m))) return true; return false; };

  // ---- decide everything that stands in one tile, once ----
  const sun = ctx.sun?.dir || { x: -.45, z: .53 }, sl = hypot(sun.x, sun.z) || 1, colours = l => l.map(c => new THREE.Color(c));
  const FUR = colours([0xd98a3d, 0x2a2726, 0xf3efe6, 0x8d857b, 0xb9a182, 0x5c5148, 0xe0b27a]), PAINT = colours([0xb3202a, 0x1d1f22, 0xe9e7e0, 0x27548a, 0x6f7479, 0xd9601f, 0x2c6b52]), LEAVES = colours([0xffffff, 0xd8e6b0, 0xc5dcc0]), HYDRANT = colours([0xc41f22, 0xf0c419]), BINS = colours([0x2b5fa5, 0x2f7a45, 0x4a4e52]);
  const shift = ([a, b]) => new THREE.Color().setRGB(a, b, 0, THREE.LinearSRGBColorSpace), pickOf = (l, v) => l[min(l.length - 1, floor(v * l.length))];
  const SHADE = { bollard: .2, rail: .28, ball: .36, hydrant: .3, flex: .24, sign: .14, planter: .95, bin: .36, wheelie: .95, bench: .9, mupi: .7, column: 1.05, kiosk: 1.75, cabinet: .72, bike: .75, cat: .34, board: .5, flag: .2 };      // size of the soft dark patch where a thing meets the ground
  const plan = t => {
    let o = plans.get(t); if (o) return o; plans.set(t, o = { rows: [], hydrant: [], flex: [], sign: [], planter: [], bin: [], wheelie: [], bench: [], shelter: [], board: [], mupi: [], column: [], kiosk: [], cabinet: [], flag: [], bike: [], cat: [], shade: [] });
    const put = (k, x, z, h, color, variant = 0, y = KERB, s = 1) => { o[k].push([x, z, h, color, variant, y, s]); if (SHADE[k]) o.shade.push([x, z, h, null, 0, y + .012, SHADE[k] * s]); }, post = (x, z, r = .12) => solids.add({ x, z, r }), near = zebrasNear(t), onCrossing = (x, z, m) => onZebra(near, x, z, m);
    const sign = (x, z, h, n) => { put('sign', x, z, h, shift(signShift(n))); post(x, z, .08); take(x, z, .3); };
    for (const [x, z, h, roomy] of stops.get(t) || []) { if (!roomy) { sign(x, z, h + PI / 2, N.bus); continue; } put('shelter', x, z, h, shift(tallShift(floor(hash(x, z) * 8)))); solids.add({ x: x - sin(h) * .6, z: z - cos(h) * .6, w: 3.8, l: .2, h }); const sx = x + cos(h) * 2.7 + sin(h) * .5, sz = z - sin(h) * 2.7 + cos(h) * .5; if (pave(sx, sz)) sign(sx, sz, h + PI / 2, N.bus); }
    // blue signs just before a crossing, on the right of the driver
    for (const [x, z, h, w, c, half] of zebraTiles.get(t) || []) { if (c > 4 || hash(x, z) > (c < 4 ? .8 : .4)) continue; const px = x - cos(h) * (w / 2 + .5) - sin(h) * (half + .9), pz = z + sin(h) * (w / 2 + .5) - cos(h) * (half + .9); if (pave(px, pz) && clear(px, pz, .2) && !onPath(px, pz, .6)) sign(px, pz, h + PI, hash(z, x) < .8 ? N.cross : N.bump); }
    for (const [x, z, ux, uz] of tram.get(t) || []) for (const sd of [-1, 1]) {        // brown planters where the tramway leaves room, yellow posts between them
      const nx = -uz * sd, nz = ux * sd; let d = 1.5; while (d < 6 && world.surfaceAt(x + nx * d, z + nz * d) === 'tram') d += .25; if (d >= 6) continue; const out = world.surfaceAt(x + nx * (d + .5), z + nz * (d + .5)), P = k => [x + nx * k, z + nz * k], h = Math.atan2(ux, uz);
      if (out === 'road' && d >= 2.7) { const q = P(d - .7); if (world.streets.tram.every(l => distLine(l, ...q) > 2) && !onPath(...q) && !around(t, 'edges').some(n => { const e = world.streets.edges[n]; return e[2] < 6 && distLine(e[8], ...q) < e[3] / 2 + .3; }) && clear(...q, .6) && !onCrossing(...q, 1.7)) { take(...q, .6); if (hash(...q) < .8) { put('planter', ...q, h, pickOf(LEAVES, hash(q[1], q[0])), 0, 0); solids.add({ x: q[0], z: q[1], w: .95, l: .95, h }); } else { put('flex', ...q, 0, null, 0, 0); post(...q, .1); } } }
    }
    // along each road: posts, rails or steel balls on the kerb, flags on the avenues
    const sea = coast(t);
    for (const n of t.edges) {
      const e = world.streets.edges[n], [A, B, c, w, , name, , , q] = e; if (c > 4) continue; let L = 0; for (let i = 0; i + 3 < q.length; i += 2) L += hypot(q[i + 2] - q[i], q[i + 3] - q[i + 1]);
      const trimA = degree[A] > 2 ? 7 : 0, trimB = degree[B] > 2 ? 7 : 0, flags = name >= 0 && c < 4 && AVENUE.test(world.streets.names[name][0]);
      const walk = (step, off, f) => { let i = 0, base = 0, len = hypot(q[2] - q[0], q[3] - q[1]); for (let s = trimA + step / 2; s < L - trimB; s += step) { while (s > base + len && i + 5 < q.length) { base += len; i += 2; len = hypot(q[i + 2] - q[i], q[i + 3] - q[i + 1]); } const ux = (q[i + 2] - q[i]) / (len || 1), uz = (q[i + 3] - q[i + 1]) / (len || 1); f(q[i] + ux * (s - base) - uz * off, q[i + 1] + uz * (s - base) + ux * off, ux, uz, s); } };
      for (const sd of [-1, 1]) {
        const v = hash(name >= 0 ? name * 3.7 + sd : n, sd * 2 + 5), style = sea < 380 && c < 4 ? (v < .6 ? 'ball' : '') : c < 3 ? (v < .36 ? 'rail' : v < .74 ? 'bollard' : '') : c === 3 ? (v < .2 ? 'rail' : v < .6 ? 'bollard' : '') : v < .16 ? 'bollard' : '';
        if (flags) walk(26, (w / 2 + 1) * sd, (x, z, ux, uz, s) => { if (pave(x, z) && hash(floor(s / 130) + n, sd) < .6 && clear(x, z, .5) && !onPath(x, z, .7) && !onCrossing(x, z, .4)) { put('flag', x, z, -PI / 4 + (hash(x, z) - .5) * .5); post(x, z, .08); take(x, z, .2); } });
        if (!style) continue; let row = []; const close = () => { if (row.length > 2) o.rows.push([style, sd, row]); row = []; };
        walk(style === 'ball' ? 2.4 : 1.5, (w / 2 + .35) * sd, (x, z, ux, uz, s) => {
          // never more than 18 m without a way through, and always one where two pieces of road meet
          const nx = -uz * sd, nz = ux * sd, run = (s + v * 90) % 23, way = run > 18 || !trimA && s < 3.4; if (way && (run > 19.8 && run < 21.4 || s < 2)) take(x + nx * .6, z + nz * .6, 1.2);
          if (way || !pave(x + nx * .1, z + nz * .1) || !pave(x + nx * .7, z + nz * .7) || onCrossing(x, z, .7) || !clear(x, z, .12) || onPath(x + ux * .7, z + uz * .7) || onPath(x - ux * .7, z - uz * .7)) return close();
          row.push([x, z, Math.atan2(-nx, -nz)]); });
        close();
      }
    }
    // free places along the pavement
    for (const [x, z, h, c] of t.spots) {
      const a = hash(x, z), b = hash(z, x), fx = sin(h), fz = cos(h), main = c <= 2, share = main ? .52 : .36; if (a > share || onCrossing(x, z, 1.2)) continue; const v = a / share, at = d => [x - fx * d, z - fz * d];
      const back = world.ray(x, z, -fx, -fz, 7), side = h + PI / 2, one = (k, d, r, color, hh = h, variant) => { const q = at(d); if (!pave(...q) || !clear(...q, r) || onPath(...q, .5 + r)) return false; put(k, ...q, hh, color, variant); take(...q, r); return q; }, solid = (q, w, l, hh = h) => solids.add({ x: q[0], z: q[1], w, l, h: hh }); let q;
      if (v < .2) { if (clear(x, z, .3) && !onPath(x, z, .7)) sign(x, z, side, v < .06 ? N.noPark : v < .11 ? N.noStop : v < .14 ? N.faded : pickOf([N.forty, N.children, N.park, N.oneWay, N.noPark], b)); }
      else if (v < .26) { if (q = one('hydrant', 0, .3, pickOf(HYDRANT, b))) post(...q, .14); }
      else if (v < .36) one('bin', .1, .3, null);
      else if (v < .4) { if (back > 2.6 && (q = one('wheelie', .15, .9, pickOf(BINS, b)))) solid(q, 1.2, .7); }
      else if (v < .46) { if (q = one('cabinet', .2, .6, null, h + PI)) solid(q, .9, .4); }
      else if (v < .66) { const n = main ? 2 + floor(b * 3) : 1 + floor(b * 4), across = back > 3.4; for (let k = 0; k < (across ? n : 1); k++) { const s = across ? (k - (n - 1) / 2) * .85 : 0, X = x + cos(h) * s - fx * (across ? .65 : 0), Z = z - sin(h) * s - fz * (across ? .65 : 0), r = hash(X, Z); if (!pave(X, Z) || !clear(X, Z, .35) || onPath(X, Z)) continue; const H = across ? h + (r < .5 ? PI : 0) + (b - .5) * .7 : side + (r < .5 ? PI : 0), v2 = r * 7 % 1 < .6 ? 0 : 1; put('bike', X, Z, H, pickOf(PAINT, hash(Z, X)), v2); if (!v2 && r * 31 % 1 < .09) o.cat.push([X - sin(H) * .38 - cos(H) * .11, Z - cos(H) * .38 + sin(H) * .11, H + 1.3, pickOf(FUR, r * 13 % 1), 0, KERB + .845, .8]);       // a cat asleep on the saddle
        post(X, Z, .35); take(X, Z, .35); } }
      else if (v < .73) { if (back > 2.4 && (q = one('planter', .15, .6, pickOf(LEAVES, b)))) solid(q, .95, .95); }
      else if (v < .79) { if (back > 2.8) one('bench', .3, 1, null, b < .5 ? h : h + PI); }
      else if (v < .87) { if (main && back > 2.8 && (q = one('mupi', .3, .8, shift(tallShift(floor(b * 8))), side))) solid(q, 1.3, .2, side); }
      else if (v < .905) { if (main && back > 5.5 && clear(...at(1.7), 2.6) && (q = one('board', 1.7, .5, shift(wideShift(floor(b * 8))), side - .25))) post(...q, .2); }
      else if (v < .935) { if (main && back > 4 && (q = one('column', .9, .9, shift(tallShift(floor(b * 8)))))) post(...q, .66); }
      else if (v < .97) { if (back > 4.6 && (q = one('kiosk', 1.1, 1.7, shift(tallShift(floor(b * 8))), h + PI, b < .5 ? 0 : 1))) solid(q, 2.3, 1.5); }
      else if (b < .5) one('flex', -.2, .2, null);
    }
    // cats asleep beside shops, on the shady side
    for (const [x, z, h, w] of t.shops) { const r = hash(x + 3, z); if (r > .3) continue; const s = (r < .15 ? 1 : -1) * (w / 2 + .1), X = x + cos(h) * s + sin(h) * .4, Z = z - sin(h) * s + cos(h) * .4; if (world.inside(X, Z) || [[.35, 0], [-.35, 0], [0, .35], [0, -.35]].some(d => world.heightAt(X + d[0], Z + d[1]) !== world.heightAt(X, Z)) || world.surfaceAt(X, Z) === 'road' || world.ray(X, Z, sun.x / sl, sun.z / sl, 14) >= 14) continue; const v = hash(x, z + 5); put('cat', X, Z, h + (hash(z, x) - .5) * 2.4, pickOf(FUR, hash(z, x)), v < .5 ? 0 : v < .8 ? 1 : 2, world.heightAt(X, Z), .9 + hash(z, x + 7) * .25); }
    return o;
  };

  // Kerb rows wait for the hedges of trees.js: a post never stands in one, and there is a way past each end of it.
  const trees = ctx.modules.trees, finished = new Map(), hedgesOf = t => { const l = []; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const q of trees?.done?.get(world.tileMap.get((t.i + a) * 1000 + t.j + b))?.solid || []) if (q.w && q.l) l.push(q); return l; };
  hedgesKnown = () => !trees?.done || !trees.todo.length || !world.tiles.some(t => hypot(t.cx - ctx.rider.x, t.cz - ctx.rider.z) < 480 && !trees.done.has(t));
  const rowsOf = t => {
    let o = finished.get(t); if (o) return o; const p = plan(t), hedges = hedgesOf(t); finished.set(t, o = { bollard: [], rail: [], ball: [], shade: p.shade.slice() });
    const put = (k, x, z, h) => { o[k].push([x, z, h, null, 0, KERB, 1]); const e = k === 'rail' ? -.75 : 0; o.shade.push([x + cos(h) * e, z - sin(h) * e, h, null, 0, KERB + .012, SHADE[k]]); }, post = (x, z, r) => solids.add({ x, z, r });
    const hidden = (x, z) => hedges.some(q => { const dx = x - q.x, dz = z - q.z; return abs(dx * cos(q.h) - dz * sin(q.h)) < q.w / 2 + .45 && abs(dx * sin(q.h) + dz * cos(q.h)) < q.l / 2 + 1; });
    for (const [style, sd, line] of p.rows) { let row = []; const close = () => { if (row.length > 2) { for (const [x, z, h] of row) { put(style, x, z, h); if (style === 'rail') solids.add({ x, z, w: 1.5, l: .08, h }); else post(x, z, style === 'ball' ? .2 : .06); }
        if (style === 'rail') { const [x, z, h] = sd > 0 ? row[0] : row.at(-1), X = x + cos(h) * .75, Z = z - sin(h) * .75; put('bollard', X, Z, h); post(X, Z, .06); } } row = []; };
      for (const q of line) hidden(q[0], q[1]) ? close() : row.push(q); close(); }
    return o;
  };

  // ---- drawing ----
  const place = (i, o) => { o.h = i[2]; o.color = i[3]; o.variant = i[4]; o.y = i[5]; o.s = i[6]; }, lod = (to, geometry, cast) => ({ to, parts: [{ geometry, material: mat, cast }] });
  const add = s => (all.push(s), s), layer = (name, variants, more = {}) => add(Object.assign(scatter(ctx, { name: 'streetlife-' + name, items: t => (more.rows ? rowsOf : plan)(t)[name], place, variants: variants.map(lods => ({ lods })), ...more }), { late: more.rows }));
  const lampKind = (x, z, big) => big ? (hash(floor(x / 420), floor(z / 420)) < .4 ? 1 : 0) : 2;
  add(scatter(ctx, { name: 'streetlife-lamps', items: lampsOf, solid: .12, place([x, z, h, big], o) { o.h = h; o.y = KERB; o.variant = lampKind(x, z, big); }, variants: [lamps.tall, lamps.twin, lamps.small].map(([a, b]) => ({ lods: [lod(60, a, true), lod(low ? 260 : 480, b)] })), every: 14 }));
  add(scatter(ctx, { name: 'streetlife-lights', items: t => poleTiles.get(t) || [], place(i, o) { const s = i[2]; o.h = s.h + PI; o.y = KERB; o.variant = s.w > 9 ? 1 : 0; o.color = new THREE.Color().setRGB(s.site.off, phase(s.site, s.h), 0, THREE.LinearSRGBColorSpace); }, variants: lights.map(([a, b]) => ({ lods: [lod(65, a, true), lod(320, b)] })) }));
  // plan the surroundings first, so no layer has to
  { const { x, z } = ctx.rider; for (const [, t] of world.tiles.map(t => [hypot(t.cx - x, t.cz - z), t]).filter(a => a[0] < 420).sort((a, b) => a[0] - b[0])) { plan(t); await breathe(); } }
  ahead = plan;
  const far = low ? .6 : 1, close = low ? .5 : 1;
  layer('sign', [[lod(150, M.sign)]]); layer('bike', [scooter, moped].map(([a, b]) => [lod(30 * close, a, true), lod(130 * far, b)])); layer('cat', cats.map(g => [lod(40, g)]), { every: 8 });
  layer('planter', [[lod(110 * far, M.planter, true)]]); layer('hydrant', [[lod(70, M.hydrant)]]); layer('flex', [[lod(110, M.flex)]]); layer('bin', [[lod(70, M.bin)]]); layer('wheelie', [[lod(110, M.wheelie)]]); layer('bench', [[lod(80, M.bench)]]);
  layer('shelter', [[lod(60, M.shelter[0], true), lod(230, M.shelter[1])]]); layer('board', [[lod(320, M.board)]]); layer('mupi', [[lod(170, M.mupi)]]); layer('column', [[lod(180, M.column)]]); layer('kiosk', M.kiosk.map(g => [lod(180, g)])); layer('cabinet', [[lod(80, M.cabinet)]]);
  layer('flag', [[lod(260, M.flag)]]);
  // light on the ground and a soft halo round each lamp, night only: one draw call, no real lights
  glow = (() => {
    const plane = (w, k) => { const g = new THREE.PlaneGeometry(w, w).toNonIndexed(); if (!k) g.rotateX(-PI / 2); g.setAttribute('halo', new THREE.BufferAttribute(new Float32Array(6).fill(k), 1)); return g; }, g = mergeGeometries([plane(19, 0), plane(4.4, 1)]);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8, uniforms: { uNight: u.night },
      vertexShader: 'attribute float halo; varying vec2 vUv; varying float vA; varying float vH; uniform float uNight; void main(){ vUv = uv * 2. - 1.; vH = halo; vec4 p = halo > .5 ? viewMatrix * instanceMatrix * vec4(0., 1., 0., 1.) + vec4(position.xy, .4, 0.) : viewMatrix * instanceMatrix * vec4(position, 1.); vA = uNight * smoothstep(300., 90., -p.z); gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying vec2 vUv; varying float vA; varying float vH; void main(){ float d = max(0., 1. - length(vUv)); gl_FragColor = vec4(mix(vec3(.62, .41, .2) * d * d * (1.5 - .5 * d), vec3(1., .72, .4) * (pow(d, 5.) * .8 + d * d * .1), vH) * vA, 1.); }' });
    const s = scatter(ctx, { name: 'streetlife-glow', items: lampsOf, place([x, z, h, big], o) { const [y, r] = LAMP_AT[lampKind(x, z, big)]; o.x = x + sin(h) * r; o.z = z + cos(h) * r; o.h = h; o.y = .15; o.sy = y; }, variants: [{ lods: [{ to: 290, parts: [{ geometry: g, material: m, receive: false }] }] }] });
    s.group.traverse(o => { o.renderOrder = 5; }); return s;
  })();

  const walls = new THREE.Group(); walls.name = 'streetlife-walls'; scene.add(walls); cull = await buildWalls(ctx, mat, walls, breathe); cull();

  if (trees?.ready) { await Promise.race([trees.ready, new Promise(r => setTimeout(r, 12000))]); while (!hedgesKnown()) await new Promise(r => setTimeout(r, 120)); }
  { const { x, z } = ctx.rider; for (const t of world.tiles) if (hypot(t.cx - x, t.cz - z) < 300) { rowsOf(t); await breathe(); } }
  const late = { rows: true };
  layer('bollard', [[lod(32 * close, M.bollard[0], true), lod(150 * far, M.bollard[1])]], late); layer('rail', [[lod(32 * close, M.rail[0], true), lod(170 * far, M.rail[1])]], late); layer('ball', [[lod(90, M.ball)]], late);
  // soft dark patches where things touch the ground
  { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, vertexShader: 'varying vec2 v; varying float f; void main(){ v = uv * 2. - 1.; vec4 p = viewMatrix * instanceMatrix * vec4(position, 1.); f = smoothstep(55., 30., -p.z); gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec2 v; varying float f; void main(){ float d = max(0., 1. - length(v)); gl_FragColor = vec4(.03, .028, .025, d * (2. - d) * .62 * f); }' });
    const s = layer('shade', [[{ to: 56, parts: [{ geometry: new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2), material: m, receive: false }] }]], late); s.group.traverse(o => { o.renderOrder = 3; }); }
  };
  furnish().catch(e => console.error('[streetlife]', e));
  return { plans, update() {
    u.night.value = +ctx.night || 0; u.clock.value = ctx.time % (CYCLE * 100);
    for (let k = jumped ? all.length : 3; k-- > 0 && all.length;) { const l = all[n = (n + 1) % all.length]; if (!l.late || hedgesKnown()) l.update(); }           // take turns: a refresh of every layer in one frame would show
    jumped = false;
    if (glow) { const dark = u.night.value > .02; glow.group.visible = dark; if (dark) glow.update(); }
    if (++tick % 15 === 0) { cull?.(); if (!ahead) return; const { x, z } = ctx.rider; let best = null, d = 470; for (const t of world.tiles) { if (plans.has(t)) continue; const q = hypot(t.cx - x, t.cz - z); if (q < d) { d = q; best = t; } } if (best) ahead(best); }
  } };
}
