"""Ajouts pour les quatorze demeures et les monuments bâtis.

Exécuter depuis la racine avec les dépendances de l’atelier des lieux.
Les motifs viennent des gouaches img/batiments et des charpentes de
lieux_demeures.py, monuments.py et dessous.py. Aucun emprunt extérieur.
Les roues se dessinent autour de leur propre origine, sans leur palier.
"""
from math import cos, sin, pi, radians
from ornements import ouvrage, livrer


# Les anciens bâtisseurs recentraient les demeures au dernier moment.
# Recalage en mètres sur les points d'attache de batis.json, cheminées,
# portes et lanternes. Pour la halle sans porte, milieu du faîtage.
GRANIT = ((.146, -.311), (.009, -.532), (-.016, .058), (-.405, -.764),
          (.012, -.049), (.069, .021), (.026, .027))
ERMITAGE = ((.148, -.121), (-.03, -.566), (-.088, .311), (.103, -.291),
            (-.009, .126), (-.005, .109), (.009, -.351))
LAITON, OR, CUIVRE = 0xC48439, 0xF2BD62, 0xA65732
ROUILLE, FER, ACIER = 0x715344, 0x3F414A, 0xB1BFCA
LIN, CHENE, NOYER = 0xF0DFB5, 0xD5AD7F, 0xA77957
GRIS, NUIT, IVOIRE = 0x96989C, 0x293245, 0xD8CCB5
VERT, SAUGE, TURQUOISE = 0x265047, 0x759043, 0x399280
COTES = (-1, 1)


def bloc(o, l, h, p, mat, ton, at, tour=0, haut=1):
    """Pièce de charpente ou pierre trapézoïdale sans biseau."""
    o.pave(l, h, p, mat, ton, at, tour, biseau=0, evase=haut)


def lien(o, pts, rayon=.045, mat='bois', ton=CHENE, n=4):
    o.tube(pts, rayon, mat, ton, n)


def pastille(o, x, y, z, r=.06, ton=OR, mat='or', eclat=0, n=6):
    o.cylindre(r, r * .56, mat, ton, r * .73, n, (x, y, z), (90, 0, 0), eclat=eclat)


def cercle(o, r, bord, at, mat='or', ton=OR, n=16):
    """Jonc vu de face. Le dos du jonc s'encastre dans sa portée."""
    o.tournage([(r - bord, 0), (r - bord, bord * .65), (r, bord * .65), (r, 0)],
               mat, ton, n, at, (90, 0, 0))


def agrafe(o, at, taille, ton=OR):
    with o.repere(at, ech=taille):
        o.prisme([(0, -.62), (-.4, 0), (0, .62), (.4, 0)], .1, 'or', ton)
        o.prisme([(0, -.35), (-.2, 0), (0, .35), (.2, 0)], .1, 'fer', FER, (0, 0, .059))


def ecusson(o, at, taille, ton=NUIT, tour=0):
    forme = [(-.54, .55), (0, .47), (.54, .55), (.48, -.22), (0, -.68), (-.48, -.22)]
    with o.repere(at, tour, taille):
        o.prisme(forme, .135, 'or', LAITON)
        o.prisme(forme, .105, 'etoffe', ton, (0, 0, .08), ech=.87)


def nervures(o, x, y, z, l, h, tour=0, vert=False):
    """Deux rives chantournées. y au bas du pignon, l de rive à rive."""
    with o.repere((x, y, z), tour):
        for s in COTES:
            def pan(a, b):
                return [(s * l * t / 2, h * (1 - t) + a, b) for t in (0, .46, .94, 1)]
            lien(o, pan(0, 0), [.092, .093, .125, .065], 'bois_sombre', CHENE)
            lien(o, pan(.014, .074), .031, 'or', 0x8DC2A7 if vert else LAITON)
            pastille(o, s * l * .46, .083 * h, .085, .074)
        agrafe(o, (0, h - .09, .095), .49)


def armature(o, at, r, h, vert=False):
    """Calotte d’un pavillon carré. Les arêtiers suivent les cassures du toit."""
    with o.repere(at):
        for angle in range(45, 360, 90):
            with o.repere(tour=angle):
                pts = [(0, b*h, a*r) for a, b in ((.025, 1), (.42, .53), (.8, .14), (1, .01))]
                lien(o, pts, [.037, .046, .06, .077], 'or', TURQUOISE if vert else LAITON, 5)
                pastille(o, 0, .02*h, .993*r, .096)
        o.tournage([(.18, -.22), (.104, -.09), (.13, -.05), (.077, .029), (0, .035)],
                   'or', LAITON, 8, (0, h, 0))


def levee(o):
    # Chaume retenu par des liens de paille. Les mèches dépassent l'égout.
    with o.repere((-.1, 0, -.5), 14):
        for s in COTES:
            for i in range(14 if s == -1 else 16):
                x = (i - 7.5) * .36
                y = 2.34 + .14 * (x / 2.95) ** 2 + o.hasard.uniform(-.036, .036)
                o.prisme([(-.21, .26), (.21, .26), (.19, -.22), (.09, -.16),
                          (.06, -.32), (-.16, -.24)], .25, 'chaume',
                         int(o.hasard.choice([0xDFBD8F, 0xD5B278, 0xE8C28E])), (x, y, 1.97*s),
                         (-37*s, 0, 0))
            for z, y in ((.67, 3.74), (1.56, 2.8)):
                lien(o, [(2.9*t, y+.14*t*t, z*s) for t in (-1, -.5, 0, .5, 1)], .043, 'bois', NOYER)
        for x in (-2.41, 2.41):
            for j in range(4):
                bloc(o, .38 if j % 2 else .27, .218, .32, 'taille', IVOIRE,
                     (x, .19 + j*.47, 1.57), haut=.9)
    # La cloche commune reçoit un abri de bardeaux et deux aisseliers.
    with o.repere((2.35, 0, 1.75), -12):
        for s in COTES:
            lien(o, [(s*.72, 1.88, 0), (s*.32, 2.42, 0)], .083, 'bois_sombre')
            bloc(o, .29, .148, .34, 'fer', FER, (s*.72, 2.34, 0))
            pastille(o, s*.72, 2.42, .15)
            o.prisme([(0, 3.28), (s*1.103, 2.56), (s*1.03, 2.42), (0, 3.08)],
                     1.04, 'planche', NOYER)
        nervures(o, 0, 2.45, .511, 2.21, .73)
        lien(o, [(0, 3.18, -.58), (0, 3.18, .58)], .09, 'or', LAITON)
        o.tournage([(.46, 1.561), (.509, 1.574), (.463, 1.643), (.385, 1.655)], 'or', CUIVRE, 22)


