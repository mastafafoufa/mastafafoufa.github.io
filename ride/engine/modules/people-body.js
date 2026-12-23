// The bodies of the crowd: low-poly people made of lofted rings, posed entirely in the vertex shader.
// Every person is one instance. Parts carry a "chain" (which joint moves them), a colour slot, and an optional mask bit
// (hair, scarf, cap, bag...) that is switched on per person, so one mesh gives many different people.
import * as THREE from 'three';

export const ARCH = { trousers: 0, dress: 1, robe: 2, thing: 3 };
export const BIT = { short: 1, long: 2, scarf: 3, hood: 4, cap: 5, taqiyah: 6, widehat: 7, backpack: 8, handbag: 9, shopping: 10, jacket: 11, phone: 12, tail: 13, hoodDown: 14, beard: 15, cups: 16, camera: 17,
  sleeves: 18, legs: 19, trousers: 20, dress: 21, robe: 22, cart: 1, chair: 2, table: 3, rod: 4, ball: 5, umbrella: 6, stool: 7, bucket: 8 };
const SLOT = { top: 0, bottom: 1, skin: 2, head: 3, accent: 4, shoe: 5, sleeve: 6, shin: 7, white: 8, dark: 9, brass: 10, orange: 11, wood: 12, metal: 13, brow: 14, lip: 15 };
const BODY = 0, LEG = 1, ARM = 2, HEAD = 3, CLOTH = 4;
const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
// joint weights from the resting height: how much a point follows [hip or shoulder, knee or elbow]
const JOINT = { [BODY]: () => [0, 0], [HEAD]: () => [0, 0], [LEG]: y => [1 - smooth(.86, .99, y), 1 - smooth(.42, .54, y)], [ARM]: y => [1 - smooth(1.36, 1.47, y), 1 - smooth(1.08, 1.19, y)], [CLOTH]: y => [1 - smooth(.72, 1.0, y), 1 - smooth(.36, .6, y)] };

class Maker {
  constructor() { this.p = []; this.b = []; this.m = []; this.i = []; this.arch = 0; }
  v(x, y, z, o, shade = 1) { const [w1, w2] = o.w || JOINT[o.chain](y); this.p.push(x, y, z); this.b.push(o.chain, w1, w2, o.chain === CLOTH ? Math.max(-1, Math.min(1, x / .13)) : (o.side || 0)); this.m.push(SLOT[o.slot], shade * (o.shade || 1), (o.bit || 0) + 32 * (o.arch ?? this.arch), o.bust && z > 0 ? o.bust(x, y) : 0); return this.p.length / 3 - 1; }
  // rings from top to bottom: [y, half width, half depth, centre x, centre z]. pow > 2 makes it squarer.
  loft(rings, seg, o) {
    const pow = 2 / (o.pow || 2), R = rings.map(([y, rx, rz, cx = 0, cz = 0], k) => { const row = []; for (let s = 0; s < seg; s++) { const a = (s + (o.turn ?? .5)) / seg * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), f = o.fold && !(s % 2) ? 1 - o.fold * k / rings.length : 1; row.push(this.v(cx + Math.sign(d) * Math.abs(d) ** pow * rx * f, y + (o.tilt || 0) * Math.cos(a), cz + Math.sign(c) * Math.abs(c) ** pow * rz * f, o, o.ao ? o.ao(y) : 1)); } return row; });
    for (let k = 0; k + 1 < R.length; k++) for (let s = 0; s < seg; s++) { const t = (s + 1) % seg; this.i.push(R[k][s], R[k + 1][s], R[k][t], R[k][t], R[k + 1][s], R[k + 1][t]); }
    if (o.top !== false) this.fan(R[0], rings[0], o, true); if (o.bottom !== false) this.fan(R[R.length - 1], rings[rings.length - 1], o, false); return this;
  }
  fan(row, [y, , , cx = 0, cz = 0], o, up) { const c = this.v(cx, y + (up ? 1 : -1) * (o.dome || 0), cz, o, up ? 1 : .6); for (let s = 0; s < row.length; s++) { const t = (s + 1) % row.length; up ? this.i.push(c, row[s], row[t]) : this.i.push(c, row[t], row[s]); } }
  ball(x, y, z, rx, ry, rz, seg, n, o) { const r = []; for (let k = 1; k < n; k++) { const a = k / n * Math.PI; r.push([y + Math.cos(a) * ry, Math.sin(a) * rx, Math.sin(a) * rz, x, z]); } return this.loft(r, seg, { ...o, dome: ry * (1 - Math.cos(Math.PI / n)) }); }
  box(x, y, z, w, h, d, o) { const e = [], f = [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [4, 5, 1, 0], [3, 2, 6, 7]], c = [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1]];
    for (const q of f) { const n = q.map(k => { const [a, b, g] = c[k]; return this.v(x + a * w / 2, y + b * h / 2 + (o.slope || 0) * g, z + g * d / 2, o); }); e.push(n); this.i.push(n[0], n[1], n[2], n[0], n[2], n[3]); } return this; }
  plate(x, y, z, w, h, o) { const n = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => this.v(x + a * w / 2, y + b * h / 2 + a * (o.skew || 0), z - Math.abs(x + a * w / 2) * (o.wrap || 0), o)); this.i.push(n[0], n[1], n[2], n[0], n[2], n[3]); return this; }
  strip(pts, w, o) { let last = null; for (const [y, z] of pts) { const a = this.v(-w / 2, y, z, o), b = this.v(w / 2, y, z, o); if (last) this.i.push(last[0], a, last[1], last[1], a, b); last = [a, b]; } return this; }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('aBone', new THREE.Float32BufferAttribute(this.b, 4)); g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.m, 4)); g.setIndex(this.i); g.computeVertexNormals(); this.weld(g.attributes.normal); return g; }
  // pieces that meet (sleeve and forearm, thigh and shin) share their normals, so no seam shows
  weld(n) { const m = new Map(), p = this.p, key = i => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]].map(v => Math.round(v * 2000)).join() + this.b[i * 4] + (this.m[i * 4 + 2] | 0); for (let i = 0; i < n.count; i++) { const k = key(i); (m.get(k) || m.set(k, []).get(k)).push(i); } for (const l of m.values()) if (l.length > 1) { let x = 0, y = 0, z = 0; for (const i of l) { x += n.getX(i); y += n.getY(i); z += n.getZ(i); } const d = Math.hypot(x, y, z); if (d > .4) for (const i of l) n.setXYZ(i, x / d, y / d, z / d); } }
}

