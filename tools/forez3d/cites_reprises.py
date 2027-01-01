"""Reprises des cités sur la carte, à partir des tracés de lieux_cites et lieux_villes.

    OPENBLAS_NUM_THREADS=1 python tools/forez3d/cites_reprises.py
    OPENBLAS_NUM_THREADS=1 python tools/forez3d/cites_reprises.py --masques > /tmp/masques.json

Seuls les tirages de refonte/reprises sont écrits. Le second appel recalcule
les faces cachées du Granit pour ces tirages et émet le JSON sur la sortie standard.
"""
import json
import sys
from math import atan2, cos, degrees, pi, tan
from unittest.mock import patch

import cites
import coulisses
import courtine
import ornements


DESTINATION = ornements.DESTINATION.parent / 'reprises'
GRANIT = ('granit-enceinte-2', 'granit-enceinte-3', 'granit-enceinte-4',
          'granit-enceinte-5', 'granit-donjon')
ERMITAGE = ('ermitage-enceinte-3', 'ermitage-enceinte-4', 'ermitage-donjon', 'ermitage-capitole')


def rempart():
    # Les angles des longs pans sont scellés dans les tours. Leur occlusion,
    # interpolée sur toute la face, noircissait même les pierres à l'air libre.
    # La nouvelle cuisson garde les creux sans charbonner le pied des murs.
    def cuire(o, **options):
        ornements.livrer(o, ao=.4, portee=1.18, crasse=.22, **options)

    with patch.object(courtine, 'finir', cuire), patch.object(courtine, 'BLEU', 0xB6B5BC):
        courtine.rempart()


def tours(o):
    # Une seule lucarne par cône. Son seuil mord dans le deuxième pan
    # de la poivrière entre 13 et 52 % de hauteur (atelier.poivriere).
    def lucarne(r, h, n, k):
        rayon = r * cos(pi/n) * (.8 - (.22-.13)/.39*.38)
        cites.lucarne(o, (0, h*.22, rayon+.009), k)

    if o.nom == 'granit-enceinte-3':
        for x, z in cites.COINS:
            # Tourner la baie vers le milieu d'une facette du décagone.
            angle = 18 + 36*round((degrees(atan2(x, z))-18)/36)
            with o.repere((x*1.06, 3.86 if z > 0 else 4.16, z*1.06), angle):
                lucarne(.98*1.2*1.02, 2, 10, .48)
    elif o.nom == 'granit-enceinte-4':
        with o.repere((4.35, 5.5, -4.45), 15):
            lucarne(1.36, 2.6, 12, .534)
    else:
        # Le toit du donjon est carré. Garde uniquement la baie de façade.
        cites.lucarne(o, (0, 8.72, .894), .568)


def galeries(o):
    # Le pont et la barbacane restent identiques. Placer les fentes du
    # hourd chacune entre deux potelets de la charpente de granit_enceinte_5.
    with patch.object(cites, 'TRACE', ()):
        cites.chateau_granit(o)
    for a, b in zip(cites.TRACE[1:-2], cites.TRACE[2:-1]):
        (x, z), t, longueur = cites.pan_de(a, b)
        with o.repere((x, 0, z), t):
            n = max(3, round((longueur-1.5)/1.1)) - 1
            for i in range(n):
                dx = (longueur-1.7)*((i+.5)/n-.5)
                cites.bloc(o, .138, .33, .055, 'uni', 0x523D32, (dx, 1.965, .691))
                cites.bloc(o, .286, .07, .107, 'bois', cites.CHENE, (dx, 1.904, .719))


def nervures(o, rayon, h, n, belvedere=False):
    """Bandes d'or pliées à cheval sur les arêtes réelles des poivrières."""
    # Rayons de la couverture, sans le retrait de l'ancien filet.
    if belvedere:
        r, decalage = .92*1.62, -18
    elif o.nom == 'ermitage-enceinte-4':
        r, n, decalage = 1.25*1.62, 5, 0
    elif o.nom == 'ermitage-donjon':
        r, decalage = 2, 0
    else:
        r, decalage = (.82 if rayon > 1 else .62)*1.45, 0
    # Deux pans par côte. La demi-largeur se réduit près de l'épi.
    # Les bords pénètrent de 5 mm dans la couverture, le pli reste saillant.
    sommets, faces = [], []
    for j, (u, v, largeur) in enumerate(((.96, .026, .058), (.8, .13, .067),
                                          (.42, .52, .057), (.03, 1, .017))):
        l = largeur*min(1.28, r/1.42)
        z = r*u - l*tan(pi/(n*2)) - .005
        sommets.extend([(-l, h*v, z), (0, h*v, r*u+.53*l), (l, h*v, z)])
        if j:
            for a in (3*j-3, 3*j-2):
                faces.extend([(a, a+1, a+3), (a+1, a+4, a+3)])
    for i in range(n):
        o.brut(sommets, faces, 'or', 0xDFA956, tour=decalage+360*i/n, doux=.25, metal=.48)


def fabriquer(nom):
    with patch.object(ornements, 'DESTINATION', DESTINATION):
        if nom == coulisses.PILOTE:
            return rempart()
        o = ornements.ouvrage(nom)
        if nom == 'granit-enceinte-5':
            galeries(o)
        elif nom in GRANIT:
            with patch.object(cites, 'lucarne', lambda *_: None):
                cites.PIECES[nom](o)
            tours(o)
        elif nom in ERMITAGE:
            with patch.object(cites, 'nervures', nervures):
                cites.PIECES[nom](o)
        else:
            raise ValueError(nom)
        cites.verifier(o)
        ornements.livrer(o, decoupe=5, mousse=.32 if nom in ERMITAGE else .13)


def masques():
    # Le pilote est un volume entier. Les autres sont des compléments au
    # modèle historique, à fusionner dans le même ordre que dans le jeu.
    def assembler(nom):
        if nom == coulisses.PILOTE:
            return (*coulisses.lire(DESTINATION / f'{nom}.bin'), '')
        with patch.object(coulisses, 'DESTINATION', DESTINATION):
            return original(nom)

    original = coulisses.assembler
    with patch.object(coulisses, 'assembler', assembler):
        donnees = {nom: coulisses.table(nom) for nom in GRANIT}
    print(json.dumps(donnees, indent=2))


if __name__ == '__main__':
    if sys.argv[1:] == ['--masques']:
        masques()
    else:
        for cle in sys.argv[1:] or GRANIT + ERMITAGE:
            fabriquer(cle)