def grenier(o):
    # Deux pesons sur fond d’azur. Même métal que la balance de la gabelle.
    with o.repere((-1.55, 0, .75)):
        armature(o, (0, 3.7, 0), 1.72, 1.75)
        for s in COTES:
            for y, l in ((0, .43), (.62, .36), (1.2, .34), (1.76, .29)):
                bloc(o, l, .51, l, 'appareil', IVOIRE, (s*.89, y, .89), haut=.91)
            with o.repere((0, 2.55, 0), 90*s):
                ecusson(o, (0, 0, .99), 1.3)
                lien(o, [(0, -.38, 1.17), (0, .4, 1.17)], .042, 'or', OR)
                lien(o, [(-.417, .21, 1.17), (0, .3, 1.18), (.417, .21, 1.17)], .037, 'or', OR)
                for x in (-.3, .3):
                    lien(o, [(x-.129, -.08, 1.19), (x, .232, 1.18), (x+.129, -.08, 1.19)],
                         .018, 'or', LAITON, 3)
                    o.prisme([(-.17, .036), (0, -.12), (.17, .036)], .057, 'or', OR, (x, -.077, 1.179))
        for i in (-2, -1, 1, 2):
            bloc(o, .18, .26, .276, 'taille', GRIS, (i*.393, 3.3, .943), haut=1.5)
    # Assemblages du comptoir. Ses plateaux restent libres.
    with o.repere((.35, 0, 2.15), 6):
        for s in COTES:
            lien(o, [(0, .105, .397), (s*.667, .62, .397)], .066, 'bois_sombre')
            bloc(o, .083, .69, .812, 'fer', FER, (s*.669, .05, 0))
        pastille(o, 0, .29, .415, .18, LAITON, n=10)
        agrafe(o, (0, .29, .52), .217)


def farges(o):
    # Les flèches croisées se voient par les deux bouts de la halle.
    with o.repere((0, 0, -1), 10):
        for s in COTES:
            with o.repere((3.09*s, 2.36, 0), 90*s):
                nervures(o, 0, -.412, .43, 3.53, 2.013)
                for t in COTES:
                    with o.repere((0, .59, .07+t*.038), (0, 0, 51*t)):
                        lien(o, [(0, -.8, 0), (0, .54, 0)], .054, 'or', OR)
                        o.prisme([(-.137, .419), (0, .765), (.137, .419), (0, .51)], .086, 'fer', ACIER)
                        o.prisme([(-.089, -.54), (0, -.39), (.089, -.54), (.089, -.81),
                                  (0, -.69), (-.089, -.81)], .08, 'etoffe', LIN)
            for x in (-3, 0, 3):
                bloc(o, .592, .126, .592, 'taille', IVOIRE, (x, 1.21, s*1.1), haut=1.09)
    for x, y, z, r, a, b in ((.45, 1.3, 1.75, 1.25, 24, 4), (-1.65, .8, 1.7, .72, 20, 14),
                             (2.45, .8, 1.55, .72, 20, -12)):
        with o.repere((x, y, z), (-a, b, 0)):
            cercle(o, .982*r, .059*r, (0, 0, .15), 'or', 0xA96B34, 18)
            for t in range(0, 360, 60):
                pastille(o, .951*r*cos(radians(t)), .951*r*sin(radians(t)), .131+.049*r, .058, OR, n=4)


def brodeuses(o):
    # Une lisière de galons dorés et de grenats dans le pan de bois.
    with o.repere((-1.45, 0, 0)):
        nervures(o, 0, 3.925, 2.636, 4.05, 2.42)
        for y in (2.27, 4.22):
            bloc(o, 3.38, .248, .28, 'bois_sombre', CHENE, (0, y-.122, 2.247))
            for s in COTES:
                bloc(o, 3.3, .042, .04, 'or', OR, (0, y-.022+s*.093, 2.39))
            for i in range(-4, 5):
                o.prisme([(-.146, 0), (0, .099), (.146, 0), (0, -.099)], .066, 'or',
                         LAITON if i%2 else OR, (.352*i, y, 2.392))
        for s in COTES:
            bloc(o, .173, 1.88, .186, 'bois_sombre', CHENE, (1.49*s, 2.31, 2.198))
            for y in (.14, 1.72):
                bloc(o, .58, .238, .56, 'taille', GRIS, (1.49*s, y, 2.116), haut=.83)
    for x, z, h in ((1.05, 3, 1.35), (2.2, 2.95, .95)):
        with o.repere((x, 0, z), ech=h):
            o.cylindre(.13, .137, 'bois', NOYER, .09, 8, (0, .98, 0))
            lien(o, [(.391*cos(t*pi/4), .29+.02*t, .391*sin(t*pi/4)) for t in range(22)],
                 .029, 'or', OR, 3)


def soue(o):
    # La hure du troupeau sur la tour de garde, défenses en ivoire.
    with o.repere((-2.95, 0, 1.55), 20):
        armature(o, (0, 1.68, 0), 1.154, .95)
        ecusson(o, (0, .978, .706), 1.076)
        with o.repere((0, 1, .842)):
            o.prisme([(-.25, .246), (0, .34), (.25, .246), (.32, .063), (.156, -.33),
                      (-.156, -.33), (-.32, .063)], .23, 'ecorce', CHENE)
            o.prisme([(-.178, -.133), (.178, -.133), (.148, -.306), (-.148, -.306)],
                     .174, 'bois', CHENE, (0, 0, .132))
            for s in COTES:
                pastille(o, .067*s, -.22, .209, .039, NUIT, 'uni')
                pastille(o, .181*s, .085, .105, .053, OR)
                o.prisme([(s*.11, .229), (s*.364, .428), (s*.278, .136)], .085, 'fer', FER)
                lien(o, [(.102*s, -.247, .151), (.277*s, -.15, .172), (.354*s, .005, .13)],
                     [.066, .058, .009], 'enduit', LIN, 6)
    for a in (-52, -34, -16, 38, 57, 76, 95):
        with o.repere((0, 0, .45)):
            x, z = 3.35*sin(radians(a)), 2.75*cos(radians(a))
            with o.repere((x, 0, z), a):
                for s in COTES:
                    bloc(o, .24, .62, .19, 'taille', GRIS, (0, .02, .225*s), haut=.65)
                bloc(o, .345, .184, .562, 'appareil', IVOIRE, (0, .578, 0), haut=.861)
    with o.repere((.65, 0, 3.12), 11):
        for s in COTES:
            bloc(o, .55, .136, .476, 'taille', IVOIRE, (s*.95, 1.245, 0), haut=1.095)
            for y in (.184, .717):
                bloc(o, .453, .088, .061, 'fer', FER, (.631*s, y, .066))
                pastille(o, .52*s, y+.046, .082, .043)


