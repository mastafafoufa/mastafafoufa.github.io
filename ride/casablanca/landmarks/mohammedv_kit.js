// Small building kit for the square and the church: every wall, arch, cornice and column goes into one geometry drawn with one atlas material.
// Wall points are given left to right as seen from outside; y is height above the pavement.
import * as THREE from 'three';
import { pack } from '../../engine/level.js';

const arc = (cx, cy, r, a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const t = a + (b - a) * i / n; return [Math.max(0, cx + r * Math.cos(t)), cy + r * Math.sin(t)]; });
const PROFILE = {        // right half of an opening above the springing line, from the jamb to the crown
  rect: hw => [[hw, 0], [0, 0]],
  round: (hw, n) => arc(0, 0, hw, 0, Math.PI / 2, n),
  horseshoe: (hw, n) => { const R = hw * 1.13, y = Math.sqrt(R * R - hw * hw); return arc(0, y, R, -Math.asin(y / R), Math.PI / 2, n + 2); },
  pointed: (hw, n) => { const R = hw * 1.7; return arc(hw - R, 0, R, 0, Math.acos((R - hw) / R), n); },
  cave: (hw, n) => Array.from({ length: n + 1 }, (_, i) => { const x = hw * Math.cos(i / n * Math.PI / 2); return [x, hw * .8 * Math.pow(Math.max(0, 1 - (x / hw) ** 2.6), .62)]; }),
};
const GLOSS = new Set(['glass', 'green', 'zelBlue', 'zelStar', 'zelGreen', 'roof', 'poste', 'court']);        // no plaster grain on these, and they shine (their 'met' is 0)
const cache = new Map(), rgb = c => { let v = cache.get(c); if (!v) { const k = new THREE.Color(c); cache.set(c, v = [k.r, k.g, k.b]); } return v; }, ONE = [1, 1, 1, 1], UP = [0, 1, 0];

