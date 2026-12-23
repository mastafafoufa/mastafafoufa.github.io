"""Sculpts the cyclist from distance fields and writes rider.bin.gz (own work, no outside data). Only needed to change the figure.
  pip install numpy scikit-image fast-simplification ; python sculpt.py
Rest pose = sitting on the bike, metres, x left, y up, z forward, ground at y 0. Left side is modelled, the right one mirrors it.
File: u32 length + JSON {joints, n, tris, ranges} + int16 xyz(0.1 mm),0 + int8 normal + u8 rgb,flutter + u8 rough,metal,shade,fabric(1 cloth 2 leather 3 skin) + u8 bones[4] + u8 weights[4] + u16 index."""
import numpy as np, json, gzip, pathlib, sys
from skimage.measure import marching_cubes
import fast_simplification
V = lambda *a: np.array(a, float)
unit = lambda v: v / np.linalg.norm(v)
def ik(a, c, l1, l2, pole):      # middle joint of a two-bone limb
    d = c - a; L = min(np.linalg.norm(d), l1 + l2 - 1e-4); u = unit(d); x = (l1*l1 - l2*l2 + L*L) / (2*L); h = np.sqrt(max(0, l1*l1 - x*x)); p = unit(pole - u * pole.dot(u)); return a + u*x + p*h
# ---- skeleton ----
J = dict(hip=V(.092, 1.02, -.27), ankle=V(.118, .34, -.10), shoulder=V(.172, 1.455, -.160), grip=V(.27, 1.075, .17), pelvis=V(0, 1.03, -.272), spine=V(0, 1.13, -.262), chest=V(0, 1.29, -.225), neck=V(0, 1.545, -.135), head=V(0, 1.715, -.07))
GA = unit(V(.927, -.05, -.375)); GU = unit(V(0, 1, 0) - GA * GA[1]); GF = np.cross(GA, GU) * -1; GF = GF if GF[2] > 0 else -GF       # grip: outward, up, forward
hand = lambda a, u, f: J['grip'] + GA*a + GU*u + GF*f
J['wrist'] = hand(.002, .036, -.078); L = dict(thigh=.43, shin=.42, upper=.285, fore=.255)
J['knee'] = ik(J['hip'], J['ankle'], L['thigh'], L['shin'], V(.03, .25, 1)); J['elbow'] = ik(J['shoulder'], J['wrist'], L['upper'], L['fore'], V(.55, -.8, -.35))
# ---- distance fields ----
ss = lambda a, b, x: (lambda t: t*t*(3 - 2*t))(np.clip((x - a) / (b - a), 0, 1))
def smin(a, b, k): h = np.clip(.5 + .5*(b - a)/k, 0, 1); return b*(1 - h) + a*h - k*h*(1 - h)
smax = lambda a, b, k: -smin(-a, -b, k)
sph = lambda P, c, r: np.linalg.norm(P - c, axis=1) - r
def ell(P, c, r): q = P - c; k0 = np.linalg.norm(q / r, axis=1); k1 = np.linalg.norm(q / r**2, axis=1); return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
def cone(P, a, b, r1, r2):       # capsule whose radius changes along the way
    ab = b - a; t = np.clip((P - a) @ ab / ab.dot(ab), 0, 1); return np.linalg.norm(P - a - t[:, None]*ab, axis=1) - (r1 + (r2 - r1)*t)
def path(P, pts, rs, k=.004):
    d = None
    for i in range(len(pts) - 1): e = cone(P, pts[i], pts[i+1], rs[i], rs[i+1]); d = e if d is None else smin(d, e, k)
    return d
def box(P, c, ax, half, r): q = np.stack([np.abs((P - c) @ a) for a in ax], 1) - (np.array(half) - r); return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r
def noise(P, f, s=0): x, y, z = (P * f).T; return (np.sin(x*1.7 + 1.3*np.sin(z*1.1 + s) + s) + np.sin(y*1.3 + 1.7*np.sin(x*.9 + 2*s) + 1) + np.sin(z*1.9 + 1.1*np.sin(y*1.2 - s) + 2)) / 3
ridge = lambda v: 1 - np.abs(np.sin(v))**.7       # sharp crests, soft valleys: cloth
mir = lambda P: np.stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]], 1)
SP = np.array([  # torso: y, z, half width, half depth
    [.90, -.300, .178, .138], [.97, -.290, .180, .138], [1.03, -.275, .176, .132], [1.12, -.263, .160, .119], [1.20, -.247, .154, .113], [1.29, -.224, .163, .117], [1.37, -.198, .172, .120], [1.44, -.172, .165, .106], [1.49, -.152, .118, .080], [1.55, -.130, .066, .064], [1.62, -.110, .058, .060]])
from numpy import interp
def spline(y, k):       # smooth curve through the table
    from scipy.interpolate import PchipInterpolator; return PchipInterpolator(SP[:, 0], SP[:, k])(np.clip(y, SP[0, 0], SP[-1, 0]))
def torso(P, grow=0):
    y = P[:, 1]; cz, rx, rz = spline(y, 1), spline(y, 2) + grow, spline(y, 3) + grow; dz = P[:, 2] - cz
    flat = np.where(dz < 0, .93, 1.0); q = ((np.abs(P[:, 0])/rx)**2.35 + (np.abs(dz)/(rz*flat))**2.35)**(1/2.35); d = (q - 1) * np.minimum(rx, rz) * .92
    d += .010*np.exp(-((P[:, 0])/.022)**2) * ss(1.05, 1.2, y) * ss(1.5, 1.4, y) * (dz < 0)            # the furrow of the spine
    return d
