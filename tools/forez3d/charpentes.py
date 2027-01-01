"""Trois maisons du Forez. Volumes et charpentes dessinés pour les peintures
carte/auberge, decor/ferme-1 et decor/moulin-0. Matières de l'atelier du jeu.
"""
import sys
from math import sin, cos, pi, atan2, degrees, hypot
from sculpture import ouvrage, finir, FICHES

CHAUX, CALCAIRE, CENDRE = 0xFFE8BF, 0xEDD5AB, 0xADA394
CHENE, MIEL, BRUN = 0xEAC395, 0xECC087, 0xAF876A
FER, LAITON, VIN = 0x464452, 0xF3B65B, 0xBA3130
LAUZES = (0xD4C8C1, 0xB9AFA2, 0xADA39D)
LIERRE = (0x61903A, 0x93A339, 0x78913B, 0xAFAE45)


def bois(o, a, b, e=.13, teinte=CHENE, clair=False):
    """Une pièce taillée à section carrée, fil dans le sens des fibres."""
    x, y, z = (p - q for p, q in zip(b, a))
    tour = (degrees(atan2(hypot(x, z), y)), degrees(atan2(x, z)), 0)
    o.pave(e, hypot(x, y, z), e, 'bois' if clair else 'bois_sombre', teinte, a, tour, 0)


def cheminee(o, place, c):
    x, sommet, z = FICHES[o.nom]['fumees'][place]
    y = sommet - .05
    o.pave(c, 2.1, c, 'moellon', CALCAIRE, (x, y-2.53, z), biseau=.045, evase=.93)
    for i, (k, v, h) in enumerate(((1.14, -.75, .1), (1.12, -.54, .15), (1.35, -.42, .12))):
        o.pave(c*k, h, c*k, 'taille', LAUZES[i], (x, y+v, z), biseau=.034)
    for s in ((0,) if c < .64 else (-1, 1)):
        o.tournage([(.14, 0), (.119, .19), (.143, .23), (.124, .3), (.093, .3), (.092, .06)],
                   'enduit', 0xDB8762, 8, (x+s*c*.225, y-.3, z), 18*s)


def lauzes(o, f, p, l, ton, rangs=None):
    """Sous-face, puis lits décalés. Le relevé de chaque extrémité
    de la rive appartient à la même courbe que les bardeaux."""
    o.nappe(f, 'ardoise', 0x888582, 6, 6, .13, p, l)
    o.couvrir(f, 'ardoise', ton, p*.88, l, rangs=rangs)
    # Écailles de pierre bleutée au grain très fin. Prélever le bandeau
    # lisse du granit puis le réchauffer avec les terres des façades.
    dalles = o.lots[-1]
    dalles['c'][:] = 0
    dalles['uv'][:, 1] = .375 + .141*(dalles['uv'][:, 1] % 1)
    dalles['t'] *= (1.61, 1.52, 1.46)


def comble(o, at, demi, p, h, ton, tour=0, matiere='enduit', mur=CHAUX, rive=.26):
    """Grand pignon continu de la façade au mur du fond. En local, l'axe de la
    charpente est z. La rive se relève à l'égout et la panne ploie au milieu."""
    L, P = demi+.28, p+2*rive
    with o.repere(at, tour):
        def courbe(v):
            return h*(1-v) - .26*sin(v*pi) + .19
        def fleche(u):
            return .135 * (2*u-1)**2
        n = 8
        c = [(s*i*demi/n, courbe(i*demi/n/L)-.1) for s in (-1, 1)
             for i in (range(n, -1, -1) if s < 0 else range(1, n+1))]
        o.prisme([(-demi, -.07), (demi, -.07), *reversed(c)], p, matiere, mur)
        for s in (-1, 1):
            def pan(u, v):
                return s*L*v, courbe(v)+fleche(u), s*P*(.5-u)
            lauzes(o, pan, P, hypot(h, L), ton)
            for z in (P/2-.045, .04-P/2):
                trace = [(s*i*L/6, courbe(i/6)+.029, z) for i in range(7)]
                o.tube(trace, .112, 'bois_sombre', CHENE, 6)
                o.tube([(x, y+.047, z*1.028) for x, y, z in trace], .036, 'bois', MIEL, 5)
            bois(o, (s*(L-.14), .083, -P/2), (s*(L-.14), .083, P/2), .14)
        m = max(4, round(P/.48))
        for i in range(m):
            u = (i+.5)/m
            o.pave(.31, .17, P/m+.04, 'roche', LAUZES[i % 3],
                   (0, courbe(0)+fleche(u)-.043, P*(u-.5)), (7*(1-2*u), 0, 0), .04)


