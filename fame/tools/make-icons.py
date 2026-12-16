# FAME-Symbol zeichnen: weißes „F“ mit goldenem Stern auf Indigo („Bühnenlicht“).
# Farben oben ändern, dann ausführen:
#   python3 tools/make-icons.py assets
import math
import sys
from PIL import Image, ImageDraw, ImageFilter

OUT = sys.argv[1]
INDIGO = (79, 70, 229, 255)        # C.primary
INDIGO_DEEP = (49, 40, 170, 255)   # Rand des Scheinwerferlichts
GOLD = (255, 190, 46, 255)         # C.gold
WHITE = (255, 255, 255, 255)


def spotlight(size):
    """Indigo-Fläche mit weichem, hellerem Lichtkegel von oben (wie ein Scheinwerfer)."""
    im = Image.new("RGBA", (size, size), INDIGO_DEEP)
    glow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(glow)
    r = size * 0.72
    cx, cy = size * 0.5, size * 0.30
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=INDIGO)
    glow = glow.filter(ImageFilter.GaussianBlur(size * 0.12))
    im.alpha_composite(glow)
    return im


def star(d, cx, cy, R, color, points=5, inner=0.45):
    pts = []
    for i in range(points * 2):
        a = -math.pi / 2 + i * math.pi / points
        rr = R if i % 2 == 0 else R * inner
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    d.polygon(pts, fill=color)


def mark(size, scale, color=WHITE, spark=GOLD, bg=None, ss=4):
    """F mit Stern, Breite der Gesamtmarke = scale * size, mittig."""
    W = size * ss
    im = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    if bg == "spot":
        im = spotlight(W)
    elif bg:
        im = Image.new("RGBA", (W, W), bg)
    d = ImageDraw.Draw(im)
    m = scale * W
    x0 = (W - m) / 2
    y0 = (W - m) / 2
    t = m * 0.20
    r = t * 0.32
    fx = x0 + m * 0.10
    d.rounded_rectangle([fx, y0, fx + t, y0 + m], r, fill=color)
    d.rounded_rectangle([fx, y0, fx + m * 0.60, y0 + t], r, fill=color)
    d.rounded_rectangle([fx, y0 + m * 0.42, fx + m * 0.46, y0 + m * 0.42 + t], r, fill=color)
    if spark:
        star(d, x0 + m * 0.84, y0 + m * 0.66, m * 0.20, spark)
    return im.resize((size, size), Image.LANCZOS)


# iOS / allgemeines Symbol (vollflächig)
mark(1024, 0.56, bg="spot").convert("RGB").save(f"{OUT}/icon.png")
# Android adaptiv: Vordergrund (sicherer Bereich ~66 %), Hintergrund mit Lichtkegel, einfarbig
mark(512, 0.40).save(f"{OUT}/android-icon-foreground.png")
spotlight(512).save(f"{OUT}/android-icon-background.png")
mark(432, 0.40, color=WHITE, spark=WHITE).save(f"{OUT}/android-icon-monochrome.png")
# Startbildschirm (heller Grund): indigo F, goldener Stern. Browser-Symbol: wie App-Symbol
mark(1024, 0.80, color=INDIGO).save(f"{OUT}/splash-icon.png")
mark(48, 0.62, bg="spot").save(f"{OUT}/favicon.png")
print("ok")
