// Background music: a short playlist streamed through two <audio> elements that crossfade.
// Nothing is fetched until the rider presses play, and then only the current and the next track.
// Sources and licences: ride/credits/music.json. To swap a track: put the file in assets/music/, edit TRACKS and the credits.

// gain evens out loudness to -18 LUFS (10 ** ((-18 - measured) / 20)), so the files stay untouched. end = second where the next track takes over. calm = first choice at night.
const TRACKS = [
  { file: 'essaouira', title: 'Essaouira', by: 'Amine Maxwell', gain: .39, end: 101 },
  { file: 'positive-space', title: 'Positive Space', by: 'Cosmic Analog Ensemble', gain: .52, end: 131 },
  { file: 'new-hamra', title: 'New Hamra', by: 'Cosmic Analog Ensemble', gain: .75, end: 118.5 },
  { file: 'aluminium-cedar', title: 'Aluminium Cedar', by: 'Cosmic Analog Ensemble', gain: .91, end: 139.5, calm: true },
  { file: 'autoguano', title: 'Autoguano', by: 'Cosmic Analog Ensemble', gain: .54, end: 108 },
  { file: 'melting-angles', title: 'Melting Angles', by: 'Cosmic Analog Ensemble', gain: .69, end: 128, calm: true },
];
const KEY = 'ride.music', LEVEL = .53;      // at the default volume the music sits about 5 dB under a street at cruising speed (-28 against -23 LUFS, measured)
const DELAY = 3.5, FADE = 3.5, PRELOAD = 40;      // seconds: before the first note, crossfade, how long before the end the next file is fetched
const HUSH = 'hassan2';      // the mosque: the music steps back on its esplanade
const SILENCE = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA==';

