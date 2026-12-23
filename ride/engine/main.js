// Boots the ride: loads the city, starts the modules, runs the loop. How to write a module: CONTRACT.md
import * as THREE from 'three';
import { loadWorld, fetchOnce } from './world.js';
import { shaderGate } from './shaders.js';
import { createInput, createRider, createCamera } from './bike.js';
import { chooseLevel, guard, lastSpot } from './level.js';

// [name, essential]. Essential modules finish before the ride starts; the rest arrive while you look around.
const MODULES = [['sky', 1], ['ground', 1], ['buildings', 1], ['rider', 1], ['ui', 1], ['landmarks', 0], ['markings', 0], ['trees', 0], ['streetlife', 0], ['shops', 0], ['tram', 0], ['traffic', 0], ['people', 0], ['audio', 0], ['music', 0]];

function emitter() { const m = {}; return { on: (n, f) => { (m[n] ||= []).push(f); return () => m[n] = m[n].filter(g => g !== f); }, emit: (n, v) => { for (const f of m[n] || []) try { f(v); } catch (e) { console.error('[' + n + ']', e); } } }; }
// Solid things that are not walls. static: add(x,z,shape). moving: addMoving(obj) with live x,z. shape.hit(x,z,r) -> null | {nx,nz,depth}
function solids() {
  const C = 6, grid = new Map(), moving = new Set(), key = (a, b) => a * 100003 + b;
  const circle = (o, x, z, r) => { const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), m = r + o.r; return d < m ? { nx: dx / (d || 1), nz: dz / (d || 1), depth: m - d } : null; };
  const boxHit = (o, x, z, r) => { const s = Math.sin(o.h), c = Math.cos(o.h), dx = x - o.x, dz = z - o.z, lx = dx * c - dz * s, lz = dx * s + dz * c, px = o.w / 2 + r - Math.abs(lx), pz = o.l / 2 + r - Math.abs(lz); if (px <= 0 || pz <= 0) return null; const [nx, nz, depth] = px < pz ? [Math.sign(lx) || 1, 0, px] : [0, Math.sign(lz) || 1, pz]; return { nx: nx * c + nz * s, nz: -nx * s + nz * c, depth }; };
  const arm = o => { o.hit ||= (x, z, r) => o.r ? circle(o, x, z, r) : boxHit(o, x, z, r); o.reach = o.r || Math.hypot(o.w, o.l) / 2; return o; };
  return { moving,
    add(o) { arm(o); o._k = []; const R = o.reach + 1; for (let i = Math.floor((o.x - R) / C); i <= Math.floor((o.x + R) / C); i++) for (let j = Math.floor((o.z - R) / C); j <= Math.floor((o.z + R) / C); j++) { const k = key(i, j); let l = grid.get(k); if (!l) grid.set(k, l = new Set()); l.add(o); o._k.push(k); } return () => { for (const k of o._k) grid.get(k)?.delete(o); }; },
    addMoving(o) { arm(o); moving.add(o); return () => moving.delete(o); },
    near(x, z) { const out = [...(grid.get(key(Math.floor(x / C), Math.floor(z / C))) || [])]; for (const o of moving) if (Math.abs(o.x - x) < o.reach + 1.5 && Math.abs(o.z - z) < o.reach + 1.5) out.push(o); return out; } };
}
// Builds things tile by tile around the rider, nearest first, a few milliseconds per frame.
function streamer(ctx) {
  const jobs = [];
  return {
    // o: {name, radius, build(tile) -> Object3D|null (may be async), drop?(tile, obj), wait?(tile) -> true while its data is still on the way}
    add(o) { o.live = new Map(); o.group = new THREE.Group(); o.group.name = 'stream:' + (o.name || '?'); ctx.scene.add(o.group); jobs.push(o); return o; },
    near(x, z, d) { return jobs.every(o => ctx.world.tiles.every(t => o.live.has(t) || Math.hypot(t.cx - x, t.cz - z) >= Math.min(d, o.radius * ctx.quality.reach))); },    // is everything within d built?
    step(ms) {
      const { x, z } = ctx.rider, end = performance.now() + ms; let left = 0; const want = [];
      for (const o of jobs) {
        const lim = o.radius * ctx.quality.reach;
        for (const [t, g] of o.live) if (Math.hypot(t.cx - x, t.cz - z) > lim + t.size * 1.3) { o.live.delete(t); if (g?.isObject3D) { o.group.remove(g); o.drop ? o.drop(t, g) : g.traverse(m => { m.isInstancedMesh ? m.dispose() : m.geometry && !m.geometry.userData.shared && m.geometry.dispose(); }); } else o.drop?.(t, null); }
        for (const t of ctx.world.tiles) if (!o.live.has(t) && !o.wait?.(t)) { const d = Math.hypot(t.cx - x, t.cz - z); if (d < lim) want.push([d / o.radius, o, t]); }
      }
      want.sort((a, b) => a[0] - b[0]); left = want.length;
      for (const [, o, t] of want) {
        if (performance.now() > end) break; o.live.set(t, null); left--;
        const put = g => { if (!g || !o.live.has(t)) return; o.live.set(t, g); o.group.add(g); g.updateMatrixWorld(true); g.traverse(m => { m.matrixAutoUpdate = false; }); };
        try { const g = o.build(t); g?.then ? g.then(put, e => console.error('[stream ' + o.name + ']', e)) : put(g); } catch (e) { console.error('[stream ' + o.name + ']', e); }
      }
      return left;
    } };
}

