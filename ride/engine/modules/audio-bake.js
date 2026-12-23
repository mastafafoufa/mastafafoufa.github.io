// Prepares the sounds of audio.js: loops and one-shots, once, in a worker. A file of its own, so that no browser has to fetch audio.js twice.
const SR = 32000, TAU = Math.PI * 2;
function mulberry(a) { return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const sec = s => new Float32Array(Math.round(s * SR));
function white(n, r) { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = r() * 2 - 1; return a; }
function pink(n, r) { const a = new Float32Array(n); let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < n; i++) { const w = r() * 2 - 1; b0 = .99765 * b0 + w * .099046; b1 = .963 * b1 + w * .2965164; b2 = .57 * b2 + w * 1.0526913; a[i] = (b0 + b1 + b2 + w * .1848) * .2; } return a; }
function filt(a, type, f, q = .707) {      // RBJ biquad, in place
  const w = TAU * f / SR, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al; let b0, b1, b2;
  if (type === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; } else if (type === 'hp') { b1 = -1 - c; b0 = b2 = -b1 / 2; } else { b0 = al; b1 = 0; b2 = -al; }
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < a.length; i++) { const x = a[i], y = (b0 * x + b1 * x1 + b2 * x2 + 2 * c * y1 - (1 - al) * y2) / a0; x2 = x1; x1 = x; y2 = y1; y1 = y; a[i] = y; } return a;
}
function mix(a, b, g = 1, at = 0) { const o = Math.round(at * SR); for (let i = 0; i < b.length && i + o < a.length; i++) a[i + o] += b[i] * g; return a; }
function ringMix(a, b, g, at) { const n = a.length; let o = Math.round(at * SR); for (let i = 0; i < b.length; i++) a[(i + o) % n] += b[i] * g; return a; }
const X = .5;      // seconds of overlap that make a noise loop seamless
function seam(a) { const x = Math.round(X * SR), n = a.length - x, o = a.slice(0, n); for (let i = 0; i < x; i++) { const k = i / x; o[i] = a[i] * Math.sin(k * Math.PI / 2) + a[n + i] * Math.cos(k * Math.PI / 2); } return o; }
const loopNoise = (T, r, f = pink) => f(Math.round((T + X) * SR), r);
function rms(chs, v = .1) { let s = 0, n = 0; for (const c of chs) { let m = 0; for (const x of c) m += x; m /= c.length; for (let i = 0; i < c.length; i++) { c[i] -= m; s += c[i] * c[i]; } n += c.length; } const g = v / Math.sqrt(s / n || 1); for (const c of chs) for (let i = 0; i < c.length; i++) c[i] *= g; return chs; }
function peak(chs, v = .8) { let p = 1e-9; for (const c of chs) for (const x of c) p = Math.max(p, Math.abs(x)); for (const c of chs) { const n = c.length, f = Math.min(n, 320); for (let i = 0; i < n; i++) c[i] *= v / p * (i > n - f ? (n - i) / f : 1); } return chs; }
// a struck thing: partials [ratio, level, decay seconds]
function strike(f, parts, T, r, click = .15) { const a = sec(T); for (const [m, g, d] of parts) { const w = TAU * f * m / SR, p = r() * TAU; for (let i = 0; i < a.length; i++) a[i] += Math.sin(w * i + p) * g * Math.exp(-i / SR / d) * Math.min(1, i / 24); } for (let i = 0; i < 200; i++) a[i] += (r() * 2 - 1) * click * (1 - i / 200); return a; }