def bannerets(o):
    # Arêtiers frappés de clous de bronze, corbeaux et toit des écuries.
    with o.repere((.05, 0, -.45)):
        armature(o, (0, 5.4, 0), 1.32, 2.5)
        for a in range(0, 360, 90):
            with o.repere(tour=a):
                for x in ((-.49, 0, .49) if a else (-.611, .611)):
                    bloc(o, .168, .466, .244, 'taille', IVOIRE, (x, 4.806, .672), haut=1.28)
                if a:
                    bloc(o, .125, .59, .057, 'uni', NUIT, (0, 4.113, .679))
                    bloc(o, .418, .094, .066, 'uni', NUIT, (0, 4.45, .68))
    with o.repere((3, 0, -.75), -14):
        nervures(o, 1.68, 1.36, 0, 2.62, 1.77, 90)
        with o.repere((1.432, 2.104, 0), 90):
            # Fer ouvert vers le haut, six clous forgés.
            arc = [(cos(i*pi/8)*.332, sin(i*pi/8)*.308, .06) for i in range(7, 18)]
            lien(o, arc, .067, 'fer', ACIER, 5)
            for i in (0, 2, 4, 6, 8, 10):
                x, y, _ = arc[i]
                pastille(o, x, y, .113, .043)
    # Râtelier à lances dans la lice.
    bloc(o, 2.06, .109, .853, 'planche', CHENE, (-3.196, 1.252, -.827), (14, 0, 0))
    for i in range(5):
        x = -3.854+i*.336
        lien(o, [(x, .035, -.311), (x-.164, 2.771+.17*(i%2), -.741)], .062, 'bois', CHENE, 5)
        o.tournage([(0, -.126), (.121, 0), (0, .429)], 'fer', ACIER, 5, (x-.164, 2.788+.17*(i%2), -.741))
        bloc(o, .134, .12, .135, 'or', LAITON, (x-.154, 2.454, -.698))
    for x in (-4.16, -2.24):
        bloc(o, .113, 1.38, .117, 'bois', CHENE, (x, 0, -.541))


def griffons(o):
    # Balcon couvert de la gouache, devant la fenêtre sous l'aire.
    with o.repere((0, 4.53, 1.024)):
        bloc(o, 2.394, .142, 1.449, 'planche', CHENE, (0, 0, .229))
        for s in COTES:
            bloc(o, .166, 1.269, .143, 'bois_sombre', CHENE, (1.038*s, 0, .801))
            lien(o, [(s*.814, -.617, -.279), (s*.982, .073, .86)], .113, 'bois_sombre')
            lien(o, [(s*1.135, .53, -.091), (s*1.135, .53, .937)], .066, 'bois')
            bloc(o, .169, .15, .176, 'or', LAITON, (s*1.039, 1.09, .806))
        for i in range(-3, 4):
            bloc(o, .09, .492, .091, 'bois', CHENE, (i*.311, .094, .91), haut=.72)
        bloc(o, 2.393, .106, .151, 'bois_sombre', CHENE, (0, .562, .91))
        for i in range(8):
            for j in range(3):
                x, z = (i-3.5)*.321, .134+j*.368
                bloc(o, .313, .111, .66, 'ardoise', 0xBCBDB5 if (i+j)%2 else 0x9BA2AA,
                     (x, 1.564-.481*z+.016*(i%3), z), (28, 0, 0))
        for s in COTES:
            lien(o, [(s*1.266, 1.75, -.22), (s*1.266, 1.06, 1.22)], .082, 'or', LAITON)
    with o.repere((0, 3.87, -.35)):
        for a in (121, 180, 239):
            with o.repere(tour=a):
                bloc(o, .178, .97, .085, 'uni', NUIT, (0, .606, 1.464))
                bloc(o, .506, .105, .114, 'taille', IVOIRE, (0, .536, 1.463))
                agrafe(o, (0, 1.624, 1.48), .338)


def feuille(o, at, taille, tour, ton):
    """Nervure et deux joues repliées. La feuille garde du volume au revers."""
    o.brut([(0, 0, .113), (0, .46, 0), (-.44, .06, 0), (-.29, -.38, -.07),
            (0, -.76, .148), (.29, -.38, -.07), (.44, .06, 0), (0, 0, -.06)],
           [(0, i, i % 6 + 1) for i in range(1, 7)] +
           [(7, i % 6 + 1, i) for i in range(1, 7)],
           'etoffe', ton, at, tour, doux=.18, ech=taille)


def lierre(o, at, h, tour=0, n=8):
    with o.repere(at, tour):
        pts = [(.15*sin(i*1.7), -i*h/n, .074*sin(i*.83)) for i in range(n+1)]
        lien(o, pts, .036, 'ecorce', 0x828D42, 3)
        for i, p in enumerate(pts):
            feuille(o, p, .425-.19*i/n, (-18, (i%3-1)*28, (-1)**i*51),
                    (VERT, SAUGE, 0x556F35)[i%3])


