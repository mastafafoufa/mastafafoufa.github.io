// The one material every facade, roof and parapet shares. Which cell of the atlas a pixel shows is worked out here from the wall's own bays and floors.
import * as THREE from 'three';
import { spare } from '../level.js';
import { facadeAtlas, softRender, photoRender, BLANK, DEPTH } from './buildings-art.js';

export function facadeMaterial(ctx) {
  const lvl = ctx.quality.level, { a, b } = facadeAtlas(lvl === 'high' ? 256 : 128), relief = { high: 70, mid: 35, low: 0 }[lvl] ?? 0; spare(ctx, a); spare(ctx, b);
  const U = { uA: { value: a }, uB: { value: b }, uWall: { value: softRender() }, uNight: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSky: { value: new THREE.Color(.2, .42, .8) }, uHaze: { value: new THREE.Color(.7, .8, .9) }, uRing: { value: 250 } };
  const later = () => photoRender(new URL('assets/buildings/render.webp', ctx.engine), lvl === 'high' ? 1024 : 512).then(ctx.upload).then(t => { U.uWall.value.dispose(); U.uWall.value = t; }).catch(e => console.warn('render.webp', e));
  if (ctx.status.ready) later(); else ctx.events.on('ready', later);
  const m = new THREE.MeshStandardMaterial({ roughness: .9 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    const vary = 'varying vec4 vS, vW, vC, vA, vF, vK; varying vec3 vWp, vWn;\n';
    s.vertexShader = 'attribute vec4 aS, aW, aC, aA, aF, aK;\n' + vary + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = aS; vW = aW; vC = aC; vA = aA; vF = aF; vK = aK; vWp = position; vWn = normal;');
    s.fragmentShader = 'precision highp sampler2DArray;\n#define RELIEF ' + relief + '\nuniform sampler2DArray uA, uB; uniform sampler2D uWall; uniform float uNight, uRing; uniform vec3 uSun, uSky, uHaze;\n' + vary + `
      float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      bool bit(float mask, float f) { return mod(floor(mask / exp2(mod(f, 8.)) + .001), 2.) > .5; }
      vec3 bN, bGlow; float bRough, bShade, bGlass, bLit;
      ` + s.fragmentShader
      .replace('#include <color_fragment>', `
      { float type = floor(vK.x + .5), dist = distance(vWp, cameraPosition), seed = vW.a, y = vS.y, age = floor(vC.a * 255. + .5); float t = floor(age / 16.); age = (age - t * 16.) / 15.;
        vec3 N = normalize(vWn), wall = vW.rgb * vW.rgb, acc = vC.rgb * vC.rgb, col; bN = N; bRough = .92; bShade = 1.; bGlass = 0.; bGlow = vec3(0.); bLit = 1.;
        if (type < 2.5 || type > 5.5) {
          float fH = vF.x / 50., gH = vF.y / 40., n = floor(vF.z + .5), top = gH + n * fH, L = vS.z, nB = floor(vK.y + .5), gw = vK.z / 20., U = floor(vA.x + .5), G = floor(vA.z + .5), mask = floor(vA.w + .5), per = floor((vF.w + .5) / 16.), ph = floor(vF.w + .5) - per * 16.;
          bool gr = y < gH && type < 5.5, deco = U == 0. || U == 2. || U == 17.; float fy = clamp(floor((y - gH) / fH), 0., max(0., n - 1.)); vec2 size, uv; float layer = ${BLANK}., bay = 0.; bool bal = false, frieze = false;
          vec3 T = vec3(-N.z, 0., N.x), V = normalize(cameraPosition - vWp);
          if (gr) { size = vec2(max(gw, 1.), gH); uv = vec2(vS.w, y / gH); }
          else if (y > top && deco && type > 1.5 && type < 5.5 && nB > .5) { float w = max(1., floor(L / 1.1 + .5)); size = vec2(L / w, 1.05); uv = vec2(vS.x / size.x, (y - top) / size.y); frieze = true; }
          else { size = vec2(L / max(nB, 1.), fH); uv = vec2(vS.x / size.x, (y - gH) / fH - fy); }
          bay = floor(uv.x); uv.x -= bay; uv.y = min(uv.y, 1.);
          // half of the windows follow the house's habit, the others do as they please
          vec2 id = vec2(bay + floor(L * 7.) + (gr ? 91. : 0.), fy + floor(seed * 255.) * 3.1); float r = h21(id), v = r < .4 ? floor(fract(seed * 7.7) * 4.) : floor(fract(r * 17.3) * 4.);
          if (frieze) layer = 64. + floor(fract(seed * 5.3) * 4.);
          else if (gr) { layer = G == 11. ? 47. : G == 12. ? 50. : layer; if (type > .5 && gw > .5) { layer = G * 4. + v; if (abs(bay - vK.w) < .5) layer = G == 11. ? 44. : G == 10. ? 42. : G == 13. ? 54. : G == 15. ? 61. : 49.; } }
          else if (type > 5.5) layer = fy > n - 1.5 ? 55. : fy > n - 3.5 ? 52. : 53.;
          else if (type > .5 && nB > .5 && y < top) { bal = bit(mask, fy) && abs(mod(bay, per) - ph) < .5; layer = (bal ? floor(vA.y + .5) : U) * 4. + v; }
          vec2 gx = vec2(dFdx(vS.x) / size.x, dFdx(y) / size.y), gy = vec2(dFdy(vS.x) / size.x, dFdy(y) / size.y);
          #if RELIEF > 0
          if (dist < float(RELIEF) && layer != ${BLANK}.) {   // look into the recesses, and let the reveals throw their shadow
            float fade = 1. - smoothstep(float(RELIEF) * .6, float(RELIEF), dist); vec3 vt = vec3(dot(V, T), V.y, max(dot(V, N), .24)); vec2 st = -vt.xy / vt.z * ${DEPTH} * fade / size; float d = 0., q = 0., p0 = 0.;
            for (int i = 0; i < 16; i++) { q = textureGrad(uB, vec3(clamp(uv + st * d, .002, .998), layer), gx, gy).z; if (d >= q) break; p0 = d; d += .0667; }
            if (d > 0.) for (int i = 0; i < 5; i++) { float c = (p0 + d) * .5; if (c >= textureGrad(uB, vec3(clamp(uv + st * c, .002, .998), layer), gx, gy).z) d = c; else p0 = c; } uv = clamp(uv + st * d, .002, .998);
            vec3 lt = vec3(dot(uSun, T), uSun.y, dot(uSun, N)); d = textureGrad(uB, vec3(uv, layer), gx, gy).z;
            if (lt.z > .02 && d > .05) { vec2 ls = lt.xy / max(lt.z, .15) * ${DEPTH} * d / size; float o = 0.; for (int i = 1; i < 7; i++) { float k = float(i) / 7.; vec2 p = uv + ls * k; if (p.x < 0. || p.x > 1. || p.y > 1.) break; o = max(o, (d * (1. - k) - .03 - textureGrad(uB, vec3(p, layer), gx, gy).z) * 14.); } bLit = 1. - clamp(o, 0., 1.) * fade; }
          }
          #endif
          vec4 A = textureGrad(uA, vec3(uv, layer), gx, gy), B = textureGrad(uB, vec3(uv, layer), gx, gy);
          float trimK = max(0., 1. - A.g - A.b - A.a), l = A.r * A.r * 1.3; vec3 trim = t < .5 ? vec3(.07, .045, .03) : t < 1.5 ? vec3(.62, .6, .55) : t < 2.5 ? vec3(.09, .1, .11) : t < 3.5 ? vec3(.03, .12, .07) : t < 4.5 ? vec3(.3, .31, .32) : vec3(.2, .06, .035);
          // weather: salt air and rain. Stains, streaks under ledges, splashed feet, flaking paint
          vec2 wp = vec2(vS.x + seed * 97., y); vec4 fine = texture2D(uWall, wp * .42), wide = texture2D(uWall, wp * vec2(.11, .083) + .37); float slow = texture2D(uWall, wp * .021 + .1).b, rain = texture2D(uWall, wp * vec2(.19, .021) + .6).b * .6 + texture2D(uWall, wp * vec2(.47, .05)).b * .4;
          float far = smoothstep(55., 90., dist), sunny = step(0., dot(uSun, N)), below = gr ? gH - y : bal ? 9. : (1. - uv.y) * fH, under = (gr || bit(mask, fy + 1.) || fy > n - 1.5) && !frieze ? exp(-below * .9) : 0.;
          float streak = smoothstep(.52, .24, rain), dirt = 1. - (.12 + .88 * age) * (.2 * smoothstep(.62, .3, wide.b * .3 + slow * .7) + .1 * smoothstep(.5, .1, wide.b) + streak * (.46 * under + .34 * exp(-abs(y - top + .3) * .5) + .3 * smoothstep(.34, .0, uv.y) * float(!gr)) + .3 * smoothstep(1.1, 0., y + (wide.b - .5))) - .1 * (.5 - fine.b);
          float peel = smoothstep(.3, .5, wide.a) * step(.55, age) * smoothstep(.55, .35, slow) * A.g;
          if (type < 5.5 && !gr && !frieze) { float e = y - top; l *= 1. + .07 * smoothstep(.12, .05, abs(e)) - .2 * smoothstep(-.7, -.25, e) * step(e, -.12);
            if (bal) { float paint = smoothstep(uRing * .75, uRing, dist); if (y - gH - fy * fH < 1. && uv.x > .04 && uv.x < .96) { A = mix(A, vec4(.88, 1., 0., 0.), paint); l = mix(l, mix(.45, 1., mod(floor(seed * 255. + .5), 2.)), paint); trimK *= 1. - paint; } }
            if (bit(mask, fy + 1.) && fy < n - 1.5 && per < 1.5) l *= 1. - .3 * far * sunny * smoothstep(.62, .75, uv.y); }
          vec3 stain = mix(vec3(1.), vec3(.95, .87, .77), clamp((1. - dirt) * 1.6, 0., 1.));
          col = (mix(wall * dirt * stain, vec3(.36, .29, .22), peel) * A.g + acc * A.b * mix(1., dirt, .7) * (.8 + .4 * fine.b) + trim * trimK * (.8 + .4 * wide.b)) * l;
          bShade = B.a * mix(.72, 1., smoothstep(0., 3.5, y)); vec2 nt = (B.rg - .502) * 2. + (fine.rg - .5) * 1.1 * (1. - A.a) * (1. - smoothstep(8., 45., dist)); bN = normalize(N + T * nt.x + vec3(0., nt.y, 0.)); bRough = .95 - .12 * fine.b;
          if (A.a > .01) {
            float g = A.a; vec2 w = vec2(h21(id + 3.1), h21(id + 7.7)) - .5; vec3 R = reflect(-V, normalize(N + (T * w.x + vec3(0., w.y, 0.)) * .035)); float F = .1 + .9 * pow(1. - max(dot(N, V), 0.), 4.);
            // the houses across the street stand in the glass, with sky over them
            float k = 13. / max(dot(R, N), .07), ra = vS.x + dot(R, T) * k, rh = y + R.y * k, soft = clamp(fwidth(rh) * 1.5, .2, 6.), wn = smoothstep(.3, .34, fract(ra / 3.1)) * smoothstep(.72, .68, fract(ra / 3.1)) * smoothstep(.25, .3, fract(rh / 3.2)) * smoothstep(.85, .8, fract(rh / 3.2)) * (1. - smoothstep(.5, 2., soft)); if (dist > 90.) wn = .2;
            vec3 street = uHaze * mix(vec3(.5, .47, .41), vec3(.12, .13, .14), max(wn * .8, smoothstep(.6, -.4, rh) * .6)), sky = mix(uHaze, uSky, smoothstep(0., .7, R.y)); sky = mix(street, sky, smoothstep(-soft, soft, rh - 11. - 9. * h21(vec2(floor(ra / 17.), 5.)))); if (U == 6. && !gr) { F = F * .6 + .32; sky *= vec3(.5, .68, .84) * (.88 + .24 * r) * (1. - .45 * smoothstep(.26, .2, uv.y)); }
            float dark = 1. - smoothstep(.1, .5, l); vec3 room = vec3(.05, .05, .048);
            if (dist < 60.) {   // a box of a room behind every pane; shops have shelves
              vec3 e = vec3(-dot(V, T), -V.y, max(dot(V, N), .02)), o = vec3(uv.x * size.x, uv.y * size.y, 0.); float W = size.x, H = gr ? 3.3 : size.y, Z = gr ? 3.6 : 2.6, tx = (e.x > 0. ? W - o.x : -o.x) / (abs(e.x) < 1e-4 ? 1e-4 : e.x), ty = (e.y > 0. ? max(H - o.y, .01) : -o.y) / (abs(e.y) < 1e-4 ? 1e-4 : e.y), tz = Z / e.z, tt = min(tx, min(ty, tz)); vec3 q = o + e * tt;
              vec2 sp = tt == tz ? q.xy : q.zy, sk = h21(id + 5.) < .5 ? vec2(.11, .38) : vec2(.34, .62), cell = floor(sp / sk); float hue = h21(cell + id), full = h21(id + 8.) * .75; vec3 tone = hue < .3 ? vec3(.75, .7, .6) : hue < .5 ? vec3(.55, .16, .1) : hue < .65 ? vec3(.12, .25, .36) : hue < .8 ? vec3(.16, .3, .18) : vec3(.6, .42, .14); vec3 goods = mix(vec3(.3, .25, .19) * (.5 + .9 * step(fract(sp.y / sk.y), .09)), tone, step(.09, fract(sp.y / sk.y)) * step(full, h21(cell * 1.7 + id)) * step(fract(sp.y / sk.y), .4 + .45 * h21(cell + 9.)) * step(.12, fract(sp.x / sk.x)));
              room = tt == ty ? (e.y > 0. ? vec3(.8, .8, .76) : vec3(.42, .38, .33)) : gr ? goods : vec3(.55, .5, .42); room *= (.16 + .84 * exp(-q.z * .75)) * (gr ? .3 : .16) * (.7 + .6 * r); }
            col = mix(col, l * vec3(.34, .31, .26) * .55 * mix(1., .75, fine.b), g); vec3 day = room * dark * (1. - uNight) * uHaze; bGlow += (day * (1. - F) + sky * F) * g * mix(.6, 1., bLit) * (1. - .25 * streak); bGlass = g; bRough = mix(bRough, .12, g);
            float on = step(1. - (gr ? .5 : .38) * uNight, fract(r * 7.13)); bGlow += on * uNight * g * mix(vec3(1., .58, .24), vec3(.8, .88, 1.), step(.3, w.x)) * (l + dark * (.12 + room * 5.)) * .95;
          }
        } else {
          vec4 near = texture2D(uWall, vWp.xz * .21 + vWp.y * .17), wide = texture2D(uWall, vWp.xz * .043 + vWp.y * .05 + seed); col = wall;
          if (type > 3.5 && type < 4.5) { col *= .55 + .6 * wide.b + .3 * near.b; col = mix(col, vec3(.2, .19, .18), .4 * smoothstep(.5, .3, texture2D(uWall, vWp.xz * .013 + seed).b)); }
          else if (type > 4.5) { float w = .19, f = clamp(fwidth(vS.x) / w * 1.5, 0., 1.), c = abs(sin(vS.x / w * 3.14159)); col *= mix(.35 + .85 * c, .88, f) * (.7 + .6 * near.b); bRough = .35; }
          else { col *= .62 + .5 * wide.b + .22 * near.b; bN = normalize(N + vec3(near.r - .5, 0., near.g - .5) * .6 * (1. - smoothstep(8., 45., dist))); }
        }
        diffuseColor.rgb = col; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = bRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(bN, 0.)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += bGlow;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= bLit; reflectedLight.directSpecular *= bLit; reflectedLight.indirectDiffuse *= bShade; reflectedLight.indirectSpecular *= bShade * (1. - bGlass);');
  };
  return { material: m, uniforms: U };
}

// Things that stick out near the rider: vertex colours and one small texture. Rows from the top: solid, louvres, plain bars, Art Deco ironwork.
export const ROW = { solid: [.8, .95], slats: [.504, .746], bars: [.258, .496], iron: [.008, .246] };
export function detailMaterial(U) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 64);
  for (let y = 0; y < 64; y += 4) { g.fillStyle = '#fff'; g.fillRect(0, 64 + y, 256, 4); g.fillStyle = '#6f6f6f'; g.fillRect(0, 64 + y, 256, 1.6); } g.fillStyle = '#fff'; for (let x = 0; x < 256; x += 64) { g.fillRect(x, 64, 5, 64); g.fillRect(x + 59, 64, 5, 64); } g.fillRect(0, 64, 256, 4); g.fillRect(0, 124, 256, 4); g.fillRect(0, 94, 256, 4);
  g.strokeStyle = '#fff'; g.lineWidth = 4;
  for (const y of [128, 192]) { g.save(); g.beginPath(); g.rect(0, y + 1, 256, 62); g.clip(); g.translate(0, y); g.fillRect(0, 2, 256, 6); g.fillRect(0, 54, 256, 4); if (y < 150) for (let x = 0; x < 256; x += 16) g.fillRect(x + 6, 2, 4, 56);
    else for (let x = 0; x < 256; x += 64) { g.fillRect(x + 2, 2, 4, 56); g.fillRect(x + 58, 2, 4, 56); g.beginPath(); g.arc(x + 32, 31, 14, 0, 7); g.stroke(); g.fillRect(x + 30, 8, 4, 10); g.fillRect(x + 30, 45, 4, 10); g.fillRect(x + 6, 29, 12, 4); g.fillRect(x + 46, 29, 12, 4); g.beginPath(); g.arc(x + 32, 31, 5, 0, 7); g.fill(); } g.restore(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, vertexColors: true, roughness: .85, side: THREE.DoubleSide, alphaToCoverage: true, alphaTest: .12 });
  m.onBeforeCompile = s => { s.uniforms.uWall = U.uWall;      // the same weather as the walls
    s.vertexShader = 'varying vec3 vP, vM;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vM = normal;');
    s.fragmentShader = 'uniform sampler2D uWall; varying vec3 vP, vM;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q = abs(vM.y) > .7 ? vP.xz : vec2(vP.z * vM.x - vP.x * vM.z, vP.y); vec4 a = texture2D(uWall, q * .42), b = texture2D(uWall, q * vec2(.13, .1) + .2); diffuseColor.rgb *= mix(vec3(1.), vec3(.95, .89, .8), smoothstep(.55, .2, b.b)) * (.9 + .2 * a.b) * (1. - .42 * smoothstep(.5, .15, b.b)); }`); };
  return m;
}
