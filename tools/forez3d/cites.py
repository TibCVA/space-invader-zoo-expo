"""Orfèvrerie et charpente des cités de la carte.

Les gabarits viennent des assemblages de lieux_cites, lieux_villes et
lieux_fades. Les motifs suivent les gouaches des hôtels de ville et des
trois capitoles dans public/img/batiments. Aucune autre source.

Depuis la racine, lancer python tools/forez3d/cites.py [nom …].
Seules les pièces de sculpture sont exportées. Les façades, les drapeaux
et les ouvertures historiques conservent leur place dans l'assemblage.
"""

import sys
from math import atan2, cos, degrees, pi, sin

import numpy as np

from ornements import DESTINATION, FICHES, ouvrage, livrer
from lieux_cites import TRACE, COINS, pan_de


OR = 0xDFA24A
BRONZE = 0xAE7237
CUIVRE = 0xED9A63
FER = 0x625A58
ENCRE = 0x291F2A
SABLE = 0xE4CFAC
GRIS = 0xC4BCC0
CHENE = 0xCF9766
NOYER = 0x945835
ARGENT = 0xD1D9D6
ROSE = 0xEF91EA
VERDET = 0x49AE9C
MIEL = 0xFFCB78
SIGNES = (-1, 1)


def bloc(o, l, h, p, mat, ton, at, tour=0, evase=1):
    o.pave(l, h, p, mat, ton, at, tour, biseau=0, evase=evase)


def filet(o, pts, r=.045, ton=OR, mat='or', n=3):
    o.tube(pts, r, mat, ton, n)


def cercle(o, r, y, largeur=.105, mat='or', ton=BRONZE, n=10):
    o.tournage([(r, y), (r, y+largeur*.57), (r-largeur*.91, y+largeur)], mat, ton, n, vif=12)


def chandelle(o, at, h, ton=OR):
    """Un fer lancéolé, évasé au col puis resserré vers le ciel."""
    with o.repere(at, ech=h):
        o.tournage([(.16, -.11), (.097, .21), (.15, .38), (0, 1)], 'or', ton, 5, vif=16)


def lancette(o, at, largeur, hauteur, couleur=MIEL, bord=BRONZE, meneau=False):
    """Les trois plans de la baie. L'ogive sombre porte une verrière en retrait."""
    with o.repere(at, ech=(largeur, hauteur, largeur)):
        def pan(x, y, h, z):
            return [(-x, y, z), (x, y, z), (x, h-.265, z), (0, h, z), (-x, h-.265, z)]

        # Tailler l'ébrasement dans l'épaisseur du cadre. Le revers,
        # engagé dans la maçonnerie, ne demande aucune face supplémentaire.
        flancs = []
        for i in range(5):
            j = (i+1)%5
            flancs += [(i, j, j+5), (i, j+5, i+5)]
        bordure = pan(.456, .045, .965, .152)
        vitre = pan(.314, .104, .837, .076)
        o.brut(pan(.525, 0, 1, -.142)+bordure, flancs, 'or', bord, doux=.11)
        o.brut(bordure+vitre, flancs, 'uni', ENCRE, doux=.12)
        o.brut(vitre, [(0, 1, 2), (0, 2, 4), (4, 2, 3)], 'verre', couleur, eclat=.84)
        if meneau:
            bloc(o, .075, .78, .089, 'fer', FER, (0, .048, .125))
            bloc(o, .704, .048, .083, 'or', bord, (0, .528, .125))


def lucarne(o, at, k, teinte=0xCFD4E2):
    """Chien-assis dont la noue se perd dans la pente de l'ardoise."""
    with o.repere(at, ech=k):
        o.prisme([(-.36, -.16), (.36, -.16), (.36, .37), (0, .75), (-.36, .37)],
                 .78, 'bois', CHENE, (0, 0, -.39))
        o.pave(.47, .46, .05, 'verre', MIEL, (0, -.045, .01), biseau=0, eclat=.67)
        bloc(o, .056, .53, .05, 'bois_sombre', CHENE, (0, -.09, .047))
        bloc(o, .73, .09, .21, 'bois_sombre', CHENE, (0, -.12, .02))
        for s in SIGNES:
            o.prisme([(0, .78), (s*.46, .31), (s*.46, .445), (0, .936)],
                     .97, 'ardoise', teinte, (0, 0, -.38))
            filet(o, [(0, .885, .107), (s*.45, .414, .107)], .039, BRONZE)


def pentes(o, l, d, h, y, z=0):
    """Sablières et planches de rive sur les deux versants d'une maison."""
    for s in SIGNES:
        for t in SIGNES:
            a = t*(l/2+.154)
            filet(o, [(a, y+h+.28, z), (a, y+.28, z+s*d*.5),
                       (a, y+.34-.226*h/(d*.5), z+s*(d*.5+.226))],
                  .073, CHENE, 'bois', 4)
        bloc(o, l+.21, .116, .145, 'bois_sombre', CHENE, (0, y-.016, z+s*d*.5))


def pentures(o, at, k=1):
    # Les vantaux animés s'allument 2 cm devant le seuil. L'épaisseur
    # du métal reste dans ce retrait, indépendamment de la taille du bois.
    with o.repere(at, ech=(k, k, 1)):
        for s in SIGNES:
            for y in (.28, .81):
                o.prisme([(s*.416, y), (s*.067, y+.015), (s*.025, y+.062),
                          (s*.067, y+.104), (s*.416, y+.124)], .047, 'fer', FER, (0, 0, -.017))
        o.tournage([(.086, -.035), (.086, -.003), (0, .009)], 'or', OR, 7,
                   (.09, .585, 0), (90, 0, 0))


