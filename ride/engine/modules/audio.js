// Sound of the bike and the city. What nature and people do comes from CC0 field recordings (assets/audio, credits/audio.json):
// the sea, distant traffic, a market crowd cut into grains so no word is left, sparrows, gulls. What machines do is synthesised.
//  1. BAKE: loops and one-shots are prepared once, in a worker (audio-bake.js), so riding never waits for them.
//  2. createSound(ac, ctx, bank): the live mix. Works on an OfflineAudioContext too, which is how it is tested.
//  3. create(ctx): the switch, the volume, starting on 'play', sleeping when paused or hidden.
// Units: loops are baked at -20 dBFS RMS and one-shots at peak 0.8, so every gain below reads as a level.

const SR = 32000, TAU = Math.PI * 2, HZ = 15;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// 1. bake: audio-bake.js
const FILES = ['sea', 'traffic', 'crowd', 'birds', 'calls'];
function mulberry(a) { return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export async function decode(url) { const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext, r = await fetch(url); if (!r.ok) throw new Error(r.status + ' ' + url); const b = await new AC(2, 1, SR).decodeAudioData(await r.arrayBuffer()); return Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i).slice()); }

// ---------------------------------------------------------------- 2. the live mix
// tyre on each surface: [Hz, level, ticks per metre, tick level, tick Hz, irregularity]
const ROLL = { road: [1150, 1], tram: [1250, .95], parking: [1250, 1.05], sidewalk: [1450, .9, 5, .5, 1500, .06], plaza: [1550, .85, 3.4, .55, 1700, .06], block: [1250, 1], pitch: [900, .75], path: [2100, 1.35, 11, .75, 2700, .9], dirt: [1700, 1.25, 8, .6, 2100, .9], green: [3300, .8, 5, .16, 3800, .9], beach: [750, 1.2], water: [2400, 1.5, 6, .5, 1300, .9] };

// where the city sounds from: points [x, z, weight, ...], found once from the map
export function survey(ctx) {
  const w = ctx.world, line = (p, step, out, weight) => { for (let i = 0; i + 3 < p.length; i += 2) { const l = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]), n = Math.max(1, Math.round(l / step)); for (let k = 0; k < n; k++) out.push(p[i] + (p[i + 2] - p[i]) * k / n, p[i + 1] + (p[i + 3] - p[i + 1]) * k / n, weight * Math.min(1, l / step)); } };
  const coast = [], roads = [], cafes = [], park = [], water = [];
  for (const c of w.meta.coast || []) line(c, 25, coast, 1);
  // open sea or harbour? look out in 12 directions; the swell only reaches the open shore
  const surf = coast.slice(); for (let i = 0; i < coast.length; i += 3) { let open = 0; for (let a = 0; a < 12; a++) { const s = Math.sin(a * TAU / 12), c = Math.cos(a * TAU / 12); let d = 30; while (d < 800 && w.surfaceAt(coast[i] + s * d, coast[i + 1] + c * d) === 'sea') d += 70; open += d / 800; } surf[i + 2] *= .12 + .88 * smooth(.15, .42, open / 12); }
  for (const e of w.streets.edges) if (e[2] < 3) line(e[8], 30, roads, [1.3, 1, .6][e[2]]);
  for (const s of w.props.shops) { const t = w.props.trades[s[4]]; if (t === 'cafe' || t === 'restaurant') cafes.push(s[0], s[1], t === 'cafe' ? 1 : .5); }
  for (const t of w.props.trees) if (t[2] === 4) park.push(t[0], t[1], 1);
  const id = w.surfaces.indexOf('water') + 1, cell = new Map(); for (let b = 0; b < w.h; b += 3) for (let a = 0; a < w.w; a += 3) if (w.raster[b * w.w + a] === id) { const k = (a / 40 | 0) * 1000 + (b / 40 | 0), c = cell.get(k) || [0, 0, 0]; c[0] += a; c[1] += b; c[2]++; cell.set(k, c); }
  for (const [a, b, n] of cell.values()) { const x = w.x0 + a / n, z = w.z0 + b / n; if (n > 3 && w.landmarks.some(l => Math.hypot(l.x - x, l.z - z) < l.r * 1.7)) water.push(x, z, Math.min(1, n / 20)); }      // fountains stand by the sights; the rest is people's pools
  return Object.fromEntries(Object.entries({ coast, surf, roads, cafes, park, water }).map(([k, v]) => [k, Float32Array.from(v)]));
}
// energy of many points at a place: a = level, x z = where it comes from (short when it comes from all sides)
function field(o, pts, x, z, soft, max) { let e = 0, sx = 0, sz = 0; const m2 = max * max, s2 = soft * soft; for (let i = 0; i < pts.length; i += 3) { const dx = pts[i] - x, dz = pts[i + 1] - z, d2 = dx * dx + dz * dz; if (d2 > m2) continue; const d = Math.sqrt(d2), g = pts[i + 2] * s2 / (d2 + s2) * (1 - d / max); e += g; sx += g * dx / (d + 3); sz += g * dz / (d + 3); } o.a = Math.sqrt(e); o.x = e ? sx / e : 0; o.z = e ? sz / e : 0; return o; }