export async function boot({ city, base }) {
  const t0 = performance.now(), q = new URLSearchParams(location.search), canvas = document.getElementById('view'), ui = document.getElementById('ui');
  const events = emitter(), status = { ready: false, modules: {}, errors: [], t: {} };
  addEventListener('error', e => status.errors.push(String(e.message))); addEventListener('unhandledrejection', e => status.errors.push(String(e.reason?.stack || e.reason)));
  const cerr = console.error; console.error = (...a) => { status.errors.push(a.map(v => v?.stack || String(v)).join(' ')); cerr.apply(console, a); };
  const mobile = matchMedia('(pointer: coarse)').matches;
  let renderer, quality; try { // an opaque surface: soft edges (railings, leaves) must not let the page behind show through
    const context = canvas.getContext('webgl2', { alpha: false, antialias: true, depth: true, stencil: false, powerPreference: 'high-performance' }); if (!context) throw new Error('no WebGL 2'); quality = chooseLevel(context, q, mobile);
    renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true }); } catch (e) { const p = document.createElement('p'); p.style.cssText = 'margin:20vh auto;max-width:24rem;text-align:center'; p.textContent = 'This ride needs WebGL 2, which this browser has turned off.'; ui.replaceChildren(p); throw e; }
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1; renderer.shadowMap.enabled = quality.shadows; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.setPixelRatio(quality.pixel);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, .12, 6000);
  const ctx = window.RIDE = { THREE, scene, camera, renderer, canvas, ui, events, quality, status, city, base, engine: new URL('.', import.meta.url), query: q, solids: solids(), fetchOnce, time: 0, dt: 0, mobile, playing: false, lang: (q.get('lang') || navigator.language || 'en').startsWith('fr') ? 'fr' : 'en', modules: {} };
  let W = 0, H0 = 0; const size = () => { if (innerWidth === W && innerHeight === H0) return; W = innerWidth; H0 = innerHeight; renderer.setSize(W, H0, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); events.emit('resize'); }; addEventListener('resize', size); size(); addEventListener('orientationchange', () => { for (const t of [150, 500]) setTimeout(size, t); });        // iPhones report the new size late
  ctx.play = () => { if (!ctx.playing) { ctx.playing = true; events.emit('play'); } };
  const only = q.get('only')?.split(','), skip = q.get('skip')?.split(',') || [];
  const list = MODULES.filter(([n]) => (!only || only.includes(n)) && !skip.includes(n));
  const code = {}, get = l => { for (const [n] of l) (code[n] = import(`./modules/${n}.js`)).catch(() => {}); }; get(list.filter(m => m[1]));      // what the start needs goes first over the line
  const set = import(new URL('landmarks/index.js', base)).catch(() => ({ files: [], replaces: [] }));
  if (code.ui) try { const m = await code.ui; m.loading?.(ctx); } catch (e) { console.error('[ui]', e); }
  // Early modules (export const early = true) begin while the city downloads and wait for ctx.loaded before they touch world, rider, cam or stream.
  // ctx.warm(...meshes): the graphics card starts on their shaders as soon as there is light, long before they are drawn.
  let lit = false, cold = []; const warm = () => { if (!lit || !cold.length) return; const g = new THREE.Group(); g.add(...cold); cold = []; renderer.compile(g, camera, scene); }; ctx.warm = (...m) => { cold.push(...m); warm(); }; events.on('sky:lit', () => { lit = true; warm(); });
  const shaders = shaderGate(ctx); let loaded; ctx.loaded = new Promise(r => { loaded = r; });
  const start = async ([n]) => { const s = performance.now(); try { const m = await code[n]; if (!m.early) await ctx.loaded; ctx.modules[n] = (await m.create(ctx)) || {}; status.modules[n] = Math.round(performance.now() - s); } catch (e) { status.modules[n] = 'failed'; console.error('[' + n + ']', e); } };
  const must = list.filter(m => m[1]); let k = 0; const essentials = Promise.all(must.map(m => start(m).then(() => events.emit('progress', .6 + .3 * ++k / must.length))));
  ctx.world = await loadWorld(base, p => events.emit('progress', p * .6)); status.t.world = performance.now() - t0;
  get(list.filter(m => !m[1])); const rest = (n = 0) => ctx.world.rest().catch(e => { if (n > 4) console.error('[world]', e); else setTimeout(rest, 1000 << n, n + 1); }); rest();      // the line is free now
  ctx.landmarkSet = await set; for (const [id, x, z] of ctx.landmarkSet.replaces) { const b = ctx.world.inside(x, z); if (b) for (const o of ctx.world.buildings) { if (o === b || Math.hypot(o.cx - b.cx, o.cz - b.cz) < .5) o.landmark = id; }      // the map can hold the same building twice
    else console.warn('nothing to replace at', id, x, z); }
  for (const b of ctx.world.buildings) if (b.landmark && ctx.landmarkSet.open?.includes(b.landmark)) ctx.world.open(b);
  ctx.input = createInput(canvas); ctx.rider = createRider(ctx); ctx.cam = createCamera(ctx); ctx.stream = streamer(ctx);
  if (q.has('x')) ctx.rider.reset(+q.get('x'), +q.get('z'), +(q.get('h') || 0)); else { const s = lastSpot(q, mobile); if (s) ctx.rider.reset(s.x, s.z, s.h); }
  loaded(); await essentials; status.t.modules = performance.now() - t0;

  const care = guard(ctx), params = { slow: Math.min(4, Math.max(.01, +q.get('slow') || 1)) }; let last = performance.now(), acc = 0; const H = 1 / 120; const cost = status.cost = {};
  const frame = now => {
    care(now - last);
    const dt = Math.min(.1, (now - last) / 1000) * params.slow; last = now; if (!ctx.manual) advance(dt); status.ready ? render() : open();
    requestAnimationFrame(frame);
  };
  const advance = ctx.advance = dt => {
    ctx.dt = dt; ctx.time += dt; const inp = ctx.input.read(); if (!ctx.playing) { inp.steer = inp.pedal = inp.brake = 0; }
    acc += dt; while (acc >= H) { ctx.rider.step(H, inp); acc -= H; } ctx.cam.update(dt);
    for (const n in ctx.modules) { const m = ctx.modules[n]; if (!m.update) continue; const s = performance.now(); try { m.update(dt); } catch (e) { if (!m._e) { m._e = 1; console.error('[' + n + ' update]', e); } } cost[n] = (cost[n] || 0) * .95 + (performance.now() - s) * .05; }
  };
  const paper = ui.querySelector('.cover .paper'), covered = () => !ctx.playing && !ctx.manual && paper?.isConnected && ['', '1'].includes(paper.style.opacity);      // the title hides the city until its paper fades
  const render = ctx.render = () => {
    const hidden = covered(); status.left = ctx.stream.step(hidden ? 16 : 4); const { freed } = shaders(hidden && 'hidden'); if (!hidden) { renderer.render(scene, camera); return; }
    if (freed) peek(); };      // behind the title only what is new is drawn, once, so that the graphics card has it
  const peek = () => { renderer.setScissorTest(true); renderer.setScissor(0, 0, 64, 64); renderer.render(scene, camera); renderer.setScissorTest(false); };
  // Behind the title nothing is drawn yet: the time goes into building the streets, while the graphics card prepares the shaders (shaders.js). One picture, then the ride is open.
  let opened; const nearby = new Promise(r => { opened = r; });
  const open = () => {
    status.left = ctx.stream.step(30); events.emit('progress', .9 + .1 / (1 + status.left * .1)); const { waiting } = shaders('first');
    if (!waiting && ctx.stream.near(ctx.rider.x, ctx.rider.z, 260) || performance.now() - t0 > 20000) { for (const l of [ctx.sun?.light, ctx.sun?.fill]) if (l) l.shadow.needsUpdate = true; covered() ? peek() : renderer.render(scene, camera); opened(); } };      // sky.js rests the soft shadow while the camera is high, but it must exist
  requestAnimationFrame(frame); await nearby;
  status.ready = true; status.t.ready = performance.now() - t0; events.emit('ready'); if (q.has('play')) ctx.play();
  for (const m of list.filter(m => !m[1])) { await start(m); await ctx.calm(); }      // a picture in between, or they all run in one go
  status.done = true; status.t.done = performance.now() - t0; events.emit('done');
  return ctx;
}