def hospice(o):
    # Chevrons en trèfle et frise de coquilles sous les fenêtres.
    with o.repere((.35, 0, -.45), -32):
        for s in COTES:
            with o.repere(tour=90*s):
                bloc(o, 4.673, .124, .152, 'bois_sombre', CHENE, (0, .61, 1.395))
                for i in range(-4, 5):
                    x = .493*i
                    o.prisme([(-.215, .002), (0, -.264), (.215, .002), (0, -.114)],
                             .098, 'bois', CHENE, (x, .639, 1.46))
                for x in (-2.21, -.75, .75, 2.21):
                    bloc(o, .268, .18, .254, 'bois', CHENE, (x, 1.8, 1.341), haut=1.29)
                    agrafe(o, (x, 1.672, 1.444), .26)
        with o.repere((0, 0, 3.913)):
            nervures(o, 0, 1.696, 0, 2.693, 1.31, vert=True)
            for s in COTES:
                lien(o, [(s*1.013, .961, -.32), (s*.945, 1.467, -.195),
                         (s*.676, 1.728, -.155), (s*.291, 1.803, -.154)], .082, 'bois', CHENE)
        bloc(o, .873, .096, .85, 'or', LAITON, (0, 4.135, -1.75))
        for a in (0, 90, 180, 270):
            with o.repere((0, 4, -1.75), a):
                o.prisme([(-.1, -.18), (.1, -.18), (.1, .046), (0, .124), (-.1, .046)],
                         .037, 'uni', 0xFFDA93, (0, 0, .376), eclat=.82)


def hulottes(o):
    # Deux rangs de bardeaux aux bouts festonnés, chacun sur sa pente.
    for k, (r, y) in enumerate(((2.46, 4.97), (1.441, 6.267))):
        for j in range(18):
            with o.repere((0, .162, 0) if j in (8, 9) else (0, 0, 0), 10+j*20):
                b = r*.162
                o.prisme([(-b*.757, .512), (b*.757, .512), (b, .001),
                          (0, -.175), (-b, .001)], .102, 'bardeau',
                         (0x79A470, 0x678E6B, 0x83AF84)[(j+k)%3], (0, y, r-(.127 if j in (8, 9) else 0)), (-37, 0, 0))
    # Les aigrettes de la hulotte prolongent l’encadrement des deux oculi.
    for s in COTES:
        with o.repere((s*.62, 3, 1.36), (-6, s*24, 0)):
            for j in range(3):
                o.prisme([(s*.09, .574), (s*.582, .492), (s*(.93-.07*j), .876-.106*j),
                          (s*.513, .711-.061*j)], .12, 'bois', (CHENE, NOYER, LIN)[j],
                         (0, -.084*j, .216+.055*j))
            pastille(o, -.07, .077, .147, .071, LIN, 'uni', .38)
        lierre(o, (s*.503, 4.406, -1.818), 2.528, 180-s*15, 8)


def brumes(o):
    # Toison de lierre sur le rocher, attaches en lanières et crocs suspendus.
    for s in COTES:
        with o.repere((1.218*s, .873, .052), (-5, 0, s*5)):
            for y in (-.593, .296, .726):
                o.tournage([(.141, -.064), (.205, -.057), (.21, .07), (.135, .092)],
                           'fer', ROUILLE, 6, (0, y, 0))
                pastille(o, 0, y, .187)
        lien(o, [(s*1.253, .924, .092), (s*1.021, 1.497, .153),
                 (s*.517, 1.956, .086)], [.133, .127, .083], 'ecorce', CHENE, 5)
        with o.repere((s*1.122, 1.964, .236), (0, s*16, -s*12)):
            lien(o, [(0, .061, 0), (s*.053, -.313, .074), (s*.027, -.641, .118),
                     (-s*.143, -.976, .124)], [.145, .127, .059, .007], 'enduit', LIN, 6)
        # Les liens noués le long du palis traversent le fût de chaque pieu.
        contour = ([(.55, 2.9), (1.9, 2.5), (3, 1.4)] if s > 0
                   else [(-1, 2.85), (-2.3, 2.2), (-3.1, 1.1)])
        for y in (.28, .796):
            lien(o, [(x+s*.08, y+.028*j, z+.064) for j, (x,z) in enumerate(contour)],
                 .063, 'chaume', 0xD9AB70)
        lierre(o, (1.426*s, 2.931-.165*s, -.463), 1.39, 26*s)
    for x, z in ((-.8, 2.9), (.4, 2.95)):
        o.tournage([(.109, .35), (.208, .372), (.162, .47), (.123, .63)],
                   'fer', ROUILLE, 8, (x, 0, z))
        agrafe(o, (x, 1.35, z+.134), .406)


def veneurs(o):
    with o.repere((0, 0, -.1), 16):
        # La gibecière en filet tressé se balance sous le plancher.
        with o.repere((.992, 2.555, 1.631)):
            o.tournage([(0, -1.45), (.32, -1.284), (.438, -.746), (.115, -.39), (0, -.36)],
                       'etoffe', 0x614833, 8)
            for s in COTES:
                for i in range(6):
                    pts = [(r*cos(i*pi/3+s*a), y, r*sin(i*pi/3+s*a))
                           for a, r, y in ((0, .041, 0), (.68, .113, -.36), (1.14, .453, -.748),
                                           (1.731, .329, -1.293), (2.17, .027, -1.463))]
                    lien(o, pts, .028, 'chaume', LIN, 3)
        # Fixations ferrées du plancher et embouts de la rambarde.
        for s in COTES:
            for t in COTES:
                o.tournage([(.198, -.09), (.26, -.08), (.265, .104), (.181, .116)],
                           'fer', FER, 6, (s*2.026, 2.092, t*1.535))
                lien(o, [(s*2.071, 1.611, t*1.527), (s*1.171, 2.517, t*1.735)], .107, 'bois', CHENE)
        with o.repere((.95, 4.32, -.35)):
            nervures(o, 1.767, -.384, 0, 3.092, 2.039, 90, True)
            for s in COTES:
                bloc(o, 3.466, .111, .12, 'bois_sombre', CHENE, (0, -.418, s*1.423))
        lierre(o, (-2.294, 2.834, -.864), 1.063, -90, 5)


def nenuphar(o, x, y, z, r):
    with o.repere((x, y, z), ech=r):
        o.tournage([(1, 0), (0, .048)], 'uni', 0x6C873E, 9, arc=314)
        for angle in range(0, 360, 72):
            with o.repere(tour=angle):
                o.prisme([(-.18, 0), (.18, 0), (0, .52)], .136, 'enduit', LIN, (0, 0, 0), (46, 0, 0))
        o.cylindre(.159, .271, 'uni', 0xF4B44A, .117, 6, eclat=.27)


