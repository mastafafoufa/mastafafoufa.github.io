// Who is in the street and what they wear. dress(kind, random) returns the numbers and colours of one person.
import { BIT, ARCH } from './people-body.js';
const SKIN = ['#efcfae', '#e8c29c', '#e0b58c', '#e0b58c', '#d6a67b', '#d6a67b', '#c8946a', '#c8946a', '#b58158', '#9a6a47', '#7a5238', '#5a3d2c'], HAIR = ['#1d1714', '#241a16', '#2e211a', '#3a2920', '#4d3626'], GREY = ['#8d8883', '#b9b4ae', '#d8d4ce', '#6b6661'];
const SHIRT = ['#e9e6df', '#dfe5ea', '#8fa9c4', '#4f6d8c', '#2f3f55', '#7b2f33', '#a8543f', '#6f7f5c', '#3d4a3c', '#c9b48f', '#222427', '#5a5d62', '#c7cbd0', '#b88a45', '#8c6d86', '#31504f'], KNIT = ['#33383f', '#5b4a3c', '#1f2c3f', '#6d6a63', '#7c3d36', '#40503f', '#a69a86', '#26282b', '#8a6a42'];
const JEANS = ['#2c3a4f', '#3d5069', '#566c86', '#1f2630', '#2a2c30', '#6d6558', '#9a8c74', '#474a4e', '#738090'], SUIT = ['#23272e', '#2c3340', '#4a4c50', '#5a5146', '#1c2433'], TIE = ['#6d2430', '#27405f', '#3f4a3a', '#1f2226'];
const ROBE_M = ['#e7e0d0', '#cfc3a9', '#8f8270', '#6b6156', '#4b5563', '#3b4a45', '#7a6a50', '#a39d92', '#5b4636', '#c9ccc9'], ROBE_W = ['#2f7f86', '#7d3b57', '#a35d43', '#4a5a8a', '#6f7d53', '#b7a06b', '#874a6e', '#2f4a55', '#c08a78', '#5d6f8d', '#8b2f3c', '#3f7560', '#d2c3a8', '#6a5478'];
const SCARF = ['#e8dfd0', '#b5523c', '#c98f83', '#35465e', '#8d7a63', '#d9cbb4', '#7c4a5d', '#4b6660', '#2a2b30', '#a9b3bd', '#b38a4a', '#6d7f94'], DRESS = ['#b9534a', '#d8b35c', '#3f7a86', '#7f93b5', '#e5d9c4', '#6a8060', '#c97f6b', '#2d3e57', '#a8648a', '#4e4a52'], BAG = ['#5a3a26', '#2a2523', '#8b5a35', '#a33c36', '#33475c', '#c5b494', '#6f6b64'], PACK = ['#2b3a55', '#8b2e2e', '#2e4a3a', '#2a2a2d', '#6b5a7a', '#b5702c', '#4f7486'];
const rgb = h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16));

