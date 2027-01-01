"""Ouvrages du Forez. Mesures de l'atelier d'origine, en mètres, façade vers +z.
Les éléments mobiles gardent leur origine locale. Aucun aplat ajouté à la caméra.
"""
from math import cos, sin, pi
from ornements import ouvrage, livrer

OR, BRONZE, FER, ENCRE = 0xF6BD57, 0xC58E4A, 0x758393, 0x302B31
CHENE, MIEL, NOIX = 0xC08950, 0xF0C57E, 0x69442D
CRAIE, BLOND, CENDRE, CELADON = 0xFFE6BA, 0xE2C9A1, 0xA5A9AD, 0x72AEA0
SIGNES = (-1, 1)


def bloc(o, x, y, z, l, h, p, couleur, mat='bois', angle=0, b=0):
    o.pave(l, h, p, mat, couleur, (x, y, z), angle, biseau=b)


def lien(o, a, b, r, ton=MIEL, m='bois', n=5):
    o.tube([a, b], r, m, ton, n)


def profil(o, at, ligne, ton, mat, n=10):
    o.tournage(ligne, mat, ton, n, at, (90, 0, 0))


def clou(o, x, y, z, r=.065, ton=OR):
    profil(o, (x, y, z), [(r, 0), (r * .78, r * .55), (0, r * .75)], ton, 'or', 6)


def rose(o, at, rayon, angle=0, ton=CELADON, n=8):
    """Verre serti de pierre, bord de plomb, pétales à jour et cœur de laiton."""
    with o.repere(at, angle, rayon):
        profil(o, (0, 0, 0), [(.76, .03), (.83, .24), (1, .24), (1.06, .08), (1.06, -.13)], CRAIE, 'taille', 2*n)
        profil(o, (0, 0, 0), [(0, .055), (.81, .055)], ENCRE, 'fer', 2*n)
        for i in range(n):
            with o.repere((0, 0, 0), (0, 0, 360*i/n)):
                o.prisme([(0, .14), (.15, .5), (.12, .68), (0, .76), (-.12, .68), (-.15, .5)],
                         .1, 'uni', ton if i % 2 else 0xFFB34F, (0, 0, .114), eclat=.74)
        clou(o, 0, 0, .06, .24)


def jour(o, at, e, tour=0):
    """Ouverture sous le toit, linteau en accolade, contrevents en chêne."""
    with o.repere(at, tour, e):
        forme = [(-.3, 0), (.3, 0), (.3, .51), (.23, .69), (0, .88), (-.23, .69), (-.3, .51)]
        o.prisme(forme, .14, 'bois_sombre', NOIX)
        o.prisme([(.74*x, .065+.78*y) for x, y in forme], .03, 'verre', 0xFFD391, (0, 0, .085), eclat=.94)
        bloc(o, 0, -.05, .04, .8, .1, .26, BLOND, 'taille')
        bloc(o, 0, .05, .102, .053, .65, .035, NOIX)
        bloc(o, 0, .45, .102, .46, .05, .04, NOIX)
        for s in SIGNES:
            bloc(o, s*.395, 0, .1, .18, .53, .048, CELADON, 'planche', s*24)
            for y in (.07, .38):
                bloc(o, s*.395, y, .13, .17, .047, .04, MIEL, 'bois', s*24)


def jambage(o, x, y, z, l, h, m=MIEL):
    """Deux aisseliers courbes posés dans la charpente."""
    for s in SIGNES:
        with o.repere((x+s*l/2, y, z)):
            o.prisme([(0, 0), (-s*h, 0), (-s*h, -.1), (-s*h*.55, -h*.21),
                       (-s*h*.26, -h*.46), (-s*.11, -h), (0, -h)], .155, 'bois', m)
            clou(o, -s*.14, -.11, .075, .053)


def fetage(o, at, l, nombre, tour=0, ton=0xCA8144, r=.134):
    """Tuiles faîtières de section creuse dont le bourrelet couvre la suivante."""
    with o.repere(at, tour):
        for j in range(nombre):
            with o.repere((l*((j+.5)/nombre-.5), 0, 0), (0, 0, 90)):
                d = l/(2*nombre)
                o.tournage([(r*.94, -d*1.1), (r, d*.68), (r*1.16, d*.75), (r*1.16, d),
                             (r*.86, d)], 'enduit', ton if j % 3 else MIEL, 5, (0, 0, 0), 0, arc=180)


