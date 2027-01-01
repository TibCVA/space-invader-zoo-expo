"""Le loup des Bois Noirs, en volume autour du squelette de combat.

Seule source, la gouache du jeu img/creatures/ermitage_t3.webp. Les patrons
sont donnés dans ses 640 × 640 pixels, origine en haut à gauche. Le dos, le
ventre, les membres, la tête et le fouet ont chacun leur coupe et leur grain.
"""
from math import pi
import numpy as np
from volume import Forme, V, TAU, sin, cos, pelage, peau, oeil, SORTIE

NEUTRE = V([186]*3)
TRUFFE = (0, .34, .04, 0, 0)
IVOIRE = (0, .42, 0, 0, .06)


def borne(x):
    return min(1, max(0, x))


class Fourrure(Forme):
    """Le dessin courant se pose sur l'enveloppe, les plis suivent la peau."""

    def point(self, p, uv, os, force=1, mat=pelage):
        i = self.sommet(p, (0, 0), NEUTRE*force, mat, os)
        self.uv[i] = tuple(V(uv)/640)
        return i

    def pigment(self, debut, xy):
        for k in range(debut, len(self.pts)):
            self.uv[k] = tuple(V(xy)/640)

    def grain(self, p, rayon, xy, os, force=1, mat=peau, n=8, m=5):
        debut = len(self.pts)
        self.boule(p, rayon, NEUTRE*force, mat, os, n, m)
        self.pigment(debut, xy)

    def ligne(self, pts, rayons, xy, os, force=1, mat=peau, n=6):
        debut = len(self.pts)
        self.filet(pts, rayons, NEUTRE*force, mat, os, n)
        self.pigment(debut, xy)


