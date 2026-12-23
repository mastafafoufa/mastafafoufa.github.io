// The ground: streets, pavements, parks, quays, kerbs and rails.
// The whole city is two batched meshes (one draw call each): 'ground' reaches the horizon, 'edges' (kerbs, gutters, rails) only the near streets.
// All surfaces share one texture array baked by assets/ground/make.py; the shader picks and mixes layers from the world position.
import * as THREE from 'three';
import { hash } from '../lib.js';
import { inRing, fetchOnce } from '../world.js';
import { spare } from '../level.js';
import { pixels } from '../pixels.js';

const LAYERS = 14, U = .005;                          // positions are stored as 16 bit steps of 5 mm from the tile's middle, or coarser ones where something reaches too far
const QUAY = 12, SLOPE = 13;                          // extra kinds after the world's own surfaces
// Places the map data does not tell apart. pale: circles of patterned stone; port: bare concrete; town: circle where open ground is paved.
const PLACES = { casablanca: { town: [180, 160, 900], pale: [[-1285, -1430, 235], [-1190, -1180, 90]], port: [150, -1360, 180, -670, 520, -455, 1800, -470, 1800, -2100, 600, -2100] } };

// ---------- shared with markings.js ----------
const atlas = { value: null };                        // the uniform itself, so the sharper set can replace the first one everywhere
let loading;
const picture = (ctx, name) => fetchOnce(new URL('assets/ground/' + name, ctx.engine)).then(r => { if (!r.ok) throw new Error(r.status + ' ' + r.url); return r.arrayBuffer(); }).then(b => createImageBitmap(new Blob([b]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }));
function arrayTexture(ctx, n, data = new Uint8Array(n * n * 4 * LAYERS)) {
  const t = new THREE.DataArrayTexture(data, n, n, LAYERS);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = { low: 2 }[ctx.quality.level] || 8; t.needsUpdate = true; return t;
}
const copier = (img, t) => { const n = img.width, c = Object.assign(document.createElement('canvas'), { width: n, height: n }), g = c.getContext('2d', { willReadFrequently: true }); return l => { g.drawImage(img, 0, -l * n); t.image.data.set(g.getImageData(0, 0, n, n).data, l * n * n * 4); }; };
export const groundAtlas = ctx => loading ||= (async () => {
  const img = await picture(ctx, 'surfaces.webp'), t = arrayTexture(ctx, img.width), copy = copier(img, t); for (let l = 0; l < LAYERS; l++) copy(l); img.close(); atlas.value = spare(ctx, t);
  if (ctx.quality.level === 'high' && !ctx.mobile) ctx.events.on('done', () => sharpen(ctx).catch(e => console.warn('ground: keeping the small textures', e)));
  return atlas;
})();
// Twice the detail once the ride has started: unpacked in a worker, then one layer per picture (shaders.js), so nothing stutters.
async function sharpen(ctx) {
  const { width, data } = await pixels(new URL('assets/ground/surfaces-hd.webp', ctx.engine)); await ctx.calm(); const t = await ctx.upload(arrayTexture(ctx, width, data)), old = atlas.value;
  atlas.value = t; await new Promise(requestAnimationFrame); old.dispose();
}

// One BatchedMesh fed tile by tile: everything in it is a single draw call, tiles outside the view are skipped.
export function tileBatch(ctx, { name, radius, material, verts, index, build, order = 0, wait }) {
  const mesh = new THREE.BatchedMesh(ctx.world.tiles.length + 2, verts, index, material), ids = new Map(), m = new THREE.Matrix4(); let nv = 0, ni = 0;
  mesh.name = name; mesh.receiveShadow = true; mesh.sortObjects = false; mesh.renderOrder = order; mesh.frustumCulled = false; ctx.scene.add(mesh);
  const add = (geo, x, z) => {
    const s = geo.userData.unit;
    const v = geo.attributes.position.count, i = geo.index.count;
    if (nv + v > verts || ni + i > index) { while (nv + v > verts) verts = Math.ceil(verts * 1.6); while (ni + i > index) index = Math.ceil(index * 1.6); mesh.setGeometrySize(verts, index); }
    nv += v; ni += i; const id = mesh.addInstance(mesh.addGeometry(geo)); mesh.setMatrixAt(id, m.makeScale(s, U, s).setPosition(x, 0, z)); return id;
  };
  const show = (tile, on) => { const i = ids.get(tile); if (i >= 0) mesh.setVisibleAt(i, on); };
  ctx.stream.add({ name, radius, wait, build(tile) { if (ids.has(tile)) show(tile, true); else { const g = build(tile); ids.set(tile, g ? add(g, tile.cx, tile.cz) : -1); } return null; }, drop(tile) { show(tile, false); } });
  return { mesh, add };
}
// P: x, y, z, 0 in metres from the tile's middle.
export function geometry(P, A, I, name, Type, normals) {
  let far = 0; for (let i = 0; i < P.length; i += 4) far = Math.max(far, Math.abs(P[i]), Math.abs(P[i + 2])); const unit = Math.max(U, far / 32700);      // a long kerb or lane may start 200 m away
  P = P.map((v, i) => Math.round(v / (i % 4 === 1 ? U : unit)));
  const g = new THREE.BufferGeometry(); g.userData.unit = unit; g.setAttribute('position', new THREE.BufferAttribute(Int16Array.from(P), 4)); g.setAttribute(name, new THREE.BufferAttribute(Type.from(A), 4));
  if (normals) g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(normals), 4, true)); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(I), 1)); return g;
}

