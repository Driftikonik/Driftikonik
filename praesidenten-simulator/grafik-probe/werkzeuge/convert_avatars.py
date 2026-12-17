#!/usr/bin/env python3
"""Rocketbox-Figuren (FBX + TGA) -> GLB mit JPG/PNG-Texturen fuer three.js.

Aufruf: python3 convert_avatars.py <rocketbox Assets-Ordner> <Ausgabe-Ordner>
"""
import json, os, subprocess, sys, shutil, glob
from PIL import Image

ASSETS, OUT = sys.argv[1], sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__))
FBX2GLTF = os.path.join(HERE, "node_modules/fbx2gltf/bin/Linux/FBX2glTF")
GT = os.path.join(HERE, "node_modules/.bin/gltf-transform")

# name -> (Ordner, Texturgroesse)
AVATARS = {
    "Business_Male_02": ("Professions", 2048),
    "Business_Male_01": ("Professions", 1024),
    "Business_Male_03": ("Professions", 1024),
    "Business_Female_01": ("Professions", 1024),
    "Business_Female_02": ("Professions", 1024),
    "Male_Adult_08": ("Adults", 1024),
    "Female_Adult_01": ("Adults", 1024),
    "Male_Adult_12": ("Adults", 1024),
    "Police_Male_01": ("Professions", 1024),
}

ANIMS = [
    "all_animations_max_motextr_static/m_idle_neutral_01",
    "all_animations_max_motextr_static/m_idle_neutral_02",
    "all_animations_max_motextr_static/f_idle_neutral_02",
    "all_animations_max_motextr_static/m_gestic_talk_neutral_01",
    "all_animations_max_motextr_static/m_wave_01",
    "all_animations_max_motextr_static/f_wave_01",
    "all_animations_max_motextr_xy/m_walk_neutral_01",
    "all_animations_max_motextr_xy/m_walk_neutral_02",
    "all_animations_max_motextr_xy/m_walk_slow_01",
    "all_animations_max_motextr_xy/f_walk_neutral_01",
    "all_animations_max_motextr_xy/f_walk_neutral_02",
    "all_animations_max_motextr_xy/f_walk_slow_01",
]

os.makedirs(OUT, exist_ok=True)
work = os.path.join(OUT, "_work")
os.makedirs(work, exist_ok=True)


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        print(r.stdout[-2000:], r.stderr[-2000:])
        raise SystemExit("Fehler: " + " ".join(cmd[:3]))
    return r.stdout


def save_tex(src, dst, size, alpha=False):
    im = Image.open(src)
    im = im.convert("RGBA" if alpha else "RGB")
    if im.size[0] != size:
        im = im.resize((size, size), Image.LANCZOS)
    if alpha:
        im.save(dst, optimize=True)
    else:
        im.save(dst, quality=88, optimize=True, progressive=True)


for name, (group, size) in AVATARS.items():
    base = os.path.join(ASSETS, "Avatars", group, name)
    fbx = os.path.join(base, "Export", name + ".fbx")
    tdir = os.path.join(base, "Textures")
    d = os.path.join(work, name)
    shutil.rmtree(d, ignore_errors=True)
    os.makedirs(d)
    run([FBX2GLTF, "-i", fbx, "-o", os.path.join(d, "m")])
    gpath = os.path.join(d, "m_out", "m.gltf")
    g = json.load(open(gpath))
    # Texturen den Materialien zuordnen: <id>_body, <id>_head, <id>_opacity
    images, textures = [], []

    def add_image(fname):
        images.append({"uri": fname})
        textures.append({"source": len(images) - 1, "sampler": 0})
        return len(textures) - 1

    for mat in g["materials"]:
        mname = mat["name"]  # z. B. m008_body
        key = mname.split("_", 1)[1]  # body | head | opacity | glasses | equipment ...
        pbr = mat.setdefault("pbrMetallicRoughness", {})
        pbr["metallicFactor"] = 0.0
        alpha_src = None
        if key == "opacity":
            alpha_src = os.path.join(tdir, mname + "_color.tga")
        elif not os.path.exists(os.path.join(tdir, mname + "_color.tga")):
            alpha_src = os.path.join(tdir, mname + "_opacity_color.tga")
        if alpha_src:
            src = alpha_src
            out = mname + "_color.png"
            save_tex(src, os.path.join(d, "m_out", out), min(size, 1024), alpha=True)
            pbr["baseColorTexture"] = {"index": add_image(out)}
            pbr["roughnessFactor"] = 0.75
            mat["alphaMode"] = "MASK"
            mat["alphaCutoff"] = 0.35
            mat["doubleSided"] = True
            mat.pop("normalTexture", None)
        else:
            col, nor = mname + "_color", mname + "_normal"
            save_tex(os.path.join(tdir, col + ".tga"), os.path.join(d, "m_out", col + ".jpg"), size)
            pbr["baseColorTexture"] = {"index": add_image(col + ".jpg")}
            if os.path.exists(os.path.join(tdir, nor + ".tga")):
                save_tex(os.path.join(tdir, nor + ".tga"), os.path.join(d, "m_out", nor + ".jpg"), size)
                mat["normalTexture"] = {"index": add_image(nor + ".jpg"), "scale": 1.0}
            pbr["roughnessFactor"] = 0.62 if key == "body" else 0.5
        pbr["baseColorFactor"] = [1, 1, 1, 1]
        mat.pop("emissiveFactor", None)
        mat.pop("emissiveTexture", None)
        mat.pop("extras", None)
    g["images"] = images
    g["textures"] = textures
    g["samplers"] = [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}]
    json.dump(g, open(gpath, "w"))
    run([GT, "copy", gpath, os.path.join(OUT, name + ".glb")])
    print("Figur", name, os.path.getsize(os.path.join(OUT, name + ".glb")) // 1024, "KB")

# Animationen: nur Knochen + Spur, ohne Figur
for a in ANIMS:
    fbx = os.path.join(ASSETS, "Animations", a + ".max.fbx")
    nm = os.path.basename(a)
    d = os.path.join(work, "anim_" + nm)
    shutil.rmtree(d, ignore_errors=True)
    os.makedirs(d)
    run([FBX2GLTF, "--anim-framerate", "bake30", "-i", fbx, "-o", os.path.join(d, "a")])
    gpath = os.path.join(d, "a_out", "a.gltf")
    run([GT, "copy", gpath, os.path.join(OUT, "anim_" + nm + ".glb")])
    print("Bewegung", nm, os.path.getsize(os.path.join(OUT, "anim_" + nm + ".glb")) // 1024, "KB")
