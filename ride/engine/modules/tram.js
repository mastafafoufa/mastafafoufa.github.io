// Trams: tracks joined from the map, the timetable, the model, overhead wire, masts and stops.
// Others can use: ctx.trams [{x,z,h,v,length}] (one entry per 33 m unit), ctx.tramStops [{x,z,h,w,l,y,name,side}] (platforms),
// and tramTracks(world).rails (the lines the wheels really follow - a little further apart than the map where it is too tight).
import * as THREE from 'three';
import { canvasTexture, merge, piece, rng, scatter, myTurn } from '../lib.js';

const W = 2.4, HALF = W / 2, NOSE = 4.2, BACK = 3.1, SUS = 6.6, MID = 4, GAP = .35, UNIT = 2 * (NOSE + BACK + GAP * 2 + SUS) + MID, COUPLE = .8;
const HEADWAY = 90, CRUISE = 8.6, BRAKE = 1, STOP_TIME = 12, SPACING = 3, EXT = 80, WIRE = 5.9;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---------------------------------------------------------------- tracks
const resample = p => { const out = [p[0], p[1]]; let left = 1; for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = Math.hypot(dx, dz); let d = left; for (; d <= l; d += 1) out.push(p[i] + dx * d / l, p[i + 1] + dz * d / l); left = d - l; } return out; };
// rounds the corners of the map's straight pieces; moves the line by a few centimetres only
function smooth(p, r = 5, sig = 2) {
  const n = p.length / 2, o = new Array(p.length), w = []; for (let k = -r; k <= r; k++) w[k + r] = Math.exp(-k * k / 2 / sig / sig);
  for (let i = 0; i < n; i++) { const m = Math.min(r, i, n - 1 - i); let x = 0, z = 0, s = 0; for (let k = -m; k <= m; k++) { const q = w[k + r]; x += p[2 * (i + k)] * q; z += p[2 * (i + k) + 1] * q; s += q; } o[2 * i] = x / s; o[2 * i + 1] = z / s; } return o;
}
const dirAt = (p, i, k = 2) => { const n = p.length / 2, a = clamp(i - k, 0, n - 1) * 2, b = clamp(i + k, 0, n - 1) * 2, dx = p[b] - p[a], dz = p[b + 1] - p[a + 1], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
const nearest = (p, x, z) => { let b = 1e9, i = 0; for (let k = 0; k < p.length; k += 2) { const d = (p[k] - x) ** 2 + (p[k + 1] - z) ** 2; if (d < b) { b = d; i = k / 2; } } return { d: Math.sqrt(b), i }; };
const flip = p => { const o = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; };
const slice = (p, a, b) => p.slice(a * 2, b === undefined ? undefined : b * 2);
const unspike = p => { const o = Array.from(p); for (let i = 2; i + 3 < o.length;) { const ax = o[i] - o[i - 2], az = o[i + 1] - o[i - 1], bx = o[i + 2] - o[i], bz = o[i + 3] - o[i + 1]; if (ax * bx + az * bz < 0) { o.splice(i, 2); i = Math.max(2, i - 2); } else i += 2; } return o; };   // a point the map visits by going back on itself
// fewer points, never more than tol off the line
function simplify(p, tol = .03) { const n = p.length / 2, keep = new Uint8Array(n), st = [[0, n - 1]]; keep[0] = keep[n - 1] = 1; while (st.length) { const [a, b] = st.pop(); if (b - a < 2) continue; const dx = p[2 * b] - p[2 * a], dz = p[2 * b + 1] - p[2 * a + 1], l = Math.hypot(dx, dz) || 1; let m = tol, k = -1; for (let i = a + 1; i < b; i++) { const d = Math.abs((p[2 * i] - p[2 * a]) * dz - (p[2 * i + 1] - p[2 * a + 1]) * dx) / l; if (d > m) { m = d; k = i; } } if (k > 0) { keep[k] = 1; st.push([a, k], [k, b]); } } const o = []; for (let i = 0; i < n; i++) if (keep[i]) o.push(p[2 * i], p[2 * i + 1]); return o; }

export function tramTracks(world) {
  if (world._tram) return world._tram;
  const pool = world.streets.tram.map(unspike), len = p => { let l = 0; for (let i = 0; i + 3 < p.length; i += 2) l += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); return l; };
  for (let joined = true; joined;) { joined = false;      // end to start, small gaps healed
    for (const a of pool) { const n = a.length; let best = null; for (const b of pool) { if (a === b) continue; const g = Math.hypot(b[0] - a[n - 2], b[1] - a[n - 1]); if (g < 6 && (!best || g < best.g)) { const u = [a[n - 2] - a[n - 4], a[n - 1] - a[n - 3]], v = [b[2] - b[0], b[3] - b[1]], c = (u[0] * v[0] + u[1] * v[1]) / Math.hypot(...u) / Math.hypot(...v); if (c > .6) best = { g, b }; } }
      if (best) { a.push(...best.b.slice(best.g < .5 ? 2 : 0)); pool.splice(pool.indexOf(best.b), 1); joined = true; break; } } }
  const all = pool.map(p => ({ p: smooth(resample(p)), l: len(p) })), main = all.filter(o => o.l > 700).map(o => o.p), spare = all.filter(o => o.l <= 700).map(o => o.p);
  // where the map draws the two directions closer than two trams can pass, move both apart
  const cells = new Map(), key = (x, z) => Math.floor(x / 4) * 100003 + Math.floor(z / 4);
  main.forEach((p, k) => { for (let i = 0; i < p.length / 2; i++) { const c = key(p[2 * i], p[2 * i + 1]); let l = cells.get(c); if (!l) cells.set(c, l = []); l.push(k, i); } });
  const around = (x, z, self, f) => { for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const l = cells.get(key(x + a * 4, z + b * 4)); if (l) for (let q = 0; q < l.length; q += 2) if (l[q] !== self) f(l[q], l[q + 1]); } };
  const moved = main.map((p, k) => { const n = p.length / 2, need = new Float32Array(n), wide = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = p[2 * i], z = p[2 * i + 1], [dx, dz] = dirAt(p, i); let b = SPACING + .1, s = 0; around(x, z, k, (o, j) => { const q = main[o], ex = q[2 * j] - x, ez = q[2 * j + 1] - z, d = Math.hypot(ex, ez); if (d < b) { const [ux, uz] = dirAt(q, j); if (ux * dx + uz * dz < -.8) { b = d; s = Math.sign(ex * -dz + ez * dx); } } }); if (s) need[i] = -s * (SPACING + .1 - b) / 2; }
    for (let i = 0; i < n; i++) for (let q = -8; q <= 8; q++) { const v = need[i + q]; if (v && Math.abs(v) > Math.abs(wide[i])) wide[i] = v; }
    const o = p.slice(); for (let i = 0; i < n; i++) { let s = 0; for (let q = -8; q <= 8; q++) s += wide[clamp(i + q, 0, n - 1)]; s /= 17; const [dx, dz] = dirAt(p, i); o[2 * i] += -dz * s; o[2 * i + 1] += dx * s; } return o; });
  const edge = (x, z) => Math.min(x - world.x0, world.x1 - x, z - world.z0, world.z1 - z) < 8;
  const legs = moved.map((p, k) => ({ id: k, base: p, p, pair: null, turn: null, start: 0 }));
  // the other direction of the same line runs beside it, the other way
  for (const a of legs) { let best = 0; for (const b of legs) if (a !== b) { let n = 0; for (let i = 0; i < a.p.length / 2; i += 25) { const q = nearest(b.p, a.p[2 * i], a.p[2 * i + 1]), u = dirAt(a.p, i), v = dirAt(b.p, q.i); if (q.d < 14 && u[0] * v[0] + u[1] * v[1] < -.7) n++; } if (n > best && n > a.p.length / 100) { best = n; a.pair = b; } } }
  // line numbers, and a turn at the end of a line inside the map: over a crossover to the other track or into a siding, then back
  let line = 0; for (const a of legs) if (a.line === undefined) { a.line = line; if (a.pair) a.pair.line = line; line++; }
  for (const a of legs) { const b = a.pair, n = a.p.length; if (!b || edge(a.p[n - 2], a.p[n - 1])) continue;
    for (const raw of spare) { if (a.turn) break; for (const c of [raw, flip(raw)]) {
      const on = nearest(a.base, c[0], c[1]), u = dirAt(a.base, on.i), v = dirAt(c, 3); if (on.d > 1.6 || u[0] * v[0] + u[1] * v[1] < .8 || c.length > 200) continue; const ex = c[c.length - 2], ez = c[c.length - 1], direct = nearest(b.base, ex, ez);
      if (direct.d < 1.6) { a.p = smooth([...slice(a.base, 0, on.i), ...c, ...flip(slice(b.base, 0, direct.i))]); a.turn = b; break; }
      for (const r of spare) for (const s of [r, flip(r)]) { if (r === raw || a.turn) continue; const t = nearest(s, ex, ez), w = nearest(b.base, s[0], s[1]); if (t.d > 1.6 || w.d > 1.6 || s.length / 2 - t.i < 95) continue;
        const e = Math.min(s.length / 2, t.i + 98); a.p = smooth([...slice(a.base, 0, on.i), ...c, ...slice(s, t.i + 1, e)]); b.p = smooth([...flip(slice(s, 0, e)), ...slice(b.base, w.i + 1)]); a.turn = b; b.siding = true; }
      if (a.turn) break; } } }
  for (const a of legs) {      // go on straight past the edge of the world, so that a tram can arrive and leave out of sight
    const p = a.p, n = p.length, end = !a.turn, begin = !legs.some(o => o.turn === a), u = dirAt(p, 0, 6), v = dirAt(p, n / 2 - 1, 6), pre = [], post = [];
    if (begin) for (let k = EXT; k > 0; k--) pre.push(p[0] - u[0] * k, p[1] - u[1] * k); if (end) for (let k = 1; k <= EXT; k++) post.push(p[n - 2] + v[0] * k, p[n - 1] + v[1] * k);
    a.source = begin; a.start = pre.length / 2; a.stopAt = a.start + n / 2 - 1; a.q = Float32Array.from([...pre, ...p, ...post]); a.n = a.q.length / 2; }
  return world._tram = { legs, spare, rails: [...moved, ...spare].map(p => simplify(p)), fine: [...moved, ...spare] };
}