// Roundabouts: rings of one-way streets, always turning left. [{x, z, r, edges}]
let rounds;
export function roundabouts(world) {
  if (rounds) return rounds; rounds = []; const { edges } = world.streets, out = new Map(), seen = new Set();
  const dir = (p, end) => { const i = end ? p.length - 4 : 0; return Math.atan2(p[i + 2] - p[i], p[i + 3] - p[i + 1]); };
  edges.forEach((e, i) => { if (e[4] && e[2] < 6) { if (!out.has(e[0])) out.set(e[0], []); out.get(e[0]).push(i); } });
  for (let s = 0; s < edges.length; s++) {
    if (!edges[s][4] || edges[s][2] > 5 || seen.has(s)) continue; const ring = [s]; let e = edges[s], ok = false;
    for (let k = 0; k < 24; k++) {
      if (e[1] === edges[s][0]) { ok = true; break; }
      const a = dir(e[8], 1); let best = null; for (const i of out.get(e[1]) || []) { let t = dir(edges[i][8], 0) - a; t = Math.atan2(Math.sin(t), Math.cos(t)); if (t > -.35 && t < 1.4 && (!best || t > best[0])) best = [t, i]; }
      if (!best) break; ring.push(best[1]); e = edges[best[1]];
    }
    if (!ok) continue; const p = ring.flatMap(i => { const q = edges[i][8], o = []; for (let k = 0; k + 3 < q.length; k += 2) o.push([q[k], q[k + 1]]); return o; });
    const x = p.reduce((a, q) => a + q[0], 0) / p.length, z = p.reduce((a, q) => a + q[1], 0) / p.length, d = p.map(q => Math.hypot(q[0] - x, q[1] - z)), r = d.reduce((a, b) => a + b, 0) / d.length;
    if (r < 5 || r > 60 || d.some(v => Math.abs(v - r) > r * .4)) continue; ring.forEach(i => seen.add(i)); if (!rounds.some(o => Math.hypot(o.x - x, o.z - z) < r)) rounds.push({ x, z, r, edges: ring });
  }
  return rounds;
}

// ---------- zones: r = pale patterned stone, g = old town, b = port. One texel per 8 m ----------
function zones(ctx) {
  const w = ctx.world, C = 8, W = Math.ceil(w.w / C), H = Math.ceil(w.h / C), sea = new Float32Array(W * H), px = new Uint8Array(W * H * 4), P = PLACES[w.meta.id] || { pale: [], port: [] }; 
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) sea[j * W + i] = w.raster[Math.min(w.h - 1, j * C + 4) * w.w + Math.min(w.w - 1, i * C + 4)] ? 1e6 : 0;
  const relax = (i, j, a, b, c) => { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < W && y < H) sea[j * W + i] = Math.min(sea[j * W + i], sea[y * W + x] + c * C); };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { relax(i, j, -1, 0, 1); relax(i, j, 0, -1, 1); relax(i, j, -1, -1, 1.41); relax(i, j, 1, -1, 1.41); }
  for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { relax(i, j, 1, 0, 1); relax(i, j, 0, 1, 1); relax(i, j, 1, 1, 1.41); relax(i, j, -1, 1, 1.41); }
  const soft = d => Math.max(0, Math.min(255, 128 + d * 4));      // 128 = the border, 4 steps per metre
  for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k += 4) {
    const x = w.x0 + (i + .5) * C, z = w.z0 + (j + .5) * C, port = inRing(P.port, x, z); let pale = port ? -99 : 62 - sea[j * W + i];
    for (const [a, b, r] of P.pale) pale = Math.max(pale, r - Math.hypot(x - a, z - b));
    px[k] = soft(pale); px[k + 1] = inRing(w.meta.oldTown, x, z) ? 255 : 0; px[k + 2] = port ? 255 : 0; px[k + 3] = P.town ? soft((P.town[2] - Math.hypot(x - P.town[0], z - P.town[1])) / 4) : 0;
  }
  const t = new THREE.DataTexture(px, W, H); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return { t, box: new THREE.Vector4(w.x0, w.z0, 1 / (W * C), 1 / (H * C)) };
}

