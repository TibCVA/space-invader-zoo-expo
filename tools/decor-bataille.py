"""Range rochers, pins et arbres morts (Quaternius, CC0) dans un seul fichier pour les champs de bataille.

    python3 tools/decor-bataille.py <dossier assets du kit> apps/client/public/modeles

Écrit `nature.bin` (gzip : en-tête JSON puis tableaux) et `nature.webp` (roche à gauche, ramure de pin à droite).
"""
import gzip
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image

KIT, SORTIE = Path(sys.argv[1]), Path(sys.argv[2])
C = 512
# nom : (parties, hauteur voulue) ; partie = (fichier, sorte) ; sorte 0 roche, 1 écorce, 2 aiguilles
MODELES = {
    **{f"roc-{i}": [(f"Rock_{i}", 0)] for i in range(1, 6)},
    **{f"pin-{i}": [(f"PineTree_{i}_Bark", 1), (f"PineTree_{i}_Leaves", 2)] for i in (1, 2, 3)},
    "mort-1": [("DeadTree_5", 1)],
}


def lire(nom: str):
    b = (KIT / "Models" / f"{nom}.glb").read_bytes()
    n = struct.unpack("<I", b[12:16])[0]
    j = json.loads(b[20:20 + n])
    d = b[28 + n:]

    def tableau(i):
        a = j["accessors"][i]
        v = j["bufferViews"][a["bufferView"]]
        t = {5126: "<f4", 5123: "<u2", 5125: "<u4"}[a["componentType"]]
        k = {"SCALAR": 1, "VEC2": 2, "VEC3": 3}[a["type"]]
        o = v.get("byteOffset", 0) + a.get("byteOffset", 0)
        return np.frombuffer(d, t, a["count"] * k, o).reshape(-1, k)

    p = j["meshes"][0]["primitives"][0]
    at = p["attributes"]
    return tableau(at["POSITION"]), tableau(at["NORMAL"]), tableau(at["TEXCOORD_0"]), tableau(p["indices"]).ravel()


def alleger(p, n, u, i, pas):
    """Fond les sommets d'une même petite case : l'écorce n'a pas besoin de ses rondeurs."""
    c = np.floor(p / pas).astype(np.int64)
    _, premier, vers = np.unique(c, axis=0, return_index=True, return_inverse=True)
    vers = vers.ravel()
    q = np.zeros((len(premier), 3))
    m = np.zeros((len(premier), 3))
    np.add.at(q, vers, p)
    np.add.at(m, vers, n)
    q /= np.bincount(vers)[:, None]
    m /= np.maximum(1e-6, np.linalg.norm(m, axis=1))[:, None]
    t = vers[i.reshape(-1, 3)]
    t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    _, garde = np.unique(np.sort(t, axis=1), axis=0, return_index=True)
    return q, m, u[premier], t[np.sort(garde)].ravel()


fiches, donnees = {}, b""
for nom, parties in MODELES.items():
    P, N, U, I, S = [], [], [], [], []
    base = 0
    for fichier, sorte in parties:
        p, n, u, i = lire(fichier)
        if sorte == 1:
            p, n, u, i = alleger(p, n, u, i, 0.075)
        u = np.array(u, dtype=np.float64)
        if sorte == 0:
            u = np.stack([np.clip(u[:, 0], 0.002, 0.998) * 0.5, np.clip(u[:, 1], 0.002, 0.998)], 1)
        elif sorte == 1:
            u = np.tile([[0.97, 0.97]], (len(u), 1))
        else:
            u = np.stack([0.5 + np.clip(u[:, 0], 0.002, 0.998) * 0.5, np.clip(u[:, 1], 0.002, 0.998)], 1)
        P.append(p), N.append(n), U.append(u), I.append(i.astype(np.int64) + base), S.append(np.full(len(p), sorte))
        base += len(p)
    p, n, u, i, s = np.concatenate(P), np.concatenate(N), np.concatenate(U), np.concatenate(I), np.concatenate(S)
    k = float(np.abs(p).max())
    pos = np.round(p / k * 32767).astype("<i2")
    nor = np.concatenate([np.round(np.clip(n, -1, 1) * 127), s[:, None]], 1).astype("i1")
    toile = np.round(np.clip(u, 0, 1) * 65535).astype("<u2")
    fiches[nom] = {"n": len(p), "i": len(i), "k": round(k, 5), "h": round(float(p[:, 1].max()), 3), "o": len(donnees)}
    pos4 = np.concatenate([pos, np.zeros((len(p), 1), "<i2")], 1)
    bloc = pos4.tobytes() + nor.tobytes() + toile.tobytes() + i.astype("<u2").tobytes()
    donnees += bloc + b"\0" * (-len(bloc) % 8)
    print(nom, len(p), "sommets", len(i) // 3, "triangles")

entete = json.dumps(fiches, separators=(",", ":")).encode()
entete += b" " * (-(len(entete) + 4) % 8)
(SORTIE / "nature.bin").write_bytes(gzip.compress(struct.pack("<I", len(entete)) + entete + donnees, 9, mtime=0))

# la roche du kit est verte et noire : on la ramène au granit blond du Forez
r = np.asarray(Image.open(KIT / "Textures/Rocks.png").convert("RGB").resize((C, C), Image.LANCZOS)).astype(np.float64) / 255
gris = (r @ [0.3, 0.59, 0.11])[..., None]
clair = np.clip((gris - 0.1) / 0.5, 0, 1) ** 0.75
mousse = np.clip((r[..., 1:2] - np.maximum(r[..., 0:1], r[..., 2:3])) * 5, 0, 1)
granit = (0.25 + 0.55 * clair) * np.array([1.0, 0.965, 0.89])
roche = granit * (1 - mousse * 0.75) + (0.12 + 0.5 * clair) * np.array([0.72, 0.8, 0.36]) * mousse * 0.75
a = np.asarray(Image.open(KIT / "Textures/PineTree_Leaves.png").convert("RGBA").resize((C, C), Image.LANCZOS)).astype(np.float64) / 255
vert = a[..., :3] * [0.5, 0.62, 0.42]
vert[a[..., 3] < 0.05] = [0.3, 0.36, 0.14]
toile = np.zeros((C, C * 2, 4))
toile[:, :C, :3], toile[:, :C, 3] = roche, 1
toile[:, C:, :3], toile[:, C:, 3] = vert, a[..., 3]
toile[C - 36:, C * 2 - 64:, :] = [0.33, 0.25, 0.19, 1]
Image.fromarray((np.clip(toile, 0, 1) * 255).astype(np.uint8), "RGBA").save(SORTIE / "nature.webp", quality=86, method=6, exact=True)
for f in ("nature.bin", "nature.webp"):
    print(f, (SORTIE / f).stat().st_size)
