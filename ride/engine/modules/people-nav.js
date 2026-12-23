// Where people can walk. The city's surface map (one byte per square metre) is turned, chunk by chunk around the rider,
// into a net of points with straight, clear links between them; crossings link the two pavements of a street.
import { inRing } from '../world.js';
const C = 32, STEP = 4;                       // chunk and cell size in metres
export function createNav(ctx) {
  const { world: w } = ctx, S = w.surfaces, W = w.w, H = w.h, walk = new Uint8Array(W * H);      // 0 no, 1 pavement or square, 2 a lane shared with bikes
  const nx = Math.ceil(W / C), nz = Math.ceil(H / C), chunks = new Array(nx * nz), kind = new Uint8Array(S.length + 1);
  S.forEach((s, i) => kind[i + 1] = { sidewalk: 1, path: 1, plaza: 1, beach: 1, block: 3, road: 4, pitch: 5 }[s] || 0);
  const squares = w.landmarks.map(l => ({ x: l.x, z: l.z, r: Math.min(l.r * 1.25, l.r + 40) }));
  const at = (x, z) => { const a = (x - w.x0) | 0, b = (z - w.z0) | 0; return a < 0 || b < 0 || a >= W || b >= H ? 0 : walk[b * W + a]; };
  const code = (x, z) => { const a = (x - w.x0) | 0, b = (z - w.z0) | 0; return a < 0 || b < 0 || a >= W || b >= H ? 0 : w.raster[b * W + a]; };
  const chunk = (i, j) => i < 0 || j < 0 || i >= nx || j >= nz ? null : (chunks[j * nx + i] ||= { i, j, x: w.x0 + (i + .5) * C, z: w.z0 + (j + .5) * C, stage: 0, nodes: [], cells: new Array(64).fill(null), pitch: null });
  // stage 1: which square metres are walkable
  function paint(c) {
    if (c.stage) return; c.stage = 1; const a0 = c.i * C, b0 = c.j * C, sq = squares.filter(q => Math.hypot(q.x - c.x, q.z - c.z) < q.r + 24); let block = false, road = false;
    for (let b = b0; b < Math.min(H, b0 + C); b++) for (let a = a0; a < Math.min(W, a0 + C); a++) { const k = kind[w.raster[b * W + a]]; if (k === 1) walk[b * W + a] = 1; else if (k === 3) block = true; else if (k === 4) road = true; else if (k === 5) c.pitch ||= [w.x0 + a, w.z0 + b]; }
    // open ground around the landmarks counts as a square, as far as no building stands there
    if (block && sq.length) { const near = w.buildings.filter(g => Math.hypot(g.cx - c.x, g.cz - c.z) < g.r + 24), built = (x, z) => near.some(g => Math.hypot(g.cx - x, g.cz - z) <= g.r && inRing(g.ring, x, z) && !g.holes.some(h => inRing(h, x, z))); for (let b = b0; b < Math.min(H, b0 + C); b++) for (let a = a0; a < Math.min(W, a0 + C); a++) { const k = b * W + a; if (kind[w.raster[k]] !== 3) continue; const x = w.x0 + a + .5, z = w.z0 + b + .5; if (sq.some(q => Math.hypot(q.x - x, q.z - z) < q.r) && !built(x, z)) walk[k] = 1; } }
    // narrow lanes have no real pavement: everyone shares them
    if (road) { const t0 = w.tileAt(c.x, c.z); if (t0) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const t = w.tileMap.get((t0.i + i) * 1000 + t0.j + j); if (t) for (const e of t.edges) { const E = w.streets.edges[e]; if (E[2] < 4 || E[2] === 7 || E[3] > 3.7) continue; const p = E[8], r = E[3] / 2;
      for (let k = 0; k + 3 < p.length; k += 2) { const dx = p[k + 2] - p[k], dz = p[k + 3] - p[k + 1], l = Math.hypot(dx, dz) || 1; if (Math.max(p[k], p[k + 2]) < c.x - 20 || Math.min(p[k], p[k + 2]) > c.x + 20 || Math.max(p[k + 1], p[k + 3]) < c.z - 20 || Math.min(p[k + 1], p[k + 3]) > c.z + 20) continue;
        for (let s = 0; s <= l; s += .7) for (let o = -r; o <= r; o += .7) { const x = p[k] + dx * s / l - dz / l * o, z = p[k + 1] + dz * s / l + dx / l * o, a = (x - w.x0) | 0, b = (z - w.z0) | 0; if (a >= a0 && b >= b0 && a < a0 + C && b < b0 + C && a < W && b < H && kind[w.raster[b * W + a]] === 4) walk[b * W + a] = 2; } } } } }
  }
  const clear = (ax, az, bx, bz, lane = true) => { const l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / .45); for (let k = 0; k <= n; k++) { const v = at(ax + (bx - ax) * k / n, az + (bz - az) * k / n); if (!v || !lane && v === 2) return false; } return true; };
  const wallFree = (ax, az, bx, bz) => { const l = Math.hypot(bx - ax, bz - az) || 1; return w.ray(ax, az, (bx - ax) / l, (bz - az) / l, l) >= l - 1e-3; };
  // stage 2: one point per 4 m cell, where there is most room, linked to its neighbours
  function link(c) {
    if (c.stage > 1) return; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const n = chunk(c.i + i, c.j + j); if (n) paint(n); } c.stage = 2;
    for (let q = 0; q < 64; q++) {
      const a0 = c.i * C + (q % 8) * STEP, b0 = c.j * C + (q >> 3) * STEP; let best = 0, node = null;
      for (let b = b0; b < b0 + STEP; b++) for (let a = a0; a < a0 + STEP; a++) { const v = a > 0 && b > 0 && a < W - 1 && b < H - 1 ? walk[b * W + a] : 0; if (!v) continue; let s = v === 1 ? 2 : 0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) s += walk[(b + j) * W + a + i] ? 1 : 0; s += ((a * 7 + b * 13) % 5) * .1; if (s > best) { best = s; node = [w.x0 + a + .5, w.z0 + b + .5, v, s]; } }
      if (!node) continue; let [x, z, v, s] = node; const p = w.pushOut(x, z, .55); if (p) { x = p.x; z = p.z; if (!at(x, z)) continue; } if (w.inside(x, z) || blocked(x, z, .4)) continue;
      const n = c.cells[q] = { x, z, lane: v === 2, room: s, l: [], cross: null, sea: 0, chunk: c }; c.nodes.push(n);
      for (let k = 0; k < 8; k++) for (const d of [3, 6, 14, 34]) if (!code(x + Math.sin(k * .785) * d, z + Math.cos(k * .785) * d)) { if (!n.sea || d < n.sea) { n.sea = d; n.seaH = k * .785; } break; }
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const u = (q % 8) + i, t = (q >> 3) + j, o = chunk(c.i + Math.floor(u / 8), c.j + Math.floor(t / 8)), m = o?.cells[((t + 8) % 8) * 8 + (u + 8) % 8]; if (!m || m === n || Math.hypot(m.x - x, m.z - z) < .6 || !clear(x, z, m.x, m.z) || !wallFree(x, z, m.x, m.z)) continue; n.l.push(m); m.l.push(n); }
    }
    todo.push(...(stripes().get(c.j * nx + c.i) || []));
  }
  // crossings where they are painted (the markings module moves some clear of the junctions), else where the map has them
  let byChunk = null; const stripes = () => { if (byChunk) return byChunk; byChunk = new Map(); const z = ctx.modules.markings?.zebras, list = z?.length ? z.map(q => [q.x, q.z, q.h, q.w]) : w.props.crossings;
    for (const q of list) { const k = Math.floor((q[1] - w.z0) / C) * nx + Math.floor((q[0] - w.x0) / C); if (!byChunk.has(k)) byChunk.set(k, []); byChunk.get(k).push(q); } return byChunk; };
  // fountains, kiosks, planters: solid things that stand still
  const blocked = (x, z, r) => { for (const o of ctx.solids.near(x, z)) if (o !== ctx.rider && !ctx.solids.moving.has(o) && o.hit(x, z, r)) return true; return false; };
  const crossings = [], todo = [], near = (x, z, r) => { let best = r, hit = null; const i0 = Math.floor((x - w.x0) / C), j0 = Math.floor((z - w.z0) / C); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const c = chunks[(j0 + j) * nx + i0 + i]; if (c) for (const n of c.nodes) { const d = Math.hypot(n.x - x, n.z - z); if (d < best) { best = d; hit = n; } } } return hit; };
  // the ends of a crossing: the first pavement outwards from the middle, over tram tracks if there are any
  function crossing([x, z, h, width]) {
    const dx = Math.cos(h), dz = -Math.sin(h), end = s => { for (let d = width / 2 - .5; d < width / 2 + 13; d += .5) { const px = x + dx * d * s, pz = z + dz * d * s; if (at(px, pz) === 1 && at(px + dx * s * .5, pz + dz * s * .5) === 1) return near(px + dx * s * .4, pz + dz * s * .4, 4.6) && [px + dx * s * .4, pz + dz * s * .4]; } return null; };
    const a = end(-1), b = end(1); if (!a || !b || !wallFree(a[0], a[1], b[0], b[1])) return; const A = near(a[0], a[1], 4.6), B = near(b[0], b[1], 4.6); if (A === B) return;
    const k = { x, z, h, a, b, len: Math.hypot(b[0] - a[0], b[1] - a[1]), ux: 0, uz: 0 }; k.ux = (b[0] - a[0]) / k.len; k.uz = (b[1] - a[1]) / k.len; const ab = { k, from: a, to: b, node: B, start: A }, ba = { k, from: b, to: a, node: A, start: B }; (A.cross ||= []).push(ab); (B.cross ||= []).push(ba); crossings.push({ x, z, ways: [ab, ba], filled: false });
  }
  // build around a point for at most ms milliseconds; true when everything within r is ready
  let idle = 0, ix = 1e9, iz = 1e9;
  const around = (x, z, r) => { const out = [], i0 = Math.floor((x - r - w.x0) / C), i1 = Math.floor((x + r - w.x0) / C), j0 = Math.floor((z - r - w.z0) / C), j1 = Math.floor((z + r - w.z0) / C); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = chunk(i, j); if (c && Math.hypot(c.x - x, c.z - z) < r) out.push(c); } return out; };
  function step(x, z, r, ms) {
    if (idle && Math.hypot(x - ix, z - iz) < 8) return true; const end = performance.now() + ms, list = around(x, z, r).filter(c => c.stage < 2).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    while (list.length && performance.now() < end) link(list.shift()); if (list.length) { idle = 0; return false; }
    for (let k = todo.length; k--;) { const q = todo[k]; if (around(q[0], q[1], 40).every(c => c.stage > 1)) { crossing(q); todo.splice(k, 1); } } idle = 1; ix = x; iz = z; return true;
  }
  return { at, code, kind, clear, near, around, step, wallFree, squares, crossings, blocked };
}