def galon(o, x, y, z, n, largeur, ton=CELADON):
    """Dentelle de bois peint qui suit la sablière, sous l'ombre des tuiles."""
    bloc(o, x, y, z, largeur, .105, .11, MIEL)
    a = largeur/n
    for i in range(n):
        c = x + a*(i+.5) - largeur/2
        o.prisme([(-.49*a,0),(-.37*a,-.32*a),(0,-.62*a),(.37*a,-.32*a),(.49*a,0)],
                 .07, 'planche', ton if i % 2 else MIEL, (c, y+.01, z))


def rive(o, x, y, z, l, h, ton=MIEL):
    """Le pignon est visible depuis les deux pans de la toiture."""
    for s in SIGNES:
        lien(o, (x+s*l*.5, y, z), (x, y+h, z), .086, ton)
        lien(o, (x+s*l*.38, y+.15*h, z), (x+s*l*.2, y+.14*h, z), .055, NOIX)
        clou(o, x+s*l*.42, y+.15*h, z+.07, .056)
    clou(o, x, y+h, z+.04, .128)


def lauzes(o, at, l, d, pente, creux, ton, rangs=5, angle=0):
    """Rangs alternés sur les pans existants. Chaque pierre a un chant et sa propre usure."""
    with o.repere(at, angle):
        for s in SIGNES:
            def pose(u, v):
                y = .239 + creux*(2*u-1)**2 - d*pente*v + .55*d*max(0,v-.7)**2
                return ((u-.5)*l*s, y, v*d*s)
            o.couvrir(pose, 'ardoise', ton, l, d*(1+pente**2)**.5, s, rangs=rangs)


def veilleuse(o, x, y, z, e=1):
    with o.repere((x, y, z), 0, e):
        lien(o,(0,.28,-.34),(0,.28,.036), .044, FER, 'fer')
        o.tournage([(.065,-.267),(.167,-.186),(.139,-.137)], 'fer', BRONZE, 6)
        o.tournage([(.123,-.16),(.157,.133)], 'uni', 0xFFBA56, 6, eclat=.84)
        o.tournage([(.199,.109),(.193,.174),(.065,.268),(.02,.319)], 'fer', FER, 6)
        for i in range(6):
            with o.repere((0,0,0), 60*i):
                lien(o,(0,-.18,.13),(0,.153,.158), .016, ENCRE, 'fer',4)


def auberges():
    o = ouvrage('auberge')
    # À l'arrière le même étage habité qu'en façade. La devanture reste ouverte.
    with o.repere((0, 0, 0), 180):
        for x in (-1.4, 0, 1.4):
            jour(o, (x, 2.88, 1.87), 1.23)
    for s in SIGNES:
        with o.repere((s*2.54, 4.31, 0), s*90):
            rive(o, 0, 0, 0, 4.0, 2.15)
            jambage(o, 0, -.04, -.18, 3.38, .72)
        bloc(o, s*1.49, 2.83, 2.03, 1.08, .19, .28, CHENE, 'planche', b=.024)
        for k in range(4):
            x = s*1.49 + (k-1.5)*.22
            o.tournage([(.04, 0), (.118, .12), (0, .17)], 'uni', (0xA33F34, 0xDCA544, 0x879445, 0xD67B37)[k], 5, (x, 3., 2.03))
    fetage(o, (0, 6.589, 0), 5.24, 12, r=.175)
    # Lanterne haute et bas de la marquise festonné au-dessus de la terrasse.
    veilleuse(o, -.962, 3.48, 2.153)
    for i in range(6):
        a = (i-2.5)*4/6
        o.prisme([(-.329,0),(.329,0),(.314,-.172),(.22,-.264),(0,-.296),(-.22,-.264),(-.314,-.172)],
                 .055,'etoffe',0xF3DDB4 if i%2 else 0xB24F42,(a,2.064,3.167))
    for x, z in ((-2.29,-.29), (1.72,-1.79), (1.93,1.65), (-1.45,1.664)):
        o.feuillage(.29,.133,.273, 22,.24,0x8A983C,0,(x,6.594-abs(z)*1.116,z))
    jambage(o, 0, 2, 3.06, 3.9, .61)
    livrer(o)

    o = ouvrage('taverne')
    # Un petit pignon en encorbellement entre les deux lucarnes de la salle.
    with o.repere((-.35, 1.95, 2.25)):
        o.prisme([(-.95, -.15), (.95, -.15), (0, .54)], .32, 'planche', CHENE)
        rive(o, 0, -.17, .2, 2.12, .80)
        rose(o, (0, .117, .18), .212, ton=0xFF7A39, n=6)
        jambage(o, 0, -.14, .03, 1.57, .48)
    for s in SIGNES:
        with o.repere((s*2.6, 2.57, 0), s*90):
            rive(o, 0, 0, 0, 3.7, 2.02)
            galon(o, 0, -.05, -.22, 7, 3.0, 0x935C3E)
        jour(o, (s*1.22, .61, -1.52), 1.23, 180)
    lauzes(o, (0, 4.53, 0), 5.16, 1.852, 1.95/1.55, .12, 0xB2BED0, 7)
    veilleuse(o, -1.25, 1.534, 1.836, .875)
    for x in (-1.45, .75):
        bloc(o, x, 2.697, 1.65, 1.22, .154, .303, MIEL, 'planche', b=.03)
        jambage(o, x, 2.7, 1.665, 1.026, .381)
    livrer(o)

    o = ouvrage('demeure')
    # Poutres à tête ferrée, pointe de la cabane ajourée.
    rose(o, (.15, 2.73, 1.25), .36, ton=0xF29737, n=6)
    jambage(o, .15, 2.2, 1.65, 2., .58)
    for s in SIGNES:
        for y in (.36, 1.83):
            bloc(o, .15+s*(.94+.024*y), y, 1.57, .305, .15, .305, FER, 'fer')
            clou(o, .15+s*(.94+.024*y), y+.075, 1.723)
        with o.repere((0,0, -.35), s*90):
            galon(o, 0, 1.76, 1.81+s*.15, 8, 3.06, CHENE)
    jour(o, (.04, 1.85, -1.96), 1.18, 180)
    fetage(o, (.15, 3.647, -.25), 3.92, 10, 90, BLOND, .185)
    veilleuse(o,.967,1.592,1.837,.831)
    livrer(o)


