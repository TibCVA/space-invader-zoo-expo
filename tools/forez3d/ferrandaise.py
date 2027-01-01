"""La Ferrandaise pie rouge des prés du Forez. Deux poses dans le même repère, tête à l'est."""
from math import cos, pi, sin
from unittest.mock import patch

import numpy as np

from ornements import atelier
from lieux_demeures import boule

LAIT, OCRE, ROUX, BRUN, ENCRE = 0xFFF1D6, 0xB55A2F, 0xA3411F, 0x692B19, 0x281A19


def peau(o, profil, n=10, dos=False, robe=None):
    """Anneaux de la croupe à la tête ou du haut vers le bas. Teinte peinte au sommet."""
    points, tons, faces = [], [], []
    for i, (x, y, z, r, l, teinte) in enumerate(profil):
        for j in range(n):
            t = 2 * pi * j / n
            a, b = cos(t), sin(t)
            p = (x, y + r * a, z + l * b) if dos else (x + r * a, y, z + l * b)
            couleur = teinte
            if robe:
                p, couleur = robe(i, t, p, teinte)
            points.append(p)
            tons.append(atelier.hexa(couleur) * (1 + .16 * a if dos else 1) * o.hasard.uniform(.96, 1.04))
            if i > 0:
                u, v = (i - 1) * n + j, (i - 1) * n + (j + 1) % n
                faces.extend([(u, v, v + n), (u, v + n, u + n)])
    dernier = (len(profil) - 1) * n
    for j in range(1, n - 1):
        faces.extend([(0, j + 1, j), (dernier, dernier + j, dernier + j + 1)])
    p, f = np.array(points), np.array(faces)
    normales = np.zeros_like(p)
    a, b, c = p[f].transpose(1, 0, 2)
    produit = np.cross(b - a, c - a)
    for j in range(3):
        np.add.at(normales, f[:, j], produit)
    o.ajouter(p, atelier.unit(normales), np.zeros((len(p), 2)), f, 'uni', np.array(tons))


def flanc(o):
    # Les limites ondulent autour du corps. La tache de l'épaule s'amenuise sous le poitrail.
    def pie(i, t, p, couleur):
        x, y, z = p
        if i in (2, 3):
            x += .034 * sin(3*t) + .017 * cos(6*t)
        if i in (5, 6):
            x += .066 * cos(2*t-.7) + .039 * sin(5*t+.9) - .012 * sin(8*t)
        if i in (8, 9):
            x += .062 * cos(3*t+.7) + .041 * sin(5*t+1) + .02 * sin(7*t)
        if y < .395 or (i in (7, 8) and cos(t) > .83):
            couleur = LAIT
        if cos(t) > .97:
            y += .012
        return (x, y, z), couleur

    peau(o, [
        (-.589,.644,0,.068,.067,BRUN), (-.55,.605,0,.193,.155,OCRE),
        (-.49,.611,0,.24,.19,LAIT), (-.468,.613,0,.244,.194,ROUX),
        (-.363,.608,0,.244,.211,OCRE), (-.226,.568,0,.264,.221,ROUX),
        (-.214,.566,0,.265,.224,LAIT), (-.071,.558,0,.269,.243,LAIT),
        (.05,.565,0,.27,.238,LAIT), (.063,.567,0,.271,.236,ROUX),
        (.175,.581,0,.272,.22,OCRE), (.265,.591,0,.27,.197,ROUX),
        (.356,.57,0,.231,.173,OCRE), (.411,.551,0,.158,.137,BRUN),
        (.44,.552,0,.078,.08,BRUN)
    ], 20, True, pie)