def chainage(o, positions, y, z, n):
    """Corbeaux de la galerie en surplomb."""
    for i in range(n):
        x = positions[0]+i/(n-1)*(positions[1]-positions[0])
        bloc(o, .16, .33, .28, 'bois', CHENE, (x, y, z), evase=1.57)


def cour(o):
    # Les deux bordures et les gros dés du seuil, sous le pont-levis.
    for s in SIGNES:
        for i in (0, 2, 4):
            bloc(o, .164, .06, .598, 'taille', SABLE,
                 (s*(.98+.047*i), .025-.007*i, 5.36+i*.362), s*7)


def maison(o, n):
    l, p, h, t = [(2.3, 1.7, 1.15, 1.15), (1.7, 1.6, 1.35, 1.25), (2, 1.6, .9, 1.2)][n-1]
    pentes(o, l, p, t, h-.04)
    # Les pignons ont une ferme apparente au-dessus de la petite fenêtre.
    for s in SIGNES:
        with o.repere((s*l/2, h, 0), s*90):
            bloc(o, p, .102, .11, 'bois_sombre', CHENE, (0, -.09, 0))
            bloc(o, .113, t, .1, 'bois_sombre', CHENE, (0, 0, 0))
    if n != 3:
        lucarne(o, (-l*.186, h+.22, p*.5), .56)
    else:
        # Le chaume est retenu par deux croix de perches ficelées.
        for x in (-.67, .67):
            for s in SIGNES:
                filet(o, [(x, h+.19, .84*s), (x, h+t+.25, 0)], .045, CHENE, 'bois')


def hameau(o):
    with o.repere((-.5, 0, -.9)):
        pentes(o, 3.1, 2.2, 1.5, 1.31)
        pentures(o, (-.62, .01, 1.22), .71)
        lucarne(o, (-.66, 1.73, .92), .72)
        for s in SIGNES:
            bloc(o, .12, .78, .13, 'bois_sombre', CHENE, (s*1.205, .56, 1.096))
        with o.repere((0, 0, -1.1), 180):
            for x in (-.78, .69):
                lancette(o, (x, .58, .01), .46, .65)
    # La manivelle et le rouleau du puits.
    with o.repere((1.75, 0, 1)):
        filet(o, [(-.54, .91, 0), (.65, .91, 0)], .089, CHENE, 'bois', 6)
        filet(o, [(.61, .91, 0), (.63, .73, .18), (.77, .73, .18)], .041, FER, 'fer')
        filet(o, [(0, .35, .05), (0, .93, .05)], .039, SABLE, 'bois')
        cercle(o, .543, .475, .07, 'taille', SABLE, 9)


def taverne(o):
    pentes(o, 2.7, 1.9, 1.35, 1.26)
    pentures(o, (-.54, .04, 1.02), .57)
    for s in SIGNES:
        bloc(o, .105, .82, .145, 'bois', CHENE, (s*.987, .45, .95))
        with o.repere(tour=180):
            lancette(o, (s*.69, .56, .943), .427, .612)
    # À l'arrière les gîtes se lisent par une troisième lucarne.
    with o.repere(tour=180):
        lucarne(o, (0, 1.63, .806), .8)


def marche(o):
    for t in (0, 180):
        with o.repere(tour=t):
            for s in SIGNES:
                filet(o, [(.953*s, .55, .70), (.37*s, 1.18, .70)],
                      .087, CHENE, 'bois', 4)
                bloc(o, .31, .13, .3, 'bois_sombre', CHENE, (.95*s, 1, .7))
    # Paniers tressés à la lisière de l'étal.
    for x, z in ((.932, 1.24), (-.94, 1.39), (-.86, 1.551)):
        o.tournage([(.104, .004), (.16, .24), (.173, .273), (.131, .29), (.107, .09)],
                   'planche', CHENE, 6, (x, 0, z))
    for s in SIGNES:
        filet(o, [(s*.384, 2.42, 0), (s*.83, 1.89, .497), (s*1.28, 1.176, .984)], .045)


def guilde(o):
    # Compas des mages au-dessus de la galerie, ajouré autour du cristal.
    cercle(o, 1.214, 3.577, .16, 'or', BRONZE)
    cercle(o, .855, 1.325, .091, 'taille', SABLE)
    o.tournage([(.373, -.036), (.444, 0), (.373, .035), (.373, -.036)],
               'or', OR, 12, (0, 6.17, 0), (12, 0, 16))
    for t in range(0, 360, 72):
        with o.repere(tour=t):
            filet(o, [(0, 3.57, 1.32), (0, 3.856, 1.14), (0, 4.765, .62),
                       (0, 5.82, .05)], .043)
            bloc(o, .119, .62, .22, 'bois', CHENE, (0, 2.081, .862), evase=1.52)
    for t in (108, 180, 252):
        with o.repere(tour=t):
            lancette(o, (0, 1.54, .76), .34, .815, 0x93F3DE)


