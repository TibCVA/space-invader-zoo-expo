#!/usr/bin/env python3
"""Met les deux vues de la Cour des Fades au format du jeu (docs/reference/vague5/cite-fades*.webp).

    python tools/cite_fades.py
    python outils-3d/panoramas.py apps/client/public/img/cites fades && python outils-3d/masques.py apps/client/public/img/cites fades

Une grotte n'a ni aube ni crépuscule : une seule peinture par sens. Celle en hauteur est
peinte plus courte qu'un téléphone : la roche noire du haut et du bas se prolonge sous
les bandeaux de l'écran. Celle en largeur est plus carrée qu'un écran d'ordinateur : les
parois se prolongent dans l'ombre, à gauche et à droite (1920 × 1080).
"""
import os

import numpy as np
from PIL import Image
from scipy import ndimage as nd

RACINE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SOURCES, SORTIE = f'{RACINE}/docs/reference/vague5', f'{RACINE}/apps/client/public/img/cites'
HAUT, BAS = 76, 208
COTE, SEUIL = 192, 56


def prolonger(a, n, des=0, ombre=0.72, pas=0.8, vite=0.7):
    """`n` lignes de roche sous l'image : elle se replie, se décale et s'assombrit, pour que le pli ne se voie pas ; `des` : rien n'est repris à gauche de cette colonne."""
    h, w = a.shape[:2]
    y, x = np.mgrid[0:n, 0:w].astype(np.float32)
    k = y / n
    onde = nd.gaussian_filter(np.random.default_rng(5).standard_normal((n, w)), (18, 40))
    onde /= onde.std()
    yy = h - 1 - y * pas - np.abs(onde) * 14 * k
    xx = des + np.abs(x + 150 * k + onde * 22 * k - des)
    xx = w - 1 - np.abs(w - 1 - xx)
    b = np.stack([nd.map_coordinates(a[..., i], [yy, xx], order=1, mode='mirror') for i in range(3)], -1)
    return b * (1 - ombre * k[..., None] ** vite)


def main():
    for nom in ('cite-fades', 'cite-fades-portrait'):
        a = np.asarray(Image.open(f'{SOURCES}/{nom}.webp').convert('RGB')).astype(np.float32)
        s = '-portrait' if 'portrait' in nom else ''
        if s:
            a = np.vstack([prolonger(a[::-1], HAUT, 330)[::-1], a, prolonger(a, BAS)])
        else:
            a = np.vstack([a, prolonger(a, SEUIL, ombre=0.4)])
            t = a.transpose(1, 0, 2)
            t = np.vstack([prolonger(t[::-1], COTE, ombre=0.95, pas=0.5, vite=0.42)[::-1], t, prolonger(t, COTE, ombre=0.95, pas=0.5, vite=0.42)])
            a = t.transpose(1, 0, 2)
        im = Image.fromarray(np.clip(a, 0, 255).round().astype(np.uint8))
        f = f'{SORTIE}/fades-midi{s}.webp'
        im.save(f, quality=80, method=6)
        print(os.path.basename(f), im.size, f'{os.path.getsize(f) / 1024:.0f} Ko')


if __name__ == '__main__':
    main()
