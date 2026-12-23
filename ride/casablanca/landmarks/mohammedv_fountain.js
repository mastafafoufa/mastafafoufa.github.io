// The great round fountain. One stone mesh, one water mesh, one cloud of drops moved by the graphics card.
import * as THREE from 'three';
import { Kit } from './mohammedv_kit.js';
import { rng, canvasTexture } from '../../engine/lib.js';
export const AT = { x: 10.2, z: 441.4, r: 13.3 };

export function fountain(ctx, mat) {
  const { x, z, r: R } = AT, k = new Kit(mat.userData.atlas), low = ctx.quality.level === 'low', stone = { color: 0xe6dcc6 }, rim = { color: 0xf3ecda }; k.frame(x, z, 0);
  // paving in rings round the basin, darker where the spray falls
  const ring = (a, b, y, y2, n, o) => k.tube(0, 0, a, b, y, y2, n, { open: 1, ...o });
  const flat = (a, b, y, n, o = {}) => { for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2, u = (i + 1) / n * Math.PI * 2, f = (r, t) => [Math.sin(t) * r, y, Math.cos(t) * r]; k.quad(f(b, t), f(b, u), f(a, u), f(a, t), o); } };
  ring(R, R, 0, .16, 72, stone); flat(R - .35, R, .16, 72, stone); ring(R - .35, R - .5, .16, .52, 72, { cell: 'white', ...stone }); ring(R - .5, R - .28, .52, .6, 72, rim); ring(R - .28, R - .28, .6, .72, 72, rim); flat(R - 1.15, R - .28, .72, 72, rim); for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2, b = (i + 1) / 72 * Math.PI * 2, r = R - 1.15; k.quad([Math.sin(b) * r, .2, Math.cos(b) * r], [Math.sin(a) * r, .2, Math.cos(a) * r], [Math.sin(a) * r, .72, Math.cos(a) * r], [Math.sin(b) * r, .72, Math.cos(b) * r], { cell: 'zelBlue', sh: [.6, .6, 1, 1] }); }
  ring(7, 7, .3, .95, 48, { cell: 'zelStar' }); ring(7, 7.25, .95, 1.05, 48, rim); ring(7.25, 7.25, 1.05, 1.2, 48, rim); flat(6.6, 7.25, 1.2, 48, rim); ring(3, 3, 1, 1.75, 32, { cell: 'zelStar' }); ring(3, 3.25, 1.75, 1.85, 32, rim); ring(3.25, 3.25, 1.85, 2, 32, rim); flat(2.75, 3.25, 2, 32, rim); ring(.5, .38, 1.6, 2.6, 16, rim); ring(.38, .8, 2.6, 2.85, 16, rim); flat(0.01, .8, 2.85, 16, rim);
  const m = k.mesh(mat, 'fountain'); ctx.scene.add(m); ctx.solids.add({ x, z, r: R });

  const time = { value: 0 }, night = { value: 0 }, sun = { value: new THREE.Vector3(0, 1, 0) };
  // water: small crossing ripples, rings spreading from where the jets fall
  const wg = new THREE.BufferGeometry(), wp = []; for (const [r, y, r0] of [[R - 1.1, .5, 6.9], [6.7, 1.1, 2.9], [2.8, 1.92, .3]]) for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, b = (i + 1) / 48 * Math.PI * 2, f = (r, a) => wp.push(x + Math.sin(a) * r, y, z + Math.cos(a) * r); f(r, a); f(r, b); f(r0, a); f(r0, a); f(r, b); f(r0, b); }
  wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.setAttribute('normal', new THREE.Float32BufferAttribute(wp.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  const wm = new THREE.MeshStandardMaterial({ color: 0x4f9fa6, roughness: .12, metalness: .1, emissive: 0x1f6f8c, emissiveIntensity: 0 });
  wm.onBeforeCompile = s => { s.uniforms.uT = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uT;').replace('#include <color_fragment>', `#include <color_fragment>
      vec2 p=vW.xz-vec2(${x.toFixed(2)},${z.toFixed(2)}); float r=length(p), a=atan(p.x,p.y); vec2 g=vec2(0.);
      for(int i=0;i<4;i++){float f=float(i); vec2 d=vec2(cos(f*2.1+.4),sin(f*2.1+.4)); g+=d*cos(dot(p,d)*(5.+f*3.3)+uT*(2.4+f))*.05;}
      float ringA=sin(r*9.-uT*7.)*.05*smoothstep(13.,5.,r); g+=normalize(p+1e-4)*ringA;
      float foam=smoothstep(.55,1.,sin(a*12.)*.5+.5)*smoothstep(1.3,.0,abs(r-9.3))+smoothstep(.9,.1,abs(r-7.6))*.6+smoothstep(.7,.1,abs(r-3.6))*.7; foam*=.55+.45*sin(p.x*17.+uT*5.)*sin(p.y*19.-uT*6.);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.97,.97),clamp(foam,0.,.85));`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+(viewMatrix*vec4(g.x,0.,g.y,0.)).xyz);'); };
  const water = new THREE.Mesh(wg, wm); water.name = 'fountain water'; water.receiveShadow = true; ctx.scene.add(water);

  // jets: every drop flies its own parabola for ever; mist hangs behind the tall one
  const rand = rng(77), N = low ? 2200 : 8000, O = new Float32Array(N * 3), V = new Float32Array(N * 3), Q = new Float32Array(N * 3), jets = [];
  jets.push([0, 0, 2.9, 0, 15.2, .28, 1.6]); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; jets.push([Math.sin(a) * 1.9, Math.cos(a) * 1.9, 2, 0, 9.6, .16, .55]); }
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; jets.push([Math.sin(a) * 5.1, Math.cos(a) * 5.1, 1.1, 0, 7.6, .16, .42]); jets.push([Math.sin(a) * 10.9, Math.cos(a) * 10.9, .5, -2.7, 6, .1, .4]); } for (let i = 0; i < 6; i++) { const a = (i + .5) / 6 * 6.2832; jets.push([Math.sin(a) * 6.4, Math.cos(a) * 6.4, 1.2, 1.9, 5.2, .1, .3]); }
  const total = jets.reduce((s, j) => s + j[6], 0); let n = 0; jets.forEach((j, i) => { const c = i === jets.length - 1 ? N - n : Math.floor(N * j[6] / total); for (let e = 0; e < c; e++, n++) { const l = Math.hypot(j[0], j[1]) || 1, ux = j[0] / l, uz = j[1] / l, sp = j[5] * (.1 + rand() * rand() * 1.1), a = rand() * 6.2832, v = j[4] * (1 - rand() * rand() * .3), mist = rand() < .035 ? 1 : 0; O.set([j[0] + x, j[2], j[1] + z], n * 3); V.set([ux * j[3] + Math.sin(a) * sp, v, uz * j[3] + Math.cos(a) * sp], n * 3); Q.set([rand(), i ? (i < 9 ? .25 : i % 2 ? .6 : .85) : .1, mist], n * 3); } });
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(O, 3)); pg.setAttribute('vel', new THREE.BufferAttribute(V, 3)); pg.setAttribute('par', new THREE.BufferAttribute(Q, 3)); pg.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, 6, z), 16);
  const dot = canvasTexture(64, 64, g => { const l = g.createRadialGradient(32, 32, 0, 32, 32, 31); l.addColorStop(0, 'rgba(255,255,255,1)'); l.addColorStop(.35, 'rgba(255,255,255,.75)'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.fillRect(0, 0, 64, 64); });
  const pm = new THREE.PointsMaterial({ map: dot, size: .3, transparent: true, depthWrite: false, opacity: .9 });
  pm.onBeforeCompile = s => { Object.assign(s.uniforms, { uT: time, uN: night, uS: sun });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 vel, par; uniform float uT, uN; uniform vec3 uS; varying vec4 vJ;')
      .replace('#include <begin_vertex>', `float life=2.*vel.y/9.8, t=fract(uT/life+par.x)*life, sway=sin(uT*.7)*.5+.4; vec3 transformed=position+vec3(vel.x*t+sway*.045*t*t*vel.y*.1, max(vel.y*t-4.9*t*t, -(position.y-.5)), vel.z*t);
        vec3 look=normalize(transformed-cameraPosition); float into=pow(max(dot(look,uS),0.),6.), ang=degrees(acos(clamp(dot(look,-uS),-1.,1.)));
        // sun behind the water: it lights up. Sun behind you, low: a piece of rainbow, red outside at 42 degrees
        vec3 bow=vec3(smoothstep(2.,0.,abs(ang-42.)),smoothstep(2.,0.,abs(ang-41.)),smoothstep(2.4,0.,abs(ang-39.6)))*(1.-uN);
        float spark=pow(fract(par.x*91.7+uT*1.7),12.); vec3 lamp=mix(mix(vec3(.35,.75,1.),vec3(.3,1.,.62),smoothstep(.3,.5,par.y)),vec3(1.,.72,.35),smoothstep(.62,.8,par.y));
        vJ=vec4(mix(vec3(.88,.94,.97)*(1.+into*.9+spark*.8), lamp*(.75+spark), uN)+bow*.55, mix(.55+.4*spark, .06, par.z)*smoothstep(0.,.05,t)*(1.-.35*t/life));`)
      .replace('gl_PointSize = size;', 'gl_PointSize = size*(.45+1.*t/life)*mix(1.,8.,par.z);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vJ;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor*=vJ;'); };
  const drops = new THREE.Points(pg, pm); drops.name = 'fountain jets'; drops.renderOrder = 3; ctx.scene.add(drops);
  return { update() { const c = ctx.camera.position, d = Math.hypot(c.x - x, c.z - z); water.visible = m.visible = d < 700; drops.visible = d < 420; time.value = ctx.time % 1000; night.value = ctx.night || 0; wm.emissiveIntensity = night.value * 1.2; if (ctx.sun) sun.value.copy(ctx.sun.dir); } };
}
