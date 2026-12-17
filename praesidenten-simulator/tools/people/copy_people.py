#!/usr/bin/env python3
"""Fertige Figuren ins Spiel kopieren und je Datei eine Inhalts-Kennung (h) in people.json
schreiben. Das Spiel lädt dann <datei>.glb?h=<kennung>: neue Fassung = neue Adresse, der
Offline-Speicher des Handys liefert also nie eine veraltete Figur.

Aufruf: python3 -I copy_people.py <Ordner mit gekürzten Bewegungen> <praesidenten-simulator/public/assets/people>
"""
import hashlib, json, os, shutil, sys

src, dst = sys.argv[1], sys.argv[2]
os.makedirs(dst, exist_ok=True)
m = json.load(open(os.path.join(src, "people.json")))


def h(f):
    return hashlib.sha1(open(f, "rb").read()).hexdigest()[:8]


for n, a in m["avatars"].items():
    f = os.path.join(src, n + ".glb")
    shutil.copyfile(f, os.path.join(dst, n + ".glb"))
    a["h"] = h(f)
for k, c in m["clips"].items():
    f = os.path.join(src, "anim_" + k + ".glb")
    shutil.copyfile(f, os.path.join(dst, "anim_" + k + ".glb"))
    c["h"] = h(f)
json.dump(m, open(os.path.join(dst, "people.json"), "w"), ensure_ascii=False, separators=(",", ":"))
print(len(m["avatars"]), "Figuren,", len(m["clips"]), "Bewegungen")