// q: 2 near, 1 mid. The same recipe with fewer sides and rings.
function person(M, kind, q) {
  const near = q === 2, S = near ? 10 : 6, L = near ? 7 : 4, thin = r => near || r.length < 4 ? r : r.filter((_, k) => k % 2 === 0 || k === r.length - 1);
  const robe = kind === 'robe', dress = kind === 'dress'; M.arch = near ? 0 : BIT[kind];
  const bust = (x, y) => .03 * Math.exp(-(((Math.abs(x) - .07) / .06) ** 2) - ((y - 1.27) / .06) ** 2);
  // --- head: face forward, slight jaw
  M.loft(near ? [[1.735, .045, .055, 0, -.012], [1.715, .066, .084, 0, -.01], [1.68, .076, .096, 0, -.005], [1.64, .077, .098, 0, 0], [1.60, .073, .092, 0, .004], [1.565, .062, .076, 0, .014], [1.535, .044, .05, 0, .03], [1.522, .024, .028, 0, .036]] : [[1.70, .052, .065, 0, -.02], [1.64, .077, .098], [1.575, .066, .082, 0, .01], [1.525, .03, .035, 0, .032]], near ? 10 : 6, { chain: HEAD, slot: 'skin', dome: .004, turn: 0 });
  M.loft([[1.57, .05, .055, 0, -.012], [1.5, .053, .056, 0, -.012], [1.45, .07, .062, 0, -.012]], near ? 8 : 4, { chain: HEAD, slot: 'skin', top: false, bottom: false, shade: .88 });
  if (near) {
    for (const s of [-1, 1]) { M.plate(s * .031, 1.643, .0995, .0235, .0115, { chain: HEAD, slot: 'white', wrap: .24, shade: .85 }); M.plate(s * .0305, 1.6435, .1005, .0125, .0125, { chain: HEAD, slot: 'dark', wrap: .24 }); M.plate(s * .032, 1.6635, .1015, .031, .0058, { chain: HEAD, slot: 'brow', wrap: .25, skew: s * -.0002 }); M.ball(s * .078, 1.63, -.004, .008, .026, .015, 5, 3, { chain: HEAD, slot: 'skin', shade: .92, bit: BIT.short }); }
    M.loft([[1.65, .007, .006, 0, .096], [1.615, .012, .013, 0, .103], [1.606, .009, .006, 0, .099]], 4, { chain: HEAD, slot: 'skin', turn: 0 }); for (const s of [-1, 1]) M.plate(s * .0095, 1.5805, .1, .019, .0062, { chain: HEAD, slot: 'lip', wrap: .35, skew: s * .0016 });
    M.loft([[1.592, .074, .05, 0, .018], [1.572, .0675, .067, 0, .024], [1.55, .058, .06, 0, .03], [1.527, .042, .046, 0, .036], [1.508, .018, .022, 0, .04]], 10, { chain: HEAD, slot: 'brow', bit: BIT.beard, top: false, turn: 0 });
  }
  // --- hair and what is worn on the head. Shells sit a little back, so the face stays free in front.
  M.loft(thin([[1.755, .05, .06, 0, -.02], [1.735, .074, .09, 0, -.02], [1.70, .085, .102, 0, -.018], [1.665, .087, .094, 0, -.03], [1.62, .084, .074, 0, -.048], [1.565, .064, .045, 0, -.062]]), near ? 9 : 5, { chain: HEAD, slot: 'head', bit: BIT.short, dome: .008, turn: 0 });
  M.loft(thin([[1.76, .05, .06, 0, -.02], [1.74, .078, .094, 0, -.02], [1.70, .09, .106, 0, -.018], [1.66, .092, .092, 0, -.035], [1.60, .094, .07, 0, -.056], [1.52, .098, .05, 0, -.075], [1.44, .095, .038, 0, -.092], [1.37, .07, .025, 0, -.105]]), near ? 9 : 5, { chain: HEAD, slot: 'head', bit: BIT.long, dome: .008, turn: 0 });
  M.loft(thin([[1.76, .05, .06, 0, -.02], [1.738, .076, .092, 0, -.02], [1.70, .087, .103, 0, -.018], [1.66, .088, .088, 0, -.036], [1.60, .078, .062, 0, -.056], [1.57, .05, .04, 0, -.065]]), near ? 9 : 5, { chain: HEAD, slot: 'head', bit: BIT.tail, dome: .008, turn: 0 });
  if (near) M.loft([[1.69, .022, .022, 0, -.115], [1.65, .03, .028, 0, -.135], [1.55, .024, .022, 0, -.13], [1.46, .01, .01, 0, -.125]], 6, { chain: HEAD, slot: 'head', bit: BIT.tail });
  // headscarf: over the hair, round the chin, soft folds down to the shoulders
  M.loft(thin([[1.765, .052, .062, 0, -.018], [1.745, .08, .095, 0, -.016], [1.70, .092, .11, 0, -.014], [1.65, .094, .1, 0, -.028], [1.60, .09, .088, 0, -.036], [1.56, .082, .086, 0, -.021]]), near ? 10 : 5, { chain: HEAD, slot: 'head', bit: BIT.scarf, dome: .008, turn: 0, bottom: false });
  M.loft([[1.562, .081, .086, 0, -.02], [1.535, .074, .078, 0, -.012], [1.505, .078, .084, 0, -.002], [1.47, .106, .096, 0, 0], [1.42, .15, .118, 0, .006], [1.355, .148, .128, 0, .012]].slice(near ? 0 : 1), near ? 10 : 5, { chain: HEAD, slot: 'head', bit: BIT.scarf, top: false, bottom: false, shade: .94, fold: near ? .05 : 0, w: [1, 0] });
  M.loft(thin([[1.735, .07, .083, 0, -.008], [1.775, .058, .07, 0, -.012], [1.70, .087, .103, 0, -.008]].sort((a, b) => b[0] - a[0])), near ? 9 : 5, { chain: HEAD, slot: 'accent', bit: BIT.cap, dome: .01, turn: 0, bottom: false });
  M.box(0, 1.703, .115, .12, .01, .085, { chain: HEAD, slot: 'accent', bit: BIT.cap, slope: -.006 });
  if (!dress) M.loft([[1.772, .066, .08, 0, -.014], [1.705, .084, .1, 0, -.014]], near ? 9 : 5, { chain: HEAD, slot: 'accent', bit: BIT.taqiyah, dome: .006, turn: 0, bottom: false });
  if (robe) {
    M.loft(thin([[1.86, .012, .014, 0, -.1], [1.82, .045, .055, 0, -.07], [1.76, .088, .1, 0, -.04], [1.68, .104, .122, 0, -.03], [1.60, .104, .11, 0, -.045], [1.52, .1, .1, 0, -.035], [1.44, .13, .11, 0, -.01]]), near ? 9 : 5, { chain: HEAD, slot: 'top', bit: BIT.hood, turn: 0, bottom: false, w: [1, 0] });
    M.loft(thin([[1.5, .085, .055, 0, -.05], [1.46, .115, .07, 0, -.075], [1.38, .1, .05, 0, -.125], [1.28, .055, .03, 0, -.135], [1.19, .012, .012, 0, -.13]]), near ? 8 : 4, { chain: BODY, slot: 'top', bit: BIT.hoodDown, shade: .9 });
    // the water seller's broad hat with coloured tassels, and his brass cups
    const h = { chain: HEAD, bit: BIT.widehat }; M.loft([[1.90, .02, .02], [1.80, .08, .08], [1.735, .13, .13], [1.70, .235, .235], [1.685, .235, .235]], near ? 12 : 7, { ...h, slot: 'accent' }); M.loft([[1.80, .083, .083], [1.765, .108, .108]], near ? 12 : 7, { ...h, slot: 'brass', top: false, bottom: false });
    if (near) { for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283; M.ball(Math.sin(a) * .228, 1.665, Math.cos(a) * .228, .014, .026, .014, 4, 3, { ...h, slot: ['bottom', 'brass', 'top'][k % 3] }); } for (const [x, y] of [[-.1, 1.2], [.02, 1.14], [.11, 1.21], [-.04, 1.02], [.08, 1.03]]) M.loft([[y + .03, .032, .032, x, .17], [y - .03, .024, .024, x, .17]], 7, { chain: BODY, slot: 'brass', bit: BIT.cups }); }
    M.ball(-.2, .98, .05, .085, .17, .1, near ? 7 : 4, 4, { chain: BODY, slot: 'wood', bit: BIT.cups, shade: .5 });
  }
  // --- torso
  const loose = robe ? 1.12 : 1, z0 = -.006;
  const T = [[1.5, .06, .062, 0, z0 - .008], [1.478, .092, .076, 0, z0 - .01], [1.452, .142, .09, 0, z0 - .01], [1.41, .178, .105, 0, z0 - .004], [1.33, .184, .12, 0, .002], [1.24, .174, .124, 0, .004], [1.14, .158, .115, 0, .002], [1.05, .155, .112], [.985, .168, .122]].map(r => [r[0], r[1] * (r[0] < 1.35 ? loose : 1), r[2] * loose, 0, r[4] || 0]);
  const top = { chain: BODY, slot: 'top', pow: 2.4, bust, top: false };
  if (kind === 'trousers') {
    M.loft(thin(T).concat([[.915, .182, .136]]), S, { ...top, bottom: false });
    M.loft([[1.0, .15, .104], [.93, .164, .116], [.87, .152, .11], [.82, .075, .07]].slice(near ? 0 : 1), S, { chain: BODY, slot: 'bottom', top: false, shade: .94, w: [0, 0] });
    // a jacket hangs lower; its lapels, shirt and tie are painted in the fragment shader
    M.loft([[1.16, .164, .118], [1.0, .176, .127], [.85, .188, .135]], S, { chain: BODY, slot: 'top', bit: BIT.jacket, top: false, bottom: false, pow: 2.4, shade: .97 });
  } else {
    const hem = robe ? .115 : .47, low = robe ? [[.9, .192, .15], [.75, .2, .158], [.55, .205, .165], [.32, .218, .178], [hem, .235, .195]] : [[.93, .18, .13], [.82, .19, .145], [.65, .212, .17], [hem, .235, .195]];
    M.loft(thin(T.slice(0, robe ? 7 : 9)).concat(thin(low.slice().reverse()).reverse()), S + (near ? 2 : 0), { ...top, chain: CLOTH, bottom: true, fold: near ? .06 : 0 });
    if (dress && near) M.loft([[1.085, .167, .126], [1.05, .167, .126]], S, { chain: BODY, slot: 'accent', top: false, bottom: false, pow: 2.4 });
  }
  for (const side of [-1, 1]) {
    // --- arms, hanging a little away from the body
    const a = { chain: ARM, side }, cx = y => side * (.176 + (1.42 - y) * .115 - Math.max(0, y - 1.395) * .95), cz = y => .004 + Math.max(0, 1.14 - y) * .1;
    const ring = (y, r, d = 1) => [y, r, r * d, cx(y), cz(y)];
    if (robe) M.loft(thin([ring(1.458, .03), ring(1.438, .05, 1.2), ring(1.39, .06, 1.25), ring(1.32, .063, 1.1), ring(1.14, .064, 1.1), ring(1.0, .07, 1.15), ring(.9, .082, 1.2)]), L, { ...a, slot: 'top' });
    else { M.loft(thin([ring(1.456, .027), ring(1.438, .044, 1.25), ring(1.39, .054, 1.25), ring(1.28, .05, 1.1), ring(1.19, .0455, 1.05)]), L, { ...a, slot: 'top', bottom: near }); M.loft([ring(1.19, .0455, 1.05), ring(1.12, .043), ring(1.04, .04), ring(.915, .033)].filter((_, k) => near || k !== 1), L, { ...a, slot: 'sleeve', top: false }); }
    M.loft(thin([ring(.925, .022, 1.1), ring(.885, .02, 1.6), ring(.84, .019, 1.75), ring(.79, .012, 1.5)]), near ? 6 : 4, { ...a, slot: 'skin', w: [1, 1], dome: .006 });
    // --- legs and shoes
    const x = side * .086, l = { chain: LEG, side, bottom: false }, leg = (y, r, d = 1.1, z = 0) => [y, r, r * d, x * (y > .7 ? 1 : .98), z];
    if (kind === 'trousers') { M.loft(thin([leg(.93, .072, 1.2), leg(.84, .083, 1.2), leg(.68, .073), leg(.52, .061)]), L + 1, { ...l, slot: 'bottom', top: false }); M.loft([leg(.52, .061), leg(.45, .0585), leg(.33, .057, 1.12, -.008), leg(.075, .056, 1.2, -.004)].filter((_, k) => near || k !== 1), L + 1, { ...l, slot: 'shin', top: false }); }
    else if (dress) M.loft([leg(.62, .062), leg(.48, .05), leg(.34, .052, 1.1, -.012), leg(.08, .034, 1.15, -.008)].filter((_, k) => near || k !== 1), L, { ...l, slot: 'shin', top: false });
    else if (near) M.loft([leg(.3, .045), leg(.07, .038)], L - 2, { ...l, slot: 'shin', top: false });
    M.loft(near ? [[.095, .036, .042, x, -.012], [.06, .042, .085, x, .022], [.025, .046, .125, x, .042], [0, .044, .128, x, .042]] : [[.09, .038, .05, x, -.005], [0, .045, .125, x, .042]], near ? 8 : 4, { ...l, slot: 'shoe', bottom: near, pow: 2.5 });
    if (side > 0) continue;
    // --- carried things, on the right hand
    const hx = cx(.84), hz = cz(.84);
    if (near) M.box(hx, .82, hz + .025, .072, .145, .012, { ...a, slot: 'dark', bit: BIT.phone, w: [1, 1] });
    M.box(hx, .6, hz, .13, .27, .27, { ...a, slot: 'accent', bit: BIT.shopping, w: [1, 1] }); if (near) M.box(hx, .765, hz, .012, .08, .12, { ...a, slot: 'accent', bit: BIT.shopping, w: [1, 1] });
  }
  if (!robe) { M.loft(near ? [[1.42, .1, .04, 0, -.165], [1.38, .135, .075, 0, -.18], [1.15, .145, .085, 0, -.19], [1.02, .13, .065, 0, -.18]] : [[1.41, .12, .06, 0, -.17], [1.02, .14, .075, 0, -.185]], near ? 8 : 4, { chain: BODY, slot: 'accent', bit: BIT.backpack, pow: 3.2, dome: .015 }); if (near) for (const s of [-1, 1]) M.box(s * .1, 1.3, .118, .032, .24, .012, { chain: BODY, slot: 'accent', bit: BIT.backpack, shade: .8 }); }
  M.box(.235, .96, .0, .075, .2, .25, { chain: BODY, slot: 'accent', bit: BIT.handbag }); if (near) M.box(.205, 1.24, 0, .016, .42, .02, { chain: BODY, slot: 'accent', bit: BIT.handbag, shade: .8 });
}

