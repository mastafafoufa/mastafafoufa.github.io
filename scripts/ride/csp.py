"""Keeps the security rule (Content-Security-Policy) of the ride pages in step with their inline scripts and styles.
  python scripts/ride/csp.py           after editing anything inside <script> or <style> in ride/*/*.html: writes the new fingerprints
  python scripts/ride/csp.py --check   changes nothing, exit code 1 if a fingerprint is out of date (that page would not start)"""
import base64, hashlib, pathlib, re, sys
ROOT = pathlib.Path(__file__).resolve().parents[2]; bad = 0
for f in sorted((ROOT / "ride").glob("*/*.html")):
    s = f.read_bytes().decode(); prints = lambda tag: "".join(" 'sha256-" + base64.b64encode(hashlib.sha256(b.replace("\r\n", "\n").encode()).digest()).decode() + "'" for a, b in re.findall(rf"<{tag}\b([^>]*)>(.*?)</{tag}>", s, re.S) if "src=" not in a)
    new = s
    for rule, tag in (("script-src", "script"), ("style-src", "style")): new = re.sub(rf"({rule} 'self')[^;]*", lambda m: m[1] + prints(tag), new, count=1)
    if "Content-Security-Policy" not in s: print("no security rule in", f.relative_to(ROOT)); bad = 1
    elif new != s:
        print("out of date:" if "--check" in sys.argv else "updated:", f.relative_to(ROOT)); bad |= "--check" in sys.argv
        if "--check" not in sys.argv: f.write_bytes(new.encode())
sys.exit(bad)
