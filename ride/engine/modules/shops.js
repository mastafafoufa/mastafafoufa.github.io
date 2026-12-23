// The shops: a front on the wall for every props.shops entry, awnings, blade signs, café terraces and goods on the pavement.
// Names and paintings: assets/shops/. Everything is instanced; what a front shows is packed in its instance colour (see shopMaterial).
import * as THREE from 'three';
import { scatter, rng, piece, merge, canvasTexture, myTurn } from '../lib.js';
import { SIGN, FRONT, SHUT, BLADE, signAtlas, frontAtlas } from '../assets/shops/paint.js';

const OUT = .06, CLEAR = 1.6, ROW = 1.55;      // gap to the wall, way kept free for people, depth of one row of tables
const FRONT_PART = 0, SIGN_PART = 1, FRAME_PART = 2, METAL = 3, BLADE_PART = 4, GREEN = 5;

const pause = myTurn;
// What suits a name, in the order of names.js: [front cell or -1 = any of the trade, goods or -1 = none]. Goods: 0 crates 1 caftans 2 rugs 3 brooms 4 plants 5 rack
const SUITS = {
  clothes: [[-1, 1], [9, 1], [18, -1], [18, -1], [18, -1], [9, 1], [8, 1]], home: [[14, 2], [17, 3], [17, 3], [14, -1], [14, -1]],
  shop: [[17, 5], [19, 4], [18, 5], [18, -1], [18, -1], [8, -1], [17, 5], [18, -1], [17, 4], [17, -1]],
};
// create() returns at once; layout, paintings and shapes then come in small steps while you look around.
export async function create(ctx) {
  const uNight = { value: 0 }, sets = [], out = { seats: [], ready: null, update() { uNight.value = ctx.night || 0; if (sets.length) { sets[n = (n + 1) % sets.length].update(); recheck(ctx, placed); } } }, placed = []; let n = 0;      // one set per frame, so a refresh never piles up
  out.ready = build(ctx, sets, uNight, out.seats, placed).catch(e => console.error('[shops]', e)); return out;
}
async function build(ctx, sets, uNight, seats, placed) {
  const dark = shadeMaterial(), one = new THREE.InstancedMesh(new THREE.PlaneGeometry(), dark, 1); one.setColorAt(0, new THREE.Color(1, 1, 1)); if (ctx.quality.level !== 'low') ctx.prepare(one);
  const low = ctx.quality.level === 'low', k = low ? .5 : 1, tiles = await layOut(ctx, seats, placed), signs = await signAtlas(k), fronts = await frontAtlas(k);
  for (const t of [signs, fronts]) { await ctx.upload(t); await pause(); }
  const shop = shopMaterial(signs, fronts, uNight), prop = propMaterial(), lod = (to, geometry, material, cast) => ({ to, parts: [{ geometry, material, cast }] }), far = frontFar();
  const add = async (name, make, every = 12) => { const variants = []; for (const f of make) { variants.push({ lods: f() }); await pause(); } sets.push(scatter(ctx, { name: 'shops ' + name, items: t => tiles.get(t)?.[name], place: (i, o) => Object.assign(o, i[2]), variants, every })); };
  await add('fronts', [1, -1, 0].map(side => () => [lod(55, frontNear(side), shop), lod(380, far, shop)]));
  await add('awnings', [0, 1, 2].map(v => () => [lod(80, awning(v, true), prop, true), lod(330, awning(v, false), prop)]));
  await add('blades', [() => [lod(170, blade(), shop)], () => [lod(260, cross(), shop)]], 20);
  await add('tables', [false, true].map(slim => () => [lod(38, terrace(true, slim), prop, true), lod(150, terrace(false, slim), prop)]), 8);
  await add('parasols', [() => [lod(230, parasol(), prop, true)]], 20);
  await add('goods', [crates, dummies, rugs, brooms, plants, stand].map((f, i) => () => [lod(75, f(), prop, !low && (i < 2 || i === 4))]), 10);
  if (!low) { await add('shade', [[1, 1], [5, 1.3]].map(([w, l]) => () => [lod(45, new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), dark)]), 10); }
}

