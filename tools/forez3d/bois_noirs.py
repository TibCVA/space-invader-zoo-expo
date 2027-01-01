"""Loup des Bois Noirs. Seconde étude sur le squelette et les coupes de bois.py.

Les mèches sont peignées à même le volume. Une pointe partage les influences
d'os de sa racine. Aucune carte transparente, aucun os ajouté, une seule gouache.
Depuis la racine du dépôt, python tools/forez3d/bois_noirs.py
"""
from math import cos, sin, pi
from unittest.mock import patch

import numpy as np

import bois
from volume import SORTIE, V, rgb, unit


class Louvet(bois.Fourrure):
    """Repérer les panneaux du patron pendant leur confection."""

    def __init__(self):
        super().__init__()
        self.pans = {}

    def grille(self, n, m, sommet, boucle=False):
        debut = len(self.faces)
        premier = len(self.pts)
        super().grille(n, m, sommet, boucle)
        nom = 'robe' if (n, m) == (58, 18) else sommet.__name__
        if nom in ('robe', 'membre', 'face', 'fouet', 'pointe'):
            self.pans.setdefault(nom, []).extend(range(debut, len(self.faces)))
        if nom == 'membre':
            # Le tour de jambe dans le patron suit l'angle des articulations.
            for k in range(premier, len(self.pts)):
                self.fini[k][2] = ((k-premier) % (n+1))/n

    def touche(self, p, couleur, os='tete', fini=.82, lumiere=0):
        i = self.sommet(p, (0, 0), couleur, (0, fini, 0, 0, .52+.48*lumiere), os)
        self.uv[i] = (527/640, 392/640)
        return i

    def trait_fin(self, chemin, largeur, couleur, os='tete', fini=.82):
        n = len(self.pts)
        self.filet(chemin, largeur, couleur, (0, fini, 0, 0, .52), os, 5)
        for i in range(n, len(self.pts)):
            self.uv[i] = (527/640, 392/640)


def anatomie(f):
    """Bas du museau, babines retroussées, arcades, griffes et teinte des flancs."""
    membres = {i for t in f.pans["membre"] for i in f.faces[t]}
    for i, p in enumerate(f.pts):
        x, y, z = p
        r = f.fini[i][0]
        nom = list(f.os)[f.joints[i][0]]
        ton = f.teintes[i]/186
        if i in membres and z < 0:
            # La hanche vient mourir sous la ligne du dos.
            x *= 1-.44*bois.borne((y-39)/13)
            if y > 24:
                f.uv[i] = ((242+3.1*(z+25)+.58*(y-40))/640, (323-4.8*(y-36))/640)
        if nom in ('cou', 'bassin'):
            # Une ligne de dos bombée, le ventre rentré sous le rein.
            if y > 45:
                y += (y-45)*.064*np.exp(-((z-18)/13)**2)
                y -= max(0,y-64)*.51
            if y < 40:
                y += (40-y)*.17*np.exp(-((z+14)/9)**2)
            ton *= .92 if y > 41 else .76
        elif nom in ('queue', 'bout'):
            ton *= .86
        elif nom.startswith(('cuisse', 'jambe')):
            ton *= .88 if y > 27 else .78
        elif nom.startswith('pied'):
            axe = f.os[nom][0]
            x = axe[0]+1.12*(x-axe[0])
            z = axe[2]+1.13*(z-axe[2])
            ton *= .96
            if r == .97:
                f.fini[i][3] = .35
                f.uv[i] = ((226+4*(abs(x)-abs(axe[0])))/640, (312+4*(z-axe[2])-4*y)/640)
        elif nom in ('tete', 'machoire') or nom.startswith('oreille'):
            if r == .42:  # Crocs. Allonger surtout les deux canines supérieures.
                if abs(x) > 2.4 and 52.8 < z < 56.35:
                    if nom == 'tete':
                        y = 36.2+(y-36.2)*1.14
                        z += .25-max(0, 35-y)*.075
                    else:
                        y = 35.6+(y-35.6)*.94
                        z -= .16
                f.fini[i] = [.4, 0, 0, .61]
                ton = rgb('E9D1A8')/186 * (.69+.31*bois.borne(abs(y-35.85)/1.9))
            elif r == .34:
                ton *= .81
            elif r == .28:
                f.fini[i] = [.89, 0, 0, 0]
                ton *= .38
            elif nom == 'tete':
                # Le pli de la babine suit la racine de la grande canine.
                y += 1.24*np.exp(-((z-54)/3.2)**2-((y-36)/2.55)**2)
                ton *= .86
            if nom.startswith('oreille'):
                x *= 1.16
                z -= .22*(y-51)
            if nom == 'machoire':
                y -= .26
                a = .064
                y, z = (40+(y-40)*cos(a)-(z-44)*sin(a),
                        44+(z-44)*cos(a)+(y-40)*sin(a))
        f.pts[i] = V((x, y, z))
        f.teintes[i] = ton*186