def sanctuaires():
    o = ouvrage('sanctuaire')
    rose(o, (0, 2.738, 1.352), .433)
    for s in SIGNES:
        # Pieds et chapiteaux de la voussure en tiers-point.
        with o.repere((s*.796, .306, 1.535)):
            o.tournage([(.224,0),(.22,.156),(.154,.216),(.105,.284),
                        (.103,1.063),(.167,1.14),(.197,1.188)],'taille',CRAIE,8)
            bloc(o,0,1.183,0,.474,.126,.419,BLOND,'taille',b=.024)
            o.tube([(0,1.31,0),(-s*.116,1.544,0),(-s*.362,1.801,0),(-s*.796,2.036,0)],
                   .106,'taille',BLOND,7)
            veilleuse(o, s*.423,1.103,.155,.68)
    rose(o, (0, 2.53, -1.945), .49, 180)
    for s in SIGNES:
        for z in (1.2, -1.75):
            with o.repere((s*1.3, 0, z)):
                for y, c, d, ep in ((0, CENDRE, .58, .32), (.28, BLOND, .53, .1),
                                    (1.77, BLOND, .49, .13), (1.88, CRAIE, .54, .15), (2.05, BLOND, .61, .2)):
                    bloc(o, 0, y, 0, d, ep, d, c, 'taille', b=.028)
        with o.repere((s*1.335, 0, -.3), s*90):
            for z in (-.83, .83):
                bloc(o, z, .02, .075, .28, 1.73, .33, BLOND, 'appareil')
                bloc(o, z, 1.7, .07, .34, .22, .4, CRAIE, 'taille', b=.035)
    rive(o, 0, 2.2, 1.56, 3.06, 1.51, BLOND)
    livrer(o)

    o = ouvrage('chapelle-0')
    with o.repere((0, 0, -.4), 0, 1.16):
        lauzes(o, (0, 2.82, -.1), 3.02, 1.26, 1.1, .1, 0xDBCEB4, 4, 90)
        rose(o, (0, 2.22, 1.87), .327, ton=0x8FCCEC, n=6)
        for s in SIGNES:
            for y, l in ((2.7, .44), (3.58, .384)):
                bloc(o, s*.425, y, 1.5, l, .095, .573, CRAIE, 'taille')
            bloc(o, s*.98, .12, 1.75, .20, 1.66, .27, BLOND, 'taille')
            bloc(o, s*.98, 1.76, 1.75, .32, .17, .38, CRAIE, 'taille')
            jour(o, (s*1.01, .73, -.321), .75, s*90)
        jour(o, (0, 1.17, -1.455), 1.22, 180)
    livrer(o)

    o = ouvrage('chapelle-1')
    with o.repere((0, 0, -.45), 0, 1.1):
        lauzes(o, (0, 2.77, .45), 4.14, 1.36, 1.15, .16, 0xB7C493, 5, 90)
        rose(o, (0, 2.063, 2.29), .278, ton=0xD35635, n=6)
        jambage(o, 0, 1.71, 2.073, 2.05, .46, CHENE)
        for s in SIGNES:
            bloc(o, s*.98, .78, 1.95, .59, .156, .602, CENDRE, 'taille', b=.035)
            with o.repere((s*1.02, 1.514, -.09), s*90):
                galon(o, 0, 0, .04, 6, 2.41, NOIX)
    livrer(o)

    o = ouvrage('ermitage-scriptorium')
    lauzes(o, (.7,4.31,-.1), 4.96, 1.39, 1.4, .07, 0x76DAB2, 6)
    # Les trois verrières ont des roses de couleurs distinctes.
    for i, x in enumerate((-.75, .65, 2.05)):
        rose(o, (x, 1.842, 1.304), .262, ton=[0x63B7AF, 0x9282C9, 0x64A0D1][i], n=6)
        jour(o, (x, 1.084, -1.366), 1.14, 180)
    rose(o, (-2.1, 2.936, 1.628), .29, n=6)
    for s in SIGNES:
        with o.repere((.7+2.51*s, 2.55, -.1), s*90):
            rive(o, 0, 0, 0, 2.73, 1.82, MIEL)
            if s == 1:
                rose(o, (0, .55, -.29), .482)
    # Verres teintés au plomb, pris dans la partie droite de l'ogive.
    for x in (-.75, .65, 2.05):
        for s in SIGNES:
            for j in range(3):
                y = .81 + j*.325
                o.prisme([(0,.156),(.123,0),(0,-.156),(-.123,0)], .038, 'uni',
                         (0xE99654,0x68A4B1,0xBCD8A9)[j],(x+s*.179,y,1.26),eclat=.482)
    galon(o, -2.1, 1.425, 2.316, 6, 1.84)
    livrer(o)

    o = ouvrage('ermitage-source')
    for s in SIGNES:
        with o.repere((.1, 0, -.4), 90*s):
            rive(o, 0, 2.45, 2.263, 2.88, 1.3)
            rose(o, (0, 2.9, 2.07), .345, n=6)
        for z in (-1.35, .55):
            bloc(o, .1+s*1.85, .705, z, .58, .177, .582, CRAIE, 'taille', b=.029)
    galon(o, .1, 2.37, .679, 11, 4.04)
    lauzes(o, (.1, 3.65, -.4), 4.46, 1.47, 1.1/1.05, .12, 0x98CA91, 5)
    # La face du bassin reçoit une moulure, des cabochons et trois arcs en creux.
    bloc(o, .55, .1, 1.344, 2.58, .116, .189, BLOND, 'taille', b=.021)
    for i in range(3):
        x = -.25 + i*.78
        arc = [(x-.31*cos(j*pi/6), .336+.277*sin(j*pi/6),1.345) for j in range(7)]
        o.tube(arc,.06,'taille',CRAIE,5)
        clou(o, x, .386, 1.381, .092, BRONZE)
    livrer(o)


