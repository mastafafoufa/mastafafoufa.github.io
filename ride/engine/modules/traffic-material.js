// The one material every vehicle shares: paint, glass with a cabin behind it, lamps, plates, turning wheels.
import * as THREE from 'three';
import { canvasTexture } from '../lib.js';

// What a face is made of (vertex attribute aKind). 1 takes the instance colour.
export const K = { matt: 0, paint: 1, glass: 2, trim: 3, head: 4, tail: 5, plate: 6, jacket: 7, sign: 8, left: 9, right: 10, dark: 11, metal: 12 };
export const ATLAS = { w: 512, h: 256, taxi: [0, 0, 256, 60], bus: [0, 64, 320, 44], side: [0, 112, 320, 44], plate: [0, 184, 128, 32] };

function atlas() {
  const letters = ['ب', 'د', 'ه', 'و', 'ط', 'ق', 'ر', 'س'], latin = s => `700 ${s}px "Helvetica Neue",Arial,sans-serif`, arabic = s => `700 ${s}px "Geeza Pro","Noto Naskh Arabic",Arial,sans-serif`;
  return canvasTexture(ATLAS.w, ATLAS.h, (g, w, h) => {
    const box = (c, x, y, a, b) => { g.fillStyle = c; g.fillRect(x, y, a, b); }, text = (s, x, y, font, c, dir = 'ltr') => { g.font = font; g.direction = dir; g.fillStyle = c; g.fillText(s, x, y); };
    g.textAlign = 'center'; g.textBaseline = 'middle'; box('#fff', 0, 0, w, h);
    box('#f7f3e2', 0, 0, 256, 60); text('PETIT TAXI', 128, 17, latin(27), '#16181c'); text('طاكسي صغير', 128, 42, arabic(26), '#16181c', 'rtl');
    box('#0b0b0c', 0, 64, 320, 44); text('12  MARINA', 90, 87, latin(26), '#ffb52e'); text('المارينا', 245, 85, arabic(27), '#ffb52e', 'rtl');
    box('#f0ae14', 0, 112, 320, 44); text('bus', 52, 133, latin(32), '#33363b'); text('حافلة المدينة', 205, 132, arabic(30), '#33363b', 'rtl');
    for (let i = 0; i < 8; i++) {                                                  // invented pattern: three figures, a letter, two figures, a green edge
      const x = (i % 4) * 128, y = 184 + (i >> 2) * 36; box('#222', x, y, 128, 32); box('#f4f4ef', x + 2, y + 2, 124, 28); box('#2e6b4a', x + 2, y + 2, 9, 28);
      text(String(137 + i * 97), x + 38, y + 17, latin(24), '#16181c'); text(letters[i], x + 76, y + 14, arabic(22), '#16181c', 'rtl'); text(String(21 + i * 9), x + 106, y + 17, latin(24), '#16181c');
    }
  });
}

