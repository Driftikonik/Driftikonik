# Erzeugt App-Symbole und Startbilder für die Android-App aus public/icons.
# Aufruf: python3 tools/make-native-assets.py
from PIL import Image, ImageDraw, ImageFont
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, "android/app/src/main/res")
BG = (10, 14, 22)
icon = Image.open(os.path.join(ROOT, "public/icons/icon-512.png")).convert("RGBA")
mask = Image.open(os.path.join(ROOT, "public/icons/icon-maskable-512.png")).convert("RGBA")
dens = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
for d, k in dens.items():
    folder = os.path.join(RES, f"mipmap-{d}")
    os.makedirs(folder, exist_ok=True)
    s = round(48 * k)
    icon.resize((s, s), Image.LANCZOS).save(os.path.join(folder, "ic_launcher.png"))
    # rundes Symbol
    r = icon.resize((s, s), Image.LANCZOS)
    m = Image.new("L", (s, s), 0)
    ImageDraw.Draw(m).ellipse((0, 0, s - 1, s - 1), fill=255)
    out = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    out.paste(r, (0, 0), m)
    out.save(os.path.join(folder, "ic_launcher_round.png"))
    # Vordergrund für adaptive Symbole (108 dp, Motiv in der Mitte)
    f = round(108 * k)
    fg = Image.new("RGBA", (f, f), BG + (255,))
    inner = mask.resize((round(f * 0.92), round(f * 0.92)), Image.LANCZOS)
    fg.paste(inner, ((f - inner.width) // 2, (f - inner.height) // 2))
    fg.save(os.path.join(folder, "ic_launcher_foreground.png"))
# Hintergrundfarbe des adaptiven Symbols
with open(os.path.join(RES, "values/ic_launcher_background.xml"), "w") as fh:
    fh.write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0A0E16</color>\n</resources>\n')
# Startbilder (dunkel, Siegel mittig)
def splash(w, h, path):
    im = Image.new("RGB", (w, h), BG)
    s = round(min(w, h) * 0.34)
    ic = mask.resize((s, s), Image.LANCZOS)
    im.paste(ic, ((w - s) // 2, (h - s) // 2 - round(s * 0.15)))
    im.save(path)
sizes = {"mdpi": (320, 480), "hdpi": (480, 800), "xhdpi": (720, 1280), "xxhdpi": (960, 1600), "xxxhdpi": (1280, 1920)}
for d, (w, h) in sizes.items():
    for orient in ("port", "land"):
        folder = os.path.join(RES, f"drawable-{orient}-{d}")
        os.makedirs(folder, exist_ok=True)
        splash(w, h, os.path.join(folder, "splash.png")) if orient == "port" else splash(h, w, os.path.join(folder, "splash.png"))
splash(480, 800, os.path.join(RES, "drawable/splash.png"))
print("Android-Symbole und Startbilder erzeugt.")

# iOS: App-Symbol (1024 px, ohne Transparenz) und Startbilder
IOS = os.path.join(ROOT, "ios/App/App/Assets.xcassets")
if os.path.isdir(IOS):
    ic = os.path.join(IOS, "AppIcon.appiconset/AppIcon-512@2x.png")
    if os.path.exists(os.path.dirname(ic)):
        mask.convert("RGB").resize((1024, 1024), Image.LANCZOS).save(ic)
    sp = os.path.join(IOS, "Splash.imageset")
    if os.path.isdir(sp):
        for name in os.listdir(sp):
            if name.endswith(".png"):
                splash(2732, 2732, os.path.join(sp, name))
    print("iOS-Symbol und Startbilder erzeugt.")
