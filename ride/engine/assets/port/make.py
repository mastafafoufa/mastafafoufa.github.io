"""Builds colour.webp and relief.webp: six tiling surfaces, 1024 px each, one below the other.
python make.py DOWNLOAD_DIR   (fetches CC0 scans from Poly Haven once, needs pillow + numpy)
colour: each surface divided by its own mean colour, so 128 = "the colour the model asks for". relief: r,g = slope, b = roughness."""
import pathlib, sys, urllib.request
import numpy as np
from PIL import Image, ImageFilter
D = pathlib.Path(sys.argv[1]); D.mkdir(exist_ok=True); OUT = pathlib.Path(__file__).parent; N = 1024
NAMES = ["plastered_wall_04", "rough_plaster_broken", "medieval_blocks_05", "white_sandstone_blocks_02", "wood_planks", "marble_01"]
def get(n, kind):
    f = D / f"{n}_{kind}.jpg"
    if not f.exists():
        r = urllib.request.Request(f"https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{n}/{n}_{kind}_1k.jpg", headers={"User-Agent": "asset-fetch/1.0"}); f.write_bytes(urllib.request.urlopen(r).read())
    return Image.open(f).convert("RGB").resize((N, N), Image.LANCZOS)
lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4); srgb = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 0, None) ** (1 / 2.4) - .055)
rng = np.random.default_rng(3); col, rel = [], []
for n in NAMES:
    c = lin(np.asarray(get(n, "diff"), float) / 255); m = np.asarray(get(n, "nor_gl"), float); r = np.asarray(get(n, "rough"), float)[..., 0]
    if n == "marble_01":                                  # paving: 4 x 4 slabs, each a little different, with open joints
        k = N // 4; mean = c.mean((0, 1)); c = mean + (c - mean) * .8; r = r * .5 + 70
        for i in range(4):
            for j in range(4): c[i * k:(i + 1) * k, j * k:(j + 1) * k] *= rng.uniform(.86, 1.1)
        y, x = np.mgrid[0:N, 0:N]; e = np.minimum(np.minimum(x % k, k - 1 - x % k), np.minimum(y % k, k - 1 - y % k)); c[e < 2.5] *= .42; r[e < 3.5] = 235
        m[..., 0] += np.where(x % k < 6, -50, 0) + np.where(x % k > k - 7, 50, 0); m[..., 1] += np.where(y % k < 6, 50, 0) + np.where(y % k > k - 7, -50, 0)
    c = c / c.mean((0, 1)); c = np.clip(c * lin(np.array(.5)), 0, 1)
    col.append((srgb(c) * 255).clip(0, 255)); rel.append(np.dstack([m[..., 0], m[..., 1], r]).clip(0, 255))
Image.fromarray(np.concatenate(col).astype("uint8")).save(OUT / "colour.webp", quality=82, method=6); Image.fromarray(np.concatenate(rel).astype("uint8")).save(OUT / "relief.webp", quality=76, method=6)