def chaine(o, x, z, h, n, taille=.4):
    for i in range(n):
        o.pave(taille*(1 if i % 2 else 1.34), h/n+.012, taille*(1.34 if i % 2 else 1),
               'taille', (CALCAIRE, CENDRE, 0xD9C7B3)[i % 3], (x, h*i/n, z),
               o.hasard.uniform(-3, 3), .045)


def rosier(o, at, hauteur, fleurs=False):
    x, y, z = at
    n = int(hauteur/.19) + 1
    tronc = [(x+.11*sin(i*1.28), y+i*.19, z+.06*cos(i*1.2)) for i in range(n)]
    o.tube(tronc, .027, 'bois', MIEL, 4)
    for i, (a, b, c) in enumerate(tronc):
        o.feuillage(.25, .24, .21, 12, .33, LIERRE[i % 4], 0, (a, b, c))
        if fleurs and i % 3:
            o.feuillage(.085, .08, .1, 6, .14, 0xF36947 if i % 2 else 0xFFDF97,
                        1, (a+.23*sin(i), b+.075, c+.18))


def enseigne(o):
    """Grande chope cerclée, sous une potence entre deux volutes de fer."""
    x, y, z = -3.08, 3.77, 1.93
    bois(o, (-2.36, 3.75, 1.84), (-3.825, 3.75, z), .115)
    for i in (-1, 1):
        o.tube([(x+i*.3, y, z), (x+i*.3, y-.48, z)], .033, 'fer', FER, 6)
        o.tube([(x+.58*i, y, z), (x+.39*i, y+.2, z), (x+.18*i, y+.225, z),
                (x+.104*i, y+.12, z), (x+.23*i, y+.1, z)], .035, 'fer', FER, 6)
    bois(o, (-2.43, 3.04, 1.73), (x, y, z), .112, MIEL)
    with o.repere((x, y-1.17, z)):
        o.tournage([(0, 0), (.36, .02), (.36, .38), (.31, .79), (0, .79)],
                   'planche', 0xDDA062, 12, repete=1)
        for v in (.05, .63):
            o.cylindre(.39-v*.065, .115, 'or', LAITON, n=12, at=(0, v, 0), eclat=.16)
        o.tube([(-.27, .66, 0), (-.53, .68, 0), (-.643, .48, 0), (-.59, .25, 0),
                (-.33, .17, 0)], .085, 'or', LAITON, 7, eclat=.12)
        for i in range(5):
            o.roche(.28, .255, .29, i, 1, 0xFFE7AA, (.192*sin(i*1.26), .735, .192*cos(i*1.26)),
                    matiere='uni', eclat=.11, doux=.96)


def marquise(o):
    """Lambrequin festonné, les rayures suivent le pli de la toile."""
    for i in range(7):
        x0 = -2.54 + i*.614
        ton = VIN if i % 2 == 0 else 0xFFF0C4

        def toile(u, v):
            x = x0+.614*u
            y = 2.72-.6*v-.18*sin(v*pi)+.043*sin(u*pi)-.081*cos(x+.39)
            return x, y, 1.77+v*1.49

        o.nappe(toile, 'etoffe', ton, 3, 5, .038, .6, 1.67, souple=lambda u, v: .12*v)
        x, y, z = toile(.5, 1)
        o.prisme([(-.305, .012), (.305, .012), (.301, -.155), (.21, -.251), (0, -.29),
                  (-.215, -.254), (-.301, -.155)], .052, 'etoffe', ton, (x, y, z))
        o.tube([(x-.3, y-.122, z+.026), (x-.19, y-.218, z+.04), (x, y-.251, z+.04),
                (x+.19, y-.218, z+.04), (x+.3, y-.122, z+.026)], .022, 'uni', LAITON, 4)
    for x in (-2.4, 1.60):
        o.tournage([(.12, -.08), (.123, .24), (.085, .31), (.071, 1.77), (.12, 1.85),
                    (.081, 2.09), (0, 2.093)], 'bois', MIEL, 8, (x, 0, 3.13))
        bois(o, (x, 1.51, 3.13), (x, 2.34, 2.25), .083)
    bois(o, (-2.4, 1.996, 3.16), (1.6, 1.996, 3.16), .113)
    bois(o, (-2.37, 2.41, 1.72), (-1.75, 1.898, 1.85), .08)
    for at in FICHES[o.nom]['foyers']:
        o.lanterne(at, 1.53)


