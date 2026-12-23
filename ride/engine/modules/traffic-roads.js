// Turns the street map into lanes that cars can follow: where the free asphalt is, which way it runs, how junctions are crossed.
import { hash, myTurn } from '../lib.js';
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const SPEED = [13, 11.5, 10.5, 9, 7];                       // m/s by street class
// Long work in short slices, so the page keeps drawing: if (slice.due()) await slice.rest();
export const slices = (ms = 5) => { let t = performance.now(); return { due: () => performance.now() - t > ms, rest: async () => { await myTurn(); t = performance.now(); } }; };

// A line sampled at even steps. s = metres along it.
function path(pts, extra) {
  let L = 0; const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const n = Math.max(2, Math.ceil(L) + 1), step = Math.max(L, .02) / (n - 1), x = new Float32Array(n), z = new Float32Array(n), h = new Float32Array(n), cap = new Float32Array(n);
  for (let i = 0, k = 0; i < n; i++) { const s = Math.min(L, i * step); while (k < pts.length - 2 && cum[k + 1] < s) k++; const t = (s - cum[k]) / (cum[k + 1] - cum[k] || 1); x[i] = pts[k][0] + (pts[k + 1][0] - pts[k][0]) * t; z[i] = pts[k][1] + (pts[k + 1][1] - pts[k][1]) * t; }
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); h[i] = Math.atan2(x[b] - x[a], z[b] - z[a]); }
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2), bend = Math.abs(wrap(h[b] - h[a])) / Math.max(1, (b - a) * step); cap[i] = clamp(Math.sqrt(2.4 / Math.max(bend, .004)), 2.6, 20); }       // sideways push stays comfortable
  return { n, step, len: L, x, z, h, cap, ...extra };
}
function smooth(p) { for (let k = 0; k < 2 && p.length > 2; k++) { const o = [p[0]]; for (let i = 0; i < p.length - 1; i++) { const [a, b] = [p[i], p[i + 1]]; if (i) o.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25]); if (i < p.length - 2) o.push([a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } o.push(p[p.length - 1]); p = o; } return p; }

