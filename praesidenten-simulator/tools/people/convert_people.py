#!/usr/bin/env python3
"""Rocketbox-Figuren (MIT) -> kleine GLB-Dateien fuer den Praesidenten-Simulator.

- laedt je Figur FBX + Texturen (raw.githubusercontent.com), wandelt mit FBX2glTF um
- Texturen: Farbe 512 (Gesichter der Spielfiguren 1024), Normalen halb so gross, WebP
- Haut-Erkennung je Ecke (_SKIN) fuer Gesichtstausch und Hautton-Angleich
- Geometrie mit meshopt gepackt
- Bewegungen: nur Drehungen (keine Laengen), ohne Gesichtsknochen, Vorwaertsweg entfernt
- schreibt people.json (Figuren + Bewegungen)

Ultra-Fassung (ultra=<Ordner>): zusaetzlich die Bilder jeder Figur in Originalgroesse
(bis 2048 Pixel) fuer das Ultra-Paket; das Spiel tauscht sie bei Figuren in der Naehe ein.

Aufruf: python3 -I convert_people.py <Rocketbox-Teilklon> <Download-Ordner> <Ausgabe-Ordner>
        [nur=Name,Name] [ultra=<Ordner>] [man=<people.json>] [nurultra] [nurbewegung] [nurfiguren]
Werkzeuge (FBX2glTF, gltf-transform) liegen unter tools/people/node_modules oder PEOPLE_TOOLS.
"""
import json, os, subprocess, sys, shutil, struct, colorsys, urllib.request, time
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from skinmap import read_acc, sample, skin_like  # noqa: E402

CLONE, DL, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
ONLY, ULTRA, MAN, ULTRA_ONLY, ANIM_ONLY, AV_ONLY = None, None, None, False, False, False
for a in sys.argv[4:]:
    if a.startswith("nur="):
        ONLY = set(a[4:].split(","))
    elif a.startswith("ultra="):
        ULTRA = a[6:]
    elif a.startswith("man="):
        MAN = a[4:]
    elif a == "nurultra":
        ULTRA_ONLY = True
    elif a == "nurbewegung":
        ANIM_ONLY = True
    elif a == "nurfiguren":
        AV_ONLY = True
HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = os.environ.get("PEOPLE_TOOLS", HERE)
FBX2GLTF = os.path.join(TOOLS, "node_modules/fbx2gltf/bin/Linux/FBX2glTF")
GT = os.path.join(TOOLS, "node_modules/.bin/gltf-transform")
RAW = "https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/"