def mairie(o, n):
    if n == 1:
        pentes(o, 6, 2.9, 1.75, 2.7, -.1)
        pentures(o, (.95, .24, 2.1))
        for x in (-2.26, -.92):
            lucarne(o, (x, 3.10, 1.16), .87)
        chainage(o, (-2.95, .132), 1.501, 1.28, 7)
        for x in (-2.5, -1.6, -.7, .78, 1.62, 2.48):
            with o.repere((x, 0, -1.55), 180):
                lancette(o, (0, 1.92, 0), .45, .708)
    elif n == 2:
        pentes(o, 5.9, 3.3, 2.1, 3)
        chainage(o, (-2.76, .65), 1.31, 1.56, 8)
        with o.repere((1.75, 0, 1.75)):
            pentures(o, (0, .116, 1), .78)
            cercle(o, 1.031, 4.616, .155, 'taille', SABLE)
            # Les lignes de plomb remontent au fleuron du comble.
            for t in range(0, 360, 60):
                with o.repere(tour=t):
                    filet(o, [(0, 5.45, 1.295), (0, 5.762, 1.076),
                               (0, 6.698, .578), (0, 7.85, .04)], .039, BRONZE)
        with o.repere(tour=180):
            for x in (-1.9, 0, 1.9):
                lucarne(o, (x, 3.5, 1.39), .914)
                lancette(o, (x, 2, 1.66), .44, .72)
    else:
        # Le cadran est enchâssé entre deux larmiers. Le revers du
        # beffroi reçoit des baies jumelles au lieu d'un quatrième cadran.
        with o.repere((0, 0, .75)):
            for y in (3.575, 5.09):
                bloc(o, 2, .113, 2, 'taille', SABLE, (0, y, 0))
            for t in (-90, 0, 90):
                with o.repere(tour=t):
                    for i in range(12):
                        with o.repere((0, 4.35, 1.063), (0, 0, 30*i)):
                            bloc(o, .052, .13 if i%3 == 0 else .077, .036, 'or',
                                 BRONZE if i%3 else FER, (0, .394, .012))
            with o.repere(tour=180):
                for x in (-.315, .315):
                    lancette(o, (x, 5.01, .89), .395, .535, MIEL)
            for s in SIGNES:
                for t in SIGNES:
                    filet(o, [(s*.945, 6.4, t*.945), (s*.464, 7.61, t*.464),
                               (0, 8.95, 0)], .068)
        for s in SIGNES:
            with o.repere((s*3.2, 0, 1.25)):
                cercle(o, .763, 3.52, .106, 'taille', SABLE, 9)
                cercle(o, .697, 1.35, .11, 'taille', GRIS, 9)
        pentures(o, (0, .24, 1.825), 1.07)
        with o.repere(tour=180):
            for x in (-2.36, -1.55, -.54, .54, 1.55, 2.36):
                lancette(o, (x, 1.87, 1.902), .56, .94)


# Granit. La croix rouge et or du châtelet se retrouve dans les fers de
# porte. Les lucarnes interrompent les lignes des six grands cônes.
def ecusson(o, at, k=1):
    with o.repere(at, ech=k):
        o.prisme([(-.36, .34), (.36, .34), (.312, -.086), (0, -.39), (-.312, -.086)],
                 .14, 'or', OR)
        o.prisme([(-.284, .269), (.284, .269), (.246, -.051), (0, -.286), (-.246, -.051)],
                 .066, 'etoffe', 0xA22231, (0, 0, .079))
        bloc(o, .418, .062, .047, 'or', OR, (0, .041, .128))
        bloc(o, .064, .413, .048, 'or', OR, (0, -.162, .134))


def toits_carres(o, largeur, y, h):
    """Les quatre arêtiers de la couverture, en retrait aux deux tiers."""
    for s in SIGNES:
        for t in SIGNES:
            filet(o, [(s*largeur, y, t*largeur),
                       (s*largeur*.5, y+h*.453, t*largeur*.5),
                       (0, y+h, 0)], .032*largeur+.019, OR)


def pieux_granit(o):
    for a, b in zip(TRACE, TRACE[1:]):
        (x, z), t, l = pan_de(a, b)
        with o.repere((x, 0, z), t):
            bloc(o, l-.12, .148, .126, 'bois_sombre', CHENE, (0, .39, .244))
            for s in SIGNES:
                filet(o, [(0, .391, .306), (s*l*.38, 1.12, .272)],
                      .075, NOYER, 'bois', 4)
    pentures(o, (0, .04, 5.12), 1.59)
    ecusson(o, (0, 1.942, 5.169), .996)
    for s in SIGNES:
        with o.repere((1.32*s, 0, 5)):
            toits_carres(o, .653, 2.397, 1.048)


def tours_granit(o):
    for x, z in COINS:
        y = 3 if z > 0 else 3.3
        with o.repere((x*1.06, 0, z*1.06)):
            cercle(o, 1.004, .77, .114, 'taille', GRIS)
            # La lucarne regarde le glacis de chaque côté du rempart.
            with o.repere(tour=degrees(atan2(x, z))):
                lucarne(o, (0, y+1.16, .986), .788)
    for s in SIGNES:
        with o.repere((s*1.42, 0, 5)):
            toits_carres(o, .864, 3.075, 1.954)


def donjon_granit(o):
    toits_carres(o, 1.427, 8.031, 2.5)
    for t in (0, 90, 180, 270):
        with o.repere(tour=t):
            lucarne(o, (0, 8.55, 1.186), .886)
            # La collerette est derrière les créneaux. Les petites arquebusières
            # n'empiètent jamais sur la bannière ni sur les baies en ogive.
            for x in (-1.08, 1.08):
                bloc(o, .146, .643, .089, 'uni', ENCRE, (x, 3.327, 1.592))
                bloc(o, .323, .097, .096, 'uni', ENCRE, (x, 3.692, 1.595))
            if t in (180, 270):
                for x in (-.467, .467):
                    lancette(o, (x, 5.35, 1.524), .584, 1.18, MIEL, BRONZE, True)
    for x in (-1.62, 1.62):
        with o.repere((x, 0, 1.62)):
            cercle(o, .487, 7.568, .12, 'or', BRONZE, 8)
            cercle(o, .462, 6.21, .091, 'taille', SABLE, 8)


def citadelle_granit(o):
    with o.repere((4.35, 0, -4.45)):
        cercle(o, 1.49, 4.353, .178, 'taille', SABLE, 12)
        cercle(o, 1.268, 2.941, .156, 'taille', GRIS, 12)
        for t in (0, 90, 180, 270):
            with o.repere(tour=t):
                if t in (0, 180):
                    lucarne(o, (0, 5.896, 1.128), .869)
                lancette(o, (0, 3.217, 1.204), .467, .79)