def campagnes():
    # Trois fermes de silhouette différente. La grange retrouve son fenil et le logis sa galerie.
    o = ouvrage('ferme-0')
    with o.repere((1.2, 0, -.85)):
        galon(o, 0, 2.07, 1.25, 8, 2.71, 0x99512E)
        jour(o, (.28, .83, -1.22), 1.03, 180)
        for s in SIGNES:
            lien(o, (1.48*s, 2.22, 1.36), (.33*s, 4.2, 0), .073, CENDRE, 'taille')
    fetage(o, (-1.6, 2.577, -.85), 3.17, 8, ton=BLOND)
    livrer(o)

    o = ouvrage('ferme-1')
    with o.repere((-.65, 0, -.45)):
        # Baie des foins, poulie suspendue, barres de contreventement des battants.
        with o.repere((-.68, 2.33, 1.37)):
            o.prisme([(-.47, -.04), (.47,-.04),(.47,.51),(0,.947),(-.47,.51)], 1.21, 'planche', MIEL, (0, 0, -.54))
            for s in SIGNES:
                bloc(o, s*.27, .69, -.55, .855, .11, 1.55, 0x9DADB8, 'ardoise', (0, 0, -42*s))
                lien(o, (.64*s,-1.927,.01), (.06*s, -.96, .01), .064, NOIX)
            bloc(o, 0, 0, .09, .69, .579, .03, 0x82503B, 'planche')
            bloc(o, 0, .026, .141, .72, .129, .228, MIEL, 'chaume')
            for s in SIGNES:
                bloc(o, s*.236,.259,.126,.14,.28,.038,0xFFB74F,'verre')
                lien(o,(s*.34,.136,.183),(s*.34,.599,.183),.039,CHENE)
                for j in range(4):
                    lien(o,(s*.08*j,.116,.215), (s*.11*j,.254+.02*j,.25),.02,MIEL,'chaume',4)
            bloc(o, 0, .68, .17, .11, .12, .65, CHENE)
            profil(o, (0,.602,.44), [(.127,0), (.127,.064), (0,.064)], FER, 'fer', 8)
            lien(o, (-.107,.611,.47),(-.107,.094,.47), .023)
        jour(o, (2.012, .93, .1), 1.08, 90)
        jour(o, (.58, .84, -1.52), 1.12, 180)
    livrer(o)

    o = ouvrage('ferme-3')
    with o.repere((.75, 0, -1)):
        for s in SIGNES:
            lien(o, (1.88*s, 2.12, 1.28), (.74*s, 3.95, 0), .073, BLOND, 'taille')
            jour(o, (1.707*s, .86, -.43), .96, 90*s)
        galon(o, 0, 2.011, -1.16, 8, 3.46, NOIX)
        jambage(o, 0, 2.027, 1.19, 3.24, .483)
        jour(o, (0, .814, -1.123), 1.14, 180)
    livrer(o)

    o = ouvrage('moulin-0')
    with o.repere((-1.1, 0, -.35)):
        for s in SIGNES:
            with o.repere((0, 0, 0), 0 if s == 1 else 180):
                rive(o, 0, 2.315, 1.696, 3., 1.544)
                bloc(o, 0, 2.143, 1.444, 2.35, .119, .125, CHENE)
                jambage(o, 0, 2.179, 1.47, 2.21, .48, MIEL)
        jour(o, (0, 2.32, -1.42), 1.03, 180)
        jour(o, (-1.23, 1.17, .23), 1.08, -90)
        fetage(o, (0, 3.936, 0), 3.26, 8, 90, BLOND)
    livrer(o)

    o = ouvrage('moulin-0-roue')
    # Jante à frettes et clavettes, le tout solidaire du moyeu en rotation.
    profil(o, (0, 0, .314), [(1.11, 0),(1.118,.05),(1.208,.05),(1.221,0)], FER, 'fer', 20)
    profil(o, (0, 0, .25), [(.156,.15),(.278,.13),(.34,.068),(.318,-.043)], BRONZE, 'or', 12)
    for j in range(8):
        with o.repere((0,0,0), (0,0,45*j)):
            clou(o, 0, 1.127, .36, .064, MIEL)
            lien(o, (0, .41, .28), (.476, .694, .28), .04, MIEL)
    livrer(o, crasse=.18, mousse=.12)

    o = ouvrage('halle-sel')
    lauzes(o, (0,3.4,.1), 3.98, 2.32, 1.8/1.9, .07, 0xC3C4BE, 6, 90)
    # Couvre-joints de la porte charretière et fermes décroissantes du pignon.
    with o.repere((0, 0, 1.82)):
        for s in SIGNES:
            for y in (.377, 1.17):
                bloc(o, s*.47, y, .123, .684, .104, .062, FER, 'fer')
                for x in (.205, .436, .726):
                    clou(o, s*x, y+.05, .15, .042)
            bloc(o, s*1.43, 1.682, .15, .18, .445, .16, CHENE)
            bloc(o, s*.916, 1.66, .145, .123, .917, .16, CHENE)
            lien(o, (.3*s,1.74,.21), (.85*s, 2.461, .21), .064)
        jambage(o, 0, 1.617, .134, 2.125, .396)
        galon(o, 0, 1.62, .221, 12, 3.582, 0x99BDC1)
    jour(o, (0, 1.96, -1.639), 1.294, 180)
    for s in SIGNES:
        jour(o, (1.918*s, .621, .09), .819, s*90)
    livrer(o)

    o = ouvrage('granit-atelier-fildor')
    lauzes(o, (0,3.9,-.9), 5.1, 1.45, 1.75/1.2, .07, 0xBDBAD5, 6)
    # La trame de la serre et le motif d'une navette sur les deux pignons.
    for s in SIGNES:
        with o.repere((3*s, 0, -.9), 90*s):
            rose(o, (0, 2.747, .16), .39, ton=0xAA7ADB)
            for t in SIGNES:
                lien(o, (t*1.23,2.195,.069), (0,4.1,.069), .057, BRONZE, 'or')
        jour(o, (s*1.7, .87, -2.122), 1.2, 180)
    for j in range(6):
        x = -1.2+(j+.5)*3.65/6
        for s in SIGNES:
            lien(o, (x+s*.297,.551,1.408), (x,1.055,1.408), .027, OR, 'or', 4)
            lien(o, (x,1.055,1.408), (x+s*.297,1.407,1.408), .027, OR, 'or', 4)
        clou(o, x, 1.055, 1.427, .055)
    bloc(o, .625, .518, 1.394, 3.78, .067, .114, BRONZE, 'or')
    livrer(o)


