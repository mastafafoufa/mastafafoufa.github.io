// Shared by medina, unitednations, marche, casaport and twincenter: a small mason that lays coloured quads into one mesh.
import * as THREE from 'three';
import { canvasTexture, feed, rng, myTurn } from '../../engine/lib.js';
import { pixels } from '../../engine/pixels.js';
import { spare } from '../../engine/level.js';

const linear = new Map(), rgb = c => { let v = linear.get(c); if (!v) { const k = new THREE.Color(c); linear.set(c, v = [k.r * 255, k.g * 255, k.b * 255]); } return v; };
export const TAU = Math.PI * 2;
// The scanned surfaces (assets/port/) and how many metres one picture covers.
export const SURF = { plaster: 0, rampart: 1, rubble: 2, ashlar: 3, planks: 4, paving: 5 }; const SIZE = [4, 3.4, 2.7, 2.5, 2.6, 2.6];

// Pieces are laid in a local frame set by at(x, y, z, heading): +z = out of the wall, +x = to the right when you look at it, y up.
export class Mason {
  constructor(cx, cz) { this.cx = cx; this.cz = cz; this.nv = this.ni = 0; this._room(512); this.i = new Uint32Array(1024); this.l = 0; this.at(cx, 0, cz, 0); }
  on(layer) { this.l = layer; return this; }      // which surface the next pieces are made of (see SURF)
  at(x, y, z, h = 0) { this.x = x; this.y = y; this.z = z; this.s = Math.sin(h); this.k = Math.cos(h); return this; }
  _room(n) { for (const [k, T, w] of [['p', Float32Array, 3], ['n', Float32Array, 3], ['c', Uint8Array, 3], ['u', Float32Array, 2], ['w', Uint8Array, 2]]) { const a = new T(n * w); if (this[k]) a.set(this[k]); this[k] = a; } this.cap = n; }
  vert(x, y, z, nx, ny, nz, c, u, w, sh = 1) { const i = this.nv++; if (i >= this.cap) this._room(this.cap * 2); const a = i * 3; this.p[a] = x; this.p[a + 1] = y; this.p[a + 2] = z; this.n[a] = nx; this.n[a + 1] = ny; this.n[a + 2] = nz; for (let k = 0; k < 3; k++) this.c[a + k] = Math.min(255, c[k] * sh + .5); this.u[i * 2] = u; this.u[i * 2 + 1] = w; this.w[i * 2] = this.l; }
  tri(a, b, c) { if (this.ni + 3 > this.i.length) { const q = new Uint32Array(this.i.length * 2); q.set(this.i); this.i = q; } this.i[this.ni++] = a; this.i[this.ni++] = b; this.i[this.ni++] = c; }
  // stand in the middle of a wall from a to b (see `clockwise`), looking out. Returns its length.
  edge(a, b, y = 0) { const dx = b[0] - a[0], dz = b[1] - a[1]; this.at((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, Math.atan2(dz, -dx)); return Math.hypot(dx, dz); }
  _v(v, nx, ny, nz, c, u, w, sh) { this.vert(v[0] * this.k + v[2] * this.s + this.x - this.cx, v[1] + this.y, -v[0] * this.s + v[2] * this.k + this.z - this.cz, nx * this.k + nz * this.s, ny, -nx * this.s + nz * this.k, c, u, w, sh); }
  // sh: brightness of each corner, for soft shade in deep places. corners anticlockwise seen from the front: bottom left, bottom right, top right, top left. uv [u0,v0,u1,v1], or metres/4 when left out. ns: a normal per corner for round things.
  quad(a, b, c, d, col, uv, ns, sh) {
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], g = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let x = e[1] * f[2] - e[2] * f[1] + f[1] * g[2] - f[2] * g[1], y = e[2] * f[0] - e[0] * f[2] + f[2] * g[0] - f[0] * g[2], z = e[0] * f[1] - e[1] * f[0] + f[0] * g[1] - f[1] * g[0]; const l = Math.hypot(x, y, z); if (l < 1e-7) return this; x /= l; y /= l; z /= l;
    const o = this.nv, k = rgb(col), q = [a, b, c, d], flat = Math.abs(y) > .7, side = Math.abs(x) > Math.abs(z);
    for (let i = 0; i < 4; i++) { const v = q[i], m = ns ? ns[i] : null, t = SIZE[this.l]; this._v(v, m ? m[0] : x, m ? m[1] : y, m ? m[2] : z, k, uv ? uv[i === 0 || i === 3 ? 0 : 2] : (side && !flat ? v[2] : v[0] + this.x * .37) / t, uv ? uv[i < 2 ? 1 : 3] : (flat ? v[2] : v[1] + this.y) / t, sh ? sh[i] : 1); }
    const same = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 1e-5; if (!same(a, b)) this.tri(o, o + 1, o + 2); if (!same(c, d)) this.tri(o, o + 2, o + 3); return this;      // tips of domes and cones need one triangle, not two
  }
  // a flat upright panel facing out
  panel(x, y, w, h, z, col, uv) { return this.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], col, uv); }
  // box standing at y, centred on x,z. top:0 leaves the lid off, bottom:1 adds an underside
  box(x, y, z, w, h, l, col, { top = 1, bottom = 0, back = 1, lid = col } = {}) {
    const a = x - w / 2, b = x + w / 2, c = z - l / 2, d = z + l / 2, t = y + h;
    this.quad([a, y, d], [b, y, d], [b, t, d], [a, t, d], col); this.quad([b, y, d], [b, y, c], [b, t, c], [b, t, d], col); this.quad([a, y, c], [a, y, d], [a, t, d], [a, t, c], col);
    if (back) this.quad([b, y, c], [a, y, c], [a, t, c], [b, t, c], col);
    if (top) this.quad([a, t, d], [b, t, d], [b, t, c], [a, t, c], lid); if (bottom) this.quad([a, y, c], [b, y, c], [b, y, d], [a, y, d], col); return this;
  }
  // round body from a profile [[radius, y], ...] going up; flat:1 gives facets
  lathe(x, z, prof, n, col, { flat = 0, turn = 0, uv } = {}) {
    for (let j = 0; j + 1 < prof.length; j++) { const [r0, y0] = prof[j], [r1, y1] = prof[j + 1], L = Math.hypot(r1 - r0, y1 - y0) || 1, ny = (r0 - r1) / L, nr = (y1 - y0) / L, c = Array.isArray(col) ? col[j % col.length] : col;
      for (let i = 0; i < n; i++) { const a = turn + i / n * TAU, b = turn + (i + 1) / n * TAU, sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b), A = [sa * nr, ny, ca * nr], B = [sb * nr, ny, cb * nr];
        this.quad([x + sa * r0, y0, z + ca * r0], [x + sb * r0, y0, z + cb * r0], [x + sb * r1, y1, z + cb * r1], [x + sa * r1, y1, z + ca * r1], c, uv && [i * uv, y0 / 4, (i + 1) * uv, y1 / 4], flat ? null : [A, B, B, A]); } }
    return this;
  }
  // a bar between two points with n sides
  bar(p, q, r, col, n = 4, r1 = r) {
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], L = Math.hypot(...d) || 1; for (let i = 0; i < 3; i++) d[i] /= L;
    const u = Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0]; let a = [u[1] * d[2] - u[2] * d[1], u[2] * d[0] - u[0] * d[2], u[0] * d[1] - u[1] * d[0]]; const l = Math.hypot(...a); a = a.map(v => v / l); const b = [d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0]];
    const at = (o, t, r) => [0, 1, 2].map(i => o[i] + (a[i] * Math.cos(t) + b[i] * Math.sin(t)) * r), nm = t => [0, 1, 2].map(i => a[i] * Math.cos(t) + b[i] * Math.sin(t));
    for (let i = 0; i < n; i++) { const s = (i + .5) / n * TAU, t = (i + 1.5) / n * TAU, A = nm(s), B = nm(t); this.quad(at(p, s, r), at(p, t, r), at(q, t, r1), at(q, s, r1), col, null, n > 4 ? [A, B, B, A] : null); } return this;
  }
  // flat lid over a ring of world points (frame ignored); up = -1 makes a ceiling
  lid(ring, y, col, up = 1, holes = []) {
    const scale = SIZE[this.l], hv = holes.map(h => h.map(p => new THREE.Vector2(p[0], p[1]))), v = ring.map(p => new THREE.Vector2(p[0], p[1])), k = rgb(col), o = this.nv; const all = [...ring, ...holes.flat()]; for (const p of all) this.vert(p[0] - this.cx, y, p[1] - this.cz, 0, up, 0, k, p[0] / scale, p[1] / scale);
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(v, hv)) { const [A, B, C] = [all[a], all[b], all[c]], cw = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0; if (cw === up > 0) this.tri(o + a, o + c, o + b); else this.tri(o + a, o + b, o + c); } return this;
  }
  // walls round a ring of world points, with a lid
  prism(ring, y0, y1, col, { lid = col, uv } = {}) { const r = clockwise(ring); r.forEach((a, i) => { const L = this.edge(a, r[(i + 1) % r.length]); this.panel(0, y0, L, y1 - y0, 0, col, uv && [0, y0 / uv[1], Math.max(1, Math.round(L / uv[0])), y1 / uv[1]]); }); if (lid !== null) this.lid(r, y1, lid); return this; }
  // wall of width w and height h with an opening. prof = half outline [[halfwidth, y], ...] from the floor to the crown (0, top). depth: how thick; back:1 = also seen from behind
  arch(x, y, w, h, prof, depth, col, { back = 0, reveal = col, trim, trimW = .3, z = 0 } = {}) {
    const n = prof.length, top = prof[n - 1][1], face = (s, zz) => { for (let i = 0; i + 1 < n; i++) { const [a, ya] = prof[i], [b, yb] = prof[i + 1]; if (yb - ya < 1e-4) continue;
      for (const m of [-1, 1]) { const q = [[x + m * w / 2, y + ya, zz], [x + m * a, y + ya, zz], [x + m * b, y + yb, zz], [x + m * w / 2, y + yb, zz]]; if (m * s > 0) q.reverse(); this.quad(...q, col); } }
      const q = [[x - w / 2, y + top, zz], [x + w / 2, y + top, zz], [x + w / 2, y + h, zz], [x - w / 2, y + h, zz]]; if (s < 0) q.reverse(); if (h - top > .01) this.quad(...q, col); };
    face(1, z); if (back) face(-1, z - depth);
    for (let i = 0; i + 1 < n; i++) { const [a, ya] = prof[i], [b, yb] = prof[i + 1]; this.quad([x - a, y + ya, z], [x - a, y + ya, z - depth], [x - b, y + yb, z - depth], [x - b, y + yb, z], reveal, null, null, [.95, .6, .6, .95]); this.quad([x + a, y + ya, z - depth], [x + a, y + ya, z], [x + b, y + yb, z], [x + b, y + yb, z - depth], reveal, null, null, [.6, .95, .95, .6]); }
    if (trim !== undefined) for (const f of back ? [1, -1] : [1]) this.band(x, y, prof, trimW, f > 0 ? z + .05 : z - depth - .05, trim, f);
    return this;
  }
  // a flat moulding that follows an opening
  band(x, y, prof, w, z, col, f = 1) { const top = prof[prof.length - 1][1], r = Math.max(...prof.map(p => p[0])), cy = top - r, o = prof.map(([a, b]) => { if (b <= cy) return [a + w, b]; const l = Math.hypot(a, b - cy) || 1; return [a + a / l * w, b + (b - cy) / l * w]; });
    for (let i = 0; i + 1 < prof.length; i++) for (const m of [-1, 1]) { const q = [[x + m * o[i][0], y + o[i][1], z], [x + m * prof[i][0], y + prof[i][1], z], [x + m * prof[i + 1][0], y + prof[i + 1][1], z], [x + m * o[i + 1][0], y + o[i + 1][1], z]]; if (m * f > 0) q.reverse(); this.quad(...q, col); } return this; }
  // a lamp at a place in the local frame, for shine()
  lamp(list, x, y, z, power = 1, reach = 6) { list.push([x * this.k + z * this.s + this.x - this.cx, y + this.y, -x * this.s + z * this.k + this.z - this.cz, power, reach]); return this; }
  // Works out how much lamplight falls on every corner. The material adds it after dark, so hundreds of lamps cost nothing while riding.
  async shine(lamps) {
    const C = 8, grid = new Map(), key = (a, b) => a * 4099 + b; for (const l of lamps) for (let a = Math.floor((l[0] - l[4]) / C); a <= Math.floor((l[0] + l[4]) / C); a++) for (let b = Math.floor((l[2] - l[4]) / C); b <= Math.floor((l[2] + l[4]) / C); b++) { const k = key(a, b); grid.has(k) ? grid.get(k).push(l) : grid.set(k, [l]); }
    for (let i = 0; i < this.nv; i++) { if (i % 1500 === 1499) await breathe(); const a = i * 3, x = this.p[a], y = this.p[a + 1], z = this.p[a + 2], near = grid.get(key(Math.floor(x / C), Math.floor(z / C))); if (!near) continue; let s = 0;
      for (const l of near) { const u = l[0] - x, v = l[1] - y, w = l[2] - z, d = Math.sqrt(u * u + v * v + w * w); if (d >= l[4]) continue; const f = 1 - d / l[4], c = (u * this.n[a] + v * this.n[a + 1] + w * this.n[a + 2]) / (d + .01); s += l[3] * f * f * Math.max(.12, .3 + .7 * c); } this.w[i * 2 + 1] = Math.min(255, s * 100); } return this;
  }
  get tris() { return this.ni / 3; }
  mesh(material, { cast = 0, receive = 1 } = {}) {
    const g = new THREE.BufferGeometry(), n = this.nv, put = (k, a, w, norm) => g.setAttribute(k, new THREE.BufferAttribute(a.slice(0, n * w), w, norm)); put('position', this.p, 3); put('normal', this.n, 3); put('color', this.c, 3, true); put('uv', this.u, 2); if (material.userData.layers) put('layer', this.w, 2); g.setIndex(new THREE.BufferAttribute(this.i.slice(0, this.ni), 1)); this.p = this.n = this.c = this.u = this.w = this.i = null;
    const m = new THREE.Mesh(g, material); m.position.set(this.cx, 0, this.cz); m.castShadow = !!cast; m.receiveShadow = !!receive; m.updateMatrix(); m.matrixAutoUpdate = false; return m;
  }
}

