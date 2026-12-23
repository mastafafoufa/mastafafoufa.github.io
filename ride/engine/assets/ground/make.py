"""Bakes surfaces.webp (512 px, needed to start) and surfaces-hd.webp (1024 px, loaded after 'ready'): 14 square layers stacked
top to bottom, each one tiling. The order is used in modules/ground.js.
Usage: python make.py SRC [512|1024] [preview.png]   SRC holds the CC0 materials named in ride/credits/ground.json."""
import sys, pathlib
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
src = pathlib.Path(sys.argv[1]); N = int(sys.argv[2]) if len(sys.argv) > 2 else 512; K = N // 512

def photo(name, kind="Color", size=N):
    f = next((src / name).glob(f"*_{kind}.jpg"))
    return np.asarray(Image.open(f).convert("RGB").resize((size, size), Image.LANCZOS), float) / 255
def flat(a, r=60):                      # take out the large blotches: they are what makes tiling show
    b = np.stack([np.fft.ifft2(np.fft.fft2(a[..., k]) * gauss(r * K)).real for k in range(3)], -1)
    return a - b + a.mean((0, 1))
def gauss(r):
    f = np.fft.fftfreq(N) * N; return np.exp(-(f[:, None] ** 2 + f[None] ** 2) * (r / N) ** 2 * 2)
def to(a, rgb, gain=1.0):               # same grain, new mean colour
    m = a.mean((0, 1)); return np.array(rgb) / 255 * (1 + (a / m - 1) * gain)
def fbm(seed, lo=2, hi=60, p=1.6, M=512):      # smooth noise that tiles, values spread evenly over 0..1; the same picture at both sizes
    r = np.random.RandomState(seed); f = np.fft.fftfreq(M) * M; k = np.hypot(f[:, None], f[None]); k[0, 0] = 1
    s = np.where((k >= lo) & (k <= hi), k ** -p, 0) * np.exp(2j * np.pi * r.rand(M, M)); v = np.fft.ifft2(s).real
    v = np.argsort(np.argsort(v.ravel())).reshape(M, M) / M / M
    return v if N == M else np.clip(np.asarray(Image.fromarray(np.tile(v, (3, 3)).astype("f")).resize((N * 3, N * 3), Image.BICUBIC))[N:2 * N, N:2 * N], 0, 1)
grain = to(flat(photo("Concrete034")), (128, 128, 128), 1.5)[..., :1] / .5
def slabs(rows, cols, offset, colours, joint, spread, gap=2, seed=1, bevel=True):
    """Running-bond slabs. colours = list of rgb, spread = how much one slab differs from the next."""
    S = 2; M = N * S; gap *= K; im = Image.new("RGB", (M, M), joint); d = ImageDraw.Draw(im); h, w = M / rows, M / cols
    for y in range(rows):
        for x in range(-1, cols + 1):
            q = np.random.RandomState(seed * 999 + y * 57 + x % cols); c = np.array(colours[q.randint(len(colours))]) * (1 + q.uniform(-spread, spread)); c = tuple(int(v) for v in np.clip(c, 0, 255))
            X = (x + (offset * (y % 2))) * w; Y = y * h; g = gap * S / 2
            d.rectangle([X + g, Y + g, X + w - g, Y + h - g], fill=c)
            if bevel:
                hi = tuple(min(255, int(v * 1.1)) for v in c); lo = tuple(int(v * .86) for v in c)
                d.line([X + g, Y + g, X + w - g, Y + g], fill=hi, width=S * K); d.line([X + g, Y + h - g, X + w - g, Y + h - g], fill=lo, width=S * K)
    return np.asarray(im.resize((N, N), Image.LANCZOS), float) / 255