A, E, W = J['shoulder'], J['elbow'], J['wrist']; CUFF = E + (W - E)*.30
def armfold(P):
    q = mir(P); u = unit(E - A); t = (q - A) @ u / L['upper']; near = np.exp(-((t - 1)/.30)**2)
    return .0048*near*ridge(q @ (u*62 + V(12, 0, 26)) + 1.6*noise(q, 22)) + .004*ridge(q @ (u*26 + V(18, 0, -20)) + 2*noise(q, 11, 2))
def sleeve(P): q = mir(P); return smin(path(q, [A + V(-.012, .004, 0), A + (E - A)*.5, E, CUFF], [.066, .058, .053, .049], .03), cone(q, V(.05, 1.505, -.150), A + V(-.005, .012, -.004), .046, .055), .05) - armfold(P)
def shirt(P):
    q = mir(P); y = P[:, 1]; cz = spline(y, 1); back = ss(.03, -.08, P[:, 2] - cz)
    t = smax(torso(P, .012 + .012*ss(1.12, .95, y)), y - 1.535, .015); d = smin(t, sleeve(P), .045)
    pull = P @ V(0, 17, 0) + q[:, 0]*30 + 2.2*noise(P, 9, 1); d -= .0085*ridge(pull)*ss(1.40, 1.16, y) + .0045*ridge(q @ V(34, -20, 12) + 1.5*noise(P, 10, 3))*ss(1.1, 1.3, y)*ss(1.5, 1.42, y); d -= .0022*np.exp(-((np.abs(P[:, 0]) - .015)/.0035)**2)*(1 - back)*ss(1.50, 1.47, y)     # folds; button strip
    d -= .005*np.sin(np.arctan2(P[:, 0], P[:, 2] - cz)*7 + 1.2*noise(P, 5))*ss(1.08, .95, y)               # the tail hangs in soft waves
    hem = .905 + .10*(1 - back) + .05*ss(.05, .17, q[:, 0]); d = smax(d, hem - y, .014)
    collar = np.abs(sph(P*V(1, 0, 1) + V(0, 1.55, 0), V(0, 1.55, -.128), .067)) - .0055; fold = ss(-.02, .06, P[:, 2] + .128)
    d = smax(d, -sph(P, V(0, 1.585, -.10), .058), .01); d = smin(d, smax(collar, np.abs(y - (1.548 - .018*fold)) - .021, .008), .008)
    roll = np.linalg.norm(np.stack([np.linalg.norm(np.cross(q - CUFF, unit(W - E)), axis=1) - .046, ((q - CUFF) @ unit(W - E))*.55], 1), axis=1) - .0095
    d = smax(d, ((q - CUFF) @ unit(W - E)) * np.where(np.linalg.norm(q - CUFF, axis=1) < .12, 1, 0) - .004, .004); return smin(d, roll, .006)
H, K, N = J['hip'], J['knee'], J['ankle']; TH = K + (N - K)*.84
def leg(P):
    q = mir(P); d = path(q, [H + V(.004, 0, 0), H + (K - H)*.5, K, K + (N - K)*.35 + V(0, .0, -.012), TH], [.092, .082, .064, .061, .056], .045)
    back = np.exp(-(np.linalg.norm(q - K - V(0, -.02, -.05), axis=1)/.10)**2); u = unit(N - K); d -= .008*back*ridge(q @ (u*60) + 1.6*noise(q, 18)) + .005*ridge(q @ V(8, 26, 15) + 2.2*noise(q, 9, 4))
    d -= .0055*ridge((q - TH) @ u*46 + noise(q, 16, 2))*np.exp(-((q - TH) @ u/.11)**2); d = smax(d, (q - TH) @ u, .004)
    r = np.linalg.norm(np.cross(q - TH, u), axis=1); return smin(d, np.linalg.norm(np.stack([r - .057, np.maximum(np.abs((q - TH) @ u + .016) - .014, 0)], 1), axis=1) - .0055, .003)
def trousers(P):
    seat = smin(ell(P, V(0, 1.035, -.275), V(.168, .115, .130)), ell(mir(P), V(.062, .995, -.315), V(.092, .085, .085)), .04); d = smin(leg(P), seat, .06); d += .008*np.exp(-(P[:, 0]/.012)**2)*ss(-.30, -.38, P[:, 2]); return smax(d, P[:, 1] - 1.13, .01)
