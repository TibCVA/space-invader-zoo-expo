"""Reprises des lieux de la carte, séparées des premiers reliefs de pays.py et maisons.py.

Les dimensions viennent des charpentes et des draps de tools/lieux3d.
Exécuter depuis la racine avec Python et les dépendances de l'atelier des lieux.
Aucune matière extérieure, aucune écriture dans batis.json ni dans refonte/bati.
"""
from math import pi, sin
from unittest.mock import patch

import maisons
import ornements
import pays


def descente(o):
    # La planche fléchée occupe x = −.65 à .88, avec une inclinaison de 3°.
    # Le linteau de chêne reste à nu. Les deux sabots ne coiffent que les étais.
    for s in (-1, 1):
        for h, l, hauteur, ton in ((.054, .608, .378, pays.CENDRE),
                                   (.416, .548, .283, pays.BLOND),
                                   (.668, .575, .112, pays.CENDRE)):
            pays.bloc(o, s*1.415, h, .705, l, hauteur, l, ton, 'appareil', b=.032)
        for h in (.783, 2.328, 2.63):
            x = s*(1.32 + h*.052)
            pays.bloc(o, x, h, .705, .409, .142, .432, pays.FER, 'fer')
            pays.clou(o, x, h+.07, .914, .053, pays.BRONZE)
        pays.lien(o, (s*1.365, 2.09, .727), (s*.676, 2.726, .727), .107, pays.MIEL)
        pays.clou(o, .11+s*.622, 2.99-s*.032, .984, .052, pays.BRONZE)


def sous_rive(o, portee, pente, sommet):
    """Deux planches en onglet sous la couverture, en retrait du bord extérieur.

    sommet est la cote de la sous-face au faîte. La courte portée s'arrête
    avant la courbure de l'égout, la rive ne traverse donc jamais les écailles.
    """
    for s in (-1, 1):
        x, y = s*portee, sommet-portee*pente
        o.prisme([(0, sommet+.04), (x, y+.04), (x, y-.127), (0, sommet-.127)],
                 .147, 'bois_sombre', 0xC39D7A)


def auberge(o):
    # Le faîtage en pierre et les bardeaux appartiennent déjà au toit de l'auberge.
    for x in (-1.4, 0, 1.4):
        pays.jour(o, (x, 2.88, -1.87), 1.23, 180)
    for s in (-1, 1):
        with o.repere((s*2.436, 0, 0), s*90):
            sous_rive(o, 1.883, 2/1.8, 6.31)
            pays.jambage(o, 0, 4.27, -.08, 3.38, .72)
        # Les touffes se logent dans les jardinières au lieu de percer les tuiles.
        pays.bloc(o, s*1.49, 2.83, 2.03, 1.08, .19, .28, pays.CHENE, 'planche', b=.024)
        o.feuillage(.493, .123, .135, 32, .229, 0x8A983C, 0, (s*1.49, 3.033, 2.046))
        for k, ton in enumerate((0xB83D35, 0xDCA544, 0xF1CFAA, 0xD67B37)):
            x = s*1.49 + (k-1.5)*.22
            o.tournage([(.04, 0), (.096, .12), (0, .17)], 'uni', ton, 5, (x, 3.03, 2.06))
    pays.veilleuse(o, -.962, 3.48, 2.153)
    for i in range(6):
        a = (i-2.5)*4/6
        o.prisme([(-.329, 0), (.329, 0), (.314, -.172), (.22, -.264),
                  (0, -.296), (-.22, -.264), (-.314, -.172)],
                 .055, 'etoffe', 0xF3DDB4 if i%2 else 0xB24F42, (a, 2.064, 3.167))
    pays.jambage(o, 0, 2, 3.06, 3.9, .61)