// ---------- shader ----------
export const GLSL = /* glsl */`
  uniform highp sampler2DArray uG; varying vec3 vW; float rough_ = .95, bump_ = 0., metal_ = 0.;
  vec3 L(float l, vec2 p) { return texture(uG, vec3(p, l)).rgb; }
  vec3 N(vec2 p) { return sqrt(texture(uG, vec3(p, 11.)).rgb); }     // back to evenly spread 0..1
  float lum(vec3 c) { return dot(c, vec3(.3, .59, .11)); }
  // Relief: the height comes from the picture itself (joints and cracks are dark, stones are light). uv = turned world metres / size.
  vec3 relief(float l, vec2 uv, float size, vec2 turn, float amp, float away) {
    vec2 dx = dFdx(uv), dy = dFdy(uv), g = vec2(0.); const float e = 1. / 900.;
    if (amp > 0. && away < 45.) { float h = lum(textureGrad(uG, vec3(uv, l), dx, dy).rgb); g = clamp((vec2(lum(textureGrad(uG, vec3(uv + vec2(e, 0.), l), dx, dy).rgb), lum(textureGrad(uG, vec3(uv + vec2(0., e), l), dx, dy).rgb)) - h) * amp / (e * size), -1.2, 1.2) * smoothstep(45., 25., away); }
    return normalize(mat3(viewMatrix) * vec3(-turn.x * g.x + turn.y * g.y, 1., -turn.y * g.x - turn.x * g.y));
  }
`;
const STONE = /* glsl */`
  // Pale stone: star tiles up close, and a 24 m design of darker bands and great stars that still reads from far away.
  vec3 stone(vec2 W, float soft) {
    vec3 c = L(5., W / 4.) * .74; vec2 p = fract(W / 24.) * 24. - 12.; float w = fwidth(W.x) + fwidth(W.y), b = 11.3 - max(abs(p.x), abs(p.y)), d = min(max(abs(p.x), abs(p.y)) - 4.6, (abs(p.x) + abs(p.y)) * .7071 - 4.6);
    vec3 band = L(4., W / 3.2) * vec3(.74, .64, .54), inlay = L(4., W / 3.2) * vec3(.60, .66, .58); soft *= .75; c = mix(c, band, smoothstep(w, -w, b) * soft); c = mix(c, band, smoothstep(.45 + w, .45 - w, abs(d)) * soft); return mix(c, inlay, smoothstep(.22 + w, .22 - w, abs(d + 1.5)) * soft);
  }
`;
const GROUND = /* glsl */`
  int k = int(vS.x + .5); vec2 W = vW.xz; float sa = sin(vS.y * .0122718), ca = cos(vS.y * .0122718); vec2 R = mat2(ca, -sa, sa, ca) * W;
  vec3 n1 = N(W / 67.), n2 = N(W.yx / 291. + .37), c; vec2 ru = W, rt = vec2(1., 0.); float rl = 0., rs = 2.6; vec4 z = texture2D(uZ, (W - uB.xy) * uB.zw); float pale = smoothstep(.47, .53, z.r), away = length(vViewPosition);
  if (k == 0 || k == 5) {                                            // asphalt: fresh, worn and cracked stretches
    c = L(0., W / 2.6); float worn = smoothstep(.30, .52, n2.r * .5 + n1.b * .5), mud = smoothstep(.66, .74, n1.g * .72 + n2.b * .28 + z.g * .08 + (k == 5 ? .08 : 0.));
    #ifdef CHEAP
      c = mix(c, L(1., W / 11.), worn * .8);
    #else
      c = mix(c, L(1., W / 11.) * (.62 + .38 * c / .125), worn * .85);        // keep the fine stones under the skid marks
      c = mix(c, L(13., vec2(W.y, -W.x) / 3.3), mud);
    #endif
    c = mix(c, vec3(lum(c)), .7) * mix(1.12, 1.6, n1.r); c *= mix(vec3(.97, .99, 1.03), vec3(1.02, 1., .98), n2.g); rough_ = mix(.8, .95, max(mud, n1.r)); bump_ = .02; if (mud > .5) { rl = 13.; rs = 3.3; ru = vec2(W.y, -W.x); rt = vec2(0., 1.); }
  } else if (k == 1) { c = L(3., R / 2.) * mix(.78, 1.08, n1.r); c = mix(c, vec3(lum(c)), .3 * n2.g); c *= 1. - .25 * smoothstep(.55, .9, N(W / 23.).g); bump_ = .012; rl = 3.; rs = 2.; ru = R; rt = vec2(ca, sa); }
  else if (k == 2 || k == 4) {
    if (k == 4) c = L(4., W / 3.2);
    else if (z.g > .5) c = L(10., R / 3.) * .82;
    else c = vS.z < .5 ? L(2., R / 2.) : vS.z < 1.5 ? L(3., R / 2.) * vec3(.93, .97, 1.) : vS.z < 2.5 ? L(10., R / 4.) : L(4., R / 3.2) * .92;
    if (pale > 0.) c = mix(c, stone(W, 0.), pale);
    float dirty = smoothstep(.45, .9, n1.g); c *= mix(1.04, .72, dirty * (1. - .6 * pale) * (k == 4 ? .5 : 1.)) * mix(.92, 1.06, n2.b);
    #ifndef CHEAP
      if (away < 60.) { vec3 s = N(W / 7.); c *= 1. - .25 * smoothstep(.86, .93, s.g) - .12 * smoothstep(.5, .9, s.r); }        // spots, spills, footfall
    #endif
    bump_ = .012; if (k == 4) { rl = 4.; rs = 3.2; } else { ru = R; rt = vec2(ca, sa); rl = vS.z < .5 ? 2. : vS.z < 1.5 ? 3. : vS.z < 2.5 ? 10. : 4.; rs = vS.z < 1.5 ? 2. : vS.z < 2.5 ? 4. : 3.2; } if (pale > .5) { rl = 5.; rs = 4.; ru = W; rt = vec2(1., 0.); }
  } else if (k == 3) { c = mix(L(9., W / 3.) * vec3(1.12, 1.08, 1.02), stone(W, 0.), pale); bump_ = .02; rl = 9.; rs = 3.; }
  else if (k == 6) { c = vec3(.05, .22, .27) * mix(.8, 1.2, N(W / 9. + uT * .02).r); rough_ = .12; }
  else if (k == 7) { c = L(6., W / 2.) * mix(vec3(.85, 1.05, .8), vec3(1.2, 1.12, .8), n1.r); }
  else if (k == 8 || k == ${SLOPE}) { c = L(8., W / 3.) * mix(.86, 1.08, n1.r); c *= mix(.62, 1., smoothstep(-3.2, -1.2, vW.y)); bump_ = .03; rl = 8.; rs = 3.; }
  else if (k == 9) { c = mix(L(9., W / 3.), L(7., W / 3.), smoothstep(.6, .82, n1.r * .6 + n2.g * .4)) * mix(.84, 1.1, n1.g); bump_ = .02; rl = 9.; rs = 3.; }
  else if (k == 10) {                                                // park: lush, dry and bare patches
    float dry = smoothstep(.42, .78, n1.r * .5 + n2.b * .5), bare = smoothstep(.8, .93, n1.g * .7 + n1.b * .3);
    c = mix(L(6., W / 2.1) * mix(.82, 1.25, n1.b), L(7., W / 3.3), dry * .75); c = mix(c, L(9., W / 3.), bare * .85); c *= mix(.86, 1.12, N(W / 13.).g); bump_ = .05; rl = 6.; rs = 2.1;
  } else if (k == ${QUAY}) { float u = abs(dFdx(vW.x)) + abs(dFdy(vW.x)) > abs(dFdx(vW.z)) + abs(dFdy(vW.z)) ? W.x : W.y; c = L(10., vec2(u, vW.y) / 4.) * .75; c *= mix(vec3(.38, .42, .36), vec3(1.), smoothstep(-2.7, -1.6, vW.y + n1.g * .6)); c *= 1. - .4 * step(.985, fract(u / 6.)); }
  else {                                                             // inside the blocks: dust, old concrete, a little weed
    float town = smoothstep(.4, .6, z.a), slab = smoothstep(.45, .55, n1.g * .6 + n2.r * .4 + z.b * .5 + town * .16); c = mix(L(9., W / 3.) * mix(vec3(1.), vec3(.92, .96, 1.02), town), mix(L(10., W / 4.) * .92, L(4., W / 3.2) * .84, town), slab) * mix(.84, 1.08, n1.r);
    c = mix(c, L(7., W / 3.), .55 * smoothstep(.74, .9, n1.b) * (1. - z.b) * (1. - town)); if (pale > 0.) c = mix(c, stone(W, 1.) * mix(.9, 1.04, n1.r), pale); bump_ = .014; rl = 9.; rs = 3.; if (slab > .5) { rl = town > .5 ? 4. : 10.; rs = town > .5 ? 3.2 : 4.; } if (pale > .5) { rl = 5.; rs = 4.; }
  }
  diffuseColor.rgb = c;
`;
const EDGE = /* glsl */`
  int k = int(vE.z + .5); float u = vE.x * .02, v = vE.y * .001, s = vE.w; vec2 W = vW.xz; vec3 n1 = N(W / 67.), fine = N(W / 5.), c;
  if (k < 2) {                                                       // kerb stones, 1 m each, some painted
    float px = max(fwidth(u), .001), paint = 0.; vec3 col = vec3(.80, .50, .03);
    c = L(10., vec2(u * .5, (k == 0 ? vW.y : v * .16) + s * .137)) * mix(.82, 1.08, fract(sin(floor(u) * 12.9 + s) * 437.5));
    if (s > 199.5) { float t = clamp((abs(fract(u * .5) - .5) - .25) * 2. / px + .5, 0., 1.); col = mix(vec3(.60, .05, .04), vec3(.82, .80, .75), px > .7 ? .5 : t); paint = 1.; }
    else if (s > 99.5) paint = step(.52, fract(sin(floor(u / 14.) * 7.13 + s * 3.7) * 9137.3));
    paint *= smoothstep(.92, .62, fine.g * .7 + n1.r * .3); c = mix(c, col * (.7 + .3 * lum(c) / .42), paint * .94);
    c *= 1. - .55 * smoothstep(.488 - px * .5, .497, abs(fract(u) - .5)) * clamp(.03 / px, 0., 1.);
    if (k == 0) c *= mix(.5, 1., smoothstep(0., .08, vW.y)) * mix(.8, 1., fine.r); else c *= mix(1.06, .9, v);        // grime at the foot, a polished lip
  } else if (k == 3) { c = L(10., W / 3.) * mix(vec3(.34, .335, .33), vec3(.56, .545, .52), fine.r); c *= mix(.62, 1.05, smoothstep(0., .5, v)); }     // gutter
  else if (k == 2) {                                                 // grooved tram rail: seal, head, groove, lip, seal
    c = vec3(.10, .095, .09); float w = fwidth(v), steel = smoothstep(.20 - w, .20 + w, v) - smoothstep(.80 - w, .80 + w, v), groove = smoothstep(.50 - w, .50 + w, v) - smoothstep(.70 - w, .70 + w, v);
    c = mix(c, vec3(.62, .60, .57) * mix(.8, 1.1, fine.r), steel); c = mix(c, vec3(.02), groove * .95); float shine = steel * (1. - groove); rough_ = mix(.9, .28, shine); metal_ = shine * .75;
  } else {                                                           // railway: ballast, sleepers, two rails
    float x = abs(v - .5) * 3.2, w = fwidth(x), t = fract(u / .62), tw = fwidth(u / .62); c = L(9., W / 1.6) * vec3(.62, .60, .60) * mix(.8, 1.15, fine.g);
    float tie = smoothstep(.1, .11 + tw, t) * smoothstep(.53 + tw, .52, t) * smoothstep(1.3 + w, 1.3, x); c = mix(c, vec3(.42, .39, .35), mix(tie, .35 * step(x, 1.3), clamp(tw * 1.5, 0., 1.)));
    float r = 1. - smoothstep(.04, .04 + w, abs(x - .7535)); c = mix(c, vec3(.42, .36, .32), r); rough_ = mix(.95, .4, r); metal_ = r * .6;
  }
  diffuseColor.rgb = c;
`;
// A standard material whose colour, roughness and relief come from `body`. attr: name of the vec4 attribute it reads.
export const surface = (ctx, uniforms, attr, varying, head, body, normals, o = {}) => {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, ...o }), cheap = ctx.quality.level === 'low', flat = varying.startsWith('flat');
  m.customProgramCacheKey = () => 'ground-' + attr + cheap;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms); const name = varying.split(' ').pop();
    s.vertexShader = `attribute vec4 ${attr}; ${varying}; varying vec3 vW;\n` + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 w_ = vec4(transformed, 1.);
      #ifdef USE_BATCHING
        w_ = batchingMatrix * w_;
      #endif
      vW = w_.xyz; ${name} = ${attr};`);
    s.fragmentShader = (cheap ? '#define CHEAP\n' : '') + GLSL + varying + ';\n' + head + s.fragmentShader.replace('#include <map_fragment>', body)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough_;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal_;')
      .replace('#include <normal_fragment_maps>', (attr === 'edge' ? '#ifndef FLAT_SHADED\n normal = normalize(vNormal);\n#endif\n' : 'normal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);\n') + normals);      // an edge batch that is still empty has no normals, and three then leaves vNormal out      // winding is not consistent here, so say which way is up
  };
  return m;
};
const RELIEF = /* glsl */`
  #ifndef CHEAP
    normal = relief(rl, ru / rs, rs, rt, bump_, away);
  #endif
  if (k >= ${QUAY}) { normal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); normal *= sign(dot(normal, vViewPosition)); }
