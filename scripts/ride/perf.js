// Runs in the page for perf.py. Takes over the loop: the normal frames draw nothing while we measure.
(() => {
  const R = RIDE, r = R.renderer, gl = r.getContext(), real = r.render.bind(r), W = R.world, ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), px = new Uint8Array(4);
  const med = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; }, pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; }, r2 = v => Math.round(v * 100) / 100, wait = ms => new Promise(f => setTimeout(f, ms));
  let hold = false; r.render = (s, c) => { if (!hold || s !== R.scene) real(s, c); };
  const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  // GPU ms of one frame: many frames back to back, closed by a readPixels which waits for all of them
  const b2b = (n = 24) => { sync(); const t = performance.now(); for (let i = 0; i < n; i++) real(R.scene, R.camera); sync(); return (performance.now() - t) / n; };
  const gpu = () => { b2b(6); return Math.min(b2b(), b2b(), b2b()); };
  const timer = async () => { if (!ext) return null; const v = []; for (let i = 0; i < 12; i++) { const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); real(R.scene, R.camera); gl.endQuery(ext.TIME_ELAPSED_EXT); gl.flush(); for (let k = 0; k < 200 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); k++) await wait(2); if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) v.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); } return v.length ? med(v) : null; };
  const place = v => { if (!v) { const s = W.meta.spawn; R.rider.reset(...s); return; } if (v.includes(',')) { const p = v.split(',').map(Number); R.rider.reset(...p); return; } const l = W.landmarks.find(l => l.id === v); let b = null; for (const e of W.streets.edges) { if (e[2] > 5) continue; const p = e[8]; for (let i = 0; i < p.length; i += 2) { const d = Math.hypot(p[i] - l.x, p[i + 1] - l.z); if (d > l.r * .7 && (!b || d < b[0])) b = [d, p[i], p[i + 1]]; } } R.rider.reset(b[1], b[2], Math.atan2(l.x - b[1], l.z - b[2])); };
  async function view(v, parts) {
    hold = false; R.manual = false; place(v); const t0 = R.time; while (!(R.time - t0 > 1.2 && R.stream.near(R.rider.x, R.rider.z, 1200)) && R.time - t0 < 9) await wait(50);
    R.manual = true; hold = true; await wait(60); const g = gpu(), t = await timer(), js = [], up = []; for (let i = 0; i < 40; i++) { const s = performance.now(); real(R.scene, R.camera); js.push(performance.now() - s); if (i % 8 === 7) sync(); }
    for (let i = 0; i < 60; i++) { const s = performance.now(); R.advance(1 / 60); up.push(performance.now() - s); }
    const o = { gpu_b2b: r2(g), gpu_timer: t && r2(t), render_js: r2(med(js)), update_js: r2(med(up)), calls: 0, tris: 0 }; real(R.scene, R.camera); o.calls = r.info.render.calls; o.tris = r.info.render.triangles;
    if (parts) { const p = o.parts = {}, base = gpu(), test = (n, off, on) => { off(); real(R.scene, R.camera); const c = gpu(); p[n] = r2(base - c); on(); };
      const S = R.sun, sun = S.light, fill = S.fill; for (const [n, l] of [['sun shadow draw', sun], ['fill shadow draw', fill]]) test(n, () => { l.shadow.autoUpdate = false; }, () => { l.shadow.autoUpdate = true; });
      const tops = {}; for (const o of R.scene.children) { if (o.isLight || !o.visible) continue; (tops[o.name || o.type] ||= []).push(o); } for (const n in tops) { let any = false; for (const o of tops[n]) o.traverse(m => { any ||= m.isMesh; }); if (any) test(n, () => tops[n].forEach(o => o.visible = false), () => tops[n].forEach(o => o.visible = true)); }
      p.base = r2(base); const k = r.getPixelRatio(); r.setPixelRatio(k / 4); p['16th of the pixels'] = r2(gpu()); r.setPixelRatio(k); }
    hold = false; R.manual = false; return o;
  }
  // a fixed tour of the wide streets between the landmarks, the same every time
  function route(len, from) {
    const S = W.streets, N = S.nodes, adj = N.map(() => []); S.edges.forEach((e, i) => { if (e[2] > 4) return; adj[e[0]].push([e[1], i, 0]); adj[e[1]].push([e[0], i, 1]); });
    const ln = p => { let l = 0; for (let i = 0; i + 3 < p.length; i += 2) l += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); return l; }, L = S.edges.map(e => ln(e[8])), nearest = (x, z) => { let b = 1e9, k = 0; N.forEach((n, i) => { const d = Math.hypot(n[0] - x, n[1] - z); if (adj[i].length && d < b) { b = d; k = i; } }); return k; };
    const way = (a, b) => { const D = new Map([[a, 0]]), P = new Map(), q = [[0, a]]; while (q.length) { q.sort((x, y) => y[0] - x[0]); const [d, n] = q.pop(); if (n === b) break; if (d > D.get(n)) continue; for (const [m, e, rev] of adj[n]) { const k = d + L[e]; if (k < (D.get(m) ?? 1e9)) { D.set(m, k); P.set(m, [n, e, rev]); q.push([k, m]); } } } const out = []; for (let n = b; n !== a;) { const p = P.get(n); if (!p) return []; const c = S.edges[p[1]][8], l = []; for (let i = 0; i < c.length; i += 2) l.push([c[i], c[i + 1]]); if (p[2]) l.reverse(); out.unshift(...l); n = p[0]; } return out; };
    const s = W.meta.spawn, tour = ['unitednations', 'mohammedv', 'marche', 'casaport', 'medina', 'hassan2', 'twincenter'], stops = [...(from ? [] : [[s[0], s[1]]]), ...tour.slice(Math.max(0, tour.indexOf(from))).map(i => W.landmarks.find(l => l.id === i)).filter(Boolean).map(l => [l.x, l.z])].map(p => nearest(...p)); let pts = []; for (let i = 0; i + 1 < stops.length; i++) pts.push(...way(stops[i], stops[i + 1]));
    pts = pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > .3); const out = []; let i = 0, f = 0, x = pts[0][0], z = pts[0][1], h = null; const v = 7.5 / 60;      // follow a point 6 m ahead: soft corners
    for (let n = 0; n < len; n++) { while (i + 1 < pts.length && Math.hypot(pts[i][0] - x, pts[i][1] - z) < 6) i++; const a = Math.atan2(pts[i][0] - x, pts[i][1] - z); h ??= a; h += Math.max(-.035, Math.min(.035, Math.atan2(Math.sin(a - h), Math.cos(a - h)))); x += Math.sin(h) * v; z += Math.cos(h) * v; out.push([x, z, h]); if (i + 1 >= pts.length) break; }
    return out;
  }
  // The same ride on the browser's own clock, nothing stepped by hand: what a rider would notice. gap = time between two pictures.
  async function live(seconds, from) {
    const path = route(Math.round(seconds * 60), from), Q = R.rider, step0 = Q.step; hold = false; R.manual = false; Q.reset(...path[0]); await wait(4000); const t0 = performance.now(), gaps = [], cost = [], worst = []; let last = t0, inside = 0; const adv = R.advance;
    Q.step = () => { const p = path[Math.min(path.length - 1, Math.round((performance.now() - t0) * .06))]; Q.v = 7.5; Q.x = p[0]; Q.z = p[1]; Q.h = p[2]; Object.assign(Q.view, { x: p[0], y: W.heightAt(p[0], p[1]), z: p[1], h: p[2] }); Q.wheel += .18; Q.crank += .1; Q.surface = W.surfaceAt(p[0], p[1]); };
    const long = [], po = new PerformanceObserver(l => { for (const e of l.getEntries()) long.push([Math.round(e.startTime - t0), Math.round(e.duration)]); }); po.observe({ entryTypes: ['longtask'] });
    while (performance.now() - t0 < seconds * 1000) { const t = await new Promise(requestAnimationFrame); if (gaps.length || last !== t0) { const g = t - last; gaps.push(g); if (g > 25) worst.push([Math.round(t - t0), Math.round(g), Math.round(Q.x), Math.round(Q.z)]); } last = t; }
    po.disconnect(); Q.step = step0; const N = gaps.length; return { frames: N, gap_ms: { mean: r2(gaps.reduce((a, b) => a + b) / N), p50: r2(med(gaps)), p99: r2(pct(gaps, .99)), max: r2(Math.max(...gaps)), over25: gaps.filter(v => v > 25).length, over40: gaps.filter(v => v > 40).length }, longtasks: long, worst: worst.sort((a, b) => b[1] - a[1]).slice(0, 25) };
  }
  async function ride(seconds, from) {
    const path = route(Math.round(seconds * 60), from); hold = true; R.manual = true; hold = false; const Q = R.rider, step0 = Q.step; Q.reset(...path[0]); const t0 = performance.now(); while (performance.now() - t0 < 6000 && !(R.stream.near(Q.x, Q.z, 1200) && performance.now() - t0 > 1500)) await wait(50); hold = true;
    let n = 0; Q.step = () => { const p = path[Math.min(path.length - 1, n)]; Q.v = 7.5; Q.x = p[0]; Q.z = p[1]; Q.h = p[2]; Object.assign(Q.view, { x: p[0], y: W.heightAt(p[0], p[1]), z: p[1], h: p[2] }); Q.wheel += .18; Q.crank += .1; Q.surface = W.surfaceAt(p[0], p[1]); };
    const by = {}, now = {}; for (const k in R.modules) { const m = R.modules[k]; if (!m.update) continue; const f = m.update; m.update = dt => { const s = performance.now(); f.call(m, dt); const d = performance.now() - s; now[k] = (now[k] || 0) + d; }; }
    const jobs = {}; const s0 = R.stream.step; const js = [], all = [], worst = [], tot = {}, max = {}; let heap = performance.memory.usedJSHeapSize, drops = [], grown = 0;
    let stream = 0; R.stream.step = ms => { const s = performance.now(), l = s0(ms); stream += performance.now() - s; return l; };
    for (; n < path.length; n++) {
      for (const k in now) now[k] = 0; stream = 0; const a = performance.now(); R.advance(1 / 60); const b = performance.now(); R.status.left = R.stream.step(4); const c = performance.now(); const pr = r.info.programs.length, tx = r.info.memory.textures, ge = r.info.memory.geometries; real(R.scene, R.camera); const d = performance.now(); sync(); const e = performance.now();
      now.stream = stream; now.draw = d - c; now.gpuwait = e - d; js.push(d - a); all.push(e - a); for (const k in now) { tot[k] = (tot[k] || 0) + now[k]; max[k] = Math.max(max[k] || 0, now[k]); }
      if (e - a > 12) worst.push({ n, ms: r2(e - a), at: path[n].slice(0, 2).map(Math.round), who: Object.entries(now).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([k, v]) => k + ' ' + r2(v)).join(', '), new: [r.info.programs.length - pr, r.info.memory.textures - tx, r.info.memory.geometries - ge].join('/') });
      const hp = performance.memory.usedJSHeapSize; if (hp < heap - 5e5) drops.push(r2((heap - hp) / 1e6)); else grown += Math.max(0, hp - heap); heap = hp;
      if (n % 60 === 59) await wait(0);
    }
    Q.step = step0; R.stream.step = s0; hold = false; R.manual = false; worst.sort((a, b) => b.ms - a.ms); const N = js.length;
    return { frames: N, script_ms: { mean: r2(js.reduce((a, b) => a + b) / N), p50: r2(med(js)), p99: r2(pct(js, .99)), p999: r2(pct(js, .999)), max: r2(Math.max(...js)) }, whole_ms: { mean: r2(all.reduce((a, b) => a + b) / N), p50: r2(med(all)), p95: r2(pct(all, .95)), p99: r2(pct(all, .99)), max: r2(Math.max(...all)), over12: all.filter(v => v > 12).length, over16: all.filter(v => v > 16.7).length, over25: all.filter(v => v > 25).length }, mean_by: Object.fromEntries(Object.entries(tot).map(([k, v]) => [k, r2(v / N)]).filter(e => e[1] >= .01)), max_by: Object.fromEntries(Object.entries(max).map(([k, v]) => [k, r2(v)]).filter(e => e[1] > 2)), garbage: { MB_per_second: r2(grown / 1e6 / (N / 60)), collections: drops.length, MB: drops.slice(0, 12) }, worst: worst.slice(0, 16) };
  }
  window.PERF = { live, b2b, timer, view, ride, route, gpu, how: ext ? 'timer query' : 'back to back only', real, sync, place, hold: v => hold = v };
})();