// ---------------------------------------------------------------- the model
// Every wall is a sheet: rows are heights of the body's outline, columns run along it. Parts: 0 paint, 1 tinted glass, 2 doorway, 3 lamp, 4 door leaf glass, 5 sign.
const ROWS = [[.22, 1.08], [.34, 1.16], [.95, 1.2], [1.02, 1.2], [1.65, 1.2], [2.3, 1.185], [2.62, 1.165], [2.72, 1.15], [2.95, 1.08], [3.1, .96], [3.2, .78], [3.24, 0]];
const FRONT = [3.95, 4.08, 4.2, 4.19, 3.95, 3.62, 3.44, 3.36, 3.14, 2.8, 2.2, 1.8];
const RED = 0xcb1a10, DARK = 0x17191c, BLACK = 0x08090a, ROOF = 0x7d8084, SILVER = 0x9fa5aa;
function sheetMaker() {
  const pos = [], nor = [], col = [], part = [], uv = [], door = [], c = new THREE.Color();
  const tri = (P, N, color, pt, T, d) => { c.set(color); for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...P[k]); nor.push(...N[k]); col.push(c.r, c.g, c.b); part.push(pt); uv.push(...T[k]); door.push(d[0], d[1]); } };
  const T0 = [[0, 0], [1, 0], [1, 1], [0, 1]], N0 = [0, 0];
  const self = {
    // four corners anticlockwise seen from outside
    quad(P, color, pt = 0, T = T0, N = null, d = N0) { if (!N) { const [a, b, , e] = P, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [e[0] - a[0], e[1] - a[1], e[2] - a[2]], m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...m) || 1; N = Array(4).fill(m.map(q => q / l)); } tri(P, N, color, pt, T, d); },
    box(color, x, y, z, w, h, l, pt = 0) { const a = x - w / 2, b = x + w / 2, e = y - h / 2, f = y + h / 2, g = z - l / 2, i = z + l / 2, q = (...P) => self.quad(P, color, pt); q([b, e, i], [b, e, g], [b, f, g], [b, f, i]); q([a, e, g], [a, e, i], [a, f, i], [a, f, g]); q([a, e, i], [b, e, i], [b, f, i], [a, f, i]); q([b, e, g], [a, e, g], [a, f, g], [b, f, g]); q([a, f, i], [b, f, i], [b, f, g], [a, f, g]); },
    bar(color, a, b, t) { const m = new THREE.Vector3(...a), n = new THREE.Vector3(...b), g = new THREE.CylinderGeometry(t, t, m.distanceTo(n), 5, 1, true).toNonIndexed(); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n.clone().sub(m).normalize())); m.add(n).multiplyScalar(.5); g.translate(m.x, m.y, m.z); c.set(color); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) { col.push(c.r, c.g, c.b); part.push(0); uv.push(0, 0); door.push(0, 0); } },
    // grid[row][col] for the left side (+x), drawn on both sides; style(row, col) -> [colour, part, uv] or null
    sheet(grid, style, d, out = 0) { const R = grid.length, C = grid[0].length, nrm = grid.map((g, r) => g.map((_, k) => { const a = grid[Math.min(R - 1, r + 1)][k], b = grid[Math.max(0, r - 1)][k], e = g[Math.min(C - 1, k + 1)], f = g[Math.max(0, k - 1)], u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], v = [e[0] - f[0], e[1] - f[1], e[2] - f[2]], m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...m) || 1; return m.map(q => q / l); }));
      for (const s of [1, -1]) for (let r = 0; r + 1 < R; r++) for (let k = 0; k + 1 < C; k++) { const st = style(r, k); if (!st) continue; const ids = s > 0 ? [[r, k + 1], [r, k], [r + 1, k], [r + 1, k + 1]] : [[r, k], [r, k + 1], [r + 1, k + 1], [r + 1, k]];
        const N = ids.map(([a, b]) => [nrm[a][b][0] * s, nrm[a][b][1], nrm[a][b][2]]), P = ids.map(([a, b], i) => [grid[a][b][0] * s + N[i][0] * out, grid[a][b][1] + N[i][1] * out, grid[a][b][2] + N[i][2] * out]); self.quad(P, st[0], st[1] || 0, st[2] ? st[2](s, P) : T0, N, d ? [d[0], d[1] * s] : N0); } },
    done() { const g = new THREE.BufferGeometry(), f = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); f('position', pos, 3); f('normal', nor, 3); f('color', col, 3); f('aPart', part, 1); f('uv', uv, 2); f('aDoor', door, 2); g.userData.shared = true; return g; } };
  return self;
}
const xAt = y => { for (let i = 0; i + 1 < ROWS.length; i++) if (y <= ROWS[i + 1][0]) { const [a, b] = ROWS[i], [c, d] = ROWS[i + 1]; return b + (d - b) * (y - a) / (c - a); } return 0; };
// cols: [z, type of the wall from here to the next, sign?]
function wall(m, cols, nose) {
  const zs = cols.map(c => c[0]), n = zs.length, NX = [1, .95, .8, .42, 0], NZ = [1.35, .75, .2, .03, 0];
  const grid = ROWS.map(([y, w], r) => [...zs.map(z => [w, y, z]), ...(nose ? NX.map((k, i) => [w * k, y, FRONT[r] - NZ[i]]) : [])]);
  const body = r => r === 0 ? DARK : r === 1 ? RED : r === 2 ? BLACK : r === 6 ? BLACK : r < 9 ? RED : ROOF, glass = r => r >= 3 && r <= 5;
  m.sheet(grid, (r, k) => {
    const t = k < n - 1 ? cols[k][1] : k === n - 1 ? (nose ? 'win' : null) : 'n' + (k - n); if (!t) return null;
    if (t[0] === 'n') { const i = +t[1]; if (r === 0) return [DARK]; if (i === 0) return glass(r) ? [BLACK, 1] : [body(r)]; if (i === 1) return [r === 6 || glass(r) ? RED : body(r)];
      if (r === 5) return [BLACK, 5, (s, P) => P.map(p => [.5 + p[0] / 1.95, (p[1] - 2.3) / .32])]; return glass(r) ? [BLACK, 1] : r === 1 ? [i === 3 ? SILVER : RED] : [body(r)]; }
    if (t === 'door') return r >= 1 && r <= 5 ? [BLACK, 2] : [r === 0 ? DARK : body(r)];
    return glass(r) ? [BLACK, t === 'win' ? 1 : 0] : [body(r)]; });
  for (let k = 0; k + 1 < n; k++) { const z0 = zs[k], z1 = zs[k + 1], t = cols[k][1];
    if (t === 'door') { const two = z1 - z0 > 1, mid = (z0 + z1) / 2, leaves = two ? [[z0, mid, -1], [mid, z1, 1]] : [[z0, z1, -1]];
      for (const [a, b, dir] of leaves) { const f = .07, zz = [a + .008, a + f, b - f, b - .008], yy = [.35, .52, 1.02, 1.65, 2.3, 2.52, 2.62]; m.sheet(yy.map(y => zz.map(z => [xAt(y), y, z])), (r, c) => c === 1 && r > 0 && r < 5 ? [BLACK, 4] : [DARK], [dir * (b - a), 1], .018); } }
    if (cols[k][2]) { const l = 1.15, z = (z0 + z1) / 2; m.sheet([2.36, 2.56].map(y => [z - l / 2, z + l / 2].map(q => [xAt(y), y, q])), () => [BLACK, 5, (s, P) => P.map(p => [.5 + (p[2] - z) / l * -s, (p[1] - 2.36) / .2])], null, .012); } }
}
function cap(m, z, dir) { for (let r = 0; r + 1 < ROWS.length; r++) { const [y, w] = ROWS[r], [y2, w2] = ROWS[r + 1], P = [[-w, y, z], [w, y, z], [w2, y2, z], [-w2, y2, z]]; m.quad(dir > 0 ? P : [P[1], P[0], P[3], P[2]], 0x222427); } }
const kit = (m, z, l, w = 1.5, h = .3) => { m.box(0x8b8e92, 0, 3.2 + h / 2, z, w, h, l); m.box(0x3a3c40, 0, 3.2 + h + .012, z, w * .7, .02, l * .75); };
const under = (m, z, l) => { m.box(BLACK, 0, .19, z, 1.9, .22, l); };
function models() {
  const cab = sheetMaker(); wall(cab, [[-BACK, 'pil'], [-2.95, 'win', 1], [-1.35, 'pil'], [-1.27, 'win'], [.62, 'pil'], [.78, 'door'], [1.6, 'pil'], [1.76, 'win']], true); cap(cab, -BACK, -1); kit(cab, -1.2, 2.4); under(cab, .1, 5.6);
  for (const s of [1, -1]) { cab.box(BLACK, s * 1.24, 2.45, 2.35, .16, .2, .1);        // camera "mirrors", lamps
    const a = [s * .98, .72, 4.02], b = [s * .56, .72, 4.215]; cab.quad(s > 0 ? [b, a, [a[0], .88, a[2]], [b[0], .88, b[2]]] : [a, b, [b[0], .88, b[2]], [a[0], .88, a[2]]], BLACK, 3); }
  cab.box(BLACK, 0, .42, 4.12, .3, .16, .3);
  const sus = sheetMaker(), H = SUS / 2; wall(sus, [[-H, 'pil'], [-H + .15, 'win'], [-2.35, 'pil'], [-2.27, 'door'], [-.97, 'pil'], [-.89, 'win', 1], [.89, 'pil'], [.97, 'door'], [2.27, 'pil'], [2.35, 'win'], [H - .15, 'pil'], [H]]); cap(sus, -H, -1); cap(sus, H, 1); kit(sus, -1.6, 2.2); kit(sus, 1.5, 2.6, 1.3, .36); under(sus, 0, 6);
  const mid = sheetMaker(), M = MID / 2; wall(mid, [[-M, 'pil'], [-M + .15, 'win'], [-.04, 'pil'], [.04, 'win'], [M - .15, 'pil'], [M]]); cap(mid, -M, -1); cap(mid, M, 1); under(mid, 0, 3.4);
  mid.box(ROOF, 0, 3.3, .2, 1.3, .14, 1.9);        // pantograph up to the wire
  for (const s of [1, -1]) { mid.bar(0x35383c, [s * .42, 3.36, .95], [s * .3, 4.55, -.75], .03); mid.bar(0x35383c, [s * .28, 4.55, -.75], [s * .5, WIRE - .07, .55], .02); } mid.bar(0x35383c, [-.42, 3.4, .95], [.42, 3.4, .95], .035); mid.bar(0x35383c, [-.3, 4.55, -.75], [.3, 4.55, -.75], .025); for (const z of [.45, .65]) { mid.bar(0x202225, [-.6, WIRE - .05, z], [.6, WIRE - .05, z], .02); for (const s of [1, -1]) mid.bar(0x202225, [s * .6, WIRE - .05, z], [s * .85, WIRE - .22, z], .018); }
  const fold = sheetMaker(); for (let k = 0; k < 7; k++) { const z = -.28 + k * .08, g = [z, z + .04, z + .08].map((q, i) => [q, i === 1 ? .035 : 0]); fold.sheet(ROWS.slice(0, 11).map(([y, w]) => g.map(([q, o]) => [w - .07 + o, y, q])), (r, c) => [c === 0 ? 0x1b1c1f : 0x66696c]); }
  fold.sheet([[[.72, 3.17, -.28], [.72, 3.17, .28]], [[0, 3.21, -.28], [0, 3.21, .28]]], () => [0x3a3c40]);
  const far = sheetMaker(); wall(far, [[-.5, 'win'], [.5]]); cap(far, -.5, -1); cap(far, .5, 1);
  return { cab: cab.done(), sus: sus.done(), mid: mid.done(), fold: fold.done(), far: far.done() };
}
// Two languages take turns on the amber sign, as on the real ones. The wording is invented.
const SIGNS = [['Plateau est', 'الهضبة الشرقية'], ['Faubourg sud', 'الضاحية الجنوبية'], ['Grand parc', 'الحديقة الكبرى'], ['Hauts jardins', 'الحدائق العليا'], ['Gare du port', 'محطة الميناء'], ['Centre-ville', 'وسط المدينة']];
function signTexture() {
  return canvasTexture(512, 12 * 80, (g, w) => { g.fillStyle = '#050505'; g.fillRect(0, 0, w, 960); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffa21f';
    SIGNS.forEach((s, i) => { g.direction = 'ltr'; g.font = '600 54px "Helvetica Neue", Arial, sans-serif'; g.fillText(s[0], w / 2, i * 80 + 41, 480); g.direction = 'rtl'; g.font = '600 54px "Geeza Pro", "Noto Naskh Arabic", Tahoma, sans-serif'; g.fillText(s[1], w / 2, (i + 6) * 80 + 38, 480); });
    g.fillStyle = 'rgba(0,0,0,.42)'; for (let x = 0; x < w; x += 4) g.fillRect(x, 0, 1, 960); for (let y = 0; y < 960; y += 4) g.fillRect(0, y, w, 1); });
}
// The windows. Behind the tint: a saloon (floor, seats, passengers, ceiling lights) found by following the eye's ray, so it has true depth.
// On top: the white houses across the street, found the same way and fixed to the ground, so they slide along the glass as the tram moves.
function tramMaterial(ctx, sign, rich) {
  const { x0, z0, x1, z1 } = ctx.world, m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .3, metalness: 0 }), u = m.userData.u = { uSign: { value: sign }, uFlip: { value: 0 }, uNight: { value: 0 }, uBox: { value: new THREE.Vector4(x0, z0, x1, z1) } };
  m.customProgramCacheKey = () => 'tram' + rich; m.defines = rich ? { RICH: 1 } : {};
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute float aPart; attribute vec2 aDoor; attribute vec4 aI; varying float vPart; varying vec2 vT; varying vec3 vL, vEye, vWorld, vWN, vLN; varying vec4 vI; varying vec2 vDir;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
float opn = aDoor.y * aI.y > 0. ? abs(aI.y) : 0.; transformed.z += aDoor.x * .96 * smoothstep(.12, 1., opn); transformed.x += aDoor.y * .075 * smoothstep(0., .15, opn);
vPart = aPart; vT = uv; vL = transformed; vI = aI; mat3 turn = mat3(instanceMatrix); vWorld = (instanceMatrix * vec4(transformed, 1.)).xyz; vWN = turn * normal; vLN = normal; vEye = (cameraPosition - instanceMatrix[3].xyz) * turn; vDir = normalize(instanceMatrix[2].xz);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uSign; uniform float uFlip, uNight; uniform vec4 uBox; varying float vPart; varying vec2 vT; varying vec3 vL, vEye, vWorld, vWN, vLN; varying vec4 vI; varying vec2 vDir;
float th(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 cloth(float k) { return (vec3(.16) + .15 * cos(6.283 * (k * vec3(1.7, 1.3, 1.1) + vec3(0., .3, .62)))) * (.5 + 1.1 * fract(k * 7.3)); }
vec3 saloon(vec3 P, vec3 d) {
  float tx = ((d.x > 0. ? 1.13 : -1.13) - P.x) / d.x, ty = ((d.y > 0. ? 2.5 : .36) - P.y) / d.y, t = min(tx, ty); vec3 h = P + d * t, c; float day = 1. - .93 * uNight;
  if (ty < tx) c = d.y < 0. ? vec3(.16, .17, .18) : mix(vec3(.55), vec3(3.2, 3.1, 2.8), smoothstep(.09, .06, abs(abs(h.x) - .45)));
  else c = h.y > 1.02 && h.y < 2.3 ? vec3(.8, .92, 1.) * day * (.25 + .75 * step(.1, fract(h.z / 1.6))) : vec3(.34, .35, .36);
  float dir = d.z > 0. ? 1. : -1., k = floor(P.z / .9 + .5 * dir + .5);
  for (int i = 0; i < 5; i++) { float z = k * .9 + .05, tz = (z - P.z) / d.z; if (tz > 0. && tz < t) { vec3 q = P + d * tz; float ax = abs(q.x), sd = sign(q.x), id = th(vec2(k + sd * 31., vI.w)), st = th(vec2(k * 3., vI.w + 5.));
      float sx = (st - .5) * .5, hy = 1.92 + .12 * fract(st * 13.), e = clamp(tz * .006, .004, .03);        // someone standing in the aisle
      if (st > .6) { float bx = q.x - sx, wd = .2 - .1 * smoothstep(hy - .34, hy - .15, q.y) - .03 * smoothstep(1.3, 1.05, q.y), hd = length(vec2(bx, (q.y - hy) * .82));
        if (hd < .098) { c = mix(vec3(.05, .035, .03), vec3(.46, .30, .21), smoothstep(hy + .035, hy + .01, q.y)) * (1.1 - 5. * abs(bx)); break; }
        if (q.y < hy - .12 && (q.y > .95 ? abs(bx) < wd : abs(abs(bx) - .08) < .065)) { c = cloth(fract(id * 9.)) * (q.y > .95 ? 1. : .4) * (1.15 - 3.2 * abs(bx)) * (.55 + .3 * q.y); break; } }
      if (ax > .48 && ax < 1.02 && q.y > .5 && q.y < 1.36 - .12 * smoothstep(.2, .28, abs(ax - .75))) { c = mix(vec3(.05, .13, .16), vec3(.38, .07, .07), smoothstep(1.18, 1.22, q.y)) * (.5 + .75 * smoothstep(.5, 1.3, q.y)); break; }
      if (id > .5) { float bx = ax - .76, hd = length(vec2(bx, (q.y - 1.56) * .82)); if (hd < .1) { c = mix(mix(vec3(.05, .035, .03), vec3(.42, .36, .3), step(.8, id)), vec3(.46, .30, .21), smoothstep(1.6, 1.56, q.y) * step(.0, dir)) * (1.1 - 5. * abs(bx)); break; }
        if (abs(bx) < .2 - .12 * smoothstep(1.38, 1.47, q.y) && q.y < 1.47) { c = cloth(fract(id * 7.)) * (1.1 - 3. * abs(bx)); break; } }
      if (abs(ax - .4) < .018) { c = vec3(.9, .62, .08); break; } }
    k += dir; }
  return c; }
vec3 street(vec3 R, vec3 w) {
  vec2 side = vec2(vDir.y, -vDir.x); float rx = dot(R.xz, side), t = 9.5 / max(abs(rx), .02), y = w.y + R.y * t, s = dot(w.xz, vDir) + dot(R.xz, vDir) * t + (rx > 0. ? 0. : 371.);
  float day = 1. - .95 * uNight, up = clamp(R.y * 1.25, 0., 1.), cl = smoothstep(.45, .8, sin(R.x * 7. + R.z * 4. + w.x * .01) * sin(R.y * 11. - R.z * 5.) * .5 + .5);
  vec3 sky = mix(mix(vec3(.80, .88, .94), vec3(.26, .50, .84), up), vec3(1.05), cl * .45) * day + vec3(.01, .014, .03) * uNight;
  if (R.y < 0. || y < .1) return vec3(.17, .165, .16) * (.35 + .65 * day);
  float lot = floor(s / 17.), a = th(vec2(lot, 3.)), top = 13. + 11. * a, e = fwidth(s) + fwidth(y) + .02, near = clamp(1.6 - e, 0., 1.);
  vec3 wallc = mix(vec3(.80, .75, .65), vec3(.95, .93, .88), th(vec2(lot, 8.))) * (rx * side.x + .6 > .4 ? .92 : .62) * day; float fl = (y - 4.2) / 3.3, by = (s - lot * 17.) / 2.83; vec2 c = vec2(fract(by), fract(fl));
  if (y < 4.2) { float shop = th(vec2(floor(by) + lot * 7., 2.)); vec3 aw = shop < .3 ? vec3(.10, .17, .34) : shop < .55 ? vec3(.36, .10, .08) : shop < .75 ? vec3(.13, .26, .18) : vec3(.62, .55, .42); vec3 in0 = vec3(.10, .09, .08) * day + vec3(1.1, .75, .36) * uNight * step(.35, shop); wallc = y > 2.7 && y < 3.4 ? aw * day * .8 : y <= 2.7 && abs(c.x - .5) < .42 ? in0 : wallc * .85; }
  else { float win = smoothstep(.29 + e * .2, .29 - e * .2, abs(c.x - .5)) * smoothstep(.36 + e * .2, .36 - e * .2, abs(c.y - .52)), lit = step(.6, th(vec2(floor(by) + lot * 9., floor(fl)))); wallc = mix(wallc, mix(vec3(.13, .16, .19) * day, vec3(1.2, .8, .4), lit * uNight), win * mix(.45, 1., near)); wallc *= 1. - .35 * step(c.y, .1) * near; }
  return mix(wallc, sky, max(smoothstep(top - e, top + e, y), smoothstep(60., 110., t))); }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
float rim = min(min(vWorld.x - uBox.x, uBox.z - vWorld.x), min(vWorld.z - uBox.y, uBox.w - vWorld.z)); if (rim < 14. * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) discard;
bool glassy = vPart > .5 && vPart < 1.5 || vPart > 3.5 && vPart < 4.5;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
if (glassy) roughnessFactor = .1; else if (vPart < .5) roughnessFactor = mix(.75, .28, smoothstep(.25, .6, vL.y));
if (vPart < .5) diffuseColor.rgb *= mix(.42, 1., smoothstep(.2, .75, vL.y)) * (1. - .7 * smoothstep(.988, .994, abs(fract(vL.z * .72 + .23) * 2. - 1.)) * step(vL.y, .93) * step(.36, vL.y)) * (1. - .5 * step(abs(vL.y - .66), .006));`)       // road dirt low down
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
if (glassy || vPart > 1.5) reflectedLight.indirectSpecular = vec3(0.); else reflectedLight.indirectSpecular *= vec3(.62, .5, .42);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ vec3 dl = normalize(vL - vEye), wd = normalize(vWorld - cameraPosition), wn = normalize(vWN);
if (glassy) { float pane = floor((vL.z + 9.) / 1.63); wn = normalize(wn + (vec3(th(vec2(pane, 1.)), th(vec2(pane, 2.)), th(vec2(pane, 4.))) - .5) * .022 + .0022 * sin(vL.yzx * vec3(5., 3.1, 4.)));      // no two panes sit quite alike
  float f = .15 + .72 * pow(1. - clamp(-dot(wd, wn), 0., 1.), 2.1); vec3 inn = vec3(.04, .05, .055) + vec3(.8, .7, .5) * .5 * uNight;
#ifdef RICH
  inn = saloon(vL, dl); inn *= inn * .035 + mix(vec3(.022, .040, .040), vec3(.34, .35, .32), uNight);
#endif
  totalEmissiveRadiance += mix(inn, street(reflect(wd, wn), vWorld) * vec3(1.0, 1.0, .95), f); }
else if (vPart > 1.5 && vPart < 2.5) {
#ifdef RICH
  totalEmissiveRadiance += saloon(vL, dl) * mix(.42, .6, uNight) * smoothstep(.1, .3, vI.y * sign(vL.x));
#endif
}
else if (vPart > 2.5 && vPart < 3.5) { vec2 q = vec2(fract(vT.x * 2.) - .5, (vT.y - .5) * .75); float o = 1. - smoothstep(.2, .34, length(q)); totalEmissiveRadiance += vI.x > .5 ? vec3(1., .96, .85) * (.12 + 3.2 * o) : vI.x < -.5 ? vec3(1., .03, .02) * (.05 + 1.4 * o) : vec3(.1) * o; }
else if (vPart > 4.5) totalEmissiveRadiance += texture2D(uSign, vec2(vT.x, 1. - (vI.z + uFlip * 6. + 1. - clamp(vT.y, .02, .98)) / 12.)).rgb * 1.6; }`); };
  return m;
}