HC = J['head']
cran = lambda P: ell(P, HC + V(0, .022, -.012), V(.077, .100, .097))
def head(P):
    q = mir(P) - V(0, HC[1], HC[2]); d = smin(cran(P), ell(q, V(0, -.043, .020), V(.061, .082, .072)), .03); d = smin(d, sph(q, V(.010, -.106, .058), .020), .035); d = smin(d, cone(q, V(.05, -.055, -.004), V(.012, -.104, .05), .016, .017), .03)
    d = smin(d, cone(q, V(.012, .026, .083), V(.045, .020, .066), .009, .008), .018); d = smax(d, -sph(q, V(.032, .004, .105), .019), .016); d = smin(d, sph(q, V(.031, .004, .076), .0135), .004); d = smin(d, sph(q, V(.038, -.030, .066), .018), .03)
    d = smin(d, cone(q, V(0, .012, .088), V(0, -.026, .108), .0065, .0105), .012); d = smin(d, sph(q, V(.010, -.030, .096), .0075), .008)
    d = smin(d, cone(q, V(0, -.058, .0915), V(.018, -.060, .083), .0055, .003), .006); d = smin(d, cone(q, V(0, -.069, .0895), V(.015, -.068, .083), .006, .003), .006)
    ear = smax(ell(q, V(.080, -.004, -.012), V(.010, .032, .020)), -ell(q, V(.089, -.002, -.008), V(.008, .020, .011)), .004); d = smin(d, ear, .006)
    neck = path(P, [V(0, 1.50, -.146), V(0, 1.56, -.128), V(0, 1.65, -.098)], [.044, .054, .054], .02); return smin(d, neck, .03)
def hair(P): q = P - HC; d = cran(P) - .014 - .002*noise(P, 120); return smax(smax(d, q[:, 2] - .035 + .5*np.maximum(0, -q[:, 1] - .0), .01), np.maximum(-.062 - .25*np.abs(q[:, 0]) - q[:, 1], (-.012 - q[:, 1]) * (q[:, 2] > -.02)), .008)
HX = HC + V(0, .046, -.012)
def helmet(P):
    q = P - HX; d = ell(P, HX, V(.101, .101, .130)); cut = -.030 - .16*(q[:, 2]) - .02*np.cos(q[:, 0]*30)*(q[:, 2] > 0); cut = -.022 + .22*np.minimum(q[:, 2], 0) - .02*ss(0, -.1, q[:, 2]) + .06*np.maximum(q[:, 2] - .05, 0)
    d = smax(d, cut - q[:, 1], .010); d = smax(d, -(cran(P) - .008), .003); return smax(d, -vent(P), .004)
def vent(P):     # long slots that follow the shell
    q = P - HX; o = 1e9*np.ones(len(P)); sh = ell(P, HX, V(.101, .101, .130))
    for x, z0, z1 in ((0, -.02, .075), (.036, -.075, .062), (.067, -.06, .035)):
        w = np.abs(np.abs(q[:, 0]) - x*(1 - .25*np.abs(q[:, 2])/.1)) - .0085; o = np.minimum(o, smax(np.maximum(w, np.maximum(z0 - q[:, 2], q[:, 2] - z1)), .03 - q[:, 1], .006))
    return smax(o, -(sh + .014), .003)
def glasses(P): q = mir(P) - V(0, HC[1], HC[2]); r = np.linalg.norm(q*V(1, 0, .82), axis=1); lens = smax(np.abs(r - .083) - .0022, np.abs(q[:, 1] - .004 + .10*np.maximum(0, .03 - q[:, 0])*0) - .021 + 12*np.maximum(0, .012 - q[:, 0])**1.3, .004); lens = smax(lens, .040 - q[:, 2], .003); arm = cone(q, V(.0795, .014, .032), V(.0805, .012, -.02), .0032, .0028); return smin(lens, arm, .004)
def straps(P):   # helmet straps lie on the cheeks and close under the chin
    q = mir(P) - V(0, HC[1], HC[2]); a = path(q, [V(.079, .03, .022), V(.0735, -.035, .010), V(.052, -.085, .012), V(.0, -.108, .022)], [.0045]*4, .002); b = cone(q, V(.079, .02, -.055), V(.0745, -.035, .010), .0045, .0045); return np.minimum(a, b)
# the hand, in grip axes (a outward along the grip, u up, f forward). Index and middle finger rest on the brake lever, the others hold the grip.
grip_axes = lambda P: (lambda q: np.stack([q @ GA, q @ GU, q @ GF], 1))(P - J['grip'])
at = lambda a, r, deg: V(a, r*np.sin(np.radians(deg)), r*np.cos(np.radians(deg)))
FINGERS = [  # (knuckle, middle joint, end joint, tip), size
    ([V(-.0300, .0300, .004), V(-.0335, .0245, .0465), V(-.0345, .0030, .0610), V(-.0340, -.0165, .0560)], 1.0),
    ([V(-.0095, .0325, .007), V(-.0115, .0265, .0520), V(-.0125, .0030, .0665), V(-.0125, -.0180, .0605)], 1.05),
    ([V(.0110, .0315, .005), at(.0115, .0350, 10), at(.0105, .0290, -64), at(.0085, .0262, -128)], 1.0), ([V(.0295, .0275, -.001), at(.0305, .0320, 12), at(.0290, .0270, -62), at(.0265, .0250, -120)], .88)]
THUMB = [V(-.016, .025, -.056), V(-.0415, .0150, -.030), V(-.0525, -.0080, -.0035), V(-.0500, -.0235, .0200)]
def finger(q, i):
    p, s = FINGERS[i]; d = path(q, p, [.0108*s, .0094*s, .0085*s, .0074*s], .003); return smin(d, sph(q, p[1], .0101*s), .004)        # joints are a little thicker than bones