def membres(o, levee):
    for s in (-1, 1):
        # Les aplombs sont décalés, jusqu'aux deux onglons de chaque sabot.
        for avant in (True, False):
            z = s * (.131 if avant else .121)
            x = (.274 if avant else -.438) + s * (.041 if avant else -.046) * (-1 if levee else 1)
            if avant:
                haut = [(.23,.719,z*.52,.056,.038,ROUX), (.233,.569,z*.77,.105,.074,OCRE),
                        (.226,.452,z*.95,.103,.071,ROUX), (.151+.38*x,.371,z,.073,.056,ROUX),
                        (x-.006,.274,z,.042,.042,ROUX), (x+.003,.238,z,.048,.043,LAIT)]
            else:
                haut = [(-.411,.75,z*.48,.068,.039,ROUX), (-.421,.622,z*.93,.139,.096,OCRE),
                        (-.426,.492,z,.139,.096,ROUX), (-.383,.374,z,.102,.074,ROUX),
                        (x-.015,.292,z,.062,.048,BRUN), (x-.037,.233,z,.047,.039,LAIT)]
            peau(o, haut + [(x-.015,.135,z,.028,.027,LAIT), (x-.016,.097,z,.038,.035,0xF4D4AA),
                            (x,.057,z,.032,.032,0xC49772), (x+.01,.038,z,.031,.031,BRUN)], 8)
            for cote in (-1, 1):
                v = z + cote * .018
                peau(o, [(x,.061,v,.034,.017,0x684738), (x+.013,.025,v,.058,.024,0x463534),
                         (x+.016,.001,v,.056,.023,ENCRE)], 6)
    boule(o,.149,.097,.113,'uni',0xF0B492,(-.338,.331,0))
    for s in (-1, 1):
        for x in (-.384,-.288):
            o.tube([(x,.275,.054*s),(x+.003,.213,.063*s)], [.017,.01], 'uni', 0xD58468, 5)
    d = -1 if levee else 1
    o.tube([(-.462,.789,0),(-.574,.789,0),(-.604,.724,.032*d),(-.617,.542,.094*d),
            (-.641,.362,.123*d),(-.612,.282,.168*d)], [.043,.034,.025,.014,.013,.02], 'uni', LAIT, 7)
    o.tube([(-.64,.345,.137*d),(-.616,.256,.182*d),(-.575,.194,.217*d),(-.536,.162,.251*d)],
           [.014,.036,.032,.001], 'uni', 0x49241C, 7)


def tete(o):
    # Blason blanc, deux lunettes rousses, ganaches sous les yeux.
    def masque(i, t, p, couleur):
        x, y, z = p
        if 1 <= i <= 5 and cos(t) > .93 - abs(3-i) * .11:
            couleur = LAIT
        if abs(z) > .05 and i == 4:
            y -= .016 * sin(t)**2
        return (x, y, z), couleur

    peau(o, [(0,.05,0,.045,.067,LAIT), (.004,.031,0,.081,.109,OCRE),
             (.006,.0,0,.098,.119,ROUX), (.013,-.065,0,.122,.132,ROUX),
             (.021,-.097,0,.122,.127,OCRE), (.023,-.164,0,.115,.101,LAIT),
             (.061,-.214,0,.085,.074,LAIT), (.081,-.273,0,.074,.079,0xFBD6B4),
             (.082,-.299,0,.058,.06,BRUN)], 16, robe=masque)
    # Mufle retroussé et lèvre inférieure.
    peau(o, [(.104,-.247,0,.052,.067,0xF8D9BB),(.108,-.265,0,.071,.093,0xFFB08A),
             (.108,-.303,0,.061,.084,0xC47160),(.095,-.314,0,.05,.072,0x592B28),
             (.082,-.325,0,.046,.067,0xC68571),(.078,-.332,0,.034,.049,0xF0BD98)], 12)
    for s in (-1,1):
        boule(o,.012,.016,.024,'uni',0x452122,(.159,-.285,s*.049),(0,-s*32,-12))
        # Cornes en lyre. L'oreille est creusée vers l'avant.
        o.tube([(-.017,.006,.081*s),(-.022,.041,.153*s),(-.027,.079,.198*s),
                (-.006,.124,.216*s)], [.044,.035,.025,.015], 'uni', 0xEFD8A5, 8)
        o.tube([(-.008,.119,.214*s),(.012,.144,.213*s),(.032,.168,.196*s)],
               [.016,.011,.0006], 'uni', 0x624734, 7)
        with o.repere((-.036,-.024,.084*s), (0,-90*s,5*s), ech=(1,1,1)):
            peau(o, [(0,0,0,.017,.021,BRUN),(.069,-.009,0,.04,.023,ROUX),
                     (.136,-.007,0,.046,.026,OCRE),(.169,.009,0,.033,.018,BRUN),
                     (.193,.029,0,.003,.003,BRUN)], 7, True)
            boule(o,.077,.028,.011,'uni',0xDE8B69,(.125,0,-.021*s),(0,0,6),detail=0)
        boule(o,.038,.015,.022,'uni',0x8A3619,(.081,-.052,.096*s),(0,s*39,3),detail=0)
        boule(o,.026,.021,.017,'uni',ENCRE,(.088,-.074,.102*s),(0,s*41,-8))
        boule(o,.007,.008,.007,'uni',0xFFF2D7,(.104,-.069,.112*s),detail=0)
    for s in (-1,0,1):
        o.tube([(.018,.037,.036*s),(.082,.036,.038*s),(.115,-.028+.023*abs(s),.031*s+.011)],
               [.024,.025,.001], 'uni', 0xFFE7BF, 5)