def cerfs(o):
    # Les pierres de la margelle épousent les irrégularités de l'assise.
    # Une entaille à l'est laisse libre le trop-plein.
    for i in [0, *range(3, 16)]:
        a = radians(i*22.5)
        at = (1.62*sin(a), .583 + .1*(i%3), .45 + 1.62*cos(a))
        with o.repere(at, i*22.5):
            bloc(o, .721, .13, .557, 'taille', IVOIRE if i%3 else GRIS, (0, 0, 0), haut=.938)
            if i%2:
                o.prisme([(-.09, .035), (.109, .035), (.163, -.283), (0, -.383),
                          (-.157, -.286)], .111, 'fer', TURQUOISE, (0, 0, .245))
                pastille(o, 0, -.117, .29)
    for s in COTES:
        nenuphar(o, .567*s, .509, .742-.23*s, .273)
    with o.repere((-1.25, 0, -1.55), 24):
        nervures(o, 0, 1.62, 1.226, 2.504, 1.824, vert=True)
        cercle(o, .341, .087, (0, 2.569, .883), 'or', OR)
        for s in COTES:
            bloc(o, .441, .214, .454, 'taille', IVOIRE, (s*.85, .91, .65), haut=1.14)
            lien(o, [(s*.85, 1.359, .707), (s*.76, 1.828, .713), (s*.307, 2.11, .738)],
                 .097, 'bois', CHENE)
        o.prisme([(0, .23), (.147, -.05), (.087, -.19), (-.087, -.19), (-.147, -.05)],
                 .084, 'uni', 0x70CCB8, (0, 2.562, .932), eclat=.55)


def carriers(o):
    # Bloc en suspension, ses élingues sous charge et les deux étages d’échelles.
    with o.repere((1.95, 0, -.35), -8):
        with o.repere((0, 3.65, 0), -18):
            with o.repere((-1.5, -.2, .4), 20):
                for x in (-.191, .191):
                    lien(o, [(0, .868, 0), (x, .529, -.296), (x, -.021, -.282),
                             (x, -.021, .285), (x, .537, .291), (0, .868, 0)], .032, 'chaume', LIN, 4)
            cercle(o, .267, .083, (.25, .75, .226), 'fer', FER, n=10)
            pastille(o, .25, .75, .234, .093)
        for y, sens in ((.121, -1), (1.847, 1)):
            with o.repere((.687, y, -.084), (0, 90, 12*sens)):
                for s in COTES:
                    lien(o, [(s*.267, -.182, 0), (s*.267, 1.813, 0)], .044, 'bois')
                for j in range(6):
                    lien(o, [(-.287, j*.307, 0), (.287, j*.307, 0)], .037, 'bois')
        for x in (-.648, .648):
            for z in (-.516, .516):
                bloc(o, .111, .691, .122, 'bois_sombre', CHENE, (x, 3.642, z))
            bloc(o, .092, .091, 1.127, 'bois', CHENE, (x, 4.228, 0))
        bloc(o, 1.367, .087, .112, 'bois', CHENE, (0, 4.225, .514))
    with o.repere((-2.55, 0, .55), 26):
        armature(o, (0, 1.85, 0), 1.47, 1.05, True)
        # Le marteau de taille et le ciseau, fichés dans un billot.
        o.cylindre(.274, .536, 'ecorce', NOYER, .232, 7, (-.401, 0, 1.184))
        lien(o, [(-.49, .472, 1.17), (-.574, 1.216, 1.243)], .057, 'bois', CHENE)
        bloc(o, .521, .235, .236, 'fer', ACIER, (-.566, 1.027, 1.218), (0, 0, 7), .875)
        lien(o, [(-.378, .488, 1.23), (-.164, .887, 1.26)], [.052, .082], 'fer', FER, 5)


def vouivre(o):
    # Le garde-corps du guetteur longe sa galerie. Rien au bord est du
    # bassin, où le nid et ses trois œufs sont posés à même les pierres.
    with o.repere((-2.75, 2.1, -.7), 22):
        bloc(o, 1.684, .15, .71, 'planche', CHENE, (0, -.023, .953))
        for s in COTES:
            lien(o, [(s*.697, -.863, .736), (s*.697, -.037, 1.263)], .073, 'bois', CHENE)
            bloc(o, .094, .704, .099, 'bois_sombre', CHENE, (s*.702, .094, 1.217))
            bloc(o, .104, .092, .715, 'bois', CHENE, (s*.702, .679, .874))
            o.tournage([(.116, -.025), (.097, .061), (0, .256)], 'or', TURQUOISE,
                       6, (s*.702, .786, 1.217))
        lien(o, [(-.719, .688, 1.207), (0, .427, 1.238), (.719, .688, 1.207)], .039, 'chaume', LIN)
        for i in range(-2, 3):
            bloc(o, .252, .095, .141, 'fer', TURQUOISE, (i*.288, .012, 1.246))
        nervures(o, .761, .792, 0, 1.534, 1.079, 90, True)
    # Les éclats d’émeraude reprennent la couleur de l'eau.
    for x, y, z, h in ((-1.39, .129, .673, 1.096), (1.504, .129, -.57, 1.436), (-.123, .123, 2.996, .53)):
        for i in range(3):
            angle = i-1
            o.tournage([(0, -.08), (.151, -.03), (.128, .72), (0, 1)], 'uni',
                       (0x6BB5A6, 0x348D84, 0xB0E0C3)[i], 5, (x+.108*angle, y, z+.095*angle),
                       (12*angle, 0, -19*angle), ech=h*(1-.286*abs(angle)), vif=3, eclat=.34, metal=.29)
    with o.repere((-2.75, 2.1, -.7), 22):
        for s in COTES:
            lien(o, [(s*.7, -.458, .75), (s*.7, .061, .156)], .076, 'bois_sombre')
        bloc(o, 1.28, .092, .07, 'or', TURQUOISE, (0, .946, .534))
        lierre(o, (-.541, .953, .557), 1.476)


DEMEURES = {
    'granit': (GRANIT, (levee, grenier, farges, brodeuses, soue, bannerets, griffons)),
    'ermitage': (ERMITAGE, (hospice, hulottes, brumes, veneurs, cerfs, carriers, vouivre)),
}


