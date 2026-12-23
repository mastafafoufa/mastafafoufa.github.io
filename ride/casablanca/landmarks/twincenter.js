// Twin Center: two pale 115 m towers with a knife-edge plan and dark glass running down every face, over a ring of shops. Seen from most of the city.
import * as THREE from 'three';
import { Mason, materials, landmark, breathe, storey, panes, inset, clockwise, points, lights, SURF } from './medina_kit.js';
import { canvasTexture, rng } from '../../engine/lib.js';

const STONE = 0xe9ddc6, PALE = 0xf3ecde, DARK = 0x5f6f78, H = 115, { plaster, ashlar, paving } = SURF;

const cx = -1255, cz = 975;
export async function create(ctx) {
  const K = materials(ctx), own = ctx.world.buildings.filter(b => b.landmark === 'twincenter'); return landmark(ctx, { name: 'twincenter', x: cx, z: cz, reach: 420, sketch: () => sketch(K, own), build: () => build(K, own) });
}
// The far view: both towers whole, a few hundred triangles, their windows a picture. They stay when the shops below are built.
function sketch(K, own) {
  const T = new Mason(cx, cz), M = new Mason(cx, cz), G = new Mason(cx, cz), A = new Mason(cx, cz); for (const b of own.filter(b => b.kind === 'tower')) tower(points(b.ring), b.cx < cx ? 1 : -1, T, M, G, A); for (const b of own) M.prism(inset(points(b.ring), .9), 0, b.kind === 'tower' ? 7 : 12.5, STONE);
  return [T.mesh(facade(K), { cast: 1 }), M.mesh(K.wall, { cast: 1 }), G.mesh(K.glass), A.mesh(K.glow, { receive: 0 })];
}
async function build(K, own) {
  const lamps = [];
  const [P, Q, S, L] = [0, 0, 0, 0].map(() => new Mason(cx, cz));
  for (const b of own) { (b.kind === 'tower' ? foot : podium)(clockwise(points(b.ring)), P, Q, S, L, lamps); await breathe(); }
  await P.shine(lamps);
  return { keep: 1, always: [], near: [P.mesh(K.wall, { cast: 1 }), Q.mesh(K.glass), S.mesh(K.sheet(1024, 512, print, { shine: .9 })), L.mesh(K.glow, { receive: 0 })] };
}

// Stone grid with square windows, 8 bays by 8 floors, and which of them are lit at night.
function facade(K) {
  const r = rng(31), lit = Array.from({ length: 64 }, () => r()), N = 1024, c = N / 8, draw = night => (g, w, h) => { const k = w / N; g.scale(k, k); g.fillStyle = night ? '#000' : '#fff'; g.fillRect(0, 0, N, N);
    if (!night) for (let i = 0; i < 5000; i++) { const v = 205 + r() * 50 | 0; g.fillStyle = `rgba(${v},${v - 3},${v - 10},.5)`; g.fillRect(r() * N, r() * N, 2 + r() * 3, 2 + r() * 14); }
    for (let i = 0; i < 64; i++) { const x = i % 8 * c, y = (i >> 3) * c, q = lit[i]; if (night) { if (q > .5) { g.fillStyle = q > .8 ? '#ffe9bd' : '#b98d52'; g.fillRect(x + 32, y + 28, 64, 70); } continue; }
      g.fillStyle = 'rgba(120,104,80,.55)'; g.fillRect(x, y + 118, c, 3); g.fillRect(x, y, 2, c); g.fillStyle = '#8d8069'; g.fillRect(x + 24, y + 20, 80, 86); g.fillStyle = '#fff'; g.fillRect(x + 24, y + 98, 80, 10); const a = g.createLinearGradient(x, y + 28, x + 40, y + 98); a.addColorStop(0, '#1d2a33'); a.addColorStop(.45, `hsl(203,26%,${30 + q * 22}%)`); a.addColorStop(1, '#22303a'); g.fillStyle = a; g.fillRect(x + 32, y + 28, 64, 70); g.fillStyle = '#b9ad95'; g.fillRect(x + 62, y + 28, 4, 70); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x + 32, y + 28, 64, 9); g.fillRect(x + 32, y + 28, 7, 70); if (q < .3) { g.fillStyle = '#d9cfba'; g.fillRect(x + 39, y + 37, 57, 12 + q * 90); } } };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: canvasTexture(N, N, draw(0), { repeat: 1 }), emissiveMap: canvasTexture(512, 512, draw(1), { repeat: 1 }), emissive: 0xffffff, emissiveIntensity: 0, roughness: .8 }); (K.sheets ||= []).push([m, 0, .85]); return m;
}