// ---------------------------------------------------------------- where everything stands
async function layOut(ctx, seats, placed) {
  const W = ctx.world, trades = W.props.trades, tiles = new Map(), pieces = [], used = new Map(), C = c => new THREE.Color(c), raw = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
  // things on the pavement that tables must not touch
  const grid = new Map(), key = (x, z) => Math.floor(x / 3) * 100003 + Math.floor(z / 3), put = (x, z, r) => { const c = key(x, z); (grid.get(c) || grid.set(c, []).get(c)).push([x, z, r]); };
  const free = (x, z, r) => { for (let a = -3; a <= 3; a += 3) for (let b = -3; b <= 3; b += 3) for (const o of grid.get(key(x + a, z + b)) || []) if (Math.hypot(o[0] - x, o[1] - z) < o[2] + r) return false; return true; };
  for (const [n, r] of [['trees', .5], ['lamps', .3], ['spots', .7], ['signals', .5]]) for (const p of W.props[n]) put(p[0], p[1], r);
  const AWN = { cafe: .85, restaurant: .7, bakery: .7, grocery: .7, clothes: .45, hair: .4, books: .5, home: .4, hotel: .5, shop: .4, pharmacy: .15 }, CLOSED = { cafe: .05, restaurant: .1, pharmacy: .05, bank: .05, hotel: 0, shop: .2, office: .16 };
  const REDS = ['#a5182b', '#a5182b', '#8c1423', '#1d5a3a', '#1d5a3a', '#24507c', '#b9862e', '#e8dfca'], STRIPE = ['#b3202f', '#b3202f', '#1f6a43', '#2a5c93', '#c77d22'], WICKER = ['#c58a4a', '#a8402f', '#2f6b4c', '#2f5d86', '#d9c08a'], DYE = ['#8c1d3f', '#1f6b5c', '#2c3f8c', '#d9a441', '#c4572b', '#e9dfc9'], FRAMES = [0xe9e2d2, 0xd8cfbb, 0x4a3524, 0x2c2f33, 0x8d9296, 0x2f5548, 0x5b2a20], WOODS = [0x3f7a7c, 0x7a4a26, 0x2f5d8a, 0x9a6a34, 0x4d7050];
  const GOOD = { grocery: 0, bakery: 4, restaurant: 4, hotel: 4, books: 5, hair: 4 }, of = (r, a) => a[Math.floor(r() * a.length)], walk = (x, z) => { const v = W.surfaceAt(x, z); return v === 'sidewalk' || v === 'plaza'; };
  let from = performance.now(); const place = (p, i) => {
    const b = W.buildings[p[5]]; if (!b || b.landmark || b.kind === 'mosque') return;      // no shops on models or mosques
    const r = rng(i + 11), w = wallAt(b, p); if (!w) return;
    let trade = trades[p[4]]; if (trade === 'shop') { const q = r() / (b.kind === 'medina' ? 1.6 : 1); trade = q < .24 ? 'grocery' : q < .36 ? 'home' : q < .46 ? 'clothes' : q < .52 ? 'bakery' : q < .57 ? 'books' : 'shop'; }      // the map only says "a shop": make the street a living one
    const [x0, z0, h] = w, s = p[3] / 4.4, sn = Math.sin(h), cs = Math.cos(h), at = (a, d) => [x0 + a * cs + d * sn, z0 - a * sn + d * cs], tile = W.tileAt(p[0], p[1]);
    let T = tiles.get(tile); if (!T) tiles.set(tile, T = { fronts: [], awnings: [], blades: [], tables: [], parasols: [], goods: [], shade: [] });
    // of this trade's names take the one last used farthest away
    let sign = 0, far = -1; const cells = SIGN[trade], o = Math.floor(r() * cells.length); for (let q = 0; q < cells.length; q++) { const c = cells[(q + o) % cells.length]; let d = 1e9; for (const u of used.get(c) || []) d = Math.min(d, Math.hypot(u[0] - x0, u[1] - z0)); if (d > far) { far = d; sign = c; } } (used.get(sign) || used.set(sign, []).get(sign)).push([x0, z0]);
    const suit = SUITS[trade]?.[sign - cells[0]], medina = b.kind === 'medina', shut = r() < (CLOSED[trade] ?? .09), flip = r() < .5, door = flip ? -1 : 1, cell = shut ? SHUT[medina ? 3 : Math.floor(r() * 3)] : suit?.[0] > 0 ? suit[0] : of(r, FRONT[trade]);
    const [ox, oz] = at(0, .7), y = W.heightAt(ox, oz), [fx, fz] = at(0, OUT), on = (variant, color) => [fx, fz, { x: fx, z: fz, y, h, s, sy: 1, variant, color }], stand = (x, z, variant, color, turn = 0, size = 1) => [x, z, { x, z, y: W.heightAt(x, z), h: h + turn, s: size, sy: 1, variant, color }];
    T.fronts.push(on(shut ? 2 : flip ? 1 : 0, raw(cell + (flip ? 24 : 0), sign, of(r, medina ? WOODS : FRAMES))));
    if (W.surfaceAt(...at(0, .5)) !== 'road') T.shade.push([fx, fz, { x: fx, z: fz, y: y + .004, h, s, sy: 1, variant: 1 }]);
    if (trade === 'pharmacy' || trade === 'hotel' || r() < (medina ? .08 : .3)) T.blades.push(on(trade === 'pharmacy' ? 1 : 0, raw(BLADE.indexOf(trade), 0, 0)));
    if (shut) return;
    // how deep is the pavement, and how far is the wall across: always leave CLEAR metres to walk
    let D = 0; const open = (x, z, d) => walk(x, z) || (d < 1.6 && W.surfaceAt(x, z) === 'block' && !W.inside(x, z));      // the metre raster is coarse right at a wall
    for (let d = .5; d <= 12 && [-1.8, 0, 1.8].every(a => open(...at(a, d), d)); d += .25) D = d;
    const q0 = at(0, .3), across = W.ray(q0[0], q0[1], sn, cs, 14) + .3, room = Math.min(D, across < 14 ? across / 2 + CLEAR / 2 : 99) - CLEAR, fit = Math.max(0, Math.floor(room / ROW));
    const rows = trade === 'cafe' ? Math.min(3, fit) : trade === 'restaurant' && r() < .45 ? Math.min(1, fit) : 0, awn = across > 3.4 && r() < (AWN[trade] ?? 0);
    if (awn) { const v = rows ? 2 : r() < .4 ? 1 : 0; T.awnings.push(on(v, C(v === 1 ? of(r, STRIPE) : v ? of(r, REDS.slice(0, 5)) : of(r, REDS)))); }
    const slim = !rows && room >= .75 && (trade === 'cafe' || (trade === 'restaurant' && r() < .35));
    const tint = C(of(r, WICKER)), shade = C(of(r, ['#f1e8d2', '#a5182b', '#1d5a3a', '#f1e8d2']));
    for (let n = 0; n < rows; n++) for (let c = -1; c < 2; c++) {
      if (c === door) continue;      // an open way to the door through every row
      const d = 1.2 + n * ROW, a = c * 1.42 * s, [x, z] = at(a, d), [mx, mz] = at(a, d - .3); if (!free(mx, mz, .55) || W.pushOut(mx, mz, .6) || !walk(x, z)) continue;
      const it = [['tables', stand(x, z, 0, tint, (r() - .5) * .16)], ['shade', stand(mx, mz, 0, null, 0, 1.75)]]; if ((n > 0 || !awn) && (n + c + 4) % 2 === (n ? 0 : 1)) it.push(['parasols', stand(x, z, 0, shade)]);
      put(mx, mz, .5); pieces.push({ T, it, chairs: [-.36, .36].map(e => [...at(a + e, d - .6), h]), hug: !n, front: d + .325, solid: { x: mx, z: mz, w: 1.2, l: 1.25, h } });
    }
    // narrow pavement: chairs with their backs to the wall, a table between them
    if (slim) for (const a of [-door * 1.35 * s, 0]) { const [x, z] = at(a, .5); if (!free(x, z, .45)) continue; put(x, z, .5); pieces.push({ T, it: [['tables', stand(x, z, 1, tint, 0, .93)], ['shade', stand(x, z, 0, null, 0, 1.6)]], chairs: [-.42, .42].map(e => [...at(a + e, .47), h]), hug: true, front: .8, solid: { x, z, w: 1.25, l: .6, h } }); }
    const g = suit ? suit[1] : GOOD[trade]; if (!(g >= 0) || rows || slim || room < .62 || r() < .12) return;
    const [x, z] = at(-door * .78 * s, .38); if (!free(x, z, .4)) return;
    put(x, z, .6); pieces.push({ T, it: [['goods', stand(x, z, g, C(of(r, DYE)), 0, s * .98)], ['shade', stand(x, z, 0, null, 0, 2.3)]], chairs: [], hug: true, front: .655, solid: { x, z, w: 1.9, l: .55, h } });
  };
  for (const [i, p] of W.props.shops.entries()) { place(p, i); if (performance.now() - from > 4) { await pause(); from = performance.now(); } }
  // Only now, with everything known, put the pieces down
  for (const p of pieces) { if (settle(ctx, p)) { for (const [k, i] of p.it) p.T[k].push(i); seats.push(...p.chairs); placed.push(p.solid); } if (performance.now() - from > 4) { await pause(); from = performance.now(); } }
  return tiles;
}
// A bike must never find a gap it can enter but not leave: between two solids, or a solid and a wall, less than NARROW is closed, more than WIDE is open.
// Beside another piece along the same wall we close the gap; anywhere else the piece stays away. Returns whether it was placed.
const NARROW = .48, WIDE = 1.3, tight = g => g > NARROW && g < WIDE;
const local = (s, x, z) => { const a = Math.sin(s.h || 0), b = Math.cos(s.h || 0), dx = x - s.x, dz = z - s.z; return [dx * b - dz * a, dx * a + dz * b]; }, corner = (s, u, v) => { const a = Math.sin(s.h || 0), b = Math.cos(s.h || 0); return [s.x + u * b + v * a, s.z - u * a + v * b]; };
const away = (s, x, z) => { if (s.r) return Math.max(0, Math.hypot(x - s.x, z - s.z) - s.r); const [u, v] = local(s, x, z); return Math.hypot(Math.max(0, Math.abs(u) - s.w / 2), Math.max(0, Math.abs(v) - s.l / 2)); };
const corners = s => s.r ? [[s.x, s.z]] : [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => corner(s, i * s.w / 2, j * s.l / 2));
const between = (a, b) => Math.min(...corners(b).map(q => away(a, ...q) - (b.r || 0)), ...(b.r ? [] : corners(a).map(q => away(b, ...q))));
// Trees, lamps and benches turn solid only when their tile loads, after our tables stand. So look again at two nearby pieces per frame, and close what has become a trap.
let turn = 0;
function recheck(ctx, placed) {
  const { x, z } = ctx.rider; let left = 2;
  for (let k = 0; k < 150 && left && placed.length; k++) {
    const s = placed[turn = (turn + 1) % placed.length]; if (Math.abs(s.x - x) > 130 || Math.abs(s.z - z) > 130) continue; left--;
    s.met ||= new Set(); for (let i = -2; i <= 2; i += 2) for (let j = -2; j <= 2; j += 2) for (const o of ctx.solids.near(s.x + i, s.z + j)) {
      if (o === s || (o.ours && !s.depth) || s.met.has(o) || ctx.solids.moving.has(o)) continue; s.met.add(o); if (!tight(between(s, o))) continue;
      let a = nearest(s, o.x, o.z), b = nearest(o, ...a); for (let q = 0; q < 12; q++) { a = nearest(s, ...b); b = nearest(o, ...a); }
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; if (ctx.solids.near(mx, mz).some(q => q !== s && q !== o && q.hit(mx, mz, .2))) continue;      // something already stands in it
      const f = { x: mx, z: mz, w: .5, l: Math.hypot(b[0] - a[0], b[1] - a[1]) + .1, h: Math.atan2(b[0] - a[0], b[1] - a[1]), ours: true, depth: (s.depth || 0) + 1, met: new Set([s, o]) }, cs = Math.cos(f.h), sn = Math.sin(f.h);
      for (const e of [1, -1]) { const g = Math.min(...[-.4, 0, .4].map(v => ctx.world.ray(...corner(f, e * f.w / 2, v * f.l), e * cs, -e * sn, 2))); if (tight(g)) { [f.x, f.z] = corner(f, e * (g + .1) / 2, 0); f.w += g + .1; } }      // reach a wall that is close
      ctx.solids.add(f); if (f.depth < 3) placed.push(f);
    } }
}
const nearest = (s, x, z) => { if (s.r) { const d = Math.hypot(x - s.x, z - s.z) || 1; return [s.x + (x - s.x) / d * s.r, s.z + (z - s.z) / d * s.r]; } const [u, v] = local(s, x, z), c = (q, m) => Math.max(-m, Math.min(m, q)); return corner(s, c(u, s.w / 2), c(v, s.l / 2)); };
function settle(ctx, p) {
  const s = p.solid, W = ctx.world, fill = [], seen = new Set(), close = (side, gap, front) => fill.push([side * (s.w / 2 + gap / 2), gap + .1, front]);
  for (let i = -3; i <= 3; i += 1.5) for (let j = -3; j <= 3; j += 1.5) for (const o of ctx.solids.near(s.x + i, s.z + j)) {
    if (seen.has(o) || ctx.solids.moving.has(o)) continue; seen.add(o); const g = between(s, o); if (!tight(g)) continue;
    const u = local(s, o.x, o.z)[0]; if (p.hug && o.hug && Math.cos(o.h - s.h) > .99) close(Math.sign(u), g, Math.max(p.front, o.front) - .05); else return false; }
  const at = (u, v, a, b) => W.ray(...corner(s, u, v), a * Math.cos(s.h) + b * Math.sin(s.h), -a * Math.sin(s.h) + b * Math.cos(s.h), 2);
  for (const e of [-1, 1]) for (const v of [-.45, 0, .45]) { const g = at(e * s.w / 2, v * s.l, e, 0); if (!tight(g)) continue; if (p.hug) { close(e, g, p.front - .05); break; } return false; }
  for (const u of [-.5, 0, .5]) if (tight(at(u * s.w, s.l / 2, 0, 1)) || (!p.hug && tight(at(u * s.w, -s.l / 2, 0, -1)))) return false;
  for (const e of [-1, 1]) if (tight(at(e * s.w / 2, s.l / 2, e * .7071, .7071))) return false;
  s.hug = p.hug; s.front = p.front; s.ours = true; ctx.solids.add(s); const wall = p.front - s.l / 2;      // distance of the middle from the wall
  for (const [u, w, front] of fill) { const [x, z] = corner(s, u, front / 2 - wall); ctx.solids.add({ x, z, w, l: front, h: s.h, ours: true }); }
  return true;
}
// The entry is rounded to 10 cm, so find the true wall: [x, z, heading out of it]
function wallAt(b, p) {
  const g = b.ring, n = g.length / 2; let best = .6, out = null;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = g[2 * i], az = g[2 * i + 1], dx = g[2 * j] - ax, dz = g[2 * j + 1] - az, L = Math.hypot(dx, dz); if (L < 1) continue;
    let nx = -dz / L, nz = dx / L; const dot = nx * Math.sin(p[2]) + nz * Math.cos(p[2]); if (Math.abs(dot) < .9) continue; if (dot < 0) { nx = -nx; nz = -nz; }
    const t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - az) * dz) / (L * L))), x = ax + dx * t, z = az + dz * t, d = Math.hypot(p[0] - x, p[1] - z); if (d < best) { best = d; out = [x, z, Math.atan2(nx, nz)]; } }
  return out;
}

