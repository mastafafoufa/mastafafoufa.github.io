// The old medina's rampart along the boulevard: wall with battlements, Bab el-Kebir (ride through it), the clock tower, and the covered bazaar lane behind.
import { Mason, materials, landmark, breathe, horseshoe, round, square, lights, SURF, TAU } from './medina_kit.js';
import { rng } from '../../engine/lib.js';
import { distLine } from '../../engine/world.js';

let lamps = [];                                                          // every lantern of the gate and the bazaar, for the light they throw after dark
const OCHRE = 0xe3cc93, PALE = 0xefe0b6, TRIM = 0xcfa65c, STONE = 0xd8b988, CREAM = 0xeee3c6, WOOD = 0x6b4527, DARKWOOD = 0x4a2f1c, GREEN = 0x2f7a57, REED = 0xc2a673, { plaster, rampart, rubble, ashlar, planks, paving } = SURF;
const FROM = [-119.7, -170.9], TO = [240, -271.4], GATE = [86.8, -191.6], TOWER = [143, -189.9];

export async function create(ctx) {
  const line = takeWall(ctx.world); return landmark(ctx, { name: 'medina', x: 80, z: -200, reach: 230, far: 1800, sketch: () => sketch(materials(ctx), line), build: () => build(ctx, line) });
}
function sketch(K, line) {
  const M = new Mason(80, -200); M.on(rampart); for (let k = 0; k + 1 < line.length; k++) { let [a, b] = [line[k], line[k + 1]]; if (b[0] > 80 && b[0] < 87) continue; if (a[0] > 86 && a[0] < 87) a = [92, a[1]]; const l = M.edge(a, b); M.box(0, 0, 0, l, 6.1, .9, OCHRE); }
  for (const m of [-1, 1]) { M.at(GATE[0] + m * 5, 0, GATE[1], 0); M.box(0, 0, 0, 2.6, 11.4, 6, OCHRE); } M.at(GATE[0], 0, GATE[1], 0).box(0, 7, 0, 8, 3, 5, STONE); M.at(TOWER[0], 0, TOWER[1], 0); for (const [y, w, h] of [[0, 4.6, 13.6], [13.6, 3.4, 5], [18.6, 3.2, 3]]) M.box(0, y, 0, w, h, w, OCHRE); M.lathe(0, 0, [[1.3, 21.6], [1.2, 23.2], [0, 24.4]], 10, CREAM); return [M.mesh(K.wall)];
}
async function build(ctx, line) {
  const { world, solids } = ctx, K = materials(ctx), low = ctx.quality.level === 'low', cx = 80, cz = -200, r = rng(5); lamps = []; const M = new Mason(cx, cz), D = new Mason(cx, cz), L = new Mason(cx, cz), S = new Mason(cx, cz), all = [M, D, L, S];
  const T = .9, H = 5.6;                                                 // thickness and height of the rampart
  // ---- where streets pass through the wall
  const doors = []; for (const e of world.streets.edges) { const p = e[8]; if (Math.min(p[1], p[p.length - 1]) > -150 || Math.max(p[0], p[p.length - 2]) < -130 || Math.min(p[0], p[p.length - 2]) > 250) continue;
    for (let i = 0; i + 3 < p.length; i += 2) for (let k = 0; k + 1 < line.length; k++) { const t = cross(line[k], line[k + 1], [p[i], p[i + 1]], [p[i + 2], p[i + 3]]); if (t) { const main = Math.hypot(t.x - GATE[0], t.z - GATE[1]) < 4; if (!doors.some(d => Math.hypot(d.x - t.x, d.z - t.z) < 7)) doors.push({ k, d: t.d, x: t.x, z: t.z, main, w: main ? 5 : Math.max(3.4, e[3] + .8) / Math.max(.55, t.sin) }); } } }
  // ---- wall and battlements between the openings
  const stretch = (a, b, L0, L1) => { const len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len; if (L1 - L0 < .2) return;
    for (let q = L0; q < L1 - .01; q += 9) { const e = Math.min(L1, q + 9), l = e - q, mid = (q + e) / 2, x = a[0] + ux * mid, z = a[1] + uz * mid, h = H + (Math.sin(x * .9 + z * .7)) * .13; M.at(x, 0, z, Math.atan2(uz, -ux));       // old walls are never quite level
      M.on(rampart).box(0, 0, 0, l, h, T, OCHRE, { back: 1 }); M.on(rubble).box(0, 0, 0, l, .95 + Math.sin(x) * .2, T + .16, STONE); M.on(ashlar).box(0, h - .5, 0, l, .2, T + .18, TRIM, { bottom: 1 });
      const n = Math.max(1, Math.round(l / 1.45)); for (let i = 0; i < n; i++) { const u = (i + .5 - n / 2) * l / n, k = r(), hh = k < .07 ? .35 : .78; M.on(rampart).box(u, h, 0, .84, hh, T * .82, OCHRE, { top: k < .07 }); if (k >= .07) M.on(plaster).lathe(u, 0, [[.6, h + hh], [0, h + hh + .36]], 4, PALE, { flat: 1, turn: Math.PI / 4 }); } }
    wallLine(world, a[0] + ux * L0, a[1] + uz * L0, a[0] + ux * L1, a[1] + uz * L1, T / 2); };
  for (let k = 0; k + 1 < line.length; k++) { const a = line[k], b = line[k + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]); let at = 0; const cuts = [];
    for (const d of doors) { const half = d.w / 2 + (d.main ? 3.6 : .15), t = ((d.x - a[0]) * (b[0] - a[0]) + (d.z - a[1]) * (b[1] - a[1])) / len, off = Math.hypot(d.x - a[0] - (b[0] - a[0]) / len * t, d.z - a[1] - (b[1] - a[1]) / len * t); if (d.k === k) d.h = Math.atan2(b[1] - a[1], a[0] - b[0]); if (off < 1.5) cuts.push([t - half, t + half]); }
    for (const [u, v] of cuts.sort((p, q) => p[0] - q[0])) { stretch(a, b, at, Math.min(len, Math.max(at, u))); at = Math.min(len, Math.max(at, v)); }
    stretch(a, b, at, len); await breathe(); }
  await breathe();
  for (const d of doors) { const h = d.h, c = Math.cos(h), s = Math.sin(h), here = () => all.forEach(q => q.at(d.x, 0, d.z, h)); here();
    if (d.main) { gate(ctx, M, D, L, S, d, here); await breathe(); continue; }
    const t = T + .5; M.on(ashlar).arch(0, 0, d.w + 1.4, H + .5, horseshoe(d.w, 2.7, 9), t, STONE, { back: 1, trim: TRIM, z: t / 2 }); M.box(0, H + .5, 0, d.w + 1.7, .25, t + .3, TRIM, { bottom: 1 });
    for (const m of [-1, 1]) { M.quad(...side(m * (d.w / 2 + .7), 0, H + .5, -t / 2, t / 2, m), STONE); solids.add({ x: d.x + m * (d.w / 2 + .4) * c, z: d.z - m * (d.w / 2 + .4) * s, w: .8, l: t, h }); } }
  await breathe(); tower(M.on(plaster), solids); await breathe();
  await bazaar(ctx, M, D, L, S, r, low);
  const sheet = K.sheet(1024, 1024, print, { shine: .28 }), clock = clockFace(ctx, K);
  await M.shine(lamps); await D.shine(lamps);
  return { always: [M.mesh(K.wall, { cast: 1 }), clock.mesh], near: [D.mesh(K.wall, { cast: 1 }), L.mesh(K.glow, { receive: 0 }), S.mesh(sheet)], update: clock.update };
}