def chateau_granit(o):
    # Pont-levis, deux bras forgés et les chaînes qui rejoignent le seuil.
    for s in SIGNES:
        filet(o, [(s*.71, .179, 6.742), (s*.76, 1.105, 6.46),
                   (s*.81, 2.101, 5.97)], .047, FER, 'fer', 4)
        bloc(o, .09, .077, .812, 'fer', FER, (s*.664, .153, 6.356))
        with o.repere((s*1.45, 0, 5.62)):
            cercle(o, .724, 1.839, .13, 'or', OR, 9)
            with o.repere(tour=s*18):
                lancette(o, (0, .763, .553), .272, .671, MIEL)
    # Les galeries sont visibles surtout sur les flancs et à l'arrière.
    for a, b in list(zip(TRACE, TRACE[1:]))[1:-1]:
        (x, z), t, l = pan_de(a, b)
        with o.repere((x, 0, z), t):
            n = max(2, round((l-1.5)/1.18))
            for i in range(n):
                dx = (l-1.5)*((i+.5)/n-.5)
                bloc(o, .34, .339, .081, 'uni', ENCRE, (dx, 1.943, .7))
                bloc(o, .477, .072, .152, 'bois', CHENE, (dx, 1.889, .737))


def nid(o):
    cercle(o, .831, 1.528, .104, 'taille', GRIS)
    # Deux rangs de brins croisés maintiennent le nid d'œufs.
    for i in range(8):
        with o.repere(tour=i*45):
            filet(o, [(-.71, 3.64, .788), (0, 3.87, 1.147), (.696, 4.142, .998)],
                  [.059, .081, .012], CHENE if i%2 else NOYER, 'bois')
            bloc(o, .185, .44, .304, 'taille', SABLE, (0, 2.723, .782), evase=1.524)
    for t in (-73, 142, 208):
        with o.repere(tour=t):
            lancette(o, (0, 1.832, .746), .314, .7)


def capitole_granit(o):
    with o.repere((0, 1.6, -1)):
        toits_carres(o, 1.656, 5.232, 2.78)
        pentures(o, (0, .955, 1.546), .78)
        for t in (0, 90, 180, 270):
            with o.repere(tour=t):
                # Frise lombarde sous le grand comble.
                for x in (-.93, -.464, 0, .464, .93):
                    bloc(o, .124, .31, .172, 'taille', SABLE, (x, 4.35, 1.42), evase=1.88)
                bloc(o, 2.44, .094, .163, 'or', BRONZE, (0, 4.673, 1.451))
                if t == 180:
                    for x in (-.386, .386):
                        lancette(o, (x, 2.747, 1.417), .585, 1.212, MIEL, BRONZE, True)
        for s in SIGNES:
            for t in SIGNES:
                with o.repere((1.45*s, 0, 1.45*t)):
                    y = 4.45 if t > 0 else 5.5
                    bloc(o, .882, .176, .882, 'taille', GRIS, (0, y-.428, 0))
                    with o.repere(tour=0 if t > 0 else 180):
                        bloc(o, .094, .604, .081, 'uni', ENCRE, (0, y-1.398, .348))
            with o.repere((s*1.22, 0, 4.35)):
                bloc(o, 1.373, .177, 1.373, 'taille', SABLE, (0, .057, 0))
    pentures(o, (0, 1.59, 3.862), 1.14)
    for s in SIGNES:
        # Chaînes de marches sans masquer le héros devant le châtelet.
        filet(o, [(s*.732, 1.886, 4.374), (s*.732, .438, 5.723)],
              .115, GRIS, 'taille', 4)
        for z, y in ((4.531, 1.671), (5.624, .542)):
            bloc(o, .205, .464, .205, 'taille', SABLE, (s*.732, y-.332, z))
            chandelle(o, (s*.732, y+.124, z), .392)


# Ermitage. Dans le bronze des toits revient la silhouette des feuilles.
# Les lampes ont la forme d'une graine suspendue par son pédoncule.
def feuille(o, at, h, angle, teinte, mat='uni'):
    contour = [(0, .016), (-.217, .22), (-.21, .5), (-.055, .835),
               (0, 1), (.067, .833), (.23, .478), (.217, .236)]
    pts = [(x, y, -.18*y*y) for x, y in contour]+[(0, .41, .118), (0, .408, -.102)]
    faces = [(8, (i+1)%8, i) for i in range(8)]+[(9, i, (i+1)%8) for i in range(8)]
    with o.repere(at, (0, 0, angle), h):
        o.brut(pts, faces, mat, teinte, doux=.21)


def graine(o, at, h, ton=MIEL):
    with o.repere(at, ech=h):
        o.tournage([(0, -.93), (.184, -.694), (.187, -.516), (0, -.394)],
                   'uni', ton, 6, vif=8, eclat=.78)
        o.tournage([(.215, -.542), (.08, -.325), (.031, -.295), (.036, .02)],
                   'or', BRONZE, 6)
        o.tournage([(0, -1.088), (.135, -.766), (.131, -.73)], 'or', OR, 6)


def naissance(o, at, h):
    with o.repere(at, ech=h):
        feuille(o, (0, 0, 0), .943, 0, OR, 'or')
        for s in SIGNES:
            feuille(o, (0, .032, .016), .617, 49*s, VERDET, 'or')