// Far away: three simple silhouettes, about 60 triangles each.
function distant(M) {
  for (const kind of ['trousers', 'dress', 'robe']) {
    M.arch = BIT[kind]; const l = { top: false, bottom: false };
    M.loft([[1.74, .06, .07], [1.66, .088, .1], [1.53, .045, .05]], 4, { chain: HEAD, slot: 'head', turn: 0, bottom: false }); M.loft([[1.68, .05, .05, 0, .05], [1.54, .045, .045, 0, .055]], 4, { chain: HEAD, slot: 'skin', turn: 0, bottom: false }); M.loft([[1.56, .05, .05], [1.46, .055, .055]], 3, { chain: HEAD, slot: 'skin', ...l });
    if (kind === 'trousers') { M.loft([[1.5, .07, .06], [1.42, .2, .1], [.9, .18, .13]], 5, { ...l, chain: BODY, slot: 'top' }); for (const side of [-1, 1]) M.loft([[.95, .085, .1, side * .086], [.5, .062, .07, side * .086], [0, .055, .1, side * .086, .02]], 3, { ...l, chain: LEG, side, slot: 'bottom' }); }
    else { const h = kind === 'robe' ? .08 : .47; M.loft([[1.5, .07, .06], [1.42, .2, .1], [.95, .19, .14], [h, .23, .19]], 5, { ...l, chain: CLOTH, slot: 'top' }); if (h > .2) for (const side of [-1, 1]) M.loft([[.5, .05, .05, side * .086], [0, .045, .08, side * .086, .02]], 3, { ...l, chain: LEG, side, slot: 'shin' }); }
    for (const side of [-1, 1]) M.loft([[1.43, .05, .05, side * .18], [.85, .045, .05, side * .24, .03]], 3, { ...l, chain: ARM, side, slot: 'top' });
  }
}

