"""Packs two CC0 plasters from ambientCG into one small tiling picture: r = light and dark, g b = slopes.  python make.py folder_of_PaintedPlaster017 folder_of_Plaster003"""
import sys, glob, pathlib
import numpy as np
from PIL import Image, ImageFilter
N = 768
def load(d, k, m): return Image.open(glob.glob(f"{d}/*{k}.jpg")[0]).convert(m).resize((N, N), Image.LANCZOS)
def detail(im):      # light and dark around the middle, without the picture's own overall tone
    a = np.asarray(im, float); b = np.asarray(im.filter(ImageFilter.GaussianBlur(120)), float); return a - b
a, b = sys.argv[1:3]
L = 128 + 2.4 * detail(load(a, "Color", "L")) + .8 * detail(load(b, "Color", "L"))
na, nb = (np.asarray(load(d, "NormalGL", "RGB"), float) - 128 for d in (a, b))
out = np.stack([L, 128 + na[..., 0] * .9 + nb[..., 0] * .9, 128 + na[..., 1] * .9 + nb[..., 1] * .9], -1).clip(0, 255).astype("uint8")
Image.fromarray(out).save(pathlib.Path(__file__).with_name("render.webp"), quality=80, method=6)
