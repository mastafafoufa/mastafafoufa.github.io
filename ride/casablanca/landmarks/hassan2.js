// The Hassan II Mosque and its esplanade. Plan and heights from OpenStreetMap, proportions of the minaret measured on the reference drive.
// hassan2-paint.js paints the ornament, hassan2-stone.js is the material, hassan2-mason.js builds. Here: what stands where.
import * as THREE from 'three';
import { myTurn } from '../../engine/lib.js';
import { ornament, stoneMaterial, ASHLAR, SEBKA, ZELLIJ, CARVED, TILES, SLABS, BRONZE, NET, PLAIN, GLOW, GOLD } from './hassan2-stone.js';
import { Mason, frame, edge, move, rect, horseshoe, lobed, grow } from './hassan2-mason.js';

const NEAR = 620, C0 = [-1296, -1430];
// styles: [ornament, metres per repeat, colour]
const CREAM = 0xdfd6ca, SHADE = [PLAIN, 1, 0x9c8d78], GATE = [ASHLAR, 4, 0xeee6db], WALL = [ASHLAR, 4, CREAM], TOWER = [ASHLAR, 6, 0xe0d6ca], DEEP = [ASHLAR, 4, 0xc4b6a2], TRIM = [SLABS, 9, 0xebe3d8], MARBLE = [SLABS, 10, 0xfaf4ea], NETTED = [SEBKA, 6, 0xfbf6f0], CARVE = [CARVED, 2, 0xf5ebde], ZEL = [ZELLIJ, 3, 0xffffff], ZELS = [ZELLIJ, 1.6, 0xffffff], BAND = [NET, 6.1, 0xccd4ce], EMERALD = [ZELLIJ, 3, 0x58c288], ROOF = [TILES, 3, 0xd6d4cc], RIDGE = [PLAIN, 1, 0x3d7d52], DOOR = [BRONZE, 2.4, 0xffffff], WOOD = [CARVED, 1.6, 0x7a5a40], DARK = [SEBKA, 1.8, 0x453b31], LATTICE = [SEBKA, 1.3, 0x8d7657], GILT = [GOLD, 1, 0xf0b94a], METAL = [PLAIN, 1, 0xb4bab8], IRON = [PLAIN, 1, 0x2f4a40], LAMP = [GLOW, 1, 0xfff0d0], WATER = [PLAIN, 1, 0x4fa6b0];

// ---- pieces ----
const cornice = (M, f, y, h, out, st = TRIM) => { const L = f.l / 2; M.box(f, -L - out, L + out, y, y + h, 0, out, st); if (M.detail) M.box(f, -L - out * .5, L + out * .5, y - h * .6, y, 0, out * .5, st, 'nlrb'); };
const merlon = (M, f, u, y, w, h, deep) => { for (const [a, b, c] of M.detail ? [[1, 0, .45], [.64, .45, .76], [.3, .76, 1]] : [[1, 0, .5], [.5, .5, 1]]) M.box(f, u - w * a / 2, u + w * a / 2, y + h * b, y + h * c, -deep, 0, TRIM, M.detail ? 'nklrt' : 'nkt'); };