def demeures():
    for clan, (decalages, motifs) in DEMEURES.items():
        for rang, ((dx, dz), sculpter) in enumerate(zip(decalages, motifs, strict=True), 1):
            o = ouvrage(f'{clan}-demeure-{rang}')
            with o.repere((dx, 0, dz)):
                sculpter(o)
            livrer(o, mousse=.32 if clan == 'ermitage' else .18)


# Monuments. Les gabarits sont mesurés directement dans le repère de la carte,
# avant l'inclinaison propre à chaque bâtiment. Aucun feu ne change de place.

def cintre(o, r, e, profondeur, ton=IVOIRE, n=9):
    """Des voussoirs taillés suivant deux rayons. Une clef en saillie."""
    for j in range(n):
        a, b = pi*(j+.021)/n, pi*(j+.979)/n
        clef = j == n//2
        R = r + e*(1.435 if clef else 1)
        contour = [(rayon*cos(angle), rayon*sin(angle)) for rayon, angle in
                   ((r, a), (R, a), (R, b), (r, b))]
        o.prisme(contour, profondeur*(1.24 if clef else 1), 'taille', ton if j%3 else 0xBAB1A0)


def chapelle(o):
    # Le triple rouleau du portail, ses impostes et la croix de l’Hermitage.
    with o.repere((.1, 5.9, -.75), 12):
        with o.repere((0, .948, 1.56)):
            cintre(o, .55, .15, .261)
            cintre(o, .688, .111, .174, 0xB7AABE)
        for s in COTES:
            for x, d in ((.633, .17), (.755, .133)):
                bloc(o, d, .987, d*1.25, 'taille', IVOIRE, (s*x, 0, 1.573))
            bloc(o, .36, .129, .338, 'taille', GRIS, (s*.679, .84, 1.552), haut=1.16)
            for z in (-1.142, .971):
                bloc(o, .415, 1.714, .372, 'appareil', IVOIRE, (1.216*s, -.024, z), haut=.637)
                bloc(o, .311, .154, .301, 'taille', GRIS, (1.217*s, 1.679, z), haut=.685)
            with o.repere(tour=90*s):
                bloc(o, 2.846, .19, .171, 'taille', GRIS, (0, 1.868, 1.128), haut=1.054)
        with o.repere((0, 3.1, .75)):
            bloc(o, 1.254, .133, 1.178, 'taille', 0xCCBDCC, (0, 1.207, 0), haut=1.053)
            lien(o, [(0, .962, 0), (0, 1.28, 0)], .07, 'fer', FER)
            for angle in range(45, 360, 90):
                with o.repere(tour=angle):
                    lien(o, [(0, 1.305, .927), (0, 1.762, .624), (0, 2.6, .302), (0, 3.594, .033)],
                         [.06, .055, .041, .031], 'or', LAITON)
        nervures(o, 0, 2.01, 1.705, 2.832, 1.93)
        bloc(o, .13, .567, .105, 'or', OR, (0, 2.568, 1.487))
        bloc(o, .407, .117, .11, 'or', OR, (0, 2.882, 1.492))
    # Garde-corps continu qui passe par les cinq montants déjà présents.
    bois = []
    for i in range(26):
        t = i/25
        a, r = radians(-62+250*t), 4.15-1.25*t
        x, z = r*sin(a), r*cos(a)-.5
        bois.append((x, 1+5.35*t, z))
        if i%5 in (0, 4):
            lien(o, [(x, .273+5.35*t, z), bois[-1]], .061, 'bois_sombre', CHENE)
    lien(o, bois, .047, 'bois', CHENE)


def chevalement(o):
    # Une échelle inclinée et les taquets suivent le fruit des montants.
    def face(t):
        return 1.9-1.15*t, 6.4*t, 1.1-.8*t
    for s in COTES:
        for t in (.22, .5, .78):
            x, y, z = face(t)
            bloc(o, .427, .31, .363, 'fer', FER, (s*x, y-.043, z+.038))
            pastille(o, s*x, y+.109, z+.202, .091)
        for x in (.277, .827):
            lien(o, [(s*x, 6.37, .536), (s*x, 7.17, .542)], .064, 'bois_sombre')
        bloc(o, .976, .098, .124, 'bois', CHENE, (.629*s, 7.067, .54))
        for z in (-1.158, .358):
            lien(o, [(0, 7.931, z), (s*.79, 6.568, z)], .092, 'bois', CHENE)
        bloc(o, .109, .262, .128, 'bois_sombre', CHENE, (.833*s, 6.498, .499))
    for d in (.052, .608):
        lien(o, [(-x+d, y, z+.184) for x, y, z in (face(0), face(1))], .057, 'bois', CHENE)
    for i in range(16):
        x, y, z = face(.038+i*.062)
        lien(o, [(-x-.02, y, z+.192), (-x+.667, y, z+.192)], .042, 'bois', CHENE)
    # Sabots de fer sous la béquille. Les deux pics identifient le Filon.
    for z in (-1.05, -.15):
        bloc(o, .91, .437, .877, 'appareil', GRIS, (4.035, -.067, z), haut=.823)
        bloc(o, .53, .194, .536, 'fer', FER, (4.013, .348, z), haut=.95)
    with o.repere((0, 5.819, .526)):
        ecusson(o, (0, 0, 0), 1.116, 0x384350)
        for s in COTES:
            with o.repere((0, .041, .175+s*.025), (0, 0, s*44)):
                bloc(o, .085, .896, .083, 'bois', CHENE, (0, -.478, 0))
                o.prisme([(-.314, .257), (0, .304), (.321, .209), (.14, .375),
                          (-.108, .414)], .091, 'fer', ACIER)


def poulie(o):
    # Le câble passe dans la gorge de la jante. Les frettes et les rivets
    # prennent appui sur les rayons à l’intérieur du passage du câble.
    for s in COTES:
        with o.repere(tour=0 if s > 0 else 180):
            cercle(o, .427, .08, (0, 0, .031), 'or', LAITON, 12)
            cercle(o, .217, .085, (0, 0, .212), 'fer', ACIER, 10)
            for angle in range(0, 360, 60):
                with o.repere(tour=(0, 0, angle)):
                    bloc(o, .159, .304, .064, 'fer', FER, (0, .922, .053), haut=1.63)
                    pastille(o, 0, 1.108, .077, .069, OR, n=5)


