"""Comparer les surfaces des dix volumes livrés à celles de la première refonte.

Aucun dessin ni couleur n'intervient. Huit vues orthographiques plongeantes,
même grille dans le repère des deux modèles, sans décor, ombres ni stock.
"""
import numpy as np

from coulisses import lire, atelier
from sculpture import NOMS, FICHES, DESTINATION


def mesures(nom):
    fichier = nom + '.bin'
    contexte = 'reprises' if nom in ('auberge', 'moulin-0') else 'bati'
    base = atelier.SORTIE
    p, i, _, _ = lire(base / fichier)
    q, j, _, _ = lire(DESTINATION.parent / contexte / fichier)
    r, k, mat, _ = lire(DESTINATION / fichier)
    assert mat[:, 0].max() <= 16
    mini, maxi = np.array(FICHES[nom]['boite']).reshape(2, 3)
    assert (r.min(axis=0) >= mini-.003).all() and (r.max(axis=0) <= maxi+.003).all()
    pieces = [(np.vstack((p, q)), np.vstack((i, j+len(p)))), (r, k)]
    # La roue conserve sa vitesse et son axe. Comparer les deux à l'arrêt.
    for mobile, x, y, z, *_ in FICHES[nom].get('mobiles', []):
        for dossier in (base, DESTINATION.parent / 'bati'):
            roue, faces, _, _ = lire(dossier / (mobile + '.bin'))
            pieces = [(np.vstack((p, roue+[x, y, z])), np.vstack((i, faces+len(p)))) for p, i in pieces]
    anciens, neufs = (atelier.Rayons(*v) for v in pieces)
    cote = max(maxi-mini)
    centre = (mini+maxi)/2
    axe = np.arange(-.90, .90, 1/60)*cote
    grille = np.stack(np.meshgrid(axe, axe), axis=-1).reshape((-1, 2))
    total = ecart = surface = 0
    for cap in range(0, 360, 45):
        cadre = atelier.matrice(tour=(-42, cap, 0))[:3, :3]
        origine = centre + grille@cadre[:, :2].T + 2*cote*cadre[:, 2]
        direction = np.tile(-cadre[:, 2], (len(origine), 1))
        a, b = (t.toucher(origine, direction) for t in (anciens, neufs))
        touches = np.minimum(a, b) < 4*cote
        total += touches.sum()
        ecart += (touches & (np.maximum(a, b) >= 4*cote)).sum()
        surface += (touches & (np.abs(a-b) > cote/20)).sum()
    return len(i)+len(j), len(k), (DESTINATION / fichier).stat().st_size, 100*ecart/total, 100*surface/total


if __name__ == '__main__':
    print('Bâtiment                Ancien     Neuf   Octets  Contour  Profondeur')
    for nom in sorted(NOMS):
        avant, apres, octets, contour, volume = mesures(nom)
        print(f'{nom:22} {avant:7} {apres:8} {octets:8}  {contour:5.1f} %  {volume:5.1f} %')
