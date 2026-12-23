// The ordinary buildings: one cheap merged shell per tile out to the haze, and real balconies, ledges, shutters and roof clutter near the rider.
import * as THREE from 'three';
import { rng } from '../lib.js';
import { spare } from '../level.js';
import { facadeMaterial, detailMaterial, ROW } from './buildings-shader.js';
import { planner, along, GREEN } from './buildings-plan.js';
import { CELL } from './buildings-art.js';
const RING = 260;

// ---- growing vertex buffers, reused for every tile ----
function writer(stride4, layout) {
  // one GPU buffer per number type, each holding only its own words: views of one shared array would be uploaded once per type, three times the memory
  const kinds = [[Float32Array, []], [Int8Array, []], [Uint8Array, []]], slots = layout.map(([name, type, size, at]) => { const kind = type === 'f' ? 0 : type === 'i' ? 1 : 2, w = kinds[kind][1], to = kind ? w.length * 4 : w.length; for (let i = 0; i < (kind ? 1 : size); i++) w.push((kind ? at / 4 : at) + i); return [name, type, size, at, kind, to]; });
  let cap = 4096, f = new Float32Array(cap * stride4), b = new Uint8Array(f.buffer), n = 0, idx = new Uint32Array(cap * 2), k = 0, extra = new Uint32Array(cap * 2), e = 0;      // extra: triangles only seen from close by or from above, last in the index so that far tiles can stop before them
  const w = { get n() { return n; }, fine: false, reset() { n = k = e = 0; }, at(count) { if (n + count > cap) { cap = Math.max(cap * 2, n + count); const o = b; f = new Float32Array(cap * stride4); b = new Uint8Array(f.buffer); b.set(o); w.f = f; w.b = b; } const o = n; n += count; return o; },
    tri(p, q, r) { if (w.fine) { if (e + 3 > extra.length) { const o = extra; extra = new Uint32Array(o.length * 2); extra.set(o); } extra[e++] = p; extra[e++] = q; extra[e++] = r; return; } if (k + 3 > idx.length) { const o = idx; idx = new Uint32Array(o.length * 2); idx.set(o); } idx[k++] = p; idx[k++] = q; idx[k++] = r; }, quad(o) { w.tri(o, o + 3, o + 1); w.tri(o + 1, o + 3, o + 2); },
    done() { if (!k) return null; const g = new THREE.BufferGeometry(), all = new Uint32Array(f.buffer), bufs = kinds.map(([T, words]) => { const m = words.length, to = new Uint32Array(n * m); for (let j = 0; j < m; j++) for (let i = 0, q = words[j], o = j; i < n; i++, q += stride4, o += m) to[o] = all[q]; return new THREE.InterleavedBuffer(new T(to.buffer), T === Float32Array ? m : m * 4); });
      for (const [name, type, size, at, kind, to] of slots) g.setAttribute(name, new THREE.InterleavedBufferAttribute(bufs[kind], size, to, type !== 'f' && type !== 'u')); const I = new (n > 65535 ? Uint32Array : Uint16Array)(k + e); I.set(idx.subarray(0, k)); I.set(extra.subarray(0, e), k); g.setIndex(new THREE.BufferAttribute(I, 1)); g.userData.plain = k; g.computeBoundingSphere(); return g; } };
  w.f = f; w.b = b; return w;
}