const side = (x, y0, y1, z0, z1, m) => m > 0 ? [[x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1]] : [[x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]];
function cross(a, b, c, d) { const x = b[0] - a[0], z = b[1] - a[1], u = d[0] - c[0], v = d[1] - c[1], k = x * v - z * u; if (Math.abs(k) < 1e-6) return null; const t = ((c[0] - a[0]) * v - (c[1] - a[1]) * u) / k, s = ((c[0] - a[0]) * z - (c[1] - a[1]) * x) / k; if (t < 0 || t > 1 || s < 0 || s > 1) return null; const L = Math.hypot(x, z); return { x: a[0] + x * t, z: a[1] + z * t, d: t * L, sin: Math.abs(k) / L / Math.hypot(u, v) }; }
// The map's city wall runs round the whole medina. This stretch is ours: cut it out of the list, so that nobody draws a plain wall in the same place.
function takeWall(world) {
  const walls = world.props.walls, n = walls.findIndex(w => w[0] === 'city_wall'), out = [FROM]; if (n < 0) return [FROM, [34.7, -176.4], [74.8, -182.9], [74.3, -191.3], GATE, [157.9, -192.9], [179.6, -208.2], TO];
  const p = walls[n][2], q = []; for (let i = 0; i < p.length; i += 2) q.push([p[i], p[i + 1]]); const near = t => q.reduce((b, v, i) => Math.hypot(v[0] - t[0], v[1] - t[1]) < Math.hypot(q[b][0] - t[0], q[b][1] - t[1]) ? i : b, 0);
  const a = near(FROM), b = near([179.6, -208.2]); for (let i = a + 1; i <= b; i++) out.push(q[i]); out.push(TO);
  walls.splice(n, 1, ['city_wall', walls[n][1], q.slice(0, a + 1).flat()], ['city_wall', walls[n][1], [TO, ...q.slice(b + 1)].flat()]); return out;
}
function wallLine(world, ax, az, bx, bz, t) { const l = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / l * t, nz = (bx - ax) / l * t; world.addWall(ax + nx, az + nz, bx + nx, bz + nz); world.addWall(bx - nx, bz - nz, ax - nx, az - nz); world.addWall(ax + nx, az + nz, ax - nx, az - nz); world.addWall(bx + nx, bz + nz, bx - nx, bz - nz); }