def clocher(o):
    # Un cadran arrêté sur la façade inclinée, à hauteur des premières eaux.
    with o.repere((-.6, -.9, -.7), (4, 14, -7)):
        with o.repere((0, 2.316, 1.684)):
            o.cylindre(.883, .132, 'etoffe', NUIT, .873, 18, (0, 0, -.067), (90, 0, 0))
            cercle(o, .929, .109, (0, 0, .012), 'or', 0xAA9756, 20)
            for angle in range(0, 360, 30):
                with o.repere(tour=(0, 0, angle)):
                    bloc(o, .056 if angle%90 else .105, .17 if angle%90 else .23, .053,
                         'or', OR, (0, .578, .068))
            for angle, l in ((-103, .412), (32, .622)):
                o.prisme([(-.037, -.12), (-.069, l*.75), (0, l), (.069, l*.75), (.037, -.12)],
                         .064, 'or', OR, (0, 0, .127), (0, 0, angle))
            pastille(o, 0, 0, .151, .108)
        # La flèche reprend la patine des eaux. Deux arêtes sont restées nues.
        for i in (0, 1, 2, 4, 5, 7):
            with o.repere(tour=22+45*i):
                lien(o, [(0, 6.524, 1.977), (0, 7.35, 1.504), (0, 9.6, .76),
                         (0, 11.796, .051)], [.084, .072, .049, .026], 'or', TURQUOISE, 5)
        for s in COTES:
            for z in (1.396, -1.396):
                bloc(o, .744, 3.479, .623, 'moellon', GRIS, (1.771*s, .096, z), haut=.529)
                bloc(o, .501, .37, .415, 'taille', 0xB6CABE, (1.75*s, 3.55, z), haut=.497)
            lierre(o, (s*1.144, 3.464, 1.778), 1.992, n=7)
        for a in (0, 90, 180, 270):
            with o.repere(tour=a):
                bloc(o, 3.48, .172, .173, 'taille', 0xB8C8B7, (0, 5.965, 1.625))


def lavoir(o):
    # La lingerie du Gour. Le toit de cuivre s'interrompt aux abords de la
    # cascade, au-dessus du linge, sans retrancher une lueur de la caverne.
    for s in COTES:
        with o.repere((s*1.835, -.068, -.486), -s*16):
            for t in COTES:
                o.prisme([(0, 4.78), (1.067*t, 3.994), (.986*t, 3.856), (0, 4.617)],
                         3.766, 'bardeau', 0x78B9A7, tour=90)
                bloc(o, 3.844, .117, .118, 'or', CUIVRE, (0, 3.89, t*1.017))
                # Joints debout à l’aplomb des chevrons.
                for j in range(-3, 4):
                    x = j*.607
                    lien(o, [(x, 4.766, 0), (x, 3.98, t*1.074)], .041, 'or', LAITON)
            lien(o, [(-1.894, 4.764, 0), (1.894, 4.764, 0)], .087, 'or', LAITON, 5)
            with o.repere((s*1.844, 0, 0), s*90):
                nervures(o, 0, 3.957, 0, 2.114, .773, vert=True)
    for x, z in ((-3.6, 0), (-.1, -1.05), (3.6, 0)):
        o.cylindre(.217, .829, 'appareil', GRIS, .177, 7, (x, 0, z))
        o.cylindre(.137, 1.309, 'bois', CHENE, .087, 7, (x, 3.32, z))
        for s in COTES:
            lien(o, [(x, 3.631, z), (x, 4.011, z+s*.708)], .08, 'bois', CHENE)
        bloc(o, .336, .138, .338, 'or', LAITON, (x, 3.577, z), haut=.722)
    nenuphar(o, -2.49, .47, 1.04, .449)


def moulin(o):
    # Lucarne de levage au-dessus du bief. Le palan reste derrière la roue.
    with o.repere((-1.7, 0, -1)):
        with o.repere((2.52, 6.557, 0), 90):
            bloc(o, 1.49, 1.713, .086, 'uni', NUIT, (0, 0, 0))
            for s in COTES:
                bloc(o, .64, 1.528, .112, 'planche', NOYER, (s*.489, .081, .088), s*21)
                lien(o, [(s*.748, .148, .211), (s*.192, 1.374, .042)], .086, 'bois', CHENE)
                lien(o, [(0, 1.724, .678), (s*.607, 1.454, .028)], .063, 'bois_sombre')
            bloc(o, .174, .212, 1.68, 'bois_sombre', CHENE, (0, 1.674, .632))
            o.cylindre(.221, .166, 'or', LAITON, n=8, at=(-.08, 1.586, 1.262), tour=(0, 0, -90))
            lien(o, [(0, 1.521, 1.391), (0, -.438, 1.391)], .036, 'chaume', LIN)
            bloc(o, .716, .619, .654, 'planche', CHENE, (0, -1.041, 1.391))
            for x in (-.237, .237):
                bloc(o, .093, .656, .691, 'fer', FER, (x, -1.059, 1.393))
        for s in COTES:
            with o.repere(tour=0 if s>0 else 180):
                debut, fin = -2.616, .816 if s > 0 else 2.616
                bloc(o, fin-debut, .229, .265, 'bois_sombre', CHENE, ((fin+debut)*.5, 4.496, 2.427))
                for i in range(-2, 1 if s > 0 else 3):
                    x = i*1.114
                    lien(o, [(x, 3.91, 2.236), (x, 4.576, 2.542)], .129, 'bois_sombre', CHENE)
                for x in (-2.386, -.813, .823, 2.386):
                    if x > fin + .01:
                        continue
                    bloc(o, .162, 1.92, .163, 'bois', CHENE, (x, 4.568, 2.513))
            with o.repere((s*3.013, 6.351, 0), s*90):
                nervures(o, 0, 0, 0, 6.044, 3.514, vert=True)
        # Couverture du seuil et supports de l'ardoise.
        for s in COTES:
            lien(o, [(-1+.842*s, 1.637, 2.242), (-1+.842*s, 2.223, 3.107)], .114)
        bloc(o, 2.175, .174, 1.294, 'ardoise', 0x9CAB92, (-1, 2.423, 2.82), (21, 0, 0))
        lierre(o, (-2.224, 4.567, 2.497), 1.739)


