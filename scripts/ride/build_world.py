"""Turn raw open map data into the compact world the game loads.
Usage: python build_world.py casablanca      (run fetch_city.py first)
Metres, x east, z south, y up. See ride/engine/CONTRACT.md for the output format."""
import json, sys, math, gzip, struct, random, pathlib, collections
import numpy as np, mapbox_earcut as earcut
from PIL import Image, ImageDraw
from shapely.geometry import Polygon, LineString, Point, MultiPolygon, box, shape
from shapely.ops import unary_union, polygonize
from shapely.strtree import STRtree
from shapely import make_valid, set_precision
from shapely.prepared import prep

here = pathlib.Path(__file__).parent
cfg = json.loads((here / f"cities/{sys.argv[1]}.json").read_text())
raw = here / "raw" / cfg["id"]
out = here.parent.parent / "ride" / cfg["id"] / "world"; out.mkdir(parents=True, exist_ok=True)
rnd = random.Random(7)
S, W, N, E = cfg["bbox"]; LA0, LO0 = cfg["origin"]
KX = 111320 * math.cos(math.radians(LA0)); KZ = 110574
P = lambda lat, lon: ((lon - LO0) * KX, -(lat - LA0) * KZ)
x0, z1 = P(S, W); x1, z0 = P(N, E)
WORLD = box(x0, z0, x1, z1); T = cfg["tile"]
els = json.loads((raw / "osm.json").read_text())["elements"]
tg = lambda e: e.get("tags", {})

def polys(g):
    if g.is_empty: return []
    if g.geom_type == "Polygon": return [g]
    if hasattr(g, "geoms"): return [p for q in g.geoms for p in polys(q)]
    return []
def clean(g):
    if g.geom_type in ("Polygon", "MultiPolygon") and g.is_valid: return g      # already clean, merging again is slow
    return unary_union(polys(make_valid(g)))
def line(e): return [P(p["lat"], p["lon"]) for p in e.get("geometry", []) if p]
def area(e):
    if e["type"] == "way":
        c = line(e)
        return clean(Polygon(c)) if len(c) >= 4 and c[0] == c[-1] else None
    if e["type"] == "relation":
        o, i = [], []
        for m in e.get("members", []):
            if m["type"] == "way" and m.get("geometry"):
                (i if m.get("role") == "inner" else o).append(LineString([P(p["lat"], p["lon"]) for p in m["geometry"]]))
        if not o: return None
        g = unary_union(list(polygonize(unary_union(o))))
        if i: g = g.difference(unary_union(list(polygonize(unary_union(i)))))
        return clean(g) if not g.is_empty else None

# ---------- sea and land ----------
coast = [LineString(line(e)) for e in els if tg(e).get("natural") == "coastline"]
cells = list(polygonize(unary_union([WORLD.exterior] + [c.intersection(WORLD) for c in coast])))
def is_land(cell):   # OSM keeps land on the left of a coastline; z points south so test with a small step
    p = cell.representative_point(); best = None
    for c in coast:
        d = c.distance(p)
        if best is None or d < best[0]: best = (d, c)
    c = best[1]; s = c.project(p); a, b = c.interpolate(max(0, s - .5)), c.interpolate(min(c.length, s + .5))
    return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) < 0
land = clean(unary_union([c for c in cells if is_land(c)])) if coast else WORLD
piers = [LineString(line(e)).buffer(1.5) if line(e)[0] != line(e)[-1] else Polygon(line(e)) for e in els if tg(e).get("man_made") == "pier" and len(line(e)) > 1]
land = clean(unary_union([land] + piers)).intersection(WORLD)
print("land share", round(land.area / WORLD.area, 3), "cells", len(cells))
old = Polygon([P(*p) for p in cfg["oldTown"]]); deco = Polygon([P(*p) for p in cfg["decoTown"]])
pold, pdeco = prep(old), prep(deco)

# ---------- buildings ----------
def num(v):
    try: return float(str(v).split(";")[0].replace("m", "").replace(",", ".").strip())
    except Exception: return None
tagb = {}
for e in els:
    t = tg(e)
    if "building" in t: tagb[f'{e["type"][0]}{e["id"]}'] = (e, t)
B = []
for k, (e, t) in tagb.items():
    if t["building"] in ("no", "roof", "construction", "ruins") and t["building"] != "construction": continue
    a = area(e)
    if a is None or a.is_empty: continue
    if t.get("layer", "0").startswith("-") or t.get("location") == "underground": continue
    B.append(dict(g=a, h=num(t.get("height")), lv=num(t.get("building:levels")), kind=t["building"], am=t.get("amenity") or t.get("office") or t.get("tourism") or t.get("shop"), osm=k, rel=t.get("religion"), col=t.get("building:colour")))