def haie(o):
    # Les deux croisillons des guettes retiennent la double tresse.
    for s in SIGNES:
        with o.repere((1.42*s, 0, 5)):
            cercle(o, .757, 1.166, .098, 'or', BRONZE, 8)
            for t in SIGNES:
                filet(o, [(t*.27, -.025, .27), (-t*.423, 1.16, .437)],
                      .076, CHENE, 'bois', 4)
            filet(o, [(0, 2.17, .832), (0, 2.362, .749), (0, 3.36, 0)], .053)
        filet(o, [(s*.929, .82, 5.212), (s*.847, 1.465, 5.252),
                   (s*.148, 1.97, 5.199), (-s*.45, 2.097, 5.088)],
              [.147, .115, .08, .021], CHENE, 'bois', 5)
    naissance(o, (0, 1.806, 5.211), .674)
    pentures(o, (0, .03, 5.12), 1.325)
    for a, b in zip(TRACE, TRACE[1:]):
        (x, z), t, l = pan_de(a, b)
        with o.repere((x, 0, z), t):
            filet(o, [(-l*.41, .8, .228), (-l*.18, 1.298, .311),
                       (0, 1.41, .254), (l*.26, 1.708, .17)],
                  [.087, .134, .087, .018], CHENE, 'ecorce', 4)
            feuille(o, (l*.088, 1.489, .252), .596, -44, 0xB6BC48)


def racines(o):
    for s in SIGNES:
        filet(o, [(1.65*s, .03, 5.9), (s*1.07, .792, 5.41), (s*1.028, 1.816, 5.35),
                   (s*.617, 2.391, 5.228), (-s*.334, 2.781, 5.2)],
              [.08, .236, .21, .143, .048], 0xC8AA73, 'ecorce', 6)
        filet(o, [(s*.78, .33, 5.263), (s*.73, 1.235, 5.277), (s*.55, 1.682, 5.285),
                   (0, 2.017, 5.286)], .069, BRONZE, 'or', 4)
        for i in range(3):
            feuille(o, (s*(.96+.23*i), 2.715-.096*i, 5.492),
                    .619+.087*i, s*(-28-36*i), (0x879936, 0x5D8136, 0xBBC84F)[i])
    naissance(o, (0, 1.866, 5.314), .783)
    pentures(o, (0, .064, 5.221), 1.516)
    # Deux traverses et l'écorce courant sur le côté intérieur du mur.
    for a, b in zip(TRACE, TRACE[1:]):
        (x, z), t, l = pan_de(a, b)
        with o.repere((x, 0, z), t):
            bloc(o, l-.22, .135, .147, 'bois_sombre', CHENE, (0, .883, -.422))
            filet(o, [(-l*.24, -.112, .649), (-l*.07, .737, .417),
                       (l*.234, 1.007, .443), (l*.328, 1.427, .197)],
                  [.081, .159, .127, .041], 0xC39C72, 'ecorce', 4)


def nervures(o, rayon, h, n=6, belvedere=False):
    # L'appui, un peu recourbé, dessine au ciel une pointe de feuille.
    if belvedere:
        # À mi-pan, compter l'apothème du toit à dix pans. L'agrafe
        # se replie plus tôt que celle du donjon, au droit du larmier.
        r = rayon*cos(pi/10)
        trace = [(0, h, r*.032), (0, h*.52, r*.429), (0, h*.13, r*.811),
                 (0, .032, r*.97), (0, .062, r*.99)]
        epaisseur = [.018, .054, .064, .058, .01]
    else:
        trace = [(0, h, .031), (0, h*.524, rayon*.427), (0, h*.138, rayon*.814),
                 (0, -.01, rayon*.996), (0, h*.052, rayon*1.062)]
        epaisseur = [.017, .045, .057, .077, .012]
    for i in range(n):
        with o.repere(tour=360*i/n):
            filet(o, trace, epaisseur, BRONZE if i%2 else OR)


def belvederes(o):
    for x, z in COINS:
        y = 2.5 if z>0 else 3
        with o.repere((x*1.06, y+1.15, z*1.06)):
            # Le dessin des côtes reprend celui des pointes du kiosque.
            with o.repere(tour=18):
                nervures(o, .92*1.62, 2.3, 5, belvedere=True)
    for s in SIGNES:
        with o.repere((1.75*s, 0, 4.9)):
            cercle(o, .74, 3.071, .155, 'or', OR, 8)
            lancette(o, (0, 2.517, .69), .448, .546, 0x8EE5DA)


def arbre_donjon(o):
    with o.repere((0, 8, 0)):
        nervures(o, 1.98, 3.6, 6)
    cercle(o, 2.132, 6.262, .146, 'or', BRONZE, 12)
    for i in range(6):
        with o.repere(tour=i*60):
            filet(o, [(-.32, 2.1, 1.271), (.19, 3.22, 1.309), (.545, 4.875, 1.328),
                       (.476, 5.595, 1.521), (0, 6.217, 1.99)],
                  [.207, .245, .226, .172, .093], 0xD0BB8B, 'ecorce', 5)
            # Les deux luminaires du côté avant dégagent la bannière.
            if i:
                graine(o, (0, 6.21, 1.944), .733+.073*(i%2))
            feuille(o, (.014, 6.345, 2.012), .507, i%2*24-12, OR, 'or')


def passerelle(o):
    with o.repere((4.35, 5.35, -4.4)):
        nervures(o, 1.886, 3, 6)
        cercle(o, 1.618, -1.151, .141, 'or', BRONZE)
    for z in (-3.753, -4.45):
        for i in (1, 3, 5, 7):
            u = (i+.5)/9
            x, y = -2.4+5.7*u, 4.9-.54*sin(pi*u)-.35*u
            bloc(o, .11, .731, .134, 'bois', CHENE, (x, y-.138, z))
            chandelle(o, (x, y+.563, z), .296)
        filet(o, [(-2.313+5.53*u, 4.88-.54*sin(pi*u)-.35*u, z) for u in np.linspace(0, 1, 7)],
              .064, NOYER, 'bois', 4)