def tourelle(o):
    """Tour d'escalier à pans coupés de l'auberge, colombages en encorbellement."""
    with o.repere((2.39, 0, .07)):
        o.tournage([(1.26, -.17), (1.263, .34), (1.15, .47), (1.09, 2.96), (1.32, 3.25)],
                   'moellon', 0xE4D6C9, 8, tour=22.5, vif=22)
        o.tournage([(1.16, 2.93), (1.39, 3.14), (1.39, 3.30), (1.25, 3.32)],
                   'bois_sombre', CHENE, 8, tour=22.5)
        o.cylindre(1.28, 1.33, 'enduit', CHAUX, n=8, at=(0, 3.29, 0), tour=22.5, vif=2)
        for i in range(-1, 6):
            with o.repere(tour=45*i):
                bois(o, (-.49, 3.24, 1.19), (-.49, 4.74, 1.19), .115)
                bois(o, (0, 2.58, 1.026), (0, 3.184, 1.316), .172, CHENE, True)
                if i % 2 == 0:
                    o.fenetre(.52, .884, (0, 3.48, 1.191), cadre='bois_sombre', teinte=MIEL)
                    o.fenetre(.42, 1.01, (0, 1.14, 1.07), teinte=CALCAIRE)
                else:
                    bois(o, (-.42, 3.29, 1.186), (.42, 4.56, 1.186), .106)
                    bois(o, (.42, 3.29, 1.186), (-.42, 4.56, 1.186), .106)
        o.tournage([(1.23, 4.44), (1.5, 4.60), (1.516, 4.71), (0, 4.71)],
                   'bois_sombre', CHENE, 8, tour=22.5)
        # Les rangs se recouvrent, la base s'évase pour faire une vraie corniche.
        for j in range(7):
            a, b = j/7, (j+1)/7
            rayon = lambda v: 1.55*(1-v)**1.48 + .111
            r, s = rayon(a), rayon(b)
            y = 4.657+a*2.36
            o.tournage([(r-.23, y), (r, y), (r, y+.058), (s-.058, y+.37)],
                       'ardoise', LAUZES[j % 3], 16, repete=max(1, round(2.6*r)), vif=22)
        o.tournage([(.21, 6.86), (.095, 7.022), (.158, 7.106), (.136, 7.23), (.066, 7.278), (.009, 7.485)],
                   'or', LAITON, 12, eclat=.14)


