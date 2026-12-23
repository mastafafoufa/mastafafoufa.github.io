// A small mason's kit: walls, arches, mouldings, columns and roofs, gathered into one geometry.
// Everything flat is cut out of the wall and set back or filled in the same plane - never laid on top - so nothing flickers from 3 km away.
import * as THREE from 'three';
const lin = new Map(), colour = h => { let c = lin.get(h); if (!c) { const k = new THREE.Color(h); lin.set(h, c = [k.r, k.g, k.b]); } return c; };

// A frame stands on a wall: u along it (to the right for someone looking at it), v up, w out towards the viewer. Origin in the middle of the wall's foot.
export const frame = (x, y, z, tx, tz) => ({ x, y, z, tx, tz, nx: -tz, nz: tx });
export const edge = (a, b, y = 0) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return Object.assign(frame((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, (b[0] - a[0]) / l, (b[1] - a[1]) / l), { l }); };
export const move = (f, u, v = 0, w = 0) => ({ ...f, x: f.x + f.tx * u + f.nx * w, y: f.y + v, z: f.z + f.tz * u + f.nz * w });

// Outlines run from the left foot up, over and down to the right foot.
export const rect = (u0, v0, u1, v1) => [[u0, v0], [u0, v1], [u1, v1], [u1, v0]];
export function horseshoe(cx, y, w, h, n) { const R = w * .56, a = Math.acos(w / 2 / R), c = y + h - R * 1.13, p = [[cx - w / 2, y]]; for (let i = 0; i <= n; i++) { const t = Math.PI + a - (Math.PI + 2 * a) * i / n; p.push([cx + Math.cos(t) * R, c + Math.sin(t) * R + (Math.sin(t) > 0 ? .13 * R * (1 - Math.abs(Math.cos(t))) ** 2 : 0)]); } p.push([cx + w / 2, y]); return p; }
export function lobed(cx, y, w, h, lobes, n) { const R = w / 2, c = y + h - R * 1.05, N = lobes * n, p = [[cx - R * .9, y]]; for (let i = 0; i <= N; i++) { const t = Math.PI * (1 - i / N), r = R * (.84 + .2 * Math.abs(Math.sin(lobes * t))); p.push([cx + Math.cos(t) * r * (i % N ? 1 : 1.07), c + Math.sin(t) * r]); } p.push([cx + R * .9, y]); return p; }
export function grow(p, d) { return p.map((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return i === 0 ? [q[0] - d, q[1]] : i === p.length - 1 ? [q[0] + d, q[1]] : [q[0] - y / l * d, q[1] + x / l * d]; }); }