export async function create(ctx) {
  const ev = ctx.events, keep = { on: true, volume: .6, visits: 0, last: '' }; try { Object.assign(keep, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* private mode */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(keep)); } catch { /* fine */ } };
  const bad = new Set(), good = () => TRACKS.filter(t => !bad.has(t));
  let ac = null, decks = [], gate, duck, bus, cur = null, track = null, queue = order(), begun = false, sounding = false, sleep = 0, duckT = 0, poll = 0, level = -1;

  // First visit: the order above. Later: shuffled, never opening with the same track twice running.
  function order() {
    const l = good().slice(); if (!keep.visits && !track) return l;
    for (let i = l.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [l[i], l[j]] = [l[j], l[i]]; }
    if (l.length > 1 && l[0].file === (track?.file || keep.last)) l.push(l.shift()); return l;
  }
  function take() {      // the next track; at night the calm ones come first
    queue = queue.filter(t => !bad.has(t)); if (!queue.length) queue = order();
    const i = ctx.night > .5 && (track || keep.visits) ? Math.max(0, queue.findIndex(t => t.calm)) : 0; return queue.splice(i, 1)[0] || null;
  }

  const glide = (p, v, sec) => p.setTargetAtTime(v, ac.currentTime, sec / 3);      // starts from wherever the last glide got to
  function build() {      // iPhones ignore audio.volume, so all levels are gain nodes. Called inside the click when possible: the silent clip unlocks both elements for later.
    const AC = window.AudioContext || window.webkitAudioContext; ac = new AC({ latencyHint: 'playback' });
    [gate, duck, bus] = [0, 1, 0].map(v => { const g = ac.createGain(); g.gain.value = v; return g; }); gate.connect(duck).connect(bus).connect(ac.destination);
    decks = [0, 1].map(() => {
      const el = new Audio(SILENCE), g = ac.createGain(), d = { el, g, t: null, ok: false }; g.gain.value = 0; ac.createMediaElementSource(el).connect(g).connect(gate);
      el.addEventListener('timeupdate', () => { if (d === cur && d.t) tick(d); }); el.addEventListener('ended', () => { if (d === cur && d.t) next(); });
      el.addEventListener('error', () => { if (d.t) lost(d); }); el.addEventListener('playing', () => { d.ok = true; }); el.play().catch(() => { }); return d;
    });
  }
  function load(d, t) { d.t = t; d.el.preload = 'auto'; d.el.src = new URL(`assets/music/${t.file}.mp3`, ctx.engine).href; }
  const other = () => decks.find(d => d !== cur);
  function lost(d) {      // file missing or unreadable: carry on with the others
    bad.add(d.t); d.t = null; if (!good().length) { cur = null; track = null; change(); return; }
    if (d === cur) { cur = null; if (want()) next(); }
  }
  function tick(d) { const left = d.t.end - d.el.currentTime, o = other(); if (left < PRELOAD && !o.t && good().length > 1) { const t = take(); if (t) load(o, t); } if (left <= 0) next(); }

  function start(d) {      // d takes over from whatever plays now
    const was = cur; if (!track) keep.visits++; cur = d; track = d.t; keep.last = track.file; save();
    glide(d.g.gain, d.t.gain, was ? FADE : 4); run(d);
    if (was && was !== d) { glide(was.g.gain, 0, FADE * .8); was.t = null; setTimeout(() => { if (cur !== was && !was.t) was.el.pause(); }, FADE * 1600); }
    ev.emit('music:track', { title: track.title, by: track.by });
  }
  function next() {
    if (!ac || !good().length) return; const o = other() || decks[0];
    if (!o.t) { const t = take(); if (!t) return; load(o, t); }
    if (o.t) start(o);
  }
  function run(d) {      // a refused play() is not an error: the next touch or key tries again
    if (ac.state !== 'running') ac.resume().catch(() => { });
    const p = d.el.play(); p?.catch(() => { });
  }

  const want = () => begun && keep.on && ctx.playing && !document.hidden && good().length > 0;
  function sync() {      // the one place that starts and stops the sound
    const yes = want(); if (yes === sounding) return; sounding = yes; clearTimeout(sleep);
    if (yes) { if (!ac) try { build(); } catch { TRACKS.forEach(t => bad.add(t)); sounding = false; change(); return; } setLevel(.1); glide(gate.gain, 1, 1.2); cur ? run(cur) : next(); }
    else if (ac) { glide(gate.gain, 0, document.hidden ? .25 : .7); sleep = setTimeout(() => { if (sounding) return; for (const d of decks) d.el.pause(); ac.suspend().catch(() => { }); }, document.hidden ? 350 : 1000); }
  }
  function setLevel(sec) {
    const m = ctx.world?.landmarks?.find(l => l.id === HUSH) || ctx.world?.meta?.landmarks?.find(l => l.id === HUSH), r = ctx.rider; let v = keep.volume * LEVEL * (ctx.night > .5 ? .8 : 1);
    if (m && r) { const k = Math.min(1, Math.max(0, (Math.hypot(r.x - m.x, r.z - m.z) - m.r) / 120)); v *= .3 + .7 * k; }
    if (Math.abs(v - level) > .004) { level = v; glide(bus.gain, v, sec); }
  }
  function dip(to, sec) { if (!ac || !sounding) return; glide(duck.gain, to, .25); clearTimeout(duckT); duckT = setTimeout(() => glide(duck.gain, 1, 1.8), sec * 1000); }
  const change = () => ev.emit('music:change', { on: keep.on, volume: keep.volume, available: ctx.music.available });

  ctx.music = {
    get on() { return keep.on; }, set on(v) { this.set(v); }, set(v) { v = !!v; if (v !== keep.on) { keep.on = v; save(); if (v && ctx.playing) begun = true; sync(); change(); } return keep.on; }, toggle() { return this.set(!keep.on); },
    get volume() { return keep.volume; }, set volume(v) { keep.volume = Math.min(1, Math.max(0, +v || 0)); save(); if (ac) setLevel(.2); change(); },
    next() { if (want() && ac) next(); }, get track() { return track && { title: track.title, by: track.by }; }, get available() { return good().length > 0; },
    get state() { return { context: ac?.state || 'none', sounding, level, decks: decks.map(d => ({ file: d.t?.file || null, at: d.el.currentTime, paused: d.el.paused, gain: d.g.gain.value })), gate: gate?.gain.value, duck: duck?.gain.value }; },
  };

  // The first note waits a few seconds, but the elements are unlocked right away, while the click still counts.
  let asked = false;
  function go() {
    if (begun) return sync(); if (asked) return; asked = true; if (keep.on) try { build(); ac.resume().catch(() => { }); } catch { ac = null; }
    setTimeout(() => { begun = true; sync(); }, DELAY * 1000);
  }
  ev.on('play', go); ev.on('ui:pause', sync); ev.on('ui:resume', sync); document.addEventListener('visibilitychange', sync);
  ev.on('bell', () => dip(.45, .9)); ev.on('near', () => dip(.4, 2.5));
  const nudge = () => {      // iPhones allow each element only after it has played once inside a touch
    if (!ac) return; if (sounding && cur && (ac.state !== 'running' || cur.el.paused)) run(cur);
    for (const d of decks) if (!d.ok && d !== cur) d.el.play().then(() => { if (d !== cur) { d.el.pause(); d.el.currentTime = 0; } }, () => { });
  };
  for (const n of ['pointerup', 'touchend', 'keydown']) addEventListener(n, nudge, { passive: true });
  addEventListener('keydown', e => { if (e.code === 'KeyT' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !e.target.closest?.('input,textarea')) ctx.music.toggle(); });
  if (ctx.playing) ctx.soundCard ? ctx.soundCard.then(go) : go();      // this module arrives after 'ready', so the rider may already be on the way
  change();

  return { update(dt) { if (sounding !== want()) sync(); if (sounding && (poll += dt) > .25) { poll = 0; setLevel(1.5); } } };
}