# Name: (Gruppe, Geschlecht, Kategorien, Gesicht-HD)
CAST = {
    # Buero / Anzug
    "Business_Male_01": ("Professions", "m", "buero abend", True),
    "Business_Male_02": ("Professions", "m", "buero", True),
    "Business_Male_03": ("Professions", "m", "buero", False),
    "Business_Male_04": ("Professions", "m", "senior hemd", False),
    "Business_Male_05": ("Professions", "m", "buero luxus", True),
    "Business_Male_06": ("Professions", "m", "hemd", False),
    "Business_Female_01": ("Professions", "w", "buero", True),
    "Business_Female_02": ("Professions", "w", "senior buero luxus", False),
    "Business_Female_03": ("Professions", "w", "buero luxus", False),
    "Business_Female_04": ("Professions", "w", "buero", True),
    # Freizeit
    "Male_Adult_01": ("Adults", "m", "freizeit sommer", False),
    "Male_Adult_03": ("Adults", "m", "senior hemd", False),
    "Male_Adult_04": ("Adults", "m", "freizeit", True),
    "Male_Adult_05": ("Adults", "m", "senior tracht", False),
    "Male_Adult_07": ("Adults", "m", "hemd", False),
    "Male_Adult_08": ("Adults", "m", "freizeit hemd", True),
    "Male_Adult_10": ("Adults", "m", "sport jung", False),
    "Male_Adult_11": ("Adults", "m", "freizeit", False),
    "Male_Adult_12": ("Adults", "m", "freizeit", True),
    "Male_Adult_13": ("Adults", "m", "freizeit", False),
    "Male_Adult_14": ("Adults", "m", "senior freizeit", False),
    "Male_Adult_16": ("Adults", "m", "freizeit jung", True),
    "Male_Adult_17": ("Adults", "m", "freizeit sport jung", True),
    "Male_Adult_20": ("Adults", "m", "kapuze jung", False),
    "Female_Adult_01": ("Adults", "w", "freizeit", True),
    "Female_Adult_03": ("Adults", "w", "freizeit sommer", True),
    "Female_Adult_05": ("Adults", "w", "hemd", True),
    "Female_Adult_06": ("Adults", "w", "freizeit", False),
    "Female_Adult_07": ("Adults", "w", "freizeit", False),
    "Female_Adult_09": ("Adults", "w", "senior hemd", False),
    "Female_Adult_11": ("Adults", "w", "tracht freizeit", False),
    "Female_Adult_12": ("Adults", "w", "kapuze freizeit jung", True),
    "Female_Adult_13": ("Adults", "w", "hemd", False),
    "Female_Adult_15": ("Adults", "w", "hemd", True),
    "Female_Adult_17": ("Adults", "w", "freizeit sommer jung", False),
    "Female_Party_02": ("Adults", "w", "abend freizeit", True),
    # Berufe
    "Construction_Male_02": ("Professions", "m", "arbeit senior", False),
    "Construction_Male_07": ("Professions", "m", "arbeit", False),
    "Construction_Female_01": ("Professions", "w", "arbeit", False),
    "Medical_Male_03": ("Professions", "m", "arzt senior", False),
    "Medical_Female_01": ("Professions", "w", "pflege", False),
    "Medical_Female_02": ("Professions", "w", "arzt", False),
    "Police_Male_03": ("Professions", "m", "polizei", False),
    "Security_Male_01": ("Professions", "m", "sicherheit senior", False),
    "Chef_Female_01": ("Professions", "w", "koch", False),
    "Sports_Female_02": ("Professions", "w", "sport", False),
    "Wood_Male_01": ("Professions", "m", "freizeit arbeit", False),
    # Version 2.0: alle uebrigen Rocketbox-Figuren
    "Male_Adult_02": ("Adults", "m", "freizeit", True),
    "Male_Adult_06": ("Adults", "m", "freizeit", True),
    "Male_Adult_09": ("Adults", "m", "freizeit", True),
    "Male_Adult_15": ("Adults", "m", "freizeit", True),
    "Male_Adult_18": ("Adults", "m", "kapuze freizeit jung", False),
    "Male_Adult_19": ("Adults", "m", "freizeit", True),
    "Male_Adult_21": ("Adults", "m", "freizeit", True),
    "Female_Adult_02": ("Adults", "w", "freizeit", True),
    "Female_Adult_04": ("Adults", "w", "freizeit", True),
    "Female_Adult_08": ("Adults", "w", "freizeit", True),
    "Female_Adult_10": ("Adults", "w", "freizeit", False),
    "Female_Adult_14": ("Adults", "w", "freizeit", True),
    "Female_Adult_16": ("Adults", "w", "freizeit", False),
    "Female_Party_01": ("Adults", "w", "abend", True),
    "Business_Male_07": ("Professions", "m", "hemd senior", True),
    "Construction_Male_01": ("Professions", "m", "werkstatt", False),
    "Construction_Male_03": ("Professions", "m", "arbeit", False),
    "Construction_Male_04": ("Professions", "m", "arbeit", False),
    "Construction_Male_05": ("Professions", "m", "arbeit", False),
    "Construction_Male_06": ("Professions", "m", "arbeit", False),
    "Construction_Male_08": ("Professions", "m", "arbeit", False),
    "Delivery_Male_01": ("Professions", "m", "lieferung arbeit", False),
    "Gardener_Male_01": ("Professions", "m", "garten arbeit", False),
    "Fire_Male_01": ("Professions", "m", "feuerwehr", False),
    "Fire_Male_02": ("Professions", "m", "feuerwehr", False),
    "Fire_Male_03": ("Professions", "m", "feuerwehr", False),
    "Fire_Male_04": ("Professions", "m", "feuerwehr", False),
    "Fire_Male_05": ("Professions", "m", "feuerwehr", False),
    "Fire_Male_06": ("Professions", "m", "feuerwehr", False),
    "Fire_Male_07": ("Professions", "m", "feuerwehr", False),
    "Fire_Female_01": ("Professions", "w", "feuerwehr", False),
    "Fire_Female_02": ("Professions", "w", "feuerwehr", False),
    "Fire_Female_03": ("Professions", "w", "feuerwehr", False),
    "Medical_Male_01": ("Professions", "m", "arzt", False),
    "Medical_Male_02": ("Professions", "m", "pflege rettung", False),
    "Medical_Male_04": ("Professions", "m", "arzt pflege", False),
    "Medical_Male_05": ("Professions", "m", "pflege", False),
    "Medical_Female_03": ("Professions", "w", "pflege rettung", False),
    "Military_Male_01": ("Professions", "m", "militaer", False),
    "Military_Male_02": ("Professions", "m", "militaer", False),
    "Military_Male_03": ("Professions", "m", "militaer", False),
    "Military_Male_04": ("Professions", "m", "militaer", False),
    "Military_Male_05": ("Professions", "m", "militaer", False),
    "Military_Male_06": ("Professions", "m", "militaer", False),
    "Military_Female_01": ("Professions", "w", "militaer", False),
    "Military_Female_02": ("Professions", "w", "militaer", False),
    "Pilot_Male_01": ("Professions", "m", "pilot fahrer", False),
    "Pilot_Male_02": ("Professions", "m", "pilot fahrer", False),
    "Pilot_Male_03": ("Professions", "m", "pilot fahrer", False),
    "Pilot_Female_01": ("Professions", "w", "pilot fahrer", False),
    "Pilot_Female_02": ("Professions", "w", "pilot fahrer", False),
    "Police_Male_01": ("Professions", "m", "polizei", False),
    "Police_Male_02": ("Professions", "m", "einsatz", False),
    "Police_Male_04": ("Professions", "m", "sicherheit", False),
    "Police_Male_05": ("Professions", "m", "polizei", False),
    "Police_Male_06": ("Professions", "m", "polizei", False),
    "Police_Male_07": ("Professions", "m", "polizei", False),
    "Police_Female_01": ("Professions", "w", "einsatz", False),
    "Security_Female_01": ("Professions", "w", "sicherheit", False),
    "Sports_Male_01": ("Professions", "m", "strand", False),
    "Sports_Male_02": ("Professions", "m", "sport", False),
    "Sports_Male_03": ("Professions", "m", "sport", False),
    "Sports_Male_04": ("Professions", "m", "sport", False),
    "Sports_Female_01": ("Professions", "w", "strand", False),
    # Kinder
    "Male_Child_01": ("Children", "m", "kind", True),
    "Male_Child_02": ("Children", "m", "kind", True),
    "Female_Child_01": ("Children", "w", "kind", True),
    "Female_Child_02": ("Children", "w", "kind", False),
}

