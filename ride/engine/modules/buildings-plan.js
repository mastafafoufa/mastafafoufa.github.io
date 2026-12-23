// Reads a footprint and decides what stands on it: style, colours, rounded corners, which walls look onto a street, a yard or a neighbour.
import * as THREE from 'three';
import { rng } from '../lib.js';
import { inRing } from '../world.js';
import { CELL as C } from './buildings-art.js';

const P = s => s.split(' ').map(h => { const c = new THREE.Color('#' + h); return [c.r, c.g, c.b].map(v => Math.round(Math.sqrt(v) * 255)); });
const WALL = {
  deco: P('efe6d0 e8dabb f3eee0 ddceb0 e6d3ac d8c39d e9d2b6 dcd8cc f1ead8 cdb894 f5f1e6 e3c9a6'), modern: P('f6f3ea faf8f3 f1ebdc f7f4ec e9e2d0 dfdcd3 f8f5ee e6d6b8 f3efe4 d9c2a2 b9694a'),
  medina: P('f6f2e8 faf7f0 f2ead8 f7f3ea e6cc98 dfb98a ecd3bd f4f0e4 dfe6e4 e9ddc3'), villa: P('f7f3e9 f2e9d6 f9f6ef ead9b9 f0e0cb'), industrial: P('d9d4c6 cfc7b4 c9ccca e2dccb'), public: P('f7f4ec faf8f2 f0e8d6'), mosque: P('f6f1e4 efe3c8 faf7ef'), kiosk: P('e9e4d6 d5dbd6 c9d6dc e4d7b8 dfe3df'), tower: P('eeeae0 d9dcdc e9e2d2 cfd6da'),
};
const SHUT = { deco: P('6b4a33 7a5638 5d6f5c 4f6d62 6f8799 a39678 8b8a84 e4dfd2 5a4030'), modern: P('c9c4b6 a8a69e e2ddd0 8d6e52 b7b9b8'), medina: P('5e6569 6b7275 8c3d33 a9803f 5d82a0 5f8a73 7b4a35 6a6f70'), strip: P('b98a78 a86a52 8f9c86 c9a884 b7a58c 94a5ad c4b9a2'), villa: P('3f6a53 5f7f95 6b4a33 e8e3d6'), other: P('2f6b4d 35735a 5f7f95') };
const ROOF = P('cdc5b6 b9b0a2 ddd7ca c4bbab e6e1d6 aaa196 efebe2 a9735c d5cebf');
export const GREEN = P('3a7259 2a7a50')[0];
const pick = (a, r) => a[Math.floor(r() * a.length)], lerp = (a, b, t) => a + (b - a) * t;