# 0 asphalt, 3 m
asphalt = to(flat(photo("Asphalt023S")), (98, 98, 99), 1.25)
# 1 worn asphalt with skid marks and hairline cracks, 11 m; 12 long cracks running down the picture, 3.5 m; 13 cracked like dry mud, 3.5 m
worn = to(flat(photo("aerial_asphalt_01"), 90), (100, 99, 98), 1.25)
long = to(flat(photo("asphalt_02")), (96, 95, 93), 1.15)
mud = to(flat(photo("Asphalt021")), (95, 93, 90), 1.35)
# 2 Casablanca pavement: 25 cm cement tiles scored into little squares, 2 m
base = slabs(8, 8, 0, [(176, 168, 154), (170, 163, 150), (182, 172, 155), (166, 158, 146)], (112, 106, 97), .05, 2, 2)
yy, xx = np.mgrid[0:N, 0:N]; q = 16 * K; groove = np.where((xx % q > 14 * K) | (yy % q > 14 * K), .8, 1.0)[..., None]
walk = base * groove * grain
# 3 tram bed: pinkish tan setts, 20 x 10 cm, 2 m
tram = slabs(20, 10, .5, [(196, 158, 132), (188, 150, 126), (204, 168, 142), (184, 152, 132), (198, 164, 134)], (136, 110, 93), .06, 1.6, 3) * grain
# 4 square: sawn stone slabs 80 x 40 cm with a darker band, 3.2 m
plaza = slabs(8, 4, .5, [(204, 192, 168), (196, 184, 162), (210, 200, 178), (200, 184, 158)], (140, 130, 112), .035, 1.6, 4) * (.35 + .65 * grain)
# 5 pale patterned stone for the seafront and the mosque: eight-pointed stars in a square lattice, 4 m
S2 = 2048 // N; im = Image.new("RGB", (N * S2, N * S2), (222, 213, 194)); d = ImageDraw.Draw(im); H = N * S2 / 2
def poly(cx, cy, r, turn, fill, n=4): d.polygon([(cx + r * np.cos(turn + k * 2 * np.pi / n), cy + r * np.sin(turn + k * 2 * np.pi / n)) for k in range(n)], fill=fill)
for i in range(-1, 4):
    for j in range(-1, 4):
        cx, cy = i * H, j * H
        d.rectangle([cx - H * .5, cy - H * .5, cx + H * .5, cy + H * .5], outline=(168, 157, 136), width=5)
        if (i + j) % 2 == 0:
            for r, c in ((.40, (186, 164, 134)), (.355, (229, 221, 204)), (.25, (170, 178, 164)), (.20, (231, 224, 208))):
                poly(cx, cy, H * r, 0, c); poly(cx, cy, H * r, np.pi / 4, c)
        else:
            for k in range(4): d.line([cx - H * .5 + H * k / 4, cy - H * .5, cx - H * .5 + H * k / 4, cy + H * .5], fill=(182, 171, 150), width=4); d.line([cx - H * .5, cy - H * .5 + H * k / 4, cx + H * .5, cy - H * .5 + H * k / 4], fill=(182, 171, 150), width=4)
pale = np.asarray(im.resize((N, N), Image.LANCZOS), float) / 255 * (.4 + .6 * grain)
# 6.. photographs
grass = to(flat(photo("Grass004")), (98, 118, 58), .95)
dry = to(flat(photo("Ground037"), 90), (146, 142, 84), .9)
sand = to(flat(photo("Ground080")), (214, 190, 146), 1.0)
dirt = .55 * to(flat(photo("Ground062S")), (172, 150, 118), .8) + .45 * to(flat(photo("Ground054")), (178, 158, 128), 1)
concrete = to(photo("Concrete034"), (182, 177, 166), 1.2)
noise = np.stack([fbm(11, 2, 40), fbm(12, 3, 90, 1.3), fbm(13, 2, 9, 2)], -1)
L = [asphalt, worn, walk, tram, plaza, pale, grass, dry, sand, dirt, concrete, noise, long, mud]
out = Image.fromarray((np.clip(np.concatenate(L), 0, 1) * 255 + .5).astype(np.uint8))
f = pathlib.Path(__file__).parent / ("surfaces.webp" if N == 512 else "surfaces-hd.webp"); out.save(f, quality=78 if N == 512 else 62, method=6); print(f.name, f.stat().st_size)
if len(sys.argv) > 3:
    s = Image.new("RGB", (5 * 420, 3 * 420))
    for n, a in enumerate(L): s.paste(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((416, 416)), (n % 5 * 420, n // 5 * 420))
    s.save(sys.argv[3])
