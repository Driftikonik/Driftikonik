#!/usr/bin/env python3
# Himmelsbild für das Spiel aus einem Poly-Haven-HDR (CC0) machen.
#
#   python3 -I tools/sky/make_sky.py <eingabe.hdr> <ausgabe.jpg> [breite] [x,z]
#
# Schritte:
#  1. Radiance-HDR (RGBE, RLE) lesen
#  2. hellsten Punkt (Sonne) finden, die Sonnenscheibe weich zumalen (das Spiel
#     zeichnet seine eigene, wandernde Sonne) und den Schein drumherum abflachen
#  3. so drehen, dass die Sonne des Bildes in Richtung x,z steht (Tag: Süden wie die
#     Mittagssonne im Spiel, Abend: Westen); Wolken sind dann richtig beleuchtet
#  4. nur den Himmel über dem Horizont behalten (plus 6 Grad Rand)
#  5. linear → durch Maßstab teilen → sRGB → JPG
# Ausgegeben wird außerdem eine JSON-Zeile mit Maßstab und Sonnenhöhe.
import json
import math
import sys

import numpy as np
from PIL import Image


def read_hdr(path):
    with open(path, "rb") as f:
        data = f.read()
    pos = 0
    # Kopfzeilen bis zur Leerzeile, dann Auflösungszeile
    while True:
        end = data.index(b"\n", pos)
        line = data[pos:end]
        pos = end + 1
        if line.strip() == b"":
            break
    end = data.index(b"\n", pos)
    res = data[pos:end].split()
    pos = end + 1
    if res[0] != b"-Y" or res[2] != b"+X":
        raise SystemExit("Unbekannte Ausrichtung: " + repr(res))
    h, w = int(res[1]), int(res[3])
    out = np.zeros((h, w, 4), np.uint8)
    buf = memoryview(data)
    for y in range(h):
        if buf[pos] != 2 or buf[pos + 1] != 2 or (buf[pos + 2] << 8 | buf[pos + 3]) != w:
            raise SystemExit("Nur neues RLE-Format wird unterstützt")
        pos += 4
        for c in range(4):
            x = 0
            row = out[y, :, c]
            while x < w:
                n = buf[pos]
                pos += 1
                if n > 128:
                    n -= 128
                    row[x : x + n] = buf[pos]
                    pos += 1
                else:
                    row[x : x + n] = np.frombuffer(buf[pos : pos + n], np.uint8)
                    pos += n
                x += n
    e = out[:, :, 3].astype(np.int32)
    f = np.where(e > 0, np.ldexp(1.0, e - 136), 0.0).astype(np.float32)
    return out[:, :, :3].astype(np.float32) * f[:, :, None]


def lum(img):
    return img[..., 0] * 0.2126 + img[..., 1] * 0.7152 + img[..., 2] * 0.0722


def main():
    src, dst = sys.argv[1], sys.argv[2]
    width = int(sys.argv[3]) if len(sys.argv) > 3 else 2048
    # Zielrichtung der Bild-Sonne in der Spielwelt (x, z): Tag Süden (Mittagssonne), Abend Westen
    tx, tz = (float(v) for v in (sys.argv[4].split(",") if len(sys.argv) > 4 else ("0", "1")))
    img, scale, elev, r0, mid, peak = prepare(read_hdr(src), tx, tz)
    rows, w = img.shape[0], img.shape[1]
    srgb = np.clip(img / scale, 0, 1)
    srgb = np.where(srgb <= 0.0031308, srgb * 12.92, 1.055 * np.power(srgb, 1 / 2.4) - 0.055)
    out = Image.fromarray((srgb * 255 + 0.5).astype(np.uint8), "RGB")
    out = out.resize((width, int(round(rows * width / w))), Image.LANCZOS)
    out.save(dst, quality=88, optimize=True, progressive=True)
    print(json.dumps({"file": dst.split("/")[-1], "scale": round(scale, 4), "sunElev": round(elev, 1), "discDeg": r0, "mid": round(mid, 4), "horizonDeg": 6, "size": out.size}))


def _rle_row(v):
    """Eine Bildzeile eines Kanals im Radiance-Lauflängenformat (wie read_hdr es liest)."""
    out = bytearray()
    n = len(v)
    # Grenzen der Läufe gleicher Werte
    cut = np.flatnonzero(np.diff(v)) + 1
    starts = np.concatenate(([0], cut))
    lens = np.diff(np.concatenate((starts, [n])))
    lit = []  # gesammelte Einzelwerte
    def flush():
        i = 0
        while i < len(lit):
            k = min(128, len(lit) - i)
            out.append(k)
            out.extend(lit[i : i + k])
            i += k
        lit.clear()
    for s0, ln in zip(starts.tolist(), lens.tolist()):
        if ln >= 3:
            flush()
            val = int(v[s0])
            while ln > 0:
                k = min(127, ln)
                if k < 3:  # Rest zu kurz für einen Lauf
                    lit.extend([val] * k)
                else:
                    out.append(128 + k)
                    out.append(val)
                ln -= k
        else:
            lit.extend(v[s0 : s0 + ln].tolist())
    flush()
    return bytes(out)


