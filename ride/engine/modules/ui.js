// Everything on the screen: title, dials, map, guide, stamps, encounters, menu, photo mode, touch controls.
// Styles: ../ride.css. DOM is written only when a value changes; the canvases are the only things redrawn.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = k => k * k * (3 - 2 * k), calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---------------------------------------------------------------- words
const T = {
  en: {
    title: 'Casablanca by bike — Mastafa Foufa', lede: 'Ride through the centre of the city, from the mosque above the Atlantic to the Art Deco boulevards. The streets run where they run in real life.',
    loading: 'Drawing the streets', ride: 'Ride', keys: 'Arrow keys or WASD to ride, Shift to sprint, M for the map.', thumbs: 'Left thumb steers, right thumb pedals. Tap twice and hold to sprint.',
    by: 'By Mastafa Foufa, author of', credits: 'Credits', site: 'Back to mastafafoufa.com', language: 'Language', kmh: 'km/h', map: 'Map', openMap: 'Open the map', openStamps: 'Open the map: {n} of {m} places reached', menu: 'Menu',
    places: 'Ten places', reached: '{n} of {m} reached', met: 'Encounters', metNone: 'Small gold stars wait by the roadside. Ride past one.', metSome: '{n} of {m} found', guide: 'Show me the way', stopGuide: 'Stop guiding', go: 'Ride there now', close: 'Close', zoomIn: 'Zoom in', zoomOut: 'Zoom out', whole: 'Show all', ocean: 'Atlantic Ocean', mapLabel: 'Map of central Casablanca. The places are also in the list.', got: 'Reached', left: '{d} to go',
    paused: 'Paused', resume: 'Keep riding', time: 'Time of day', morning: 'Morning', noon: 'Midday', golden: 'Late sun', night: 'Night', quality: 'Picture', low: 'Light', mid: 'Medium', high: 'Fine', reload: 'Changing the picture loads the city again, where you are now.',
    sound: 'Sound', music: 'Music', next: 'Next track', on: 'On', off: 'Off', camera: 'Camera', chase: 'Behind', eyes: 'In the saddle', photo: 'Take a photo', help: 'Controls', street: 'Back to the nearest street',
    save: 'Save picture', done: 'Done', photoHint: 'Drag to look around, scroll or pinch to move closer.', saved: 'Picture saved', stuck: 'Stuck? Press R to go back to the street.', stuckTap: 'Stuck? Tap here to go back to the street.', noWay: 'No street leads there from here.',
    pedal: 'Pedal', brake: 'Brake', bell: 'Bell', finale: 'All ten', finaleText: 'You have been to every place on the map. The rest of the city has no stamps, only streets.', finaleKm: '{d} ridden on this trip.', again: 'Start the stamps again', sureAgain: 'Erase stamps and encounters?', shot: 'Casablanca by bike · mastafafoufa.com · Map data © OpenStreetMap contributors',
    helpKeys: [['↑ W', 'Pedal'], ['← → A D', 'Steer'], ['↓ S Space', 'Brake, then walk back'], ['Shift', 'Sprint'], ['B', 'Bell'], ['M', 'Map'], ['C', 'Camera'], ['P', 'Photo'], ['N', 'Sound'], ['T', 'Music'], ['R', 'Back to the street'], ['Esc', 'Menu']],
    helpTouch: [['Left thumb', 'Steer'], ['Right thumb', 'Pedal and brake'], ['Tap twice, hold', 'Sprint'], ['Round map', 'Open the map']],
  },
  fr: {
    title: 'Casablanca à vélo — Mastafa Foufa', lede: 'Traversez le centre de la ville, de la mosquée au-dessus de l’Atlantique aux boulevards Art déco. Les rues passent là où elles passent en vrai.',
    loading: 'Les rues se dessinent', ride: 'Rouler', keys: 'Flèches ou ZQSD pour rouler, Maj pour sprinter, M pour la carte.', thumbs: 'Pouce gauche pour tourner, pouce droit pour pédaler. Deux appuis, puis maintenir, pour sprinter.',
    by: 'Par Mastafa Foufa, auteur de', credits: 'Crédits', site: 'Retour à mastafafoufa.com', language: 'Langue', kmh: 'km/h', map: 'Carte', openMap: 'Ouvrir la carte', openStamps: 'Ouvrir la carte : {n} lieux atteints sur {m}', menu: 'Menu',
    places: 'Dix lieux', reached: '{n} sur {m} atteints', met: 'Rencontres', metNone: 'De petites étoiles dorées attendent au bord des rues. Passez à côté.', metSome: '{n} sur {m} trouvées', guide: 'Montrer le chemin', stopGuide: 'Arrêter le guidage', go: 'Y aller tout de suite', close: 'Fermer', zoomIn: 'Agrandir', zoomOut: 'Réduire', whole: 'Tout voir', ocean: 'Océan Atlantique', mapLabel: 'Carte du centre de Casablanca. Les lieux sont aussi dans la liste.', got: 'Atteint', left: 'encore {d}',
    paused: 'Pause', resume: 'Reprendre', time: 'Moment du jour', morning: 'Matin', noon: 'Midi', golden: 'Soleil bas', night: 'Nuit', quality: 'Image', low: 'Légère', mid: 'Moyenne', high: 'Fine', reload: 'Changer l’image recharge la ville, à l’endroit où vous êtes.',
    sound: 'Son', music: 'Musique', next: 'Morceau suivant', on: 'Oui', off: 'Non', camera: 'Caméra', chase: 'Derrière', eyes: 'En selle', photo: 'Prendre une photo', help: 'Commandes', street: 'Revenir à la rue la plus proche',
    save: 'Enregistrer l’image', done: 'Terminé', photoHint: 'Glissez pour tourner, molette ou pincement pour approcher.', saved: 'Image enregistrée', stuck: 'Coincé ? R vous ramène dans la rue.', stuckTap: 'Coincé ? Touchez ici pour revenir dans la rue.', noWay: 'Aucune rue n’y mène depuis ici.',
    pedal: 'Pédaler', brake: 'Freiner', bell: 'Sonnette', finale: 'Les dix', finaleText: 'Vous êtes passé par tous les lieux de la carte. Le reste de la ville n’a pas de tampons, seulement des rues.', finaleKm: '{d} parcourus pendant cette balade.', again: 'Recommencer les tampons', sureAgain: 'Effacer tampons et rencontres ?', shot: 'Casablanca à vélo · mastafafoufa.com · Données © les contributeurs d’OpenStreetMap',
    helpKeys: [['↑ Z', 'Pédaler'], ['← → Q D', 'Tourner'], ['↓ S Espace', 'Freiner, puis reculer'], ['Maj', 'Sprinter'], ['B', 'Sonnette'], ['M', 'Carte'], ['C', 'Caméra'], ['P', 'Photo'], ['N', 'Son'], ['T', 'Musique'], ['R', 'Revenir dans la rue'], ['Échap', 'Menu']],
    helpTouch: [['Pouce gauche', 'Tourner'], ['Pouce droit', 'Pédaler et freiner'], ['Deux appuis, maintenir', 'Sprinter'], ['Carte ronde', 'Ouvrir la carte']],
  },
};
// One sentence per place, kept to what is well documented. icon: 24x24 line drawing for the stamp.
const PLACES = {
  hassan2: { en: 'Completed in 1993 and built partly over the Atlantic. Its minaret rises to about 200 metres.', fr: 'Achevée en 1993 et construite en partie au-dessus de l’Atlantique. Son minaret s’élève à environ 200 mètres.', icon: 'M9 21V8h6v13M10.3 8V4.5h3.4V8M12 4.5V2M6 21h12M9 11.5h6M11 21v-4a1 1 0 0 1 2 0v4' },
  medina: { en: 'The clock tower dates from 1993. It copies one that stood close by from around 1910 until 1948.', fr: 'La tour de l’Horloge date de 1993. Elle reprend celle qui se dressait tout près, d’environ 1910 à 1948.', icon: 'M9 21V6h6v15M8 6h8M10 6V3.5h4V6M10.3 10a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0-3.4 0M9 15.5H7.500V14H6v1.500H4.500V14H3v7h18v-7h-1.500v1.500H18V14h-1.500v1.500H15' },
  unitednations: { en: 'Here the old medina meets the modern city. A great market stood on this ground before the square did.', fr: 'Ici, l’ancienne médina rencontre la ville moderne. Un grand marché se tenait là avant la place.', icon: 'M4 18a8 8 0 0 1 16 0M2.5 18h19M12 10v8M7.5 18c0-4 1.8-7.3 4.5-8c2.7.7 4.5 4 4.5 8M5.2 14h13.6' },
  marche: { en: 'A covered market finished in 1917 to a design by Pierre Bousquet. Fish is sold under the dome in the middle.', fr: 'Un marché couvert achevé en 1917 sur les plans de Pierre Bousquet. Le poisson se vend sous la coupole centrale.', icon: 'M4 21V9l8-4.5L20 9v12M8.5 21v-6a3.5 3.5 0 0 1 7 0v6M4 10.5h16M2.5 21h19' },
  casaport: { en: 'The station beside the port, rebuilt and reopened in 2014. Trains leave from here for Rabat and Kénitra.', fr: 'La gare voisine du port, reconstruite et rouverte en 2014. Des trains partent d’ici pour Rabat et Kénitra.', icon: 'M3 8l2-3.5h14L21 8zM5 8v13M19 8v13M8.5 12.5a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2V18h-7zM8.5 14.5h7M9.5 18l-1.5 3M14.5 18l1.5 3' },
  mohammedv: { en: 'Laid out from 1916, with public buildings that borrow from Moroccan architecture. Many people call it the pigeons’ square.', fr: 'Tracée à partir de 1916, bordée d’édifices publics inspirés de l’architecture marocaine. On l’appelle souvent la place aux pigeons.', icon: 'M4 20.5h16M6 20.5c0-2.5 2.7-3.5 6-3.5s6 1 6 3.5M12 17V6.5M12 6.5C11 4 8 4 7.5 7M12 6.5c1-2.5 4-2.5 4.5.5M12 10c-2-2-5.5-1.5-6 2M12 10c2-2 5.5-1.5 6 2' },
  cathedral: { en: 'A former church by Paul Tournon, from 1930. Often called a cathedral, though it was never the seat of a bishop.', fr: 'Ancienne église de Paul Tournon, de 1930. On la dit souvent cathédrale, mais elle n’a jamais été le siège d’un évêque.', icon: 'M5.5 21V7.5H9V21M15 21V7.5h3.5V21M6.2 7.5v-3h2.1v3M15.7 7.5v-3h2.1v3M9 11.5h6M10.5 21v-5a1.5 1.5 0 0 1 3 0v5M3.5 21h17' },
  arabeague: { en: 'The central park, designed by Albert Laprade in the 1910s and long known as Parc Lyautey.', fr: 'Le parc central, dessiné par Albert Laprade dans les années 1910 et longtemps appelé parc Lyautey.', icon: 'M12 21c.4-4 .3-8-.5-11M11.5 10C10.5 7 7.5 6 4.5 7.5M11.5 10C8.5 9.5 6.5 11 6 13.5M11.5 10c0-3 2-5.5 5-5.5M11.5 10c2.5-1.5 5.5-.5 7 2M11.5 10c2 .8 3.5 2.5 3.5 5M8 21h8' },
  twincenter: { en: 'Two towers of 28 floors, about 115 metres high, by Ricardo Bofill with Elie Mouyal.', fr: 'Deux tours de 28 étages, hautes d’environ 115 mètres, par Ricardo Bofill avec Elie Mouyal.', icon: 'M5.5 21V5L10 3v18M14 21V3l4.5 2v16M10 15h4M3.5 21h17M7.7 8v.1M7.7 11.5v.1M7.7 15v.1M16.3 8v.1M16.3 11.500v.1M16.3 15v.1' },
  marina: { en: 'A new waterfront of offices, hotels and shops between the old medina and the sea.', fr: 'Un nouveau front de mer, avec bureaux, hôtels et commerces, entre l’ancienne médina et l’océan.', icon: 'M12 3v13M12 3c4 3 6 6.5 6 11h-6M11 6c-2.5 2.5-4.5 5-5 8h5M4 17h16l-2 4H6z' },
};
// the eight-pointed star made of two crossed squares, on a 100 x 100 field
const STAR = 'M' + Array.from({ length: 16 }, (_, i) => { const r = i % 2 ? 36.7 : 48, a = i * Math.PI / 8 - Math.PI / 2; return (50 + r * Math.cos(a)).toFixed(1) + ' ' + (50 + r * Math.sin(a)).toFixed(1); }).join('L') + 'Z';