S, X = "all_animations_max_motextr_static/", "all_animations_max_motextr_xy/"
# Name im Spiel: Datei
ANIMS = {
    "m_idle": S + "m_idle_neutral_01", "f_idle": S + "f_idle_neutral_02", "m_idle2": S + "m_idle_neutral_02",
    "m_walk": X + "m_walk_neutral_01", "f_walk": X + "f_walk_neutral_01",
    "m_walk_slow": X + "m_walk_slow_01", "f_walk_slow": X + "f_walk_slow_01",
    "m_run": X + "m_run_neutral_01", "f_run": X + "f_run_neutral_01",
    "m_sit": S + "m_sit_chair_idle_neutral_01", "f_sit": S + "f_sit_chair_idle_neutral_01",
    "m_trolley": S + "m_trolley_idle", "f_trolley": S + "f_trolley_idle",
    "m_work": S + "m_work_mid", "f_work": S + "f_work_mid",
    "m_cheer": S + "m_cheer_01", "f_cheer": S + "f_cheer_01",
    "m_clap": S + "m_claphands_01", "f_clap": S + "f_claphands_01",
    "m_wave": S + "m_wave_01", "f_wave": S + "f_wave_01",
    "m_talk": S + "m_gestic_talk_neutral_01", "f_talk": S + "f_gestic_talk_neutral_01",
    "m_angry": "all_animations_max_motextr_xyz/m_gestic_talk_angry_01", "f_angry": S + "f_gestic_talk_angry_01",
    # Version 2.0: Abwechslung (jede Person bekommt fest eine Variante) und neue Taetigkeiten
    "f_idle2": S + "f_idle_neutral_03",
    "m_idle_look": S + "m_idle_look_around_01", "f_idle_look": S + "f_idle_look_around_01",
    "m_idle_wait": S + "m_idle_waiting_01", "f_idle_wait": S + "f_idle_waiting_01",
    "m_idle_breathe": S + "m_idle_breathe_01", "f_idle_breathe": S + "f_idle_breathe_01",
    "m_idle_scratch": S + "m_idle_scratch_head_01", "f_idle_hair": S + "f_idle_touch_hair_01",
    "m_phone": S + "m_cell_phone_textmessage", "f_phone": S + "f_cell_phone_textmessage",
    "m_walk2": X + "m_walk_neutral_02", "f_walk2": X + "f_walk_neutral_02",
    "m_stroll": X + "m_walk_stroll_01", "f_stroll": X + "f_walk_stroll_01",
    "m_walk_fast": X + "m_walk_fast_01", "f_walk_fast": X + "f_walk_fast_01",
    "m_run2": X + "m_run_slow_01", "f_run2": X + "f_run_slow_01",
    "m_talk2": S + "m_gestic_talk_neutral_02", "f_talk2": S + "f_gestic_talk_neutral_02",
    "m_talk3": S + "m_gestic_talk_relaxed_01", "f_talk3": S + "f_gestic_talk_relaxed_01",
    "m_listen": S + "m_gestic_listen_neutral_01", "f_listen": S + "f_gestic_listen_neutral_01",
    "m_listen2": S + "m_gestic_listen_accept_01", "f_listen2": S + "f_gestic_listen_accept_01",
    "m_cheer2": S + "m_cheer_03", "f_cheer2": S + "f_cheer_02",
    "m_cheer3": S + "m_cheer_04", "f_cheer3": S + "f_cheer_03",
    "m_clap2": S + "m_claphands_02", "f_clap2": S + "f_claphands_02",
    "m_sit2": S + "m_sit_chair_idle_relaxed_01", "f_sit2": S + "f_sit_chair_idle_relaxed_01",
    "m_sit3": S + "m_sit_chair_idle_look_around", "f_sit3": S + "f_sit_chair_idle_look_around",
    "m_dance": S + "m_dancing_neutral", "f_dance": S + "f_dancing_neutral",
    "m_dance2": S + "m_dancing_cool", "f_dance2": S + "f_dancing_cool",
    "m_laugh": S + "m_gestic_laugh_low", "f_laugh": S + "f_gestic_laugh_low",
    "m_shrug": S + "m_gestic_shrug_01", "f_shrug": S + "f_gestic_shrug_01",
}
# Hautton von Hand, wo die Messung danebenliegt (siehe Porträts bild_*.jpg)
TONE_FIX = {"Business_Female_01": "mittel", "Male_Adult_04": "dunkel"}
FACE = ("Jaw", "Mouth", "Caninus", "Nose", "Eyebrow", "Cheek", "Lip", "Masseter", "Eye", "Tongue")