export function createSound(ac, ctx, bank, S = survey(ctx)) {
  const w = ctx.world, r = ctx.rider, buffers = {}, rnd = Math.random, stats = { nodes: 0, live: {} };
  const buf = n => { if (buffers[n]) return buffers[n]; const ch = bank[n]; if (!ch) return null; const b = ac.createBuffer(ch.length, ch[0].length, SR); ch.forEach((c, i) => b.copyToChannel(c, i)); bank[n] = 1; return buffers[n] = b; };
  // everything -> comp (evens out) -> clip (soft, can never pass 0.6, the rest is room for the music) -> out (volume and fades)
  const comp = ac.createDynamicsCompressor(), clip = ac.createWaveShaper(), out = ac.createGain(), near = ac.createGain();
  comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 8; comp.attack.value = .004; comp.release.value = .22; out.gain.value = 0;
  clip.curve = Float32Array.from({ length: 2049 }, (_, i) => { const x = i / 1024 - 1, a = Math.abs(x); return Math.sign(x) * (a < .4 ? a : .4 + .2 * Math.tanh((a - .4) / .2)); });
  near.connect(comp); comp.connect(clip); clip.connect(out); out.connect(ac.destination); stats.nodes = 4;      // near: what the walls of a lane give back
  const aim = (p, v, tau) => p.setTargetAtTime(v, ac.currentTime, tau);
  let rx = -1, rz = 0;      // the rider's right hand

  // a loop that exists only while it can be heard
  const layers = [];
  function layer(name, o = {}) {
    const L = { name, want: 0, x: 0, z: 0, rate: 1, tau: .3, ...o }; let src = null, g, p, f, hush = 0, was = 0, pw = 9, rw = 1, fw = 0;
    L.step = dt => {
      const on = L.want > .008; if (!src) { if (!on) return; const b = buf(name); if (!b) return; src = ac.createBufferSource(); g = ac.createGain(); p = ac.createStereoPanner(); src.buffer = b; src.loop = true; src.playbackRate.value = rw = L.rate; g.gain.value = 0; if (L.lp) { f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = .5; f.frequency.value = fw = L.lp; src.connect(f); f.connect(g); stats.nodes++; } else src.connect(g); g.connect(p); p.connect(L.near ? near : comp); p.pan.value = pw = clamp((L.x * rx + L.z * rz) * .85, -1, 1); src.start(0, rnd() * b.duration); stats.nodes += 3; stats.live[L.id || name] = 1; hush = was = 0; }
      const v = on ? L.want : 0; if (Math.abs(v - was) > .03 * was) aim(g.gain, was = v, on ? L.tau : .12);
      if (!on) { if ((hush += dt) > .9) { src.stop(); src.disconnect(); g.disconnect(); p.disconnect(); src = null; stats.nodes -= 3; if (f) { f.disconnect(); f = null; stats.nodes--; } delete stats.live[L.id || name]; } return; } hush = 0;
      const q = clamp((L.x * rx + L.z * rz) * .85, -1, 1); if (Math.abs(q - pw) > .02) aim(p.pan, pw = q, .09); if (Math.abs(L.rate - rw) > .004) aim(src.playbackRate, rw = L.rate, .12); if (f && Math.abs(L.lp - fw) > fw * .04) aim(f.frequency, fw = L.lp, .15);
    };
    layers.push(L); return L;
  }
  // a sound that plays once; swept away when over
  const shots = [];
  function shot(name, g, x, z, rate = 1, when = 0, dry = false) {
    if (g < .001) return null; const b = buf(name); if (!b || shots.length > 11) return null; const s = ac.createBufferSource(), v = ac.createGain(), at = Math.max(ac.currentTime, when), e = { nodes: [s, v], gain: v.gain, src: s, end: at + b.duration / rate + .05 };
    s.buffer = b; s.playbackRate.value = rate; v.gain.value = g; s.connect(v); let last = v; if (x || z) { const p = ac.createStereoPanner(); p.pan.value = clamp((x * rx + z * rz) * .85, -1, 1); v.connect(p); e.nodes.push(last = p); } last.connect(dry ? comp : near); s.start(at); stats.nodes += e.nodes.length; shots.push(e); return e;
  }
  const sweep = () => { for (let i = shots.length; i--;) if (shots[i].end < ac.currentTime) { for (const n of shots[i].nodes) n.disconnect(); stats.nodes -= shots[i].nodes.length; shots.splice(i, 1); } };
  // from a place in the world: fades with distance, a little duller to the ear behind
  const at = { x: 0, z: 0, d: 0, g: 0 }; const from = (x, z, ref, max) => { const dx = x - r.x, dz = z - r.z, d = Math.hypot(dx, dz); at.d = d; at.x = dx / (d + 2.5); at.z = dz / (d + 2.5); at.g = d > max ? 0 : ref / (ref + d) * smooth(max, max * .55, d) * (dx * Math.sin(r.h) + dz * Math.cos(r.h) < 0 ? .85 : 1); return at; };
  const shotAt = (name, g, x, z, ref, max, rate) => { const a = from(x, z, ref, max); return shot(name, g * a.g, a.x, a.z, rate); };

  // the bike: one noise, four taps
  let bike = null; const tap = (type, f, q) => { const b = ac.createBiquadFilter(), g = ac.createGain(); b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; b.connect(g); g.connect(near); return { b, g: g.gain, next: 0, n: 0, all: [b, g] }; };
  function bikeOn(yes) {
    if (yes && !bike) { const b = buf('noise'); if (!b) return; const src = ac.createBufferSource(); src.buffer = b; src.loop = true; bike = { src, tyre: tap('bandpass', 1200, .5), wind: tap('bandpass', 420, .45), chain: tap('bandpass', 3600, 2.2), road: null, still: 0 }; for (const k of ['tyre', 'wind', 'chain']) src.connect(bike[k].b); src.start(0, rnd() * 4); stats.nodes += 7; }
    if (!yes && bike) { grain(false); bike.src.stop(); bike.src.disconnect(); for (const k of ['tyre', 'wind', 'chain']) for (const n of bike[k].all) n.disconnect(); bike = null; stats.nodes -= 7; }
  }
  function grain(yes) { if (yes && !bike.road) { bike.road = tap('bandpass', 1500, 1.4); bike.src.connect(bike.road.b); stats.nodes += 2; bike.smooth = 0; } if (!yes && bike.road) { bike.src.disconnect(bike.road.b); for (const n of bike.road.all) n.disconnect(); bike.road = null; stats.nodes -= 2; } }      // joints and gravel, only where there are some
  // a run of ticks: opens the tap for a moment, `rate` times a second, a little ahead of now
  function ticks(t, rate, level, decay, loose, limp = 1) { const now = ac.currentTime; if (rate < .5 || level < .002) { t.next = 0; return; } if (t.next < now) t.next = now + rnd() / rate; for (const end = now + 2.2 / HZ; t.next < end; t.next += (1 + (rnd() - .5) * 2 * loose) / rate) { const v = level * (1 - rnd() * (.2 + loose * .6)) * (t.n++ & 1 ? limp : 1); t.g.setTargetAtTime(v, t.next, .0004); t.g.setTargetAtTime(0, t.next + .0016, decay); } }
  const squeal = layer('squeal', { tau: .12 });
  let bump = 0, calm = 0, coast = 0;
  function bikeStep(dt) {
    const v = Math.abs(r.v), f = Math.min(1, v / 9), s = ROLL[r.surface] || ROLL.road;
    if (v > .25) bikeOn(true); else if (bike && (bike.still += dt) > 1) bikeOn(false); if (v > .25 && bike) bike.still = 0;
    if (bike) {
      aim(bike.tyre.g, v < .1 ? 0 : .3 * s[1] * Math.pow(f, 1.2), .08); aim(bike.tyre.b.frequency, s[0] * (.75 + f * .5), .1);
      aim(bike.wind.g, .62 * smooth(2.5, 13, v) * (1 + .22 * Math.sin(ac.currentTime * 1.7) * Math.sin(ac.currentTime * .61)), .2); aim(bike.wind.b.frequency, 300 + v * 34, .2);
      coast = r.effort < .15 && v > .7 ? coast + dt : 0;
      if (coast > .1) { if (coast < .2) bike.chain.b.frequency.value = 3600; ticks(bike.chain, v * 7.5, .62 * smooth(.5, 3, v), .0028, .04, .8); }                       // the pawls of the freewheel
      else if (r.effort > .2) { if (bike.chain.b.frequency.value !== 2300) bike.chain.b.frequency.value = 2300; ticks(bike.chain, v * 2.9, .2 * r.effort, .007, .3); } else bike.chain.next = 0;
      if (s[2] && v > .4) { grain(true); bike.smooth = 0; bike.road.b.frequency.value = s[4]; ticks(bike.road, v * s[2], s[3] * (.35 + f * .65), s[5] > .5 ? .005 : .008, s[5], .6); } else if (bike.road && (bike.smooth += dt) > .5) grain(false);
    }
    squeal.want = r.braking > 0 && r.v > .5 ? .055 * r.braking * smooth(.5, 1.6, v) * (1 - .75 * smooth(3, 8, v)) : 0; squeal.rate = .94 + v * .012;
    calm -= dt; if (bump > .33 && calm < 0) { shot('thump', clamp(bump * .34, .1, .5) * (.5 + f * .5), 0, 0, .92 + rnd() * .16); calm = .2; } bump = 0;
  }

  // the city
  const ocean = layer('sea', { tau: .9, lp: 9000 }), hum = layer('traffic', { tau: .9, lp: 5000 }), murmur = layer('crowd', { tau: .7, near: true }), flock = layer('birds', { tau: 1 }), fountain = layer('fountain', { tau: .4 }), crickets = layer('crickets', { tau: 1 });
  const zone = { coast: 0, gull: 0, birds: 0, lane: 0, cafe: 0, medina: 0, green: 0 }, F = { a: 0, x: 0, z: 0 }, old = w.meta.oldTown || [], byId = n => w.landmarks.find(l => l.id === n), market = byId('marche'), squares = ['mohammedv', 'unitednations'].map(byId).filter(Boolean), T = { gull: 2, bird: 1, cup: 1, wings: 4 }, gulls = { left: 0, wait: 0, x: 0, z: 0, g: 0, rate: 1 };
  let send = null, wet = 0, dry = 0; const point = (L, f, narrow = 1) => { L.x = f.x * narrow; L.z = f.z * narrow; };
  function look() {      // three times a second: what is around here?
    const x = r.x, z = r.z, night = clamp(+ctx.night || 0, 0, 1);
    const a = w.ray(x, z, rx, rz, 15), b = w.ray(x, z, -rx, -rz, 15);
    zone.lane += ((a < 15 && b < 15 ? smooth(15, 5, a + b) : 0) - zone.lane) * .4;
    field(F, S.surf, x, z, 45, 700); ocean.want = clamp(.42 * F.a, 0, .55) * (1 - .5 * zone.lane); point(ocean, F, .7); ocean.lp = (500 + 9500 * smooth(.12, .95, F.a)) * (1 - .6 * zone.lane);      // from afar only the deep part arrives
    field(F, S.coast, x, z, 60, 550); zone.gull = Math.min(1, F.a);
    field(F, S.roads, x, z, 26, 330); hum.want = clamp(.2 * F.a, 0, .3) * (1 - .65 * zone.lane) * (1 - .45 * night); point(hum, F, .8); hum.lp = (700 + 4300 * smooth(.1, .9, F.a)) * (1 - .7 * zone.lane);
    let inside = false; for (let i = 0, j = old.length - 2; i < old.length; j = i, i += 2) if ((old[i + 1] > z) !== (old[j + 1] > z) && x < (old[j] - old[i]) * (z - old[i + 1]) / (old[j + 1] - old[i + 1]) + old[i]) inside = !inside;
    zone.medina += ((inside ? 1 : 0) - zone.medina) * .3; field(F, S.cafes, x, z, 9, 60); zone.cafe = Math.min(1, F.a);
    const mk = market ? 1 - smooth(market.r * .7, market.r * 2, Math.hypot(market.x - x, market.z - z)) : 0, med = zone.medina * (.62 + .08 * zone.lane), day = 1 - .5 * night;
    murmur.want = .38 * Math.max(med, zone.cafe * .75, mk * .9) * day; point(murmur, F, zone.cafe > med ? .8 : .2);
    field(F, S.park, x, z, 40, 160); zone.green = Math.min(1, F.a * .45); const t = w.tileAt(x, z); zone.birds = Math.max(zone.green, t ? Math.min(.3, t.trees.length / 160) : 0) * (1 - night);
    flock.want = .2 * smooth(.3, .9, zone.birds) * (1 - .5 * zone.lane); point(flock, F, .5); crickets.want = night > .3 ? night * .1 * (.12 + .88 * zone.green) : 0; crickets.x = crickets.z = 0;
    let bx = 0, bz = 0, bd = 70, bw = 0; for (let i = 0; i < S.water.length; i += 3) { const d = Math.hypot(S.water[i] - x, S.water[i + 1] - z); if (d < bd) { bd = d; bx = S.water[i]; bz = S.water[i + 1]; bw = S.water[i + 2]; } }
    if (bw) { from(bx, bz, 9, 70); fountain.want = .42 * at.g * (.4 + .6 * bw); point(fountain, at); } else fountain.want = 0;
    // walls close on both sides: hear them
    if (zone.lane > .12) { if (!send) send = lane(); if (Math.abs(zone.lane - wet) > .05) aim(send[0].gain, .75 * (wet = zone.lane), .3); dry = 0; }
    else if (send) { if (wet) aim(send[0].gain, wet = 0, .2); if (++dry > 6) { near.disconnect(send[0]); for (const n of send) n.disconnect(); send = null; stats.nodes -= 2; } }
  }
  let ir = null; function lane() {      // a short, hard, fluttering echo
    if (!ir) { const n = Math.round(.42 * ac.sampleRate), q = mulberry(5); ir = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const t = i / ac.sampleRate; lp += ((q() * 2 - 1) - lp) * (.5 - t * .8); d[i] = lp * Math.exp(-t / .075) * (t < .008 ? t / .008 : 1) * .5; } for (let k = 1; k < 9; k++) { const o = Math.round((.019 + c * .004) * k * ac.sampleRate); for (let i = 0; i < 40 && o + i < n; i++) d[o + i] += Math.pow(.62, k) * Math.sin(Math.PI * i / 40) * (k & 1 ? 1 : -1) * .6; } for (let i = n - 400; i < n; i++) d[i] *= (n - i) / 400; } }
    const g = ac.createGain(), c = ac.createConvolver(); c.buffer = ir; g.gain.value = 0; wet = 0; near.connect(g); g.connect(c); c.connect(comp); stats.nodes += 2; return [g, c];
  }
  const every = (k, dt, a, b) => (T[k] -= dt) < 0 && (T[k] = a + rnd() * (b - a), true);
  function life(dt) {      // small things now and then
    const x = r.x, z = r.z, around = () => { const a = rnd() * TAU; at.x = Math.sin(a); at.z = Math.cos(a); }, night = +ctx.night || 0;
    if (gulls.left) { if ((gulls.wait -= dt) < 0) { gulls.left--; gulls.wait = .75 + rnd() * .5; gulls.x += .12; shot('gull' + (1 + (rnd() * 5 | 0)), gulls.g * (.6 + rnd() * .4), gulls.x, gulls.z, gulls.rate * (.98 + rnd() * .04), 0, true); } }      // one bird calls a few times while it crosses the sky
    else if (zone.gull > .06 && night < .5 && every('gull', dt, 2.5, 5 + 9 * (1 - zone.gull))) { around(); gulls.left = 1 + (rnd() * 4 | 0); gulls.wait = 0; gulls.x = at.x * .9; gulls.z = at.z * .9; gulls.g = .2 * zone.gull * (.3 + rnd() * .7); gulls.rate = .9 + rnd() * .18; }
    if (zone.birds > .05 && every('bird', dt, .4, 1 + 5 * (1 - zone.birds))) { const t = w.tileAt(x, z)?.trees, p = t?.length ? t[rnd() * t.length | 0] : null; if (p) shotAt('bird' + (1 + (rnd() * 3 | 0)), .3, p[0], p[1], 14, 130, .92 + rnd() * .16); }
    if (Math.max(zone.cafe, zone.medina * .4) > .3 && every('cup', dt, .7, 4)) { around(); shot('cup', .07 * zone.cafe * (.3 + rnd() * .7) + .008, at.x, at.z, .85 + rnd() * .4); }
    for (const q of squares) { const d = Math.hypot(q.x - x, q.z - z); if (d > q.r + 40 || night > .5) continue; if (d < q.r && Math.abs(r.v) > 3 && every('wings', dt, 7, 16)) { around(); shot('wings', .13, Math.sin(r.h) * .6 + at.x * .4, Math.cos(r.h) * .6 + at.z * .4, .9 + rnd() * .3); } }
  }

  const air = a => (900 + 8500 * Math.exp(-a.d / 26)) * (a.x * Math.sin(r.h) + a.z * Math.cos(r.h) < 0 ? .6 : 1);      // far or behind you: duller
  // things that move: the two nearest cars, the loudest tram
  const slots = [0, 1].map(i => ({ L: layer('car', { id: 'car' + i, tau: .1 }), car: null, d: 0 })), tram = layer('tram', { tau: .15, lp: 4000 }), tr = { x: 0, z: 0, v: 0, g: 0, age: 9, d: 0 };
  function cars(dt) {
    const list = ctx.cars, R = 42; let a = null, b = null, da = R, db = R; if (Array.isArray(list)) for (const c of list) { const d = Math.hypot(c.x - r.x, c.z - r.z) - (c === slots[0].car || c === slots[1].car ? 4 : 0); if (d < da) { b = a; db = da; a = c; da = d; } else if (d < db) { b = c; db = d; } }
    if (slots[0].car !== a && slots[0].car !== b) slots[0].car = null; if (slots[1].car !== a && slots[1].car !== b) slots[1].car = null;
    for (const c of [a, b]) if (c && slots[0].car !== c && slots[1].car !== c) { const s = slots[0].car ? slots[1] : slots[0]; s.car = c; s.d = Math.hypot(c.x - r.x, c.z - r.z); s.k = taxis++ % 4; }
    for (const s of slots) { if (!s.car) { s.L.want = 0; continue; } const c = s.car, v = Math.abs(c.v || 0); from(c.x, c.z, 5, R); const close = clamp((s.d - at.d) / dt, -25, 25); s.d = at.d; point(s.L, at); s.L.want = .62 * at.g * (.3 + .7 * smooth(0, 11, v)); s.L.rate = (c.bike ? 1.9 : c.kind === 'bus' ? .62 : 1) * (.8 + s.k * .07 + v * .045) * (1 + close / 343); }
  }
  let taxis = 0;
  function trams(dt) { tr.age += dt; if (tr.age > .7) { tram.want = 0; tr.g = 0; return; } from(tr.x, tr.z, 9, 130); point(tram, at); const v = Math.abs(tr.v), c = clamp((tr.d - at.d) / dt, -25, 25); tr.d = at.d; tram.want = .85 * at.g * (.22 + .78 * smooth(0, 9, v)); tram.lp = air(at); tram.rate = (.55 + Math.min(v, 16) * .05) * (1 + c / 343); }

  let acc = 0, slow = 9, hit = -9;
  return {
    out, stats, zone, layers, shots, 
    update(dt) {
      if (r.bump > bump) bump = r.bump; acc += dt; if (acc < 1 / HZ - .001) return; const d = Math.min(acc, .5); acc = 0; rx = -Math.cos(r.h); rz = Math.sin(r.h);
      for (const n in bank) if (bank[n] !== 1) { buf(n); break; }      // one a tick, so none is loaded in a hurry
      sweep(); if ((slow += d) > .32) { slow = 0; look(); } bikeStep(d); life(d); cars(d); trams(d); for (const L of layers) L.step(d);
    },
    bell() { shot('bell', .42, 0, 0, 1); }, crash(e) { if (ac.currentTime - hit > .35) { hit = ac.currentTime; shot('crash', clamp(.12 + (e?.force || 2) * .07, .15, .75), 0, 0, .9 + rnd() * .2); } }, teleport() { calm = .6; bump = 0; },
    horn(e) { shotAt('horn', .5, e.x, e.z, 9, 140, .94 + rnd() * .1); }, gong(e) { shotAt('gong', .5, e.x, e.z, 14, 160); },
    tram(e) { const d = Math.hypot(e.x - r.x, e.z - r.z), g = 1 / (9 + d) * (.4 + Math.abs(e.v || 0) * .1); if (d < 130 && (tr.age > .4 || g >= tr.g * .8 || Math.hypot(e.x - tr.x, e.z - tr.z) < 6)) { if (tr.age > .4 || Math.hypot(e.x - tr.x, e.z - tr.z) > 25) tr.d = d; tr.x = e.x; tr.z = e.z; tr.v = e.v || 0; tr.g = g; tr.age = 0; } },
  };
}