export const early = true;
export async function create(ctx) {
  const { material, uniforms } = facadeMaterial(ctx), detail = detailMaterial(uniforms); ctx.warm(new THREE.Mesh(new THREE.BoxGeometry(), material), new THREE.Mesh(new THREE.BoxGeometry(), detail)); await ctx.loaded; const { plan, holds } = planner(ctx), low = ctx.quality.level === 'low';

  // ---- shell ----
  const S = writer(13, [['position', 'f', 3, 0], ['normal', 'i', 3, 12], ['aS', 'f', 4, 4], ['aW', 'n', 4, 32], ['aC', 'n', 4, 36], ['aA', 'u', 4, 40], ['aF', 'u', 4, 44], ['aK', 'u', 4, 48]]), look = new Uint8Array(20);
  const paint = (c, type) => { look[0] = c[0]; look[1] = c[1]; look[2] = c[2]; look[16] = type; };
  const sv = (o, x, y, z, nx, ny, nz, s, t, L, g) => { const i = o * 13, f = S.f, b = S.b, j = i * 4; f[i] = x; f[i + 1] = y; f[i + 2] = z; b[j + 12] = nx * 127; b[j + 13] = ny * 127; b[j + 14] = nz * 127; f[i + 4] = s; f[i + 5] = t; f[i + 6] = L; f[i + 7] = g; b.set(look, j + 32); };
  // a box standing on y0; heading h, w across, l along
  const box = (x, y0, z, w, h, l, a, top = true) => { const c = Math.cos(a), s = Math.sin(a), p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [x + (u * w * c + v * l * s) / 2, z + (-u * w * s + v * l * c) / 2]);
    for (let i = 0; i < 4; i++) { const [ax, az] = p[i], [bx, bz] = p[(i + 1) % 4], d = Math.hypot(bx - ax, bz - az), nx = (bz - az) / d, nz = -(bx - ax) / d, o = S.at(4); sv(o, ax, y0, az, nx, 0, nz, 0, 0, d, 0); sv(o + 1, bx, y0, bz, nx, 0, nz, d, 0, d, 1); sv(o + 2, bx, y0 + h, bz, nx, 0, nz, d, h, d, 1); sv(o + 3, ax, y0 + h, az, nx, 0, nz, 0, h, d, 0); S.quad(o); }
    if (top) { const o = S.at(4); p.forEach(([u, v], i) => sv(o + i, u, y0 + h, v, 0, 1, 0, 0, 0, 1, 0)); S.quad(o); } };

  function shell(b) {
    const p = plan(b), r = rng(b.i + 991); look[3] = p.seed; look.set(p.acc, 4); look[7] = p.trim << 4 | Math.round(p.age * 15); look[8] = p.U; look[9] = p.B; look[10] = p.G; look[11] = p.mask; look[12] = p.fH * 50; look[13] = p.gH * 40; look[14] = p.n;
    for (const t of p.strips) { if (t.y0 >= p.h - .3) continue; const rear = t.type === 1; paint(p.wall, t.type); if (t.street === false && p.G !== CELL.medinaGround) { look[8] = CELL.rear; look[10] = CELL.plainGround; look[11] = p.mask && p.per > 1 ? p.mask : 0; } look[15] = p.per * 16 + t.ph; look[17] = t.nB;
      for (let i = 0; i < t.g.length; i++) { const g = t.g[i], o = S.at(4); look[18] = Math.min(255, g[2] * 20); look[19] = g[3];
        sv(o, t.x[i], t.y0, t.z[i], t.nx[i], 0, t.nz[i], t.s[i], t.y0, t.L, g[0]); sv(o + 1, t.x[i + 1], t.y0, t.z[i + 1], t.nx[i + 1], 0, t.nz[i + 1], t.s[i + 1], t.y0, t.L, g[1]); sv(o + 2, t.x[i + 1], p.h, t.z[i + 1], t.nx[i + 1], 0, t.nz[i + 1], t.s[i + 1], p.h, t.L, g[1]); sv(o + 3, t.x[i], p.h, t.z[i], t.nx[i], 0, t.nz[i], t.s[i], p.h, t.L, g[0]); S.quad(o); }
      if (p.bow && t.type === 2 && t.nB > 2) bows(p, t); look[8] = p.U; look[10] = p.G; look[11] = p.mask;
      if (p.tiles && t.type) { paint(GREEN, 5); for (let i = 0; i < t.g.length; i++) { const e = .55, y = p.h; for (const [o1, y1, o2, y2, ny] of [[e, y - .1, -.1, y + .55, .75], [0, y - .1, e, y - .1, -1]]) { const o = S.at(4), k = Math.sqrt(1 - ny * ny); for (const [q, a, d, h] of [[0, i, o1, y1], [1, i + 1, o1, y1], [2, i + 1, o2, y2], [3, i, o2, y2]]) sv(o + q, t.x[a] + t.nx[a] * d, h, t.z[a] + t.nz[a] * d, t.nx[a] * k, ny, t.nz[a] * k, t.s[a], h, t.L, 0); S.quad(o); } } } }
    // parapet: top and inner face
    S.fine = true; const T = .22, yr = p.top; for (const g of p.rings) { const n = g.m.length; for (let i = 0; i < n; i++) { if (g.y0[i] >= p.h - .3) continue; const j = (i + 1) % n, ax = g.p[2 * i], az = g.p[2 * i + 1], bx = g.p[2 * j], bz = g.p[2 * j + 1], ix = ax - g.n[2 * i] * T * g.m[i], iz = az - g.n[2 * i + 1] * T * g.m[i], kx = bx - g.n[2 * j] * T * g.m[j], kz = bz - g.n[2 * j + 1] * T * g.m[j], l = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / l, nz = (bx - ax) / l;
        paint(p.wall, 3); let o = S.at(4); sv(o, ax, p.h, az, 0, 1, 0, 0, 0, 1, 0); sv(o + 1, bx, p.h, bz, 0, 1, 0, 0, 0, 1, 0); sv(o + 2, kx, p.h, kz, 0, 1, 0, 0, 0, 1, 0); sv(o + 3, ix, p.h, iz, 0, 1, 0, 0, 0, 1, 0); S.quad(o);
        o = S.at(4); sv(o, kx, yr, kz, nx, 0, nz, 0, 0, 1, 0); sv(o + 1, ix, yr, iz, nx, 0, nz, 0, 0, 1, 0); sv(o + 2, ix, p.h, iz, nx, 0, nz, 0, 0, 1, 0); sv(o + 3, kx, p.h, kz, nx, 0, nz, 0, 0, 1, 0); S.quad(o); } }
    // roof
    paint(p.roof, 4); const rs = p.rings.map(g => { const v = []; for (let i = 0; i < g.p.length; i += 2) v.push(new THREE.Vector2(g.p[i], g.p[i + 1])); return v; }), base = S.n, all = rs.flat(); S.at(all.length); all.forEach((v, i) => sv(base + i, v.x, yr, v.y, 0, 1, 0, 0, 0, 1, 0));
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(rs[0], rs.slice(1))) { const A = all[i], B = all[j], C = all[k]; (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x) < 0 ? S.tri(base + i, base + j, base + k) : S.tri(base + i, base + k, base + j); } S.fine = false;
    // the hut over the stairs
    const e = longest(p), a = Math.atan2(e.nx, e.nz); if (p.n > 1 && b.kind !== 'mosque' && !(p.attic && (p.up = attic(b, p)))) for (let q = 0; q < (b.r > 22 ? 2 : 1); q++) for (let tries = 0; tries < 5; tries++) { const w = 2.6 + r() * 1.4, l = 3 + r() * 2.2, x = b.cx + (r() - .5) * b.r * (tries ? 1 : .3), z = b.cz + (r() - .5) * b.r * (tries ? 1 : .3), c = Math.cos(a), s = Math.sin(a); if (![[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([u, v]) => holds(b, x + u * w * .62 * c + v * l * .62 * s, z - u * w * .62 * s + v * l * .62 * c))) continue; paint(p.wall, 3); box(x, yr, z, w, 2.5, l, a); if (b.kind === 'tower' || r() < .3) box(x, yr + 2.5, z, w * .7, 1.3, l * .6, a); break; }
    if (b.kind === 'mosque') minaret(b, p, a);
  }
  // one storey's walls hung on a line of points; the shader is told of a house with nothing below
  function screen(q, y0, y1, bays, type, wall) { let L = 0; const d = q.map((v, i) => i ? L += Math.hypot(v[0] - q[i - 1][0], v[1] - q[i - 1][1]) : 0); paint(wall, type); look[17] = bays; look[18] = 0; for (let i = 0; i + 1 < q.length; i++) { const [ax, az] = q[i], [bx, bz] = q[i + 1], l = d[i + 1] - d[i] || 1, nx = (bz - az) / l, nz = -(bx - ax) / l, o = S.at(4), h = y1 - y0; sv(o, ax, y0, az, nx, 0, nz, d[i], 0, L, 0); sv(o + 1, bx, y0, bz, nx, 0, nz, d[i + 1], 0, L, 1); sv(o + 2, bx, y1, bz, nx, 0, nz, d[i + 1], h, L, 1); sv(o + 3, ax, y1, az, nx, 0, nz, d[i], h, L, 0); S.quad(o); } }
  const flat = (q, y, ny) => { const o = S.at(4); q.forEach(([x, z], i) => sv(o + i, x, y, z, 0, ny, 0, 0, 0, 1, 0)); ny > 0 ? S.quad(o) : (S.tri(o, o + 1, o + 3), S.tri(o + 1, o + 2, o + 3)); };
  // stacked bay windows
  function bows(p, t) {
    const bw = t.L / t.nB, keep = look.slice(), y0 = p.gH, y1 = p.gH + (p.topRow ? p.n - 1 : p.n) * p.fH - .05; look[8] = p.round ? CELL.deco : CELL.win; look[11] = 0; look[13] = 0; look[14] = p.topRow ? p.n - 1 : p.n; look[12] = p.fH * 50;
    for (let i = (t.nB - 1 >> 1) % p.bow; i < t.nB; i += p.bow) { if (i * bw < .8 || (i + 1) * bw > t.L - .8) continue; const [a, b] = along(t, (i + .03) * bw, (i + .97) * bw).filter((_, k, l) => !k || k === l.length - 1), d = .75, c = .32, tx = -(a.nz + b.nz) / 2, tz = (a.nx + b.nx) / 2, A = [a.x, a.z], B = [b.x, b.z], C = [a.x + a.nx * d + tx * c, a.z + a.nz * d + tz * c], E = [b.x + b.nx * d - tx * c, b.z + b.nz * d - tz * c];
      screen([A, C], y0, y1, 0, 0, p.wall); screen([E, B], y0, y1, 0, 0, p.wall); screen([C, E], y0, y1, 1, 2, p.wall); paint(p.wall, 3); flat([A, C, E, B], y1, 1); flat([A, C, E, B], y0, -1); }
    look.set(keep);
  }
  // a last storey set back behind a terrace
  function attic(b, p) {
    const g = p.rings[0], n = g.m.length, q = []; if (p.rings.length > 1 || b.r < 9) return false; for (let i = 0; i < n; i++) { const j = (i + 1) % n, k = (i + 2) % n, ux = g.p[2 * j] - g.p[2 * i], uz = g.p[2 * j + 1] - g.p[2 * i + 1], vx = g.p[2 * k] - g.p[2 * j], vz = g.p[2 * k + 1] - g.p[2 * j + 1]; if (ux * vz - uz * vx < -.02 * Math.hypot(ux, uz) * Math.hypot(vx, vz)) return false; const d = p.attic * g.m[i]; q.push([g.p[2 * i] - g.n[2 * i] * d, g.p[2 * i + 1] - g.n[2 * i + 1] * d]); }
    for (let i = 0; i < n; i++) { const [ax, az] = q[i], [bx, bz] = q[(i + 1) % n], j = (i + 1) % n; if ((bx - ax) * (g.p[2 * j] - g.p[2 * i]) + (bz - az) * (g.p[2 * j + 1] - g.p[2 * i + 1]) < 0) return false; }
    const keep = look.slice(), H = 3.3; look[11] = 0; look[13] = 0; look[14] = 1; look[12] = 2.9 * 50; for (let i = 0; i < n; i++) { const a = q[i], c = q[(i + 1) % n], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l > .05) screen([a, c], p.top, p.top + H, l < 2.4 ? 0 : Math.round(l / p.bay), l < 2.4 ? 0 : 1, p.wall); }
    look.set(keep); paint(p.roof, 4); const o = S.at(n); q.forEach((v, i) => sv(o + i, v[0], p.top + H, v[1], 0, 1, 0, 0, 0, 1, 0)); for (let i = 1; i + 1 < n; i++) S.tri(o, o + i + 1, o + i); return true;
  }
  const longest = p => { let m = null; for (const t of p.strips) for (let i = 0; i < t.g.length; i++) { const l = t.s[i + 1] - t.s[i]; if (!m || l > m.l) m = { l, nx: t.nx[i], nz: t.nz[i] }; } return m; };
  // a plain square Moroccan minaret: shaft, lattice under a band of green tile, small lantern, copper balls
  function minaret(b, p, a) {
    const g = p.rings[0], W = 3.6; let at = null; for (let i = 0; i < g.m.length; i++) for (const d of [2.9, 3.6]) { const x = g.p[2 * i] - g.n[2 * i] * d * g.m[i], z = g.p[2 * i + 1] - g.n[2 * i + 1] * d * g.m[i]; if (!at && [[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([u, v]) => holds(b, x + u * 2.3, z + v * 2.3))) at = [x, z]; }
    at ||= [b.cx, b.cz]; const [x, z] = at, H = p.h + 13, keep = look.slice(); look[8] = CELL.mosque; look[11] = 0; look[12] = 4.4 * 50; look[13] = 0; look[14] = Math.floor((H - .8) / 4.4); look[17] = 1; paint(p.wall, 6); look[14] = Math.round(H / 4.4); look[12] = H / look[14] * 50; box(x, 0, z, W, H, W, a);
    paint(GREEN, 5); box(x, H, z, W + .3, .5, W + .3, a); paint(p.wall, 3); const c = Math.cos(a), s = Math.sin(a); for (let i = 0; i < 4; i++) for (let k = -1; k < 2; k++) { const u = k * 1.4, v = W / 2, q = [[u, v], [v, u], [u, -v], [-v, u]][i]; box(x + q[0] * c + q[1] * s, H + .5, z - q[0] * s + q[1] * c, .55, .75, .55, a); }
    box(x, H + .5, z, 1.7, 3.3, 1.7, a); paint(GREEN, 5); box(x, H + 3.8, z, 1.95, .3, 1.95, a); paint(p.wall, 3); box(x, H + 4.1, z, 1.2, .5, 1.2, a); box(x, H + 4.6, z, .8, .35, .8, a); paint([205, 150, 80], 3); box(x, H + 4.95, z, .06, 1.9, .06, a); for (const [y, k] of [[5.1, .42], [5.75, .32], [6.3, .22]]) { box(x, H + y, z, k, k, k, a); box(x, H + y, z, k, k, k, a + .785); } look.set(keep);
  }
  const mesh = (g, m) => { const q = new THREE.Mesh(spare(ctx, g), m); q.castShadow = q.receiveShadow = true; return q; };
  // four tiles share one mesh (a quarter of the draw calls); the first of the four builds it
  const quads = new Map(); for (const t of ctx.world.tiles) { const k = (t.i >> 1) + '_' + (t.j >> 1), l = quads.get(k); l ? l.push(t) : quads.set(k, [t]); }
  const shells = ctx.stream.add({ name: 'buildings', radius: 1700, build(tile) { const four = quads.get((tile.i >> 1) + '_' + (tile.j >> 1)); if (four[0] !== tile) return null; S.reset(); for (const t of four) for (const b of t.buildings) if (!b.landmark) shell(b); const g = S.done(), m = g && mesh(g, material); if (m) m.userData.at = [Math.min(...four.map(t => t.cx)), Math.max(...four.map(t => t.cx)), Math.min(...four.map(t => t.cz)), Math.max(...four.map(t => t.cz))]; return m; } });
  // from the street nobody sees a flat roof or the inside of a parapet, but they are half of all triangles: draw them near the rider, or when the camera is up
  const FINE = 240, trim = () => { const { x, y, z } = ctx.camera.position; for (const m of shells.group.children) { const [a, b, c, d] = m.userData.at, far = Math.hypot(Math.max(a - x, x - b, 0), Math.max(c - z, z - d, 0)) - 110; m.geometry.drawRange.count = far > FINE && y < 12 ? m.geometry.userData.plain : Infinity; } };

  // ---- what sticks out, near the rider ----
  const D = writer(7, [['position', 'f', 3, 0], ['normal', 'i', 3, 12], ['uv', 'f', 2, 4], ['color', 'n', 3, 24]]); let col = [255, 255, 255];
  const lin = (c, k = 1) => c.map(v => Math.min(255, v * v / 255 * k)), dv = (o, x, y, z, nx, ny, nz, u, v) => { const i = o * 7, f = D.f, b = D.b, j = i * 4; f[i] = x; f[i + 1] = y; f[i + 2] = z; b[j + 12] = nx * 127; b[j + 13] = ny * 127; b[j + 14] = nz * 127; f[i + 4] = u; f[i + 5] = v; b[j + 24] = col[0]; b[j + 25] = col[1]; b[j + 26] = col[2]; };
  const V = ROW.solid;
  function dbox(x, y0, z, w, h, l, a, bottom = false) { const c = Math.cos(a), s = Math.sin(a), p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [x + (u * w * c + v * l * s) / 2, z + (-u * w * s + v * l * c) / 2]);
    for (let i = 0; i < 4; i++) { const [ax, az] = p[i], [bx, bz] = p[(i + 1) % 4], d = Math.hypot(bx - ax, bz - az) || 1, nx = (bz - az) / d, nz = -(bx - ax) / d, o = D.at(4); dv(o, ax, y0, az, nx, 0, nz, 0, V[0]); dv(o + 1, bx, y0, bz, nx, 0, nz, 1, V[0]); dv(o + 2, bx, y0 + h, bz, nx, 0, nz, 1, V[1]); dv(o + 3, ax, y0 + h, az, nx, 0, nz, 0, V[1]); D.quad(o); }
    for (const up of bottom ? [1, -1] : [1]) { const o = D.at(4), y = up > 0 ? y0 + h : y0; for (let i = 0; i < 4; i++) { const q = up > 0 ? p[i] : p[3 - i]; dv(o + i, q[0], y, q[1], 0, up, 0, 0, V[1]); } D.quad(o); } }
  // a wall-hugging quad band between points: (d1,y1) to (d2,y2) in the plane across the wall
  function band(q, d1, y1, d2, y2, no, ny, row = V, rep = 1) { for (let i = 0; i + 1 < q.length; i++) { const a = q[i], b = q[i + 1], o = D.at(4), A = typeof d1 === 'function', k = (p, d) => A ? d(p) : d; dv(o, a.x + a.nx * k(a, d1), y1, a.z + a.nz * k(a, d1), a.nx * no, ny, a.nz * no, a.s / rep, row[0]); dv(o + 1, b.x + b.nx * k(b, d1), y1, b.z + b.nz * k(b, d1), b.nx * no, ny, b.nz * no, b.s / rep, row[0]); dv(o + 2, b.x + b.nx * k(b, d2), y2, b.z + b.nz * k(b, d2), b.nx * no, ny, b.nz * no, b.s / rep, row[1]); dv(o + 3, a.x + a.nx * k(a, d2), y2, a.z + a.nz * k(a, d2), a.nx * no, ny, a.nz * no, a.s / rep, row[1]); D.quad(o); } }
  const iron = { 0: [26, 20, 15], 1: [205, 200, 188], 2: [22, 24, 26], 3: [20, 52, 34], 4: [70, 72, 74], 5: [60, 24, 16] };

  function balcony(p, t, s0, s1, y, d) {
    const L = s1 - s0, curve = p.round && L > 3.5, cut = curve ? [.08, .3, .7, 1.3].flatMap(v => [s0 + v, s1 - v]) : null, q = along(t, s0, s1, cut);
    const out = curve ? c => { const e = Math.min(c.s - s0, s1 - c.s, 1.3) / 1.3; return d * (.12 + .88 * Math.sqrt(1 - (1 - e) * (1 - e))); } : () => d, zero = () => 0, lip = c => out(c) + .05, w = lin(p.wall, .97);
    col = lin(p.wall, .8); band(q, zero, y - .16, out, y - .16, 0, -1); col = w; band(q, lip, y - .16, lip, y + .04, 1, 0); band(q, lip, y + .04, zero, y + .04, 0, 1);
    if (p.solid) { band(q, out, y + .04, out, y + .92, 1, 0); band(q, c => out(c) + .03, y + .92, c => out(c) - .14, y + .92, 0, 1); col = lin(p.wall, .85); band(q, c => out(c) - .12, y + .92, c => out(c) - .12, y + .04, -1, 0); }
    else { col = iron[p.trim]; band(q, c => out(c) - .04, y + .04, c => out(c) - .04, y + 1, 1, 0, ROW[p.rail], p.rail === 'iron' ? 2.6 : 2); band(q, out, y + 1, c => out(c) - .09, y + 1, 0, 1); }
    if (!curve) for (const e of [q[0], q.at(-1)]) { const sg = e === q[0] ? -1 : 1, tx = -e.nz * sg, tz = e.nx * sg; for (const [y0, y1, row, c] of [[y - .16, y + .04, V, w], p.solid ? [y + .04, y + .92, V, w] : [y + .04, y + 1, ROW[p.rail], iron[p.trim]]]) { col = c; const o = D.at(4); dv(o, e.x, y0, e.z, tx, 0, tz, 0, row[0]); dv(o + 1, e.x + e.nx * d, y0, e.z + e.nz * d, tx, 0, tz, d / 2, row[0]); dv(o + 2, e.x + e.nx * d, y1, e.z + e.nz * d, tx, 0, tz, d / 2, row[1]); dv(o + 3, e.x, y1, e.z, tx, 0, tz, 0, row[1]); D.quad(o); } }
    if (p.round && !low) { col = lin(p.wall, .92); const m = Math.max(2, Math.round(L / 1.8)); for (let i = 0; i < m; i++) { const [c] = along(t, s0 + (i + .5) * L / m, s0 + (i + .5) * L / m + .01), a = Math.atan2(c.nx, c.nz); dbox(c.x + c.nx * d * .3, y - .42, c.z + c.nz * d * .3, .2, .27, d * .6, a, true); dbox(c.x + c.nx * d * .14, y - .68, c.z + c.nz * d * .14, .16, .27, d * .28, a, true); } }
  }
  function dress(b) {
    const p = plan(b), r = rng(b.i + 4711), deco = b.kind === 'deco', y0 = p.gH;
    for (const t of p.strips) { if (t.y0 >= p.h - .3 || !t.type) continue; const bw = t.L / (t.nB || 1), all = [0, t.L];
      if (t.type === 2) {
        if (deco && p.n) { const q = along(t, ...all); col = lin(p.wall, 1.02); const y = p.top; band(q, 0, y - .5, .28, y - .3, .6, -.8); band(q, .28, y - .3, .5, y - .12, .7, -.7); band(q, .5, y - .12, .5, y + .06, 1, 0); band(q, .5, y + .06, 0, y + .14, 0, 1); band(q, 0, y0 - .14, .14, y0 - .1, 0, -1); band(q, .14, y0 - .1, .14, y0 + .1, 1, 0); band(q, .14, y0 + .1, 0, y0 + .14, 0, 1);
          band(q, .06, p.h - .12, .06, p.h + .05, 1, 0); band(q, .06, p.h + .05, -.24, p.h + .05, 0, 1); }
        else if (b.kind === 'modern' || b.kind === 'villa') { const q = along(t, ...all); col = lin(p.wall); band(q, 0, p.h - .2, .12, p.h - .2, 0, -1); band(q, .12, p.h - .2, .12, p.h + .04, 1, 0); band(q, .12, p.h + .04, -.24, p.h + .04, 0, 1); }
      }
      if (!t.nB) continue; const rearBare = t.type === 1 && !(p.per > 1);
      for (let f = 0; f < p.n; f++) { const y = y0 + f * p.fH, on = p.mask >> f % 8 & 1 && !rearBare; let cont = on && p.per === 1 && p.B !== CELL.loggia;
        if (cont && t.L > 1.8) balcony(p, t, Math.min(.35, t.L * .1), t.L - Math.min(.35, t.L * .1), y, p.depth);
        for (let i = 0; i < t.nB; i++) { const bal = on && i % p.per === t.ph; if (bal && !cont && p.B !== CELL.loggia) balcony(p, t, (i + .06) * bw, (i + .94) * bw, y, p.depth);
          if (low) continue;
          if (p.real && !bal && t.type === 2 && r() < .85) { const u = .02 + r() * .5; for (const sd of [-1, 1]) { const [c] = along(t, (i + .5 + sd * .185) * bw, (i + .5 + sd * .185) * bw + .01), an = r() < .2 ? 1.3 : u, w = .175 * bw * 1.02, tx = -c.nz * sd, tz = c.nx * sd, ca = Math.cos(an), sa = Math.sin(an), ex = (tx * ca + c.nx * sa) * w, ez = (tz * ca + c.nz * sa) * w; col = lin(p.acc, .95); const o = D.at(4), x = c.x + c.nx * .04, z = c.z + c.nz * .04, nx = c.nx * ca - tx * sa, nz = c.nz * ca - tz * sa, a = y + .19 * p.fH, h = y + .87 * p.fH; dv(o, x, a, z, nx, 0, nz, 0, ROW.slats[0]); dv(o + 1, x + ex, a, z + ez, nx, 0, nz, .25, ROW.slats[0]); dv(o + 2, x + ex, h, z + ez, nx, 0, nz, .25, ROW.slats[1]); dv(o + 3, x, h, z, nx, 0, nz, 0, ROW.slats[1]); D.quad(o); } }
          const k = r(); if (k < (t.type === 1 ? .1 : deco ? .05 : b.kind === 'modern' ? .09 : .01) && p.U !== CELL.curtain) { const s = (i + (bal ? .5 : .96)) * bw; if (s > .6 && s < t.L - .6) { const [c] = along(t, s, s + .01), o = bal ? .22 : .2, a = Math.atan2(c.nx, c.nz), yy = y + (bal ? p.fH - .75 : .5); col = [196, 194, 186]; dbox(c.x + c.nx * o, yy, c.z + c.nz * o, .82, .56, .3, a, true); col = [92, 94, 94]; dbox(c.x + c.nx * (o + .155) - c.nz * .1, yy + .07, c.z + c.nz * (o + .155) + c.nx * .1, .42, .42, .012, a); } }
          else if (bal && k > .86 && !p.solid) { const [c] = along(t, (i + .5) * bw, (i + .5) * bw + .01), a = Math.atan2(c.nx, c.nz), tone = CLOTH[r() * CLOTH.length | 0]; col = tone; dbox(c.x + c.nx * (p.depth + .02), y + .25, c.z + c.nz * (p.depth + .02), .8 + r() * .7, .78, .05, a, true); } } } }
    roofs(b, p, r);
  }
  const CLOTH = [[170, 40, 34], [225, 220, 208], [58, 92, 140], [196, 140, 52], [84, 120, 86], [150, 78, 110], [236, 232, 224], [70, 74, 90]];
  function roofs(b, p, r) {
    if (b.kind === 'kiosk' || b.kind === 'mosque' || b.kind === 'public') return; const y = p.top, homes = b.kind !== 'industrial' && b.kind !== 'tower', n = p.up ? 0 : Math.min(low ? 4 : 18, Math.round(b.r * (b.kind === 'medina' ? 1.1 : .8)));
    for (let i = 0; i < n; i++) { const a0 = r() * 6.283, d = Math.sqrt(r()) * b.r * .9, x = b.cx + Math.cos(a0) * d, z = b.cz + Math.sin(a0) * d; if (![[.9, .9], [-.9, .9], [.9, -.9], [-.9, -.9]].every(([u, v]) => holds(b, x + u, z + v))) continue; const k = r();
      if (homes && k < .5) { col = [214, 213, 206]; dbox(x, y, z, .06, 1, .06, 0); dish(x, y + 1.15, z, .42 + r() * .15); }
      else if (k < .68) { const c = r() < .6 ? [228, 226, 218] : r() < .5 ? [52, 92, 140] : [40, 42, 44]; col = [150, 146, 138]; dbox(x, y, z, 1.15, .7, 1.15, .4); col = c; tube(x, y + .7, z, .52, 1.25, 8); }
      else if (homes && k < .86 && holds(b, x + 2.6, z + .5)) { col = [120, 118, 112]; dbox(x, y, z, .05, 1.9, .05, 0); dbox(x + 2.6, y, z + .5, .05, 1.9, .05, 0); for (let j = 0; j < 5; j++) { col = CLOTH[r() * CLOTH.length | 0]; const u = .12 + j * .17, h = .5 + r() * .6; const o = D.at(4), X = q => x + 2.6 * q, Z = q => z + .5 * q; dv(o, X(u), y + 1.75 - h, Z(u) + .06, .2, 0, 1, 0, V[0]); dv(o + 1, X(u + .15), y + 1.75 - h, Z(u + .15) + .05, .2, 0, 1, 0, V[0]); dv(o + 2, X(u + .15), y + 1.75, Z(u + .15), .2, 0, 1, 0, V[1]); dv(o + 3, X(u), y + 1.75, Z(u), .2, 0, 1, 0, V[1]); D.quad(o); } }
      else if (k < .93) { col = [88, 88, 86]; dbox(x, y, z, .05, 3.2, .05, 0); dbox(x, y + 2.9, z, 1.1, .03, .03, .7); dbox(x, y + 2.6, z, .8, .03, .03, .7); }
      else { col = [190, 188, 180]; dbox(x, y, z, 1.3, .8, .9, .2); } }
  }
  function tube(x, y, z, R, h, n) { for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, o = D.at(4), c = Math.cos(a), s = Math.sin(a), e = Math.cos(b), f = Math.sin(b); dv(o, x + c * R, y, z + s * R, c, 0, s, 0, V[0]); dv(o + 1, x + e * R, y, z + f * R, e, 0, f, 0, V[0]); dv(o + 2, x + e * R, y + h, z + f * R, e, 0, f, 0, V[1]); dv(o + 3, x + c * R, y + h, z + s * R, c, 0, s, 0, V[1]); D.quad(o); const t = D.at(3); dv(t, x + c * R, y + h, z + s * R, 0, 1, 0, 0, V[1]); dv(t + 1, x + e * R, y + h, z + f * R, 0, 1, 0, 0, V[1]); dv(t + 2, x, y + h + .16, z, 0, 1, 0, 0, V[1]); D.tri(t, t + 2, t + 1); } }
  // every dish in town looks at the same satellite, south-east and up
  const N = new THREE.Vector3(.56, .58, .59).normalize(), Ux = new THREE.Vector3(0, 1, 0).cross(N).normalize(), Uy = N.clone().cross(Ux);
  function dish(x, y, z, R) { col = [206, 205, 198]; const c = D.at(9), n = 8; dv(c, x - N.x * .12, y - N.y * .12, z - N.z * .12, N.x, N.y, N.z, 0, V[0]); for (let i = 0; i < n; i++) { const a = i / n * 6.2832, u = Math.cos(a) * R, v = Math.sin(a) * R; dv(c + 1 + i, x + Ux.x * u + Uy.x * v, y + Ux.y * u + Uy.y * v, z + Ux.z * u + Uy.z * v, N.x * .8 - Ux.x * u, N.y * .8, N.z * .8 - Ux.z * u, 0, V[1]); } for (let i = 0; i < n; i++) D.tri(c, c + 1 + i, c + 1 + (i + 1) % n); col = [90, 90, 88]; dbox(x + N.x * .3, y + N.y * .3 - .05, z + N.z * .3, .07, .07, .07, .7); }

  ctx.stream.add({ name: 'balconies', radius: RING, build(tile) { D.reset(); for (const b of tile.buildings) if (!b.landmark) dress(b); const g = D.done(); return g && mesh(g, detail); } });

  const haze = new THREE.Color(), zen = new THREE.Color(.13, .34, .78), dusk = new THREE.Color(.004, .008, .025);
  return { update() { trim(); const night = ctx.night || 0; uniforms.uNight.value = night; if (ctx.sun) uniforms.uSun.value.copy(ctx.sun.dir); if (ctx.scene.fog) uniforms.uHaze.value.copy(haze.copy(ctx.scene.fog.color)); uniforms.uSky.value.copy(zen).lerp(dusk, night); uniforms.uRing.value = RING * ctx.quality.reach; } };
}