// Things that belong to people: juice cart, chairs, a table, a fishing rod, a ball.
function things(M) {
  M.arch = 0; const o = (slot, bit, shade = 1) => ({ chain: BODY, w: [0, 0], slot, bit, shade }), C = BIT.cart;
  M.box(0, .62, 0, 1.5, .52, .72, o('top', C)); M.box(0, .9, 0, 1.62, .05, .84, o('wood', C)); M.box(0, .62, .365, 1.3, .3, .012, o('white', C)); for (const x of [-.52, .52]) for (const z of [-.3, .3]) M.box(x, .18, z, .05, .37, .05, o('metal', C));
  for (const s of [-1, 1]) { M.box(s * .74, 1.5, -.34, .035, 1.2, .035, o('metal', C)); M.box(s * .74, 1.45, .34, .035, 1.1, .035, o('metal', C)); }
  for (let k = 0; k < 6; k++) M.box(-.7 + k * .28, 2.08, 0, .281, .03, 1.02, { ...o(k % 2 ? 'white' : 'orange', C), slope: -.06 });
  for (let r = 0; r < 3; r++) for (let k = 0; k < 6 - r; k++) for (let j = 0; j < 2 - (r > 1); j++) M.ball(-.62 + k * .125 + r * .062, .975 + r * .1, .3 - j * .13 - r * .05, .062, .062, .062, 6, 4, o('orange', C, .9 + .2 * ((k * 7 + j * 3 + r) % 3) / 3));
  M.box(.42, .95, .08, .26, .06, .26, o('metal', C)); M.loft([[1.32, .03, .03, .42, .08], [1.2, .05, .05, .42, .08], [1.12, .025, .025, .42, .08], [.97, .05, .05, .42, .08]], 8, o('metal', C)); for (let k = 0; k < 4; k++) M.loft([[1.06, .032, .032, .2 + k * .08 - .1, .33], [.93, .026, .026, .2 + k * .08 - .1, .33]], 6, o(k % 2 ? 'orange' : 'white', C));
  const H = BIT.chair; M.box(0, .43, 0, .42, .035, .42, o('wood', H)); M.box(0, .66, -.2, .42, .045, .03, o('wood', H)); M.box(0, .8, -.21, .42, .1, .03, o('wood', H)); for (const x of [-.19, .19]) { M.box(x, .21, .18, .03, .42, .03, o('metal', H)); M.box(x, .42, -.2, .03, .84, .03, o('metal', H)); }
  const B = BIT.table; M.loft([[.735, .3, .3], [.71, .3, .3]], 12, o('white', B)); M.loft([[.71, .025, .025], [.03, .025, .025]], 5, o('metal', B)); M.loft([[.03, .19, .19], [0, .2, .2]], 8, o('metal', B)); M.loft([[.83, .028, .028, .1, .05], [.735, .022, .022, .1, .05]], 6, o('brass', B)); M.loft([[.82, .028, .028, -.12, -.06], [.735, .022, .022, -.12, -.06]], 6, o('brass', B));
  // a rod held at the waist, reaching up and out over the wall, with its line down to the water
  let p = null; for (let k = 0; k <= 5; k++) { const t = k / 5, z = .3 + t * 3.1, y = 1.0 + t * 2.1 - t * t * .35, r = .014 * (1 - t * .75), n = [M.v(-r, y, z, o('dark', BIT.rod)), M.v(r, y, z, o('dark', BIT.rod)), M.v(0, y + r * 1.6, z, o('wood', BIT.rod))]; if (p) for (let s = 0; s < 3; s++) { const u = (s + 1) % 3; M.i.push(p[s], p[u], n[s], p[u], n[u], n[s]); } p = n; }
  M.box(0, 1.1, 3.4, .006, 3.3, .006, o('white', BIT.rod)); M.loft([[.26, .14, .14, .45, .1], [0, .11, .11, .45, .1]], 8, { ...o('accent', BIT.rod), bottom: false });
  M.ball(0, .11, 0, .11, .11, .11, 8, 6, o('white', BIT.ball));
  M.box(0, .4, 0, .3, .04, .3, o('wood', BIT.stool)); for (const x of [-.12, .12]) for (const z of [-.12, .12]) M.box(x, .2, z, .03, .4, .03, o('wood', BIT.stool));
}