// A ring as [x,z] points, turned so that the outside is on the left when you walk along it on the map (what edge() expects).
export const points = r => { const o = []; for (let i = 0; i < r.length; i += 2) o.push([r[i], r[i + 1]]); return o; };
export const clockwise = r => { let a = 0; r.forEach((p, i) => { const q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; }); return a > 0 ? r : [...r].reverse(); };
// Move every side of a ring inwards by d (outwards when negative).
export function inset(ring, d) {
  const r = clockwise(ring), n = r.length, off = r.map((a, i) => { const b = r[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); return [a[0] - dz / L * d, a[1] + dx / L * d, dx / L, dz / L]; });
  return r.map((p, i) => { const a = off[(i + n - 1) % n], b = off[i], k = a[2] * b[3] - a[3] * b[2]; if (Math.abs(k) < .05) return [b[0], b[1]]; const t = ((b[0] - a[0]) * b[3] - (b[1] - a[1]) * b[2]) / k; return [a[0] + a[2] * t, a[1] + a[3] * t]; });
}
export const round = (w, spring, n = 8) => { const r = w / 2, o = [[r, 0], [r, spring]]; for (let i = 1; i <= n; i++) o.push([r * Math.cos(i / n * Math.PI / 2), spring + r * Math.sin(i / n * Math.PI / 2)]); o[o.length - 1][0] = 0; return o; };
// Moroccan horseshoe arch: the curve starts below its centre, so it is wider than the doorway.
export const horseshoe = (w, spring, n = 12) => { const R = w / 2 * 1.13, a0 = -Math.acos(1 / 1.13), o = [[w / 2, 0]], cy = spring + R * Math.sin(-a0); for (let i = 0; i <= n; i++) { const a = a0 + (Math.PI / 2 - a0) * i / n; o.push([Math.max(0, R * Math.cos(a)), cy + R * Math.sin(a) * (1 + .1 * i / n)]); } o[o.length - 1][0] = 0; return o; };
export const square = (w, h) => [[w / 2, 0], [w / 2, h], [0, h]];