// ---------------------------------------------------------------- small tools
let ctx, S;                                                                  // S: shared state of this module
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('ride.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('ride.' + k, JSON.stringify(v)); } catch { /* private window: the ride still works, it just forgets */ } } };
const t = (k, v) => { let s = T[ctx.lang][k]; for (const n in v) s = s.replace('{' + n + '}', v[n]); return s; };
const metres = d => d < 950 ? Math.max(10, Math.round(d / 10) * 10) + ' m' : (d / 1000).toLocaleString(ctx.lang, { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + ' km';
// el('button.x', {label:'word key', onclick..}, children). `word` and `label` follow the language.
function el(spec, o = {}, ...kids) {
  const [tag, ...cls] = spec.split('.'), e = document.createElement(tag); if (cls.length) e.className = cls.join(' '); if (tag === 'button') e.type = 'button';
  for (const k in o) { const v = o[k]; if (k === 'word') word(e, v); else if (k === 'label') word(e, v, 'aria-label'); else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k.startsWith('aria-')) e.setAttribute(k, String(v)); else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v); }
  e.append(...kids.filter(k => k != null)); return e;
}
function word(e, key, attr) { S.words.push([e, key, attr]); attr ? e.setAttribute(attr, t(key)) : e.textContent = t(key); }
const arabic = (tag, s) => el(tag + '.ar', { lang: 'ar', dir: 'rtl' }, s);
const svg = (inner, box = 24, cls = '') => { const d = document.createElement('div'); d.innerHTML = `<svg class="${cls}" viewBox="0 0 ${box} ${box}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`; return d.firstChild; };
const stamp = (id, on) => svg(`<path class="edge" d="${STAR}"/><path class="in" transform="translate(50 50) scale(.86) translate(-50 -50)" d="${STAR}"/><path class="pic" transform="translate(29 28) scale(1.75)" d="${PLACES[id]?.icon || ''}"/>`, 100, 'stamp' + (on ? ' on' : ''));
const ICON = { menu: '<path d="M5 8h14M5 12h14M5 16h14"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 6v12M6 12h12"/>', minus: '<path d="M6 12h12"/>', all: '<path d="M5 9V5h4M19 9V5h-4M5 15v4h4M19 15v4h-4"/>', bell: '<path d="M4.5 16a7.5 7.5 0 0 1 15 0zM3 16h18M12 8.5V6M10.5 6h3"/>', star: `<path transform="scale(.24)" stroke-width="6" d="${STAR}"/>` };
function starPath(c, x, y, r) { c.beginPath(); for (let i = 0; i < 16; i++) { const q = i % 2 ? r * .765 : r, a = i * Math.PI / 8 - Math.PI / 2; c.lineTo(x + q * Math.cos(a), y + q * Math.sin(a)); } c.closePath(); }
function arrowPath(c, r) { c.beginPath(); c.moveTo(0, -r); c.lineTo(r * .72, r * .8); c.lineTo(0, r * .42); c.lineTo(-r * .72, r * .8); c.closePath(); }

function setLang(l) {
  ctx.lang = l; S.prefs.lang = l; store.set('prefs', S.prefs); document.documentElement.lang = l; document.title = t('title');
  for (const [e, k, a] of S.words) a ? e.setAttribute(a, t(k)) : e.textContent = t(k); S.relabel.forEach(f => f()); ctx.events.emit('ui:lang', l);
}
function langSwitch() {
  const g = el('div.seg.lang', { role: 'group', label: 'language' }); for (const l of ['en', 'fr']) g.append(el('button', { lang: l, 'aria-label': l === 'en' ? 'English' : 'Français', onclick: () => setLang(l) }, l.toUpperCase()));
  const mark = () => [...g.children].forEach(b => b.setAttribute('aria-pressed', b.lang === ctx.lang)); mark(); S.relabel.push(mark); return g;
}
function siteLinks() { const site = el('a', { word: 'site' }), credits = el('a', { word: 'credits' }), f = () => { site.href = ctx.lang === 'fr' ? '/fr/' : '/en/'; credits.href = 'credits.html?lang=' + ctx.lang; }; f(); S.relabel.push(f); return [credits, site]; }

// ---------------------------------------------------------------- the opening: a pen draws the city, seen from the same spot the real camera will start from
const HIGH = { from: [640, 1330, 900], to: [-560, 0, -640] };                  // looks north-west, over the centre to the mosque and the sea
const high = c => { c.position.set(...HIGH.from); c.lookAt(...HIGH.to); };
function makePlan(canvas) {
  const g = canvas.getContext('2d'), R = 2600, born = (x, z) => Math.min(1, Math.hypot(x, z + 100) / R); let d = null, W = 0, H = 0, u = 1; const M = new ctx.THREE.Matrix4(), out = new Float32Array(4096);
  const plan = { pen: 0, paper: 1, ink: 1, load(j) {
    const [x0, z0, x1, z1] = j.land.flat().reduce((b, r) => { for (let i = 0; i < r.length; i += 2) { b[0] = Math.min(b[0], r[i]); b[1] = Math.min(b[1], r[i + 1]); b[2] = Math.max(b[2], r[i]); b[3] = Math.max(b[3], r[i + 1]); } return b; }, [9e9, 9e9, -9e9, -9e9]);
    const beyond = r => r.map((v, i) => i % 2 ? (v > z1 - 24 ? v + 4000 : v) : v < x0 + 24 ? v - 4000 : v > x1 - 24 ? v + 4000 : v);       // the land goes on past the edge of our map
    const pts = r => { const b = new Float32Array(r.length / 2); for (let i = 0; i < b.length; i++) b[i] = born(r[2 * i], r[2 * i + 1]); return { p: Float32Array.from(r), b }; };
    d = { land: j.land.map(q => q.map(beyond).map(pts)), park: j.park.map(q => q.map(pts)), lines: [0, 1, 2].map(k => j.lines.filter(l => l[0] === k).map(l => pts(l[1]))), tram: j.tram.map(pts), marks: j.marks, tall: j.tall.map(a => { const r = a.slice(1); let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i] * 2 / r.length; z += r[i + 1] * 2 / r.length; } return { h: a[0], r, x, z, b: born(x, z) }; }).sort((a, b) => Math.hypot(b.x - HIGH.from[0], b.z - HIGH.from[2]) - Math.hypot(a.x - HIGH.from[0], a.z - HIGH.from[2])) };
  }, get ready() { return !!d; },
  size() { u = Math.min(2, devicePixelRatio); W = canvas.width = Math.round(innerWidth * u); H = canvas.height = Math.round(innerHeight * u); },
  draw(camera) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); if (!d || plan.ink <= 0) return; camera.updateMatrixWorld(); M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); const m = M.elements;
    let X = 0, Y = 0; const at = (x, y, z) => { const w = m[3] * x + m[7] * y + m[11] * z + m[15]; if (w < 2) return false; X = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * .5 + .5) * W; Y = (.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * .5) * H; return true; };
    const NEAR = 40, depth = (x, z) => m[3] * x + m[11] * z + m[15];
    const shape = rings => { g.beginPath(); for (const { p } of rings) { let on = false; const put = (x, z) => { at(x, 0, z); on ? g.lineTo(X, Y) : g.moveTo(X, Y); on = true; }; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const a = depth(p[j], p[j + 1]), b = depth(p[i], p[i + 1]); if (a < NEAR !== b < NEAR) { const k = (NEAR - a) / (b - a); put(p[j] + (p[i] - p[j]) * k, p[j + 1] + (p[i + 1] - p[j + 1]) * k); } if (b >= NEAR) put(p[i], p[i + 1]); } g.closePath(); } };        // cut where it passes the camera
    const front = plan.pen, heads = [];
    // a line is inked up to where the pen's circle has come; the bit in progress ends in a wet gold tip
    const stroke = (list, lag, tip) => { g.beginPath(); for (const { p, b } of list) { let on = false; for (let i = 0; i < b.length; i++) { const t0 = b[i] * .62 + lag; if (t0 > front) { if (on && tip && i) { const q = b[i - 1] * .62 + lag, k = clamp((front - q) / (t0 - q || 1), 0, 1); if (at(p[2 * i - 2] + (p[2 * i] - p[2 * i - 2]) * k, 0, p[2 * i - 1] + (p[2 * i + 1] - p[2 * i - 1]) * k)) { g.lineTo(X, Y); heads.push(X, Y); } } on = false; continue; } if (!at(p[2 * i], 0, p[2 * i + 1])) { on = false; continue; } on ? g.lineTo(X, Y) : g.moveTo(X, Y); on = true; } } g.stroke(); };
    g.lineJoin = g.lineCap = 'round'; const wash = plan.paper;
    if (wash > 0) {
      g.globalAlpha = wash * clamp(front * 5, 0, 1); g.fillStyle = '#d3e1e4'; g.fillRect(0, 0, W, H); g.fillStyle = '#f7f5ef'; for (const q of d.land) { shape(q); g.fill('evenodd'); }
      g.globalAlpha = wash * clamp((front - .3) * 3, 0, 1); g.fillStyle = '#d6dfc6'; for (const q of d.park) { shape(q); g.fill('evenodd'); }
    }
    g.globalAlpha = plan.ink; g.strokeStyle = '#5d7f8a'; g.lineWidth = 1.6 * u; stroke(d.land.flat(), 0, true);
    g.strokeStyle = 'rgba(28,28,26,.28)'; g.lineWidth = .8 * u; stroke(d.lines[2], .24); g.strokeStyle = 'rgba(28,28,26,.5)'; g.lineWidth = 1.1 * u; stroke(d.lines[1], .12, true); g.strokeStyle = '#1c1c1a'; g.lineWidth = 1.7 * u; stroke(d.lines[0], 0, true); g.strokeStyle = '#b0443a'; g.lineWidth = 1.8 * u; stroke(d.tram, .22, true);
    if (front < 1) { g.fillStyle = '#c99f2c'; g.beginPath(); for (let i = 0; i < heads.length; i += 2) { g.moveTo(heads[i] + 2.6 * u, heads[i + 1]); g.arc(heads[i], heads[i + 1], 2.6 * u, 0, 7); } g.fill(); }
    if (wash > 0 && front > .4) {      // then the houses stand up, far ones first
      g.globalAlpha = wash; g.lineWidth = .6 * u; g.strokeStyle = 'rgba(28,28,26,.42)'; const cx = camera.position.x, cz = camera.position.z;
      for (const q of d.tall) {
        const k = clamp((front - .4 - q.b * .42) * 7, 0, 1); if (!k) continue; const h = q.h * 1.15 * (1 - (1 - k) ** 3), r = q.r, n = r.length / 2; let ok = true; for (let i = 0; i < n; i++) { if (!at(r[2 * i], 0, r[2 * i + 1])) { ok = false; break; } out[4 * i] = X; out[4 * i + 1] = Y; at(r[2 * i], h, r[2 * i + 1]); out[4 * i + 2] = X; out[4 * i + 3] = Y; } if (!ok) continue;
        for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = r[2 * i], az = r[2 * i + 1], nx = r[2 * j + 1] - az, nz = ax - r[2 * j], s = (ax - q.x) * nx + (az - q.z) * nz < 0 ? -1 : 1; if ((cx - ax) * nx * s + (cz - az) * nz * s <= 0) continue; g.fillStyle = nx * s * -.8 + nz * s * .3 > 0 ? '#fdfcf8' : '#ded5c2'; g.beginPath(); g.moveTo(out[4 * i], out[4 * i + 1]); g.lineTo(out[4 * j], out[4 * j + 1]); g.lineTo(out[4 * j + 2], out[4 * j + 3]); g.lineTo(out[4 * i + 2], out[4 * i + 3]); g.closePath(); g.fill(); g.stroke(); }
        g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < n; i++) g.lineTo(out[4 * i + 2], out[4 * i + 3]); g.closePath(); g.fill(); g.stroke();
      }
    }
    g.globalAlpha = plan.ink; d.marks.forEach(([x, z], i) => { const k = clamp((front - .62 - i * .03) * 9, 0, 1); if (!k || !at(x, 0, z)) return; const s = k * (2 - k) * (1 + .5 * Math.sin(k * Math.PI)); starPath(g, X, Y, 8 * u * s); g.fillStyle = '#b8962e'; g.fill(); g.strokeStyle = '#fafaf8'; g.lineWidth = 1.5 * u; g.stroke(); }); g.globalAlpha = 1;
  } };
  plan.size(); return plan;
}