const HEADER = `
attribute vec4 aBone, aMat, iPos, iMov, iArm, iBody, iC0, iC1, iC2, iC3; attribute vec3 iC4;
uniform float uTime; varying vec4 vPeople; varying vec4 vRest; varying vec4 vAccent; varying vec2 vCut;
bool has(float b) { return b < .5 || ((int(iBody.w + .5) >> int(b + .5)) & 1) == 1; }
// turn about the left-right axis through height py: positive swings what hangs below forward
void bend(inout vec3 p, inout vec3 n, float py, float pz, float a) { float c = cos(a), s = sin(a); vec2 d = vec2(p.y - py, p.z - pz); p.yz = vec2(py + d.x * c + d.y * s, pz - d.x * s + d.y * c); n.yz = vec2(n.y * c + n.z * s, -n.y * s + n.z * c); }
float hipA(float f, float amp) { return amp * (.40 * cos(f) + .05); }
float kneeA(float f, float amp) { float s = .5 + .5 * cos(f - 4.75); return amp * (.10 + (.72 + .35 * max(0., amp - 1.)) * s * s * s); }
void pose(inout vec3 p, inout vec3 n) {
  float chain = aBone.x, f = iMov.x, amp = iMov.y, sit = iMov.z, w1 = aBone.y, w2 = aBone.z, side = aBone.w;
  float fem = iBody.z, girth = iBody.y;
  if (chain < 4.5) { float up = smoothstep(1.15, 1.4, p.y) * (1. - step(2.5, chain) * step(chain, 3.5)); p.x *= 1. - fem * .1 * up; if (chain != 3.) { float hips = exp(-pow((p.y - .93) / .14, 2.)); if (chain < .5 || chain > 3.5) p.x *= 1. + fem * (.07 * hips - .09 * exp(-pow((p.y - 1.1) / .08, 2.))); p.z += aMat.w * fem; } }
  if (chain < .5 || chain > 3.5) p.xz *= mix(1., girth, smoothstep(.1, .5, p.y)); else if (chain == 2.) p.x += side * (girth - 1.) * .15; else if (chain == 1.) p.xz += (p.xz - vec2(side * .086, 0.)) * (girth - 1.) * .6;
  float hl = mix(hipA(f, amp), 1.42, sit), hr = mix(hipA(f + 3.14159, amp), 1.36, sit), kl = mix(kneeA(f, amp), 1.36, sit), kr = mix(kneeA(f + 3.14159, amp), 1.22, sit);
  float stand = (1. - amp) * (1. - sit), sway = stand * sin(uTime * .55 + f);
  if (chain == 1.) { float h = side > 0. ? hl : hr, k = side > 0. ? kl : kr; float ground = smoothstep(.11, .06, p.y);
    bend(p, n, .08, -.01, ground * -(h - k) * mix(.75, 1., sit)); bend(p, n, .48, 0., -k * w2); bend(p, n, .92, 0., h * w1); }
  else if (chain == 4.) { float t = side * .5 + .5, front = smoothstep(-.06, .06, p.z); float h = mix(mix(hr, hl, t), mix(min(hl, hr), max(hl, hr), front), .5 * (1. - sit)), k = mix(kr, kl, t) * mix(.55, 1., sit) * mix(1., .5, front * (1. - sit));
    bend(p, n, .48, 0., -k * w2); bend(p, n, .92, 0., h * w1); p.x += (1. - amp) * .008 * sin(uTime * 1.1 + f * 3. + p.y * 5.) * w1; }
  else if (chain == 2.) { float a = side > 0. ? iArm.x : iArm.z, e = side > 0. ? iArm.y : iArm.w, own = side > 0. ? hr : hl; a += (own - amp * .05) * .85 * (1. - sit) * clamp(1.4 - abs(a) * 1.4, 0., 1.); e += amp * (.12 + .2 * max(0., own));
    a += .02 * sin(uTime * 1.3 + f); bend(p, n, 1.14, 0., e * w2); bend(p, n, 1.42, 0., a * w1); if (a + e > 1.2) p.x -= side * .07 * w2; }
  else if (chain == 3.) { if (iBody.x < .95) { float g = 1. + (1. - iBody.x) * .62; p = vec3(p.x * g, 1.5 + (p.y - 1.5) * g, p.z * g); }
    float y = iMov.w * smoothstep(1.46, 1.6, p.y) * (1. - w1 * .55), c = cos(y), s = sin(y); p.xz = vec2(p.x * c + p.z * s, -p.x * s + p.z * c); n.xz = vec2(n.x * c + n.z * s, -n.x * s + n.z * c); }
  float lean = (chain > .5 && chain < 1.5) ? 0. : smoothstep(.9, 1.15, p.y) * (1. - step(3.5, chain) * w1); float tip = .03 * amp + .12 * max(0., amp - 1.) + sit * -.06 + .012 * stand * sin(uTime * 1.6 + f);
  if (chain == 2. || chain == 3.) lean = 1.; bend(p, n, .95, 0., -tip * lean);
  if (chain == 0. || chain == 2.) { float tw = amp * .09 * cos(f) * (chain == 2. ? 1. : smoothstep(1., 1.4, p.y)); p.xz += vec2(-p.z, p.x) * -tw; }   // shoulders turn against the hips
  p.x += sway * .022 * smoothstep(.05, 1., p.y);
  float low = .84 - max(.44 * cos(hl) + .40 * cos(hl - kl), .44 * cos(hr) + .40 * cos(hr - kr)); p.y -= low - .035 * max(0., amp - 1.) * (1. + cos(2. * f));  // the lower foot stays on the ground
}
void place(inout vec3 p, inout vec3 n) {
  float arch = floor(aMat.z / 32.), bit = aMat.z - arch * 32.;
  if (!has(arch) || !has(bit)) { p = vec3(iPos.x, -50., iPos.z); return; }
  #ifndef THINGS
  pose(p, n);
  #endif
  p *= iBody.x; float c = cos(iPos.w), s = sin(iPos.w); p.xz = vec2(p.x * c + p.z * s, -p.x * s + p.z * c); n.xz = vec2(n.x * c + n.z * s, -n.x * s + n.z * c); p += iPos.xyz;
}`;
const COLOUR = `
  { float k = aMat.x; vec3 c = iC0.rgb; if (k == 6.) c = has(18.) ? iC0.rgb : iC2.rgb; else if (k == 7.) c = has(19.) ? iC1.rgb : iC2.rgb; else if (k == 1.) c = iC1.rgb; else if (k == 2.) c = iC2.rgb; else if (k == 3.) c = iC3.rgb; else if (k == 4.) c = iC4; else if (k == 5.) c = iC2.w < .1 ? vec3(.13, .11, .1) : iC2.w < .4 ? vec3(.36, .23, .15) : iC2.w < .7 ? vec3(.74, .73, .7) : iC4; else if (k == 8.) c = vec3(.93, .92, .89); else if (k == 9.) c = vec3(.09, .08, .08); else if (k == 10.) c = vec3(.83, .62, .24); else if (k == 11.) c = vec3(.95, .5, .08); else if (k == 12.) c = vec3(.55, .39, .25); else if (k == 13.) c = vec3(.6, .62, .63); else if (k == 14.) c = iC2.rgb * vec3(.3, .25, .24); else if (k == 15.) c = iC2.rgb * vec3(.82, .62, .6);
  vPeople = vec4(pow(c, vec3(2.2)) * aMat.y, k == 0. || k == 6. ? iC1.w : 0.); vRest = vec4(position, iC0.w); vAccent = vec4(pow(iC4, vec3(2.2)), iPos.w * 0. + iMov.x * 0. + float(gl_InstanceID % 7)); float torso = k == 0. && (aBone.x == 0. || aBone.x == 4.) && aMat.z - floor(aMat.z / 32.) * 32. != 14. ? 1. : 0.; vCut = vec2(torso * (has(22.) ? 2. : has(11.) ? 1. : has(21.) ? 4. : 3.), k == 0. || k == 6. ? 1. : k == 1. || k == 7. ? 2. : 0.); if (iBody.z > .5 && vCut.x == 1.) vCut.x = 1.5; }`;