def loup():
    f = Fourrure()
    dos = f.lier('bassin', (0, 41, -6))
    cou = f.lier('cou', (0, 44, 17), dos)
    tete = f.lier('tete', (0, 50, 33), cou)
    machoire = f.lier('machoire', (0, 40, 44), tete)
    queue = f.lier('queue', (0, 42, -31), dos)
    bout = f.lier('bout', (0, 33, -50), queue)
    # De la croupe au poitrail. Haut du dos, flanc et dessous du ventre
    # sont pointés indépendamment, en contournant l'oreille du dessin.
    tronc = [
        # z, y, rx, ry, puis trois points sur le lavis
        (-39, 42, .1, .1, 234, 273, 232, 297, 221, 335),
        (-37, 42, 6, 9, 235, 253, 234, 293, 220, 354),
        (-31, 42, 11, 14, 250, 253, 242, 300, 230, 371),
        (-25, 42, 12, 16, 274, 240, 265, 293, 252, 371),
        (-19, 43, 11, 14.6, 295, 235, 284, 289, 274, 369),
        (-12, 43.5, 10.2, 12.4, 320, 241, 310, 298, 298, 379),
        (-6, 44, 11, 13, 336, 235, 321, 300, 319, 388),
        (1, 44, 12.2, 15.2, 354, 223, 335, 303, 332, 386),
        (8, 45, 13.5, 18.3, 375, 208, 356, 302, 359, 393),
        (14, 46, 14.5, 20.8, 402, 197, 379, 301, 382, 402),
        (19, 46.5, 15.1, 21.6, 422, 193, 411, 304, 401, 412),
        (23, 46, 14.8, 21.2, 441, 192, 422, 308, 421, 420),
        (27, 45.6, 14.2, 19.7, 463, 201, 438, 306, 443, 427),
        (31, 44.8, 13.2, 17.5, 486, 220, 455, 305, 458, 437),
        (34, 44, 12, 15, 493, 231, 458, 314, 475, 441),
        (37, 44, 10, 12.3, 501, 237, 457, 334, 487, 429),
        (40, 43, 7.5, 10, 506, 242, 453, 341, 497, 424),
        (42, 43, 3.7, 7.5, 508, 245, 451, 343, 503, 413),
        (43, 43, .1, .1, 510, 247, 450, 346, 507, 413),
    ]

    def robe(a, j):
        z, y, rx, ry, *dessin = tronc[j]
        s, c = sin(a), cos(a)
        volume = 1+(.022*sin(11*a+z*.14)+.012*cos(a*17-z*.08)+.012*sin(22*a+.25*z))*min(rx*.18, 1)
        # La bordure ondulée est cousue à la peau. Les vagues du garrot
        # et de la collerette continuent dans la direction du poil.
        crin = (.59+.41*sin(23*a+.45*z))**2 * max(0,1-abs(z-23)/14)
        volume += crin*.096
        p = V((-rx*s*volume, y+ry*c*volume, z-crin*2.7))
        # La région centrale réserve davantage de place au sens du poil.
        k = np.arccos(c)/pi*2
        u, v, w = V(dessin).reshape(3,2)
        uv = u*(1-k)+v*k if k<=1 else v*(2-k)+w*(k-1)
        os = (dos, cou, borne((z-15)/19))
        return p, uv, os

    f.grille(58, len(tronc)-1, lambda i,j:f.point(*robe(i*TAU/58, j)), True)

    # Les quatre membres sont continus jusque dans la paume. Les points
    # placés au coude et au jarret appartiennent aux deux segments voisins.
    for i, s in enumerate((-1, 1, -1, 1), 1):
        av = i<=2
        x = s*(10.65 if av else 9.15)
        z = 18 if av else -25
        g = 15.5+3.5*s if av else -18+2*s
        h = 29+7*s if av else -31+6*s
        cuisse = f.lier('cuisse'+str(i), (x, 45 if av else 42, z), dos)
        jambe = f.lier('jambe'+str(i), (x, 24 if av else 21, g), cuisse)
        pied = f.lier('pied'+str(i), (x*1.15, 5, h), jambe)
        # hauteur, avancée, demi-épaisseurs, UV arrière et avant, peau
        if av:
            sections = [
                (56, 21, 1, 1, 391, 242, 417, 255, 0),
                (53, 20, 4, 5, 370, 253, 417, 274, 0),
                (47, 18, 6.3, 8, 353, 270, 418, 301, .04),
                (40, 18, 6.9, 8.2, 350, 292, 415, 333, .45),
                (34, 18+.25*(g-16), 6.1, 7.4, 351, 337, 410, 364, .8),
                (28, 1+g, 5.45, 6.55, 346, 379, 408, 390, .99),
                (24, g, 4.95, 5.6, 338, 417, 408, 405, 1.38),
                (21, g+.13*(h-g), 4.85, 5.25, 350, 436, 410, 421, 1.9),
                (16, g+.4*(h-g), 4.1, 4.4, 375, 465, 406, 445, 2),
                (10, g+.75*(h-g), 3.5, 4, 402, 491, 422, 472, 2),
                (6, h-.45, 3.5, 3.3, 417, 508, 441, 493, 2.2),
                (4, h, 3.2, 3.3, 422, 522, 446, 504, 2.85),
                (2, h, 2.4, 2, 430, 533, 453, 517, 3),
            ]
        else:
            sections = [
                (55, -25, 1.1, 1.8, 249, 255, 271, 245, 0),
                (50, -27, 5.7, 7.5, 228, 276, 270, 254, .02),
                (43, -26, 7, 10.7, 213, 299, 267, 283, .15),
                (36, -24, 7.25, 11.3, 201, 329, 261, 322, .46),
                (29, -22+2*s, 6.6, 10.1, 186, 370, 251, 359, .88),
                (25, g, 5.85, 8.5, 173, 397, 244, 386, 1.05),
                (21.4, g-1, 5.4, 8.75, 162, 412, 229, 404, 1.39),
                (18.05, g+.33*(h-g)-1, 4.65, 9.2, 149, 425, 194, 431, 1.82),
                (15.15, h+1.5, 3.9, 6.1, 139, 433, 164, 436, 2),
                (12.45, h-1.11, 3.55, 4.56, 132, 448, 152, 448, 2),
                (9, h-1.54, 3.2, 3.59, 121, 476, 139, 480, 2),
                (5, h, 3.35, 3.27, 115, 506, 134, 505, 2.36),
                (2, h, 2.75, 2.5, 123, 522, 136, 519, 3),
            ]

        def membre(u, j):
            y, cz, rx, rz, x1, y1, x2, y2, k = sections[j]
            a = TAU*u/16
            v = np.arccos(-cos(a))/pi
            os = [dos, cuisse, jambe, pied]
            b = min(int(k), 2)
            centre = x*(1+.15*borne((26-y)/21))
            p = (centre-rx*sin(a), y, cz+rz*cos(a))
            uv = (x1+(x2-x1)*v, y1+(y2-y1)*v)
            return f.point(p, uv, (os[b], os[b+1], k-b), 1.01-.07*sin(a)*s)
        f.grille(16, len(sections)-1, membre, True)
        x *= 1.15
        # Coussinet, quatre doigts étagés et griffes courbes.
        def patte(dx, dz, largeur, longueur, hauteur, u1, u2):
            origine = len(f.pts)
            f.boule((x+dx, hauteur, h+dz), (largeur, hauteur, longueur), NEUTRE, pelage, pied, 10, 5)
            for n in range(origine, len(f.pts)):
                a,b,c = f.pts[n]
                v = .5+.5*(a-x-dx)/largeur
                w = .46+.46*(c-h-dz)/longueur
                f.uv[n] = ((u1+v*(u2-u1))/640, (526+27*w+23*(1-b/hauteur*.5) if u1>300 else 500+17*w+15*(1-b/hauteur*.5))/640)
                f.teintes[n] *= .76+.3*borne(b/hauteur)
        if av:
            patte(0, 1.55, 4.6, 5.35, 3.45, 531, 567)
        else:
            patte(0, 1.55, 4.3, 5.25, 3.05, 119, 134)
        for k in range(4):
            dx = (k-1.5)*2.12
            dz = 5.65-.56*abs(dx)
            u = 535+7*k if av else 123+2*k
            patte(dx,dz,1.54,3,2.19,u,u+8)
            f.ligne([(x+dx,2.6,h+dz+1.8),(x+dx,2.15,h+dz+2.9),
                     (x+dx,1.56,h+dz+3.7),(x+dx,.63,h+dz+4.1)],
                    [.63,.66,.45,.025], (575,401), pied, 1.14, TRUFFE,5)
        if av:
            f.lier('oreille'+str(i), (7.7*s,52,38), tete)

    # Fouet. Chaque anneau est repéré entre le bord doré et la frange
    # grise de la queue peinte. La courbe tourne en suivant le bassin.
    panache = [
        (-29,44,.0,4, 192,282,176,340),
        (-34,43,.3,6.5, 180,283,172,358),
        (-39,41,.6,7.7, 161,290,158,369),
        (-45,38,1,8.45, 131,302,138,383),
        (-51,34.5,1.8,8.86, 101,321,119,388),
        (-57,31,3.2,8.67, 75,341,98,399),
        (-61,27.2,4.5,8, 55,359,82,407),
        (-64,23,6,6.5, 44,378,72,411),
        (-65,19.8,7.4,5.3, 41,395,67,420),
        (-64.7,15.1,8.7,3.64, 45,415,60,437),
        (-63.45,11.6,9.6,1.9, 51,438,60,444),
        (-61,8.65,10,.12, 52,441,57,446),
    ]

    def fouet(i,j):
        z,y,x,r,u1,v1,u2,v2 = panache[j]
        debut, fin = panache[max(0,j-1)], panache[min(len(panache)-1,j+1)]
        b = np.arctan2(debut[1]-fin[1],debut[0]-fin[0])
        a = i*TAU/36
        onde = r*(1+.054*sin(7*a+.45*j)+.043*sin(11*a-.21*j)+.029*cos(14*a-.31*j))
        longueur=borne((j-5)/3)*borne((11-j)/2)*1.41*(1+sin(9*a-.15*j))
        p = (x+onde*sin(a),y+onde*cos(a)*cos(b)-longueur*sin(b),z-onde*cos(a)*sin(b)-longueur*cos(b))
        v = np.arccos(cos(a))/pi
        return f.point(p, (u1+(u2-u1)*v,v1+(v2-v1)*v), (queue,bout,borne((j-3)/4)),1.01)
    f.grille(36,len(panache)-1,fouet,True)
    visage(f,tete,machoire)
    return f


