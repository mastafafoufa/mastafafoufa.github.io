// Marché Central: a low white quadrangle of arcaded shops, two tiled gates, and a yard of stalls round an eight-sided rotunda.
import { Mason, materials, landmark, breathe, shopWindow, storey, horseshoe, round, clockwise, points, lights, SURF, TAU } from './medina_kit.js';
import { rng } from '../../engine/lib.js';

let lamps = [];                                                          // for the light they throw after dark
const WHITE = 0xf2ecdf, CREAM = 0xe9dcc0, STONE = 0xd9c49a, GREEN = 0x2c7a58, TILE = 0x2f6f8f, WOOD = 0x7a5232, { plaster, ashlar, paving, planks, rubble } = SURF;
const SOUTH = [626.2, 67.4], NORTH = [638.9, 10.1], H = 6.4;             // the two gates; height of the ring of shops

const YARD = [[587, 11.5], [689, 31.5], [675.5, 69.5], [571.5, 45]];
export async function create(ctx) {
  const b = ctx.world.buildings.find(b => b.landmark === 'marche'); if (b) clearWay(ctx.world); if (b) return landmark(ctx, { name: 'marche', x: 630, z: 40, reach: 260, far: 1500, sketch: () => sketch(materials(ctx), b), build: () => build(ctx, b) });
}
// Nothing stands in the way in front of a gate: a street lamp there moves along the kerb to beside it, and street furniture gets no place. Runs before streetlife reads them.
function clearWay(world) {
  const l = Math.hypot(NORTH[0] - SOUTH[0], NORTH[1] - SOUTH[1]), ax = (NORTH[0] - SOUTH[0]) / l, az = (NORTH[1] - SOUTH[1]) / l, off = ([x, z]) => { for (const [g, o] of [[SOUTH, -1], [NORTH, 1]]) { const dx = x - g[0], dz = z - g[1], out = o * (dx * ax + dz * az); if (out > -2 && out < 12) return dx * -az + dz * ax; } return 99; };
  for (const p of world.props.lamps) { const u = off(p); if (Math.abs(u) > 4.2) continue; const spot = [-5 - u, 5 - u].map(k => [p[0] - az * k, p[1] + ax * k]).sort((p, q) => tree(world, q) - tree(world, p))[0]; p[0] = spot[0]; p[1] = spot[1]; }
  for (const t of world.tiles) if (Math.hypot(t.cx - 632, t.cz - 39) < 250) t.spots = t.spots.filter(p => Math.abs(off(p)) > 4.6);
}
const tree = (world, [x, z]) => Math.min(9, ...world.props.trees.filter(t => Math.abs(t[0] - x) < 9 && Math.abs(t[1] - z) < 9).map(t => Math.hypot(t[0] - x, t[1] - z)));     // how far the next tree is
function sketch(K, b) { const M = new Mason(630, 40), r = clockwise(points(b.ring)), y = clockwise(YARD); M.prism(r, 0, H, WHITE, { lid: null }).lid(r, H, 0xc9bda6, 1, [y]).lid(y, .2, 0xcfc3ac); [...y].reverse().forEach((a, i, q) => { const l = M.edge(a, q[(i + 1) % 4]); M.panel(0, 0, l, H, 0, WHITE); }); for (const [x, z] of [SOUTH, NORTH]) M.at(x, 0, z, -.23).box(0, 0, 0, 12, 10, 3, WHITE, { lid: GREEN }); M.at(631.6, 0, 39.5, 0).lathe(0, 0, [[7, 0], [7, 5.2], [8.4, 5.3], [3.4, 7.7], [3.2, 9.8], [0, 12]], 8, [WHITE, GREEN, GREEN, WHITE, GREEN], { flat: 1 }); return [M.mesh(K.wall)]; }
async function build(ctx, b) {
  const { world, solids } = ctx, K = materials(ctx), low = ctx.quality.level === 'low', r = rng(12); lamps = [];
  const cx = 630, cz = 40, M = new Mason(cx, cz), D = new Mason(cx, cz), G = new Mason(cx, cz), S = new Mason(cx, cz), L = new Mason(cx, cz), all = [M, D, G, S, L];
  const ring = clockwise(points(b.ring)), yard = clockwise(YARD);
  // a run of arcaded shops from a to b, leaving a gap where a gate stands
  const run = (a, e, gates, gap, o) => { const L0 = Math.hypot(e[0] - a[0], e[1] - a[1]), ux = (e[0] - a[0]) / L0, uz = (e[1] - a[1]) / L0; let at = 0; const cuts = gates.map(g => [(g[0] - a[0]) * ux + (g[1] - a[1]) * uz, Math.abs((g[0] - a[0]) * uz - (g[1] - a[1]) * ux)]).filter(([t, d]) => d < 6 && t > 0 && t < L0).map(([t]) => t).sort((p, q) => p - q);
    for (const t of [...cuts, null]) { const to = t === null ? L0 : t - gap / 2; if (to - at > .3) { const p = [a[0] + ux * at, a[1] + uz * at], q = [a[0] + ux * to, a[1] + uz * to]; world.addWall(...p, ...q); const l = M.edge(p, q); for (const m of all) m.edge(p, q); o(l); } at = t === null ? L0 : t + gap / 2; } };
  let k = 0; const front = l => { if (l < 4.5) { M.on(plaster).panel(0, 0, l, H, 0, WHITE); return; }
    M.on(plaster); storey(M, G, l, 0, 4.9, WHITE, { bay: 4.4, w: 3, sill: 0, top: 4.1, arch: 'horseshoe', depth: .9, trim: CREAM, trimW: .24, shop: (x, y, w, h, z, i) => { const u = (i * 3 + k) % 2 / 2; S.panel(x, y, w, h, z, 0xffffff, [u, 0, u + .5, .37]); L.lamp(lamps, x, 2.8, -.2, .9, 4).lamp(lamps, x, 2.2, 1.2, .7, 4.5); }, each: (x, i) => { const s = k++ % 8; D.on(planks).box(x, 2.55, -.62, 3.2, .12, .5, WOOD, { bottom: 1 }); S.panel(x, 2.67, 2.95, .55, -.36, 0xffffff, [(s % 2) / 2, .5 + (s >> 1) / 8, (s % 2 + 1) / 2, .5 + ((s >> 1) + 1) / 8]); if (i % 3 === 0) D.on(planks).box(x, 0, -.74, 2.9, 2.5, .1, [0x3f7f6a, 0x5f8f9a, 0x8a5a34][s % 3]); D.on(plaster).box(x, .15, -.3, 2.6, .7, .7, WOOD); goods(D, x, .85, -.3, 2.4, .6, s, r, low); } });
    M.on(rubble).box(0, 0, .06, l, .5, .12, STONE); M.on(plaster).box(0, 4.9, .1, l + .1, .22, .4, CREAM, { bottom: 1 }); for (let x = -l / 2 + .4; x < l / 2; x += .8) D.on(plaster).quad([x - .3, 5.42, .02], [x, 5.17, .02], [x + .3, 5.42, .02], [x, 5.67, .02], Math.round(x) % 2 ? GREEN : TILE);
    M.panel(0, 4.9, l, 1.0, 0, WHITE); M.on(planks).quad([-l / 2 - .1, 5.9, .75], [l / 2 + .1, 5.9, .75], [l / 2 + .1, 6.7, -.15], [-l / 2 - .1, 6.7, -.15], GREEN); M.quad([l / 2 + .1, 5.86, .75], [-l / 2 - .1, 5.86, .75], [-l / 2, 5.8, 0], [l / 2, 5.8, 0], 0x5a3f28); for (let x = -l / 2 + .3; x < l / 2; x += .7) D.on(planks).box(x, 5.68, .32, .1, .14, .7, WOOD, { bottom: 1 }); };
  for (const [i, a] of ring.entries()) { run(a, ring[(i + 1) % ring.length], [SOUTH, NORTH], 13.2, front); await breathe(); }
  const ax = (NORTH[0] - SOUTH[0]) / 58.7, az = (NORTH[1] - SOUTH[1]) / 58.7, mouths = [[SOUTH[0] + ax * 9.9, SOUTH[1] + az * 9.9], [NORTH[0] - ax * 11, NORTH[1] - az * 11]];      // where the two passages open into the yard
  const inner = [...yard].reverse(); for (const [i, a] of inner.entries()) { run(a, inner[(i + 1) % 4], mouths, 6.4, front); await breathe(); }
  M.on(paving).lid(ring, 6.55, 0xc9bda6, 1, [yard]).lid(ring, .155, 0xcfc3ac); await breathe();
  const h = Math.atan2(SOUTH[0] - NORTH[0], SOUTH[1] - NORTH[1]);
  gate(world, M, D, S, L, SOUTH, h, 1, 10); gate(world, M, D, S, L, NORTH, h + Math.PI, .82, 11); await breathe();
  rotunda(M, D, L, solids, [631.6, 39.5], h, r, low);
  // the yard: lines of stalls under awnings and parasols, with a clear way from gate to gate
  const spots = []; for (const u of [-46, -39, -32, -25, -18, 18, 25, 32, 39, 46]) for (const v of [-12.5, -4.5, 4.5, 12.5]) spots.push([u, v]); const c = Math.cos(h), s = Math.sin(h); for (const [i, [u, v]] of spots.entries()) { await breathe(); const x = 631 + u * c + v * s, z = 39.8 - u * s + v * c; if (!inside(yard, x, z, 3.2)) continue; const f = h + (v > 0 === Math.abs(v) > 8 ? Math.PI : 0); for (const m of [M, D, L]) m.at(x, 0, z, f); stand1(M, D, L, i, r, low); solids.add({ x, z, w: 4.4, l: 1.8, h: f }); }
  // flower sellers on the pavement, either side of the great gate
  for (const m of [-1, 1]) for (let i = 0; i < 4; i++) { const u = m * (8.6 + i * 2.5), x = SOUTH[0] + u * c + 1.15 * s, z = SOUTH[1] - u * s + 1.15 * c; if (!['block', 'sidewalk', 'plaza'].includes(world.surfaceAt(x, z))) continue; D.at(x, 0, z, h); flowers(D, r, i + (m > 0 ? 4 : 0), low); solids.add({ x, z, w: 2.2, l: 1.1, h }); }
  const sheet = K.sheet(1024, 1024, print, { shine: .75 });
  await M.shine(lamps); await D.shine(lamps);
  return { always: [M.mesh(K.wall, { cast: 1 }), G.mesh(K.glass)], near: [D.mesh(K.wall, { cast: 1 }), S.mesh(sheet), L.mesh(K.glow, { receive: 0 })] };
}
const inside = (ring, x, z, d) => ring.every((a, i) => { const b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return ((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])) / l > d; });

