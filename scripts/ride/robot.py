"""The robot cyclist: rides around the city looking for places to get stuck.
  robot.py network                     geometry of every street, and what can be reached from the start
  robot.py ride --seed 1 --of 3        many routes, physics only; seeds share the city out, run them in parallel
  robot.py full [--seed 1]             everything running, routes through the busy places, pictures of problems
  robot.py load [--seed 1|2]           opens the page repeatedly: time to riding, freezes (with function and line), slow modules. 1 this machine, 2 a slower line. --plant: with a planted freeze
  robot.py report                      merge all runs so far -> shots/robot/report.json, summary.txt, map.png
  robot.py all [--seeds 3]             network, rides, full and load in parallel, then report
  robot.py selftest                    plants problems and checks that they, and nothing else, are found
Options: --minutes 0.8  --query "only=..."  --props (solids where the data puts trees, lamps and parked cars, while the modules are not there yet).
Exit code: 0 fine, 1 severe problems, 2 the run itself failed."""
import argparse, collections, contextlib, fcntl, json, math, pathlib, subprocess, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from browser import slot
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).parent; OUT = HERE / "shots" / "robot"; ROOT = HERE.parent.parent
SEV = {3: "SEVERE", 2: "medium", 1: "minor"}
QUIET = "skip=sky,ui,audio,music,people,markings,rider,ground,buildings"      # enough to learn what is solid
LIGHT = "only=rider"      # physics-only runs: no scenery, the solids come from furniture()

# Runs before the game: remembers which file put each solid where, so that the report can name it.
SPY = """(() => { let ride; const all = window.__solids = new Set(); Error.stackTraceLimit = 14;
  const src = () => { const l = new Error().stack.split('\\n').map(s => (s.match(/\\/ride\\/(?:engine|[a-z]+)\\/((?:modules|landmarks)\\/[^:?]+)/) || [])[1]).filter(Boolean); return l.find(f => f.startsWith('landmarks/')) || l.pop() || 'test page'; };
  Object.defineProperty(window, 'RIDE', { configurable: true, get: () => ride, set: v => { ride = v; const s = v.solids, a = s.add, m = s.addMoving;
    s.add = o => { o._src ||= src(); if (window.__keep) { const k = [o.x, o.z, o._src].join(); if (__keep.has(k)) return () => {}; __keep.set(k, 1); } all.add(o); const off = a(o); return () => { if (window.__keep) return; o._gone = 1; all.delete(o); off(); }; }; s.addMoving = o => { o._src ||= src(); return m(o); };
    let world; window.__walls = {}; Object.defineProperty(v, 'world', { configurable: true, enumerable: true, get: () => world, set: w => { world = w; const add = w.addWall; w.addWall = function (...l) { add.apply(w, l); __walls[w.owner.length - 1] = src(); }; } });
    const add = v.scene.add; v.scene.add = function (...l) { for (const o of l) if (o?.userData) o.userData._src ||= src(); return add.apply(v.scene, l); }; } }); })()"""

@contextlib.contextmanager
def page(query, wait="done", size=(1280, 720), city="casablanca", port=8765):
    with slot(), sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"])
        try:
            g = b.new_context(bypass_csp=True, viewport=dict(width=size[0], height=size[1])).new_page(); g.set_default_timeout(60000); log = g.robot_log = []
            g.on("console", lambda m: log.append(m.text) if m.type == "error" else None); g.on("pageerror", lambda e: log.append(str(e)))
            g.add_init_script(SPY); g.goto(f"http://localhost:{port}/ride/{city}/?play=1&{query}"); end = time.time() + 40
            while not g.evaluate(f"!!(window.RIDE && RIDE.status.{wait})"):
                if time.time() > end: print("ride did not start:", list(dict.fromkeys(log))[:5], g.evaluate("window.RIDE ? JSON.stringify(RIDE.status) : 'no RIDE'")); sys.exit(2)
                time.sleep(.1)
            g.evaluate((HERE / "robot.js").read_text()); yield g
        finally: b.close()

