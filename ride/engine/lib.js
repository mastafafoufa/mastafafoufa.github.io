// Shared helpers for modules.
import * as THREE from 'three';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';
export { mergeGeometries };
// Seeded random numbers: the same place always looks the same.
export function rng(seed) { let a = (seed * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
// Give a geometry one flat vertex colour, so many coloured pieces merge into one mesh with one material ({vertexColors:true}).
export function tint(geo, color) { const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; }
// piece(geometry, colour, x,y,z, rx,ry,rz, sx,sy,sz): coloured, moved, non-indexed - ready to merge.
export function piece(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) { const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.scale(sx, sy, sz); g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z); return tint(g, color); }
export const merge = list => mergeGeometries(list.map(g => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (!list.every(o => o.attributes[k])) q.deleteAttribute(k); return q; }));
// Long work goes in pieces of a few milliseconds with `await myTurn()` between them. Everybody who builds something waits in this one line, and after every picture
// it is given a little time (giveTurns, shaders.js): with a timer each they would add up, and Safari and Firefox would run them all before the next picture.
const line = [], bell = new MessageChannel(); let share = 0, until = 0;
export const myTurn = () => new Promise(r => line.push(r));
export const giveTurns = ms => { if (!share) bell.port2.postMessage(0); share = ms; until = 0; };
bell.port1.onmessage = () => { const t = performance.now(); until ||= t + share; if (!line.length || t > until) { share = 0; return; } line.shift()(); bell.port2.postMessage(0); };
// What the camera sees, as a wedge on the ground with room for a turn of 10 degrees and a step of 6 m. fn(wedge, moved) runs before every picture; moved = the wedge has changed.
export function onView(ctx, fn) {
  if (ctx.view) return ctx.view.jobs.push(fn); const v = ctx.view = { jobs: [fn], x: 0, z: 0, fx: 0, fz: 1, sin: 1, cos: 0, all: true, cam: null };
  v.sees = (x, z, pad) => { if (v.all) return true; const dx = x - v.x, dz = z - v.z; return (dx * v.fx + dz * v.fz) * v.sin - Math.abs(dx * v.fz - dz * v.fx) * v.cos > -pad; };
  ctx.scene.onBeforeRender = (r, s, cam) => {
    const e = cam.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1e-6, fx = -e[8] / l, fz = -e[10] / l, down = Math.abs(e[9]), x = e[12], z = e[14];
    const moved = cam !== v.cam || cam.fov !== v.fov && Math.abs(cam.fov - v.fov) > 2 || cam.aspect !== v.aspect || Math.abs(down - v.down) > .05 || fx * v.fx + fz * v.fz < .985 || Math.abs(x - v.x) + Math.abs(z - v.z) > 6;
    if (moved) { const t = Math.tan((cam.fov || 60) * Math.PI / 360), H = Math.atan(t * (cam.aspect || 1) / Math.max(.05, Math.sqrt(1 - down * down) - down * t)) + .26; Object.assign(v, { cam, fov: cam.fov, aspect: cam.aspect, down, x, z, fx, fz, all: down > .5 || H > 1.5, sin: Math.sin(H), cos: Math.cos(H) }); }
    for (const f of v.jobs) f(v, moved); };
}
// Draws many copies of a thing with ONE draw call per part, however many tiles they stand in.
// scatter(ctx, { name, items(tile) -> [..], place(item, out:{x,y,z,h,s,sy,color,variant}), variants: [ { lods: [ {to: metres, parts:[{geometry, material, cast, receive}]} , ...] } ], max })
//   heading h as everywhere (0 = +z). variant picks the model. color (THREE.Color) tints an instance. solid: r -> also a round obstacle.
export function scatter(ctx, o) {
  const group = new THREE.Group(); group.name = 'scatter:' + o.name; ctx.scene.add(group); const cache = new Map(), reach = () => ctx.quality.reach, far = Math.max(...o.variants.flatMap(v => v.lods.map(l => l.to)));
  const out = {}, m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const bake = t => { let c = cache.get(t); if (c) return c; const it = o.items(t) || [], m = new Float32Array(it.length * 16), col = new Float32Array(it.length * 3).fill(1), v = new Uint8Array(it.length); let n = 0;
    for (const i of it) { Object.assign(out, { x: i[0], y: undefined, z: i[1], h: 0, s: 1, sy: undefined, color: null, variant: 0, skip: false }); o.place?.(i, out, t); if (out.skip) continue; p.set(out.x, out.y ?? ctx.world.heightAt(out.x, out.z), out.z); qt.setFromAxisAngle(up, out.h); sc.set(out.s, out.sy ?? out.s, out.s); m4.compose(p, qt, sc).toArray(m, n * 16); if (out.color) out.color.toArray(col, n * 3); v[n] = out.variant; if (o.solid) ctx.solids.add({ x: out.x, z: out.z, r: typeof o.solid === 'function' ? o.solid(out) : o.solid }); n++; }
    cache.set(t, c = { m, col, v, n }); return c; };
  const sets = o.variants.map(v => v.lods.map(l => ({ to: l.to, n: 0, m: new Float32Array(0), c: new Float32Array(0), vm: new Float32Array(0), vc: new Float32Array(0), pad: l.parts.some(q => q.cast) && ctx.quality.shadows ? 45 : 8 + Math.max(...l.parts.map(q => { q.geometry.boundingSphere || q.geometry.computeBoundingSphere(); const b = q.geometry.boundingSphere; return b.center.length() + b.radius; })), meshes: l.parts.map(q => { const k = new THREE.InstancedMesh(q.geometry, q.material, 0); k.frustumCulled = false; k.castShadow = !!q.cast; k.receiveShadow = q.receive !== false; k.count = 0; group.add(k); return k; }) })));
  let lx = 1e9, lz = 1e9, lr = 0, fresh = false;
  const refresh = () => {
    const { x, z } = ctx.rider, R = reach(); lx = x; lz = z; lr = R; for (const v of sets) for (const l of v) l.n = 0;
    for (const t of ctx.world.tiles) { if (Math.hypot(t.cx - x, t.cz - z) > far * R + t.size * .75) continue; const c = bake(t);
      for (let i = 0; i < c.n; i++) { const d = Math.hypot(c.m[i * 16 + 12] - x, c.m[i * 16 + 14] - z), l = sets[c.v[i]]?.find(l => d < l.to * R); if (!l) continue;
        if ((l.n + 1) * 16 > l.m.length) { const cap = Math.max(64, l.n * 2), a = new Float32Array(cap * 16), b = new Float32Array(cap * 3); a.set(l.m); b.set(l.c); l.m = a; l.c = b; }
        l.m.set(c.m.subarray(i * 16, i * 16 + 16), l.n * 16); l.c.set(c.col.subarray(i * 3, i * 3 + 3), l.n * 3); l.n++; } }
    fresh = true;
  };
  // only what the camera sees goes to the graphics card, and near it whatever may throw a shadow into the picture
  onView(ctx, (view, moved) => {
    if (!group.visible) { fresh = true; return; } if (!moved && !fresh) return; fresh = false;
    for (const v of sets) for (const l of v) { const { m, c } = l; if (l.vm.length !== m.length) { l.vm = new Float32Array(m.length); l.vc = new Float32Array(c.length); } const { vm, vc } = l; let n = 0;
      for (let i = 0; i < l.n; i++) { const a = i * 16; if (!view.sees(m[a + 12], m[a + 14], l.pad)) continue; for (let q = 0, b = n * 16; q < 16; q++) vm[b + q] = m[a + q]; for (let q = 0; q < 3; q++) vc[n * 3 + q] = c[i * 3 + q]; n++; }
      for (const k of l.meshes) { k.count = n; if (!(k.visible = n > 0)) continue; if (k.instanceMatrix.array !== vm) { k.dispose(); k.instanceMatrix = new THREE.InstancedBufferAttribute(vm, 16); k.instanceColor = new THREE.InstancedBufferAttribute(vc, 3); } k.instanceMatrix.clearUpdateRanges(); k.instanceMatrix.addUpdateRange(0, n * 16); k.instanceColor.clearUpdateRanges(); k.instanceColor.addUpdateRange(0, n * 3); k.instanceMatrix.needsUpdate = k.instanceColor.needsUpdate = true; } }
  });
  return { group, refresh, update() { const { x, z } = ctx.rider; if (Math.hypot(x - lx, z - lz) > (o.every || 12) || lr !== reach()) refresh(); } };     // call from your module's update
}
// Text on a canvas (Arabic shapes itself). Returns a texture.
export function canvasTexture(w, h, draw, o = {}) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = o.data ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 8; if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
// A big array texture goes to the graphics card one layer per frame (shaders.js): all at once stops the ride for 40 ms. Resolves when the last one is there. (Not on low: small there, and spare() waits for the upload.)
export async function feed(ctx, t) {
  if (ctx.quality.level !== 'low') await ctx.upload(t); return t;
}
export const loadTexture = (ctx, path, o = {}) => new Promise((ok, no) => new THREE.TextureLoader().load(new URL('assets/' + path, ctx.engine).href, t => { t.colorSpace = o.data ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; ok(t); }, undefined, no));