def thumb(q): d = path(q, THUMB, [.0160, .0126, .0106, .0088], .007); return smin(d, sph(q, THUMB[2], .0114), .004)
def handS(P):
    q = grip_axes(P); d = None
    for i in range(4): f = finger(q, i); d = f if d is None else smin(d, f, .0028)
    w = V(-.001, .036, -.072); pw = None
    for i in range(4): k = FINGERS[i][0][0]; c = cone(q, k, w + V((-.015, -.005, .006, .016)[i], 0, 0), .0112, .0150); pw = c if pw is None else smin(pw, c, .012)
    pw = smin(pw, cone(q, V(.028, .016, -.018), V(.018, .026, -.062), .0135, .0150), .015); d = smin(d, pw, .006); d = smin(d, thumb(q), .010)       # heel of the hand, thumb
    for i in range(4): k = FINGERS[i][0][0]; d = smin(d, sph(q, k + V(0, .0042, -.001), .0078), .007); d -= .0011*np.exp(-((q[:, 0] - k[0] - (q[:, 2] - k[2])*(k[0]*-.35 - 0)/.05)/.0028)**2)*ss(.0, -.02, q[:, 2])*ss(-.062, -.045, q[:, 2])*(q[:, 1] > .025)     # knuckles and tendons
    return smax(d, -(np.hypot(q[:, 1], q[:, 2]) - .0168), .002)
def forearm(P):
    q = mir(P); u = unit(W - E); wide = unit(GA - u*GA.dot(u)); thin = np.cross(u, wide); r = q - E; t = r @ u/L['fore']; x, y = r @ wide, r @ thin
    a = interp(t, [0, .15, .35, .6, .85, 1, 1.08], [.041, .045, .045, .0375, .0300, .0285, .0290]); b = interp(t, [0, .15, .35, .6, .85, 1, 1.08], [.038, .042, .040, .0315, .0225, .0200, .0190])
    d = ((np.hypot(x/a, y/b)) - 1)*np.minimum(a, b); d = smax(d, (np.abs(t - .56) - .52)*L['fore'], .01); d = smin(d, sph(q, W - u*.018 + wide*.020 + V(0, .012, 0), .0105), .012); return d - .0009*noise(q, 60)
def arms(P): q = mir(P); return smin(forearm(P), handS(q), .014)
GLOVE_U = unit(V(0, .36, -.72))
def glove(P, cover=False):   # string-back riding gloves: fingers bare from the first joint
    q = grip_axes(mir(P)); d = np.abs(arms(P) - .0010) - .0011; end = np.full(len(q), -.05)
    fd = np.stack([finger(q, i) for i in range(4)] + [thumb(q)], 1); near = fd.argmin(1)
    for i in range(4): p = FINGERS[i][0]; u = unit(p[1] - p[0]); end = np.where(near == i, (q - p[0]) @ u - (.021 if i < 2 else .019), end)
    p = THUMB; end = np.where(near == 4, (q - p[1]) @ unit(p[2] - p[1]) - .012, end); 
    if cover: return (end < 0) & (q[:, 2] > -.092)
    d = smax(d, end, .0012); d = smax(d, -.092 + .10*np.maximum(0, .02 - q[:, 1])*0 - q[:, 2], .0015)
    hem = np.abs(-.0895 - q[:, 2]); d = np.where((q[:, 2] < -.082), smax(np.abs(arms(P) - .0014) - .0017, -.092 - q[:, 2], .0015), d); return d
def glove_c(v, n):
    q = grip_axes(mir(v)); un = n.copy(); un[:, 0] = np.where(v[:, 0] < 0, -un[:, 0], un[:, 0]); top = un @ GU > .1; c = mix(np.tile(rgb(0x9a6234), (len(v), 1)), rgb(0x86522a), .5 + .5*noise(v, 60, 1)); line = np.zeros(len(v))
    for x in (-.0195, .0008, .0205): line = np.maximum(line, np.exp(-((q[:, 0] - x*(1 + .30*(q[:, 2] + .01)/.05))/.0013)**2)*ss(-.066, -.060, q[:, 2])*ss(-.008, -.014, q[:, 2])*top)      # three sewn ribs on the back
    return mix(mix(c, rgb(0x4a2a12), .75*line), rgb(0x5d3719), .8*ss(-.0835, -.0855, q[:, 2]))
WU = unit(W - E); WC = W - WU*.036; WN = unit(GU - WU*GU.dot(WU)); WX = np.cross(WU, WN)
def watch(P):   # left wrist only
    f = forearm(P); t = (P - WC) @ WU; band = smax(np.abs(f - .0018) - .0016, np.abs(t) - .0085, .0015); return np.where(P[:, 0] > 0, band, .1)