// Bab el-Kebir: dressed stone, a horseshoe arch in a carved frame, two square towers, a dark vault with its lantern, cedar doors folded back.
function gate(ctx, M, D, L, S, d, here) {
  const W = 11.4, HG = 10, DG = 5.4, z1 = DG / 2, A = horseshoe(5, 1.95, 16), B = horseshoe(6.5, 2.05, 16), c = Math.cos(d.h), s = Math.sin(d.h);
  M.on(ashlar); for (const f of [1, -1]) { M.at(d.x, 0, d.z, d.h + (f > 0 ? 0 : Math.PI));
    M.arch(0, 0, W, HG, B, .55, STONE, { z: z1 }); M.arch(0, 0, 7.4, 8, A, .9, PALE, { back: 1, z: z1 - .55 });                 // two arches, one inside the other
    M.on(plaster); M.band(0, 0, B, .34, z1 + .05, TRIM); M.band(0, 0, A, .2, z1 - .5, TRIM); M.on(ashlar);
    // radiating stones round the arch, light and dark in turn
    const top = B[B.length - 1][1], R = 3.25 * 1.13, cy = top - R * 1.1; for (let i = -7; i <= 7; i++) { const a = i * .19, u = Math.sin(a), v = Math.cos(a), r0 = R + .36, r1 = R + .74, w = .3; D.at(M.x, 0, M.z, d.h + (f > 0 ? 0 : Math.PI)); D.on(plaster).quad([u * r0 - v * w, cy + v * r0 * 1.1 + u * w, z1 + .04], [u * r0 + v * w, cy + v * r0 * 1.1 - u * w, z1 + .04], [u * r1 + v * w * 1.2, cy + v * r1 * 1.1 - u * w * 1.2, z1 + .04], [u * r1 - v * w * 1.2, cy + v * r1 * 1.1 + u * w * 1.2, z1 + .04], i % 2 ? 0xcda46c : PALE); }
    for (const m of [-1, 1]) { M.box(m * 4.35, 0, z1 + .06, .32, 8.75, .16, PALE); D.on(ashlar).box(m * 4.0, 0, z1 + .02, .3, 3.5, .3, TRIM); D.box(m * 4.0, 3.5, z1 + .04, .5, .3, .4, PALE, { bottom: 1 }); }
    M.box(0, 8.62, z1 + .08, 9, .32, .22, PALE, { bottom: 1 });
    S.at(M.x, 0, M.z, d.h + (f > 0 ? 0 : Math.PI)); S.panel(0, 9.34, 4.6, .575, z1 + .04, 0xffffff, [0, .875, 1, 1]);
    D.on(plaster); for (let i = 0; i < 25; i++) { const x = (i - 12) * .34; D.quad([x, 8.98, z1 + .07], [x + .15, 9.14, z1 + .07], [x, 9.3, z1 + .07], [x - .15, 9.14, z1 + .07], i % 2 ? GREEN : 0x2c5f86); }       // a string of glazed lozenges
    M.on(ashlar).box(0, HG, z1 - .3, W, .26, .9, TRIM, { bottom: 1 }); for (let i = 0; i < 7; i++) M.on(rampart).box((i - 3) * 1.08, HG + .26, z1 - .3, .66, .85, .6, STONE);
    // cedar leaves folded back against the passage, studded
    for (const m of [-1, 1]) { const x = m * 2.52; D.on(planks).box(x, .06, .35, .14, 4.4, 2.2, DARKWOOD); for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) D.on(plaster).lathe(x - m * .08, -.45 + j * .53, [[.055, .6 + i * .8], [.045, .66 + i * .8], [0, .68 + i * .8]], 5, 0x8d7140); for (const y of [.5, 3.6]) D.box(x - m * .075, y, .35, .03, .13, 2.1, 0x2a2521); }
  }
  here(); const p = A.map(([x, y]) => [x + .1, y + .1]); M.on(rubble); const zi = z1 - 1.4;                                  // the vault inside
  for (let i = 0; i + 1 < p.length; i++) for (const m of [-1, 1]) { const [a, y] = p[i], [b, v] = p[i + 1], q = [[m * a, y, -m * zi], [m * a, y, m * zi], [m * b, v, m * zi], [m * b, v, -m * zi]], k = .72 - .3 * i / p.length; M.quad(...q, STONE, null, null, [k, k, k, k]); }
  M.on(ashlar).quad([-W / 2, HG, z1], [W / 2, HG, z1], [W / 2, HG, -z1], [-W / 2, HG, -z1], PALE);
  for (const m of [-1, 1]) { const x = m * 5.25, z = DG + 1.2; M.on(rampart).box(x, 0, 0, 2.3, 11.4, z, OCHRE); M.on(rubble).box(x, 0, 0, 2.5, 1.15, z + .2, STONE); M.on(ashlar).box(x, 10.3, 0, 2.55, .28, z + .25, TRIM, { bottom: 1 }); for (const y of [2.8, 6.2]) for (const f of [1, -1]) for (let i = 0; i < 6; i++) M.on(ashlar).box(x + (m * f > 0 ? 1 : -1) * (i % 2 ? .93 : .85), y - 1.4 + i * .5, f * (z / 2 + .02), i % 2 ? .46 : .62, .44, .1, STONE);
    for (let i = 0; i < 3; i++) for (const f of [1, -1]) M.on(rampart).box(x + (i - 1) * .82, 11.4, f * (z / 2 - .3), .56, .85, .55, OCHRE); for (const f of [-1, 0, 1]) for (const g of [-1, 1]) M.box(x + g * .85, 11.4, f * 1.5, .55, .85, .7, OCHRE);
    for (const f of [0, Math.PI]) { D.at(d.x + x * c, 0, d.z - x * s, d.h + f); D.on(ashlar).arch(0, 5.6, 1.2, 2.2, horseshoe(.62, 1.1, 7), .3, PALE, { z: z / 2 + .1, trim: TRIM, trimW: .1 }); D.panel(0, 5.6, .8, 1.9, z / 2 - .02 + .03, 0x2b2118); }
    ctx.solids.add({ x: d.x + m * 4.4 * c, z: d.z - m * 4.4 * s, w: 3.75, l: z + .1, h: d.h }); }
  here(); L.at(d.x, 0, d.z, d.h); lantern(L, D, 0, 4.7, 0, .6); L.lamp(lamps, 0, 4.2, 0, 1.6, 8); for (const f of [-1, 1]) for (const m of [-1, 1]) L.lamp(lamps, m * 4, 4.4, f * (z1 + 1), 1.3, 7); D.on(plaster).bar([0, 5.3, 0], [0, 6.4, 0], .02, 0x3a2c18); for (const f of [-1, 1]) for (const m of [-1, 1]) { lantern(L, D, m * 4.0, 4.55, f * (z1 + .5), .34); D.bar([m * 4, 4.98, f * z1], [m * 4, 4.98, f * (z1 + .52)], .025, 0x2a2521); }
  here(); D.on(paving).quad([-2.5, .035, z1 + 1.2], [2.5, .035, z1 + 1.2], [2.5, .035, -z1 - 1.2], [-2.5, .035, -z1 - 1.2], 0xb3a184);
}

