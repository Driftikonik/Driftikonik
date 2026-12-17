#!/usr/bin/env python3
# Oberflächenfotos (Poly Haven, CC0) für das Spiel vorbereiten.
#
#   python3 -I tools/tex/make_tex.py <grafik-probe/assets/tex> <public/assets/tex>
#
# Je Oberflächenart des Spiels (siehe src/world/pbr.js) drei Karten in zwei Größen:
#   <art>_c_<N>.jpg  Farbe   – auf die mittlere Farbe der bisherigen, selbst gemalten
#                              Textur gebracht, damit Hausfarben und Helligkeit gleich bleiben
#   <art>_n_<N>.jpg  Normalen (OpenGL)
#   <art>_r_<N>.jpg  ARM: R Umgebungsverdeckung, G Rauheit, B Metall
# N = 512 (Mittel/Handy) und 1024 (Hoch).
import json
import os
import sys

import numpy as np
from PIL import Image

# Art → (Poly-Haven-Name, Auflösung der Vorlage, Ziel-Mittelwert sRGB der bisherigen Textur)
MAP = {
    "asphalt": ("clean_asphalt", "1k", (66, 68, 73)),
    "paving": ("large_grey_tiles", "2k", (160, 159, 153)),
    "plaster": ("white_stucco", "1k", (239, 237, 234)),
    "stone": ("marble_01", "2k", (225, 217, 200)),
    "roof": ("grey_roof_tiles_02", "1k", (220, 207, 197)),
}
SIZES = (512, 1024)


def to_lin(x):
    return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)


def to_srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(x, 1 / 2.4) - 0.055)


def main():
    src, dst = sys.argv[1], sys.argv[2]
    os.makedirs(dst, exist_ok=True)
    info = {}
    for kind, (name, res, target) in MAP.items():
        base = os.path.join(src, name, f"{name}_%s_{res}.jpg")
        col = np.asarray(Image.open(base % "diff").convert("RGB"), np.float32) / 255
        # Farbe: im linearen Raum je Kanal so skalieren, dass der Mittelwert (in sRGB) dem Ziel entspricht
        lin = to_lin(col)
        for _ in range(3):
            mean = to_srgb(lin.mean(axis=(0, 1))) * 255
            lin *= (to_lin(np.array(target) / 255) / np.maximum(to_lin(mean / 255), 1e-4))[None, None, :]
        col_out = Image.fromarray((to_srgb(lin) * 255 + 0.5).astype(np.uint8), "RGB")
        nor = Image.open(base % "nor_gl").convert("RGB")
        arm = Image.open(base % "arm").convert("RGB")
        sizes = {}
        for n in SIZES:
            for tag, im, q in (("c", col_out, 86), ("n", nor, 90), ("r", arm, 85)):
                p = os.path.join(dst, f"{kind}_{tag}_{n}.jpg")
                im.resize((n, n), Image.LANCZOS).save(p, quality=q, optimize=True)
                sizes[f"{tag}{n}"] = os.path.getsize(p)
        info[kind] = {"from": name, "kB": {k: round(v / 1024) for k, v in sizes.items()}}
    print(json.dumps(info, indent=1))


main()
