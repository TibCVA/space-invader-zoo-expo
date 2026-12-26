"""Empile les sols PBR en deux planches verticales : couleur, et (normale x, normale y, hauteur).
Sources : Poly Haven (CC0). L'ordre des couches est celui de src/carte/sols.ts."""
import sys, os, numpy as np
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
# nom, teinte cible (sRGB moyenne), force de recoloration, contraste
COUCHES = [
    ('leafy_grass', (112, 128, 66), .8, 1.0),
    ('forrest_ground_01', (92, 88, 52), .6, 1.05),
    ('aerial_rocks_02', (132, 132, 112), .74, 1.0),
    ('rock_face_03', (122, 120, 116), .8, 1.1),
    ('rocky_trail', (150, 124, 90), .55, .95),
    ('mossy_cobblestone', (146, 136, 112), .35, 1.0),
    ('mud_forest', (70, 66, 44), .6, 1.1),
    ('withered_grass', (118, 100, 72), .7, 1.1),
]
def ouvre(n, k, T, mode):
    for e in ('jpg', 'png'):
        p = f'{src}/{n}_{k}.{e}'
        if os.path.exists(p):
            im = Image.open(p)
            if im.mode.startswith('I'):
                a = np.array(im).astype(np.float32); im = Image.fromarray((a / a.max() * 255).astype(np.uint8))
            return np.array(im.convert(mode).resize((T, T), Image.LANCZOS)).astype(np.float32)
    raise SystemExit(p)
for T, suf in ((1024, ''), (512, '-m')):
    C, N = [], []
    for n, t, f, c in COUCHES:
        d = ouvre(n, 'd', T, 'RGB'); ao = ouvre(n, 'a', T, 'L')[..., None] / 255
        m = d.mean((0, 1)); lum = d @ [.3, .59, .11]; r = (lum / lum.mean())[..., None]
        teinte = np.array(t, np.float32)
        d = d * (teinte / m) * (1 - f) + teinte * r * f if f < 1 else teinte * r
        d = (d - teinte) * c + teinte
        d *= .55 + .45 * ao
        nn = ouvre(n, 'n', T, 'RGB'); h = ouvre(n, 'h', T, 'L'); lo, hi = np.percentile(h, [1, 99]); h = np.clip((h - lo) / max(hi - lo, 1) * 255, 0, 255)
        C.append(np.clip(d, 0, 255)); N.append(np.dstack([nn[..., 0], nn[..., 1], h]))
    Image.fromarray(np.concatenate(C).astype(np.uint8)).save(f'{dst}/sols-couleur{suf}.webp', quality=84, method=6)
    Image.fromarray(np.concatenate(N).astype(np.uint8)).save(f'{dst}/sols-relief{suf}.webp', quality=86, method=6)