// runs before anything else is loaded
export function loading(c) {
  ctx = c; S = { words: [], relabel: [], prefs: store.get('prefs', {}), started: false, ready: false, driven: false, plan: null }; const { events, query, ui } = ctx, quick = query.has('play');
  if (!query.has('lang') && T[S.prefs.lang]) ctx.lang = S.prefs.lang; document.documentElement.lang = ctx.lang; document.title = t('title');
  const line = el('i'), bar = el('div.bar', { role: 'progressbar', label: 'loading', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0 }, line), go = el('button.go', { word: 'ride', disabled: true, onclick: () => ctx.play() }), sheet = el('canvas', { 'aria-hidden': true });
  const title = el('div.title', {}, arabic('p', 'الدار البيضاء'), el('h1', {}, 'Casablanca'), el('p.lede', { word: 'lede' }), el('div.start', {}, el('div.wait', {}, bar, el('p.note', { word: 'loading' })), go), el('p.keys', { word: ctx.mobile ? 'thumbs' : 'keys' }), el('p.by', {}, el('span', { word: 'by' }), ' ', el('a', { href: '/en/#book', lang: 'fr' }, 'La paresse de penser')), el('div.foot', {}, langSwitch(), ...siteLinks()));
  const cover = S.cover = el('div.cover', {}, el('div.paper'), sheet, title); ui.append(cover); let shown = -1, target = 0, last = performance.now();
  // slides the picture out from under the title panel. k: 1 beside the panel, 0 centred
  S.shift = k => { const { camera } = ctx, W = innerWidth, H = innerHeight; S.offset = k; if (!S.started) camera.fov = H > W ? 84 : 62;       // a tall screen shows only a strip above the panel
    if (!k) { camera.clearViewOffset(); return; } const b = title.getBoundingClientRect(); H > W ? camera.setViewOffset(W, H, 0, k * (H - b.top) / 2, W, H) : camera.setViewOffset(W, H, -k * b.right / 2, 0, W, H); };
  events.on('progress', p => { const n = Math.round(p * 100); target = Math.max(target, p); if (n <= shown) return; shown = n; bar.setAttribute('aria-valuenow', n); });
  events.on('ready', () => { if (quick) return; S.ready = true; target = 1; cover.classList.add('open'); go.disabled = false; });
  events.on('play', () => { S.started = true; if (quick) { cover.remove(); return; } cover.classList.add('gone'); cover.inert = true; setTimeout(() => { S.plan = null; cover.remove(); }, 1100); });
  if (quick) return;
  const plan = S.plan = makePlan(sheet); high(ctx.camera); S.shift(1); document.fonts?.ready.then(() => { if (!S.driven) S.shift(1); });
  events.on('resize', () => { if (S.plan) S.plan.size(); if (S.offset) S.shift(S.offset); });
  ctx.fetchOnce(new URL(`assets/ui/${ctx.city}-plan.json`, ctx.engine)).then(r => r.ok ? r.json() : null).then(j => { if (j) { plan.load(j); last = performance.now(); } }).catch(() => { /* the title works without the drawing */ });
  // the pen follows the progress but never stands still, and hurries once the city is there
  S.pen = dt => { if (!plan.ready) return; const near = S.ready ? 1 : Math.max(target * .96, .3); plan.pen = calm.matches ? 1 : Math.min(1, plan.pen + dt * clamp((near - plan.pen) * 2.6, .02, S.ready ? .6 : .5) + (S.ready ? dt * .12 : 0)); };
  let wide = -1; const fill = () => { const w = Math.round(Math.max(target, .04 + plan.pen * .4) * 100); if (w !== wide) line.style.transform = `scaleX(${(wide = w) / 100})`; };
  const loop = now => { fill(); if (S.driven || !S.plan) return; S.pen(Math.min(.05, (now - last) / 1000)); last = now; plan.draw(ctx.camera); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- finding the way: A* over the street graph
const CLASS_COST = [1.3, 1.05, 1, 1, 1, 1, 1.2, 1.4];                         // prefers calm streets to trunk roads, streets to footpaths
function makeRouter(world) {
  const { nodes, edges } = world.streets, out = Array.from(nodes, () => []), len = new Float32Array(edges.length), main = new Uint8Array(nodes.length);
  edges.forEach((e, i) => { const p = e[8]; for (let k = 2; k < p.length; k += 2) len[i] += Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]); out[e[0]].push(i); out[e[1]].push(i); });
  { let best = []; const seen = new Uint8Array(nodes.length); for (let s = 0; s < nodes.length; s++) if (!seen[s]) { const q = [s]; seen[s] = 1; for (let k = 0; k < q.length; k++) for (const i of out[q[k]]) { const e = edges[i], m = e[0] === q[k] ? e[1] : e[0]; if (!seen[m]) { seen[m] = 1; q.push(m); } } if (q.length > best.length) best = q; } for (const n of best) main[n] = 1; }
  // nearest point of the connected network: {i edge, x, z, h, d, at: metres from the edge's start}
  const snap = (x, z, maxClass = 7) => { let b = null; for (let i = 0; i < edges.length; i++) { const e = edges[i]; if (e[2] > maxClass || !main[e[0]]) continue; const p = e[8]; if (b && Math.hypot(p[0] - x, p[1] - z) - len[i] > b.d) continue; let at = 0; for (let k = 0; k + 3 < p.length; k += 2) { const dx = p[k + 2] - p[k], dz = p[k + 3] - p[k + 1], l = Math.hypot(dx, dz) || 1e-6, u = clamp(((x - p[k]) * dx + (z - p[k + 1]) * dz) / (l * l), 0, 1), d = Math.hypot(x - p[k] - dx * u, z - p[k + 1] - dz * u); if (!b || d < b.d) b = { i, d, x: p[k] + dx * u, z: p[k + 1] + dz * u, h: Math.atan2(dx, dz), at: at + l * u }; at += l; } } return b; };
  const cost = (i, fromA) => len[i] * CLASS_COST[edges[i][2]] * (edges[i][4] && !fromA ? 1.7 : 1);      // against a one-way street: allowed, not liked
  const piece = (i, fromA, start, end) => { const p = edges[i][8], o = []; let at = 0; for (let k = 0; k < p.length; k += 2) { if (k) at += Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]); if (at > start + .01 && at < end - .01) o.push([p[k], p[k + 1]]); } return fromA ? o : o.reverse(); };
  function find(ax, az, goal) {
    const s = snap(ax, az); if (!s || !goal) return null; if (s.i === goal.i) return [[s.x, s.z], ...piece(s.i, goal.at > s.at, Math.min(s.at, goal.at), Math.max(s.at, goal.at)), [goal.x, goal.z]];
    const g = new Float64Array(nodes.length).fill(Infinity), via = new Int32Array(nodes.length).fill(-1), done = new Uint8Array(nodes.length), heap = [], far = n => Math.hypot(nodes[n][0] - goal.x, nodes[n][1] - goal.z);
    const push = v => { heap.push(v); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return top; };
    const se = edges[s.i], ge = edges[goal.i], sl = len[s.i] || 1, gl = len[goal.i] || 1, reach = (n, c, e) => { if (c < g[n]) { g[n] = c; via[n] = e; push([c + far(n), n]); } };
    reach(se[1], cost(s.i, true) * (1 - s.at / sl), -2); reach(se[0], cost(s.i, false) * s.at / sl, -3); let end = Infinity, last = -1;
    while (heap.length) { const [f, n] = pop(); if (f >= end) break; if (done[n]) continue; done[n] = 1;
      if (n === ge[0]) { const c = g[n] + cost(goal.i, true) * goal.at / gl; if (c < end) { end = c; last = n; } } if (n === ge[1]) { const c = g[n] + cost(goal.i, false) * (1 - goal.at / gl); if (c < end) { end = c; last = n; } }
      for (const i of out[n]) { const e = edges[i]; if (e[0] === n) reach(e[1], g[n] + cost(i, true), i); if (e[1] === n) reach(e[0], g[n] + cost(i, false), i); } }
    if (last < 0) return null;
    // written backwards, from the goal to the start
    const back = [[goal.x, goal.z], ...(last === ge[0] ? piece(goal.i, false, 0, goal.at) : piece(goal.i, true, goal.at, gl)), [...nodes[last]]]; let n = last;
    while (via[n] >= 0) { const e = edges[via[n]], p = e[8], fromB = e[1] === n; for (let k = 2; k < p.length - 2; k += 2) { const q = fromB ? p.length - 2 - k : k; back.push([p[q], p[q + 1]]); } n = fromB ? e[0] : e[1]; back.push([...nodes[n]]); }
    back.push(...(via[n] === -2 ? piece(s.i, false, s.at, sl) : piece(s.i, true, 0, s.at)), [s.x, s.z]); return back.reverse();
  }
  return { snap, find };
}
// evenly spaced, slightly rounded points along a rough line: Float32Array [x,z,...]
function resample(line, step) {
  const o = []; let left = 0; for (let i = 0; i + 1 < line.length; i++) { const [ax, az] = line[i], [bx, bz] = line[i + 1], l = Math.hypot(bx - ax, bz - az); let d = left; for (; d < l; d += step) o.push(ax + (bx - ax) * d / l, az + (bz - az) * d / l); left = d - l; }
  o.push(line[line.length - 1][0], line[line.length - 1][1]); let p = Float32Array.from(o); for (let pass = 0; pass < 3; pass++) { const q = p.slice(); for (let i = 2; i < p.length - 2; i++) q[i] = (p[i - 2] + 2 * p[i] + p[i + 2]) / 4; p = q; } return p;
}