// what a tailor adds: lapels, shirt and tie, the trimmed seam of a djellaba, collars, buttons, folds in the cloth
const CUT = `
  { vec3 r = vRest.xyz; float ax = abs(r.x), cut = vCut.x, px = fwidth(r.x) + 1e-4; bool front = r.z > .02; float fold = 1.;
  #define LINE(w) (1. - smoothstep((w) - px * .7, (w) + px * .7, ax))
  if (front && cut > .5 && cut < 1.8) { float open = max((r.y - 1.13) * .2, cut > 1.2 ? .036 : 0.); float shirt = LINE(open) * step(.001, open); fold *= 1. - .35 * (LINE(open + .02) - shirt); fold *= 1. - .3 * LINE(.003); vec3 inner = cut > 1.2 ? vAccent.rgb : vec3(.8, .8, .78); if (cut < 1.2) inner = mix(inner, vAccent.rgb, LINE(.011 + (1.46 - r.y) * .03) * step(r.y, 1.475)); diffuseColor.rgb = mix(diffuseColor.rgb, inner, shirt); }
  else if (front && cut == 2.) diffuseColor.rgb = mix(diffuseColor.rgb, vAccent.rgb, LINE(.009) * step(r.y, 1.47));
  else if (front && cut == 3. && mod(vAccent.a, 2.) > .5) { fold *= 1. - .22 * LINE(.013) * (1. - LINE(.009)); }
  if (cut > 2.8) fold *= 1. - .22 * smoothstep(1.468, 1.474, r.y);
  float a = atan(r.x, r.z);
  if (cut == 2. || cut == 4.) fold *= 1. + .15 * smoothstep(1.15, .4, r.y) * sin(a * 9. + sin(r.y * 5. + vAccent.a) * .9);
  else if (vCut.y == 1.) fold *= 1. + .07 * sin(r.y * 46. + r.x * 34. + 1.6 * sin(r.x * 31. + vAccent.a)) * (smoothstep(1.2, 1.0, r.y) + .35);
  else if (vCut.y == 2.) fold *= 1. + .08 * sin(r.y * 70. + r.x * 40. + 2. * sin(r.y * 23.)) * (exp(-pow((r.y - .5) / .09, 2.)) + exp(-pow((r.y - .13) / .08, 2.)) + .2);
  if (cut > .5) fold *= 1. - .3 * smoothstep(.12, .17, ax) * smoothstep(1.4, 1.3, r.y) * smoothstep(.95, 1.05, r.y); else if (vCut.y == 2.) fold *= mix(.66, 1., smoothstep(.02, .09, ax));
  diffuseColor.rgb *= fold; }`;
