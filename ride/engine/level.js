// How heavy the picture is: which level to start with, stepping down by itself when frames are slow, and staying inside a phone's memory.
// low: phones and weak computers. mid: ordinary laptops. high: the rest. Try it out: ?q=low|mid|high, ?adapt=1 (tests never adapt unless asked).
import * as THREE from 'three';
const LEVELS = { __proto__: null, low: { reach: .6, shadows: false, pixel: 1.5 }, mid: { reach: .8, shadows: true, pixel: 1.5 }, high: { reach: 1, shadows: true, pixel: 2 } }, DAYS = 14;
const box = (s, k, v) => { try { if (v === undefined) return JSON.parse(s().getItem('ride.' + k)); v === null ? s().removeItem('ride.' + k) : s().setItem('ride.' + k, JSON.stringify(v)); } catch { /* private window */ } return null; };
const kept = (k, v) => box(() => localStorage, k, v), session = (k, v) => box(() => sessionStorage, k, v);

// What the hardware suggests. Only clear cases: anything unknown starts high and steps down if it must.
function guess(gl, mobile) {
  if (mobile) return 'low'; const info = gl.getExtension('WEBGL_debug_renderer_info'), name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)), cores = navigator.hardwareConcurrency || 8, mem = navigator.deviceMemory || 8;
  if (/swiftshader|llvmpipe|softpipe|basic render|software/i.test(name) || mem <= 2) return 'low';
  return /mali|adreno|powervr|intel.*\b(u?hd|gma)\b/i.test(name) || mem <= 4 || cores <= 2 ? 'mid' : 'high';
}
// The address wins, then the choice made in the menu, then what this device taught us last time, then a guess.
export function chooseLevel(gl, query, mobile) {
  const asked = query.get('q'), saved = kept('prefs')?.q; let learnt = kept('learnt'); if (learnt && !(Date.now() - learnt.at < DAYS * 864e5)) learnt = null;
  let level = LEVELS[asked] ? asked : LEVELS[saved] ? saved : LEVELS[learnt?.level] ? learnt.level : guess(gl, mobile); const o = LEVELS[level], quality = { level, reach: o.reach, shadows: o.shadows, pixel: Math.min(devicePixelRatio, o.pixel) };
  if (!asked && learnt?.level === level && learnt.pixel) quality.pixel = Math.min(quality.pixel, learnt.pixel);
  if (!asked && mobile && session('riding')) { quality.pixel = Math.min(quality.pixel, 1); quality.reach *= .8; }        // the last page was killed mid-ride, most likely for its memory: come back lighter
  return quality;
}

// Steps down when frames stay slow: fewer pixels first, then a shorter view. A step that does not help is taken back and never tried again,
// so a phone that shows 30 pictures a second to save power keeps its sharp picture. At most one careful step back up: no flicker.
function governor(ctx) {
  const { quality: q, renderer, events, query } = ctx, SLOW = 21, on = query.has('adapt') ? query.get('adapt') !== '0' : !query.has('q') && !navigator.webdriver;
  const top = { pixel: q.pixel, reach: q.reach }, least = { pixel: Math.min(q.pixel, 1), reach: q.reach * .75 }, kinds = ['pixel', 'reach'], log = ctx.status.steps = [];
  let times = [], span = 0, rest = 5000, bad = 0, good = 0, start = 0, best = 0, retried = false;
  const set = (k, v, why) => { q[k] = v; if (k === 'pixel') renderer.setPixelRatio(v); rest = 1200; times = []; span = bad = good = 0; log.push([Math.round(ctx.time), k, +v.toFixed(2), why]); events.emit('quality', q); };
  const learn = level => { if (!query.has('q') && !kept('prefs')?.q) kept('learnt', { level, pixel: level === q.level ? q.pixel : 0, at: Date.now() }); };
  events.on('teleport', () => { rest = Math.max(rest, 2500); times = []; span = 0; });
  return ms => {
    if (!on || !ctx.playing || !ctx.status.done || ctx.manual) return; if (ms > 400) { times = []; span = 0; return; }        // came back from another tab
    if (rest > 0) { rest -= ms; return; } times.push(ms); span += ms; if (span < 2500) return;
    times.sort((a, b) => a - b); const n = Math.ceil(times.length * .95); let mean = 0; for (let i = 0; i < n; i++) mean += times[i] / n; times = []; span = 0; ctx.status.pace = +mean.toFixed(1);        // the slowest few are streaming, not the picture
    if (mean < SLOW) { bad = 0; if (++good === 36 && !retried && log.length) { retried = true; const k = q.reach < top.reach ? 'reach' : q.pixel < top.pixel ? 'pixel' : null; if (k) set(k, Math.min(top[k], q[k] * 1.25), 'calm'); } return; }
    good = 0; if (++bad < 2) return; const k = kinds[0]; if (!k) return; if (!start) start = mean; best = mean;
    if (q[k] > least[k] * 1.01) { set(k, Math.max(least[k], q[k] * .8), mean.toFixed(0) + ' ms'); if (k === 'pixel') learn(q.level); return; }
    kinds.shift(); if (top[k] > least[k] && best > start * .92) { set(k, top[k], 'no help'); if (k === 'pixel') learn(q.level); } start = 0;
    if (!kinds.length && q.level !== 'low' && mean > 28) learn(q.level === 'high' ? 'mid' : 'low');        // the next visit starts one level lower
  };
}