export class Kit {
  constructor(atlas, far = false) { this.uv = atlas.uv; this.far = far; this.P = []; this.N = []; this.U = []; this.C = []; this.M = []; this.frame(0, 0, 0); }
  frame(x, z, h) { this.ox = x; this.oz = z; this.s = Math.sin(h); this.c = Math.cos(h); return this; }
  vert(p, n, u, v, c, k, mu, mv) { const { s, c: q } = this; this.P.push(this.ox + p[0] * q + p[2] * s, p[1], this.oz - p[0] * s + p[2] * q); this.N.push(n[0] * q + n[2] * s, n[1], -n[0] * s + n[2] * q); this.U.push(u, v); this.C.push(c[0] * k, c[1] * k, c[2] * k); this.M.push(mu, mv); }
  // a bottom left, b bottom right, c top right, d top left. o: cell, color, normals [a,b,c,d], sh [a,b,c,d] shade 0..1 (painted contact shadow), run: metres along a curved wall
  quad(a, b, c, d, o = {}) {
    const x1 = c[0] - a[0], y1 = c[1] - a[1], z1 = c[2] - a[2], x2 = d[0] - b[0], y2 = d[1] - b[1], z2 = d[2] - b[2]; let nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const n = [nx, ny, nz], N = o.normals || [n, n, n, n], [u0, v0, u1, v1] = this.uv[o.cell || 'white'], q = o.at, X = i => u0 + (u1 - u0) * q[i][0], Y = i => v0 + (v1 - v0) * q[i][1], k = rgb(o.color ?? 0xffffff), S = o.sh || ONE, flat = Math.abs(ny) > .7;
    let tx = nz, tz = -nx; const t = Math.hypot(tx, tz) || 1; if (flat) { tx = 1; tz = 0; } else { tx /= t; tz /= t; }        // grain runs along the wall and up it, in metres
    if (GLOSS.has(o.cell)) { tx = tz = 0; }
    const m = o.run && !GLOSS.has(o.cell) ? [o.run[0], o.run[1], o.run[1], o.run[0]] : [a, b, c, d].map(p => p[0] * tx + p[2] * tz), w = GLOSS.has(o.cell) ? [0, 0, 0, 0] : flat ? [a[2], b[2], c[2], d[2]] : [a[1], b[1], c[1], d[1]];
    const A = () => this.vert(a, N[0], q ? X(0) : u0, q ? Y(0) : v0, k, S[0], m[0], w[0]), C = () => this.vert(c, N[2], q ? X(2) : u1, q ? Y(2) : v1, k, S[2], m[2], w[2]);
    A(); this.vert(b, N[1], q ? X(1) : u1, q ? Y(1) : v0, k, S[1], m[1], w[1]); C(); if (c === d) return; A(); C(); this.vert(d, N[3], q ? X(3) : u0, q ? Y(3) : v1, k, S[3], m[3], w[3]);
  }
  // any flat convex patch covered with a repeating cell at true scale: cut along the pattern's own grid. to3d maps (u, v) in metres to a point
  tile(to3d, poly, size, o) {
    const cut = (P, k, v, s) => { const R = []; P.forEach((a, i) => { const b = P[(i + 1) % P.length], da = (a[k] - v) * s, db = (b[k] - v) * s; if (da >= 0) R.push(a); if (da * db < 0) { const t = da / (da - db); R.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }); return R; };
    const U = poly.map(p => p[0]), V = poly.map(p => p[1]);
    for (let i = Math.floor(Math.min(...U) / size + 1e-6); i * size < Math.max(...U) - 1e-4; i++) { const S = cut(cut(poly, 0, i * size, 1), 0, (i + 1) * size, -1); if (S.length < 3) continue;
      for (let j = Math.floor(Math.min(...V) / size + 1e-6); j * size < Math.max(...V) - 1e-4; j++) { const R = cut(cut(S, 1, j * size, 1), 1, (j + 1) * size, -1); for (let k = 1; k + 1 < R.length; k++) { const t = [R[0], R[k], R[k + 1]], c = to3d(...t[2]), at = t.map(p => [p[0] / size - i, p[1] / size - j]); this.quad(to3d(...t[0]), to3d(...t[1]), c, c, { ...o, at }); } } }
  }
  // flat wall, its cell repeated nx by ny (or about every `size` metres)
  wall(p, q, y0, y1, o = {}) {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = this.far && !o.keep ? 1 : o.nx || (o.size ? Math.max(1, Math.round(L / o.size)) : 1), ny = this.far && !o.keep ? 1 : o.ny || (o.size ? Math.max(1, Math.round((y1 - y0) / (o.sizeY || o.size))) : 1);
    const at = (i, y) => [p[0] + (q[0] - p[0]) * i / nx, y, p[1] + (q[1] - p[1]) * i / nx];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = y0 + (y1 - y0) * j / ny, b = y0 + (y1 - y0) * (j + 1) / ny; this.quad(at(i, a), at(i + 1, a), at(i + 1, b), at(i, b), o); }
  }
  // wall with n openings cut through it. w width, sill, spring (heights), kind, depth, back cell (null = open), reveal colour, lip: moulding round the opening, thin: arches stand on columns, not piers, ledge: stone sill, bars: iron grille
  arches(p, q, y0, y1, o) {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]), dx = (q[0] - p[0]) / L, dz = (q[1] - p[1]) / L, n = o.n || 1, m = o.margin || 0, bay = (L - 2 * m) / n, hw = Math.min(o.w / 2, bay / 2 - .02), sill = Math.max(y0, o.sill ?? y0), spring = o.spring, face = { color: o.color, cell: o.cell };
    if (this.far && n > 6 && o.w < 1.3) { this.wall(p, q, y0, sill, face); this.wall(p, q, sill, spring, { color: 0x8f8f8b }); return this.wall(p, q, spring, y1, face); }        // from afar a row of little windows is a grey band
    const at = (u, y, d = 0) => [p[0] + dx * u + dz * d, y, p[1] + dz * u - dx * d], half = PROFILE[this.far ? 'rect' : o.kind || 'round'](hw, o.seg || 6), rise = this.far && o.kind !== 'rect' ? hw * .8 : 0;
    const pts = half.map(([x, y]) => [x, y + spring + rise]); let k = 0; for (let i = 1; i < pts.length; i++) if (pts[i][0] > pts[k][0]) k = i;
    const xm = pts[k][0], ym = pts[k][1], top = pts[pts.length - 1][1], b = bay / 2, D = this.far ? 0 : o.depth ?? .4;
    const put = (a, b, c, d) => o.cell && !this.far ? this.tile(at, [a, b, c, d], o.size || 3.2, face) : this.quad(at(...a), at(...b), at(...c), at(...d), face);
    if (m) { put([0, y0], [m, y0], [m, y1], [0, y1]); put([L - m, y0], [L, y0], [L, y1], [L - m, y1]); }
    if (sill > y0) put([m, y0], [L - m, y0], [L - m, sill], [m, sill]);
    for (let i = 0; i < n; i++) { const c = m + bay * (i + .5), A = (x, y, d) => at(c + x, y, d);
      for (const s of [1, -1]) { const M = p => [c + s * p[0], p[1]], Q = (a, b, c, d) => s > 0 ? put(M(a), M(b), M(c), M(d)) : put(M(b), M(a), M(d), M(c));
        if (o.thin && D) { const u = A(s * hw, spring), v = A(s * b, spring), w = A(s * b, spring, D), z = A(s * hw, spring, D), e = { color: o.color, sh: [.7, .7, .7, .7] }; s > 0 ? this.quad(z, w, v, u, e) : this.quad(w, z, u, v, e); } else if (b > hw + .01) Q([hw, sill], [b, sill], [b, pts[0][1]], [hw, pts[0][1]]);
        for (let j = 0; j < k; j++) Q(pts[j], [b, pts[j][1]], [b, pts[j + 1][1]], pts[j + 1]);
        if (b > xm + .01) Q([xm, ym], [b, ym], [b, y1], [xm, y1]);
        for (let j = k; j < pts.length - 1; j++) if (y1 > pts[j][1] + .01 || y1 > pts[j + 1][1] + .01) Q(pts[j + 1], pts[j], [pts[j][0], y1], [pts[j + 1][0], y1]); }
      if (o.back !== null || this.far) this.quad(A(-xm, sill, D), A(xm, sill, D), A(xm, top, D), A(-xm, top, D), { cell: o.back || 'glass', color: o.backColor, sh: D ? [.95, .95, .62, .62] : undefined });
      if (!D) continue;
      const line = o.thin ? pts : [[hw, sill], ...pts], r = { color: o.reveal ?? o.color, cell: o.revealCell, sh: [.6, 1, 1, .6] }, r2 = { ...r, sh: [1, .6, .6, 1] };
      let run = 0; const strip = (f, d0, d1, a, b) => { for (let j = 0; j < line.length - 1; j++) { const [x, y] = line[j], [x2, y2] = line[j + 1], len = Math.hypot(x - x2, y - y2); if (len < 1e-4) continue; if (o.revealCell) { const Z = o.revealSize || 1.2; for (const e of [1, -1]) this.tile((u, v) => { const t = (v - run) / len; return A(e * (x + (x2 - x) * t), y + (y2 - y) * t, e > 0 ? D - u : u); }, [[0, run], [D, run], [D, run + len], [0, run + len]], Z, { color: r.color, cell: r.cell }); run += len; continue; } const g = f(x, y), h = f(x2, y2); this.quad(A(g[0], g[1], d0), A(x, y, d1), A(x2, y2, d1), A(h[0], h[1], d0), a); this.quad(A(-x, y, d1), A(-g[0], g[1], d0), A(-h[0], h[1], d0), A(-x2, y2, d1), b); } };
      strip((x, y) => [x, y], D, 0, r, r2); this.quad(A(-hw, sill), A(hw, sill), A(hw, sill, D), A(-hw, sill, D), { color: r.color, sh: [1, 1, .7, .7] });
      if (o.lip) { const W = o.lip, e = { color: o.lipColor ?? o.reveal ?? o.color }, cy = Math.max(spring, ym);      // raised band that follows the opening
        const out = o.kind === 'rect' ? [[hw + W, sill], [hw + W, spring + W], [0, spring + W]] : line.map(([x, y]) => { const d = Math.hypot(x, y - cy) || 1; return y <= cy ? [x + W, y] : [x + W * x / d, y + W * (y - cy) / d]; });
        for (let j = 0; j < line.length - 1; j++) for (const s of [1, -1]) { const g = (k, z) => A(k[0] * s, k[1], z), q4 = (a, b, c, d) => s > 0 ? this.quad(a, b, c, d, e) : this.quad(b, a, d, c, e); q4(g(line[j], -.07), g(out[j], -.07), g(out[j + 1], -.07), g(line[j + 1], -.07)); q4(g(out[j], -.07), g(out[j], 0), g(out[j + 1], 0), g(out[j + 1], -.07)); q4(g(line[j], 0), g(line[j], -.07), g(line[j + 1], -.07), g(line[j + 1], 0)); } }
      if (o.ledge) { const w = hw + .18, l = o.ledge, e = { color: o.lipColor ?? o.reveal ?? o.color }; this.quad(A(-w, sill - .16, -l), A(w, sill - .16, -l), A(w, sill, -l), A(-w, sill, -l), e); this.quad(A(-w, sill, -l), A(w, sill, -l), A(w, sill, .02), A(-w, sill, .02), e); this.quad(A(-w, sill - .16, 0), A(w, sill - .16, 0), A(w, sill - .16, -l), A(-w, sill - .16, -l), { ...e, sh: [.6, .6, .8, .8] }); for (const s of [-w, w]) this.quad(A(s, sill - .16, s < 0 ? 0 : -l), A(s, sill - .16, s < 0 ? -l : 0), A(s, sill, s < 0 ? -l : 0), A(s, sill, s < 0 ? 0 : -l), e); }
      if (o.bars) { const e = { color: 0x23282b }, k2 = Math.round(hw * 2 / .24); for (let j = 1; j < k2; j++) { const x = -hw + 2 * hw * j / k2; this.quad(A(x - .018, sill, .08), A(x + .018, sill, .08), A(x + .018, spring + .02, .08), A(x - .018, spring + .02, .08), e); } for (const y of [sill + .25, (sill + spring) / 2, spring - .1]) this.quad(A(-hw, y, .075), A(hw, y, .075), A(hw, y + .05, .075), A(-hw, y + .05, .075), e); }
      if (o.columns) for (const x of i === n - 1 ? [-b, b] : [-b]) { const g = at(Math.min(L - m - .3, Math.max(m + .3, c + x)), 0, D / 2); this.column(g[0], g[2], sill, spring, o.columns, { color: o.columnColor }); }
    }
  }
  // pierced screen of real openings, nx by ny cells: 'diamond', 'cross' (square with a bar cross) or 'tri'
  screen(p, q, y0, y1, nx, ny, o = {}) {
    if (this.far) return this.wall(p, q, y0, y1, { cell: 'screenB' });
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]), dx = (q[0] - p[0]) / L, dz = (q[1] - p[1]) / L, D = o.depth ?? .22, w = L / nx, h = (y1 - y0) / ny, at = (u, y, d = 0) => [p[0] + dx * u + dz * d, y, p[1] + dz * u - dx * d], f = { color: o.color };
    this.quad(at(0, y0, D), at(L, y0, D), at(L, y1, D), at(0, y1, D), { cell: 'void' });
    const hole = (u, y, w, h, H, near) => { const c = [[u, y], [u + w, y], [u + w, y + h], [u, y + h]], P = H.map(([a, b]) => [u + a * w, y + b * h]), k = P.length, tri = (a, b, d) => { const D = at(...d); this.quad(at(...a), at(...b), D, D, f); };
      for (let i = 0; i < k; i++) { const j = (i + 1) % k; tri(P[i], c[near[i]], P[j]); for (let a = near[i]; a !== near[j]; a = (a + 1) % 4) tri(c[a], c[(a + 1) % 4], P[j]);
        this.quad(at(...P[i]), at(...P[j]), at(...P[j], D), at(...P[i], D), { color: o.color, sh: [1, 1, .5, .5] }); } };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const u = i * w, y = y0 + j * h;
      if (o.kind === 'tri') hole(u, y, w, h, [[.14, .1], [.86, .1], [.5, .86]], [0, 1, 3]); else if (o.kind !== 'cross') hole(u, y, w, h, [[.5, .1], [.9, .5], [.5, .9], [.1, .5]], [1, 2, 3, 0]);
      else for (const a of [0, 1]) for (const b of [0, 1]) { const x0 = a ? .1 : .24, x1 = a ? .76 : .9, z0 = b ? .1 : .24, z1 = b ? .76 : .9; hole(u + a * w / 2, y + b * h / 2, w / 2, h / 2, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], [0, 1, 2, 3]); } }
  }
  // w along x, d along z in the frame, turned by ry
  box(x, y, z, w, h, d, o = {}) {
    const s = Math.sin(o.ry || 0), c = Math.cos(o.ry || 0), P = (a, b) => [x + a * c + b * s, z - a * s + b * c], r = [P(-w / 2, d / 2), P(w / 2, d / 2), P(w / 2, -d / 2), P(-w / 2, -d / 2)];
    for (let i = 0; i < 4; i++) this.wall(r[i], r[(i + 1) % 4], y, y + h, o); const f = (i, k) => [r[i][0], k, r[i][1]], t = { color: o.top ?? o.color };
    this.quad(f(0, y + h), f(1, y + h), f(2, y + h), f(3, y + h), t); if (o.under) this.quad(f(3, y), f(2, y), f(1, y), f(0, y), { ...t, sh: [.6, .6, .6, .6] });
  }
  column(x, z, y0, y1, r, o = {}) { if (this.far) return; this.tube(x, z, r, r * .9, y0 + .3, y1 - r * 1.7, 10, { ...o, open: 1 }); this.box(x, y0, z, r * 2.7, .18, r * 2.7, o); this.tube(x, z, r * 1.25, r * 1.02, y0 + .18, y0 + .32, 10, { ...o, open: 1 }); this.tube(x, z, r * 1.12, r * 1.12, y1 - r * 1.8, y1 - r * 1.62, 10, { ...o, open: 1 }); this.tube(x, z, r * .92, r * 1.5, y1 - r * 1.62, y1 - .2, 10, { ...o, open: 1 }); this.box(x, y1 - .2, z, r * 3.1, .2, r * 3.1, { ...o, under: 1 }); }
  // round wall or cone, smooth shaded. a0..a1 angles (0 = +z, towards +x)
  tube(x, z, r0, r1, y0, y1, seg, o = {}) {
    const a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI * 2, sl = (r0 - r1) / (y1 - y0 || 1), l = Math.hypot(1, sl), ny = this.far ? 1 : o.ny || 1; if (this.far) seg = Math.max(6, seg >> 1);
    for (let i = 0; i < seg; i++) { const a = a0 + (a1 - a0) * i / seg, b = a0 + (a1 - a0) * (i + 1) / seg, sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b), n = [sa / l, sl / l, ca / l], m = [sb / l, sl / l, cb / l], run = [a * r0, b * r0];
      for (let j = 0; j < ny; j++) { const t = j / ny, u = (j + 1) / ny, r = r0 + (r1 - r0) * t, q = r0 + (r1 - r0) * u, ya = y0 + (y1 - y0) * t, yb = y0 + (y1 - y0) * u; this.quad([x + sa * r, ya, z + ca * r], [x + sb * r, ya, z + cb * r], [x + sb * q, yb, z + cb * q], [x + sa * q, yb, z + ca * q], { ...o, run, normals: [n, m, m, n] }); }
      if (!o.open && r1 > .02) this.quad([x, y1, z], [x + sa * r1, y1, z + ca * r1], [x + sb * r1, y1, z + cb * r1], [x, y1, z], { color: o.top ?? o.color, normals: [UP, UP, UP, UP] }); }
  }
  dome(x, z, r, y, h, o = {}) { const n = 5; for (let i = 0; i < n; i++) { const a = i / n * Math.PI / 2, b = (i + 1) / n * Math.PI / 2; this.tube(x, z, r * Math.cos(a), r * Math.cos(b), y + h * Math.sin(a), y + h * Math.sin(b), 12, { ...o, open: 1 }); } }
  roof(ring, y, o = {}, holes = []) {
    const V = r => r.map(p => new THREE.Vector2(p[0], p[1])), all = [ring, ...holes].flat(), [u, v] = this.uv.white, c = rgb(o.color ?? 0xffffff);
    for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(V(ring), holes.map(V))) { const A = all[a], B = all[b], D = all[d], w = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]); for (const p of (w < 0) !== !!o.down ? [A, B, D] : [A, D, B]) this.vert([p[0], y, p[1]], o.down ? [0, -1, 0] : UP, u, v, c, 1, p[0], p[1]); }
  }
  // slab that sticks out over the wall: underside (dark towards the wall), edge and top band
  cornice(ring, y, h, out, o = {}) { const r = grow(ring, out), L = ring.length, e = { color: o.color }, u = { color: o.under ?? o.color, sh: [.55, .55, .85, .85] }; for (let i = 0; i < L; i++) { const j = (i + 1) % L, a = ring[i], b = ring[j], A = r[i], B = r[j]; this.quad([A[0], y, A[1]], [B[0], y, B[1]], [B[0], y + h, B[1]], [A[0], y + h, A[1]], { cell: o.cell, ...e }); this.quad([a[0], y, a[1]], [b[0], y, b[1]], [B[0], y, B[1]], [A[0], y, A[1]], u); if (o.cap !== false) this.quad([A[0], y + h, A[1]], [B[0], y + h, B[1]], [b[0], y + h, b[1]], [a[0], y + h, a[1]], e); } }
  // little blocks under an eave
  brackets(ring, y, h, out, step, o = {}) { if (this.far) return; this.sides(ring, (p, q, L) => { if (L < 2) return; const n = Math.round(L / step), dx = (q[0] - p[0]) / L, dz = (q[1] - p[1]) / L; for (let i = 0; i < n; i++) { const u = L * (i + .5) / n; this.box(p[0] + dx * u - dz * out / 2, y, p[1] + dz * u + dx * out / 2, step * .3, h, out, { ...o, ry: Math.atan2(-dz, dx), under: 1 }); } }); }
  // glazed tile skirt sloping up from the eave to `back` metres inside the wall
  tiles(ring, y, out, back, rise, o = {}) { const a = grow(ring, out), b = grow(ring, -back), L = ring.length; for (let i = 0; i < L; i++) { const j = (i + 1) % L, A = a[i], B = a[j], C = b[j], D = b[i], n = this.far ? 1 : Math.max(1, Math.round(Math.hypot(B[0] - A[0], B[1] - A[1]) / 1.6)); for (let k = 0; k < n; k++) { const f = (P, Q, t, h) => [P[0] + (Q[0] - P[0]) * t, h, P[1] + (Q[1] - P[1]) * t]; this.quad(f(A, B, k / n, y), f(A, B, (k + 1) / n, y), f(D, C, (k + 1) / n, y + rise), f(D, C, k / n, y + rise), { cell: 'roof', color: o.color }); } } }
  sides(ring, f) { ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; f(p, q, Math.hypot(q[0] - p[0], q[1] - p[1]), i); }); }
  mesh(material, name) { const g = new THREE.BufferGeometry(), A = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); A('position', this.P, 3); A('normal', this.N, 3); A('uv', this.U, 2); A('color', this.C, 3); A('met', this.M, 2); this.P = this.N = this.U = this.C = this.M = null; const m = new THREE.Mesh(g, material); m.name = name; m.castShadow = m.receiveShadow = !this.far; m.matrixAutoUpdate = false; g.computeBoundingSphere(); return m; }
}
// moves every side of a ring outwards by d (mitred)
export function grow(ring, d) { const n = ring.length, N = ring.map((p, i) => { const q = ring[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l]; }); return ring.map((p, i) => { const a = N[(i + n - 1) % n], b = N[i], k = d / Math.max(.4, 1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k]; }); }
export const rect = (x0, z0, x1, z1) => [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];