function tower(raw, dir, T, M, G, A) {
  const r = clockwise(raw), by = f => r.reduce((a, p) => f(p) > f(a) ? p : a), front = by(p => dir * p[0] * .7 - p[1]), rest = r.filter(p => p !== front), far = rest.reduce((a, p) => Math.hypot(p[0] - front[0], p[1] - front[1]) > Math.hypot(a[0] - front[0], a[1] - front[1]) ? p : a), arms = rest.filter(p => p !== far);
  // right-angled triangle: the sharp square corner points at the crossing and its twin; both long arms end in a clipped edge
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], ring = clockwise([front, arms[0], mix(arms[0], far, .26), mix(arms[1], far, .26), arms[1]]), n = 32, fh = (H - 8) / n;
  ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], l = T.edge(a, b); for (const m of [M, G, A]) m.edge(a, b); const bays = Math.max(1, Math.round(l / 2.5)), u = i * 3 / 8; T.panel(0, 8, l, H - 8, 0, STONE, [u, 0, u + bays / 8, n / 8]); M.on(plaster).box(0, H, -.3, l + .5, 2.2, 1.2, PALE, { bottom: 1 }); if (l < 12) { G.panel(0, 8, 2.4, H - 8, .06, DARK, panes(2.4, H - 8, 1.2, fh, i)); return; }
    // the dark bands: one wide in the middle, two thin, each between stone blades; the middle one opens into an arrowhead under the roof
    for (const [x, w] of [[0, 5.2], [-l * .33, 1.5], [l * .33, 1.5]]) { G.panel(x, 6, w, H - 6 - (x ? 9 : 0), .07, DARK, panes(w, H - 6, 1.3, fh, i + (x > 0))); for (const s of [-1, 1]) M.on(plaster).box(x + s * (w / 2 + .22), 6, .35, .44, H - 6 - (x ? 9 : 0), .9, PALE, { back: 0 }); if (x) M.box(x, H - 9.2, .35, w + .9, .6, .9, PALE, { bottom: 1, back: 0 }); }
    const y = H - 15; for (const s of [-1, 1]) { const q = [[s * 2.6, y, .08], [s * 2.6 + s * 6.4, H, .08], [s * 2.6, H, .08]]; if (s < 0) q.reverse(); G.quad(q[0], q[1], q[2], q[2], DARK, [0, 0, .5, .75]); const e = [s * 2.7, y - .2, .4], f = [s * 9.2, H, .4]; M.bar(e, f, .32, PALE, 4); }
    M.box(0, H - .5, .4, l + .6, .5, .9, PALE, { bottom: 1 }); for (let k = 1; k < 4; k++) M.box(0, 8 + (H - 8) * k / 4 - .3, .15, l + .1, .5, .3, PALE, { bottom: 1, back: 0 }); });
  M.on(paving).lid(ring, H + .6, 0xb5ab99); const mid = mix(front, far, .33); M.at(mid[0], 0, mid[1], 0).on(plaster); M.box(0, H, 0, 9, 6, 9, PALE); M.lathe(0, 0, [[.5, H + 6], [.12, H + 20], [0, H + 20]], 6, 0xcfd2d2); A.at(mid[0], 0, mid[1], 0).lathe(0, 0, [[0, H + 19.6], [.45, H + 20.1], [0, H + 20.6]], 6, 0xff3b2a); for (const p of ring.slice(0, 3)) A.at(p[0], 0, p[1], 0).lathe(0, 0, [[0, H + 2.2], [.4, H + 2.6], [0, H + 3]], 6, 0xff3b2a);
}
// two tall floors at the foot of each tower fill the whole plot
function foot(r, P, Q, S, L, lamps) {
  r.forEach((a, i) => { const l = P.edge(a, r[(i + 1) % r.length]); Q.edge(a, r[(i + 1) % r.length]); L.edge(a, r[(i + 1) % r.length]); Q.panel(0, .4, l, 6.6, -.5, 0xd5e6ea, panes(l, 6.6, 1.7, 2.2, i)); P.on(ashlar).box(0, 0, -.3, l, .45, .8, 0x8a8274); P.on(plaster).box(0, 7, -.1, l + .4, 1, 1.4, PALE, { bottom: 1 }); L.panel(0, 6.9, l - .5, .08, .1, lights.white); const k = Math.round(l / 5); for (let j = 0; j <= k; j++) P.on(ashlar).box(-l / 2 + j * l / k, 0, 0, .9, 7, 1, STONE, { top: 0 }); for (let j = 0; j < k; j++) L.lamp(lamps, -l / 2 + (j + .5) * l / k, 6, .8, 1.2, 7); }); P.on(paving).lid(r, 7.9, 0xb5ab99);
}