function tower(M, solids) {
  const [x, z] = TOWER; solids.add({ x, z, w: 4.9, l: 4.9, h: 0 });
  M.at(x, 0, z, 0); M.on(rubble).box(0, 0, 0, 4.9, .9, 4.9, STONE); M.on(rampart).box(0, .9, 0, 4.6, 4.0, 4.6, OCHRE, { top: 0 }); M.on(plaster); for (const [y, w, h, c] of [[4.9, 4.95, .4, TRIM], [13.2, 4.8, .3, TRIM], [13.5, 5.1, .3, PALE], [18.1, 3.75, .3, TRIM], [18.4, 3.95, .22, PALE], [21.2, 3.6, .25, TRIM], [21.45, 3.8, .2, PALE]]) M.box(0, y, 0, w, h, w, c, { bottom: 1 });
  for (let i = 0; i < 4; i++) { const h = i * Math.PI / 2, f = d => M.at(x + Math.sin(h) * d, 0, z + Math.cos(h) * d, h);
    f(2.25); M.arch(0, 5.3, 4.5, 7.9, horseshoe(2.7, 4.6, 12), .22, OCHRE, { trim: TRIM, trimW: .2, reveal: TRIM }); M.panel(0, 5.3, 3.2, 6.4, -.21, PALE); for (const y of [6.6, 9.3]) { M.box(0, y, -.17, .62, 1.15, .1, TRIM); M.panel(0, y + .12, .36, .9, -.11, 0x4a3a26); }
    f(2.3); M.box(0, 2.2, 0, 1.1, 1.5, .1, TRIM); M.panel(0, 2.35, .8, 1.2, .06, PALE); for (const m of [-1, 1]) M.box(m * 2.05, 12.35, .02, .36, .85, .3, TRIM);
    f(1.7); for (const u of [-1.02, 0, 1.02]) M.arch(u, 13.8, 1.02, 4.3, round(.66, 2.7, 7), .5, OCHRE, { trim: PALE, trimW: .1, reveal: PALE }); for (const m of [-1, 1]) M.box(m * 1.6, 13.8, -.12, .24, 4.3, .24, OCHRE); M.panel(0, 13.8, 3.2, .75, .02, PALE);
    f(1.6); M.panel(0, 18.62, 3.2, 2.6, 0, OCHRE); M.box(0, 18.78, .02, 2.5, 2.3, .1, TRIM); M.panel(0, 18.86, 2.3, 2.14, .08, CREAM); }
  M.at(x, 0, z, 0); M.box(0, 13.8, 0, 2.3, 4.3, 2.3, 0x3a3022, { top: 0 });                                              // dark belfry behind the arches
  M.lathe(0, 0, [[1.25, 21.65], [1.25, 22.35], [1.4, 22.4], [1.4, 22.55], [1.28, 22.6], [1.2, 23.2], [.95, 23.75], [.55, 24.15], [.14, 24.35], [.05, 24.6], [.05, 25.5], [0, 25.55]], 14, CREAM); for (const y of [24.75, 25.05]) M.lathe(0, 0, [[0, y - .14], [.14, y], [0, y + .14]], 6, 0xc9a23f);
}
// The four dials: one small picture, redrawn once a minute with Casablanca's own time.
function clockFace(ctx, K) {
  const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'), fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Casablanca', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
  const now = () => { const p = fmt.format(new Date()).split(':'); return [+p[0], +p[1]]; };
  const draw = ([h, m]) => { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#efe5c9'; g.fillRect(0, 0, N, N); g.translate(N / 2, N / 2); g.fillStyle = '#fffdf4'; g.strokeStyle = '#8a6a2c'; g.lineWidth = 8; g.beginPath(); g.arc(0, 0, 112, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#1f1c18'; g.font = '600 30px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((t, i) => { g.save(); g.rotate(i * Math.PI / 6); g.fillText(t, 0, -84); g.fillRect(-2, -108, 4, 8); g.restore(); });
    for (const [a, l, w] of [[(h % 12 + m / 60) * Math.PI / 6, 54, 11], [m * Math.PI / 30, 86, 7]]) { g.save(); g.rotate(a); g.beginPath(); g.moveTo(-w / 2, 14); g.lineTo(w / 2, 14); g.lineTo(1, -l); g.lineTo(-1, -l); g.fill(); g.restore(); } g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill(); };
  const M = new Mason(TOWER[0], TOWER[1]); for (let i = 0; i < 4; i++) { const h = i * Math.PI / 2; M.at(TOWER[0] + Math.sin(h) * 1.7, 0, TOWER[1] + Math.cos(h) * 1.7, h); M.panel(0, 18.93, 2, 2, 0, 0xffffff, [0, 0, 1, 1]); }
  let last = now(), wait = 0; const sheet = K.sheet(N, N, c => { draw(last); c.drawImage(cv, 0, 0); }, { shine: .8 });
  return { mesh: M.mesh(sheet), update() { if (ctx.time < wait) return; wait = ctx.time + 2; const t = now(); if (t[1] === last[1]) return; last = t; draw(t); sheet.map.image.getContext('2d').drawImage(cv, 0, 0); sheet.map.needsUpdate = true; } };
}
function lantern(L, D, x, y, z, s) { L.lathe(x, z, [[.25 * s, y - .5 * s], [.6 * s, y - .1 * s], [.6 * s, y + .3 * s], [.2 * s, y + .8 * s]], 6, lights.warm, { flat: 1 }); D.at(L.x, L.y, L.z, Math.atan2(L.s, L.k)).on(plaster); D.lathe(x, z, [[.66 * s, y + .28 * s], [.24 * s, y + .86 * s], [.05 * s, y + 1.2 * s]], 6, 0x9a7430, { flat: 1 }); D.lathe(x, z, [[.05 * s, y - .75 * s], [.3 * s, y - .5 * s], [.64 * s, y - .12 * s]], 6, 0x9a7430, { flat: 1 }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; D.bar([x + Math.sin(a) * .61 * s, y - .12 * s, z + Math.cos(a) * .61 * s], [x + Math.sin(a) * .61 * s, y + .3 * s, z + Math.cos(a) * .61 * s], .035 * s, 0x6e5220, 3); } }