export async function createRoads(world, x0 = 0, z0 = 0) {
  const slice = slices();
  const { nodes, edges } = world.streets, C = 24, grid = new Map(), key = (i, j) => i * 4096 + j, gone = new Set(), road = world.surfaces.indexOf('road') + 1, W = world.w;
  const isRoad = (x, z) => { const a = (x - world.x0) | 0, b = (z - world.z0) | 0; return a >= 0 && b >= 0 && a < W && b < world.h && world.raster[b * W + a] === road; };
  const line = (e, i) => { if (e[2] > 5) return null; const p = e[8], q = []; let len = 0; for (let k = 0; k < p.length; k += 2) { q.push([p[k], p[k + 1]]); if (k) len += Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]); }
    for (let k = 0; k + 3 < p.length; k += 2) { const m = Math.max(1, Math.ceil(Math.hypot(p[k + 2] - p[k], p[k + 3] - p[k + 1]) / 8)); for (let t = 0; t <= m; t++) { const g = key(Math.floor((p[k] + (p[k + 2] - p[k]) * t / m - world.x0) / C), Math.floor((p[k + 1] + (p[k + 3] - p[k + 1]) * t / m - world.z0) / C)); let l = grid.get(g); if (!l) grid.set(g, l = new Set()); l.add(i); } }
    return { i, a: e[0], b: e[1], cls: e[2], w: e[3], one: e[4], name: e[5], lanes: e[6], pts: q, len, lo: -e[3] / 2, hi: e[3] / 2, left: [], right: [] }; };
  const E = []; for (let i = 0; i < edges.length; i++) { E.push(line(edges[i], i)); if (slice.due()) await slice.rest(); }
  const near = (x, z) => { const i = Math.floor((x - world.x0) / C), j = Math.floor((z - world.z0) / C), s = new Set(); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const e of grid.get(key(i + a, j + b)) || []) s.add(e); return s; };
  // where a point lies beside a street: how far to the right of its line, how far along, and the street's heading there
  const beside = (e, x, z) => { let d = 1e9, out = null, run = 0; for (let k = 0; k + 1 < e.pts.length; k++) { const [ax, az] = e.pts[k], dx = e.pts[k + 1][0] - ax, dz = e.pts[k + 1][1] - az, l = Math.hypot(dx, dz) || 1e-6, t = clamp(((x - ax) * dx + (z - az) * dz) / l / l, 0, 1), ex = x - ax - dx * t, ez = z - az - dz * t, q = Math.hypot(ex, ez); if (q < d) { d = q; out = { d, lat: (-dz * ex + dx * ez) / l, s: run + t * l, h: Math.atan2(dx, dz) }; } run += l; } return out; };

  // junctions: which streets leave a node, in which direction
  const at = nodes.map(() => []); for (const e of E) if (e) for (const end of [0, 1]) { const p = end ? [...e.pts].reverse() : e.pts; let k = 1; while (k < p.length - 1 && Math.hypot(p[k][0] - p[0][0], p[k][1] - p[0][1]) < 5) k++; const h = Math.atan2(p[k][0] - p[0][0], p[k][1] - p[0][1]); e[end ? 'hb' : 'ha'] = h; at[end ? e.b : e.a].push({ e, end, h }); }
  for (const e of E) if (e) for (const end of [0, 1]) {
    const o = at[end ? e.b : e.a], me = end ? e.hb : e.ha; let t = .6; for (const q of o) { if (q.e === e) continue; const f = Math.abs(wrap(q.h - me)); if (f > 2.6) t = Math.max(t, 1.5); else { const s = Math.max(.5, Math.sin(f)); t = Math.max(t, Math.min(13, (q.e.w / 2 + e.w / 2 * Math.abs(Math.cos(f))) / s + 1.6)); } } e[end ? 'tb' : 'ta'] = t;
  }
  for (const e of E) if (e) { const m = e.len * .8; if (e.ta + e.tb > m) { const k = m / (e.ta + e.tb); e.ta *= k; e.tb *= k; } }
  // parked cars narrow the street; the ones in the way are taken out
  for (const p of world.props.parked) {
    if (slice.due()) await slice.rest(); if (hash(p[0], p[1]) < .1) { gone.add(p); continue; }          // gaps
    let host = null, hd = 9; const all = []; for (const i of near(p[0], p[1])) { const e = E[i], b = beside(e, p[0], p[1]); if (b.d > e.w / 2 + 2.2) continue; all.push([e, b]); const par = Math.abs(Math.sin(p[2] - b.h)) < .35; if (par && Math.abs(b.d - Math.abs(b.lat)) < .3 && b.d < hd) { hd = b.d; host = [e, b]; } }
    for (const [e, b] of all) { const par = Math.abs(Math.sin(p[2] - b.h)) < .35; if (host && e === host[0]) { if (e.len > 14 && (b.s < Math.min(e.ta, 9) + 2 || b.s > e.len - Math.min(e.tb, 9) - 2)) gone.add(p); if (Math.abs(b.lat) < 1.25) gone.add(p); } else if (!par || Math.abs(b.lat) < e.w / 2 + .6) { if (e.cls < 5 || Math.abs(b.lat) < 2) gone.add(p); } }
    if (host && !gone.has(p)) host[0][host[1].lat > 0 ? 'right' : 'left'].push([p, Math.abs(host[1].lat)]);
  }
  // living streets carry no traffic here, but a bike must still get through: at least 2.2 m between parked cars
  for (const e of E) if (e && e.cls === 5) for (const s of e.left.length < e.right.length ? ['left', 'right'] : ['right', 'left']) { const side = l => l.length ? Math.min(e.w / 2, Math.min(...l.map(p => p[1])) - .95) : e.w / 2; if (side(e.left) + side(e.right) < 2.2) { for (const p of e[s]) gone.add(p[0]); e[s] = []; } }
  const list = E.filter(e => e && e.cls < 5);
  for (const e of list) {
    if (slice.due()) await slice.rest();
    // real asphalt either side of the line, from the ground picture (the narrow tenth of the street decides)
    const lo = [], hi = []; let run = 0, on = 0, all = 0; for (let k = 0; k + 1 < e.pts.length; k++) { const [ax, az] = e.pts[k], dx = e.pts[k + 1][0] - ax, dz = e.pts[k + 1][1] - az, l = Math.hypot(dx, dz); for (let s = 2; s < l; s += 5) { const q = run + s; if (q < e.ta && e.len > 20 || q > e.len - e.tb && e.len > 20) continue; const x = ax + dx * s / l, z = az + dz * s / l, rx = -dz / l, rz = dx / l; all++; if (!isRoad(x, z) && !isRoad(x + rx, z + rz) && !isRoad(x - rx, z - rz)) continue; on++; let L = -99, R = 99; if (all % 3 === 1 || l < 12) for (const i of near(x, z)) { const o = E[i]; if (o === e || o.cls > 4) continue; const b = beside(o, x, z); if (b.d > (e.w + o.w) / 2 || b.d < 1.2 || Math.abs(Math.abs(b.lat) - b.d) > .3 || Math.abs(Math.sin(b.h - Math.atan2(dx, dz))) > .3) continue; const m = b.lat * (Math.cos(b.h - Math.atan2(dx, dz)) > 0 ? -1 : 1) * e.w / (e.w + o.w); m > 0 ? R = Math.min(R, m) : L = Math.max(L, m); }      // a parallel street that overlaps this one on the map: share the asphalt
        for (const [sg, o] of [[1, hi], [-1, lo]]) { let d = 1; const most = sg > 0 ? R : -L; while (d + .5 <= most && d < e.w / 2 + .6 && isRoad(x + rx * sg * (d + .5), z + rz * sg * (d + .5))) d += .5; o.push(Math.min(d, Math.max(.8, most))); } } run += l; }
    e.on = all ? on / all : 1; const low = a => a.length ? a.sort((p, q) => p - q)[Math.floor(a.length * .1)] : 1e9; e.hi = Math.min(e.w / 2, low(hi)); e.lo = -Math.min(e.w / 2, low(lo));
    const fit = () => [e.left.length ? Math.max(e.lo, 1.02 - Math.min(...e.left.map(p => p[1]))) : e.lo, e.right.length ? Math.min(e.hi, Math.min(...e.right.map(p => p[1])) - 1.02) : e.hi];
    let [a, b] = fit(); if (b - a < 2.7 && (e.left.length || e.right.length)) { const s = e.left.length && e.left.length <= e.right.length || !e.right.length ? 'left' : 'right'; for (const p of e[s]) gone.add(p[0]); e[s] = []; [a, b] = fit(); if (b - a < 2.7) { for (const s of ['left', 'right']) { for (const p of e[s]) gone.add(p[0]); e[s] = []; } [a, b] = fit(); } } e.lo = a; e.hi = b;
  }

  // ---- links: one direction of one street ----
  const links = [], outOf = nodes.map(() => []);
  const add = (e, back, lo, hi) => { const w = hi - lo, most = e.one ? e.lanes || Math.round(w / 3.3) : Math.floor((e.lanes || 2) / 2), n = clamp(Math.floor(w / 2.7), 1, Math.max(1, most)), gap = Math.min(w / n, 3.5), off = []; for (let i = 0; i < n; i++) off.push(n === 1 ? hi - Math.min(w / 2, 1.9) : hi - (i + .5) * gap);
    const l = { id: links.length, e, back, from: back ? e.b : e.a, to: back ? e.a : e.b, cls: e.cls, off, lo, hi, wide: w / n, h0: back ? e.hb : e.ha, h1: wrap((back ? e.ha : e.hb) + Math.PI), lanes: [], speed: SPEED[e.cls], t0: back ? e.tb : e.ta, t1: back ? e.ta : e.tb, all: back ? [-e.hi, -e.lo] : [e.lo, e.hi], next: [] }; links.push(l); outOf[l.from].push(l); return l; };
  for (const e of list) {
    if (e.on < .6 || e.hi - e.lo < 2.3) continue; if (e.one) { add(e, false, e.lo, e.hi); continue; } const w = e.hi - e.lo;
    if (w >= 5.2) { const m = (e.lo + e.hi) / 2; add(e, false, m, e.hi); add(e, true, -m, -e.lo); }
    else { const dx = e.pts[e.pts.length - 1][0] - e.pts[0][0], dz = e.pts[e.pts.length - 1][1] - e.pts[0][1], way = (Math.abs(dx) > Math.abs(dz) ? dx : dz) > 0 ? 1 : -1, back = way * (hash(e.name + 3, 5) < .5 ? 1 : -1) < 0; back ? add(e, true, -e.hi, -e.lo) : add(e, false, e.lo, e.hi); }        // too narrow to meet: cars use it one way
  }
  for (const l of links) l.next = outOf[l.to].map(m => ({ m, turn: wrap(l.h1 - m.h0) })).filter(({ m, turn }) => m.e !== l.e && Math.abs(turn) < 2.3);     // turn > 0 = right
  // keep the largest part of the network where every street leads on to every other, so nobody ends in a dead end
  { const idx = new Int32Array(links.length).fill(-1), low = new Int32Array(links.length), on = new Uint8Array(links.length), st = []; let c = 0, best = []; for (const r of links) { if (idx[r.id] >= 0) continue; const work = [[r, 0]]; while (work.length) { const f = work[work.length - 1], v = f[0]; if (!f[1]) { idx[v.id] = low[v.id] = c++; st.push(v); on[v.id] = 1; } let deeper = false; while (f[1] < v.next.length) { const u = v.next[f[1]++].m; if (idx[u.id] < 0) { work.push([u, 0]); deeper = true; break; } if (on[u.id]) low[v.id] = Math.min(low[v.id], idx[u.id]); } if (deeper) continue; if (low[v.id] === idx[v.id]) { const g = []; let u; do { u = st.pop(); on[u.id] = 0; g.push(u); } while (u !== v); if (g.length > best.length) best = g; } work.pop(); if (work.length) { const p = work[work.length - 1][0]; low[p.id] = Math.min(low[p.id], low[v.id]); } } }
    const keep = new Set(best); for (const l of links) { l.live = keep.has(l); l.next = l.next.filter(o => keep.has(o.m)); } }
  if (slice.due()) await slice.rest();
  const live = links.filter(l => l.live); for (const l of live) { const p = l.e.pts, m = p[p.length >> 1]; l.mx = p.length > 2 ? m[0] : (p[0][0] + p[1][0]) / 2; l.mz = p.length > 2 ? m[1] : (p[0][1] + p[1][1]) / 2; l.len = Math.max(1, l.e.len - l.t0 - l.t1); l.reach = l.e.len / 2; }
  // zebra crossings: [{x, z, h}] as painted. Lanes work out again where to wait whenever the list changes.
  let stripes = new Map(), epoch = 0; const setCrossings = async list => { const m = new Map(); for (const c of list) { if (slice.due()) await slice.rest(); for (const i of near(c.x, c.z)) { const e = E[i], b = beside(e, c.x, c.z); if (b.d < 2.5 && Math.abs(Math.sin(b.h - c.h)) < .5) { let l = m.get(e); if (!l) m.set(e, l = []); l.push(b.s); } } } stripes = m; epoch++; };
  // the stop line is painted 4.4 m before the middle of a zebra, or just before the junction
  const waitAt = p => { let at = p.len - .6; const l = p.l; for (const s of stripes.get(l.e) || []) { const q = (l.back ? l.e.len - s : s) - l.t0 - 4.5; if (q > p.len - 18 && q < at && q > 3) at = q; } return Math.max(at, p.len * .3); };

  // ---- the lines themselves, made when first driven ----
  const lane = (l, i) => l.lanes[i] ||= (() => {
    const src = smooth(l.back ? [...l.e.pts].reverse() : l.e.pts), base = path(src), off = l.off[i], pts = []; const a = l.t0, b = Math.max(a + .5, base.len - l.t1), m = Math.max(1, Math.ceil(b - a));
    for (let k = 0; k <= m; k++) { const s = a + (b - a) * k / m, u = Math.min(base.n - 1.001, s / base.step), j = Math.floor(u), t = u - j, h = base.h[j] + wrap(base.h[j + 1] - base.h[j]) * t; pts.push([base.x[j] + (base.x[j + 1] - base.x[j]) * t - Math.cos(h) * off, base.z[j] + (base.z[j + 1] - base.z[j]) * t + Math.sin(h) * off]); }
    const p = path(pts, { lane: true, l, i, speed: l.speed, L: l.lo - off, R: l.hi - off, Lall: l.all[0] - off }); let seen = -1, stop = 0; Object.defineProperty(p, 'stop', { get() { if (seen !== epoch) { seen = epoch; stop = waitAt(p); } return stop; } }); return p;
  })();
  let made = 0; const conns = new Map(); const conn = (p, q) => { const k = p.l.id * 64 + p.i * 8 + q.i + ':' + q.l.id; let c = conns.get(k); if (c) return c;
    const n = p.n - 1, x0 = p.x[n], z0 = p.z[n], h0 = p.h[n], x1 = q.x[0], z1 = q.z[0], h1 = q.h[0], d = Math.hypot(x1 - x0, z1 - z0), m = Math.max(2, Math.ceil(d)); let pts, least = 1e9;
    for (const f of [.39, .5, .62, .28]) {                                         // of a few curves take the one that keeps to the asphalt
      const a = d * f, bx = x0 + Math.sin(h0) * a, bz = z0 + Math.cos(h0) * a, cx = x1 - Math.sin(h1) * a, cz = z1 - Math.cos(h1) * a, o = []; let off = 0;
      for (let i = 0; i <= m; i++) { const t = i / m, u = 1 - t, px = u * u * u * x0 + 3 * u * u * t * bx + 3 * u * t * t * cx + t * t * t * x1, pz = u * u * u * z0 + 3 * u * u * t * bz + 3 * u * t * t * cz + t * t * t * z1; o.push([px, pz]); if (i && d > 3) { const q = o[i - 1], l = Math.hypot(px - q[0], pz - q[1]) || 1, rx = -(pz - q[1]) / l, rz = (px - q[0]) / l; for (const s of [-1, 0, 1]) if (!isRoad(px + rx * s, pz + rz * s)) off++; } }
      if (off < least) { least = off; pts = o; } if (!off) break;
    }
    c = path(pts, { conn: true, id: made++, from: p, to: q, node: p.l.to, speed: Math.min(p.speed, q.speed), turn: wrap(p.l.h1 - q.l.h0), L: 0, R: 0, Lall: 0, cls: p.l.cls }); conns.set(k, c); return c; };
  const clash = new Map(); const crosses = (a, b) => { if (a === b || a.from === b.from) return false; const k = a.id < b.id ? a.id * 65536 + b.id : b.id * 65536 + a.id; let r = clash.get(k); if (r === undefined) { r = false; for (let i = 0; i < a.n && !r; i++) for (let j = 0; j < b.n; j++) if (Math.hypot(a.x[i] - b.x[j], a.z[i] - b.z[j]) < 2.5) { r = true; break; } clash.set(k, r); } return r; };
  // drive every lane and every turn once in thought: parked cars that would be scraped are not there
  // (near the rider first; the far streets follow while the ride goes on)
  let rest; { const boxes = new Map(), C2 = 6, k2 = (x, z) => Math.floor((x - world.x0) / C2) * 4096 + Math.floor((z - world.z0) / C2); for (const p of world.props.parked) if (!gone.has(p)) { const k = k2(p[0], p[1]); let l = boxes.get(k); if (!l) boxes.set(k, l = []); l.push(p); }
    const sweep = p => { for (let i = 0; i < p.n; i += 1) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const l = boxes.get(k2(p.x[i] + a * C2, p.z[i] + b * C2)); if (l) for (const o of l) { if (gone.has(o)) continue; const dx = p.x[i] - o[0], dz = p.z[i] - o[1], s = Math.sin(o[2]), c = Math.cos(o[2]); if (Math.abs(dx * c - dz * s) < 1.86 && Math.abs(dx * s + dz * c) < 3.1) gone.add(o); } } };
    const order = live.map(l => [Math.hypot(l.mx - x0, l.mz - z0), l]).sort((a, b) => a[0] - b[0]), split = order.findIndex(o => o[0] > 520), go = async list => { for (const [, l] of list) for (let i = 0; i < l.off.length; i++) { const p = lane(l, i); sweep(p); for (const o of l.next) sweep(conn(p, lane(o.m, o.turn > .6 ? 0 : o.turn < -.6 ? o.m.off.length - 1 : Math.min(i, o.m.off.length - 1)))); if (slice.due()) await slice.rest(); } };
    await go(split < 0 ? order : order.slice(0, split)); rest = split < 0 ? Promise.resolve() : go(order.slice(split)); }
  // things that stick out into a lane (tram platforms {x, z, h, w, l}): the lane swings around them
  const avoid = async boxes => { const bent = new Set(); for (const o of boxes) { if (slice.due()) await slice.rest(); const R = Math.hypot(o.w, o.l) / 2 + 3, s = Math.sin(o.h), c = Math.cos(o.h);
    for (const l of live) { if (Math.hypot(l.mx - o.x, l.mz - o.z) > l.reach + R + 6) continue; for (let i = 0; i < l.off.length; i++) { const p = lane(l, i), push = new Float32Array(p.n); let any = false;
      for (let k = 0; k < p.n; k++) { const dx = p.x[k] - o.x, dz = p.z[k] - o.z, a = dx * c - dz * s, b = dx * s + dz * c, over = o.w / 2 + 1.3 - Math.abs(a), way = -Math.sign(a) * Math.cos(p.h[k] - o.h); if (over > -2 && over < 2.2 && Math.abs(b) < o.l / 2 + 4) { const g = Math.max(.95, 1.2 - over); if (way > 0) p.L = p.Lall = Math.max(p.L, -g); else p.R = Math.min(p.R, g); }      // no overtaking towards it either
        if (over <= 0 || over > 2.2 || Math.abs(b) > o.l / 2 + 2) continue; any = true; push[k] = way * over; }        // + = to the right
      if (!any) continue; const reach = Math.ceil(11 / p.step), out = new Float32Array(p.n); for (let k = 0; k < p.n; k++) if (push[k]) for (let q = Math.max(0, k - reach); q <= Math.min(p.n - 1, k + reach); q++) { const t = 1 - Math.abs(q - k) / (reach + 1), v = push[k] * t * t * (3 - 2 * t); if (Math.abs(v) > Math.abs(out[q])) out[q] = v; }
      for (let k = 0; k < p.n; k++) { p.x[k] -= Math.cos(p.h[k]) * out[k]; p.z[k] += Math.sin(p.h[k]) * out[k]; } for (let k = 0; k < p.n; k++) { const a = Math.max(0, k - 1), b = Math.min(p.n - 1, k + 1); p.h[k] = Math.atan2(p.x[b] - p.x[a], p.z[b] - p.z[a]); } bent.add(p); } } }
    for (const [k, c] of conns) if (bent.has(c.from) || bent.has(c.to)) conns.delete(k); return bent.size; };
  return { avoid, links: live, lane, conn, crosses, gone, setCrossings, ring: new Set(), nodes, isRoad, rest, total: links.length };
}
