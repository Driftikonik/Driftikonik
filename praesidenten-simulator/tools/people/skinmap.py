"""Haut-Erkennung je Ecke einer Rocketbox-Figur (FBX2glTF-Ausgabe).

analyze(gltf_path, tex_dir) -> {material: flags(np.uint8 je Ecke)}, ref (sRGB 0..1)
"""
import json, os, colorsys
import numpy as np
from PIL import Image

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}
HEADISH = None


def read_acc(g, buf, i):
    a = g["accessors"][i]
    bv = g["bufferViews"][a["bufferView"]]
    n, dt = NC[a["type"]], CT[a["componentType"]]
    off = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
    stride = bv.get("byteStride", 0)
    item = np.dtype(dt).itemsize * n
    if stride and stride != item:
        raw = np.frombuffer(buf, np.uint8, a["count"] * stride, off).reshape(a["count"], stride)[:, :item]
        arr = np.frombuffer(raw.tobytes(), dt).reshape(a["count"], n)
    else:
        arr = np.frombuffer(buf, dt, a["count"] * n, off).reshape(a["count"], n)
    return arr


def sample(img, uv):
    h, w = img.shape[:2]
    x = np.clip((uv[:, 0] % 1.0) * w, 0, w - 1).astype(int)
    y = np.clip((uv[:, 1] % 1.0) * h, 0, h - 1).astype(int)
    acc = np.zeros((len(uv), 3))
    for dx in (-2, 0, 2):
        for dy in (-2, 0, 2):
            acc += img[np.clip(y + dy, 0, h - 1), np.clip(x + dx, 0, w - 1), :3]
    return acc / 9.0 / 255.0


def skin_like(c, ref, tol=0.09):
    s = c.sum(1) + 1e-6
    rs = ref.sum() + 1e-6
    dch = np.abs(c[:, 0] / s - ref[0] / rs) + np.abs(c[:, 1] / s - ref[1] / rs)
    ratio = (s / 3) / (rs / 3)
    return (dch < tol) & (ratio > 0.3) & (ratio < 2.2)


def analyze(gltf_path, tex_dir, debug=None):
    g = json.load(open(gltf_path))
    buf = open(os.path.join(os.path.dirname(gltf_path), g["buffers"][0]["uri"]), "rb").read()
    joints = g["skins"][0]["joints"]
    names = [g["nodes"][j]["name"] for j in joints]
    bodyish = np.array([("Spine" in n or "Clavicle" in n or "Pelvis" in n or "UpperArm" in n or n == "Bip01") for n in names])
    headbone = np.array([n == "Bip01 Head" for n in names])
    cheek = np.array([("Cheek" in n or "Masseter" in n or "MNose" in n) for n in names])
    prims = {}
    for m in g["meshes"]:
        for p in m["primitives"]:
            mat = g["materials"][p["material"]]["name"]
            key = mat.split("_", 1)[1]
            uv = read_acc(g, buf, p["attributes"]["TEXCOORD_0"]).astype(np.float64)
            J = read_acc(g, buf, p["attributes"]["JOINTS_0"]).astype(int)
            W = read_acc(g, buf, p["attributes"]["WEIGHTS_0"]).astype(np.float64)
            headness = 1 - (W * bodyish[J]).sum(1)
            onhead = (W * headbone[J]).sum(1)
            prims[mat] = dict(key=key, uv=uv, headness=headness, onhead=onhead, cheek=(W * cheek[J]).sum(1))
    imgs = {}
    for mat, P in prims.items():
        f = os.path.join(tex_dir, mat + "_color.tga")
        if P["key"] in ("body", "head") and os.path.exists(f):
            imgs[mat] = np.asarray(Image.open(f).convert("RGB"))
            P["col"] = sample(imgs[mat], P["uv"])
    head = next(m for m, P in prims.items() if P["key"] == "head")
    H = prims[head]
    sel = H["cheek"] > 0.25
    c = H["col"][sel]
    hsv = np.array([colorsys.rgb_to_hsv(*x) for x in c])
    ok = (((hsv[:, 0] < 50 / 360) | (hsv[:, 0] > 340 / 360)) & (hsv[:, 1] > 0.12) & (hsv[:, 1] < 0.8) & (hsv[:, 2] > 0.1))
    ref = np.median(c[ok], 0) if ok.sum() > 20 else np.median(c, 0)
    flags = {}
    for mat, P in prims.items():
        if "col" in P:
            flags[mat] = skin_like(P["col"], ref).astype(np.uint8)
    if debug:
        for mat, img in imgs.items():
            im = Image.fromarray(img).resize((512, 512))
            from PIL import ImageDraw
            d = ImageDraw.Draw(im)
            for (u, v), f in zip(prims[mat]["uv"], flags[mat]):
                x, y = (u % 1) * 512, (v % 1) * 512
                d.rectangle([x - 1, y - 1, x + 1, y + 1], fill=(0, 255, 0) if f else (255, 0, 0))
            im.save(f"{debug}_{prims[mat]['key']}.jpg", quality=80)
    return flags, ref, prims


if __name__ == "__main__":
    import sys
    fl, ref, pr = analyze(sys.argv[1], sys.argv[2], sys.argv[3])
    print("ref", (ref * 255).round(), {k: int(v.sum()) for k, v in fl.items()}, {k: len(v) for k, v in fl.items()})