// ---------------------------------------------------------------- the map picture, shared by the round map and the full one
const INKS = { sea: '#c3d5dc', water: '#c3d5dc', green: '#d3dec2', pitch: '#c7d5b1', beach: '#ebe1c6', plaza: '#f8f5ee', land: '#e9e5da', house: '#d3c9b5', road: '#ffffff', tram: '#b0443a', rail: '#a39d8f', gold: '#b8962e', ink: '#1c1c1a' };
function* makeMap(world) {
  const D = 2, w = Math.floor(world.w / D), h = Math.floor(world.h / D), under = new OffscreenCanvas(w, h), g = under.getContext('2d'), im = g.createImageData(w, h), px = new Uint32Array(im.data.buffer);
  const abgr = c => { const n = parseInt(c.slice(1), 16); return (255 << 24 | (n & 255) << 16 | (n & 0xff00) | n >> 16) >>> 0; }, lut = Uint32Array.from([abgr(INKS.sea), ...world.surfaces.map(s => abgr(s === 'road' || s === 'tram' ? INKS.land : INKS[s] || INKS.land))]);
  for (let j = 0; j < h; j++) { if (j % 256 === 255) yield; for (let i = 0, a = j * D * world.w, b = j * w; i < w; i++) px[b + i] = lut[world.raster[a + i * D]]; } g.putImageData(im, 0, 0); yield;
  const trace = (p, r, back) => { const n = r.length; if (back) { p.moveTo(r[n - 2], r[n - 1]); for (let k = n - 4; k >= 0; k -= 2) p.lineTo(r[k], r[k + 1]); } else { p.moveTo(r[0], r[1]); for (let k = 2; k < n; k += 2) p.lineTo(r[k], r[k + 1]); } };
  const area = r => { let s = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) s += r[j] * r[i + 1] - r[i] * r[j + 1]; return s; };
  const houses = new Path2D(), some = []; let i = 0; for (const b of world.buildings) { if (i++ % 400 === 0) { some.push(new Path2D()); yield; } const p = some.at(-1); trace(p, b.ring); p.closePath(); for (const q of b.holes) { trace(p, q, area(q) > 0 === area(b.ring) > 0); p.closePath(); } } for (const p of some) houses.addPath(p); yield;     // courtyards run the other way round. In bundles: one path that keeps growing took 0.3 s
  const groups = [[7, 7, 2.5, .8], [6, 6, 4.5, .8], [4, 5, 7, 1], [2, 3, 10, 1.8], [0, 1, 13, 2.6]].map(([a, b, m, px]) => { const p = new Path2D(); for (const e of world.streets.edges) if (e[2] >= a && e[2] <= b) trace(p, e[8]); return { p, m, px, foot: a === 7 }; }); yield;
  const tram = new Path2D(), rail = new Path2D(); for (const l of world.streets.tram) trace(tram, l); for (const l of world.streets.rail) trace(rail, l); yield;
  // k: pixels per metre; x,z: the place in the middle of a W x H picture; u: pixels per css pixel
  // steps: the same picture in pieces, for the big one that is painted during the ride
  const m = { paint(...a) { for (const _ of m.steps(houses, ...a)); }, inPieces: (...a) => m.steps(null, ...a), *steps(all, c, k, x, z, W, H, u = 1) {
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = INKS.land; c.fillRect(0, 0, W, H); c.setTransform(k, 0, 0, k, W / 2 - x * k, H / 2 - z * k); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(under, world.x0, world.z0, w * D, h * D); yield;
    c.fillStyle = INKS.house; if (all) c.fill(all); else for (const p of some) { c.fill(p); yield; } c.lineCap = c.lineJoin = 'round';
    for (const q of groups) { if (q.foot) { if (k < .5 * u) continue; c.strokeStyle = 'rgba(255,255,255,.6)'; } else c.strokeStyle = INKS.road; c.lineWidth = Math.max(q.m, q.px * u / k); c.stroke(q.p); yield; }
    c.strokeStyle = INKS.rail; c.lineWidth = Math.max(1.2, .8 * u / k); c.stroke(rail); c.strokeStyle = INKS.tram; c.lineWidth = Math.max(1.6, 1.1 * u / k); c.stroke(tram); c.setTransform(1, 0, 0, 1, 0, 0);
  } }; return m;
}