// ---------------------------------------------------------------- materials
// Instance colour of a front: r = front cell (+24 mirrored) or blade icon, g = sign cell, b = frame colour as 0xrrggbb. Attribute `part` says what a face shows.
// The painting of an open shop hangs .6 m behind the glass (2 m behind the door): the shader follows the eye into the room, and folds the painting round the side walls.
function shopMaterial(signs, fronts, uNight) {
  const m = new THREE.MeshStandardMaterial({ roughness: .7, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uNight, tSigns: { value: signs }, tFronts: { value: fronts } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float part; attribute vec2 cell; varying vec3 vWhere; varying vec2 vCell; varying vec3 vTone, vEye, vOut; flat varying vec3 vWhat;').replace('#include <color_vertex>', `
      vWhat = vec3(part, 0., 0.); vWhere = position; vTone = vec3(.16, .16, .17); vCell = clamp(cell, .004, .996); vEye = vec3(0., 0., -1.); vOut = vec3(0., 0., 1.);
      #ifdef USE_INSTANCING_COLOR
        vWhere.z += instanceMatrix[3].x; vec3 I = instanceColor; float f = mod(I.r, 24.); vec2 q = vCell; mat3 R = mat3(instanceMatrix); vOut = normalize(R[2]);
        if (part < .5) { vec3 e = (instanceMatrix * vec4(position, 1.)).xyz - cameraPosition; vEye = vec3(dot(R[0], e) / dot(R[0], R[0]), e.y, dot(R[2], e) / dot(R[2], R[2])); if (I.r > 23.5) { vCell.x = 1. - q.x; vEye.x = -vEye.x; } vWhat.y = f; vWhat.z = f < 19.5 ? 1. : 0.; }
        else if (part < 1.5) { vCell = vec2((mod(I.g, 4.) + q.x) / 4., 1. - (floor(I.g / 4.) + 1. - q.y) / 24.); vWhat.z = f < 19.5 ? 1. : 0.; }
        else if (part < 2.5) vTone = pow(vec3(floor(I.b / 65536.), mod(floor(I.b / 256.), 256.), mod(I.b, 256.)) / 255., vec3(2.2));
        else if (part > 3.5 && part < 4.5) vCell = vec2((I.r + q.x) / 16., q.y * .0625);
        if (part > 4.5) vTone = vec3(.02, .5, .16);
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tSigns, tFronts; uniform float uNight; varying vec2 vCell; varying vec3 vTone, vEye, vOut; flat varying vec3 vWhat;
      vec2 spot(vec2 q) { return vec2((mod(vWhat.y, 4.) + q.x) / 4., 1. - (floor(vWhat.y / 4.) + 1. - q.y) * .15625); }
      varying vec3 vWhere; float hh(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float cloudy(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + 1.), f.x), f.y); }
      float bump1(float x) { return fract(sin(floor(x) * 91.7) * 4375.5); }`)
      .replace('#include <color_fragment>', `
      float glass = 0., glow = 0.; vec3 mirror = vec3(0.);
      if (vWhat.x < .5) {
        vec2 q = vCell, sc = vec2(.25, .15625), dx = dFdx(q) * sc, dy = dFdy(q) * sc; float dim = 1.;
        vec4 win = vec4(.0313, .2375, .668, .9312), door = vec4(.7109, .025, .9687, .9312); bool d = q.x > .69; vec4 b = d ? door : win;
        if (vWhat.z > .5 && q.x > b.x && q.x < b.z && q.y > b.y && q.y < b.w) {
          vec3 e = normalize(vEye); float deep = d ? 2. : .6; vec2 go = e.xy / max(-e.z, .08) * deep / vec2(4.14, 2.5), size = b.zw - b.xy, t = (q + go - b.xy) / size;
          float side = max(max(-t.x, t.x - 1.), 0.), up = max(t.y - 1., 0.), down = max(-t.y, 0.);
          t.x = abs(mod(t.x + 1., 2.) - 1.); t.y = clamp(t.y, .01, .99); q = b.xy + t * size; dim = (side > 0. ? .62 : 1.) * (up > 0. ? .8 : 1.) * (down > 0. ? .45 : 1.) * (1. - .35 * smoothstep(.0, .12, abs(vCell.y - .6) - .25));
          glass = 1.; float f = .05 + .8 * pow(1. - max(-e.z, 0.), 4.); vec3 r = vec3(e.x, e.y, -e.z);      // the street in the glass: sky above a ragged line of white houses
          float a = r.x / max(r.z, .05) * 5., roof = .32 + .3 * bump1(a + vOut.x * 37.) , hgt = r.y / length(r.xz) + .06; vec3 house = mix(vec3(.62, .56, .47), vec3(.2, .22, .25), step(.55, fract(a * 4.)) * step(.5, fract(hgt * 14.))); mirror = (hgt > roof ? vec3(.46, .66, .86) : hgt > 0. ? house * .8 : vec3(.16)) * f * (1. - .93 * uNight);
        }
        diffuseColor.rgb = textureGrad(tFronts, spot(q), dx, dy).rgb * dim; glow = glass * (.16 + .6 * uNight) + vWhat.z * .12 * uNight;
      } else if (vWhat.x < 1.5) { diffuseColor.rgb = texture2D(tSigns, vCell).rgb; glow = vWhat.z * .6 * uNight; }
      else if (vWhat.x > 3.5 && vWhat.x < 4.5) { diffuseColor.rgb = texture2D(tFronts, vCell).rgb; glow = .8 * uNight; }
      else { float g1 = cloudy(vWhere.xy * 2.3 + vWhere.z), g2 = cloudy(vWhere.xy * vec2(26., 3.)); diffuseColor.rgb = vWhat.x < 2.5 ? mix(vTone * (.8 + .3 * g1), vec3(.23, .18, .13), .45 * smoothstep(.55, .9, g2) * g1 + .5 * smoothstep(.55, -.1, vWhere.y)) : vTone * (.8 + .4 * g1); glow = vWhat.x > 4.5 ? .35 + 1.2 * uNight : 0.; }
      vec3 lit = diffuseColor.rgb * glow + mirror; diffuseColor.rgb *= 1. - .45 * glass;      // a room is darker than the street`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .12, glass);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += lit;');
  };
  return m;
}
// Vertex colours; `fix` = 1 keeps a face its own colour, 0 lets the instance colour tint it, and lets sun and dust work on it.
function propMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float fix; varying vec4 vWorn;').replace('#include <color_vertex>', 'vColor = vec4(color, 1.); vWorn = vec4(position, 1. - fix);\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb *= mix(instanceColor, vec3(1.), fix); vWorn.xyz = (instanceMatrix * vec4(position, 1.)).xyz;\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vWorn; float h2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.), f.x), f.y); }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat sun = cloud(vWorn.xz * 1.7 + vWorn.y) * .6 + cloud(vWorn.xz * 7. + vWorn.y * 3.) * .4; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .72 + vec3(.2, .17, .13), vWorn.w * smoothstep(.35, .85, sun) * .55) * (.86 + .2 * sun);');
  };
  return m;
}
// soft dark patch under tables and goods
const shadeMaterial = () => new THREE.MeshBasicMaterial({ color: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, alphaMap: canvasTexture(64, 64, g => { g.fillStyle = '#000'; g.fillRect(0, 0, 64, 64); const s = g.createRadialGradient(32, 32, 4, 32, 32, 31); s.addColorStop(0, '#8a8a8a'); s.addColorStop(.6, '#555'); s.addColorStop(1, '#000'); g.fillStyle = s; g.fillRect(0, 0, 64, 64); }, { data: true }) });