def auberge():
    o = ouvrage('auberge')
    o.pave(4.026, .165, 2.123, 'galet', CALCAIRE, (-.471, -.126, 2.377), biseau=.06)
    for i in range(12):
        o.pave(.437, .18, .412, 'taille', LAUZES[i % 3], (-2.993+.453*i, -.117, 3.369+.111*sin(i)),
               15*cos(i), .059)
    o.pave(4.36, 2.54, 3.24, 'moellon', 0xDBD3C8, (-.56, -.073, -.02))
    for x in (-2.579, 1.45):
        for z in (-1.47, 1.45):
            chaine(o, x, z, 2.46, 6, .448)
    o.porte(1.15, 2, (-.75, 0, 1.6), teinte=0xD28949, teinte_cadre=CALCAIRE, marches=1)
    o.fenetre(.74, 1.02, (.63, .808, 1.6))
    for s in (-1, 1):
        o.fenetre(.62, 1.021, (-2.74, .81, .83*s), -90)
        o.fenetre(.67, 1.066, (-.67+1.054*s, .821, -1.64), 180)
    o.pave(4.83, .178, 3.77, 'bois_sombre', CHENE, (-.53, 2.365, -.02))
    o.pave(4.68, 1.92, 3.64, 'enduit', CHAUX, (-.53, 2.508, -.02))
    for x, y, z, cap, n in ((-.53, 2.51, 1.8, 0, 3), (-2.87, 2.51, -.02, -90, 3),
                               (-.53, 2.51, -1.84, 180, 4), (1.81, 2.51, -.02, 90, 3)):
        with o.repere((x, y, z), cap):
            o.colombage(4.68 if cap in (0, 180) else 3.64, 1.91,
                        (0, 0, 0), travees=n, croix=False, teinte=CHENE, e=.141)
    for x in (-2.04, .976):
        o.fenetre(.658, .927, (x, 2.946, 1.801), cadre='bois_sombre', volets=VIN)
        o.pave(.92, .159, .31, 'bois', MIEL, (x, 2.79, 2.012))
        for i in range(4):
            o.feuillage(.14, .11, .139, 8, .191, (LIERRE[2], 0xE9533E, 0xF1B851)[i % 3],
                        0, (x+.194*(i-1.5), 2.99, 2.085))
    for s in (-1, 1):
        bois(o, (-.53+.665*s, 2.76, 1.852), (-.53-.665*s, 4.268, 1.852), .141)
        o.fenetre(.529, .92, (-2.87, 2.962, -.02+1.17*s), -90, cadre='bois_sombre')
        o.fenetre(.595, 1.0, (-.53+.565*s, 2.89, -1.84), 180, cadre='bois_sombre')
    comble(o, (-.53, 4.34, -.02), 2.34, 3.64, 2.48, (1.62, .992, .479), rive=.418)
    for s, z in ((1, 1.8), (-1, -1.84)):
        with o.repere((-.53, 4.34, z), 90-90*s):
            for k in (-1, 1):
                bois(o, (k*2.14, .061, .036), (0, 2.52, .036), .14)
                bois(o, (k*.895, .027, .037), (k*.895, 1.51, .037), .111)
                o.fenetre(.479, .812, (.343*k, .287, .068), cadre='bois_sombre')
            bois(o, (0, 1.295, .067), (0, 2.56, .067), .128)
            bois(o, (-.887, 1.319, .069), (.887, 1.319, .069), .141)
            o.pave(1.74, .138, .396, 'bois', MIEL, (0, .141, .12), biseau=.026)
            o.cylindre(.169, .119, 'or', LAITON, n=10, at=(0, 1.846, .079), tour=(90, 0, 0), eclat=.12)
    cheminee(o, 0, .756)
    tourelle(o)
    enseigne(o)
    marquise(o)
    with o.repere((.812, .029, 2.295), 3):
        for h, p, z in ((.713, .698, 0), (.388, .356, .687)):
            o.pave(1.233, .109, p, 'planche', MIEL, (0, h, z))
            for x in (-.424, .424):
                o.pave(.116, h, p*.8, 'bois_sombre', CHENE, (x, 0, z), biseau=0)
        for x in (-.286, .348):
            o.cylindre(.095, .202, 'or', LAITON, n=8, at=(x, .822, 0))
    for x, z, h in ((-2.966, 1.974, 1.139), (-3.25, 1.389, .856), (2.232, 1.922, 1.017)):
        o.tonneau((x, .009, z), h, MIEL)
    rosier(o, (3.152, .16, .825), 3.075, True)
    rosier(o, (1.36, 2.795, 1.94), 1.657, True)
    for i in range(17):
        v = .286+.043*i
        o.feuillage(.165, .138, .212, 10, .206, LIERRE[i % 4], 0,
                    (-.53+2.62*v, 4.714+2.48*(1-v)-.26*sin(v*pi), -2.112+.07*sin(i)))
    rosier(o, (-2.549, .112, 1.769), 2.354, True)
    for x, z in ((3.41, -1.05), (2.711, 1.394), (-3.226, -.83), (-2.863, -1.65)):
        o.buisson((x, 0, z), .495, LIERRE[1])
    finir(o, mousse=.283, crasse=.268, ao=.867, rayons=44, decoupe=1.61)


def buches(o, n, longueur, r, x, z):
    """Grumes écorcées en bout. Chacune porte sa propre coupe de bois de cœur."""
    for j in range(n):
        for i in range(n-j):
            a = x + (i-(n-j-1)/2)*2.07*r
            b = r*(1+j*1.761)
            c = z + o.hasard.uniform(-.108, .108)
            teinte = LIERRE[2] if (i+3*j) % 5 == 0 else 0xEBBD84
            with o.repere((a, b, c)):
                o.grume(longueur, r, (0, 0, 0), 90, teinte, 10)
                with o.repere((0, 0, longueur*.5)):
                    o.cylindre(.886*r, .023, 'enduit', 0xFFE7A6, n=10, tour=(90, 0, 0))
                    o.cylindre(.545*r, .026, 'enduit', 0xE5A059, n=9, tour=(90, 0, 0))
                    t = o.hasard.uniform(0, pi*2)
                    o.tube([(r*k*cos(t), r*k*sin(t), .025) for k in (.347, .947)],
                           [.005, .018], 'bois_sombre', BRUN, 4)