def write_hdr(path, img, rle=True):
    """Radiance-HDR (RGBE) schreiben (liest three.js RGBELoader). rle: verlustfrei mit
    Lauflängen-Kodierung je Zeile und Kanal – dieselben Werte, meist halb so groß."""
    h, w, _ = img.shape
    m = img.max(axis=2)
    e = np.zeros((h, w), np.int32)
    ok = m > 1e-32
    mant, ex = np.frexp(m[ok])
    e[ok] = ex
    f = np.zeros((h, w), np.float32)
    f[ok] = 256.0 / np.ldexp(1.0, ex)
    rgbe = np.zeros((h, w, 4), np.uint8)
    rgbe[..., :3] = np.clip(img * f[..., None], 0, 255).astype(np.uint8)
    rgbe[..., 3] = np.where(ok, e + 128, 0).astype(np.uint8)
    with open(path, "wb") as fo:
        fo.write(b"#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n")
        fo.write(("-Y %d +X %d\n" % (h, w)).encode())
        if not rle or not (8 <= w < 32768):
            fo.write(rgbe.tobytes())
            return
        for y in range(h):
            fo.write(bytes((2, 2, w >> 8, w & 255)))
            for c in range(4):
                fo.write(_rle_row(rgbe[y, :, c]))


def prepare(img, tx, tz):
    """Sonne zumalen, Glanz abflachen, drehen, auf Himmel beschneiden.
    Liefert (Bild linear, Maßstab, Sonnenhöhe, Scheibenradius, Mittelhelligkeit, Sonnen-Spitze)."""
    h, w, _ = img.shape
    L = lum(img)
    # Sonne: hellster Punkt in der oberen Hälfte
    sy, sx = np.unravel_index(np.argmax(L[: h // 2]), (h // 2, w))
    elev = 90 - (sy + 0.5) / h * 180
    # Sonnen-Spitze im Verhältnis zum Himmel (klein = bedeckt, Sonne kaum zu sehen)
    peak = float(L[sy, sx]) / max(float(np.median(L[: h // 2])), 1e-6)
    # Winkelabstand jedes Pixels zur Sonne
    th = (np.arange(h) + 0.5) / h * math.pi
    ph = (np.arange(w) + 0.5) / w * 2 * math.pi
    TH, PH = np.meshgrid(th, ph, indexing="ij")
    st, sp = TH[sy, sx], PH[sy, sx]
    cosd = np.sin(TH) * np.sin(st) * np.cos(PH - sp) + np.cos(TH) * np.cos(st)
    ang = np.degrees(np.arccos(np.clip(cosd, -1, 1)))
    # Nur die Sonnenscheibe mit Kranz zumalen (wo es mehr als 6x heller als der Himmel ist),
    # den weiteren Schein weich abflachen; Wolkenstruktur bleibt erhalten.
    sky_med = float(np.median(L[: h // 2]))
    r0 = 0.5
    while r0 < 12:
        ring = (ang > r0) & (ang < r0 + 0.5)
        if np.median(L[ring]) < sky_med * 6:
            break
        r0 += 0.5
    r0 += 1.0
    mask = ang < r0
    ys, xs = np.where(mask)
    y0, y1 = max(0, ys.min() - 2), min(h, ys.max() + 3)
    x0, x1 = max(0, xs.min() - 2), min(w, xs.max() + 3)
    win = img[y0:y1, x0:x1].copy()
    m = mask[y0:y1, x0:x1]
    edge = (~m) & (np.roll(m, 1, 0) | np.roll(m, -1, 0) | np.roll(m, 1, 1) | np.roll(m, -1, 1))
    win[m] = win[edge].mean(axis=0)
    # Glättung: bei 4K doppelt so viele Pixel je Grad, also viermal so viele Durchgänge
    for _ in range(max(800, int(800 * (w / 2048) ** 2))):
        avg = (np.roll(win, 1, 0) + np.roll(win, -1, 0) + np.roll(win, 1, 1) + np.roll(win, -1, 1)) / 4
        win[m] = avg[m]
    blend = np.clip((ang[y0:y1, x0:x1] - r0) / 1.5 + 1, 0, 1)[..., None]
    img[y0:y1, x0:x1] = win * (1 - blend) + img[y0:y1, x0:x1] * blend
    # weiches Knie: alles über dem 99,5-%-Wert wird sanft zusammengedrückt
    L = lum(img)
    knee = float(np.percentile(L[: h // 2], 99.5))
    over = np.maximum(L - knee, 0)
    k = np.where(L > knee, (knee + over / (1 + over / knee)) / np.maximum(L, 1e-6), 1.0)
    img *= k[..., None]
    # drehen: Sonnen-Azimut → Zielrichtung im Spiel (three.js-equirect: u = atan2(z, x)/2π + 0.5)
    u_t = math.atan2(tz, tx) / (2 * math.pi) + 0.5
    shift = int(round((u_t - (sx + 0.5) / w) * w)) % w
    img = np.roll(img, shift, axis=1)
    # nur Himmel: oben bis 6 Grad unter den Horizont
    rows = int(round(h * (90 + 6) / 180))
    img = img[:rows]
    L = lum(img)
    scale = float(np.percentile(L[: h // 2], 99.7)) * 1.15
    # mittlere Himmelshelligkeit in 30–60 Grad Höhe (zum Abgleich im Spiel)
    band = L[int(h * 30 / 180) : int(h * 60 / 180)]
    return img, scale, elev, r0, float(np.median(band)) / scale, peak


if __name__ == "__main__":
    main()