# a "building" relation points to its outline, which the map lists as a building of its own: keep only the relation
twice = {f'{m["type"][0]}{m["ref"]}' for e in els if tg(e).get("type") == "building" and f'r{e["id"]}' in tagb for m in e["members"] if m.get("role") == "outline"}
was = len(B); B = [b for b in B if b["osm"] not in twice]; print("outlines listed twice", was - len(B))
nosm = len(B)
tree = STRtree([b["g"] for b in B])
for r in json.loads((raw / "ov_buildings.json").read_text()):
    if r["ds"] == "OpenStreetMap": continue
    g = json.loads(r["g"]) if isinstance(r["g"], str) else r["g"]
    a = shape(g); a = clean(Polygon([P(y, x) for x, y in polys(a)[0].exterior.coords]))
    if a.is_empty or a.area < 12: continue
    if any(B[i]["g"].intersection(a).area > .15 * a.area for i in tree.query(a)): continue
    B.append(dict(g=a, h=r["height"], lv=r["num_floors"], kind="yes", am=None, osm=None, rel=None, col=None))
print("buildings osm", nosm, "added", len(B) - nosm)

# ---------- roads ----------
RW = dict(trunk=(9.5, 14), primary=(9.5, 14), secondary=(7.5, 11), tertiary=(6.5, 9), trunk_link=(5, 7), primary_link=(5, 7), secondary_link=(5, 7), tertiary_link=(5, 7), residential=(6, 7.5), unclassified=(6, 7.5), living_street=(4.5, 5), service=(3.6, 4.2), busway=(6.5, 7))
FW = dict(pedestrian=4.5, footway=2.2, path=1.8, steps=2.2, track=3, cycleway=2.4)
CL = ["trunk", "primary", "secondary", "tertiary", "residential", "living_street", "service", "foot"]
btree = STRtree([b["g"] for b in B])
def bdist(x, z, lim=14):
    p = Point(x, z); m = lim
    for i in btree.query(p.buffer(lim)): m = min(m, B[i]["g"].distance(p))
    return m