os.makedirs(OUT, exist_ok=True)
WORK = os.path.join(DL, "_work")
os.makedirs(WORK, exist_ok=True)
MAN = MAN or os.path.join(OUT, "people.json")
manifest = json.load(open(MAN)) if os.path.exists(MAN) else {"avatars": {}, "clips": {}}


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        print(r.stdout[-2000:], r.stderr[-2000:])
        raise SystemExit("Fehler: " + " ".join(cmd[:3]))
    return r.stdout


def ls_tree(path):
    r = subprocess.run(["git", "-C", CLONE, "ls-tree", "--name-only", "HEAD", path + "/"], capture_output=True, text=True)
    return [l for l in r.stdout.splitlines() if l]


def fetch(rel):
    dst = os.path.join(DL, rel)
    if os.path.exists(dst) and os.path.getsize(dst) > 0:
        return dst
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    url = RAW + urllib.request.quote(rel)
    for k in range(4):
        try:
            with urllib.request.urlopen(url, timeout=120) as r, open(dst + ".part", "wb") as f:
                shutil.copyfileobj(r, f)
            os.replace(dst + ".part", dst)
            return dst
        except Exception as e:  # Netzfehler: kurz warten, nochmal
            print("  Download-Fehler", rel, e)
            time.sleep(2 + 3 * k)
    raise SystemExit("Download fehlgeschlagen: " + rel)


def save_img(src, dst, size, alpha=False, q=82):
    im = Image.open(src).convert("RGBA" if alpha else "RGB")
    if im.size[0] != size:
        im = im.resize((size, size), Image.LANCZOS)
    im.save(dst, "WEBP", quality=q, method=6)


