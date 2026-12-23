// The ride itself: input in, position out, and the two cameras. Heading h: 0 = south (+z), pi/2 = east (+x). Forward = (sin h, cos h).
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), ease = (dt, k) => 1 - Math.exp(-dt * k), soft = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const GRIP = { road: 1, tram: .97, sidewalk: .93, plaza: .95, path: .88, parking: .97, block: .85, green: .62, dirt: .68, pitch: .8, beach: .45, water: .5, sea: 0 };
const EYE = { y: 1.52, z: -.56, down: .10 };         // a little behind the real head: bars, hands and road fit in one picture
const BASE = 1.05, FRONT = .55, REAR = -.5;          // axles, seen from the middle of the bike

export function createInput(el) {
  const keys = new Set(), input = { steer: 0, pedal: 0, brake: 0, sprint: false, bell: false, upright: false, touch: null, auto: null };
  addEventListener('keydown', e => {
    if (e.target.closest?.('input,textarea') || e.metaKey || e.ctrlKey || e.altKey) return; keys.add(e.code); if (/Arrow|Space/.test(e.code)) e.preventDefault();
    if (!e.repeat) { if (e.code === 'KeyB' || e.code === 'KeyE') input.bell = true; if (e.code === 'KeyR') input.upright = true; }
  });
  addEventListener('keyup', e => { keys.delete(e.code); if (e.key === 'Meta') keys.clear(); }); addEventListener('blur', () => keys.clear());
  const on = (...k) => k.some(c => keys.has(c)), was = {}, pressed = (k, now) => { const p = now && !was[k]; was[k] = now; return p; };
  input.read = () => {
    if (input.auto) return Object.assign(input, { steer: 0, pedal: 0, brake: 0, sprint: false }, input.auto);
    input.steer = (on('ArrowRight', 'KeyD') ? 1 : 0) - (on('ArrowLeft', 'KeyA', 'KeyQ') ? 1 : 0);      // Q: AZERTY
    input.pedal = on('ArrowUp', 'KeyW', 'KeyZ') ? 1 : 0; input.brake = on('ArrowDown', 'KeyS', 'Space') ? 1 : 0; input.sprint = on('ShiftLeft', 'ShiftRight');
    const g = navigator.getGamepads?.()?.[0];
    if (g) { const s = g.axes[0]; if (Math.abs(s) > .12) input.steer = Math.sign(s) * ((Math.abs(s) - .12) / .88) ** 1.4; input.pedal = Math.max(input.pedal, g.buttons[7]?.value || 0); input.brake = Math.max(input.brake, g.buttons[6]?.value || 0); input.sprint ||= !!g.buttons[0]?.pressed; if (pressed('gb', !!g.buttons[2]?.pressed)) input.bell = true; if (pressed('gr', !!g.buttons[3]?.pressed)) input.upright = true; }
    const t = input.touch; if (t) { const { bell, upright, ...rest } = t; Object.assign(input, rest); if (pressed('tb', !!bell)) input.bell = true; if (pressed('tr', !!upright)) input.upright = true; }
    return input;
  };
  return input;
}

