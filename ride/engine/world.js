// Loads a city and answers questions about it. No drawing here. Format notes: CONTRACT.md
const gunzip = async r => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
const ok = r => { if (!r.ok) throw new Error(`${r.status} ${r.url}`); return r; };
export const KERB = 0.13;
// index.html has asked for the first files before anything else (window.EARLY); each is handed over once. Not with <link rel=preload>: Safari would fetch those twice.
export const fetchOnce = (url, o) => { const k = String(url), p = window.EARLY?.[k]; if (!p) return fetch(url, o); delete window.EARLY[k]; return p.catch(() => fetch(url, o)); };

// Packed files (scripts/ride/pack_world.py): a header, then columns of whole numbers. next() hands out the columns one by one, lines(unit) reads many polylines.
const unpack = async r => {
  const buf = await gunzip(ok(r)), len = new Uint32Array(buf, 0, 1)[0], head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))), b = new Uint8Array(buf, 4 + len); let at = 0, col = 0;
  const next = (Type = Int32Array) => { const [n, w, sum] = head.cols[col++], a = new Type(n); let p = 0;
    for (let i = 0; i < n; i++) { let v = b[at + i]; if (w > 1) v |= b[at + n + i] << 8; if (w > 2) v |= b[at + 2 * n + i] << 16 | b[at + 3 * n + i] << 24; v = v >>> 1 ^ -(v & 1); a[i] = sum ? p += v : v; }
    at += n * w; return a; };
  const lines = (unit, Type = Array) => { const n = next(), first = [next(), 0], step = [next(), 0]; first[1] = next(); step[1] = next(); let o = 0;
    return Array.from(n, (m, i) => { const l = new Type(m * 2); for (const k of [0, 1]) { let v = first[k][i]; l[k] = v / unit; for (let j = 1; j < m; j++) l[2 * j + k] = (v += step[k][o + j - 1]) / unit; } o += m - 1; return l; }); };
  return { head, next, lines };
};

export async function loadWorld(base, onProgress = () => {}) {
  const at = n => new URL('packed/' + n, base);
  let done = 0; const step = v => { onProgress(++done / 3); return v; };
  const image = fetchOnce(at('surface.webp')).then(ok).then(r => r.arrayBuffer()).then(b => createImageBitmap(new Blob([b]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })).then(step);
  const [core, near, img] = await Promise.all([fetchOnce(at('core.bin.gz')).then(unpack).then(step), fetchOnce(at('ground-near.bin.gz')).then(unpack).then(step), image]);
  const world = new World(...parts(core), img); world.addGround(near, 0);
  world.rest = () => fetch(at('ground-far.bin.gz'), { priority: 'low' }).then(unpack).then(g => world.addGround(g, 1));      // the ground further than a few streets away: main.js fetches it when the essentials are in
  return world;
}
// core.bin.gz back into the lists the modules know (CONTRACT.md)
function parts({ head, next, lines }) {
  const { meta, streets, props, units } = head, kind = next(), h = next(), rings = next(), R = lines(10, Float32Array); let o = 0;
  const buildings = { kinds: head.kinds, b: Array.from(kind, (k, i) => { const r = R.slice(o, o += rings[i]); return [k, h[i], r[0], r.slice(1)]; }) };
  const rows = units => { const c = units.map(() => next()); return Array.from(c[0], (_, i) => c.map((q, k) => q[i] / units[k])); };
  streets.nodes = rows([10, 10, 1]); streets.edges = rows([1, 1, 1, 10, 1, 1, 1, 1]); lines(10).forEach((l, i) => streets.edges[i].push(l));
  for (const k in units) props[k] = rows(units[k]);
  const i = next(), j = next(), far = next(), count = next(), s = next(), vn = next(), n = next(), kerbs = next(), kn = next(); let a = 0, b = 0;
  meta.tiles = Array.from(i, (_, t) => { const g = { i: i[t], j: j[t], far: far[t], s: [] }; for (let q = 0; q < count[t]; q++, a++) g.s.push([s[a], 0, vn[a], 0, n[a]]); if (kerbs[t]) g.k = [0, Array.from(kn.subarray(b, b += kerbs[t]))]; return g; });      // s: [surface, first point, points, first index, indices], k: [first point, points of each kerb]
  return [meta, buildings, streets, props];
}