// ---------------------------------------------------------------- 3. the module
// The first AudioContext of a page stops everything for 0.1 to 0.3 s while the browser opens the sound card. A tenth of a second of muted silence makes it do that on the side.
const warm = () => { const w = new Uint8Array(844).fill(128), d = new DataView(w.buffer); [0x52494646, 0x44030000, 0x57415645, 0x666d7420, 0x10000000, 0x01000100, 0x401f0000, 0x401f0000, 0x01000800, 0x64617461, 0x20030000].forEach((v, i) => d.setUint32(i * 4, v));
  const a = new Audio(URL.createObjectURL(new Blob([w], { type: 'audio/wav' }))); a.muted = true; return Promise.race([a.play(), new Promise(r => setTimeout(r, 1500))]).catch(() => {}); };
const card = matchMedia('(pointer: coarse)').matches ? null : warm();      // begins as soon as this file is here, nothing waits for it
export async function create(ctx) {
  const KEY = 'ride.sound', keep = { on: true, volume: .8 }; try { Object.assign(keep, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* private mode */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(keep)); } catch { /* fine */ } ctx.events.emit('audio:change', ctx.sound); };
  const bank = {}, S = survey(ctx); let ac = null, live = null, begun = false, still = 0, level = -1, sleep = 0;
  const put = ([n, ch]) => { bank[n] ||= ch; }, here = () => import('./audio-bake.js'), all = async () => { const { BAKED, bake } = await here(); for (const n of BAKED) if (!bank[n]) { put([n, bake(n, .5)]); await new Promise(r => setTimeout(r)); } }; let wk = null;      // here: only where workers do not work
  const start = async () => {
    try { wk = new Worker(new URL('audio-bake.js', import.meta.url), { type: 'module' }); wk.onmessage = e => put(e.data); wk.onerror = () => { wk = null; all(); }; wk.postMessage({ scale: ctx.quality.level === 'low' ? .6 : 1 }); } catch { wk = null; all(); }
    for (const name of FILES) try { const ch = await decode(new URL(`assets/audio/${name}.mp3`, ctx.engine)); if (wk) wk.postMessage({ name, ch }, ch.map(c => c.buffer)); else (await here()).prepare(name, ch).forEach(put); } catch (e) { console.warn('[audio] left out', name, e.message); }
  };
  const audible = () => begun && keep.on && !document.hidden && still < 1;
  function wake() {      // fades in or out, and lets the sound card sleep when nothing should be heard
    if (!begun) return; const yes = audible(); if (yes && !ac) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; ac = new AC({ latencyHint: 'interactive' }); live = createSound(ac, ctx, bank, S); }
    if (!ac) return; const v = yes ? keep.volume : 0; if (v !== level) { level = v; live.out.gain.cancelScheduledValues(ac.currentTime); live.out.gain.setTargetAtTime(v, ac.currentTime, yes ? .25 : document.hidden ? .03 : .12); }
    clearTimeout(sleep); if (yes) { if (ac.state !== 'running') ac.resume().catch(() => { }); } else sleep = setTimeout(() => { if (!audible() && ac.state === 'running') ac.suspend(); }, document.hidden ? 200 : 800);
  }
  const go = () => { begun = true; still = 0; wake(); };
  ctx.sound = {
    get on() { return keep.on; }, set on(v) { keep.on = !!v; still = 0; wake(); save(); }, toggle() { this.on = !keep.on; return keep.on; },
    get volume() { return keep.volume; }, set volume(v) { keep.volume = clamp(+v || 0, 0, 1); wake(); save(); },
    get state() { return { context: ac?.state || 'none', nodes: live?.stats.nodes || 0, live: live ? Object.keys(live.stats.live) : [], zone: live?.zone, baked: Object.keys(bank).length }; },
  };
  start(); ctx.soundCard = card;
  const ev = ctx.events, pass = (n, f) => ev.on(n, e => { if (live && audible() && ac.state === 'running') live[f](e); });
  ev.on('play', go); pass('bell', 'bell'); pass('crash', 'crash'); pass('horn', 'horn'); pass('tram', 'tram'); pass('tram:bell', 'gong'); ev.on('teleport', () => live?.teleport()); if (ctx.playing) card ? card.then(go) : go();
  document.addEventListener('visibilitychange', wake); const nudge = () => { if (ac && ac.state !== 'running') wake(); }; for (const n of ['pointerup', 'keydown', 'touchend']) addEventListener(n, nudge, { passive: true });      // some browsers only allow sound inside a gesture
  return { update(dt) { const was = still < 1; still = ctx.playing ? 0 : still + dt; if (was !== still < 1) wake(); if (live && ac.state === 'running') live.update(dt); } };
}