def encolure(o, levee):
    if levee:
        ligne = [( .278,.614,0,.224,.164,ROUX),(.4,.621,0,.17,.151,OCRE),
                 (.487,.647,.004,.138,.123,ROUX),(.575,.692,.006,.113,.105,BRUN),(.65,.692,.012,.08,.071,BRUN)]
        pivot, rotation = (.63,.743,.015), (1,-9,25)
        collier, pente = (.522,.663,.009), 18
    else:
        ligne = [(.283,.576,0,.216,.139,ROUX),(.392,.561,0,.203,.146,OCRE),
                 (.493,.499,.009,.173,.129,ROUX),(.571,.429,.016,.135,.109,BRUN),(.663,.351,.02,.073,.076,BRUN)]
        pivot, rotation = (.665,.354,.019), (2,-4,9)
        collier, pente = (.549,.443,.013), -31
    peau(o, ligne, 13, True)
    with o.repere(collier, (0,0,pente)):
        # Cuir sombre et petite sonnaille évasée.
        h = .16 if levee else .162
        peau(o, [(-.032,0,0,h,.149,0x3B2016),(-.022,0,0,h+.004,.153,0xA35C29),
                 (.018,0,0,h+.003,.152,0x78401F),(.025,0,0,h,.148,0x381F15)], 14, True)
    with o.repere((.573,.513,.009) if levee else (.469,.307,.013), (0,0,6)):
        o.tournage([(.054,0),(.057,.013),(.045,.019),(.034,.079),(.012,.11),(.008,.138)],
                   'or',0xF6BC53,8,at=(0,-.126,0),ech=(.85,1,1.13))
        boule(o,.014,.013,.013,'uni',0x6B391B,(0,-.131,0),detail=0)
    with o.repere(pivot, rotation):
        tete(o)


def ferrandaise(levee):
    nom = 'signe-vache-levee' if levee else 'signe-vache'
    o = atelier.Ouvrage(nom, 1859)
    o.fin = False
    flanc(o)
    membres(o, levee)
    encolure(o, levee)
    sortie = atelier.SORTIE / 'refonte'
    with patch.object(atelier, 'SORTIE', sortie), patch.object(atelier, 'inscrire', print):
        o.finir(mousse=0, crasse=0, decoupe=2, ao=.68, rayons=32, portee=.35)


if __name__ == '__main__':
    ferrandaise(False)
    ferrandaise(True)
