"""How long does a frame take? Measures the real GPU and script time.
  python perf.py views [--dpr 1 2] [--parts]     GPU ms, script ms, draw calls, triangles in fixed views. --parts: what each piece of the scene costs
  python perf.py ride  [--dpr 1] [--seconds 120] the same long route every time, stepped at 60 per second: frame times, longest frames and who made them, garbage
Options: --query "q=high"  --root DIR (serve ride/ from another copy, e.g. one from before a change)  --json FILE"""
import argparse, contextlib, json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from browser import slot
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).parent
VIEWS = {"spawn": None, "marche": "marche", "unitednations": "unitednations", "mohammedv": "mohammedv", "hassan2": "hassan2", "medina": "medina"}

@contextlib.contextmanager
def page(query, dpr, root=None, size=(1280, 720)):
    with slot(), sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--enable-precise-memory-info", "--js-flags=--expose-gc", "--enable-webgl-developer-extensions", "--disable-frame-rate-limit", "--disable-gpu-vsync"])
        try:
            g = b.new_context(bypass_csp=True, viewport=dict(width=size[0], height=size[1]), device_scale_factor=dpr).new_page(); g.set_default_timeout(90000); log = []
            g.on("pageerror", lambda e: log.append(str(e))); g.on("console", lambda m: log.append(m.text) if m.type == "error" else None)
            if root:
                def serve(route):
                    f = pathlib.Path(root) / route.request.url.split("?")[0].split("localhost:8765/")[1]; f = f / "index.html" if f.is_dir() else f
                    route.fulfill(path=str(f)) if f.exists() else route.fulfill(status=404)
                g.route("**/ride/**", serve)
            g.goto(f"http://localhost:8765/ride/casablanca/?play=1&{query}"); g.wait_for_function("window.RIDE&&RIDE.status.done", timeout=40000); g.wait_for_function("(()=>{const n=RIDE.scene.children.length,w=window._w??={n:0,t:0};if(n!==w.n){w.n=n;w.t=performance.now()}return performance.now()-w.t>1800&&(!RIDE.modules.trees||RIDE.modules.trees.sets)})()", timeout=40000); g.evaluate((HERE / "perf.js").read_text()); yield g
            if log: print("errors:", list(dict.fromkeys(log))[:6])
        finally: b.close()

def table(rows):
    keys = list(dict.fromkeys(k for r in rows for k in r)); w = {k: max(len(str(k)), *(len(str(r.get(k, ""))) for r in rows)) for k in keys}
    print("  ".join(str(k).ljust(w[k]) for k in keys)); [print("  ".join(str(r.get(k, "")).ljust(w[k]) for k in keys)) for r in rows]

if __name__ == "__main__":
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); a.add_argument("mode", choices=["views", "ride", "live"]); a.add_argument("--dpr", type=float, nargs="+", default=[1]); a.add_argument("--query", default="q=high"); a.add_argument("--root"); a.add_argument("--parts", action="store_true"); a.add_argument("--seconds", type=float, default=120); a.add_argument("--json"); a.add_argument("--start", help="ride: landmark to start from, e.g. unitednations"); a.add_argument("--views", nargs="+", default=list(VIEWS)); o = a.parse_args(); out = {}
    for d in o.dpr:
        with page(o.query, d, o.root) as g:
            if o.mode == "views":
                rows = []
                for v in o.views:
                    r = g.evaluate("([v,p])=>PERF.view(v,p)", [VIEWS.get(v, v), o.parts]); parts = r.pop("parts", None); rows.append(dict(view=v, **r))
                    if parts: print(v, json.dumps(parts))
                print(f"density {d:g}, timer: {g.evaluate('PERF.how')}"); table(rows); out[d] = rows
            else:
                r = g.evaluate("([s,f,m])=>PERF[m](s,f)", [o.seconds, o.start, o.mode]); print(f"density {d:g}"); print(json.dumps(r, indent=1)); out[d] = r
    if o.json: pathlib.Path(o.json).write_text(json.dumps(out))
