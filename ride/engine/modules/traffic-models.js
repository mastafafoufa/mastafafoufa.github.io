// Vehicle shapes, built from curves; nothing is loaded. Models face +z, stand on y = 0, metres. The car's right-hand side is -x.
import * as THREE from 'three';
import { K, ATLAS as A } from './traffic-material.js';
const UP = new THREE.Vector3(0, 1, 0), V3 = (x, y, z) => new THREE.Vector3(x, y, z), mix = (a, b, t) => a + (b - a) * t;
const curve = (pts, z) => { if (z >= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (z >= pts[i][0]) { const [a, y0] = pts[i - 1], [b, y1] = pts[i], t = (z - a) / (b - a); return mix(y0, y1, t * t * (3 - 2 * t)); } return pts[pts.length - 1][1]; };

class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; this.k = []; this.t = []; this.s = []; this.spin = [0, 0, 0, 0]; this.text = [0, 0]; }
  vert(p, n, c, k, u = this.text[0], v = this.text[1]) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(c.r, c.g, c.b); this.k.push(k); this.t.push(u, v); this.s.push(...this.spin); }
  // P[i][j]: points; i runs around (closed joins up), j across. face(i, j) -> [colour, kind] or null. Smooth normals that face outwards.
  grid(P, face, closed, flip) {
    const ni = P.length, nj = P[0].length, N = P.map(r => r.map(() => V3(0, 0, 0))), a = V3(), b = V3(), mid = V3(0, 0, 0); for (const r of P) for (const q of r) mid.addScaledVector(q, 1 / ni / nj);
    const quads = []; let out = 0; const end = closed ? ni : ni - 1;
    for (let i = 0; i < end; i++) for (let j = 0; j < nj - 1; j++) { const i2 = (i + 1) % ni, q = [[i, j], [i2, j], [i2, j + 1], [i, j + 1]], v = q.map(([x, y]) => P[x][y]); a.subVectors(v[2], v[0]); b.subVectors(v[3], v[1]); a.cross(b); for (const [x, y] of q) N[x][y].add(a); b.addVectors(v[0], v[2]).multiplyScalar(.5).sub(mid); out += Math.sign(a.dot(b)) * a.length(); if (a.lengthSq() < 1e-12) continue; const f = face(i, j); if (f) quads.push([q, f]); }
    const s = (out < 0) !== !!flip ? -1 : 1; for (const r of N) for (const q of r) q.multiplyScalar(s).normalize();
    for (const [q, [col, kind]] of quads) { const c = new THREE.Color(col); for (const w of s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { const [x, y] = q[w]; this.vert(P[x][y], N[x][y], c, kind); } }
  }
  add(geo, col, kind = K.matt, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const g = geo.index ? geo.toNonIndexed() : geo; g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z); const p = g.attributes.position, n = g.attributes.normal, c = new THREE.Color(col), a = V3(), b = V3(); for (let i = 0; i < p.count; i++) this.vert(a.fromBufferAttribute(p, i), b.fromBufferAttribute(n, i), c, kind); return this; }
  box(w, h, l, col, kind, x, y, z, rx, ry, rz) { return this.add(new THREE.BoxGeometry(w, h, l), col, kind, x, y, z, rx, ry, rz); }
  ball(r, col, kind, x, y, z, sx = 1, sy = 1, sz = 1, w = 10, h = 7) { const g = new THREE.SphereGeometry(r, w, h).scale(sx, sy, sz); g.computeVertexNormals(); return this.add(g, col, kind, x, y, z); }
  bar(a, b, r, col, kind = K.trim, seg = 5, r2 = r) { const p = V3(...a), q = V3(...b), d = q.clone().sub(p), g = new THREE.CylinderGeometry(r2, r, d.length(), seg, 1).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize())); p.add(q).multiplyScalar(.5); return this.add(g, col, kind, p.x, p.y, p.z); }
  label(box, w, h, kind, x, y, z, yaw = 0, tilt = 0) {
    const g = new THREE.PlaneGeometry(w, h).rotateX(tilt).rotateY(yaw).translate(x, y, z).toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = new THREE.Color(1, 1, 1), a = V3(), b = V3();
    for (let i = 0; i < p.count; i++) this.vert(a.fromBufferAttribute(p, i), b.fromBufferAttribute(n, i), c, kind, (box[0] + u.getX(i) * box[2]) / A.w, 1 - (box[1] + (1 - u.getY(i)) * box[3]) / A.h); return this;
  }
  plate(y, z, yaw, tilt = 0, w = .5) { return this.label(A.plate, w, w * .24, K.plate, 0, y, z, yaw, tilt); }
  // tyre, rim, spokes. detail 2 = beside the rider, 1 = across the street
  wheel(x, y, z, R, w, front, detail, rim = '#85898e', spokes = 5) {
    const o = Math.sign(x) || 1, keep = this.spin, seg = detail > 1 ? 20 : 8; this.spin = [x, y, z, front ? 2 : 1];
    const ring = (prof, col, kind, n = seg) => { const P = []; for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2; P.push(prof.map(([r, q]) => V3(x + o * q * w, y + Math.cos(t) * r * R, z + Math.sin(t) * r * R))); } this.grid(P, () => [col, kind], true); };
    ring(detail > 1 ? [[.63, .44], [.70, .5], [.9, .49], [.975, .4], [1, .22], [1, -.4], [.9, -.5]] : [[.64, .46], [.97, .44], [1, -.5]], '#1a1b1d', K.matt);
    const disc = (r, q, col, kind, n) => { const c = new THREE.Color(col), nn = V3(o, 0, 0), m = V3(x + o * w * q, y, z), at = i => V3(m.x, y + Math.cos(i / n * Math.PI * 2) * r * R, z + Math.sin(i / n * Math.PI * 2) * r * R); for (let i = 0; i < n; i++) for (const e of o > 0 ? [m, at(i), at(i + 1)] : [m, at(i + 1), at(i)]) this.vert(e, nn, c, kind); };
    if (detail > 1) {
      ring([[.655, .47], [.61, .45], [.57, .2]], rim, K.metal); disc(.62, .16, '#0e0f10', K.matt, 14); disc(.34, .19, '#5d6064', K.metal, 12); disc(.13, .47, rim, K.metal, 10); ring([[.13, .47], [.15, .3]], rim, K.metal, 10);
      for (let i = 0; i < spokes; i++) { const t = (i + .5) / spokes * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), P = [[.1, .10, .46], [.36, .085, .43], [.64, .13, .44]].map(([r, h, q]) => [[-1, q - .16], [-.7, q], [.7, q], [1, q - .16]].map(([e, d]) => V3(x + o * d * w, y + (c * r - s * h * e) * R, z + (s * r + c * h * e) * R))); this.strip(P, rim, K.metal, o); }
    } else disc(.65, .4, rim, K.trim, seg);
    this.spin = keep; return this;
  }
  // open patch of points whose normals point to side o along axis ax (x y z = 0 1 2)
  strip(P, col, kind, o, ax = 0) { const from = this.n.length; this.grid(P, () => [col, kind], false); let s = 0; for (let i = from; i < this.n.length; i += 3) s += this.n[i + ax]; if (s * o < 0) for (let i = from; i < this.n.length; i += 9) for (let k = 0; k < 3; k++) { const f = [this.p, this.n]; for (const a of f) { const t = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = t; } this.n[i + k] *= -1; this.n[i + 3 + k] *= -1; this.n[i + 6 + k] *= -1; } }
  done() { const g = new THREE.BufferGeometry(), f = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('aKind', this.k, 1); f('aText', this.t, 2); f('aSpin', this.s, 4); g.userData.shared = true; return g; }
}

