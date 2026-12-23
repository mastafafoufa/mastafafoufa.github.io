// Stone paving of the square and the forecourts, laid to the lines of the square; wet and dark where the fountain's spray falls.
import * as THREE from 'three';
import { rng, canvasTexture, loadTexture } from '../../engine/lib.js';
import { AT } from './mohammedv_fountain.js';
const AREAS = [        // outline, then holes for the flower beds
  [[[1.5, 390], [66.5, 412], [57, 440.5], [61.5, 441.5], [46.5, 476], [40.5, 476.3], [34, 498], [36.5, 512], [19, 506], [-34, 482.6], [-33, 479], [-27, 460], [-19, 440], [-9.5, 417], [-2.5, 400]]],
  [[[82, 421.6], [104.6, 429], [73, 511.5], [54.5, 505]], [[85, 429], [95, 431.7], [91, 441], [82, 438]], [[81, 441.4], [90, 444], [87.5, 452], [78, 449]], [[66.5, 479], [75.5, 482], [72, 491], [63, 488]], [[61.5, 491.4], [71.5, 494], [67.5, 503.5], [58, 500]]],
  [[[-36, 490.6], [33.5, 519.6], [29, 531], [18, 536.5], [8.4, 532.8], [13.5, 519.3], [-32.4, 502], [-37.5, 515.4], [-44.5, 512.5]]],
];
export function paving(ctx) {
  const P = [], U = [], c = Math.cos(.36), s = Math.sin(.36);
  for (const [ring, ...holes] of AREAS) { const V = r => r.map(p => new THREE.Vector2(p[0], p[1])), all = [ring, ...holes].flat(); for (const f of THREE.ShapeUtils.triangulateShape(V(ring), holes.map(V))) { const [a, b, d] = f.map(i => all[i]), up = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) < 0; for (const p of up ? [a, b, d] : [a, d, b]) { P.push(p[0], .148, p[1]); U.push((p[0] * c + p[1] * s) / 8, (p[1] * c - p[0] * s) / 8); } } }
  const n = 16, draw = relief => (g, w) => { const r = rng(21), q = w / n; g.fillStyle = relief ? '#b8b8b8' : '#cdc2ad'; g.fillRect(0, 0, w, w); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const v = r(), u = r(), band = i === 0 || j === 0, dia = (i === 8 && j === 8), t = Math.round((v - .5) * 34); if (relief) g.fillStyle = `rgb(${190 + t * .8},${190 + t * .8},${190 + t * .8})`; else { const b = band ? [176, 146, 124] : dia ? [126, 138, 126] : u < .06 ? [186, 172, 150] : [209, 199, 179]; g.fillStyle = `rgb(${b.map(k => k + t).join()})`; } g.fillRect(i * q + 1.5, j * q + 1.5, q - 3, q - 3); if (!relief) { g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(i * q + 1.5, j * q + 1.5, q - 3, 2); } }
    g.strokeStyle = relief ? '#606060' : '#a09480'; g.lineWidth = 2; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * q, 0); g.lineTo(i * q, w); g.moveTo(0, i * q); g.lineTo(w, i * q); g.stroke(); }
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() < .5 ? '60,50,38' : '255,250,235'},${r() * .16})`; const z = 1 + r() * 3; g.fillRect(r() * w, r() * w, z, z); } if (!relief) for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(45,40,34,.4)'; g.beginPath(); g.ellipse(r() * w, r() * w, 1 + r() * 4, 1 + r() * 3, r() * 3, 0, 6.3); g.fill(); } };
  const px = ctx.quality.level === 'low' ? 512 : 1024, m = new THREE.MeshStandardMaterial({ map: canvasTexture(px, px, draw(false), { repeat: true }), bumpMap: canvasTexture(px, px, draw(true), { repeat: true, data: true }), bumpScale: 1.6, roughness: .82, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const grey = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1), grain = { value: grey }; grey.needsUpdate = true; loadTexture(ctx, 'centre/render.webp', { data: true }).then(ctx.upload).then(t => { grain.value = t; }, () => {});
  m.onBeforeCompile = q => { q.uniforms.tG = grain; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position.xz;');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vP; uniform sampler2D tG;')
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat a1=texture2D(tG,vP*.021).r, a2=texture2D(tG,vP*.2).r, wet=1.-smoothstep(13.6,17.5,length(vP-vec2(${AT.x},${AT.z}))+(a1-.5)*9.+(a2-.5)*5.); diffuseColor.rgb*=(1.+(a1-.5)*.55+(a2-.5)*.28)*mix(1.,.52,wet);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.16,wet*.9);'); };
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  const k = new THREE.Mesh(g, m); k.name = 'square paving'; k.receiveShadow = true; k.renderOrder = 1; ctx.scene.add(k);
}