// A giant doorway of the prayer hall: arch within arch, tracery, a ring of zellij, a bronze door.
function giant(M, f, us, k, seen = () => true) {
  const D = M.detail, n = D ? 16 : 3, kids = [];
  for (const u of us) {
    const a = horseshoe(u, .4, 7.8 * k, 20.5 * k, n), b = horseshoe(u, .7, 5.9 * k, 17 * k, n), d = horseshoe(u, 1, 3.8 * k, 10.6 * k, n), z = grow(d, .55);
    kids.push(!D ? { p: a, d: 1.1, st: DEEP, in: TRIM, c: [{ p: d, st: DOOR }] } : { p: a, d: 1.1, st: DEEP, in: TRIM, c: [{ p: b, d: .5, st: NETTED, in: TRIM, c: [{ p: z, st: ZELS, c: [{ p: d, d: .7, st: DOOR, in: MARBLE }] }] }] }); if (!D || !seen(u)) continue;
    M.band(f, a, .8 * k, .3, CARVE); M.band(f, grow(a, .8 * k), .28, .45, TRIM); M.band(f, b, .4, .22, TRIM, -1.1); M.band(f, z, .16, .14, TRIM, -1.6);
    const spring = a[1][1] - .4; for (const s of [-1, 1]) { M.column(f, u + s * (3.9 * k + .4), .75, .4, spring, .34, MARBLE); M.box(f, u + s * (3.9 * k + .4) - .75, u + s * (3.9 * k + .4) + .75, 0, .4, 0, 1.4, MARBLE); M.column(f, u + s * (2.95 * k + .5), -.72, .4, b[1][1] - .4, .24, MARBLE); }
    for (let i = 0; i < 2; i++) M.box(f, u - 5.6 + i * .5, u + 5.6 - i * .5, .2 * i, .2 * i + .2, 0, 1.6 - i * .45, MARBLE);
  }
  return kids;
}
function hallWall(M, a, b, bays, k = 1, seen) {
  const f = edge(a, b), L = f.l / 2, us = Array.from({ length: bays }, (_, i) => (i + .5) * f.l / bays - L);
  M.carve(f, { p: rect(-L, 0, L, 23.9), st: WALL, c: giant(M, f, us, k, seen) }); M.face(f, rect(-L, 23.9, L, 25.5), [], 0, CARVE); M.face(f, rect(-L, 25.5, L, 27.4), [], 0, WALL); cornice(M, f, 27, .8, .5);
  if (M.detail) M.box(f, -L, L, 23.5, 23.9, 0, .22, TRIM);
}
// Low wings: a run of arches with a deep shaded gallery behind them.
function arcade(M, a, b, o) {
  const { pitch = 8.8, w = 5.4, h = 9.6, top = 15, deep = 3, door = false, slim = false, lite = false } = o, f = edge(a, b), D = M.detail, L = f.l / 2, n = Math.max(o.min ?? 1, Math.floor(f.l / pitch)), step = f.l / n, kids = [], W = Math.min(w, step * .74), fr = top - 3.2;
  for (let i = 0; i < n; i++) {
    const u = (i + .5) * step - L, p = horseshoe(u, .12, W, h, D ? lite ? 10 : 14 : M.arc || 3), back = horseshoe(u, .4, W * .5, h * .62, D ? 10 : 4); kids.push({ p, d: D ? deep : 0, st: D ? DEEP : SHADE, in: [ASHLAR, 4, 0xcdbba2], c: door && D ? [{ p: back, d: .4, st: DOOR, in: MARBLE }] : [] }); if (!D) continue;
    M.band(f, p, slim ? .32 : .5, .16, slim ? TRIM : CARVE); if (!slim && !lite) M.band(f, grow(p, .5), .16, .26, TRIM);
    if (!door) M.box(f, u - W * .56, u + W * .56, .12, 2, -deep, -deep + .08, ZELS, 'nt'); else M.band(f, back, .3, .12, ZELS, -deep);
    for (const s of lite ? [1] : [-1, 1]) M.column(f, u + s * (lite ? step / 2 : W / 2 + (slim ? .02 : .1)), .28, .12, p[1][1] - .12, slim ? .19 : .24, MARBLE);
  }
  M.carve(f, { p: rect(-L, 0, L, fr), st: WALL, c: kids }); M.face(f, rect(-L, fr, L, fr + 1.3), [], 0, top < 12 ? ZELS : CARVE); M.face(f, rect(-L, fr + 1.3, L, top), [], 0, WALL); cornice(M, f, top - .3, .6, .4); if (D) M.box(f, -L, L, fr - .25, fr, 0, .16, TRIM);
}
// A gate pavilion's face: one tall arch between paired columns, a heavy white cornice.
function gate(M, a, b, top = 17) {
  const f = edge(a, b), D = M.detail, L = f.l / 2; if (L < 3) { M.face(f, rect(-L, 0, L, top), [], 0, WALL); cornice(M, f, 13.6, .7, .5); cornice(M, f, top - .5, .8, .6); return; }
  const W = Math.min(5.8, L), p = horseshoe(0, .15, W, 10.6, D ? 18 : 6), inner = horseshoe(0, .5, W * .56, 7.4, D ? 12 : 5), z = grow(inner, .4), nu = (L + W / 2 + .9) / 2 + .15, room = L - W / 2 > 2.6;
  const niches = room ? [-1, 1].map(s => ({ p: lobed(s * nu, 3.6, 1.5, 3.8, 5, D ? 4 : 2), d: .7, st: LATTICE, in: TRIM })) : [];
  M.carve(f, { p: rect(-L, 0, L, 12.4), st: GATE, c: [{ p, d: 2.6, st: DEEP, in: TRIM, c: [{ p: z, st: ZELS, c: [{ p: inner, d: .4, st: DOOR, in: MARBLE }] }] }, ...niches] });
  M.face(f, rect(-L, 12.4, L, 13.6), [], 0, ZELS); M.face(f, rect(-L, 13.6, L, top), [], 0, CARVE); cornice(M, f, 13.6, .7, .7); cornice(M, f, top - .5, .8, .8);
  if (!D) return; M.band(f, p, .65, .2, CARVE); M.band(f, grow(p, .65), .2, .32, TRIM); M.band(f, z, .16, .14, TRIM, -2.6); if (room) for (const s of [-1, 1]) M.band(f, lobed(s * nu, 3.6, 1.5, 3.8, 5, 4), .25, .14, TRIM);
  for (const s of [-1, 1]) for (const d of [.35, 1.15]) M.column(f, s * (W / 2 + d + .1), .55, 0, 12.2, .27, MARBLE); M.box(f, -L, L, 12.1, 12.4, 0, .9, TRIM);
}

