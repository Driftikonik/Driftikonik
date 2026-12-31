#!/usr/bin/env python3
# Oberflächenfotos (Poly Haven, CC0) für das Spiel vorbereiten.
#
#   python3 -I tools/tex/make_tex.py <grafik-probe/assets/tex> <public/assets/tex> [art …]
#
# Ohne Art werden alle umgewandelt, sonst nur die genannten (z. B. nur die Böden).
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

# Art → (Poly-Haven-Name, Auflösung der Vorlage, Ziel-Mittelwert sRGB der bisherigen Textur
#        oder None = Fotofarbe behalten oder ("grau", Helligkeit) = ohne Farbe
#        oder ("gruen", Ziel, Anteil) = Helligkeit aus dem Foto, Farbe Ziel)
MAP = {
    "asphalt": ("clean_asphalt", "1k", (66, 68, 73)),
    "paving": ("large_grey_tiles", "2k", (160, 159, 153)),
    "plaster": ("white_stucco", "1k", (239, 237, 234)),
    "stone": ("marble_01", "2k", (225, 217, 200)),
    "roof": ("grey_roof_tiles_02", "1k", (220, 207, 197)),
    # Innenraum-Böden (seit 2.7): Farbe bleibt wie fotografiert (kein Ziel-Mittelwert)
    "boden_eiche": ("laminate_floor_02", "1k", None),
    "boden_dielen": ("wood_floor", "1k", None),
    "boden_parkett": ("herringbone_parquet", "1k", None),
    "boden_bohlen": ("dark_wooden_planks", "1k", None),
    "fliese_schach": ("floor_tiles_06", "1k", None),
    # Stoffe für Betten und Polster (seit 2.7): nur das Gewebe, grau – die Farbe gibt das Spiel
    "stoff_leinen": ("rough_linen", "1k", ("grau", 236)),
    "stoff_samt": ("velour_velvet", "1k", ("grau", 225)),
    "stoff_strick": ("knitted_fleece", "1k", ("grau", 225)),
    # Rasen (seit 2.7): Halme und Licht aus dem Foto, Farbe auf Stadtrasen-Grün gebracht
    "grass": ("sparse_grass", "1k", ("gruen", (90, 120, 56), 0.48)),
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
    want = set(sys.argv[3:])
    for kind, (name, res, target) in MAP.items():
        if want and kind not in want:
            continue
        base = os.path.join(src, name, f"{name}_%s_{res}.jpg")
        col = np.asarray(Image.open(base % "diff").convert("RGB"), np.float32) / 255
        # Farbe: im linearen Raum je Kanal so skalieren, dass der Mittelwert (in sRGB) dem Ziel entspricht
        # ("grau", Helligkeit): Farbe entfernen, nur Helligkeitsunterschiede (Gewebe) behalten
        if target and target[0] == "grau":
            col = (col * np.array([0.2126, 0.7152, 0.0722], np.float32)).sum(axis=2, keepdims=True).repeat(3, axis=2)
            target = (target[1],) * 3
        lin = to_lin(col)
        # ("gruen", Ziel, Anteil): Helligkeit (Halme, Schatten) aus dem Foto, Farbe = Ziel;
        # ein Teil der Fotofarbe bleibt (gelbliche und dunklere Halme)
        if target and target[0] == "gruen":
            _, tgt, keep = target
            lum = (lin * np.array([0.2126, 0.7152, 0.0722], np.float32)).sum(axis=2, keepdims=True)
            det = (lum / max(float(lum.mean()), 1e-4)) ** 0.9
            tl = to_lin(np.array(tgt, np.float32) / 255)
            own = lin * (tl / np.maximum(lin.mean(axis=(0, 1)), 1e-4))[None, None, :]
            lin = tl[None, None, :] * det * (1 - keep) + own * keep
            target = tuple(tgt)
        for _ in range(3 if target else 0):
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