def eaux(o):
    for s in SIGNES:
        # Une ramure d'or ourle le pont et son portique.
        filet(o, [(s*.91, .384, 7.122), (s*.966, .373, 6.637),
                   (s*.942, .496, 6.046), (s*.853, .408, 5.526)],
              .082, BRONZE, 'or', 4)
        filet(o, [(s*1.24, .852, 6.04), (s*.936, 1.904, 5.828),
                   (s*.539, 2.447, 5.58), (-s*.195, 2.866, 5.486)],
              [.114, .085, .076, .031], OR, 'or', 4)
        for i in range(3):
            feuille(o, (s*(.545+.164*i), 2.457-.212*i, 5.607+i*.103),
                    .524, s*(-43-24*i), 0x72B9A3, 'or')
    graine(o, (0, 2.707, 5.6), .616)
    # Des feuilles de métal cadrent les deux cascades.
    for x, z in (COINS[0], COINS[5]):
        with o.repere((x*1.06, 0, z*1.06), degrees(atan2(x, z))):
            for s in SIGNES:
                feuille(o, (s*.29, 1.96, 1.197), .627, -s*64, OR, 'or')
                filet(o, [(s*.34, 2.159, 1.181), (s*.451, 1.854, 1.157),
                           (s*.524, 1.263, .676)], .069, BRONZE, 'or', 4)


def dragon(o):
    # Devant la vasque, deux nageoires repliées, une crête de nacre et
    # le ventre clair de la Vouivre donnent une lecture de profil.
    filet(o, [(-.35, .28, .608), (-.436, .83, .711), (-.145, 1.34, .631),
               (.009, 1.592, .639), (.188, 1.889, .801), (.306, 1.873, 1.096)],
          [.086, .092, .095, .071, .087, .067], SABLE, 'uni', 5)
    for s in SIGNES:
        with o.repere((.29+s*.098, 1.989, .859)):
            filet(o, [(0, 0, 0), (.194*s, .15, -.101), (.42*s, .337, -.313)],
                  [.124, .135, .001], VERDET, 'uni', 5)
            filet(o, [(.079*s, .132, -.017), (.311*s, .28, -.111), (.514*s, .381, -.162)],
                  [.057, .05, .001], SABLE, 'uni', 4)
        filet(o, [(-.338, .645, .395), (-.4+.285*s, .777, .36),
                   (-.4+.596*s, .842, .039), (-.4+.661*s, .68, -.192)],
              [.193, .153, .161, .02], VERDET, 'uni', 5)
    for i in range(5):
        o.tournage([(.076, 0), (.119, .132), (0, .436-.04*i)],
                   'uni', 0x91E1CC, 5, (.17-.168*i, 1.975-.207*i, .337-.09*sin(i)),
                   (-36, 0, 17))
    for t in (-126, -52, 56, 135):
        with o.repere((0, .221, .45), t):
            feuille(o, (0, .003, .771), .635, t*.39, 0x70994A)
            feuille(o, (0, .012, .802), .739, -t*.27, 0xA3B958)


def capitole_ermitage(o):
    # Griffes, une rose à huit pétales et un gable ajouré sur l'abbatiale.
    with o.repere((1.75, 1.15, 1.75)):
        pentures(o, (0, .04, .094), .81)
        for i in range(8):
            a = i*45
            with o.repere((0, 1.85, .164), (0, 0, a)):
                o.prisme([(-.09, .28), (0, .43), (.09, .28), (0, .15)], .042,
                         'uni', MIEL if i%2 else VERDET, eclat=.635)
        for s in SIGNES:
            filet(o, [(s*1.042, 1.84, .265), (s*.623, 2.512, .278),
                       (0, 3.492, .285), (-s*.384, 3.955, .117)],
                  [.119, .074, .064, .016], OR, 'or', 4)
            feuille(o, (s*.57, 2.674, .269), .531, s*8, BRONZE, 'or')
    for x, y, z, r, h in ((-3.75, 3.76, .85, 1.157, 1.35), (4.1, 2.81, 1.5, .884, 1.25)):
        with o.repere((x, y, z)):
            nervures(o, r, h, 6)
    # Sous le châtaignier. Trois branches distinctes, chaque pendentif
    # suit son propre rameau jusque dans la pénombre du feuillage.
    for pts in [
        [(-1.89, 2.06, -2.42), (-2.724, 3.019, -2.078), (-3.733, 3.74, -2.01),
         (-4.324, 4.66, -1.786), (-4.692, 5.339, -1.54)],
        [(-1.679, 3.008, -2.642), (-1.544, 4.131, -3.628), (-1.137, 4.669, -4.369),
         (.446, 5.313, -4.585), (1.643, 6.271, -4.339)],
        [(-.832, 4.713, -2.635), (.45, 4.664, -3.32), (2.377, 5.098, -3.258),
         (3.148, 5.393, -2.54), (4.124, 5.932, -2.269)],
    ]:
        filet(o, pts, [.575, .418, .351, .284, .122], 0xC5A782, 'ecorce', 7)
        graine(o, pts[3], 1.209)
        for i, t in enumerate((-45, 27, 63)):
            feuille(o, pts[3], .866+.178*i, t, (0x98A745, 0x809743, 0x5C842C)[i])
    # Rambarde du balcon le long du premier bond de la cascade.
    filet(o, [(-3.116, 2.994, .139), (-2.532, 3.162, -.251), (-2.018, 3.084, -.91)],
          .085, CHENE, 'bois', 4)
    for i in range(4):
        t = i/3
        bloc(o, .119, .549, .123, 'bois', CHENE, (-3.102+t, 2.47+.136*sin(t*pi), .157-t), 48)