// ---- the minaret: 25 m square, 172 m to the parapet ----
function minaret(M) {
  const cx = -1297.3, cz = -1415.3, D = M.detail, n = D ? 5 : 1, H = 12.2;
  const win = (u, y, w, h, lobes = 5) => ({ p: lobed(u, y, w, h, D ? lobes : 3, n), d: D ? 1 : 0, st: DARK, in: TRIM }), mirror = p => p.map(([u, v]) => [-u, v]).reverse();
  const curve = (a, b, c, k) => Array.from({ length: k + 1 }, (_, i) => { const t = i / k, s = 1 - t; return [s * s * a[0] + 2 * s * t * b[0] + t * t * c[0], s * s * a[1] + 2 * s * t * b[1] + t * t * c[1]]; });
  const flank = [[-6.3, 131.4], ...curve([-6.3, 134], [-3.4, 136.6], [0, 142.4], D ? 10 : 3)], tent = [...flank, ...mirror(flank).slice(1)], hole = horseshoe(0, 131.4, 4.8, 5.4, D ? 14 : 6);
  const corner = [[-10, 142.2], [-10, 150.8], [-2, 150.8], ...curve([-2, 149.6], [-4.6, 146.4], [-10, 142.2], D ? 8 : 2).slice(0, -1)];
  for (let k = 0; k < 4; k++) {
    const t = k * Math.PI / 2, tx = .747 * Math.cos(t) + -.665 * Math.sin(t), tz = -.665 * Math.cos(t) - .747 * Math.sin(t), c = frame(cx, 0, cz, tx, tz), f = move(c, 0, 0, H);
    const windows = [win(0, 35, 2.9, 7.2), win(-6.3, 35, 2, 4.6), win(6.3, 35, 2, 4.6), win(-2.8, 99.4, 1.7, 4.2), win(2.8, 99.4, 1.7, 4.2), win(-7.9, 124, 2.1, 5.8), win(7.9, 124, 2.1, 5.8), ...[-3.1, 0, 3.1].map(u => win(u, 124, 1.7, 3.9)), ...[-6.6, -2.2, 2.2, 6.6].map(u => win(u, 152.4, 1.1, 2.3, 3))];
    const inlay = [rect(-7.6, 47, 7.6, 56.5), rect(-7.6, 87, 7.6, 97), rect(-7.6, 106, 7.6, 121)].map(p => ({ p, d: .3, st: NETTED, in: TRIM }));
    const heart = { p: rect(-7.6, 59, 7.6, 84.5), d: .3, st: NETTED, in: TRIM, c: [{ p: lobed(0, 60.4, 10.6, 21.5, 9, n), d: .4, st: CARVE, in: TRIM, c: [{ p: lobed(0, 61.4, 6, 13.6, 7, n), d: .4, st: [SEBKA, 3, 0xd9c8ae], in: TRIM, c: [{ p: lobed(0, 62, 2.6, 6.6, 5, n), d: .5, st: ZELS, in: TRIM }] }] }] };
    const green = [{ p: [...tent, ...hole.slice().reverse()], d: .25, st: EMERALD, in: TRIM }, { p: corner, d: .25, st: EMERALD, in: TRIM }, { p: mirror(corner), d: .25, st: EMERALD, in: TRIM }];
    M.carve(f, { p: rect(-H, 0, H, 156.4), st: TOWER, c: [...windows, ...inlay, heart, ...green] });
    M.face(f, rect(-H, 156.4, H, 170.6), [], 0, BAND); M.face(f, rect(-H, 170.6, H, 172.6), [], 0, TOWER);
    M.box(f, -H - .5, H + .5, 155.7, 156.7, 0, .5, TRIM); M.box(f, -H - .5, H + .5, 170.4, 171, 0, .5, TRIM); M.box(f, -H - .8, H + .8, 172, 172.7, 0, .8, TRIM);
    for (let i = 0; i < 5; i++) merlon(M, move(f, 0, 0, .5), (i - 2) * 5.45 + (i === 4 ? -.4 : i === 0 ? .4 : 0), 172.7, 3.1, 3.5, 1.2);
    if (D) {
      for (const s of [-1, 1]) { const a = s < 0 ? -H - .4 : H - 1.9; M.box(f, a, a + 2.3, 0, 155.7, 0, .4, TOWER, 'nlr'); M.box(f, a, a + 2.3 - 1.2, 156.7, 170.4, 0, .25, TRIM, 'nlr'); M.box(f, s * 8.6 - .2, s * 8.6 + .2, 46, 122, 0, .2, TRIM); }
      for (const w of windows) M.band(f, w.p, .34, .22, TRIM); for (const p of [...inlay, heart]) M.band(f, p.p, .4, .28, CARVE), M.box(f, p.p[0][0] - .4, -p.p[0][0] + .4, p.p[0][1] - .4, p.p[0][1], 0, .28, TRIM);
      M.band(f, tent, .5, .35, TRIM); M.band(f, grow(tent, 1.1), .3, .22, TRIM); M.band(f, grow(hole, -.3), .3, .3, TRIM); M.band(f, heart.c[0].p, .35, .2, TRIM, -.3); M.band(f, heart.c[0].c[0].p, .3, .2, TRIM, -.7);
      M.box(f, -H + 1.9, H - 1.9, 151.2, 151.6, 0, .25, TRIM); M.box(f, -H + 1.9, H - 1.9, 122.4, 122.8, 0, .25, TRIM); M.box(f, -H + 1.9, H - 1.9, 104, 104.4, 0, .25, TRIM);
    }
    // the lantern storey
    const h2 = 8.4, g = move(c, 0, 0, h2), W2 = [win(-2.5, 175.8, 1.6, 3.9), win(2.5, 175.8, 1.6, 3.9)], P2 = { p: rect(-5.7, 181.6, 5.7, 191.6), d: .25, st: [NET, 5.7, 0xd2d4ca], in: TRIM };
    M.carve(g, { p: rect(-h2, 172, h2, 194), st: TOWER, c: [...W2, P2] }); M.box(g, -h2 - .5, h2 + .5, 193.4, 194.4, 0, .5, TRIM); for (let i = 0; i < 5; i++) merlon(M, move(g, 0, 0, .4), (i - 2) * 3.8 + (i === 4 ? -.3 : i === 0 ? .3 : 0), 194.4, 1.8, 1.7, .7); if (D) { M.band(g, P2.p, .35, .25, CARVE); for (const w of W2) M.band(g, w.p, .28, .2, TRIM); }
  }
  const sq = h => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [cx + (a * .747 + b * .665) * h, cz + (a * -.665 + b * .747) * h]);
  M.lid(sq(12), 172.7, TRIM); M.lid(sq(8.4), 194.4, TRIM);
  M.lathe(cx, 194.4, cz, [[5.7, 0], [5.7, 1.6], [6, 1.6], [6, 2.2], [5.5, 2.2]], D ? 16 : 8, TRIM); M.lathe(cx, 196.4, cz, [[5.5, 0], [5.72, 1.2], [5.6, 2.5], [5, 4], [3.9, 5.4], [2.3, 6.6], [.8, 7.3], [.4, 7.8]], D ? 48 : 12, [PLAIN, 1, 0xf6f0e4], D ? .04 : 0);
  const balls = [[1.3, 206], [1, 208.8], [.7, 211]], pr = [[.34, 203.6]]; for (const [r, y] of balls) for (let i = 0; i <= 6; i++) { const a = Math.PI * i / 6; pr.push([Math.max(.16, Math.sin(a) * r), y - Math.cos(a) * r]); } pr.push([.12, 212.2], [.02, 215]); M.lathe(cx, 0, cz, pr, D ? 14 : 6, GILT);
}

