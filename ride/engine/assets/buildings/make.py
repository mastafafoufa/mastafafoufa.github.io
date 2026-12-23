"""Packs four grey planes into render.webp (2 x 2): slope x, slope y, stains, flaked paint. Sources: ambientCG, CC0. python make.py folder_with_unzipped_sources"""
import sys, glob, pathlib
import numpy as np
from PIL import Image, ImageFilter
src = pathlib.Path(sys.argv[1]); S = 1024
def im(n, k): return Image.open(glob.glob(f"{src}/{n}/*{k}.jpg")[0]).convert("RGB").resize((S, S), Image.LANCZOS)
def arr(i): return np.asarray(i, np.float32) / 255
def flat(g, r=90):      # take out the slow drift so that tiles do not show, keep the grain
    p = Image.fromarray((np.tile(g, (3, 3)) * 255).clip(0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(r)); return g - arr(p)[S:2 * S, S:2 * S]
n1, n2 = arr(im("Plaster003", "NormalGL")) - .5, arr(im("PaintedPlaster017", "NormalGL")) - .5
nx, ny = n1[..., 0] * .8 + n2[..., 0] * 1.6, n1[..., 1] * .8 + n2[..., 1] * 1.6
st = flat(arr(im("Concrete042A", "Color")).mean(2), 160); st = .5 + st / st.std() * .15
gr = flat(arr(im("Plaster003", "Color")).mean(2), 60); st += gr / gr.std() * .035
cr = arr(im("PaintedPlaster017", "Color")).mean(2); cr = flat(cr, 30); st += np.minimum(0, cr / cr.std() + 1) * .06
c = arr(im("PaintedPlaster015", "Color")); peel = ((c[..., 0] - c[..., 2]) * 7 - .15).clip(0, 1)
q = lambda a: Image.fromarray((a * 255).clip(0, 255).astype("uint8"))
out = Image.new("L", (2 * S, 2 * S)); [out.paste(q(a), p) for a, p in ((.5 + nx * .9, (0, 0)), (.5 + ny * .9, (S, 0)), (st, (0, S)), (peel, (S, S)))]
out.save(pathlib.Path(__file__).with_name("render.webp"), quality=62, method=6); print(pathlib.Path(__file__).with_name("render.webp").stat().st_size)
