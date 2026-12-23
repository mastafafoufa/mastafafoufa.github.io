"""Opens the ride in a hidden Chrome with the real GPU. At most SLOTS run at once on this machine; others wait their turn."""
import contextlib, fcntl, os, pathlib, signal, subprocess, sys, tempfile, threading, time
from playwright.sync_api import sync_playwright
SLOTS = 3
LIMIT = float(os.environ.get("RIDE_LIMIT", 100))      # seconds a browser may stay open; a frozen page would otherwise hold its slot for ever
def _children(pid):
    kids = [int(k) for k in subprocess.run(["pgrep", "-P", str(pid)], capture_output=True, text=True).stdout.split()]
    return [g for k in kids for g in _children(k)] + kids
def _give_up():
    print(f"stopped after {LIMIT:.0f} s: the page froze (endless loop?) or the script is too long", file=sys.stderr, flush=True)
    for k in _children(os.getpid()):                    # only what this script itself started
        with contextlib.suppress(OSError): os.kill(k, signal.SIGKILL)
    os._exit(3)
@contextlib.contextmanager
def slot():
    d = pathlib.Path(tempfile.gettempdir()) / "ride-slots"; d.mkdir(exist_ok=True); fs = [open(d / str(i), "w") for i in range(SLOTS)]
    while True:
        for f in fs:
            try: fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB); break
            except OSError: continue
        else: time.sleep(.3); continue
        break
    dog = threading.Timer(LIMIT, _give_up); dog.daemon = True; dog.start()
    try: yield
    finally: dog.cancel(); [f.close() for f in fs]
@contextlib.contextmanager
def ride(query="", size=(1280, 720), wait="done", city="casablanca", port=8765, mobile=False):
    with slot(), sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio", "--autoplay-policy=no-user-gesture-required"])
        try:
            c = b.new_context(bypass_csp=True, viewport=dict(width=size[0], height=size[1]), has_touch=mobile, is_mobile=mobile); g = c.new_page()
            log = []; g.on("console", lambda m: log.append(m.text) if m.type in ("error", "warning") else None); g.on("pageerror", lambda e: log.append(str(e))); g.on("requestfailed", lambda r: log.append("failed " + r.url))
            g.goto(f"http://localhost:{port}/ride/{city}/?play=1&{query}")
            end = time.time() + 15
            while not g.evaluate(f"!!(window.RIDE && RIDE.status.{wait})"):
                dead = g.evaluate("!window.RIDE || !RIDE.status.ready") and any("Error" in l or l.startswith("failed ") for l in log)
                if dead or time.time() > end:
                    raise SystemExit("ride did not start: " + " | ".join(dict.fromkeys(log)) + " | " + str(g.evaluate("window.RIDE ? JSON.stringify(RIDE.status) : 'no RIDE'")))
                time.sleep(.1)
            yield g
        finally: b.close()