// ---------------------------------------------------------------- stops
const ARABIC = { 'La Résistance': 'المقاومة', 'Marché Central': 'السوق المركزي', 'Avenue Hassan II': 'شارع الحسن الثاني', 'Place des Nations Unies': 'ساحة الأمم المتحدة', 'Mohamed Diouri': 'محمد الديوري', 'Place Mohammed V': 'ساحة محمد الخامس', 'Les Hôpitaux': 'المستشفيات', 'Casa Port': 'الدار البيضاء الميناء', 'Mohamed Smiha': 'محمد سميحة', 'Place de la Victoire': 'ساحة النصر', 'Zerktouni': 'الزرقطوني', 'La Gironde': 'لاجيروند', 'Parc de la Ligue Arabe': 'حديقة الجامعة العربية', 'Mers Sultan': 'مرس السلطان', 'Jabar Ibn Hayane': 'جابر بن حيان' };
const tidy = n => n === 'Marche Central' ? 'Marché Central' : n;
function stopAtlas(names) {      // left half: name boards. right half: perforated metal, map panel, ticket machine, one white patch
  return canvasTexture(1024, 1024, g => { g.fillStyle = '#fff'; g.fillRect(1000, 1000, 24, 24); g.textBaseline = 'middle';
    names.forEach((n, i) => { const y = i * 64; g.fillStyle = '#c84a22'; g.fillRect(0, y, 512, 64); g.fillStyle = '#fff'; const ar = ARABIC[n]; g.direction = 'ltr'; g.textAlign = 'left'; g.font = '600 27px "Helvetica Neue", Arial, sans-serif'; g.fillText(n, 16, y + 33, ar ? 262 : 480); if (ar) { g.direction = 'rtl'; g.textAlign = 'right'; g.font = '600 28px "Geeza Pro", "Noto Naskh Arabic", Tahoma, sans-serif'; g.fillText(ar, 498, y + 31, 206); } }); g.direction = 'ltr';
    g.fillStyle = '#6f675f'; g.fillRect(512, 0, 512, 256); const r = rng(8); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; for (let x = 0; x < 30; x++) for (let y = 0; y < 14; y++) if (r() < .72) { const s = 9 + r() * 4; g.fillRect(522 + x * 16.7, 12 + y * 16.8, s, s); } g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#23262a'; g.fillRect(512, 256, 256, 512); g.fillStyle = '#dfe8ea'; g.fillRect(528, 280, 224, 400); g.lineCap = 'round'; g.lineJoin = 'round'; [['#c23b2e', [540, 640, 590, 560, 640, 500, 660, 400, 740, 330]], ['#2f6fa8', [545, 420, 620, 470, 690, 520, 735, 610]], ['#4b9460', [690, 300, 680, 420, 640, 500, 660, 600, 650, 665]]].forEach(([c, p]) => { g.strokeStyle = c; g.lineWidth = 7; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); g.fillStyle = '#fff'; for (let i = 0; i < p.length; i += 2) { g.beginPath(); g.arc(p[i], p[i + 1], 5, 0, 7); g.fill(); } }); g.fillStyle = '#e8e8e8'; g.font = '600 26px "Helvetica Neue", Arial'; g.textAlign = 'center'; g.fillText('Plan du réseau', 640, 716); g.font = '600 26px "Geeza Pro", Tahoma, sans-serif'; g.fillText('خريطة الشبكة', 640, 746);
    g.fillStyle = '#4c5257'; g.fillRect(780, 256, 150, 300); g.fillStyle = '#8fd0e6'; g.fillRect(796, 290, 118, 80); g.fillStyle = '#17323d'; g.font = '600 24px "Helvetica Neue", Arial'; g.fillText('Billets', 855, 318); g.font = '600 24px "Geeza Pro", Tahoma, sans-serif'; g.fillText('تذاكر', 855, 348); g.fillStyle = '#22262a'; g.fillRect(800, 390, 60, 50); g.fillRect(875, 390, 36, 14); g.fillStyle = '#e0a020'; g.fillRect(875, 420, 36, 20); g.fillStyle = '#111'; g.fillRect(800, 470, 110, 44); });
}
const WHITE = [1006 / 1024, 1 - 1018 / 1024, 1018 / 1024, 1 - 1006 / 1024], HOLES = [512 / 1024, 1 - 256 / 1024, 1, 1], PLAN = [512 / 1024, 1 - 768 / 1024, 768 / 1024, 1 - 256 / 1024], SELL = [780 / 1024, 1 - 556 / 1024, 930 / 1024, 1 - 256 / 1024];