def visage(f, tete, machoire):
    # Sur chaque parallèle, cinq valeurs par repère. Les trois premières
    # sculptent le crâne et les deux autres posent le poil de la gouache.
    # L'axe médian passe entre les sourcils puis sur le chanfrein. Aux
    # commissures on contourne la gueule, sans peindre les dents sur la joue.
    crane = [
        [(0,35,57,569,409),(2,35,57,562,409),(3.8,35.6,56,552,408),
         (4.6,36.4,54,545,406),(5,38,51,538,400),(5.4,39,49,532,394),
         (5.9,39.5,47,525,390),(6.5,38.9,45,519,391),(6.6,35,43,515,399),
         (6,33,39,506,406),(4,33,35,494,410),(0,33,33,480,416)],
        [(0,36.2,59,569,407),(2,36.2,58.7,561,407),(4.1,36.6,57.3,554,405),
         (5,37.5,55,547,403),(5.6,38.5,52,541,398),(6.1,39.6,49,534,392),
         (6.9,40,47.1,526,388),(8,39.5,45.3,516,388),(9.3,36.8,42,502,392),
         (10.1,35.4,38,482,395),(7.6,35,33,467,397),(0,35,30,454,403)],
        [(0,38.2,59.7,569,400),(2.2,38.2,59.4,563,400),(4.25,38.3,57.9,554,398),
         (5.3,38.9,55.3,548,396),(5.9,39.7,52.6,541,392),(6.7,40.6,50,533,388),
         (7.9,41.2,48,524,383),(9.5,40,46,512,383),(11.1,38.5,43.8,497,382),
         (12.7,38,39,477,382),(10.6,38,34,459,383),(0,38,27,444,385)],
        [(0,40.1,58.8,568,389),(2,40.2,58.4,562,390),(3.9,40.5,56.6,556,390),
         (4.85,41,54.4,550,387),(5.5,41.7,52.6,543,383),(6.6,42.1,50,533,380),
         (8.2,42.9,48.6,521,373),(10,42.5,46,508,373),(11.9,41.5,44,492,371),
         (13.5,41.2,40,471,371),(12,41,34,453,373),(0,41,25,436,374)],
        [(0,42.8,54.9,559,375),(1.8,42.9,54.6,554,375),(3.15,43,53.3,549,375),
         (3.8,43.4,52.5,545,371),(4.65,43.7,51.1,539,368),(6.25,44,49,530,367),
         (8.1,44.4,47.7,518,365),(10,44.5,46,505,364),(12,44.2,43.8,488,362),
         (13.8,44,39,468,361),(12.9,44,34,451,363),(0,44,24,430,365)],
        [(0,45.2,52.2,554,361),(1.8,45,52,548,361),(3.4,44.6,50.6,540,361),
         (4,44.6,50,536,358),(5.2,44.9,49,531,357),(6.4,45.3,48.4,525,356),
         (7.7,45.9,47.8,519,355),(9.7,46,46.3,504,355),(11.9,46.2,44,489,354),
         (13.3,46,40,470,353),(12.5,46,34,451,352),(0,46,25,430,351)],
        [(0,46.3,51.8,553,355),(2.1,46.4,51.4,547,355),(3.5,45.3,50.3,540,357),
         (4,45.3,49.9,536,354),(5.35,45.9,49.55,530,352),(6.64,46.4,48.6,524,351),
         (7.6,46.6,47.85,519,351),(9.5,46.9,46.6,505,351),(11.6,47,44,487,350),
         (13.2,47,40,468,349),(12.3,47,34,449,347),(0,47,25,428,348)],
        [(0,47.5,51.6,552,349),(2,47.9,51.5,546,349),(3.5,46.6,50.6,540,353),
         (4,46.3,50.35,536,349),(5.45,46.95,49.9,530,347),(6.8,47.15,49.1,523,347),
         (7.8,47.2,48.4,517,348),(9.6,47.4,46.8,504,350),(11.65,47.8,44,488,348),
         (13.1,48,40,466,345),(12.5,48,34,450,343),(0,48,26,430,344)],
        [(0,50,51,551,338),(2,50,51,545,338),(3.7,48.1,51.2,539,347),
         (4.45,47.7,51.1,535,343),(5.7,48.15,50.4,529,341),(7,48.3,49.3,522,341),
         (8.6,48.55,48.2,513,342),(10,49,46.5,499,344),(11.5,49.5,44,484,342),
         (12.5,49.5,40,466,340),(12,49.5,34,450,337),(0,49,26,430,338)],
        [(0,52,49.5,549,327),(1.8,52,49.5,544,327),(3.9,51.2,49.5,538,332),
         (5.2,51,49,532,332),(6.3,51,48.4,526,332),(7.5,51.2,47.5,516,332),
         (8.6,51.3,46.5,506,332),(10,51.5,45,496,331),(11,51.7,43.5,483,331),
         (12,51.8,40,467,330),(11.6,52,35,456,330),(0,52,27,437,326)],
        [(0,55.2,45.1,542,309),(1.7,55.1,45,537,309),(3.4,55,45,533,311),
         (4.5,54.9,45,529,314),(5.6,54.7,44.4,524,318),(6.6,54.4,44,516,324),
         (7.7,54.1,43.4,506,326),(8.9,54,42.3,496,327),(10,54,41,483,328),
         (10.8,54,39,471,326),(10.3,54,35,459,319),(0,54.5,28,442,316)],
        [(0,56.9,40.4,534,293),(1.4,56.9,40.3,531,292),(2.5,56.8,40.1,529,295),
         (3.6,56.6,40,525,297),(4.6,56.5,39.7,523,296),(5.5,56.4,39.1,519,293),
         (6.4,56.3,38.5,516,286),(7,56.3,37.7,510,276),(7.5,56.2,37,504,264),
         (7.9,56.1,35,495,247),(7,56,33,477,242),(0,56,30,460,238)],
        [(0,57.2,34,531,282)]*12
    ]

    def face(i,j):
        d = i-11
        x,y,z,u,v = crane[j][abs(d)]
        if j == len(crane)-1 and abs(d)>6:
            u,v=463,236
        iris = 5<=j<=7 and 3<=abs(d)<=5
        joue = (1 if j in (2,4,7,9) else 0)*max(0,1-abs(9-abs(d))*.63)
        return f.point(((x+joue*.93)*(1 if d>=0 else -1),y-joue*.16,z-joue*1.6),
                       (u,v),tete,1.26 if iris else 1.04,oeil if iris else pelage)
    f.grille(22,len(crane)-1,face,True)

    # Truffe humide, nez un peu retroussé. Le sommet porte le reflet frais.
    nez = [(36.5,.3,.5,59,407),(37.25,2.02,1.51,59,404),
           (38.3,3.08,1.9,59.2,399),(39.33,3.47,1.97,59.1,395),
           (40.15,3.11,1.96,58.8,393),(40.65,2.35,1.47,58.5,390),
           (40.85,.05,.05,58.1,389)]

    def truffe(i,j):
        y,rx,rz,z,v=nez[j]
        a=TAU*(i/20-.5)
        return f.point((rx*sin(a),y,z+rz*cos(a)),(571+min(9,414-v)*sin(a),v),tete,1,TRUFFE)
    f.grille(20,len(nez)-1,truffe,True)
    for s in (-1,1):
        f.grain((s*2.19,38.68,60.45),(.76,.49,.27),(524,395),tete,.72,peau)
        oreille(f,s)
    museau(f,tete,machoire)


