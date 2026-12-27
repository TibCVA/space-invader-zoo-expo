"""Les seize matières des lieux de la carte, rangées dans deux planches (couleur, relief).

    python3 matieres.py <dossier du MegaKit> <dossier Poly Haven>

Sources, toutes CC0 : « Medieval Village MegaKit » de Quaternius (textures peintes à la main)
et Poly Haven (ardoise, chaume, planches, écorce, roche, lin, bardeaux). Les photos de Poly Haven
passent au pinceau : on les aplatit, puis on repeint leurs arêtes, pour qu'elles tiennent
à côté des dessins du kit.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

COUCHES = ['pierre', 'moellon', 'brique', 'enduit', 'bois', 'tuile', 'ardoise', 'chaume', 'fer', 'roche', 'ecorce', 'planche', 'etoffe', 'feuille', 'bardeau', 'verre']
SORTIE = Path(__file__).resolve().parents[2] / 'apps/client/public/modeles'
T = 1024


def lire(f, mode='RGB'):
    return Image.open(f).convert(mode).resize((T, T), Image.LANCZOS)


def tab(im):
    return np.asarray(im).astype(np.float32) / 255


def kit(d, nom, rug=None, orm=False, teinte=1.0):
    c = tab(lire(d / f'T_{nom}_BaseColor.png')) * teinte
    n = d / f'T_{nom}_Normal.png'
    n = tab(lire(n)) if n.exists() else None
    f = d / f'T_{nom}_{"ORM" if orm else "Roughness"}.png'
    r = tab(lire(f))[..., 1 if orm else 0] if f.exists() else np.full((T, T), 0.8, np.float32)
    return c, n, r


def vieillir(m):
    """La tuile du kit est neuve et sa mousse fluo : on la cuit, on la salit."""
    c, n, r = m
    vert = np.clip((c[..., 1] - c[..., 0]) * 6 + 0.6, 0, 1)[..., None] * (c[..., 1:2] > c[..., 0:1] * 0.72)
    g = (c @ np.array([0.3, 0.59, 0.11], np.float32))[..., None]
    c = (g + (c - g) * 0.72) * np.array([0.95, 0.93, 0.9], np.float32)
    return np.clip(c * (1 - vert) + np.array([0.3, 0.33, 0.17], np.float32) * vert, 0, 1), n, r


def photo(d, nom, sature=1.0, teinte=(1, 1, 1), clair=1.0, pinceau=1.0, relief=1.0):
    im = lire(d / f'{nom}_diff.jpg')
    a = tab(im)
    m = tab(im.filter(ImageFilter.MedianFilter(9)))
    a = a * (1 - 0.7 * pinceau) + m * 0.7 * pinceau
    g = a @ np.array([0.3, 0.59, 0.11], np.float32)
    a = g[..., None] + (a - g[..., None]) * sature
    n = tab(lire(d / f'{nom}_nor_gl.jpg'))
    # le pinceau : clair sur l'arête qui regarde le ciel, sombre dessous
    ny = tab(Image.fromarray((n[..., 1] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6)))
    a *= 1 + np.clip((ny - ny.mean()) * 2.4, -0.45, 0.6)[..., None] * pinceau
    a *= np.array(teinte, np.float32) * clair
    n[..., :2] = (n[..., :2] - 0.5) * relief + 0.5
    return np.clip(a, 0, 1), n, tab(lire(d / f'{nom}_rough.jpg', 'L'))


def verre():
    """Un vitrail de campagne : losanges ambrés sous plomb. La nuit, c'est lui qui brille."""
    im = Image.new('RGB', (T, T))
    d = ImageDraw.Draw(im)
    g = np.random.default_rng(7)
    p = T // 4
    for i in range(-1, 9):
        for j in range(-1, 9):
            x, y = i * p / 1 + (p / 2 if j % 2 else 0), j * p / 2
            c = 0.72 + g.random() * 0.28
            d.polygon([(x, y - p / 2), (x + p / 2, y), (x, y + p / 2), (x - p / 2, y)], fill=tuple(int(v * c) for v in (255, 226, 170)), outline=(22, 20, 24), width=13)
    return tab(im.filter(ImageFilter.GaussianBlur(1.2))), None, np.full((T, T), 0.28, np.float32)