def moulin(o):
    # Le toit de la Durolle conserve son propre faîtage cintré. Aucun changement
    # de l'axe ni de la pièce mobile moulin-0-roue.
    with o.repere((-1.1, 0, -.35)):
        for tour in (0, 180):
            with o.repere((0, 0, 1.546 if tour == 0 else -1.546), tour):
                sous_rive(o, 1.337, 1.35/1.2, 3.89)
                pays.bloc(o, 0, 2.143, -.102, 2.35, .119, .125, pays.CHENE)
                pays.jambage(o, 0, 2.179, -.076, 2.21, .48)
        pays.jour(o, (0, 2.32, -1.42), 1.03, 180)
        pays.jour(o, (-1.23, 1.17, .23), 1.08, -90)


def tour(o):
    # Hourd et contreforts de Cervières. La poivrière demeure entièrement nue.
    for i in range(8):
        with o.repere(tour=45*i):
            maisons.bloc(o, 1.979, .125, .184, 'bois_sombre', maisons.CHENE, (0, 8.395, 2.446))
            for s in (-1, 1):
                maisons.lien(o, [(s*.883, 8.38, 2.427), (s*.787, 8.764, 2.456),
                                 (s*.341, 9.349, 2.539)], .079)
            maisons.bloc(o, .133, .618, .266, 'bois_sombre', maisons.CHENE, (0, 7.62, 2.518), haut=1.67)
    for angle in (55, -54, 139, 207):
        with o.repere(tour=angle):
            maisons.bloc(o, .865, 3.218, .87, 'moellon', 0xD8A69C, (0, .136, 2.078), haut=.545)
            maisons.bloc(o, .56, .549, .576, 'taille', 0xE2C8AE, (0, 3.313, 2.066), haut=.716)
    maisons.lierre(o, (-.744, 6.823, 1.775), 2.576, -23, 7)


def lavoir(o):
    # Les anciens poteaux portent deux cordes. Le jour reste ouvert au-dessus
    # de la cascade, y compris à la verticale du bassin.
    for x, z in ((-3.6, 0), (-.1, -1.05), (3.6, 0)):
        o.cylindre(.217, .737, 'appareil', maisons.GRIS, .18, 8, (x, 0, z))
        o.cylindre(.213, .117, 'taille', maisons.IVOIRE, .148, 8, (x, .717, z))
        o.tournage([(.089, 3.31), (.109, 3.37), (.096, 3.55), (.164, 3.62),
                    (.164, 3.69), (.08, 3.72), (0, 3.937)],
                   'or', maisons.CUIVRE, 8, (x+.04, 0, z))
    # Les points suivent la courbe des quatre draps de dessous.py, jusqu'au
    # dernier creux. Les pinces sont accrochées au bord fixe, jamais au pan animé.
    for a, b, c, d, gauche, droite in (
        ((-3.4, 0), (-2, -.45), (-1.85, -.5), (-.4, -.98), (-3.56, 0), (-.06, -1.05)),
        ((3.4, 0), (1.9, -.45), (1.7, -.5), (.2, -.98), (3.64, 0), (-.06, -1.05)),
    ):
        corde = [(gauche[0], 3.5, gauche[1])]
        for depart, fin, hauteur, delta in ((a, b, 3.5, -.14), (c, d, 3.36, .14)):
            for i in range(7):
                u = i/6
                x = depart[0] + u*(fin[0]-depart[0])
                y = hauteur + u*delta - .12*sin(pi*u)
                z = depart[1] + u*(fin[1]-depart[1])
                corde.append((x, y, z))
                if i in (0, 6):
                    pays.bloc(o, x, y-.115, z, .072, .189, .089, maisons.NOYER, angle=18)
        corde.append((droite[0], 3.5, droite[1]))
        o.tube(corde, .029, 'chaume', maisons.LIN, 5)
    maisons.nenuphar(o, -2.49, .47, 1.04, .449)


if __name__ == '__main__':
    with patch.object(ornements, 'DESTINATION', ornements.DESTINATION.parent / 'reprises'):
        for nom, sculpter in (('descente', descente), ('auberge', auberge), ('moulin-0', moulin),
                              ('monument-tour', tour), ('monument-lavoir', lavoir)):
            piece = ornements.ouvrage(nom)
            sculpter(piece)
            ornements.livrer(piece, decoupe=3.2 if nom.startswith('monument-') else 2.4)