// ---- the prayer hall, 200 x 100 m, in its own axes ----
const hp = (x, z) => [-1292.9 + x * .9984 - z * .0573, -1478.05 + x * .057 + z * .9983], box4 = (a, b) => [hp(a, -b), hp(-a, -b), hp(-a, b), hp(a, b)];      // corners from the north-east, turning left
function hallWalls(M) {
  const NE = [-1187.4, -1520.2], NW = [-1391.8, -1531.1], SW = [-1396.1, -1429], SE = [-1193.5, -1417.7]; hallWall(M, NE, NW, 16); hallWall(M, NW, SW, 7, 1.08); hallWall(M, SW, SE, 16, 1, u => u < -62 || u > 56); hallWall(M, SE, NE, 8, 1, () => false); M.lid([NE, NW, SW, SE], 27.2, WALL);
  for (const [a, b] of [[[-1273.6, -1528.5], [-1283.4, -1529.1]], [[-1301.4, -1529.9], [-1310.6, -1530.3]]]) { const f = edge(a, b), L = f.l / 2; M.carve(f, { p: rect(-L, 0, L, 23), st: WALL, c: giant(M, f, [0], .94) }); M.box(f, -L, L, 0, 23, -4, 0, WALL, 'lrt'); cornice(M, f, 22.6, .8, .4); }
}
function hallBody(M) {
  const body = box4(91.3, 41);
  for (let i = 0; i < 4; i++) { const f = edge(body[i], body[(i + 1) % 4]), L = f.l / 2, n = i % 2 ? 7 : 16, D = M.detail, kids = []; for (let k = 0; k < n; k++) { const p = lobed((k + .5) * f.l / n - L, 30.4, 1.7, 3.8, 3, D ? 5 : 1); kids.push({ p, d: D ? .6 : 0, st: DARK, in: TRIM }); if (D) M.band(f, p, .4, .18, TRIM); }
    M.carve(f, { p: rect(-L, 26, L, 37.2), st: WALL, c: kids }); M.face(f, rect(-L, 37.2, L, 39.2), [], 0, WOOD); if (D) { M.box(f, -L, L, 36.8, 37.2, 0, .3, TRIM); for (let u = -L + .8; u < L; u += 1.9) { M.box(f, u - .28, u + .28, 37.9, 39, 0, 1.5, WOOD, 'nlrb'); M.box(f, u - .24, u + .24, 37.3, 37.9, 0, .8, WOOD, 'nlrb'); } } }
}
const hall = M => { hallWalls(M); hallBody(M); };
function roofs(M) {
  const D = M.detail, air = (p, y) => [p[0], y, p[1]];
  const eaves = (a, b, y, h) => { const o = box4(a, b); M.lid(o, y, WOOD, [], true); for (let i = 0; i < 4; i++) { const f = edge(o[i], o[(i + 1) % 4]); M.box(f, -f.l / 2, f.l / 2, y, y + h, -.2, 0, RIDGE, 'n'); } return o; };
  const hips = (lo, y0, hi, y1, r) => { M.slope(lo, y0, hi, y1, ROOF); if (D) for (let i = 0; i < 4; i++) { M.ridge(air(lo[i], y0), air(hi[i], y1), r, RIDGE); M.ridge(air(hi[i], y1), air(hi[(i + 1) % 4], y1), r, RIDGE); } };
  hips(eaves(93.2, 42.9, 39.1, .45), 39.5, box4(75.3, 25.2), 49.8, .38); M.lid(box4(75.3, 25.2), 49.75, METAL);
  if (D) for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const a = hp(s * (43 + i * 6), -25), b = hp(s * (43 + i * 6), 25); M.ridge(air(a, 49.8), air(b, 49.8), .3, METAL); }
  const up = box4(39.5, 25.4); for (let i = 0; i < 4; i++) { const f = edge(up[i], up[(i + 1) % 4]); M.face(f, rect(-f.l / 2, 49, f.l / 2, 52.4), [], 0, CARVE); } hips(eaves(41, 26.9, 52.3, .4), 52.7, box4(20, 6), 61, .36); M.lid(box4(20, 6), 60.98, ROOF);
}