def four(o):
    """Four à pain de la ferme, bouche voûtée et braises sous le cul-de-four."""
    with o.repere((2.119, 0, -.497), 13):
        o.tournage([(1.051, -.108), (1.09, .246), (.957, .332), (.949, 1.361),
                    (.856, 1.569), (.462, 1.915), (0, 1.96)],
                   'moellon', CALCAIRE, 15, vif=16)
        for i in range(4):
            r = 1.189 - i*.185
            y = 1.253 + i*.175
            o.tournage([(r-.261, y-.042), (r, y), (r, y+.068), (r-.251, y+.22)],
                       'ardoise', LAUZES[i % 3], 15, repete=3)
        o.pave(1.43, .15, .681, 'taille', 0xDDD0BB, (0, .392, .91), biseau=.052)
        def v(r, a):
            return r*cos(a), .759+r*sin(a)
        o.prisme([(-.386, .505), (.386, .505)]+[v(.386, j*pi/10) for j in range(11)],
                 .15, 'uni', 0x5F2916, (0, 0, .945))
        for i in range(7):
            a, b = i*pi/7+.012, (i+1)*pi/7-.012
            o.prisme([v(.375, a), v(.539, a), v(.539, b), v(.375, b)], .431,
                     'taille', LAUZES[i % 3], (0, 0, .938))
        for s in (-1, 1):
            o.pave(.21, .28, .379, 'taille', CENDRE, (s*.453, .493, .954))
        for j in range(5):
            x = (j-2)*.128
            h = .913-.527*abs(x)+.155*sin(j*1.54)
            o.tube([(x, .538, 1.056), (x+.023, .667, 1.064), (x-.061, h, 1.06)],
                   [.07, .084, .008], 'uni', 0xFF9A29 if j % 2 else 0xFF5A15, 5, eclat=.99)
        o.grume(.658, .082, (0, .587, 1.142), -9, 0x947251)
    cheminee(o, 1, .443)