function podium(ring, P, Q, S, L, lamps) {
  const n = ring.length, top = 13.4; ring.forEach((a, i) => { const b = ring[(i + 1) % n], l = P.edge(a, b); for (const m of [Q, S, L]) m.edge(a, b); if (l < 5) { P.on(plaster).panel(0, 0, l, top + .8, 0, STONE); return; }
    P.on(ashlar); storey(P, Q, l, 0, 4.6, STONE, { bay: 5.2, w: 4.4, sill: .3, top: 3.5, depth: .7, pw: 1.45, ph: 3.2, each: (x, k) => { const s = (k + i * 2) % 6; L.lamp(lamps, x, 4.1, 1, 1.1, 5); S.panel(x, 3.68, 4.2, .62, .05, 0xffffff, [(s % 2) / 2, .5 + (s >> 1) / 6, (s % 2 + 1) / 2, .5 + ((s >> 1) + 1) / 6]); } }); P.on(plaster).box(0, 4.6, .5, l + .2, .3, 1.6, PALE, { bottom: 1 }); L.panel(0, 4.52, l - .4, .07, 1.1, lights.white);
    for (let f = 0; f < 3; f++) { const y = 4.9 + f * 2.85; P.box(0, y, 0, l, .95, .45, STONE, { bottom: 1 }); Q.panel(0, y + .95, l, 1.9, -.25, 0xffffff, panes(l, 1.9, 1.4, 1.9, i + f)); const k = Math.max(1, Math.round(l / 5.2)); for (let j = 0; j <= k; j++) P.box(-l / 2 + j * l / k, y, .12, .6, 2.85, .5, PALE, { back: 0, top: 0 }); } P.box(0, top, .1, l + .3, .9, .9, PALE, { bottom: 1 });
    if (l > 45) S.panel(0, top - 1.6, 14, 2.4, .72, 0xffffff, [0, 0, 1, .34]); });
  P.on(paving).lid(ring, top + .3, 0xb0a795);
}
function print(g, W, H) {
  const ar = '"Geeza Pro", "Noto Naskh Arabic", sans-serif', la = '"Helvetica Neue", Arial, sans-serif'; g.textBaseline = 'middle'; g.fillStyle = '#23323a'; g.fillRect(0, 0, W, H); g.fillStyle = '#f5efe2'; g.textAlign = 'left'; g.font = '700 92px ' + la; g.fillText('TWIN CENTER', 36, H * .84, 560); g.textAlign = 'right'; g.font = '700 92px ' + ar; g.fillText('توين سنتر', W - 36, H * .82, 360);
  [['Parfums Yasmina', 'عطور ياسمينة', '#5b2a4a'], ['Librairie Atlas', 'مكتبة الأطلس', '#24466e'], ['Café Zénith', 'مقهى الذروة', '#6b3a1e'], ['Mode Amira', 'أزياء أميرة', '#1f5b49'], ['Sport Océan', 'رياضة المحيط', '#8a2b24'], ['Bijoux Safi', 'مجوهرات آسفي', '#2b2b30']].forEach(([f, a, c], i) => { const w = W / 2, h = H / 12, x = i % 2 * w, y = H / 2 - ((i >> 1) + 1) * H / 6; g.fillStyle = c; g.fillRect(x, y, w, H / 6); g.fillStyle = '#fff5df'; g.textAlign = 'left'; g.font = '600 36px ' + la; g.fillText(f, x + 16, y + h, 270); g.textAlign = 'right'; g.font = '700 40px ' + ar; g.fillText(a, x + w - 16, y + h - 2, 190); });
}
