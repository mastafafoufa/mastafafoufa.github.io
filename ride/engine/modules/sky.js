// Sky, sunlight, haze, times of day, the ocean and the sea wall.
// Sky, sea and haze colours are picked as they appear on screen (sRGB, no tone mapping): three.js blends fog after tone mapping, so all three meet exactly at the horizon.
import * as THREE from 'three';
import { rng, canvasTexture } from '../lib.js';
const { Object3D, ShaderChunk, ShaderLib, UniformsLib, Vector3, Color } = THREE;
const SEA = -3, TOP = .13, V3 = c => { const n = typeof c === 'number' ? c : 0; return new Vector3((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); };

// az: degrees from north, clockwise. Colours: haze at the horizon, glow = haze towards the sun, mid/zen = higher sky.
const TIMES = { __proto__: null,
  morning: { az: 118, el: 30, sun: 0xffecd2, power: 3.9, hsky: 0xc0d2ea, hgnd: 0x9ea6b6, hemi: 1.36, fill: 1.0, haze: 0xc9dbe8, glow: 0xfff0d8, mid: 0x86b9e6, zen: 0x3d7fc8, cloud: 0xffffff, clouds: .75, deep: 0x1f5e80, shoal: 0x4f9fa6, port: 0x24505a, land: 0xc4beb2, fog: .00050, night: 0 },
  noon: { az: 196, el: 60, sun: 0xfff8ea, power: 3.8, hsky: 0xc3d5ec, hgnd: 0xb2b0ac, hemi: 1.36, fill: 1.0, haze: 0xc3dcee, glow: 0xe6f0f5, mid: 0x6fb0ea, zen: 0x2b70c4, cloud: 0xffffff, clouds: .7, deep: 0x1b6690, shoal: 0x4fa3a8, port: 0x235663, land: 0xcfc8b8, fog: .00044, night: 0 },
  golden: { az: 244, el: 21, sun: 0xffd4a0, power: 4.9, hsky: 0xbccbe6, hgnd: 0xa3a3b4, hemi: 1.3, fill: .95, haze: 0xd6d6d4, glow: 0xffd591, mid: 0x93b9da, zen: 0x3f76b8, cloud: 0xffefd6, clouds: .85, deep: 0x24566f, shoal: 0x5f918c, port: 0x2b4a50, land: 0xd0c0a6, fog: .00056, night: 0 },
  night: { az: 150, el: 42, sun: 0xb4c8ff, power: .85, hsky: 0x7f9ad8, hgnd: 0x8c7468, hemi: .72, fill: .3, haze: 0x453f52, glow: 0x5a6484, mid: 0x1c2a52, zen: 0x0a1430, cloud: 0x59658a, clouds: .5, deep: 0x0a1e33, shoal: 0x1a3f4c, port: 0x0e222c, land: 0x35343d, fog: .00054, night: 1 },
};
const COLS = ['haze', 'glow', 'mid', 'zen', 'cloud', 'deep', 'shoal', 'port', 'land'];

// ---- haze for every material in the game: radial (turning your head changes nothing) and warmer towards the sun ----
const live = { sun: { x: 0, y: 0, z: 0 }, glow: { x: 0, y: 0, z: 0 } };      // plain objects: three copies vectors per material but keeps these by reference
const HAZE = 'vec3 hazeOf(vec3 d, vec3 sun, vec3 haze, vec3 glow){ float s = max(dot(d, sun), 0.); return mix(haze, glow, .85 * s * s * s); }\n';
function patchShaders() {
  if (UniformsLib.fog.fogSun) return; const u = { fogSun: { value: live.sun }, fogGlow: { value: live.glow } };
  Object.assign(UniformsLib.fog, u); for (const k in ShaderLib) if (ShaderLib[k].uniforms?.fogColor) Object.assign(ShaderLib[k].uniforms, u);
  ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogPos;\n#endif';
  ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogPos = mvPosition.xyz;\n#endif';
  ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor, fogSun, fogGlow; varying vec3 vFogPos;\n #ifdef FOG_EXP2\n uniform float fogDensity;\n #else\n uniform float fogNear, fogFar;\n #endif\n ' + HAZE + '#endif';
  ShaderChunk.fog_fragment = `#ifdef USE_FOG
    float fogD = length(vFogPos);
    #ifdef FOG_EXP2
      float fogFactor = 1. - exp(-fogDensity * fogDensity * fogD * fogD);
    #else
      float fogFactor = smoothstep(fogNear, fogFar, fogD);
    #endif
    gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeOf(vFogPos * mat3(viewMatrix) / max(fogD, 1e-4), fogSun, fogColor, fogGlow), fogFactor);
  #endif`;
  // the hemisphere light does all soft light (same for every material, and cheaper); the environment map only reflects
  ShaderChunk.lights_fragment_maps = ShaderChunk.lights_fragment_maps.replace('irradiance += getIBLIrradiance( geometryNormal );', '');
  // shadows fade out at the rim of the map instead of ending in a line
  ShaderChunk.shadowmap_pars_fragment = ShaderChunk.shadowmap_pars_fragment.replace('return mix( 1.0, shadow, shadowIntensity );', 'vec2 rim = abs(shadowCoord.xy - .5) * 2.; return mix(1., shadow, shadowIntensity * (1. - smoothstep(.86, 1., max(rim.x, rim.y))));');
}

// ---- one small tiling texture: rg = slopes of the sea, b = soft noise, a = finer noise ----
function noiseTexture() {
  const N = 256, r = rng(7), h = new Float32Array(N * N), T = Math.PI * 2, tab = Float32Array.from({ length: N }, (_, i) => Math.sin(i / N * T));
  for (let w = 0; w < 34; w++) { const a = (r() - .5) * 2.4, k = 2 + r() * r() * 26, kx = Math.round(Math.sin(a) * k), kz = Math.round(Math.cos(a) * k) || 1, p = r() * N | 0, A = 1 / Math.pow(Math.hypot(kx, kz), 1.15); for (let j = 0, i = 0; j < N; j++) for (let x = 0; x < N; x++, i++) h[i] += A * tab[(kx * x + kz * j + p + 64 * N) & 255]; }
  const fbm = (f0, oct) => { const o = new Float32Array(N * N); let amp = 1; for (let f = f0, q = 0; q < oct; q++, f *= 2, amp *= .52) { const g = Float32Array.from({ length: f * f }, r); for (let j = 0, i = 0; j < N; j++) { const v = j / N * f, b = v | 0, t = v - b, ty = t * t * (3 - 2 * t), r0 = b * f, r1 = (b + 1) % f * f; for (let x = 0; x < N; x++, i++) { const u = x / N * f, a = u | 0, s = u - a, tx = s * s * (3 - 2 * s), a1 = (a + 1) % f; o[i] += amp * ((g[r0 + a] * (1 - tx) + g[r0 + a1] * tx) * (1 - ty) + (g[r1 + a] * (1 - tx) + g[r1 + a1] * tx) * ty); } } } let lo = 1e9, hi = -1e9; for (const v of o) { lo = Math.min(lo, v); hi = Math.max(hi, v); } return o.map(v => (v - lo) / (hi - lo)); };
  const b = fbm(4, 5), a = fbm(9, 3), d = new Uint8Array(N * N * 4);
  for (let j = 0, i = 0; j < N; j++) for (let x = 0; x < N; x++, i++) { d[4 * i] = 128 + 190 * (h[j * N + (x + 1 & 255)] - h[j * N + (x - 1 & 255)]); d[4 * i + 1] = 128 + 190 * (h[(j + 1 & 255) * N + x] - h[(j - 1 & 255) * N + x]); d[4 * i + 2] = b[i] * 255; d[4 * i + 3] = a[i] * 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
const dataTex = (d, w, h) => { const t = new THREE.DataTexture(d, w, h, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
// Signed distance to the coast (positive at sea, +-64 m in one byte, a value every 4 m).
function coastTexture(w) {
  const S = 4, R = 64, W = Math.ceil(w.w / S), H = Math.ceil(w.h / S), d = new Float32Array(W * H).fill(R);
  for (const l of w.meta.coast) for (let i = 0; i + 3 < l.length; i += 2) {
    const ax = l[i] - w.x0, az = l[i + 1] - w.z0, ex = l[i + 2] - l[i], ez = l[i + 3] - l[i + 1], L = ex * ex + ez * ez || 1;
    const x0 = Math.max(0, (Math.min(ax, ax + ex) - R) / S | 0), x1 = Math.min(W - 1, (Math.max(ax, ax + ex) + R) / S | 0), z0 = Math.max(0, (Math.min(az, az + ez) - R) / S | 0), z1 = Math.min(H - 1, (Math.max(az, az + ez) + R) / S | 0);
    for (let j = z0; j <= z1; j++) for (let k = x0; k <= x1; k++) { const px = (k + .5) * S - ax, pz = (j + .5) * S - az, t = Math.max(0, Math.min(1, (px * ex + pz * ez) / L)), q = Math.hypot(px - ex * t, pz - ez * t); if (q < d[j * W + k]) d[j * W + k] = q; }
  }
  const o = new Uint8Array(W * H); for (let j = 0, i = 0; j < H; j++) for (let k = 0; k < W; k++, i++) { const land = w.raster[Math.min(w.h - 1, j * S + 2) * w.w + Math.min(w.w - 1, k * S + 2)]; o[i] = 128 + (land ? -1 : 1) * d[i] / R * 127; }
  return dataTex(o, W, H);
}
// How closed in the water is (1 = harbour basin, 0 = open ocean): the share of directions that run into land.
function shelterMap(w) {
  const S = 80, W = Math.ceil(w.w / S), H = Math.ceil(w.h / S), o = new Float32Array(W * H).fill(-1), sea = (x, z) => x < 0 || z < 0 || x >= w.w || z >= w.h ? 2 : w.raster[(z | 0) * w.w + (x | 0)] ? 0 : 1;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = (i + .5) * S, z = (j + .5) * S; if (sea(x, z) !== 1) continue; let n = 0; for (let a = 0; a < 16; a++) { const dx = Math.cos(a * Math.PI / 8) * 16, dz = Math.sin(a * Math.PI / 8) * 16; for (let s = 1; s < 80; s++) { const v = sea(x + dx * s, z + dz * s); if (v === 2) break; if (!v) { n++; break; } } } o[j * W + i] = Math.max(0, Math.min(1, (n / 16 - .62) / .2)); }
  for (let p = 0; p < 3; p++) { const c = o.slice(); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (c[j * W + i] < 0) { let s = 0, n = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const v = c[(j + b) * W + i + a]; if (i + a >= 0 && i + a < W && v >= 0) { s += v; n++; } } if (n) o[j * W + i] = s / n; } }
  return { at: (x, z) => o[Math.max(0, Math.min(H - 1, (z - w.z0) / S | 0)) * W + Math.max(0, Math.min(W - 1, (x - w.x0) / S | 0))], tex: dataTex(Uint8Array.from(o, v => Math.max(0, v) * 255), W, H), size: [W * S, H * S] };
}

const COMMON = `precision highp float;
uniform vec3 uSun, uHaze, uGlow, uMid, uZen, uCloud, uDeep, uShoal, uPort, uLand; uniform float uTime, uNight, uClouds, uDip, uFog; uniform sampler2D uNoise;
${HAZE}
vec3 skyOf(vec3 d){
  float h = max(d.y, 0.), s = max(dot(d, uSun), 0.);
  vec3 c = mix(hazeOf(d, uSun, uHaze, uGlow), mix(uMid, uZen, smoothstep(.12, .85, h)), 1. - exp(-h * 5.5));
  return c + uGlow * uDip * mix(1., .35, uNight) * (.10 * pow(s, 6.) + .22 * pow(s, 40.) + .20 * pow(s, 900.));
}
float grain(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))) - .5; }
`;
// Fair-weather clouds are ray-marched once into a panorama (r = sunlight on them, g = height in the cloud, a = cover), a strip per frame, then only looked up.
const CLOUD_V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const CLOUD_F = `precision highp float; precision highp sampler3D; varying vec2 vUv; uniform sampler3D uVox; uniform vec3 uTo; uniform float uSteps;
float vox(vec3 p){ vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return texture(uVox, (i + f + .5) / 32.).r; }
float cover(vec2 p){ return vox(vec3(p / 2600., 3.7)) * .62 + vox(vec3(p / 1050., 9.2)) * .38; }
float dens(vec3 p, bool fine){
  float h = (p.y - 1000.) / 1150.; if (h < 0. || h > 1.) return 0.; float c = cover(p.xz) - .60 - .055 * (1. - smoothstep(1200., 5200., length(p.xz))) - .22 * smoothstep(.90, .985, dot(normalize(p), uTo));      // the zenith and the sun stay clear
   if (c < -.06) return 0.;
  vec3 q = p / 330.; float n = vox(q) * .5 + vox(q * 2.03) * .27; n += fine ? vox(q * 4.1) * .14 + vox(q * 8.3) * .08 + vox(q * 16.) * .04 : .13;
  return clamp((c * 3.6 + (n - .52) * 1.15 - h * h * .95 - .05) * 3.2, 0., 1.) * smoothstep(0., .07, h); }
void main(){
  float az = vUv.x * 6.2831853, el = 1.5707963 * pow(vUv.y, 1.6); vec3 d = vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el));
  if (d.y < .025) { gl_FragColor = vec4(0.); return; }
  float t0 = 1000. / d.y, t1 = min(2150. / d.y, t0 + 9000.), n = uSteps, st = (t1 - t0) / n, t = t0 + st * .4 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), T = 1., L = 0., A = 0.;
  float mu = dot(d, uTo), phase = .75 + .5 * pow(max(mu, 0.), 4.);
  for (float i = 0.; i < n; i++) { vec3 p = d * t; float q = dens(p, true);
    if (q > .01) { float s = 0.; for (float k = 1.; k < 5.; k++) s += dens(p + uTo * 55. * k * k * .5, false) * 55. * k; float lit = mix(exp(-s * .013), exp(-s * .003), .35), a = 1. - exp(-q * st * .011); L += T * a * lit; A += T * a * clamp((p.y - 1000.) / 1150. * 1.5, 0., 1.); T *= 1. - a; if (T < .02) break; }
    t += st; }
  float a = 1. - T; gl_FragColor = vec4(a > 0. ? vec2(L * phase, A) / a : vec2(0.), 0., a * exp(-t0 / 24000.) * smoothstep(.025, .06, d.y));
}`;
function cloudBaker(renderer, U, W, H, steps) {
  const r = rng(23), vox = new THREE.Data3DTexture(Uint8Array.from({ length: 32768 }, () => r() * 256), 32, 32, 32); vox.format = THREE.RedFormat; vox.minFilter = vox.magFilter = THREE.LinearFilter; vox.wrapS = vox.wrapT = vox.wrapR = THREE.RepeatWrapping; vox.unpackAlignment = 1; vox.needsUpdate = true;
  const target = () => new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, wrapS: THREE.RepeatWrapping, generateMipmaps: false }), to = new Vector3(), scene = new THREE.Scene(), cam = new THREE.Camera(), N = 24; let now = target(), next = target(), strip = N, fade = 1;
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { uVox: { value: vox }, uTo: { value: to }, uSteps: { value: steps } }, vertexShader: CLOUD_V, fragmentShader: CLOUD_F, depthTest: false, depthWrite: false, toneMapped: false }))); scene.children[0].frustumCulled = false;
  const draw = (a, b) => { const old = renderer.getRenderTarget(), sm = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; next.scissorTest = true; next.scissor.set(0, a * H / N | 0, W, Math.ceil((b - a) * H / N) + 1); renderer.setRenderTarget(next); const ac = renderer.autoClear; renderer.autoClear = false; renderer.render(scene, cam); renderer.autoClear = ac; renderer.setRenderTarget(old); renderer.shadowMap.autoUpdate = sm; };
  const show = () => { U.uSky0.value = now.texture; U.uSky1.value = next.texture; U.uSkyMix.value = fade; };
  return { bake(dir, atOnce) { if (fade > .5 && strip >= N) [now, next] = [next, now]; to.copy(dir); strip = 0; fade = 0; if (atOnce) { draw(0, N); strip = N; fade = 1; } show(); },
    step() { if (strip < N) { draw(strip, strip + 1); strip++; } else if (fade < 1) { fade = Math.min(1, fade + .02); show(); } } };
}
const DOME_V = 'varying vec3 vD; void main(){ vD = position; gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww; }';
const DOME_F = COMMON + `varying vec3 vD; uniform float uEnv, uSkyMix; uniform sampler2D uSky0, uSky1;
float star(vec3 d){ vec3 p = d * 150., c = floor(p); float r = fract(sin(dot(c, vec3(127.1, 311.7, 74.7))) * 43758.5453); return r < .985 ? 0. : smoothstep(.38, .05, length(p - c - .5)) * (r - .985) * 66.; }
void main(){
  vec3 d = normalize(vD); float s = max(dot(d, uSun), 0.); vec3 c = skyOf(d);
  if (d.y > 0.) {
    if (uNight > .01) c += star(d) * uNight * smoothstep(.05, .35, d.y);
    // thin high cloud: stretched wisps with a finer ripple inside, drifting in from the ocean
    vec2 q = d.xz / (d.y + .16), w = vec2(q.x * .8 + q.y * .6, q.y * .8 - q.x * .6); float t = uTime * .0009;
    float big = texture2D(uNoise, q * .062 + vec2(t, t * .4)).b, wisp = texture2D(uNoise, w * vec2(.05, .17) + big * .16 + vec2(t * 1.7, 0.)).b, rip = texture2D(uNoise, w * vec2(.24, .42) + wisp * .10 + vec2(t * 2.2, t)).a;
    float a = smoothstep(.50, 1.02, big * .52 + wisp * .52 + (rip - .5) * .34) * smoothstep(.02, .26, d.y) * uClouds;
    c = mix(c, uCloud + uGlow * .25 * uDip * pow(s, 8.) * (1. - uNight), a);
    vec2 pan = vec2(atan(d.x, d.z) / 6.2831853 + uTime * .00004, pow(asin(min(d.y, 1.)) / 1.5707963, .625));
    vec4 k = mix(textureLod(uSky0, pan, 0.), textureLod(uSky1, pan, 0.), uSkyMix);
    vec3 shade = mix(mix(uHaze, uMid, .45) * mix(.80, .9, uNight), uHaze, .35 + .4 * k.g), lit = uCloud * mix(1.02, 1., uNight) + uGlow * .12 * pow(s, 6.) * (1. - uNight);
    c = mix(c, mix(shade, lit, clamp(k.r * 1.25, 0., 1.)), k.a * .96); a = max(a, k.a);
    float disc = mix(smoothstep(.9996, .99992, s), smoothstep(.99985, .9999, s), uNight);
    c += (1. - a * .8) * uDip * mix(vec3(1.), vec3(.86, .88, .84), uNight) * (uEnv > .5 ? 0. : disc);
  }
  if (uEnv > .5) { c = mix(c, uLand * .8, smoothstep(.0, -.12, d.y)); gl_FragColor = vec4(pow(min(c, vec3(1.2)), vec3(2.2)) * .9, 1.); return; }
  gl_FragColor = vec4(c + grain(gl_FragCoord.xy) / 255., 1.);
}`;
// A disc of water that travels with the camera out past the horizon. Drawn after the city, so only visible water costs anything.
const SEA_V = `varying vec3 vW; void main(){
  #ifdef PLATE
    vW = position;
  #else
    vW = vec3(cameraPosition.x + position.x, position.y, cameraPosition.z + position.z);
  #endif
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
  #ifndef PLATE
    gl_Position.z = min(gl_Position.z, gl_Position.w * .999999);
  #endif
}`;
const SEA_F = COMMON + `varying vec3 vW; uniform sampler2D uCoast, uShelter; uniform vec4 uBox; uniform vec2 uShelterSize;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 town(vec2 p, float dist){      // what far or missing ground looks like: pale roofs, streets, some green
  vec2 q = vec2(p.x * .9 + p.y * .44, p.y * .9 - p.x * .44) / vec2(46., 30.), c = floor(q), f = abs(fract(q) - .5); float r = hash(c), n = texture2D(uNoise, p / 1900.).b;
  float fade = exp(-dist / 2600.); vec3 roof = uLand * mix(1., .78 + .4 * r, fade); roof = mix(roof, uLand * vec3(.62, .72, .52), smoothstep(.62, .8, n));
  return mix(roof, uLand * vec3(.66, .68, .72), smoothstep(.36, .43, max(f.x, f.y)) * fade); }
void main(){
  vec3 to = vW - cameraPosition; float dist = length(to); vec3 v = to / dist; vec2 p = vW.xz; float fog = 1. - exp(-uFog * uFog * dist * dist); vec3 hz = hazeOf(v, uSun, uHaze, uGlow);
  #ifdef PLATE
    gl_FragColor = vec4(mix(town(p, dist), hz, fog), 1.); return;
  #else
  vec2 uv = (p - uBox.xy) / uBox.zw; bool in01 = uv.x > 0. && uv.y > 0. && uv.x < 1. && uv.y < 1.;
  float d = in01 ? (texture2D(uCoast, uv).r * 255. - 128.) / 127. * 64. : 64., sh = in01 ? texture2D(uShelter, (p - uBox.xy) / uShelterSize).r : 0.;
  if (d < -6.) { gl_FragColor = vec4(mix(town(p, dist), hz, fog), 1.); return; }
  float t = uTime, far = smoothstep(60., 1800., dist);
  vec4 a0 = texture2D(uNoise, vec2(p.x * .3 + p.y * .95, p.y * .3 - p.x * .95) / 4.3 + vec2(-.05, -.07) * t, -.5), a = texture2D(uNoise, p / 11. + vec2(.021, -.034) * t), b = texture2D(uNoise, vec2(p.x * .8 - p.y * .6, p.y * .8 + p.x * .6) / 37. + vec2(-.008, -.017) * t), c = texture2D(uNoise, vec2(p.x * .6 + p.y * .8, p.y * .6 - p.x * .8) / 170. + vec2(.002, -.005) * t), e = texture2D(uNoise, p / 900. + vec2(.0006, .0004) * t), g = texture2D(uNoise, vec2(p.x * .28 - p.y * .96, p.y * .28 + p.x * .96) / 431. + vec2(-.0015, .002) * t);
  vec3 keep = exp(-dist / vec3(170., 620., 3200.));      // small waves melt away with distance, or their tiles would show as a grid
  vec2 sl = ((a0.rg - .502) * .85 * exp(-dist / 60.) + (a.rg - .502) * .62 * keep.x + (b.rg - .502) * .5 * keep.y + ((c.rg - .502) * .34 + (g.rg - .502) * .30) * keep.z * (.45 + 1.1 * e.b) * (1. - sh)) * mix(1., .4, sh);
  vec3 n = normalize(vec3(-sl.x, 1., -sl.y)); float nv = max(dot(n, -v), .0), f = .02 + .98 * pow(1. - nv, 5.); f *= mix(1., .62, far * (1. - sh));      // far waves tilt towards you and mirror less
  vec3 r = reflect(v, n); r.y = abs(r.y); vec3 sky = skyOf(r);
  vec3 body = mix(uDeep, uShoal, exp(-max(d, 0.) / 26.) * .75) * (.84 + .32 * e.b) * (1. + 1.4 * dot(sl, vec2(-.4, .8))); body = mix(body, uPort * (.9 + .2 * b.b), sh);
  vec3 col = mix(body, sky, f);
  // sun glitter: sharp sparks close by, a broad shimmering road far off
  float sp = max(dot(r, uSun), 0.), spark = pow(sp, mix(420., 70., far)) * mix(2.2, .5, far) + pow(sp, 26.) * .10; spark *= .55 + 1.1 * smoothstep(.3, .8, a.a * .5 + b.a * .5);
  col += mix(uGlow, vec3(1.), .5) * spark * uDip * mix(1., .4, uNight) * mix(1., .55, sh);
  // surf: lines rolling in, broken up by noise, and a ragged edge along the rocks
  float open = 1. - sh, w = d + (b.b - .5) * 9. + (c.b - .5) * 14., line = fract(w / 17. + t * .085), surf = smoothstep(.72, .97, line) * smoothstep(1., .97, line) * exp(-max(d, 0.) / 20.) * smoothstep(.30, .62, b.a + .25 * exp(-d / 8.));
  float edge = smoothstep(3.4 + 2.2 * sin(t * .53 + c.b * 20.), .2, d + (a.a - .5) * 4.) * smoothstep(.15, .55, a.b + .2);
  float cap = smoothstep(.74, .9, a.b * .34 + b.a * .42 + c.b * .34) * smoothstep(.45, .7, e.b) * .5 * keep.y;
  float foam = clamp((surf * .95 + edge * .85 + cap) * open + edge * .16 * sh, 0., 1.);
  col = mix(col, mix(uCloud, uHaze, .25) * mix(1., .75, uNight), foam * .92);
  // the sea keeps a clear edge against the sky, until the disc itself runs out
  float sf = max((1. - exp(-uFog * uFog * dist * dist * .16)) * .82, smoothstep(9000., 30000., dist));
  gl_FragColor = vec4(mix(col, hz, sf) + grain(gl_FragCoord.xy) / 255., 1.);
  #endif
}`;