export class Mason {
  constructor(detail, ox, oz) { this.detail = detail; this.ox = ox; this.oz = oz; this.done = {}; }
  start(name) { this.cur = this.done[name] = { p: [], n: [], t: [], c: [], l: [], i: [] }; return this; }
  _v(x, y, z, nx, ny, nz, s, t, st) { const g = this.cur, c = colour(st[2]); g.p.push(x - this.ox, y, z - this.oz); g.n.push(nx, ny, nz); g.t.push(s / st[1], t / st[1]); g.c.push(c[0], c[1], c[2]); g.l.push(st[0]); return g.l.length - 1; }
  _tri(a, b, c, n) { const p = this.cur.p, A = a * 3, B = b * 3, C = c * 3, ux = p[B] - p[A], uy = p[B + 1] - p[A + 1], uz = p[B + 2] - p[A + 2], vx = p[C] - p[A], vy = p[C + 1] - p[A + 1], vz = p[C + 2] - p[A + 2]; const d = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2]; d >= 0 ? this.cur.i.push(a, b, c) : this.cur.i.push(a, c, b); }
  // four corners in the world [x,y,z], texture coordinates in metres; the normal is worked out and turned towards `out`
  quad(a, b, c, d, st, uv, out) {
    const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]]; let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1, s = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? -1 : 1; n = n.map(q => q / l * s);
    const k = [a, b, c, d].map((q, i) => this._v(q[0], q[1], q[2], n[0], n[1], n[2], uv[i][0], uv[i][1], st)); this._tri(k[0], k[1], k[2], n); this._tri(k[0], k[2], k[3], n); }
  at(f, u, v, w = 0) { return [f.x + f.tx * u + f.nx * w, f.y + v, f.z + f.tz * u + f.nz * w]; }
  face(f, p, holes, w, st) {
    const V = q => new THREE.Vector2(q[0], q[1]), all = [p, ...holes].flat(), base = this.cur.l.length, n = [f.nx, 0, f.nz];
    for (const q of all) { const a = this.at(f, q[0], q[1], w); this._v(a[0], a[1], a[2], f.nx, 0, f.nz, q[0], f.y + q[1], st); }
    for (const t of THREE.ShapeUtils.triangulateShape(p.map(V), holes.map(h => h.map(V)))) this._tri(base + t[0], base + t[1], base + t[2], n); }
  // side of an extruded outline from depth w0 to w1. inward: seen from within the outline (a reveal), else from outside (a moulding)
  rim(f, p, w0, w1, st, closed, inward) { let s = 0; for (let i = 0; i < p.length - (closed ? 0 : 1); i++) { const a = p[i], b = p[(i + 1) % p.length], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y); if (l < 1e-4) continue; const k = inward ? 1 : -1, nu = y / l * k, nv = -x / l * k;
    this.quad(this.at(f, a[0], a[1], w0), this.at(f, b[0], b[1], w0), this.at(f, b[0], b[1], w1), this.at(f, a[0], a[1], w1), st, [[w0, s], [w0, s + l], [w1, s + l], [w1, s]], [f.tx * nu, nv, f.tz * nu]); s += l; } }
  // carve({p outline, st style, d how far set back, c [children], in: style of the reveal})
  carve(f, o, w = 0) { this.face(f, o.p, (o.c || []).map(c => c.p), w, o.st); for (const c of o.c || []) { const d = c.d || 0; if (d) this.rim(f, c.p, w, w - d, c.in || o.st, true, true); this.carve(f, c, w - d); } }
  // a raised band that follows an outline, `wide` across and `out` proud of the wall
  band(f, p, wide, out, st, w = 0) { const q = grow(p, wide); let s = 0; for (let i = 0; i + 1 < p.length; i++) { const l = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]); this.quad(this.at(f, ...p[i], w + out), this.at(f, ...p[i + 1], w + out), this.at(f, ...q[i + 1], w + out), this.at(f, ...q[i], w + out), st, [[s, 0], [s + l, 0], [s + l, wide], [s, wide]], [f.nx, 0, f.nz]); s += l; } this.rim(f, q, w, w + out, st, false, false); this.rim(f, p, w, w + out, st, false, true); }
  box(f, u0, u1, v0, v1, w0, w1, st, sides = 'nlrtb') { const a = (u, v, w) => this.at(f, u, v, w), L = u1 - u0, H = v1 - v0, W = w1 - w0, q = (s, p, uv, n) => { if (sides.includes(s)) this.quad(...p, st, uv, n); }, V = f.y;
    q('n', [a(u0, v0, w1), a(u1, v0, w1), a(u1, v1, w1), a(u0, v1, w1)], [[u0, V + v0], [u1, V + v0], [u1, V + v1], [u0, V + v1]], [f.nx, 0, f.nz]);
    q('k', [a(u0, v0, w0), a(u1, v0, w0), a(u1, v1, w0), a(u0, v1, w0)], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], [-f.nx, 0, -f.nz]);
    q('l', [a(u0, v0, w0), a(u0, v0, w1), a(u0, v1, w1), a(u0, v1, w0)], [[0, 0], [W, 0], [W, H], [0, H]], [-f.tx, 0, -f.tz]);
    q('r', [a(u1, v0, w0), a(u1, v0, w1), a(u1, v1, w1), a(u1, v1, w0)], [[0, 0], [W, 0], [W, H], [0, H]], [f.tx, 0, f.tz]);
    q('t', [a(u0, v1, w0), a(u1, v1, w0), a(u1, v1, w1), a(u0, v1, w1)], [[0, 0], [L, 0], [L, W], [0, W]], [0, 1, 0]);
    q('b', [a(u0, v0, w0), a(u1, v0, w0), a(u1, v0, w1), a(u0, v0, w1)], [[0, 0], [L, 0], [L, W], [0, W]], [0, -1, 0]); }
  // something turned on a lathe: profile [[radius, height], ...]
  lathe(x, y, z, prof, n, st, ribs = 0) { const base = this.cur.l.length; let run = 0; const N = n + 1;
    prof.forEach(([r, h], j) => { const a = prof[Math.max(0, j - 1)], b = prof[Math.min(prof.length - 1, j + 1)], dr = b[0] - a[0], dh = b[1] - a[1], l = Math.hypot(dr, dh) || 1; if (j) run += Math.hypot(r - prof[j - 1][0], h - prof[j - 1][1]);
      for (let i = 0; i < N; i++) { const t = i / n * Math.PI * 2, q = ribs ? r * (1 - ribs * (i % 2)) : r, s = Math.sin(t), c = Math.cos(t); this._v(x + s * q, y + h, z + c * q, s * dh / l, -dr / l, c * dh / l, t * Math.max(r, .3), run, st); } });
    const I = this.cur.i; for (let j = 0; j + 1 < prof.length; j++) for (let i = 0; i < n; i++) { const a = base + j * N + i; I.push(a, a + 1, a + N, a + 1, a + N + 1, a + N); } }
  column(f, u, w, v, h, r, st) { const [x, y, z] = this.at(f, u, v, w); this.lathe(x, y, z, [[r * 1.6, 0], [r * 1.6, r * .7], [r * 1.12, r * 1.3], [r, r * 1.8], [r * .92, h - r * 3.6], [r * 1.15, h - r * 3.3], [r * 1.1, h - r * 2.6], [r * 1.75, h - r * .8], [r * 1.75, h]], 8, st); }
  // roof between two outlines with the same number of corners [[x,z],...], tiles running down the slope
  slope(lo, y0, hi, y1, st) { const n = lo.length; for (let i = 0; i < n; i++) { const a = lo[i], b = lo[(i + 1) % n], c = hi[(i + 1) % n], d = hi[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .01) continue; const tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l, on = q => (q[0] - a[0]) * tx + (q[1] - a[1]) * tz, off = Math.abs((d[0] - a[0]) * -tz + (d[1] - a[1]) * tx), h = Math.hypot(y1 - y0, off);
    this.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [c[0], y1, c[1]], [d[0], y1, d[1]], st, [[0, 0], [l, 0], [on(c), h], [on(d), h]], [0, y1 >= y0 ? 1 : -1, 0]); } }
  // round ridge along a line in the air
  ridge(a, b, r, st) { const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, sx = -dz / l, sz = dx / l, L = Math.hypot(l, b[1] - a[1]), R = [[-1, -.3], [-.7, .6], [0, 1], [.7, .6], [1, -.3]], P = (o, k) => [o[0] + sx * k[0] * r, o[1] + k[1] * r, o[2] + sz * k[0] * r]; for (let i = 0; i < 4; i++) { const p = R[i], q = R[i + 1]; this.quad(P(a, p), P(b, p), P(b, q), P(a, q), st, [[0, 0], [L, 0], [L, r], [0, r]], [sx * (p[0] + q[0]), 1, sz * (p[0] + q[0])]); } }
  lid(ring, y, st, holes = [], down = false) { const V = q => new THREE.Vector2(q[0], q[1]), all = [ring, ...holes].flat(), base = this.cur.l.length, k = down ? -1 : 1; for (const q of all) this._v(q[0], y, q[1], 0, k, 0, q[0], q[1], st); for (const t of THREE.ShapeUtils.triangulateShape(ring.map(V), holes.map(h => h.map(V)))) this._tri(base + t[0], base + t[1], base + t[2], [0, k, 0]); }
  geometry(name) { const s = this.done[name], n = s.l.length, g = new THREE.BufferGeometry(), four = (A, src, w, k) => { const a = new A(n * 4).fill(k); for (let i = 0; i < n; i++) for (let q = 0; q < w; q++) a[i * 4 + q] = Math.round(src[i * w + q] * k); return a; };      // four values each: graphics chips dislike odd strides
    g.setAttribute('position', new THREE.Float32BufferAttribute(s.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(s.t, 2)); g.setAttribute('normal', new THREE.BufferAttribute(four(Int8Array, s.n, 3, 127), 4, true)); g.setAttribute('color', new THREE.BufferAttribute(four(Uint16Array, s.c, 3, 65535), 4, true)); g.setAttribute('layer', new THREE.BufferAttribute(four(Int8Array, s.l, 1, 1), 4));
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(s.i, 1) : new THREE.Uint16BufferAttribute(s.i, 1)); g.computeBoundingSphere(); delete this.done[name]; return g; }
}