// ---- the wings round the court of the minaret, with three gate pavilions ----
function wings(M) {
  const A = [[-1358.5, -1427.1], [-1359.8, -1402.2]], sw = [[-1359.8, -1402.2], [-1363, -1402.2], [-1363.3, -1383.4], [-1353, -1378], [-1352.4, -1379.9]], s = [[-1312.4, -1357.5], [-1313.3, -1356.1], [-1301.9, -1349.8], [-1289.8, -1356.1], [-1290.5, -1357.7]], se = [[-1249.6, -1378.9], [-1248.9, -1377.4], [-1237.8, -1383.2], [-1237.5, -1394.9], [-1239, -1394.9]];
  arcade(M, ...A, { pitch: 8 }); arcade(M, sw[4], s[0], { door: true }); arcade(M, s[4], se[0], { door: true }); arcade(M, se[4], [-1237.9, -1420.3], { pitch: 3.6, w: 2.6, h: 8, slim: true }); arcade(M, [-1237.9, -1420.3], [-1193.5, -1417.7], { pitch: 3.6, w: 2.6, h: 8, slim: true });
  for (const [ring, back] of [[sw, [[-1344.8, -1392.5], [-1349.2, -1402.1]]], [s, [[-1295, -1368.5], [-1301, -1365.5], [-1306, -1368.6]]], [se, [[-1248.8, -1399.2], [-1254.1, -1389.1]]]]) { const all = [...ring, ...back]; for (let i = 0; i < all.length; i++) { const a = all[i], b = all[(i + 1) % all.length]; if (i < ring.length - 1) gate(M, a, b); else { const f = edge(a, b); M.face(f, rect(-f.l / 2, 0, f.l / 2, 17), [], 0, WALL); } } M.lid(all, 16.6, WALL); }
  const court = [[-1246.8, -1420.8], [-1247.7, -1399.2], [-1254.1, -1389.1], [-1294.4, -1367], [-1306.9, -1367.3], [-1345.9, -1391], [-1350.1, -1402], [-1350.1, -1426.7]]; for (let i = 0; i < 7; i++) arcade(M, court[i], court[i + 1], { pitch: 7, w: 4.4, h: 8.6, deep: 1.2, lite: true });
  M.lid([...A, sw[2], sw[3], s[2], se[2], se[3], [-1237.9, -1420.3], ...court], 14.7, WALL);
  M.lid([[-1246.8, -1420.8], [-1237.9, -1420.3], [-1193.5, -1417.7], [-1193.4, -1419]], 14.7, WALL);
}
// ---- the half-round school (madrasa) at the east end, with the green pavilions on its roof ----
function madrasa(M) {
  const P = [[-1193.5, -1417.7], [-1192.7, -1426.7], [-1171.1, -1425.2], [-1162.8, -1426.3], [-1156.2, -1428.4], [-1148.7, -1432.4], [-1142.7, -1437.1], [-1137.4, -1443.2], [-1134.4, -1447.9], [-1131.1, -1455.7], [-1126.7, -1455.6], [-1125.9, -1474.5], [-1129.6, -1474.7], [-1131.7, -1483.1], [-1135.5, -1491], [-1141.1, -1498.2], [-1147.8, -1504], [-1156.4, -1508.6], [-1164.4, -1511], [-1187.6, -1511.9]];
  for (let i = 0; i + 1 < P.length; i++) { const l = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); if (i === 9 || i === 10 || i === 11) gate(M, P[i], P[i + 1]); else arcade(M, P[i], P[i + 1], { pitch: 7, w: l > 12 ? 4.2 : l * .56, h: l < 6 ? 7 : 9, deep: 1.4, min: l < 5 ? 1 : undefined, door: l > 12 }); }
  M.lid(P, 14.7, WALL); M.lid([P[9], P[10], P[11], P[12], [-1136, -1474.9], [-1136, -1455.8]], 16.6, WALL); { const f = edge([-1136, -1474.9], [-1136, -1455.8]); M.face(f, rect(-f.l / 2, 14, f.l / 2, 17), [], 0, WALL); }
  const pavilion = (q, y0, wall, y1, k) => { const x = q.reduce((a, p) => a + p[0], 0) / q.length, z = q.reduce((a, p) => a + p[1], 0) / q.length, s = (r, n) => r.map(p => [x + (p[0] - x) * n, z + (p[1] - z) * n]); for (let i = 0; i < q.length; i++) { const f = edge(q[i], q[(i + 1) % q.length], y0), L = f.l / 2, h = wall - y0, n = Math.max(1, Math.round(f.l / 3.2)), c = Array.from({ length: n }, (_, k) => ({ p: lobed((k + .5) * f.l / n - L, .5, 1.5, h - 1.7, 3, M.detail ? 4 : 1), d: .4, st: DARK, in: TRIM })); M.carve(f, { p: rect(-L, 0, L, h - .9), st: WALL, c }); M.face(f, rect(-L, h - .9, L, h), [], 0, ZELS); if (M.detail) { for (const k of c) M.band(f, k.p, .25, .14, TRIM); M.box(f, -L - .15, L + .15, h - 1.1, h - .9, 0, .15, TRIM); } }
    const lo = s(q, 1.1), hi = s(q, k); M.lid(lo, wall, WOOD, [], true); M.slope(lo, wall + .1, hi, y1, ROOF); if (k > .05) M.lid(hi, y1, ROOF); if (M.detail) q.forEach((_, i) => M.ridge([lo[i][0], wall + .1, lo[i][1]], [hi[i][0], y1, hi[i][1]], .22, RIDGE)); if (k < .05) M.lathe(x, y1 - .3, z, [[.3, 0], [.55, .5], [.2, 1], [.35, 1.5], [.05, 2.4]], 8, GILT); };
  const turn = q => { let a = 0; q.forEach((p, i) => { const r = q[(i + 1) % q.length]; a += p[0] * r[1] - r[0] * p[1]; }); return a > 0 ? q.slice().reverse() : q; };
  pavilion(turn([[-1175.7, -1443.3], [-1176.3, -1428.2], [-1191.1, -1428.8], [-1190.5, -1443.9]]), 14.7, 18.8, 25, .02); pavilion(turn([[-1171, -1477.2], [-1189, -1478.2], [-1190, -1460], [-1172, -1459]]), 14.7, 19.2, 25.2, .3); pavilion(turn([[-1168.2, -1476.1], [-1162.8, -1476.1], [-1159, -1472.3], [-1159.1, -1462], [-1162.7, -1458.3], [-1167.9, -1458.2]]), 14.7, 18, 22.2, .35);
}