// ---- materials every one of the five shares ----
let kit = null;
export function materials(ctx) {
  if (kit) return kit;
  const r = rng(77);
  // 8 x 8 panes of glass: sky above, city below, thin bars between. Each pane is one unit of 1/8.
  const lit = Array.from({ length: 64 }, () => r()), panes = night => (g, w, h) => { const p = w / 8; g.fillStyle = night ? '#000' : '#26343d'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 64; i++) { const x = i % 8 * p, y = (i >> 3) * p, q = lit[i]; if (night) { if (q > .45) { g.fillStyle = q > .85 ? '#fff0c8' : q > .65 ? '#f4c67c' : '#7d5f38'; g.fillRect(x + 2, y + 2, p - 4, p - 4); } continue; }
      const a = g.createLinearGradient(x, y, x + p * .3, y + p); a.addColorStop(0, `hsl(${203 + q * 8},${20 + q * 10}%,${46 + q * 18}%)`); a.addColorStop(1, `hsl(${200 + q * 12},16%,${18 + q * 12}%)`); g.fillStyle = a; g.fillRect(x + 1.5, y + 1.5, p - 3, p - 3); if (q > .7) { g.fillStyle = 'rgba(255,255,255,.10)'; g.beginPath(); g.moveTo(x + p * .2, y + p - 2); g.lineTo(x + p * .6, y + 2); g.lineTo(x + p * .85, y + 2); g.lineTo(x + p * .45, y + p - 2); g.fill(); } } };
  const wall = surfaces(ctx);
  const glass = new THREE.MeshStandardMaterial({ vertexColors: true, map: canvasTexture(512, 512, panes(0), { repeat: 1 }), emissiveMap: canvasTexture(256, 256, panes(1), { repeat: 1 }), emissive: 0xffffff, emissiveIntensity: 0, roughness: .16, metalness: .25 });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true }); let was = -1;
  { const g = new THREE.PlaneGeometry(), one = m => { const o = new THREE.Mesh(g, m); o.castShadow = ctx.quality.shadows; return o; }; for (const [k, n] of [['color', 3], ['layer', 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(4 * n).fill(1), n)); ctx.prepare(one(wall), one(glass)); }      // the first landmark you ride up to would stop the picture for 0.15 s
  return kit = { wall, glass, glow,
    // a printed sheet: signs, carpets, screens. shine = how bright at night
    sheet(w, h, draw, { shine = .7, day = 0, cut = 0, repeat = 0 } = {}) { const k = ctx.quality.level === 'low' ? .7 : 1, map = canvasTexture(Math.round(w * k), Math.round(h * k), g => { g.scale(k, k); draw(g, w, h); }, { repeat }), m = new THREE.MeshStandardMaterial({ map, vertexColors: true, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: day, roughness: .75, alphaTest: cut, side: cut ? THREE.DoubleSide : THREE.FrontSide }); (kit.sheets ||= []).push([m, day, shine]); was = -1; return m; },
    night(v = 0) { if (v === was) return; was = v; wall.userData.dark.value = v; glass.emissiveIntensity = v * .9; glow.color.setScalar(.62 + v * 1.7); for (const [m, a, b] of kit.sheets || []) m.emissiveIntensity = a + (b - a) * v; } };
}
// One material for all masonry, timber and paving. Every corner says which scan it wants, so a whole landmark stays one draw call.
// On top of the scans: rain streaks under ledges, dust and splashes at the foot, all fixed in the world so that no two walls match.
function surfaces(ctx) {
  const n = 6, stand = v => { const t = new THREE.DataArrayTexture(new Uint8Array(n * 4).map((_, i) => v[i % 4]), 1, 1, n); t.needsUpdate = true; return t; };
  const U = { dark: { value: 0 }, sCol: { value: stand([128, 128, 128, 255]) }, sRel: { value: stand([128, 128, 215, 255]) } }; U.sCol.value.colorSpace = THREE.SRGBColorSpace;
  const load = async (name, srgb) => { const at = new URL('assets/port/' + name, ctx.engine), { width: N, data: d } = await pixels(at, 0, ctx.quality.level === 'low' ? 512 : 1024);
    const t = new THREE.DataArrayTexture(d, N, N, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  let asked = 0; const fetchAll = () => asked++ || Promise.all([load('colour.webp', 1), load('relief.webp', 0)]).then(async ([a, b]) => { await feed(ctx, a); await feed(ctx, b); U.sCol.value = spare(ctx, a); U.sRel.value = spare(ctx, b); }, e => console.error('[landmark surfaces]', e));
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }); m.userData.layers = 1; m.userData.load = fetchAll; m.userData.dark = U.dark;
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 layer; varying vec3 vS, vP, vN; varying float vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = vec3(uv, layer.x); vG = layer.y * .01; vP = (modelMatrix * vec4(position, 1.)).xyz; vN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform mediump sampler2DArray sCol, sRel; varying vec3 vS, vP, vN; varying float vG; uniform float dark; vec3 rel; float wear;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float ly = floor(vS.z + .5); rel = texture(sRel, vec3(vS.xy, ly)).rgb; vec3 tx = texture(sCol, vec3(vS.xy, ly)).rgb * 4.67;
      float up = abs(vN.y), along = dot(vP.xz, vec2(vN.z, -vN.x)), blot = texture(sCol, vec3(vP.xz * .045 + vP.y * .03, 1.)).g * 4.67, drip = texture(sCol, vec3(along * .19, vP.y * .021 + .3, 1.)).g * 4.67;
      wear = up > .6 ? 0. : smoothstep(.95, .45, drip) * .5; float foot = up > .6 ? 0. : 1. - smoothstep(.1, 1.1 + blot * .7, vP.y);
      diffuseColor.rgb *= mix(vec3(1.), tx, .92) * mix(.88, 1.08, clamp(blot, 0., 1.4) / 1.4) * mix(vec3(1.), vec3(.66, .61, .54), clamp(wear + foot * .6, 0., 1.)) * (1. - .4 * (up > .6 ? 0. : 1. - smoothstep(.1, .45, vP.y)));`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1., .67, .36) * vG * dark * .85;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * clamp(rel.b + wear * .15, .08, 1.);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vS.xy), s1 = dFdy(vS.xy); vec3 a = cross(q1, normal), b = cross(normal, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float k = max(dot(T, T), dot(B, B));
        if (k > 0.) { vec2 sl = (rel.rg - .502) * 2.; k = inversesqrt(k); normal = normalize(normal + (T * sl.x + B * sl.y) * k * 1.15); } }`); };
  return m;
}
// Glass panel measured in panes of about w x h metres; shifted so that neighbours light up differently.
export const panes = (L, H, w = 1.5, h = 1.5, seed = 0) => { const u = seed * 3 % 8 / 8, v = seed * 5 % 8 / 8; return [u, v, u + Math.max(1, Math.round(L / w)) / 8, v + Math.max(1, Math.round(H / h)) / 8]; };