def feuille(d, nature):
    """Quatre grappes : lierre, chêne, érable, sapin. Blanches, le modèle les teinte."""
    o = Image.new('RGBA', (T, T), (255, 255, 255, 0))
    h = T // 2
    lierre = Image.open(d / 'T_VineLeaf_png.png').convert('RGBA').resize((h, h), Image.LANCZOS)
    o.paste(lierre, (0, 0))
    for (x, y), f in {(h, 0): 'NormalTree_Leaves.png', (0, h): 'MapleTree_Leaves.png', (h, h): 'PineTree_Leaves.png'}.items():
        trouve = [p for p in nature.rglob(f)] if nature else []
        if trouve:
            im = Image.open(trouve[0]).convert('RGBA').resize((h - 8, h - 8), Image.LANCZOS)
            g = np.asarray(im).astype(np.float32)
            l = g[..., :3].mean(-1)
            l = l / max(1, np.percentile(l[g[..., 3] > 128], 92)) * 235
            g[..., :3] = np.clip(l, 60, 255)[..., None]
            o.paste(Image.fromarray(g.astype(np.uint8)), (x + 4, y + 4))
    a = tab(o)
    return a, None, np.full((T, T), 0.75, np.float32)


def main(megakit, polyhaven, nature=None):
    k, p = Path(megakit), Path(polyhaven)
    m = {
        'pierre': kit(k, 'RockTrim', orm=True), 'moellon': kit(k, 'UnevenBrick'), 'brique': kit(k, 'Brick'), 'enduit': kit(k, 'Plaster', orm=True),
        'bois': kit(k, 'WoodTrim'), 'tuile': vieillir(kit(k, 'RoundTiles')), 'fer': kit(k, 'MetalOrnaments'),
        'ardoise': photo(p, 'grey_roof_tiles_02', 0.9, (0.78, 0.86, 1.02), 0.82), 'chaume': photo(p, 'thatch_roof_angled', 0.5, (1.34, 1.16, 0.8), 1.6),
        'roche': photo(p, 'rock_face_03', 0.18, (0.98, 1, 1.03), 1.15, 0.8, 1.2), 'ecorce': photo(p, 'pine_bark', 0.45, (1, 0.92, 0.8), 1.15),
        'planche': photo(p, 'old_planks_02', 1.1, (1.12, 0.98, 0.82), 1.35, 0.7), 'etoffe': photo(p, 'rough_linen', 0, (1, 1, 1), 1.35, 0.3),
        'bardeau': photo(p, 'roof_slates_02', 0.8, (1, 0.97, 0.9), 0.95, 0.8), 'feuille': feuille(k, Path(nature) if nature else None), 'verre': verre(),
    }
    SORTIE.mkdir(parents=True, exist_ok=True)
    for t, nom in ((1024, 'fine'), (512, 'simple')):
        coul, rel = Image.new('RGBA', (t * 4, t * 4)), Image.new('RGB', (t * 4, t * 4))
        for i, c in enumerate(COUCHES):
            a, n, r = m[c]
            if a.shape[-1] == 3:
                a = np.concatenate([a, np.ones((T, T, 1), np.float32)], -1)
            n = n if n is not None else np.dstack([np.full((T, T), 0.5), np.full((T, T), 0.5), np.ones((T, T))]).astype(np.float32)
            xy = (i % 4 * t, i // 4 * t)
            coul.paste(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((t, t), Image.LANCZOS), xy)
            rel.paste(Image.fromarray((np.clip(np.dstack([n[..., 0], n[..., 1], r]), 0, 1) * 255).astype(np.uint8)).resize((t, t), Image.LANCZOS), xy)
        coul.save(SORTIE / f'matieres-{nom}.webp', quality=84, method=6, alpha_quality=90)
        rel.save(SORTIE / f'reliefs-{nom}.webp', quality=82, method=6)
        coul.convert('RGB').resize((1600, 1600)).save('/tmp/matieres.jpg')


if __name__ == '__main__':
    main(*sys.argv[1:])