def gorge(f):
    # Le repli de la joue ferme l'angle entre les mâchoires. Chaque ligne
    # de la muqueuse suit une part croissante de la rotation de la mandibule.
    def palais(i, j):
        fraction = j/6
        angle = pi*i/9
        epaisseur = 1-.34*sin(fraction*pi)
        p = (4.8*epaisseur*sin(angle), 39.8-4.1*fraction, 47.8+3.4*cos(angle))
        rouge = rgb('4B181C')*(.62+fraction*.34+.13*cos(angle))
        return f.touche(p, rouge, ('tete','machoire',fraction), .69)

    f.grille(18, 6, palais, True)


def regard(f, s):
    """Œil en amande, sous une arcade noire oblique. Les deux paupières
    se rejoignent dans les coins, même quand on regarde la tête de profil."""
    centre = V((5.48*s, 45.96, 49.98))
    normale = unit(V((.49*s, .08, .87)))
    droite = unit(V((.87*s, 0, -.49)))
    haut = unit(s*np.cross(normale, droite))

    def local(x, y, z):
        return centre+droite*x+haut*(y+.265*x)+normale*z

    def amande(largeur, h, profondeur, couleur, fini=.65, lueur=0, dx=0, dy=0, coin=0):
        debut = len(f.pts)
        f.touche(local(dx, dy, profondeur+.1), couleur, fini=fini, lumiere=lueur)
        for i in range(16):
            t = i*pi/8
            x, y = cos(t), sin(t)
            p = local(dx+x*largeur, dy+y*h*(1-coin*abs(x)), profondeur)
            f.touche(p, couleur, fini=fini, lumiere=lueur)
        for i in range(16):
            abc = (debut, debut+1+i, debut+1+(i+1)%16)
            f.faces.append(abc if s == 1 else abc[::-1])

    amande(2.56, 1.2, .14, '180F10', coin=.47)
    amande(1.76, .815, .26, '824511', .48, .14, coin=.35)
    amande(1.17, .706, .38, 'D18B26', .43, .29, dx=-.19, dy=-.01, coin=.12)
    amande(.56, .64, .515, '120C0B', .44, dx=-.37)
    amande(.186, .169, .667, 'FFFADB', .2, 1, -.62, .32)

    f.trait_fin([local(*p) for p in [(-2.51,.01,-.06), (-1,.71,.26),
                (1,.81,.19), (2.95,.49,-.13), (4.28,.13,-.86)]],
                [.08,.32,.37,.31,.012], '211613')
    f.trait_fin([local(*p) for p in [(-2.46,.36,-.07), (-1.24,1.18,.16),
                (.38,1.56,.04), (2.43,1.37,-.29), (4.8,1.18,-.98)]],
                [.06,.26,.38,.19,.014], '755D46')
    # Le trait de joue, plus sombre à son départ sous la paupière.
    f.trait_fin([(6.5*s,45.1,49.29), (8.35*s,44.86,47.94),
                 (10.84*s,44.92,45.41), (13.39*s,45.36,41)],
                [.24,.33,.23,.012], '362821')
    for j in range(3):
        y = 38.6+j*.52
        f.trait_fin([(s*4.85,y,55), (s*6.37,y-.38,54+j*.28),
                     (s*(9.6+j*.81),y-1.42,50.2+j*.24)],
                    [.068,.043,.005], 'CDBA9A' if j != 1 else '402B1E')