def aubes(o):
    # Frettes sur le moyeu, ceinture extérieure et ses vingt-quatre chevilles.
    # Distances à l'axe inférieures au rayon des augets, largeur inchangée.
    for s in COTES:
        with o.repere(tour=0 if s>0 else 180):
            cercle(o, .524, .19, (0, 0, .482), 'fer', FER, 12)
            cercle(o, 2.95, .128, (0, 0, .574), 'fer', ROUILLE, 28)
            for angle in range(0, 360, 30):
                with o.repere(tour=(0, 0, angle)):
                    bloc(o, .223, .537, .075, 'fer', FER, (0, 2.405, .569), haut=1.617)
                    pastille(o, 0, 2.739, .607, .106, LAITON, n=5)


def porte(o):
    # Chaussée. La galerie est portée par des consoles en ressaut. Les deux
    # extrémités du tunnel restent traversables sur toute la largeur d'origine.
    for s in COTES:
        with o.repere(tour=0 if s>0 else 180):
            bloc(o, 3.175, .244, .329, 'bois_sombre', CHENE, (0, 6.016, 1.32))
            for j in (-2,-1,1,2):
                bloc(o, .192, .469, .348, 'bois', CHENE, (j*.598, 5.622, 1.247), haut=1.479)
                bloc(o, .156, 1.422, .181, 'bois_sombre', CHENE, (j*.616, 6.175, 1.338))
            with o.repere((0, 3, 1.261)):
                cintre(o, 1.841, .16, .174, 0xBA9761, 13)
        with o.repere((2.85*s, 0, 0)):
            for t in COTES:
                with o.repere((0, 0, 1.44*t), 0 if t>0 else 180):
                    for x in (-1.034, 1.034):
                        bloc(o, .684, 4.369, .936, 'appareil', 0xCCAF83,
                             (x, -.096, .319), haut=.531)
                        bloc(o, .433, .411, .56, 'taille', IVOIRE, (x, 4.227, .283), haut=.579)
                    for x in (-.961, .961):
                        bloc(o, .297, .593, .324, 'taille', IVOIRE, (x, 6.59, .176), haut=1.43)
    # Deux clefs croisées sur le blason du péage.
    for s in COTES:
        with o.repere((0, 5.478, 1.471+s*.021), (0, 0, s*39)):
            cercle(o, .119, .052, (0, .216, 0), 'or', OR, 8)
            bloc(o, .047, .502, .061, 'or', OR, (0, -.291, 0))
            bloc(o, .148, .087, .074, 'or', OR, (.062*s, -.242, 0))


def tour(o):
    # Hourd de Cervières. Console, colombages et auvent en surplomb du coteau.
    for i in range(8):
        with o.repere(tour=45*i):
            bloc(o, 1.979, .125, .184, 'bois_sombre', CHENE, (0, 8.395, 2.446))
            for s in COTES:
                lien(o, [(s*.883, 8.38, 2.427), (s*.787, 8.764, 2.456),
                         (s*.341, 9.349, 2.539)], .079, 'bois', CHENE)
            bloc(o, .133, .618, .266, 'bois_sombre', CHENE, (0, 7.62, 2.518), haut=1.67)
    for angle in (0, 120, 240):
        with o.repere(tour=angle):
            bloc(o, 1.37, .832, .87, 'planche', CHENE, (0, 10.131, 2.064))
            o.prisme([(-.713, 0), (.713, 0), (0, .862)], .98, 'planche', CHENE, (0, 10.924, 2.006))
            for s in COTES:
                o.prisme([(0, .925), (0, .768), (s*.797, -.11), (s*.865, -.013)],
                         1.394, 'ardoise', 0xB07B76, (0, 10.932, 2.042))
            bloc(o, .625, .688, .101, 'uni', NUIT, (0, 10.348, 2.481))
            bloc(o, .078, .693, .061, 'or', LAITON, (0, 10.36, 2.534))
            bloc(o, .866, .133, .328, 'bois_sombre', CHENE, (0, 10.268, 2.475))
    for angle in (55, -54, 139, 207):
        with o.repere(tour=angle):
            bloc(o, .865, 3.218, .87, 'moellon', 0xD8A69C, (0, .136, 2.078), haut=.545)
            bloc(o, .56, .549, .576, 'taille', 0xE2C8AE, (0, 3.313, 2.066), haut=.716)
    lierre(o, (-.744, 6.823, 1.775), 2.576, -23, 7)


def viaduc(o):
    # Les becs de pile sont bagués jusqu'au départ des arches. Les petites
    # consoles sous le couronnement et les oculi rythment les deux parements.
    for s in COTES:
        with o.repere(tour=0 if s>0 else 180):
            for x in (-6.7, -2.38, 2.38, 6.7):
                with o.repere((x, 0, 1.35), 45):
                    for y, c in ((.33, 1.083), (2.52, .997), (4.16, .944)):
                        bloc(o, c, .203, c, 'taille', IVOIRE if y>.6 else GRIS,
                             (0, y, 0), haut=.954)
                if abs(x) < 3:
                    with o.repere((x, 5.992, 1.212)):
                        pastille(o, 0, 0, 0, .397, NUIT, 'uni', n=10)
                        cercle(o, .527, .15, (0, 0, .058), 'taille', IVOIRE, 12)
                        for d in (-.159, .159):
                            bloc(o, .082, .75, .071, 'fer', ROUILLE, (d, -.363, .216))
            for j in range(-7, 8):
                bloc(o, .235, .385, .289, 'taille', IVOIRE, (j*.945, 6.927, 1.274), haut=1.481)
            for dx in (-4.55, 0, 4.55):
                agrafe(o, (dx, 6.601, 1.403), .422)


MONUMENTS = {
    'chapelle': chapelle,
    'chevalement': chevalement,
    'chevalement-roue': poulie,
    'clocher': clocher,
    'lavoir': lavoir,
    'moulin': moulin,
    'moulin-roue': aubes,
    'porte': porte,
    'tour': tour,
    'viaduc': viaduc,
}


def monuments():
    for nom, sculpter in MONUMENTS.items():
        o = ouvrage('monument-' + nom)
        sculpter(o)
        if nom.endswith('-roue'):
            livrer(o, mousse=0, crasse=0, ao=0)
        else:
            livrer(o, decoupe=3.2)


if __name__ == '__main__':
    demeures()
    monuments()
