"""Volumes indépendants, façonnés dans le repère de pose du jeu."""
from unittest.mock import patch

import numpy as np
from ornements import FICHES, atelier, ouvrage

DESTINATION = atelier.SORTIE / 'refonte' / 'sculptures'
NOMS = frozenset('banque tour-3 auberge ermitage-source ferme-1 fontaine mine granit-atelier-fildor moulin-0 halle-sel'.split())


def finir(o, **options):
    """Cuire les couleurs, les ombres et les patines hors ligne, sans réécrire les fiches."""
    if o.nom not in NOMS or not o.lots:
        raise ValueError(o.nom)
    # Une branche ou une pierre peut sortir de l'emprise de pose. Réduire
    # seulement l'excédent du côté concerné, sans bouger le seuil ni les axes.
    limites = np.array(FICHES[o.nom]['boite']).reshape(2, 3)
    points = np.concatenate([lot['p'] for lot in o.lots])
    if not np.isfinite(points).all():
        raise ValueError(o.nom)
    for signe, bord in zip((-1, 1), limites):
        dehors = (signe*points).max(axis=0) - signe*bord
        for axe in np.flatnonzero(dehors > 0):
            distance = signe*bord[axe]
            marge = .18*distance
            for lot in o.lots:
                p = lot['p'][:, axe]
                p -= signe*np.maximum(0, signe*p-distance+marge)*dehors[axe]/(marge+dehors[axe])
    # Même compensation de l'ardoise que dans batiments.ts, avant la
    # conversion en octets. L'eau (16) est calculée par le shader du jeu.
    tons = (.87, 1.02, 1.10) if o.nom.startswith('granit-') else (
        (.58, 1., .73) if o.nom.startswith('ermitage-') else (1.24, 1., .75))
    for lot in o.lots:
        if lot['c'][0] == 6:
            lot['t'][:] = lot['t'][:, 1:2] * np.square(tons)
    with patch.object(atelier, 'SORTIE', DESTINATION), patch.object(atelier, 'inscrire', lambda n, f: print(n, f)):
        o.finir(**dict(dict(mousse=.26, crasse=.30, ao=.83, rayons=44, decoupe=1.8), **options))


__all__ = ['ouvrage', 'finir', 'FICHES']