export async function create(ctx) {
  const { world, scene, rider, events, solids, quality } = ctx, low = quality.level === 'low', net = tramTracks(world), { legs } = net, R = rng(+ctx.query?.get('tramseed') || 77);
  let slice = performance.now(); const breathe = async () => { if (performance.now() - slice > 5) { await myTurn(); slice = performance.now(); } };       // let a picture through while building
  const grid = l => { const g = l.grid = new Map(); for (let i = 0; i < l.n; i++) { const k = Math.floor(l.q[2 * i] / 4) * 100003 + Math.floor(l.q[2 * i + 1] / 4); let c = g.get(k); if (!c) g.set(k, c = []); c.push(i); } return g; };
  const nearestFast = (l, x, z, lim) => { const g = l.grid || grid(l), n = Math.ceil(lim / 4); let b = lim, r = -1; for (let a = -n; a <= n; a++) for (let c = -n; c <= n; c++) { const e = g.get((Math.floor(x / 4) + a) * 100003 + Math.floor(z / 4) + c); if (e) for (const i of e) { const d = Math.hypot(l.q[2 * i] - x, l.q[2 * i + 1] - z); if (d < b) { b = d; r = i; } } } return r; };
  // ---- stops on the tracks, zones where only one line may be, speed limits
  const found = world.streets.stops.map(([x, z, n]) => { let b = null; for (const l of legs) { const q = nearest(l.base, x, z); if (!b || q.d < b.d) b = { ...q, l }; } return { x, z, name: tidy(n), leg: b?.l, d: b ? b.d : 99 }; }).filter(s => s.d < 4 && Math.min(s.x - world.x0, world.x1 - s.x, s.z - world.z0, world.z1 - s.z) > 45);
  const mate = s => found.some(o => o.leg === s.leg.pair && o.name === s.name && Math.hypot(o.x - s.x, o.z - s.z) < 60);
  const stops = found.filter(s => mate(s) || !found.some(o => o !== s && o.leg === s.leg && Math.hypot(o.x - s.x, o.z - s.z) < 100));
  const units = l => legs.some(o => o.line === l.line && o.turn && !o.turn.siding) ? 1 : 2;      // the port terminus is short: single units there
  for (const l of legs) { l.units = units(l); l.L = l.units * UNIT + (l.units - 1) * COUPLE; l.list = []; l.zones = []; l.stops = []; l.next = R() * HEADWAY; l.dest = (l.line * 2 + (l.source ? 0 : 1)) % 6; }
  for (const s of stops) { const q = nearest(s.leg.q, s.x, s.z); s.s = q.i; s.leg.stops.push(s); }
  for (const l of legs) { l.stops.sort((a, b) => a.s - b.s); const T = l.turn; if (!T) continue; const port = T.stops[0];
    l.stops = l.stops.filter(s => nearest(l.q, s.x, s.z).d < 2.4);      // not the stop on the track we have just left
    l.turnAt = !T.siding && port ? Math.max(2, port.s - T.L / 2) : 3; l.turnStop = !T.siding && port ? port : null; }
  const zones = []; for (const a of legs) for (const b of legs) if (a.id < b.id) { await breathe(); const lim = a.line === b.line ? 2.55 : 3.2, hits = []; for (let i = 0; i < a.n; i++) { const q = nearestFast(b, a.q[2 * i], a.q[2 * i + 1], lim); if (q >= 0) hits.push([i, q]); }
    let run = []; const flush = () => { if (!run.length) return; const A = run.map(h => h[0]), B = run.map(h => h[1]), i = A[A.length >> 1]; if (a.line !== b.line || a.turn || b.turn) zones.push({ x: a.q[2 * i], z: a.q[2 * i + 1], turn: a.line === b.line, at: [[a, Math.min(...A), Math.max(...A)], [b, Math.min(...B), Math.max(...B)]] }); run = []; };
    for (const h of hits) { if (run.length && h[0] - run[run.length - 1][0] > 60) flush(); run.push(h); } flush(); }
  const places = []; for (const z of zones) { let p = places.find(p => !p.turn && !z.turn && Math.hypot(p.x - z.x, p.z - z.z) < 60); if (!p) places.push(p = { x: z.x, z: z.z, turn: z.turn, in: new Map(), holders: new Set(), wait: new Map() }); for (const [l, a, b] of z.at) { const o = p.in.get(l); p.in.set(l, o ? [Math.min(o[0], a), Math.max(o[1], b)] : [a, b]); } }
  for (const p of places) for (const [l, [a, b]] of p.in) l.zones.push({ p, a: p.turn && !l.turn ? -99 : a - 4, b: p.turn && l.turn ? 1e9 : b + 4 });
  for (const l of legs) { const v = l.vmax = new Float32Array(l.n).fill(CRUISE); for (let i = 0; i < l.n; i++) { const [a, b] = dirAt(l.q, i - 5, 3), [c, d] = dirAt(l.q, i + 5, 3), t = Math.abs(Math.atan2(a * d - b * c, a * c + b * d)) / 10; v[i] = Math.min(CRUISE, Math.max(3.2, Math.sqrt(.85 / Math.max(t, 1e-4)))); } for (const z of l.zones) if (!z.p.turn) for (let i = Math.max(0, z.a | 0); i < Math.min(l.n, z.b + l.L); i++) v[i] = Math.min(v[i], 7);
    const w = v.slice(); for (let i = 0; i < l.n; i++) for (let k = 1; k <= 7 && i - k >= 0; k++) v[i] = Math.min(v[i], w[i - k]); for (let i = l.n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * .8)); }

  // ---- trams
  ctx.trams = []; ctx.tramStops = [];
  const LEN = [NOSE + BACK, SUS, MID, SUS, NOSE + BACK], live = []; let ids = 0, ax = 0, az = 0, bx = 0, bz = 0, clock = 0;
  const at = (l, s) => { const k = clamp(s, 0, l.n - 1.001), i = k | 0, f = k - i, q = l.q; ax = q[2 * i] + (q[2 * i + 2] - q[2 * i]) * f; az = q[2 * i + 1] + (q[2 * i + 3] - q[2 * i + 1]) * f; };
  // Bogied sections (cab, middle, cab) stand on the rails; the two between hang from their neighbours' joints.
  const bogie = (t, k, s) => { at(t.leg, s + .9); bx = ax; bz = az; at(t.leg, s - .9); const o = t.sec; o[k] = (ax + bx) / 2; o[k + 1] = (az + bz) / 2; o[k + 2] = Math.atan2(bx - ax, bz - az); };
  const hang = (t, k, a, da, b, db) => { const o = t.sec, x1 = o[a] + Math.sin(o[a + 2]) * da, z1 = o[a + 1] + Math.cos(o[a + 2]) * da, x2 = o[b] + Math.sin(o[b + 2]) * db, z2 = o[b + 1] + Math.cos(o[b + 2]) * db; o[k] = (x1 + x2) / 2; o[k + 1] = (z1 + z2) / 2; o[k + 2] = Math.atan2(x1 - x2, z1 - z2); };
  const JC = BACK + GAP / 2, JM = (MID + GAP) / 2;
  const pose = t => { for (let u = 0; u < t.units; u++) { const s = t.s - u * (UNIT + COUPLE), k = u * 15; bogie(t, k, s - NOSE); bogie(t, k + 6, s - UNIT / 2); bogie(t, k + 12, s - UNIT + NOSE); hang(t, k + 3, k, -JC, k + 6, JM); hang(t, k + 9, k + 6, -JM, k + 12, JC); const i = t.info[u]; i.x = t.sec[k + 6]; i.z = t.sec[k + 7]; i.h = t.sec[k + 8]; i.v = t.v; }
    for (let i = 0; i < t.boxes.length; i++) { const b = t.boxes[i], k = i * 3, c = i % 5, d = c === 0 ? (NOSE - BACK) / 2 : c === 4 ? -(NOSE - BACK) / 2 : 0; b.h = t.sec[k + 2]; b.x = t.sec[k] + Math.sin(b.h) * d; b.z = t.sec[k + 1] + Math.cos(b.h) * d; } };
  // A bump against the side always pushes sideways: pushing along the tram would carry the rider off with it. Only the two ends push lengthways.
  const bump = (b, end) => (x, z, r) => { const s = Math.sin(b.h), c = Math.cos(b.h), dx = x - b.x, dz = z - b.z, lx = dx * c - dz * s, lz = dx * s + dz * c, px = HALF + r - Math.abs(lx), pz = b.l / 2 + r - Math.abs(lz); if (px <= 0 || pz <= 0) return null; if (end * lz > 0 && pz < px) return { nx: s * end, nz: c * end, depth: pz }; const k = lx < 0 ? -1 : 1; return { nx: c * k, nz: -s * k, depth: px }; };
  const add = (l, s) => { const n = l.units * 5, t = { id: ids++, leg: l, s, v: 0, a: 0, wait: 0, side: 0, doors: 0, seed: R() * 50, held: new Set(), bell: 0, rings: 0, near: false, turning: false, parked: false, posed: false, halted: false, done: null, turnStop: null, units: l.units, L: l.L, sec: new Float32Array(n * 3), boxes: [], info: [], off: null };
    for (let i = 0; i < n; i++) { const b = { x: 0, z: 0, h: 0, w: W, l: LEN[i % 5] + (i % 5 ? .36 : .2), tram: t }; b.hit = bump(b, i === 0 ? 1 : i === n - 1 ? -1 : 0); t.boxes.push(b); } for (let u = 0; u < l.units; u++) t.info.push({ x: 0, z: 0, h: 0, v: 0, length: UNIT, id: t.id }); l.list.push(t); live.push(t); pose(t); ctx.trams.push(...t.info); return t; };
  const drop = t => { t.leg.list.splice(t.leg.list.indexOf(t), 1); live.splice(live.indexOf(t), 1); for (const p of t.held) p.holders.delete(t); for (const p of places) p.wait.delete(t); for (const i of t.info) ctx.trams.splice(ctx.trams.indexOf(i), 1); t.off?.forEach(f => f()); t.off = null; };
  // A crossing of two lines belongs to one line at a time, first come first served. Nobody claims it before the way out behind it is free for the
  // whole tram, nor while a stop or the rider still holds them on this side; crossings lie further apart than a tram is long, so nobody holds one
  // while waiting for another. Whoever holds a crossing can therefore always leave it: no ring of waiting trams can form.
  const claim = (t, p) => { if (!p.wait.has(t)) p.wait.set(t, clock); const since = p.wait.get(t), clash = o => p.turn || o.leg.line !== t.leg.line; for (const o of p.holders) if (clash(o)) return false; for (const [o, w] of p.wait) if (o !== t && clash(o) && (w < since || w === since && o.id < t.id)) return false; p.wait.delete(t); p.holders.add(t); t.held.add(p); return true; };
  // How fast may it go with the rider in front? Also rings.
  const watch = (t, dt) => { const l = t.leg, r = rider, i0 = Math.floor(t.s); t.bell -= dt; at(l, t.s); if (Math.hypot(r.x - ax, r.z - az) > 75) return 99; const far = Math.min(70, 16 + t.v * t.v / 2.4 + t.v * 2);
    for (let j = 0; j < far && i0 + j + 1 < l.n; j++) { const q = 2 * (i0 + j), dx = l.q[q + 2] - l.q[q], dz = l.q[q + 3] - l.q[q + 1], ex = r.x - l.q[q], ez = r.z - l.q[q + 1], lon = ex * dx + ez * dz, lat = Math.abs(ex * -dz + ez * dx); if (lat > 1.95 || lon < 0 || lon >= 1.05) continue;
      const gap = j + lon - (t.s - i0) - 1; if (gap < -.8) continue; const along = r.v * (Math.sin(r.h) * dx + Math.cos(r.h) * dz); if (t.bell <= 0 && (t.v > .4 || gap < 6)) { events.emit('tram:bell', { x: ax, z: az }); t.bell = ++t.rings > 3 ? 7 : 2.2; }
      const g = Math.max(0, gap - 1.6), b = 1.6; return along >= 0 ? (g > 0 ? along * Math.min(1, g / 2) + Math.sqrt(2 * b * g) : 0) : along + Math.sqrt(along * along + 2 * b * g); }
    if (t.bell < -4) t.rings = 0; return 99; };
  // never squeeze a rider who is between the tram and a wall
  const squeezed = t => { for (const b of t.boxes) { const dx = rider.x - b.x, dz = rider.z - b.z; if (dx * dx + dz * dz > 30) continue; const s = Math.sin(b.h), c = Math.cos(b.h), px = Math.abs(dx * c - dz * s) - HALF, pz = Math.abs(dx * s + dz * c) - b.l / 2; if (px < .72 && pz < .5 && world.pushOut(rider.x, rider.z, .72)) return true; } return false; };
  function step(t, lead, dt, real) { const l = t.leg;
    if (t.wait > 0) { t.wait -= dt; const open = t.side && t.wait > 2.2 ? 1 : 0; t.doors = clamp(t.doors + clamp(open - t.doors, -dt * .75, dt * .75), 0, 1); t.v = 0; if (t.wait > 0) return;
      t.doors = 0; if (t.turning) { const T = l.turn; l.list.splice(l.list.indexOf(t), 1); t.leg = T; t.s = l.stopAt - t.s + t.L; T.list.push(t); t.turning = false; t.done = t.turnStop; pose(t); }
      if (real && t.near) events.emit('tram:bell', { x: t.boxes[0].x, z: t.boxes[0].z }); return; }
    let D = 1e9, goal = null; for (const s of l.stops) { const e = s.s + t.L / 2 - t.s; if (e > -.3 && s !== t.done) { D = e; goal = s; break; } }
    if (l.turn) { const e = l.stopAt - l.turnAt - t.s; if (e < D) { D = e; goal = l; } }
    if (lead) { const e = lead.s - lead.L - 5 - t.s; if (e < D) { D = Math.max(0, e); goal = null; } }
    for (const z of l.zones) { if (t.held.has(z.p)) { if (t.s - t.L > z.b) { t.held.delete(z.p); z.p.holders.delete(t); } continue; } const e = z.a - t.s; if (e < -1 || e > t.v * t.v / 2 / BRAKE + 14) continue; if (e > D || t.halted) { z.p.wait.delete(t); continue; } const room = !lead || lead.s - lead.L > z.b + t.L + 6; if (!(room && claim(t, z.p)) && e < D) { D = Math.max(0, e); goal = null; } }
    let v = Math.min(l.vmax[clamp(t.s | 0, 0, l.n - 1)], Math.sqrt(2 * BRAKE * Math.max(0, D)), .9 * Math.max(0, D) + .03); t.a = v > t.v ? Math.min(1.05, t.a + dt * .6) : Math.max(.15, t.a - dt); v = Math.min(v, t.v + t.a * dt);
    if (real) { const may = t.near && squeezed(t) ? 0 : watch(t, dt); t.halted = may < .05; if (t.halted) { v = 0; t.a = 0; } else v = Math.min(v, may); }      // judge by what is allowed, not by the speed: a tram pulling away starts from nothing
    t.v = v; t.s += Math.min(v * dt, Math.max(0, D));
    if (goal && D < .08) { t.v = 0; t.a = 0; if (goal === l) { t.turning = true; t.turnStop = l.turnStop; t.side = l.turnStop ? -l.turnStop.side : 0; t.wait = l.turnStop ? 14 : 8; } else { t.done = goal; t.side = goal.side || 0; t.wait = STOP_TIME; } }
    if (!l.turn && t.s - t.L > l.stopAt + 3) drop(t); }
  const simulate = (dt, real) => { clock += dt; for (const l of legs) if (l.source) { l.next -= dt; const last = l.list[l.list.length - 1]; if (l.next <= 0 && (!last || last.s - last.L > l.start + 4)) { l.next = HEADWAY + (R() - .5) * 8; add(l, l.start - 3); } }
    for (const l of legs) for (let i = 0; i < l.list.length; i++) { const t = l.list[i]; step(t, i ? l.list[i - 1] : null, dt, real); if (l.list[i] !== t) i--; } };

  // ---- platforms: on whichever side has room, cut where a street crosses
  const railGap = (x, z) => { let b = 1e9; for (const l of legs) { const i = nearestFast(l, x, z, 6); if (i >= 0) b = Math.min(b, Math.hypot(l.q[2 * i] - x, l.q[2 * i + 1] - z)); } return b; };
  const crossed = (x, z, r) => { const t = world.tileAt(x, z); if (!t) return false; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const c of world.tileMap.get((t.i + a) * 1000 + t.j + b)?.crossings || []) { const dx = x - c[0], dz = z - c[1], s = Math.sin(c[2]), k = Math.cos(c[2]); if (Math.abs(dx * s + dz * k) < 2.2 + r && Math.abs(dx * k - dz * s) < c[3] / 2 + r) return true; } return false; };
  const drives = world.streets.edges.filter(e => e[2] <= 5), roads = new Map();
  for (const e of drives) { const p = e[8]; for (let k = 0; k + 3 < p.length; k += 2) { const seg = [p[k], p[k + 1], p[k + 2] - p[k], p[k + 3] - p[k + 1], e[3]], m = e[3] / 2 + 1.5; if (Math.hypot(seg[2], seg[3]) < .3) continue;
    for (let i = Math.floor((Math.min(p[k], p[k + 2]) - m) / 16); i <= Math.floor((Math.max(p[k], p[k + 2]) + m) / 16); i++) for (let j = Math.floor((Math.min(p[k + 1], p[k + 3]) - m) / 16); j <= Math.floor((Math.max(p[k + 1], p[k + 3]) + m) / 16); j++) { const q = i * 100003 + j; let l = roads.get(q); if (!l) roads.set(q, l = []); l.push(seg); } } }
  // may something `half` wide stand here? Every street keeps a clear way past it (2.4 m or more) and nothing near its middle
  const laneOk = (x, z, half) => { for (const [ax0, az0, dx, dz, w] of roads.get(Math.floor(x / 16) * 100003 + Math.floor(z / 16)) || []) { const L = Math.hypot(dx, dz), u = ((x - ax0) * dx + (z - az0) * dz) / L; if (u < -.6 || u > L + .6) continue; const a = Math.abs((x - ax0) * dz - (z - az0) * dx) / L; if (a < w / 2 && a - half < Math.max(1, w * .16) || a - half < w / 2 && w / 2 + a - half < 2.5) return false; } return true; };
  // no room beside the rails: a plain shelter on the nearest pavement instead
  const kerbStop = s => { const l = s.leg; for (const t of [0, 6, -6, 12, -12, 18, -18, 24, -24, 30, -30]) for (const side of [1, -1]) { const i0 = clamp(s.s + t, 8, l.n - 9); at(l, i0); const [ex, ez] = dirAt(l.q, i0, 3); if (railGap(ax - ez * 3.2 * side, az + ex * 3.2 * side) < 2.6) continue;
      for (let o = 2; o < 11; o += .25) { let ok = true; for (const di of [-3, 0, 3]) for (const oo of [0, .65, 1.3]) { if (!ok) break; const i = i0 + di, [dx, dz] = dirAt(l.q, i, 3), x = l.q[2 * i] - dz * (o + oo) * side, z = l.q[2 * i + 1] + dx * (o + oo) * side; ok = /sidewalk|plaza|path/.test(world.surfaceAt(x, z)) && !world.inside(x, z) && !crossed(x, z, .6) && laneOk(x, z, .1) && !solids.near(x, z).some(q => q.hit(x, z, .45)); }
        if (ok) return { side, w: 1.3, a: i0 - 3, b: i0 + 3, off: o, free: 3, kerb: true }; } } return null; };
  for (const s of stops) { await breathe(); const l = s.leg, lp = l.L + 1, a = Math.max(l.start + 2, Math.round(s.s - lp / 2)), b = Math.min(l.n - 2, Math.round(s.s + lp / 2)); let best = null;
    const cuts = drives.filter(e => { const p = e[8]; for (let i = 0; i < p.length; i += 2) if (Math.hypot(p[i] - s.x, p[i + 1] - s.z) < 90) return true; return false; });
    for (const side of [1, -1]) for (const w of [2.4, 1.9, 1.4, 1.15]) { const ok = []; let on = 0; for (let i = a; i <= b; i++) { const [dx, dz] = dirAt(l.q, i, 3), px = -dz * side, pz = dx * side, X = o => l.q[2 * i] + px * o, Z = o => l.q[2 * i + 1] + pz * o; let good = true, free = 0;
        for (const o of [1.45, 1.35 + w / 2, 1.3 + w]) { const f = world.surfaceAt(X(o), Z(o)); if (f !== 'road') free++; if (f === 'sea' || world.inside(X(o + .3), Z(o + .3)) || crossed(X(o), Z(o), .4)) good = false; }
        if (railGap(X(1.32 + w), Z(1.32 + w)) < 1.32 + (w > 2 ? .1 : 0) || railGap(X(1.32 + w / 2), Z(1.32 + w / 2)) < 1.32) good = false;
        if (good && !laneOk(X(1.32 + w / 2), Z(1.32 + w / 2), w / 2)) good = false;
        for (const e of cuts) { const p = e[8]; for (let k = 0; k + 3 < p.length && good; k += 2) { const ex = p[k + 2] - p[k], ez = p[k + 3] - p[k + 1], L = Math.hypot(ex, ez); if (L < .5 || Math.abs(ex * dx + ez * dz) / L > .8) continue; const u = clamp(((X(1.3 + w / 2) - p[k]) * ex + (Z(1.3 + w / 2) - p[k + 1]) * ez) / L / L, 0, 1); if (Math.hypot(X(1.3 + w / 2) - p[k] - ex * u, Z(1.3 + w / 2) - p[k + 1] - ez * u) < e[3] / 2 + 1) good = false; } }
        ok.push(good); if (good) on += free / 3; }
      let run = [0, 0]; for (let i = 0, f = 0; i <= ok.length; i++) if (!ok[i]) { if (i - f > run[1] - run[0]) run = [f, i]; f = i + 1; } const n = run[1] - run[0], score = on + n * .5 + (w - 1.4) * on * .2 - (n < 14 ? 100 : 0) - (ok.length * Math.max(0, w - 1.4)) * (1 - on / Math.max(1, n)) * 3; if (!best || score > best.score) best = { score, side, w, a: a + run[0], b: a + run[1] - 1, free: on / Math.max(1, n) }; }
    if (best.b - best.a < 13) best = kerbStop(s) || best; s.side = best.side; if (best.b - best.a < 13 && !best.kerb) { s.plat = null; continue; } best.off ??= 1.32; s.plat = best; const m = (best.a + best.b) / 2, [dx, dz] = dirAt(l.q, Math.round(m), 3), o = (best.off + best.w / 2) * best.side; at(l, m);
    ctx.tramStops.push({ x: ax - dz * o, z: az + dx * o, h: Math.atan2(dx, dz), w: best.w, l: best.b - best.a, y: best.kerb ? .13 : .28, name: s.name, side: best.side });
    for (let i = best.a; i < best.b; i += 6) { const e = Math.min(best.b, i + 6), [ux, uz] = dirAt(l.q, Math.round((i + e) / 2), 3); at(l, (i + e) / 2); solids.add({ x: ax - uz * o, z: az + ux * o, w: best.w, l: e - i, h: Math.atan2(ux, uz) }); } }
  const names = [...new Set(stops.map(s => s.name))].slice(0, 16), atlas = stopAtlas(names), stopMat = new THREE.MeshStandardMaterial({ map: atlas, vertexColors: true, roughness: .8, alphaTest: .5, side: THREE.DoubleSide });
  // concrete slabs with joints, stains and a little grit on everything that lies flat; slight wear on the rest
  stopMat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt, vUpN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vUpN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vAt, vUpN; float sh(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } float sn(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(sh(i), sh(i + vec2(1, 0)), f.x), mix(sh(i + vec2(0, 1)), sh(i + 1.), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ vec2 g = vAt.xz; float w = sn(g * .9) * .5 + sn(g * 3.7) * .3 + sn(g * 17.) * .2; if (vUpN.y > .9 && vAt.y < .4) { vec2 j = abs(fract(g / .8) - .5); float e = fwidth(g.x) + fwidth(g.y); diffuseColor.rgb *= (.66 + .5 * w) * (.93 + .12 * sh(floor(g / .8))) * (1. - .45 * smoothstep(.49 - e * .4, .495, max(j.x, j.y)) / (1. + e * 60.)); } else diffuseColor.rgb *= .84 + .3 * w; }`); };
  const BOX = new THREE.BoxGeometry(1, 1, 1), FLAT = new THREE.PlaneGeometry(1, 1);
  function stopMesh(s) { const { a, b, side, w, off: from, kerb } = s.plat, l = s.leg, list = [], len = b - a, uvs = (g, r) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, r[0] + (r[2] - r[0]) * u.getX(i), r[1] + (r[3] - r[1]) * u.getY(i)); return g; };
    const put = (g, t, off) => { const i = a + t, [dx, dz] = dirAt(l.q, Math.round(i), 3); at(l, i); const o = (from + off) * side; g.rotateY(Math.atan2(dx, dz)).translate(ax - dz * o, 0, az + dx * o); list.push(g); return g; };
    const box = (c, t, off, y, L, h, d) => put(uvs(piece(BOX, c, 0, y + h / 2, 0, 0, 0, 0, d, h, L), WHITE), t, off);
    const pane = (r, t, off, y, L, h, turn = 1, c = 0xffffff) => put(uvs(piece(FLAT, c, 0, y + h / 2, 0, 0, turn * Math.PI / 2, 0, L, h, 1), r), t, off);
    const TOP = kerb ? .13 : .28, LOW = .1, strip = (c, o0, y0, o1, y1) => { const v = [], P = (i, o, y) => { const [dx, dz] = dirAt(l.q, i, 3), k = (1.32 + o) * side, t = i - a, r = Math.min(1, (Math.min(t, len - t) + .02) / 2.5), base = o < .02 ? 0 : LOW; return [l.q[2 * i] - dz * k, y > .1 ? base + (y - base) * r : y, l.q[2 * i + 1] + dx * k]; };
      for (let i = a; i < b; i += 2) { const j = Math.min(b, i + 2), A = P(i, o0, y0), B = P(j, o0, y0), C = P(j, o1, y1), D = P(i, o1, y1); side > 0 ? v.push(...A, ...B, ...C, ...A, ...C, ...D) : v.push(...A, ...C, ...B, ...A, ...D, ...C); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); const N = g.attributes.normal; if (y0 === y1) for (let i = 0; i < N.count; i++) N.setXYZ(i, 0, 1, 0); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2)); uvs(g, WHITE); const col = new THREE.Color(c), k = new Float32Array(v.length); for (let i = 0; i < k.length; i += 3) col.toArray(k, i); g.setAttribute('color', new THREE.BufferAttribute(k, 3)); list.push(g); };
    if (!kerb) { strip(0xbdb8ac, 0, 0, 0, TOP); strip(0xdedacf, 0, TOP, .3, TOP); strip(0xc7962a, .3, TOP, .62, TOP); strip(0xc2baab, .62, TOP, w, TOP); strip(0x8f887d, w, TOP, w, 0); }
    const post = 0x5f4f44, n = names.indexOf(s.name), NAME = [0, 1 - (n * 64 + 63) / 1024, .5, 1 - (n * 64 + 1) / 1024], back = w - .12, deep = Math.min(1.5, w - .25), spots = len > 46 ? [len * .27, len * .73] : [len * .5], bay = 2.2, bays = len > 26 ? 3 : 2, taken = [], inn = side > 0 ? 1 : -1;
    for (const c of spots) { const L = bay * bays, t0 = c - L / 2; taken.push([t0 - .3, t0 + L + .3]); for (let k = 0; k <= bays; k++) { box(post, t0 + k * bay, back, TOP, .12, 2.42, .14); box(post, t0 + k * bay, back - deep / 2, 2.6, .08, .1, deep); }
      for (let k = 0; k < bays; k++) { pane(HOLES, t0 + (k + .5) * bay, back, .62, bay - .14, 1.5); box(0xb8431d, t0 + (k + .5) * bay, back, 2.18, bay - .12, .34, .05); }
      for (const q of bays === 3 ? [c] : [c - bay / 2, c + bay / 2]) { pane(NAME, q, back - .03, 2.22, 2.04, .255, inn); pane(NAME, q, back + .03, 2.22, 2.04, .255, -inn); }
      box(0x4d433c, c, back - deep / 2 + .12, 2.7, L + .7, .1, deep + .35); box(0xb8431d, c, back - deep - .07, 2.68, L + .7, .14, .04); box(0x8b7a66, c, back - .38, .7, L * .5, .06, .4); for (const q of [-.2, .2]) box(post, c + q * L, back - .38, TOP, .08, .44, .3); }
    const solo = (t, half) => { for (let q = 0; q < 12; q++) { if (taken.every(([p, r]) => t + half < p || t - half > r) && t > 3 && t < len - 3) { taken.push([t - half, t + half]); return t; } t += 1.3; } return null; };
    const plan = solo(len * .27 + 5, .8); if (plan !== null) { box(0x3a3d40, plan, back, TOP, 1.2, 2.3, .16); pane(PLAN, plan, back - .085, .38, 1.1, 2.1, inn); pane(PLAN, plan, back + .085, .38, 1.1, 2.1, -inn); }
    const sell = solo(len * .5, .5); if (sell !== null) { box(0x5b6166, sell, back - .12, TOP, .8, 1.75, .45); pane(SELL, sell, back - .35, .36, .76, 1.6, inn); }
    for (const t of [3.4, len - 3.4]) if (taken.every(([p, r]) => t + 1.1 < p || t - 1.1 > r)) { taken.push([t - 1.06, t + 1.06]); for (const q of [-1.02, 1.02]) box(post, t + q, back, TOP, .07, 2.55, .07); box(0xb8431d, t, back, 2.5, 1.98, .29, .05); pane(NAME, t, back - .03, 2.52, 1.96, .245, inn); pane(NAME, t, back + .03, 2.52, 1.96, .245, -inn); }
    if (!kerb) for (let t = 2.6; t < len - 2.6; t += 1.6) { if (taken.some(([p, r]) => t + 1.6 > p && t < r)) continue; const m = t + .8; for (const y of [.55, .85, 1.28]) box(0x5a5c5e, m, back + .04, y, 1.6, .045, .045); box(0x4b4d4f, t, back + .04, TOP, .07, 1.08, .07); for (let q = .4; q < 1.6; q += .4) box(0x5a5c5e, t + q, back + .04, .55, .025, .72, .025); }
    for (const g of list) for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    const mesh = new THREE.Mesh(merge(list), stopMat); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; scene.add(mesh); return mesh; }

  // ---- masts and wire
  const masts = new Map(), done = [], blocked = (x, z) => crossed(x, z, .8) || world.inside(x, z) || ctx.tramStops.some(p => { const dx = x - p.x, dz = z - p.z, s = Math.sin(p.h), c = Math.cos(p.h); return Math.abs(dx * c - dz * s) < p.w / 2 + .3 && Math.abs(dx * s + dz * c) < p.l / 2 + .5; });
  const plant = (x, z, h, v) => { if (x < world.x0 + 2 || z < world.z0 + 2 || x > world.x1 - 2 || z > world.z1 - 2 || done.some(d => Math.abs(d[0] - x) < 20 && Math.hypot(d[0] - x, d[1] - z) < (d[3] === v ? 20 : 12))) return false; const t = world.tileAt(x, z); if (!t) return false; const m = [x, z, h, v]; done.push(m); let l = masts.get(t); if (!l) masts.set(t, l = []); l.push(m); return true; };
  for (const l of legs) for (let s = l.start + 12; s < l.stopAt; s += 34) { await breathe(); for (const ds of [0, 4, -4, 8, -8, 12]) { const i = clamp(Math.round(s + ds), 1, l.n - 2), x = l.q[2 * i], z = l.q[2 * i + 1], [dx, dz] = dirAt(l.q, i), h = Math.atan2(dx, dz); let put = false; const P = l.pair, j = P ? nearestFast(P, x, z, 5.6) : -1;
      if (j >= 0) { const mx = (x + P.q[2 * j]) / 2, mz = (z + P.q[2 * j + 1]) / 2; if (railGap(mx, mz) > 1.52 && world.surfaceAt(mx, mz) !== 'road' && !blocked(mx, mz)) put = laneOk(mx, mz, .2) && plant(mx, mz, h, 0); if (put) break; if (done.some(d => Math.hypot(d[0] - mx, d[1] - mz) < 20)) break; }
      for (const side of [1, -1]) for (const o of [1.9, 2.4, 3]) { if (put) break; const mx = x - dz * o * side, mz = z + dx * o * side; if (railGap(mx, mz) > 1.75 && world.surfaceAt(mx, mz) !== 'road' && !world.inside(mx - dz * .4 * side, mz + dx * .4 * side) && !blocked(mx, mz) && laneOk(mx, mz, .2)) put = plant(mx, mz, side > 0 ? h : h + Math.PI, j >= 0 ? 1 : 2); }
      if (put) break; } }
  const pole = arms => { const g = [piece(new THREE.CylinderGeometry(.125, .16, 5.6, 8, 1, true), 0x6a4535, 0, 2.8, 0), piece(new THREE.CylinderGeometry(.085, .125, 2.9, 8, 1), 0xb9bab6, 0, 7.05, 0), piece(new THREE.CylinderGeometry(.24, .26, .1, 8), 0x55504b, 0, .05, 0)]; for (const [a, b] of arms) g.push(piece(new THREE.CylinderGeometry(.035, .035, Math.abs(b - a), 5, 1, true), 0x4a4d50, (a + b) / 2, 6.75, 0, 0, 0, Math.PI / 2)); return g; };
  // local +x is to the left of the heading: side masts stand on the right and reach left over the track
  const hangers = xs => xs.map(x => piece(new THREE.CylinderGeometry(.02, .02, .86, 4, 1, true), 0x33363a, x, 6.33, 0)), stay = b => piece(new THREE.CylinderGeometry(.018, .018, Math.hypot(b, 1.2), 4, 1, true), 0x4a4d50, b / 2, 7.35, 0, 0, 0, Math.atan2(b, 1.2));
  const mastMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75 }), mk = l => { const g = merge(l); g.userData.shared = true; return g; };
  const mast = scatter(ctx, { name: 'masts', items: t => masts.get(t), place: (m, o) => { o.h = m[2]; o.variant = m[3]; }, solid: .2, variants: [mk([...pole([[-2.1, 2.1]]), ...hangers([-1.62, 1.62]), stay(1.9), stay(-1.9)]), mk([...pole([[0, 5.6]]), ...hangers([1.95, 5.1]), stay(3.6)]), mk([...pole([[0, 2.7]]), ...hangers([2.1]), stay(2.4)])].map(geometry => ({ lods: [{ to: 700, parts: [{ geometry, material: mastMat, cast: !low }] }] })) });
  { const v = [], seg = p => { const n = p.length / 2; for (let i = 0; i + 1 < n; i += 4) { const j = Math.min(n - 1, i + 4), y = k => 6.32 + .4 * Math.abs(Math.cos(k / 34 * Math.PI)); v.push(p[2 * i], WIRE, p[2 * i + 1], p[2 * j], WIRE, p[2 * j + 1], p[2 * i], y(i), p[2 * i + 1], p[2 * j], y(j), p[2 * j + 1]); if (i % 12 === 0) v.push(p[2 * i], WIRE, p[2 * i + 1], p[2 * i], y(i), p[2 * i + 1]); } }; for (const p of net.fine) seg(p);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); const m = new THREE.LineBasicMaterial({ color: 0x24262a, transparent: true, depthWrite: false });
    m.onBeforeCompile = s => { s.vertexShader = 'varying float vFar;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvFar = -mvPosition.z;'); s.fragmentShader = 'varying float vFar;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= mix(.75, 0., smoothstep(30., 260., vFar)); if (diffuseColor.a < .01) discard;'); };
    const w = new THREE.LineSegments(g, m); w.name = 'tram wire'; w.matrixAutoUpdate = false; scene.add(w); }

  // ---- drawing
  const geo = models(), sign = signTexture(), rich = tramMaterial(ctx, sign, !low), plain = tramMaterial(ctx, sign, false), group = new THREE.Group(); group.name = 'tram'; scene.add(group);
  const inst = (g, mat, max, cast) => { const data = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), m = new THREE.InstancedMesh(g, mat, max); data.setUsage(THREE.DynamicDrawUsage); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aI', data); m.data = data; m.count = 0; m.frustumCulled = false; m.castShadow = cast && !low; m.receiveShadow = true; group.add(m); return m; };
  // a soft dark patch under each section: the contact shadow that ties it to the street
  const soft = canvasTexture(64, 64, (g, w) => { const d = g.createImageData(w, w); for (let i = 0; i < w * w; i++) { const x = Math.abs((i % w + .5) / w * 2 - 1), f = clamp((1 - x) / .34, 0, 1); d.data[i * 4 + 3] = 150 * f * f * (3 - 2 * f); } g.putImageData(d, 0, 0); });
  const shade = inst(new THREE.PlaneGeometry(3.5, 1).rotateX(-Math.PI / 2).translate(0, .022, 0), new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 160, false); shade.renderOrder = 1;
  const cab = inst(geo.cab, rich, 48, true), sus = inst(geo.sus, rich, 48, true), mid = inst(geo.mid, rich, 24, true), fold = inst(geo.fold, rich, 96, false), far = inst(geo.far, plain, 400, false), sets = [shade, cab, sus, mid, fold, far];
  const write = (m, x, z, h, sz, a, b, c, d) => { const n = m.count; if ((n + 1) * 16 > m.instanceMatrix.array.length) return; const e = m.instanceMatrix.array, o = n * 16, s = Math.sin(h), k = Math.cos(h); e[o] = k; e[o + 1] = 0; e[o + 2] = -s; e[o + 3] = 0; e[o + 4] = 0; e[o + 5] = 1; e[o + 6] = 0; e[o + 7] = 0; e[o + 8] = s * sz; e[o + 9] = 0; e[o + 10] = k * sz; e[o + 11] = 0; e[o + 12] = x; e[o + 13] = 0; e[o + 14] = z; e[o + 15] = 1; const q = m.data.array, p = n * 4; q[p] = a; q[p + 1] = b; q[p + 2] = c; q[p + 3] = d; m.count = n + 1; };
  function draw() { for (const m of sets) m.count = 0; const c = ctx.camera.position, reach = quality.reach;
    for (const t of live) for (let u = 0; u < t.units; u++) { const i = t.info[u], d = Math.hypot(i.x - c.x, i.z - c.z); if (d > 1000 * reach) continue; const k = u * 15, o = t.sec, dr = -t.side * t.doors, ds = t.leg.dest;
      if (d > 140 * reach) { for (let q = 0; q < 5; q++) { const b = t.boxes[u * 5 + q]; write(far, b.x, b.z, b.h, LEN[q] + .15, 0, 0, ds, 0); } continue; }
      for (let q = 0; q < 5; q++) { const b = t.boxes[u * 5 + q]; if (b.x > world.x0 + 6 && b.x < world.x1 - 6 && b.z > world.z0 + 6 && b.z < world.z1 - 6) write(shade, b.x, b.z, b.h, LEN[q] + .3, 0, 0, 0, 0); }
      write(cab, o[k], o[k + 1], o[k + 2], 1, u === 0 ? 1 : 0, dr, ds, t.seed); write(cab, o[k + 12], o[k + 13], o[k + 14] + Math.PI, 1, u === t.units - 1 ? -1 : 0, -dr, ds, t.seed + 3 + u); write(mid, o[k + 6], o[k + 7], o[k + 8], 1, 0, dr, ds, t.seed + 7 + u);
      for (let q = 3; q < 10; q += 6) write(sus, o[k + q], o[k + q + 1], o[k + q + 2], 1, 0, dr, ds, t.seed + q + u);
      for (let q = 0; q < 4; q++) { const a = k + q * 3, b = a + 3, e = q === 0 ? -JC : q === 2 ? -JM : -(SUS + GAP) / 2, dh = Math.atan2(Math.sin(o[b + 2] - o[a + 2]), Math.cos(o[b + 2] - o[a + 2])); write(fold, o[a] + Math.sin(o[a + 2]) * e, o[a + 1] + Math.cos(o[a + 2]) * e, o[a + 2] + dh / 2, 1, 0, 0, 0, 0); } }
    for (const m of sets) { m.visible = m.count > 0; if (!m.count) continue; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, m.count * 16); m.instanceMatrix.needsUpdate = true; m.data.clearUpdateRanges(); m.data.addUpdateRange(0, m.count * 4); m.data.needsUpdate = true; } }

  // a spare unit waits in the siding of the port terminus
  { const T = legs.find(l => l.turnStop), p = T && net.spare.find(p => p.length > 200 && p.length < 280 && Math.min(nearest(T.turn.q, p[0], p[1]).d, nearest(T.turn.q, p[p.length - 2], p[p.length - 1]).d) < 14); if (p) { const l = { id: 99, line: 99, q: Float32Array.from(p), n: p.length / 2, units: 1, L: UNIT, list: [], dest: 5, start: 0 }; add(l, 52).parked = true; } }
  for (let t = 0; t < 900; t += .25) simulate(.25, false);      // the line is already busy when you arrive
  let tick = 0, slowTick = 0; const said = { x: 0, z: 0, v: 0 }, U1 = rich.userData.u, U2 = plain.userData.u;
  function update(dt) {
    if (dt > 0) { const n = Math.max(1, Math.ceil(dt / .05)); for (let i = 0; i < n; i++) simulate(dt / n, true); }
    let best = 1e9; for (const t of live) { let d = 1e9; for (const i of t.info) d = Math.min(d, Math.hypot(i.x - rider.x, i.z - rider.z)); if (d < 1100 || !t.posed) { pose(t); t.posed = true; } else { at(t.leg, t.s - UNIT / 2); t.info[0].x = ax; t.info[0].z = az; if (t.units > 1) { at(t.leg, t.s - UNIT * 1.5 - COUPLE); t.info[1].x = ax; t.info[1].z = az; } for (const i of t.info) i.v = t.v; }
      t.near = d < 220; if (t.near && !t.off) t.off = t.boxes.map(b => solids.addMoving(b)); else if (!t.near && t.off) { t.off.forEach(f => f()); t.off = null; }
      if (d < best + 40 && !t.parked) for (const b of t.boxes) { const e = Math.hypot(b.x - rider.x, b.z - rider.z); if (e < best) { best = e; said.x = b.x; said.z = b.z; said.v = t.v; } } }
    if ((tick += dt) > .25) { tick = 0; if (best < 1e9) events.emit('tram', said); }
    U1.uNight.value = U2.uNight.value = ctx.night || 0;
    if ((slowTick -= dt) <= 0) { slowTick = .4; U1.uFlip.value = U2.uFlip.value = Math.floor(ctx.time / 3.5) % 2; let made = 0;
      for (const s of stops) if (s.plat) { const d = Math.hypot(s.x - rider.x, s.z - rider.z); if (d < 480 * quality.reach && !s.mesh && !made++) s.mesh = stopMesh(s); if (s.mesh) { s.mesh.visible = d < 480 * quality.reach; s.mesh.castShadow = !low && d < 110; } } }
    mast.update(); draw(); }
  return { update, legs, live, stops, places, simulate, masts: done };
}