export function createRider(ctx) {
  const { world, events } = ctx, s = world.meta.spawn;
  const r = { x: s[0], z: s[1], y: 0, h: s[2], v: 0, steer: 0, lean: 0, pitch: 0, crank: Math.PI / 2, wheel: 0, surface: 'road', distance: 0, effort: 0, braking: 0, bump: 0, radius: .38, stuck: 0, vy: 0, turn: 0,
    view: { x: s[0], y: 0, z: s[1], h: s[2], pitch: 0 } };      // view = the same place, smoothed between physics steps: draw with this
  let yf = 0, yr = 0, vf = 0, vr = 0, touching = 0, side = 0, clock = 0, shown = 0; const old = { x: 0, y: 0, z: 0, h: 0, pitch: 0 }, keep = () => { old.x = r.x; old.y = r.y; old.z = r.z; old.h = r.h; old.pitch = r.pitch; };
  const land = () => { const y = world.heightAt(r.x, r.z); yf = yr = r.y = y > -1 ? y : world.height('sidewalk'); vf = vr = 0; keep(); Object.assign(r.view, old); clock = shown = 0; };
  // nearest point of a street (class up to max, within reach metres) where a bike can stand: {x, z, h, d, w: width, one: one-way}
  const street = (x0, z0, max, reach) => {
    let best = null;
    for (const e of world.streets.edges) { if (e[2] > max) continue; const p = e[8]; if (Math.hypot(p[0] - x0, p[1] - z0) > reach + 900) continue;
      for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = Math.hypot(dx, dz); if (l < 1) continue;
        const t = clamp(((x0 - p[i]) * dx + (z0 - p[i + 1]) * dz) / (l * l), Math.min(.5, 3 / l), Math.max(.5, 1 - 3 / l)), x = p[i] + dx * t, z = p[i + 1] + dz * t, d = Math.hypot(x - x0, z - z0);
        if (d < reach && (!best || d < best.d) && world.surfaceAt(x, z) !== 'sea' && !world.inside(x, z)) best = { d, x, z, h: Math.atan2(dx, dz), w: e[3], one: e[4] }; } }
    return best; };
  const nearest = (x, z) => street(x, z, 6, 45) || street(x, z, 7, 60) || street(x, z, 6, 6000);
  r.reset = (x, z, h) => {
    const b = world.inside(x, z); if ((b && !b.landmark) || world.surfaceAt(x, z) === 'sea') { const p = nearest(x, z); if (p) { x = p.x; z = p.z; } }        // never inside a house or in the water
    Object.assign(r, { x, z, h, v: 0, steer: 0, lean: 0, pitch: 0, vy: 0, bump: 0, stuck: 0, turn: 0, effort: 0, braking: 0, surface: world.surfaceAt(x, z) }); touching = 0; land(); events.emit('teleport', r); };
  // R: back on the bike, on the right-hand side of the nearest street, facing the way you were going
  r.upright = () => {
    const p = nearest(r.x, r.z); if (!p) return r.reset(...s); if (!p.one && Math.cos(p.h - r.h) < 0) p.h += Math.PI;
    const off = clamp((p.w || 4) / 4, .4, 2.6), h = wrap(p.h); let x = p.x - Math.cos(h) * off, z = p.z + Math.sin(h) * off; if (world.pushOut(x, z, .6) || world.inside(x, z) || ctx.solids.near(x, z).some(o => o.hit(x, z, .7))) { x = p.x; z = p.z; } r.reset(x, z, h);
  };
  // Touching something. Flat hits slide along it and keep most of the speed, only a head-on one stops you. Facades are full of
  // small steps whose edge looks head-on to a wheel: if there is room a hand's breadth to one side, squeeze past instead.
  const clear = (x, z) => world.surfaceAt(x, z) !== 'sea' && !world.pushOut(x, z, r.radius - .01) && !ctx.solids.near(x, z).some(o => o.hit(x, z, r.radius));
  const past = (fx, fz, first) => { for (const w of [.12, .26, .42]) for (const k of [first, -first]) if (clear(r.x + fx * (FRONT + .22) + fz * w * k, r.z + fz * (FRONT + .22) - fx * w * k)) return k; return 0; };
  const bounce = (hit, fx, fz, dt, input) => {
    const way = Math.sign(r.v || 1), into = -(hit.nx * fx + hit.nz * fz) * way; if (into <= .02) return; const gap = way > 0 && into > .3 ? past(fx, fz, Math.sign(fz * hit.nx - fx * hit.nz) || 1) : 0, hard = gap ? Math.min(into, .4) : into, force = hard * Math.abs(r.v);
    if (!touching) { if (force > 1.2) events.emit('crash', { force, x: r.x, z: r.z }); r.v *= hard < .8 ? 1 - hard * hard * .55 : .25; if (hard > .8 && force > 2.5) r.v = -way * Math.min(.9, force * .12); }
    else r.v -= r.v * Math.min(1, (hard < .8 ? hard * .9 + .1 : 3) * dt);
    touching = .15; if (way < 0) return;
    if (gap) { const d = Math.min(1.6, .4 + Math.abs(r.v)) * dt, x = r.x + fz * gap * d, z = r.z - fx * gap * d; if (world.surfaceAt(x, z) !== 'sea') { r.x = x; r.z = z; } }
    const dot = fx * -hit.nz + fz * hit.nx; let sg = Math.sign(dot) || 1, rate = hard < .8 ? 1.2 + 2.6 * Math.min(1, Math.abs(r.v) / 1.5) : 0;
    if (gap && into > .8) { r.h += gap * 1.6 * dt; return; }
    if (r.stuck > 1 && !input.steer) { if (!side) { const free = k => world.ray(r.x, r.z, -hit.nz * k, hit.nx * k, 6); side = Math.abs(dot) > .35 ? sg : free(sg) >= free(-sg) - 1 ? sg : -sg; } sg = side; rate = 1.7; }          // help: turn along the wall, towards the open side
    r.h += clamp(wrap(Math.atan2(-hit.nz * sg + hit.nx * .06, hit.nx * sg + hit.nz * .06) - r.h), -rate * dt, rate * dt);
  };
  r.step = (dt, input) => {
    keep(); clock += dt; if (input.bell) { input.bell = false; if (ctx.playing) events.emit('bell', r); } if (input.upright) { input.upright = false; if (ctx.playing) return r.upright(); }
    const grip = GRIP[r.surface] ?? .8, top = (input.sprint ? 11.5 : 7.6) * (.45 + .55 * grip), pedal = +input.pedal, brake = +input.brake;          // about 41 and 27 km/h
    r.effort += ((pedal ? (input.sprint ? 1 : .6) : 0) - r.effort) * ease(dt, 5); r.braking = brake;
    let a = 0; if (pedal && r.v < top) a += pedal * ((input.sprint ? 3.8 : 3) * (1 - Math.max(0, r.v) / top) + .4);
    if (brake) a -= brake * (r.v > .15 ? 7 : pedal ? 0 : r.v > -1.3 ? 1.8 : 0);                               // hold the brake to walk it backwards
    else if (r.v < 0) a += 4;
    a -= Math.sign(r.v) * (.12 + (1 - grip) * 1.1) + .011 * r.v * Math.abs(r.v) + (r.v > 3 ? Math.abs(r.steer) * (r.v - 3) * .16 : 0);       // tight turns cost a little speed
    const was = r.v; r.v += a * dt; if (was > 0 && r.v < 0) r.v = 0; if (was < 0 && r.v > 0 && !pedal) r.v = 0; if (Math.abs(r.v) < .03 && !pedal && !brake) r.v = 0;
    const sp = Math.abs(r.v), most = Math.min(1.9, 6.6 / (sp + 1.1));
    r.steer += (input.steer - r.steer) * ease(dt, input.steer ? (input.steer * r.steer < 0 ? 8 : 5) : 7);
    const turn = r.turn = r.steer * most * clamp(Math.max(sp, r.stuck > .3 ? .7 : 0) / 1.1, 0, 1) * Math.sign(r.v || 1); r.h = wrap(r.h - turn * dt); old.h = r.h + wrap(old.h - r.h);
    r.lean += (clamp(Math.atan(turn * r.v / 9.81), -.56, .56) - r.lean) * ease(dt, 6.5);
    const fx = Math.sin(r.h), fz = Math.cos(r.h), n = Math.max(1, Math.ceil(sp * dt / .25)); let moved = 0; touching = Math.max(0, touching - dt);
    for (let i = 0; i < n; i++) {
      let nx = r.x + fx * r.v * dt / n, nz = r.z + fz * r.v * dt / n, hit = null;
      if (world.surfaceAt(nx + fx * .8, nz + fz * .8) === 'sea' && r.v > 0 || world.surfaceAt(nx, nz) === 'sea') {     // quays: slide along or stop
        if (world.surfaceAt(nx, r.z) !== 'sea' && Math.abs(fx) > .5) nz = r.z; else if (world.surfaceAt(r.x, nz) !== 'sea' && Math.abs(fz) > .5) nx = r.x; else { nx = r.x; nz = r.z; }
        hit = { nx: -fx, nz: -fz }; if (world.surfaceAt(nx, nz) === 'sea') { nx = r.x; nz = r.z; }
      }
      for (const c of ctx.solids.near(nx, nz)) { const d = c.hit(nx, nz, r.radius + .15, r); if (d) { nx += d.nx * d.depth; nz += d.nz * d.depth; hit = d; } }
      for (let k = 0; k < 2; k++) { const o = k ? REAR + .05 : FRONT, p = world.pushOut(nx + fx * o, nz + fz * o, r.radius); if (p) { const ax = p.x - fx * o - nx, az = p.z - fz * o - nz, l = Math.hypot(ax, az) || 1; nx += ax; nz += az; if (!k || !hit) hit = { nx: ax / l, nz: az / l }; } }          // walls last: nothing may push you through one
      nx = clamp(nx, world.x0 + 4, world.x1 - 4); nz = clamp(nz, world.z0 + 4, world.z1 - 4);
      if (world.surfaceAt(nx, nz) === 'sea' && world.surfaceAt(r.x, r.z) !== 'sea') { nx = r.x; nz = r.z; }          // nor may a wall push you off the quay
      moved += Math.hypot(nx - r.x, nz - r.z); r.x = nx; r.z = nz; if (hit) bounce(hit, fx, fz, dt / n, input);
    }
    r.surface = world.surfaceAt(r.x, r.z); r.distance += moved; r.wheel += moved / .34 * Math.sign(r.v);
    if (pedal) r.crank += Math.min(moved / .34 * .42, 11 * dt) + (sp < .6 ? .8 * dt : 0); else if (r.v > .4) { const q = Math.PI, d = Math.ceil((r.crank - q / 2) / q - .02) * q + q / 2 - r.crank; r.crank += clamp(d, 0, 2.4 * dt); }    // coast with level pedals
    r.stuck = pedal && touching && moved < dt ? r.stuck + dt : Math.max(0, r.stuck - dt * (r.stuck > 1 ? .5 : 4)); if (!r.stuck) side = 0;
    // each wheel follows the ground on its own spring, so kerbs lift the front first
    const ground = (o, y) => { const g = world.heightAt(r.x + fx * o, r.z + fz * o); return g < -1 ? y : g; }, tf = ground(FRONT, yf), tr = ground(REAR, yr), K = 460, C = 27;
    if (tf - yf > .06 && vf < .2 && sp > 1) r.v *= 1 - .35 * dt * 10; vf += ((tf - yf) * K - vf * C) * dt; yf += vf * dt; vr += ((tr - yr) * K - vr * C) * dt; yr += vr * dt;
    const y = yr + (yf - yr) * -REAR / BASE; r.vy = (y - r.y) / dt; r.y = y; r.bump = Math.abs(r.vy); r.pitch = Math.atan2(yf - yr, BASE);
    if (!isFinite(r.x + r.z + r.h + r.v + r.y)) r.reset(...s);
  };
  // Physics runs in fixed steps, the screen does not: show the point in between, or the city would tremble.
  r.smooth = (dt, H = 1 / 120) => { shown += dt; let k = (shown - clock) / H; if (k < 0 || k > 1) { k = clamp(k, 0, 1); shown = clock + k * H; } const v = r.view; for (const n in old) v[n] = old[n] + (r[n] - old[n]) * k; };
  land(); return r;
}