def caler(o, x, z):
    """Translation des quatre bâtiments recentrés par Demeure.finir, relevée sur leurs foyers."""
    for lot in o.lots:
        lot['p'] += (x, 0, z)


def guets():
    o = ouvrage('granit-porte-farges')
    for s, h in ((-1, 3.3),(1, 3.0)):
        with o.repere((2.35*s, 0, 0)):
            with o.repere(tour=25):
                o.tournage([(1.225,h-.72), (1.39,h-.61), (1.39,h-.49), (1.28,h-.45)],
                           'taille', BLOND, 14, arc=310)
            for j in range(7):
                with o.repere((0, 0, 0), (j+.5)*360/7):
                    bloc(o, 0, h-.59, 1.363, .189, .55, .157, BLOND, 'appareil')
                    bloc(o, 0, h-.21, 1.378, .28, .183, .236, CRAIE, 'taille')
            for j in range(4):
                with o.repere((0, h, 0), 90*j):
                    lien(o, (.953,.98,.953), (0,2.855,0), .054, BRONZE, 'or')
                    bloc(o, 0, .91, .85, 1.73, .146, .148, MIEL)
        bloc(o, s*.986, 0, .71, .298, 1.77, .265, BLOND, 'appareil')
        bloc(o, s*.986, 1.607, .71, .394, .19, .392, CRAIE, 'taille')
    galon(o, 0, 2.557, .99, 8, 2.626, NOIX)
    rose(o, (0, 2.39, 1.022), .237, n=6)
    livrer(o)

    o = ouvrage('tour-3')
    # Les arêtiers du toit épousent la pente brisée de la poivrière.
    for j in range(8):
        with o.repere((0,0,0), 45*j):
            o.tube([(0, 5.35, 2.024),(0, 5.883, 1.52),(0, 6.72, .879),
                    (0,8.15,.071)], .04, 'fer', 0xD3B373, 5)
            bloc(o, 0, 3.34, 1.11, .26, .71, .171, BLOND, 'appareil')
            bloc(o, 0, 3.74, 1.161, .354, .185, .316, CRAIE, 'taille')
            clou(o, 0, 3.831, 1.318)
    for y, r, c, m in ((5.37,2.007,BRONZE,'or'), (6.693,.904,FER,'fer'), (4.16,1.748,MIEL,'bois')):
        o.tournage([(r-.146, y-.073), (r, y-.063), (r, y+.027), (r-.1, y+.079)], m, c, 16)
    livrer(o)

    o = ouvrage('belvedere')
    # Tresse de la marquise de guet et rayures prises dans la courbe du toit.
    for j in range(4):
        def liseret(u, v):
            a = (2*j+.55+u*.69)/8
            y = 5.244+.42*(1-a)*(1-v)-.24*sin(pi*a)*sin(pi*v)
            return (-1.6+2.3*a,y,-1.6+1.55*v)
        o.nappe(liseret, 'etoffe', 0x4F958A,3,5,0,.235,1.55)
    for j in range(8):
        x0 = -1.6+2.3*j/8
        lien(o,(x0,5.202-.18*(j%2),-.037),(x0+.2875,5.202-.18*(1-j%2),-.037),.025,BRONZE,'or',4)
    for j in range(4):
        with o.repere((0,0,0), j*90):
            jambage(o, 0, 2.827, 1.42, 2.53, .721)
            for s in SIGNES:
                for y in (2.58, .65):
                    bloc(o, s*(1.35-.035*y), y, 1.507-.035*y, .384, .146, .077, FER, 'fer')
                    clou(o, s*(1.35-.035*y), y+.074, 1.54-.035*y, .061)
            bloc(o, 0, 3.086, 1.676, 3.34, .139, .09, CHENE)
            o.tournage([(.174,4.208), (.14,4.29),(.13,4.354),(0,4.609)], 'fer', BRONZE, 5, (1.556,-.02,1.601))
    livrer(o)

    o = ouvrage('garde-frontiere')
    with o.repere((.15, 0, -.1), -8):
        jambage(o, 0, 2.96, .052, 1.64, .518, CHENE)
        for y in (1.554, 2.361, 2.814, 3.157):
            o.tournage([(.157,y),(.183,y+.024),(.183,y+.104),(.15,y+.121)], 'fer', FER, 8)
        bloc(o, 0, 2.965, .122, 1.879, .094, .081, CHENE)
        for x in (-.87, -.343, .343, .87):
            clou(o, x, 3.007, .167)
    for x in (-1.4, 1.4):
        lien(o, (x,.052,-.45), (x,.95,-.45), .174, CHENE)
        bloc(o, x, .762, -.45, .414, .112, .428, FER, 'fer')
    caler(o, -.014, -.15)
    livrer(o)

    o = ouvrage('tente-clef')
    with o.repere((0, 0, -.25), 14):
        for j in range(8):
            with o.repere((0,0,0), 45*j+22.5):
                # Cordons pendants en deux brins et glands bicolores.
                o.tournage([(.032,1.84), (.034,1.66), (.085,1.62), (.04,1.523),
                            (.098,1.323), (0,1.312)], 'uni', OR, 6, (0,0,2.032))
                o.tournage([(.067,1.48),(.078,1.553)], 'fer', FER, 6, (0,0,2.032))
                for s in SIGNES:
                    o.tube([(0,1.84,2.05), (.34*s,1.65,1.98), (.65*s,1.61,1.889),
                            (.784*s,1.69,1.837)], .024, 'or', 0xFFDC88, 4)
                o.tube([(0,1.845,1.99), (0,2.401,1.283), (0,3.068,.629),
                        (0,3.853,.06)], .019, 'or', OR, 4)
        # Huit plis peints dans la toile, de la calotte aux attaches des cordes.
        for j in range(8):
            with o.repere(tour=j*45):
                def pan(u, v):
                    a = (u-.5)*.737
                    d = v*3
                    i = min(2, int(d))
                    q = d-i
                    rx, hy = (.06,.636,1.308,2.016), (3.879,3.083,2.461,1.885)
                    r = rx[i]*(1-q)+rx[i+1]*q+v*.057*sin(u*5*pi)**2
                    return (sin(a)*r,hy[i]*(1-q)+hy[i+1]*q+.046*sin(pi*u)*v,cos(a)*r)
                o.nappe(pan, 'etoffe', 0xE2C698 if j%2 else 0xFBE4BA, 12, 6, 0, 1.53, 2.75)
                o.tube([pan(t/8, .961-.109*(2*t/8-1)**2) for t in range(9)],.027,'or',BRONZE,4)
    caler(o, 0, .601)
    livrer(o)