def oreille(f,s):
    os='oreille'+str(1 if s<0 else 2)
    # Bord interne, pli du pavillon, liseré externe. La pointe s'incline
    # vers l'extérieur. Le revers reprend les touches courtes de la nuque.
    lobes = [
        (50,3.6,12,43,38,1, 520,474,315),
        (52.4,3.3,12.5,44,38,1.7, 519,469,311),
        (54,4.5,12.7,44,37.8,2.1, 516,469,304),
        (56.5,6.2,12.6,43,37,2.4, 510,471,290),
        (59,7.7,12.3,41.9,36.6,2.1, 504,475,276),
        (61,9,12,40.5,36.9,1.2, 499,480,264),
        (62.7,10,11.5,39,37.1,.6, 496,484,258),
        (64,11.3,11.3,37.55,37.55,0, 491,491,253),
    ]

    def pointe(i,j):
        y,x1,x2,z1,z2,d,u1,u2,v=lobes[j]
        a=TAU*i/20*s
        t=(1+sin(a))/2
        pl=sin(pi*t)
        face=cos(a)>=-1e-9
        creux=.85*cos(a)-d*pl**3 if face else d*1.6*cos(a)
        uv=(u1+(u2-u1)*t,v) if face else (459-33*t,305-3*(y-50))
        return f.point((s*(x1+(x2-x1)*t),y,z1+(z2-z1)*t+creux),uv,os,1.07 if face else 1)
    f.grille(20,len(lobes)-1,pointe,True)


