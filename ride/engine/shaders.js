// No standstill while things arrive. Drawing something new for the first time makes the browser wait: 0.05 to 0.3 s for each new kind of surface (a "look")
// whose shader is not finished, up to 0.2 s for its pictures. So before every picture: whatever is new is prepared first and held back until then,
// on layer 0 of nothing (nobody else here uses layers; `visible` belongs to the modules). Behind the title everything is prepared at once; during the ride
// one heavy step per picture, and none after a slow one. Firefox cannot tell when a shader is finished: there one look at a time gets a few pictures' time.
import * as THREE from 'three';
import { giveTurns } from './lib.js';

export function shaderGate(ctx) {
  const { renderer, scene, camera } = ctx, tells = renderer.extensions.has('KHR_parallel_shader_compile'), props = renderer.properties, gl = renderer.getContext();
  const seen = new WeakSet(), looks = new Map(), queue = new Set(), ids = new WeakMap(), twins = new Map(), frustum = new THREE.Frustum(), m4 = new THREE.Matrix4(); let count = 0, later = [], fresh = [], empty = [], fast = true, pace = 0, idle = 0, last = 0, freed = 0;
  const id = o => { let i = ids.get(o); if (!i) ids.set(o, i = ++count); return i; }, drawn = o => o.isMesh || o.isPoints || o.isLine || o.isSprite;
  const look = o => [].concat(o.material).map(id) + '|' + (o.isInstancedMesh ? o.instanceColor ? 2 : 1 : o.isSkinnedMesh ? 3 : o.isBatchedMesh ? 4 : 0) + '|' + (o.geometry?.attributes.color?.itemSize || 0) + (o.castShadow ? 'c' : '') + (o.customDepthMaterial ? id(o.customDepthMaterial) : '');
  // three draws shadows with materials of its own; one with the same settings leads to the same program
  const SIDE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
  const twin = m => { const cut = m.alphaToCoverage ? .5 : m.alphaTest, side = m.shadowSide ?? SIDE[m.side], k = [side, cut > 0, m.map && id(m.map), m.alphaMap && id(m.alphaMap)].join(); let d = twins.get(k); if (!d) twins.set(k, d = Object.assign(new THREE.MeshDepthMaterial(), { side, alphaTest: cut, map: m.map || null, alphaMap: m.alphaMap || null })); return d; };
  const compile = (o, material, target) => {        // starts the shaders of one object, returns them. Shadows (target) are drawn without fog: with it, this would prepare a shader nobody uses
    const own = o.material, before = new Set(renderer.info.programs), one = new THREE.Group(), kids = o.children, old = renderer.getRenderTarget(); one.children = [o]; o.children = [];
    if (target) renderer.setRenderTarget(target); o.material = material; const fog = scene.fog; if (target) scene.fog = null; renderer.compile(one, camera, scene); scene.fog = fog; o.material = own; o.children = kids; if (target) renderer.setRenderTarget(old);
    const used = new Set(renderer.info.programs.filter(p => !before.has(p))); for (const m of [].concat(material)) { const p = props.get(m).currentProgram; if (p) used.add(p); } return used; };
  // ---- pictures: small ones together, big ones alone, big stacks layer by layer, the smaller sizes once at the end: made of a half-filled stack they cost Firefox 0.08 s (never switch generateMipmaps in between: three then starts a second, empty texture)
  const missing = t => t?.isTexture && t.version > 0 && t.image && !t.isRenderTargetTexture && !t.isDepthTexture && props.get(t).__version !== t.version, weight = t => { const i = t.image; return (i.width || 0) * (i.height || 0) * (i.depth || 1) * 4 || 0; };
  // Safari fetches a big canvas from its graphics process in one go, 0.03 to 0.07 s. In strips it takes that long too, but over several pictures
  const safari = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Edg/.test(navigator.userAgent), strips = (t, w) => safari && w > 5e6 && t.image instanceof HTMLCanvasElement && !props.get(t).__webglTexture && t.generateMipmaps && !t.premultiplyAlpha && t.format === THREE.RGBAFormat && t.type === THREE.UnsignedByteType && Math.max(t.image.width, t.image.height) <= renderer.capabilities.maxTextureSize;
  function* paint(t) {
    const { width: W, height: H } = t.image, g = t.image.getContext('2d'), N = 256, none = () => {}; gl.texSubImage2D = gl.generateMipmap = none; try { renderer.initTexture(t); } finally { delete gl.texSubImage2D; delete gl.generateMipmap; }
    for (let y = 0; y < H; y += N) {
      const px = g.getImageData(0, y, W, Math.min(N, H - y)), { state } = renderer; state.activeTexture(gl.TEXTURE0); state.bindTexture(gl.TEXTURE_2D, props.get(t).__webglTexture); state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, t.flipY); state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); state.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, t.flipY ? H - y - px.height : y, gl.RGBA, gl.UNSIGNED_BYTE, px); if (y + N >= H) gl.generateMipmap(gl.TEXTURE_2D); state.unbindTexture(); yield 1;
    }
  }
  function* send(t) {
    if (!missing(t)) return; const w = weight(t), stack = t.isDataArrayTexture && w > 5e6 && !t.onUpdate && !t.layerUpdates.size && t.generateMipmaps && t.image.data;
    if (stack) for (let l = 0, n = t.image.depth; l < n; l++) { if (l < n - 1) gl.generateMipmap = () => {}; t.addLayerUpdate(l); t.needsUpdate = true; try { renderer.initTexture(t); } finally { delete gl.generateMipmap; } yield 1; } else if (strips(t, w)) yield* paint(t); else { renderer.initTexture(t); yield w > 1.5e6 ? 1 : 0; }
  }
  const pictures = o => { const s = new Set(); for (const m of [].concat(o.material)) { for (const k in m) if (missing(m[k])) s.add(m[k]); const u = props.get(m).uniforms; for (const k in u) for (const t of [].concat(u[k]?.value)) if (missing(t)) s.add(t); } return s; };
  // ---- the steps of one look. yields 0: a light step, 1: a heavy one, 2: nothing to do yet
  function* prepare(l) {
    const o = l.object, own = o.material, map = o.castShadow && renderer.shadowMap.enabled && ctx.sun?.light.shadow.map, all = new Set();
    const finish = function* (used) { const n = l.turn; if (tells) { for (const p of used) all.add(p); yield 0; } else { yield 1; while (l.turn < n + 2 && !fast) yield 2; for (const p of used) { const t = performance.now(); p.getUniforms(); p.getAttributes(); yield performance.now() - t > 4 ? 1 : 0; } } };
    yield* finish(compile(o, own)); if (map) yield* finish(compile(o, o.customDepthMaterial || (Array.isArray(own) ? own.map(twin) : twin(own)), map));
    if (tells) { const t = performance.now(); for (const p of all) while (!p.isReady() && performance.now() - t < 6000) yield 2; for (const p of all) { p.getUniforms(); p.getAttributes(); } yield 0; }        // asked now it is a short question; asked after the first draw it would wait for that draw
    for (const t of pictures(o)) yield* send(t);
  }
  const free = l => { for (const [o, mask] of l.held) o.layers.mask = mask; freed += l.held.length; l.held = null; l.done?.(); };
  const add = l => { l.steps = l.work(l); l.held = []; l.turn = 0; queue.add(l); return l; };
  const take = o => { const k = look(o); let l = looks.get(k); if (!l) looks.set(k, l = add({ object: o, work: prepare })); if (l.held) { l.held.push([o, o.layers.mask]); o.layers.mask = 0; } else freed++; };
  // Bring a picture that replaces another one, or that arrives late, to the graphics card without a stop.
  ctx.upload = t => new Promise(done => add({ work: () => send(t), done: () => done(t) }));
  // Things that only show later in the ride (spokes at speed, a shop's shadow): get their shaders ready and draw them once, in one pixel, while the title is up. Each needs an object of its own, not one in the scene.
  ctx.prepare = (...list) => { for (const o of list) { const k = look(o); if (!looks.has(k)) looks.set(k, add({ object: o, work: prepare, extra: true, done: () => once(o) })); } };
  const once = o => {
    const seenBy = camera.layers.mask, auto = renderer.shadowMap.autoUpdate, lamps = []; scene.traverse(l => { if (l.isLight) { lamps.push([l, l.layers.mask]); l.layers.enable(31); } });
    camera.layers.set(31); o.layers.set(31); o.visible = true; o.frustumCulled = false; scene.add(o); renderer.shadowMap.autoUpdate = false; renderer.setScissorTest(true); renderer.setScissor(0, 0, 1, 1);
    try { renderer.render(scene, camera); } finally { renderer.setScissorTest(false); renderer.shadowMap.autoUpdate = auto; scene.remove(o); camera.layers.mask = seenBy; for (const [l, mask] of lamps) l.layers.mask = mask; } };
  // Resolves when the last pictures came quickly and nothing is waiting: the moment for the next piece of work. At once behind the title.
  const calm = []; ctx.calm = () => fast ? new Promise(r => setTimeout(r)) : new Promise(r => calm.push([r, performance.now()]));

  // Call before drawing. mode 'first': only what the first picture shows is prepared, the rest right after it. 'hidden': the title covers everything. Returns { waiting, freed }: looks on the way, objects let in just now.
  return mode => {
    const now = performance.now(), gap = now - last; last = now; pace = pace ? pace + (Math.min(gap, 100) - pace) * .05 : gap; fast = !!mode || ctx.manual; freed = 0;
    if (mode === 'first') { scene.updateMatrixWorld(); camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); }
    else if (later.length) { for (const [o, mask] of later) { o.layers.mask = mask; if (o.parent) take(o); } later = []; }
    // three asks for shaders even for a set of copies that has no copies yet, and for other ones once it has colours: leave those out until there is something to draw
    if (empty.length) empty = empty.filter(e => { if (!e[0].count) return !!e[0].parent; e[0].layers.mask = e[1]; seen.delete(e[0]); return false; });
    scene.traverseVisible(o => { if (!drawn(o) || seen.has(o)) return; if (o.isInstancedMesh && !o.count) { seen.add(o); empty.push([o, o.layers.mask]); o.layers.mask = 0; } else fresh.push(o); });
    for (const o of fresh) { seen.add(o); if (mode === 'first' && !looks.has(look(o)) && o.frustumCulled && !o.isSprite && !frustum.intersectsObject(o)) { later.push([o, o.layers.mask]); o.layers.mask = 0; } else take(o); } fresh.length = 0;
    const quick = gap < Math.max(24, pace * 1.3); idle = quick ? 0 : idle + 1;
    if (fast || quick || idle > 6) {
      idle = 0; const end = now + (mode === 'hidden' ? 10 : fast ? 16 : 5), most = ctx.manual || mode === 'first' ? 1e9 : fast ? 2 : 1; let heavy = 0;      // by number as well: Firefox only queues them, so its clock does not show what they cost
      for (const l of queue) {
        if (l.extra && mode === 'first') continue;
        l.turn++; let s; do { s = l.steps.next(); if (s.value === 1) heavy++; } while (!s.done && s.value !== 2 && heavy < most && (performance.now() < end || ctx.manual));
        if (s.done) { queue.delete(l); free(l); } if (heavy >= most || performance.now() > end && !ctx.manual || freed && !fast) break; if (!tells && !fast) break;
      } }
    giveTurns(mode === 'hidden' ? 12 : fast ? 20 : quick ? 6 : 2);
    if (calm.length && (fast || quick && !queue.size || now - calm[0][1] > 1500)) calm.shift()[0]();
    let waiting = 0; for (const l of queue) if (!l.extra) waiting++; return { waiting, freed };
  };
}