// ================================================================ the ride
export async function create() {
  const { world, rider, cam, events, camera, canvas, ui, THREE } = ctx, places = world.landmarks, byId = Object.fromEntries(places.map(l => [l.id, l])), auto = ctx.query.has('play');
  const key = ctx.city + '.stamps', got = store.get(key, {}), count = () => places.filter(l => got[l.id]).length, nameOf = l => l[ctx.lang], keyMet = ctx.city + '.met', met = store.get(keyMet, {});
  let map = null, base = null, baseK = .5, router = null, held = null, photo = null, dialog = null, guide = null, veil = 0, stories = [];
  const way = () => router ||= makeRouter(world), focusRide = () => canvas.focus({ preventScroll: true }), press = f => () => { focusRide(); f(); }, dpr = Math.min(2, devicePixelRatio);

  // ---------- opening camera: from the drawing down to a slow drift by the place nearest the start, then into the saddle
  const first = places.reduce((a, b) => Math.hypot(a.x - rider.x, a.z - rider.z) < Math.hypot(b.x - rider.x, b.z - rider.z) ? a : b);
  if (!auto) {
    let s = 0, k = 0, fade = 0; const V = THREE.Vector3, p0 = new V(...HIGH.from), t0 = new V(...HIGH.to), p1 = new V(), t1 = new V(first.x, Math.min(44, first.r * .3), first.z), look = new V();
    const drift = dt => { if (!calm.matches) s += dt; const a = rider.h + Math.PI + Math.sin(s * .07) * .7, dx = Math.sin(a), dz = Math.cos(a), d = Math.min(12, world.ray(rider.x, rider.z, dx, dz, 13) - 1); p1.set(rider.x + dx * d, 4.6 + Math.sin(s * .1) * 1.4, rider.z + dz * d); };
    cam.custom = (c, dt) => {
      drift(dt); const drawn = !S.plan?.ready || S.plan.pen >= 1; if (S.ready && drawn) k = calm.matches ? 1 : Math.min(1, k + dt / 6.5);
      const e = ease(Math.min(1, k * 1.02)), y = Math.exp(Math.log(p0.y) + (Math.log(p1.y) - Math.log(p0.y)) * e), u = k >= 1 ? 0 : (y - p1.y) / (p0.y - p1.y);      // falls by equal shares, so the ground never rushes
      c.position.copy(p1).lerp(p0, u); if (k < 1) c.position.y += Math.sin(Math.PI * u) * 60; look.copy(t1).lerp(t0, Math.pow(u, .8)); c.lookAt(look); fade = k * 6.5;
      if (S.plan) { S.plan.paper = clamp(1 - fade / .9, 0, 1); S.plan.ink = clamp(1.5 - fade / 1.4, 0, 1); S.cover.firstChild.style.opacity = S.plan.paper; if (!S.plan.ink) { S.plan.draw(c); S.plan = null; } }
    };
    events.on('play', () => {
      const a = camera.position.clone(), q = camera.quaternion.clone(), b = a.clone(), r = q.clone(), off = S.offset || 0, T = calm.matches ? .01 : clamp(1.6 + Math.log2(1 + a.y / 8) * .42, 2, 4.6); let j = 0, f1 = null; const f0 = camera.fov; if (S.plan) { S.plan = null; S.cover.querySelector('canvas').remove(); }
      const settle = (c, dt) => { cam.custom = null; if (f1) c.fov = f1; cam.update(dt); f1 = c.fov; j = Math.min(1, j + dt / T); const e = ease(j); b.copy(c.position); r.copy(c.quaternion); const y = a.y > 20 ? (Math.exp(Math.log(a.y) + (Math.log(b.y) - Math.log(a.y)) * e) - b.y) / (a.y - b.y) : 1 - e; c.position.copy(b).lerp(a, y); c.quaternion.slerpQuaternions(q, r, e); c.fov = f0 + (f1 - f0) * e; c.updateProjectionMatrix(); S.shift(j < 1 ? off * (1 - e) : 0); if (j < 1) cam.custom = settle; }; cam.custom = settle;
    });
  }

  // ---------- dials
  const mini = el('canvas', { 'aria-hidden': true }), speed = el('b', {}, '0'), plateAr = arabic('span', ''), plateFr = el('span', { lang: 'fr' }), plate = el('div.plate', {}, plateAr, plateFr), slip = el('div.slip', { role: 'status' });
  const countText = el('span'), chipText = el('span'), chip = el('div.chip', { hidden: true }, svg(ICON.star), chipText, el('button.icon', { label: 'stopGuide', onclick: press(() => setGuide(null)) }, svg(ICON.close)));
  const countBtn = el('button.pill', { onclick: () => openMap() }, svg(ICON.star), countText), song = el('p.song', { 'aria-hidden': true }), tip = el('button.tip', { hidden: true, onclick: press(() => toStreet()) }), card = el('div.card', { role: 'status' }), veilEl = el('div.veil', { 'aria-hidden': true });
  const hud = el('div.hud', {}, el('div.corner', {}, slip, el('div.dial', {}, el('button.mini', { label: 'openMap', onclick: () => openMap() }, mini), el('div.read', {}, el('p.speed', {}, speed, ' ', el('span', { word: 'kmh' })), plate))), el('div.top', {}, countBtn, el('button.icon.round', { label: 'menu', onclick: () => openMenu() }, svg(ICON.menu))), chip, tip, song, card);
  ui.append(veilEl, hud); hud.inert = !S.started; if (S.started) hud.classList.add('on'); events.on('play', () => { hud.inert = false; hud.classList.add('on'); focusRide(); });
  const showCount = () => { const v = { n: count(), m: places.length }; countText.textContent = `${v.n} / ${v.m}`; countBtn.setAttribute('aria-label', t('openStamps', v)); }; showCount(); S.relabel.push(showCount);

  let mg, mr = 0, mx = 1e9, mz = 0, mh = 0, drawn = null;
  const sizeMini = () => { mini.width = mini.height = Math.round((mini.clientWidth || 132) * dpr); mr = mini.width / 2; mg = mini.getContext('2d'); mx = 1e9; }; sizeMini(); events.on('resize', sizeMini);
  const mapJob = (function* () { const m = yield* makeMap(world); baseK = ctx.quality.level === 'low' ? .42 : .66; const W = Math.round(world.w * baseK), H = Math.round(world.h * baseK), c = new OffscreenCanvas(W, H); yield* m.inPieces(c.getContext('2d'), baseK, world.x0 + world.w / 2, world.z0 + world.h / 2, W, H, 1.4); map = m; base = c; mx = 1e9; })();
  const buildMap = () => { if (!map) for (const _ of mapJob); }, buildMapSlowly = async () => { while (!mapJob.next().done) await ctx.calm(); };      // at once when somebody opens it, else a piece per picture
  function drawMini() {
    if (!base || Math.abs(rider.x - mx) + Math.abs(rider.z - mz) < .08 && Math.abs(rider.h - mh) < .004 && drawn === guide) return; mx = rider.x; mz = rider.z; mh = rider.h; drawn = guide;
    const g = mg, R = 175, k = mr / R, q = R * 1.48; g.setTransform(1, 0, 0, 1, mr, mr); g.fillStyle = INKS.land; g.fillRect(-mr, -mr, 2 * mr, 2 * mr); g.rotate(mh - Math.PI); g.scale(k, k);       // your heading is up
    const sx = (mx - q - world.x0) * baseK, sy = (mz - q - world.z0) * baseK, sw = q * 2 * baseK, x0 = Math.max(0, sx), y0 = Math.max(0, sy), x1 = Math.min(base.width, sx + sw), y1 = Math.min(base.height, sy + sw);
    if (x1 > x0 && y1 > y0) g.drawImage(base, x0, y0, x1 - x0, y1 - y0, x0 / baseK + world.x0 - mx, y0 / baseK + world.z0 - mz, (x1 - x0) / baseK, (y1 - y0) / baseK);
    if (guide) { g.save(); g.translate(-mx, -mz); g.strokeStyle = INKS.gold; g.lineWidth = 7; g.lineJoin = g.lineCap = 'round'; g.stroke(guide.path); g.restore(); }
    const c = Math.cos(mh - Math.PI), s = Math.sin(mh - Math.PI); g.setTransform(1, 0, 0, 1, mr, mr); g.fillStyle = INKS.gold;
    for (const l of stories) { const dx = l.x - mx, dz = l.z - mz; if (met[l.id] || dx * dx + dz * dz > R * R) continue; g.beginPath(); g.arc((dx * c - dz * s) * k, (dx * s + dz * c) * k, mr * .045, 0, 7); g.fill(); }
    for (const l of places) { let dx = l.x - mx, dz = l.z - mz; const d = Math.hypot(dx, dz), rim = R * .87; if (d > rim) { if (guide?.to !== l) continue; dx *= rim / d; dz *= rim / d; } starPath(g, (dx * c - dz * s) * k, (dx * s + dz * c) * k, mr * .1); g.fillStyle = got[l.id] ? INKS.gold : '#fff'; g.fill(); g.strokeStyle = guide?.to === l ? INKS.gold : INKS.ink; g.lineWidth = mr * .02; g.stroke(); }
    g.save(); g.rotate(mh - Math.PI); g.translate(0, -mr * .85); g.rotate(Math.PI - mh); g.fillStyle = INKS.ink; g.font = `700 ${mr * .16}px Lato, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', 0, 0); g.restore();
    arrowPath(g, mr * .13); g.fillStyle = INKS.ink; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = mr * .03; g.stroke();
  }

  // ---------- pausing: the bike waits, the city goes on
  const pause = () => { if (held === null) { held = rider.v; ctx.playing = false; events.emit('ui:pause'); } };
  const resume = () => { if (held !== null) { rider.v = held; held = null; ctx.playing = true; events.emit('ui:resume'); } focusRide(); };
  function open(d) { if (!S.started || photo) return; const old = dialog; dialog = d; old?.close(); pause(); d.showModal(); }
  const leave = () => { const d = dialog; if (!d) return; dialog = null; d.close(); resume(); }, act = f => { leave(); f(); };
  const sheet = (cls, titleKey, ...kids) => { const d = el('dialog.' + cls, { label: titleKey }, ...kids); d.addEventListener('close', () => { if (dialog === d) { dialog = null; resume(); } }); d.addEventListener('pointerdown', e => { const r = d.getBoundingClientRect(); if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) leave(); }); ui.append(d); return d; };
  const closer = () => el('button.icon.x', { label: 'close', onclick: leave }, svg(ICON.close));

  // ---------- stamps
  const cards = []; let cardT = 0;
  function reach(l) { got[l.id] = new Date().toISOString().slice(0, 10); store.set(key, got); showCount(); mx = 1e9; events.emit('near', { landmark: l }); cards.push(l); if (cardT <= 0) nextCard(); }
  function nextCard() {
    const l = cards.shift(); if (!l) { cardT = 0; card.classList.remove('on'); if (count() === places.length && !store.get(ctx.city + '.done')) { store.set(ctx.city + '.done', true); openFinale(); } return; }
    const other = ctx.lang === 'fr' ? 'en' : 'fr'; card.replaceChildren(stamp(l.id, true), el('div', {}, el('h2', {}, nameOf(l)), el('p.also', {}, l[other] !== nameOf(l) ? el('span', { lang: other }, l[other]) : null, arabic('span', l.ar)), el('p.fact', {}, PLACES[l.id]?.[ctx.lang] || ''), el('p.tally', {}, `${count()} / ${places.length}`)));
    card.classList.remove('on'); void card.offsetWidth; card.classList.add('on'); cardT = 11; slipT = Math.min(slipT, .01);
  }
  function openFinale() {
    const row = el('div.row'); for (const l of places) row.append(stamp(l.id, true));
    const d = sheet('finale', 'finale', el('div.trim'), el('div.in', {}, row, el('h2', { word: 'finale' }), arabic('p', 'الدار البيضاء'), el('p', { word: 'finaleText' }), el('p.small', {}, t('finaleKm', { d: metres(rider.distance) })), el('div.acts', {}, el('button.go', { word: 'resume', onclick: leave }), el('button.quiet', { word: 'photo', onclick: () => act(startPhoto) })))); d.addEventListener('close', () => d.remove()); open(d);
  }

  // ---------- encounters: a gold star by the kerb, a line or two when you ride past (stories.json)
  let slipT = 0, starsM = null; const M4 = new THREE.Matrix4(), flat = r => { const s = new THREE.Shape(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, q = i % 2 ? r * .765 : r; i ? s.lineTo(q * Math.cos(a), q * Math.sin(a)) : s.moveTo(q, 0); } return s; };
  const loadStories = () => fetch(new URL('stories.json', ctx.base)).then(r => r.json()).then(list => {
    const geo = new THREE.ExtrudeGeometry(flat(.24), { depth: .05, bevelEnabled: true, bevelSize: .025, bevelThickness: .025, bevelSegments: 1 }).translate(0, 0, -.025); starsM = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xe3ae2e, metalness: .35, roughness: .35, emissive: 0x8a5d08 }), 6); starsM.count = 0; starsM.frustumCulled = false; starsM.name = 'encounters'; ctx.scene.add(starsM); stories = list; mx = 1e9;
  }).catch(() => { /* no stories for this city yet */ });
  function hangStars() { let n = 0; for (const s of stories) { if (met[s.id] || n > 5 || Math.abs(s.x - rider.x) > 130 || Math.abs(s.z - rider.z) > 130) continue; const a = calm.matches ? s.x : ctx.time * 1.1 + s.x; M4.makeRotationY(a).setPosition(s.x, 1.55 + (calm.matches ? 0 : Math.sin(ctx.time * 1.7 + s.z) * .07), s.z); starsM.setMatrixAt(n++, M4); } if (n) starsM.instanceMatrix.needsUpdate = true; if (starsM.count !== n) starsM.count = n; }
  function meet(s) { met[s.id] = 1; store.set(keyMet, met); mx = 1e9; const [head, text] = s[ctx.lang], n = stories.filter(q => met[q.id]).length; slip.replaceChildren(el('h3', {}, svg(ICON.star), head), el('p', {}, text, ' ', el('span.n', {}, `${n} / ${stories.length}`))); slip.classList.add('on'); slipT = 9; events.emit('ui:story', s); }

  // ---------- the gold line
  const gold = (() => {
    const c = Object.assign(document.createElement('canvas'), { width: 32, height: 128 }), g = c.getContext('2d'); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(5, 14, 22, 84, 11); g.fill();
    const tx = new THREE.CanvasTexture(c); tx.wrapT = THREE.RepeatWrapping; tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
    const o = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false, side: THREE.DoubleSide, color: 0xe9b93c }, line = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ map: tx, ...o }));
    const s = flat(1), hole = new THREE.Path(flat(.82).getPoints()); s.holes.push(hole); const star = new THREE.Mesh(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2).scale(2.4, 1, 2.4), new THREE.MeshBasicMaterial(o)); line.name = 'guide'; line.renderOrder = star.renderOrder = 3; line.frustumCulled = false; line.visible = star.visible = false; ctx.scene.add(line, star); return { line, star, tx };
  })();
  // benches, kiosks and lamp posts stand on some paths: bend the line round them
  const aroundThings = p => { for (let pass = 0; pass < 2; pass++) { for (let i = 2; i < p.length - 2; i += 2) for (const o of ctx.solids.near(p[i], p[i + 1])) { if (ctx.solids.moving.has(o)) continue; const d = o.hit(p[i], p[i + 1], 1.1); if (d) { p[i] += d.nx * d.depth; p[i + 1] += d.nz * d.depth; } } if (!pass) { const q = p.slice(); for (let i = 2; i < p.length - 2; i++) q[i] = (p[i - 2] + 2 * p[i] + p[i + 2]) / 4; p = q; } } return p; };
  const goalOf = l => l.goal ||= (() => { const near = way().snap(l.x, l.z, 5); return near && near.d < l.r * .92 ? near : way().snap(l.x, l.z); })();
  function setGuide(l) {
    gold.line.visible = gold.star.visible = false; chip.hidden = true; guide = null; if (!l) return true;
    const line = way().find(rider.x, rider.z, goalOf(l)); if (!line) { say(t('noWay')); return false; }
    const p = aroundThings(resample(line, 2.5)), n = p.length / 2, pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx = new Uint32Array(Math.max(0, n - 1) * 6), path = new Path2D(), y = new Float32Array(n); let run = 0; for (let i = 0; i < n; i++) y[i] = world.heightAt(p[2 * i], p[2 * i + 1]);
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1) * 2, b = Math.min(n - 1, i + 1) * 2; let dx = p[b] - p[a], dz = p[b + 1] - p[a + 1]; const q = Math.hypot(dx, dz) || 1; dx /= q; dz /= q; if (i) run += Math.hypot(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1]);
      const h = Math.max(y[Math.max(0, i - 1)], y[i], y[Math.min(n - 1, i + 1)]) + .05, w = .2; pos.set([p[2 * i] + dz * w, h, p[2 * i + 1] - dx * w, p[2 * i] - dz * w, h, p[2 * i + 1] + dx * w], i * 6); uv.set([0, run / 3, 1, run / 3], i * 4);
      if (i < n - 1) idx.set([2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3], i * 6); i ? path.lineTo(p[2 * i], p[2 * i + 1]) : path.moveTo(p[0], p[1]);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); gold.line.geometry.dispose(); gold.line.geometry = geo; gold.line.visible = gold.star.visible = true;
    gold.star.position.set(p[2 * n - 2], y[n - 1] + .07, p[2 * n - 1]); guide = { to: l, p, n, at: 0, path, off: 0, shown: -1 }; chip.hidden = false; return true;
  }
  function followGuide(dt) {
    const { p, n } = guide; let best = 1e9, at = guide.at; for (let i = guide.at, e = Math.min(n, guide.at + 60); i < e; i++) { const d = Math.hypot(p[2 * i] - rider.x, p[2 * i + 1] - rider.z); if (d < best) { best = d; at = i; } }
    if (best < 18 && at !== guide.at) { guide.at = at; gold.line.geometry.setDrawRange(at * 6, Infinity); } if (!calm.matches) { gold.tx.offset.y = (gold.tx.offset.y - dt * .35) % 1; gold.star.rotation.y += dt * .25; }
    guide.off = best > 35 ? guide.off + dt : 0; if (guide.off > 1.2) { setGuide(guide.to); return; }
    const left = Math.round((n - guide.at) * .25); if (left !== guide.shown) { guide.shown = left; chipText.textContent = nameOf(guide.to) + ' · ' + t('left', { d: metres(left * 10) }); }
  }
  S.relabel.push(() => { if (guide) guide.shown = -1; });

  // ---------- moving the bike: to a street near a place, or back to the nearest street
  function facing(l) {          // a point on a street just outside the place, with a clear look at it
    let best = null; for (const e of world.streets.edges) { if (e[2] > 5 || e[7]) continue; const p = e[8]; for (let k = 0; k + 3 < p.length; k += 2) { const L = Math.hypot(p[k + 2] - p[k], p[k + 3] - p[k + 1]); if (Math.hypot(p[k] - l.x, p[k + 1] - l.z) > l.r * 2 + 80 + L) continue;
      for (let s = 0; s < L; s += 8) { const x = p[k] + (p[k + 2] - p[k]) * s / L, z = p[k + 1] + (p[k + 3] - p[k + 1]) * s / L, d = Math.hypot(x - l.x, z - l.z); if (d < l.r * 1.06 || d > l.r * 2 + 80) continue; let c = d - l.r + (world.surfaceAt(x, z) === 'road' ? 0 : 60); if (best && c >= best.c) continue; if (world.ray(x, z, (l.x - x) / d, (l.z - z) / d, d) < d * .5) c += 90; if (!best || c < best.c) best = { c, x, z }; } } }
    best ||= way().snap(l.x, l.z); return { x: best.x, z: best.z, h: Math.atan2(l.x - best.x, l.z - best.z) };
  }
  let jumpTo = null; const jump = to => { veil = 1e-3; jumpTo = to; veilEl.classList.add('on'); };
  function runVeil(dt) { veil += dt; if (jumpTo && veil > .3) { if (held !== null) held = 0; rider.reset(jumpTo.x, jumpTo.z, jumpTo.h); jumpTo = null; veil = .3; } else if (!jumpTo && (veil > .7 && ctx.stream.near(rider.x, rider.z, 230) || veil > 5)) { veil = 0; veilEl.classList.remove('on'); if (guide) setGuide(guide.to); } }
  function toStreet() { const s = way().snap(rider.x, rider.z, 5); jump({ x: s.x, z: s.z, h: s.h + (Math.cos(s.h - rider.h) < 0 ? Math.PI : 0) }); }
  let tipT = 0; const say = (text, tap) => { tip.textContent = text; tip.disabled = !tap; tip.hidden = false; tipT = 5; }; events.on('teleport', () => { if (tipT > 0) tipT = .01; });

  // ---------- full map
  const view = { x: 0, z: 0, k: .2, w: 0, h: 0 }, big = el('canvas', { label: 'mapLabel', role: 'img' }), list = el('ul.places'), tally = el('p.small'), metBox = el('div.met');
  let chosen = null, dirty = false, still = null, stillK = 0, stillX = 0, stillZ = 0, stillT = 0;
  const mapBox = el('div.canvas', {}, big, el('div.zoom', {}, el('button.icon', { label: 'zoomIn', onclick: () => zoom(1.6) }, svg(ICON.plus)), el('button.icon', { label: 'zoomOut', onclick: () => zoom(1 / 1.6) }, svg(ICON.minus)), el('button.icon', { label: 'whole', onclick: () => { fit(); redraw(); } }, svg(ICON.all))), el('a.osm', { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener' }, '© OpenStreetMap contributors'));
  const mapSheet = sheet('map', 'map', mapBox, el('div.side', {}, el('header', {}, el('h2', { word: 'places' }), tally), list, metBox), closer());
  const kMin = () => Math.min(view.w / world.w, view.h / world.h) * .9;
  function fit() { const xs = places.map(l => l.x), zs = places.map(l => l.z), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...zs) - 260, d = Math.max(...zs); view.x = (a + b) / 2; view.z = (c + d) / 2; view.k = Math.min((view.w - 110) / (b - a), (view.h - 80) / (d - c)); }
  const hold = () => { view.k = clamp(view.k, kMin(), 3); view.x = clamp(view.x, world.x0, world.x1); view.z = clamp(view.z, world.z0, world.z1); };
  function zoom(f, px = view.w / 2, py = view.h / 2) { const x = view.x + (px - view.w / 2) / view.k, z = view.z + (py - view.h / 2) / view.k, k = clamp(view.k * f, kMin(), 3); view.x = x - (px - view.w / 2) / k; view.z = z - (py - view.h / 2) / k; view.k = k; hold(); redraw(); }
  function redraw() { if (!dirty) { dirty = true; requestAnimationFrame(drawBig); } }
  function drawBig() {          // streets are redrawn when the hand rests; while it moves, the last picture is slid and scaled
    dirty = false; if (dialog !== mapSheet) return; const g = big.getContext('2d'), U = big.width / (view.w || 1), W = big.width, H = big.height, k = view.k * U, now = performance.now(), fits = still && still.width === W && still.height === H, moved = !fits || stillK !== k || stillX !== view.x || stillZ !== view.z;
    if (moved && (!fits || now - stillT > 90)) { if (!fits) still = new OffscreenCanvas(W, H); map.paint(still.getContext('2d'), k, view.x, view.z, W, H, U); stillK = k; stillX = view.x; stillZ = view.z; stillT = performance.now(); } else if (moved) setTimeout(redraw, 100);
    const f = k / stillK; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = INKS.land; g.fillRect(0, 0, W, H); g.drawImage(still, W / 2 + (stillX - view.x) * k - W / 2 * f, H / 2 + (stillZ - view.z) * k - H / 2 * f, W * f, H * f);
    const X = x => W / 2 + (x - view.x) * k, Y = z => H / 2 + (z - view.z) * k; g.textBaseline = 'middle'; g.textAlign = 'center';
    const sea = [X(-760) - 75 * U, Y(-1745) - 12 * U, 150 * U, 52 * U], roomy = view.k > .17; if (roomy) { g.fillStyle = '#4f7280'; g.font = `italic ${18 * U}px Lora, serif`; g.fillText(t('ocean'), X(-760), Y(-1745)); g.font = `${20 * U}px Amiri, serif`; g.fillText('المحيط الأطلسي', X(-760), Y(-1745) + 25 * U); }
    if (guide) { g.save(); g.translate(X(0), Y(0)); g.scale(k, k); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = '#fff'; g.lineWidth = 7 * U / k; g.stroke(guide.path); g.strokeStyle = INKS.gold; g.lineWidth = 4 * U / k; g.stroke(guide.path); g.restore(); }
    g.fillStyle = INKS.gold; for (const s of stories) if (met[s.id]) { g.beginPath(); g.arc(X(s.x), Y(s.z), 3.5 * U, 0, 7); g.fill(); }
    g.save(); g.translate(X(rider.x), Y(rider.z)); g.rotate(Math.PI - rider.h); arrowPath(g, 12 * U); g.fillStyle = '#b0443a'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2 * U; g.stroke(); g.restore();
    const taken = places.map(l => [X(l.x) - 9 * U, Y(l.z) - 9 * U, 18 * U, 18 * U]).concat(roomy ? [sea] : []), order = [...places].sort((a, b) => (b === chosen) - (a === chosen)); g.font = `700 ${12.5 * U}px Lato, sans-serif`; g.lineJoin = 'round';
    for (const l of places) { starPath(g, X(l.x), Y(l.z), (l === chosen ? 13 : 9) * U); g.fillStyle = got[l.id] ? INKS.gold : '#fff'; g.fill(); g.lineWidth = 1.8 * U; g.strokeStyle = l === chosen ? INKS.gold : INKS.ink; g.stroke(); }
    g.textAlign = 'left'; for (const l of order) { const s = nameOf(l), w = g.measureText(s).width, h = 16 * U, x = X(l.x), y = Y(l.z), gap = 15 * U, spot = [[x + gap, y - h / 2], [x - gap - w, y - h / 2], [x - w / 2, y - gap - h], [x - w / 2, y + gap]].find(([a, b]) => a > 4 && a + w < W - 4 && b > 4 && b + h < H - 4 && !taken.some(q => a < q[0] + q[2] && a + w > q[0] && b < q[1] + q[3] && b + h > q[1])); if (!spot) continue; taken.push([...spot, w, h]); g.strokeStyle = 'rgba(250,250,248,.92)'; g.lineWidth = 4 * U; g.strokeText(s, spot[0], spot[1] + h / 2); g.fillStyle = INKS.ink; g.fillText(s, spot[0], spot[1] + h / 2); }
  }
  function fillList() {
    const n = count(), seen = stories.filter(s => met[s.id]); tally.textContent = t('reached', { n, m: places.length });
    list.replaceChildren(...places.map(l => {
      const on = l === chosen, more = el('div.more', { hidden: !on }, el('p', {}, PLACES[l.id]?.[ctx.lang] || ''), el('div.acts', {}, el('button.go', { onclick: () => act(() => setGuide(guide?.to === l ? null : l)) }, t(guide?.to === l ? 'stopGuide' : 'guide')), el('button.quiet', { onclick: () => act(() => jump(facing(l))) }, t('go'))));
      return el('li' + (on ? '.on' : ''), {}, el('button.place', { 'aria-expanded': on, 'data-id': l.id, onclick: () => choose(on ? null : l, false) }, stamp(l.id, got[l.id]), el('span.names', {}, el('b', {}, nameOf(l)), arabic('span', l.ar)), el('span.far', {}, got[l.id] ? t('got') : metres(Math.hypot(l.x - rider.x, l.z - rider.z)))), more);
    }));
    metBox.hidden = !stories.length; metBox.replaceChildren(el('h3', {}, t('met')), el('p.small', {}, seen.length ? t('metSome', { n: seen.length, m: stories.length }) : t('metNone')), ...seen.map(s => el('p.story', {}, el('b', {}, s[ctx.lang][0]), ' ', s[ctx.lang][1])));
  }
  function choose(l, fromMap) { chosen = l; const was = document.activeElement?.dataset?.id; fillList(); if (l) { const b = list.querySelector(`[data-id=${l.id}]`); if (!fromMap) b.focus({ preventScroll: true }); b.parentNode.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' }); if (Math.abs(l.x - view.x) * view.k > view.w * .42 || Math.abs(l.z - view.z) * view.k > view.h * .42) { view.x = l.x; view.z = l.z; hold(); } } else if (was) list.querySelector(`[data-id=${was}]`)?.focus({ preventScroll: true }); redraw(); }
  function sizeBig() { const r = mapBox.getBoundingClientRect(); view.w = r.width; view.h = r.height; big.width = Math.round(r.width * dpr); big.height = Math.round(r.height * dpr); fit(); redraw(); }
  function openMap() { if (!S.started || photo) return; buildMap(); fillList(); open(mapSheet); sizeBig(); list.querySelector('.place').focus({ preventScroll: true }); }
  events.on('resize', () => { if (dialog === mapSheet) sizeBig(); }); S.relabel.push(() => { if (dialog === mapSheet) { fillList(); redraw(); } });
  { const ps = new Map(); let far = 0, travel = 0; big.addEventListener('pointerdown', e => { big.setPointerCapture(e.pointerId); ps.set(e.pointerId, [e.offsetX, e.offsetY]); travel = ps.size > 1 ? 99 : 0; far = 0; });
    big.addEventListener('pointermove', e => { const o = ps.get(e.pointerId); if (!o) return; const dx = e.offsetX - o[0], dy = e.offsetY - o[1]; o[0] = e.offsetX; o[1] = e.offsetY; travel += Math.abs(dx) + Math.abs(dy); view.x -= dx / view.k / ps.size; view.z -= dy / view.k / ps.size; hold(); if (ps.size === 2) { const [a, b] = [...ps.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (far) zoom(d / far, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); far = d; } redraw(); });
    const up = e => { if (!ps.delete(e.pointerId)) return; far = 0; if (e.type === 'pointerup' && travel < 8) { const hit = places.map(l => [Math.hypot((l.x - view.x) * view.k + view.w / 2 - e.offsetX, (l.z - view.z) * view.k + view.h / 2 - e.offsetY), l]).sort((a, b) => a[0] - b[0])[0]; choose(hit[0] < 26 ? hit[1] : null, true); } }; big.addEventListener('pointerup', up); big.addEventListener('pointercancel', up);
    big.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-clamp(e.deltaY, -120, 120) * (e.ctrlKey ? .01 : .0025)), e.offsetX, e.offsetY); }, { passive: false }); }

  // ---------- menu
  const segs = [], syncMenu = () => segs.forEach(f => f()), keysBox = el('dl.help'), fillHelp = () => keysBox.replaceChildren(...T[ctx.lang][ctx.input.touch || ctx.mobile ? 'helpTouch' : 'helpKeys'].flatMap(([a, b]) => [el('dt', {}, a), el('dd', {}, b)])); S.relabel.push(fillHelp);
  const seg = (title, options, get, set, when = () => true, hint) => { const box = el('div.seg', { role: 'group', label: title }), bs = options.map(([v, w]) => el('button', { word: w, onclick: () => { set(v); syncMenu(); } })), row = el('div.set', {}, el('span', { word: title, 'aria-hidden': true }), box, hint ? el('p.small', { word: hint }) : null); box.append(...bs); segs.push(() => { row.hidden = !when(); const now = get(); bs.forEach((b, i) => b.setAttribute('aria-pressed', options[i][0] === now)); }); return row; };
  const again = el('button.link', { word: 'again', onclick: () => { if (!again.sure) { again.sure = true; again.textContent = t('sureAgain'); return; } for (const o of [got, met]) for (const k in o) delete o[k]; store.set(key, got); store.set(keyMet, met); store.set(ctx.city + '.done', false); showCount(); mx = 1e9; again.sure = false; syncMenu(); } }); segs.push(() => { again.hidden = !count() && !Object.keys(met).length; if (!again.sure) again.textContent = t('again'); });
  const resumeBtn = el('button.go', { word: 'resume', onclick: leave }), onOff = [[true, 'on'], [false, 'off']];
  const reloadAs = v => { S.prefs.q = v; store.set('prefs', S.prefs); const q = new URLSearchParams(location.search); q.delete('q'); for (const [k, n] of [['x', rider.x], ['z', rider.z], ['h', rider.h]]) q.set(k, n.toFixed(2)); if (ctx.timeOfDay) q.set('time', ctx.timeOfDay); q.set('play', 1); location.search = q; };
  const nowText = el('span'), nextRow = el('div.set.now', {}, nowText, el('button.link', { word: 'next', onclick: () => { ctx.music?.next?.(); syncMenu(); } })), trackName = () => { const k = ctx.music?.track; return k?.title ? k.title + (k.by ? ' - ' + k.by : '') : ''; };
  segs.push(() => { nextRow.hidden = !ctx.music?.on || !ctx.music.next || ctx.music.available === false; nowText.textContent = trackName(); });
  events.on('music:change', () => { if (dialog === menuSheet) syncMenu(); }); events.on('music:track', () => { if (dialog === menuSheet) syncMenu(); const s = trackName(); if (!s || !S.started) return; song.textContent = s; song.classList.add('on'); songT = 6; });
  const menuSheet = sheet('menu', 'menu', el('h2', { word: 'paused' }), el('div.acts', {}, resumeBtn, el('button.quiet', { word: 'map', onclick: () => openMap() }), el('button.quiet', { word: 'photo', onclick: () => act(startPhoto) })),
    seg('time', ['morning', 'noon', 'golden', 'night'].map(k => [k, k]), () => ctx.timeOfDay, v => ctx.setTime(v), () => typeof ctx.setTime === 'function'),
    seg('sound', onOff, () => !!ctx.sound?.on, v => { if (v !== ctx.sound.on) ctx.sound.toggle(); }, () => !!ctx.sound?.toggle), seg('music', onOff, () => !!ctx.music?.on, v => { if (v !== ctx.music.on) ctx.music.set ? ctx.music.set(v) : ctx.music.toggle(); }, () => !!ctx.music && ctx.music.available !== false), nextRow,
    seg('camera', [['eyes', 'eyes'], ['chase', 'chase']], () => cam.mode, v => { cam.mode = v; cam.fresh = true; }), seg('quality', [['low', 'low'], ['mid', 'mid'], ['high', 'high']], () => ctx.quality.level, v => { if (v !== ctx.quality.level) reloadAs(v); }, undefined, 'reload'),
    el('div.set', {}, el('span', { word: 'language', 'aria-hidden': true }), langSwitch()), el('details', {}, el('summary', { word: 'help' }), keysBox), el('div.foot', {}, el('button.link', { word: 'street', onclick: () => act(toStreet) }), again, ...siteLinks()), closer());
  function openMenu() { if (!S.started || photo) return; again.sure = false; syncMenu(); fillHelp(); open(menuSheet); resumeBtn.focus({ preventScroll: true }); }

  // ---------- photo mode: the camera goes round the bike, the PNG carries the map credit
  const note = el('span', { word: 'photoHint' }), bar = el('div.photo', { hidden: true }, note, el('button.go', { word: 'save', onclick: () => shoot() }), el('button.quiet', { word: 'done', onclick: () => endPhoto() })); ui.append(bar);
  function startPhoto() {
    if (!S.started || photo || dialog) return; pause(); photo = { yaw: rider.h + 2.5, tilt: .16, d: 4.6, mode: cam.mode, ps: new Map() }; cam.mode = 'chase'; hud.classList.remove('on'); hud.inert = true; bar.hidden = false; note.textContent = t('photoHint'); bar.querySelector('button').focus({ preventScroll: true });
    if (camera.view?.enabled) S.shift(0);
    cam.custom = c => { const p = photo, k = Math.cos(p.tilt), dx = Math.sin(p.yaw), dz = Math.cos(p.yaw), y0 = rider.y + 1.05; let d = p.d; if (y0 + Math.sin(p.tilt) * d < 24) d = Math.min(d, Math.max(.9, world.ray(rider.x, rider.z, dx, dz, d * k + .5) - .4) / k); c.position.set(rider.x + dx * k * d, Math.max(rider.y + .25, y0 + Math.sin(p.tilt) * d), rider.z + dz * k * d); c.lookAt(rider.x, y0, rider.z); };
  }
  function endPhoto() { if (!photo) return; cam.custom = null; cam.mode = photo.mode; cam.fresh = true; photo = null; bar.hidden = true; hud.classList.add('on'); hud.inert = false; resume(); }
  function shoot() {
    ctx.renderer.render(ctx.scene, camera); const s = ctx.renderer.domElement, c = Object.assign(document.createElement('canvas'), { width: s.width, height: s.height }), g = c.getContext('2d'), text = t('shot'); g.drawImage(s, 0, 0); let f = Math.max(12, s.width / 90); g.font = `${f}px Lato, sans-serif`; const wide = g.measureText(text).width, room = s.width * .92; if (wide > room) { f *= room / wide; g.font = `${f}px Lato, sans-serif`; }
    g.textAlign = 'right'; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = f * .5; g.fillStyle = '#fff'; g.fillText(text, s.width - f, s.height - f); c.toBlob(b => { const a = el('a', { href: URL.createObjectURL(b), download: `${ctx.city}-${Date.now()}.png` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); note.textContent = t('saved'); }, 'image/png');
  }
  canvas.addEventListener('pointerdown', e => photo?.ps.set(e.pointerId, [e.clientX, e.clientY]));
  addEventListener('pointermove', e => { const o = photo?.ps.get(e.pointerId); if (!o) return; const ps = photo.ps, gap = () => { const [a, b] = [...ps.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }, was = ps.size === 2 ? gap() : 0; if (ps.size === 1) { photo.yaw -= (e.clientX - o[0]) * .006; photo.tilt = clamp(photo.tilt + (e.clientY - o[1]) * .005, -.18, 1.35); } o[0] = e.clientX; o[1] = e.clientY; if (was) photo.d = clamp(photo.d * was / (gap() || 1), 1.4, 60); });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => photo?.ps.delete(e.pointerId)); canvas.addEventListener('wheel', e => { if (photo) { e.preventDefault(); photo.d = clamp(photo.d * Math.exp(clamp(e.deltaY, -120, 120) * .002), 1.4, 60); } }, { passive: false });

  // ---------- touch
  const hands = { steer: 0, pedal: 0, brake: 0, sprint: false, bell: false }, stick = el('div.stick', { hidden: true }, el('i')), padL = el('div.pad'), pedalB = el('button.pedal', { word: 'pedal' }), brakeB = el('button.brake', { word: 'brake' }), bellB = el('button.icon.round', { label: 'bell' }, svg(ICON.bell)), touchUi = el('div.touch', { hidden: true }, padL, stick, el('div.right', {}, bellB, brakeB, pedalB)); hud.prepend(touchUi);
  const useTouch = on => { if (!!ctx.input.touch === on) return; Object.assign(hands, { steer: 0, pedal: 0, brake: 0, sprint: false }); ctx.input.touch = on ? hands : null; touchUi.hidden = !on; ui.classList.toggle('touching', on); sizeMini(); }; if (ctx.mobile) useTouch(true);
  addEventListener('touchstart', () => useTouch(true), { passive: true }); addEventListener('contextmenu', e => { if (ctx.input.touch) e.preventDefault(); });
  { let id = null, x0 = 0; const knob = stick.firstChild; padL.addEventListener('pointerdown', e => { if (id !== null) return; id = e.pointerId; x0 = e.clientX; padL.setPointerCapture(id); stick.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; knob.style.transform = ''; stick.hidden = false; });
    padL.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const v = clamp((e.clientX - x0) / 52, -1, 1); hands.steer = clamp(Math.sign(v) * Math.max(0, Math.abs(v) - .08) ** 1.25 * 1.12, -1, 1); knob.style.transform = `translateX(${v * 34}px)`; });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) padL.addEventListener(n, e => { if (e.pointerId === id) { id = null; hands.steer = 0; stick.hidden = true; } });
    const hold = (b, down, end) => { b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('down'); down(); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => { b.classList.remove('down'); end?.(); }); };
    let last = -1e9; hold(pedalB, () => { const now = performance.now(); hands.pedal = 1; hands.sprint = now - last < 340; pedalB.classList.toggle('fast', hands.sprint); last = now; }, () => { hands.pedal = 0; hands.sprint = false; pedalB.classList.remove('fast'); }); hold(brakeB, () => hands.brake = 1, () => hands.brake = 0); hold(bellB, () => hands.bell = true, () => hands.bell = false); }

  // ---------- keys. Letters go by what is printed on the key (M sits elsewhere on a French keyboard).
  ui.addEventListener('keydown', e => { if (/^(Space|Arrow.*)$/.test(e.code) && e.target.closest('dialog,button,a,summary')) e.stopPropagation(); });       // otherwise the bike's own keys swallow Space on a button
  addEventListener('keydown', e => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase();
    if (!S.started) { if (S.ready && (k === 'enter' || k === ' ') && !e.target.closest?.('a,button')) { e.preventDefault(); ctx.play(); } return; }
    if (/^(Arrow.*|Key[WASDZQ])$/.test(e.code) && !dialog) useTouch(false);
    if (k === 'n' && ctx.sound?.toggle) { ctx.sound.toggle(); syncMenu(); return; }
    if (photo) { if (k === 'escape' || k === 'p') { e.preventDefault(); endPhoto(); } return; }
    if (dialog) { if (k === 'm' && dialog === mapSheet) leave(); return; }
    if (k === 'escape') { e.preventDefault(); openMenu(); } else if (k === 'm') openMap(); else if (k === 'p') startPhoto();
  });

  // ---------- every frame
  let slow = 0, kmh = 0, name = null, maybe = null, plateT = 0, songT = 0;
  // some names in the map hold both scripts in one field
  const label = n => { const all = n.join(' '), ar = (all.match(/[\u0600-\u06ff]+(?:[\s\d]+[\u0600-\u06ff]+)*/) || [''])[0].trim(); plateFr.textContent = n[0].replace(/[\u0600-\u06ff]+/g, '').replace(/\s+/g, ' ').trim(); plateAr.textContent = ar; plateAr.hidden = !ar; };
  function look() {             // a few times a second: street name, places and stories nearby
    const n = world.streetName(rider.x, rider.z); if (n !== name && n === maybe) { name = n; if (n) { label(n); plate.classList.add('on'); plateT = 9; } else plate.classList.remove('on'); } maybe = n;
    if (!ctx.playing) return; for (const l of places) if (Math.hypot(l.x - rider.x, l.z - rider.z) < l.r) { if (guide?.to === l && Math.hypot(guide.p[2 * guide.n - 2] - rider.x, guide.p[2 * guide.n - 1] - rider.z) < Math.max(30, l.r * .5)) setGuide(null); if (!got[l.id]) reach(l); }
    if (cardT <= 0 && slipT <= 0) for (const s of stories) if (!met[s.id] && Math.hypot(s.x - rider.x, s.z - rider.z) < 13) { meet(s); break; }
    if (rider.stuck > 3 && tipT <= 0) say(t(ctx.input.touch ? 'stuckTap' : 'stuck'), true);
  }
  const later = window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 2500 }) : f => setTimeout(f, 300); events.on('done', () => { buildMapSlowly().catch(e => console.error('[map]', e)); later(loadStories); });
  return { update(dt) {
    if (S.plan) { S.driven = true; S.pen(dt); S.plan.draw(camera); } if (!S.started) return; if (held !== null) rider.v = 0;
    const v = Math.round(Math.abs(rider.v) * 3.6); if (v !== kmh) { kmh = v; speed.textContent = v; }
    slow += dt; if (slow > .3) { slow = 0; look(); } if (guide) followGuide(dt); if (veil) runVeil(dt); if (!photo) drawMini(); if (starsM) hangStars();
    if (plateT > 0 && (plateT -= dt) <= 0) plate.classList.remove('on'); if (tipT > 0 && (tipT -= dt) <= 0) tip.hidden = true; if (songT > 0 && (songT -= dt) <= 0) song.classList.remove('on'); if (dialog) return; if (cardT > 0 && (cardT -= dt) <= 0) nextCard(); if (slipT > 0 && (slipT -= dt) <= 0) slip.classList.remove('on');
  }, api: { openMap, openMenu, choose: id => choose(byId[id]), setGuide: id => setGuide(byId[id] || null), jump: id => jump(facing(byId[id])), facing: id => facing(byId[id]), goal: id => goalOf(byId[id]), router: way, startPhoto, endPhoto, got, met, finale: openFinale, get stories() { return stories; }, get guide() { return guide; } } };     // api: for scripted checks
}
