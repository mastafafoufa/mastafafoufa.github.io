// Red flags with the green star: a row on the square and one on each public roof. One draw call, moved by the wind in the shader.
import * as THREE from 'three';
import { canvasTexture } from '../../engine/lib.js';
import { Kit } from './mohammedv_kit.js';
const LIST = [...Array.from({ length: 7 }, (_, i) => [-28 + i * .9, 471 - i * 2.35, .13, 7.6 + (i % 3) * .9, 1.75]), [86.9, 469.2, 18.4, 5, 2.4], [-51, 327, 13.6, 5, 2.2], [56, 234, 21.9, 6, 2.8], [-26.5, 516, 15.7, 4.5, 2.2]];      // x, z, foot, pole, size

export function flags(ctx, mat) {
  const k = new Kit(mat.userData.atlas), P = [], N = [], U = [], S = [], I = [], X = 12, Y = 4; k.frame(0, 0, 0);
  for (const [x, z, y, h, s] of LIST) { k.tube(x, z, .07, .04, y, y + h, 8, { color: 0xe4e4e0 }); k.dome(x, z, .09, y + h, .12, { color: 0xc9a24a }); if (y < 1) { k.box(x, 0, z, .5, .25, .5, { color: 0xb8afa0 }); ctx.solids.add({ x, z, r: .15 }); }
    const b = P.length / 3, w = s * 1.5, a = 1.03 + Math.sin(x * 7.3 + z) * .34, wx = Math.sin(a), wz = Math.cos(a); for (let j = 0; j <= Y; j++) for (let i = 0; i <= X; i++) { const u = i / X; P.push(x + wx * u * w, y + h - .1 - s * (1 - j / Y), z + wz * u * w); N.push(-wz, 0, wx); U.push(u, j / Y); S.push(u * w, x * 3.1 + z); if (i < X && j < Y) { const a = b + j * (X + 1) + i; I.push(a, a + 1, a + X + 2, a, a + X + 2, a + X + 1); } } }
  const poles = k.mesh(mat, 'flag poles'); ctx.scene.add(poles);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('sway', new THREE.Float32BufferAttribute(S, 2)); g.setIndex(I);
  const cloth = canvasTexture(384, 256, (c, w, h) => { c.fillStyle = '#c1272d'; c.fillRect(0, 0, w, h); c.strokeStyle = '#006233'; c.lineWidth = 11; c.lineJoin = 'miter'; c.beginPath(); for (let i = 0; i < 5; i++) { const a = i * 4 * Math.PI / 5; c.lineTo(w / 2 + Math.sin(a) * 66, h / 2 + 4 - Math.cos(a) * 66); } c.closePath(); c.stroke(); });       // the star is woven of five crossing lines
  const time = { value: 0 }, m = new THREE.MeshStandardMaterial({ map: cloth, side: THREE.DoubleSide, roughness: .8, emissive: 0x7a1216, emissiveIntensity: .12 });
  m.onBeforeCompile = s => { s.uniforms.uT = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 sway; uniform float uT;').replace('#include <beginnormal_vertex>', 'float ph=sway.x*2.6-uT*6.+sway.y, am=.16*sqrt(sway.x); vec3 objectNormal=normalize(normal-vec3(.86,0.,.51)*cos(ph)*am*2.6);').replace('#include <begin_vertex>', 'vec3 transformed=position+normal*sin(ph)*am-vec3(0.,.06*sway.x*sway.x*(1.+.3*sin(uT*1.3+sway.y)),0.);'); };
  const f = new THREE.Mesh(g, m); f.name = 'flags'; f.castShadow = ctx.quality.level === 'high'; ctx.scene.add(f);
  return { update() { time.value = ctx.time % 1000; f.visible = poles.visible = Math.hypot(ctx.camera.position.x - 20, ctx.camera.position.z - 400) < 650; } };
}
