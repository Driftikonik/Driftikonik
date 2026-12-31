#!/usr/bin/env python3
# Fensterblicke und Wandbilder aus Poly-Haven-Rundumfotos (HDRI, CC0) schneiden.
#
#   python3 -I tools/tex/make_views.py <ordner-mit-2k-hdr> <public/assets/img>
#
# Aus jedem Rundumbild wird ein gewöhnlicher Kamerablick gerechnet (gerade Linien bleiben
# gerade, wie mit einem normalen Objektiv): Richtung, Neigung und Bildwinkel stehen in VIEWS.
# Belichtung und Tonwerte wie im Spiel (ACES); Ausgabe als JPG.
#   fenster_<n>.jpg  Blick aus dem Fenster (Seitenverhältnis der Scheibe 1,25 : 1,35)
#   bild_<n>.jpg     Landschaftsfoto im Bilderrahmen (4 : 3)
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "sky"))
from make_sky import read_hdr  # noqa: E402

# Name → (Vorlage, Richtung in Grad, Neigung in Grad, waagerechter Bildwinkel, Belichtung, Art)
VIEWS = {
    "fenster_backstein": ("urban_street_03", 250, 4, 62, 1.0, "fenster"),
    "fenster_villen": ("urban_street_04", 307, 12, 56, 1.0, "fenster"),
    "fenster_hof": ("residential_garden", 62, 3, 66, 1.0, "fenster"),
    "fenster_gruen": ("urban_street_01", 205, 8, 62, 1.0, "fenster"),
    "fenster_wiese": ("lilienstein", 40, 4, 66, 1.0, "fenster"),
    "bild_see": ("lakeside", 198, 3, 84, 1.0, "bild"),
    "bild_abendfeld": ("kloppenheim_06", 196, 4, 74, 1.0, "bild"),
    "bild_morgennebel": ("spruit_sunrise", 150, 2, 70, 1.0, "bild"),
    "bild_sonnenblumen": ("sunflowers", 120, 6, 74, 1.0, "bild"),
    "bild_bach": ("lauter_waterfall", 228, -6, 70, 1.0, "bild"),
    "bild_wald": ("forest_slope", 160, 4, 70, 1.0, "bild"),
    "bild_tafelberg": ("lilienstein", 318, 2, 54, 1.0, "bild"),
}
SIZE = {"fenster": (512, 553), "bild": (512, 384)}


def aces(x):
    a, b, c, d, e = 2.51, 0.03, 2.43, 0.59, 0.14
    return np.clip((x * (a * x + b)) / (x * (c * x + d) + e), 0, 1)


def to_srgb(x):
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(x, 1 / 2.4) - 0.055)


def view(img, yaw, pitch, fov, w, h):
    H, W = img.shape[:2]
    t = np.tan(np.radians(fov) / 2)
    xs = (np.arange(w) + 0.5) / w * 2 - 1
    ys = 1 - (np.arange(h) + 0.5) / h * 2
    X, Y = np.meshgrid(xs * t, ys * t * h / w)
    Z = np.ones_like(X)
    p = np.radians(pitch)
    Y2 = Y * np.cos(p) + Z * np.sin(p)
    Z2 = -Y * np.sin(p) + Z * np.cos(p)
    lon = np.degrees(np.arctan2(X, Z2)) + yaw
    lat = np.arctan2(Y2, np.hypot(X, Z2))
    u = (lon % 360) / 360 * W
    v = (0.5 - lat / np.pi) * H
    # bilinear
    u0 = np.floor(u - 0.5).astype(int)
    v0 = np.clip(np.floor(v - 0.5).astype(int), 0, H - 2)
    fu = (u - 0.5 - u0)[..., None]
    fv = (v - 0.5 - v0)[..., None]
    u0 %= W
    u1 = (u0 + 1) % W
    a = img[v0, u0] * (1 - fu) + img[v0, u1] * fu
    b = img[v0 + 1, u0] * (1 - fu) + img[v0 + 1, u1] * fu
    return a * (1 - fv) + b * fv


def main():
    src, dst = sys.argv[1], sys.argv[2]
    os.makedirs(dst, exist_ok=True)
    cache = {}
    for name, (base, yaw, pitch, fov, ev, kind) in VIEWS.items():
        if base not in cache:
            cache[base] = read_hdr(os.path.join(src, base + "_2k.hdr")).astype(np.float32)
        img = cache[base]
        w, h = SIZE[kind]
        # doppelt rechnen, dann verkleinern (glatter)
        v = view(img, yaw, pitch, fov, w * 2, h * 2)
        # Belichtung: mittlere Helligkeit (log) auf 0,18 bringen, wie eine Kamera-Automatik
        lum = 0.2126 * v[..., 0] + 0.7152 * v[..., 1] + 0.0722 * v[..., 2]
        k = 0.18 / max(float(np.exp(np.log(lum + 1e-4).mean())), 1e-4) * ev
        out = (to_srgb(aces(v * k * 1.6)) * 255 + 0.5).clip(0, 255).astype(np.uint8)
        im = Image.fromarray(out, "RGB").resize((w, h), Image.LANCZOS)
        p = os.path.join(dst, name + ".jpg")
        im.save(p, quality=84, optimize=True)
        print(name, base, f"{os.path.getsize(p) // 1024} kB")


main()