const FADE = `if (vRest.w < .98 && fract(52.98 * fract(dot(floor(gl_FragCoord.xy), vec2(.0671, .00584)))) > vRest.w) discard;`;

export function crowdMeshes(ctx, max) {
  const uniforms = { uTime: { value: 0 } };
  const material = things => { const m = new THREE.MeshStandardMaterial({ roughness: .92, metalness: 0, side: things ? THREE.FrontSide : THREE.DoubleSide }); m.defines = { ...(m.defines || {}), ...(things ? { THINGS: 1 } : {}) };
    m.onBeforeCompile = s => { s.uniforms.uTime = uniforms.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + HEADER).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal, bodyAt = position; place(bodyAt, objectNormal);' + COLOUR).replace('#include <begin_vertex>', 'vec3 transformed = bodyAt;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vPeople; varying vec4 vRest; varying vec4 vAccent; varying vec2 vCut;').replace('#include <color_fragment>', FADE + `\nfloat stripe = vRest.x * 26.; float soft = 1. - smoothstep(.25, .7, fwidth(stripe)); diffuseColor.rgb = vPeople.rgb * (1. - vPeople.a * soft * step(.62, fract(stripe)));` + (things ? '' : CUT)); };
    m.customProgramCacheKey = () => 'people' + (things ? 't' : ''); return m; };
  const depth = things => { const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); if (things) m.defines = { THINGS: 1 }; m.onBeforeCompile = s => { s.uniforms.uTime = uniforms.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + HEADER).replace('#include <begin_vertex>', 'vec3 transformed = position, bodyN = normal; place(transformed, bodyN);'); }; m.customProgramCacheKey = () => 'peopleDepth' + (things ? 't' : ''); return m; };
  const mats = [material(false), material(true)], depths = [depth(false), depth(true)], group = new THREE.Group(); group.name = 'people'; ctx.scene.add(group);
  const make = (fill, cap, name, thing, cast) => {
    const M = new Maker(); fill(M); const base = M.build(), g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
    const f = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * 16), 16), u = new THREE.InstancedInterleavedBuffer(new Uint8Array(cap * 20), 20); f.setUsage(THREE.DynamicDrawUsage); u.setUsage(THREE.DynamicDrawUsage);
    ['iPos', 'iMov', 'iArm', 'iBody'].forEach((n, k) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(f, 4, k * 4))); ['iC0', 'iC1', 'iC2', 'iC3'].forEach((n, k) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(u, 4, k * 4, true))); g.setAttribute('iC4', new THREE.InterleavedBufferAttribute(u, 3, 16, true));
    g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); const mesh = new THREE.Mesh(g, mats[+thing]); mesh.name = name; mesh.frustumCulled = false; mesh.castShadow = cast; mesh.receiveShadow = true; mesh.customDepthMaterial = depths[+thing]; mesh.matrixAutoUpdate = false; group.add(mesh);
    const set = { mesh, geometry: g, cap, n: 0, shade: 0, tris: g.index.count / 3,
      push(p) { if (set.n >= cap) return false; const k = set.n++; f.array.set(p.f, k * 16); u.array.set(p.u, k * 20); return true; },
      flush() { g.instanceCount = set.n; mesh.visible = set.n + set.shade > 0; f.clearUpdateRanges(); f.addUpdateRange(0, (set.n + set.shade) * 16); u.clearUpdateRanges(); u.addUpdateRange(0, (set.n + set.shade) * 20); f.needsUpdate = u.needsUpdate = true; } };
    set.write = (p, k) => { if (k < cap) { f.array.set(p.f, k * 16); u.array.set(p.u, k * 20); } }; return set;
  };
  const near = ['trousers', 'dress', 'robe'].map(k => make(M => person(M, k, 2), 40, 'people near ' + k, false, false));
  const mid = ['trousers', 'dress', 'robe'].map(k => make(M => person(M, k, 1), max + 40, 'people mid ' + k, false, true)), far = make(distant, max, 'people far', false, false), prop = make(things, 60, 'people things', true, true);
  // The mid bodies also cast the shadows of the near ones: those stand after the mid ones in the buffer and are only drawn into the shadow map.
  for (const s of mid) { s.mesh.onBeforeShadow = () => { s.geometry.instanceCount = s.n + s.shade; }; s.mesh.onAfterShadow = () => { s.geometry.instanceCount = s.n; }; }
  return { near, mid, far, prop, uniforms, group };
}