// ---- the bazaar: vaulted shops on both sides of the lane behind the gate, under a roof of reeds that stripes the ground with light
async function bazaar(ctx, M, D, L, S, r, low) {
  const { world, solids } = ctx, stalls = [], used = [], roads = world.streets.edges.filter(e => { const p = e[8]; return e[2] < 7 && p.some((v, i) => i % 2 === 0 && v > 60 && v < 150 && p[i + 1] < -160 && p[i + 1] > -260); });
  const free = (x, z, h) => { for (const [a, b] of [[-1.7, 0], [1.7, 0], [-1.7, -2.6], [1.7, -2.6], [0, -1.3]]) { const px = x + a * Math.cos(h) + b * Math.sin(h), pz = z - a * Math.sin(h) + b * Math.cos(h); if (world.inside(px, pz)) return false; for (const e of roads) if (distLine(e[8], px, pz) < e[3] / 2 + .75) return false; } return !used.some(u => Math.hypot(u[0] - x, u[1] - z) < 3.3); };
  const put = (x, z, h) => { if (free(x, z, h)) { used.push([x, z]); stalls.push([x, z, h]); } };
  const lanes = []; for (const e of roads) { const p = e[8]; if (e[3] < 4) continue; for (let i = 0; i + 3 < p.length; i += 2) { let [x0, z0, x1, z1] = p.slice(i, i + 4); if (x0 < 84 || Math.max(z0, z1) > -186 || Math.hypot(x1 - x0, z1 - z0) < 6) continue; if (z0 > -196.5) z0 = -196.5; lanes.push([x0, z0, x1, z1]); } }
  for (const [n, [ax, az, bx, bz]] of lanes.entries()) { const l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l, lane = Math.atan2(ux, uz);
    for (let t = 1.75; t < l - 1; t += 3.5) for (const m of [-1, 1]) { const nx = -uz * m, nz = ux * m; put(ax + ux * t + nx * 3.05, az + uz * t + nz * 3.05, Math.atan2(-nx, -nz)); }
    // beams, reeds and paving, laid from the lane's own middle
    const mid = [(ax + bx) / 2, (az + bz) / 2]; for (const q of [M, D, L]) q.at(mid[0], 0, mid[1], lane); { const y = .02 + n * .005, k = Math.ceil((l + 2) / 1.6), s = (l + 2) / k; for (let j = 0; j < k; j++) for (const x of [-2.75, 0]) { const t = l / 2 + 1 - j * s; D.on(paving).quad([x, y, t], [x + 2.75, y, t], [x + 2.75, y, t - s], [x, y, t - s], 0xb09c7e); } }
    for (let t = -l / 2 + .4; t < l / 2; t += 2.4) { M.on(planks).bar([-3.4, 4.25, t], [3.4, 4.25, t], .075, WOOD); if (r() < .5) { const u = (r() - .5) * 2.4; D.on(plaster).bar([u, 3.75, t], [u, 4.2, t], .012, 0x3a2c18, 3); lantern(L, D, u, 3.45, t, .26 + r() * .12); L.lamp(lamps, u, 3.3, t, 1, 6); } }
    for (const m of [-1, 0, 1]) M.on(planks).bar([m * 1.9, 4.36, -l / 2], [m * 1.9, 4.36, l / 2], .045, WOOD);
    const gap = low ? .5 : .27; for (let t = -l / 2; t < l / 2; t += gap) { if (Math.sin(t * .9 + ax) > .82) continue; const a = -3.1 + r() * .4, b = 3.1 - r() * .4, w = gap * .56, y = 4.42 + r() * .04; M.on(planks).quad([a, y, t + w / 2], [b, y, t + w / 2 + (r() - .5) * .06], [b, y, t - w / 2], [a, y, t - w / 2], REED); M.quad([a, y - .015, t - w / 2], [b, y - .015, t - w / 2], [b, y - .015, t + w / 2], [a, y - .015, t + w / 2], REED, null, null, [.62, .62, .62, .62]); } }
  for (let x = 96.5; x < 137; x += 3.5) put(x, -189.0, 0);                                                               // and a few outside, their backs to the rampart
  for (const [i, s] of stalls.entries()) { await breathe(); stall(M, D, L, S, s, i, r, low); const [x, z, h] = s; solids.add({ x: x - 1.25 * Math.sin(h), z: z - 1.25 * Math.cos(h), w: 3.5, l: 2.5, h });
    if (z > -191) continue; const y = 3.95 + (i * 7 % 5) * .14, up = 2.6 + (i * 11 % 7) * .28, c = [0xf4efe2, 0xeadcc0, 0xf1e6d2, 0xe6cfa8][i * 3 % 4]; for (const q of [M, D, L]) q.at(x, 0, z, h);        // a room above, so that the lane closes in
    M.on(plaster).box(0, y, -1.5, 3.5, up, 2.4, c); M.on(ashlar).box(0, y + up, -1.5, 3.62, .16, 2.52, i % 3 ? PALE : GREEN, { bottom: 1 }); const w = i % 2 ? .8 : 1; D.on(planks).box(0, y + .75, -.22, w + .2, 1.5, .2, 0x5b7f78); D.on(plaster).panel(0, y + .85, w, 1.3, -.1, 0x2a241d);
    if (i % 2) { for (let k = 0; k < 6; k++) D.on(planks).box(-w / 2 + (k + .5) * w / 6, y + .85, -.09, .035, 1.3, .035, 0x6b4527); for (let k = 0; k < 8; k++) D.box(0, y + .92 + k * .165, -.085, w, .035, .035, 0x6b4527); } else for (const m of [-1, 1]) D.on(planks).box(m * (w / 2 + .3), y + .85, -.06, .5, 1.3, .06, [0x3f7f8c, 0x2f7a57, 0x8a5a34][i % 3]); }
}
const CLOTH = [0xb23a30, 0x2c6f8f, 0xdba63c, 0x3d7a4d, 0x7d3f73, 0xc96a35], LEATHER = [0x8a4d26, 0xa9632e, 0x66371f, 0xc4823f, 0x96352a, 0x46291a];
// One shop: a vaulted room 3.5 m wide with a wooden floor, an awning, and goods that depend on its trade.
function stall(M, D, L, S, [x, z, h], i, r, low) {
  const at = () => { for (const q of [M, D, L, S]) q.at(x, 0, z, h); }; at(); const c = [0xf1e8d4, 0xe7d3a4, 0xe9c9a0][i * 5 % 3], t = i % 3, H = 3.75 + (i * 7 % 5) * .14, dim = [.8, .45, .45, .8];
  M.on(i % 4 ? plaster : rampart).arch(0, 0, 3.5, H, round(2.75, 1.6, 8), .3, c, { reveal: PALE, z: -.1 }); for (const m of [-1, 1]) M.quad(...side(m * 1.75, 0, H, -2.6, -.1, m), c); M.quad([1.75, 0, -2.6], [-1.75, 0, -2.6], [-1.75, H, -2.6], [1.75, H, -2.6], c); M.on(ashlar).box(0, H, -1.33, 3.6, .2, 2.7, i % 2 ? GREEN : TRIM, { bottom: 1 }); M.on(rubble).box(-1.56, 0, -.12, .4, .7, .22, STONE); M.box(1.56, 0, -.12, .4, .7, .22, STONE);
  D.on(plaster).quad([-1.6, 0, -2.3], [1.6, 0, -2.3], [1.6, 3.1, -2.3], [-1.6, 3.1, -2.3], 0xb39a72, null, null, [.5, .5, .35, .35]); D.quad([-1.6, 0, -.3], [-1.6, 0, -2.3], [-1.6, 3, -2.3], [-1.6, 3, -.3], 0xb39a72, null, null, dim); D.quad([1.6, 0, -2.3], [1.6, 0, -.3], [1.6, 3, -.3], [1.6, 3, -2.3], 0xb39a72, null, null, [.45, .8, .8, .45]); D.on(planks).box(0, 0, -1.2, 3.2, .18, 2.2, 0xa07850);
  // awning: striped canvas that sags a little, on two poles
  const a = CLOTH[(i * 5 + 1) % 6], n = 8, sag = u => .05 * Math.cos(u * 2.1); D.on(plaster); for (let k = 0; k < n; k++) { const u = -1.6 + k * .4, v = u + .4, q = k % 2 ? 0xf3ead6 : a, y0 = 2.5 - sag(u), y1 = 2.5 - sag(v); D.quad([u, y0, .85], [v, y1, .85], [v, 3.15, -.08], [u, 3.15, -.08], q); D.quad([v, y1 - .02, .85], [u, y0 - .02, .85], [u, 3.13, -.08], [v, 3.13, -.08], q, null, null, [.7, .7, .5, .5]); D.quad([u, y0 - .22, .86], [v, y1 - .22, .86], [v, y1, .85], [u, y0, .85], q); D.quad([v, y1 - .22, .85], [u, y0 - .22, .85], [u, y0, .84], [v, y1, .84], q); }
  for (const m of [-1, 1]) D.bar([m * 1.45, 1.7, -.08], [m * 1.5, 2.46, .8], .025, WOOD);
  L.panel(0, 2.72, .5, .06, -1.2, lights.warm); L.lamp(lamps, 0, 2.4, -.9, t === 1 ? 2 : 1.4, 4.5).lamp(lamps, 0, 1.8, .9, .8, 4); S.panel(0, H - .6, 2.9, .5, -.03, 0xffffff, [0, .5 + (i * 5 % 6) / 16, .5, .5 + (i * 5 % 6 + 1) / 16]);
  if (t === 0) {        // leather: bags hung in rows, poufs, slippers
    for (const [y, zz, k] of [[2.0, -.2, 5], [1.35, -1.6, 6]]) { D.bar([-1.25, y + .42, zz], [1.25, y + .42, zz], .02, WOOD); for (let j = 0; j < k; j++) { const u = -1.05 + j * 2.1 / (k - 1), q = LEATHER[(i + j * 3) % 6], w = .32 + r() * .1; D.quad([u - w * .5, y - .3, zz + .09], [u + w * .5, y - .3, zz + .09], [u + w * .42, y + .02, zz + .05], [u - w * .42, y + .02, zz + .05], q, null, null, [.7, .7, 1.1, 1.1]); D.box(u, y - .3, zz, w, .32, .12, q); D.quad([u - w * .47, y - .13, zz + .11], [u + w * .47, y - .13, zz + .11], [u + w * .42, y + .03, zz + .06], [u - w * .42, y + .03, zz + .06], q, null, null, [.55, .55, .8, .8]); D.box(u, y - .16, zz + .11, .05, .05, .02, 0xd8b35c); if (!low) for (const m of [-1, 1]) D.bar([u + m * w * .4, y, zz], [u, y + .42, zz], .011, q, 3); } }
    for (let j = 0; j < 3; j++) D.lathe(-1.1 + j * .8, .18, [[.22, .05], [.33, .2], [.31, .34], [.12, .42], [0, .42]], 10, [LEATHER[(i + j) % 6], LEATHER[(i + j + 3) % 6]]);
    D.on(planks).box(.1, .18, -.95, 2.4, .55, .7, WOOD).on(plaster); for (let j = 0; j < 14; j++) { const u = -1 + (j % 7) * .33, w = -.8 - (j / 7 | 0) * .3; D.box(u, .74, w, .1, .035, .25, CLOTH[(j + i) % 6]); D.lathe(u, w + .1, [[.055, .74], [.05, .8], [0, .81]], 6, CLOTH[(j + i) % 6]); }
  } else if (t === 1) { // lamps: brass and coloured light
    for (let j = 0; j < 12; j++) { const u = -1.3 + (j * .73 % 2.6), y = 1.45 + (j * .37 % .9), w = -.25 - (j * .51 % 1.5); lantern(L, D, u, y, w, .24 + (j % 3) * .1); D.bar([u, y + .3, w], [u, 2.85, w], .008, 0x3a2c18, 3); } at(); D.on(planks).box(0, .18, -.95, 2.7, .5, .8, WOOD).on(plaster); for (let j = 0; j < 7; j++) D.lathe(-1.15 + j * .38, -.8, [[.05, .68], [.13, .74], [.15, .9], [.06, 1.02], [.09, 1.14], [0, 1.15]], 8, j % 2 ? 0xc7953e : 0xb4b9bb); for (const u of [-1.25, 1.25]) lantern(L, D, u, .42, .12, .42); at();
  } else {              // carpets: hung on the front, stacked and rolled
    for (const m of [-1, 1]) { const u = ((i + (m > 0 ? 1 : 0)) % 4) / 4; S.panel(m * 1.24, .45, .92, 1.7, .03, 0xffffff, [u, 0, u + .25, .5]); } S.panel(0, .9, 1.7, 1.8, -2.2, 0xffffff, [(i % 4) / 4, 0, (i % 4) / 4 + .25, .5]);
    for (let j = 0; j < 8; j++) D.box((r() - .5) * .06, .18 + j * .075, -1.2, 1.5 - r() * .1, .07, .95, CLOTH[(i + j) % 6]); S.box(0, .785, -1.2, 1.4, .02, .9, 0xffffff); for (let j = 0; j < 4; j++) D.lathe(-.55 + j * .36, .1, [[.12, .05], [.125, 1.25 + j % 2 * .2], [.06, 1.27 + j % 2 * .2], [0, 1.22 + j % 2 * .2]], 9, CLOTH[(i * 2 + j) % 6]); }
}
// Printed things: lower half four carpets, upper half shop signs, top strip the gate's name.
function print(g, W, H) {
  const inks = [['#8f2a24', '#e8d5a8', '#1f3d55', '#c98a2e'], ['#22485f', '#ecdcb4', '#9c3328', '#d6a548'], ['#efe4cb', '#3a2a22', '#a63c2a', '#6b5a48'], ['#5b2a45', '#e6c98d', '#2d6a5a', '#c25a33']], w = W / 4, h = H / 2, r = rng(9);
  inks.forEach(([a, b, c, d], i) => { const x = i * w, y = h; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = a; g.fillRect(x, y, w, h); g.fillStyle = b; g.fillRect(x + 10, y + 22, w - 20, h - 44); g.fillStyle = c; g.fillRect(x + 22, y + 34, w - 44, h - 68); g.fillStyle = a; g.fillRect(x + 48, y + 60, w - 96, h - 120);
    for (let k = 0; k < 18; k++) { g.fillStyle = k % 2 ? d : b; const v = y + 38 + k * (h - 76) / 18; for (const u of [x + 35, x + w - 35]) { g.beginPath(); g.moveTo(u, v); g.lineTo(u + 9, v + 11); g.lineTo(u, v + 22); g.lineTo(u - 9, v + 11); g.fill(); } }
    for (let k = 0; k < 4; k++) for (const [s, q] of [[52, b], [40, c], [27, d], [12, a]]) { const v = y + 110 + k * 97; g.fillStyle = q; g.beginPath(); g.moveTo(x + w / 2, v - s); g.lineTo(x + w / 2 + s, v); g.lineTo(x + w / 2, v + s); g.lineTo(x + w / 2 - s, v); g.fill(); }
    g.fillStyle = b; for (let k = 0; k < 32; k++) { g.fillRect(x + k * 8 + 2, y, 3, 9); g.fillRect(x + k * 8 + 2, y + h - 9, 3, 9); }
    for (let k = 0; k < h; k += 2) { g.fillStyle = `rgba(${r() < .5 ? '0,0,0' : '255,240,210'},${r() * .16})`; g.fillRect(x, y + k, w, 1); } g.restore(); });       // the weave
  const signs = [['Maroquinerie Zahra', 'جلديات الزهراء', '#6b3a1e'], ['Lampes du Souk', 'مصابيح السوق', '#1d5a4a'], ['Tapis de l’Atlas', 'زرابي الأطلس', '#8c2b24'], ['Aux Belles Babouches', 'البلاغي الجميلة', '#1f4a68'], ['Cuivres Ibn Sina', 'نحاسيات ابن سينا', '#7a5518'], ['Bazar de la Tour', 'بازار البرج', '#3b3f6b']];
  signs.forEach(([f, a, c], i) => { const y = H / 2 - (i + 1) * H / 16; g.fillStyle = c; g.fillRect(0, y, W / 2, H / 16); g.strokeStyle = '#e8cf8f'; g.lineWidth = 3; g.strokeRect(5, y + 5, W / 2 - 10, H / 16 - 10); g.fillStyle = '#fff4d8'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = '600 25px Georgia, serif'; g.fillText(f, 18, y + 34, 250); g.textAlign = 'right'; g.font = '700 29px "Geeza Pro", "Noto Naskh Arabic", serif'; g.fillText(a, W / 2 - 18, y + 34, 205); });
  const hh = H / 8; g.fillStyle = '#1f5f7d'; g.fillRect(0, 0, W, hh); g.fillStyle = '#f6efdc'; g.fillRect(12, 12, W - 24, hh - 24); g.fillStyle = '#1b4d68'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = '700 62px Georgia, serif'; g.fillText('Bab el-Kébir', 60, hh / 2 + 4, 430); g.textAlign = 'right'; g.font = '700 74px "Geeza Pro", "Noto Naskh Arabic", serif'; g.fillText('الباب الكبير', W - 60, hh / 2, 420);
}