def save_ultra(src, dst, alpha=False, q=90):
    """Originalbild (hoechstens 2048 Pixel), fuer das Ultra-Paket"""
    im = Image.open(src).convert("RGBA" if alpha else "RGB")
    w, h = im.size
    if max(w, h) > 2048:
        k = 2048 / max(w, h)
        im = im.resize((round(w * k), round(h * k)), Image.LANCZOS)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    im.save(dst, "WEBP", quality=q, method=5)
    return im.size[0]


def save_rough(src, dst, base):
    """Glanz-Karte (hell = glaenzend) -> Rauheit im gruenen Kanal (three.js), Mittelwert = bisherige Rauheit"""
    im = Image.open(src).convert("L")
    if max(im.size) > 1024:
        im = im.resize((1024, round(im.size[1] * 1024 / im.size[0])), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32) / 255.0
    r = np.clip(base + (a.mean() - a) * 0.9, 0.18, 0.95)
    g = (r * 255 + 0.5).astype(np.uint8)
    out = np.stack([g, g, g], -1)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    Image.fromarray(out, "RGB").save(dst, "WEBP", quality=88, method=5)
    return im.size[0]


def add_accessor(g, buf, arr, ctype, atype, normalized=False):
    """haengt ein Feld an den Puffer an und gibt den Index des neuen Accessors zurueck"""
    while len(buf) % 4:
        buf.extend(b"\0")
    off = len(buf)
    raw = arr.tobytes()
    buf.extend(raw)
    g["bufferViews"].append({"buffer": 0, "byteOffset": off, "byteLength": len(raw)})
    acc = {"bufferView": len(g["bufferViews"]) - 1, "componentType": ctype, "count": int(arr.shape[0]), "type": atype}
    if normalized:
        acc["normalized"] = True
    g["accessors"].append(acc)
    return len(g["accessors"]) - 1


