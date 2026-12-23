"""Packs ride/<city>/world/* (readable, large) into ride/<city>/packed/* (what the browser downloads). Nothing is lost: same numbers, same order.
  python scripts/ride/pack_world.py casablanca        build_world.py does this itself after a rebuild
core.bin.gz: buildings, streets, props, meta. ground-near / ground-far.bin.gz: the ground around the start and the rest. surface.webp: the raster, lossless.
A file is: length of the header, header (JSON, with "cols": [[count, bytes per number, 1 = differences], ...]), then the columns. Numbers next to each
other in a column are alike, so gzip does far better than on JSON. Read by unpack() in ride/engine/world.js."""
import gzip, json, pathlib, sys
import numpy as np
from PIL import Image
NEAR = 800      # metres around the start that must be there before the ride begins

class Pack:
    def __init__(s, **head): s.head = dict(head, cols=[]); s.data = []
    def put(s, values, delta=False):
        a = np.asarray(values, np.int64).ravel(); a = np.diff(a, prepend=0) if delta else a; z = (a << 1) ^ (a >> 63); top = int(z.max(initial=0)); w = 1 if top < 256 else 2 if top < 65536 else 4
        assert top < 2 ** 32; s.head["cols"].append([len(a), w, int(delta)]); s.data.append(z.astype(f"<u{w}").view("u1").reshape(-1, w).T.tobytes())      # first all low bytes, then all high ones
    def lines(s, rows):      # many lines [x,z,x,z...] in steps: lengths, first points, then steps along each line
        P = [np.asarray(r, np.int64).reshape(-1, 2) for r in rows]; s.put([len(p) for p in P])
        for k in (0, 1): s.put([p[0, k] for p in P], True); s.put(np.concatenate([np.diff(p[:, k]) for p in P]))
    def write(s, f):
        h = json.dumps(s.head, separators=(",", ":"), ensure_ascii=False).encode(); f.write_bytes(gzip.compress(len(h).to_bytes(4, "little") + h + b"".join(s.data), 9, mtime=0))

def whole(values, unit):      # the numbers as whole steps, checked: dividing by unit must give back exactly what the file says
    a = np.asarray(values, float); r = np.rint(a * unit); assert np.array_equal(r / unit, a), "not a multiple of 1/%d" % unit; return r.astype(np.int64)

def pack(world, out):
    out.mkdir(exist_ok=True); read = lambda n: json.loads((world / n).read_text()); meta, build, streets, props = map(read, ("meta.json", "buildings.json", "streets.json", "props.json"))
    tiles = meta.pop("tiles"); rings = [[b[2]] + (b[3] if len(b) > 3 else []) for b in build["b"]]; edges = streets.pop("edges"); nodes = streets.pop("nodes")
    lists = ["trees", "lamps", "spots", "parked", "shops", "signals", "crossings"]; units = {k: [10, 10] + [100] * (len(props[k][0]) - 2) for k in lists}
    c = Pack(meta=meta, kinds=build["kinds"], streets=streets, props={k: v for k, v in props.items() if k not in lists}, units=units)
    c.put([b[0] for b in build["b"]]); c.put([b[1] for b in build["b"]]); c.put([len(r) for r in rings]); c.lines([r for q in rings for r in q])
    n = np.array([whole(q[:2], 10) for q in nodes]); c.put(n[:, 0], True); c.put(n[:, 1], True); c.put([q[2] for q in nodes])
    for k in range(8): c.put(whole([e[k] for e in edges], 10 if k == 3 else 1), k < 2)
    c.lines([whole(e[8], 10) for e in edges])
    for l in lists:
        for k, u in enumerate(units[l]): c.put(whole([p[k] for p in props[l]], u), k < 2)
    x0, z0 = meta["bounds"][:2]; sx, sz = meta["spawn"][:2]; T = meta["tile"]; far = [int(np.hypot(x0 + (t["i"] + .5) * T - sx, z0 + (t["j"] + .5) * T - sz) > NEAR) for t in tiles]
    c.put([t["i"] for t in tiles], True); c.put([t["j"] for t in tiles], True); c.put(far); c.put([len(t["s"]) for t in tiles]); parts = [s for t in tiles for s in t["s"]]
    for k in (0, 2, 4): c.put([s[k] for s in parts])
    c.put([len(t["k"][1]) if "k" in t else 0 for t in tiles]); c.put([v for t in tiles if "k" in t for v in t["k"][1]]); c.write(out / "core.bin.gz")
    blob = gzip.decompress((world / "ground.bin.gz").read_bytes())
    for name, which in (("ground-near", 0), ("ground-far", 1)):
        xy, ix = [], []
        for t, f in zip(tiles, far):
            if f != which: continue
            for _, vo, vn, io, n in t["s"]: xy.append(np.frombuffer(blob, "<i2", vn * 2, vo).reshape(-1, 2)); ix.append(np.frombuffer(blob, "<u4" if vn > 65535 else "<u2", n, io))
            if "k" in t: xy.append(np.frombuffer(blob, "<i2", sum(t["k"][1]) * 2, t["k"][0]).reshape(-1, 2))
        q = np.concatenate(xy); g = Pack(); g.put(q[:, 0], True); g.put(q[:, 1], True); g.put(np.concatenate(ix), True); g.write(out / f"{name}.bin.gz")
    im = Image.open(world / "surface.png").convert("L"); Image.merge("RGB", [im] * 3).save(out / "surface.webp", lossless=True, quality=100, method=6)
    assert np.array_equal(np.array(Image.open(out / "surface.webp"))[..., 0], np.array(im))
    for f in sorted(out.iterdir()): print("packed", f.name, round(f.stat().st_size / 1e3), "kB")

if __name__ == "__main__":
    city = pathlib.Path(__file__).resolve().parents[2] / "ride" / sys.argv[1]; pack(city / "world", city / "packed")
