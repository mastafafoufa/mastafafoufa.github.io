// The former Sacré-Cœur church: white concrete, two square towers, stepped buttresses, tall pierced screens.
import { material } from './mohammedv_atlas.js';
import { lods, rect, grow } from './mohammedv_kit.js';
const W = 0xf8f5ee, S = 0xfdfbf6, ROOF = 0xd9d5cb, N = 10, STEP = 5.76, Z0 = -4.4;

// four-sided spire cap
const cap = (k, x, z, w, y, h) => { for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, b = a + Math.PI / 2, r = w * .7071; k.quad([x + Math.sin(a) * r, y, z + Math.cos(a) * r], [x + Math.sin(b) * r, y, z + Math.cos(b) * r], [x, y + h, z], [x, y + h, z], { color: S }); } };
const pin = (k, x, z, w, y0, y1, h = .9) => { k.box(x, y0, z, w, y1 - y0, w, { color: S }); cap(k, x, z, w, y1, h); };

function* church(k) {
  k.frame(-514.5, 413.9, Math.PI - .4425); const back = Z0 - N * STEP; yield;
  // three heights of wall on each side, every bay a tall pierced screen between buttresses that climb in steps
  for (const s of [-1, 1]) for (const [x, y0, y1, sill, spring, ny] of [[17.7, 0, 14.6, 2.2, 10.2, 8], [12.1, 14.6, 23.8, 16, 19.9, 5], [6.4, 23.8, 33.2, 25, 29.2, 5]]) {
    const p = s > 0 ? [x, Z0 + 1] : [-x, back], q = s > 0 ? [x, back] : [-x, Z0 + 1], a = s > 0 ? [x, Z0] : p, b = s > 0 ? q : [-x, Z0];
    k.arches(a, b, y0, y1, { n: N, w: 3, sill, spring, kind: 'pointed', depth: .55, back: k.far ? 'screenB' : null, color: W, reveal: S, lip: .18, ledge: .22, seg: 7 }); k.wall(s > 0 ? p : b, s > 0 ? a : q, y0, y1, { color: W });
    if (!k.far) for (let i = 0; i < N; i++) { const z = Z0 - STEP * (i + .5), d = s * (x - .5); k.screen([d, z + s * 1.7], [d, z - s * 1.7], sill - .1, spring + 2.7, 4, Math.round(ny * 1.35), { color: S, depth: .3 }); }
    yield; k.box(s * (x + .1), y1, (Z0 + back) / 2, .5, .5, Z0 - back, { color: S }); if (y0 === 0) k.wall(...(s > 0 ? [[x + .12, Z0], [x + .12, back]] : [[-x - .12, back], [-x - .12, Z0]]), 0, 1, { color: 0xd3ccbf });
  } yield;
  for (const s of [-1, 1]) for (let i = 0; i <= N; i++) { yield; const z = Z0 - STEP * i, B = (x0, x1, y0, y1, w = .62) => k.box(s * (x0 + x1) / 2, y0, z, x1 - x0, y1 - y0, w, { color: S });
    B(17.6, 19, 0, 9, .95); B(17.6, 18.5, 9, 14.6, .8); pin(k, s * 17.8, z, 1.05, 14.6, 17.6, 1.3);
    for (const [a, b, y, t] of [[15.6, 17.3, 14.6, 17], [13.8, 15.6, 14.6, 19.2], [12.1, 13.8, 14.6, 21.6]]) B(a, b, y, t, .5);
    B(12, 12.9, 21.6, 23.8, .8); pin(k, s * 12.2, z, .95, 23.8, 26.4, 1.2); for (const [a, b, t] of [[10.2, 11.7, 26], [8.3, 10.2, 28.4], [6.4, 8.3, 30.8]]) B(a, b, 23.8, t, .5); B(6.3, 7, 30.8, 33.2, .8); pin(k, s * 6.5, z, .9, 33.2, 36, 1.5); } yield;
  const deck = (x, y) => k.roof(rect(-x, back, x, 0), y, { color: ROOF }); deck(17.7, 14.6); deck(12.1, 23.8); yield;
  for (const s of [-1, 1]) k.quad(...(s > 0 ? [[6.4, 33.2, 1], [6.4, 33.2, back], [0, 35.2, back], [0, 35.2, 1]] : [[-6.4, 33.2, back], [-6.4, 33.2, 1], [0, 35.2, 1], [0, 35.2, back]]), { color: ROOF }); yield;
  // round east end in flat faces, one tall window each
  for (const [r, y0, y1, n, sill, spring] of [[12.1, 0, 23.8, 7, 12, 19.6], [6.4, 23.8, 33.2, 5, 25, 29.6]]) { const pt = i => { const a = Math.PI / 2 + i / n * Math.PI; return [Math.sin(a) * r, back + Math.cos(a) * r]; }; const ring = Array.from({ length: n + 1 }, (_, i) => pt(i));
    for (let i = 0; i < n; i++) { const p = pt(i), q = pt(i + 1); k.arches(p, q, y0, y1, { n: 1, w: 1.7, sill, spring, kind: 'pointed', depth: .45, back: 'screenB', color: W, lip: .14 }); pin(k, p[0], p[1], .9, y0, y1 + 1.8, 1.2); } k.roof(ring, y1, { color: ROOF }); } yield;
  k.sides(rect(-17.7, -84.4, 17.7, back), (p, q, L, i) => { if (i) { k.arches(p, q, 0, 8.6, { n: Math.round(L / 3.4), margin: .6, w: 1.3, sill: 2.6, spring: 6, kind: 'pointed', depth: .4, back: 'green', color: W, ledge: .15, lip: .1 }); } }); k.wall([-17.7, back], [-12, back], 0, 14.6, { color: W }); k.wall([12, back], [17.7, back], 0, 14.6, { color: W }); k.cornice(rect(-17.7, -84.4, 17.7, back), 8.6, .4, .4, { color: S }); k.roof(rect(-17.7, -84.4, 17.7, back), 9, { color: ROOF }); yield;
  for (const s of [-1, 1]) { const a = s > 0 ? [12, Z0 + 1] : [-17.7, Z0 + 1], b = s > 0 ? [17.7, Z0 + 1] : [-12, Z0 + 1]; k.arches(a, b, 0, 14.6, { n: 1, w: 2.2, spring: 4.4, kind: 'pointed', depth: .9, back: 'door', color: W, lip: .3 }); k.wall([a[0], a[1] + .02], [b[0], b[1] + .02], 13.4, 14.6, { color: S }); } yield;

  // west front: one very tall pointed recess, a screen as high as the nave, a stepped porch
  const F = 2.5; k.arches([-6.5, F], [6.5, F], 0, 34, { n: 1, w: 9.6, spring: 22.6, kind: 'pointed', depth: 1.5, back: k.far ? 'screenB' : null, color: W, reveal: S, lip: .45, seg: 12 }); yield;
  if (!k.far) { const z = F - 1.45; k.screen([-5, z], [5, z], 11.2, 30.6, 8, 15, { color: S, kind: 'cross', depth: .35 }); for (const x of [-2.5, 0, 2.5]) { k.box(x, 11.2, z + .3, .42, 18.5 - Math.abs(x) * 1.4, .8, { color: S }); } k.box(0, 10.6, z + .4, 10, .7, 1.2, { color: S, under: 1 }); for (const a of [-1, 1]) for (let i = 0; i < 4; i++) k.box(a * (3.35 + i * .42), 0, z + .1, .2, 10.6 - i * .9, .22, { color: S });
    let w = 5.6; k.arches([-5, z + .02], [5, z + .02], 0, 10.7, { n: 1, w, spring: 4.4, kind: 'pointed', depth: .5, back: null, color: W, lip: .3 }); for (let i = 1; i < 4; i++) { w -= .7; k.arches([-3, z - .5 * i], [3, z - .5 * i], 0, 10, { n: 1, w, spring: 4.4, kind: 'pointed', depth: .5, back: i === 3 ? 'void' : null, color: i % 2 ? S : W }); }
    k.wall([-1.75, z - 1.9], [1.75, z - 1.9], 0, 4.6, { cell: 'door' }); k.screen([-1.75, z - 1.88], [1.75, z - 1.88], 4.7, 7.4, 6, 5, { color: S, depth: .1 }); k.box(0, 4.5, z - 1.8, 3.6, .3, .3, { color: S, under: 1 }); } yield;
  k.wall([6.5, F], [6.5, 1], 0, 34, { color: W }); k.wall([-6.5, 1], [-6.5, F], 0, 34, { color: W }); k.box(0, 34, F - .8, 13, .5, 1.8, { color: S }); for (const [w, h] of [[10, 35.4], [6.6, 36.6], [3.2, 37.8]]) k.box(0, 34, F - .8, w, h - 34, 1.4, { color: S }); k.box(0, 37.8, F - .8, .26, 2.4, .26, { color: S }); k.box(0, 39.1, F - .8, 1.3, .26, .26, { color: S }); for (const x of [-5.6, 5.6]) pin(k, x, F - .4, 1, 0, 35.6, 1.6); yield;
  for (let i = 0; i < 4; i++) k.box(0, 0, F + .35 * (4 - i) / 2 - .4, 36, .16 * (i + 1), 1 + .7 * (4 - i), { color: 0xddd6c8 }); yield;

  // towers: corner fins, three slots up each face, then two smaller stages with a crown of pinnacles
  for (const s of [-1, 1]) { yield; const x = s * 9.3, z = -.3, sq = h => rect(x - h, z - h, x + h, z + h);
    k.sides(sq(2.85), (p, q, L, i) => { k.arches(p, q, 0, 9.4, { n: 1, w: 2.3, sill: i ? 2 : .6, spring: 4.8, kind: 'pointed', depth: .8, back: i ? 'screenB' : 'door', color: W, lip: .28 }); k.arches(p, q, 9.4, 39.4, { n: 3, margin: .75, w: .92, sill: 10.6, spring: 36, kind: 'pointed', depth: .5, back: k.far ? 'screenB' : null, color: W, reveal: S });
      if (!k.far) { const L2 = 5.7, d = [(q[1] - p[1]) / L2 * .5, -(q[0] - p[0]) / L2 * .5], f = t => [p[0] + (q[0] - p[0]) * t + d[0], p[1] + (q[1] - p[1]) * t + d[1]]; k.screen(f(.12), f(.88), 10.5, 20.1, 6, 13, { color: S, depth: .2 }); k.wall(f(.12), f(.88), 20.1, 37.5, { cell: 'screenB', nx: 2, ny: 8, keep: 1 }); for (const y of [20, 29]) { const a = f(.12), b = f(.88); k.box((a[0] + b[0]) / 2 - d[0] * .5, y, (a[1] + b[1]) / 2 - d[1] * .5, i % 2 ? .4 : 4.4, .35, i % 2 ? 4.4 : .4, { color: S }); } } });
    for (const a of [-1, 1]) for (const b of [-1, 1]) { k.box(x + a * 2.7, 0, z + b * 2.7, 1.15, 12, 1.15, { color: S }); k.box(x + a * 2.68, 12, z + b * 2.68, .95, 14, .95, { color: S }); pin(k, x + a * 2.62, z + b * 2.62, .8, 26, 42.2, 1.7); pin(k, x + a * 1.95, z + b * 1.95, .6, 40, 47.6, 1.4); pin(k, x + a * 1.05, z + b * 1.05, .4, 46, 50.4, 1); }
    for (const y of [7.8, 9.2, 25.8]) k.cornice(sq(2.95), y, .3, .28, { color: S }); if (!k.far) for (const a of [-1, 1]) for (const d of [-.3, 0, .3]) k.box(x + a * 2.7 + d, 0, z + 3.32, .15, 25.6, .16, { color: S });      // ribs on the corner piers
    k.cornice(sq(2.85), 39.4, .5, .25, { color: S }); k.roof(sq(3.1), 39.9, { color: ROOF }); for (const [a, b] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) pin(k, x + a * 2.6, z + b * 2.6, .6, 39.9, 41.6, 1.1);
    k.sides(sq(1.95), (p, q) => k.arches(p, q, 39.9, 45.8, { n: 2, margin: .3, w: 1, sill: 41, spring: 43.6, kind: 'pointed', depth: .5, back: 'void', color: W, lip: .1 })); k.cornice(sq(1.95), 45.8, .35, .2, { color: S }); k.roof(sq(2.1), 46.15, { color: ROOF });
    k.sides(sq(1.05), (p, q) => k.arches(p, q, 46, 49.6, { n: 1, w: .8, sill: 46.8, spring: 48.3, kind: 'pointed', depth: .3, back: 'void', color: W })); k.dome(x, z, 1.05, 49.6, 1.5, { color: S }); cap(k, x, z, .3, 51, 1.8); } yield;
}

export async function create(ctx) { const mat = material(ctx), set = lods(ctx, mat); set.add('church', -530, 446, 240, church); return { update() { set.update(); mat.userData.setNight(ctx.night || 0); } }; }