def convert_avatar(name, group, sex, cats, hd):
    base_rel = f"Assets/Avatars/{group}/{name}"
    files = ls_tree(base_rel + "/Textures")
    tex = {os.path.basename(f) for f in files if f.endswith(".tga")}
    fbx = fetch(f"{base_rel}/Export/{name}.fbx")
    tdir = os.path.dirname(fetch(sorted(f for f in files if f.endswith(".tga"))[0]))
    for f in files:
        if f.endswith(".tga"):
            fetch(f)
    d = os.path.join(WORK, name)
    shutil.rmtree(d, ignore_errors=True)
    os.makedirs(d)
    run([FBX2GLTF, "-i", fbx, "-o", os.path.join(d, "m")])
    gpath = os.path.join(d, "m_out", "m.gltf")
    g = json.load(open(gpath))
    # Kinder-Skelett heisst "Bip02 ...": gleiche Namen wie bei Erwachsenen, damit Bewegungen passen
    for nd in g["nodes"]:
        if nd.get("name", "").startswith("Bip02"):
            nd["name"] = "Bip01" + nd["name"][5:]
    # Kopf-Varianten ("f110_A_head" mit Texturen "f110_head_color_a.tga") auf das uebliche Schema bringen
    import re
    for mt in g["materials"]:
        m = re.match(r"^([a-z]+\d+)_([A-Z])_(\w+)$", mt["name"])
        if not m:
            continue
        pre, var, part = m.groups()
        mt["name"] = pre + "_" + part
        for kind in ("color", "normal", "specular"):
            src = os.path.join(tdir, f"{pre}_{part}_{kind}_{var.lower()}.tga")
            dst = os.path.join(tdir, f"{pre}_{part}_{kind}.tga")
            if os.path.exists(src) and not os.path.exists(dst):
                shutil.copyfile(src, dst)
        print("  Kopf-Variante", m.group(0), "->", mt["name"], flush=True)
    # Bilder mit Varianten-Endung (z. B. "sm004_body_color_acu.tga" = Tarnfarbe, "_blue" =
    # blaue Kittel): eine Variante als Standardbild nehmen
    have = sorted(os.listdir(tdir))
    for mt in g["materials"]:
        for kind in ("color", "normal", "specular"):
            want = f"{mt['name']}_{kind}.tga"
            if want in have:
                continue
            alt = [f for f in have if f.startswith(f"{mt['name']}_{kind}_") and f.endswith(".tga")]
            if alt:
                shutil.copyfile(os.path.join(tdir, alt[0]), os.path.join(tdir, want))
                have.append(want)
                print("  Variante", alt[0], "->", want, flush=True)
    # Figur aus einem Stueck (ein Bild fuer alles, z. B. Female_Adult_16): als "body" fuehren;
    # solche Figuren sind nur Passanten und bekommen nie ein fremdes Gesicht (solo)
    solo = False
    for mt in g["materials"]:
        if "_" not in mt["name"]:
            for kind in ("color", "normal", "specular"):
                src = os.path.join(tdir, f"{mt['name']}_{kind}.tga")
                if os.path.exists(src):
                    shutil.copyfile(src, os.path.join(tdir, f"{mt['name']}_body_{kind}.tga"))
            mt["name"] += "_body"
            solo = True
    bin_path = os.path.join(d, "m_out", g["buffers"][0]["uri"])
    buf = bytearray(open(bin_path, "rb").read())

    # ---- Haut-Erkennung ----
    joints = g["skins"][0]["joints"]
    names = [g["nodes"][j]["name"] for j in joints]
    cheek = np.array([("Cheek" in n or "Masseter" in n or "MNose" in n) for n in names])
    prims = []
    for m in g["meshes"]:
        for p in m["primitives"]:
            mat = g["materials"][p["material"]]["name"]
            prims.append((mat, p))
    imgs = {}
    cols = {}
    head_mat = None
    for mat, p in prims:
        key = mat.split("_", 1)[1]
        f = os.path.join(tdir, mat + "_color.tga")
        if key in ("body", "head") and os.path.exists(f):
            imgs[mat] = np.asarray(Image.open(f).convert("RGB"))
            uv = read_acc(g, buf, p["attributes"]["TEXCOORD_0"]).astype(np.float64)
            cols[mat] = sample(imgs[mat], uv)
        if key == "head" or (solo and key == "body"):
            head_mat = (mat, p)
    mat, p = head_mat
    J = read_acc(g, buf, p["attributes"]["JOINTS_0"]).astype(int)
    W = read_acc(g, buf, p["attributes"]["WEIGHTS_0"]).astype(np.float64)
    sel = (W * cheek[J]).sum(1) > 0.25
    if sel.sum() < 20:  # ohne Gesichtsknochen: alles, was am Kopf haengt
        headb = np.array([n.endswith("Head") for n in names])
        sel = (W * headb[J]).sum(1) > 0.5
    c = cols[mat][sel]
    hsv = np.array([colorsys.rgb_to_hsv(*x) for x in c])
    ok = ((hsv[:, 0] < 50 / 360) | (hsv[:, 0] > 340 / 360)) & (hsv[:, 1] > 0.12) & (hsv[:, 1] < 0.8) & (hsv[:, 2] > 0.1)
    ref = np.median(c[ok], 0) if ok.sum() > 20 else np.median(c, 0)
    for mat, p in prims:
        if mat in cols:
            flags = (skin_like(cols[mat], ref) * 255).astype(np.uint8).reshape(-1, 1)
            p["attributes"]["_SKIN"] = add_accessor(g, buf, flags, 5121, "SCALAR", True)
    open(bin_path, "wb").write(buf)
    g["buffers"][0]["byteLength"] = len(buf)

    # ---- Groesse, Huefthoehe ----
    pos_max = 0.0
    for mat, p in prims:
        a = g["accessors"][p["attributes"]["POSITION"]]
        # Netz ist um -90 Grad um X gedreht: lokale Z-Achse = Hoehe
        pos_max = max(pos_max, a["max"][2])
    hip = next(n for n in g["nodes"] if n.get("name") == "Bip01")["translation"][1]

    # ---- Texturen ----
    images, textures = [], []

    def add_image(fname):
        images.append({"uri": fname, "mimeType": "image/webp"})
        textures.append({"extensions": {"EXT_texture_webp": {"source": len(images) - 1}}, "sampler": 0})
        return len(textures) - 1

    ul = {}
    for mt in g["materials"]:
        mname = mt["name"]
        key = mname.split("_", 1)[1]
        pbr = mt.setdefault("pbrMetallicRoughness", {})
        pbr["metallicFactor"] = 0.0
        size = 1024 if (hd and key == "head") else 512
        alpha_src = None
        if key == "opacity":
            alpha_src = os.path.join(tdir, mname + "_color.tga")
        elif not os.path.exists(os.path.join(tdir, mname + "_color.tga")):
            alpha_src = os.path.join(tdir, mname + "_opacity_color.tga")
        if alpha_src and not os.path.exists(alpha_src):
            # Tippfehler in den Originaldateien (z. B. "equpiment"): aehnlichsten Dateinamen nehmen
            import difflib
            have = [f for f in os.listdir(tdir) if f.endswith("_color.tga")]
            near = difflib.get_close_matches(os.path.basename(alpha_src), have, n=1, cutoff=0.6)
            print("  Ersatz-Textur", os.path.basename(alpha_src), "->", near, flush=True)
            alpha_src = os.path.join(tdir, near[0]) if near else None
        if alpha_src:
            out = mname + "_color.webp"
            if ULTRA:
                ul[mname] = {"color": save_ultra(alpha_src, os.path.join(ULTRA, name, out), alpha=True)}
            if ULTRA_ONLY:
                continue
            save_img(alpha_src, os.path.join(d, "m_out", out), 512, alpha=True, q=85)
            pbr["baseColorTexture"] = {"index": add_image(out)}
            pbr["roughnessFactor"] = 0.75
            mt["alphaMode"] = "MASK"
            mt["alphaCutoff"] = 0.35
            mt["doubleSided"] = True
            mt.pop("normalTexture", None)
        else:
            col, nor = mname + "_color", mname + "_normal"
            if ULTRA:
                ul[mname] = {"color": save_ultra(os.path.join(tdir, col + ".tga"), os.path.join(ULTRA, name, col + ".webp"))}
                if os.path.exists(os.path.join(tdir, nor + ".tga")):
                    ul[mname]["normal"] = save_ultra(os.path.join(tdir, nor + ".tga"), os.path.join(ULTRA, name, nor + ".webp"), q=92)
                spec = os.path.join(tdir, mname + "_specular.tga")
                if os.path.exists(spec):
                    ul[mname]["rough"] = save_rough(spec, os.path.join(ULTRA, name, mname + "_rough.webp"), 0.62 if key == "body" else 0.5)
            if ULTRA_ONLY:
                continue
            save_img(os.path.join(tdir, col + ".tga"), os.path.join(d, "m_out", col + ".webp"), size)
            pbr["baseColorTexture"] = {"index": add_image(col + ".webp")}
            if os.path.exists(os.path.join(tdir, nor + ".tga")):
                save_img(os.path.join(tdir, nor + ".tga"), os.path.join(d, "m_out", nor + ".webp"), size // 2, q=88)
                mt["normalTexture"] = {"index": add_image(nor + ".webp"), "scale": 1.0}
            else:
                mt.pop("normalTexture", None)
            pbr["roughnessFactor"] = 0.62 if key == "body" else 0.5
        pbr["baseColorFactor"] = [1, 1, 1, 1]
        for k in ("emissiveFactor", "emissiveTexture", "extras"):
            mt.pop(k, None)
    if ULTRA:
        kb = sum(os.path.getsize(os.path.join(ULTRA, name, f)) for f in os.listdir(os.path.join(ULTRA, name))) // 1024
        json.dump({"mats": ul, "kb": kb}, open(os.path.join(ULTRA, name + ".json"), "w"))
        print(f"  Ultra {name}: {kb} KB", flush=True)
    if ULTRA_ONLY:
        return
    g["images"] = images
    g["textures"] = textures
    g["samplers"] = [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}]
    g.setdefault("extensionsUsed", [])
    g.setdefault("extensionsRequired", [])
    for e in ("EXT_texture_webp",):
        if e not in g["extensionsUsed"]:
            g["extensionsUsed"].append(e)
        if e not in g["extensionsRequired"]:
            g["extensionsRequired"].append(e)
    lum = float(0.2126 * ref[0] + 0.7152 * ref[1] + 0.0722 * ref[2])
    tone = "hell" if lum > 0.5 else ("mittel" if lum > 0.33 else "dunkel")
    # Messung trifft bei manchen Gesichtern Make-up/Licht statt Haut: Augenmaß aus den Porträts
    tone = TONE_FIX.get(name, tone)
    g["scenes"][0]["extras"] = {"skin": [round(float(x), 4) for x in ref]}
    json.dump(g, open(gpath, "w"))
    tmp = os.path.join(d, "t.glb")
    run([GT, "copy", gpath, tmp])
    run([GT, "meshopt", tmp, os.path.join(OUT, name + ".glb"), "--level", "medium"])
    kb = os.path.getsize(os.path.join(OUT, name + ".glb")) // 1024
    manifest["avatars"][name] = {
        "sex": sex, "cats": cats.split(), "hd": hd, "skin": [round(float(x), 4) for x in ref], "tone": tone,
        "height": round(pos_max, 3), "hip": round(hip, 4), "kid": "kind" in cats.split(), "kb": kb,
    }
    if solo:
        manifest["avatars"][name]["solo"] = True
    print(f"Figur {name}: {kb} KB, Haut {tone} {np.round(ref * 255)}, Groesse {pos_max:.2f} m", flush=True)


