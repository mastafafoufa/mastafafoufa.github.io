// The drivers: they follow lanes, keep their distance, wait their turn at junctions, and give the rider room.
import { KINDS } from './traffic-models.js';
import { rng } from '../lib.js';
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), hyp = Math.hypot;
const MIX = [['taxi', .27], ['saloon', .17], ['hatch', .17], ['suv', .13], ['van', .08], ['bus', .035], ['trike', .035], ['moped', .065], ['motorbike', .045]];
const PAINT = [[.80, .80, .78], [.80, .80, .78], [.74, .75, .75], [.42, .44, .46], [.42, .44, .46], [.18, .19, .21], [.09, .1, .11], [.03, .032, .036], [.05, .08, .15], [.30, .27, .22]], BIKES = [[.03, .03, .035], [.45, .05, .04], [.05, .12, .3], [.6, .6, .58], [.04, .2, .16]], CARGO = [[.05, .16, .38], [.05, .28, .2], [.55, .3, .04]];
export const taxiRed = r => [.44 + r() * .07, .008 + r() * .005, .012 + r() * .005];

export function createDrivers(ctx, roads, amount) {
  const { world, rider } = ctx, R = rng(77), cars = [], held = new Map(), taken = new Map(), tmp = { x: 0, z: 0, h: 0, r: 0 }, stats = { spawned: 0, dissolved: 0, horns: 0 };       // held: junction -> who is crossing it
  let near = [], total = 0, lx = 1e9, lz = 1e9, tick = 0, quiet = 0, id = 0, first = true;
  const pick = a => a[Math.floor(R() * a.length)];

  // ---- following a route ----
  const point = (c, ds, off, o) => { let k = c.k, s = c.s + ds; while (s < 0 && k > 0) s += c.q[--k].len; while (s > c.q[k].len && k < c.q.length - 1) s -= c.q[k++].len; const p = c.q[k], u = clamp(s / p.step, 0, p.n - 1.001), i = Math.floor(u), t = u - i, h = p.h[i] + wrap(p.h[i + 1] - p.h[i]) * t, over = s < 0 ? s : s > p.len ? s - p.len : 0; o.x = p.x[i] + (p.x[i + 1] - p.x[i]) * t + Math.sin(h) * over - Math.cos(h) * off; o.z = p.z[i] + (p.z[i + 1] - p.z[i]) * t + Math.cos(h) * over + Math.sin(h) * off; o.h = h; o.p = p; o.cap = p.cap[i]; o.k = k; return o; };
  const A = {}, B = {}, place = c => { point(c, c.wb / 2, c.off, A); point(c, -c.wb / 2, c.off, B); const h = Math.atan2(A.x - B.x, A.z - B.z); c.turn = c.h === undefined ? 0 : wrap(h - c.h); c.x = (A.x + B.x) / 2; c.z = (A.z + B.z) / 2; c.h = h; c.steer = clamp(wrap(A.h - h) * 1.2, -.55, .55); };
  const jam = l => { let n = 0; for (const o of cars) { const p = o.q[o.k]; if (p.l === l && o.v < 1.5) n++; } return n * 9 > l.len * l.off.length * .55; };      // full of waiting cars: turn off elsewhere
  const extend = c => {
    let ahead = -c.s; for (let k = c.k; k < c.q.length; k++) ahead += c.q[k].len;
    while (ahead < 62) {
      const p = c.q[c.q.length - 1], l = p.l, n = l.off.length; if (!l.next.length) break;
      const fits = l.next.filter(o => (!c.big || o.m.cls < 4 && Math.abs(o.turn) < 1.75 && o.m.wide > 2.9) && (n === 1 || (o.turn > .6 ? p.i === 0 : o.turn < -.6 ? p.i === n - 1 : true))), all = fits.length && !c.shun ? fits : l.next, other = all.filter(o => o.m !== c.shun), from = other.length ? other : all; c.shun = null; let w = 0; const ws = from.map(o => w += (Math.abs(o.turn) < .5 ? 3 : 1) * [2.4, 2.2, 1.6, 1.1, .4][o.m.cls] * (o.m.e.len < 6 ? .7 : 1) * (jam(o.m) ? .12 : 1)), r = R() * w, o = from[ws.findIndex(v => v >= r)] || from[0], m = o.m.off.length;
      const i = o.turn > .6 ? 0 : o.turn < -.6 ? m - 1 : clamp(p.i + (m > n && R() < .5 ? m - n : 0), 0, m - 1), q = roads.lane(o.m, i), j = roads.conn(p, q); c.q.push(j, q); ahead += j.len + q.len;
    }
    let tail = c.s; for (let k = c.k - 1; k >= 0; k--) { if (tail > c.l + 2) { c.q.splice(0, k + 1); c.k -= k + 1; break; } tail += c.q[k].len; }
  };

  const inBox = (px, pz, o, w, l, half) => { const s = Math.sin(o.h), k = Math.cos(o.h), dx = px - o.x, dz = pz - o.z; return Math.abs(dx * k - dz * s) < w / 2 + half && Math.abs(dx * s + dz * k) < l / 2 + .1; };

  // ---- junctions: ask before you cross ----
  const lit = l => world.streets.nodes[l.to][2];
  const red = (c, k) => { const p = c.q[k - 1], S = ctx.signals; if (!S?.state || !p.lane || !lit(p.l) || p.len < 22 && c.q[k - 2] && lit(c.q[k - 2].from.l)) return false; const v = S.state(p.l.to, p.l.h1); return v === 'red' || v === 'amber' && c.v < 7; };      // between two lights of one junction: carry on and clear it
  const ahead = { x: 0, z: 0, h: 0 }, free = (c, k, deep = 0) => {
    const j = c.q[k], q = c.q[k + 1], h = held.get(j.node); if (c.has.has(j)) return true; if (red(c, k)) return false;
    if (h) for (const o of h) if (o.c !== c && roads.crosses(o.j, j)) return false;
    for (const t of ctx.trams || []) { const len = (t.length || 32) + 1, tv = Math.abs(t.v || 0); if (hyp(t.x - j.x[0], t.z - j.z[0]) > len / 2 + j.len + tv * 3 + 4) continue; const e = tv * 3 + 1, g = (t.v || 0) < 0 ? -1 : 1; ahead.x = t.x + Math.sin(t.h) * e / 2 * g; ahead.z = t.z + Math.cos(t.h) * e / 2 * g; ahead.h = t.h; for (let i = 0; i < j.n; i++) if (inBox(j.x[i], j.z[i], ahead, 2.4, len + e, c.w / 2 + .3)) return false; }      // a tram stands or comes across the way: wait outside
    const ring = roads.ring, round = ring.has(j.from.l.e.i), enter = !round && ring.has(q.l.e.i);      // on a roundabout those already on it go first
    if (!round && c.wait < 7) for (const o of cars) if (o !== c && (enter ? o.v > 1 && ring.has((o.q[o.k].l || o.q[o.k].to.l).e.i) : o.v > 3 && o.cls + 1 <= c.cls)) { const g = o.q[o.k + 1]; if (g?.conn && g.node === j.node && roads.crosses(g, j) && (o.q[o.k].len - o.s) / o.v < 2.4) return false; }       // let the bigger street go first
    let room = q.len; for (const o of cars) if (o !== c && o.v < 2.5) { const i = o.q[o.k]; if (i === q) room = Math.min(room, o.s - o.l / 2); else if (i.conn && i.to === q) room = Math.min(room, 0); }
    const short = q.len < Math.max(c.l + 2, 10); if (!short) return room >= c.l + 2; return room === q.len && (c.q[k + 2] && deep < 4 ? free(c, k + 2, deep + 1) : true);       // do not stop in the middle of a junction
  };
  const grant = (c, k) => { const j = c.q[k]; if (c.has.has(j)) return; c.has.add(j); let h = held.get(j.node); if (!h) held.set(j.node, h = []); h.push({ c, j }); const q = c.q[k + 1]; if (q.len < Math.max(c.l + 2, 10) && c.q[k + 2]) grant(c, k + 2); };
  const release = (c, j) => { if (!c.has.delete(j)) return; const h = held.get(j.node); if (h) { const i = h.findIndex(o => o.c === c && o.j === j); if (i >= 0) h.splice(i, 1); if (!h.length) held.delete(j.node); } };

  // ---- one look at the road: how hard to push or brake ----
  const P = Array.from({ length: 34 }, () => ({}));
  const look = (c, people, trams) => {
    extend(c); const v = c.v, reach = Math.min(36, 7 + v * 2.6), n = Math.min(P.length, Math.ceil(reach / 1.15)), ds = reach / n, half = c.w / 2 + (c.wait > 6 ? .14 : c.bike ? .22 : .24); let want = c.pace * c.q[c.k].speed, go = 9, blocker = null;
    for (let i = 0; i < n; i++) { const d = i * ds, p = point(c, c.l / 2 + d, 0, P[i]); const cap = p.cap * (c.big ? .8 : 1), lim = p.p.speed * c.pace; if (cap < v || lim < v) { const m = Math.min(cap, lim); go = Math.min(go, d < 1.5 ? -(v - m) * 1.6 : (m * m - v * v) / (2 * d)); } if (d < 3) want = Math.min(want, cap); }
    const keep = (gap, vo, room = 1.6) => { const s = room + Math.max(0, v * 1.15 + v * (v - vo) / 4); go = Math.min(go, gap < .25 ? -7 : 1.9 * (1 - Math.pow(v / Math.max(.5, want), 4) - (s / gap) * (s / gap))); };
    // the rider: slow behind, pass with a gap, never squeeze
    let aim = c.bias; const rd = hyp(rider.x - c.x, rider.z - c.z); c.near = rd < 14 + c.l / 2;
    if (rd < reach + c.l) {
      let best = 1e9, at = 0, lat = 0; const a0 = Math.ceil((c.l / 2 + 2) / 1.15); for (let i = -a0 - Math.ceil(c.l / 2.3); i < n; i++) { const p = i >= 0 ? P[i] : point(c, c.l / 2 + i * ds, 0, tmp), dx = rider.x - p.x, dz = rider.z - p.z, d = dx * dx + dz * dz; if (d < best) { best = d; at = i * ds; lat = -dx * Math.cos(p.h) + dz * Math.sin(p.h); tmp.r = p.h; } }
      if (best < 36 && at > -c.l - 1.8) {
        const body = c.w / 2 + .42, need = body + (c.bike ? .75 : 1.05), along = rider.v * Math.cos(rider.h - tmp.r), p = c.q[c.k], room = (dir, wide) => { const L = (p.lane ? wide ? p.Lall : p.L : 0) + c.w / 2 + .15, R = (p.lane ? p.R : 0) - c.w / 2 - .15; return dir < 0 ? L : R; };
        if (Math.abs(lat - aim) < need) {
          const left = lat - need, right = lat + need, clear = t => { const back = (p.lane && t < p.L + c.w / 2 ? 46 : 0); for (const o of cars) { if (o === c || hyp(o.x - c.x, o.z - c.z) > 50 + c.l) continue; const dx = o.x - c.x, dz = o.z - c.z, f = dx * Math.sin(c.h) + dz * Math.cos(c.h), s = -dx * Math.cos(c.h) + dz * Math.sin(c.h); if (Math.abs(s - (t - c.off)) < (o.w + c.w) / 2 + .35 && Math.abs(s) > .8 && f > -c.l - 7 && f < Math.max(at + 14, back)) return false; } return true; };
          const okL = lat > -1.4 && left >= room(-1, true) && clear(left), okR = !okL && lat < 0 && right <= room(1) && clear(right); if (okL) aim = left; else if (okR) aim = right; else aim = clamp(lat > 0 ? left : right, Math.min(0, room(-1)), Math.max(0, room(1)));
        }
        const now = Math.abs(lat - c.off); if (at > -.2) { if (now < body + .12) { keep(Math.max(.05, at - .9), Math.max(0, along), 2.2); blocker = rider; } else if (now < need - .08) want = Math.min(want, Math.max(2.2, along + 1.8)); else want = Math.min(want, Math.max(4.5, along + 4)); }
        else if (now < body + .5) { if (Math.sign(lat - c.off) === -Math.sign(c.turn) && Math.abs(c.turn) > .001) { go = Math.min(go, -5); blocker = rider; } aim = Math.abs(aim - lat) < now ? c.off : aim; }       // alongside: hold the line, do not cut in
      }
    }
    c.jammed = false; c.aim = aim; const shift = i => c.off + (aim - c.off) * Math.min(1, i * ds / 9);
    for (const o of cars) { if (o === c) continue; const d = hyp(o.x - c.x, o.z - c.z); if (d > reach + (c.l + o.l) / 2) continue; if ((o.x - c.x) * Math.sin(c.h) + (o.z - c.z) * Math.cos(c.h) < -2) continue;
      for (let i = 0; i < n; i++) { const p = P[i], f = shift(i); if (inBox(p.x - Math.cos(p.h) * f, p.z + Math.sin(p.h) * f, o, o.w, o.l, half + (p.cap < 7 ? Math.min(.55, c.l * c.l * .2 / (p.cap * p.cap)) : 0))) {
        if (!i && inBox(p.x - Math.cos(p.h) * f, p.z + Math.sin(p.h) * f, o, o.w - .1, o.l - .3, c.w / 2 - .1)) { c.jammed = true; if (c.id > o.id) break; }      // already touching: one of the two drives out
        const vo = Math.max(0, o.v * Math.cos(o.h - p.h)); keep(Math.max(.05, i * ds), vo, c.bike ? 1.1 : 1.7); if (i * ds < 6) blocker ||= o; break; } } }
    for (const t of trams) { const len = t.length || 32, w = t.width || 2.65, tv = Math.abs(t.v || 0); if (hyp(t.x - c.x, t.z - c.z) > reach + len + tv * 3) continue; const ext = tv * 3 + 1.5, sg = (t.v || 0) < 0 ? -1 : 1, box = { x: t.x + Math.sin(t.h) * ext / 2 * sg, z: t.z + Math.cos(t.h) * ext / 2 * sg, h: t.h }, inside = inBox(P[0].x, P[0].z, box, w, len + ext, half + .3); for (let i = 0; i < n; i++) if (inBox(P[i].x, P[i].z, inside ? t : box, w, inside ? len : len + ext, half + .15)) { keep(Math.max(.05, i * ds - .4), 0, 1.5); break; } }
    for (const q of people) { const dx = q.x - c.x, dz = q.z - c.z; if (dx * dx + dz * dz > (reach + c.l) ** 2 || !roads.isRoad(q.x, q.z)) continue; const m = half + .3 + (q.v > .2 ? .9 : 0); for (let i = 0; i < n; i++) { const p = P[i], ex = q.x - p.x + Math.cos(p.h) * c.off, ez = q.z - p.z - Math.sin(p.h) * c.off; if (ex * ex + ez * ez < m * m + .3) { keep(Math.max(.05, i * ds - .6), 0, 1.9); if (i * ds < 5) blocker ||= q; break; } } }
    // the junction ahead
    let d = -c.s - c.l / 2; for (let k = c.k; k < c.q.length - 1; k++) { const p = c.q[k]; d += p.len; const j = c.q[k + 1]; if (!j.conn || c.has.has(j)) continue; const stop = d - (p.len - p.stop); if (stop > v * v / 4.4 + 7) break; if (cars.some(o => o !== c && !o.has.size && o.q[o.k] === p && (k > c.k || o.s > c.s))) break; if (stop < -2.5 && d < 0 && c.v > 2 || free(c, k + 1)) { grant(c, k + 1); continue; } keep(Math.max(.05, Math.max(stop, d > 1 ? 0 : -9) + .9), 0, 1); c.queue = true;
      if (c.wait > 10 && c.wait - (c.asked || 0) > 7 && !c.big && !c.has.size && p.lane && p.l.next.length > 1 && !red(c, k + 1)) { c.asked = c.wait; c.shun = c.q[k + 2]?.l; c.q.length = k + 1; extend(c); }      // no way through: turn off somewhere else
      break; }
    c.blind = blocker; c.want = want; if (go > 1.9 * (1 - Math.pow(v / Math.max(.5, want), 4))) go = 1.9 * (1 - Math.pow(v / Math.max(.5, want), 4)); c.a = clamp(go * (c.big ? .75 : 1), -7, 2.4);
  };

  // ---- coming and going, out of sight ----
  const seen = (x, z) => { const e = ctx.camera.matrixWorld.elements, dx = x - e[12], dz = z - e[14], d = hyp(dx, dz), f = hyp(e[8], e[10]) || 1; if ((-dx * e[8] - dz * e[10]) / f / d < .52) return d < 16; return world.ray(e[12], e[14], dx / d, dz / d, d) > d - 7; };
  const dissolve = c => { for (const j of [...c.has]) release(c, j); c.gone?.(); cars.splice(cars.indexOf(c), 1); };
  const refresh = () => { lx = rider.x; lz = rider.z; total = 0; near = []; for (const l of roads.links) { if (l.len < 9) continue; const d = hyp(l.mx - lx, l.mz - lz) - l.reach; if (d > 215) continue; near.push([l, total += l.len * l.off.length * [1.5, 1.45, 1.2, .9, .28][l.cls] * (d < 25 ? 3 : d < 90 ? 1.7 : 1)]); } };
  const spawn = (hidden, min, kind) => {
    if (!near.length) return null; const r = R() * total; let a = 0, b = near.length - 1; while (a < b) { const m = (a + b) >> 1; near[m][1] < r ? a = m + 1 : b = m; } const l = near[a][0], u = R(); let k = kind; if (!k) { let q = R(); for (const [n, w] of MIX) { if ((q -= w) < 0) { k = n; break; } } k ||= 'saloon'; } if (jam(l)) return null; const taxi = k === 'taxi'; if (taxi) k = R() < .55 ? 'saloon' : 'hatch'; const K = KINDS[k]; if (K.big && (l.cls > 3 || l.wide < 2.9 || l.len < 30)) return null; const p = roads.lane(l, Math.floor(R() * (K.big ? 1 : l.off.length))); if (p.len < K.l + 6) return null;
    const s = K.l / 2 + 1 + u * (p.stop - K.l - 3), i = Math.min(p.n - 1, Math.round(s / p.step)), x = p.x[i], z = p.z[i], d = hyp(x - rider.x, z - rider.z); if (s < K.l / 2 || d < min || d > 250) return null; for (const c of cars) if (hyp(c.x - x, c.z - z) < 7 + (c.l + K.l) / 2) return null; if (hidden && d < 205 && seen(x, z)) return null;
    for (const t of ctx.trams || []) if (hyp(t.x - x, t.z - z) < (t.length || 32) / 2 + 6 && inBox(x, z, t, 2.65, (t.length || 32) + 6, 1.4)) return null;
    const c = { id: id++, kind: k, taxi, ...K, length: K.l, k: 0, s, q: [p], has: new Set(), cls: l.cls, bias: K.bike ? (R() - .3) * .7 : (R() - .5) * .24, pace: (K.slow ? .62 : K.big ? .78 : taxi ? 1.02 : .84) + R() * .16, v: 0, a: 0, off: 0, wait: 0, spin: R() * 6, brake: 0, blink: 0, near: false, color: taxi ? taxiRed(R) : (k === 'van' && R() < .8 ? PAINT[0] : k === 'trike' ? pick(CARGO) : K.bike ? pick(BIKES) : pick(PAINT)).map(v => v * (.94 + R() * .1)) }; c.off = c.aim = c.bias; delete c.r; extend(c); place(c); c.v = Math.min(p.speed * c.pace * .8, p.cap[i], Math.sqrt(3 * Math.max(0, p.stop - s - K.l / 2))); cars.push(c); c.gone = ctx.solids.addMoving(c); stats.spawned++; return c;
  };
  const horn = c => { if (quiet > 0 || hyp(c.x - rider.x, c.z - rider.z) > 90) return; quiet = 7 + R() * 9; stats.horns++; ctx.events.emit('horn', { x: c.x, z: c.z }); };
  const reset = () => { for (const c of [...cars]) if (hyp(c.x - rider.x, c.z - rider.z) > 250 || hyp(c.x - rider.x, c.z - rider.z) < 24 + c.l) dissolve(c); refresh(); for (let i = 0; i < amount * 14 && cars.length < amount; i++) spawn(false, i < amount * 5 ? 26 : 60); };

  const step = dt => {
    tick++; quiet -= dt; if (first || hyp(rider.x - lx, rider.z - lz) > 220) { first = false; reset(); } else if (hyp(rider.x - lx, rider.z - lz) > 30) refresh();
    if (cars.length < amount) for (let i = 0; i < 3; i++) if (spawn(true, 45)) break;
    if (tick % 12 === 0) { let far = null, fd = 0; for (const c of cars) { const d = hyp(c.x - rider.x, c.z - rider.z); if (d > 270 || (c.wait > 25 || c.jammed) && !seen(c.x, c.z) || c.wait > 50 && d > 70) { far = c; stats.dissolved += d <= 270; break; } if (d > 165 && d > fd && cars.length > amount * .9) { fd = d; far = c; } } if (far && (fd === 0 || !seen(far.x, far.z))) dissolve(far); }
    const people = Array.isArray(ctx.people) ? ctx.people : ctx.people?.list || [], trams = ctx.trams || [];
    for (const c of cars) {
      const turn3 = tick + c.id; if (c.near ? turn3 % 2 === 0 : turn3 % (hyp(rider.x - c.x, rider.z - c.z) < 95 ? 3 : 5) === 0) { c.queue = false; look(c, people, trams); }
      // last word: never drive into the rider, whatever the plan says
      const dx = rider.x - c.x, dz = rider.z - c.z; if (dx * dx + dz * dz < 220) { const s = Math.sin(c.h), k = Math.cos(c.h), f = dx * s + dz * k - c.l / 2 - .5, w = Math.abs(dx * k - dz * s) - c.w / 2 - .45; if (f > -.9 && w < 0 && f < c.v * .5 + .4) { const m = Math.max(0, f - .25) / .5; if (c.v > m) { if (c.v > 3) horn(c); c.v = m; c.a = 0; } } }
      if (c.v > .2 && !c.jammed && (tick + c.id) % 2) for (const o of cars) {      // nor into anyone's flank: both front corners, just ahead
        const ox = o.x - c.x, oz = o.z - c.z; if (o === c || ox * ox + oz * oz > (c.l + o.l + 1.5) ** 2 / 4 + 2) continue; const s = Math.sin(c.h), k = Math.cos(c.h), f = c.l / 2 + .12 + c.v * .1, w = c.w / 2 - .02; if (ox * s + oz * k < 0) continue;
        for (const e of [-w, 0, w]) if (inBox(c.x + s * f + k * e, c.z + k * f - s * e, o, o.w, o.l, 0) && !(o.v > c.v && Math.cos(o.h - c.h) > .7)) { c.v = Math.min(c.v, .15); c.a = Math.min(c.a, 0); break; }
      }
      c.v = Math.max(0, c.v + c.a * dt); if (c.v < .05 && c.a <= 0) c.v = 0; const d = c.v * dt; c.s += d; c.spin = (c.spin + d / c.R) % (Math.PI * 2); const w = c.aim - c.off, m = Math.min(1.25, c.v * .32) * dt; c.off += clamp(w, -m, m);
      while (c.s > c.q[c.k].len && c.k < c.q.length - 1) { c.s -= c.q[c.k++].len; const p = c.q[c.k]; if (p.lane) c.cls = p.l.cls; extend(c); }
      if (c.has.size) for (const j of c.has) { const i = c.q.indexOf(j); if (i < 0) { release(c, j); continue; } if (i < c.k) { let t = c.s - c.l / 2; for (let k = i + 1; k < c.k; k++) t += c.q[k].len; if (t > .3) release(c, j); } }
      if (c.has.size && c.wait > 1.6 && !c.q[c.k].conn) for (const j of [...c.has]) if (c.q.indexOf(j) > c.k) release(c, j);        // asked, but cannot go: let others through
      if (c.s > c.q[c.k].len) { c.s = c.q[c.k].len; c.v = 0; c.wait += dt; }
      place(c); c.wait = c.v < .25 ? c.wait + dt : c.v > 1 ? 0 : c.wait; if (!c.wait) c.asked = 0; c.brake += ((c.a < -.7 || c.v < .2 ? 1 : 0) - c.brake) * Math.min(1, dt * 12);
      let turn = 0; for (let k = c.k, g = -c.s; k < Math.min(c.q.length, c.k + 3) && g < 28; g += c.q[k++].len) if (c.q[k].conn && Math.abs(c.q[k].turn) > .6) { turn = Math.sign(c.q[k].turn); break; } if (!turn && c.off - c.bias < -.5 && c.aim < c.off + .1) turn = -1; c.blink = turn && (ctx.time * 1.5 + c.id * .37) % 1 < .55 ? turn : 0;
      if (c.wait > 3.2 && c.wait < 3.3 + dt && (c.blind === rider || c.blind?.v === 0 && R() < .16)) horn(c);
    }
  };
  ctx.events.on('teleport', () => { first = true; for (const c of [...cars]) if (hyp(c.x - rider.x, c.z - rider.z) < 12 + c.l) dissolve(c); });
  return { cars, step, stats, held, seen, spawn, dissolve };
}
