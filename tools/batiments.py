#!/usr/bin/env python3
"""Détoure les bâtiments livrés sur fond magenta (docs/reference/vague5) et les met au gabarit du jeu.

    python tools/batiments.py [demeure-1 …]
    python outils-3d/reliefs.py apps/client/public/img batiments && python tools/batiments.py porte-eau

Une demeure et son agrandissement gardent la même échelle : l'un remplace l'autre au même
endroit. La porte d'eau donne aussi l'enceinte (`enceinte-fades`) et sa tour (`bastion-fades`) :
il lui faut donc son relief, d'où le second passage. Relancer ensuite tools/emprises.py.
"""
import glob
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd

import enceintes
from figures import RACINE, detourer, prolonger, tailler

IMG = f'{RACINE}/apps/client/public/img/batiments'
T, PIED = 512, 497


def dessin(nom, t):
    """Couleur et opacité au gabarit du jeu, `t` points de côté."""
    # les lanternes, les cloches et les fanions pendent parfois à un fil trop fin pour se voir : on les garde
    rgb, al = detourer(nom, {'dessin': nom, 'vague': 5, 'violet': 0.3, 'garde': [(0, 0, 1024, 1024)]})
    al = al * nd.binary_dilation(nd.binary_opening(al > 0.35, iterations=1), iterations=3)
    ys, xs = np.where(al > 0.5)
    x0, x1, y1 = xs.min(), xs.max() + 1, ys.max() + 1
    cadre = ((x0 + x1) / 2 - 512, y1 - 1024 * PIED / T, 1024)
    fin = np.array(tailler(al, cadre, t))
    fin[fin < 0.03] = 0
    couleur = prolonger(tailler(prolonger(rgb, al), cadre, t), fin, 0.9, 0)
    loin = nd.distance_transform_edt(fin < 0.03) > 14
    couleur = np.where(loin[..., None], couleur[fin > 0.9].mean(0), couleur)
    return np.clip(np.dstack([couleur, fin]), 0, 1)


def bati(nom):
    im = Image.fromarray((dessin(nom, T) * 255).round().astype(np.uint8), 'RGBA')
    im.save(f'{IMG}/{nom}.webp', quality=86, method=6, exact=True)
    print(f"{nom:24s} {os.path.getsize(f'{IMG}/{nom}.webp') / 1024:6.1f} Ko")


def enceinte():
    """Deux travées de mur entre trois piliers, et la tour du bout, prises dans la porte d'eau."""
    nom = 'fades-porte-eau'
    c = dessin(nom, 1024)
    c[..., :3] *= c[..., 3:]
    r = Image.open(f'{IMG}/relief/{nom}.webp').convert('RGB').resize((1024, 1024), Image.BICUBIC)
    d = np.dstack([c, np.asarray(r).astype(float)[..., :2] / 255])
    b = enceintes.boucler([enceintes.redresser(d, (158, 520, 313, 576), (158, 722, 313, 798), 146, 172)], 10)
    enceintes.ecrire('enceinte-fades', enceintes.epaissir(b))
    tour = [(738, 640), (770, 610), (838, 520), (900, 590), (942, 632), (926, 700), (926, 836), (958, 920), (944, 956), (880, 988), (826, 1000), (780, 990), (742, 960), (748, 880), (758, 840), (758, 690)]
    x0, y0, x1, y1 = 736, 522, 962, 1000
    t = enceintes.detourer(d, tour, (x0, y0, x1, y1), 1.6)
    t = np.dstack([np.asarray(Image.fromarray(t[..., i].astype(np.float32)).resize((113, 239), Image.BOX)) for i in range(6)])
    enceintes.ecrire('bastion-fades', t)


def main():
    voulus = sys.argv[1:]
    for f in sorted(glob.glob(f'{RACINE}/docs/reference/vague5/fades-*.webp')):
        nom = os.path.basename(f)[:-5]
        if not voulus or nom[6:] in voulus:
            bati(nom)
    if voulus == ['porte-eau']:
        enceinte()


if __name__ == '__main__':
    main()