export function planner(ctx) {
  const w = ctx.world, G = 16, gw = Math.ceil((w.x1 - w.x0) / G) + 1, grid = new Map(), plans = new Array(w.buildings.length), shops = new Map();
  for (const b of w.buildings) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const r = b.ring; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
    for (let i = Math.floor((x0 - w.x0) / G); i <= Math.floor((x1 - w.x0) / G); i++) for (let j = Math.floor((z0 - w.z0) / G); j <= Math.floor((z1 - w.z0) / G); j++) { const k = j * gw + i; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(b); } }
  for (const s of w.props.shops) { let l = shops.get(s[5]); if (!l) shops.set(s[5], l = []); l.push(s); }
  const height = b => b.kind === 'kiosk' ? 3.4 : b.h;
  const beside = (x, z, me) => { const l = grid.get(Math.floor((z - w.z0) / G) * gw + Math.floor((x - w.x0) / G)); let h = 0; if (l) for (const b of l) if (b !== me && inRing(b.ring, x, z)) h = Math.max(h, b.landmark ? .1 : height(b)); return h; };
  const open = (x, z) => { const s = w.surfaceAt(x, z); return s !== 'block' && s !== 'sea'; };

  function style(b, r) {
    const k = b.kind, h = height(b), s = { h, wall: pick(WALL[k] || WALL.modern, r), acc: pick(SHUT[k] || SHUT.other, r), roof: pick(ROOF, r), trim: 0, age: r(), seed: Math.floor(r() * 256), par: 1.05, gH: 4.1, bay: 3.1, U: C.win, B: C.french, G: C.shop, mask: 0, per: 1, depth: .95, solid: false, round: 0, rail: 'bars', real: false };
    const j = .94 + r() * .1; const pale = k === 'medina' ? .15 : k === 'deco' ? .45 : .5; s.wall = s.wall.map((v, i) => Math.min(252, lerp(v, [249, 246, 238][i], pale) * j));
    if (k === 'deco') { const q = r(); s.U = q < .5 ? C.bare : q < .72 ? C.deco : C.strip; s.real = s.U === C.bare; s.bay = 2.6 + r() * .7; s.G = r() < .22 ? C.arcade : C.shop; s.age = .35 + r() * .65; s.trim = pick([0, 1, 2, 2, 3, 0], r); s.solid = r() < .3; s.rail = r() < .6 ? 'iron' : 'bars'; s.round = r() < .85 ? 1.7 + r() * 1.5 : 0;
      const m = r(); if (m < .45) s.mask = 1 | 64 | 128; else if (m < .7) { s.mask = 254; s.per = 2 + (r() * 2 | 0); s.depth = .8; } else if (m < .85) s.mask = 0b01010101; else { s.mask = 2; s.per = 1; } s.topRow = m < .45; if (r() < .3 && s.U !== C.strip) { s.bow = 2 + (r() * 2 | 0); s.topRow = true; } if (r() < .35) s.attic = 2.4; if (s.U === C.strip) s.acc = pick(SHUT.strip, r); if (r() < .13) { s.tiles = true; s.attic = 0; } }
    else if (k === 'modern') { const q = r(); s.U = q < .3 ? C.band : q < .8 ? C.win : C.curtain; if (s.U === C.curtain && h < 14) s.U = C.win; s.bay = 2.9 + r() * .9; s.age = r() * r(); s.trim = pick([1, 1, 2, 4, 2], r); s.solid = r() < .6; s.round = r() < .25 ? 2 : 0; s.B = r() < .45 ? C.loggia : C.french;
      if (s.U !== C.curtain && r() < .8) { s.mask = 255; s.per = r() < .3 ? 1 : 2 + (r() * 2 | 0); } s.depth = 1.05; if (s.U !== C.curtain && r() < .2) { s.bow = 2 + (r() * 2 | 0); s.mask = 0; s.per = 1; } if (r() < .4) s.attic = 2.8; if (r() < .12) s.G = C.arcade; }
    else if (k === 'tower') { s.U = r() < .6 ? C.curtain : C.band; s.bay = 3.4; s.trim = pick([1, 2, 4], r); s.age = .1; s.par = 1.6; }
    else if (k === 'medina') { s.U = s.B = C.medina; s.G = C.medinaGround; s.gH = 3.3; s.bay = 3 + r() * .8; s.par = .9 + r() * .4; s.age = .3 + r() * .7; s.trim = pick([0, 5, 5, 3, 0], r); if (r() < .12) { s.mask = 1; s.per = 2; s.depth = .6; } }
    else if (k === 'villa') { s.U = C.arched; s.gH = 3.4; s.G = C.plainGround; s.mask = r() < .7 ? 1 : 0; s.per = 1 + (r() * 2 | 0); s.depth = 1.3; s.solid = r() < .5; s.trim = pick([0, 1, 3], r); s.age *= .6; s.bay = 3.2; }
    else if (k === 'public') { s.U = C.arched; s.G = C.arcade; s.trim = 3; s.bay = 3.4; s.tiles = true; s.age *= .4; }
    else if (k === 'mosque') { s.U = C.mosque; s.G = C.mosque; s.trim = 0; s.bay = 3.6; s.tiles = true; s.acc = GREEN; s.age *= .4; s.gH = 4.4; }
    else if (k === 'industrial') { s.U = s.G = C.industrial; s.bay = 5; s.par = .5; s.trim = 4; s.age = .5 + r() * .5; }
    else { s.par = .2; s.gH = 3.2; s.G = C.shop; s.trim = 4; s.bay = 3; }
    s.seed = s.seed & 254 | (s.solid ? 1 : 0);          // the shader reads "solid parapet" from the last bit
    const body = h - s.par; if (body < s.gH + 2.2) { s.gH = body; s.n = 0; } else { s.n = Math.max(1, Math.round((body - s.gH) / (k === 'medina' || k === 'villa' ? 3 : 3.15))); if ((body - s.gH) / s.n < 2.6) s.gH = body - 2.7 * s.n; s.fH = (body - s.gH) / s.n; }
    s.fH ||= 3; if (s.n < 4) s.attic = 0; if (s.n < 3) s.bow = 0; if (s.topRow) s.mask = (s.bow ? 0 : 1) | (s.n < 9 ? 1 << (s.n - 1) : 0); s.top = body; return s;
  }

  // -> { ...style, rings:[{p:[x,z..], n:[nx,nz..] towards outside, y0:[..]}], strips:[{type,y0,x,z,nx,nz,s,L,nB,ph,g:[u0,u1,gw,door]}] }
  function plan(b) {
    if (plans[b.i]) return plans[b.i]; const r = rng(b.i * 7 + 13); for (let i = 0; i < 3; i++) r(); const s = style(b, r); s.rings = []; s.strips = [];
    for (let q = 0; q <= b.holes.length; q++) {
      let src = Array.from(q ? b.holes[q - 1] : b.ring), a = 0, pts = []; for (let i = 0, n = src.length; i < n; i += 2) a += src[i] * src[(i + 3) % n] - src[(i + 2) % n] * src[i + 1];
      if (a > 0 === !!q) { const o = []; for (let i = src.length - 2; i >= 0; i -= 2) o.push(src[i], src[i + 1]); src = o; }
      for (let i = 0; i < src.length; i += 2) { const m = pts.length; if (!m || Math.hypot(src[i] - pts[m - 1].x, src[i + 1] - pts[m - 1].z) > .3) pts.push({ x: src[i], z: src[i + 1] }); }
      if (pts.length > 2 && Math.hypot(pts[0].x - pts.at(-1).x, pts[0].z - pts.at(-1).z) < .3) pts.pop(); if (pts.length < 3) continue;
      const look = (e, f) => { const dx = f.x - e.x, dz = f.z - e.z, l = e.l = e.l0 = Math.hypot(dx, dz) || 1e-3, nx = e.nx = dz / l, nz = e.nz = -dx / l; let hit = 0, lo = 1e9, street = false; const ts = l > 5 ? [.12, .5, .88] : [.5];
        for (const t of ts) { const x = e.x + dx * t, z = e.z + dz * t, h = beside(x + nx * .45, z + nz * .45, b); if (h) { hit++; lo = Math.min(lo, h); } else if (!street && !q) for (const o of [1.6, 4, 8, 13, 19, 25]) { if (o > 4 && beside(x + nx * o, z + nz * o, b)) break; if (o === 25 || open(x + nx * o, z + nz * o)) { street = true; break; } } }
        e.y0 = hit === ts.length ? Math.max(0, lo - 1.4) : 0; e.type = hit * 2 > ts.length ? 0 : street ? 2 : 1; };
      pts.forEach((e, i) => look(e, pts[(i + 1) % pts.length]));
      if (s.round && s.n > 1 && !q) { const out = [], mine = shops.get(b.i) || []; pts.forEach((e, i) => { const p = pts[(i + pts.length - 1) % pts.length], c = p.nx * e.nx + p.nz * e.nz, turn = p.nx * e.nz - p.nz * e.nx, t = Math.min(s.round, p.l * .3, e.l * .3);
          if (p.type !== 2 || e.type !== 2 || turn < .5 || c < -.6 || t < .9 || mine.some(m => Math.hypot(m[0] - e.x, m[1] - e.z) < t + 2.3)) { out.push(e); return; }
          const ax = e.x + p.nz * t, az = e.z - p.nx * t, bx = e.x - e.nz * t, bz = e.z + e.nx * t, N = 5; for (let k = 0; k < N; k++) { const u = k / N, v = 1 - u; out.push({ x: v * v * ax + 2 * u * v * e.x + u * u * bx, z: v * v * az + 2 * u * v * e.z + u * u * bz, type: 2, y0: 0, arc: k, N }); }
          e.x = bx; e.z = bz; e.o0 = p.o1 = t; out.push(e); });
        pts = out; pts.forEach((e, i) => { const f = pts[(i + 1) % pts.length], dx = f.x - e.x, dz = f.z - e.z; e.l = Math.hypot(dx, dz) || 1e-3; e.nx = dz / e.l; e.nz = -dx / e.l; }); }
      const n = pts.length, ring = { p: new Float32Array(n * 2), n: new Float32Array(n * 2), m: new Float32Array(n), y0: new Float32Array(n), q }; s.rings.push(ring);
      const smooth = pts.map((e, i) => { const p = pts[(i + n - 1) % n], c = p.nx * e.nx + p.nz * e.nz; let x = p.nx + e.nx, z = p.nz + e.nz, l = Math.hypot(x, z); if (l < .2) { x = e.nx; z = e.nz; l = 1; } ring.p[2 * i] = e.x; ring.p[2 * i + 1] = e.z; ring.n[2 * i] = x / l; ring.n[2 * i + 1] = z / l; ring.m[i] = Math.min(2, 1 / Math.max(.3, x / l * e.nx + z / l * e.nz)); ring.y0[i] = e.y0; return c > .86 && p.type === e.type && p.y0 === e.y0; });
      let first = smooth.indexOf(false); if (first < 0) first = 0;
      for (let i = 0; i < n;) { const e = pts[(first + i) % n], t = { type: e.type, y0: e.y0, x: [], z: [], nx: [], nz: [], s: [0], g: [], street: e.type === 2, L: 0 }; let k = i;
        do { const o = (first + k) % n, c = pts[o], join = k > i; t.x.push(c.x); t.z.push(c.z); t.nx.push(join ? ring.n[2 * o] : c.nx); t.nz.push(join ? ring.n[2 * o + 1] : c.nz); t.L += c.l; t.s.push(t.L);
          if (c.arc !== undefined) t.g.push([c.arc / c.N, (c.arc + 1) / c.N, c.l * c.N, 255]); else { const m = c.l0 < 3.2 ? 0 : Math.max(1, Math.floor(c.l0 / 4.4)), w = m ? c.l0 / m : 1; t.g.push(m ? [(c.o0 || 0) / w, (c.l0 - (c.o1 || 0)) / w, w, 255] : [0, 1, 0, 255]); } /* the same shares as props.shops */ t.last = c; k++; } while (k < n && smooth[(first + k) % n]);
        const f = pts[(first + k) % n]; t.x.push(f.x); t.z.push(f.z); t.nx.push(t.last.nx); t.nz.push(t.last.nz); i = k;
        t.nB = t.L < 1.7 || s.kind === 'kiosk' ? 0 : Math.min(250, Math.max(1, Math.round(t.L / s.bay))); t.ph = Math.floor((t.nB - 1) / 2) % s.per; s.strips.push(t); }
    }
    // one way in, on the longest street front
    let best = null; for (const t of s.strips) for (const g of t.g) if (t.type === 2 && g[1] >= 1 && g[2] > 3 && (!best || g[1] > best[1])) best = g; if (best && b.kind !== 'kiosk') best[3] = Math.floor((best[1] - 1) / 2);
    return plans[b.i] = s;
  }
  const holds = (b, x, z) => inRing(b.ring, x, z) && !b.holes.some(h => inRing(h, x, z));
  return { plan, holds };
}
// Part of a strip between two distances: points with their outward direction, used for balconies and ledges.
export function along(t, a, b, extra) {
  const cuts = [a, b]; for (const s of t.s) if (s > a + .05 && s < b - .05) cuts.push(s); if (extra) for (const s of extra) if (s > a && s < b) cuts.push(s); cuts.sort((p, q) => p - q);
  return cuts.map(s => { let i = 0; while (i < t.s.length - 2 && t.s[i + 1] < s) i++; const l = t.s[i + 1] - t.s[i], u = l ? (s - t.s[i]) / l : 0; let nx = lerp(t.nx[i], t.nx[i + 1], u), nz = lerp(t.nz[i], t.nz[i + 1], u); const k = Math.hypot(nx, nz) || 1; return { s, x: lerp(t.x[i], t.x[i + 1], u), z: lerp(t.z[i], t.z[i + 1], u), nx: nx / k, nz: nz / k }; });
}