const VERT = `
attribute float aKind; attribute vec2 aText; attribute vec4 aSpin; varying float vKind; varying vec2 vText; varying vec4 vState; varying float vHash; varying vec3 vLocal; varying vec3 vRay; varying vec2 vSlide;
#ifdef PARKED
  const vec4 iState = vec4(0.);
#else
  attribute vec4 iState;       // wheel angle, steering, brake, indicator (-1 left, 1 right)
#endif
vec3 turnWheel(vec3 p) { float c = cos(iState.x), s = sin(iState.x); p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); if (aSpin.w > 1.5) { c = cos(iState.y); s = sin(iState.y); p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); } return p; }
`;
const VCOLOR = `
vColor = vec4(color, 1.); vKind = aKind; vText = aText; vState = iState; vHash = .37; float taxi = 0.;
#ifdef USE_INSTANCING_COLOR
  vHash = fract(sin(dot(instanceColor, vec3(91.7, 47.3, 153.1))) * 4375.85); taxi = step(.35, instanceColor.r) * step(instanceColor.g, .06);
  if (aKind > .5 && aKind < 1.5) vColor.rgb *= instanceColor;
  if (aKind > 6.5 && aKind < 7.5) vColor.rgb = vHash < .3 ? vec3(.03, .035, .05) : vHash < .5 ? vec3(.05, .09, .2) : vHash < .7 ? vec3(.24, .22, .19) : vHash < .85 ? vec3(.22, .05, .04) : vec3(.06, .13, .09);
#endif
if (aKind > 5.5 && aKind < 6.5) vText += vec2(floor(fract(vHash * 7.) * 4.) * .25, -floor(vHash * 1.999) * ${(36 / 256).toFixed(5)});`;
const VPOS = `
vec3 transformed = vec3(position); if (aSpin.w > .5 && aSpin.w < 2.5) transformed = turnWheel(position - aSpin.xyz) + aSpin.xyz; if (aSpin.w > 2.5) transformed = mix(aSpin.xyz, transformed, taxi);
vLocal = transformed; mat4 mw = modelMatrix;
#ifdef USE_INSTANCING
  mw = modelMatrix * instanceMatrix;
#endif
vec3 atW = (mw * vec4(transformed, 1.)).xyz; vRay = transpose(mat3(mw)) * (atW - cameraPosition); vSlide = atW.xz;`;
const FRAG = `
uniform float uNight; uniform sampler2D uAtlas; varying float vKind; varying vec2 vText; varying vec4 vState; varying float vHash; varying vec3 vLocal; varying vec3 vRay; varying vec2 vSlide;
// What a polished panel sees in a street: pale fronts with windows, sky above, asphalt below. Slides as car or rider moves.
vec3 street(vec3 R) {
  float a = atan(R.x, R.z) + dot(vSlide, vec2(.021, .017)), e = R.y / max(.05, length(R.xz)), soft = clamp(1. - fwidth(e) * 9., 0., 1.);
  vec3 sky = mix(vec3(.80, .86, .90), vec3(.24, .44, .78), smoothstep(.4, 1.8, e)); float roof = .62 + .2 * sin(a * 3.) + .1 * sin(a * 7. + 1.);
  vec3 wall = vec3(.50, .455, .385) * (.5 + .5 * smoothstep(-.4, .6, sin(a * 2. + 1.))); wall *= 1. - .5 * soft * smoothstep(.1, .5, sin(a * 30.)) * smoothstep(0., .5, sin(e * 24.));
  return mix(vec3(.13, .13, .135), mix(wall, sky, smoothstep(roof - .06, roof + .06, e)), smoothstep(-.04, .06, e));
}
void blob(vec3 p, vec3 d, vec3 c, vec3 r, vec3 tone, inout float best, inout vec3 col) {
  vec3 o = (p - c) / r, q = d / r; float A = dot(q, q), B = dot(o, q), D = B * B - A * (dot(o, o) - 1.); if (D < 0.) return; float t = (-B - sqrt(D)) / A; if (t < 0. || t > best) return;
  best = t; vec3 n = normalize((o + q * t) / r); col = tone * (.35 + .65 * max(0., n.y * .5 + abs(n.x) * .5));
}
// The cabin behind the glass, found by following the eye's ray to a few round shapes. vText = (window sill height, z of the front seats).
vec3 cabin() {
  vec3 p = vLocal, d = normalize(vRay); vec3 col; float best = 9.;
  if (vText.x > 50.) {                                                            // the bus: rows of heads against the far windows
    float te = ((d.x > 0. ? 1.15 : -1.15) - p.x) / (abs(d.x) < .001 ? .001 : d.x); vec3 e = p + d * te; col = mix(vec3(.012), vec3(.105, .115, .12), smoothstep(1.25, 1.35, e.y) * (1. - smoothstep(2.3, 2.45, e.y)) * step(te, 9.));
    for (int i = 0; i < 2; i++) { float x = (i == 0 ? .75 : -.75) * (d.x > 0. ? 1. : -1.), t = (x - p.x) / (abs(d.x) < .001 ? .001 : d.x); if (t < 0. || t > 7.) continue; vec3 q = p + d * t; float cell = floor(q.z / .82), h = fract(sin(cell * 12.9 + x * 7.) * 437.5); vec2 u = vec2((fract(q.z / .82) - .5) * .82, q.y - 1.62); float sh = 1. - smoothstep(.12, .24, abs(u.x)) * .8; if (h > .45 && length(u * vec2(1., .8)) < .105) col = mix(vec3(.055, .034, .024), vec3(.012), step(.02, u.y + (h - .5) * .1)); if (length(max(abs(u - vec2(0., -.52)) - vec2(.12, .32), 0.)) < .09) col = h > .45 ? mix(vec3(.02, .025, .04), vec3(.06, .045, .03), fract(h * 9.)) : vec3(.018, .02, .028); }
    return col;
  }
  float s = vText.x, z = vText.y, tx = ((d.x > 0. ? .74 : -.74) - p.x) / (abs(d.x) < .001 ? .001 : d.x), tz = ((d.z > 0. ? z + 1.05 : z - 1.5) - p.z) / (abs(d.z) < .001 ? .001 : d.z); vec3 e = p + d * min(tx, tz);
  col = mix(vec3(.010), vec3(.10, .108, .112), smoothstep(s + .03, s + .07, e.y) * (1. - smoothstep(s + .37, s + .43, e.y)) * (tx < tz ? smoothstep(.03, .06, abs(e.z - z + .33)) : 1.));
  for (int i = 0; i < 2; i++) { float x = i == 0 ? .36 : -.36; blob(p, d, vec3(x, s - .1, z - .34), vec3(.25, .42, .10), vec3(.034, .033, .032), best, col); blob(p, d, vec3(x, s + .35, z - .39), vec3(.13, .09, .06), vec3(.04, .038, .037), best, col); blob(p, d, vec3(x, s - .06, z - 1.2), vec3(.33, .33, .12), vec3(.03, .029, .028), best, col); }
  blob(p, d, vec3(.36, s + .02, z + .33), vec3(.18, .16, .035), vec3(.03), best, col); blob(p, d, vec3(0., s - .05, z + .75), vec3(.75, .1, .28), vec3(.05), best, col);
  #ifndef PARKED
    blob(p, d, vec3(.36, s - .06, z - .18), vec3(.23, .34, .15), vHash > .5 ? vec3(.15, .155, .165) : vec3(.045, .06, .10), best, col); blob(p, d, vec3(.36, s + .29, z - .15), vec3(.09, .125, .105), vec3(.15, .09, .055), best, col); blob(p, d, vec3(.36, s + .335, z - .175), vec3(.098, .105, .11), vec3(.03, .025, .022), best, col);
    if (vHash > .55) { blob(p, d, vec3(-.36, s - .1, z - .2), vec3(.21, .32, .14), vec3(.16, .09, .06), best, col); blob(p, d, vec3(-.36, s + .24, z - .17), vec3(.1, .135, .115), vec3(.05, .07, .09), best, col); }
  #endif
  return col;
}`;