export function dress(kind, R) {
  const pick = a => a[Math.floor(R() * a.length)], vary = (h, d = 14) => { const j = (R() - .5) * d; return rgb(h).map(v => Math.max(0, Math.min(255, Math.round(v + j + (R() - .5) * d * .5)))); }, yes = p => R() < p, bits = new Set();
  const old = kind === 'elder' || /man|suit/.test(kind) && yes(.15), female = /woman|girl/.test(kind) || (kind === 'student' || kind === 'elder' || kind === 'jogger') && yes(kind === 'jogger' ? .35 : .5) || kind === 'child' && yes(.5);
  let arch = 'trousers', top = pick(SHIRT), bottom = pick(JEANS), head = old ? pick(GREY) : pick(HAIR), accent = pick(BAG), stripe = 0, shoe = yes(.25) ? .3 : yes(.3) ? .55 : 0, height = female ? .93 + R() * .07 : .985 + R() * .075, girth = .93 + R() * .17 + (old ? .05 : 0), hair = null;
  if (yes(.62)) bits.add(BIT.sleeves); bits.add(BIT.legs);
  const scarf = p => { if (yes(p)) { head = pick(SCARF); hair = BIT.scarf; } else hair = yes(.55) ? BIT.long : BIT.tail; };
  const robe = colours => { arch = 'robe'; top = pick(colours); accent = yes(.5) ? '#d9c9a0' : top; stripe = yes(.25) && !female ? .22 : 0; };
  switch (kind) {
    case 'man': hair = BIT.short; if (yes(.4)) { top = pick(KNIT); bits.add(BIT.sleeves); } if (yes(.16)) { bits.add(BIT.cap); accent = pick(PACK); } if (yes(.35)) bits.add(BIT.beard); if (yes(.12)) stripe = .3; break;
    case 'suit': hair = BIT.short; top = bottom = pick(SUIT); accent = pick(TIE); bits.add(BIT.jacket); bits.add(BIT.sleeves); if (yes(.25)) bits.add(BIT.beard); break;
    case 'robeman': robe(ROBE_M); hair = BIT.short; if (yes(.45)) { bits.add(BIT.taqiyah); accent = pick(['#e9e4d8', '#7a2b2b', '#3a3f45']); } if (yes(.12)) { bits.add(BIT.hood); bits.delete(BIT.taqiyah); } else bits.add(BIT.hoodDown); if (yes(.6)) bits.add(BIT.beard); break;
    case 'woman': top = pick([...SHIRT, ...DRESS]); if (yes(.35)) { bits.add(BIT.jacket); bits.add(BIT.sleeves); top = pick([...SUIT, '#8a7a63', '#b9a58a', '#5d3b3b']); accent = '#e4ddcf'; } else if (yes(.7)) bits.add(BIT.handbag); scarf(old ? .75 : .42); if (hair === BIT.scarf) bits.add(BIT.sleeves); break;
    case 'dresswoman': arch = 'dress'; top = pick(DRESS); stripe = yes(.15) ? .2 : 0; scarf(.12); if (yes(.6)) bits.add(BIT.handbag); else accent = '#d8cbb0'; bits.delete(BIT.legs); if (hair === BIT.scarf) { bits.add(BIT.sleeves); bits.add(BIT.legs); bottom = '#2a2c30'; } break;
    case 'robewoman': robe(ROBE_W); scarf(.8); if (hair !== BIT.scarf && yes(.7)) bits.add(BIT.hoodDown); if (yes(.6)) { bits.add(BIT.handbag); accent = pick(BAG); } break;
    case 'elder': if (yes(.6)) { robe(female ? ROBE_W : ROBE_M); if (!female) { bits.add(BIT.hoodDown); bits.add(BIT.taqiyah); accent = '#ece7da'; } } else { bits.add(BIT.jacket); bits.add(BIT.sleeves); top = pick(['#5a5146', '#4a4c50', '#7a6e5d']); } if (female) scarf(.85); else { hair = BIT.short; if (yes(.5)) bits.add(BIT.beard); } height -= .04; break;
    case 'student': bits.add(BIT.backpack); accent = pick(PACK); if (yes(.5)) top = pick(KNIT); if (female) scarf(.35); else hair = BIT.short; girth -= .06; shoe = yes(.6) ? .55 : 0; break;
    case 'jogger': bits.delete(BIT.sleeves); if (yes(.5)) bits.delete(BIT.legs); top = pick(['#d8483a', '#2f6fb0', '#e8e6e0', '#2b2d31', '#3c8f6a', '#e0a93a']); bottom = pick(['#1f2226', '#2b3140', '#4a4d52']); accent = '#e9e7e1'; shoe = .55; girth = .9 + R() * .08; if (female) { hair = BIT.tail; if (yes(.3)) { head = pick(SCARF); hair = BIT.scarf; bits.add(BIT.sleeves); bits.add(BIT.legs); } } else hair = BIT.short; break;
    case 'child': height = .62 + R() * .18; girth = 1.0; top = pick(['#d8583f', '#e0b23c', '#3f7fb5', '#5a9a62', '#e4e0d6', '#c56a8c', '#7a6cae', '#36506e']); accent = pick(PACK); shoe = 1; if (female) { hair = yes(.5) ? BIT.long : BIT.tail; if (yes(.4)) { arch = 'dress'; bits.delete(BIT.legs); } } else hair = BIT.short; if (arch !== 'dress' && yes(.35)) bits.add(BIT.backpack); if (old) head = pick(HAIR); break;
    case 'fisher': hair = BIT.short; bits.add(BIT.sleeves); top = pick(KNIT); bottom = pick(JEANS); if (yes(.7)) { bits.add(BIT.cap); accent = pick(PACK); } if (yes(.5)) bits.add(BIT.beard); break;
    case 'player': hair = BIT.short; bits.delete(BIT.legs); height = .9 + R() * .14; girth = .92; bottom = '#26292f'; accent = '#e6e2d8'; shoe = 1; bits.delete(BIT.sleeves); break;
    case 'juiceman': hair = BIT.short; top = '#e8e4da'; accent = '#d9822b'; bits.add(BIT.cap); bits.delete(BIT.sleeves); bits.add(BIT.beard); height = 1.02; break;
    case 'waterman': arch = 'robe'; top = '#b3201f'; bottom = '#d9a63a'; accent = '#a82a2a'; hair = BIT.short; bits.add(BIT.widehat); bits.add(BIT.cups); bits.add(BIT.beard); head = GREY[0]; height = .99; break;
  }
  if (/^(man|student|robeman)$/.test(kind) && yes(.05)) hair = null;                         // bald
  if (arch !== 'robe' && !bits.has(BIT.backpack) && !bits.has(BIT.handbag) && !bits.has(BIT.cap) && !bits.has(BIT.jacket) && kind !== 'player' && kind !== 'jogger' && kind !== 'child' && kind !== 'juiceman' && yes(.16)) { bits.add(BIT.shopping); accent = pick(['#e7e3da', '#3b6f9c', '#c9a15a', '#b84f42', '#dcdcd6']); }
  if (arch === 'robe' && shoe > .5) shoe = 0; if (hair) bits.add(hair); bits.add(BIT[arch]); let mask = 0; for (const b of bits) mask += 2 ** b;
  const u = new Uint8Array(20); u.set(vary(top), 0); u.set(vary(bottom, 8), 4); u.set(vary(pick(kind === 'child' ? SKIN : SKIN), 8), 8); u.set(vary(head, 8), 12); u.set(vary(accent, 8), 16); u[3] = 255; u[7] = stripe * 255; u[11] = shoe * 255; u[15] = 0;
  return { arch: ARCH[arch], u, height, girth, fem: female ? 1 : 0, mask, old, female, pace: old ? .8 + R() * .15 : kind === 'jogger' ? 2.6 + R() * .7 : 1.08 + R() * .34 };
}