def save(o, d):
    d.update(mode=o.mode, seed=o.seed, when=time.strftime("%H:%M:%S"), query=o.query)
    for e in d.get("errors", []): d["problems"].append(dict(cause="console error", sev=3 if "[" in e[:2] else 2, x=0, z=0, street="", by=e.split("\n")[0][:200], file=(e.split("]")[0].strip("[") if e.startswith("[") else "?"), nowhere=True))
    f = OUT / f"part-{o.mode}-{o.seed}.json"; f.write_text(json.dumps(d, ensure_ascii=False)); n = collections.Counter(SEV[p["sev"]] for p in d["problems"]); print(f.name, dict(n), {k: v for k, v in d.items() if k in ("km", "seconds", "sim", "covered", "reachable", "graph", "blockedEdges", "solids", "bumps", "standing")})
    return int(any(p["sev"] == 3 for p in d["problems"]))

def furniture(o):
    """Everything solid in the whole city, gathered once from the running modules and shared by the physics-only runs."""
    f = OUT / "solids.json"
    with open(OUT / "solids.lock", "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX); code = [p for d in ("ride/engine", "ride/casablanca/landmarks") for p in (ROOT / d).rglob("*.js")]
        if not f.exists() or time.time() - f.stat().st_mtime > 600 and max(p.stat().st_mtime for p in code) > f.stat().st_mtime:
            with page(QUIET) as g: r = g.evaluate("ROBOT.harvest()"); r["errors"] = g.evaluate("[...new Set(RIDE.status.errors)]")
            f.write_text(json.dumps(r)); print("gathered solids in", r["ms"], "ms over", r["stops"], "stops:", r["counts"], len(r["walls"]), "wall pieces", flush=True)
        return json.loads(f.read_text())

def network(o):
    city = furniture(o) if o.query is LIGHT else None
    with page(o.query) as g:
        if o.props: print(g.evaluate("ROBOT.props()"))
        if city: print("solids", g.evaluate("c=>ROBOT.stand(c)", city))
        r = g.evaluate("ROBOT.network()"); r = {**g.evaluate("ROBOT.result()"), **r}; r.pop("ridden"); r.pop("legs"); r.pop("cost"); r.pop("covered"); r.pop("sim"); print("reached by class", {c["cls"]: c["reached"] for c in r["byClass"]}); print("landmarks", {l["id"]: l["ok"] or l["nearest"] for l in r["landmarks"]}); return save(o, r)

def ride(o):
    city = furniture(o) if o.query is LIGHT else None
    with page(o.query) as g:
        if o.props: g.evaluate("ROBOT.props()")
        if city: g.evaluate("c=>ROBOT.stand(c)", city)
        g.evaluate("o=>ROBOT.start(o)", dict(seed=o.seed, of=o.of)); end = time.time() + o.minutes * 60
        while time.time() < end and not g.evaluate("ROBOT.run(1500)")["over"]: pass
        r = g.evaluate("ROBOT.result()"); bad = [l for l in r["legs"] if l[2] != "ok"]; print(f"seed {o.seed}: landmark rides {len(r['legs'])}, failed {bad}"); return save(o, r)

def full(o):
    busy = [["spawn", "hassan2"], ["marche", "unitednations"], ["unitednations", "mohammedv"], ["mohammedv", "casaport"], ["twincenter", "arabeague"], ["medina", "marche"]]
    with page(o.query) as g:
        g.evaluate("r=>{ROBOT.meter();ROBOT.start({seed:%d,routes:r})}" % o.seed, busy[(o.seed - 1) * 3 % 6:][:3]); end = time.time() + o.minutes * 60; shots = 0
        while time.time() < end:
            s = g.evaluate("ROBOT.run(2500,true)")
            if s["news"] and shots < 12:
                # look at the spot from behind, then carry on where the robot was
                n = g.evaluate("""()=>{const p=ROBOT.problems[ROBOT.problems.length-1],h=p.h??RIDE.rider.h;RIDE.cam.custom=k=>{k.position.set(p.x-Math.sin(h)*7,4.5,p.z-Math.cos(h)*7);k.lookAt(p.x+Math.sin(h)*2,1,p.z+Math.cos(h)*2)};RIDE.cam.update(0);RIDE.render();return ROBOT.problems.length-1}"""); f = f"full{o.seed}_{shots}.png"; g.screenshot(path=str(OUT / f)); g.evaluate("([n,f])=>{RIDE.cam.custom=null;ROBOT.problems[n].shot=f}", [n, f]); shots += 1
            if s["over"]: break
        r = g.evaluate("ROBOT.result()")
        for k, c in r["cost"].items():
            if c["frames"] > 100 and (c["mean"] > (8 if k in ("render", "step") else 2) or c["over8ms"] > c["frames"] * .02): r["problems"].append(dict(cause="slow frames", sev=2, x=(c["at"] or [0, 0])[0], z=(c["at"] or [0, 0])[1], street="", by=k, file=k if k in ("render", "step") else f"modules/{k}.js", detail=f"mean {c['mean']} ms, worst {c['max']} ms, {c['over8ms']} of {c['frames']} frames over 8 ms", nowhere=True))
        print("legs", r["legs"]); print("cost", json.dumps(r["cost"])); return save(o, r)

NETS = {1: ("this machine", None, 3), 2: ("a slower line (20 Mbit/s, 40 ms)", dict(offline=False, latency=40, downloadThroughput=20e6 / 8, uploadThroughput=5e6 / 8), 2)}
BEAT = """(() => { const L = { stall: 0, stalls: 0 }; const f = () => { const r = window.RIDE, t = performance.now(); if (r?.status?.ready) L.ready ||= t; if (r?.rider?.distance > .3) L.riding ||= t; if (r?.status?.done) L.done ||= t; requestAnimationFrame(f); }; f();
  new PerformanceObserver(l => { for (const e of l.getEntries()) if (L.riding && e.startTime > L.riding) { if (e.duration > 150) L.stalls++; if (e.duration > L.stall) { L.stall = e.duration; L.stallAt = e.startTime; } } }).observe({ entryTypes: ['longtask'] });
  setInterval(() => { if (!L.riding) dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp', bubbles: true })); const s = window.RIDE?.status; console.log('robot:' + JSON.stringify({ ...L, modules: s?.modules, t: s?.t, errors: s?.errors?.length })); }, 200); })()"""
def load(o):
    """Opens the whole ride several times with an empty cache. 'Riding' = the up key is held from the start and the bike has really moved.
    A page that stops answering for 5 s is paused through DevTools and its call stack written down. No evaluate() here: it would hang with the page."""
    name, net, times = NETS[o.seed if o.seed in NETS else 1]; out, probs = [], []; stop = time.time() + 85
    with slot(), sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"]); stop = time.time() + 80
        for n in range(1 if o.plant else times):
            if time.time() > stop - 12: break
            c = b.new_context(bypass_csp=True, viewport=dict(width=1280, height=720)); g = c.new_page(); cdp = c.new_cdp_session(g); urls, stacks, got, last = {}, [], [0, 0], [time.time(), {}]; first = None
            def heard(m, last=last):
                if m.text.startswith("robot:"): last[:] = [time.time(), json.loads(m.text[6:])]
            g.on("console", heard); cdp.on("Network.loadingFinished", lambda e, got=got: got.__setitem__(slice(None), [got[0] + e["encodedDataLength"], got[1] + 1]))
            cdp.on("Debugger.scriptParsed", lambda e, urls=urls: urls.__setitem__(e["scriptId"], e["url"].split("?")[0].split("/ride/")[-1]))
            cdp.on("Debugger.paused", lambda e, urls=urls, stacks=stacks: stacks.append([f"{f['functionName'] or '(unnamed)'} {urls.get(f['location']['scriptId']) or 'page'}:{f['location']['lineNumber'] + 1}:{f['location'].get('columnNumber', 0) + 1}" for f in e["callFrames"][:8]]))
            cdp.send("Network.enable"); cdp.send("Debugger.enable")
            if net: cdp.send("Network.emulateNetworkConditions", net)
            g.add_init_script(BEAT)
            if o.plant: g.add_init_script("setTimeout(function plantedLoop() { for (let i = 0;; i++) if (i < 0) break; }, 1500)")
            t0 = time.time(); g.goto(f"http://localhost:8765/ride/casablanca/?play=1&{o.query}", wait_until="commit"); last[0] = time.time()
            while time.time() < stop and time.time() - t0 < 30 and time.time() - last[0] < 5:
                g.wait_for_timeout(100); L = last[1]; first = first or (L.get("riding") and got[0])
                if time.time() - last[0] < 1 and L.get("done") and L.get("riding") and time.time() - t0 > L["done"] / 1000 + 3: break
            L = last[1]; r = {k: round(L[k] / 1000, 2) for k in ("ready", "riding", "done", "stall", "stallAt") if L.get(k)}; r.update(net=name, stalls=L.get("stalls"), modules=L.get("modules"), MB_to_riding=round((first or got[0]) / 1e6, 1), MB=round(got[0] / 1e6, 1), requests=got[1]); out.append(r); print(r, flush=True)
            if time.time() - last[0] >= 5:       # frozen: look three times, the line that is always there is the loop
                for _ in range(3):
                    k = len(stacks); cdp.send("Debugger.pause"); e = time.time() + 2.5
                    while len(stacks) == k and time.time() < e: g.wait_for_timeout(50)
                    if len(stacks) > k: cdp.send("Debugger.resume"); g.wait_for_timeout(250)
                same = [f for f in (stacks[-1] if stacks else []) if all(f.rsplit(":", 2)[0] in [q.rsplit(":", 2)[0] for q in st] for st in stacks)]; at = (same or stacks[-1:] and stacks[-1] or ["no script running: the browser itself is busy"])[0]
                probs.append(dict(cause="the page freezes", sev=3, x=0, z=0, street="", nowhere=True, by=at, file=at.split(" ")[-1].split(":")[0], detail=f"load {n + 1}, {round(time.time() - t0)} s after opening; stack: " + " < ".join(stacks[-1] if stacks else []))); print("FROZEN", stacks); break
            c.close()
        with contextlib.suppress(Exception): b.close()
    ok = [r for r in out if r.get("riding")]; best = lambda k: min((r[k] for r in ok if r.get(k)), default=99); add = lambda **k: probs.append(dict(x=0, z=0, street="", nowhere=True, **k))
    if best("riding") > 5: add(cause="slow to start", sev=3 if not net else 2, by=name, file="main.js, biggest downloads", detail=f"riding after {best('riding')} s at best, target under 5 s")
    if not net and ok:
        if best("done") > 5: add(cause="slow until everything is in", sev=2, by=name, file="main.js (modules start one after another)", detail=f"{best('done')} s at best")
        for m in ok[-1]["modules"] or {}:
            v = min((r["modules"].get(m) for r in ok if isinstance((r["modules"] or {}).get(m), (int, float))), default=0)
            if v > 700: add(cause="module slow to start", sev=2, by=m, file=f"modules/{m}.js", detail=f"{v} ms at best of {len(ok)}")
        if best("stall") > .25 and best("stall") < 99: add(cause="the picture stands still while riding", sev=2, by="longest stop", file="modules that start after 'ready'", detail=f"{best('stall')} s at best of {len(ok)}, {min(r['stalls'] or 0 for r in ok)} stops over 0.15 s")
    return save(o, dict(problems=probs, loads=out, km=0))

def selftest(o):
    with page(o.query) as g: r = g.evaluate("ROBOT.selftest()"); print(json.dumps(r, indent=1, ensure_ascii=False)); return 0 if r["ok"] else 2

def report(o):
    parts = [json.loads(f.read_text()) for f in sorted(OUT.glob("part-*.json"))]
    if not parts: print("nothing to report yet"); return 2
    raw = [dict(p, mode=d["mode"], seed=d["seed"]) for d in parts for p in d["problems"]]; raw.sort(key=lambda p: (-p["sev"], p["cause"])); merged = []
    for p in raw:       # same cause within 15 m is one problem
        for q in merged:
            if q["cause"] == p["cause"] and (math.hypot(q["x"] - p["x"], q["z"] - p["z"]) < 15 if not p.get("nowhere") else q.get("by") == p.get("by")): q["times"] += 1; q["modes"] = sorted({*q["modes"], p["mode"]}); q.setdefault("shot", p.get("shot")); break
        else: merged.append(dict(p, times=1, modes=[p["mode"]]))
    merged.sort(key=lambda p: (-p["sev"], -len(p["modes"]), -(["foot", "service", "living_street", "residential", "tertiary", "secondary", "primary", "trunk"].index(p["cls"]) if p.get("cls") else 9), -p["times"]))
    for i, p in enumerate(merged): p["id"] = i + 1; p.pop("mode"); p.pop("seed")
    st = json.loads((ROOT / "ride/casablanca/world/streets.json").read_text()); E = st["edges"]; ln = lambda q: sum(math.hypot(q[i + 2] - q[i], q[i + 3] - q[i + 1]) for i in range(0, len(q) - 3, 2)); ridden = {n for d in parts for n in d.get("ridden", [])}
    tot = sum(ln(e[8]) for e in E); share = round(100 * sum(ln(E[n][8]) for n in ridden) / tot, 1); legs = [l for d in parts for l in d.get("legs", [])]; net = next((d for d in parts if d["mode"] == "network"), {})
    loads = [r for d in parts for r in d.get("loads", [])]; rep = dict(loads=loads, made=time.strftime("%Y-%m-%d %H:%M"), runs=[{k: d.get(k) for k in ("mode", "seed", "when", "km", "covered", "query", "solids", "cost")} for d in parts], network={k: net.get(k) for k in ("reachable", "byClass", "landmarks", "graph", "blockedEdges")}, ridden_percent=share, km=round(sum(d["km"] for d in parts if d["mode"] != "network"), 1), legs=legs, problems=merged)
    (OUT / "report.json").write_text(json.dumps(rep, indent=1, ensure_ascii=False)); L = [f"Robot cyclist, {rep['made']}: {len(merged)} places ({', '.join(f'{sum(p['sev'] == s for p in merged)} {SEV[s]}' for s in (3, 2, 1))}). Rode {rep['km']} km, {share}% of the streets."]
    if net: L += [f"Reachable from the start: {net['reachable']}% of street length. Landmarks: " + ", ".join(l["id"] + ("" if l["ok"] else " NOT REACHED") for l in net["landmarks"])]
    if legs: L += [f"Rides between landmarks: {sum(l[2] == 'ok' for l in legs)} of {len(legs)} arrived. " + "; ".join(f"{a} to {b}: {c}" for a, b, c in legs if c != "ok")]
    for d in parts:
        for r in d.get("loads", []): L.append(f"Page opened to riding, {r['net']}, empty cache: {r.get('riding', 'never')} s, {r['MB_to_riding']} MB by then ({r['MB']} MB in all).")
    b = [d["bumps"] for d in parts if d.get("bumps")]
    if b: L.append(f"Glancing bumps: {sum(x[0] for x in b)}, of which {sum(x[1] for x in b)} left the bike standing.")
    g = collections.OrderedDict(); [g.setdefault((p["sev"], p["cause"]), []).append(p) for p in merged]
    for (s, c), ps in g.items():
        L += ["", f"{SEV[s]}: {c} ({len(ps)}). " + ", ".join(f"{k} {n}" for k, n in collections.Counter(p.get("file") or p.get("by") or "?" for p in ps).most_common(4))]
        for p in ps[:12]: L.append(f"  #{p['id']} x {p['x']} z {p['z']}" + (f" h {p['h']}" if "h" in p else "") + f" {p['street'] or '(no name)'} {p.get('cls', '')} | {p.get('by', '')} {p.get('size', '')} {p.get('detail', '')}" + (f" | building {p['building']}" if "building" in p else "") + (f" | {p['shot']}" if p.get("shot") else ""))
        if len(ps) > 12: L.append(f"  ... {len(ps) - 12} more in report.json")
    (OUT / "summary.txt").write_text("\n".join(L) + "\n"); picture(E, merged, ridden); print("\n".join(L if o.long else L[:45])); return int(any(p["sev"] == 3 for p in merged))

def picture(E, probs, ridden):
    from PIL import Image, ImageDraw, ImageFont
    m = json.loads((ROOT / "ride/casablanca/world/meta.json").read_text()); x0, z0, x1, z1 = m["bounds"]; K = .55; X = lambda x, z: ((x - x0) * K, (z - z0) * K)
    im = Image.new("RGB", (int((x1 - x0) * K), int((z1 - z0) * K)), "#f4f1ea"); d = ImageDraw.Draw(im); mac = pathlib.Path("/System/Library/Fonts/Helvetica.ttc"); f = lambda s: ImageFont.truetype(str(mac), s) if mac.exists() else ImageFont.load_default(s)
    for n, e in enumerate(E): d.line([X(*e[8][i:i + 2]) for i in range(0, len(e[8]), 2)], fill="#3d7fb8" if n in ridden else ("#b9b2a5" if e[2] < 7 else "#d8d2c6"), width=3 if e[2] < 3 else 2 if e[2] < 5 else 1)
    for l in m["landmarks"]: a = X(l["x"], l["z"]); d.text((a[0] + 6, a[1] - 7), l["en"], fill="#222", font=f(15)); d.rectangle((a[0] - 3, a[1] - 3, a[0] + 3, a[1] + 3), fill="#222")
    for p in reversed(probs):
        if p.get("nowhere"): continue
        a = X(p["x"], p["z"]); r = {3: 7, 2: 5, 1: 3}[p["sev"]]; d.ellipse((a[0] - r, a[1] - r, a[0] + r, a[1] + r), outline={3: "#c1121f", 2: "#e07a00", 1: "#8a7a00"}[p["sev"]], width=2 if p["sev"] > 1 else 1)
        if p["sev"] == 3: d.text((a[0] + 8, a[1] - 6), str(p["id"]), fill="#c1121f", font=f(13))
    d.text((12, 10), "blue: ridden   grey: not ridden   red: severe (number = id in summary.txt)   orange: medium   olive: minor", fill="#222", font=f(16)); im.save(OUT / "map.png")

def everything(o):
    for f in OUT.glob("part-*.json"): f.unlink()
    x = (["--props"] if o.props else []) + (["--query", o.query] if o.query else []); me = [sys.executable, __file__]
    ps = [subprocess.Popen(me + ["network"] + x)] + [subprocess.Popen(me + ["ride", "--seed", str(s + 1), "--of", str(o.seeds), "--minutes", str(o.minutes)] + x) for s in range(o.seeds)] + [subprocess.Popen(me + [m, "--seed", n] + (x[-2:] if o.query else [])) for m, n in (("load", "1"), ("load", "2"), ("full", "1"))]; codes = [p.wait() for p in ps]; r = report(o)
    if max(codes) > 1: print("NOT COMPLETE:", sum(c > 1 for c in codes), "of", len(codes), "runs failed, see above")
    return 2 if max(codes) > 1 else r

a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); a.add_argument("mode", choices=["network", "ride", "full", "load", "report", "all", "selftest"]); a.add_argument("--seed", type=int, default=1); a.add_argument("--of", type=int, default=3); a.add_argument("--seeds", type=int, default=3); a.add_argument("--minutes", type=float, default=.7); a.add_argument("--query"); a.add_argument("--props", action="store_true"); a.add_argument("--plant", action="store_true"); a.add_argument("--long", action="store_true")
if __name__ == "__main__":
    o = a.parse_args(); OUT.mkdir(parents=True, exist_ok=True)
    if o.query is None and o.mode != "all": o.query = "" if o.mode in ("full", "load") else LIGHT
    try: code = dict(network=network, ride=ride, full=full, load=load, report=report, all=everything, selftest=selftest)[o.mode](o)
    except Exception as e: print(f"{o.mode} run {o.seed} failed:", str(e)[:900]); code = 2
    sys.exit(code)