// ---- the two long arcaded buildings (library, museum) that hold the esplanade ----
function galleries(M, rings) {
  for (const r of rings) {
    let q = []; for (let i = 0; i < r.length; i += 2) q.push([r[i], r[i + 1]]); { let a = 0; q.forEach((p, i) => { const n = q[(i + 1) % q.length]; a += p[0] * n[1] - n[0] * p[1]; }); if (a > 0) q.reverse(); }
    q = q.filter((p, i) => { const a = q[(i + q.length - 1) % q.length], b = q[(i + 1) % q.length], s = Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) / (Math.hypot(p[0] - a[0], p[1] - a[1]) * Math.hypot(b[0] - p[0], b[1] - p[1])); return s > .09; });
    const inset = d => q.map((p, i) => { const a = edge(q[(i + q.length - 1) % q.length], p), b = edge(p, q[(i + 1) % q.length]), k = d / (1 + a.nx * b.nx + a.nz * b.nz); return [p[0] - (a.nx + b.nx) * k, p[1] - (a.nz + b.nz) * k]; });
    q.forEach((p, i) => { const b = q[(i + 1) % q.length]; arcade(M, p, b, { pitch: 5.4, w: 4, h: 6.2, top: 10.2, deep: 1.8, lite: true }); });
    const lo = inset(-1), hi = inset(3.4); M.lid(lo, 10.1, WOOD, [], true); M.slope(lo, 10.2, hi, 12.6, ROOF); M.lid(hi, 12.55, WALL); if (M.detail) q.forEach((_, i) => { const n = (i + 1) % q.length; M.ridge([hi[i][0], 12.6, hi[i][1]], [hi[n][0], 12.6, hi[n][1]], .2, RIDGE); M.ridge([lo[i][0], 10.2, lo[i][1]], [hi[i][0], 12.6, hi[i][1]], .2, RIDGE); });
  }
}

