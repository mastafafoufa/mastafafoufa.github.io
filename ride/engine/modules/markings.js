// Everything painted on or worn into the road: lane lines, stop lines, arrows, zebra crossings, red junction boxes,
// and near the rider the traces of traffic (tyre-dark lanes, oil, cracks, tar seams, repairs, manholes).
// One transparent batched mesh, one draw call. Lines are cut wherever another street, a crossing or the tram passes.
import * as THREE from 'three';
import { hash } from '../lib.js';
import { groundAtlas, tileBatch, geometry, surface, roundabouts } from './ground.js';

const WEAR = 0, LINE = 1, DASH = 2, YIELD = 3, ZEBRA = 4, REDZEBRA = 5, BOX = 6, SHAPE = 7;

const PAINT = /* glsl */`
  int k = int(vM.z + .5); vec2 W = vW.xz; float x = vM.x * .01, u = vM.y * .02, away = length(vViewPosition), a = 1.; vec3 road = L(0., W / 2.6), c = vec3(.74, .73, .69), n1 = N(W / 67.), fine = N(W / 2.3); float h_ = lum(road);
  if (k == ${WEAR}) {                                                // x is counted in lanes here
    if (away > 170.) discard;
    float q = vM.x * .001, m = (fract(q) - .5) * 3.3, lane = floor(q), across = q * 3.3, cell, s; vec3 along = N(vec2(u / 41., lane * .37 + .1)), ink = vec3(.012), sum = vec3(0.); a = 0.;
    #define OVER(col, al) { float A_ = clamp(al, 0., 1.); sum = mix(sum, col, A_); a = a * (1. - A_) + A_; }
    OVER(ink, (exp(-pow((abs(m) - .76) / .27, 2.)) * .30 + exp(-pow(m / .24, 2.)) * .26 * along.g) * (.45 + .75 * along.r) * (.75 + .5 * fine.r))      // tyres, then dripped oil
    #define R(p, z) fract(sin(dot(vec2(p, z), vec2(127.1, 311.7))) * 43758.5453)
    cell = floor(u / 13.); float r = R(cell, lane), r2 = R(cell + .5, lane), pu = (fract(u / 13.) - .5) * 13., eu = fwidth(u) + .006, ea = fwidth(across) + .006, e = eu; vec2 ed;
    if (r < .15) {                                                   // a repair: newer or older asphalt with a tarred edge
      vec2 d = abs(vec2(m - (r2 - .5) * 1.2, pu + (r - .075) * 40.)) - vec2(.45 + r2 * .75, .6 + fract(r2 * 7.) * 2.6); d += (fine.rg - .5) * .05; ed = d / vec2(ea, eu); s = max(ed.x, ed.y);
      vec3 p = L(0., W.yx / 1.7) * (r < .10 ? vec3(.52, .52, .54) : vec3(1.35, 1.32, 1.26)); OVER(p, .88 * smoothstep(1., -1., s)) OVER(ink, .6 * smoothstep(1. + .02 / (d.x / ea > d.y / eu ? ea : eu), .5, abs(s)) * min(1., .03 / (d.x / ea > d.y / eu ? ea : eu)))
    }
    cell = floor(u / 29.); r = R(cell, 3.3); pu = (fract(u / 29.) - .5) * 29. + (r - .5) * 14.;
    if (r > .8) { s = abs(pu + (along.b - .5) * .3) - .32; OVER(L(0., W / 1.5) * .6, .9 * smoothstep(e, -e, s)) OVER(ink, .5 * smoothstep(.03 + e, .015, abs(s))) }      // a trench dug across
    float crack = smoothstep(.45, .12, lum(L(12., vec2(across, u) / 3.5)) / .115) * smoothstep(.42, .58, N(vec2(u / 53. + .3, .7)).b); OVER(ink, crack * .85)
    float wob = (N(vec2(u / 60., .21)).r - .5) * .7 + (N(vec2(u / 11., .53)).g - .5) * .06; s = abs((q - floor(q + .5)) * 3.3 + wob);                  // tar poured into the joint between two lanes
    float seam = smoothstep(.024 + ea, .012, s) * min(1., .05 / ea) * smoothstep(.62, .7, N(vec2(u / 97., .81 + floor(q + .5) * .31)).r) * step(.5, q); OVER(vec3(.02), seam * .85)
    cell = floor(u / 37.); r = R(cell, lane + 5.); e = max(eu, ea); vec2 o = vec2(m - (r - .5) * 1.1, (fract(u / 37.) - .5) * 37. + (fract(r * 9.) - .5) * 20.); s = length(o);
    if (r < .42 && s < .6) { OVER(L(10., W / 2.) * .55, smoothstep(.47 + e, .46, s)) vec2 g = abs(fract(o * 11.) - .5); vec3 iron = vec3(.085, .08, .075) * (.55 + 1.1 * smoothstep(.2, .3, max(g.x, g.y))); iron = mix(iron, ink, smoothstep(.02, .0, abs(s - .335)) + smoothstep(.02, .0, abs(s - .29)) * .5);
      float i_ = smoothstep(.35 + e, .345, s); OVER(iron, i_) rough_ = mix(rough_, .42, i_); metal_ = i_ * .5; }
    r = R(floor(u / 31.), 1.7); o = vec2(across - .30, (fract(u / 31.) - .5) * 31. + (r - .5) * 12.);                                                 // drain by the kerb
    if (r < .6 && abs(o.x) < .3 && abs(o.y) < .4) { float i_ = step(abs(o.x), .24) * step(abs(o.y), .32); OVER(vec3(.10, .095, .09), i_) OVER(vec3(.004), i_ * step(abs(o.x), .2) * step(.5, fract(o.y * 9.))) }
    c = sum / max(a, .001); a *= clamp(vM.w * .001, 0., 1.) * smoothstep(170., 90., away);
  } else {
    float px = fwidth(k == ${DASH} || k == ${YIELD} ? u : x) + .004, worn = .24 + .42 * n1.g;
    if (k == ${DASH}) a = smoothstep(px, -px, abs(fract(u / 8.) * 8. - 4.) - 1.5) ;
    else if (k == ${YIELD}) a = clamp(.5 - (abs(fract(u) - .5) - .25) / px, 0., 1.);
    else if (k == ${ZEBRA} || k == ${REDZEBRA}) {
      float s = clamp((.25 - abs(fract(x) - .5)) / px + .5, 0., 1.); s = mix(s, .5, smoothstep(.35, .9, px));
      if (k == ${REDZEBRA}) { c = mix(vec3(.34, .05, .04), c, s); a = mix(.9, 1., s); } else a = s;
      worn += .12 * smoothstep(.5, .0, abs(abs(fract(x / 3.2) - .5) * 3.2 - .8));       // wheels wear it most
    } else if (k == ${BOX}) { float d = min(abs(fract((x + u) / 4.2) - .5), abs(fract((x - u) / 4.2) - .5)) * 4.2 * .7071; c = mix(vec3(.33, .055, .045), c, smoothstep(.075 + px, .06, d)); worn += .08; }
    if (vM.w > 0.) a *= smoothstep(vM.w * .01, vM.w * .01 - .012 - px * .5, abs(x) + (fine.g - .5) * .02);      // ragged edge of a line half as wide as w
    float chips = smoothstep(worn - .34, worn + .02, fine.g * .62 + fine.b * .2 + h_ * 1.5); a *= mix(chips, .8, smoothstep(60., 160., away)) * .95;
    c *= .62 + .38 * clamp(h_ / .125, 0., 1.6); c = mix(c, c * vec3(1., .95, .86) * .8, n1.r * .7); rough_ = .72;
  }
  diffuseColor = vec4(c, a);
`;
const RELIEF = '#ifndef CHEAP\n normal = relief(0., W / 2.6, 2.6, vec2(1., 0.), .02, away);\n#endif\n';