def convert_anim(key, rel):
    fbx = fetch(f"Assets/Animations/{rel}.max.fbx")
    d = os.path.join(WORK, "anim_" + key)
    shutil.rmtree(d, ignore_errors=True)
    os.makedirs(d)
    run([FBX2GLTF, "--anim-framerate", "bake30", "-i", fbx, "-o", os.path.join(d, "a")])
    gpath = os.path.join(d, "a_out", "a.gltf")
    g = json.load(open(gpath))
    buf = bytearray(open(os.path.join(d, "a_out", g["buffers"][0]["uri"]), "rb").read())
    an = g["animations"][0]
    keep, travel, hip_y, dur = [], 0.0, None, 0.0
    for ch in an["channels"]:
        n = g["nodes"][ch["target"]["node"]].get("name", "")
        path = ch["target"]["path"]
        if n.startswith("MotionExtraction") or n == "Bip01 Footsteps":
            continue
        if any(f in n for f in FACE):
            continue
        if path == "translation" and n != "Bip01":
            continue
        if path == "scale":
            continue
        smp = an["samplers"][ch["sampler"]]
        dur = max(dur, g["accessors"][smp["input"]]["max"][0])
        if n == "Bip01" and path == "translation":
            acc = g["accessors"][smp["output"]]
            v = read_acc(g, buf, smp["output"]).astype(np.float32).copy()
            hip_y = float(np.median(v[:, 1]))
            # Vorwaertsweg (x oder z) entfernen: das Spiel bewegt die Figur selbst
            for ax in (0, 2):
                dist = abs(float(v[-1, ax] - v[0, ax]))
                if dist > 0.2:
                    travel = max(travel, dist)
                    v[:, ax] = v[0, ax]
            # ruhiger Stand: seitliches Pendeln bleibt, Startpunkt auf 0
            v[:, 0] -= v[0, 0]
            v[:, 2] -= v[0, 2]
            bv = g["bufferViews"][acc["bufferView"]]
            off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
            buf[off:off + v.nbytes] = v.tobytes()
            acc["min"] = v.min(0).tolist()
            acc["max"] = v.max(0).tolist()
        keep.append(ch)
    an["channels"] = keep
    an["name"] = key
    open(os.path.join(d, "a_out", g["buffers"][0]["uri"]), "wb").write(buf)
    json.dump(g, open(gpath, "w"))
    tmp = os.path.join(d, "t.glb")
    run([GT, "copy", gpath, tmp])
    run([GT, "prune", tmp, tmp])
    run([GT, "resample", tmp, tmp, "--tolerance", "0.0004"])
    run([GT, "meshopt", tmp, os.path.join(OUT, "anim_" + key + ".glb"), "--level", "medium"])
    kb = os.path.getsize(os.path.join(OUT, "anim_" + key + ".glb")) // 1024
    speed = travel / dur if dur else 0
    manifest["clips"][key] = {"dur": round(dur, 3), "speed": round(speed, 3), "hip": round(hip_y or 0, 4), "kb": kb}
    print(f"Bewegung {key}: {kb} KB, {dur:.1f} s, {speed:.2f} m/s", flush=True)


def save():
    json.dump(manifest, open(MAN, "w"), indent=1, ensure_ascii=False)


if __name__ == "__main__":
    for name, (group, sex, cats, hd) in CAST.items():
        if ONLY and name not in ONLY or ANIM_ONLY:
            continue
        convert_avatar(name, group, sex, cats, hd)
        save()
        # Platz sparen: Rohdaten der Figur wieder loeschen
        shutil.rmtree(os.path.join(DL, "Assets", "Avatars", group, name), ignore_errors=True)
        shutil.rmtree(os.path.join(WORK, name), ignore_errors=True)
    for key, rel in ANIMS.items():
        if ONLY and key not in ONLY or AV_ONLY or ULTRA_ONLY:
            continue
        convert_anim(key, rel)
        save()
    print("fertig", flush=True)