def ferme():
    o = ouvrage('ferme-1')
    o.dalles(1.58, .619, (-1.469, -.012, 1.899), CENDRE, 12)
    # La charrette passe sous le grand pignon du grenier. Les colombages
    # encadrent deux vantaux bardés de fer, à l'aplomb exact du seuil.
    o.pave(2.836, 2.198, 2.82, 'moellon', CALCAIRE, (-1.4, -.121, -.36))
    for x in (-2.696, -.09):
        for z in (.926, -1.636):
            chaine(o, x, z, 2.153, 5, .416)
    o.porte(1.5, 1.62, (-1.4, 0, 1.05), arche=False, teinte=0xE8BA78,
            cadre='bois_sombre', teinte_cadre=CHENE)
    with o.repere((-1.4, 0, 1.13)):
        bois(o, (0, -.02, .003), (0, 1.635, .003), .056, BRUN)
        for s in (-1, 1):
            bois(o, (s*.639, .32, .04), (s*.057, 1.118, .04), .101, MIEL, True)
            o.cylindre(.046, .067, 'or', LAITON, n=8, at=(s*.138, .739, .033), tour=(90, 0, 0))
        o.pave(2.318, .236, .293, 'bois', CHENE, (0, 1.722, .025))
    for z in (.37, -1.069):
        o.fenetre(.558, .728, (-2.818, .831, z), -90, cadre='bois_sombre', arche=False)
    o.fenetre(.654, .835, (-1.4, .768, -1.77), 180, arche=False, volets=0xD5AD66)
    o.pave(3.108, .21, 3.064, 'bois_sombre', CHENE, (-1.4, 1.948, -.36))
    comble(o, (-1.4, 2.066, -.36), 1.489, 3.052, 1.968,
           (1.298, .772, .369), matiere='planche', mur=0xECB979, rive=.289)
    for z, cap in ((1.166, 0), (-1.886, 180)):
        with o.repere((-1.4, 2.066, z), cap):
            o.prisme([(-.485, .096), (.485, .096), (.485, .839), (0, 1.381), (-.485, .839)],
                     .053, 'uni', 0x302021, (0, 0, .006))
            for s in (-1, 1):
                bois(o, (s*1.423, .012, .041), (0, 2.049, .041), .131, BRUN)
                bois(o, (s*.521, .01, .041), (s*.521, 1.324, .041), .113, BRUN)
            o.pave(1.293, .092, .62, 'bois', MIEL, (0, .091, .233))
            if cap:
                o.fenetre(.656, .794, (0, .231, .057), cadre='bois_sombre')
            else:
                with o.repere((0, .207, .261)):
                    buches(o, 3, .4, .153, 0, 0)
    # Poulie du grenier, double écharpe, anneau de levage suspendu au crochet.
    bois(o, (-1.4, 3.546, .836), (-1.4, 3.546, 2.323), .196, MIEL, True)
    bois(o, (-1.401, 3.199, 1.206), (-1.401, 3.515, 1.947), .127)
    with o.repere((-1.4, 3.346, 2.16), 21):
        o.cylindre(.19, .124, 'bois', MIEL, n=14, at=(0, 0, -.061), tour=(90, 0, 0))
        o.cylindre(.091, .186, 'fer', FER, n=10, at=(0, 0, -.088), tour=(90, 0, 0))
        for s in (-1, 1):
            o.tube([(s*.188, -.68, 0), (s*.188, .026, 0), (s*.119, .168, 0), (0, .191, 0)],
                   .027, 'bois', MIEL, 5)
        o.tube([(-.188, -.671, 0), (.00, -.792, 0), (.188, -.671, 0)], .036, 'fer', FER, 6)
        o.tube([(0, -.739, 0), (0, -.874, 0), (-.106, -.936, 0), (-.059, -1.034, 0),
                (.036, -1.059, 0), (.109, -.963, 0)], .034, 'fer', FER, 6)
    cheminee(o, 0, .516)
    four(o)
    # La toiture du hangar se brise sur le grand pignon. Du côté de la
    # cour on en voit les jambes de force et les bois prêts à débiter.
    def pente(u, v):
        return -.982+2.572*v, 3.449-1.705*v-.151*sin(v*pi)+.052*cos(2*pi*u), 1.378+.228*v-(3.276+.228*v)*u
    lauzes(o, pente, 3.504, 2.741, (1.503, .993, .417))
    for z in (1.374, -1.678):
        bois(o, (1.338, 0, z), (1.338, 1.914, z), .186)
        bois(o, (1.338, 1.14, z), (.605, 2.204, z), .148, MIEL, True)
        o.tube([(x, y-.151, z) for x, y, _ in [pente(0, i/6) for i in range(7)]],
               .112, 'bois_sombre', CHENE, 5)
    bois(o, (1.342, 1.719, -1.837), (1.342, 1.719, 1.573), .164)
    buches(o, 4, 2.139, .178, .581, .451)
    bouchot = (2.614, 0, 1.206)
    o.cylindre(.459, .57, 'ecorce', MIEL, .401, n=11, at=bouchot)
    o.cylindre(.365, .038, 'enduit', MIEL, n=11, at=(2.614, .559, 1.206))
    with o.repere((2.614, .573, 1.206), 16):
        bois(o, (-.129, .243, 0), (.963, .927, 0), .089, MIEL, True)
        o.prisme([(-.231, .264), (-.075, .399), (.174, .244), (.137, .055),
                  (.211, -.054), (-.228, -.057)], .131, 'fer', 0x9FABB9)
    for i, (x, z) in enumerate(((.469, 2.077), (1.315, 1.971))):
        o.grume(.912, .169, (x, .161, z), 18+11*i)
    rosier(o, (-2.654, .16, 1.128), 1.949, True)
    rosier(o, (2.947, .081, -.043), 1.31)
    for x, z in ((-3.092, .77), (-2.918, -1.491), (3.139, .958), (1.342, -1.559)):
        o.buisson((x, 0, z), .433, LIERRE[2])
    finir(o, mousse=.354, crasse=.293, ao=.841, rayons=44, decoupe=1.55)