def toison(f):
    rng = np.random.default_rng(1673)
    pts, uv = V(f.pts), V(f.uv)
    triangles = np.array(f.faces)
    a, b, c = pts[triangles.T]
    croix = np.cross(b-a, c-a)
    surface = np.linalg.norm(croix, axis=1)*.5
    normales = np.zeros_like(pts)
    for indices in triangles.T:
        np.add.at(normales, indices, croix)
    for i, j in f.raccords:
        normales[i] = normales[j] = normales[i]+normales[j]
    noms = list(f.os)

    # Indices du brossage dans pelage.ts, transmis à la peau et à ses mèches.
    zones = dict(robe=.055, membre=.11, face=.17, fouet=.23, pointe=.29)
    for panneau, faces in f.pans.items():
        for i in np.unique(triangles[faces]):
            f.fini[i][3] = zones[panneau]

    def implanter(face, panneau, poids):
        ids = triangles[face]
        p = poids @ pts[ids]
        x, y, z = p
        cote = 1 if x >= 0 else -1
        n = unit(poids @ normales[ids])
        if n @ croix[face] < 0:
            n = -n
        # Sens de pousse, longueur et épaisseur suivant la région du corps.
        if panneau == 'robe':
            if y < 29 and abs(z) > 14:
                return
            nuque = np.exp(-((z-22)/12)**2)
            flux = V((.18*cote, -.63 if y < 54 else .12, -1.12))
            if y < 36 and z > 18:
                flux = V((.22*cote, -1, -.3))
            longueur = 3.6+1.6*nuque
            levee = .19+.10*nuque
        elif panneau == 'membre':
            if y < 4 or y > 49 or n[0]*cote < -.56:
                return
            flux = V((.05*cote, -1, -.42 if y > 23 else -.15))
            longueur, levee = (3.85 if y > 21 else 2.3), .26
        elif panneau == 'face':
            if abs(x) < 7.7 or z < 33 or y < 35.5:
                return
            flux = V((.83*cote, -.58 if y < 46 else .06, -1))
            longueur, levee = 4.5, .31
        elif panneau == 'pointe':
            if y < 54:
                return
            flux, longueur, levee = V((cote*.22, 1, -.27)), 1.26, .21
        else:
            if z > -30:
                return
            flux = V((.15, -.5-max(0,-z-47)*.067, -1+max(0,-z-51)*.066))
            longueur, levee = 5.2, .28
        direction = unit(flux-n*(flux@n))
        travers = unit(np.cross(direction, n))
        if travers@travers < .99:
            return
        direction = unit(direction+rng.uniform(-.23,.23)*travers)
        longueur *= rng.uniform(.72, 1.23)
        taille = longueur*rng.uniform(.07,.17)
        longueur_normale = longueur*levee*rng.uniform(.65, 1.24)
        # Interpoler les influences des trois sommets sur la couture de chaque os.
        mix = np.zeros(len(noms))
        for i, w in zip(ids, poids):
            for os, part in zip(f.joints[i], f.weights[i]):
                mix[os] += w*part
        j, k = np.argsort(mix)[-2:]
        os = (noms[j], noms[k], mix[k]/(mix[j]+mix[k]))
        # Échantillon de gouache pris au pied de la mèche. Le tracé se prolonge
        # dans la direction du poil en respectant les axes locaux du patron.
        q = poids @ uv[ids]
        delta = np.diff(pts[ids],axis=0)
        axes = np.linalg.pinv(delta) @ np.diff(uv[ids],axis=0)
        def ligne(d):
            v = d @ axes
            return v / max(1, np.linalg.norm(v)*104)
        sens, largeur = ligne(direction), ligne(travers)
        noir = .77 if (y < 40 and z > 15) or (y < 29 and panneau != 'fouet') else .89
        teinte = (.83+.39*rng.random())*noir
        courbe = rng.uniform(-.16,.16)
        debut = len(f.pts)

        def pointe(u, v, h, ton):
            p1 = p + direction*(longueur*v) + travers*(taille*u+courbe*longueur*v*v)
            p1 += n*(longueur_normale*h)
            i = f.point(p1, 640*np.clip(q+longueur*v*sens+taille*u*largeur, .01, .99), os,
                        force=ton*teinte, mat=(0,.96,.2+.8*v,.5+.5*u,zones[panneau]))
            if y > 52 and v > .75:
                f.teintes[i] *= V((1.10,1.03,.96))

        # L'éventail passe sous la peau, affleure à mi-longueur et finit
        # en deux pointes de longueurs distinctes dans la lumière.
        pointe(-1, 0, -.27, .88)
        pointe(1, 0, -.27, .94)
        pointe(-.67, .41, .47, 1.1)
        pointe(.56, .48, .57, 1.02)
        pointe(-.23, 1, 1, 1.21)
        pointe(.48, rng.uniform(.68,.95), .75, 1.03)
        for t in ((0,1,2), (1,3,2), (2,3,4), (3,1,5)):
            f.faces.append(tuple(debut+i for i in t))

    for panneau, densite in [('robe',.15),('fouet',.155),('membre',.19),
                             ('face',.41),('pointe',.22)]:
        for i in f.pans[panneau]:
            nb = int(surface[i]*densite+rng.random())
            for _ in range(nb):
                implanter(i, panneau, rng.dirichlet([1,1,1]))


def bois_noirs():
    with patch.object(bois, 'Fourrure', Louvet):
        f = bois.loup()
    anatomie(f)
    gorge(f)
    for s in (-1, 1):
        regard(f, s)
    toison(f)
    return f


if __name__ == '__main__':
    bois_noirs().glb(SORTIE/'bois-noirs.glb')