export class World {
  constructor(meta, buildings, streets, props, img) {
    Object.assign(this, { meta, streets, props });
    const [x0, z0, x1, z1] = meta.bounds; this.x0 = x0; this.z0 = z0; this.x1 = x1; this.z1 = z1;
    this.landmarks = meta.landmarks; this.surfaces = meta.surfaces;
    // surface raster, one byte per square metre
    const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(img.width, img.height) : Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const px = g.getImageData(0, 0, img.width, img.height).data; this.w = img.width; this.h = img.height;
    this.raster = new Uint8Array(this.w * this.h); for (let i = 0; i < this.raster.length; i++) this.raster[i] = px[i * 4];
    // buildings: {i, kind, h, ring:Float32Array [x,z,...] clockwise seen from above, holes, landmark, cx, cz, r}
    this.kinds = buildings.kinds;
    this.buildings = buildings.b.map((b, i) => {
      const ring = b[2]; let cx = 0, cz = 0, r = 0; const n = ring.length / 2;
      for (let k = 0; k < n; k++) { cx += ring[2 * k] / n; cz += ring[2 * k + 1] / n; }
      for (let k = 0; k < n; k++) r = Math.max(r, Math.hypot(ring[2 * k] - cx, ring[2 * k + 1] - cz));
      return { i, kind: this.kinds[b[0]], h: b[1] / 10, ring, holes: b[3], landmark: null, cx, cz, r };
    });
    this._walls(); this._tiles();
  }
  // ---- tiles: everything bucketed by where it stands ----
  _tiles() {
    const T = this.meta.tile; this.tiles = []; this.tileMap = new Map();
    const get = (i, j) => { const k = i * 1000 + j; let t = this.tileMap.get(k); if (!t) { t = { i, j, key: i + '_' + j, cx: this.x0 + (i + .5) * T, cz: this.z0 + (j + .5) * T, size: T, ground: null, buildings: [], trees: [], lamps: [], spots: [], parked: [], shops: [], signals: [], crossings: [], edges: [] }; this.tileMap.set(k, t); this.tiles.push(t); } return t; };
    const of = (x, z) => get(Math.floor((x - this.x0) / T), Math.floor((z - this.z0) / T)); this._tileOf = of;
    for (const g of this.meta.tiles) get(g.i, g.j).ground = g;
    for (const b of this.buildings) of(b.cx, b.cz).buildings.push(b);
    for (const k of ['trees', 'lamps', 'spots', 'parked', 'shops', 'signals', 'crossings']) for (const p of this.props[k]) of(p[0], p[1])[k].push(p);
    this.streets.edges.forEach((e, n) => { const p = e[8], m = (p.length >> 2) * 2; of(p[m], p[m + 1]).edges.push(n); });
  }
  tileAt(x, z) { const T = this.meta.tile; return this.tileMap.get(Math.floor((x - this.x0) / T) * 1000 + Math.floor((z - this.z0) / T)); }
  // the ground comes in two parts. groundAt: is it there for this tile, or with a reach in metres for all tiles around it?
  addGround({ next }, far) { const xs = next(Int16Array), zs = next(Int16Array), index = next(); let v = 0, n = 0; for (const g of this.meta.tiles) { if (g.far !== far) continue; for (const s of g.s) { s[1] = v; v += s[2]; s[3] = n; n += s[4]; } if (g.k) { g.k[0] = v; for (const m of g.k[1]) v += m; } g.xs = xs; g.zs = zs; g.index = index; } this.groundIn = (this.groundIn || 0) + 1; }
  groundAt(tile, reach = 0) { if (this.groundIn > 1) return true; if (!reach) return !tile.ground || !tile.ground.far; return this.tiles.every(t => !t.ground?.far || Math.hypot(t.cx - tile.cx, t.cz - tile.cz) > reach); }
  // ground pieces of a tile: [{surface, position:Float32Array xyz (world), index}], kerbs: [Float32Array xz...]
  groundOf(tile) {
    const g = tile.ground; if (!g?.index) return { parts: [], kerbs: [] };
    const xy = (off, n) => { const o = new Float32Array(n * 2); for (let k = 0; k < n; k++) { o[2 * k] = tile.cx + g.xs[off + k] / 200; o[2 * k + 1] = tile.cz + g.zs[off + k] / 200; } return o; };
    const parts = g.s.map(([s, vo, vn, io, inn]) => {
      const p = xy(vo, vn), y = this.height(this.surfaces[s]), pos = new Float32Array(vn * 3);
      for (let k = 0; k < vn; k++) { pos[3 * k] = p[2 * k]; pos[3 * k + 1] = y; pos[3 * k + 2] = p[2 * k + 1]; }
      const idx = (vn > 65535 ? Uint32Array : Uint16Array).from(g.index.subarray(io, io + inn));
      for (let k = 0; k < idx.length; k += 3) {      // make every triangle face up
        const a = idx[k], b = idx[k + 1], c = idx[k + 2];
        if ((p[2 * b] - p[2 * a]) * (p[2 * c + 1] - p[2 * a + 1]) - (p[2 * b + 1] - p[2 * a + 1]) * (p[2 * c] - p[2 * a]) > 0) { idx[k + 1] = c; idx[k + 2] = b; }
      }
      return { surface: this.surfaces[s], position: pos, index: idx };
    });
    const kerbs = []; if (g.k) { const all = xy(g.k[0], g.k[1].reduce((a, b) => a + b, 0)); let o = 0; for (const n of g.k[1]) { kerbs.push(all.subarray(o * 2, (o + n) * 2)); o += n; } }
    return { parts, kerbs };
  }
  // ---- surface ----
  height(s) { return s === 'road' || s === 'tram' ? 0 : s === 'water' ? .05 : s === 'sea' ? -3 : KERB; }
  surfaceAt(x, z) { const a = (x - this.x0) | 0, b = (z - this.z0) | 0; if (x < this.x0 || z < this.z0 || a >= this.w || b >= this.h) return 'sea'; const v = this.raster[b * this.w + a]; return v ? this.surfaces[v - 1] : 'sea'; }
  heightAt(x, z) { return this.height(this.surfaceAt(x, z)); }
  // ---- walls ----
  _walls() {
    const C = this.cell = 8, W = this.cw = Math.ceil((this.x1 - this.x0) / C), H = this.ch = Math.ceil((this.z1 - this.z0) / C); const grid = this.grid = new Array(W * H); const seg = [];
    const add = (r, owner) => { const n = r.length / 2; for (let k = 0; k < n; k++) { const m = (k + 1) % n; this._seg(seg, r[2 * k], r[2 * k + 1], r[2 * m], r[2 * m + 1], owner); } };
    this.seg = seg; this.owner = []; for (const b of this.buildings) { add(b.ring, b.i); for (const h of b.holes) add(h, b.i); }
  }
  _seg(seg, ax, az, bx, bz, owner) {
    const id = seg.length / 4, C = this.cell; seg.push(ax, az, bx, bz); this.owner.push(owner);
    const i0 = Math.floor((Math.min(ax, bx) - this.x0) / C), i1 = Math.floor((Math.max(ax, bx) - this.x0) / C), j0 = Math.floor((Math.min(az, bz) - this.z0) / C), j1 = Math.floor((Math.max(az, bz) - this.z0) / C);
    for (let i = Math.max(0, i0); i <= Math.min(this.cw - 1, i1); i++) for (let j = Math.max(0, j0); j <= Math.min(this.ch - 1, j1); j++) (this.grid[j * this.cw + i] ||= []).push(id);
  }
  // let the rider into a building whose model has its own walls and gates
  open(b) { b.open = true; for (const l of this.grid) if (l) for (let k = l.length; k--;) if (this.owner[l[k]] === b.i) l.splice(k, 1); }
  addWall(ax, az, bx, bz) { this._seg(this.seg, ax, az, bx, bz, -1); }       // modules may add solid lines
  // push a circle out of the walls. Returns null or {x, z, nx, nz}
  pushOut(x, z, r) {
    let hit = null; const C = this.cell, s = this.seg;
    for (let pass = 0; pass < 3; pass++) {
      let best = r, bx = 0, bz = 0; const i0 = Math.floor((x - r - this.x0) / C), i1 = Math.floor((x + r - this.x0) / C), j0 = Math.floor((z - r - this.z0) / C), j1 = Math.floor((z + r - this.z0) / C);
      for (let j = Math.max(0, j0); j <= Math.min(this.ch - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(this.cw - 1, i1); i++) for (const k of this.grid[j * this.cw + i] || []) {
        const ax = s[4 * k], az = s[4 * k + 1], dx = s[4 * k + 2] - ax, dz = s[4 * k + 3] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), ex = x - ax - dx * t, ez = z - az - dz * t, d = Math.hypot(ex, ez);
        if (d < best) { best = d; bx = ex; bz = ez; }
      }
      if (best >= r) break; const l = best || 1e-6; hit = { nx: bx / l, nz: bz / l }; x += hit.nx * (r - best + 1e-3); z += hit.nz * (r - best + 1e-3);
    }
    return hit && Object.assign(hit, { x, z });
  }
  // distance along a ray to the first wall, or max
  ray(x, z, dx, dz, max) {
    let best = max; const s = this.seg, seen = new Set(), n = Math.ceil(max / 4);
    for (let q = 0; q <= n; q++) { const px = x + dx * Math.min(max, q * 4), pz = z + dz * Math.min(max, q * 4), i = Math.floor((px - this.x0) / this.cell), j = Math.floor((pz - this.z0) / this.cell);
      for (const k of this.grid[j * this.cw + i] || []) { if (seen.has(k)) continue; seen.add(k); const ax = s[4 * k], az = s[4 * k + 1], ex = s[4 * k + 2] - ax, ez = s[4 * k + 3] - az, d = dx * ez - dz * ex; if (Math.abs(d) < 1e-9) continue; const t = ((ax - x) * ez - (az - z) * ex) / d, u = ((ax - x) * dz - (az - z) * dx) / d; if (t > 0 && t < best && u >= 0 && u <= 1) best = t; }
      if (best < q * 4) break; }
    return best;
  }
  inside(x, z) {     // the building a point stands in, or null
    const t = this.tileAt(x, z); if (!t) return null; const T = this.meta.tile;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const q = this.tileMap.get((t.i + a) * 1000 + t.j + b); if (q) for (const g of q.buildings) if (!g.open && Math.hypot(g.cx - x, g.cz - z) <= g.r && inRing(g.ring, x, z) && !g.holes.some(h => inRing(h, x, z))) return g; }
    return null;
  }
  streetName(x, z) {   // nearest named street within 30 m: [name, arabic] or null
    const t = this.tileAt(x, z); let best = 30, n = -1; if (!t) return null;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const q = this.tileMap.get((t.i + a) * 1000 + t.j + b); if (q) for (const k of q.edges) { const e = this.streets.edges[k]; if (e[5] < 0) continue; const d = distLine(e[8], x, z); if (d < best) { best = d; n = e[5]; } } }
    return n < 0 ? null : this.streets.names[n];
  }
}
export function inRing(r, x, z) { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; }
export function distLine(p, x, z) { let b = 1e9; for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz || 1))); b = Math.min(b, Math.hypot(x - p[i] - dx * t, z - p[i + 1] - dz * t)); } return b; }