def rotonde(o):
    """La meule enfermée dans une tour trapue. Les douze pans du toit partent
    de l'œil central et débordent sans couvrir la roue ni le chéneau."""
    with o.repere((-1.55, 0, -.309)):
        o.tournage([(1.55, -.191), (1.526, .273), (1.405, .382), (1.405, 2.363),
                    (1.6, 2.593), (1.601, 2.71), (0, 2.712)],
                   'moellon', 0xDFD3B8, 12, tour=15, vif=12, repete=4)
        o.tournage([(1.398, 1.961), (1.439, 1.997), (1.439, 2.123), (1.409, 2.169)],
                   'taille', CALCAIRE, 12, tour=15)
        o.tournage([(1.418, 2.509), (1.717, 2.647), (1.723, 2.751)],
                   'bois_sombre', CHENE, 12, tour=15)
        for i in range(12):
            with o.repere(tour=i*30):
                if i in (2, 4, 7, 9, 10):
                    o.fenetre(.397, .841, (0, .866, 1.356), teinte=CALCAIRE)
                elif i in (1, 5, 8, 11):
                    o.pave(.31, 2.113, .284, 'moellon', CENDRE, (0, .038, 1.367), evase=.561)
                    o.pave(.318, .177, .33, 'taille', CALCAIRE, (0, 1.839, 1.4))
                bois(o, (.363, 2.058, 1.349), (.385, 2.684, 1.68), .134)
                if i % 2 == 0:
                    o.fenetre(.418, .339, (0, 2.168, 1.384), arche=False, cadre='bois_sombre')
        for j in range(6):
            t, u = j/6, (j+1)/6
            r, s = 1.507*(1-t)**.842+.275, 1.507*(1-u)**.842+.275
            y = 2.709+t*1.371
            o.tournage([(r-.275, y-.026), (r, y), (r, y+.074), (s-.097, y+.254)],
                       'ardoise', LAUZES[j % 3], 12, tour=15, repete=max(1, round(r*2.774)))
        o.cylindre(.36, .128, 'taille', CENDRE, n=12, at=(0, 4.029, 0))
        o.porte(.75, 1.35, (0, .24, 1.359), teinte=0xCE553E, marches=2, teinte_cadre=CHAUX)
        # Le garde-vent protège les sacs du meunier, le dessous reste clair.
        def auvent(u, v):
            return (u-.5)*1.98, 2.107-.284*v-.089*sin(v*pi), 1.071+1.091*v
        lauzes(o, auvent, 1.98, 1.121, (1.82, 1.16, .622))
        for s in (-1, 1):
            bois(o, (.782*s, 1.127, 1.137), (.782*s, 1.762, 2.05), .116)
        bois(o, (-.936, 1.769, 2.021), (.936, 1.769, 2.021), .109, MIEL, True)
    cheminee(o, 0, .595)
    o.lanterne(FICHES[o.nom]['foyers'][0], 1.222)


def chenal(o):
    """Le bief repose sur des arches. La vanne levée sur son treuil envoie
    l'eau dans un long coursier de chêne, puis sur le haut de la roue."""
    o.mobile('moulin-0-roue', (1.45, 1.45, .62), 'z', .07)
    # Le palier se loge dans le mur de fond, derrière les jantes mobiles.
    o.pave(1.168, 1.613, 1.382, 'moellon', CENDRE, (1.441, 0, -.789))
    o.cylindre(.253, .357, 'fer', FER, n=12, at=(1.45, 1.45, -.123), tour=(90, 0, 0))
    o.pave(1.18, 2.969, 1.327, 'moellon', 0xC5C0AA, (3.015, -.138, -.625))
    for x in (2.642, 3.427):
        chaine(o, x, -.127, 2.896, 7, .383)
    for x in (.235, 1.447):
        o.pave(.376, 1.811, .685, 'moellon', CALCAIRE, (x, 0, -.449))
    for a, b in ((.236, 1.443), (1.443, 2.71)):
        r, x = (b-a)/2, (a+b)/2
        def arc(v, t):
            return x+r*v*cos(t), 1.769+.931*v*sin(t)
        for i in range(9):
            t, u = i*pi/9+.01, (i+1)*pi/9-.01
            o.prisme([arc(.773, t), arc(1.098, t), arc(1.098, u), arc(.773, u)],
                     .742, 'taille', LAUZES[i % 3], (0, 0, -.496))
    o.pave(3.86, .191, 1.27, 'appareil', CALCAIRE, (1.684, 2.704, -.496))
    for x in (.373, 1.191, 2.015, 2.825, 3.421):
        bois(o, (x, 2.708, -.627), (x, 2.708, .079), .212)
    o.pave(1.774, 2.687, .627, 'moellon', CENDRE, (.618, 0, -1.022))
    # Le canal à eau libre survole les pales de 9 cm.
    for z, fin in ((.184, 2.533), (1.073, 3.489)):
        centre = (fin+.938)/2
        o.pave(fin-.938, .437, .116, 'planche', MIEL, (centre, 2.853, z), biseau=.023)
        o.pave(fin-.87, .097, .161, 'bois_sombre', CHENE, (centre, 3.244, z))
        for x in (1.327, 2.062, 2.828, 3.346):
            if x > fin:
                break
            o.pave(.112, .585, .15, 'bois_sombre', MIEL, (x, 2.812, z), biseau=.017)
    o.pave(2.51, .14, 1.05, 'bois', MIEL, (2.258, 2.811, .625))
    # En amont, le chenal tourne derrière la vanne jusqu'à l'aqueduc.
    for x, z in ((2.55, -.575), (3.498, -.138)):
        o.pave(.162, .477, 2*(z+1.325), 'bois', CHENE, (x, 2.851, z))
    o.pave(1.06, .154, 1.577, 'bois', CHENE, (3.024, 2.821, -.547))
    o.pave(1.121, .54, .166, 'taille', CALCAIRE, (3.024, 2.8, -1.238))
    o.pave(.64, .269, .104, 'uni', 0x373135, (3.024, 2.997, -1.113))
    o.nappe(lambda u, v: (2.558+.927*u, 3.191-.044*v, -1.169+1.472*v),
            'eau', 0x55BABA, 4, 4, .064, .927, 1.472, eclat=.238)
    for z in (.163, 1.062):
        bois(o, (2.955, .02, z), (2.955, 3.817, z), .163)
        bois(o, (2.955, 2.094, z), (2.796, 2.933, z), .126, MIEL, True)
    bois(o, (2.955, 3.651, -.027), (2.955, 3.651, 1.25), .163, MIEL, True)
    o.pave(.132, .341, .826, 'planche', CHENE, (2.955, 3.31, .612))
    o.nappe(lambda u, v: (3.482-2.476*v, 3.176-.089*v+.046*sin(u*pi), 1.082-.92*u),
            'eau', 0x5CB8B9, 5, 4, .061, 1, 2.523, eclat=.214)
    # Le rideau tombe devant les pales côté gauche, se divise en filets et
    # rejoint le canal sans obstruer le moyeu ni le dessin des rayons.
    for i in range(3):
        def chute(u, v):
            t = (i+u)/3
            return (1.047-.808*v**.774+.051*sin(11*t)*v,
                    3.11-1.153*v**1.986+.039*sin(17*t),
                    .168+.907*t-.024*cos(v*7+2*t)+.138*t*v)
        o.nappe(chute, 'eau', (0x95EAF2, 0x5FCADA, 0xAEF5F3)[i], 4, 9, .035, .3, 1.5, eclat=.336)
        x = .192+.056*i
        o.tube([(x, 2.061, 1.076), (x-.084, 1.495, 1.073), (x-.019*i, .249, 1.091)],
               [.059, .048, .086], 'eau', 0x91E5DE, 6, eclat=.298)