`;

// ---------- module ----------
export async function create(ctx) {
  const { world, quality } = ctx, uG = await groundAtlas(ctx), zone = zones(ctx), S = world.surfaces, uT = { value: 0 };
  const uniforms = { uG, uZ: { value: zone.t }, uB: { value: zone.box }, uT }, T = world.meta.tile;
  const ground = surface(ctx, uniforms, 'surf', 'flat varying vec4 vS', 'uniform sampler2D uZ; uniform vec4 uB; uniform float uT;\n' + STONE, GROUND, RELIEF, { side: THREE.DoubleSide });
  const edges = surface(ctx, uniforms, 'edge', 'varying vec4 vE', '', EDGE, '', { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, side: THREE.DoubleSide });

  // direction and pavement type come from the nearest street, so paving runs along it
  const nearest = lines => (x, z) => { let b = 1e9, h = 0, id = -1; for (const [p, n] of lines) for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz || 1))), a = x - p[i] - dx * t, c = z - p[i + 1] - dz * t, d = a * a + c * c; if (d < b) { b = d; h = Math.atan2(dz, dx); id = n; } } return [((Math.round(h / Math.PI * 64) + 128) % 64) * 4, id]; };
  const byTile = list => { const m = new Map(); for (const q of list) { const p = q[0]; let lx = 1e9, hx = -1e9, lz = 1e9, hz = -1e9; for (let k = 0; k < p.length; k += 2) { lx = Math.min(lx, p[k]); hx = Math.max(hx, p[k]); lz = Math.min(lz, p[k + 1]); hz = Math.max(hz, p[k + 1]); }
    for (let a = Math.floor((lx - 15 - world.x0) / T); a <= (hx + 15 - world.x0) / T; a++) for (let b = Math.floor((lz - 15 - world.z0) / T); b <= (hz + 15 - world.z0) / T; b++) { const key = a + '_' + b; if (!m.has(key)) m.set(key, []); m.get(key).push(q); } } return t => m.get(t.key) || []; };
  const streetsOf = byTile(world.streets.edges.flatMap((e, i) => e[2] > 6 ? [] : [[e[8], e[5] >= 0 ? e[5] : 1000 + i]])), tramsOf = byTile(world.streets.tram.map(p => [p, 0]));
  const paving = id => { const r = hash(id * 1.37, 4.1); return r < .5 ? 0 : r < .74 ? 1 : r < .86 ? 2 : 3; };

  const build = tile => {
    const { parts } = world.groundOf(tile); if (!parts.length) return null; const P = [], A = [], I = [], half = tile.size / 2 + 25;
    const put = (x, y, z, k, a = 0, v = 0) => { P.push(x - tile.cx, y, z - tile.cz, 0); A.push(k, a, v, 0); return P.length / 4 - 1; };
    let shore = false; for (let a = -half; a <= half && !shore; a += 10) for (let b = -half; b <= half; b += 10) if (world.surfaceAt(tile.cx + a, tile.cz + b) === 'sea') { shore = true; break; }
    for (const { surface: name, position: p, index: ix } of parts) {
      const k = S.indexOf(name), y = world.height(name);
      if (name === 'sidewalk' || name === 'tram') {
        const find = nearest(name === 'tram' ? tramsOf(tile) : streetsOf(tile));
        for (let i = 0; i < ix.length; i += 3) { const [a, b, c] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3], [h, id] = find((p[a] + p[b] + p[c]) / 3, (p[a + 2] + p[b + 2] + p[c + 2]) / 3), v = paving(id); for (const q of [a, b, c]) I.push(put(p[q], y, p[q + 2], k, h, v)); }
      } else { const o = P.length / 4; for (let i = 0; i < p.length; i += 3) put(p[i], y, p[i + 2], k); for (const i of ix) I.push(o + i); }
      if (shore) shoreline(p, ix, y, name === 'beach', put, I);
    }
    return geometry(P, A, I, 'surf', Uint8Array);
  };
  // quay walls (or a sand slope) where land meets the sea
  function shoreline(p, ix, y, sand, put, I) {
    const used = new Map(), rim = [], out = new Map();
    for (let i = 0; i < ix.length; i += 3) for (let e = 0; e < 3; e++) { const a = ix[i + e], b = ix[i + (e + 1) % 3], q = a < b ? a * 65536 + b : b * 65536 + a; used.set(q, used.has(q) ? null : [a, b, ix[i + (e + 2) % 3]]); }
    for (const e of used.values()) { if (!e) continue; const [a, b, c] = e.map(v => v * 3), dx = p[b] - p[a], dz = p[b + 2] - p[a + 2], l = Math.hypot(dx, dz); if (l < .02) continue; let nx = dz / l, nz = -dx / l; if ((p[c] - p[a]) * nx + (p[c + 2] - p[a + 2]) * nz > 0) { nx = -nx; nz = -nz; }
      if (world.surfaceAt((p[a] + p[b]) / 2 + nx * 1.6, (p[a + 2] + p[b + 2]) / 2 + nz * 1.6) !== 'sea') continue; rim.push([a, b]); for (const v of [a, b]) { const s = out.get(v) || [0, 0]; s[0] += nx; s[1] += nz; out.set(v, s); } }
    for (const [a, b] of rim) { const q = [a, b].map(v => { const [nx, nz] = out.get(v), l = Math.hypot(nx, nz) || 1, d = sand ? 16 : 0; return [p[v], p[v + 2], p[v] + nx / l * d, p[v + 2] + nz / l * d]; }), k = sand ? SLOPE : QUAY, lo = sand ? -3.6 : -4.5;
      const v = [put(q[0][0], y, q[0][1], k), put(q[1][0], y, q[1][1], k), put(q[0][2], lo, q[0][3], k), put(q[1][2], lo, q[1][3], k)]; I.push(v[0], v[1], v[2], v[2], v[1], v[3]); }
  }
  let nv = 4000, ni = 6000; for (const t of world.meta.tiles) for (const [s, , v, , i] of t.s) { nv += S[s] === 'sidewalk' || S[s] === 'tram' ? i : v; ni += i; }
  const base = tileBatch(ctx, { name: 'ground', radius: 2600, material: ground, verts: Math.ceil(nv * 1.06), index: Math.ceil(ni * 1.06), build, order: 2, wait: t => !world.groundAt(t) });
  base.add(apron(world, S.indexOf('block')), (world.x0 + world.x1) / 2, (world.z0 + world.z1) / 2);

  // ---- kerbs, gutters and rails ----
  const rings = roundabouts(world), railsBy = new Map();
  const chop = p => { const o = [p[0], p[1]]; for (let i = 2; i < p.length; i += 2) { const x = p[i - 2], z = p[i - 1], dx = p[i] - x, dz = p[i + 1] - z, n = Math.ceil(Math.hypot(dx, dz) / 80); for (let k = 1; k <= n; k++) o.push(x + dx * k / n, z + dz * k / n); } return o; };      // no piece longer than 80 m
  const lay = (lines, kind) => { for (const p of lines.map(chop)) { let s = 0; const n = p.length / 2, nx = [], nz = [];
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = p[2 * b] - p[2 * a], dz = p[2 * b + 1] - p[2 * a + 1], l = Math.hypot(dx, dz) || 1; nx.push(-dz / l); nz.push(dx / l); }
    for (let i = 0; i + 1 < n; i++) { const q = [p[2 * i], p[2 * i + 1], p[2 * i + 2], p[2 * i + 3]], l = Math.hypot(q[2] - q[0], q[3] - q[1]), t = world.tileAt((q[0] + q[2]) / 2, (q[1] + q[3]) / 2); if (t) { if (!railsBy.has(t)) railsBy.set(t, []); railsBy.get(t).push([...q, nx[i], nz[i], nx[i + 1], nz[i + 1], s % 300, l, kind]); } s += l; } } };
  // the rails lie where the trams really run; the tram module moves tracks apart where the map is too tight
  let tracks = world.streets.tram; try { tracks = (await import('./tram.js')).tramTracks(world).rails; } catch (e) { console.warn('ground: rails from the map', e); }
  lay(tracks, 2); lay(world.streets.rail, 4);
  // The world file cuts coordinates off 163.8 m from a tile's middle, which bends the end of a very long kerb. The next piece of the
  // same kerb, in another tile, starts at the true point: find it there.
  const CUT = 163.83, endsOf = new Map(), ends = tile => { if (!endsOf.has(tile)) endsOf.set(tile, world.groundOf(tile).kerbs.flatMap(k => [[k[0], k[1]], [k[k.length - 2], k[k.length - 1]]]).filter(p => Math.abs(p[0] - tile.cx) < CUT && Math.abs(p[1] - tile.cz) < CUT)); return endsOf.get(tile); };
  const mend = (tile, k) => { for (const i of [0, k.length - 2]) for (const a of [0, 1]) {
    const mid = a ? tile.cz : tile.cx, off = k[i + a] - mid; if (Math.abs(off) < CUT) continue; let best = null;
    for (const t of world.tiles) { if (!t.ground?.k || Math.hypot(t.cx - k[i], t.cz - k[i + 1]) > 330) continue; for (const p of ends(t)) { const d = (p[a] - mid) * Math.sign(off); if (Math.abs(p[1 - a] - k[i + 1 - a]) < .012 && d > CUT - .01 && (!best || d < best[0])) best = [d, p[a]]; } }
    if (best) k[i + a] = best[1]; } return k; };
  const trim = tile => {
    const kerbs = world.groundOf(tile).kerbs.map(k => mend(tile, k)), P = [], A = [], I = [], Q = [], rails = railsBy.get(tile) || []; if (!kerbs.length && !rails.length) return null;
    const put = (x, y, z, nx, ny, nz, u, v, k, s) => { P.push(x - tile.cx, y, z - tile.cz, 0); Q.push(nx * 127, ny * 127, nz * 127, 0); A.push(Math.round(u * 50), Math.round(v * 1000), k, s); return P.length / 4 - 1; };
    for (const c of kerbs) {
      const n = c.length / 2; if (n < 2) continue; let u = 0, prev = null;
      const cx = c[2 * (n >> 1)], cz = c[2 * (n >> 1) + 1], ring = rings.find(o => Math.hypot(o.x - cx, o.z - cz) < o.r + 9), h = hash(cx, cz), s = ring ? 200 : h < .5 ? 100 + Math.floor(h * 190) : Math.floor(h * 90);
      const shut = Math.hypot(c[0] - c[2 * n - 2], c[1] - c[2 * n - 1]) < .02, dir = i => { const a = c[2 * i + 2] - c[2 * i], b = c[2 * i + 3] - c[2 * i + 1], l = Math.hypot(a, b) || 1; return [b / l, -a / l]; };      // towards the raised side
      for (let i = 0; i < n; i++) {
        const x = c[2 * i], z = c[2 * i + 1], a = i ? dir(i - 1) : shut ? dir(n - 2) : dir(0), b = i < n - 1 ? dir(i) : shut ? dir(0) : dir(n - 2); let mx = a[0] + b[0], mz = a[1] + b[1]; const l = Math.hypot(mx, mz) || 1, w = Math.min(1.8, 2 / l); mx /= l; mz /= l;
        if (i) u += Math.hypot(x - c[2 * i - 2], z - c[2 * i - 1]); const t = .17 * w, g = .3 * w;
        const row = f => [put(x, 0, z, -f[0], 0, -f[1], u, 0, 0, s), put(x, .135, z, -f[0], 0, -f[1], u, 1, 0, s)], top = [put(x, .135, z, 0, 1, 0, u, 0, 1, s), put(x + mx * t, .135, z + mz * t, 0, 1, 0, u, 1, 1, s), put(x, 0, z, 0, 1, 0, u, 0, 3, s), put(x - mx * g, 0, z - mz * g, 0, 1, 0, u, 1, 3, s)];
        const back = row(a), fwd = row(b);
        if (prev) { const [pf, pt] = prev; I.push(pf[0], pf[1], back[0], back[0], pf[1], back[1], pt[0], pt[1], top[0], top[0], pt[1], top[1], pt[2], top[2], pt[3], pt[3], top[2], top[3]); } prev = [fwd, top];
      }
    }
    for (const [ax, az, bx, bz, n0, m0, n1, m1, s, l, k] of rails) for (const o of k === 2 ? [-.7175, .7175] : [0]) {
      const w = k === 2 ? .11 : 1.6, sg = o < 0 ? 1 : -1, ya = k === 2 ? 0 : world.heightAt(ax, az), yb = k === 2 ? 0 : world.heightAt(bx, bz); if (ya < -1 || yb < -1) continue;      // the groove lies on the inner side of both rails
      const v = [[ax, az, n0, m0, s, ya], [bx, bz, n1, m1, s + l, yb]].flatMap(([x, z, nx, nz, u, y]) => [-1, 1].map(e => put(x + nx * (o + e * w), y + (k === 2 ? .005 : .02), z + nz * (o + e * w), 0, 1, 0, u, (e * sg + 1) / 2, k, 0))); I.push(v[0], v[1], v[2], v[2], v[1], v[3]);
    }
    return geometry(P, A, I, 'edge', Int16Array, Q);
  };
  tileBatch(ctx, { name: 'edges', radius: quality.level === 'low' ? 420 : 520, material: edges, verts: 90000, index: 150000, build: trim, order: 1, wait: t => !world.groundAt(t, 330) });      // mend() looks that far
  return { roundabouts: rings, update(dt) { uT.value += dt; } };
}

// Land beyond the edge of the map, so the city does not end in a cliff: strips from every stretch of border that is land, out into the haze.
function apron(w, kind) {
  const P = [], A = [], I = [], cx = (w.x0 + w.x1) / 2, cz = (w.z0 + w.z1) / 2, F = 4500, D = 40, y = .1;
  const quad = (x0, z0, x1, z1) => { const o = P.length / 4; for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) { P.push(x - cx, y, z - cz, 0); A.push(kind, 0, 0, 0); } I.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); };
  const land = (x, z) => w.surfaceAt(x, z) !== 'sea';
  for (const [x, far] of [[w.x0 + 1, -F], [w.x1 - 1, F]]) { let from = null; for (let z = w.z0; ; z += D) { const on = z + D <= w.z1 && land(x - Math.sign(far) * 3, z + D / 2); if (on && from === null) from = z; if (!on && from !== null) { quad(Math.min(x, x + far), from, Math.max(x, x + far), z); from = null; } if (z > w.z1) break; } }
  quad(w.x0 - F, w.z1 - 42, w.x0 + 1, w.z1); quad(w.x1 - 1, w.z1 - 42, w.x1 + F, w.z1); quad(w.x0 - F, w.z1 - 1, w.x1 + F, w.z1 + F);
  return geometry(P, A, I, 'surf', Uint8Array);
}