def galeries():
    # Les deux étayages maçonnés, et celui de la tanière au linteau de travers.
    for nom, r, y, z, m in [('mine', .976, 2.13, .633, FER), ('banque', 1.1, 2.386, .682, BRONZE),
                            ('descente', 1.415, 2.82, .705, FER)]:
        o = ouvrage(nom)
        for s in SIGNES:
            for h, l, ton in ((.054, .608, CENDRE), (.416, .548, BLOND), (.668,.575,CENDRE)):
                bloc(o, s*r, h, z, l, .378 if h<.2 else .283 if h<.6 else .112, l, ton, 'appareil', b=.032)
            for h in ((.783, y-.58) if nom=='banque' else (.783, y-.492, y-.19)):
                t = (1.04 if nom=='descente' else 1.05) if h > y-.25 else .961 if h > 1.36 else 1.01
                bloc(o, s*r*t, h, z+.03, .426, .165, .458, m, 'fer')
                clou(o, s*r*t, h+.076, z+.252, .054)
            if nom != 'banque':
                lien(o, (s*r*.948,y-.73,z+.04), (s*r*.476,y-.094,z+.08), .115, MIEL)
        if nom == 'mine':
            for i in range(-2,3):
                bloc(o, .526*i, 2.287, .476, .51, .195+.027*(i%2), 1.16, (BLOND,CENDRE)[i%2], 'taille', b=.049)
        elif nom == 'descente':
            bloc(o, 0, 3.004, .61, 3.622, .146, .862, CHENE, 'planche')
            for i in range(-3,4):
                bloc(o, .516*i, 3.1, .627, .527, .115, .931, (BLOND, CENDRE)[i%2], 'taille', b=.022)
        else:
            # Lanterne historique à gauche, prise de la barre sur le côté droit.
            bloc(o, 1.43, .1, 1.082, .42, .24, .47, CENDRE, 'appareil', b=.04)
            lien(o, (1.43,.25,1.082), (1.21,2.13,.686), .143, CHENE)
            o.tube([(1.392,.35,1.064),(1.375,.511,1.034)], .166,'fer',BRONZE,7)
        if nom == 'banque':
            caler(o, .001, .484)
        if nom == 'mine':
            caler(o, -.026, .174)
        livrer(o)

    o = ouvrage('remontee')
    # La corde et la grande échelle sont ancrées à la roche par deux traverses.
    for h in (1.633, 4.274):
        z = .55 - 1.3*h/5.3
        bloc(o, 0, h-.08, z-.149, 2.638, .177, .163, CHENE, 'bois', (0,0,2))
        for s in SIGNES:
            bloc(o, s*.347, h-.077, z-.034, .202, .129, .361, BRONZE, 'fer')
            clou(o, s*.347, h-.018, z+.15)
            lien(o, (s*.64,h-.03,z-.133), (s*1.336,h-.74,z-.42), .082, NOIX)
    for s in SIGNES:
        bloc(o, s*.341, .048, .537, .191, .341, .212, FER, 'fer', (-13,0,0))
    livrer(o)

    o = ouvrage('maison-tresor')
    for i in range(13):
        a = pi*(i+.5)/13
        forme = [(r*cos(a+f), r*sin(a+f)) for r,f in ((1.403,-.113),(1.562,-.113),(1.562,.113),(1.403,.113))]
        o.prisme(forme, .433, 'taille', BLOND if i%2 else CENDRE, (0,1.35,1.049))
    for s in SIGNES:
        bloc(o, s*1.51, 0, 1.042, .317, 1.38, .434, BLOND, 'appareil')
        bloc(o, s*1.51, 1.24, 1.045, .405, .206, .553, CRAIE, 'taille', b=.028)
    rose(o, (0, 2.766, 1.336), .333, ton=0xFE8841, n=6)
    livrer(o)