// The grand gate: a horseshoe arch in bands of tile, two square turrets with green hats, and a passage to the yard.
function gate(world, M, D, S, L, [x, z], h, k, deep) {
  const c = Math.cos(h), s = Math.sin(h), all = [M, D, S, L], here = () => all.forEach(m => m.at(x + s * .9, 0, z + c * .9, h)); here(); const W = 9.6, top = 10.6 * k + .6, A = horseshoe(5.8, 2.1 * k + .3, 16), B = horseshoe(7.3, 2.2 * k + .3, 16), crown = B[B.length - 1][1];
  M.on(plaster).arch(0, 0, W, top, B, .5, WHITE, { trim: GREEN, trimW: .3 }); M.arch(0, 0, 7.8, crown + .4, A, .6, CREAM, { back: 1, z: -.5, trim: STONE, trimW: .22 });
  for (const [w, y, col] of [[8.9, crown + .5, TILE], [9.2, crown + .85, CREAM]]) M.box(0, y, .05, w, .3, .22, col, { bottom: 1 }); for (let i = 0; i < 24; i++) { const u = (i - 11.5) * .37; D.on(plaster).quad([u - .17, crown + 1.43, .04], [u, crown + 1.2, .04], [u + .17, crown + 1.43, .04], [u, crown + 1.66, .04], [GREEN, TILE, STONE][i % 3]); }
  S.panel(0, top - 1.28, 7.4, .95, .06, 0xffffff, [0, .375, 1, .5]); M.box(0, top, 0, W + .3, .3, 1.2, CREAM, { bottom: 1 }); M.on(planks).quad([-W / 2 - .3, top + .3, .9], [W / 2 + .3, top + .3, .9], [W / 2 - .6, top + 1.7, -.6], [-W / 2 + .6, top + 1.7, -.6], GREEN); M.quad([W / 2 + .3, top + .3, -2.1], [-W / 2 - .3, top + .3, -2.1], [-W / 2 + .6, top + 1.7, -.6], [W / 2 - .6, top + 1.7, -.6], GREEN); M.on(plaster).quad([W / 2, 6.4, -1.4], [-W / 2, 6.4, -1.4], [-W / 2, top + .3, -1.4], [W / 2, top + .3, -1.4], WHITE);
  for (const m of [-1, 1]) { const u = m * 5.7, t = top + 1.2; M.on(plaster).box(u, 0, -.6, 2.3, t, 2.6, WHITE); M.on(rubble).box(u, 0, -.6, 2.45, .8, 2.75, STONE); M.on(plaster).box(u, t - 1, -.6, 2.5, .2, 2.8, CREAM, { bottom: 1 }).box(u, t, -.6, 2.75, .25, 3.05, CREAM, { bottom: 1 }); M.on(planks).lathe(u, -.6, [[2.25, t + .25], [0, t + 2.3]], 4, GREEN, { flat: 1, turn: Math.PI / 4 }); M.on(plaster).lathe(u, -.6, [[.1, t + 2.1], [.05, t + 3], [0, t + 3]], 5, 0xc9a23f); D.at(x + s * .9 + u * c, 0, z + c * .9 - u * s, h).on(plaster).arch(0, t - 4.4, 1.3, 2.9, round(.7, 1.6, 6), .16, WHITE, { z: .85, trim: GREEN, trimW: .12 }); D.panel(0, t - 4.4, .9, 2.4, .72, 0x2b2822); D.at(x + s * .9, 0, z + c * .9, h); lamp(L, D, u, 3.2, 1.05); }
  // passage: walls, coffered ceiling, lamps
  const w = 3.25, y = Math.min(6.4, crown); M.on(plaster); for (const m of [-1, 1]) { const q = [[m * w, 0, m > 0 ? -deep - .9 : -1], [m * w, 0, m > 0 ? -1 : -deep - .9], [m * w, y, m > 0 ? -1 : -deep - .9], [m * w, y, m > 0 ? -deep - .9 : -1]]; M.quad(...q, CREAM, null, null, [.9, .7, .6, .7]); M.on(planks); for (let i = 0; i < 3; i++) M.box(m * (w - .04), .1, -2.4 - i * 2.8, .1, 1.5, 2.5, 0x3f7f6a); M.on(plaster);
    const p = (u, v) => [x + s * .9 + u * c + v * s, z + c * .9 - u * s + v * c]; world.addWall(...p(m * 2.95, 0), ...p(m * 2.95, -deep - 1)); world.addWall(...p(m * 2.95, 0), ...p(m * 6.9, 0)); world.addWall(...p(m * 6.9, 0), ...p(m * 6.9, -1.9)); }     // and the foot of each turret
  M.on(planks).quad([-w, y, -deep - .9], [w, y, -deep - .9], [w, y, -1], [-w, y, -1], 0x8a5f3a, null, null, [.6, .6, .6, .6]); for (let i = 0; i < 6; i++) M.box(0, y - .22, -1.8 - i * 1.6, w * 2, .22, .2, WOOD, { bottom: 1, top: 0 }); for (const v of [-3.5, -7.5]) lamp(L, D, 0, y - 1.1, v);
}
function lamp(L, D, x, y, z) { L.lamp(lamps, x, y, z + (z > 0 ? .5 : 0), 1.3, 7); L.lathe(x, z, [[.08, y - .25], [.2, y], [.2, y + .3], [.06, y + .5]], 6, lights.warm, { flat: 1 }); D.on(SURF.plaster).lathe(x, z, [[.23, y + .28], [.07, y + .55], [.03, y + .9]], 6, 0x3b3a35, { flat: 1 }); }