// One storey of wall with a row of openings: { n, w, sill, top, arch, depth }. Glass goes to G, wall to M; the frame must already be set (edge()).
let seed = 0;
export function storey(M, G, L, y, H, col, o) {
  const n = o.n ?? Math.max(1, Math.round(L / o.bay)), step = L / n, d = o.depth ?? .25;
  for (let i = 0; i < n; i++) { const x = -L / 2 + (i + .5) * step, w = Math.min(o.w, step - .3); if (o.skip?.(i, n, x)) { M.panel(x, y, step, H, 0, col); continue; }
    if (o.sill > 0) M.panel(x, y, step, o.sill, 0, col);
    const h = o.top - o.sill, prof = o.arch === 'horseshoe' ? horseshoe(w, h - w * .64, 7) : o.arch ? round(w, h - w / 2, 5) : square(w, h), t = prof[prof.length - 1][1];
    M.arch(x, y + o.sill, step, H - o.sill, prof, d, col, { reveal: o.reveal ?? col, trim: o.trim, trimW: o.trimW ?? .14 });
    if (o.sill > 0) M.quad([x - w / 2, y + o.sill, 0], [x + w / 2, y + o.sill, 0], [x + w / 2, y + o.sill, -d], [x - w / 2, y + o.sill, -d], o.reveal ?? col);
    if (o.shop) o.shop(x, y + o.sill, w * (o.arch === 'horseshoe' ? 1.13 : 1), t, -d + .01, i); else G.panel(x, y + o.sill, w * (o.arch === 'horseshoe' ? 1.13 : 1), t, -d + .01, o.glass ?? 0xffffff, panes(w, t, o.pw ?? w / 2, o.ph ?? 1.1, seed++));
    o.each?.(x, i, n, step); }
}
// Work in small steps: call between pieces, and it hands over to the next frame once this one has given 3 ms.
let slice = 0;
// Paints a shop seen from the street into a w x h box of a sheet: shelves of goods in warm light, a counter, somebody's lamp.
export function shopWindow(g, x, y, w, h, tint, r) {
  const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, '#5a4630'); q.addColorStop(.5, '#4a3a2a'); q.addColorStop(1, '#1f1914'); g.fillStyle = q; g.fillRect(x, y, w, h); g.fillStyle = tint; g.globalAlpha = .22; g.fillRect(x, y, w, h * .7); g.globalAlpha = 1;
  for (let s = 0; s < 4; s++) { const v = y + h * (.2 + s * .15); let u = x + w * .06; while (u < x + w * .92) { const a = w * (.014 + r() * r() * .1), b = h * (.035 + r() * .08); if (r() < .16) { u += a; continue; } g.fillStyle = `hsl(${[28, 38, 12, 95, 200, 45][r() * 6 | 0] + r() * 14 | 0},${14 + r() * 34 | 0}%,${26 + r() * 32 | 0}%)`; if (r() < .5) { const n = Math.max(1, Math.round(a / (b * .8))); for (let i = 0; i < n; i++) { g.beginPath(); g.arc(u + (i + .5) * a / n, v - b * .42, b * .42, 0, 7); g.fill(); } } else { g.fillRect(u, v - b, a, b); g.fillStyle = 'rgba(255,240,205,.25)'; g.fillRect(u, v - b, a * .3, b); } u += a + w * .008; } g.fillStyle = '#7a5a38'; g.fillRect(x + w * .04, v, w * .92, h * .014); g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x + w * .04, v + h * .014, w * .92, h * .022); }
  for (const u of [.25, .5, .75]) { const c = x + w * u, k = g.createRadialGradient(c, y + h * .04, 0, c, y + h * .04, w * .22); k.addColorStop(0, 'rgba(255,225,165,.95)'); k.addColorStop(.12, 'rgba(255,205,130,.5)'); k.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = k; g.fillRect(x, y, w, h * .5); }
  g.fillStyle = '#6b4a2e'; g.fillRect(x + w * .1, y + h * .76, w * .8, h * .24); g.fillStyle = '#8a6440'; g.fillRect(x + w * .08, y + h * .74, w * .84, h * .035); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x, y, w * .035, h); g.fillRect(x + w * .965, y, w * .035, h);
}
export const breathe = async () => { if (performance.now() - slice < 3) return; await myTurn(); slice = performance.now(); };
export const lights = { white: 0xfff3d6, warm: 0xffc470 };
// A landmark in two stages. sketch() -> a few plain meshes, shown from the first moment and whenever you are far off.
// build() -> { always, near }: made in small steps once the rider comes within `start` metres; `near` meshes are only drawn within `reach`, nothing at all beyond `far`.
let line = Promise.resolve();
export function landmark(ctx, { name, x, z, sketch, build, start = 520, reach = 340, far = 1e9 }) {
  const K = materials(ctx), group = (n, list) => { const g = new THREE.Group(); g.name = n; for (const m of list) { if (!ctx.quality.shadows) m.castShadow = false; g.add(m); } return g; };
  const rough = group(name + ':far', sketch()); ctx.scene.add(rough); rough.updateMatrixWorld(true); let state = 0, a = null, b = null, extra = null;
  const make = async () => { slice = performance.now(); K.wall.userData.load(); const o = await build(); a = group(name, o.always); b = group(name + ':near', o.near || []);
    for (const g of [a, b]) { g.updateMatrixWorld(true); for (const m of g.children) for (const t of [m.material.map, m.material.emissiveMap]) if (t) { await ctx.upload(t); await breathe(); } await ctx.renderer.compileAsync(g, ctx.camera, ctx.scene); }
    for (const g of [a, b]) for (const m of [...g.children]) { m.visible = false; } ctx.scene.add(a, b); for (const g of [a, b]) for (const m of g.children) { m.visible = true; await new Promise(r => requestAnimationFrame(r)); }      // one mesh per frame goes to the graphics card
    extra = o.update; state = 2; if (!o.keep) rough.visible = false; else rough.userData.keep = 1; };
  return { update(dt) { K.night(ctx.night || 0); const c = ctx.camera.position, d = Math.hypot(c.x - x, c.z - z), q = ctx.quality.reach; if (!state && Math.min(d, Math.hypot(ctx.rider.x - x, ctx.rider.z - z)) < start * Math.max(.75, q)) { state = 1; line = line.then(make).catch(e => console.error('[landmark ' + name + ']', e)); }
    rough.visible = d < far && (state < 2 || !!rough.userData.keep); if (state === 2) { a.visible = d < far; b.visible = d < reach * q; extra?.(dt); } } };
}