def museau(f,tete,machoire):
    noir=(527,392)
    sang=(534,400)
    ivoire=(545,413)
    # Le palais et la langue bougent indépendamment.
    f.grain((0,39.1,46),(6.28,3.2,4.77),noir,tete,1,peau,12,8)
    f.grain((0,38.34,50.1),(4.62,1.21,6.21),sang,tete,.65,peau,12,6)
    # Mandibule courbe. Chaque rang indique la couleur de la frange et
    # le bas du menton, loin du noir de la babine dans l'image.
    os = machoire
    bas=[(39,36.4,3.6,3.4,498,391,481,401),
         (43,36.9,5.63,3.2,509,389,494,398),
         (46,36.95,5.89,2.4,514,393,507,400),
         (48.6,36.4,5.35,2.4,517,399,512,405),
         (51.3,35.4,4.62,2.6,522,406,517,406),
         (54,34.2,4.17,2.45,526,412,521,411),
         (56.2,33.5,3.5,2.11,528,415,522,412),
         (57.6,33.33,2.62,1.75,529,416,523,411),
         (57.9,33.2,.4,.37,529,416,523,411)]

    def mandibule(i,j):
        z,y,rx,ry,u,v,w,t=bas[j]
        a=TAU*i/16
        k=(1-cos(a))/2
        return f.point((-rx*sin(a),y+ry*cos(a),z),(u+k*(w-u),v+k*(t-v)),os,1)
    f.grille(16,len(bas)-1,mandibule,True)
    # Deux arcs de gencive remplissent le creux sous la lèvre et
    # reçoivent chacun leur rang de dents. La gorge est souple entre les os.
    def gencive(coupes, parent, xy, force):
        def point(i,j):
            z,y,rx,ry=coupes[j]
            a=TAU*i/14
            os=parent(j) if callable(parent) else parent
            return f.point((-rx*sin(a),y+ry*cos(a),z),xy,os,force,peau)
        f.grille(14,len(coupes)-1,point,True)

    gencive([(43,38,4.8,2.3),(46,38.4,5.9,1.96),(49,39,5.3,1.24),
             (51.4,38.4,4.88,1.55),(53.6,37.45,4.36,1.42),(55.5,36.8,3.74,1.63),
             (56.75,36.31,2.81,1.46),(57.4,36,1.08,1.16),(57.6,36,.05,.01)],
             tete,(527,397),.82)

    gencive([(39,37,4,1.5),(44,37.8,5.2,2.3),(46,37.65,5.6,2.05),
             (48.6,37,5.04,1.77),(51.3,36.6,4.42,1.4),(54,35.65,3.99,1.14),
             (56.2,34.68,3.38,1.12),(57.4,34.3,2.38,.98),(57.88,34.2,.18,.13)],
             os,(534,400),.78)
    gencive([(40,38,3.3,1.2),(44,38,5.62,2.4),(46,38.4,5.4,1.9),
             (48,38.6,4.5,1.44),(50,38,3.15,1.53)],
             lambda j:(tete, machoire,.55), (524,397),.9)
    gencive([(43,39,2.45,1.15),(47,39,3.5,1.25),(50,38.2,3.25,1.15),
             (53,36.8,2.76,1.12),(55,36,2.2,.8),(56.5,35.6,.2,.18)],
             os,(541,418),1.12)

    for s in (-1,1):
        f.ligne([(6.3*s,38.5,45),(5.9*s,39.38,47),(5.4*s,39,49),(5.06*s,37.8,51),
                 (4.64*s,36.4,54),(3.75*s,35.64,56),(2*s,35.12,57),(0,35.1,57.2)],
                [.7,.57,.55,.46,.45,.46,.43,.41],noir,tete,1.4,peau)
        f.ligne([(s*rx*.88,y+ry*.47,z) for z,y,rx,ry,*_ in bas[:-1]]+[(0,34.12,58.27)], [.4,.61,.7,.68,.57,.52,.44,.42,.39],
                noir,os,1.6,peau)
        for x,y,z,r,h in [(4.5,39,49,.42,.99),(4.2,38.3,50.6,.62,1.23),(4,37.3,52,.62,1.2),
                          (3.36,36.02,55.48,.86,3.12),(2,35.34,56.7,.51,1.36),
                          (1.2,35.36,56.95,.47,1.27),(.4,35.3,56.96,.47,1.15)]:
            f.ligne([(s*x,y,z),(s*x,y-h*.5,z-.03),(s*x*.98,y-h,z-.88*r)],
                    [r,r*.69,.04],ivoire,tete,1.19,IVOIRE)
        for x,y,z,r,h in [(4.54,38.11,47,.55,1.13),(4.28,37.54,48.55,.55,1.23),
                          (3.93,37,50.14,.59,1.37),(3.63,36.51,51.43,.57,1.27),
                          (3.53,35.65,54.25,.74,2.82),(1.87,35.1,57,.43,1.21),
                          (1.11,35,57.21,.45,1.05),(.38,35,57.29,.41,1.05)]:
            f.ligne([(s*x,y,z),(s*x,y+h*.47,z+.2*r),(s*x*1.02,y+h,z+.1*r)],
                    [r,r*.75,.06],ivoire,os,1.19,IVOIRE)


if __name__ == '__main__':
    loup().glb(SORTIE/'ermitage_t3.glb')