// ---- car bodies ----
// Lower body: rings of points around the car, stacked from sill to bonnet line, then closed over the top. Lifting the points above each wheel cuts the arches.
// row: height 0..1, width, nose inset, tail inset. The dip at .56 and the shoulder at .72 catch the light like pressed steel.
const ROWS = [[0, .91, .10, .09], [.09, .965, .03, .02], [.24, .992, .0, .0], [.40, 1, 0, 0], [.56, .986, .02, .015], [.72, .994, .05, .03], [.80, .972, .08, .05], [.91, .945, .13, .09], [.97, .915, .19, .13], [1, .865, .27, .19]], CAP = [.7, .36, 0];
function surface(s, lod) {
  const { L, W, R, zf, zr, y0, top, D = .8, Dr = .55 } = s, hw = W / 2, Ra = R + .05, n = s.round || 3, all = s.rows || ROWS, rows = all.filter((_, i) => lod === 0 || (lod === 1 ? ![2, 4, 8].includes(i) : [0, 5, all.length - 1].includes(i))), cap = lod === 2 ? [0] : CAP;
  const arc = lod === 0 ? [0, 14, 26, 36, 45, 54, 62, 70, 80, 90] : lod === 1 ? [0, 28, 50, 72, 90] : [0, 62], H = arc.map(t => ({ t, part: 0 })), ends = [L / 2 - D, -(L / 2 - Dr)], zs = [];
  if (lod < 2) { for (const w of [zf, zr]) for (const q of lod ? [1.03, .97, .6, 0] : [1.25, 1.02, .995, .93, .8, .6, .35, 0]) { zs.push(w + q * Ra); if (q) zs.push(w - q * Ra); } if (!lod) zs.push(...[.25, .5, .75].map(q => mix(zf - Ra, zr + Ra, q))); }
  for (const z of zs.filter(z => z < ends[0] - .02 && z > ends[1] + .02).sort((a, c) => c - a)) H.push({ z, part: 1 }); for (const t of [...arc].reverse()) H.push({ t, part: 2 });
  const at = (h, i, side, off = 0) => {
    const k = rows[Math.min(i, rows.length - 1)], f = i < rows.length ? 1 : cap[i - rows.length]; let x, z;
    if (h.part === 1) { x = hw * k[1]; z = h.z; } else { const a = h.t * Math.PI / 180, e = 2 / (h.part ? n * 1.25 : n), c = Math.pow(Math.max(0, Math.cos(a)), e); x = hw * k[1] * Math.pow(Math.sin(a), e); z = h.part ? ends[1] - (Dr - k[3]) * c : ends[0] + (D - k[2]) * c; }
    let y = mix(y0, curve(top, z), k[0]);
    if (i >= rows.length) y += (s.crown ?? .03) * (1 - f * f); else for (const w of [zf, zr]) { const d = Math.abs(z - w); if (x > hw * .7) { if (d < Ra) y = Math.max(y, R + Math.sqrt(Ra * Ra - d * d)); if (d < Ra * 1.6 && k[0] < .8) x += .022 * (1 - Math.pow(d / Ra / 1.6, 2)); } }      // the wing swells over the wheel
    return V3(side * (x * f + off), y, z);
  };
  return { H, rows, cap, at, Ra };
}
function shell(b, s, lod) {
  const { L, W, R, zf, zr, y0 } = s, q0 = surface(s, lod), { H, rows, cap, at } = q0, hw = W / 2, m = rows.length + cap.length, full = [...H.map(h => [h, 1]), ...[...H].reverse().map(h => [h, -1])], P = full.map(([h, q]) => Array.from({ length: m }, (_, i) => at(h, i, q))), nh = H.length;
  b.grid(P, (i, j) => {
    if (i === nh - 1 || i === 2 * nh - 1) return null; const [h, q] = full[i], h2 = full[i + 1][0], part = h.part === h2.part ? h.part : 1, over = j >= rows.length - 1, p = P[i][j];
    if (over && s.cabin && p.z < s.cabin[0] - .3 && p.z > s.cabin[1] + .3) return null;
    return s.face({ part, t: part === 1 ? 90 : (h.t + h2.t) / 2, y: over ? 1.1 : (rows[j][0] + rows[j + 1][0]) / 2, z: (p.z + P[i + 1][j].z) / 2, h: (p.y + P[i][j + 1].y) / 2, side: q, over, lod });
  }, true);
  if (lod < 2) b.box(W - .5, .46, L - .6, '#0d0e0f', K.matt, 0, y0 + .28, 0);
  if (R > .1) for (const w of [zf, zr]) for (const q of [-1, 1]) if (lod < 2) b.wheel(q * (hw - .105), R, w, R, .2, w === zf, 2 - lod, s.rim, s.spokes); else b.box(.06, R * 1.5, R * 1.7, '#17181a', K.matt, q * (hw - .02), R * .8, w);
  return q0;
}
// Cabin: windscreen, pillars and side windows as one curved shell. z: [screen foot, screen top, rear top, rear foot]
function cabin(b, s, lod) {
  const c = s.cab, half = [], rows = lod === 2 ? [[0, 0], [.9, .9], [1, 1.02]] : [[0, 0], [.06, .06], [.45, .5], [.87, .89], [.945, .975], [.985, 1.06], [1, 1.16]], cap = lod === 2 ? [0] : [.72, .35, 0], hw0 = s.W / 2 * (c.w0 || .92), hw1 = s.W / 2 * (c.w1 || .72), bow = c.bow ?? .17, B = c.b ?? .5;
  for (const x of lod === 2 ? [0, 1] : [0, .45, .87]) half.push([0, x]); for (const u of lod === 2 ? [] : [0, .09, B, B + .04, c.c ?? .9, 1]) half.push([1, u]); for (const x of lod === 2 ? [1, 0] : [.87, .45, 0]) half.push([2, x]);
  const at = ([p, q], j, side) => { const r = rows[Math.min(j, rows.length - 1)], f = j < rows.length ? 1 : cap[j - rows.length], v = r[1], hw = mix(hw0, hw1, v) + Math.sin(Math.min(1, v) * Math.PI) * .035, a = mix(c.z[0], c.z[1], v), d = mix(c.z[3], c.z[2], v), z = p === 0 ? a - bow * q * q : p === 2 ? d + bow * .6 * q * q : mix(a - bow * 1.35, d + bow * .85, q); return V3(side * (p === 1 ? hw : hw * q) * f, mix(c.y0, c.y1, r[0]) + .035 * (1 - f * f), z); };
  const m = rows.length + cap.length, full = [...half.map(h => [h, 1]), ...[...half].reverse().map(h => [h, -1])], P = full.map(([h, q]) => Array.from({ length: m }, (_, j) => at(h, j, q))), nh = half.length, paint = ['#fff', K.paint], glass = ['#0b1013', K.glass], trim = ['#121416', K.trim];
  b.text = [c.y0, mix(c.z[0], c.z[2], .5) + .12];
  b.grid(P, (i, j) => { if (i === nh - 1 || i === 2 * nh - 1) return null; const e = i >= nh ? 2 * nh - 2 - i : i; if (lod === 2) return j >= 1 ? paint : e === 1 && c.blind ? paint : glass; if (j === 0) return trim; if (j >= 3) return j === 3 && e > 3 && e < nh - 3 ? trim : paint;
    return e < 2 ? glass : e === 2 || e === 3 ? paint : e === 4 ? glass : e === 5 ? trim : e === 6 ? c.blind ? paint : glass : e >= nh - 3 ? glass : paint; }, true); b.text = [0, 0];
}
const face = o => f => {      // lamps, grilles, bumpers
  const P = ['#fff', K.paint], B = ['#141618', K.trim]; if (f.y < .08) return B; if (f.lod === 2 || f.over) return P;
  if (f.part === 0) { if (f.y > .56 && f.y < .8) return f.t > 38 && f.t < 80 ? ['#dfe6ea', K.head] : f.t >= 80 && !f.lod ? ['#c9781d', f.side > 0 ? K.left : K.right] : f.t < 38 ? B : P; if (f.y > .1 && f.y < .4 && f.t < 48) return B; if (o.clad && f.y < .4) return B; }
  if (f.part === 2) { const lo = o.tall ? .4 : .56; if (f.y > lo && f.y < .9 && f.t > 38 && f.t < 86) return !f.lod && f.t < 48 && f.y < .76 ? ['#a9a5a2', K.trim] : ['#7a0f0c', K.tail]; if (f.y > lo && f.y < .7 && f.t >= 86 && !f.lod) return ['#b5661a', f.side > 0 ? K.left : K.right]; if (f.y < (o.clad ? .42 : .24)) return B; }
  if (f.part === 1 && o.clad && f.y < .24) return B; return P;
};
// thin dark lines pressed along the body: door gaps, bonnet, boot
function seams(b, s, q) {
  const { rows, at } = q, line = (A, B) => b.strip([A, B], '#08090a', K.matt, Math.sign(A[1].x)), R = rows.length;
  const door = [s.zf - s.R - .13, mix(s.cab.z[0] - .2, s.cab.z[3] + .2, s.cab.b ?? .5), s.zr + s.R * (s.cab.blind ? 1.5 : .55)];
  for (const o of [-1, 1]) {
    for (const z of door) line(...[-.005, .005].map(e => Array.from({ length: R - 1 }, (_, i) => at({ part: 1, z: z + e }, i + 1, o, .0035))));
    for (const z of [door[1] + .17, door[2] + .24]) { b.box(.03, .03, .18, '#fff', K.paint, o * (s.W / 2 - .008), s.cab.y0 - .13, z); b.box(.012, .05, .15, '#0a0b0c', K.matt, o * (s.W / 2 - .012), s.cab.y0 - .15, z); }
    // tailgate or boot: a line above the bumper and one up each side
    const tail = (t, i, d = 0) => { const v = at({ t, part: 2 }, i, o); v.z -= .005; v.y += d; return v; }, k = Math.max(1, rows.findIndex(r => r[0] >= .4)); b.strip([0, 14, 26, 35].map(t => [tail(t, k, -.005), tail(t, k, .005)]), '#08090a', K.matt, -1, 2);
    b.strip([-.7, .7].map(e => Array.from({ length: R - k }, (_, i) => tail(35 + e, k + i))), '#08090a', K.matt, -1, 2);
    const F = s.L / 2 - .5, edge = z => { const a = at({ part: 1, z }, R - 1, o); return [V3(a.x * .97 - .004 * o, a.y + .006, z), V3(a.x * .97 + .004 * o, a.y + .006, z)]; }, P = []; for (let i = 0; i < 7; i++) P.push(edge(mix(F, s.cab.z[0] - .1, i / 6)));
    const from = b.n.length; b.grid(P, () => ['#08090a', K.matt], false); if (b.n[from + 1] < 0) for (let i = from; i < b.n.length; i += 9) for (const a of [b.p, b.n]) for (let k = 0; k < 3; k++) { const t = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = t; }
  }
}
function trimmings(b, s, lod, q, name) {
  const { L, W, cab } = s, hw = W / 2, F = L / 2, yb = cab.y0; if (lod === 2) return; b.plate(s.plateY || .4, F + .008, 0); b.plate(s.plateR || .6, -F - .012, Math.PI);
  for (const o of [-1, 1]) { b.ball(.1, '#fff', K.paint, o * (hw + .07), yb + .09, cab.z[0] - .42, .98, .72, .62, lod ? 5 : 10, lod ? 3 : 7); if (lod) continue; b.box(.14, .095, .014, '#1b2226', K.dark, o * (hw + .07), yb + .09, cab.z[0] - .478); b.bar([o * (hw - .06), yb + .03, cab.z[0] - .4], [o * hw, yb + .06, cab.z[0] - .4], .02, '#141618'); }
  b.box(.57, .175, .03, '#0b0c0d', K.trim, 0, s.plateR || .6, -F + .008); b.box(.54, .14, .02, '#0b0c0d', K.trim, 0, s.plateY || .4, F - .004);
  if (lod) return; for (const x of [.34, -.3]) b.bar([x, yb + .035, cab.z[0] + .015], [x - .5, yb + .055, cab.z[0] - .05 - (x < 0 ? .06 : 0)], .008, '#0c0d0e', K.trim, 4);
  { const w = W * .5, y = (s.plateR || .6) + .125; b.box(w, .028, .03, name === 'van' ? '#17191b' : '#a5a9ad', name === 'van' ? K.trim : K.metal, 0, y, -F + .004); for (const o of [-1, 1]) b.box(.16, .045, .02, '#7a0f0c', K.trim, o * W * .3, s.y0 + .16, -F + .03); b.box(.34, .025, .02, '#7a0f0c', K.tail, 0, cab.y1 - .03, cab.z[2] - .02); }
  for (let i = 0; i < 3; i++) b.box(.62 - i * .03, .014, .02, '#8f9499', K.metal, 0, mix(s.y0, curve(s.top, F), .6 + i * .07), F - .035 - i * .012); b.bar([.42, .21, -F + .3], [.42, .21, -F + .05], .026, '#5d6165', K.metal, 8); b.bar([.2, cab.y1 + .02, cab.z[2] + .25], [.2, cab.y1 + .24, cab.z[2] + .05], .005, '#111', K.trim, 3); seams(b, s, q);
}
function roofGear(b, s, lod) {      // rack and sign, drawn only when the instance is taxi red
  const y = s.cab.y1 + .05, z = (s.cab.z[1] + s.cab.z[2]) / 2, w = s.W * .33, l = .55, T = '#26282b'; b.spin = [0, y - .1, z, 3];
  if (lod < 2) { for (const q of [-1, 1]) { b.bar([q * w, y + .1, z - .12 - l], [q * w, y + .1, z - .12 + l], .014, T, K.trim, 4); if (!lod) { b.bar([q * w, y + .17, z - .12 - l], [q * w, y + .17, z - .12 + l], .011, T, K.trim, 4); for (const e of [-1, 0, 1]) b.bar([q * w, y - .02, z - .12 + e * l * .95], [q * w, y + .17, z - .12 + e * l * .95], .012, T, K.trim, 4); } } for (let i = 0; i < (lod ? 2 : 6); i++) { const e = z - .12 + (lod ? i * 2 - 1 : i / 2.5 - 1) * l; b.bar([-w, y + .1, e], [w, y + .1, e], .012, T, K.trim, 4); } }
  b.box(.64, .16, .11, '#f7f3e2', K.trim, 0, y + .12, z + .56); if (lod < 2) { b.label(A.taxi, .62, .145, K.sign, 0, y + .12, z + .617); b.label(A.taxi, .62, .145, K.sign, 0, y + .12, z + .503, Math.PI); } b.spin = [0, 0, 0, 0];
}
const CARS = {
  saloon: { L: 4.35, W: 1.76, R: .335, zf: 1.36, zr: -1.28, y0: .2, top: [[2.2, .70], [1.95, .80], [.95, .945], [-1.2, .985], [-1.75, .99], [-2.18, .92]], cab: { y0: .93, y1: 1.46, z: [1.02, .28, -.86, -1.62], w0: .93, w1: .7, b: .46, c: .86 }, taxi: true, spokes: 6 },
  hatch: { L: 3.98, W: 1.74, R: .33, zf: 1.24, zr: -1.24, y0: .2, top: [[2, .70], [1.76, .80], [.85, .94], [-1.3, .99], [-2, .97]], cab: { y0: .93, y1: 1.49, z: [.98, .2, -1.42, -1.86], w0: .94, w1: .72, b: .46, c: .82 }, taxi: true, spokes: 7 },
  suv: { L: 4.45, W: 1.86, R: .38, zf: 1.36, zr: -1.33, y0: .28, top: [[2.22, .88], [1.95, .98], [1.05, 1.09], [-1.5, 1.13], [-2.22, 1.10]], cab: { y0: 1.07, y1: 1.67, z: [1.14, .42, -1.62, -2.04], w0: .94, w1: .74, b: .44, c: .8 }, clad: true, plateY: .5, plateR: .72, spokes: 5 },
  van: { L: 4.45, W: 1.84, R: .335, zf: 1.42, zr: -1.34, y0: .22, top: [[2.22, .80], [2, .92], [1.3, 1.06], [-2.22, 1.08]], cab: { y0: 1.05, y1: 1.84, z: [1.36, .62, -2.05, -2.17], w0: .96, w1: .84, b: .36, c: .93, blind: true, bow: .12 }, plateR: .62, tall: true, rim: '#5e6266', spokes: 8 },
};
function car(name, lod) {
  const s = { ...CARS[name] }, b = new Builder(); s.face = face(s); s.cabin = [s.cab.z[0], s.cab.z[3]]; const q = shell(b, s, lod); cabin(b, s, lod); trimmings(b, s, lod, q, name); if (s.taxi) roofGear(b, s, lod);
  if (lod === 2) for (const o of [-1, 1]) b.box(.3, .12, .04, '#7d100d', K.tail, o * s.W * .36, .78, -s.L / 2 + .06); return b.done();
}
function covered(lod) {              // a parked car under a grey cloth
  const b = new Builder(), rows = [[0, 1.04, 0, 0], [.12, 1.0, .03, .03], [.25, 1.015, .02, .02], [.4, .985, .05, .05], [.55, .97, .09, .07], [.68, .93, .13, .11], [.8, .86, .2, .17], [.9, .78, .28, .24], [.96, .72, .34, .3], [1, .64, .42, .38]];
  shell(b, { L: 4.3, W: 1.84, R: .01, zf: 0, zr: 0, y0: .1, top: [[2, .82], [1.5, .95], [.95, 1.02], [.1, 1.47], [-.9, 1.45], [-1.7, 1.02], [-2.1, .95]], rows, crown: .05, D: .8, Dr: .6, face: f => [f.y > .2 && f.y < .32 ? '#b4b5b6' : '#fff', K.jacket] }, Math.min(1, lod)); for (let i = 0; i < b.k.length; i++) b.k[i] = K.matt; return b.done();
}
function bus(lod) {                  // yellow in front, dark grey behind, glass all round
  const b = new Builder(), Y = '#f0ae14', G = '#34373c', g = ['#0c1114', K.glass], H = 3.05, L = 11.8, W = 2.5, hw = W / 2, rows = [[0, .97, .06, .05], [.08, 1, 0, 0], [.27, 1, 0, 0], [.3, 1, 0, 0], [.5, .998, .03, .01], [.72, .992, .07, .03], [.82, .985, .1, .04], [.93, .965, .16, .07], [.97, .94, .22, .13], [1, .88, .32, .22]];
  b.text = [99, 0]; shell(b, { L, W, R: .48, zf: 3.2, zr: -2.9, y0: .3, top: [[6, H], [-6, H]], rows, D: .5, Dr: .35, round: 3.4, crown: .04, rim: '#8d9196', spokes: 8, face: f => {
    if (f.y < .05) return ['#17191b', K.trim]; const c = f.z + (f.h - 1.2) * .9 > -1.6 ? Y : G;
    if (f.part === 0) return f.y > .3 && f.y < .8 ? g : f.y > .08 && f.y < .28 && f.t > 38 && f.t < 72 ? ['#e6ecef', K.head] : f.y >= .8 && f.t < 60 && !f.over ? ['#0b0b0c', K.trim] : [Y, K.trim];
    if (f.part === 2) return f.y > .5 && f.y < .8 && f.t < 60 ? g : f.y > .08 && f.y < .5 && f.t > 46 && f.t < 76 ? ['#7d100d', K.tail] : [G, K.trim]; return f.y > .3 && f.y < .8 ? g : [f.over ? '#d9d9d4' : c, K.trim]; } }, Math.min(1, lod)); b.text = [0, 0];
  if (lod === 0) { const T = '#1b1d20', S = '#c9ccce'; for (const q of [-1, 1]) { for (const z of [4.35, 2.1, .55, -1, -2.5, -4.1]) b.box(.03, 1.42, .07, T, K.trim, q * (hw - .008), 1.86, z); b.box(.12, .42, .2, T, K.trim, q * (hw + .2), 2.1, L / 2 + .06); b.box(.28, .04, .04, T, K.trim, q * (hw + .06), 2.34, L / 2 + .02); } for (const z of [4.85, .95]) for (const e of [0, .6, 1.2]) b.box(.03, 2.1, e === .6 ? .02 : .04, S, K.trim, -hw, 1.5, z - e); b.box(1.5, .26, 3, '#c9cac6', K.trim, 0, H + .1, -1.2); }
  b.label(A.bus, 1.55, .24, K.sign, 0, 2.77, L / 2 - .02, 0, -.12); b.label(A.side, 2.9, .4, K.sign, hw + .014, .8, 1.35, Math.PI / 2); b.label(A.side, 2, .275, K.sign, -hw - .014, .8, 1.7, -Math.PI / 2); b.plate(.55, L / 2 + .012, 0); b.plate(.62, -L / 2 - .012, Math.PI); return b.done();
}
// ---- two and three wheels ----
const TW = '#a6abb0', T = '#1b1d20', W1 = '#fff';
function wheel2(b, z, R, front, lod, w = .1) { b.wheel(.0001, R, z, R, w, front, lod ? 1 : 2, TW, 5); b.wheel(-.0001, R, z, R, w, front, 1, TW); }
function person(b, lod, { hip = [0, .82, -.22], lean = .18, hand = [.3, .98, .42], foot = [.2, .3, .12], knee = [.2, .68, .28], helmet = '#e9e9e6' }) {
  const seg = lod ? 5 : 9, [, hy, hz] = hip, sh = [0, hy + .5, hz + lean + .08], cloth = '#23262d', skin = '#a87850';
  b.bar([0, hy - .02, hz], [0, hy + .3, hz + lean * .6], .15, W1, K.jacket, seg, .18); b.bar([0, hy + .3, hz + lean * .6], [0, sh[1] + .03, sh[2]], .18, W1, K.jacket, seg, .12); if (!lod) { b.ball(.17, cloth, K.matt, 0, hy - .02, hz, 1.05, .75, 1.05, 8, 5); for (const q of [-1, 1]) b.ball(.085, W1, K.jacket, q * .17, sh[1] - .02, sh[2], 1, 1, 1, 7, 5); }
  b.ball(.14, helmet, K.trim, 0, sh[1] + .24, sh[2] + .06, .92, 1.02, 1.1, lod ? 6 : 12, lod ? 5 : 9); if (!lod) { b.ball(.128, '#0c1114', K.dark, 0, sh[1] + .245, sh[2] + .1, .92, .5, 1.03, 10, 6); b.bar([0, sh[1], sh[2]], [0, sh[1] + .14, sh[2] + .04], .055, skin, K.matt, 6); }
  for (const q of [-1, 1]) { const S = [q * .19, sh[1] - .03, sh[2]], E = [q * .3, hy + .22, (sh[2] + hand[2]) / 2 - .02], H = [q * hand[0], hand[1], hand[2]], n = lod ? 4 : 7; b.bar(S, E, .058, W1, K.jacket, n, .05); b.bar(E, H, .048, W1, K.jacket, n, .04); if (!lod) { b.ball(.05, W1, K.jacket, ...E, 1, 1, 1, 6, 4); b.ball(.045, skin, K.matt, ...H, 1, 1, 1, 6, 4); }
    const N = [q * knee[0], knee[1], knee[2]], F = [q * foot[0], foot[1], foot[2]]; b.bar([q * .1, hy - .02, hz], N, .085, cloth, K.matt, n, .062); b.bar(N, F, .06, cloth, K.matt, n, .045); if (!lod) { b.ball(.063, cloth, K.matt, ...N, 1, 1, 1, 7, 5); b.box(.09, .07, .24, '#15161a', K.matt, F[0], F[1] - .04, F[2] + .06); } }
}
function moped(lod, rider, b = new Builder(), dx = 0) {      // step-through scooter
  const p0 = b.p.length, s0 = b.s.length, R = .235, ball = (r, c, k, x, y, z, a, d, e) => b.ball(r, c, k, x, y, z, a, d, e, lod ? 6 : 12, lod ? 4 : 8); wheel2(b, .62, R, true, lod, .11); wheel2(b, -.6, R, false, lod, .11);
  b.bar([0, .26, .62], [0, .98, .38], .03, T, K.trim, 6); ball(.24, W1, K.paint, 0, .62, .42, .8, 1.45, .32); ball(.13, W1, K.paint, 0, .45, .64, .7, .55, 1.5); ball(.15, W1, K.paint, 0, .98, .44, .95, .8, .8); b.box(.3, .06, .52, T, K.trim, 0, .3, .12); ball(.3, W1, K.paint, 0, .52, -.42, .62, .72, 1.25); b.box(.2, .3, .5, T, K.matt, 0, .36, -.3);
  ball(.2, '#141518', K.matt, 0, .75, -.32, .8, .35, 1.75); b.bar([-.33, 1, .33], [.33, 1, .33], .018, T, K.trim, 5); ball(.07, '#e6ecef', K.head, 0, .98, .56, 1.1, .9, .5); b.box(.16, .07, .04, '#8c1310', K.tail, 0, .62, -.79); b.plate(.47, -.8, Math.PI, .2, .2); b.bar([-.14, .27, -.2], [-.16, .32, -.74], .04, '#777b80', K.metal, 7);
  if (!lod) for (const q of [-1, 1]) { b.bar([q * .24, 1, .34], [q * .28, 1.16, .33], .008, T); b.ball(.055, T, K.trim, q * .29, 1.19, .33, 1, .8, .3, 7, 4); }
  if (rider) person(b, lod, { hand: [.3, 1.02, .32], foot: [.13, .37, .2], knee: [.17, .72, .22], hip: [0, .84, -.3], lean: .12 }); if (dx) { for (let i = p0; i < b.p.length; i += 3) b.p[i] += dx; for (let i = s0; i < b.s.length; i += 4) b.s[i] += dx; } return b;
}
function motorbike(lod) {
  const b = new Builder(), R = .3, ball = (r, c, k, x, y, z, a, d, e) => b.ball(r, c, k, x, y, z, a, d, e, lod ? 6 : 12, lod ? 4 : 8); wheel2(b, .68, R, true, lod); wheel2(b, -.65, R, false, lod, .12);
  for (const q of [-1, 1]) { b.bar([q * .075, R, .68], [q * .075, .98, .4], .024, TW, K.metal, 6); b.bar([q * .09, R, -.65], [q * .06, .46, -.1], .022, T, K.trim, 4); } ball(.19, W1, K.paint, 0, .84, .1, .78, .75, 1.55); ball(.13, W1, K.paint, 0, .62, .68, .55, .3, 1.7); ball(.15, W1, K.paint, 0, .76, -.62, .65, .5, 1.6); b.box(.24, .34, .42, '#4a4d52', K.trim, 0, .47, .08); if (!lod) for (let i = 0; i < 4; i++) b.box(.3, .015, .2, '#7b8086', K.metal, 0, .5 + i * .05, .14);
  ball(.17, '#141518', K.matt, 0, .84, -.32, .85, .38, 2); b.bar([-.36, 1.02, .34], [.36, 1.02, .34], .016, T, K.trim, 5); ball(.095, '#e6ecef', K.head, 0, .88, .52, 1, 1, .55); b.box(.16, .06, .05, '#8c1310', K.tail, 0, .78, -.88); b.plate(.62, -.91, Math.PI, .2, .2); b.bar([-.13, .32, .1], [-.16, .4, -.75], .04, TW, K.metal, 7);
  person(b, lod, { helmet: '#1c1e22', hand: [.33, 1.05, .3], foot: [.17, .36, -.02], knee: [.21, .7, .2], hip: [0, .92, -.32], lean: .2 }); return b.done();
}
function trike(lod) {                // three-wheeled cargo motorbike
  const b = new Builder(), R = .28; wheel2(b, 1.2, R, true, lod, .11); for (const q of [-1, 1]) { b.wheel(q * .56, R, -.82, R, .13, false, 2 - Math.min(1, lod), TW); b.bar([q * .075, R, 1.2], [q * .075, .98, .94], .024, TW, K.metal, 5); }
  b.ball(.19, W1, K.paint, 0, .82, .62, .8, .75, 1.5, 9, 6); b.ball(.13, W1, K.paint, 0, .6, 1.2, .55, .3, 1.7, 8, 5); b.box(.26, .34, .44, '#4a4d52', K.trim, 0, .46, .6); b.ball(.17, '#141518', K.matt, 0, .84, .2, .9, .38, 1.6, 8, 5); b.box(.1, .1, 1.7, T, K.trim, 0, .4, -.2); b.bar([-.36, 1, .86], [.36, 1, .86], .016, T); b.ball(.095, '#e6ecef', K.head, 0, .86, 1.05, 1, 1, .55, 8, 5);
  b.box(1.24, .05, 1.62, '#6d5a42', K.matt, 0, .62, -.85); for (const q of [-1, 1]) { b.box(.035, .34, 1.62, W1, K.paint, q * .62, .8, -.85); if (!lod) for (let i = 0; i < 4; i++) b.box(.02, .34, .05, T, K.trim, q * .645, .8, -.2 - i * .43); b.box(.12, .08, .03, '#8c1310', K.tail, q * .5, .55, -1.68); b.box(.34, .03, .34, T, K.trim, q * .56, .57, -.82); } b.box(1.24, .34, .035, W1, K.paint, 0, .8, -.04); b.box(1.24, .34, .035, W1, K.paint, 0, .8, -1.66); b.plate(.45, -1.69, Math.PI, 0, .24);
  for (const [c, w, h, l, x, z] of [['#b58a55', .4, .34, .5, -.32, -.5], ['#c79a62', .44, .3, .46, .2, -.42], ['#5d7f4c', .5, .26, .5, -.25, -1.2], ['#a8784a', .42, .42, .42, .3, -1.05]]) b.box(w, h, l, c, K.matt, x, .65 + h / 2, z);
  person(b, lod, { hip: [0, .92, .2], hand: [.33, 1.04, .82], foot: [.2, .36, .5], knee: [.22, .72, .68], lean: .16, helmet: '#c98a1e' }); return b.done();
}
function mopedRow(lod) { const b = new Builder(); for (const x of [-1.5, -.72, .05, .8, 1.6]) moped(lod, false, b, x); return b.done(); }

// size and driving manners. wb = distance between axles
export const KINDS = {
  saloon: { w: 1.76, l: 4.35, wb: 2.64, R: .335 }, hatch: { w: 1.74, l: 3.98, wb: 2.48, R: .33 }, suv: { w: 1.86, l: 4.45, wb: 2.69, R: .38 }, van: { w: 1.84, l: 4.45, wb: 2.76, R: .335 },
  bus: { w: 2.5, l: 11.8, wb: 6.1, R: .48, big: true }, trike: { w: 1.3, l: 3.2, wb: 2, R: .28, slow: true }, moped: { w: .7, l: 1.75, wb: 1.2, R: .235, bike: true }, motorbike: { w: .75, l: 2, wb: 1.33, R: .3, bike: true },
};
export function geometry(kind, lod) { return kind === 'bus' ? bus(lod) : kind === 'trike' ? trike(lod) : kind === 'moped' ? moped(lod, true).done() : kind === 'motorbike' ? motorbike(lod) : kind === 'mopeds' ? mopedRow(lod) : kind === 'covered' ? covered(lod) : car(kind, lod); }
