// Traffic: 8,000 parked cars and a few dozen moving ones. Shapes: traffic-models.js, surface: traffic-material.js, lanes: traffic-roads.js, driving: traffic-sim.js
import * as THREE from 'three';
import { scatter, hash, canvasTexture } from '../lib.js';
import { geometry, KINDS } from './traffic-models.js';
import { vehicleMaterials } from './traffic-material.js';
import { createRoads, slices } from './traffic-roads.js';
import { createDrivers, taxiRed } from './traffic-sim.js';

const COLOURS = [[.80, .80, .78], [.80, .80, .78], [.72, .73, .73], [.42, .44, .46], [.42, .44, .46], [.18, .19, .21], [.09, .1, .11], [.03, .032, .036], [.05, .08, .15], [.30, .27, .22], [.30, .035, .04], [.12, .2, .2]];
const PARKED = ['saloon', 'hatch', 'suv', 'van', 'covered', 'mopeds'];

// Returns at once: shapes and streets are prepared in slices of a few milliseconds while the ride goes on.
export async function create(ctx) {
  ctx.cars = []; const me = { update() {} }; build(ctx, me).catch(e => console.error('[traffic]', e)); return me;
}
async function build(ctx, me) {
  const { world, rider, scene, quality } = ctx, low = quality.level === 'low', mats = vehicleMaterials(ctx), cars = ctx.cars, shape = {}, slice = slices();
  for (const k of [...Object.keys(KINDS), 'covered', 'mopeds']) { shape[k] = []; for (const l of [0, 1, 2]) { shape[k].push(l === 2 && (KINDS[k]?.bike || k === 'bus' || k === 'trike' || k === 'mopeds') ? null : geometry(k, l)); if (slice.due()) await slice.rest(); } }
  const roads = await createRoads(world, rider.x, rider.z); await slice.rest();
  // what the ground modules painted, read when it is there
  let painted = null, rings = null, kerbs = null; const learn = () => { const z = ctx.modules.markings?.zebras, r = ctx.modules.ground?.roundabouts; if (z && z !== painted) { painted = z; roads.setCrossings(z).catch(e => console.error('[traffic]', e)); } if (r && r !== rings) { rings = r; roads.ring = new Set(r.flatMap(o => o.edges)); } const s = ctx.tramStops; if (s?.length && s.length !== kerbs) { const first = kerbs === null; kerbs = s.length; if (first) return roads.avoid(s.slice()).catch(e => console.error('[traffic]', e)); } };
  await roads.setCrossings(ctx.modules.markings?.zebras || world.props.crossings.map(c => ({ x: c[0], z: c[1], h: c[2] }))); painted = ctx.modules.markings?.zebras || null; await learn();

  // ---- parked ----
  const tone = new THREE.Color(), standing = new Map(), at = low ? [12, 45, 210] : [22, 75, 330];
  const lods = k => [[at[0], shape[k][0], true], [at[1], shape[k][1], true], ...(shape[k][2] ? [[at[2], shape[k][2], false]] : [])].map(([to, geometry, cast]) => ({ to, parts: [{ geometry, material: mats.parked, cast, receive: true }] }));
  const parked = scatter(ctx, { name: 'parked cars', every: 8, items: t => t.parked, variants: PARKED.map(k => ({ lods: lods(k) })), place(i, out, tile) {
    if (roads.gone.has(i)) { out.skip = true; return; } const a = hash(i[0] + 7, i[1]), b = hash(i[1], i[0] + 3), c = hash(i[0] - 5, i[1] + 9), taxi = a < .055;
    const kind = taxi ? b < .5 ? 0 : 1 : a > .975 ? 4 : a > .955 ? 5 : b < .30 ? 0 : b < .64 ? 1 : b < .87 ? 2 : 3, size = kind === 5 ? { w: 3.7, l: 1.8 } : KINDS[PARKED[kind]] || { w: 1.84, l: 4.3 };
    out.variant = kind; out.y = 0; out.h = i[2] + (b - .5) * .05 + (kind === 5 ? Math.PI / 2 : c < .12 ? Math.PI : 0); out.x = i[0]; out.z = i[1];      // five mopeds stand side by side along the kerb, noses to it
    if (taxi) { let n = 0; out.color = tone.setRGB(...taxiRed(() => hash(i[0] + n++, i[1]))); } else { const p = kind === 4 ? [.4, .4, .41] : kind === 3 && c < .75 ? COLOURS[0] : COLOURS[Math.floor(c * COLOURS.length)], j = .92 + b * .12; out.color = tone.setRGB(p[0] * j, p[1] * j, p[2] * j); }
    ctx.solids.add({ x: out.x, z: out.z, w: size.w, l: size.l, h: out.h }); let l = standing.get(tile); if (!l) standing.set(tile, l = []); l.push([out.x, out.z, out.h, size.w, size.l]);
  } });

  // ---- moving ----
  const amount = { low: 36, mid: 52, high: 70 }[quality.level] || 48, drivers = createDrivers(ctx, roads, amount), fleet = {}, up = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4(), e4 = new THREE.Euler(0, 0, 0, 'YXZ'), qt = new THREE.Quaternion(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  for (const k in KINDS) fleet[k] = [0, 1, 2].map(l => { if (!shape[k][l]) return null; const g = shape[k][l].clone(), s = new THREE.InstancedBufferAttribute(new Float32Array(amount * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iState', s); g.userData.shared = true; const m = new THREE.InstancedMesh(g, mats.moving, amount); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(amount * 3), 3).setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = l < 2; m.receiveShadow = true; m.count = 0; m.visible = false; m.name = 'traffic ' + k + l; scene.add(m); return { m, s }; });

  // ---- the soft dark patch under every vehicle, and headlight pools at night ----
  const quad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), max = 160;
  const soft = canvasTexture(64, 64, (g, w) => { const d = g.createImageData(w, w); for (let i = 0; i < w * w; i++) { const u = Math.abs((i % w + .5) / w * 2 - 1), v = Math.abs((Math.floor(i / w) + .5) / w * 2 - 1), f = t => { t = Math.min(1, Math.max(0, (1 - t) / .42)); return t * t * (3 - 2 * t); }; d.data.set([0, 0, 0, 255 * f(u) * f(v)], i * 4); } g.putImageData(d, 0, 0); });
  const shade = new THREE.InstancedMesh(quad, new THREE.MeshBasicMaterial({ map: soft, transparent: true, opacity: .82, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), max); shade.frustumCulled = false; shade.renderOrder = 3; shade.name = 'traffic shade'; scene.add(shade);
  const beam = canvasTexture(64, 128, (g, w, h) => { const d = g.createImageData(w, h); for (let i = 0; i < w * h; i++) { const x = (i % w + .5) / w * 2 - 1, y = 1 - (Math.floor(i / w) + .5) / h, s = .25 + .7 * y, a = Math.max(0, 1 - (x / s) ** 2) * Math.pow(1 - y, 1.5) * Math.min(1, y * 14); d.data.set([255, 236, 196, 255 * a], i * 4); } g.putImageData(d, 0, 0); });
  const pool = new THREE.InstancedMesh(quad, new THREE.MeshBasicMaterial({ map: beam, transparent: true, opacity: .4, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }), amount); pool.frustumCulled = false; pool.visible = false; pool.renderOrder = 4; pool.name = 'traffic beams'; scene.add(pool);
  const flat = (mesh, n, x, z, h, w, l, y) => { const a = mesh.instanceMatrix.array, i = n * 16, s = Math.sin(h), c = Math.cos(h); a.fill(0, i, i + 16); a[i] = c * w; a[i + 2] = -s * w; a[i + 5] = 1; a[i + 8] = s * l; a[i + 10] = c * l; a[i + 12] = x; a[i + 13] = y; a[i + 14] = z; a[i + 15] = 1; };

  let sx = 1e9, sz = 1e9, still = 0, tiles = 0; const cut = low ? [14, 60] : [26, 90];
  const draw = () => {
    for (const k in fleet) for (const f of fleet[k]) if (f) f.m.count = 0; const e = ctx.camera.matrixWorld.elements, cx = e[12], cz = e[14], fl = Math.hypot(e[8], e[10]) || 1, fx = -e[8] / fl, fz = -e[10] / fl;
    if (Math.hypot(rider.x - sx, rider.z - sz) > 5 || tiles !== standing.size) { sx = rider.x; sz = rider.z; still = 0; tiles = standing.size; for (const [t, l] of standing) if (Math.abs(t.cx - sx) < 135 && Math.abs(t.cz - sz) < 135) for (const p of l) if (still < max - amount && Math.hypot(p[0] - sx, p[1] - sz) < 48) flat(shade, still++, p[0], p[1], p[2], p[3] * 1.36, p[4] * 1.2, .016); }
    let n = still, b = 0; const night = +ctx.night > .15;
    for (const c of cars) {
      const dx = c.x - cx, dz = c.z - cz, d = Math.hypot(dx, dz), front = dx * fx + dz * fz; if (front < -14 && !low || front < -9) continue; const set = fleet[c.kind], f = d < cut[0] ? set[0] : d < cut[1] || !set[2] ? set[1] : set[2], i = f.m.count++;
      c.lean = (c.lean || 0) + ((c.bike ? Math.max(-.4, Math.min(.4, c.turn * -9 * Math.min(1, c.v / 4))) : 0) - (c.lean || 0)) * .12; c.dip = (c.dip || 0) + (Math.max(-3, Math.min(2, c.a)) * -.006 * (c.v > .3 ? 1 : 0) - (c.dip || 0)) * .1; e4.set(c.dip, c.h, c.lean); m4.compose(pos.set(c.x, 0, c.z), qt.setFromEuler(e4), one).toArray(f.m.instanceMatrix.array, i * 16); f.m.instanceColor.array.set(c.color, i * 3); const s = f.s.array; s[i * 4] = c.spin; s[i * 4 + 1] = c.steer; s[i * 4 + 2] = c.brake; s[i * 4 + 3] = c.blink;
      if (d < 70 && n < max) flat(shade, n++, c.x, c.z, c.h, c.w * (c.bike ? 1.5 : 1.36), c.l * 1.18, .018); if (night && d < 160) { const l = c.bike ? 7 : 11; flat(pool, b++, c.x + Math.sin(c.h) * (c.l / 2 + l / 2 - .3), c.z + Math.cos(c.h) * (c.l / 2 + l / 2 - .3), c.h, c.bike ? 2.6 : 4.6, l, .03); }
    }
    for (const k in fleet) for (const f of fleet[k]) if (f && (f.m.visible = f.m.count > 0)) for (const [a, w] of [[f.m.instanceMatrix, 16], [f.m.instanceColor, 3], [f.s, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, f.m.count * w); a.needsUpdate = true; }
    shade.count = n; shade.instanceMatrix.needsUpdate = true; pool.count = b; if (pool.visible = b > 0) pool.instanceMatrix.needsUpdate = true;
  };
  await slice.rest();
  Object.assign(me, { ready: true, roads, drivers, shape, parked, update(dt) { learn(); if (dt > 0) drivers.step(Math.min(dt, .1)); cars.length = 0; for (const c of drivers.cars) cars.push(c); mats.update(); parked.update(); draw(); } });
}
