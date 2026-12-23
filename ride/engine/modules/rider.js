// The bicycle and its rider. Shapes: assets/rider (bicycle.js curves, sculpt.py figure). Here: the pose, every frame.
// All bones are flat: each one holds the whole move from rest pose to now, in the bike's own space (x left, y up, z forward).
import * as THREE from 'three';
import { canvasTexture } from '../lib.js';
import { fetchOnce } from '../world.js';
import { build, BONES, AXLE_F, AXLE_R, BB, ARM, PEDAL, STEER_AT, STEER_AXIS, DIAL, BELL } from '../assets/rider/bicycle.js';
const { clamp, lerp, smoothstep, damp } = THREE.MathUtils, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), M4 = () => new THREE.Matrix4(), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);

async function figure(ctx) {
  const r = await fetchOnce(new URL('assets/rider/rider.bin.gz', ctx.engine)); if (!r.ok) throw new Error('rider.bin.gz ' + r.status);
  const buf = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), len = new Uint32Array(buf, 0, 1)[0], info = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))), n = info.n; let o = 4 + len;
  const take = (T, k, count = n) => { const a = new T(buf, o, count * k); o += a.byteLength; return a; }, p16 = take(Int16Array, 4), nor = take(Int8Array, 4), col = take(Uint8Array, 4), surf = take(Uint8Array, 4), bone = take(Uint8Array, 4), weight = take(Uint8Array, 4), index = take(Uint16Array, 1, info.index);
  const pos = new Float32Array(n * 3), rgb = new Float32Array(n * 4), kind = new Float32Array(n * 4), c = new THREE.Color(); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) pos[i * 3 + k] = p16[i * 4 + k] / 1e4; c.setRGB(col[i * 4] / 255, col[i * 4 + 1] / 255, col[i * 4 + 2] / 255, THREE.SRGBColorSpace); rgb.set([c.r, c.g, c.b, col[i * 4 + 3] / 255], i * 4); kind.set([surf[i * 4] / 255, surf[i * 4 + 1] / 255, surf[i * 4 + 2] / 255, surf[i * 4 + 3]], i * 4); }
  const at = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 4, true), color: new THREE.BufferAttribute(rgb, 4), surf: new THREE.BufferAttribute(kind, 4), skinIndex: new THREE.BufferAttribute(bone, 4), skinWeight: new THREE.BufferAttribute(weight, 4, true) };
  const part = (a, b) => { const g = new THREE.BufferGeometry(); for (const k in at) g.setAttribute(k, at[k]); g.setIndex(new THREE.BufferAttribute(index.slice(a, b), 1)); return g; };
  const vec = q => Object.fromEntries(Object.entries(q).map(([k, v]) => [k, V(...v)])); return { behind: part(0, info.body), saddle: part(info.eyes, info.index), J: vec(info.joints), axes: vec(info.axes), len: info.lengths, bones: info.bones };
}
// Fine grain shared by all materials: r = linen weave, g = leather, b = skin. Sampled from three sides, so no unwrapping is needed.
function grain() {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), d = g.createImageData(N, N), pts = []; let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; const cell = N / 32; for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) pts.push([(i + rnd()) * cell, (j + rnd()) * cell]);
  const wrapd = a => { a = Math.abs(a) % N; return Math.min(a, N - a); }, slub = Array.from({ length: 64 }, () => .75 + rnd() * .5);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / 4, v = y / 4, over = (Math.floor(u) + Math.floor(v)) % 2, a = Math.sin((u % 1) * Math.PI) * slub[Math.floor(u) % 64], b = Math.sin((v % 1) * Math.PI) * slub[(Math.floor(v) + 17) % 64], weave = over ? a : b; let d1 = 1e9, d2 = 1e9; const ci = Math.floor(x / cell), cj = Math.floor(y / cell); for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = pts[((cj + j + 32) % 32) * 32 + (ci + i + 32) % 32], q = Math.hypot(wrapd(x - p[0]), wrapd(y - p[1])); if (q < d1) { d2 = d1; d1 = q; } else if (q < d2) d2 = q; }
    const k = (y * N + x) * 4; d.data[k] = clamp(weave * 200, 0, 255); d.data[k + 1] = clamp((d2 - d1) * 60, 0, 255); d.data[k + 2] = clamp(150 + Math.min(d2 - d1, 2) * 40 - 30 * Math.exp(-d1 * d1 / 2) + 12 * Math.sin(x / N * 50.265 + Math.sin(y / N * 25.13) * 2), 0, 255); d.data[k + 3] = 255; }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace; return t;
}
function material(uniforms) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 surf; varying vec4 vSurf; varying vec3 vRest, vRestN; uniform float uTime, uWind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf; vRest = position; vRestN = normal;\n#ifdef USE_COLOR_ALPHA\n{ float f = color.a * uWind; transformed += normal * f * (.007 * sin(position.y * 34. + uTime * 17. + position.x * 9.) + .006 * sin(position.x * 41. - uTime * 23. + position.y * 13.)); transformed.z -= f * color.a * .012 * (1. + sin(uTime * 11. + position.x * 20.)); }\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vSurf; varying vec3 vRest, vRestN; uniform sampler2D uGrain;
      vec3 grainAt(float k) { vec3 w = pow(abs(normalize(vRestN)), vec3(4.)); w /= w.x + w.y + w.z; return texture2D(uGrain, vRest.zy * k).rgb * w.x + texture2D(uGrain, vRest.xz * k).rgb * w.y + texture2D(uGrain, vRest.xy * k).rgb * w.z; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float kind = floor(vSurf.w + .5), relief = 0.; if (kind > .5) { vec3 g = grainAt(kind < 1.5 ? 24. : kind < 2.5 ? 22. : 34.); float big = grainAt(1.3).g;
        if (kind < 1.5) { relief = g.r * .00022; diffuseColor.rgb *= .86 + .15 * g.r + .08 * big; } else if (kind < 2.5) { relief = min(g.g, .5) * .00035; diffuseColor.rgb *= .78 + .3 * min(g.g, .7) + .1 * big; } else { relief = g.b * .00014; diffuseColor.rgb *= vec3(.93, .90, .88) + vec3(.09, .13, .15) * g.b; } }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (kind > .5) { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection; vec3 gr = sign(det) * (dFdx(relief) * r1 + dFdy(relief) * r2); normal = normalize(abs(det) * normal - gr); }`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      reflectedLight.indirectDiffuse *= vSurf.z; reflectedLight.indirectSpecular *= vSurf.z * vSurf.z; reflectedLight.directDiffuse *= .55 + .45 * vSurf.z;
      if (kind > 2.5) reflectedLight.directDiffuse *= vec3(1.07, 1., .97);`); };
  return m;
}
const speedo = () => canvasTexture(256, 256, (g, w) => {
  g.translate(w / 2, w / 2); const f = g.createRadialGradient(0, 0, 20, 0, 0, 128); f.addColorStop(0, '#f8efd9'); f.addColorStop(1, '#e6d6b0'); g.fillStyle = f; g.fillRect(-128, -128, 256, 256); g.strokeStyle = '#123f2d'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 119, 0, 7); g.stroke(); g.fillStyle = '#123f2d'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let v = 0; v <= 50; v += 2.5) { const a = (v / 50 * 2 - 1) * 2.25, big = v % 10 === 0; g.save(); g.rotate(a); g.lineWidth = big ? 6 : 2.5; g.beginPath(); g.moveTo(0, -113); g.lineTo(0, big ? -92 : -101); g.stroke(); g.restore(); if (big) { g.font = '700 31px Georgia, serif'; g.fillText(v, Math.sin(a) * 71, -Math.cos(a) * 71); } }
  g.font = 'italic 19px Georgia, serif'; g.fillText('km/h', 0, 38); g.fillStyle = '#a8322a'; g.font = '700 17px Georgia, serif'; g.fillText('الدار البيضاء', 0, 88); g.beginPath();
});