def dial(P): q = P - WC - WN*.0265; h, r = q @ WN, np.hypot(q @ WU, q @ WX); case = smax(r - .0175, np.abs(h) - .0045, .0015); return np.where(P[:, 0] > 0, np.minimum(smax(case, -smax(r - .0150, .0028 - h, .0005), .0005), np.hypot(np.hypot(q @ WU, h), np.maximum(np.abs((q @ WX) - .019) - .002, 0)) - .0018), .1)
def dial_c(v, n): q = v - WC - WN*.0265; r = np.hypot(q @ WU, q @ WX); return mix(np.tile(rgb(0xb98a3a), (len(v), 1)), rgb(0xd9ccab), ss(.0152, .0146, r)*(n @ WN > .5))
def foot_frame(P): return mir(P) - N         # foot is level in rest pose
SOLE = -.098
def shoe(P):
    q = foot_frame(P); y = q[:, 1] - SOLE; z = q[:, 2]; cx = -.004 + .10*np.maximum(0, z - .09)*-.6
    w = interp(z, [-.075, -.06, -.02, .04, .11, .155, .195, .206], [.004, .024, .031, .034, .045, .042, .022, .004]); h = interp(z, [-.075, -.05, .02, .07, .12, .17, .206], [.075, .088, .088, .068, .052, .043, .026])
    lift = .012*ss(.13, .206, z); up = ((np.abs(q[:, 0] - cx)/np.maximum(w, .004))**2.4 + (np.maximum(y - lift, 0)/h)**2.4)**(1/2.4) - 1; d = up*np.minimum(w, h)*.8; d = smax(d, .010 + lift - y, .003)
    d = smax(d, -(ell(q, V(-.002, .02, -.018), V(.030, .055, .042))), .005); r = np.abs(q[:, 0] - cx) - w - .003; sole = smax(smax(r*.85, np.abs(y - lift*.8 - .0125) - .0125, .005), np.abs(z - .0655) - .143, .012); return d, sole
def socks(P): q = mir(P); return path(q, [N + (K - N)*.24, N + V(0, .005, 0), N + V(0, -.04, .01)], [.040, .0335, .034], .02)
# the pack hangs on the back: its own axes follow the spine
PB = unit(V(0, 1.42, -.170) - V(0, 1.14, -.262)); PN = unit(np.cross(V(1, 0, 0), PB)); PN = PN if PN[2] < 0 else -PN; PX = V(1, 0, 0); PC = V(0, 1.265, -.232) + PN*.186
def pack(P):
    q = P - PC; y = q @ PB; b = q @ PN; tap = 1 - .10*ss(-.05, .19, y); X = P.copy(); X[:, 0] = P[:, 0]/tap; soft = .004*noise(P, 26, 5)
    d = box(X, PC, (PX, PB, PN), (.140, .185, .058), .046) - soft; d = smax(d, -(torso(P, .012) - .006), .01); pocket = box(X, PC - PB*.070 + PN*.058, (PX, PB, PN), (.105, .082, .026), .022) - soft*.6; d = smin(d, pocket, .006)
    flap = smax(np.abs(box(X, PC, (PX, PB, PN), (.142, .187, .060), .047) - soft - .003) - .0035, np.maximum(.052 + .010*np.cos(P[:, 0]*22) - y, -.045 - b), .003); return d, flap
def bands(P):    # shoulder straps, roll straps and buckles
    q = mir(P); s = shirt(P); y = P[:, 1]; front = P[:, 2] - spline(y, 1); strap = smax(np.abs(s - .0055) - .0045, np.abs(q[:, 0] - .098 + .10*np.maximum(0, 1.36 - y)*-.4) - .021, .003); strap = smax(strap, np.maximum(np.maximum(1.13 - y, y - 1.532), np.where((front < -.02) & (y < 1.40), .05, -1)), .004)
    X = P - PC; py, pb = X @ PB, X @ PN; down = smax(np.maximum(np.abs(q[:, 0] - .062) - .011, np.abs(py + .012) - .072), np.abs(np.minimum(*pack(P)) - .001) - .0035, .002); down = np.where(pb > .02, down, .05)
    loop = np.abs(np.hypot(P[:, 0], (X @ PB) - .186) - .026) - .005; loop = np.hypot(np.maximum(loop + .005, -loop*0), (pb + .03)) - .0055; return smin(np.minimum(strap, down), loop, .002)
