// The robot cyclist, page side. Injected by robot.py after boot; talks to the game only through window.RIDE.
// ROBOT.network(opts): checks the geometry of every street. ROBOT.start(opts) + ROBOT.run(ms): rides.
(() => {
  const R = RIDE, W = R.world, S = R.solids, E = W.streets.edges, N = W.streets.nodes, LM = W.landmarks;
  const CLS = ['trunk', 'primary', 'secondary', 'tertiary', 'residential', 'living_street', 'service', 'foot'];
  const RW = .38, RS = .53;                          // how close the bike gets to walls and to solids (see rider.step)
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), r1 = v => Math.round(v * 10) / 10;
  const problems = []; let bad = 0;
  const log = (cause, sev, x, z, info = {}) => { bad++; const n = W.streetName(x, z); if (Math.min(x - W.x0, W.x1 - x, z - W.z0, W.z1 - z) < 8 && !/NaN|shoved/.test(cause)) sev = 1;      /* the very edge of the world */ problems.push({ cause, sev, x: r1(x), z: r1(z), street: n ? n[0] : '', ...info }); };

  // ---- what is in the way of a circle ----
  const beyond = (x, z) => x < W.x0 + 5 || z < W.z0 + 5 || x > W.x1 - 5 || z > W.z1 - 5, turn = h => r1(Math.atan2(Math.sin(h), Math.cos(h)));
  function wall(x, z, r) {      // nearest wall closer than r: owner index (or -1 for addWall), undefined when free
    const C = W.cell, s = W.seg; let best = r * r, own; const i0 = Math.max(0, Math.floor((x - r - W.x0) / C)), i1 = Math.min(W.cw - 1, Math.floor((x + r - W.x0) / C)), j0 = Math.max(0, Math.floor((z - r - W.z0) / C)), j1 = Math.min(W.ch - 1, Math.floor((z + r - W.z0) / C));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const l = W.grid[j * W.cw + i]; if (l) for (const k of l) {
      const ax = s[4 * k], az = s[4 * k + 1], dx = s[4 * k + 2] - ax, dz = s[4 * k + 3] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), ex = x - ax - dx * t, ez = z - az - dz * t, d = ex * ex + ez * ez;
      if (d < best) { best = d; own = W.owner[k]; }
    } }
    return own;
  }
  function wall2(x, z, r) { for (const k in window.__walls || {}) { const s = W.seg, ax = s[4 * k], az = s[4 * k + 1], dx = s[4 * k + 2] - ax, dz = s[4 * k + 3] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); if (Math.hypot(x - ax - dx * t, z - az - dz * t) < r) return k; } }
  function solid(x, z, r, moving = true) { for (const o of S.near(x, z)) if ((moving || !S.moving.has(o)) && o.hit(x, z, r)) return o; return null; }
  const blocked = (x, z, pad = 0, moving = true) => wall(x, z, RW + pad) !== undefined || !!solid(x, z, RS + pad, moving) || W.surfaceAt(x, z) === 'sea';
  function what(x, z, pad = .1) {      // name the blocker, for the report
    if (W.surfaceAt(x, z) === 'sea') return { by: 'sea', file: 'build_world.py (surface.png: street outside the land polygon)' };
    const o = solid(x, z, RS + pad); if (o) return { by: 'solid', file: o._src || 'unknown module', size: o.r ? 'r ' + r1(o.r) : `${r1(o.w)} x ${r1(o.l)}`, moving: S.moving.has(o) || undefined, at: [r1(o.x), r1(o.z)] };
    let w = wall(x, z, RW + pad), b = w >= 0 ? W.buildings[w] : null; if (w === undefined) { b = W.inside(x, z); if (!b) return { by: 'nothing' }; }
    if (!b) return { by: 'wall', file: (window.__walls || {})[wall2(x, z, RW + pad)] || 'a module calling world.addWall' };
    return b.landmark ? { by: 'landmark ' + b.landmark, file: 'landmark footprint (buildings.json, landmarks/index.js)', building: b.i } : { by: 'building', file: 'build_world.py (building carving)', building: b.i, kind: b.kind };
  }

  // ---- streets as lines ----
  const len = p => { let l = 0; for (let i = 0; i + 3 < p.length; i += 2) l += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); return l; };
  const L = E.map(e => len(e[8]));
  function samples(p, step) { const out = []; let carry = 0; for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = Math.hypot(dx, dz); let s = carry; for (; s < l; s += step) out.push([p[i] + dx * s / l, p[i + 1] + dz * s / l, Math.atan2(dx, dz)]); carry = s - l; } const n = p.length; out.push([p[n - 2], p[n - 1], out.length ? out[out.length - 1][2] : 0]); return out; }
  // Shortest way for the bike on a fine local grid. allow(x,z) limits where it may go. -> {path, seen}
  function way(ax, az, bx, bz, reach, pad = 0, allow = null, moving = true) {
    const C = .25, x0 = Math.min(ax, bx) - reach, z0 = Math.min(az, bz) - reach, w = Math.ceil((Math.abs(ax - bx) + 2 * reach) / C), h = Math.ceil((Math.abs(az - bz) + 2 * reach) / C);
    if (w * h > 6e6) return { path: null, seen: () => false };
    const st = new Int8Array(w * h), from = new Int32Array(w * h).fill(-1), px = i => x0 + (i % w + .5) * C, pz = i => z0 + ((i / w | 0) + .5) * C, id = (x, z) => Math.floor((z - z0) / C) * w + Math.floor((x - x0) / C);
    const free = i => { if (!st[i]) st[i] = (allow && !allow(px(i), pz(i))) || blocked(px(i), pz(i), pad, moving) ? 2 : 1; return st[i] === 1; };
    const snap = (x, z) => { let b = -1, bd = 2.5; for (let q = -10; q <= 10; q++) for (let k = -10; k <= 10; k++) { const X = x + k * C, Z = z + q * C, d = Math.hypot(k, q) * C; if (d < bd && X > x0 && Z > z0 && X < x0 + w * C && Z < z0 + h * C && free(id(X, Z))) { bd = d; b = id(X, Z); } } return b; };
    const a = snap(ax, az), b = snap(bx, bz), seen = (x, z) => { const i = id(x, z); return i >= 0 && i < w * h && from[i] >= 0; }; if (a < 0 || b < 0) return { path: null, seen, end: a < 0 ? 'start' : 'goal' };
    let q = [a]; from[a] = a;
    while (q.length && from[b] < 0) { const n = []; for (const i of q) { const cx = i % w; for (const [d, okk] of [[1, cx < w - 1], [-1, cx > 0], [w, i < w * (h - 1)], [-w, i >= w], [w + 1, cx < w - 1 && i < w * (h - 1)], [w - 1, cx > 0 && i < w * (h - 1)], [1 - w, cx < w - 1 && i >= w], [-w - 1, cx > 0 && i >= w]]) if (okk && from[i + d] < 0 && free(i + d)) { from[i + d] = i; n.push(i + d); } } q = n; }
    if (from[b] < 0) return { path: null, seen };
    const path = []; for (let i = b; ; i = from[i]) { path.push([px(i), pz(i)]); if (from[i] === i) break; } return { path: path.reverse(), seen };
  }

  // ---- mode: network ----
  const pass = new Uint8Array(E.length).fill(1);       // 0 = the bike cannot get along this edge
  function checkEdge(n, quiet) {
    const e = E[n], every = samples(e[8], .4), pts = every.filter(p => !beyond(p[0], p[1])), foot = e[2] === 7, info = i => ({ edge: n, cls: CLS[e[2]], width: e[3], h: r1(pts[i][2]) }); let first = -1, tight = -1, sea = -1;
    if (every.length - pts.length > 20 && !quiet) { const q = every.find(p => beyond(p[0], p[1])); log('street leaves the world', 1, q[0], q[1], { edge: n, cls: CLS[e[2]], file: 'build_world.py (cut streets at the world border)' }); } if (pts.length < 2) return pass[n] = 1;
    for (let i = 0; i < pts.length; i++) { const [x, z] = pts[i]; if (sea < 0 && W.surfaceAt(x, z) === 'sea') sea = i; if (tight < 0 && blocked(x, z, .25, false)) tight = i; if (tight >= 0 && blocked(x, z, 0, false)) { first = i; break; } }
    if (sea >= 0 && !quiet) { let m = 0; for (const [x, z] of pts) if (W.surfaceAt(x, z) === 'sea') m += .4; log('street over the sea', m > 2 && !foot ? 3 : 2, pts[sea][0], pts[sea][1], { ...info(sea), by: 'sea', file: 'build_world.py (land polygon / surface.png)', detail: `${r1(m)} m of ${r1(L[n])} m` }); }
    if (tight < 0) return pass[n] = 1;
    const lim = e[3] / 2 + 1, a = pts[0], b = pts[pts.length - 1], inLane = (x, z) => dist(e[8], x, z) < lim;
    if (way(a[0], a[1], b[0], b[1], lim + 1, .25, inLane, false).path) { if (first >= 0 && e[2] < 6 && !quiet && what(...pts[first]).by !== 'solid') log('something in the middle of a street', 1, pts[first][0], pts[first][1], { ...info(first), ...what(pts[first][0], pts[first][1], .3) }); return pass[n] = 1; }
    const w = way(a[0], a[1], b[0], b[1], lim + 1, 0, inLane, false); if (w.path) { const i = first < 0 ? tight : first; if (!quiet) log('street barely wide enough', foot ? 1 : 2, pts[i][0], pts[i][1], { ...info(i), ...what(pts[i][0], pts[i][1], .3) }); return pass[n] = 1; }
    let i = pts.findIndex(p => blocked(p[0], p[1], 0, false) && !w.seen(p[0], p[1])); if (i < 0) i = Math.max(0, first);
    const round = way(a[0], a[1], b[0], b[1], 25, 0, null, false).path; pass[n] = 0; let c = what(...pts[i]); if (c.by === 'nothing') c = what(pts[i][0], pts[i][1], .5); if (c.by === 'nothing') c.by = 'gap';
    if (!quiet) log(c.by === 'sea' ? 'street blocked by the sea' : 'street blocked by a ' + c.by.split(' ')[0], foot || e[2] === 6 || round ? 2 : 3, pts[i][0], pts[i][1], { ...info(i), ...c, detail: round ? 'a way round exists within 25 m' : 'no way round within 25 m' });
    return 0;
  }
  const dist = (p, x, z) => { let b = 1e9; for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], t = clamp(((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); b = Math.min(b, Math.hypot(x - p[i] - dx * t, z - p[i + 1] - dz * t)); } return b; };

  // Everything the bike can reach from the start, on a 0.5 m grid of the whole city.
  function flood(sx, sz) {
    const C = .5, w = Math.ceil((W.x1 - W.x0) / C), h = Math.ceil((W.z1 - W.z0) / C), g = new Uint8Array(w * h), X = i => W.x0 + (i + .5) * C, Z = j => W.z0 + (j + .5) * C;   // 0 free 1 shut 2 reached
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (i < 9 || j < 9 || i > w - 10 || j > h - 10 || !W.raster[(j >> 1) * W.w + (i >> 1)]) g[j * w + i] = 1;
    const s = W.seg, n = s.length / 4; for (let k = 0; k < n; k++) {
      const ax = s[4 * k], az = s[4 * k + 1], dx = s[4 * k + 2] - ax, dz = s[4 * k + 3] - az, l2 = dx * dx + dz * dz || 1, f = (v, o) => Math.floor((v - o) / C);
      const j0 = Math.max(0, f(Math.min(az, az + dz) - RW, W.z0)), j1 = Math.min(h - 1, f(Math.max(az, az + dz) + RW, W.z0)), i0 = Math.max(0, f(Math.min(ax, ax + dx) - RW, W.x0)), i1 = Math.min(w - 1, f(Math.max(ax, ax + dx) + RW, W.x0));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = X(i), z = Z(j), t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1), ex = x - ax - dx * t, ez = z - az - dz * t; if (ex * ex + ez * ez < RW * RW) g[j * w + i] = 1; }
    }
    for (const o of ALL) if (!o._gone) { const q = o.reach + RS; for (let j = Math.max(0, Math.floor((o.z - q - W.z0) / C)); j <= Math.min(h - 1, Math.floor((o.z + q - W.z0) / C)); j++) for (let i = Math.max(0, Math.floor((o.x - q - W.x0) / C)); i <= Math.min(w - 1, Math.floor((o.x + q - W.x0) / C)); i++) if (!g[j * w + i] && o.hit(X(i), Z(j), RS)) g[j * w + i] = 1; }
    const Q = new Int32Array(1 << 23), M = Q.length - 1; let a = 0, b = 0; const push = i => { if (g[i] === 0) { g[i] = 2; Q[b++ & M] = i; } };
    const run = () => { while (a < b) { const i = Q[a++ & M]; push(i + 1); push(i - 1); push(i + w); push(i - w); } }, cell = (x, z) => clamp(Math.floor((z - W.z0) / C), 0, h - 1) * w + clamp(Math.floor((x - W.x0) / C), 0, w - 1);
    const has = (x, z) => { const i = cell(x, z); return g[i] === 2 || g[i + 1] === 2 || g[i - 1] === 2 || g[i + w] === 2 || g[i - w] === 2; }, seed = (x, z) => { const i = cell(x, z); for (const k of [0, 1, -1, w, -w]) push(i + k); };
    seed(sx, sz); run();
    // the grid can miss slits that the fine check of a street got through, so join along those streets
    const mid = E.map(e => samples(e[8], 2)), hit = new Uint8Array(E.length); for (let more = true; more;) { more = false; for (let n = 0; n < E.length; n++) { if (hit[n] || !pass[n]) continue; const p = mid[n]; if (p.some(q => has(q[0], q[1]))) { hit[n] = 1; more = true; for (const q of p) seed(q[0], q[1]); run(); } } }
    for (let n = 0; n < E.length; n++) if (!pass[n]) hit[n] = mid[n].some(q => has(q[0], q[1])) ? 1 : 0;
    const nearest = (x, z, lim) => { let best = 1e9; for (let d = -lim; d <= lim; d += 1) for (let q = -lim; q <= lim; q += 1) { const l = Math.hypot(d, q); if (l < best && x + d > W.x0 && x + d < W.x1 && z + q > W.z0 && z + q < W.z1 && g[cell(x + d, z + q)] === 2) best = l; } return best; };
    const mark = new Int32Array(g.length), road = new Set(['road', 'tram'].map(n => W.surfaces.indexOf(n) + 1)); let turn = 0;
    const back = (x, z, lim) => {      // metres of free way to the nearest road; -1 where the bike never gets to
      let i = cell(x, z); if (g[i] !== 2) { i = [1, -1, w, -w].map(k => i + k).find(k => g[k] === 2); if (i === undefined) return -1; } turn++; let q = [i], d = 0; mark[i] = turn;
      while (q.length && d < lim) { const n = []; for (const i of q) { if (road.has(W.raster[((i / w | 0) >> 1) * W.w + ((i % w) >> 1)])) return d; for (const k of [1, -1, w, -w]) if (g[i + k] === 2 && mark[i + k] !== turn) { mark[i + k] = turn; n.push(i + k); } } q = n; d += .5; } return q.length ? lim : 1e3; };
    return { hit, nearest, back };
  }
  const E8 = new Map(); E.forEach((e, n) => { if (e[2] < 6) for (const [x, z] of samples(e[8], 6)) { const k = Math.floor(x / 16) + ',' + Math.floor(z / 16); let l = E8.get(k); if (!l) E8.set(k, l = new Set()); l.add(n); } });
  function roadAt(x, z) { let b = null; const a = Math.floor(x / 16), c = Math.floor(z / 16); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const n of E8.get((a + i) + ',' + (c + j)) || []) { const d = dist(E[n][8], x, z), q = d / E[n][3]; if (!b || q < b.q) b = { n, d, q }; } return b; }
  function inRoad() {      // things standing where people ride: in the inner part of a carriageway
    const see = (x, z, half, by, file) => { if (beyond(x, z)) return; const r = roadAt(x, z); if (!r) return; const e = E[r.n], inner = r.d - half; if (inner < Math.max(.9, e[3] * .15) && r.d < e[3] / 2 && ['road', 'tram'].includes(W.surfaceAt(x, z))) log('something stands in the middle of a road', 2, x, z, { edge: r.n, cls: CLS[e[2]], width: e[3], by, file, detail: `${r1(Math.max(0, inner))} m from the middle` }); };
    for (const o of ALL) if (!o._gone && !S.moving.has(o)) see(o.x, o.z, o.r || Math.min(o.w, o.l) / 2, 'solid', o._src);
    const P = W.props; for (const [k, half] of [['trees', .25], ['lamps', .1], ['spots', .3], ['parked', .9]]) for (const p of P[k]) see(p[0], p[1], half, 'data: ' + k, `build_world.py (props.${k})`);
  }
  function boxedIn(back) {      // places on the pavement from which a rider has to go a long way back to get onto the road again
    const told = []; E.forEach((e, n) => { if (e[2] > 5) return; for (const [x, z, h] of samples(e[8], 5)) for (const s of [-1, 1]) for (const off of [1, 2.2]) {
      const a = x - Math.cos(h) * s * (e[3] / 2 + off), b = z + Math.sin(h) * s * (e[3] / 2 + off); if (beyond(a, b) || !['sidewalk', 'plaza', 'path'].includes(W.surfaceAt(a, b)) || blocked(a, b, .02, false) || W.inside(a, b)) continue;
      const d0 = back(a, b, 35); if (d0 < 35 || told.some(t => Math.hypot(t[0] - a, t[1] - b) < 15)) continue;       // d0 -1: a closed pocket nobody can get into, harmless
      const d = Math.hypot(a - x, b - z), w = way(a, b, x, z, 12, .02, null, false); if (w.path) continue; told.push([a, b]);
      const c = [.3, .6, .9, 1.2, 1.6, 2, 2.6].map(q => what(a + (x - a) * q / d, b + (z - b) * q / d, .1)).find(c => c.by !== 'nothing') || {}; log('boxed in on the pavement', 2, a, b, { edge: n, cls: CLS[e[2]], ...c, detail: 'more than 35 m to the nearest way back onto the road' });
    } });
  }
  function holes() {      // small patches of 'sea' in the surface picture: invisible quays that stop the bike
    const w = W.w, h = W.h, g = W.raster, got = new Uint8Array(w * h); let small = 0, road = 0; for (let i = 0; i < w * h; i++) if (!g[i] && !got[i]) {
      const q = [i]; got[i] = 1; for (let a = 0; a < q.length; a++) { const k = q[a], x = k % w; for (const [m, ok] of [[k + 1, x < w - 1], [k - 1, x > 0], [k + w, k < w * (h - 1)], [k - w, k >= w]]) if (ok && !g[m] && !got[m]) { got[m] = 1; q.push(m); } }
      if (q.length < 60) { small++; if (q.some(k => { const x = k % w; return x && x < w - 1 && [k + 1, k - 1, k + w, k - w].some(m => W.surfaces[g[m] - 1] === 'road'); })) road++; } }
    if (small) problems.push({ cause: 'holes in the surface picture', sev: road ? 3 : 2, x: 0, z: 0, street: '', nowhere: true, by: `${small} tiny patches of sea on land, ${road} of them on a road`, file: 'build_world.py (surface.png: slivers between two surfaces) or world.js (fill them on load)', detail: 'each acts as an invisible quay' });
  }
  function groups(member) {      // connected parts of the street graph made of the edges for which member(n) holds
    const up = N.map((_, i) => i), f = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; E.forEach((e, n) => { if (member(n)) up[f(e[0])] = f(e[1]); });
    const m = new Map(); E.forEach((e, n) => { if (member(n)) { const k = f(e[0]); let g = m.get(k); if (!g) m.set(k, g = { len: 0, edges: [] }); g.len += L[n]; g.edges.push(n); } }); return [...m.values()].sort((a, b) => b.len - a.len);
  }
  function network({ only } = {}) {
    const t = performance.now(), start = W.meta.spawn; let km = 0;
    if (blocked(start[0], start[1], 0, false)) log('the start is blocked', 3, start[0], start[1], what(start[0], start[1]));
    E.forEach((e, n) => { if (only && !only.includes(n)) return; km += L[n] / 1000; checkEdge(n); }); if (only) return { problems, km };
    holes(); inRoad();
    const f = flood(start[0], start[1]); if (E.length) boxedIn(f.back); const by = CLS.map((c, k) => { let a = 0, b = 0; E.forEach((e, n) => { if (e[2] === k) { a += L[n]; if (f.hit[n]) b += L[n]; } }); return { cls: c, km: r1(a / 1000), reached: a ? r1(100 * b / a) : 100 }; });
    const tot = L.reduce((a, b) => a + b, 0), got = L.reduce((a, b, n) => a + (f.hit[n] ? b : 0), 0);
    for (const g of groups(n => !f.hit[n])) { const n = g.edges.reduce((a, b) => L[b] > L[a] ? b : a), p = E[n][8], m = (p.length >> 2) * 2, drive = g.edges.some(k => E[k][2] < 6); const b = W.inside(p[m], p[m + 1]), edge = Math.min(p[m] - W.x0, W.x1 - p[m], p[m + 1] - W.z0, W.z1 - p[m + 1]) < 6;
      log('streets cut off from the start', edge ? 1 : drive && g.len > 60 ? 3 : g.len > 60 ? 2 : 1, p[m], p[m + 1], { edge: n, cls: CLS[E[n][2]], detail: `${Math.round(g.len)} m in ${g.edges.length} pieces`, by: edge ? 'edge of the world' : b ? (b.landmark ? 'landmark ' + b.landmark : 'inside a building') : 'walls, solids or sea all round', file: edge ? 'build_world.py (street outside the 4 m border)' : 'build_world.py (streets against buildings)' }); }
    const landmarks = LM.map(l => { const d = f.nearest(l.x, l.z, Math.ceil(l.r) + 40), ok = d <= l.r; if (!ok) log('landmark cannot be reached', 3, l.x, l.z, { by: l.id, detail: `nearest reachable point ${Math.round(d)} m, radius ${l.r} m` }); return { id: l.id, ok, nearest: Math.round(d) }; });
    const dg = groups(n => E[n][2] < 7), all = groups(() => true), dl = dg.reduce((a, g) => a + g.len, 0);
    return { km: r1(km), seconds: r1((performance.now() - t) / 1000), reachable: r1(100 * got / tot), byClass: by, landmarks, blockedEdges: pass.length - pass.reduce((a, b) => a + b, 0), graph: { parts: all.length, biggest: r1(100 * all[0].len / tot), driveParts: dg.length, driveBiggest: r1(100 * dg[0].len / dl) } };
  }

  // ---- riding ----
  const adj = N.map(() => []); E.forEach((e, n) => { adj[e[0]].push(n); if (e[1] !== e[0]) adj[e[1]].push(n); });
  const COST = [1.3, 1.1, 1, 1, 1, 1.1, 1.4, 1.6], seen = new Uint8Array(E.length), shut = new Uint8Array(E.length);
  function plan(from, goal) {      // Dijkstra to the first node for which goal(node) holds; -> [{n, rev}]
    const d = new Map([[from, 0]]), prev = new Map(), heap = [[0, from]], done = new Set();
    const pop = () => { const top = heap[0], l = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= l[0]) break; heap[i] = heap[c]; i = c; } heap[i] = l; } return top; };
    const put = v => { let i = heap.push(v) - 1; while (i && heap[(i - 1) >> 1][0] > v[0]) { heap[i] = heap[(i - 1) >> 1]; i = (i - 1) >> 1; } heap[i] = v; };
    while (heap.length) { const [c, u] = pop(); if (done.has(u)) continue; done.add(u); if (goal(u)) { const out = []; for (let k = u; k !== from;) { const [p, n, rev] = prev.get(k); out.push({ n, rev }); k = p; } return out.reverse(); }
      for (const n of adj[u]) if (!shut[n]) { const e = E[n], rev = e[1] === u && e[0] !== u, v = rev ? e[0] : e[1], k = c + L[n] * COST[e[2]] * (rev && e[4] ? 2.5 : 1); if (k < (d.get(v) ?? 1e9)) { d.set(v, k); prev.set(v, [u, n, rev]); put([k, v]); } } }
    return null;
  }
  function track(route) {      // edges -> points every metre on the right half of the road: [x, z, edge, half width]
    const out = []; for (const { n, rev } of route) { const e = E[n], p = e[8], q = rev ? (() => { const a = []; for (let i = p.length - 2; i >= 0; i -= 2) a.push(p[i], p[i + 1]); return a; })() : p;
      const off = e[2] === 7 ? 0 : e[2] === 3 || e[2] === 4 ? Math.min(e[3] / 4, Math.max(.4, e[3] / 2 - 2.9)) : e[3] / 4;      // residential: keep clear of parked cars
      for (const [x, z, h] of samples(q, 1)) { if (beyond(x, z)) continue; const o = Math.min(off, 3.2); out.push([x - Math.cos(h) * o, z + Math.sin(h) * o, n, e[3] / 2]); } }
    for (let i = 1; i + 1 < out.length; i++) { out[i][0] = (out[i - 1][0] + out[i][0] * 2 + out[i + 1][0]) / 4; out[i][1] = (out[i - 1][1] + out[i][1] * 2 + out[i + 1][1]) / 4; }
    return out;
  }
  function visible(x, z, tx, tz) { const d = Math.hypot(tx - x, tz - z), n = Math.ceil(d / .4); for (let i = 1; i <= n; i++) if (blocked(x + (tx - x) * i / n, z + (tz - z) * i / n, .06)) return i / n * d; return 99; }

  let B = null;      // the robot
  function start(o = {}) {
    const seed = o.seed || 1, of = o.of || 1; let s = seed * 7919 + 13; const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const order = E.map((e, n) => n).sort((a, b) => E[a][8][0] - E[b][8][0]), mine = new Uint8Array(E.length); order.forEach((n, i) => { if (Math.floor(i * of / order.length) === (seed - 1) % of) mine[n] = 1; });
    const home = LM.map(l => { let b = [1e9, 0]; E.forEach(e => { if (e[2] < 7) for (const k of [e[0], e[1]]) { const d = Math.hypot(N[k][0] - l.x, N[k][1] - l.z); if (d < b[0]) b = [d, k]; } }); return { id: l.id, node: b[1], d: b[0] }; });
    const sp = W.meta.spawn; let sn = 0, bd = 1e9; N.forEach((p, i) => { const d = Math.hypot(p[0] - sp[0], p[1] - sp[1]); if (d < bd && adj[i].some(n => E[n][2] < 5)) { bd = d; sn = i; } });
    const legs = []; if (o.legs !== false) { if (seed === 1) for (const h of home) legs.push({ from: { id: 'spawn', node: sn }, to: h }); let k = 0; for (let a = 0; a < home.length; a++) for (let b = a + 1; b < home.length; b++) if (k++ % of === (seed - 1) % of) legs.push(rand() < .5 ? { from: home[a], to: home[b] } : { from: home[b], to: home[a] }); }
    if (o.routes) legs.splice(0, legs.length, ...o.routes.map(([a, b]) => ({ from: home.find(h => h.id === a) || { id: 'spawn', node: sn }, to: home.find(h => h.id === b) })));
    B = { looks: 0, turned: 0, o, rand, mine, legs, done: [], path: [], i: 0, t: 0, km: 0, stuckT: 0, best: 0, back: 0, side: 1, tries: 0, last: null, swerve: 0, next: 60, wait: 0, node: sn, leg: null, detour: null, rides: 0, ticks: 0, over: false, moved: 0, inside: 0, low: 0, v: -9, touch: 0, bumps: 0, glued: 0, cam: 0, lost: 0, seaT: 0, thr: new Map(), hist: [] };
    R.manual = true; R.play?.(); if (!start.heard) start.heard = R.events.on('teleport', () => { if (B && !B.mine2) { log('the bike jumped back to the start', 3, B.last?.[0] ?? 0, B.last?.[1] ?? 0, { file: 'bike.js (NaN) or a module calling rider.reset' }); fresh(); } });
    if (o.solo) { B.legs = []; route(o.solo, true); } else next(true);
    return true;
  }
  const place = (x, z, h) => { B.mine2 = true; R.rider.reset(x, z, h); B.mine2 = false; B.last = [x, z]; B.hist = []; };
  const fresh = () => { B.stuckT = 0; B.back = 0; B.tries = 0; B.detour = null; B.last = null; };
  function route(r, jump) {
    B.path = track(r); B.i = 0; B.route = r; fresh(); B.rides++; const l = r[r.length - 1]; B.end = l.rev ? E[l.n][0] : E[l.n][1];
    if (B.path.length < 4) { for (const q of r) seen[q.n] = 1; B.node = B.end; if (B.depth > 20) { B.over = true; return; } B.depth = (B.depth || 0) + 1; next(true); B.depth = 0; return; }
    if (jump) { const p = B.path, k = Math.min(2, p.length - 1); let q = 0; while (q < k && blocked(p[q][0], p[q][1])) q++; place(p[q][0], p[q][1], Math.atan2(p[k][0] - p[0][0], p[k][1] - p[0][1])); }
  }
  function next(jump) {
    for (let g = 0; g < 30; g++) {
      if (B.legs.length) { const l = B.leg = B.legs.shift(), r = plan(l.from.node, u => u === l.to.node); if (r?.length) return route(r, jump || B.node !== l.from.node); if (!r) { log('no route between landmarks', 2, N[l.to.node][0], N[l.to.node][1], { by: l.from.id + ' to ' + l.to.id, file: 'streets.json graph (build_world.py)' }); B.done.push([l.from.id, l.to.id, 'no route']); } continue; }
      if (B.o.routes || B.o.solo) { B.over = true; return; }
      B.leg = null; const fit = n => !seen[n] && !shut[n] && B.mine[n] && (E[n][2] < 7 || L[n] > 15), r = plan(B.node, u => adj[u].some(fit));
      if (r) { let u = B.node; for (const s of r) u = s.rev ? E[s.n][0] : E[s.n][1]; for (let k = 0; k < 12; k++) { const c = adj[u].filter(n => fit(n) && !r.some(s => s.n === n)); if (!c.length) break; const n = c[Math.floor(B.rand() * c.length)], rev = E[n][1] === u && E[n][0] !== u; r.push({ n, rev }); u = rev ? E[n][0] : E[n][1]; } if (r.length) return route(r, jump); }
      const left = []; for (let n = 0; n < E.length; n++) if (fit(n)) left.push(n); if (!left.length) { B.over = true; return; } B.node = E[left[Math.floor(B.rand() * left.length)]][0]; jump = true;
    }
    B.over = true;
  }
  function give(cause, sev, info) {      // log, lift the bike past the trouble, go on
    const r = R.rider, p = B.path[Math.min(B.i, B.path.length - 1)], n = p?.[2] ?? -1; log(cause, sev, r.x, r.z, { h: turn(r.h), edge: n, cls: n < 0 ? '' : CLS[E[n][2]], v: r1(r.v), ...info });
    if (n >= 0) shut[n] = 1; if (B.leg) B.done.push([B.leg.from.id, B.leg.to.id, cause]);
    const k = B.route.findIndex(s => s.n === n), rest = B.route.slice(k + 1); if (k >= 0 && rest.length) { const l = B.leg; route(rest, true); B.leg = null; if (l) B.done.pop(), B.done.push([l.from.id, l.to.id, 'got stuck on the way']); } else { B.node = E[Math.max(0, n)][1]; next(true); }
  }
  const auto = { steer: 0, pedal: 0, brake: 0, sprint: false }; R.input && (R.input.auto = null);
  function think(dt) {      // 20 times a second: look, choose, steer
    const r = R.rider, P = B.path; if (!P.length || B.over) return; auto.steer = auto.brake = 0; auto.pedal = 1; auto.sprint = false;
    B.hist.push([r1(r.x), r1(r.z), r1(Math.atan2(Math.sin(r.h), Math.cos(r.h))), r1(r.v), B.i, r1(P[B.i][0]), r1(P[B.i][1]), B.back > 0 ? 'back' : B.swerve > 0 ? 'swerve' : B.detour ? 'detour' : '']); if (B.hist.length > 160) B.hist.shift();
    const near = (T, i) => { let b = i, bd = 1e9; for (let k = Math.max(0, i - 3); k < Math.min(T.length, i + 10); k++) { const d = (T[k][0] - r.x) ** 2 + (T[k][1] - r.z) ** 2; if (d < bd) { bd = d; b = k; } } return b; };
    const i = near(P, B.i); if (i > B.best || B.i > i + 20) { } if (i > B.i) { for (let k = B.i; k < i; k++) if (P[k][2] !== P[k + 1][2]) seen[P[k][2]] = 1; B.i = i; B.stuckT = 0; B.tries = 0; B.sinceDetour = 0; } else B.stuckT += dt;
    if (P.length - 1 - B.i < 3 && Math.hypot(P[P.length - 1][0] - r.x, P[P.length - 1][1] - r.z) < 6) { seen[P[P.length - 1][2]] = 1; if (B.leg) B.done.push([B.leg.from.id, B.leg.to.id, 'ok']); B.node = B.end; return next(false); }
    // backing up after a bump
    if (B.back > 0) { B.back -= dt; auto.pedal = 0; auto.brake = 1; const g = P[Math.min(P.length - 1, B.i + 4)], w = Math.atan2(g[0] - r.x, g[1] - r.z), q = Math.atan2(Math.sin(w - r.h), Math.cos(w - r.h)); auto.steer = r.v < -.2 ? (B.tries > 3 && B.tries % 2 ? B.side : clamp(q * 2, -1, 1)) : 0; if (Math.abs(q) < .25 && B.back < .5) B.back = 0; return; }
    if (B.swerve > 0) { B.swerve -= dt; auto.steer = B.side; return; }
    if (B.stuckT > (B.detour ? 14 : 6)) {
      const j = Math.min(P.length - 1, B.i + 14), mv = nearMoving(r.x, r.z);
      if (mv && B.stuckT < 25) { auto.pedal = 0; auto.brake = Math.abs(r.v) > .2 ? 1 : 0; return; }       // someone is in the way: wait a while
      let goal = null, g = null; if (!B.detour) for (const q of [j, Math.min(P.length - 1, B.i + 30), Math.min(P.length - 1, B.i + 6)]) { goal = P[q]; g = way(r.x, r.z, goal[0], goal[1], 22, .05); if (g.path && g.path.length > 4) { B.detour = { path: g.path, i: 0, to: q }; const m = r1(g.path.length * .27); log('had to go round something', m > 25 && E[P[B.i][2]][2] < 6 ? 2 : 1, r.x, r.z, { h: turn(r.h), edge: P[B.i][2], cls: CLS[E[P[B.i][2]][2]], detail: `detour of ${m} m`, ...blockerNear(P, B.i) }); break; } }
      if (B.detour && !B.detour.used) { B.detour.used = 1; B.stuckT = 6; B.back = .8; return; }
      const c = blockerNear(P, B.i), why = B.detour ? 'wedged: a way on exists but the bike does not get through' : 'no way on'; const cl = E[P[B.i][2]][2];
      return give(c.by === 'sea' ? 'stopped by an invisible hole in the ground' : mv ? 'held up by a vehicle' : B.detour ? 'bike wedged' : 'stuck', cl < 6 ? 3 : 2, { ...c, detail: why });
    }
    if (r.stuck > .7 || (Math.abs(r.v) < .25 && B.slow > 1.2)) { B.back = Math.min(2.6, 1.3 + .35 * B.tries); B.tries++; B.side = -B.side; B.slow = 0; return; }
    B.slow = Math.abs(r.v) < .25 ? (B.slow || 0) + dt : 0;
    // where to look
    const D = B.detour; let tx, tz, ahead = clamp(Math.abs(r.v) * .85, 2.2, 6.5), T = P, k = B.i, vmax = 7.6;
    if (D) { let b = D.i, bd = 1e9; for (let q = D.i; q < Math.min(D.path.length, D.i + 24); q++) { const d = Math.hypot(D.path[q][0] - r.x, D.path[q][1] - r.z); if (d < bd) { bd = d; b = q; } } if (b > D.i) { D.i = b; B.stuckT = Math.min(B.stuckT, 7); } if (D.path.length - D.i < 8) { B.detour = null; B.i = Math.max(B.i, D.to - 2); B.stuckT = 0; } const q = D.path[Math.min(D.path.length - 1, D.i + 6)]; tx = q[0]; tz = q[1]; vmax = 2.2; }
    else {
      const m = Math.min(P.length - 1, k + Math.round(ahead)), q = P[m], a = P[Math.max(0, m - 1)], c = P[Math.min(P.length - 1, m + 1)], hx = c[0] - a[0], hz = c[1] - a[1], l = Math.hypot(hx, hz) || 1, nx = -hz / l, nz = hx / l;      // right of the way
      tx = q[0]; tz = q[1]; let free = visible(r.x, r.z, tx, tz);
      if (free < 90) { let best = free; for (const o of [.6, -.6, 1.2, -1.2, 1.9, -1.9, 2.7, -2.7, 3.6, -3.6, 4.6, -4.6]) { if (Math.abs(o) > q[3] * 2 + 1.5) break; const x = q[0] + nx * o, z = q[1] + nz * o, f = visible(r.x, r.z, x, z); if (f > best + .3) { best = f; tx = x; tz = z; if (f > 90) break; } } vmax = best > 90 ? 4.5 : clamp(best * 1.1, 1.3, 4); }
      const look = 3 + r.v * r.v / 7; let h0 = r.h; for (let q = 2; q < look + 4 && k + q + 2 < P.length; q += 2) { const A = P[k + q], C = P[k + q + 2], h = Math.atan2(C[0] - A[0], C[1] - A[1]), t = Math.abs(Math.atan2(Math.sin(h - h0), Math.cos(h - h0))); vmax = Math.min(vmax, t > 1.1 ? 2.6 : t > .7 ? 3.6 : t > .4 ? 5.2 : 99); }
      if (B.o.wild !== false && r.distance > B.next) { B.next = r.distance + 80 + 240 * B.rand(); B.swerve = .5 + .6 * B.rand(); B.side = B.rand() < .5 ? -1 : 1; }      // people do not ride perfectly
      if (vmax >= 7 && E[P[k][2]][2] < 4 && B.rides % 3 === 0) { auto.sprint = true; vmax = 11.5; }
    }
    const want = Math.atan2(tx - r.x, tz - r.z), dh = Math.atan2(Math.sin(want - r.h), Math.cos(want - r.h)); auto.steer = clamp(-dh * 2.4, -1, 1); vmax = Math.min(vmax, Math.abs(dh) > 1 ? 1.7 : Math.abs(dh) > .6 ? 3 : 99);
    // facing away in a lane too narrow to swing round in: turn in three goes, as people do
    const old = B.hist[B.hist.length - 20]; if (Math.abs(dh) > 1.2 && old && B.t - (B.turned || 0) > 1 && Math.abs(Math.atan2(Math.sin(r.h - old[2]), Math.cos(r.h - old[2]))) < .3) { B.turned = B.t + 1.8; B.back = 1.8; return; }
    if (r.v > vmax + 1) { auto.brake = 1; auto.pedal = 0; } else if (r.v > vmax) auto.pedal = 0;
  }
  const nearMoving = (x, z) => { for (const o of S.moving) if (Math.hypot(o.x - x, o.z - z) < o.reach + 2.2) return o; return null; };
  function blockerNear(P, i) { const r = R.rider, h = r.h; for (const d of [0, .4, .8, 1.3, 2]) for (const s of [0, .4, -.4]) { const x = r.x + Math.sin(h) * d - Math.cos(h) * s, z = r.z + Math.cos(h) * d + Math.sin(h) * s; const c = what(x, z, .1); if (c.by !== 'nothing') return c; } for (let k = i; k < Math.min(P.length, i + 15); k++) { const c = what(P[k][0], P[k][1]); if (c.by !== 'nothing') return c; } return { by: 'nothing found' }; }
  function check(dt) {      // after every physics step
    const r = R.rider; if (B.last) {
      const d = Math.hypot(r.x - B.last[0], r.z - B.last[1]), over = d - Math.abs(r.v) * dt; if (!isFinite(d)) { log('position is not a number', 3, B.last[0], B.last[1], { file: 'bike.js' }); place(...W.meta.spawn); return fresh(); }
      if (r.v > 3) B.v = B.t;      // every touch of a wall at a flat angle and at speed, and whether the bike rolls on
      if (B.touch) { if (r.v < .6) { B.glued++; B.where = [r1(r.x), r1(r.z)]; B.touch = 0; } else if (B.t - B.touch > .6) B.touch = 0; }
      else if (B.ticks % 3 === 0 && B.t > 1 && B.t - B.v < .1 && !auto.brake) { const fx = Math.sin(r.h), fz = Math.cos(r.h), p = W.pushOut(r.x + fx * .55, r.z + fz * .55, RW + .03), into = p ? -(p.nx * fx + p.nz * fz) : 0; if (into > .1 && into < .75) { B.bumps++; B.touch = B.t; } }
      if (over > .5) log('shoved ' + (over > 3 ? 'far ' : '') + 'in one step', 3, r.x, r.z, { h: turn(r.h), detail: `${r1(over)} m from ${r1(B.last[0])},${r1(B.last[1])}`, ...what(B.last[0], B.last[1], .3) }); B.km += d < 5 ? d / 1000 : 0; B.last[0] = r.x; B.last[1] = r.z; } else B.last = [r.x, r.z];
    if (B.ticks++ % 12) return;
    const b = W.inside(r.x, r.z); if (b) { if (++B.inside === 2) return give('inside a building', 3, { by: b.landmark ? 'landmark ' + b.landmark : 'building', building: b.i, file: 'bike.js (pushOut) / buildings.json' }), B.inside = 0; } else B.inside = 0;
    if (W.surfaceAt(r.x, r.z) === 'sea') { if (++B.seaT === 3) return give('in the sea', 3, { by: 'sea', file: 'bike.js (quay check) / surface.png' }), B.seaT = 0; } else B.seaT = 0;
    if (Math.abs(r.y - W.heightAt(r.x, r.z)) > .3 && r.surface !== 'sea') { if (++B.low === 5) log('wrong height above the ground', 2, r.x, r.z, { detail: `y ${r1(r.y)}`, file: 'bike.js' }); } else B.low = 0;
    for (const o of S.moving) if (Math.hypot(o.x - r.x, o.z - r.z) < o.reach + .5) { const h = o.hit(r.x, r.z, 0); const k = (B.thr.get(o) || 0); if (h) { B.thr.set(o, k + 1); if (k === 3) log('vehicle drives through the bike', 3, r.x, r.z, { by: 'moving solid', file: o._src || 'traffic.js / tram.js', detail: `${r1(h.depth)} m deep` }); } else if (k) B.thr.delete(o); }
  }
  function run(ms, full) {      // physics only, or everything with full
    const t = performance.now(), had = bad; R.input.auto = auto; let sim = 0;
    while (performance.now() - t < ms && !B.over) {
      think(1 / 20); if (B.over) break;
      if (full) for (let k = 0; k < 3 && !B.over; k++) { const s0 = performance.now(); R.advance(1 / 60); check(1 / 60); spend(performance.now() - s0); if (k === 0) { const s = performance.now(); R.render(); cost('render', performance.now() - s); } }
      else for (let k = 0; k < 6 && !B.over; k++) { R.rider.step(1 / 120, R.input.read()); check(1 / 120); }
      eye(full); if (full && ++B.looks % 5 === 0) ghosts(); if (Math.abs(R.rider.v) < .5) B.lost += .05;
      sim += .05; B.t += .05; if (full && bad > had) break;
    }
    return { over: B.over, sim: B.t, km: B.km, news: bad - had, left: B.legs.length };
  }
  // The picture must never be taken from inside a wall. 0.14 m: how far the near plane reaches sideways.
  function eye(full) {
    const c = R.cam, k = R.camera.position, r = R.rider; if (!full) { c.mode = B.rides % 4 === 3 ? (home0 === 'eyes' ? 'chase' : 'eyes') : home0; c.update(.05); }
    let by = null; const b = W.inside(k.x, k.z), w = wall(k.x, k.z, .14); if (b && k.y < b.h) by = b.landmark ? 'inside landmark ' + b.landmark : 'inside a building'; else if (w !== undefined && k.y < (w >= 0 ? W.buildings[w].h : 3)) by = 'cutting through a wall'; else if (k.y < .15) by = 'under the ground'; else if (!isFinite(k.x + k.y + k.z)) by = 'nowhere (NaN)';
    if (!by && full && B.looks % 6 === 0) { const h = look(k, new THREE.Vector3(0, 0, -1).applyQuaternion(R.camera.quaternion), .35, true) || look(k, new THREE.Vector3(Math.sin(r.h), 0, Math.cos(r.h)), .35, true); if (h) by = 'inside something drawn by ' + h; }
    if (by && !B.cam) log('camera ' + (by.startsWith('cut') ? by : 'ends up inside something'), 2, r.x, r.z, { h: turn(r.h), by, file: 'bike.js (createCamera, ' + c.mode + ' view)' }); B.cam = by ? 1 : 0;
  }
  const THREE = R.THREE, caster = new THREE.Raycaster(), home0 = R.cam?.mode || 'eyes';
  const owner = o => { while (o) { if (o.userData._src) return o.userData._src; if (o === R.camera) return 'the camera rig'; o = o.parent; } return 'unknown'; };
  function look(at, dir, far, noRider) {      // the first drawn thing along a short line, by the file that drew it
    caster.set(at, dir); caster.near = 0; caster.far = far; caster.camera = R.camera; const list = []; R.scene.traverseVisible(o => { if (!(o.isMesh) || o.isSkinnedMesh && o._skip) return; const m = o.material; if (!m || Array.isArray(m) && !m.length || m.depthWrite === false || m.transparent && m.opacity < .5) return; if (o.isInstancedMesh && o.count > 4000) return; const f = owner(o); if (/sky|ground|markings|rider|camera/.test(f)) return; if (o.isInstancedMesh) o.boundingSphere = null; list.push(o); });
    const h = []; for (const o of list) { try { o.raycast(caster, h); } catch { } } h.sort((a, b) => a.distance - b.distance); return h.length ? owner(h[0].object) : null;
  }
  function ghosts() {      // riding straight through something that is drawn but not solid
    const r = R.rider, g = B.ghost; B.ghost = [r.x, r.z]; if (!g) return; const d = Math.hypot(r.x - g[0], r.z - g[1]); if (d < .1 || d > 4) return; const dir = new THREE.Vector3((r.x - g[0]) / d, 0, (r.z - g[1]) / d); let f = null; for (const y of [.6, 1.3]) f ||= look(new THREE.Vector3(g[0], y, g[1]), dir, d);
    if (f && (B.gt ?? -1) < B.t) { B.gt = B.t + 1; log('rode through something drawn', /people|traffic|tram/.test(f) ? 3 : 2, r.x, r.z, { h: turn(r.h), by: f, file: f, detail: 'it looks solid but is not in ctx.solids' }); }
  }
  const costs = {}; function cost(n, v) { const c = costs[n] ||= { n: 0, sum: 0, max: 0, slow: 0, at: null }; c.n++; c.sum += v; if (c.n > 60) { if (v > 8) c.slow++; if (v > c.max) { c.max = v; c.at = [r1(R.rider.x), r1(R.rider.z)]; } } }
  function spend(total) { cost('step', total); }
  function meter() { for (const n in R.modules) { const m = R.modules[n]; if (!m.update || m._met) continue; const f = m.update; m._met = 1; m.update = function (dt) { const s = performance.now(); f.call(m, dt); cost(n, performance.now() - s); }; } }
  function result() {
    if (B && B.bumps > 9 && B.glued / B.bumps > .3) problems.push({ cause: 'a glancing bump stops the bike dead', sev: 2, x: B.where[0], z: B.where[1], street: '', nowhere: true, by: 'walls', file: 'bike.js (speed loss on a hit)', detail: `${B.glued} of ${B.bumps} bumps at a flat angle took all its speed (below 0.6 m/s within 0.6 s)` });
    const ridden = []; let a = 0, tot = 0; for (let n = 0; n < E.length; n++) { tot += L[n]; if (seen[n]) { a += L[n]; ridden.push(n); } } const c = {}; for (const k in costs) { const q = costs[k]; c[k] = { mean: Math.round(q.sum / q.n * 100) / 100, max: r1(q.max), over8ms: q.slow, frames: q.n, at: q.at }; }
    return { problems, ridden, bumps: B ? [B.bumps, B.glued] : null, standing: B ? Math.round(100 * B.lost / (B.t || 1)) : 0, km: r1(B?.km || 0), sim: Math.round(B?.t || 0), covered: r1(100 * a / tot), legs: B?.done || [], cost: c, solids: counts(), errors: [...new Set(R.status.errors)], modules: R.status.modules };
  }
  const ALL = window.__solids || new Set(); function counts() { const c = {}; for (const o of ALL) if (!o._gone) c[o._src || '?'] = (c[o._src || '?'] || 0) + 1; c.moving = S.moving.size; return c; }
  // Modules make things solid only near the rider. Carry the rider over the whole city once and keep everything that becomes solid.
  async function harvest() {
    window.__keep = new Map(); for (const o of ALL) __keep.set([o.x, o.z, o._src].join(), 1); R.manual = true; const t = performance.now(), wait = () => new Promise(r => setTimeout(r)), stops = []; for (let x = W.x0 + 150, k = 0; x < W.x1; x += 300, k++) for (let z = W.z0 + 150; z < W.z1; z += 300) if (E.some(e => Math.hypot(e[8][0] - x, e[8][1] - z) < 260)) stops.push([k, x, k % 2 ? -z : z]); stops.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
    for (const [k, x, z] of stops) { Object.assign(R.rider, { x, z: k % 2 ? -z : z, v: 0 }); let still = 0, n = ALL.size; for (let q = 0; q < 60 && still < 5; q++) { R.stream.step(20); for (const m of Object.values(R.modules)) try { m.update?.(.05); } catch { } await wait(); still = ALL.size === n ? still + 1 : 0; n = ALL.size; } }
    const s = W.seg, walls = []; for (let k = 0; k < W.owner.length; k++) if (W.owner[k] < 0) walls.push([...s.slice(4 * k, 4 * k + 4), (window.__walls || {})[k]]); return { ms: Math.round(performance.now() - t), stops: stops.length, counts: counts(), walls, solids: [...ALL].map(o => ({ x: o.x, z: o.z, r: o.r, w: o.w, l: o.l, h: o.h, _src: o._src })) };
  }
  function stand(g) { const have = new Set([...ALL].map(o => [o.x, o.z].join())); for (const o of g.solids) if (!have.has([o.x, o.z].join())) S.add(o); const old = W.owner.filter(o => o < 0).length; if (!old) { window.__walls ||= {}; for (const w of g.walls) { W.addWall(...w); __walls[W.owner.length - 1] = w[4]; } } return counts(); }
  // Before the other modules exist: stand simple solids where the city data says things will stand.
  function props() { const P = W.props; const add = (o, s) => { S.add(o); o._src = s; }; for (const t of P.trees) add({ x: t[0], z: t[1], r: .22 }, 'props.trees (source ' + t[2] + ')'); for (const l of P.lamps) add({ x: l[0], z: l[1], r: .1 }, 'props.lamps'); for (const p of P.parked) add({ x: p[0], z: p[1], w: 1.75, l: 4.2, h: p[2] }, 'props.parked'); for (const w of P.walls) { const q = w[2], id = W.owner.length; for (let i = 0; i + 3 < q.length; i += 2) W.addWall(q[i], q[i + 1], q[i + 2], q[i + 3]); for (let k = id; k < W.owner.length; k++) W.owner[k] = -2; } return counts(); }
  // ---- does the robot see real trouble, and only real trouble? ----
  function selftest() {
    const out = {}, clean = n => { const k = problems.length; checkEdge(n); const r = problems.length === k; problems.length = k; return r; }; let n = E.findIndex((e, i) => e[2] === 4 && L[i] > 70 && L[i] < 140 && e[8].length < 12 && clean(i)); const e = E[n], p = samples(e[8], 1), m = p[p.length >> 1], q = p[(p.length >> 1) + 12];
    const go = () => { const k = problems.length; shut[n] = 0; network({ only: [n] }); start({ solo: [{ n, rev: false }], wild: false }); run(3000); const f = problems.splice(k); go.ends = [...(go.ends || []), `x ${r1(R.rider.x)} z ${r1(R.rider.z)} after ${r1(B.t)} s, ${r1(B.km * 1000)} m`]; return f.filter(v => v.sev > 1).map(v => v.cause + ' @' + Math.round(Math.hypot(v.x - m[0], v.z - m[1])) + 'm by ' + (v.file || v.by)); };
    out.street = W.streetName(m[0], m[1])?.[0]; out.at = m.map(r1); out.clean = go();
    let off = S.add({ x: m[0], z: m[1], r: .3 }); out.bollard = go(); off();
    off = S.add({ x: m[0], z: m[1], w: 60, l: 1, h: m[2] }); out.barrier = go(); off(); off = S.add({ x: m[0], z: m[1], w: 200, l: 1, h: m[2] }); out.longBarrier = go(); off();
    off = [-1, 1].map(s => S.add({ x: m[0] + Math.cos(m[2]) * s * 15.4, z: m[1] - Math.sin(m[2]) * s * 15.4, w: 29, l: 1, h: m[2] })); out.gap180cm = go(); off.forEach(f => f());
    const k0 = problems.length; start({ solo: [{ n, rev: false }], wild: false }); run(150); const step = R.rider.step; let c = 0; R.rider.step = (a, b) => { step(a, b); if (++c === 200) R.rider.x += 1.2; }; place(p[2][0], p[2][1], p[2][2]); B.path = track([{ n, rev: false }]); B.i = 0; B.over = false; run(1500); R.rider.step = step; out.shove = problems.splice(k0).map(v => v.cause);
    const k1 = problems.length; start({ solo: [{ n, rev: false }], wild: false }); c = 0; R.rider.step = (a, b) => { if (++c === 150) R.rider.v = NaN; step(a, b); }; run(1500); R.rider.step = step; out.nan = problems.splice(k1).map(v => v.cause); out.after = go(); out.ends = go.ends;
    // the annoyances: a crate in the road, a long railed-off strip of pavement with one end shut, a drawn crate without a solid, a van that drives through the bike
    const near = (f, x, z) => { const k = problems.length; f(); return problems.splice(k).filter(v => Math.hypot(v.x - x, v.z - z) < 6).map(v => v.cause); }, c5 = samples(e[8], 5)[Math.round(p.length / 10)], side = [c5[0] - Math.cos(c5[2]) * (e[3] / 2 + 1), c5[1] + Math.sin(c5[2]) * (e[3] / 2 + 1)];
    out.before = [...near(inRoad, m[0], m[1]), ...near(() => boxedIn(flood(...p[2]).back), ...side)]; const offs = [S.add({ x: m[0], z: m[1], w: 1, l: 1, h: 0 })]; for (const [q, l, u] of [[1, 80, 0], [3.2, 80, 0], [2.1, 2.4, 40]]) offs.push(S.add({ x: c5[0] - Math.cos(c5[2]) * (e[3] / 2 - .9 + q) + Math.sin(c5[2]) * u, z: c5[1] + Math.sin(c5[2]) * (e[3] / 2 - .9 + q) + Math.cos(c5[2]) * u, w: u ? 2.4 : .1, l: u ? .1 : 80, h: c5[2] }));
    out.crate = near(inRoad, m[0], m[1]); offs.shift()(); out.ring = near(() => boxedIn(flood(...p[2]).back), ...side); offs.forEach(f => f());
    const box = new THREE.Mesh(new THREE.BoxGeometry(6, 3, 1), new THREE.MeshBasicMaterial()); box.position.set(m[0], 1.5, m[1]); box.rotation.y = m[2]; R.scene.add(box); box.updateMatrixWorld(true); out.drawn = near(() => { start({ solo: [{ n, rev: false }], wild: false }); while (!run(2500, true).over && B.t < 60); }, m[0], m[1]); R.scene.remove(box);
    const van = { x: 0, z: 0, w: 1.9, l: 5, h: 0 }; S.addMoving(van); van.hit = (h => (x, z, r) => r > .4 ? null : h(x, z, r))(van.hit); const k2 = problems.length; start({ solo: [{ n, rev: false }], wild: false }); while (!B.over && B.t < 20) { van.x = R.rider.x; van.z = R.rider.z; run(1); } out.van = [...new Set(problems.splice(k2).map(v => v.cause))]; S.moving.delete(van);
    out.annoyances = !out.before.length && out.crate.some(t => /middle/.test(t)) && out.ring.some(t => /boxed/.test(t)) && out.drawn.some(t => /drawn/.test(t)) && out.van.some(t => /vehicle/.test(t));
    out.ok = !out.clean.length && !out.bollard.length && !out.gap180cm.length && !out.after.length && out.barrier.some(t => /blocked/.test(t)) && out.barrier.some(t => /go round|^stuck/.test(t)) && out.longBarrier.some(t => /^stuck/.test(t)) && out.shove.some(t => /shoved/.test(t)) && out.nan.length > 0 && out.annoyances; return out;
  }
  window.ROBOT = { hist: () => B.hist, network, harvest, stand, start, run, result, meter, props, selftest, problems, what, way, counts, landmarks: () => LM.map(l => l.id) };
})();
