#!/usr/bin/env python3
# Ultra-Paket „Schärfere Oberflächen“: die neun Oberflächenfotos (Poly Haven, CC0) in 2048 Pixeln
# als gepackte Grafikkarten-Texturen (KTX2, UASTC + Zstandard).
#
#   python3 -I tools/tex/make_ultra_tex.py <ordner-mit-2k-vorlagen> <ziel-ordner> <ktx-programm>
#
# Erwartet je Vorlage einen Unterordner <name>/ mit <name>_diff_2k.jpg, <name>_nor_gl_2k.jpg und
# <name>_arm_2k.jpg (so wie Poly Haven sie ausliefert). Erzeugt im Ziel-Ordner tex/:
#   <art>_c.ktx2  Farbe 2048 (sRGB) – Farbabgleich genau wie make_tex.py / make_facades.py
#   <art>_n.ktx2  Normalen 2048 (OpenGL)
#   <art>_r.ktx2  ARM 1024 (R Umgebungsverdeckung, G Rauheit, B Metall; feine Rauheit sieht man
#                 kaum, die halbe Größe spart ein Viertel des Grafikspeichers)
#
# Warum KTX2 und nicht JPG: Ein JPG wird auf der Grafikkarte ungepackt abgelegt (2048² ≈ 22 MB
# mit Verkleinerungsstufen). UASTC wird im Spiel in das gepackte Format der Grafikkarte umgesetzt
# (ASTC auf Handys, BC7 am Computer) und braucht dort nur ein Viertel davon. So brauchen alle
# 27 Karten zusammen etwa 115 MB Grafikspeicher statt etwa 450 MB.
#
# Die Bilder werden vor dem Packen auf den Kopf gestellt: gepackte Texturen kann die Grafikkarte
# beim Hochladen nicht spiegeln (JPGs schon, „flipY“). So liegt jedes Pixel an derselben Stelle
# wie bei den JPG-Karten und die Normalenkarte zeigt in die richtige Richtung.
import json
import os
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image

# Art → (Poly-Haven-Name, Ziel-Mittelwert sRGB oder None = Originalfarbe)
# (dieselben Werte wie in make_tex.py und make_facades.py)
MAP = {
    "asphalt": ("clean_asphalt", (66, 68, 73)),
    "paving": ("large_grey_tiles", (160, 159, 153)),
    "plaster": ("white_stucco", (239, 237, 234)),
    "stone": ("marble_01", (225, 217, 200)),
    "roof": ("grey_roof_tiles_02", (220, 207, 197)),
    "fbrick": ("red_brick", None),
    "fklinker": ("red_brick_03", None),
    "fsand": ("large_sandstone_blocks_01", (196, 182, 156)),
    "fbeton": ("concrete_wall_008", (164, 162, 156)),
}
SIZE = {"c": 2048, "n": 2048, "r": 1024}
# RDO-Stärke je Karte (kleiner = genauer; für Normalen empfiehlt Basis 0,25–0,75)
RDO = {"c": "1.0", "n": "0.5", "r": "1.25"}


def to_lin(x):
    return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)


def to_srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(x, 1 / 2.4) - 0.055)


def match(col, target):
    if not target:
        return col
    lin = to_lin(np.asarray(col, np.float32) / 255)
    for _ in range(3):
        mean = to_srgb(lin.mean(axis=(0, 1))) * 255
        lin *= (to_lin(np.array(target) / 255) / np.maximum(to_lin(mean / 255), 1e-4))[None, None, :]
    return Image.fromarray((to_srgb(lin) * 255 + 0.5).astype(np.uint8), "RGB")


def main():
    src, dst, ktx = sys.argv[1], sys.argv[2], sys.argv[3]
    out = os.path.join(dst, "tex")
    os.makedirs(out, exist_ok=True)
    info = {}
    with tempfile.TemporaryDirectory() as tmp:
        for kind, (name, target) in MAP.items():
            base = os.path.join(src, name, f"{name}_%s_2k.jpg")
            imgs = {
                "c": match(Image.open(base % "diff").convert("RGB"), target),
                "n": Image.open(base % "nor_gl").convert("RGB"),
                "r": Image.open(base % "arm").convert("RGB"),
            }
            sizes = {}
            for tag, im in imgs.items():
                n = SIZE[tag]
                if im.size != (n, n):
                    im = im.resize((n, n), Image.LANCZOS)
                png = os.path.join(tmp, f"{kind}_{tag}.png")
                im.transpose(Image.FLIP_TOP_BOTTOM).save(png)
                srgb = tag == "c"
                dest = os.path.join(out, f"{kind}_{tag}.ktx2")
                cmd = [
                    ktx, "create",
                    "--format", "R8G8B8_SRGB" if srgb else "R8G8B8_UNORM",
                    "--assign-oetf", "srgb" if srgb else "linear",
                    "--generate-mipmap",
                    "--encode", "uastc", "--uastc-quality", "2",
                    "--uastc-rdo", "--uastc-rdo-l", RDO[tag],
                    "--zstd", "18",
                    png, dest,
                ]
                subprocess.run(cmd, check=True)
                sizes[tag] = round(os.path.getsize(dest) / 1024)
            info[kind] = {"from": name, "kB": sizes}
            print(kind, sizes, flush=True)
    with open(os.path.join(out, "QUELLE.json"), "w", encoding="utf-8") as f:
        json.dump(
            {
                "quelle": "Poly Haven (polyhaven.com), Lizenz CC0. Vorlagen in 2k, für das Spiel farblich abgeglichen und als KTX2 (UASTC) gepackt.",
                "arten": info,
            },
            f,
            ensure_ascii=False,
            indent=1,
        )
    print(json.dumps(info, indent=1))


main()
