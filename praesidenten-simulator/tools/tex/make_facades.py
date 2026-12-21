#!/usr/bin/env python3
# Fassaden-Fotos (Poly Haven, CC0) für die Häuserzeilen der Stadt vorbereiten.
#
#   python3 -I tools/tex/make_facades.py <ordner-mit-2k-vorlagen> <public/assets/tex>
#
# Erwartet je Vorlage einen Unterordner <name>/ mit <name>_diff_2k.jpg, <name>_nor_gl_2k.jpg
# und <name>_arm_2k.jpg (so wie Poly Haven sie ausliefert).
# Erzeugt je Fassadenart drei Karten in zwei Größen (wie make_tex.py):
#   <art>_c_<N>.jpg  Farbe (Backstein und Klinker in Originalfarbe; Sandstein und Beton
#                    auf eine neutrale Mitte gebracht, die Hausfarbe tönt sie im Spiel)
#   <art>_n_<N>.jpg  Normalen (OpenGL)
#   <art>_r_<N>.jpg  ARM: R Umgebungsverdeckung, G Rauheit, B Metall
import json
import os
import sys

import numpy as np
from PIL import Image

# Art → (Poly-Haven-Name, Ziel-Mittelwert sRGB oder None = Originalfarbe)
MAP = {
    "fbrick": ("red_brick", None),
    "fklinker": ("red_brick_03", None),
    "fsand": ("large_sandstone_blocks_01", (196, 182, 156)),
    "fbeton": ("concrete_wall_008", (164, 162, 156)),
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
    for kind, (name, target) in MAP.items():
        base = os.path.join(src, name, f"{name}_%s_2k.jpg")
        col = Image.open(base % "diff").convert("RGB")
        if target:
            lin = to_lin(np.asarray(col, np.float32) / 255)
            for _ in range(3):
                mean = to_srgb(lin.mean(axis=(0, 1))) * 255
                lin *= (to_lin(np.array(target) / 255) / np.maximum(to_lin(mean / 255), 1e-4))[None, None, :]
            col = Image.fromarray((to_srgb(lin) * 255 + 0.5).astype(np.uint8), "RGB")
        nor = Image.open(base % "nor_gl").convert("RGB")
        arm = Image.open(base % "arm").convert("RGB")
        sizes = {}
        for n in SIZES:
            for tag, im, q in (("c", col, 86), ("n", nor, 90), ("r", arm, 85)):
                p = os.path.join(dst, f"{kind}_{tag}_{n}.jpg")
                im.resize((n, n), Image.LANCZOS).save(p, quality=q, optimize=True)
                sizes[f"{tag}{n}"] = os.path.getsize(p)
        info[kind] = {"from": name, "kB": {k: round(v / 1024) for k, v in sizes.items()}}
    print(json.dumps(info, indent=1))


if __name__ == "__main__":
    main()