// Near and far versions of one building. `build` is a generator that rests between parts. The plain far version is there at once;
// the detailed one is built a few milliseconds per frame when the rider comes near, and is only shown (and only casts) close by.
export function lods(ctx, material) {
  const all = [], R = () => ctx.quality.level === 'low' ? .55 : ctx.quality.reach;
  return {
    add(name, x, z, reach, build) { const k = new Kit(material.userData.atlas, true); for (const _ of build(k)); const far = k.mesh(material, name + ' far'); pack(ctx, far.geometry); ctx.scene.add(far); all.push({ name, x, z, reach, build, far, near: null, kit: null, job: null }); },
    update() {
      const c = ctx.camera.position, end = performance.now() + 2.5; let next = null, best = 1e9;
      for (const o of all) { const d = Math.hypot(c.x - o.x, c.z - o.z), show = !!o.near && d < o.reach * R(); if (o.near) o.near.visible = show; o.far.visible = !show; if (!o.near && d < o.reach * R() + 90 && d < best) { best = d; next = o; } }
      if (!next) return; const o = next; if (!o.job) { o.kit = new Kit(material.userData.atlas); o.job = o.build(o.kit); }
      while (performance.now() < end) if (o.job.next().done) { o.near = o.kit.mesh(material, o.name); pack(ctx, o.near.geometry); o.near.visible = false; ctx.scene.add(o.near); o.kit = o.job = o.build = null; break; }
    },
  };
}
