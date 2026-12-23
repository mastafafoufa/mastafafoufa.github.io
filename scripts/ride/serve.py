"""Local server for the ride: python scripts/ride/serve.py  then open http://localhost:8765/ride/casablanca/"""
import http.server, functools, pathlib, sys
class H(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def end_headers(s): s.send_header("Cache-Control", "no-cache"); super().end_headers()
    def log_message(s, *a): pass
root = pathlib.Path(__file__).resolve().parents[2]
http.server.ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 8765), functools.partial(H, directory=str(root))).serve_forever()