export const early = true;
export async function create(ctx) {
  const coming = figure(ctx), uniforms = { uTime: { value: 0 }, uWind: { value: 0 }, uGrain: { value: grain() } }, mat = material(uniforms), F = await coming, { J, axes, len } = F, bike = build(axes, J.grip); ctx.warm(new THREE.SkinnedMesh(F.behind, mat), new THREE.SkinnedMesh(bike.solid, mat));
  await ctx.loaded; const { rider: r, cam, scene, quality } = ctx, group = new THREE.Group(); group.name = 'rider'; scene.add(group);
  // ---- meshes: bones are written by hand, so "detached": bone matrix = move in bike space ----
  const rig = names => { const list = names.map(n => { const b = new THREE.Bone(); b.name = n; b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }), k = new THREE.Skeleton(list, list.map(M4)); k.at = Object.fromEntries(list.map(b => [b.name, b.matrixWorld])); return k; };
  const skin = (g, m, k, o = {}) => { const s = new THREE.SkinnedMesh(g, m); s.bindMode = THREE.DetachedBindMode; s.bind(k, M4()); s.frustumCulled = false; s.castShadow = o.cast !== false; s.receiveShadow = true; g.userData.shared = true; group.add(s); return s; };
  const kb = rig(BONES), kr = rig(F.bones), ke = rig(F.bones), blurMat = new THREE.MeshBasicMaterial({ color: 0xc9cbcc, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  skin(bike.solid, mat, kb); const spokes = skin(bike.spokes, mat, kb), blur = skin(bike.blur, blurMat, kb, { cast: false }), body = skin(F.behind, mat, kr), own = skin(F.saddle, mat, ke, { cast: false }); blur.receiveShadow = false; ctx.prepare(blur.clone());
  // From the saddle the full figure is not drawn, but its shadow still falls on the road.
  const all = F.behind.index.count; body.onBeforeRender = () => { if (cam.mode === 'eyes' && !cam.custom) F.behind.setDrawRange(0, 0); }; body.onAfterRender = () => F.behind.setDrawRange(0, all); body.onBeforeShadow = () => F.behind.setDrawRange(0, all);
  const face = new THREE.Mesh(new THREE.CircleGeometry(DIAL.r, 32), new THREE.MeshStandardMaterial({ map: speedo(), roughness: .35 })), faceRest = M4().makeBasis(V().crossVectors(DIAL.north, DIAL.up), DIAL.north, DIAL.up).setPosition(DIAL.at.clone().addScaledVector(DIAL.up, .0062)); face.matrixAutoUpdate = false; face.receiveShadow = true; group.add(face);
  const flat = (draw, w, l, o) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: canvasTexture(64, 128, draw), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, ...o })); m.renderOrder = 2; scene.add(m); return m; };
  const contact = flat((g, w, h) => { const blob = (x, y, rx, ry, a) => { g.save(); g.translate(x, y); g.scale(rx, ry); const f = g.createRadialGradient(0, 0, 0, 0, 0, 1); f.addColorStop(0, `rgba(10,12,18,${a})`); f.addColorStop(1, 'rgba(10,12,18,0)'); g.fillStyle = f; g.fillRect(-1, -1, 2, 2); g.restore(); }; blob(32, 64, 26, 58, quality.shadows ? .28 : .5); blob(32, 22, 6, 16, .55); blob(32, 104, 6, 16, .55); }, .8, 1.68, {});
  const beam = flat((g, w, h) => { const d = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const far = 1 - (y + .5) / h, wide = .30 + .62 * far, u = Math.abs((x + .5) / w * 2 - 1) / wide, a = Math.max(0, 1 - u * u) ** 2.2 * smoothstep(far, 0, .22) * (1 - smoothstep(far, .22, 1)) ** 1.5, k = (y * w + x) * 4; d.data[k] = 255; d.data[k + 1] = 222; d.data[k + 2] = 168; d.data[k + 3] = a * 205; } g.putImageData(d, 0, 0); }, 5.2, 11, { blending: THREE.AdditiveBlending, opacity: 0, fog: false }); beam.visible = false;

  // ---- small tools, no garbage ----
  const a = V(), b = V(), c = V(), d = V(), e = V(), t1 = M4(), t2 = M4(), q = new THREE.Quaternion(), bone = {}, side = s => s > 0 ? 'L' : 'R';
  const about = (out, p, axis, ang) => { out.makeRotationAxis(axis, ang); const m = out.elements, x = p.x, y = p.y, z = p.z; m[12] = x - (m[0] * x + m[4] * y + m[8] * z); m[13] = y - (m[1] * x + m[5] * y + m[9] * z); m[14] = z - (m[2] * x + m[6] * y + m[10] * z); return out; };       // turn about a point
  const basis = (out, o, dir, pole, stretch = 1) => { c.copy(dir).normalize(); d.copy(pole).addScaledVector(c, -pole.dot(c)).normalize(); e.crossVectors(c, d); return out.makeBasis(e, a.copy(c).multiplyScalar(stretch), d).setPosition(o); };
  const limb = (from, to, l1, l2, pole, mid) => { b.subVectors(to, from); const L = b.length(), u = b.multiplyScalar(1 / L), l = Math.min(L, (l1 + l2) * .998), k = L / l, x = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); d.copy(pole).addScaledVector(u, -pole.dot(u)).normalize(); mid.copy(from).addScaledVector(u, x * k).addScaledVector(d, h); return k; };
  const flip = v => V(-v.x, v.y, v.z), spin = v => V(v.x, -v.y, -v.z);         // mirror a point / a turning axis
  const rest = {}; for (const s of [1, -1]) { const m = s > 0 ? v => v.clone() : flip, S = side(s), R = rest[S] = { hip: m(J.hip), knee: m(J.knee), ankle: m(J.ankle), shoulder: m(J.shoulder), elbow: m(J.elbow), wrist: m(J.wrist), ga: s > 0 ? axes.GA : spin(axes.GA), gu: s > 0 ? axes.GU : spin(axes.GU) }; const G = (x, y, z) => { const p = J.grip.clone().addScaledVector(axes.GA, x).addScaledVector(axes.GU, y).addScaledVector(axes.GF, z); p.x *= s; return p; };
    const inv = (p0, p1, pole) => basis(M4(), p0, V().subVectors(p1, p0), pole).invert(); R.kneePole = V().subVectors(R.knee, R.hip).multiplyScalar(-.5).add(V(0, -.2, 1)).setX(0); R.kneePole.set(0, .35, 1); R.elbowPole = V(s * .55, -.8, -.35);
    R.thigh = inv(R.hip, R.knee, R.kneePole); R.shin = inv(R.knee, R.ankle, R.kneePole); R.upper = inv(R.shoulder, R.elbow, R.elbowPole); R.fore = inv(R.elbow, R.wrist, R.elbowPole); R.mcp = G(-.02, .031, .005); R.pip = G(-.0225, .0255, .049); R.cmc = G(-.030, .020, -.043); R.lever = G(-.084, -.004, .027); R.ball = R.ankle.clone().add(V(0, -.109, .10)); const rest0 = G(-.050, -.0235, .020).sub(R.cmc), press = G(-.080, .021, -.020).sub(R.cmc); R.thumbTurn = rest0.angleTo(press); R.thumbAxis = rest0.cross(press).normalize(); }
  const bell = BELL(axes, J.grip), S = M4(), hips = M4(), seat = M4(), spine = M4(), chest = M4(), head = M4(), hip = V(), ankle = V(), knee = V(), wrist = V(), shoulder = V(), elbow = V(), foot = M4(), pedal = V(), pole = V(), away = V(), ground = V();
  const st = { stand: 0, stop: 1, walk: 0, brake: 0, wob: 0, wobV: 0, hop: 0, hopV: 0, vy: 0, jolt: 0, ring: 9, lean: 0, steer: 0, pitch: 0, wind: 0, foot: 1, gait: 0, load: 0, loadV: 0, d0: 0 };
  ctx.events.on('crash', ({ force }) => { const k = Math.min(force, 8); st.wobV += (Math.random() < .5 ? -1 : 1) * k * .55; st.jolt = Math.min(1, k / 6); st.loadV += k * .2; }); ctx.events.on('bell', () => st.ring = 0); ctx.events.on('teleport', () => { st.stop = 1; st.wob = st.wobV = st.hop = st.hopV = 0; });

  // legs of one skeleton (both skeletons share them)
  const legs = (k, hips) => { for (const s of [1, -1]) {
    const N = side(s), R = rest[N], th = r.crank + (s > 0 ? 0 : Math.PI); hip.copy(R.hip).applyMatrix4(hips); let tip = .10 - .17 * Math.sin(th) + st.stand * .08; pedal.set(s * PEDAL, BB.y + Math.cos(th) * ARM, BB.z + Math.sin(th) * ARM);
    const down = s > 0 ? Math.max(st.stop, st.walk) : st.walk, onPedal = tipNow => { away.subVectors(R.ankle, R.ball); q.setFromAxisAngle(X, tipNow); ankle.copy(away).applyQuaternion(q).add(pedal); ankle.x = s * .118; };
    onPedal(tip); for (let i = 0; i < 4 && ankle.distanceTo(hip) > (len.thigh + len.shin) * .992; i++) onPedal(tip += .16);           // stretch by lifting the heel
    if (down > .001) { const step = st.walk * Math.sin(st.gait + (s > 0 ? 0 : Math.PI)), up = st.walk * Math.max(0, Math.cos(st.gait + (s > 0 ? 0 : Math.PI))) * .07; ground.set(s * .245, .099 + up + (1 - st.walk) * .012, -.045 + step * .15).applyAxisAngle(Z, -st.lean); const w = down * down * (3 - 2 * down); ankle.lerp(ground, w); ankle.x += s * Math.sin(w * Math.PI) * .05; ankle.y += Math.sin(w * Math.PI) * .04; tip = lerp(tip, .06 + up * 3, w); }
    q.setFromAxisAngle(X, tip); foot.makeRotationFromQuaternion(q).setPosition(a.copy(R.ankle).applyQuaternion(q).multiplyScalar(-1).add(ankle)); k.at['foot' + N].copy(foot);
    kb.at['pedal' + N].makeRotationX(tip * (1 - down)).setPosition(a.set(s * PEDAL, BB.y + s * ARM, BB.z).applyAxisAngle(X, tip * (1 - down)).multiplyScalar(-1).add(pedal));
    pole.set(s * (.10 + .12 * down), .35, 1); const m = limb(hip, ankle, len.thigh, len.shin, pole, knee); k.at['thigh' + N].multiplyMatrices(basis(t1, hip, away.subVectors(knee, hip), pole, m), R.thigh); k.at['shin' + N].multiplyMatrices(basis(t1, knee, away.subVectors(ankle, knee), pole, m), R.shin);
  } };
  const arms = (k, eyes) => { for (const s of [1, -1]) {
    const N = side(s), R = rest[N], hand = k.at['hand' + N].copy(S), sq = st.brake, ring = s > 0 ? smoothstep(st.ring, 0, .09) * (1 - smoothstep(st.ring, .20, .45)) : 0; wrist.copy(R.wrist).applyMatrix4(S);
    k.at['brake' + N].multiplyMatrices(hand, about(t1, R.mcp, R.ga, sq * .10)); k.at['tip' + N].multiplyMatrices(k.at['brake' + N], about(t1, R.pip, R.ga, sq * .30)); k.at['thumb' + N].multiplyMatrices(hand, about(t1, R.cmc, R.thumbAxis, ring * R.thumbTurn)); kb.at['lever' + N].multiplyMatrices(S, about(t1, R.lever, R.gu, sq * .20));
    if (eyes) {          // the forearms rise from the lower corners of the picture; what lies behind them is out of sight
      elbow.set(s * (.365 - .02 * st.stand), 1.0 + st.hop * .5, -.13 + st.stand * .03).sub(wrist).setLength(len.fore).add(wrist); shoulder.set(s * .25, 1.02, -.5).sub(elbow).setLength(len.upper).add(elbow); pole.set(s * .55, -.8, -.35); k.at['upper' + N].multiplyMatrices(basis(t1, shoulder, away.subVectors(elbow, shoulder), pole), R.upper); k.at['fore' + N].multiplyMatrices(basis(t1, elbow, away.subVectors(wrist, elbow), pole), R.fore);
    } else { shoulder.copy(R.shoulder).applyMatrix4(chest); pole.copy(R.elbowPole).transformDirection(chest); pole.x += s * (st.stand * .3 - st.stop * .25); const m = limb(shoulder, wrist, len.upper, len.fore, pole, elbow); k.at['upper' + N].multiplyMatrices(basis(t1, shoulder, away.subVectors(elbow, shoulder), pole, m), R.upper); k.at['fore' + N].multiplyMatrices(basis(t1, elbow, away.subVectors(wrist, elbow), pole, m), R.fore); }
  } };

  const pose = dt => {
    const v = r.v, sp = Math.abs(v), t = ctx.time, inp = ctx.input, sprint = inp.sprint && inp.pedal && sp > 1.5 ? 1 : 0;
    st.stand = damp(st.stand, sprint * (1 - Math.min(1, Math.abs(r.steer) * .7)), 3.2, dt); st.stop = damp(st.stop, sp < .45 && !inp.pedal ? 1 : 0, sp < .45 ? 5 : 7, dt); st.walk = damp(st.walk, v < -.05 ? 1 : 0, 6, dt); st.gait += v * dt * 5.2; st.brake = damp(st.brake, r.braking * (v > -.05 ? 1 : 0), 14, dt); st.ring += dt; st.jolt = damp(st.jolt, 0, 3, dt); st.wind = damp(st.wind, clamp(sp / 9, .06, 1.15), 3, dt); uniforms.uTime.value = t % 1000; uniforms.uWind.value = st.wind;
    // springs: a knock makes the bike wobble, a kerb makes the hips bounce and the shopping hop
    st.wobV += (-st.wob * 90 - st.wobV * 7) * dt; st.wob = clamp(st.wob + st.wobV * dt, -.35, .35); const jump = clamp(r.vy - st.vy, -1.5, 1.5); st.vy = r.vy; st.hopV += -jump * .28 + (-st.hop * 240 - st.hopV * 19) * dt; st.hop = clamp(st.hop + st.hopV * dt, -.05, .05); st.loadV += jump * .25 + (-st.load * 420 - st.loadV * 13) * dt; st.load = clamp(st.load + st.loadV * dt, 0, .035); if (st.load === 0 && st.loadV < 0) st.loadV *= -.3;
    const beat = Math.sin(r.crank), work = r.effort * Math.min(1, sp / 2), sway = beat * st.stand * .085, view = r.view; st.lean = r.lean + st.wob + sway - .075 * st.stop * (1 - st.walk) + Math.sin(t * 1.7) * .012 * soft(sp); st.steer = r.steer * lerp(.62, .10, smoothstep(sp, .5, 7)) + st.wob * .9 - sway * .35 + (sp > .3 ? Math.sin(t * 2.3) * .008 : 0) - .10 * st.stop * (1 - st.walk);
    group.position.set(view.x, view.y, view.z); group.rotation.set(-view.pitch, view.h, st.lean, 'YXZ');
    // ---- bike ----
    about(S, STEER_AT, STEER_AXIS, -st.steer); kb.at.steer.copy(S); kb.at.wheelR.copy(about(t1, AXLE_R, X, r.wheel)); kb.at.wheelF.multiplyMatrices(S, about(t1, AXLE_F, X, r.wheel)); about(kb.at.crank, BB, X, r.crank); const kmh = Math.min(50, sp * 3.6 + Math.sin(t * 9) * .12 * Math.min(1, sp)); kb.at.needle.multiplyMatrices(S, about(t1, DIAL.at, DIAL.up, -(kmh / 50 * 2 - 1) * 2.25)); face.matrix.multiplyMatrices(S, faceRest); kb.at.load.multiplyMatrices(S, t1.makeTranslation(0, st.load, 0));
    const din = Math.exp(-st.ring * 5) * Math.sin(st.ring * 70), hit = smoothstep(st.ring, .02, .09) * (1 - smoothstep(st.ring, .1, .2)); kb.at.bell.multiplyMatrices(S, about(t1, bell.at, axes.GF, din * .05)); kb.at.striker.multiplyMatrices(S, about(t1, bell.pivot, axes.GU, hit * .45));
    const fast = smoothstep(sp, 3, 7); spokes.visible = fast < .98; blur.visible = fast > .02; blurMat.opacity = fast * .17;
    // ---- trunk: hips, back and head, each carried by the one below ----
    const sit = (1 - st.stand) * (1 - st.stop), nod = .015 * Math.sin(2 * r.crank) * work, fwd = .05 * work + .20 * st.stand - .19 * st.stop + .10 * st.jolt - .05 * st.brake + clamp(sp - 6, 0, 5) * .012, breathe = Math.sin(t * 1.9) * .006, tilt = -st.lean * .35 * sit;
    t1.makeTranslation(.032 * st.stop - beat * .010 * work, st.hop + .055 * st.stand - .088 * st.stop + Math.abs(beat) * .012 * st.stand, .145 * st.stand + .165 * st.stop + .01 * st.brake); hips.multiplyMatrices(t1, about(t2, J.pelvis, X, fwd * .5)); hips.multiply(about(t2, J.pelvis, Z, -beat * .035 * work - tilt * .2 + .05 * st.stop));
    spine.multiplyMatrices(hips, about(t2, J.spine, X, fwd * .4 + nod)); spine.multiply(about(t2, J.spine, Z, tilt * .4 + beat * .03 * work - .03 * st.stop - sway * .4)); chest.multiplyMatrices(spine, about(t2, J.chest, X, fwd * .3 + breathe - st.hop * .8)); chest.multiply(about(t2, J.chest, Y, -st.steer * .22 + beat * .03 * work)); chest.multiply(about(t2, J.chest, Z, tilt * .4 - sway * .4));
    const gaze = -r.steer * .42 * smoothstep(sp, .3, 3) + (sp < .1 ? Math.sin(t * .37) * .35 * smoothstep(Math.sin(t * .21), .2, .8) : 0); head.multiplyMatrices(chest, about(t2, J.neck, Y, gaze + st.steer * .2)); head.multiply(about(t2, J.neck, X, -fwd * 1.05 - nod - st.hop * 1.2 + .03)); head.multiply(about(t2, J.neck, Z, -st.lean * .45));
    kr.at.pelvis.copy(hips); kr.at.spine.copy(spine); kr.at.chest.copy(chest); kr.at.head.copy(head); ke.at.pelvis.copy(hips); ke.at.spine.copy(spine); ke.at.chest.copy(chest);
    legs(kr, hips); arms(kr, false); const eyes = cam.mode === 'eyes' && !cam.custom; own.visible = eyes; if (eyes) { t1.makeTranslation(0, st.hop + .02 * st.stand - .04 * st.stop, .03 * st.stand); seat.multiplyMatrices(t1, about(t2, J.pelvis, Z, -beat * .035 * work)); ke.at.pelvis.copy(seat); legs(ke, seat); arms(ke, true); }       // the hips stay behind the eyes
    contact.position.set(view.x + Math.sin(view.h) * .025, view.y + .012, view.z + Math.cos(view.h) * .025); contact.rotation.set(-view.pitch, view.h, 0, 'YXZ'); const dark = ctx.night || 0; beam.visible = dark > .05; if (beam.visible) { beam.material.opacity = dark * .75; const h = view.h - st.steer; beam.position.set(view.x + Math.sin(h) * 6, view.y + .03, view.z + Math.cos(h) * 6); beam.rotation.y = h + Math.PI; }
  };
  const soft = sp => 1 - smoothstep(sp, .2, 2.5); pose(1 / 60);
  return { group, update: pose };
}