export function createCamera(ctx) {
  const { camera, world, rider: r } = ctx, c = { mode: 'eyes', yaw: 0, tilt: 0, idle: 9, rest: 0, h: r.h, d: 4.6, lift: 0, look: 0, roll: 0, orbit: 0, fresh: true, custom: null };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; let drag = null;
  ctx.canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && ctx.input.touch) return; drag = [e.clientX, e.clientY]; });
  addEventListener('pointermove', e => { if (!drag) return; c.yaw = wrap(c.yaw - (e.clientX - drag[0]) * .005); c.tilt = clamp(c.tilt + (e.clientY - drag[1]) * .003, -.35, .9); drag = [e.clientX, e.clientY]; c.idle = 0; });
  addEventListener('pointerup', () => drag = null); addEventListener('pointercancel', () => drag = null);
  addEventListener('keydown', e => { if (e.code === 'KeyC' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.target.closest?.('input,textarea')) { c.mode = c.mode === 'chase' ? 'eyes' : 'chase'; c.fresh = true; c.yaw = c.tilt = 0; } });
  ctx.events.on('teleport', () => { c.fresh = true; c.rest = 0; });
  // How far the camera can stand back along a direction: three rays wide, so its edges stay out of the walls, and in front of buses.
  const room = (x, z, dx, dz, far) => {
    let d = far; for (let k = -1; k < 2; k++) { const sx = x - dz * .28 * k, sz = z + dx * .28 * k; d = Math.min(d, (k && world.ray(x, z, -dz * k, dx * k, .3) < .3) ? far : world.ray(sx, sz, dx, dz, far + .35) - .35); }
    for (const o of ctx.solids.moving) if (o.l > 3 && Math.hypot(o.x - x, o.z - z) < far + o.reach) for (let t = .6; t < d; t += .3) if (o.hit(x + dx * t, z + dz * t, .3)) { d = t - .3; break; }
    return Math.max(.55, d);
  };
  const fovFor = v => { const wide = 2 * Math.atan(Math.tan(.5) / camera.aspect) * 57.3; return c.mode === 'eyes' ? clamp(Math.max(69, wide), 69, 90) + v * .5 : clamp(Math.max(60, wide * .9), 60, 80) + clamp(v - 4, 0, 8) * 1.2; };
  c.update = dt => {
    r.smooth(dt); if (c.custom) return c.custom(camera, dt);
    const p = r.view, v = Math.abs(r.v), sharp = c.fresh ? 1 : 0, k = q => sharp || ease(dt, q);
    c.idle += dt; if (c.idle > 1.5 && v > 1) { c.yaw -= c.yaw * ease(dt, 2.5); c.tilt -= c.tilt * ease(dt, 2.5); }
    c.rest = v > .1 || drag || c.idle < 1 || ctx.input.steer || ctx.input.pedal ? 0 : c.rest + dt; const still = soft(11, 16, c.rest);
    c.look += ((-r.steer * soft(.5, 5, v) * .24) - c.look) * k(3.2);                       // glance into the corner before getting there
    if (c.mode === 'eyes') {
      const h = p.h + c.look + c.yaw + still * Math.sin((c.rest - 11) * .35) * .3, bob = calm ? 0 : r.effort * Math.min(1, v / 3), t = r.crank; c.roll += (r.lean * (calm ? .1 : .55) - c.roll) * k(10); c.h = p.h;
      const x = -Math.sin(c.roll) * EYE.y + Math.sin(t) * .006 * bob, y = Math.cos(c.roll) * EYE.y + Math.cos(2 * t) * .004 * bob, z = EYE.z, fx = Math.sin(p.h), fz = Math.cos(p.h);
      let ex = p.x + fx * z + fz * x, ez = p.z + fz * z - fx * x; { const dx = ex - p.x, dz = ez - p.z, l = Math.hypot(dx, dz), o = world.ray(p.x, p.z, dx / l, dz / l, l + .24) - .24; if (o < l) { ex = p.x + dx / l * Math.max(0, o); ez = p.z + dz / l * Math.max(0, o); } const q = world.pushOut(ex, ez, .24); if (q) { ex = q.x; ez = q.z; } }          // narrow lanes: the eye stays off the walls
      camera.position.set(ex, p.y + y, ez); const down = EYE.down - clamp(1 - camera.aspect, 0, .5) * .2 + clamp(c.tilt, -.5, .45) - Math.max(0, p.pitch) * .3;
      camera.rotation.set(-down, h + Math.PI, -c.roll * .55 + Math.sin(t) * .002 * bob, 'YXZ');
    } else {
      const back = r.v < -.2 ? 1 : 0; c.lift += (back - c.lift) * k(1.5); c.h = sharp ? p.h : wrap(c.h + wrap(p.h - c.h) * ease(dt, 3.4 + v * .25)); c.orbit = still ? c.orbit + dt * .14 * still : c.orbit * (1 - ease(dt, 2)); if (still && Math.abs(c.orbit) > Math.PI) c.orbit = wrap(c.orbit);
      const h = c.h + c.yaw + c.look * .5 + c.orbit, fx = Math.sin(h), fz = Math.cos(h), far = 3.15 + v * .09 + c.lift * .9 + still * .5;
      let d = room(p.x, p.z, -fx, -fz, far); for (const q of [-.16, .16]) d = Math.min(d, room(p.x, p.z, -Math.sin(h + q), -Math.cos(h + q), far) * .5 + d * .5 + .25);          // feel walls coming before they arrive
      c.d = sharp ? d : c.d + (d - c.d) * ease(dt, d < c.d ? 9 : 1.8); c.d = Math.min(c.d, room(p.x, p.z, -fx, -fz, far));
      const near = clamp((3.2 - c.d) / 2.4, 0, 1), up = 1.68 + c.lift * .5 + clamp(c.tilt, -.35, .9) * 3.4 + near * .75; let x = p.x - fx * c.d, z = p.z - fz * c.d; const o = world.pushOut(x, z, .26); if (o && !world.inside(o.x, o.z)) { x = o.x; z = o.z; }
      camera.position.set(x, p.y + Math.max(.35, up), z); const ahead = 2.6 - near * 1.6 - c.lift * 2.2 - still * 2.6, turn = c.look * 1.2;
      camera.lookAt(p.x + Math.sin(h + turn) * ahead, p.y + 1.2 - near * .1 - still * .25, p.z + Math.cos(h + turn) * ahead); c.roll += (r.lean * (calm ? 0 : .14) - c.roll) * k(6); camera.rotateZ(-c.roll);
    }
    const fov = fovFor(calm ? 0 : v); if (sharp || Math.abs(camera.fov - fov) > .02) { camera.fov += (fov - camera.fov) * k(3); camera.updateProjectionMatrix(); } c.fresh = false;
  };
  return c;
}
