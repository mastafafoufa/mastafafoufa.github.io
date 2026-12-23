// The one material of the Hassan II Mosque: reads the painted ornament (attribute `layer`), lights itself at night, thins the haze high up.
import * as THREE from 'three';
import { spare } from '../../engine/level.js';
import { feed } from '../../engine/lib.js';
const LAYERS = 8;      // as many as hassan2-paint.js paints; that file is fetched by its worker only, or Safari would fetch it twice
export const ASHLAR = 0, SEBKA = 1, ZELLIJ = 2, CARVED = 3, TILES = 4, SLABS = 5, BRONZE = 6, NET = 7, PLAIN = -1, GLOW = -2, GOLD = -3;
const arrayTexture = (d, S) => { const t = new THREE.DataArrayTexture(d, S, S, LAYERS); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };

// A stand-in of flat colours at once (the mosque is up the moment its walls are), the real ornament a second later.
export function ornament(ctx) {
  const mean = [0xe6ded0, 0xd8cbb7, 0x4f9d79, 0xddd1be, 0x447d58, 0xe2dccf, 0xb39b70, 0x86b79f], d = new Uint8Array(LAYERS * 4 * 4); for (let i = 0; i < LAYERS * 4; i++) { const c = mean[i >> 2]; d.set([c >> 16, c >> 8 & 255, c & 255, 128], i * 4); }
  const u = { value: arrayTexture(d, 2) }, S = ctx.quality.level === 'high' ? 1024 : 512, done = async data => { const old = u.value; u.value = spare(ctx, await feed(ctx, arrayTexture(data, S))); old.dispose(); };
  u.ready = (async () => {
    const stone = await fetch(new URL('assets/hassan2/stone.webp', ctx.engine)).then(r => r.ok ? r.blob() : Promise.reject(r.status)).then(createImageBitmap).catch(() => null), here = async () => done(await (await import('./hassan2-paint.js')).paint(S, stone, () => new Promise(r => setTimeout(r, 16))));
    if (typeof OffscreenCanvas === 'undefined') return here();
    try { const w = new Worker(new URL('hassan2-paint.js', import.meta.url), { type: 'module' }); await new Promise((ok, no) => { w.onmessage = e => { w.terminate(); done(e.data).then(ok, no); }; w.onerror = no; w.postMessage({ S, stone }); }); } catch { await here(); }
  })(); return u;
}

export function stoneMaterial(uTex, uNight, { bump = true, pave = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: !pave, roughness: .85, envMapIntensity: .6 });
  if (pave) Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -12 });
  m.customProgramCacheKey = () => 'hassan2' + bump + pave;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTex, uNight });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${pave ? '' : 'attribute float layer;'} varying float vLayer; varying vec2 vTex; varying vec3 vAt;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vLayer = ${pave ? '5.0' : 'layer'}; vTex = uv; vAt = (modelMatrix * vec4(position, 1.0)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform mediump sampler2DArray uTex; uniform float uNight; varying float vLayer; varying vec2 vTex; varying vec3 vAt;
      float line(float d, float w) { float e = fwidth(d); return (1.0 - smoothstep(w - e, w + e, abs(d))) * clamp(2.0 * w / max(e, 1e-4), 0.0, 1.0); }`)
      .replace('#include <map_fragment>', `
      float lay = floor(vLayer + .5); vec4 orn = texture(uTex, vec3(vTex, max(lay, 0.0))); if (lay < 0.0) orn = vec4(1.0);
      ${pave ? `// marble inlay: 24 m panels, a border of rose and grey stone, an eight-pointed star in the middle
      vec2 p = vTex * 4.0, q = abs(mod(p, 24.0) - 12.0); float sq = max(q.x, q.y), di = (q.x + q.y) * .7071, st = min(sq, di), px = fwidth(st) + .001;
      vec3 base = vec3(.78, .73, .65), rose = vec3(.60, .45, .37), grey = vec3(.36, .35, .34), green = vec3(.12, .29, .22);
      base = mix(base, rose, line(sq - 11.55, .45) * .8); base = mix(base, grey, line(sq - 10.7, .12)); base = mix(base, vec3(.86, .83, .77), (1.0 - smoothstep(5.4 - px, 5.4 + px, st)));
      base = mix(base, grey, line(st - 5.4, .13)); base = mix(base, rose, line(st - 4.7, .32) * .85); base = mix(base, green, line(max(sq, di) - 2.6, .2)); base = mix(base, grey, 1.0 - smoothstep(1.2 - px, 1.2 + px, st));
      diffuseColor.rgb = base;` : ''}
      diffuseColor.rgb *= orn.rgb; ${pave ? '' : 'if (lay > -1.5) diffuseColor.rgb *= mix(.66, 1.0, smoothstep(0.0, 1.5, vAt.y));'}`)      // dust and shade where walls meet the ground
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = lay == 4.0 || lay == 6.0 ? .42 : lay == 2.0 || lay == 7.0 ? .5 : lay == 5.0 ? .62 : lay < -2.5 ? .25 : .88;`)
      .replace('#include <normal_fragment_maps>', bump ? `#include <normal_fragment_maps>
      if (lay >= 0.0) { vec2 dx = dFdx(vTex), dy = dFdy(vTex); float size = lay == 4.0 ? .11 : lay == 5.0 ? .004 : lay == 0.0 ? .02 : .06;
        vec2 dh = size * vec2(texture(uTex, vec3(vTex + dx, lay)).a - orn.a, texture(uTex, vec3(vTex + dy, lay)).a - orn.a);
        vec3 sx = -dFdx(vViewPosition), sy = -dFdy(vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection;
        normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2)); }` : '#include <normal_fragment_maps>')
      // floodlights at night; by day the light thrown back by all that pale marble
      .replace('#include <emissivemap_fragment>', `
      { float up = clamp(vAt.y / 175.0, 0.0, 1.0); vec3 warm = mix(vec3(1.0, .66, .34), vec3(1.0, .84, .58), up); float wash = ${pave ? `.03; {      // pools of light under the lamps, and warm spill along the walls
          vec2 w = vTex * 4.0 - vec2(12.0, 0.0), l = vec2(abs(abs(w.x) - 19.0), mod(w.y + 6.0, 24.0) - 12.0); if (w.y > -8.0 && w.y < 190.0) wash += .5 * exp(-dot(l, l) / 26.0);
          vec2 b = max(abs(vAt.xz - vec2(-1262.0, -1445.0)) - vec2(132.0, 78.0), 0.0); wash += .16 * exp(-length(b) / 16.0); }` : `(.13 + .62 * exp(-vAt.y / 8.0) * (.72 + .28 * sin((vAt.x + vAt.z) * .55)) + .30 * smoothstep(16.0, 40.0, vAt.y) * exp(-max(vAt.y - 40.0, 0.0) / 45.0) + .52 * smoothstep(105.0, 165.0, vAt.y))`};
        if (lay == 4.0) wash *= .45; if (lay == -2.0) wash = 2.6; if (lay == -3.0) wash = 1.2; totalEmissiveRadiance += diffuseColor.rgb * warm * wash * uNight;
        ${pave ? '' : 'totalEmissiveRadiance += diffuseColor.rgb * vec3(.23, .215, .20) * (1.0 - uNight);'} }`)
      .replace('#include <fog_fragment>', THREE.ShaderChunk.fog_fragment.replace('gl_FragColor.rgb = mix', 'fogFactor *= mix(.9, .5, smoothstep(10.0, 110.0, vAt.y)); gl_FragColor.rgb = mix'));
  };
  return m;
}