export const early = true;
export async function create(ctx) {
  patchShaders();
  const { scene, renderer, camera, quality } = ctx, low = quality.level === 'low', high = quality.level === 'high';
  const uni = v => ({ value: v }), cur = {}, U = { uSun: uni(new Vector3(0, 1, 0)), uTime: uni(0), uNight: uni(0), uClouds: uni(1), uDip: uni(1), uFog: uni(.0005), uNoise: uni(noiseTexture()), uSky0: uni(null), uSky1: uni(null), uSkyMix: uni(1) }, clouds = cloudBaker(renderer, U, ...(low ? [1024, 256, 22] : high ? [4096, 768, 64] : [2048, 512, 44]));
  for (const k of COLS) { cur[k] = new Vector3(); U['u' + k[0].toUpperCase() + k.slice(1)] = uni(cur[k]); }

  // ---- lights ----
  const sun = new THREE.DirectionalLight(0xffffff, 1), hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1), dir = U.uSun.value; ctx.sun = { dir, light: sun, hemi };
  sun.castShadow = quality.shadows; sun.shadow.mapSize.setScalar(high ? 4096 : 2048); sun.shadow.bias = -.00012; const cam = sun.shadow.camera; cam.near = 1; cam.far = 760; scene.add(sun, sun.target, hemi);
  // the open sky as a second, very soft light from high on the side away from the sun: this is what puts shade under cars, awnings and balconies
  const soft = high && quality.shadows, fill = new THREE.DirectionalLight(0xffffff, 1), fdir = new Vector3(); ctx.sun.fill = fill; scene.add(fill, fill.target); fill.position.set(0, 1, 0);
  if (soft) { fill.castShadow = true; fill.shadow.mapSize.setScalar(1024); fill.shadow.radius = 5; fill.shadow.bias = -.0006; fill.shadow.normalBias = .12; const c = fill.shadow.camera; c.left = c.bottom = -48; c.right = c.top = 48; c.near = 1; c.far = 330; }
  // three would make these with a colour picture nobody reads and 32 bit depth: 128 MB to clear and store every frame. 16 bit is a step of 1 cm here
  for (const { shadow: q, castShadow } of [sun, fill]) if (castShadow) { const n = q.mapSize.x, m = q.map = new THREE.WebGLRenderTarget(n, n, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), d = m.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedShortType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; q.camera.updateProjectionMatrix(); }
  scene.fog = new THREE.FogExp2(0xffffff, .0005); scene.background = new Color();

  // ---- dome, and a second one that only the reflections see ----
  const ball = new THREE.SphereGeometry(1, 32, 24), mat = env => new THREE.ShaderMaterial({ uniforms: { ...U, uEnv: uni(env) }, vertexShader: DOME_V, fragmentShader: DOME_F, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false });
  const dome = new THREE.Mesh(ball, mat(0)), mirror = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer); mirror.add(new THREE.Mesh(ball, mat(1))); mirror.children[0].frustumCulled = dome.frustumCulled = false; dome.renderOrder = 1000; dome.name = 'sky'; scene.add(dome);
  let env = null; const reflect = () => { const n = pmrem.fromScene(mirror, 0, .1, 10); scene.environment = n.texture; env?.dispose(); env = n; };

  // ---- times of day ----
  let thin = 0, from, to, k = 1, span = 2, mirrored = 1; const A = new Vector3(), B = new Vector3(), S = new Color(), aim = (p, o) => { const a = p.az * Math.PI / 180, e = p.el * Math.PI / 180; return o.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };
  const snap = () => ({ ...cur, haze: cur.haze.clone(), glow: cur.glow.clone(), mid: cur.mid.clone(), zen: cur.zen.clone(), cloud: cur.cloud.clone(), deep: cur.deep.clone(), shoal: cur.shoal.clone(), port: cur.port.clone(), land: cur.land.clone() });
  const ready = t => { const o = { ...t }; for (const c of COLS) o[c] = V3(t[c]); for (const c of ['sun', 'hsky', 'hgnd']) o[c] = new Color(t[c]); return o; };
  const density = () => { U.uFog.value = scene.fog.density = cur.fog / Math.pow(quality.reach, .9) * (1 - thin * .38); };
  const apply = () => {
    const e = k * k * (3 - 2 * k), swap = Math.abs(to.night - from.night) > .5, mix = (a, b) => a + (b - a) * e;       // between day and night the light dips to nothing, then sun and moon change places
    for (const c of COLS) cur[c].lerpVectors(from[c], to[c], e); for (const c of ['az', 'el', 'power', 'hemi', 'fill', 'clouds', 'fog', 'night']) cur[c] = mix(from[c], to[c]); for (const c of ['sun', 'hsky', 'hgnd']) cur[c] = (cur[c]?.isColor ? cur[c] : new Color()).lerpColors(from[c], to[c], e);
    const dip = swap ? Math.min(1, Math.abs(2 * e - 1) * 1.25) : 1; if (swap) { const p = e < .5 ? from : to; cur.az = p.az; cur.el = p.el; cur.power = p.power * dip; } aim(cur, dir);
    U.uDip.value = dip; U.uNight.value = ctx.night = cur.night; U.uClouds.value = cur.clouds; density();
    sun.color.copy(cur.sun); sun.intensity = cur.power; hemi.color.copy(cur.hsky); hemi.groundColor.copy(cur.hgnd); hemi.intensity = cur.hemi + (soft ? 0 : cur.fill * .3); fill.color.copy(cur.hsky); fill.intensity = cur.fill * (soft ? 1 : .6); fdir.set(-dir.x, 0, -dir.z).normalize().multiplyScalar(.62).setY(1).normalize();
    hemi.position.set(dir.x * .3, 1, dir.z * .3);        // soft light leans towards the sun, so shaded walls differ from each other
    scene.fog.color.setRGB(cur.haze.x, cur.haze.y, cur.haze.z, THREE.SRGBColorSpace); scene.background.copy(scene.fog.color); scene.environmentIntensity = 1;
    const g = B.lerpVectors(cur.haze, cur.glow, dip); live.glow.x = g.x; live.glow.y = g.y; live.glow.z = g.z; live.sun.x = dir.x; live.sun.y = dir.y; live.sun.z = dir.z;
  };
  ctx.setTime = (name, seconds = 2) => { if (!TIMES[name]) return; from = to ? snap() : ready(TIMES[name]); for (const c of ['sun', 'hsky', 'hgnd']) from[c] = from[c].clone(); to = ready(TIMES[name]); k = seconds > 0 ? 0 : 1; span = seconds; ctx.timeOfDay = name; clouds.bake(aim(to, A), k === 1); if (k === 1) { apply(); reflect(); } mirrored = k; ctx.events.emit('sky:time', name); };
  ctx.times = Object.keys(TIMES); ctx.setTime(TIMES[ctx.query.get('time')] ? ctx.query.get('time') : 'golden', 0);

  // everything above needs no map: it is ready while the city still downloads, and other modules can warm up their shaders in this light
  ctx.events.emit('sky:lit'); await ctx.loaded; const { world, rider } = ctx;

  // ---- sea, and land beyond the edge of the map ----
  const shelter = shelterMap(world), SU = { ...U, uCoast: uni(coastTexture(world)), uShelter: uni(shelter.tex), uShelterSize: uni(new THREE.Vector2(...shelter.size)), uBox: uni(new THREE.Vector4(world.x0, world.z0, Math.ceil(world.w / 4) * 4, Math.ceil(world.h / 4) * 4)) };
  const water = plate => new THREE.ShaderMaterial({ uniforms: SU, vertexShader: SEA_V, fragmentShader: SEA_F, defines: plate ? { PLATE: 1 } : {}, fog: false, toneMapped: false, side: plate ? THREE.DoubleSide : THREE.FrontSide });
  const sea = new THREE.Mesh(disc([0, 8, 24, 70, 200, 600, 1800, 5000, 40000], 48), water(false)); sea.renderOrder = 900; sea.frustumCulled = false; sea.name = 'sea'; scene.add(sea);
  const { x0, z0, x1, z1 } = world, beyond = outside(world), F = 30000;
  const plate = new THREE.Mesh(plateGeometry([[[x0, beyond.west[1]], ...pairs(beyond.west).slice(1), [-F, F], [x0, F]], [[x1, beyond.east[1]], ...pairs(beyond.east).slice(1), [F, F], [x1, F]], [[x0, z1], [x1, z1], [x1, F], [x0, F]]]), water(true)); plate.frustumCulled = false; plate.renderOrder = 899; plate.name = 'beyond'; scene.add(plate, suburbs(world, beyond, low));
  const lines = [...world.meta.coast, beyond.west, beyond.east]; scene.add(seaWall(world, lines), rocks(world, lines, shelter, low));


  // ---- shadows: a square laid ahead of the camera, moved in whole shadow pixels so edges hold still ----
  // from high up the haze thins, so the city still reads
  const air = () => { const h = THREE.MathUtils.smoothstep(camera.position.y, 30, 420); if (Math.abs(h - thin) > .002) { thin = h; density(); } };
  const X = new Vector3(), Y = new Vector3(), C = new Vector3(), f = new Vector3(); let half = 0;
  const lay = (light, d, size, far) => {
    X.set(d.z, 0, -d.x).normalize(); Y.crossVectors(d, X); const q = size / light.shadow.mapSize.x, a = Math.round(C.dot(X) / q) * q, b = Math.round(C.dot(Y) / q) * q, c = Math.round(C.dot(d));
    light.target.position.set(0, 0, 0).addScaledVector(X, a).addScaledVector(Y, b).addScaledVector(d, c); light.position.copy(light.target.position).addScaledVector(d, far);
  };
  const shadows = () => {
    camera.getWorldDirection(f); const up = camera.position.y, H = up < 25 ? 68 : up < 90 ? 150 : 340; if (H !== half) { half = H; cam.left = cam.bottom = -H; cam.right = cam.top = H; cam.updateProjectionMatrix(); sun.shadow.normalBias = H < 100 ? .045 : H / 1200; }
    const flat = Math.hypot(f.x, f.z) || 1, reach = up < 25 ? 48 : Math.min(H * 1.6, up / Math.max(.2, -f.y / flat));
    C.set(camera.position.x + f.x / flat * reach, 0, camera.position.z + f.z / flat * reach);
    lay(sun, dir, 2 * H, 380); if (!soft) return; fill.shadow.autoUpdate = up < 25; C.set(camera.position.x + f.x / flat * 34, 0, camera.position.z + f.z / flat * 34); lay(fill, fdir, 96, 160);
  };
  return { update(dt) {
    U.uTime.value = ctx.time; ctx.night = cur.night;
    if (k < 1) { k = Math.min(1, k + dt / span); apply(); if (k === 1 || !low && k - mirrored > .24) { mirrored = k; reflect(); } }
    air(); if (quality.shadows) shadows(); else { sun.target.position.set(rider.x, 0, rider.z); sun.position.copy(sun.target.position).addScaledVector(dir, 380); }
    if (!soft) fill.position.copy(fdir);
    clouds.step();
  } };
}

