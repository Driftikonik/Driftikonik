#!/usr/bin/env python3
# Ultra-Himmel: alle Poly-Haven-„Pure Sky“-HDRs (CC0) für das Ultra-Paket aufbereiten.
#
#   python3 -I tools/sky/make_ultra_skies.py <ordner-mit-hdr> <ausgabeordner>
#
# Je Bild wie tools/sky/make_sky.py (Sonne zumalen, drehen, nur Himmel), aber als
# HDR (RGBE) statt JPG: helle Wolken am Sonnenstand bleiben hell, Abendrot ohne
# Farbstufen. Einteilung nach Sonnenhöhe und Bewölkung:
#   tag    Sonne über 14 Grad, Sonne im Süden (wie die Mittagssonne im Spiel)
#   abend  Sonne unter 14 Grad, Sonne im Westen (morgens spiegelt das Spiel nach Osten)
#   trueb  zusätzlich, wenn die Sonne kaum durchkommt (für Wolken- und Regentage)
#   nacht  Sternenhimmel (nach Ansicht eingeteilt, siehe NACHT): ersetzt nachts den
#          gezeichneten Himmel; der Mond wird wie die Sonne zugemalt
# Ausgabe: sky/<name>.hdr (verlustfrei lauflängenkodiert) und sky/skies.json mit
# Maßstab und Helligkeit je Bild.
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make_sky import prepare, read_hdr, write_hdr  # noqa: E402

# Sterne sichtbar, Sonne unter dem Horizont (Poly Haven belichtet jedes Bild auf
# mittlere Helligkeit, darum lässt sich Nacht nicht an der Helligkeit erkennen)
NACHT = {"qwantani_night_puresky", "qwantani_moonrise_puresky", "qwantani_moon_noon_puresky", "kloppenheim_02_puresky"}

src, dst = sys.argv[1], sys.argv[2]
os.makedirs(os.path.join(dst, "sky"), exist_ok=True)
out = []
for f in sorted(os.listdir(src)):
    if not f.endswith(".hdr"):
        continue
    name = f.replace("_2k.hdr", "").replace(".hdr", "")
    raw = read_hdr(os.path.join(src, f))
    # erst Sonnenhöhe bestimmen (bestimmt die Zielrichtung)
    _, _, elev, _, _, _ = prepare(raw.copy(), 0, 1)
    kind = "nacht" if name in NACHT else "tag" if elev >= 14 else "abend"
    tx, tz = (0.0, 1.0) if kind == "tag" else (-1.0, 0.35)
    img, scale, elev, r0, mid, peak = prepare(raw, tx, tz)
    # gespeichert wird linear / Maßstab: dann ist der Himmel im Mittel < 1, Wolkenspitzen > 1
    write_hdr(os.path.join(dst, "sky", name + ".hdr"), (img / scale).astype(np.float32))
    overcast = kind != "nacht" and peak < 40  # Sonne kaum heller als der Himmel
    e = {"id": name, "file": f"sky/{name}.hdr", "kind": kind, "elev": round(elev, 1), "mid": round(mid, 4), "peak": round(peak, 1), "trueb": bool(overcast), "w": int(img.shape[1]), "h": int(img.shape[0])}
    out.append(e)
    print(json.dumps(e), flush=True)
with open(os.path.join(dst, "sky", "skies.json"), "w") as fo:
    json.dump({"quelle": "Poly Haven (polyhaven.com), CC0", "skies": out}, fo, indent=1)
print(len(out), "Himmel")
