# FAME-Symbol zeichnen: „F“ mit Funken. Farben oben ändern, dann ausführen:
#   python3 tools/make-icons.py assets
# Vorläufig neutral: blaues F, violetter Funke, weißer Grund (endgültiges Design folgt).
import sys
from PIL import Image, ImageDraw
OUT = sys.argv[1]
BG = (255, 255, 255, 255); MAIN = (37, 99, 235, 255); VIOLET = (124, 92, 255, 255); WHITE = (255, 255, 255, 255)

def mark(size, scale, color=MAIN, spark=VIOLET, bg=None, ss=4):
    """F-Zeichen, Breite der Gesamtmarke = scale * size, mittig."""
    W = size * ss
    im = Image.new("RGBA", (W, W), bg or (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    m = scale * W            # Kantenlänge der Marke
    x0 = (W - m) / 2; y0 = (W - m) / 2
    t = m * 0.20             # Strichstärke
    r = t * 0.32             # Rundung
    fx = x0 + m * 0.12       # linke Kante des F
    # senkrechter Strich
    d.rounded_rectangle([fx, y0, fx + t, y0 + m], r, fill=color)
    # oberer Balken
    d.rounded_rectangle([fx, y0, fx + m * 0.62, y0 + t], r, fill=color)
    # mittlerer Balken
    d.rounded_rectangle([fx, y0 + m * 0.42, fx + m * 0.48, y0 + m * 0.42 + t], r, fill=color)
    # Funke (4-zackiger Stern) oben rechts
    if spark:
        cx = x0 + m * 0.86; cy = y0 + m * 0.62; R = m * 0.16; k = R * 0.28
        d.polygon([(cx, cy - R), (cx + k, cy - k), (cx + R, cy), (cx + k, cy + k), (cx, cy + R), (cx - k, cy + k), (cx - R, cy), (cx - k, cy - k)], fill=spark)
    return im.resize((size, size), Image.LANCZOS)

# iOS / allgemeines Symbol (vollflächig)
mark(1024, 0.56, bg=BG).convert("RGB").save(f"{OUT}/icon.png")
# Android adaptiv: Vordergrund (sicherer Bereich ~66 %), Hintergrund, einfarbig
mark(512, 0.40).save(f"{OUT}/android-icon-foreground.png")
Image.new("RGBA", (512, 512), BG).save(f"{OUT}/android-icon-background.png")
mark(432, 0.40, color=WHITE, spark=WHITE).save(f"{OUT}/android-icon-monochrome.png")
# Startbildschirm und Browser-Symbol
mark(1024, 0.80).save(f"{OUT}/splash-icon.png")
mark(48, 0.70, bg=BG).save(f"{OUT}/favicon.png")
print("ok")