const BAKE = {
  // one noise feeds the tyre, the wind and all the ticks of the bike
  noise: r => { const a = loopNoise(5, r), b = loopNoise(5, r, white); return rms([seam(mix(a, b, .35))]); },
  bell: r => {      // two notes a major third apart, each partial a slightly detuned pair so it shimmers
    const parts = [[1, 1, .75], [1.0035, .7, .7], [2.13, .42, .35], [2.141, .3, .3], [3.42, .2, .16], [4.9, .12, .07]], a = sec(2);
    mix(a, strike(2349, parts, 2, r, .12)); return peak([mix(a, strike(1865, parts, 1.8, r, .12), .95, .17)]);
  },
  thump: r => { const a = sec(.32); let p = 0; for (let i = 0; i < a.length; i++) { const t = i / SR; p += TAU * (62 + 75 * Math.exp(-t / .03)) / SR; a[i] = Math.sin(p) * Math.exp(-t / .055); } const n = filt(white(a.length, r), 'bp', 620, .8); for (let i = 0; i < n.length; i++) n[i] *= Math.exp(-i / SR / .022); mix(a, n, 1.1); mix(a, strike(1480, [[1, .5, .03], [1.7, .4, .025], [2.6, .3, .02]], .15, r, .2), .16, .03); return peak([mix(a, strike(1610, [[1, .5, .03], [1.9, .4, .02]], .12, r, .2), .1, .085)]); },
  crash: r => { const T = 1.3, L = sec(T), R = sec(T); for (const c of [L, R]) { const n = filt(white(c.length, r), 'bp', 900, .5); for (let i = 0; i < n.length; i++) n[i] *= Math.exp(-i / SR / .06); mix(c, n, 1.6); } const th = sec(.4); for (let i = 0; i < th.length; i++) th[i] = Math.sin(TAU * 78 * i / SR) * Math.exp(-i / SR / .08); mix(L, th, .8); mix(R, th, .8); for (let k = 0; k < 13; k++) { const at = k ? Math.pow(r(), 1.6) * .7 : 0, s = strike(420 + r() * 1900, [[1, .6, .05 + r() * .12], [1.58, .5, .06], [2.37, .4, .05], [3.9, .3, .03]], .5, r, .35), p = r(), g = .55 * (1 - at); mix(L, s, g * (1 - p * .7), at); mix(R, s, g * (.3 + p * .7), at); } return peak([L, R]); },
  squeal: r => { const a = sec(1); for (let i = 0; i < a.length; i++) { const t = i / SR, j = .9 * Math.sin(TAU * 7 * t) + .6 * Math.sin(TAU * 17 * t + 1); a[i] = (Math.sin(TAU * 1720 * t + j) + .4 * Math.sin(TAU * 3440 * t + 2 * j) + .15 * Math.sin(TAU * 5160 * t + 3 * j)) * (.75 + .25 * Math.sin(TAU * 31 * t)); } return rms([a]); },
  fountain: (r, k) => { const T = 8 * k, out = []; for (let c = 0; c < 2; c++) { const a = seam(filt(filt(loopNoise(T, r, white), 'hp', 700), 'lp', 5200)); for (let i = 0; i < a.length; i++) a[i] *= .3; for (let i = 0; i < 260 * k; i++) { const f = 500 + r() * r() * 2600, d = .012 + r() * .03, b = sec(d * 5); let p = 0; for (let j = 0; j < b.length; j++) { const t = j / SR; p += TAU * f * (1 + t * 6) / SR; b[j] = Math.sin(p) * Math.exp(-t / d) * Math.min(1, j / 30); } ringMix(a, b, .1 + r() * .3, r() * T); } out.push(a); } return rms(out); },
  crickets: r => { const T = 6, L = sec(T), R = sec(T); for (const [f, per, p, g, o] of [[4350, .5, .2, 1, 0], [4720, .6, .85, .7, .21], [3980, .75, .5, .35, .4]]) for (let t = o; t < T + o - .001; t += per) for (let q = 0; q < 3; q++) { const b = sec(.022); for (let i = 0; i < b.length; i++) b[i] = Math.sin(TAU * f * i / SR) * Math.sin(Math.PI * i / b.length); ringMix(L, b, g * (1 - p) * (.7 + q * .15), t % T + q * .036); ringMix(R, b, g * p * (.7 + q * .15), t % T + q * .036); } return rms([L, R]); },
  car: r => { const T = 3, a = sec(T); for (let h = 1; h < 26; h++) { const f = 14 * h, g = (h % 2 ? .35 : 1) / Math.pow(h, .9) * (.6 + r() * .8), p = r() * TAU, m = Math.ceil(r() * 5) / T, q = r() * TAU; for (let i = 0; i < a.length; i++) { const t = i / SR; a[i] += Math.sin(TAU * f * t + p) * g * (1 + .3 * Math.sin(TAU * m * t + q)); } } filt(a, 'hp', 40); rms([a]); return rms([mix(a, rms([seam(filt(filt(loopNoise(T, r), 'lp', 1700), 'hp', 160))])[0], 1.7)]); },
  tram: r => { const T = 4, a = sec(T); for (const [f, g] of [[540, 1], [1080.5, .55], [1621, .5], [2160.25, .2], [2702, .25]]) for (let i = 0; i < a.length; i++) { const t = i / SR; a[i] += g * Math.sin(TAU * f * t + 1.2 * Math.sin(TAU * 1.25 * t) * f / 540) * (1 + .25 * Math.sin(TAU * .75 * t + f)); } rms([a], .045); mix(a, rms([seam(filt(filt(loopNoise(T, r), 'lp', 210), 'hp', 40))])[0], .9); return rms([mix(a, rms([seam(filt(loopNoise(T, r), 'bp', 900, .5))])[0], .5)]); },
  gong: r => { const p = [[1, 1, .5], [1.004, .6, .5], [2.02, .5, .3], [2.76, .4, .2], [4.1, .2, .08]], a = sec(1.6); mix(a, strike(784, p, 1.5, r)); return peak([mix(a, strike(784, p, 1.2, r), .9, .3)]); },
  horn: r => { const a = sec(.42); for (const f of [415, 522]) for (let h = 1; h < 12; h++) { const g = (h === 1 ? .5 : 1) / h; for (let i = 0; i < a.length; i++) a[i] += g * Math.sin(TAU * f * h * i / SR + h); } for (let i = 0; i < a.length; i++) a[i] *= Math.min(1, i / 500, (a.length - i) / 900); return peak([filt(a, 'bp', 1100, .5)]); },
  wings: r => { const T = 1.3, a = sec(T); for (let b = 0; b < 3; b++) for (let t = r() * .08; t < 1.05; t += .085 + r() * .02) { const n = filt(filt(white(1600, r), 'bp', 1100, .5), 'lp', 3200); for (let i = 0; i < n.length; i++) n[i] *= Math.sin(Math.PI * i / n.length) ** 2; mix(a, n, 1 - t * .85, t); } return peak([a]); },
  cup: r => peak([mix(strike(2870, [[1, 1, .09], [2.32, .6, .05], [3.1, .3, .03]], .5, r, .1), strike(3320, [[1, .8, .07], [2.3, .5, .04]], .3, r, .1), .5, .11)]),
};
export function bake(name, scale = 1) { let s = 7; for (const c of name) s = s * 31 + c.charCodeAt(0) | 0; return BAKE[name](mulberry(s), scale); }
export const BAKED = Object.keys(BAKE);
// recordings: a loop's last half second is blended into its first, which also hides the padding every mp3 carries
const LOOPS = { sea: 'sea', traffic: 'traffic', crowd: 'crowd', birds: 'birds' }, CALLS = { gull1: [.1, .66], gull2: [.94, .68], gull3: [1.8, .8], gull4: [2.78, .9], gull5: [3.86, .95], bird1: [4.99, .34], bird2: [5.51, .34], bird3: [6.03, .34] };
export function prepare(name, ch) {
  if (LOOPS[name]) { const e = Math.round(.06 * SR); return [[name, rms(ch.map(c => seam(c.subarray(e, c.length - e))))]]; }
  return Object.entries(CALLS).map(([k, [t, d]]) => [k, peak([ch[0].slice(Math.round((t - .02) * SR), Math.round((t + d + .1) * SR))])]);
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = e => { const send = (n, ch) => self.postMessage([n, ch], ch.map(c => c.buffer)); if (e.data.name) for (const [n, ch] of prepare(e.data.name, e.data.ch)) send(n, ch); else for (const n of BAKED) send(n, bake(n, e.data.scale)); };
