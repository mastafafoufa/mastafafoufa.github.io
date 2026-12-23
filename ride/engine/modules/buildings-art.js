// The facade atlas: 18 groups of 4 cells, each cell one bay wide and one floor high, painted here pixel by pixel (no image files).
// Two array textures. A: R light, G wall colour, B second colour (shutters, dado), A glass; what is left over is the trim colour.
//                     B: RG normal, B depth behind the wall face (1 = 0.4 m), A how open to the sky.
import * as THREE from 'three';
import { pixels } from '../pixels.js';
export const CELL = { deco: 0, french: 1, strip: 2, band: 3, loggia: 4, win: 5, curtain: 6, medina: 7, arched: 8, shop: 9, arcade: 10, medinaGround: 11, plainGround: 12, mosque: 13, rear: 14, industrial: 15, frieze: 16, bare: 17 };
export const BLANK = 30, DEPTH = .4;
const WALL = 0, ACC = 1, TRIM = 2, GLASS = 3, FACE = .12;

export function facadeAtlas(S) {
  const N = 72, P = S * S, A = new Uint8Array(N * P * 4), B = new Uint8Array(N * P * 4), L = new Float32Array(P), M = new Uint8Array(P), D = new Float32Array(P), T = new Float32Array(P), Q = new Float32Array(P);
  const px = v => Math.max(0, Math.min(S, Math.round(v * S)));
  const r = (u0, v0, u1, v1, m, l, d) => { const a = px(u0), b = px(u1); for (let y = px(v0), e = px(v1); y < e; y++) { const o = y * S; L.fill(l, o + a, o + b); M.fill(m, o + a, o + b); D.fill(d, o + a, o + b); } };
  // an opening with a round head; hs > 0 pinches it into a horseshoe
  const arch = (c, v0, w, vs, m, l, d, hs = 0) => { const R = w / 2 * (1 + hs), cy = vs + (hs ? R * .45 : 0); r(c - w / 2, v0, c + w / 2, vs, m, l, d);
    for (let y = px(vs - .001); y < px(cy + R); y++) { const q = R * R - ((y + .5) / S - cy) ** 2; if (q > 0) r(c - Math.sqrt(q), y / S, c + Math.sqrt(q), (y + 1) / S, m, l, d); } };
  const disc = (c, v, R, m, l, d) => { for (let y = px(v - R); y < px(v + R); y++) { const q = R * R - ((y + .5) / S - v) ** 2; if (q > 0) r(c - Math.sqrt(q), y / S, c + Math.sqrt(q), (y + 1) / S, m, l, d); } };
  const slats = (u0, v0, u1, v1, n, m, l, d, k = .3) => { const h = (v1 - v0) / n; for (let i = 0; i < n; i++) { r(u0, v0 + i * h, u1, v0 + (i + .5) * h, m, l * (1 - k), d + .05); r(u0, v0 + (i + .5) * h, u1, v0 + (i + 1) * h, m, l, d); } };
  const glass = (u0, v0, u1, v1, d, cols = 2, rows = 1, veil = .15, f = .014) => { r(u0, v0, u1, v1, GLASS, .05, d); if (veil) { r(u0, v0, u0 + (u1 - u0) * veil, v1, GLASS, .75, d); r(u1 - (u1 - u0) * veil, v0, u1, v1, GLASS, .7, d); }
    for (let i = 0; i <= cols; i++) { const u = u0 + (u1 - u0) * i / cols, w = i && i < cols ? f : f * 1.4; r(Math.max(u0, u - w), v0, Math.min(u1, u + w), v1, TRIM, .95, d - .1); } for (let i = 0; i <= rows; i++) { const v = v0 + (v1 - v0) * i / rows; r(u0, Math.max(v0, v - f), u1, Math.min(v1, v + f), TRIM, .95, d - .1); } };
  const bars = (u0, v0, u1, v1, n, d, m = TRIM, l = .5) => { for (let i = 0; i < n; i++) { const u = u0 + (u1 - u0) * (i + .5) / n; r(u - .006, v0, u + .006, v1, m, l, d); } r(u0, v0, u1, v0 + .014, m, l, d); r(u0, v1 - .014, u1, v1, m, l, d); };
  const sill = (u0, u1, v) => { r(u0 + .02, v - .06, u1 - .02, v, WALL, .86, FACE); r(u0, v, u1, v + .035, WALL, 1.06, 0); };
  const plinth = () => r(0, 0, 1, .1, WALL, .82, .06);
  const door = (c, w, h, m, l, d) => { r(c - w / 2, 0, c + w / 2, h, m, l, d); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const u = c + s * w * .24, v = h * (.18 + .3 * i); r(u - w * .17, v - h * .11, u + w * .17, v + h * .11, m, l * .7, d + .06); r(u - w * .14, v - h * .085, u + w * .14, v + h * .085, m, l * 1.05, d + .02); } r(c - .006, 0, c + .006, h, m, l * .35, d + .1); };
  const shopFrame = () => { r(0, .76, 1, .95, WALL, 1, .04); r(0, .74, 1, .76, WALL, .8, .1); r(0, .95, 1, .975, WALL, 1.07, 0); r(0, 0, .055, .76, WALL, .97, .02); r(.945, 0, 1, .76, WALL, .97, .02); r(0, 0, .055, .16, WALL, .7, 0); r(.945, 0, 1, .16, WALL, .7, 0); };
  const dado = () => { r(0, 0, 1, .33, ACC, .9, .09); r(0, .33, 1, .345, ACC, .6, .07); };
  const paint = [
    // 0 deco windows
    () => { r(.27, .14, .73, .92, WALL, 1.05, .03); glass(.325, .19, .675, .87, .55, 2, 3); sill(.25, .75, .14); for (const u of [.12, .69]) slats(u, .19, u + .19, .87, 17, ACC, 1, .03); },
    () => { r(.27, .14, .73, .92, WALL, 1.05, .03); slats(.325, .19, .675, .87, 17, ACC, 1, .32); r(.494, .19, .506, .87, ACC, .4, .4); sill(.25, .75, .14); },
    () => { r(.27, .14, .73, .92, WALL, 1.05, .03); glass(.325, .19, .675, .87, .55, 2, 2, .3); slats(.325, .5, .675, .87, 14, ACC, 1, .36, .2); sill(.25, .75, .14); },
    () => { r(.27, .14, .73, .92, WALL, 1.05, .03); glass(.325, .19, .675, .87, .55, 2, 3, .38); sill(.25, .75, .14); r(.27, .92, .73, .95, WALL, 1.08, 0); },
    // 1 french windows behind a balcony
    () => { r(.2, 0, .8, .85, WALL, 1.04, .04); glass(.25, .02, .75, .8, .6, 2, 3); for (const u of [.05, .75]) slats(u, .02, u + .2, .8, 19, ACC, 1, .03); },
    () => { r(.2, 0, .8, .85, WALL, 1.04, .04); slats(.25, .02, .75, .8, 20, ACC, 1, .36); r(.494, .02, .506, .8, ACC, .4, .42); },
    () => { r(.2, 0, .8, .85, WALL, 1.04, .04); glass(.25, .02, .75, .8, .6, 2, 2, .25); slats(.25, .42, .75, .8, 14, ACC, 1, .38, .2); },
    () => { r(.12, 0, .88, .85, WALL, 1.03, .04); glass(.16, .02, .84, .8, .6, 4, 2, .1); },
    // 2 tall strips running through the floors
    () => { r(.24, 0, .76, 1, WALL, .96, .4); glass(.29, .3, .71, .92, .75, 2, 2); r(.27, .24, .73, .3, WALL, 1.05, .3); r(.29, .02, .71, .21, ACC, .95, .46); for (let i = 0; i < 5; i++) r(.3 + i * .09, .03, .335 + i * .09, .2, WALL, .95, .3); for (const u of [.06, .13, .85, .92]) r(u, 0, u + .02, 1, WALL, .82, .2); },
    () => { r(.24, 0, .76, 1, WALL, .96, .4); slats(.29, .3, .71, .92, 15, ACC, 1, .62); r(.27, .24, .73, .3, WALL, 1.05, .3); r(.29, .02, .71, .21, ACC, .95, .46); for (let i = 0; i < 5; i++) r(.3 + i * .09, .03, .335 + i * .09, .2, WALL, .95, .3); for (const u of [.06, .13, .85, .92]) r(u, 0, u + .02, 1, WALL, .82, .2); },
    () => { r(.24, 0, .76, 1, WALL, .96, .4); glass(.29, .3, .71, .92, .75, 2, 2, .3); slats(.29, .62, .71, .92, 9, ACC, 1, .6); r(.27, .24, .73, .3, WALL, 1.05, .3); r(.29, .02, .71, .21, ACC, .95, .46); for (let i = 0; i < 5; i++) r(.3 + i * .09, .03, .335 + i * .09, .2, WALL, .95, .3); for (const u of [.06, .13, .85, .92]) r(u, 0, u + .02, 1, WALL, .82, .2); },
    () => { r(.24, 0, .76, 1, WALL, .96, .4); glass(.29, .3, .71, .92, .75, 3, 1, 0); r(.27, .24, .73, .3, WALL, 1.05, .3); r(.29, .02, .71, .21, ACC, .95, .46); for (let i = 0; i < 5; i++) r(.3 + i * .09, .03, .335 + i * .09, .2, WALL, .95, .3); for (const u of [.06, .13, .85, .92]) r(u, 0, u + .02, 1, WALL, .82, .2); },
    // 3 window bands
    () => { r(0, .26, 1, .3, WALL, 1.06, 0); glass(0, .3, 1, .84, .38, 4, 1, 0); r(0, .84, 1, .87, WALL, .9, .06); },
    () => { r(0, .26, 1, .3, WALL, 1.06, 0); glass(0, .3, 1, .84, .38, 4, 1, .2); r(.02, .55, .48, .83, GLASS, .85, .38); r(0, .84, 1, .87, WALL, .9, .06); },
    () => { r(0, .26, 1, .3, WALL, 1.06, 0); glass(0, .3, 1, .84, .38, 4, 1, 0); slats(.5, .3, .99, .84, 14, ACC, 1, .3, .18); r(0, .84, 1, .87, WALL, .9, .06); },
    () => { r(0, .26, 1, .3, WALL, 1.06, 0); glass(0, .3, 1, .84, .38, 4, 1, 0); r(.27, .4, .73, .83, GLASS, .6, .38); r(0, .84, 1, .87, WALL, .9, .06); },
    // 4 recessed balconies
    ...[0, 1, 2, 3].map(k => () => { r(.05, 0, .95, .9, WALL, .7, 1); r(.05, .8, .95, .9, WALL, .5, .9); if (k === 1) slats(.16, .02, .7, .74, 18, ACC, .85, .95, .2); else glass(.16, .02, .74, .74, 1, k === 2 ? 3 : 2, 1, k === 3 ? .4 : .12);
      if (k === 2) bars(.05, .02, .95, .32, 22, .06); else { r(.05, 0, .95, .3, WALL, 1, .06); r(.05, .3, .95, .33, WALL, 1.07, 0); } if (k === 3) for (let i = 0; i < 5; i++) r(.2 + i * .13, .33 - .02 * (i % 2), .3 + i * .13, .55 - .05 * (i % 3), i % 2 ? WALL : ACC, 1, .5); }),
    // 5 plain modern windows
    () => { r(.19, .27, .81, .87, WALL, 1.03, .06); glass(.22, .3, .78, .84, .45, 2, 1, .12); sill(.18, .82, .26); },
    () => { r(.19, .27, .81, .87, WALL, 1.03, .06); slats(.22, .3, .78, .84, 16, ACC, 1, .32, .18); sill(.18, .82, .26); },
    () => { r(.19, .27, .81, .87, WALL, 1.03, .06); glass(.22, .3, .78, .84, .45, 2, 1, .1); slats(.22, .62, .78, .84, 7, ACC, 1, .34, .18); sill(.18, .82, .26); },
    () => { r(.19, .27, .81, .87, WALL, 1.03, .06); glass(.22, .3, .78, .84, .45, 2, 1, .42); sill(.18, .82, .26); },
    // 6 curtain wall
    ...[0, 1, 2, 3].map(k => () => { glass(0, 0, 1, 1, .2, 3, 1, 0, .009); r(.01, .01, .99, .24, GLASS, .3, .18); r(0, .24, 1, .255, TRIM, .9, .08); if (k) r(.34 * (k - 1) + .015, .4 + .1 * k, .34 * k - .015, .98, GLASS, .55, .2); for (const u of [.333, .667]) r(u - .008, 0, u + .008, 1, TRIM, .9, .08); }),
    // 7 medina: few, small
    () => { r(.36, .4, .64, .82, WALL, 1.04, .05); glass(.39, .43, .61, .79, .6, 2, 2, .2); bars(.38, .42, .62, .8, 6, .06, TRIM, .35); },
    () => { r(.29, .24, .71, .88, WALL, 1.04, .05); slats(.34, .3, .66, .84, 13, ACC, 1, .25); r(.493, .3, .507, .84, ACC, .4, .34); r(.27, .88, .73, .92, WALL, 1.07, 0); sill(.27, .73, .24); },
    () => { },
    () => { r(.45, .55, .56, .72, WALL, .3, .8); r(.43, .53, .58, .55, WALL, 1.05, .04); },
    // 8 arched windows (villas, public buildings)
    () => { arch(.5, .16, .48, .62, WALL, 1.06, .02); glass(.32, .2, .68, .62, .6, 2, 2); arch(.5, .62, .36, .62, GLASS, .06, .6); r(.488, .2, .512, .8, TRIM, .95, .48); sill(.24, .76, .15); },
    () => { r(.22, .18, .78, .88, WALL, 1.05, .04); glass(.28, .23, .72, .83, .5, 2, 2, .2); sill(.2, .8, .17); for (const u of [.08, .72]) slats(u, .23, u + .2, .83, 15, ACC, 1, .03); },
    () => { arch(.5, .16, .48, .62, WALL, 1.06, .02); arch(.5, .2, .36, .62, ACC, .9, .4); slats(.32, .2, .68, .62, 11, ACC, 1, .36); sill(.24, .76, .15); },
    () => { r(.22, .18, .78, .88, WALL, 1.05, .04); glass(.28, .23, .72, .83, .5, 3, 2, .1); bars(.27, .22, .73, .84, 9, .08, TRIM, .4); sill(.2, .8, .17); },
    // 9 shopfronts, a plain band above for the signs
    () => { shopFrame(); slats(.055, 0, .945, .74, 30, TRIM, 1, .4, .25); r(.055, 0, .945, .03, TRIM, .6, .34); },
    () => { shopFrame(); r(.055, 0, .945, .74, TRIM, .8, .5); glass(.08, .13, .62, .72, .75, 2, 1, 0); glass(.65, .01, .92, .72, .85, 1, 1, 0); r(.1, .14, .6, .3, GLASS, .4, .75); },
    () => { shopFrame(); r(.055, 0, .945, .74, WALL, .2, 1); glass(.1, .0, .9, .5, 1, 3, 1, 0); slats(.055, .46, .945, .74, 12, TRIM, 1, .4, .25); },
    () => { shopFrame(); slats(.055, 0, .945, .74, 30, ACC, .95, .4, .25); r(.055, 0, .945, .03, ACC, .6, .34); },
    // 10 arcades
    ...[0, 1, 2, 3].map(k => () => { r(0, .93, 1, .96, WALL, 1.07, 0); arch(.5, 0, .84, .5, WALL, 1.05, .03); arch(.5, 0, .76, .5, WALL, .34, 1); if (k === 1) slats(.14, 0, .86, .62, 25, TRIM, .7, .95, .25); else if (k === 2) { door(.5, .4, .62, ACC, .6, .9); } else { glass(.16, .1, .84, .62, 1, 3, 1, 0); r(.18, .12, .82, .28, GLASS, .3, 1); } r(0, 0, .08, .12, WALL, .75, 0); r(.92, 0, 1, .12, WALL, .75, 0); }),
    // 11 medina street level, painted dado
    () => { dado(); arch(.5, 0, .5, .52, WALL, 1.06, .02); arch(.5, 0, .4, .52, TRIM, .8, .4); door(.5, .36, .56, TRIM, 1, .4); for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) r(.35 + i * .068, .08 + j * .13, .365 + i * .068, .095 + j * .13, TRIM, 1.25, .34); },
    () => { dado(); r(.16, 0, .84, .74, WALL, 1.03, .06); slats(.2, 0, .8, .7, 28, ACC, .8, .3, .25); },
    () => { dado(); r(.36, .5, .64, .8, WALL, 1.05, .04); glass(.39, .53, .61, .77, .55, 2, 1, .2); bars(.37, .51, .63, .79, 7, .02, TRIM, .35); },
    () => dado(),
    // 12 plain street level
    () => { plinth(); r(.22, .3, .78, .8, WALL, 1.04, .04); glass(.27, .34, .73, .76, .5, 2, 1, .3); bars(.25, .32, .75, .78, 11, .04, TRIM, .5); },
    () => { plinth(); r(.24, 0, .76, .84, WALL, 1.05, 0); r(.3, 0, .7, .78, TRIM, .5, .5); glass(.31, .6, .69, .77, .55, 3, 1, 0); door(.5, .36, .58, TRIM, .9, .45); r(.2, .86, .8, .9, WALL, 1.08, 0); },
    () => plinth(),
    () => { plinth(); slats(.12, 0, .88, .7, 26, TRIM, .95, .35, .2); r(.1, .7, .9, .74, WALL, 1.05, .02); },
    // 13 mosque: horseshoe window, blind niche, door, lattice for the minaret
    () => { r(.2, .12, .8, .95, WALL, 1.05, .05); arch(.5, .2, .3, .52, ACC, .8, .3, .2); arch(.5, .22, .22, .52, GLASS, .1, .6, .2); },
    () => { r(.2, .12, .8, .95, WALL, .96, .2); arch(.5, .2, .34, .52, WALL, 1.05, .1, .2); arch(.5, .2, .24, .52, WALL, .7, .5, .2); },
    () => { r(.12, 0, .88, .96, WALL, 1.05, .03); for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) r(.165 + i * .075, .86 + j * .04, .23 + i * .075, .893 + j * .04, (i + j) % 2 ? ACC : WALL, .9, .06); arch(.5, 0, .54, .5, ACC, .9, .1, .14); arch(.5, 0, .44, .5, TRIM, .7, .5, .14); door(.5, .4, .56, TRIM, 1, .45); },
    () => { r(.08, .04, .92, .96, WALL, .72, .45); for (let i = -6; i < 7; i++) for (let t = 0; t < 60; t++) for (const s of [-1, 1]) { const v = .05 + t * .015, u = .5 + i * .2 + s * (Math.abs(((v * 5) % 2) - 1) * .2 - .1); if (u > .09 && u < .9) r(u - .012, v, u + .022, v + .018, WALL, 1.05, .1); } },
    // 14 backs and courtyards
    () => { r(.34, .4, .66, .82, WALL, 1.02, .08); glass(.36, .42, .64, .8, .45, 2, 1, .2); },
    () => { r(.16, .42, .3, .8, WALL, .5, .5); glass(.17, .43, .29, .79, .5, 1, 1, .3); r(.52, .32, .86, .82, WALL, 1.02, .08); slats(.54, .34, .84, .8, 13, ACC, .95, .3, .18); },
    () => { },
    () => { r(.3, .32, .72, .82, WALL, 1.02, .08); glass(.32, .34, .7, .8, .45, 2, 1, .35); slats(.32, .6, .7, .8, 6, ACC, .95, .34, .18); },
    // 15 sheds
    () => { r(.05, .7, .95, .9, WALL, .9, .1); glass(.06, .71, .94, .89, .3, 6, 1, 0); },
    () => { slats(.1, 0, .9, .74, 24, ACC, .9, .3, .2); r(.08, .74, .92, .78, WALL, 1.05, 0); },
    () => { for (let i = 0; i < 16; i++) r(i / 16, 0, (i + .5) / 16, 1, WALL, .9, .16); },
    () => { r(.05, .7, .95, .9, WALL, .9, .1); slats(.06, .71, .94, .89, 5, TRIM, .8, .2); },
    // 16 carved friezes along the top of Art Deco fronts, each about a metre wide
    () => { r(0, 0, 1, .14, WALL, 1.05, 0); r(0, .82, 1, 1, WALL, 1.05, 0); r(0, .14, 1, .82, WALL, .85, .4); for (const [w, l, d] of [[.36, 1, .05], [.26, .75, .3], [.16, 1.05, .02]]) disc(.5, .48, w, WALL, l, d); for (let i = 0; i < 8; i++) disc(.5 + .21 * Math.cos(i * .785), .48 + .21 * Math.sin(i * .785), .075, WALL, 1.08, 0); for (const u of [0, .94]) r(u, .14, u + .06, .82, WALL, 1, .05); },
    () => { r(0, 0, 1, .12, WALL, 1.05, 0); r(0, .84, 1, 1, WALL, 1.05, 0); r(0, .12, 1, .84, WALL, .82, .42); for (let i = 0; i < 90; i++) { const u = i / 90, z = Math.abs(((u * 4) % 2) - 1); r(u, .2 + z * .3, u + .012, .34 + z * .3, WALL, 1.05, .04); r(u, .44 + z * .3, u + .012, .5 + z * .3, WALL, .98, .12); } },
    () => { r(0, 0, 1, .12, WALL, 1.05, 0); r(0, .84, 1, 1, WALL, 1.05, 0); for (let i = 0; i < 9; i++) { r(i / 9, .12, (i + .5) / 9, .84, WALL, .8, .4); arch((i + .25) / 9, .12, .045, .7, WALL, .8, .4); } },
    () => { r(0, 0, 1, .12, WALL, 1.05, 0); r(0, .84, 1, 1, WALL, 1.05, 0); r(0, .12, 1, .84, WALL, .85, .36); for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const t = k / 5; for (let a = 0; a < 40; a++) { const q = a / 40 * 1.57; const R = .12 + t * .36; r(.5 + s * R * Math.cos(q) - .012, .14 + R * 1.25 * Math.sin(q), .5 + s * R * Math.cos(q) + .02, .165 + R * 1.25 * Math.sin(q), WALL, 1.06, .04); } } disc(.5, .16, .1, WALL, 1.08, 0); },
    // 17 deco windows whose shutters are real leaves near the rider
    ...[.12, .3, .2, 0].map((veil, k) => () => { r(.27, .14, .73, .92, WALL, 1.05, .03); glass(.325, .19, .675, .87, .55, 2, k === 1 ? 2 : 3, veil); if (k === 2) slats(.325, .64, .675, .87, 8, ACC, .9, .36, .2); r(.25, .92, .75, .955, WALL, 1.08, 0); sill(.25, .75, .14); r(.44, .955, .56, .985, WALL, 1.06, 0); }),
  ];
  const blur = (src, dst, R) => { for (let y = 0; y < S; y++) { let s = src[y * S] * R; for (let k = 0; k <= R; k++) s += src[y * S + Math.min(S - 1, k)]; for (let x = 0; x < S; x++) { dst[y * S + x] = s / (2 * R + 1); s += src[y * S + Math.min(S - 1, x + R + 1)] - src[y * S + Math.max(0, x - R)]; } } };
  const blurV = (src, dst, R) => { for (let x = 0; x < S; x++) { let s = src[x] * R; for (let k = 0; k <= R; k++) s += src[Math.min(S - 1, k) * S + x]; for (let y = 0; y < S; y++) { dst[y * S + x] = s / (2 * R + 1); s += src[Math.min(S - 1, y + R + 1) * S + x] - src[Math.max(0, y - R) * S + x]; } } };
  const R = Math.round(S * .045), slope = S * DEPTH / 3.2 * .5;
  for (let n = 0; n < N; n++) {
    L.fill(1); M.fill(WALL); D.fill(FACE); paint[n](); blur(D, T, R); blurV(T, Q, R);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, o = (n * P + i) * 4, m = M[i]; A[o] = Math.min(255, Math.sqrt(Math.max(0, L[i]) / 1.3) * 255); A[o + 1] = m === WALL ? 255 : 0; A[o + 2] = m === ACC ? 255 : 0; A[o + 3] = m === GLASS ? 255 : 0;
      const gx = (D[y * S + Math.min(S - 1, x + 1)] - D[y * S + Math.max(0, x - 1)]) * slope, gy = (D[Math.min(S - 1, y + 1) * S + x] - D[Math.max(0, y - 1) * S + x]) * slope, k = 127 / Math.sqrt(gx * gx + gy * gy + 1);
      B[o] = 128 + gx * k; B[o + 1] = 128 + gy * k; B[o + 2] = D[i] * 255; B[o + 3] = 255 * Math.max(.25, Math.min(1, 1 - (D[i] - Q[i]) * 1.5));
    }
  }
  const tex = d => { const t = new THREE.DataArrayTexture(d, S, S, N); t.format = THREE.RGBAFormat; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
  return { a: tex(A), b: tex(B) };
}
// The render on the walls: RG slope of the grain, B stains, A flaked paint. A soft stand-in first, the photographed one (assets/buildings/render.webp) as soon as the ride has started.
function repeat(d, S) { const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; }
export function softRender(S = 128) {
  const d = new Uint8Array(S * S * 4), lat = (n, m, s) => { const g = new Float32Array(n * m); let a = s; for (let i = 0; i < n * m; i++) { a = (a * 16807) % 2147483647; g[i] = a / 2147483647; } return (x, y) => { x *= n; y *= m; const i = Math.floor(x), j = Math.floor(y), f = x - i, h = y - j, u = f * f * (3 - 2 * f), v = h * h * (3 - 2 * h), q = (a, b) => g[(b % m) * n + (a % n)]; return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v; }; };
  const a = lat(5, 5, 11), b = lat(13, 13, 23), c = lat(32, 5, 41);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S, v = y / S, o = (y * S + x) * 4; d[o] = d[o + 1] = 128; d[o + 2] = 255 * (a(u, v) * .4 + b(u, v) * .3 + c(u, v) * .3); d[o + 3] = 0; }
  return repeat(d, S);
}
export const photoRender = async (url, S) => repeat((await pixels(url, S)).data, S);