function rotunda(M, D, L, solids, [x, z], h, r, low) {
  for (const m of [M, D, L]) m.at(x, 0, z, h); const R = 7.2, t = Math.PI / 8; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, f = h + a, ap = R * Math.cos(t), w = 2 * R * Math.sin(t); M.at(x + Math.sin(f) * ap, 0, z + Math.cos(f) * ap, f); M.on(plaster).arch(0, 0, w, 5.2, horseshoe(4, 2.1, 10), .5, WHITE, { back: 1, trim: GREEN, trimW: .2 }); M.box(0, 5.2, .1, w + .4, .28, .9, CREAM, { bottom: 1 }); }
  M.at(x, 0, z, h).on(planks).lathe(0, 0, [[8.4, 5.3], [3.4, 7.7]], 8, GREEN, { flat: 1, turn: t }).lathe(0, 0, [[3.4, 7.6], [8.3, 5.28]], 8, 0x6b4c30, { flat: 1, turn: t }); M.on(plaster).lathe(0, 0, [[3.2, 7.6], [3.2, 9.7], [3.5, 9.75], [3.5, 9.95]], 8, WHITE, { flat: 1, turn: t }); M.on(planks).lathe(0, 0, [[3.9, 9.9], [0, 12.2]], 8, GREEN, { flat: 1, turn: t }); M.on(plaster).lathe(0, 0, [[.12, 12], [.05, 13.2], [0, 13.2]], 6, 0xc9a23f);
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; L.at(x + Math.sin(h + a) * 2.98, 0, z + Math.cos(h + a) * 2.98, h + a); L.panel(0, 8.1, 1.5, 1.2, 0, lights.white); } for (const m of [M, D, L]) m.at(x, 0, z, h);
  M.on(paving).lathe(0, 0, [[2.3, .15], [2.3, .95], [2.5, .98], [2.5, 1.08], [1.4, 1.2], [.35, 1.25], [.3, 1.9], [.9, 2.0], [.9, 2.1], [0, 2.12]], 16, 0xdfe5e2); solids.add({ x, z, r: 2.6 }); for (let i = 0; i < (low ? 14 : 34); i++) { const a = i * 2.4, q = 1.5 + (i % 4) * .24; fish(D, Math.sin(a) * q, 1.21 - q * .045, Math.cos(a) * q, a, i); } lamp(L, D, 0, 4.2, 0);
}
function fish(D, x, y, z, a, i) { const s = Math.sin(a), c = Math.cos(a), l = .17 + (i % 3) * .05, col = [0xa9b4bd, 0xc7785f, 0x7f93a5, 0xd7d2c4][i % 4], p = (u, v, w) => [x + s * u + c * v, y + w, z + c * u - s * v]; D.on(SURF.plaster).quad(p(-l, 0, .01), p(-l * .1, .05, .02), p(l, 0, .02), p(0, 0, .07), col); D.quad(p(l, 0, .02), p(-l * .1, -.05, .02), p(-l, 0, .01), p(0, 0, .07), col); D.quad(p(l * .9, 0, .03), p(l * 1.35, .06, .02), p(l * 1.25, 0, .03), p(l * 1.35, -.06, .02), col); D.quad(p(l * 1.35, -.06, .025), p(l * 1.25, 0, .035), p(l * 1.35, .06, .025), p(l * .9, 0, .035), col); }
const ball = (D, x, y, z, q, col) => D.lathe(x, z, [[0, y - q], [q * .95, y], [0, y + q]], 5, col);
// What lies on a counter w x l at height y: oranges, fish on ice, oysters and lemons, olives and spices, greens.
function goods(D, x, y, z, w, l, kind, r, low) {
  D.on(SURF.plaster); const t = kind % 5, n = low ? 5 : 11; if (t === 0) for (let i = 0; i < n * 2; i++) ball(D, x - w / 2 + (i % n + .5) * w / n, y + .07 + (i >= n ? .1 : 0), z + (i < n ? .16 : 0), .075, [0xe8862a, 0xe8862a, 0xd8b93a][i % 3]);
  else if (t === 1) { D.box(x, y, z, w, .08, l, 0xeaf3f6); for (let i = 0; i < n; i++) fish(D, x - w / 2 + (i + .5) * w / n, y + .08, z + (i % 2) * .16 - .05, .3, i); }
  else if (t === 2) { for (let j = 0; j < 3; j++) { const u = x + (j - 1) * w / 3; D.lathe(u, z, [[.24, y], [.32, y + .14], [.28, y + .15], [0, y + .17]], 8, 0x9a7a4c); for (let i = 0; i < (low ? 3 : 7); i++) ball(D, u + Math.sin(i * 2.4) * .17, y + .19, z + Math.cos(i * 2.4) * .17, .06, i % 5 ? 0x8d938f : 0xecd23c); } }
  else if (t === 3) for (let j = 0; j < 5; j++) { const u = x + (j - 2) * w / 5; D.lathe(u, z, [[.17, y], [.2, y + .12], [.17, y + .12], [0, y + .34]], 8, [0xb8452a, 0xd9a52e, 0x5b6b2c, 0x8a3b1e, 0x3f3a2a][j]); }
  else for (let i = 0; i < n; i++) D.lathe(x - w / 2 + (i + .5) * w / n, z + (i % 2) * .2 - .1, [[.03, y], [.13, y + .16], [.05, y + .28], [0, y + .28]], 6, [0x4f8a3a, 0x77a544, 0xc4402f][i % 3]);
}
function stand1(M, D, L, i, r, low) {
  D.on(planks).box(0, .15, 0, 4.2, .75, 1.3, [0x7a5232, 0x4f7f78, 0x8a6a42][i % 3]); D.on(plaster).box(0, .9, 0, 4.3, .06, 1.4, 0xe6dcc6); goods(D, 0, .96, .25, 4, .8, i, r, low); goods(D, 0, .96, -.35, 4, .5, i + 2, r, low); for (const x of [-2, 2]) for (const z of [-.6, .75]) D.bar([x, .15, z], [x, z > 0 ? 2.5 : 2.95, z], .03, 0x54453a, 4);
  const c = [0xb23a30, 0x2c7a58, 0x2c6f8f, 0xdba63c][i % 4]; for (let k = 0; k < 10; k++) { const u = -2.25 + k * .45, v = u + .45, q = k % 2 ? 0xf3ead6 : c; M.on(plaster).quad([u, 2.45, 1.15], [v, 2.45, 1.15], [v, 3, -.8], [u, 3, -.8], q); M.quad([v, 2.43, 1.15], [u, 2.43, 1.15], [u, 2.98, -.8], [v, 2.98, -.8], q, null, null, [.7, .7, .55, .55]); D.quad([u, 2.24, 1.16], [v, 2.24, 1.16], [v, 2.45, 1.15], [u, 2.45, 1.15], q); } if (i % 2) lamp(L, D, 0, 2.1, .2);
}
function flowers(D, r, k, low) {
  D.on(planks).box(0, .13, -.25, 2.2, .35, .5, WOOD); const inks = [0xd8344a, 0xf2c230, 0xf3efe6, 0xe07aa8, 0x8a4fa8, 0xef7d2c]; for (let i = 0; i < 9; i++) { const back = i > 4, x = -.95 + (back ? (i - 5) * .58 + .15 : i * .47), y = back ? .48 : .13, z = back ? -.25 : .28, c = inks[(i * 5 + k) % 6]; D.on(plaster).lathe(x, z, [[.12, y], [.17, y + .34], [.14, y + .34], [0, y + .3]], 8, i % 3 ? 0x53666b : 0x2f7a57).lathe(x, z, [[.08, y + .3], [.24, y + .62], [0, y + .66]], 7, 0x4a7a3a); for (let j = 0; j < (low ? 5 : 12); j++) { const a = j * 2.4, q = .06 + (j % 4) * .055; ball(D, x + Math.sin(a) * q, y + .72 - q * .35 + r() * .06, z + Math.cos(a) * q, .055, j % 5 ? c : inks[(i + k + 2) % 6]); } }
}
function print(g, W, H) {
  const ar = '"Geeza Pro", "Noto Naskh Arabic", serif'; g.fillStyle = '#ddd'; g.fillRect(0, 0, W, H); g.textBaseline = 'middle';
  g.fillStyle = '#f8f1df'; g.fillRect(0, H / 2, W, H / 8); g.strokeStyle = '#2c7a58'; g.lineWidth = 8; g.strokeRect(8, H / 2 + 8, W - 16, H / 8 - 16); g.fillStyle = '#1f5b49'; g.textAlign = 'left'; g.font = '700 66px Georgia, serif'; g.fillText('MARCHÉ CENTRAL', 34, H / 2 + 68, 580); g.textAlign = 'right'; g.font = '700 72px ' + ar; g.fillText('السوق المركزي', W - 34, H / 2 + 62, 350);
  const r = rng(4); shopWindow(g, 0, H * .63, W / 2, H * .37, '#c98a4a', r); shopWindow(g, W / 2, H * .63, W / 2, H * .37, '#6f9a8a', r);
  [['Fleurs Yasmine', 'أزهار ياسمين', '#8a2f55'], ['Poissons du Port', 'أسماك الميناء', '#1d5a7a'], ['Huîtres & Citron', 'محار وليمون', '#2f6f6a'], ['Olives Zitoun', 'زيتون', '#5b6b2c'], ['Épices Rihane', 'توابل الريحان', '#a0522a'], ['Fruits Bahja', 'فواكه البهجة', '#b9502a'], ['Boucherie Nour', 'جزارة النور', '#7a1f1c'], ['Café du Marché', 'مقهى السوق', '#4a3324']].forEach(([f, a, c], i) => { const w = W / 2, h = H / 8, x = i % 2 * w, y = H / 2 - ((i >> 1) + 1) * h; g.fillStyle = c; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(255,240,205,.7)'; g.lineWidth = 4; g.strokeRect(x + 8, y + 8, w - 16, h - 16); g.fillStyle = '#fff4dc'; g.textAlign = 'left'; g.font = '600 38px Georgia, serif'; g.fillText(f, x + 22, y + h / 2, 270); g.textAlign = 'right'; g.font = '700 42px ' + ar; g.fillText(a, x + w - 22, y + h / 2 - 3, 190); });
}