def echoppes():
    o = ouvrage('marche-noir')
    # Pas de nouvelle toile rigide au bord du dais. Les liens se balancent au-dessous.
    corde = [(-1.84,2.97,.78),(-1.19,2.658,1.06),(-.59,2.473,1.15),(.15,2.413,1.14),
             (.95,2.405,1.02),(1.743,2.544,.775)]
    o.tube(corde, .047, 'chaume', MIEL, 5)
    for j, (x,y,z) in enumerate(corde[1:-1]):
        o.tournage([(.021,y),(.031,y-.119),(.085,y-.166),(.043,y-.237),
                    (.125,y-.473),(0,y-.484)], 'etoffe', [0x955B41,0xE1B16A,0x527883,0xD39A49][j], 7, (x,0,z))
        o.tournage([(.056,y-.2),(.076,y-.276)], 'or', OR, 7, (x,0,z))
    for x, y, z in ((-1.84,2.85,.75),(1.73,2.46,.75),(-1.872,3.5,-1.2),(1.85,3.047,-1.2)):
        o.tournage([(.16, y-.19),(.18,y-.14),(.15,y+.018),(.12,y+.16),(.07,y+.177),(0,y+.193)],
                   'fer', BRONZE, 7, (x,0,z))
        for k in range(3):
            o.tournage([(.21,k*.077),(.199,k*.077+.074)], 'chaume', CHENE, 8, (x,y-.311,z))
    livrer(o)

    o = ouvrage('fontaine')
    # Un bandeau roman taillé dans la vasque. La branche et ses rubans restent libres.
    o.tournage([(1.287,.211),(1.42,.213),(1.426,.328),(1.316,.397)], 'taille', BLOND, 18)
    o.tournage([(1.427,.63),(1.553,.691),(1.559,.792),(1.492,.833)], 'taille', CRAIE, 18)
    for j in range(18):
        with o.repere((0,0,0), 20*j):
            o.prisme([(-.22,.313),(.22,.313),(0,.682)], .126, 'taille',
                     BLOND if j%2 else CENDRE, (0,0,1.42), (11,0,0))
            clou(o, 0,.438,1.513,.075, CELADON)
    livrer(o)


if __name__ == '__main__':
    auberges()
    sanctuaires()
    campagnes()
    guets()
    galeries()
    echoppes()