# Fades. La courbe rentrante des cloches de cuivre gagne les arcs et
# les mains courantes. De petites améthystes marquent les sources.
def amethyste(o, at, h, angle=0):
    with o.repere(at, (0, 0, angle), h):
        o.tournage([(.071, -.09), (.224, .489), (.181, .73), (0, 1)],
                   'uni', 0xB171EC, 5, vif=10, eclat=.447)
        o.tournage([(.21, -.03), (.246, .262), (.12, .307)], 'or', CUIVRE, 5)


def chapeau(o, x, y, z, r, h, n):
    # Le dessous du cèpe prend la lumière des reflets violets.
    with o.repere((x, y, z)):
        for i in range(n):
            with o.repere(tour=360*i/n):
                filet(o, [(0, h*.695, r*.27), (0, h*.634, r*.724), (0, h*.661, r*.949)],
                      [.087, .053, .012], 0xEAC9E3, 'uni')
        cercle(o, r*1.017, h*.69, .063, 'uni', 0xC193C2, n)


def champignons(o):
    pentures(o, (0, .081, 5.12), 1.404)
    for s in SIGNES:
        chapeau(o, s*1.5, 0, 5, .966, 2.9, 10)
        # Portail de cuivre qui se faufile entre les deux chapeaux.
        filet(o, [(s*.752, .24, 5.262), (s*.762, 1.184, 5.317),
                   (s*.431, 1.615, 5.341), (0, 1.963, 5.262)],
              [.095, .08, .055, .041], CUIVRE, 'or', 4)
    amethyste(o, (0, 1.763, 5.251), .711)


def porte_eau(o):
    # Le motif de la source se lit comme une goutte dans l'arc brisé.
    for s in SIGNES:
        filet(o, [(s*.726, .622, 5.453), (s*.735, 1.437, 5.51),
                   (s*.483, 1.836, 5.521), (0, 2.456, 5.534)],
              [.124, .094, .063, .059], CUIVRE, 'or', 5)
        with o.repere((s*1.42, 0, 5)):
            cercle(o, .83, .584, .159, 'taille', 0xC2A3AA)
            cercle(o, .872, 2.951, .123, 'or', CUIVRE)
    graine(o, (0, 2.602, 5.532), .522, 0xAED9FF)
    for x, z in COINS:
        with o.repere((x, 0, z), degrees(atan2(x, z))):
            lancette(o, (0, .921, .789), .4, .852, ROSE, CUIVRE)


def baleines(o, r, h, n):
    # La surface de la cloche passe par chacun de ces anneaux.
    for i in range(n):
        with o.repere(tour=360*i/n):
            filet(o, [(0, .01, r*1.046), (0, h*.135, r*.823),
                       (0, h*.332, r*.521), (0, h*.573, r*.297),
                       (0, h*.824, r*.135), (0, h, .019)],
                  [.061, .05, .046, .047, .039, .021], CUIVRE)


def tours_fades(o):
    for x, z in COINS:
        t = degrees(atan2(x*.6, z))
        with o.repere((x*1.06, 4.06 if z>0 else 4.46, z*1.06), t):
            # Deux longues baleines à l'avant et à l'arrière, comme
            # les flèches de cuivre encadrant le vitrail du palais.
            baleines(o, 1.473, 2.5, 2)
            chandelle(o, (0, .046, 1.262), .833, CUIVRE)
    for s in SIGNES:
        with o.repere((s*1.42, 3.2, 5)):
            with o.repere(tour=s*48):
                baleines(o, .988, 2.112, 2)


def reflet(o):
    with o.repere((0, 8.45, 0)):
        baleines(o, 1.153, 3, 5)
    for t in (89, 178, 267):
        with o.repere(tour=t):
            lancette(o, (0, 7.638, .613), .483, .663, ROSE, CUIVRE)
    for r, y in ((1.918, 4.867), (1.383, 6.785)):
        cercle(o, r, y, .185, 'or', CUIVRE)
    for s in SIGNES:
        filet(o, [(s*.36, 3.274, 1.32), (s*.651, 3.687, 1.363),
                   (s*.542, 4.239, 1.316), (s*.302, 4.753, 1.33)],
              [.124, .088, .058, .019], CUIVRE)


def aqueduc(o):
    # Deux cintres sur trois piles. Les clous s'arrêtent avant le
    # déversoir central, pour garder la chute bien visible de face.
    for x in (-1.9, .05, 2):
        bloc(o, .644, .191, .754, 'taille', 0xDCC1BA, (x, 3.041, -4.2))
        bloc(o, .683, .68, .798, 'moellon', 0x9D95AE, (x, -.14, -4.2), evase=.746)
        amethyste(o, (x, 4.143, -3.85), .506)
    for x in (-.925, 1.025):
        pts = [(x+.776*cos(t), 3.19+.554*sin(t), -3.917) for t in np.linspace(0, pi, 6)]
        filet(o, pts, .067, CUIVRE)
    with o.repere((4.35, 6, -4.4)):
        with o.repere(tour=45):
            baleines(o, 1.764, 3.2, 4)


def miroirs(o):
    # Deux rampes et une paire de fleurons, repliés vers la porte
    # pour laisser la tête de pont libre.
    for s in SIGNES:
        filet(o, [(.745*s, .404, 7.257), (.759*s, .734, 6.879), (.772*s, .881, 6.26),
                   (.771*s, .903, 5.91), (.985*s, 1.267, 5.508)],
              [.067, .093, .072, .057, .036], CUIVRE, 'or', 5)
        for z in (6.01, 6.566):
            bloc(o, .105, .502, .117, 'taille', 0xE2D1DF, (s*.758, .326, z))
        amethyste(o, (s*1.245, 1.452, 6.097), .657, -s*13)
    for x, z in (COINS[0], COINS[5]):
        with o.repere((x*1.06, 0, z*1.06), degrees(atan2(x, z))):
            for s in SIGNES:
                filet(o, [(s*.371, 2.235, 1.173), (s*.558, 1.806, 1.257),
                           (s*.459, 1.269, .963)], .084, CUIVRE)
                amethyste(o, (s*.407, 2.156, 1.082), .494, -s*23)