// ---- things standing on the esplanade. The way from the start to the door (d = metres along it, s = to its right) stays wide open ----
const AX = [-.372, -.928], way = (d, s) => [-1154.4 + AX[0] * d - AX[1] * s, -1172.1 + AX[1] * d + AX[0] * s];
function furniture(ctx, M) {
  const free = (x, z) => ['block', 'plaza', 'path'].includes(ctx.world.surfaceAt(x, z)) && !ctx.world.inside(x, z), Y = .13;
  const lamp = (x, z) => { if (!free(x, z)) return; M.lathe(x, Y, z, [[.42, 0], [.42, .35], [.24, .6], [.16, .8], [.1, 1.2], [.08, 5.2], [.14, 5.3], [.05, 5.5], [.05, 6.6], [.02, 7.2]], 8, IRON);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + .4, f = frame(x + Math.sin(a) * .85, Y + 4.7, z + Math.cos(a) * .85, Math.cos(a), -Math.sin(a)); M.box(f, -.03, .03, .55, .62, -.85, 0, IRON); M.lathe(f.x, f.y, f.z, [[.06, -.1], [.2, .05], [.25, .5]], 6, LAMP); M.lathe(f.x, f.y, f.z, [[.32, .48], [.2, .7], [.03, .9]], 6, IRON); } M.lathe(x, Y + 6.2, z, [[.06, 0], [.22, .15], [.27, .6]], 6, LAMP); M.lathe(x, Y + 6.2, z, [[.34, .58], [.2, .85], [.02, 1.1]], 6, IRON); ctx.solids.add({ x, z, r: .42 }); };
  for (let d = 6; d < 178; d += 24) for (const s of [-19, 19]) lamp(...way(d, s));
  // eight-pointed basins of zellij with a marble bowl
  const fountain = (x, z, R) => { if (!free(x, z)) return; const tip = (r, i) => { const a = i * Math.PI / 8, q = i % 2 ? r * .765 : r; return [x + Math.sin(a) * q, z + Math.cos(a) * q]; }, ring = r => Array.from({ length: 16 }, (_, i) => tip(r, i)), o = ring(R), n = ring(R - .6);
    for (let i = 0; i < 16; i++) { const j = (i + 1) % 16, f = edge(o[i], o[j], Y); M.box(f, -f.l / 2, f.l / 2, 0, .62, 0, 0, ZELS, 'n'); const g = edge(n[j], n[i], Y); M.box(g, -g.l / 2, g.l / 2, .3, .72, 0, 0, ZELS, 'n'); M.quad([o[i][0], Y + .72, o[i][1]], [o[j][0], Y + .72, o[j][1]], [n[j][0], Y + .72, n[j][1]], [n[i][0], Y + .72, n[i][1]], MARBLE, [[0, 0], [1.5, 0], [1.5, .6], [0, .6]], [0, 1, 0]); M.box(f, -f.l / 2, f.l / 2, .62, .72, 0, .06, MARBLE, 'nb'); }
    M.lid(n, Y + .46, WATER); M.lathe(x, Y, z, [[.9, .3], [.55, .6], [.4, 1], [.5, 1.4], [1.9, 1.85], [2.05, 2], [1.85, 1.98], [.3, 1.8], [.22, 2.6], [.95, 2.95], [1, 3.05], [.2, 2.95], [.1, 3.3], [.02, 3.5]], 20, MARBLE); ctx.solids.add({ x, z, r: R * .93 }); };
  for (const s of [-46, 46]) for (const [d, R] of [[62, 6.5]]) fountain(...way(d, s), R); for (const s of [-30, 30]) fountain(...way(150, s), 4.6);
  // low marble walls faced with zellij, to sit on
  for (let d = 18; d < 170; d += 24) for (const s of [-19, 19]) { const [x, z] = way(d, s); if (!free(x, z)) continue; const f = frame(x, Y, z, AX[0], AX[1]); for (const [q, w] of [[f, 0], [{ ...f, tx: -f.tx, tz: -f.tz, nx: -f.nx, nz: -f.nz }, 0]]) { M.box(move(q, 0, 0, .35 + w), -4, 4, 0, .5, -.35, 0, ZELS, 'nlr'); M.box(move(q, 0, 0, .42), -4.1, 4.1, .5, .62, -.42, 0, MARBLE, 'nlrtb'); } ctx.solids.add({ x, z, w: .8, l: 8.2, h: Math.atan2(AX[0], AX[1]) }); }
}