export async function create(ctx) {
  const { world, quality } = ctx, uG = await groundAtlas(ctx), { edges, nodes } = world.streets, C = 20, grid = new Map(), cellOf = (x, z) => Math.floor(x / C) * 10007 + Math.floor(z / C);
  // ---- roads as measured lines ----
  const roads = edges.map((e, i) => {
    if (e[2] > 6) return null; const p = e[8], n = p.length / 2, at = [0]; for (let k = 1; k < n; k++) at.push(at[k - 1] + Math.hypot(p[2 * k] - p[2 * k - 2], p[2 * k + 1] - p[2 * k - 1]));
    const w = e[3], one = !!e[4], cls = e[2]; let lanes = e[6] || (one ? (w > 9 ? 3 : w > 6 ? 2 : 1) : w > 12 ? 4 : 2); lanes = Math.max(1, Math.min(lanes, Math.floor(w / 2.5))); if (!one && lanes > 2) lanes &= ~1;
    return { i, p, n, at, L: at[n - 1], w, one, cls, lanes, a: e[0], b: e[1], name: e[5] };
  });
  const heading = (r, end) => { const p = r.p, i = end ? p.length - 4 : 0; return Math.atan2(p[i + 2] - p[i], p[i + 3] - p[i + 1]); };       // along the drawing direction
  const turn = d => Math.atan2(Math.sin(d), Math.cos(d)), meet = new Map();
  for (const r of roads) if (r) { for (const [n, end] of [[r.a, 0], [r.b, 1]]) { if (!meet.has(n)) meet.set(n, []); meet.get(n).push([r, end]); } for (let k = 0; k + 1 < r.n; k++) {
    const [ax, az, bx, bz] = [r.p[2 * k], r.p[2 * k + 1], r.p[2 * k + 2], r.p[2 * k + 3]], m = r.w / 2 + 2; for (let i = Math.floor((Math.min(ax, bx) - m) / C); i <= (Math.max(ax, bx) + m) / C; i++) for (let j = Math.floor((Math.min(az, bz) - m) / C); j <= (Math.max(az, bz) + m) / C; j++) { const q = i * 10007 + j; if (!grid.has(q)) grid.set(q, []); grid.get(q).push([r, ax, az, bx, bz]); } } }
  // the same street going on: straight ahead through a node, or round a roundabout
  const rings = roundabouts(world), ringOf = new Map(); rings.forEach((o, k) => o.edges.forEach(i => ringOf.set(i, k)));
  const mates = r => r.mates ||= (() => { const s = new Set([r]); let edge = [[r, 0], [r, 1]]; for (let hop = 0; hop < 3; hop++) { const next = []; for (const [q, end] of edge) { const out = heading(q, end) + (end ? 0 : Math.PI), list = meet.get(end ? q.b : q.a), drive = list.filter(([o]) => o.cls < 6);
    for (const [o, oe] of list) { if (s.has(o)) continue; const t = Math.abs(turn(heading(o, oe) + (oe ? Math.PI : 0) - out)); if (t < .45 && Math.abs(o.cls - q.cls) < 2 || drive.length === 2 && o.cls < 6 && t < 1.3 || ringOf.has(q.i) && ringOf.get(q.i) === ringOf.get(o.i)) { s.add(o); next.push([o, oe ? 0 : 1]); } } } edge = next; } return s; })();
  const covered = (x, z, r, room, maxClass = 5) => { const own = mates(r); for (const [o, ax, az, bx, bz] of grid.get(cellOf(x, z)) || []) { if (o.cls > maxClass || own.has(o)) continue; const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), l = o.w / 2 + room; if ((x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2 < l * l) return true; } return false; };
  const point = (r, s, o = 0) => { let k = 1; while (k < r.n - 1 && r.at[k] < s) k++; const ax = r.p[2 * k - 2], az = r.p[2 * k - 1], l = r.at[k] - r.at[k - 1] || 1, dx = (r.p[2 * k] - ax) / l, dz = (r.p[2 * k + 1] - az) / l, d = s - r.at[k - 1]; return [ax + dx * d - dz * o, az + dz * d + dx * o, dx, dz]; };      // o metres to the right

  // ---- zebra crossings: slide each one along its street until it stands clear of the junction ----
  const zebras = [], zgrid = new Map(), LEN = 3.6;
  for (const [x, z, , , cls] of world.props.crossings) {
    if (cls > 5) continue; let r = null, best = 9, at = 0; for (const [o, ax, az, bx, bz] of grid.get(cellOf(x, z)) || []) { if (o.cls > 5) continue; const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)), d = (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2; if (d < best) { best = d; r = o; let k = 0; while (r.p[2 * k] !== ax || r.p[2 * k + 1] !== az) k++; at = r.at[k] + Math.sqrt(l) * t; } }
    if (!r || r.w < 4.4) continue;
    for (const d of [0, 2, -2, 4, -4, 6, -6, 8, -8, 10, -10, 13, -13]) { const s = at + d; if (s < 2 || s > r.L - 2) continue; let ok = true; for (const q of [-LEN / 2, LEN / 2]) for (const o of [-r.w / 2 + .5, 0, r.w / 2 - .5]) { const [a, b] = point(r, s + q, o); if (world.surfaceAt(a, b) === 'tram' || covered(a, b, r, .4)) ok = false; }
      if (!ok) continue; const [a, b, dx, dz] = point(r, s); if (zebras.some(o => Math.hypot(o.x - a, o.z - b) < 7)) break; const v = hash(a, b), q = { x: a, z: b, h: Math.atan2(dx, dz), dx, dz, w: r.w, len: LEN, red: v < (cls < 4 ? .68 : .3), road: r }; zebras.push(q); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const key = cellOf(a + i * C, b + j * C); if (!zgrid.has(key)) zgrid.set(key, []); zgrid.get(key).push(q); } break; }
  }
  const onZebra = (x, z, room) => { for (const q of zgrid.get(cellOf(x, z)) || []) { const a = x - q.x, b = z - q.z; if (Math.abs(a * q.dx + b * q.dz) < q.len / 2 + room && Math.abs(a * q.dz - b * q.dx) < q.w / 2 + .3) return true; } return false; };

  // ---- geometry ----
  const build = tile => {
    const layers = [[], [], []], T = { P: [], A: [], I: [] };       // wear, then red paint, then white
    const quad = (l, k, pts, ms) => layers[l].push([k, pts, ms]);      // four corners: near left, near right, far left, far right
    const strip = (l, k, r, o, hw, s0, s1, w, us = 0, x = null, fade = null) => { let from = s0; const cuts = [s0, ...(fade ? [Math.min(s0 + 7, (s0 + s1) / 2), Math.max(s1 - 7, (s0 + s1) / 2)] : []), ...r.at.filter(a => a > s0 + .05 && a < s1 - .05), s1].sort((a, b) => a - b); let prev = null;
      for (const s of cuts) { if (prev && s - from < .01) continue; const e = side(r, s), c = [e[0] - e[2] * o, e[1] + e[3] * o], q = [[c[0] + e[2] * hw, c[1] - e[3] * hw], [c[0] - e[2] * hw, c[1] + e[3] * hw]], f = fade ? Math.max(0, Math.min(1, Math.min(s - s0, s1 - s) / 7)) * 1000 : w, xs = x || [-hw * 100, hw * 100], m = [[xs[0], (us + s - s0) * 50, f], [xs[1], (us + s - s0) * 50, f]]; if (prev) quad(l, k, [...prev[0], ...q], [...prev[1], ...m]); prev = [q, m]; from = s; } };
    const side = (r, s) => { let k = 1; while (k < r.n - 1 && r.at[k] < s - .001) k++; const n = j => { const a = 2 * j, l = r.at[j + 1] - r.at[j] || 1; return [(r.p[a + 2] - r.p[a]) / l, (r.p[a + 3] - r.p[a + 1]) / l]; }; const A = n(k - 1), [x, z] = point(r, s); let dx = A[0], dz = A[1]; if (Math.abs(r.at[k] - s) < .01 && k < r.n - 1) { const B = n(k), mx = A[0] + B[0], mz = A[1] + B[1], l = mx * mx + mz * mz; if (l > .8) { dx = mx * 2 / l; dz = mz * 2 / l; } } return [x, z, dz, dx]; };      // point and mitred direction (z, x)
    const runs = (r, o, room, maxClass, zebra, step = 1) => { const out = []; let from = -1; const n = Math.max(1, Math.round(r.L / step)); for (let i = 0; i <= n; i++) { const s = i / n * r.L, [x, z] = point(r, s, o), q = o - Math.sign(o) * Math.min(.9, Math.abs(o)), [sx, sz] = point(r, s, q), ok = world.surfaceAt(sx, sz) === 'road' && !covered(x, z, r, room, maxClass) && !(zebra && onZebra(x, z, zebra)); if (ok && from < 0) from = s; if ((!ok || i === n) && from >= 0) { if (s - from > 2.5) out.push([from, ok ? s : Math.max(from, s - r.L / n)]); from = -1; } } return out; };
    for (const n of tile.edges) {
      const r = roads[n]; if (!r || r.cls > 5 || r.L < 3 || r.w < 4) continue; const { w, lanes, one, cls } = r, lw = w / lanes, v = hash(r.name * 3.1 + 1, cls + .5), seed = hash(n, 7.7) * 200;
      if (quality.level !== 'low') for (const [a, b] of runs(r, 0, .2, 5, 0, 2)) if (b - a > 8) strip(0, WEAR, r, 0, w / 2 - .3, a, b, 0, seed, [300 / lw, (lanes - .3 / lw) * 1000], true);
      // where traffic waits: the first clear spot before a junction
      const stops = [];
      for (const end of one ? [1] : [1, 0]) {
        const node = end ? r.b : r.a, list = (meet.get(node) || []).filter(([o]) => o !== r && o.cls < 6); if (list.length < 2 && !nodes[node][2]) continue; const o = one ? 0 : (end ? 1 : -1) * w / 4, sgn = end ? -1 : 1, s0 = end ? r.L : 0; let s = 0, last = -1;
        for (; s < Math.min(28, r.L); s += .5) { const [x, z] = point(r, s0 + sgn * s, o); if (covered(x, z, r, .3) || onZebra(x, z, .9)) last = s; else if (last >= 0 && s - last > 5 || last < 0 && s > 6) break; }
        const at = s0 + sgn * (last + .9), major = Math.min(...list.map(([q]) => q.cls)), sig = nodes[node][2] || world.props.signals.some(q => Math.hypot(q[0] - nodes[node][0], q[1] - nodes[node][1]) < 16); if (last < 0 || at < 4 || at > r.L - 1) continue;
        const [x, z] = point(r, at, o); if (world.surfaceAt(x, z) !== 'road') continue; const wide = one ? w / 2 - .45 : w / 4 - .3;
        const go = heading(r, end) + (end ? 0 : Math.PI), exits = { l: 0, s: 0, r: 0 }; for (const [q, qe] of list) { if (q.one && qe) continue; const t = turn(heading(q, qe) + (qe ? Math.PI : 0) - go); if (Math.abs(t) > 2.6) continue; exits[t > .6 ? 'l' : t < -.6 ? 'r' : 's'] = 1; }
        stops.push({ at, sgn, sig: !!sig, end }); const bar = (k, t) => { const a = point(r, at, o - sgn * -wide), b = point(r, at, o + sgn * -wide), c = point(r, at + sgn * t, o - sgn * -wide), d = point(r, at + sgn * t, o + sgn * -wide); quad(2, k, [a, b, c, d], [[0, 0, 0], [0, wide * 100, 0], [0, 0, 0], [0, wide * 100, 0]]); };
        if (sig) bar(SHAPE, .5); else if (major < cls && w > 5.5) bar(YIELD, .45);
        const mine = one ? lanes : lanes / 2; if (cls < 4 && mine >= 2 && w / lanes > 2.6) for (const d of [9, 30]) { const s = at + sgn * d; if (s < 6 || s > r.L - 6) continue;
          for (let q = 0; q < mine; q++) { const fromLeft = one ? -w / 2 + (q + .5) * lw : (q + .5) * lw, off = one ? fromLeft * (end ? 1 : -1) : fromLeft * (end ? 1 : -1), [x, z] = point(r, s, off); if (world.surfaceAt(x, z) !== 'road' || covered(x, z, r, 0) || onZebra(x, z, 4)) continue;
            const left = q === 0 && exits.l, right = q === mine - 1 && exits.r, ahead = exits.s && !(left && mine > 2) || !(left || right); arrow(quad, x, z, go, left, ahead, right); } }
      }
      const near = s => stops.some(q => q.sig && Math.abs(s - q.at) < 16), line = (o, k, hw, room, maxClass) => { for (const [a, b] of runs(r, o, room, maxClass, 1.1)) {
        if (k !== DASH) { strip(2, k, r, o, hw + .02, a, b, hw * 100 + 2); continue; }
        let s = a; for (const q of stops.filter(q => q.sig)) { if (q.sgn < 0 && Math.abs(b - q.at) < 6 && b - a > 24) { strip(2, LINE, r, o, hw + .02, b - 15, b, hw * 100 + 2); return void (b - 16 > s && strip(2, DASH, r, o, hw + .02, s, b - 16, hw * 100 + 2)); } } strip(2, DASH, r, o, hw + .02, s, b, hw * 100 + 2); } };
      for (let k = 1; k < lanes; k++) { const o = -w / 2 + k * lw, mid = !one && k === lanes / 2;
        if (mid && lanes > 2) { line(-.14, LINE, .06, .5, 4); line(.14, LINE, .06, .5, 4); } else if (cls < 4 || cls === 4 && w > 6.6 && v < (one ? .35 : .5)) line(o, DASH, .065, .5, 5); }
      if (cls < 3 || cls === 3 && v < .45) for (const o of [-w / 2 + .5, w / 2 - .5]) line(o, LINE, .06, .8, 6);
    }
    for (const q of zebras) if (world.tileAt(q.x, q.z) === tile) { const hw = q.w / 2 - .32, L = q.len / 2, at = (o, s) => [q.x + q.dx * s - q.dz * o, q.z + q.dz * s + q.dx * o], X = hw * 100; quad(q.red ? 1 : 2, q.red ? REDZEBRA : ZEBRA, [at(-hw, -L), at(hw, -L), at(-hw, L), at(hw, L)], [[-X, 0, 0], [X, 0, 0], [-X, 180, 0], [X, 180, 0]]); }
    for (const b of boxes) if (world.tileAt(b.x, b.z) === tile) { const h = b.hull, m = p => { const a = p[0] - b.x, c = p[1] - b.z, s = Math.sin(b.h), t = Math.cos(b.h); return [(a * t - c * s) * 100, (a * s + c * t) * 50, 0]; };
      for (let i = 1; i + 1 < h.length; i++) quad(1, BOX, [h[0], h[i], h[i + 1], h[i + 1]], [m(h[0]), m(h[i]), m(h[i + 1]), m(h[i + 1])]);
      for (let i = 0; i < h.length; i++) { const p = h[i], q = h[(i + 1) % h.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = (q[1] - p[1]) / l * .16, nz = -(q[0] - p[0]) / l * .16; quad(2, SHAPE, [p, [p[0] + nx, p[1] + nz], q, [q[0] + nx, q[1] + nz]], [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]); } }
    for (const l of layers) for (const [k, pts, ms] of l) { const o = T.P.length / 4; pts.forEach((p, i) => { T.P.push(p[0] - tile.cx, 0, p[1] - tile.cz, 0); T.A.push(Math.round(ms[i][0]), Math.round(ms[i][1]), k, Math.round(ms[i][2])); }); T.I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
    return T.I.length ? geometry(T.P, T.A, T.I, 'mark', Int16Array) : null;
  };

  // ---- red boxes on some big crossroads ----
  const boxes = []; for (const [n, list] of meet) {
    const big = list.filter(([r]) => r.cls < 4), all = list.filter(([r]) => r.cls < 6); if (big.length < 2 || all.length < 3 || all.some(([r]) => ringOf.has(r.i)) || hash(n, 3.3) > (nodes[n][2] ? .35 : .055)) continue; const pts = []; let ok = true;
    for (const [r, end] of all) { let s = 0, last = 0; for (; s < Math.min(22, r.L); s += .5) { const [x, z] = point(r, end ? r.L - s : s); if (covered(x, z, r, .2)) last = s; else if (s - last > 2) break; } if (last > 18) ok = false; for (const o of [-1, 1]) { const [x, z] = point(r, end ? r.L - last : last, o * (r.w / 2 - .5)); pts.push([x, z]); } }
    const x = pts.reduce((a, p) => a + p[0], 0) / pts.length, z = pts.reduce((a, p) => a + p[1], 0) / pts.length, R = Math.max(...pts.map(p => Math.hypot(p[0] - x, p[1] - z))); if (!ok || R > 17 || R < 4) continue;
    for (let a = 0; a < 6.3 && ok; a += .5) for (const f of [.3, .7]) if (world.surfaceAt(x + Math.cos(a) * R * f, z + Math.sin(a) * R * f) === 'tram') ok = false; if (!ok || boxes.some(b => Math.hypot(b.x - x, b.z - z) < 45)) continue;
    boxes.push({ x, z, h: heading(big[0][0], big[0][1]), hull: hull(pts) });
  }
  const mat = surface(ctx, { uG }, 'mark', 'varying vec4 vM', '', PAINT, RELIEF, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, side: THREE.DoubleSide });
  tileBatch(ctx, { name: 'markings', radius: quality.level === 'low' ? 480 : 640, material: mat, verts: 40000, index: 60000, build, order: -1 });
  return { zebras, boxes };      // zebras: [{x, z, h, w, len, red}] as painted (moved clear of the junctions)
}

// French-style arrow, 4.5 m long, narrow and stretched so it reads from the saddle.
function arrow(quad, x, z, h, left, ahead, right) {
  const s = Math.sin(h), c = Math.cos(h), at = ([o, f]) => [x - c * o + s * f, z + s * o + c * f], O = [0, 0, 0], q = (...p) => quad(2, SHAPE, p.map(at), [O, O, O, O]);      // o = metres to the right, f = forward
  const top = ahead ? 1.1 : .2; q([-.09, -2.3], [.09, -2.3], [-.09, top], [.09, top]); if (ahead) q([-.38, 1.0], [.38, 1.0], [0, 2.4], [0, 2.4]);
  for (const d of [left && -1, right && 1]) if (d) { const b = ahead ? -.7 : .2; q([d * -.09, b - .1], [d * .09, b - .55], [d * .52, b + .75], [d * .52, b + .3]); q([d * .42, b - .15], [d * .42, b + 1.25], [d * 1.08, b + .85], [d * 1.08, b + .85]); }
}
function hull(p) { p = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = l => { const h = []; for (const q of l) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return h; }; return [...half(p), ...half([...p].reverse())]; }