def salamandre(o):
    # Les stalactites descendent vers les cloches sans les couvrir.
    for x, h in ((-.952, .376), (-.58, .24), (-.215, .274), (.241, .22), (.823, .412)):
        o.tournage([(0, -h), (.105, -h*.366), (.173, .18)], 'roche', 0xE6B6A6, 5,
                   (x, 1.682, .367), (0, 0, -11*x))
    for x, y in ((-.62, 1.52), (0, 1.38), (.62, 1.5)):
        o.tournage([(0, -.446), (.064, -.394), (.028, .005)], 'fer', FER, 5, (x, y, .68))
    # Flamme de bronze et col de pierre sur chaque rive.
    for s in SIGNES:
        filet(o, [(s*.68, .12, .686), (s*.972, .614, .565), (s*.912, 1.167, .477),
                   (s*.55, 1.428, .414)], [.193, .185, .182, .052], 0xA299B5, 'roche', 5)
        o.tournage([(0, 0), (.235, .219), (.115, .412), (0, .838)],
                   'uni', 0xF16934, 6, (s*.347, .159, .32), (5, 0, -s*24), eclat=.645)
        filet(o, [(s*.105, .163, .35), (s*.377, .68, .369), (s*.286, 1.012, .385)],
              [.149, .088, .01], CUIVRE)


def cascade(o):
    with o.repere((-.2, 10.35, -2.75)):
        baleines(o, 1.02, 3, 4)
    # Les pinacles du grand vitrail s'ouvrent en deux volutes d'où
    # jaillit l'eau. Leurs reflets se poursuivent de marche en marche.
    with o.repere((.35, 4.6, -.952)):
        for s in SIGNES:
            filet(o, [(s*.955, 2.28, .035), (s*.776, 2.863, .035),
                       (s*.391, 3.61, .063), (0, 4.316, .072)],
                  [.107, .094, .074, .053], CUIVRE, 'or', 4)
            chandelle(o, (s*.85, 2.552, .04), 1.198, CUIVRE)
            with o.repere((s*1.3, 2.85, -.098)):
                cercle(o, .677, -.031, .091, 'or', CUIVRE, 8)
    for y, z, w in ((4.75, -.85, .95), (3.4, -.1, 1.15), (2.15, .8, 1.4)):
        for s in SIGNES:
            x = .35+s*(w*.5+.192)
            bloc(o, .236, .633, .31, 'taille', 0xE5C8C4, (x, y-.436, z+.081))
            amethyste(o, (x, y+.187, z+.064), .466)
    chapeau(o, 3.35, .55, 2.2, 1.25, 2.7, 8)


# L'enceinte de rang 2 du Granit est le modèle complet de courtine.py.
# Toutes les autres entrées sont des compléments au volume d'origine.
PIECES = {
    'cite-cour': cour,
    'cite-guilde': guilde,
    'cite-hameau': hameau,
    'cite-marche': marche,
    'cite-taverne': taverne,
    **{f'cite-maison-{i}': maison for i in (1, 2, 3)},
    **{f'hotel-ville-{i}': mairie for i in (1, 2, 3)},
    'granit-enceinte-1': pieux_granit,
    'granit-enceinte-3': tours_granit,
    'granit-enceinte-4': citadelle_granit,
    'granit-enceinte-5': chateau_granit,
    'granit-repaire': nid,
    'granit-donjon': donjon_granit,
    'granit-capitole': capitole_granit,
    'ermitage-enceinte-1': haie,
    'ermitage-enceinte-2': racines,
    'ermitage-enceinte-3': belvederes,
    'ermitage-enceinte-4': passerelle,
    'ermitage-enceinte-5': eaux,
    'ermitage-repaire': dragon,
    'ermitage-donjon': arbre_donjon,
    'ermitage-capitole': capitole_ermitage,
    'fades-enceinte-1': champignons,
    'fades-enceinte-2': porte_eau,
    'fades-enceinte-3': tours_fades,
    'fades-enceinte-4': aqueduc,
    'fades-enceinte-5': miroirs,
    'fades-repaire': salamandre,
    'fades-donjon': reflet,
    'fades-capitole': cascade,
}


def ciseler(nom):
    construire = PIECES[nom]
    o = ouvrage(nom)
    if construire in (maison, mairie):
        construire(o, int(nom[-1]))
    else:
        construire(o)
    return o


def verifier(o):
    """Les six limites de la boîte servent au cadrage, au drapeau et aux accès."""
    limite = FICHES[o.nom]['boite']
    points = np.vstack([lot['p'] for lot in o.lots])
    if not np.all((points >= limite[:3]) & (points <= limite[3:])):
        raise ValueError(f'{o.nom} sort de son emprise')
    for lot in o.lots:
        if not np.isfinite(lot['n']).all() or not np.isfinite(lot['uv']).all():
            raise ValueError(f'{o.nom} contient un sommet invalide')


if __name__ == '__main__':
    DESTINATION.mkdir(parents=True, exist_ok=True)
    for nom in sys.argv[1:] or PIECES:
        piece = ciseler(nom)
        verifier(piece)
        livrer(piece, decoupe=5, mousse=.32 if nom.startswith('ermitage-') else .13)