roads, names, nidx = [], [], {}
plazas = []
for e in els:
    t = tg(e); hw = t.get("highway")
    if e["type"] == "relation" and hw == "pedestrian" or (e["type"] == "way" and hw in ("pedestrian", "footway", "service") and (t.get("area") == "yes")):
        a = area(e)
        if a is not None and not a.is_empty: plazas.append(a)
        continue
    if e["type"] != "way" or not hw or (hw not in RW and hw not in FW): continue
    pts = line(e)
    if len(pts) < 2: continue
    foot = hw in FW
    tun = t.get("tunnel") in ("yes", "building_passage") or t.get("covered") == "yes"
    under = t.get("tunnel") == "yes" or (num(t.get("layer")) or 0) < 0
    if foot and (t.get("footway") in ("sidewalk", "crossing") or t.get("indoor") == "yes"): continue
    one = t.get("oneway") in ("yes", "1", "true") or t.get("junction") == "roundabout"
    if t.get("oneway") == "-1": pts, one = pts[::-1], True
    if foot: w = FW[hw]
    else:
        w = RW[hw][0 if one else 1]; ln = num(t.get("lanes"))
        if ln and hw not in ("service",): w = max(4.0, ln * 3.2 + (.6 if ln > 1 else .8))
        if num(t.get("width")): w = num(t["width"])
    L = LineString(pts)
    if not under:
        ds = sorted(bdist(*L.interpolate(s).coords[0]) for s in np.arange(1, max(2, L.length), 8))
        room = ds[len(ds) // 4]
        w = max(2.4 if foot or pold.contains(L.centroid) else 3.0, min(w, 2 * (room - (.15 if foot else .9))))
    nm = t.get("name:fr") or t.get("name")
    if nm:
        nm = nm.split(" ⵣ")[0].strip()
        if nm not in nidx: nidx[nm] = len(names); names.append([nm, t.get("name:ar", "")])
    c = hw.replace("_link", ""); c = {"unclassified": "residential", "busway": "service"}.get(c, "foot" if foot else c)
    roads.append(dict(id=e["id"], pts=pts, nodes=e.get("nodes"), w=round(w, 1), c=CL.index(c), one=int(one), n=nidx.get(nm, -1) if nm else -1, u=int(under), br=int(t.get("bridge") == "yes" and (num(t.get("layer")) or 0) > 0), link=int("_link" in hw), hw=hw, ln=int(num(t.get("lanes")) or 0)))
surf = [r for r in roads if not r["u"]]
drive = [r for r in surf if r["c"] < 7]
carriage = clean(unary_union([LineString(r["pts"]).buffer(r["w"] / 2, quad_segs=5, cap_style="round") for r in drive]))
carriage = clean(carriage.buffer(1.2, quad_segs=3).buffer(-1.2, quad_segs=3)).intersection(land)      # soften the corners
trams = [e for e in els if tg(e).get("railway") == "tram" and tg(e).get("tunnel") != "yes"]
tramlines = [LineString(line(e)).intersection(WORLD) for e in trams]
trambed = clean(unary_union([l.buffer(1.75, cap_style="flat") for l in tramlines])) if trams else Polygon()
trambed = clean(trambed.buffer(.6).buffer(-.6))
rails = [LineString(line(e)) for e in els if tg(e).get("railway") == "rail" and tg(e).get("tunnel") != "yes"]

# keep the way clear: carve streets out of buildings that stand on them
clear = clean(unary_union([LineString(r["pts"]).buffer(r["w"] / 2 + (.1 if r["c"] == 7 else .5), quad_segs=2) for r in surf if r["hw"] != "steps"]))
clear = clean(unary_union([clear, trambed.buffer(.6)])); cparts = polys(clear)
cgrid = [g for p in cparts for g in [p]]
from shapely import prepare
prepare(clear)
# outlines guessed from satellite pictures (not in OpenStreetMap) that stand on a mapped square are not real buildings
squares = clean(unary_union(plazas)) if plazas else Polygon(); prepare(squares); was = len(B)
B = [b for b in B if b["osm"] or not squares.intersects(b["g"]) or squares.intersection(b["g"]).area < .6 * b["g"].area]
print("false buildings on squares dropped", was - len(B))
kept = []
for b in B:
    g = b["g"]
    if clear.intersects(g):
        d = clean(g.difference(clear.intersection(g.envelope.buffer(1))))
        ps = [p for p in polys(d) if p.area > 14 and p.buffer(-1.1).area > 2]
    else: ps = polys(g)
    for p in ps:
        p = p.simplify(.25)
        if p.is_empty or p.geom_type != "Polygon": continue
        q = dict(b); q["g"] = p; kept.append(q)
B = kept; print("buildings after carving", len(B))

KIND = ["deco", "modern", "medina", "tower", "villa", "industrial", "mosque", "public", "kiosk"]
pr = STRtree([LineString(r["pts"]) for r in drive])
for b in B:
    g = b["g"]; c = g.centroid; a = g.area; k = b["kind"]
    near = [drive[i] for i in pr.query(g.buffer(16))]
    big = any(r["c"] <= 2 for r in near); r = random.Random(int(abs(c.x * 13 + c.y * 7)))
    inold = pold.contains(c); indeco = pdeco.contains(c)
    h = b["h"] or (b["lv"] * 3.2 + 1.2 if b["lv"] else None)
    if a < 25: st = "kiosk"
    elif k == "mosque" or (b["am"] == "place_of_worship" and b["rel"] == "muslim"): st = "mosque"
    elif k in ("industrial", "warehouse", "hangar", "service", "garage", "train_station"): st = "industrial"
    elif inold: st = "medina"
    elif k in ("school", "public", "hospital", "government", "university", "church", "civic"): st = "public"
    elif k in ("house", "villa", "detached") or (a < 330 and not big and not indeco and g.buffer(3).area > 0 and not h and r.random() < .3): st = "villa"
    else: st = "deco" if indeco and r.random() < .82 else ("modern" if r.random() < .7 else "deco")
    if not h:
        lv = {"kiosk": 1, "mosque": 3, "industrial": 2, "medina": r.choice([2, 2, 3, 3, 4]), "public": r.choice([2, 3, 4]), "villa": r.choice([2, 2, 3])}.get(st)
        if lv is None:
            lv = r.choice([5, 6, 6, 7, 8]) if big else r.choice([3, 4, 4, 5, 5, 6])
            if a < 70: lv = min(lv, 3)
            if a > 2500: lv = min(lv, 5)
        h = lv * 3.2 + 1.2
    if h > 42 and st in ("deco", "modern", "public"): st = "tower"
    b["h"] = round(h, 1); b["st"] = KIND.index(st)
print(collections.Counter(KIND[b["st"]] for b in B))
LM = {l["id"]: l for l in cfg["landmarks"]}

# ---------- ground ----------
def tagged(*rules):
    r = []
    for e in els:
        t = tg(e)
        if e["type"] != "node" and any(t.get(k) in v for k, v in rules):
            a = area(e)
            if a is not None and not a.is_empty: r.append(a)
    return clean(unary_union(r)).intersection(land) if r else Polygon()
green = tagged(("landuse", {"grass", "village_green", "meadow", "cemetery", "flowerbed"}), ("leisure", {"garden", "park"}), ("natural", {"grassland", "scrub"}))
beach = tagged(("natural", {"beach", "sand", "bare_rock", "shingle"}))
dirt = tagged(("landuse", {"construction", "brownfield", "greenfield"}))
pitch = tagged(("leisure", {"pitch", "track"}))
water = tagged(("natural", {"water"}), ("amenity", {"fountain"}), ("leisure", {"swimming_pool"}))
plaza = clean(unary_union(plazas + [a for a in [tagged(("place", {"square"}))] if not a.is_empty])).intersection(land)
parking = tagged(("amenity", {"parking"}))
foot = clean(unary_union([LineString(r["pts"]).buffer(r["w"] / 2, quad_segs=3) for r in surf if r["c"] == 7])).intersection(land)
def walk(r):
    return {0: 4, 1: 4, 2: 3.5, 3: 3, 4: 2.2, 5: 1.5, 6: 1}[r["c"]]
side = clean(unary_union([LineString(r["pts"]).buffer(r["w"] / 2 + walk(r), quad_segs=4) for r in drive] + [trambed.buffer(1.5)])).intersection(land)
taken = Polygon(); G = {}
# order = who wins where two meet
SURF = ["road", "tram", "sidewalk", "path", "plaza", "parking", "water", "pitch", "beach", "dirt", "green", "block"]
for nm, g in [("tram", trambed), ("road", carriage), ("path", foot.intersection(green)), ("water", water), ("plaza", unary_union([plaza, foot.difference(green)])), ("sidewalk", side.difference(green.buffer(-1))), ("parking", parking), ("pitch", pitch), ("beach", beach), ("dirt", dirt), ("green", green), ("block", land)]:
    g = set_precision(clean(g), .01); g = clean(g.intersection(land).difference(taken)); taken = clean(unary_union([taken, g])); G[nm] = g
    print(" ", nm, round(g.area), end="")
print()

def tri(p):
    p = p.simplify(.04)
    if p.is_empty or p.geom_type != "Polygon": return None
    rings = [np.array(p.exterior.coords[:-1])] + [np.array(i.coords[:-1]) for i in p.interiors if len(i.coords) > 3]
    v = np.concatenate(rings); ends = np.cumsum([len(r) for r in rings]).astype(np.uint32)
    return v, earcut.triangulate_float64(v, ends)
tiles = {}
nx, nz = math.ceil((x1 - x0) / T), math.ceil((z1 - z0) / T)
for nm in SURF:
    parts = polys(G[nm]); st = STRtree(parts) if parts else None
    if not parts: continue
    for i in range(nx):
        for j in range(nz):
            bx = box(x0 + i * T, z0 + j * T, x0 + (i + 1) * T, z0 + (j + 1) * T)
            vs, ix, n = [], [], 0
            for q in st.query(bx):
                for p in polys(parts[q].intersection(bx)):
                    if p.area < .05: continue
                    r = tri(p)
                    if r is None: continue
                    vs.append(r[0]); ix.append(r[1] + n); n += len(r[0])
            if n: tiles.setdefault((i, j), {})[nm] = (np.concatenate(vs), np.concatenate(ix))
# kerbs: edge of the road and tram bed against anything raised
low = clean(unary_union([G["road"], G["tram"]])); kerbs = {}
for p in polys(low):
    for ring in [p.exterior, *p.interiors]:
        # short pieces only: offsets are stored as 16-bit half-centimetres, which reach 163 m from a tile's middle
        c = list(ring.simplify(.05).segmentize(40).coords)
        if ring.is_ccw == (ring is not p.exterior): c = c[::-1]   # low ground always on the same side
        run = None
        for a, b2 in zip(c, c[1:]):
            m = ((a[0] + b2[0]) / 2, (a[1] + b2[1]) / 2); k = (int((m[0] - x0) // T), int((m[1] - z0) // T))
            if run and run[0] == k: run[1].append(b2)
            else:
                run = (k, [a, b2]); kerbs.setdefault(k, []).append(run[1])
# ground.bin: per tile, per surface: u32 nVerts, u32 nIndex, i16 cm offsets from the tile's middle, then u16/u32 indices
blob = bytearray(); index = []
def pack(v):
    q = np.round(v * 200)
    if np.abs(q).max() > 32767: raise SystemExit(f"a point lies {np.abs(v).max():.0f} m from its tile's middle, too far to store")
    return q.astype("<i2")
def put(a):
    while len(blob) % 4: blob.append(0)
    o = len(blob); blob.extend(a.tobytes()); return o
for (i, j), layers in sorted(tiles.items()):
    cx, cz = x0 + (i + .5) * T, z0 + (j + .5) * T; ent = dict(i=i, j=j, s=[])
    for nm, (v, ix) in layers.items():
        q = pack(v - [cx, cz])
        ent["s"].append([SURF.index(nm), put(q), len(q), put(ix.astype("<u4" if len(q) > 65535 else "<u2")), len(ix)])
    ks = kerbs.get((i, j), []); fl = [c for r in ks for c in r]
    if fl: ent["k"] = [put(pack(np.array(fl) - [cx, cz])), [len(r) for r in ks]]
    index.append(ent)
(out / "ground.bin.gz").write_bytes(gzip.compress(bytes(blob), 9, mtime=0))

# surface.png: one byte per square metre, value = 1 + index in SURF, 0 = sea; buildings are 64
w, h = math.ceil(x1 - x0), math.ceil(z1 - z0); im = Image.new("L", (w, h), 0); d = ImageDraw.Draw(im)
for nm in reversed(SURF):
    for p in polys(G[nm]):
        # draw holes back with what lay under them
        m = Image.new("1", (w, h), 0) if p.interiors else None
        if m is None: d.polygon([(a - x0, b - z0) for a, b in p.exterior.coords], fill=SURF.index(nm) + 1); continue
        bx = [int(v) for v in (p.bounds[0] - x0, p.bounds[1] - z0, p.bounds[2] - x0 + 2, p.bounds[3] - z0 + 2)]
        m = Image.new("1", (bx[2] - bx[0], bx[3] - bx[1]), 0); dm = ImageDraw.Draw(m)
        dm.polygon([(a - x0 - bx[0], b - z0 - bx[1]) for a, b in p.exterior.coords], fill=1)
        for r in p.interiors: dm.polygon([(a - x0 - bx[0], b - z0 - bx[1]) for a, b in r.coords], fill=0)
        im.paste(SURF.index(nm) + 1, (bx[0], bx[1]), m)
# gaps of a few pixels between two shapes would read as sea, an invisible quay: give them the surface next to them
def fill_specks(a, most=50):
    runs, root = [], []
    def find(i):
        while root[i] != i: root[i] = root[root[i]]; i = root[i]
        return i
    above = []
    for y in range(a.shape[0]):
        e = np.flatnonzero(np.diff(np.concatenate(([0], a[y] == 0, [0])).astype("i1"))); row = []
        for u, v in zip(e[::2].tolist(), e[1::2].tolist()):
            k = len(runs); runs.append((y, u, v)); root.append(k); row.append(k)
            for q in above:
                if runs[q][1] < v and u < runs[q][2]: root[find(q)] = find(k)
        above = row
    size = collections.Counter()
    for k, (y, u, v) in enumerate(runs): size[find(k)] += v - u
    todo = [(y, x) for k, (y, u, v) in enumerate(runs) if size[find(k)] < most for x in range(u, v)]; n = len(todo)
    while todo:
        put_, left = [], []
        for y, x in todo:
            near = collections.Counter(a[max(0, y - 1):y + 2, max(0, x - 1):x + 2].ravel().tolist()); near.pop(0, None)
            open_ = {k: c for k, c in near.items() if k != 64} or near
            put_.append((y, x, max(open_, key=open_.get))) if near else left.append((y, x))
        for y, x, k in put_: a[y, x] = k
        if not put_: break
        todo = left
    return n
raster = np.array(im); print("specks of sea on land filled, pixels:", fill_specks(raster)); im = Image.fromarray(raster)
im.save(out / "surface.png", optimize=True)

# ---------- street graph ----------
key = lambda p: (round(p[0], 1), round(p[1], 1)); use = collections.Counter()
for r in surf:
    for n, p in enumerate(r["pts"]): use[key(p)] += 2 if n in (0, len(r["pts"]) - 1) else 1
gn, gi, ge = [], {}, []
def node(p):
    k = key(p)
    if k not in gi: gi[k] = len(gn); gn.append([round(p[0], 1), round(p[1], 1), 0])
    return gi[k]
inw = prep(WORLD)
for r in surf:
    cur = [r["pts"][0]]
    for p in r["pts"][1:]:
        cur.append(p)
        if use[key(p)] > 1:
            if len(cur) > 1 and inw.contains(Point(cur[0])) and inw.contains(Point(cur[-1])):
                ge.append([node(cur[0]), node(cur[-1]), r["c"], r["w"], r["one"], r["n"], r["ln"], r["link"], [round(v, 1) for q in cur for v in q]])
            cur = [p]
sig, cross = [], []
ntree = STRtree([Point(n[0], n[1]) for n in gn])
dl = [LineString(r["pts"]) for r in drive]; dt = STRtree(dl)
def onroad(x, z, mx=3):
    p = Point(x, z); best = None
    for i in dt.query(p.buffer(mx)):
        q = dl[i].distance(p)
        if q <= mx and (best is None or q < best[0]): best = (q, i)
    if not best: return None
    l = dl[best[1]]; s = l.project(p); a, b = l.interpolate(max(0, s - 1)), l.interpolate(min(l.length, s + 1))
    return drive[best[1]], math.atan2(b.x - a.x, b.y - a.y)     # heading: 0 = +z (south), pi/2 = +x (east)
for e in els:
    t = tg(e)
    if e["type"] != "node": continue
    hw = t.get("highway")
    if hw in ("traffic_signals", "crossing"):
        x, z = P(e["lat"], e["lon"]); r = onroad(x, z)
        if not r: continue
        if hw == "traffic_signals":
            sig.append([round(x, 1), round(z, 1), round(r[1], 2), r[0]["w"], r[0]["one"]])
            i = ntree.nearest(Point(x, z))
            if Point(x, z).distance(Point(gn[i][0], gn[i][1])) < 14: gn[i][2] = 1
        if hw == "crossing" or t.get("crossing"): cross.append([round(x, 1), round(z, 1), round(r[1], 2), r[0]["w"], r[0]["c"]])

# ---------- things along the kerb ----------
class AnyOf:            # "is it in any of these", without merging them first (merging is slow)
    def __init__(s, *g): s.g = [prep(q) for q in g]
    def contains(s, p): return any(q.contains(p) for q in s.g)
pave = AnyOf(G["sidewalk"], G["plaza"])
free = lambda x, z, r: bdist(x, z, r + .1) >= r
occ = {}
def claim(x, z, r):
    c = (int(x // 4), int(z // 4))
    for i in range(-2, 3):
        for j in range(-2, 3):
            for (a, b, q) in occ.get((c[0] + i, c[1] + j), []):
                if math.hypot(a - x, b - z) < r + q: return False
    occ.setdefault(c, []).append((x, z, r)); return True
for c in cross: occ.setdefault((int(c[0] // 4), int(c[1] // 4)), []).append((c[0], c[1], c[3] / 2 + 1.2))
trees, lamps, spots, parked = [], [], [], []
hd = lambda a: round(a, 2)
for e in els:
    if tg(e).get("natural") == "tree" and e["type"] == "node":
        x, z = P(e["lat"], e["lon"])
        if inw.contains(Point(x, z)) and not G["road"].contains(Point(x, z)) and not G["tram"].contains(Point(x, z)): claim(x, z, 1.2); trees.append([round(x, 1), round(z, 1), 0])
    if tg(e).get("natural") == "tree_row":
        l = LineString(line(e))
        for s in np.arange(2, l.length, 8):
            p = l.interpolate(s)
            if inw.contains(p) and not G["road"].intersects(p) and claim(p.x, p.y, 1.5): trees.append([round(p.x, 1), round(p.y, 1), 1])
for r in sorted(drive, key=lambda r: r["c"]):
    if r["c"] > 5: continue
    l = LineString(r["pts"])
    if l.length < 14: continue
    big = r["c"] <= 2; off = r["w"] / 2 + .75; rr = random.Random(r["id"]); leafy = rr.random() < (.85 if big else .4)
    for sd in (-1, 1):
        for n, s in enumerate(np.arange(7, l.length - 6, 3.5)):
            p, q = l.interpolate(s), l.interpolate(s + .5); ux, uz = (q.x - p.x) * 2, (q.y - p.y) * 2
            nx_, nz_ = -uz * sd, ux * sd; x, z = p.x + nx_ * off, p.y + nz_ * off; pt = Point(x, z); face = math.atan2(-nx_, -nz_)
            if not inw.contains(pt): continue
            if r["c"] in (3, 4) and r["w"] >= 6 and not pold.contains(pt) and rr.random() < .5 and n % 2 == 0:
                cx, cz = p.x + nx_ * (r["w"] / 2 - 1.05), p.y + nz_ * (r["w"] / 2 - 1.05)
                if all(math.hypot(cx - m[0], cz - m[1]) > 13 for m in ()) and pave.contains(Point(p.x + nx_ * (r["w"] / 2 + .4), p.y + nz_ * (r["w"] / 2 + .4))) and ntree and Point(cx, cz).distance(Point(*gn[ntree.nearest(Point(cx, cz))][:2])) > 11 and claim(cx, cz, 2.6):
                    parked.append([round(cx, 1), round(cz, 1), hd(math.atan2(ux, uz) + (0 if r["one"] or sd < 0 else math.pi))])
            if not pave.contains(pt): continue
            step = 8 if big else 11
            if n % step == (0 if sd < 0 else step // 2):
                if free(x, z, .5) and claim(x, z, .5): lamps.append([round(x, 1), round(z, 1), hd(face), 1 if big else 0])
            elif leafy and n % 2 == 0 and free(x, z, 2.2 if big else 1.7) and claim(x, z, 1.6): trees.append([round(x, 1), round(z, 1), 2 if big else 3])
            elif n % 3 == 1 and free(x, z, 1.1) and claim(x, z, .8): spots.append([round(x, 1), round(z, 1), hd(face), r["c"]])
# parks get trees where nobody mapped any
for p in polys(G["green"]):
    if p.area < 150: continue
    for _ in range(int(p.area / 110)):
        x, z = rnd.uniform(p.bounds[0], p.bounds[2]), rnd.uniform(p.bounds[1], p.bounds[3])
        if p.buffer(-1.2).contains(Point(x, z)) and free(x, z, 2.5) and claim(x, z, 2.4): trees.append([round(x, 1), round(z, 1), 4])
# shops: snap each to the nearest wall that looks onto a street
TR = [("cafe", ("cafe", "coffee", "tea")), ("restaurant", ("restaurant", "food", "pizza", "eat", "snack", "burger")), ("bakery", ("bakery", "pastr", "patis", "dessert")), ("pharmacy", ("pharm", "drug", "chemist")), ("grocery", ("grocery", "market", "convenience", "supermarket", "butcher", "greengrocer")), ("bank", ("bank", "atm", "money", "financ")), ("clothes", ("cloth", "shoe", "fashion", "boutique", "tailor", "jewel")), ("hair", ("hair", "beauty", "barber", "spa", "cosmetic")), ("hotel", ("hotel", "hostel", "accommodation")), ("electronics", ("electronic", "phone", "computer", "mobile")), ("books", ("book", "library", "station")), ("home", ("furnit", "home", "hardware", "carpet", "decor")), ("clinic", ("clinic", "dent", "doctor", "medical", "optic")), ("office", ("service", "agency", "office", "real_estate", "lawyer", "travel"))]
SH = [t[0] for t in TR] + ["shop"]
raws = [(P(r["y"], r["x"]), r["cat"] or "") for r in json.loads((raw / "ov_places.json").read_text()) if (r["confidence"] or 0) > .4]
raws += [(P(e["lat"], e["lon"]), tg(e).get("shop") or tg(e).get("amenity") or tg(e).get("tourism") or "") for e in els if e["type"] == "node" and (tg(e).get("shop") or tg(e).get("amenity") in ("cafe", "restaurant", "pharmacy", "bank", "fast_food") or tg(e).get("tourism") == "hotel")]
bt = STRtree([b["g"] for b in B]); shops = []; socc = {}; rv = AnyOf(G["road"], G["sidewalk"], G["plaza"], G["tram"])
for (x, z), cat in raws:
    k = next((i for i, (_, ws) in enumerate(TR) if any(w_ in cat for w_ in ws)), len(TR)); p = Point(x, z)
    if not inw.contains(p): continue
    best = None
    for i in bt.query(p.buffer(18)):
        if B[i]["g"].distance(p) > 16: continue
        c = list(B[i]["g"].exterior.coords); ccw = B[i]["g"].exterior.is_ccw
        for a, b in zip(c, c[1:]):
            L_ = math.hypot(b[0] - a[0], b[1] - a[1])
            if L_ < 3.6: continue
            sl = max(1, int(L_ // 4.4))
            for q in range(sl):
                f = (q + .5) / sl; mx, mz = a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f
                ox, oz = (b[1] - a[1]) / L_, -(b[0] - a[0]) / L_
                if not ccw: ox, oz = -ox, -oz
                dd = math.hypot(mx - x, mz - z)
                if dd < 18 and (best is None or dd < best[0]) and (round(mx), round(mz)) not in socc and rv.contains(Point(mx + ox * 1.2, mz + oz * 1.2)): best = (dd, mx, mz, math.atan2(ox, oz), min(4.4, L_ / sl), i)
    if best: socc[(round(best[1]), round(best[2]))] = 1; shops.append([round(best[1], 1), round(best[2], 1), hd(best[3]), round(best[4], 1), k, best[5]])
print("trees", len(trees), "lamps", len(lamps), "spots", len(spots), "parked", len(parked), "shops", len(shops), "signals", len(sig), "crossings", len(cross), "graph", len(gn), len(ge))

# ---------- write ----------
bl = []
for b in B:
    c = [v for p in list(b["g"].exterior.coords)[:-1] for v in p]
    if b["g"].exterior.is_ccw: c = [v for p in list(b["g"].exterior.coords)[:0:-1] for v in p]
    ho = [[round(v * 10) for p in i.coords[:-1] for v in p] for i in b["g"].interiors if Polygon(i).area > 6]
    e = [b["st"], round(b["h"] * 10), [round(v * 10) for v in c]]
    if ho: e.append(ho)
    bl.append(e)
dump = lambda n, o: (out / n).write_text(json.dumps(o, separators=(",", ":"), ensure_ascii=False, default=lambda v: v.item()))
dump("buildings.json", dict(kinds=KIND, unit="dm; [kind, height, ring(clockwise seen from above), holes?]", b=bl))
fl = lambda l: [round(v, 1) for p in l.coords for v in p]
dump("streets.json", dict(classes=CL, names=names, nodes=gn, edges=ge, under=[dict(w=r["w"], n=r["n"], one=r["one"], p=[round(v, 1) for q in r["pts"] for v in q]) for r in roads if r["u"] and r["c"] < 7],
    tram=[fl(g) for l in tramlines for g in ([l] if l.geom_type == "LineString" else getattr(l, "geoms", [])) if g.geom_type == "LineString" and len(g.coords) > 1],
    rail=[fl(l) for l in rails if len(l.coords) > 1],
    stops=[[*(round(v, 1) for v in P(e["lat"], e["lon"])), tg(e).get("name:fr") or tg(e).get("name", "")] for e in els if tg(e).get("railway") == "tram_stop"],
    busstops=[[*(round(v, 1) for v in P(e["lat"], e["lon"]))] for e in els if tg(e).get("highway") == "bus_stop"]))
dump("props.json", dict(trees=trees, treeSource=["mapped", "row", "boulevard", "street", "park"], lamps=lamps, spots=spots, parked=parked, shops=shops, trades=SH, signals=sig, crossings=cross,
    walls=[[tg(e)["barrier"], num(tg(e).get("height")) or 0, [round(v, 1) for p in line(e) for v in p]] for e in els if e["type"] == "way" and tg(e).get("barrier") in ("wall", "fence", "hedge", "retaining_wall", "city_wall")]))
def lmk(l):
    x, z = P(l["lat"], l["lon"]); return dict(id=l["id"], x=round(x, 1), z=round(z, 1), r=l["r"], en=l["en"], fr=l["fr"], ar=l["ar"])
sx, sz = P(cfg["spawn"]["lat"], cfg["spawn"]["lon"]); r = min(((LineString(e[8:] and list(zip(e[8][::2], e[8][1::2]))).distance(Point(sx, sz)), e) for e in ge if e[2] < 5), key=lambda q: q[0])[1]
l = LineString(list(zip(r[8][::2], r[8][1::2]))); s = l.project(Point(sx, sz)); a, b = l.interpolate(s), l.interpolate(min(l.length, s + 1))
spawn = [round(a.x, 1), round(a.y, 1), hd(math.atan2(b.x - a.x, b.y - a.y))]
if cfg["spawn"].get("look"):      # start exactly here, facing a landmark
    q = lmk(LM[cfg["spawn"]["look"]]); spawn = [round(sx, 1), round(sz, 1), hd(math.atan2(q["x"] - sx, q["z"] - sz))]
dump("meta.json", dict(id=cfg["id"], name=cfg["name"], bounds=[round(v, 2) for v in (x0, z0, x1, z1)], origin=cfg["origin"], tile=T, surfaces=SURF, oldTown=[round(v, 1) for p in cfg["oldTown"] for v in P(*p)], landmarks=[lmk(l) for l in cfg["landmarks"]], spawn=spawn, tiles=index,
    coast=[fl(g) for c in coast for g in ([c.intersection(WORLD)] if c.intersection(WORLD).geom_type == "LineString" else c.intersection(WORLD).geoms) if g.geom_type == "LineString" and len(g.coords) > 1]))
for f in sorted(out.iterdir()): print(f.name, round(f.stat().st_size / 1e3), "kB,", round(len(gzip.compress(f.read_bytes())) / 1e3), "kB sent")

# the browser downloads the packed copy, never these files: make it in the same go, so it cannot be older than the map
from pack_world import pack
pack(out, out.parent / "packed"); print("also run: python scripts/ride/ui_plan.py", cfg["id"])
