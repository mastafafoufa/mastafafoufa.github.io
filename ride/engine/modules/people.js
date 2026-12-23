// The people of Casablanca: who is out, where they go, how they make way. Bodies: people-body.js, clothes: people-wardrobe.js,
// walkable ground: people-nav.js. ctx.people lists everybody who is on the road right now ({x, z, ...}), so traffic can stop.
import { rng, hash } from '../lib.js';
import { crowdMeshes, BIT, ARCH } from './people-body.js';
import { createNav } from './people-nav.js';
import { dress } from './people-wardrobe.js';

const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };
const BUSY = { medina: 1, unitednations: 1, marche: 1, hassan2: 1, mohammedv: .8, casaport: .8, twincenter: .5, arabeague: .6, marina: .6, cathedral: .5 };

export async function create(ctx) {
  const { world: w, rider, camera, events, quality } = ctx, R = rng(20 + Math.floor(rider.x)), nav = createNav(ctx), low = quality.level === 'low', cap = { low: 60, mid: 150 }[quality.level] ?? 215, SIGHT = low ? 85 : 125;
  const draw = crowdMeshes(ctx, 240), all = [], onRoad = ctx.people = [], scenes = [], moving = new Map(), things = [];
  const chance = p => R() < p, pick = a => a[Math.floor(R() * a.length)];
  const hood = w.landmarks.map(l => ({ x: l.x, z: l.z, r: l.r, id: l.id, k: BUSY[l.id] || .4 })), mosque = hood.find(l => l.id === 'hassan2');
  const place = (x, z, id, extra) => { const l = hood.find(l => l.id === id); return l && Math.hypot(l.x - x, l.z - z) < l.r + extra; };
  let frame = 0, fresh = true, time = 0;

  // ---- one person ----
  function add(kind, x, z, h, o = {}) {
    const d = dress(kind, R), f = new Float32Array(16), p = { kind, x, z, y: w.heightAt(x, z), h, v: 0, vx: 0, vz: 0, wx: 0, wz: 0, phase: R() * TAU, amp: 0, yaw: 0, yawTo: 0, sit: 0, arm: [0, .12, 0, .12], armTo: [0, .12, 0, .12], role: 'walk', group: null, lead: null, side: 0, back: 0, node: null, prev: null, tx: x, tz: z, cross: null, wait: 0, look: 0, aside: 0, ax: 0, az: 0, pause: 0, stuck: 0, fade: fresh ? 1 : 0, gone: false, seen: 0, k: Math.floor(R() * 64), homeX: x, homeZ: z, homeH: h, pose: '', road: false, talk: R() * 9, f, u: d.u, ...d, ...o };
    f[12] = p.height; f[13] = p.girth; f[14] = p.fem; f[15] = p.mask; all.push(p); return p;
  }
  const kindHere = (x, z) => { const m = R(), old = place(x, z, 'medina', 260) || place(x, z, 'hassan2', 80), work = place(x, z, 'twincenter', 250) || place(x, z, 'casaport', 60);
    if (work && m < .28) return 'suit'; if (old && m < .3) return m < .12 ? 'robeman' : m < .25 ? 'robewoman' : 'elder';
    return m < .33 ? 'man' : m < .57 ? 'woman' : m < .66 ? 'robewoman' : m < .71 ? 'robeman' : m < .78 ? 'dresswoman' : m < .88 ? 'student' : m < .94 ? 'elder' : 'suit'; };
  const setPose = (p, name) => { p.pose = name; const a = { stand: [0, .15, 0, .15], phone: [0, .15, .55, 1.65], photo: [1.05, 1.15, 1.05, 1.15], call: [0, .15, .75, 2.15], rod: [.35, 1.05, .5, .95], sit: [.2, .85, .2, .85], cup: [.2, .85, .7, 1.5], work: [.45, 1.0, .5, 1.1], give: [.1, .4, .75, .75], pockets: [-.12, .75, -.12, .75], folded: [.42, 1.75, .42, 1.75], hold: [0, .15, .2, .35] }[name]; p.armTo = a.slice(); if (/phone|photo|call/.test(name)) p.f[15] = p.mask + (Math.floor(p.mask / 2 ** BIT.phone) % 2 ? 0 : 2 ** BIT.phone); };

  // ---- groups that walk ----
  function walkers(n) {
    const sea = n.sea && n.sea <= 14, m = R();
    if (sea && m < .3 && n.room > 6) { const p = add('jogger', n.x, n.z, 0); start(p, n); if (chance(.3)) follow(add('jogger', n.x + .7, n.z + .3, 0), p, .8, .1); return; }
    const old = place(n.x, n.z, 'hassan2', 90) || sea, family = old ? .3 : .1, lead = add(kindHere(n.x, n.z), n.x, n.z, 0); start(lead, n); if (n.cross && chance(.65)) { lead.cross = pick(n.cross); lead.stage = 0; lead.off = (R() - .5) * 3; } if (m > .52 && m < .52 + family) {                  // a family
      const other = chance(.6); if (other) follow(add(lead.female ? pick(['man', 'man', 'robeman']) : pick(['woman', 'robewoman', 'dresswoman']), n.x, n.z, 0), lead, chance(.3) ? .72 : -1.25, 0); follow(add('child', n.x, n.z, 0), lead, other ? -.62 : .6, -.05); if (chance(.35)) follow(add('child', n.x, n.z, 0), lead, .6, .5); lead.pace = Math.min(lead.pace, 1.0); }
    else if (m < .34) { const b = add(chance(.6) ? lead.kind : kindHere(n.x, n.z), n.x, n.z, 0); follow(b, lead, chance(.5) ? .7 : -.7, .02); lead.pace = Math.min(lead.pace, b.pace) * .94; if (m < .08) follow(add(chance(.6) ? lead.kind : kindHere(n.x, n.z), n.x, n.z, 0), lead, -b.side * 1.02, .06); }
    else if (chance(.12)) { setPose(lead, chance(.5) ? 'call' : 'phone'); lead.pace *= .85; } else if (chance(.12) && lead.arch !== ARCH.robe) setPose(lead, 'pockets');
  }
  function start(p, n) { p.role = 'walk'; p.node = n; const a = R() * TAU; p.h = a; p.prev = null; if (!fresh && chance(.6)) p.h = Math.atan2(rider.x - p.x, rider.z - p.z); next(p, true); p.h = Math.atan2(p.tx - p.x, p.tz - p.z); p.vx = Math.sin(p.h) * p.pace; p.vz = Math.cos(p.h) * p.pace; p.wx = p.vx; p.wz = p.vz; p.v = p.pace; }
  function follow(p, lead, side, back) { p.role = 'follow'; p.lead = lead; p.side = side; p.back = back; p.group = lead.group ||= []; if (!lead.group.length) lead.group.push(lead); lead.group.push(p); p.h = lead.h; const s = Math.sin(p.h), c = Math.cos(p.h); let x = lead.x - c * side - s * back, z = lead.z + s * side - c * back; if (!nav.at(x, z)) { x = lead.x - s * .8 * lead.group.length; z = lead.z - c * .8 * lead.group.length; if (!nav.at(x, z)) { x = lead.x; z = lead.z; } } if (!nav.wallFree(lead.x, lead.z, x, z)) { x = lead.x; z = lead.z; } p.x = x; p.z = z; p.vx = lead.vx; p.vz = lead.vz; p.pace = lead.pace; p.y = lead.y; }
  // pick the next point of the net: mostly straight on, now and then round a corner or over a crossing
  function next(p, first) {
    const n = p.node, sx = Math.sin(p.h), cx = Math.cos(p.h); if (!first && n.cross && p.role === 'walk' && p.pace < 2 && !p.justCrossed && chance(.7)) { const c = pick(n.cross); if (nav.clear(p.x, p.z, c.from[0], c.from[1])) { p.cross = c; p.stage = 0; p.off = (R() - .5) * 2.6; p.wait = 0; p.justCrossed = 3; return; } }
    if (p.justCrossed) p.justCrossed--; let best = -9, to = null; for (const m of n.l) { if (m === p.prev && n.l.length > 1) continue; const dx = m.x - n.x, dz = m.z - n.z, l = Math.hypot(dx, dz) || 1, s = (dx * sx + dz * cx) / l + R() * .45 + m.room * .025 - (m.lane && !n.lane ? .5 : 0) + (p.pace > 2 && m.sea ? .4 : 0); if (s > best) { best = s; to = m; } }
    if (!to) { p.tx = n.x; p.tz = n.z; if (p.role === 'walk') p.dead = true; return; } p.prev = n; p.node = to; const jx = to.x + (R() - .5) * .9, jz = to.z + (R() - .5) * .9; if (nav.at(jx, jz) && nav.clear(p.x, p.z, jx, jz)) { p.tx = jx; p.tz = jz; } else { p.tx = to.x; p.tz = to.z; }
  }

  // ---- people who stay: friends talking, photographs, somebody waiting ----
  const roomy = (x, z, r) => { for (let k = 0; k < 6; k++) if (nav.at(x + Math.sin(k * 1.047) * r, z + Math.cos(k * 1.047) * r) !== 1) return false; return !nav.blocked(x, z, r * .7); };
  function stay(p, x, z, h, pose = 'stand') { p.role = 'stay'; p.x = p.homeX = x; p.z = p.homeZ = z; p.h = p.homeH = h; p.v = p.vx = p.vz = 0; p.y = w.heightAt(x, z); setPose(p, pose); return p; }
  function standing(n) {
    const { x, z } = n; if (!roomy(x, z, 1.1)) { const q = w.pushOut(x, z, 2.2); if (!q || n.lane) return false; const k = 2.2 - Math.hypot(q.x - x, q.z - z), px = x - q.nx * (k - .42), pz = z - q.nz * (k - .42); if (nav.at(px, pz) !== 1 || w.inside(px, pz) || nav.blocked(px, pz, .3)) return false; stay(add(kindHere(x, z), px, pz, 0), px, pz, Math.atan2(q.nx, q.nz) + (R() - .5), pick(['phone', 'folded', 'stand', 'call', 'pockets'])); return true; }    // by the wall
    const toMosque = mosque && Math.atan2(mosque.x - x, mosque.z - z), sight = mosque && Math.hypot(mosque.x - x, mosque.z - z) < 260;
    if (sight && chance(.5) || chance(.05)) { const h = sight ? toMosque : R() * TAU, s = Math.sin(h), c = Math.cos(h); if (roomy(x + s * 2.4, z + c * 2.4, 1)) { stay(add(kindHere(x, z), x, z, h), x, z, h, 'photo'); const m = 1 + Math.floor(R() * 3); for (let k = 0; k < m; k++) { const o = (k - (m - 1) / 2) * .58; const q = add(k === 2 ? 'child' : kindHere(x, z), x, z, h); stay(q, x + s * (2.5 + .1 * k) - c * o, z + c * (2.5 + .1 * k) + s * o, h + Math.PI + o * .25); } return true; } }
    const m = chance(.6) ? 2 : chance(.7) ? 3 : 4, r = m === 2 ? .46 : .52 + m * .07, a = R() * TAU, kind = kindHere(x, z), circle = []; for (let k = 0; k < m; k++) { const b = a + k / m * TAU + (R() - .5) * .3, px = x + Math.sin(b) * r, pz = z + Math.cos(b) * r, q = add(chance(.65) ? kind : kindHere(x, z), px, pz, 0); stay(q, px, pz, b + Math.PI, pick(['stand', 'stand', 'folded', 'pockets', 'stand'])); q.group = circle; circle.push(q); } return true;
  }

  // ---- fixed scenes: cafes, sellers, fishermen, football. They come and go beyond the distance where one could see it. ----
  const thing = (bit, x, z, h, top = '#ffffff', accent = '#c8553d', s = 1) => { const f = new Float32Array(16), u = new Uint8Array(20), hex = c => [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)); f.set([x, w.heightAt(x, z), z, h, 0, 0, 0, 0, 0, 0, 0, 0, s, 1, 0, 2 ** bit]); u.set(hex(top), 0); u.set(hex(accent), 16); u[3] = 255; const t = { f, u, x, z }; things.push(t); return t; };
  const scene = (x, z, build) => scenes.push({ x, z, build, live: null });
  // the shops' terraces and the benches are other people's work: we only sit down on them
  let seatsAt = 0; function findSeats() {
    const seats = ctx.modules.shops?.seats; if (seats) for (; seatsAt < seats.length; seatsAt++) { const [x, z, h] = seats[seatsAt]; if (hash(x, z) < (low ? .3 : .55)) seat(x, z, h, hash(z, x)); }
    const plans = ctx.modules.streetlife?.plans; if (plans) for (const [t, o] of plans) if (!benches.has(t)) { benches.add(t); for (const b of o.bench || []) { const q = b[2]?.x !== undefined ? b[2] : null, x = q ? q.x : b[0], z = q ? q.z : b[1], h = q ? q.h : b[2]; if (typeof h !== 'number') continue; const r = hash(x, z); if (r < .55) for (const e of r < .22 ? [-.42, .42] : [r < .4 ? .4 : -.3]) seat(x + Math.cos(h) * e, z - Math.sin(h) * e, h - e * .5, 0); } }
  }
  // passengers on the tram platforms, looking out for the tram
  let platforms = false; function findPlatforms() { const stops = ctx.tramStops; if (platforms || !stops?.length) return; platforms = true; for (const q of stops) scene(q.x, q.z, s => { const c = Math.cos(q.h), n = Math.sin(q.h), a = Math.sign(q.side) || 1, face = Math.atan2(c * a, -n * a), m = low ? 2 : 3 + Math.floor(hash(q.x, q.z) * 5);
    for (let k = 0; k < m; k++) { const l = (R() - .5) * (q.l - 3) * .8, o = (R() * .35 - .25) * q.w * a, x = q.x + n * l - c * o, z = q.z + c * l + n * o; if (w.inside(x, z) || s.people.some(p => Math.hypot(p.x - x, p.z - z) < .7)) continue; const p = stay(add(kindHere(x, z), x, z, face), x, z, face + (R() - .5) * 1.2, pick(['stand', 'phone', 'folded', 'stand', 'pockets', 'call'])); p.y = p.floor = q.y; s.people.push(p); p.scene = true; } }); }
  const benches = new Set(), seat = (x, z, h, e) => scene(x, z, s => sitDown(s, x, z, h, e > .5 ? 1 : -1));
  function sitDown(s, x, z, h, e = 0) { const p = add(chance(.3) ? 'elder' : chance(.6) ? 'man' : kindHere(x, z), x, z, h, { role: 'sit', sit: 1 }); p.height = clamp(p.height, .95, 1.03); p.f[12] = p.height; setPose(p, pick(['sit', 'cup', 'sit', 'phone'])); p.homeYaw = -e * .7; s.people.push(p); return p; }
  function sellers() {
    const near = (id, dist, turn) => { const l = hood.find(l => l.id === id); return l && { l, dist, turn }; };
    for (const [id, what] of [['medina', 'water'], ['medina', 'juice'], ['unitednations', 'juice'], ['marche', 'juice'], ['hassan2', 'juice'], ['mohammedv', 'water']]) { const at = near(id); if (at) scene(at.l.x, at.l.z, s => {
      let best = s.spot, bs = -1e9; if (!best) for (const c of nav.around(at.l.x, at.l.z, at.l.r + 45)) for (const n of c.nodes) { if (n.lane || n.room < 10 || ctx.landmarkSet?.keepClear?.some(g => Math.hypot(g[0] - n.x, g[1] - n.z) < g[2]) || !roomy(n.x, n.z, 1.7) || w.pushOut(n.x, n.z, 1.4)) continue; let road = 30; for (let k = 0; k < 8; k++) for (let d = 3; d < 30; d += 3) if (nav.kind[nav.code(n.x + Math.sin(k * .785) * d, n.z + Math.cos(k * .785) * d)] === 4) { road = Math.min(road, d); break; } const v = -Math.abs(road - (what === 'juice' ? 5 : 7)) * 3 - Math.hypot(n.x - at.l.x, n.z - at.l.z) * .12 + hash(n.x, n.z) * 6; if (v > bs && !fixed.some(f => Math.hypot(f[0] - n.x, f[1] - n.z) < 9)) { bs = v; best = n; } }
      if (!best) return; const { x, z } = best; if (!s.spot) fixed.push([x, z]); s.spot = best; s.x = x; s.z = z; let h = 0, d = 99; for (let k = 0; k < 16; k++) for (let q = 2; q < 30; q += 2) if (nav.kind[nav.code(x + Math.sin(k * .3927) * q, z + Math.cos(k * .3927) * q)] === 4) { if (q < d) { d = q; h = k * .3927; } break; } const fx = Math.sin(h), fz = Math.cos(h);
      if (what === 'juice') { s.things.push(thing(BIT.cart, x, z, h, '#2f7d5b')); s.solids.push(ctx.solids.add({ x, z, w: 1.6, l: .85, h })); s.people.push(stay(add('juiceman', x, z, h), x - fx * .72, z - fz * .72, h, 'work')); for (let k = 0; k < 2; k++) s.people.push(stay(add(kindHere(x, z), x, z, h), x + fx * 1.0 + fz * (k * .8 - .5), z + fz * 1.0 - fx * (k * .8 - .5), h + Math.PI + (k - .5) * .5, k ? 'cup' : 'give')); }
      else { s.people.push(stay(add('waterman', x, z, h), x, z, h, 'give')); }
    }); }
  }
  const fixed = [];
  function fishers(c) { for (const n of c.nodes) if (n.sea === 3 && hash(n.x, n.z) < .11) scene(n.x, n.z, s => { let d = 0; const fx = Math.sin(n.seaH), fz = Math.cos(n.seaH); while (d < 3 && nav.at(n.x + fx * (d + .5), n.z + fz * (d + .5))) d += .25; const x = n.x + fx * Math.max(0, d - .3), z = n.z + fz * Math.max(0, d - .3), p = stay(add('fisher', x, z, n.seaH), x, z, n.seaH, 'rod'); s.people.push(p); s.things.push(thing(BIT.rod, x, z, n.seaH, '#ffffff', pick(['#3a6ea5', '#c9563c', '#e0d8c8']), p.height)); }); }
  // football wherever the map has a pitch, and one game on the widest piece of beach
  function football() {
    const seen = new Set(), key = (a, b) => a * 5000 + b, find = (code, min) => { const out = []; for (let b = 2; b < w.h; b += 4) for (let a = 2; a < w.w; a += 4) { if (w.raster[b * w.w + a] !== code || seen.has(key(a, b))) continue; const q = [[a, b]], cells = []; seen.add(key(a, b)); while (q.length) { const [i, j] = q.pop(); cells.push([i, j]); for (const [u, v] of [[i + 4, j], [i - 4, j], [i, j + 4], [i, j - 4]]) if (u > 0 && v > 0 && u < w.w && v < w.h && w.raster[v * w.w + u] === code && !seen.has(key(u, v))) { seen.add(key(u, v)); q.push([u, v]); } } if (cells.length >= min) out.push(cells); } return out; };
    const game = (cells, code) => { let best = null; for (const [a, b] of cells) for (let k = 0; k < 8; k++) { const h = k * .3927, s = Math.sin(h), c = Math.cos(h); let L = 0, W = 0; const on = (l, m) => w.raster[Math.round(b + c * l - s * m) * w.w + Math.round(a + s * l + c * m)] === code; while (L < 17 && on(L + 1, 0) && on(-L - 1, 0)) L++; while (W < 10 && on(0, W + 1) && on(0, -W - 1) && on(L * .8, W) && on(-L * .8, -W) && on(L * .8, -W) && on(-L * .8, W)) W++; if (!best || L * W > best.L * best.W) best = { x: w.x0 + a + .5, z: w.z0 + b + .5, h, L, W }; } if (best && best.L > 5 && best.W > 3) scene(best.x, best.z, s => match(s, best)); };
    const code = n => w.surfaces.indexOf(n) + 1; for (const c of find(code('pitch'), 8)) game(c, code('pitch')); const b = find(code('beach'), 60).sort((a, b) => b.length - a.length)[0]; if (b) game(b.filter((_, k) => k % 5 === 0), code('beach'));
  }
  function match(s, g) {
    const fx = Math.sin(g.h), fz = Math.cos(g.h), n = g.L > 11 ? 5 : 3, ball = s.ball = { a: 0, b: 0, va: 3, vb: 1, y: 0, vy: 0, t: thing(BIT.ball, g.x, g.z, 0) }; s.things.push(ball.t); s.game = g; const kit = [[[196, 52, 44], [238, 234, 226]], [[38, 92, 150], [226, 186, 60]]].map(c => pick(c));
    for (const team of [0, 1]) for (let k = 0; k < n; k++) { const p = add('player', g.x, g.z, 0, { role: 'play', team, ha: (team ? 1 : -1) * g.L * (.15 + .75 * (k % 3) / 2.6), hb: g.W * (k / (n - 1) - .5) * 1.5 }); p.a = p.ha; p.b = p.hb; p.u.set(kit[team], 0); p.x = g.x + fx * p.a + fz * p.b; p.z = g.z + fz * p.a - fx * p.b; s.people.push(p); }
    for (let k = 0; k < 3; k++) { const o = (k - 1) * 1.1, x = g.x + fx * o + fz * (g.W + 1), z = g.z + fz * o - fx * (g.W + 1); if (!w.inside(x, z) && nav.code(x, z)) s.people.push(stay(add(pick(['man', 'student', 'child']), x, z, 0), x, z, Math.atan2(-fz, fx), pick(['folded', 'stand', 'pockets']))); }
  }
  function play(s, dt) {
    const g = s.game, b = s.ball, fx = Math.sin(g.h), fz = Math.cos(g.h); b.a += b.va * dt; b.b += b.vb * dt; const drag = Math.exp(-dt * .75); b.va *= drag; b.vb *= drag; b.vy -= 9.8 * dt; b.y += b.vy * dt; if (b.y < 0) { b.y = 0; b.vy = b.vy < -1 ? -b.vy * .45 : 0; } if (Math.abs(b.a) > g.L) { b.a = Math.sign(b.a) * g.L; b.va *= -.5; } if (Math.abs(b.b) > g.W) { b.b = Math.sign(b.b) * g.W; b.vb *= -.5; }
    const first = [null, null]; for (const p of s.people) if (p.role === 'play') { p.db = Math.hypot(p.a - b.a, p.b - b.b); const q = first[p.team]; if (!q || p.db < q.db) first[p.team] = p; }
    for (const p of s.people) { if (p.role !== 'play') continue; const chase = first[p.team] === p, ta = chase ? b.a + b.va * .25 : clamp(p.ha + b.a * .45, -g.L, g.L), tb = chase ? b.b + b.vb * .25 : clamp(p.hb + b.b * .3, -g.W, g.W), da = ta - p.a, db = tb - p.b, d = Math.hypot(da, db), sp = Math.min(chase ? 4.3 : 2.9, d * 1.4), va = d > .3 ? da / d * sp : 0, vb = d > .3 ? db / d * sp : 0, k = Math.min(1, dt * 3.5);
      p.ga = (p.ga || 0) + (va - (p.ga || 0)) * k; p.gb = (p.gb || 0) + (vb - (p.gb || 0)) * k; for (const o of s.people) if (o !== p && o.role === 'play') { const ea = p.a - o.a, eb = p.b - o.b, e = Math.hypot(ea, eb); if (e < .9 && e > .01) { p.ga += ea / e * dt * 9; p.gb += eb / e * dt * 9; } } p.a += p.ga * dt; p.b += p.gb * dt; p.kick = Math.max(0, (p.kick || 0) - dt);
      if (p.db < .75 && b.y < .7 && !p.kick) { p.kick = .7; const mates = s.people.filter(q => q.role === 'play' && q.team === p.team && q !== p), m = chance(.7) && mates.length ? pick(mates) : { a: (p.team ? -1 : 1) * g.L, b: (R() - .5) * 4 }, ea = m.a - b.a, eb = m.b - b.b, e = Math.hypot(ea, eb) || 1, v = 5 + Math.min(6, e * .5); b.va = ea / e * v; b.vb = eb / e * v; b.vy = chance(.3) ? 2.6 : .5; }
      const x = g.x + fx * p.a + fz * p.b, z = g.z + fz * p.a - fx * p.b; p.vx = fx * p.ga + fz * p.gb; p.vz = fz * p.ga - fx * p.gb; p.x = x; p.z = z; const v = Math.hypot(p.ga, p.gb), want = v > .5 ? Math.atan2(p.vx, p.vz) : Math.atan2(b.t.f[0] - x, b.t.f[2] - z); p.h += clamp(wrap(want - p.h), -6 * dt, 6 * dt); gait(p, v, dt); }
    b.t.f[0] = g.x + fx * b.a + fz * b.b; b.t.f[2] = g.z + fz * b.a - fx * b.b; b.t.f[1] = w.height('pitch') + b.y;
  }

  // ---- moving ----
  function gait(p, v, dt) { if (p.demo) v = p.demo; const amp = v < .08 ? 0 : v < 2.1 ? clamp(v / 1.3, .3, 1.12) : clamp(1.15 + (v - 2.1) * .22, 1.15, 1.7); p.amp += (amp - p.amp) * Math.min(1, dt * 7); if (v > .05) p.phase = (p.phase + TAU * v * dt / (1.42 * Math.max(.3, p.amp) * p.height * (p.amp > 1.2 ? 1.5 : 1))) % TAU; p.v = v; }
  const H = 2048, heads = new Int32Array(H).fill(-1), links = new Int32Array(512).fill(-1), cell = (x, z) => (((Math.floor(x / 2) * 73856093) ^ (Math.floor(z / 2) * 19349663)) >>> 0) % H;
  function buckets() { heads.fill(-1); for (let i = 0; i < all.length && i < 512; i++) { const c = cell(all[i].x, all[i].z); links[i] = heads[c]; heads[c] = i; } }
  const calm = (q, p) => { const t = p.cross; let ok = true; for (const o of ctx.solids.moving) { const dx = o.x - q.x, dz = o.z - q.z; if (Math.abs(dx) > 34 || Math.abs(dz) > 34) continue; let m = moving.get(o); if (!m) moving.set(o, m = { x: o.x, z: o.z, t: time, vx: 0, vz: 0 }); if (time - m.t > .2) { m.vx = (o.x - m.x) / (time - m.t); m.vz = (o.z - m.z) / (time - m.t); m.x = o.x; m.z = o.z; m.t = time; } const sp = Math.hypot(m.vx, m.vz), d = Math.hypot(dx, dz); if (sp > .6 && d < 4 + sp * 3.2 && (dx * m.vx + dz * m.vz < 0 || d < 5)) ok = false; } const rx = q.x - rider.x, rz = q.z - rider.z, rd = Math.hypot(rx, rz); if (rider.v > 1.5 && rd < 4 + rider.v * 2.6 && rx * Math.sin(rider.h) + rz * Math.cos(rider.h) > 0) ok = false; return ok; };
  // with traffic lights: when the cars along the road have red. Without: in small groups, as people do.
  const lights = w.streets.nodes.filter(n => n[2]); function crossNow(k) {
    if (k.light === undefined) { k.light = null; let best = 26; for (const n of lights) { const d = Math.hypot(n[0] - k.x, n[1] - k.z); if (d < best) { best = d; k.light = { x: n[0], z: n[1], h: Math.sin(k.h) * (n[0] - k.x) + Math.cos(k.h) * (n[1] - k.z) >= 0 ? k.h : k.h + Math.PI }; } } }
    const S = ctx.signals; if (k.light && S?.state && S.at?.(k.light.x, k.light.z)) return S.state(k.light.x, k.light.z, k.light.h) === 'red'; return (time + hash(k.x, k.z) * 22) % 22 < 8;
  }
  function think(p) {
    const s = nav.code(p.x, p.z), kind = nav.kind[s]; p.ground = s ? w.height(w.surfaces[s - 1]) : p.y; p.road = kind === 4 || s === 2; if (p.floor !== undefined) { p.ground = p.floor; p.road = false; } let gx = 0, gz = 0, pace = p.pace;
    if (crossing(p) || p.lead && crossing(p.lead)) p.crossed = time;
    if (p.role === 'walk') {
      if (!p.cross && p.aside <= 0 && !nav.at(p.x, p.z)) { if (!p.lost) { const n = nav.near(p.x, p.z, 16); if (n) { p.node = n; p.prev = null; p.tx = n.x; p.tz = n.z; p.lost = true; } else p.dead = true; } } else p.lost = false;
      if (p.cross) { const c = p.cross, k = c.k, ox = -k.uz * p.off, oz = k.ux * p.off, a = p.stage ? c.to : c.from; let ax = a[0] + ox, az = a[1] + oz; if (!nav.at(ax, az)) { ax = a[0]; az = a[1]; } const dx = ax - p.x, dz = az - p.z, d = Math.hypot(dx, dz);
        if (p.stage === 0) { if (d > .7 && (p.wait += p.dtThink) < 9) { gx = dx / d; gz = dz / d; pace *= Math.min(1, d); } else { p.stage = 1; p.wait = 0; p.waiting = true; } }
        else if (p.waiting) { p.wait += p.dtThink; pace = 0; p.turnTo = Math.atan2(c.to[0] - p.x, c.to[1] - p.z); const wave = crossNow(k); if (p.wait > .6 && (wave || p.wait > 16) && calm(k, p)) { p.waiting = false; p.turnTo = undefined; } else p.yawTo = Math.sin(time * .7 + p.k) > 0 ? .7 : -.7; }     // look both ways
        else { gx = dx / (d || 1); gz = dz / (d || 1); pace = Math.max(pace, 1.3); p.yawTo = 0; if (d < .7) { p.cross = null; p.node = c.node; p.prev = null; p.tx = c.node.x; p.tz = c.node.z; } } }
      else { let dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz); if (d < (p.lost ? .5 : 1.3)) { next(p); dx = p.tx - p.x; dz = p.tz - p.z; d = Math.hypot(dx, dz); if (p.group) for (const q of p.group) if (Math.hypot(q.x - p.x, q.z - p.z) > 3.5) pace *= .55; } gx = dx / (d || 1); gz = dz / (d || 1); if (p.dead && d < 1.3) { gx = gz = 0; } }
      if (p.v < .2 && !p.waiting && !p.pause) { p.stuck += p.dtThink; if (p.stuck > 1.6) { p.stuck = 0; if (p.cross && p.stage === 0) p.cross = null; else if (!p.cross) { const n = nav.near(p.x, p.z, 7); if (n) { p.node = n; p.h += Math.PI * (.5 + R()); p.prev = null; next(p, true); } } } } else p.stuck = 0;
    } else if (p.role === 'follow') { const l = p.lead, s = Math.sin(l.h), c = Math.cos(l.h); let x = l.x - c * p.side - s * p.back, z = l.z + s * p.side - c * p.back; if (!crossing(l) && !nav.at(x, z) || w.pushOut(x, z, .2) || p.wall && !nav.wallFree(l.x, l.z, x, z)) { const b = .95 * p.group.indexOf(p); x = l.x - s * b; z = l.z - c * b; } const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), sp = l.v + clamp((dx * s + dz * c) * .9, -1, .9); if (d > .25 || l.v > .3) { const vx = s * l.v + dx * 1.1, vz = c * l.v + dz * 1.1, v = Math.hypot(vx, vz) || 1; gx = vx / v; gz = vz / v; pace = Math.min(v, l.pace + .9); } else { pace = 0; p.turnTo = l.waiting ? l.turnTo : undefined; } if (l.v > .3) p.turnTo = undefined; p.waiting = l.waiting; if (d > 14) p.dead = true; }
    else if (p.role === 'stay') { const dx = p.homeX - p.x, dz = p.homeZ - p.z, d = Math.hypot(dx, dz); if (d > .25) { gx = dx / d; gz = dz / d; pace = Math.min(1, .3 + d); p.turnTo = undefined; } else { pace = 0; p.turnTo = p.homeH; } }
    // steer round each other, trees and posts
    let px = 0, pz = 0; const me = p; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = heads[cell(p.x + i * 2, p.z + j * 2)], left = 40; k >= 0 && left > 0; k = links[k], left--) { const o = all[k]; if (!o || o === me) continue; const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), mate = o.group && o.group === p.group, r = mate ? .5 : 1.25; if (d > r || d < 1e-3) continue; const f = (r - d) / r * (mate ? 1 : 1.5); px += dx / d * f; pz += dz / d * f; if (!mate && pace && gx * dx + gz * dz < 0) { px += -gz * f * .9; pz += gx * f * .9; } }   // pass on the right
    if (p.near && p.floor === undefined) for (const o of ctx.solids.near(p.x, p.z)) { if (o === rider) continue; const c = o.hit(p.x, p.z, .55, p); if (c) { const f = Math.min(1.6, c.depth * 3.2); px += c.nx * f; pz += c.nz * f; if (pace && gx * c.nx + gz * c.nz < -.2) { const t = -c.nz * gx + c.nx * gz > 0 ? 1 : -1; px += -c.nz * t * f * .8; pz += c.nx * t * f * .8; } } }
    if (pace < .01 && p.role !== 'walk') { const l = Math.hypot(px, pz); if (l < .5) px = pz = 0; }
    p.wx = gx * pace + px; p.wz = gz * pace + pz; const l = Math.hypot(p.wx, p.wz), top = Math.max(pace, .9) * 1.25; if (l > top) { p.wx *= top / l; p.wz *= top / l; }
    p.wall = !!w.pushOut(p.x, p.z, 1); const q = p.wall && w.pushOut(p.x, p.z, .28); if (q) { p.x = q.x; p.z = q.z; const n = p.wx * q.nx + p.wz * q.nz; if (n < 0) { p.wx -= q.nx * n; p.wz -= q.nz * n; } }
  }
  const crossing = p => p.cross && p.stage && !p.waiting;
  const free = (p, x, z) => { if (p.aside > 0 || crossing(p) || p.lead && crossing(p.lead) || !nav.at(p.x, p.z)) return nav.code(x, z) > 0; return nav.at(x, z) > 0; };
  function move(p, dt) {
    let wx = p.wx, wz = p.wz; if (p.aside > 0) { p.aside -= dt; wx = p.ax; wz = p.az; if (p.aside <= 0) p.pause = .5 + R() * .8; } else if (p.pause > 0) { p.pause = Math.max(0, p.pause - dt); wx = wz = 0; }
    const k = Math.min(1, dt * (p.aside > 0 ? 9 : 4)); p.vx += (wx - p.vx) * k; p.vz += (wz - p.vz) * k; let nx = p.x + p.vx * dt, nz = p.z + p.vz * dt;
    if (!free(p, nx, nz)) { if (free(p, nx, p.z)) { nz = p.z; p.vz = 0; } else if (free(p, p.x, nz)) { nx = p.x; p.vx = 0; } else { nx = p.x; nz = p.z; p.vx = p.vz = 0; } }
    if (p.wall || p.aside > 0) { const q = w.pushOut(nx, nz, .28); if (q) { nx = q.x; nz = q.z; } } const v = Math.hypot(nx - p.x, nz - p.z) / (dt || 1); p.x = nx; p.z = nz;
    const want = v > .25 && p.aside <= 0 ? Math.atan2(p.vx, p.vz) : p.turnTo; if (want !== undefined) p.h += clamp(wrap(want - p.h) * Math.min(1, dt * 5), -5 * dt, 5 * dt); gait(p, v < .1 ? 0 : v, dt); p.y += ((p.ground ?? p.y) - p.y) * Math.min(1, dt * 9);
  }
  // the rider: look round, step aside, never get hurt
  let brushed = 0;
  function meet(p, d, dt) {
    const dx = p.x - rider.x, dz = p.z - rider.z, fx = Math.sin(rider.h), fz = Math.cos(rider.h), along = dx * fx + dz * fz, side = -dx * fz + dz * fx, v = rider.v; if (p.role === 'sit' || p.role === 'play') { if (v > 3 && d < 7) p.look = Math.max(p.look, .8); return; }
    if (v > 2 && along > -.4 && along < 2 + v * 1.25 && Math.abs(side) < 1.35 && p.aside <= 0) { const s = side > 0 ? 1 : -1; p.ax = -fz * s * 1.9; p.az = fx * s * 1.9; p.aside = .55 + (1.35 - Math.abs(side)) * .35; p.look = 1.8; if (p.waiting) p.wait = 0; }
    else if (v > 5 && along > -3 && d < 6) p.look = Math.max(p.look, .7);
    if (d < .85 && d > 1e-3) { const push = (.85 - d); const nx = p.x + dx / d * push, nz = p.z + dz / d * push; if (nav.code(nx, nz) && !w.inside(nx, nz)) { p.x = nx; p.z = nz; } p.aside = Math.max(p.aside, .35); p.ax = dx / d * 1.5; p.az = dz / d * 1.5; p.look = 1.8; if (Math.abs(rider.v) > 1.2) rider.v *= Math.exp(-dt * 3.2); if (time > brushed) { brushed = time + 1.2; events.emit('people:brush', { x: p.x, z: p.z }); } }
  }
  events.on('bell', () => { for (const p of all) { const dx = p.x - rider.x, dz = p.z - rider.z, d = Math.hypot(dx, dz); if (d > 17) continue; const fx = Math.sin(rider.h), fz = Math.cos(rider.h), along = dx * fx + dz * fz, side = -dx * fz + dz * fx; p.look = 1.4 + R() * 1.4; p.delay = R() * .35; if (p.role !== 'sit' && p.role !== 'play' && along > 0 && Math.abs(side) < 2.2 && p.aside <= 0) { const s = side > 0 ? 1 : -1; p.ax = -fz * s * 1.6; p.az = fx * s * 1.6; p.aside = .5 + (2.2 - Math.abs(side)) * .3; } } });
  function gesture(p, dt) {
    let yaw = p.yawTo || 0; const talk = p.role === 'stay' && p.group?.length > 1 && !p.group.some(q => q.lead); if (talk) { const n = p.group.length, turn = Math.floor((time + p.group[0].talk) / 3.2) % n, speaker = p.group[turn]; if (speaker === p) { const t = time * 2.6 + p.k; p.armTo[2] = .35 + .25 * Math.sin(t); p.armTo[3] = 1.15 + .4 * Math.sin(t * 1.3); if (p.pose === 'folded') { p.armTo[0] = .1; p.armTo[1] = .5; } } else { if (p.speaking) setPose(p, p.pose); yaw = clamp(wrap(Math.atan2(speaker.x - p.x, speaker.z - p.z) - p.h), -.9, .9); } p.speaking = speaker === p; }
    else if (p.role === 'follow' && !p.waiting) yaw = Math.sin(time * .35 + p.k) > .1 ? clamp(p.side * 1.1, -.75, .75) : 0; else if (p.group && p.role === 'walk' && !p.cross) yaw = Math.sin(time * .31 + p.k) > .3 ? clamp(-(p.group[1]?.side || 0) * 1.1, -.75, .75) : 0;
    else if (p.role === 'sit') yaw = Math.sin(time * .23 + p.k) > .2 ? p.homeYaw : .35 * Math.sin(time * .17 + p.k); else if (p.role !== 'walk' && p.role !== 'play') yaw = .3 * Math.sin(time * .3 + p.k); if (p.pose === 'photo' || p.pose === 'phone' && p.role === 'walk') yaw = 0;
    if (p.look > 0) { p.look -= dt; if (p.delay > 0) p.delay -= dt; else { const a = wrap(Math.atan2(rider.x - p.x, rider.z - p.z) - p.h); yaw = clamp(a, -1.25, 1.25); if (p.role === 'stay' && Math.abs(a) > 1.25 && p.look > .5) p.h += clamp(a, -1, 1) * dt * 1.2; } }
    p.yaw += (yaw - p.yaw) * Math.min(1, dt * 5); const run = p.amp > 1.2 ? 1.35 : 0; for (let k = 0; k < 4; k++) p.arm[k] += ((k & 1 && run ? run : p.armTo[k]) - p.arm[k]) * Math.min(1, dt * 5);
  }

  // ---- keeping the streets filled ----
  let pool = [], poolAt = -9, density = 1; const hiddenFrom = (x, z) => { const dx = x - camera.position.x, dz = z - camera.position.z, d = Math.hypot(dx, dz) || 1; return w.ray(camera.position.x, camera.position.z, dx / d, dz / d, d) < d - .5; };
  const dir = { x: 0, z: 1 }, half = () => Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect); const inView = (x, z, m = 2) => { const dx = x - camera.position.x, dz = z - camera.position.z, f = dx * dir.x + dz * dir.z, s = Math.abs(dx * dir.z - dz * dir.x); return f > -m && s < Math.max(0, f) * tanH + m; }; let tanH = 1;
  function refill() {
    pool.length = 0; let near = 0; for (const l of hood) near = Math.max(near, l.k * clamp(1.6 - Math.hypot(l.x - rider.x, l.z - rider.z) / (l.r + 90), 0, 1)); const t = w.tileAt(rider.x, rider.z); density = clamp(.56 + near * .5 + Math.min(.3, (t?.shops.length || 0) / 130), .55, 1);
    for (const c of nav.around(rider.x, rider.z, SIGHT)) { if (c.stage < 2) continue; if (c.w === undefined) { const t = w.tileAt(c.x, c.z); c.w = .3 + Math.min(1, (t?.shops.length || 0) / 45); for (const l of hood) c.w += l.k * 1.3 * clamp(1.4 - Math.hypot(l.x - c.x, l.z - c.z) / (l.r + 40), 0, 1); if (c.nodes.some(n => n.cross)) c.w += .35; fishers(c); } for (const n of c.nodes) if (n.l.length) { pool.push(n); if (n.cross) pool.push(n, n, n, n); } }
    findSeats(); findPlatforms();
  }
  function spawn() {
    if (!pool.length) return; const n = pick(pool), d = Math.hypot(n.x - rider.x, n.z - rider.z); if (d > SIGHT - 6 || !chance(n.chunk.w * (d < 45 ? 1 : d < 80 ? .4 : fresh ? .14 : .45) * (n.lane ? .7 : 1))) return; const hid = hiddenFrom(n.x, n.z); if (fresh) { if (d < 3.5 || hid && chance(.85)) return; } else if (!(d > 78 || d > 24 && (hid || !inView(n.x, n.z, 6)))) return;
    for (const p of all) if (Math.abs(p.x - n.x) < 1.6 && Math.abs(p.z - n.z) < 1.6) return; if (chance(place(n.x, n.z, 'hassan2', 60) ? .5 : .24)) { if (!standing(n)) walkers(n); } else walkers(n);
  }
  // a few people at every crossing one comes near: waiting at the kerb on both sides, then over together
  function corners() {
    for (const c of nav.crossings) { const d = Math.hypot(c.x - rider.x, c.z - rider.z); if (d > SIGHT + 10) { c.filled = false; continue; } if (c.filled || d > SIGHT - 25 || !(fresh || d > 60 || hiddenFrom(c.x, c.z) || !inView(c.x, c.z, 8))) continue; c.filled = true; let busy = 0; for (const l of hood) busy = Math.max(busy, l.k * clamp(1.8 - Math.hypot(l.x - c.x, l.z - c.z) / (l.r + 90), 0, 1)); if (hash(c.x, c.z) > .4 + busy) continue;
      for (const way of c.ways) { const n = low ? 1 : 1 + Math.floor(R() * (1.6 + busy * 3)); for (let i = 0; i < n && all.length < cap + 14; i++) { const o = (i - (n - 1) / 2) * .78 + (R() - .5) * .25, back = .1 + R() * .9, k = way.k, dx = (way.to[0] - way.from[0]) / k.len, dz = (way.to[1] - way.from[1]) / k.len, x = way.from[0] - k.uz * o - dx * back, z = way.from[1] + k.ux * o - dz * back; if (nav.at(x, z) !== 1 || !nav.wallFree(way.from[0], way.from[1], x, z)) continue;
        const p = add(kindHere(x, z), x, z, Math.atan2(dx, dz)); p.node = way.start; p.tx = x; p.tz = z; p.cross = way; p.off = o; p.stage = 1; p.waiting = true; p.wait = R() * 4; p.turnTo = p.h; if (chance(.2)) setPose(p, pick(['phone', 'folded', 'pockets'])); } } }
  }
  function staff() {        // scenes near the rider come to life, far ones go
    for (const s of scenes) { const d = Math.hypot(s.x - rider.x, s.z - rider.z); if (!s.live && d < SIGHT - 12 && all.length < 236 && (fresh || d > 45 || hiddenFrom(s.x, s.z) || !inView(s.x, s.z, 6))) { s.live = true; s.people = []; s.things = []; s.solids = []; s.build(s); } else if (s.live && Math.hypot(s.x - rider.x, s.z - rider.z) > SIGHT + 20) { s.live = null; for (const p of s.people) p.gone = 1; for (const t of s.things) things.splice(things.indexOf(t), 1); for (const f of s.solids) f(); s.ball = s.game = null; } }
  }
  let ready = false; const settle = () => { fresh = true; for (const p of all) p.gone = 2; ready = false; }; events.on('teleport', settle);
  sellers(); football();

  let F = null; const up = { x: 0 };
  function render() {
    const { near, mid, far, prop } = draw, cx = camera.position.x, cz = camera.position.z, nearD = low ? 9 : quality.level === 'mid' ? 13 : 17, midD = low ? 34 : 58; for (const s of near) s.n = 0; for (const s of mid) s.n = s.shade = 0; far.n = prop.n = 0; shade.length = 0;
    for (const p of all) { const f = p.f; if (!inView(p.x, p.z, 7)) continue; f[0] = p.x; f[1] = p.y; f[2] = p.z; f[3] = p.h; f[4] = p.phase; f[5] = p.amp; f[6] = p.sit; f[7] = p.yaw; f[8] = p.arm[0]; f[9] = p.arm[1]; f[10] = p.arm[2]; f[11] = p.arm[3]; p.u[3] = p.fade * 255; const d = Math.hypot(p.x - cx, p.z - cz); if (d < nearD && near[p.arch].push(p)) { if (quality.shadows) shade.push(p); } else if (d < midD) mid[p.arch].push(p); else far.push(p); }
    for (const p of shade) { const s = mid[p.arch]; s.write(p, s.n + s.shade++); } for (const t of things) if (inView(t.x, t.z, 4) && Math.hypot(t.x - cx, t.z - cz) < 95) prop.push(t); for (const s of near) s.flush(); for (const s of mid) s.flush(); far.flush(); prop.flush();
  }
  const shade = [];
  function update(dt) {
    time += dt; frame++; draw.uniforms.uTime.value = time; const e = camera.matrixWorldInverse.elements; let l = Math.hypot(e[2], e[10]) || 1; dir.x = -e[2] / l; dir.z = -e[10] / l; tanH = Math.tan(half()); if (dt <= 0) return;
    const done = nav.step(rider.x, rider.z, SIGHT + 12, fresh ? 7 : 1.1); if (done && (time - poolAt > 1.5 || !ready)) { refill(); poolAt = time; }
    if (fresh) { if (!done) { for (let i = all.length; i--;) if (all[i].gone === 2) all.splice(i, 1); render(); return; }
      for (let i = all.length; i--;) if (all[i].gone) all.splice(i, 1); for (const s of scenes) if (s.live) { s.live = null; for (const p of s.people) { const i = all.indexOf(p); if (i >= 0) all.splice(i, 1); } for (const t of s.things) things.splice(things.indexOf(t), 1); for (const f of s.solids) f(); s.ball = s.game = null; }
      staff(); corners(); for (let k = 0; k < 2500 && all.length < cap * density; k++) spawn(); fresh = false; ready = true; buckets(); for (const p of all) if (p.role === 'walk' || p.role === 'follow') { p.amp = 1; } }
    if (frame % 20 === 0) staff(); if (frame % 20 === 10) corners(); if (all.length < cap * density) for (let k = 0; k < 3; k++) spawn(); if (frame % 3 === 0) buckets();
    const roadTick = frame % 6 === 0; if (roadTick) onRoad.length = 0; if (frame % 600 === 0) moving.clear();
    for (let i = all.length; i--;) { const p = all[i], d = Math.hypot(p.x - rider.x, p.z - rider.z);
      if (p.gone || p.dead) { p.fade -= dt * 1.4; if (p.fade <= 0) { all.splice(i, 1); p.dead = p.gone = true; continue; } } else if (p.fade < 1) p.fade = Math.min(1, p.fade + dt * 1.2);
      if ((frame + i) % 30 === 0 && (p.role === 'walk' || p.role === 'follow' || p.role === 'stay')) { if (d > SIGHT + 4 && !scenesHave(p)) p.gone = 1; else if (p.lead && (p.lead.gone || p.lead.dead)) p.gone = 1; else if (d > 42 && !p.lead && all.length > cap * density * .9 && chance(.12) && !scenesHave(p) && hiddenFrom(p.x, p.z)) p.gone = 1; }      // nobody sees them: let others walk where the rider looks
      if (p.role !== 'sit' && p.role !== 'play') { const every = d < 40 ? 4 : 8; p.near = d < 45; if ((frame + p.k) % every === 0) { p.dtThink = dt * every; think(p); } if (d < 26) meet(p, d, dt); move(p, dt); } else if (d < 9) meet(p, d, dt);
      if (d < 60 || (frame + i) % 4 === 0) gesture(p, dt); if (roadTick && p.road && (p.role === 'walk' || p.role === 'follow' || p.role === 'stay')) onRoad.push(p); }
    for (const s of scenes) if (s.live && s.game && Math.hypot(s.x - rider.x, s.z - rider.z) < SIGHT) play(s, Math.min(dt, .05)); render();
  }
  const scenesHave = p => p.scene || p.kind === 'juiceman' || p.kind === 'waterman' || p.kind === 'fisher';
  return { update, all, add, nav, get time() { return time; }, scenes, things, draw, get density() { return density; } };
}