// The marble floor: the city's own ground triangles inside this outline, so lawns, roads and paths keep their exact edges.
const YARD = [[-1455, -1345], [-1430, -1552], [-1150, -1540], [-1052, -1452], [-984, -1165], [-1000, -1150], [-1165, -1056], [-1219, -1039], [-1310, -1180], [-1500, -1262]];
function floor(ctx) {
  const pos = [], uv = [], n = YARD.length, clip = t => { let p = t; for (let i = 0; i < n && p.length; i++) { const a = YARD[i], b = YARD[(i + 1) % n], s = q => (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]), o = []; p.forEach((q, k) => { const r = p[(k + 1) % p.length], u = s(q), v = s(r); if (u >= 0) o.push(q); if (u >= 0 !== v >= 0) { const w = u / (u - v); o.push([q[0] + (r[0] - q[0]) * w, q[1] + (r[1] - q[1]) * w]); } }); p = o; } return p; };
  for (const t of ctx.world.tiles) { if (t.cx < -1530 || t.cx > -900 || t.cz < -1640 || t.cz > -960) continue;
    for (const g of ctx.world.groundOf(t).parts) { if (g.surface !== 'block' && g.surface !== 'plaza' && g.surface !== 'path') continue; const P = g.position, I = g.index;
      for (let i = 0; i < I.length; i += 3) { const q = clip([0, 1, 2].map(k => [P[I[i + k] * 3], P[I[i + k] * 3 + 2]])); if (q.length < 3) continue; const mx = (q[0][0] + q[1][0] + q[2][0]) / 3, mz = (q[0][1] + q[1][1] + q[2][1]) / 3; if (Math.hypot(mx + 1065, mz + 1378) < 26 || Math.hypot(mx + 1402, mz + 1230) < 42) continue;      // the roundabouts
       
        for (let k = 1; k + 1 < q.length; k++) { const v = [q[0], q[k], q[k + 1]]; if ((v[1][0] - v[0][0]) * (v[2][1] - v[0][1]) - (v[1][1] - v[0][1]) * (v[2][0] - v[0][0]) > 0) v.reverse(); for (const [x, z] of v) { pos.push(x - C0[0], .145, z - C0[1]); const dx = x + 1154.4, dz = z + 1172.1; uv.push((dx * -AX[1] + dz * AX[0] + 12) / 4, (dx * AX[0] + dz * AX[1]) / 4); } } } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.computeBoundingSphere(); return g;
}

// The green beam that points to Mecca on some nights: from here a little south of due east.
function laser() {
  const from = new THREE.Vector3(-1297.3 - C0[0], 204, -1415.3 - C0[1]), bearing = 93.7 * Math.PI / 180, L = 5000, g = new THREE.CylinderGeometry(3.2, .5, L, 8, 1, true).translate(0, L / 2, 0).rotateZ(-Math.PI / 2).rotateY(-(bearing - Math.PI / 2)).translate(from.x, from.y, from.z);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x00ff4c, toneMapped: false, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide })); m.visible = false; m.renderOrder = 5; return m;
}

export async function create(ctx) {
  const group = new THREE.Group(), low = ctx.quality.level === 'low', night = { value: ctx.night || 0 }, tex = ornament(ctx), near = new THREE.Group(), breath = myTurn; group.name = 'hassan2'; group.position.set(C0[0], 0, C0[1]);
  const mat = stoneMaterial(tex, night, { bump: !low }), farMat = low ? mat : stoneMaterial(tex, night, { bump: false }), put = (g, m, to) => { g.userData.shared = true; const o = new THREE.Mesh(g, m); o.castShadow = to === near && ctx.quality.shadows; o.receiveShadow = true; to.add(o); return o; };
  const rings = ctx.world.buildings.filter(b => b.landmark === 'hassan2' && b.ring.length < 60).map(b => b.ring);
  // plain version first: the skyline is there at once, and it stays the picture from afar
  // on a phone the detail of the whole place only shows close to the hall, so the two long arcades beside the esplanade switch by themselves
  const halls = low ? rings.map(r => { const M = new Mason(false, ...C0).start('g'), n = r.length / 2; M.arc = 9; galleries(M, [r]); let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i] / n; z += r[i + 1] / n; } return { x, z, far: put(M.geometry('g'), farMat, group), near: null }; }) : [];
  const F = new Mason(false, ...C0).start('all'), count = group.userData.count = {}; F.arc = low ? 9 : 0; for (const [name, build] of Object.entries({ minaret, hall, roofs, wings, madrasa, ...low ? {} : { galleries: M => galleries(M, rings) } })) { const n = F.cur.i.length, t = performance.now(); build(F); count.ms = (count.ms || 0) + performance.now() - t; count[name] = (F.cur.i.length - n) / 3; } const far = put(F.geometry('all'), farMat, group);
  put(floor(ctx), stoneMaterial(tex, night, { bump: !low, pave: true }), group); const beam = laser(); group.add(beam); group.add(near); ctx.scene.add(group); group.updateMatrixWorld(true);
  const N = new Mason(true, ...C0); let whole = false;
  // then the carved version, one piece at a time between frames, and its shader compiled aside before it is shown
  const steps = [['wings', wings], ['minaret', minaret], ['esplanade', M => furniture(ctx, M)], ...rings.map((r, i) => ['gallery' + i, M => galleries(M, [r])]), ['walls', hallWalls], ['body', hallBody], ['madrasa', madrasa], ['roofs', roofs]];
  (async () => { near.visible = false; for (const [name, build] of steps) { await breath(); build(N.start(name)); await breath(); const h = low && name.startsWith('gallery') && halls[+name.slice(7)], o = put(N.geometry(name), mat, h ? group : near); if (h) { h.near = o; o.visible = false; } o.name = name; o.updateMatrixWorld(true); o.matrixAutoUpdate = false; } near.visible = true; try { const wait = ctx.renderer.compileAsync(near, ctx.camera, ctx.scene); near.visible = false; await wait; } catch { /* it compiles when first seen instead */ } whole = true; })().catch(e => console.error('[hassan2]', e));
  group.traverse(o => { o.matrixAutoUpdate = false; });
  return { update() {
    night.value += ((ctx.night || 0) - night.value) * .1; beam.visible = night.value > .5;
    const p = ctx.camera.position; for (const h of halls) if (h.near) { h.near.visible = Math.hypot(p.x - h.x, p.z - h.z) < 170; h.far.visible = !h.near.visible; }
    const close = whole && Math.hypot(p.x - C0[0], p.z - C0[1]) < NEAR * ctx.quality.reach; if (whole && near.visible !== close) { near.visible = close; far.visible = !close; }
  } };
}