buckle = lambda P: np.minimum(np.hypot(0, 0) + box(mir(P), PC + PX*.062 - PB*.036 + PN*.0885, (PX, PB, PN), (.0135, .010, .004), .0025), 1)
# ---- bones ----
B = ['pelvis', 'spine', 'chest', 'head', 'upperL', 'foreL', 'handL', 'thighL', 'shinL', 'footL', 'upperR', 'foreR', 'handR', 'thighR', 'shinR', 'footR', 'brakeL', 'tipL', 'thumbL', 'brakeR', 'tipR', 'thumbR']
def bones(P, kind):
    n = len(P); w = np.zeros((n, len(B))); q = mir(P); y = P[:, 1]; right = P[:, 0] < 0; side = np.where(right, 6, 0); r = np.arange(n)
    def put(b, v): w[r, b + (side if b > 3 else 0)] += v
    def hold(m):      # the two brake fingers and the thumb bend on their own
        g = grip_axes(q); fd = np.stack([finger(g, i) for i in range(4)] + [thumb(g)], 1); two = np.minimum(fd[:, 0], fd[:, 1]); rest = np.minimum(fd[:, 2], fd[:, 3]); on = ss(-.002, .002, rest - two)*ss(.002, .016, g[:, 2])*ss(-.001, .001, fd[:, 4] - two)
        far = np.where(fd[:, 0] < fd[:, 1], *[(g - FINGERS[i][0][1]) @ unit(FINGERS[i][0][2] - FINGERS[i][0][0]) for i in (0, 1)]); tip = ss(-.007, .007, far); th = ss(-.004, .008, np.minimum(fd[:, :4].min(1), .03) - fd[:, 4])*ss(-.004, .014, (g - THUMB[1]) @ unit(THUMB[2] - THUMB[0]))*(1 - on)
        put(6, m*(1 - on - th)); w[r, 16 + side//2] += m*on*(1 - tip); w[r, 17 + side//2] += m*on*tip; w[r, 18 + side//2] += m*th
    def arm(m): f = ss(-.05, .05, (q - E) @ unit(unit(E - A) + unit(W - E))); h = ss(-.03, .012, (q - W) @ unit(W - E)); put(4, m*(1 - f)); put(5, m*f*(1 - h)); hold(m*f*h)
    def trunk(m): a = ss(1.05, 1.18, y); c = ss(1.20, 1.36, y); put(0, m*(1 - a)); put(1, m*a*(1 - c)); put(2, m*a*c)
    if kind == 'shirt': m = ss(0, 1, .5 + (torso(P, .014) - sleeve(P))/.085); arm(m); trunk(1 - m)
    elif kind == 'arms': arm(np.ones(n))
    elif kind == 'head': m = ss(1.52, 1.63, y); put(3, m); put(2, 1 - m)
    elif kind == 'forearm': put(5, np.ones(n))
    elif kind == 'helmet': put(3, np.ones(n))
    elif kind == 'pack': put(2, .8*np.ones(n)); put(1, .2*np.ones(n))
    elif kind == 'bands': m = ss(-.02, -.10, P[:, 2] - spline(y, 1))*ss(1.46, 1.38, y); trunk(1 - m); put(2, .8*m); put(1, .2*m)
    elif kind == 'trousers':
        u = unit(K - H); t = ss(-.075, .085, (q - H) @ u + .25*(q[:, 0] - H[0]))*ss(0, .045, q[:, 0] + .4*np.maximum(0, (q - H) @ u - .08)); k = ss(-.055, .055, (q - K) @ unit(u + unit(N - K))); put(0, 1 - t); put(7, t*(1 - k)); put(8, t*k)
    elif kind == 'shoe': put(9, np.ones(n))
    elif kind == 'sock': f = ss(.03, -.03, (q - N)[:, 1]); put(8, 1 - f); put(9, f)
    return w
# ---- surface -> mesh ----
out = []
def carve(name, f, lo, hi, step, tris, colour, rough=.85, metal=0, bone=None, flutter=None, fabric=0):
    lo, hi = np.array(lo, float), np.array(hi, float); n = np.ceil((hi - lo)/step).astype(int) + 1; g = np.stack(np.meshgrid(*[lo[i] + np.arange(n[i])*step for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
    d = np.concatenate([f(c) for c in np.array_split(g, max(1, len(g)//400000))]).reshape(n); v, t, _, _ = marching_cubes(d, 0, spacing=(step,)*3); v = v + lo
    if len(t) > tris: v, t = fast_simplification.simplify(v.astype(np.float32), t.astype(np.uint32), target_count=tris, agg=4)
    v = v.astype(float); e = 1.2e-3; grad = lambda p: np.stack([f(p + e*a) - f(p - e*a) for a in np.eye(3)], 1); nn = grad(v); ln = np.linalg.norm(nn, axis=1, keepdims=True); v -= nn/np.maximum(ln, 1e-9)*np.clip(f(v)[:, None], -.002, .002); nn = grad(v); nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9)
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); m = np.einsum('ij,ij->i', fn, nn[t].sum(1)); t = t[np.abs(np.linalg.norm(fn, axis=1)) > 1e-10]; m = np.einsum('ij,ij->i', np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]), nn[t].sum(1)); t[m < 0] = t[m < 0][:, ::-1]
    c = colour(v, nn) if callable(colour) else np.tile(np.array(colour, float), (len(v), 1)); w = bones(v, bone or name); top = np.argsort(-w, axis=1)[:, :4]; ww = np.take_along_axis(w, top, 1); ww /= ww.sum(1, keepdims=True)
    out.append(dict(name=name, v=v, n=nn, t=t, c=c, r=np.full(len(v), rough) if np.isscalar(rough) else rough(v), m=metal(v) if callable(metal) else metal, b=top, w=ww, fl=flutter(v) if flutter else np.zeros(len(v)), fab=fabric)); print(f'{name:9s} {len(v):6d} verts {len(t):6d} tris')
J_GRIP = dict(GA=GA, GU=GU, GF=GF)
rgb = lambda h: np.array([(h >> 16 & 255)/255, (h >> 8 & 255)/255, (h & 255)/255])
mix = lambda a, b, t: a + (b - a)*np.asarray(t)[:, None]
SKIN, LIP, BROW, SHIRT, NAVY, TAN, DARK, CREAM, GREEN, HAIR = map(rgb, (0xc4926c, 0xa9695a, 0x2a1d16, 0xeadfca, 0x2f3d55, 0xa9713f, 0x5d3a20, 0xf1e8d3, 0x1f4a37, 0x1e1613))
def skin_c(v, n): q = mir(v) - V(0, HC[1], HC[2]); c = np.tile(SKIN, (len(v), 1)); c = mix(c, LIP, .75*ss(.012, .006, np.abs(q[:, 1] + .064))*ss(.080, .086, q[:, 2])*ss(.024, .016, q[:, 0])); c = mix(c, BROW, .85*ss(.0065, .004, np.abs(q[:, 1] - .027 + .15*np.maximum(0, q[:, 0] - .03)))*ss(.055, .068, q[:, 2])*ss(.012, .016, q[:, 0])*ss(.056, .050, q[:, 0])); return mix(c, HAIR, .30*ss(-.035, -.06, q[:, 1])*ss(-.02, .02, q[:, 2])*ss(-.125, -.11, q[:, 1]))
def hand_c(v, n):      # redder at the joints and tips, pale nails
    g = grip_axes(mir(v)); c = np.tile(SKIN, (len(v), 1)); c = mix(c, SKIN*V(.93, .90, .88), .5 + .5*noise(v, 45, 3)); red = np.zeros(len(v)); nail = red.copy(); m = n.copy(); m[:, 0] = np.where(v[:, 0] < 0, -m[:, 0], m[:, 0]); m = np.stack([m @ GA, m @ GU, m @ GF], 1)
    for p in [f[0] for f in FINGERS] + [THUMB]:
        red = np.maximum(red, np.maximum(ss(.014, .004, np.linalg.norm(g - p[1], axis=1)), ss(.018, .004, np.linalg.norm(g - p[3], axis=1)))); u = unit(p[3] - p[2]); o = p[3] - p[2]*0; out_ = unit(np.cross(V(1, 0, 0), u)); out_ = out_ if out_.dot(p[3]) > 0 else -out_
        nail = np.maximum(nail, ss(.0072, .0056, np.linalg.norm(g - p[3] - out_*.006, axis=1))*ss(.45, .7, m @ out_))
    return mix(mix(c, SKIN*V(1.03, .86, .80), .55*red), rgb(0xe0b79c), nail)
def helm_c(v, n): c = np.tile(CREAM, (len(v), 1)); q = v - HX; low = ss(.007, -.002, q[:, 1] + .006 - .22*np.minimum(q[:, 2], 0)*1 - .06*np.maximum(q[:, 2] - .05, 0)); c = mix(c, GREEN, low); return mix(c, rgb(0x20221f), ss(-.0065, -.0085, ell(v, HX, V(.101, .101, .130))))
fl_shirt = lambda v: np.clip(ss(1.14, .93, v[:, 1])*ss(.06, -.10, v[:, 2] - spline(v[:, 1], 1)) + .45*ss(.0, .05, torso(v, .014)) + .12, 0, 1)
quick = 'quick' in sys.argv; Q = 1.6 if quick else 1
arm_lo, arm_hi = (-.42, 1.0, -.36), (.42, 1.30, .26)
LO, HI = (-.42, 1.0, -.36), (.42, 1.30, .26)
def far_c(v, n): g = glove(v, True); return np.where(g[:, None], glove_c(v, n), hand_c(v, n))
# order matters. Seen from behind: everything up to BODY. Seen from the saddle: the rest, with finer hands.
carve('farhands', lambda P: arms(P) - .0010, LO, HI, .0036*Q, 3200, far_c, .6, bone='arms', fabric=3)
carve('shirt', shirt, (-.42, .86, -.50), (.42, 1.62, .06), .005*Q, 4700, SHIRT, .92, flutter=fl_shirt, fabric=1)
carve('head', head, (-.11, 1.50, -.22), (.11, 1.86, .07), .0038*Q, 3100, skin_c, .6, fabric=3)
carve('hair', lambda P: smax(hair(P), P[:, 1] - HX[1] - .012, .002), (-.11, 1.60, -.20), (.11, 1.86, .02), .004*Q, 1300, HAIR, .8, bone='helmet')
carve('helmet', helmet, (-.12, 1.66, -.23), (.12, 1.88, .07), .0036*Q, 2700, helm_c, .32)
carve('glasses', glasses, (-.10, 1.68, -.12), (.10, 1.76, .05), .003*Q, 700, rgb(0x14161a), .12, bone='helmet')
carve('straps', straps, (-.10, 1.58, -.15), (.10, 1.78, .0), .003*Q, 600, rgb(0x2a2c2a), .8, bone='helmet')
carve('pack', lambda P: pack(P)[0], (-.18, 1.02, -.60), (.18, 1.52, -.22), .006*Q, 1600, rgb(0xb4824a), .85, fabric=1)
carve('flap', lambda P: pack(P)[1], (-.18, 1.22, -.60), (.18, 1.56, -.22), .0045*Q, 1400, rgb(0x8c5529), .55, bone='pack', fabric=2)
carve('bands', bands, (-.18, 1.08, -.60), (.18, 1.62, .02), .0045*Q, 2000, rgb(0x5d3a20), .5, fabric=2)
carve('buckle', buckle, (-.09, 1.18, -.60), (.09, 1.32, -.30), .003*Q, 200, rgb(0xd8b45a), .3, 1, bone='pack')
carve('trousers', trousers, (-.26, .36, -.46), (.26, 1.17, .22), .006*Q, 3900, NAVY, .9, fabric=1)
carve('shoe', lambda P: shoe(P)[0], (-.19, .22, -.21), (.19, .36, .14), .004*Q, 1800, rgb(0x7a4a2b), .5, fabric=2)
carve('sole', lambda P: shoe(P)[1], (-.19, .22, -.21), (.19, .32, .14), .004*Q, 800, CREAM, .7, bone='shoe')
carve('sock', socks, (-.19, .24, -.20), (.19, .50, .08), .005*Q, 600, rgb(0xd9d2bf), .95, fabric=1)
BODY = len(out)
UA = unit(E - A)
carve('lap', lambda P: smax(trousers(P), -.235 - P[:, 2], .01), (-.26, .30, -.46), (.26, 1.17, .22), .006*Q, 4200, NAVY, .9, bone='trousers', fabric=1)      # legs only: hips and shirt would block the view
carve('sleeves', lambda P: smax(smax(shirt(P), sleeve(P) - .014, .004), L['upper']*.45 - (mir(P) - A) @ UA, .004), (-.42, 1.0, -.36), (.42, 1.42, .06), .005*Q, 2600, SHIRT, .92, bone='arms', flutter=fl_shirt, fabric=1)
carve('arms', arms, LO, HI, .0026*Q, 9500, hand_c, .55, bone='arms', fabric=3)
carve('glove', glove, (-.36, 1.02, -.02), (.36, 1.16, .26), .0017*Q, 9000, glove_c, .62, bone='arms', fabric=2)
carve('watch', watch, (.18, 1.05, .0), (.32, 1.18, .12), .0015*Q, 900, rgb(0x4a2c18), .6, bone='forearm', fabric=2)
carve('dial', dial, (.18, 1.05, .0), (.32, 1.18, .12), .0012*Q, 900, dial_c, .4, lambda v: np.where(np.hypot((v - WC) @ WU, (v - WC) @ WX) < .015, 0, 1), bone='forearm')
carve('time', lambda P: np.where(P[:, 0] > 0, np.minimum(cone(P, WC + WN*.0302, WC + WN*.0302 + WU*.0080 - WX*.0045, .0010, .0007), cone(P, WC + WN*.0302, WC + WN*.0302 + WU*.002 + WX*.0118, .0008, .0006)), .1), (.18, 1.05, .0), (.32, 1.18, .12), .0006, 160, rgb(0x14251d), .5, bone='forearm')
# soft shade where parts come close: how much room is there along the normal?
def everything(P, alone=False):
    bar = cone(mir(P), J['grip'] - GA*.14, J['grip'] + GA*.07, .013, .0165); saddle = ell(P, V(0, .925, -.30), V(.08, .03, .13)); d = np.minimum(bar, saddle)
    for f in (arms, trousers, lambda p: shoe(p)[0]) if alone else (shirt, arms, trousers, helmet, head, lambda p: pack(p)[0], lambda p: pack(p)[1], lambda p: shoe(p)[0]): d = np.minimum(d, f(P))
    return d
def shade(v, n, alone=False):
    o = np.zeros(len(v))
    for h, w in ((.006, 1.1), (.014, .8), (.035, .55), (.08, .35)): o += w*np.clip(1 - everything(v + n*h, alone)/h, 0, 1.3)
    return np.clip(1 - .55*o, .12, 1)
def lin(c): c = np.clip(c, 0, 1); return np.where(c <= .04045, c/12.92, ((c + .055)/1.055)**2.4)
n = sum(len(o['v']) for o in out); base = 0; P16 = np.zeros((n, 4), '<i2'); N8 = np.zeros((n, 4), 'i1'); C8 = np.zeros((n, 4), 'u1'); S8 = np.zeros((n, 4), 'u1'); B8 = np.zeros((n, 4), 'u1'); W8 = np.zeros((n, 4), 'u1'); idx = []; rng = []; split = {BODY: 0}
for i, o in enumerate(out):
    s = slice(base, base + len(o['v'])); P16[s, :3] = np.round(o['v']*1e4); N8[s, :3] = np.round(o['n']*127); C8[s, :3] = np.round(np.clip(o['c'], 0, 1)*255); C8[s, 3] = np.round(o['fl']*255); S8[s, 0] = np.round(o['r']*255); S8[s, 1] = o['m']*255; S8[s, 2] = np.round(shade(o['v'], o['n'], i >= BODY)*255); S8[s, 3] = o['fab']; B8[s] = o['b']
    w = np.floor(o['w']*255); w[:, 0] += 255 - w.sum(1); W8[s] = w; idx.append(o['t'] + base); base += len(o['v'])
    for k in split: split[k] += len(o['t'])*3 if i < k else 0
idx = np.concatenate(idx).astype('<u2'); assert n < 65536
head_ = json.dumps(dict(joints={k: [round(float(x), 5) for x in v] for k, v in J.items()}, lengths=L, axes={k: v.round(5).tolist() for k, v in J_GRIP.items()}, bones=B, n=n, index=idx.size, eyes=split[BODY], body=split[BODY])).encode(); head_ += b' '*(-(len(head_) + 4) % 4)
raw = np.uint32(len(head_)).tobytes() + head_ + P16.tobytes() + N8.tobytes() + C8.tobytes() + S8.tobytes() + B8.tobytes() + W8.tobytes() + idx.tobytes()
f = pathlib.Path(__file__).with_name('rider.bin.gz'); f.write_bytes(gzip.compress(raw, 9, mtime=0)); print(n, 'verts', 'behind', split[BODY]//3, 'saddle', (idx.size - split[BODY])//3, 'tris', f.stat().st_size//1024, 'kB', {k: np.round(v, 3).tolist() for k, v in J.items()})