def moulin():
    o = ouvrage('moulin-0')
    rotonde(o)
    chenal(o)
    # Le canal de fuite se resserre devant la roue. Les deux berges de
    # pierres moussues laissent une plage d'eau vive lisible en vue de haut.
    def eau(u, v):
        x = 1.397-.526*v+(u-.5)*(2.549-v*1.321)+.307*u*(1-v)**2
        y = .134+.043*v-(.232+.141*(2*u-1)**2)*v**8
        z = .129+3.106*v-v**4*(.319*(2*u-1)**2+.082*sin(u*10))
        return x, y, z
    o.nappe(eau, 'eau', 0x49BBBA, 12, 16, .172, 1.82, 3.093, eclat=.23)
    for s in (0, 1):
        for i in range(7):
            x, _, z = eau(s, (i+.5)/7)
            o.roche(.633, .55 if s else .357, .762, 48+i+11*s, 1, LAUZES[(i+s) % 3],
                    (x+.14*(2*s-1), 0, z), i*32)
    for i in range(9):
        x, y, z = eau(.092+i*.103, .851+.035*sin(i*4))
        o.roche(.205, .183, .271, i+15, 1, LAUZES[i % 3], (x, -.044, z+.142))
        o.roche(.174, .079, .228, i+26, 1, 0xABEFDF, (x, y-.023, z), doux=.96, matiere='uni', eclat=.267)
    for i in range(14):
        x, y, z = eau(.203+.171*sin(i), .366+.179*cos(i*3.1))
        o.roche(.19, .154, .263, i, 1, 0xD1FCF7, (x, y-.022, z), doux=.91, matiere='uni', eclat=.36)
    for x, z, h in ((-2.502, 1.566, .874), (-2.157, 1.97, .649), (-2.861, 1.841, .629)):
        o.sac((x, 0, z), h, 0xE6C080)
    o.tonneau((-.628, .011, 1.424), .759, MIEL)
    o.dalles(1.231, .634, (-1.47, -.041, 2.36), 0xBFAE94, 12)
    rosier(o, (-.558, .062, .758), 2.411, True)
    rosier(o, (3.38, .16, .143), 2.752)
    for x, z in ((-2.868, .657), (.034, 2.432), (2.328, 2.116), (3.165, 1.614), (2.813, -1.453)):
        o.buisson((x, 0, z), .43, LIERRE[2])
    finir(o, mousse=.442, crasse=.323, ao=.833, rayons=44, decoupe=1.55)


if __name__ == '__main__':
    for nom, fabriquer in (('auberge', auberge), ('ferme-1', ferme), ('moulin-0', moulin)):
        if len(sys.argv) == 1 or nom in sys.argv[1:]:
            fabriquer()
