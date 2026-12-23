// Place Mohammed V: the public buildings, the fountain with its jets, the pigeons, the flags.
import * as THREE from 'three';
import { material } from './mohammedv_atlas.js';
import { Kit, lods } from './mohammedv_kit.js';
import { wilaya, justice, poste, bank, theatre, corner, CLOCK } from './mohammedv_buildings.js';
import { fountain } from './mohammedv_fountain.js';
import { pigeons } from './mohammedv_pigeons.js';
import { paving } from './mohammedv_paving.js';
import { flags } from './mohammedv_flags.js';

export async function create(ctx) {
  const mat = material(ctx), set = lods(ctx, mat), live = [], add = async f => live.push(await f(ctx, mat));
  set.add('wilaya', -21, 544, 240, wilaya); await add(fountain); await add(paving); await add(pigeons); await add(flags);
  for (const a of [['justice', 118, 490, 250, justice], ['poste', -46, 325, 220, poste], ['bank', 77, 215, 250, bank], ['theatre', -250, 330, 250, theatre], ['corner', -20, 276, 200, corner]]) { await new Promise(r => setTimeout(r)); set.add(...a); }
  // the clock tells the time in Casablanca
  const hand = new THREE.BoxGeometry(1, 1, .05).translate(0, .4, 0), hands = new THREE.InstancedMesh(hand, new THREE.MeshStandardMaterial({ color: 0x1d1712, roughness: .5 }), 8), m = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), s = new THREE.Vector3(), p = new THREE.Vector3(); hands.name = 'clock hands'; let minute = -1;
  const time = () => { const [h, mi] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()).split(':').map(Number); if (mi === minute) return; minute = mi;
    CLOCK.forEach((c, i) => [[(h % 12 + mi / 60) / 12, .2, 1.05, .04], [mi / 60, .13, 1.65, .09]].forEach(([t, w, l, d], j) => { q.setFromAxisAngle(Y, c.h).multiply(q2.setFromAxisAngle(Z, -t * Math.PI * 2)); p.set(c.x + Math.sin(c.h) * d, c.y, c.z + Math.cos(c.h) * d); hands.setMatrixAt(i * 2 + j, m.compose(p, q, s.set(w, l, 1))); })); hands.instanceMatrix.needsUpdate = true; hands.computeBoundingSphere(); }; time(); ctx.scene.add(hands);
  let tick = 0; return { update(dt) { set.update(); mat.userData.setNight(ctx.night || 0); for (const l of live) l?.update?.(dt); if ((tick += dt) > 5) { tick = 0; time(); } } };
}