// ---- memory, on low and mid ----
const lean = ctx => ctx.quality.level === 'low';
// Forget the copy in main memory once the graphics card has it. Only for things nobody reads again; if the card forgets too, the page starts over (see survive).
export function spare(ctx, o) {
  if (!lean(ctx)) return o; const drop = function () { this.array = new this.array.constructor(0); };
  if (o.isTexture) o.onUpdate = () => { o.onUpdate = null; o.image.data = null; o.userData.once = true; }; else { o.userData.once = true; for (const a of [...Object.values(o.attributes), o.index]) (a?.data || a)?.onUpload(drop); } return o;
}
// Normals and colours in 4 bytes each instead of 12.
export function pack(ctx, g) {
  if (!lean(ctx)) return g; for (const [k, T, one] of [['normal', Int8Array, 127], ['color', Uint8Array, 255]]) { const a = g.attributes[k]; if (!a || a.itemSize !== 3 || !(a.array instanceof Float32Array)) continue; const s = a.array, n = a.count, d = new T(n * 4); let fits = true;
    for (let i = 0, j = 0; i < n * 3; i += 3, j += 4) for (let c = 0; c < 3; c++) { const v = s[i + c]; if (v > 1.001 || v < -1.001) fits = false; d[j + c] = Math.round(v * one); }
    if (fits) g.setAttribute(k, new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(d, 4), 3, 0, true)); } return g;
}
// Whatever has been out of sight for a while gives back its graphics memory; three.js sends it again when it is needed.
const MAPS = ['map', 'emissiveMap', 'bumpMap', 'normalMap', 'roughnessMap', 'alphaMap'], weigh = g => { let b = 0; for (const a of [...Object.values(g.attributes), g.index]) b += (a?.data || a)?.array?.byteLength || 0; return b; };
function keeper(ctx) {
  if (ctx.quality.level === 'high') return () => {}; const idle = new Map(); let wait = 6000;
  return ms => {
    if ((wait -= ms) > 0 || !ctx.status.done) return; wait = 2000; const seen = new Set(), away = new Set();
    const walk = (o, shown) => { shown &&= o.visible; if (o.isMesh && !o.isInstancedMesh && !o.isBatchedMesh) { const to = shown ? seen : away; to.add(o.geometry); for (const m of Array.isArray(o.material) ? o.material : [o.material]) for (const k of MAPS) if (m[k]) to.add(m[k]); } else if (o.isInstancedMesh) { seen.add(o.geometry); for (const k of MAPS) if (o.material[k]) seen.add(o.material[k]); } for (const c of o.children) walk(c, shown); };
    walk(ctx.scene, true); for (const o of [...idle.keys()]) if (seen.has(o) || !away.has(o)) idle.delete(o);
    for (const o of away) { if (seen.has(o) || o.userData.once || o.isRenderTargetTexture) continue; const n = (idle.get(o) || 0) + 1; idle.set(o, n); if (n === 4 && (o.isTexture || weigh(o) > 3e5)) o.dispose(); }
  };
}

// ---- when the phone takes the picture away ----
export const lastSpot = (query, mobile) => { const s = mobile && !query.has('x') && session('spot'), how = performance.getEntriesByType('navigation')[0]?.type; return s && Date.now() - s.at < 18e5 && (how === 'reload' || session('riding')) ? s : null; };
function survive(ctx) {
  const { canvas, rider } = ctx, spot = () => ({ x: +rider.x.toFixed(2), z: +rider.z.toFixed(2), h: +rider.h.toFixed(2), at: Date.now() }); let wait = 0;
  const back = () => {        // render targets and spared copies are gone for good, so load again on the same spot
    const q = new URLSearchParams(location.search), s = spot(); for (const k of ['x', 'z', 'h']) q.set(k, s[k]); if (ctx.timeOfDay) q.set('time', ctx.timeOfDay); if (ctx.playing) q.set('play', 1); session('riding', null); location.replace('?' + q); };
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault(); ctx.lost = true; const old = (session('lost') || []).filter(t => Date.now() - t < 18e4); session('lost', [...old, Date.now()]); if (old.length && !kept('prefs')?.q) kept('learnt', { level: 'low', pixel: 1, at: Date.now() });
    const fr = ctx.lang === 'fr', p = document.createElement('button'); p.className = 'go'; p.style.cssText = 'position:fixed;left:50%;top:64%;transform:translate(-50%,-50%);z-index:99'; p.textContent = fr ? 'Reprendre la balade' : 'Pick up the ride'; p.onclick = back; ctx.ui.append(p);
    if (old.length > 1) return; const go = () => { if (!document.hidden) back(); }; document.addEventListener('visibilitychange', go); setTimeout(go, 600); });       // twice by itself, after that only on request
  const mark = () => { if (!ctx.mobile || ctx.lost) return; session('spot', spot()); session('riding', ctx.playing && !document.hidden ? 1 : null); }; document.addEventListener('visibilitychange', mark); addEventListener('pagehide', () => session('riding', null));
  return ms => { if ((wait -= ms) < 0) { wait = 4000; mark(); } };
}
export function guard(ctx) { const jobs = [governor(ctx), keeper(ctx), survive(ctx)]; return ms => { if (!ctx.lost) for (const f of jobs) f(ms); }; }