const pairs = l => { const o = []; for (let i = 0; i < l.length; i += 2) o.push([l[i], l[i + 1]]); return o; };
function disc(rings, n) { const v = [], ix = []; rings.forEach((r, j) => { for (let i = 0; i < n; i++) v.push(Math.sin(i / n * 6.28319) * r, SEA, Math.cos(i / n * 6.28319) * r); if (j) for (let i = 0; i < n; i++) { const a = (j - 1) * n + i, b = (j - 1) * n + (i + 1) % n; ix.push(a, a + n, b, b, a + n, b + n); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); return g; }
function plateGeometry(shapes) { const v = []; for (const s of shapes) { const p = s.map(q => new THREE.Vector2(...q)); for (const t of THREE.ShapeUtils.triangulateShape(p, [])) for (const i of t) v.push(p[i].x, -.04, p[i].y); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); return g; }
// The coast goes on past the map: Ain Diab to the west, Ain Sebaa to the east (a rough guess). Starts where the mapped coast meets the edge.
function outside(w) {
  const edge = x => { let z = -1200; for (let j = 0; j < w.h; j += 2) if (w.raster[j * w.w + Math.min(w.w - 1, Math.max(0, x - w.x0 | 0))]) { z = w.z0 + j; break; } return z; }, a = edge(w.x0 + 2), b = edge(w.x1 - 3);
  return { west: [w.x0, a, w.x0 - 500, a + 40, w.x0 - 1400, a + 420, w.x0 - 3200, a + 1500, -30000, a + 14000], east: [w.x1, b, w.x1 + 700, b - 260, w.x1 + 2200, b - 500, w.x1 + 5000, b - 1500, 30000, b - 9000] };
}
// Plain white blocks beyond the edge of the map, so the city does not stop at a line.
function suburbs(w, beyond, low) {
  const r = rng(31), D = low ? 500 : 1700, Q = 420, at = [], coastAt = (l, x) => { for (let i = 0; i + 3 < l.length; i += 2) { const a = l[i], b = l[i + 2]; if ((x - a) * (x - b) <= 0) return l[i + 1] + (l[i + 3] - l[i + 1]) * (x - a) / (b - a); } return 0; };
  for (let X = w.x0 - D; X < w.x1 + D; X += Q) for (let Z = w.z0 - 400; Z < w.z1 + D; Z += Q) { if (X > w.x0 + 40 && X + Q < w.x1 - 40 && Z + Q < w.z1 - 40) continue; const h = (r() - .5) * 1.5, c = Math.cos(h), s = Math.sin(h);      // each district has its own street grid
    for (let a = -180; a <= 180; a += 52) for (let b = -190; b <= 190; b += 38) { const px = X + Q / 2 + a * c + b * s, pz = Z + Q / 2 - a * s + b * c; if (px > w.x0 - 32 && px < w.x1 + 32 && pz < w.z1 + 32) continue; const l = px < w.x0 ? beyond.west : px > w.x1 ? beyond.east : null; if (l && pz < coastAt(l, px) + 70 || r() < .16) continue; at.push([px, pz, h]); } }
  const blocks = at => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), at.length), M = new THREE.Matrix4(), c = new Color(), qt = new THREE.Quaternion(), P = new Vector3(), Z = new Vector3(), tones = [0xeee7da, 0xe6dcc8, 0xf4f1ea, 0xd9cfbd, 0xe9ddd0];
  at.forEach(([x, z, a], i) => { const h = 8 + r() * 13 + (r() < .05 ? 22 : 0); M.compose(P.set(x, -.1, z), qt.setFromAxisAngle(Object3D.DEFAULT_UP, a), Z.set(26 + r() * 18, h, 17 + r() * 13)); m.setMatrixAt(i, M); m.setColorAt(i, c.set(tones[r() * 5 | 0])); }); m.computeBoundingSphere(); m.name = 'suburbs'; return m; };
  if (!low) return blocks(at); const g = new THREE.Group(); for (const s of [p => p[0] < w.x0, p => p[0] > w.x1, p => p[0] >= w.x0 && p[0] <= w.x1]) { const part = at.filter(s); if (part.length) g.add(blocks(part)); } return g;        // in three parts, so what lies behind you is left out
}
// Which side of a coast segment is water: +1 = left hand (dz, -dx), -1 = the other.
const seaSide = (w, x, z, nx, nz) => { for (const d of [2, 5, 9]) { const a = w.surfaceAt(x + nx * d, z + nz * d) === 'sea', b = w.surfaceAt(x - nx * d, z - nz * d) === 'sea'; if (a !== b) return a ? 1 : -1; } return 0; };
// Stone face from the edge of the land down into the water, with a low coping on top. Dark and green where the tide reaches.
function seaWall(w, lines) {
  const pos = [], nor = [], uv = [], quad = (a, b, c, d, n, u0, u1, v0, v1) => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); for (let i = 0; i < 6; i++) nor.push(...n); uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1); };
  for (const l of lines) { let run = 0; for (let i = 0; i + 3 < l.length; i += 2) {
    const [ax, az, bx, bz] = l.slice(i, i + 4), L = Math.hypot(bx - ax, bz - az); if (L < .05 || Math.abs(ax) > 6000) continue; let nx = (bz - az) / L, nz = -(bx - ax) / L; const off = ax < w.x0 - 1 || bx < w.x0 - 1 || ax > w.x1 + 1 || bx > w.x1 + 1, s = off ? (nz < 0 ? 1 : -1) : seaSide(w, (ax + bx) / 2, (az + bz) / 2, nx, nz) || (nz < 0 ? 1 : -1); nx *= s; nz *= s;
    const u = run / 6, v = (run += L) / 6, c = .5, t = TOP + .1; quad([ax, -5, az], [bx, -5, bz], [bx, t, bz], [ax, t, az], [nx, 0, nz], u, v, 0, .92);
    quad([ax, t, az], [bx, t, bz], [bx - nx * c, t, bz - nz * c], [ax - nx * c, t, az - nz * c], [0, 1, 0], u, v, .94, .99); quad([ax - nx * c, 0, az - nz * c], [bx - nx * c, 0, bz - nz * c], [bx - nx * c, t, bz - nz * c], [ax - nx * c, t, az - nz * c], [-nx, 0, -nz], u, v, .94, .99);
  } }
  const map = canvasTexture(256, 256, (g, W, H) => { const r = rng(5); g.fillStyle = '#8f8778'; g.fillRect(0, 0, W, H); const rows = 8, h = H * .92 / rows; for (let j = 0; j < rows; j++) for (let i = -1; i < 4; i++) { const x = (i + (j % 2) * .5) * 64, k = 172 + r() * 34; g.fillStyle = `rgb(${k},${k - 8},${k - 24})`; g.fillRect(x + 1, H * .08 + j * h + 1, 62, h - 2); if (x < 0) g.fillRect(x + W + 1, H * .08 + j * h + 1, 62, h - 2); }
    const wet = g.createLinearGradient(0, H * .46, 0, H * .66); wet.addColorStop(0, 'rgba(38,46,34,0)'); wet.addColorStop(.6, 'rgba(38,46,34,.72)'); wet.addColorStop(1, 'rgba(24,32,28,.9)'); g.fillStyle = wet; g.fillRect(0, H * .46, W, H); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < .5 ? '40,36,28' : '255,250,235'},${r() * .1})`; g.fillRect(r() * W, r() * H, 1 + r() * 4, 1 + r() * 9); } g.fillStyle = '#c9c1b0'; g.fillRect(0, 0, W, H * .07); }, { repeat: true });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide })); m.receiveShadow = true; m.frustumCulled = false; m.name = 'seawall'; return m;
}
// Boulders piled against the wall wherever the open ocean reaches it.
function rocks(w, lines, shelter, low) {
  const r = rng(19), step = low ? 3.4 : 1.5, at = []; for (const l of lines) for (let i = 0; i + 3 < l.length; i += 2) { const [ax, az, bx, bz] = l.slice(i, i + 4), L = Math.hypot(bx - ax, bz - az); if (ax < w.x0 - 600 || ax > w.x1 + 600 || L < .5) continue; let nx = (bz - az) / L, nz = -(bx - ax) / L; const s = seaSide(w, (ax + bx) / 2, (az + bz) / 2, nx, nz); if (!s) continue; nx *= s; nz *= s;
    for (let d = r() * step; d < Math.min(L, 900); d += step * (.6 + r() * .8)) { const x = ax + (bx - ax) * d / L, z = az + (bz - az) * d / L; if (shelter.at(x + nx * 45, z + nz * 45) > .35) continue; const o = r() * r() * 7 + .4, px = x + nx * o, pz = z + nz * o; if (w.surfaceAt(px, pz) !== 'sea') continue; at.push([px, SEA + 1.9 - o * .32 + (r() - .5) * .5, pz, .8 + r() * 1.1]); } }
  // two shapes: a worn boulder close by, a plain one far off; in stretches of coast, so only those in view are drawn
  const stone = detail => { const g = new THREE.IcosahedronGeometry(1, detail), q = g.attributes.position, v = new Vector3(); for (let i = 0; i < q.count; i++) { v.fromBufferAttribute(q, i); const k = .82 + .30 * Math.sin(v.x * 3.1 + v.y * 1.7) * Math.sin(v.z * 2.9 + 1.3) + .13 * Math.sin(v.y * 7.3 + v.x * 5.1 + v.z * 4.2); v.multiplyScalar(k); v.y = Math.min(v.y, .62); q.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; };
  const near = stone(low ? 0 : 2), farther = stone(0), map = canvasTexture(128, 128, (g, W, H) => { g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, W, H); for (let i = 0; i < 2600; i++) { const k = r() * 255 | 0; g.fillStyle = `rgba(${k},${k},${k},.16)`; const e = 1 + r() * r() * 9; g.fillRect(r() * W, r() * H, e, e * .6); } }, { repeat: true });
  const mat = new THREE.MeshLambertMaterial({ map }), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new Vector3(), sc = new Vector3(), c = new Color(), all = new THREE.Group(), N = 110; all.name = 'rocks';
  for (let k = 0; k < at.length; k += N) {
    const part = at.slice(k, k + N), cx = part.reduce((a, o) => a + o[0], 0) / part.length, cz = part.reduce((a, o) => a + o[2], 0) / part.length, m = new THREE.InstancedMesh(near, mat, part.length), lod = new THREE.LOD();
    part.forEach(([x, y, z, s], i) => { M.compose(p.set(x - cx, y, z - cz), q.setFromEuler(e.set((r() - .5) * 1.1, r() * 6, (r() - .5) * 1.1)), sc.set(s * (1 + r() * .7), s * (.8 + r() * .4), s)); m.setMatrixAt(i, M); const t = .62 + r() * .3 - (y < SEA + .8 ? .25 : 0); m.setColorAt(i, c.setRGB(t, t * .94, t * .83, THREE.SRGBColorSpace)); });
    m.receiveShadow = true; m.computeBoundingSphere(); const f = new THREE.InstancedMesh(farther, mat, part.length); f.instanceMatrix = m.instanceMatrix; f.instanceColor = m.instanceColor; f.boundingSphere = m.boundingSphere; lod.position.set(cx, 0, cz); lod.addLevel(m, 0); lod.addLevel(f, 190); all.add(lod);
  }
  return all;
}