export function vehicleMaterials(ctx) {
  const uni = { uNight: { value: 0 }, uAtlas: { value: atlas() } };
  const make = parked => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: .5 });
    m.customProgramCacheKey = () => 'vehicle' + parked; if (parked) m.defines = { ...m.defines, PARKED: 1 };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, uni);
      // aSpin: centre of the wheel this vertex belongs to; w = 1 rear, 2 front (also steers), 3 taxi roof gear (folded away unless the car is taxi red)
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + VERT).replace('#include <color_vertex>', VCOLOR)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(normal); if (aSpin.w > .5 && aSpin.w < 2.5) objectNormal = turnWheel(objectNormal);').replace('#include <begin_vertex>', VPOS);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + FRAG)
        .replace('#include <color_fragment>', `
          int kind = int(vKind + .5); diffuseColor.rgb *= vColor.rgb; if (kind == 6 || kind == 8) diffuseColor.rgb = texture2D(uAtlas, vText).rgb; if (kind == 2) diffuseColor.rgb = vec3(.002);
          if (kind == 4) { float r = length(fract(vec2(abs(vLocal.x), vLocal.y) * vec2(6.4, 7.1)) - .5); diffuseColor.rgb *= mix(1., .32, smoothstep(.30, .42, r)); }          // reflector cups
          if (kind == 5) diffuseColor.rgb *= .75 + .5 * smoothstep(.2, .3, abs(fract(vLocal.y * 14.) - .5));
          if (kind <= 1 || kind == 3) { float low = 1. - smoothstep(.12, .75, vLocal.y), n = .5 + .5 * sin(vLocal.z * 5. + vHash * 40.) * sin(vLocal.z * 13. + vLocal.y * 9.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.25, .22, .18), low * (.03 + .13 * vHash * n)); }     // road dust`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = kind == 1 ? .24 : kind == 2 || kind == 11 ? .06 : kind == 0 || kind == 7 ? .88 : kind == 12 ? .32 : .42;')
        .replace('#include <metalnessmap_fragment>', 'if (kind == 2) roughnessFactor = .05; float metalnessFactor = kind == 12 ? .55 : 0.;')
        .replace('#include <emissivemap_fragment>', `{
          float day = 1. - .94 * uNight; vec3 V = normalize(vViewPosition), R = inverseTransformDirection(reflect(-V, normal), viewMatrix); float f = pow(1. - clamp(dot(V, normal), 0., 1.), 4.);
          float gloss = kind == 1 ? .028 + .6 * f : kind == 2 ? .035 + .6 * f : kind == 11 ? .06 + .5 * f : kind == 12 ? .03 + .2 * f : kind == 4 || kind == 5 ? .10 + .4 * f : kind == 3 ? .03 + .2 * f : 0.;
          if (kind == 2) totalEmissiveRadiance += cabin() * .8 * day; if (gloss > 0.) totalEmissiveRadiance += street(R) * gloss * day;
          #ifdef PARKED
            const float on = 0.;
          #else
            const float on = 1.;
          #endif
          if (kind == 4) totalEmissiveRadiance += vec3(1., .93, .78) * (.10 + 3.6 * uNight) * on;
          if (kind == 5) totalEmissiveRadiance += vec3(1., .03, .015) * (1.9 * vState.z + .6 * uNight) * on;
          if (kind == 9 && vState.w < -.5 || kind == 10 && vState.w > .5) totalEmissiveRadiance += vec3(1.9, .7, .02);
          if (kind == 8) totalEmissiveRadiance += diffuseColor.rgb * (.08 + .4 * uNight * on);
        }`);
    };
    return m;
  };
  return { moving: make(0), parked: make(1), update() { uni.uNight.value = Math.min(1, Math.max(0, +ctx.night || 0)); } };
}