// ---------------------------------------------------------------- shapes: a front is 4.4 m wide, stands on y = 0, looks at +z
function builder() {
  const pos = [], cell = [], part = [], col = [], fix = [];
  const quad = (a, b, c, d, p = 0, color = null, f = 1) => { const q = [a, b, c, a, c, d], u = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]], k = new THREE.Color(color ?? 0xffffff); q.forEach((v, i) => { pos.push(...v); cell.push(...u[i]); part.push(p); col.push(k.r, k.g, k.b); fix.push(f); }); };
  // box without its back
  const box = (x0, x1, y0, y1, z0, z1, p) => { quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], p); quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], p); quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], p); quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], p); quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], p); };
  const done = paint => { const g = new THREE.BufferGeometry(), set = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); set('position', pos, 3); if (paint) { set('color', col, 3); set('fix', fix, 1); } else { set('cell', cell, 2); set('part', part, 1); } g.computeVertexNormals(); g.userData.shared = true; return g; };
  return { quad, box, done };
}
// side: 1 door on the right, -1 on the left, 0 shuttered
function frontNear(side) {
  const { quad, box, done } = builder(), bar = (u0, u1, v0, v1, z, p) => { const a = -2.07 + u0 / 512 * 4.14, b = -2.07 + u1 / 512 * 4.14; box(side > 0 ? a : -b, side > 0 ? b : -a, (1 - v1 / 320) * 2.5, (1 - v0 / 320) * 2.5, 0, z, p); };
  quad([-2.07, 0, 0], [2.07, 0, 0], [2.07, 2.5, 0], [-2.07, 2.5, 0], FRONT_PART);
  for (const x of [-2.2, 2.07]) box(x, x + .13, -.15, 2.6, -.05, .13, FRAME_PART);
  box(-2.07, 2.07, -.15, .03, -.05, .1, FRAME_PART); box(-2.07, 2.07, 2.46, 2.6, 0, .11, METAL);
  if (side) {      // sill, posts, door leaf with its rail, kick plate and handle
    bar(6, 352, 243, 252, .13, FRAME_PART); bar(6, 352, 14, 23, .05, FRAME_PART); for (const x of [8, 175, 342]) bar(x, x + 9, 20, 246, .05, FRAME_PART); bar(20, 340, 72, 76, .03, FRAME_PART);
    for (const x of [355, 495]) bar(x, x + 10, 14, 318, .06, FRAME_PART); bar(364, 497, 14, 23, .05, FRAME_PART); bar(364, 497, 74, 81, .045, FRAME_PART); bar(364, 497, 268, 318, .035, FRAME_PART); bar(374, 379, 150, 206, .1, METAL);
  }
  box(-2.2, 2.2, 2.58, 3.29, -.05, .19, FRAME_PART); quad([-2.12, 2.61, .2], [2.12, 2.61, .2], [2.12, 3.27, .2], [-2.12, 3.27, .2], SIGN_PART); box(-2.2, 2.2, 3.29, 3.34, -.05, .27, FRAME_PART);
  return done();
}
function frontFar() { const { quad, done } = builder(), z = .1; quad([-2.2, -.1, z], [2.2, -.1, z], [2.2, 2.58, z], [-2.2, 2.58, z], FRONT_PART); quad([-2.2, 2.58, z + .06], [2.2, 2.58, z + .06], [2.2, 3.32, z + .06], [-2.2, 3.32, z + .06], SIGN_PART); return done(); }
function blade() {
  const { quad, box, done } = builder(), y0 = 2.72, y1 = 3.34, z0 = .28, z1 = .92, x = -1.98, t = .045; box(x - t, x + t, y0, y1, z0, z1, METAL); box(x - .02, x + .02, 2.84, 2.88, 0, z0, METAL); box(x - .02, x + .02, 3.18, 3.22, 0, z0, METAL);
  quad([x + t + .004, y0, z1], [x + t + .004, y0, z0], [x + t + .004, y1, z0], [x + t + .004, y1, z1], BLADE_PART); quad([x - t - .004, y0, z0], [x - t - .004, y0, z1], [x - t - .004, y1, z1], [x - t - .004, y1, z0], BLADE_PART); return done();
}
function cross() { const { box, done } = builder(), x = -1.98, t = .07, y = 3.05, z = .74; box(x - t, x + t, y - .45, y + .45, z - .15, z + .15, GREEN); box(x - t, x + t, y - .15, y + .15, z - .45, z + .45, GREEN); box(x - .025, x + .025, y - .03, y + .03, 0, .3, METAL); return done(); }
// variant 0 plain, 1 striped, 2 deep one over a terrace
function awning(v, near) {
  const { quad, done } = builder(), W = 2.12, y0 = 2.6, z0 = .12, z1 = v === 2 ? 2.1 : 1.35, y1 = v === 2 ? 2.26 : 2.24, n = v === 1 ? 12 : near ? 10 : 1, both = (a, b, c, d, col, f) => { quad(a, b, c, d, 0, col, f); quad(b, a, d, c, 0, col, f); };
  for (let i = 0; i < n; i++) { const a = -W + 2 * W * i / n, b = -W + 2 * W * (i + 1) / n, white = v === 1 && i % 2, c = white ? 0xf3ecdc : 0xffffff, f = white ? 1 : 0, e = v === 2 ? 0xd8d8d8 : 0xffffff;
    both([a, y1, z1], [b, y1, z1], [b, y0, z0], [a, y0, z0], c, f); const m = (a + b) / 2, q = (b - a) * .28;
    if (near) { both([a, y1 - .16, z1], [b, y1 - .16, z1], [b, y1, z1], [a, y1, z1], white ? c : e, f); both([m - q, y1 - .23, z1], [m + q, y1 - .23, z1], [b, y1 - .16, z1], [a, y1 - .16, z1], white ? c : e, f); } else both([a, y1 - .2, z1], [b, y1 - .2, z1], [b, y1, z1], [a, y1, z1], white ? c : e, f); }
  if (v === 2) for (const x of [-W, W]) both([x, y1 - .16, z1], [x, y1, z1], [x, y0, z0], [x, y0 - .16, z0], 0xe4e4e4, 0);
  if (near) for (const x of [-W + .04, W - .04]) both([x, 2.12, z0], [x, y1, z1 - .02], [x, y1 + .03, z1 - .02], [x, 2.15, z0], 0x777777, 1);
  return done(true);
}
const finish = list => { const g = merge(list); g.deleteAttribute('uv'); g.userData.shared = true; return g; };
const bit = (f, geo, ...a) => { const g = piece(geo, ...a); g.setAttribute('fix', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(f), 1)); return g; };
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), tube = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n), ball = (r, d = 0) => new THREE.IcosahedronGeometry(r, d);
// A round table with two chairs side by side behind it, all looking at the street
function terrace(near, slim) {
  const l = [], WOOD = 0x6b4a2e, R = slim ? .24 : .33;
  l.push(bit(1, tube(R, R, .035, near ? 16 : 8), 0xe8e4da, 0, .74, 0), bit(1, tube(.025, .025, .72, near ? 6 : 3), 0x33363a, 0, .37, 0));
  if (near) { l.push(bit(1, tube(.2, .23, .03, 10), 0x33363a, 0, .015, 0), bit(1, tube(R + .005, R + .005, .018, 16), 0xb08a3c, 0, .728, 0), bit(1, tube(.03, .055, .11, 8), 0xc7ccd0, .02, .81, -.16), bit(1, new THREE.ConeGeometry(.032, .04, 8), 0xc7ccd0, .02, .885, -.16)); for (const [x, z] of [[-.13, -.08], [.14, .03]]) l.push(bit(1, tube(.032, .026, .1, 7), 0xc07a22, x, .81, z), bit(1, ball(.026), 0x4f8f3a, x, .862, z), bit(1, tube(.055, .055, .008, 8), 0xf6f3ea, x, .762, z)); }
  for (const x of slim ? [-.45, .45] : [-.36, .36]) { const z = slim ? -.03 : -.6;
    l.push(bit(0, box(.42, .05, .42), 0xffffff, x, .45, z));
    if (near) { for (const a of [-.18, .18]) l.push(bit(1, box(.03, .45, .03), WOOD, x + a, .225, z + .18), bit(1, box(.03, .9, .03), WOOD, x + a, .45, z - .2), bit(1, box(.03, .03, .38), WOOD, x + a * 1.1, .66, z), bit(1, box(.025, .2, .025), WOOD, x + a * 1.1, .56, z + .17)); l.push(bit(0, box(.38, .13, .025), 0xffffff, x, .84, z - .21), bit(0, box(.36, .09, .02), 0xd8d8d8, x, .68, z - .205), bit(0, box(.36, .05, .02), 0xffffff, x, .58, z - .2)); }
    else l.push(bit(0, box(.4, .38, .03), 0xd0d0d0, x, .72, z - .2), bit(1, box(.28, .4, .28), 0x3a2c20, x, .2, z)); }
  return finish(l);
}
function parasol() {
  const top = new THREE.ConeGeometry(1.25, .42, 8, 1, true).toNonIndexed(), under = top.clone(), p = under.attributes.position, n = under.attributes.normal;      // the inside: same cloth, turned round
  for (let i = 0; i < p.count; i += 3) for (const a of [p, n]) { const t = [a.getX(i), a.getY(i), a.getZ(i)]; a.setXYZ(i, a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)); a.setXYZ(i + 1, ...t); } for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return finish([bit(0, top, 0xffffff, 0, 2.5, 0), bit(0, under, 0x9a9a9a, 0, 2.49, 0), bit(0, new THREE.CylinderGeometry(1.25, 1.25, .16, 8, 1, true), 0xe0e0e0, 0, 2.22, 0), bit(1, tube(.022, .022, 2.7, 6), 0xe6e2d8, 0, 1.35, 0), bit(1, tube(.24, .27, .09, 10), 0x8a8780, 0, .045, 0)]);
}
function crates() {      // hanout: oranges in a pyramid, tomatoes, bunches of mint, two bottles of butane
  const l = [], r = rng(5), crate = (x, c = 0xa9824f) => l.push(bit(1, box(.47, .3, .5), 0x6f5133, x, .15, 0), bit(1, box(.47, .16, .5), c, x, .4, 0), bit(1, box(.41, .02, .44), 0x2c2016, x, .475, 0));
  crate(-.76); crate(-.26); crate(.24);
  for (let k = 0; k < 3; k++) for (let a = 0; a < 4 - k; a++) for (let b = 0; b < 4 - k; b++) l.push(bit(1, ball(.062, 1), [0xe8841a, 0xf29b2e, 0xdd7412][(a + b + k) % 3], -.76 + (a - (3 - k) / 2) * .11, .52 + k * .085, (b - (3 - k) / 2) * .115, r() * 3, r() * 3));
  for (let k = 0; k < 2; k++) for (let a = 0; a < 4 - k; a++) for (let b = 0; b < 4 - k; b++) l.push(bit(1, ball(.058, 1), [0xc8362a, 0xdb4d38][(a + b) % 2], -.26 + (a - (3 - k) / 2) * .108, .515 + k * .08, (b - (3 - k) / 2) * .115, r() * 3, r() * 3));
  for (let a = 0; a < 16; a++) l.push(bit(1, new THREE.ConeGeometry(.055, .24, 5), [0x3f8a35, 0x5aa648, 0x2f7030, 0x77b957][a % 4], .24 + ((a % 4) - 1.5) * .11, .58 + r() * .04, (Math.floor(a / 4) - 1.5) * .115, (r() - .5) * .8 + Math.PI, 0, (r() - .5) * .8));      // stalks down, leaves up
  for (const [x, z, c] of [[.68, -.05, 0x2f6fae], [.93, .06, 0xd8702a]]) l.push(bit(1, tube(.12, .12, .4, 10), c, x, .23, z), bit(1, tube(.05, .12, .08, 10), c, x, .47, z), bit(1, tube(.07, .07, .07, 8), 0x9aa0a4, x, .54, z));
  l.push(bit(1, box(.16, .11, .01), 0xf3ecd8, -.76, .42, .256), bit(1, box(.16, .11, .01), 0xf3ecd8, -.26, .42, .256), bit(1, box(.16, .11, .01), 0xf3ecd8, .24, .42, .256));
  return finish(l);
}
function dummies() {     // two caftans on stands
  const l = []; for (const [x, f, c] of [[-.4, 0, 0xffffff], [.42, 1, 0xe7dcc4]]) l.push(bit(f, tube(.12, .3, .98, 10), c, x, .68, 0, 0, 0, 0, 1, 1, .7), bit(f, tube(.17, .12, .36, 10), c, x, 1.34, 0, 0, 0, 0, 1, 1, .7), bit(f, box(.1, .56, .1), c, x - .22, 1.2, 0, 0, 0, -.28), bit(f, box(.1, .56, .1), c, x + .22, 1.2, 0, 0, 0, .28), bit(1, box(.035, 1, .02), 0xd9b04a, x, .7, .15, -.13), bit(1, tube(.135, .135, .05, 10), 0xd9b04a, x, 1.16, 0, 0, 0, 0, 1, 1, .8), bit(1, tube(.045, .05, .12, 7), 0xcfae88, x, 1.57, 0), bit(1, tube(.17, .19, .03, 9), 0x4a4a4a, x, .015, 0));
  return finish(l);
}
function rugs() {        // two hung in front of the glass, three rolled
  const l = [], z = -.2; for (const [x, f, c] of [[-.5, 0, 0xffffff], [.28, 1, 0x9c2a24]]) { l.push(bit(f, box(.7, 1.7, .03), c, x, 1.35, z), bit(1, box(.56, 1.52, .01), 0xeedcb4, x, 1.35, z + .021), bit(f, box(.5, 1.44, .01), c, x, 1.35, z + .027)); for (let i = 0; i < 4; i++) l.push(bit(1, box(.22, .22, .008), i % 2 ? 0xe2a93f : 0xf3e6c8, x, .84 + i * .34, z + .034, 0, 0, Math.PI / 4)); }
  [[.78, 0xb5662a], [.94, 0x2c5277], [.86, 0x7c2430]].forEach(([x, c], i) => l.push(bit(1, tube(.085, .085, 1.25 + i * .12, 9), c, x, .64 + i * .06, i === 2 ? .06 : -.08), bit(1, tube(.088, .088, .05, 9), 0xf0e2c0, x, 1, i === 2 ? .06 : -.08)));
  return finish(l);
}
function brooms() {      // droguerie: brooms, basins, buckets
  const l = []; [0xd8402f, 0x2c78b8, 0x2f8f56, 0xe2b32e].forEach((c, i) => { const x = -.86 + i * .16; l.push(bit(1, tube(.013, .013, 1.3, 5), 0xc79a5c, x, .85, -.2, -.1), bit(1, box(.14, .2, .07), c, x, .13, -.12)); });
  [0xe2b32e, 0xd8402f, 0x2c78b8, 0xf0ece0].forEach((c, i) => l.push(bit(1, tube(.27, .19, .12, 12), c, .04, .08 + i * .08, .06))); [0x2f8f56, 0xd9702a].forEach((c, i) => l.push(bit(1, tube(.15, .11, .28, 10), c, .5 + i * .34, .14, i * .06), bit(0, tube(.15, .11, .28, 10), 0xffffff, .5 + i * .34, .24, i * .06)));
  return finish(l);
}
function plants() {      // two pots and a menu board
  const l = [], r = rng(9); for (const x of [-.8, .8]) { l.push(bit(1, tube(.19, .13, .36, 10), 0xb4623a, x, .18, 0), bit(1, tube(.2, .2, .05, 10), 0xc57448, x, .36, 0)); for (let i = 0; i < 30; i++) { const a = i * 2.4, q = .06 + (i % 5) * .03; l.push(bit(1, new THREE.ConeGeometry(.055, .3, 4), [0x3f7a3a, 0x5b9447, 0x2f6632, 0x77a855][i % 4], x + Math.sin(a) * q, .48 + (i / 30) * .5, Math.cos(a) * q, Math.PI + Math.cos(a) * -.75 + r() * .3, 0, Math.sin(a) * .75)); } }
  l.push(bit(1, box(.52, .92, .03), 0x6a4a2c, 0, .48, .1, -.2), bit(1, box(.44, .76, .012), 0x22302b, 0, .5, .115, -.2), bit(1, box(.52, .92, .03), 0x6a4a2c, 0, .48, -.1, .2)); for (let i = 0; i < 5; i++) l.push(bit(1, box(.3 - (i % 2) * .08, .025, .008), i ? 0xe8e4d6 : 0xf0c65a, 0, .76 - i * .12, .068 + i * .0243, -.2));
  return finish(l);
}
function stand() {       // a sloping rack of books, cards or small gifts
  const l = [], r = rng(3), P = [0x9c2f2a, 0x2f5d8c, 0x3d7a4c, 0xd8b04a, 0xefe6d0, 0x6b3f78, 0xc96a2f]; for (const x of [-.72, .72]) l.push(bit(1, box(.04, 1.1, .4), 0x6d4c2e, x, .55, 0));
  for (let q = 0; q < 3; q++) { const y = .22 + q * .32, z = .12 - q * .1; l.push(bit(1, box(1.42, .03, .26), 0x86623c, 0, y, z)); for (let x = -.64; x < .62; x += .16) l.push(bit(1, box(.13, .2 + r() * .05, .03), P[Math.floor(r() * 7)], x, y + .13, z, -.25)); }
  return finish(l);
}
