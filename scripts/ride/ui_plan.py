"""Makes ride/engine/assets/ui/<city>-plan.json: the small drawing of the city that the title screen shows while the real one loads.
Whole metres, about 30 KB zipped. Run again after build_world.py:  python scripts/ride/ui_plan.py casablanca"""
import json, math, pathlib, sys
import numpy as np
from PIL import Image
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union
city = sys.argv[1] if len(sys.argv) > 1 else "casablanca"; root = pathlib.Path(__file__).parents[2] / "ride"; world = root / city / "world"
meta, streets, blds = (json.loads((world / f"{n}.json").read_text()) for n in ("meta", "streets", "buildings"))
x0, z0 = meta["bounds"][:2]; ras = np.asarray(Image.open(world / "surface.png")); ras = ras[..., 0] if ras.ndim == 3 else ras
def area(mask, cell, least, smooth):          # outlines of a true/false picture, in metres
    m = mask[: mask.shape[0] // cell * cell, : mask.shape[1] // cell * cell].reshape(mask.shape[0] // cell, cell, -1, cell).mean((1, 3)) > .5; runs = []
    for j, row in enumerate(m):
        d = np.flatnonzero(np.diff(np.r_[0, row.astype(int), 0])); runs += [box(x0 + a * cell, z0 + j * cell, x0 + b * cell, z0 + (j + 1) * cell) for a, b in d.reshape(-1, 2)]
    g = unary_union(runs).buffer(cell * .6).buffer(-cell * .6).simplify(smooth); g = getattr(g, "geoms", [g])
    return [[[round(v) for p in r.coords[:-1] for v in p] for r in [q.exterior, *[h for h in q.interiors if Polygon(h).area > least]]] for q in g if q.area > least]
names = meta["surfaces"]; land = area(ras > 0, 8, 4000, 5); park = area(ras == names.index("green") + 1, 8, 9000, 6)
lines = []
for kind, classes in enumerate(((0, 1), (2, 3), (4, 5))):
    # join pieces that meet end to end, so a pen can run along them
    todo = [[tuple(p) for p in zip(e[8][::2], e[8][1::2])] for e in streets["edges"] if e[2] in classes]; ends = {}
    for i, l in enumerate(todo):
        for p in (l[0], l[-1]): ends.setdefault(p, []).append(i)
    used = set()
    for i, l in enumerate(todo):
        if i in used: continue
        used.add(i); l = list(l)
        for _ in range(2):
            while True:
                a = l[-2:]; h = math.atan2(a[1][1] - a[0][1], a[1][0] - a[0][0]); best = None
                for j in ends[l[-1]]:
                    if j in used: continue
                    m = todo[j] if todo[j][0] == l[-1] else todo[j][::-1]; t = abs((math.atan2(m[1][1] - m[0][1], m[1][0] - m[0][0]) - h + math.pi) % (2 * math.pi) - math.pi)
                    if t < .6 and (best is None or t < best[0]): best = (t, j, m)
                if not best: break
                used.add(best[1]); l += best[2][1:]
            l = l[::-1]
        s = LineString(l).simplify(4 if kind < 2 else 6)
        if s.length > (60, 60, 90)[kind]: lines.append([kind, [round(v) for p in s.coords for v in p]])
tram = [[round(v) for p in LineString(list(zip(t[::2], t[1::2]))).simplify(4).coords for v in p] for t in streets["tram"] if len(t) > 5]
tall = []
for b in blds["b"]:
    r = [v / 10 for v in b[2]]; p = Polygon(list(zip(r[::2], r[1::2])))
    if not p.is_valid or p.area < 60: continue
    h = b[1] / 10; q = p.simplify(3); q = q if len(q.exterior.coords) <= 9 else p.minimum_rotated_rectangle
    tall.append((p.area ** .5 * h, [round(h)] + [round(v) for c in q.exterior.coords[:-1] for v in c]))
tall = [t for _, t in sorted(tall, reverse=True)[:900]]
out = root / "engine/assets/ui" / f"{city}-plan.json"
out.write_text(json.dumps(dict(land=land, park=park, lines=lines, tram=tram, tall=tall, marks=[[round(l["x"]), round(l["z"])] for l in meta["landmarks"]]), separators=(",", ":")))
import gzip; print(out, out.stat().st_size, "zipped", len(gzip.compress(out.read_bytes())), {k: len(v) for k, v in dict(land=land, park=park, lines=lines, tall=tall).items()})
