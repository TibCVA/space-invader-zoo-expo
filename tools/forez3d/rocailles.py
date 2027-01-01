"""Trois haltes du Forez, d'après les peintures de la carte et de l'Ermitage.

Le bassin en fer à cheval du puisatier, la fontaine aux rubans, la galerie
des ferronniers. Les pierres, les feuilles et l'eau emploient l'atlas du jeu.
"""
from math import atan2, cos, degrees, hypot, pi, sin
import sys

from sculpture import FICHES, finir, ouvrage
from lieux_petits import fougere, torsade

LAIT = 0xF0DBB8
GRIS = (0xC8BCAF, 0xD1C9AB, 0xA7A798, 0xBDB5A2, 0xD4CBB1)
MOUSSE = (0x839135, 0x708227, 0xB3AB3D, 0x567935)
EAU = 0x228F91
MIEL = 0xF2D3AB
BRONZE = 0xB97942
OR = 0xF9B94B
FER = 0x636273


def ecume(o, x, y, z, k=1):
    """Éclaboussures et couronnes décentrées, au niveau exact de la nappe."""
    g = o.hasard
    with o.repere((x, y, z), ech=k):
        for i in range(3):
            r = .21 + .15*i
            o.tournage([(r-.032, .01), (r, .023), (r+.03, .006)],
                       'eau', 0x8FE3DF, 20, tour=153*i, arc=289-32*i, eclat=.5)
        for i in range(10):
            a = i*2.4
            r = g.uniform(.1, .208)
            o.roche(r, r*.551, r*.79, i, 0, 0xDEFEFC, (.19*sin(a), -.016, .156*cos(a)),
                    matiere='eau', enfonce=.2, doux=.95, eclat=.58)


def chute(o, x, y, z, avance, bas, largeur):
    """Deux mèches d'eau sous la nappe. Leurs UV croissent dans le sens du courant."""
    def filet(u, v):
        d = (u-.5) * largeur
        return (x+d*(.93+.11*sin(4*v)+.24*v*v), y-(y-bas+.027)*v**1.84,
                z+avance*v+d*.07*sin(19*u+3*v)+.024*sin(u*pi))
    o.nappe(filet, 'eau', 0x69CFD5, 6, 8, .064, largeur, 1.5, eclat=.47)
    for u in (.09, .78):
        pts = [filet(u, i/8) for i in range(9)]
        o.tube(pts, [.019+.016*sin(3*i/8) for i in range(9)], 'eau', 0xB1F2F1, 5, eclat=.56)
    ecume(o, x, bas, z+avance, min(1, .42+largeur*1.1))


def talus(o, x, z, y, r, teinte=0x8A9D39):
    g = o.hasard
    o.roche(r*1.2, r*.65, r*1.15, int(1000*r), 1, g.choice(GRIS), (x, y, z))
    o.feuillage(r*.66, r*.42, r*.61, 29, r*.9, g.choice(MOUSSE), 0, (x, y+r*.34, z))
    fougere(o, (x, y+r*.32, z), .96*r, teinte, 8)


def bardeaux(o):
    """La charpente cintrée porte des assises de châtaignier à pureau rond.

    On pose les écailles des deux pans depuis l'égout. Les rives remontent
    un peu plus que les rangs du milieu et les joints sont contrariés.
    """
    g = o.hasard
    verts = (0x75AB7F, 0x80AC8F, 0x63907D, 0x6DAB92, 0x95AA70, 0x669479)

    def pan(v, z, s, e=0):
        x = 2.69*v
        y = 4.11 - 1.78*v + .17*((z+.49)/1.53)**2 - .24*sin(pi*v)
        return (s*x, y+e, z)

    for s in (-1, 1):
        o.nappe(lambda u, v: pan(v, -.49+s*(.5-u)*3.06, s, -.06), 'planche', 0x9B744D,
                6, 10, .118, 3.06, 3.35)
        for j in range(7):
            for i in range(8+j%2):
                a = -2.025+.385*max(0, i-.5*(j%2))
                b = -2.025+.385*min(8, i+1-.5*(j%2))-.006
                biais, hauteur = g.uniform(-.01, .01), g.uniform(-.018, .018)

                def ecaille(u, v):
                    w = u if s < 0 else 1-u
                    t = (j-.25+1.25*v-.13*v*v*abs(2*u-1)**2)/7+biais
                    return pan(max(0, t), a+(b-a)*w, s, -.02+.109*v+hauteur)
                o.nappe(ecaille, 'roche', g.choice(verts), 3, 2, .088, .4, .64)
        for z in (-2.025, 1.07):
            def points(e):
                return [pan(i/8, z, s, e) for i in range(9)]
            o.tube(points(-.11), .12, 'bois', MIEL, 7)
            o.tube(points(.015), .042, 'or', BRONZE, 5)
        o.tube([pan(.998, -.49+i*.38, s, -.096) for i in range(-4, 5)], .091, 'bois_sombre', MIEL, 7)
        for z in (-1.66, -.85, -.13, .68):
            o.tube([pan(i/5, z, s, -.26) for i in range(6)], .112, 'bois', MIEL, 5)
    for j in range(8):
        z = -1.826+.385*j
        y = 4.11+.17*((z+.49)/1.53)**2
        o.prisme([(-.255, -.046), (0, .173), (.255, -.046), (.23, -.16), (0, .048), (-.23, -.16)],
                 .406, 'planche', MIEL, (0, y, z), tour=(-4*(z+.49), 0, 0))
    for z in (-1.96, 1.046):
        o.tournage([(.088, -.19), (.082, .133), (.124, .169), (.096, .234), (.062, .256),
                    (.098, .316), (.035, .38), (0, .473)], 'or', OR, 8, (0, 4.25, z), eclat=.15)


def bec(o):
    """La gueule de bronze dans la niche d'une pierre de source."""
    o.prisme([(-.97, 0), (.97, 0), (.97, 1.63), (.64, 2.33), (0, 2.73),
              (-.64, 2.33), (-.97, 1.63)], .58, 'moellon', GRIS[0], (0, 0, -.728))
    o.cylindre(.596, .082, 'uni', 0x31383B, n=15, at=(0, 1.734, -.469), tour=(90, 0, 0))
    for j in range(12):
        a = pi*j/6
        o.pave(.36, .36, .32, 'taille', GRIS[j%5], (.57*sin(a), 1.735+.57*cos(a), -.37),
               (0, 0, -j*30), biseau=.037, evase=1.34)
        o.tube([(.54*sin(a), 1.73+.54*cos(a), -.274), (.327*sin(a), 1.73+.327*cos(a), -.145)],
               [.055, .125], 'or', BRONZE, 6)
    for s in (-1, 1):
        for x, y, r, c in [(.26, 1.79, .185, BRONZE), (.16, 1.85, .068, 0x382617),
                            (.24, 2.08, .128, OR)]:
            o.roche(2*r, 1.74*r, 1.53*r, 4, 1, c, (s*x, y-.72*r, -.115 if r>.1 else .02),
                    matiere='or', doux=.92)
        o.tube([(s*.08, 1.95, -.049), (s*.202, 1.995, .008), (s*.313, 2.008, -.115)],
               [.083, .065, .02], 'or', OR, 6)
    o.tournage([(.276, -.24), (.223, -.017), (.215, .116), (.243, .147), (.242, .214),
                (.168, .221), (.156, .128)], 'or', OR, 12, (0, 1.587, 0), (90, 0, 0), eclat=.19)
    o.roche(.26, .19, .224, 18, 1, BRONZE, (0, 1.773, .12), matiere='or', doux=.77)


def source():
    o = ouvrage('ermitage-source')
    g = o.hasard
    # Une petite halle en pignon. L'eau court à découvert vers le visiteur.
    for s in (-1, 1):
        for z in (-1.54, .69):
            x = s*1.957
            with o.repere((x, 0, z)):
                o.pave(.73, .23, .78, 'roche', GRIS[1], biseau=.058)
                o.pave(.61, .67, .62, 'moellon', GRIS[0], (0, .193, 0), evase=.81)
                o.pave(.593, .151, .631, 'taille', LAIT, (0, .817, 0))
                o.pave(.345, 1.493, .345, 'bois', MIEL, (0, .949, 0), evase=.826)
                for y in (.995, 2.274):
                    o.pave(.376, .12, .372, 'fer', 0x7D7666, (0, y, 0), biseau=.014)
                if z < 0:
                    o.tube([(0, 1.876, 0), (-.38*s, 2.316, 0), (-.774*s, 2.542, 0)],
                           [.119, .083, .081], 'bois', MIEL, 5)
        o.pave(.249, .175, 2.792, 'bois_sombre', MIEL, (1.97*s, 2.326, -.49))
        for i in range(5):
            o.pave(.131, .83, .13, 'bois', MIEL, (s*1.975, .167, -1.32+.41*i), biseau=.012)
        o.pave(.248, .16, 2.37, 'bois', MIEL, (s*1.975, .94, -.403))
        o.pave(.29, .18, 2.37, 'bois_sombre', MIEL, (s*1.975, .186, -.403))
        for z in (.754, -1.555):
            o.tube([(1.97*s, 2.344, z), (1.45*s, 2.69, z), (.83*s, 3.052, z),
                    (.495*s, 3.362, z)], [.13, .092, .127, .17], 'bois', MIEL, 7)
            o.tube([(1.5*s, 2.67, z), (1.44*s, 2.887, z)], .133, 'bois', MIEL, 6)
    for z in (.754, -1.555):
        o.pave(.21, .78, .222, 'bois', MIEL, (0, 3.208, z))
        o.pave(1.99, .157, .208, 'bois_sombre', MIEL, (0, 3.04, z))
    o.tournage([(.114, 0), (.218, .1), (.094, .199), (.168, .264), (.084, .397)],
               'or', OR, 8, (0, 2.73, .762), eclat=.23)
    o.tube([(0, 2.926, .762), (0, 3.343, .762)], .055, 'or', BRONZE, 5)
    o.pave(4.396, .202, .26, 'bois', MIEL, (0, 2.416, -1.51))
    for i in range(9):
        o.pave(.43, .16, 2.368, 'planche', MIEL, ((i-4)*.432, .014, -.503), biseau=.016)
    x, y, z = FICHES[o.nom]['foyers'][0]
    o.pave(.103, .419, .145, 'fer', FER, (x, y-.02, z))
    o.lanterne((x, y, z), 1.86)
    # Margelle arrondie. Un bec ouvert dans le premier claveau pour le trop-plein.
    with o.repere((0, 0, .425), ech=(1.117, 1, 1.02)):
        o.tournage([(1.272, .025), (1.353, .18), (1.213, .276), (1.26, .627),
                    (1.224, .68), (.949, .675), (.917, .23), (0, .23)], 'moellon', GRIS[1], 24)
        for i in range(14):
            a = 2*pi*i/14
            o.pave(.559, .235 if i else .048, .46, 'taille', g.choice(GRIS),
                   (1.133*sin(a), .59, 1.133*cos(a)), (0, degrees(a), g.uniform(-2, 2)), .048)
        o.bassin(1.143, (0, .716, 0), EAU, eclat=.55)
    bec(o)
    chute(o, 0, 1.675, .17, .57, .715, .35)
    o.pave(.38, .13, .45, 'planche', MIEL, (0, .56, 1.787))
    for s in (-1, 1):
        o.pave(.082, .147, .582, 'planche', MIEL, (s*.176, .627, 1.7), biseau=.01)
    o.nappe(lambda u, v: (.27*(u-.5), .718, 1.485+.476*v), 'eau', EAU, 2, 2, eclat=.55)
    chute(o, 0, .719, 1.93, .263, .09, .27)
    o.bassin(.632, (0, .088, 2.137), EAU, .363)
    for s in (-1, 1):
        for i in range(3):
            o.pave(.722, .151, .48, 'roche', g.choice(GRIS),
                   (s*(1.57+.006*i), .016, .854+i*.472), s*(3-i)*4, .035)
    with o.repere((-1.613, .17, 1.615), -22):
        o.tournage([(.237, 0), (.328, .519), (.262, .522), (.194, .095), (0, .095)],
                   'planche', 0xF0BE78, 11)
        for y in (.056, .381):
            o.cylindre(.256+.175*y, .066, 'fer', FER, n=11, at=(0, y, 0))
        o.tube([(.311*cos(pi*i/9), .445+.388*sin(pi*i/9), 0) for i in range(10)], .029, 'fer', FER, 5)
    bardeaux(o)
    for x, z, r in ((-2.49, .68, .544), (2.36, 1.072, .561), (2.42, -1.42, .526),
                    (-2.46, -1.32, .545), (.832, 1.947, .391), (-.872, 1.94, .339)):
        talus(o, x, z, .013, r, 0xC39B31)
    # La vigne suit la rive et contourne la lanterne.
    for j in range(22):
        t = j/21
        x = 1.644 + .499*sin(t*pi) - .32*sin(5*t)
        y = t*2.786+.11
        o.feuillage(.22, .216, .18, 10, g.uniform(.253, .442), g.choice(MOUSSE), 0, (-x, y, .941))
    for j in range(15):
        x = 1.38+j*.088
        y = 4.11-1.78*x/2.69-.24*sin(pi*x/2.69)+.14
        o.feuillage(.249, .17, .44, 13, .315, g.choice(MOUSSE), 0, (-x, y, .672-.133*sin(j)))
    finir(o, mousse=.37, ao=.83, crasse=.29, decoupe=1.5)


def ex_voto(o, at, taille, cap):
    """Des bandes nouées par les voyageurs. Le tissage continue sur les deux pans."""
    with o.repere(at, cap, taille):
        for i, (teinte, long, derive, largeur) in enumerate((
                (0xFFCD52, 1.41, .84, .18), (0xFFF1C5, 1.6, -.26, .192),
                (0xD81C2A, 1.84, .474, .314))):
            def queue(u, v):
                a = i*1.91 + 8*v
                w = largeur*(u-.5)*(.53+.55*sin(pi*.81*v))
                x = w*cos(.81*cos(a)) + derive*v**1.4 + .114*sin(7*v)*v
                y = -long*v + .22*abs(sin(pi*u))*v**7+.5*w*sin(a)
                z = .265*i*v+.25*sin(a)*v+w*sin(.81*cos(a))
                return (x, y, z)
            o.nappe(queue, 'etoffe', teinte, 4, 13, .014, largeur, long, .16,
                    souple=lambda u, v: .74*v**1.3)
            if i == 2:
                o.nappe(lambda u, v: queue(u, .84+v*.024), 'or', OR, 4, 1, 0, largeur, .063,
                        .18, at=(0, 0, .011), souple=lambda u, v: .74*(.84+v*.024)**1.3)
        for i in range(2):
            o.tube([(-.112, 0, 0), (-.31, .147-i*.303, .106), (-.341, .028-i*.07, .153),
                    (0, 0, .075)], [.03, .056, .038, .05], 'etoffe', 0xBF2021, 5)
        o.tube([(-.135, -.056, 0), (0, 0, 0), (.119, -.019, .016)], [.102, .159, .114],
               'etoffe', 0xB92517, 7)
        o.cylindre(.096, .062, 'or', OR, .078, 7, (0, 0, .109), (90, 0, 0), eclat=.24)


def rameau(o, at, angle, teinte, taille):
    """Feuilles de châtaignier, chacune pliée le long de sa nervure."""
    g = o.hasard
    with o.repere(at, angle, taille):
        o.tube([(0, 0, 0), (.031, .093, .325), (.086, .018, .698)],
               [.048, .022, .004], 'ecorce', MIEL, 5)
        for i in range(5):
            with o.repere((.041, .067, .105+i*.124), (-1)**i*(64-7*i) if i<4 else 0, g.uniform(.75, 1.11)):
                a = g.uniform(.01, .26)

                def limbe(u, v):
                    return (.315*(u-.5)*(.012+sin(pi*v)**.75), a*sin(v*pi)-.184*v*v+
                            .061*(1-abs(2*u-1))*sin(v*pi), .576*v)
                o.nappe(limbe, 'enduit', teinte, 2, 6, lu=.3, lv=.58, eclat=.22)
                o.tube([limbe(.5, j/4) for j in range(5)], [.012, .01, .008, .005, .001], 'uni', OR, 3)


def arbre(o):
    """Un vieux tronc tourmenté porte la branche chargée d'ex-voto."""
    tronc = [(1.81, .05, -.469), (1.474, .711, -.766), (1.533, 1.39, -.833),
             (1.27, 1.855, -.857), (1.295, 2.395, -.722), (1.062, 2.861, -.606),
             (.611, 3.069, -.565), (.267, 3.571, -.311), (-.317, 3.584, -.257),
             (-.81, 3.887, -.092), (-1.147, 3.866, .134), (-1.639, 3.667, .436),
             (-2.01, 3.79, .476)]
    rayons = [.564, .433, .376, .328, .281, .237, .211, .186, .154, .145, .115, .092, .026]
    torsade(o, tronc, rayons, teinte=0xDEC997, n=15, ampl=.19, tours=1.1)
    for i in range(5):
        cordon = []
        for j, ((x, y, z), r) in enumerate(zip(tronc, rayons)):
            a = 2*pi*i/5 + .44*j
            b = min(1.34, .15*j)
            cordon.append((x+.8*r*sin(a)*cos(b), y+.8*r*sin(a)*sin(b), z+.8*r*cos(a)))
        o.tube(cordon, [.32*r for r in rayons], 'ecorce', 0xF3D69E if i%2 else 0xBBA086, 5)
    for i in range(7):
        a = 2*pi*i/7
        torsade(o, [(1.47, 1.38, -.79), (1.571+.24*sin(a), .827, -.741+.24*cos(a)),
                    (1.637+.46*sin(a+.29), .431, -.529+.466*cos(a)),
                    (1.67+.74*sin(a), .25, -.34+.799*cos(a)),
                    (1.61+1.018*sin(a+.202), 0, -.422+1.099*cos(a+.398))],
                [.198, .244, .187, .137, .037], teinte=0xE3CBA1, n=7)
    for pts in ([(1.37, 1.77, -.86), (1.85, 2.52, -.659), (1.879, 2.847, -.457),
                 (2.113, 3.073, -.395), (2.41, 3.02, -.358)],
                [(.67, 3.092, -.517), (.48, 3.366, -.614), (.742, 3.633, -.64),
                 (.692, 3.844, -.691), (.88, 4.013, -.611)],
                [(-.423, 3.626, -.223), (-.939, 3.659, -.314), (-1.27, 3.986, -.445),
                 (-1.321, 4.162, -.605), (-1.575, 4.233, -.696)]):
        torsade(o, pts, [.144, .108, .073, .06, .021], n=9, teinte=0xDDB689, tours=.54)
    ex_voto(o, (-1.65, 3.673, .46), .989, 2)
    ex_voto(o, (2.012, 2.995, -.402), .775, -23)
    ex_voto(o, (-.373, 3.572, -.193), .491, 3)
    for x, y, z, cap, taille in ((-1.936, 3.748, .442, -66, .832), (-1.939, 3.785, .478, -6, .82),
                                (-1.403, 4.167, -.656, -89, .994), (-1.344, 4.114, -.526, -27, .937),
                                (-.787, 3.821, -.18, 168, .812), (.847, 3.947, -.661, 67, .91),
                                (.741, 3.942, -.642, 179, .835), (.692, 3.918, -.641, 12, .879),
                                (2.33, 3.029, -.397, 8, .748), (2.389, 3.025, -.388, 142, .732)):
        rameau(o, (x, y, z), cap, o.hasard.choice((0xA2B13B, 0xEB9225, 0xD9BC3D, 0x7B9530)), taille)
    # Les teintes chaudes du premier plan se détachent du feuillage qui
    # tourne vers le nord, plus dense et plus froid à la base des bouquets.
    for x, y, z, r, ton in ((-2.184, 3.87, .48, .437, 0x9E9E29), (-1.813, 4.063, .244, .341, 0xE59D2A),
                            (-1.255, 4.094, -.327, .493, 0x788634), (-1.728, 4.064, -.685, .539, 0xB96D28),
                            (-.736, 3.898, -.778, .431, 0xB29736), (-.948, 3.772, -.066, .327, 0xA87E17),
                            (.74, 3.934, -.709, .417, 0xB78324), (.526, 3.697, -.929, .408, 0x6A8C42),
                            (1.165, 3.838, -.837, .351, 0xA1A632), (2.299, 3.093, -.467, .479, 0x789237),
                            (1.896, 3.007, -.634, .308, 0xD89B27), (2.4, 2.818, -.595, .357, 0xA36720)):
        o.feuillage(r*1.17, r*.654, r, 37, r*1.074, ton, 1, (x, y, z))
    for j in range(12):
        x, y, z = tronc[j]
        o.feuillage(.145, .103, .169, 7, .29, o.hasard.choice(MOUSSE), 0, (x, y+rayons[j]*.94, z))


def vasque(o, x, y, z, rx, rz, n, couleur):
    """Monter les blocs à sec sans fermer le trop-plein, face au chemin."""
    g = o.hasard
    with o.repere((x, y, z), ech=(rx, .728*rz, rz)):
        o.tournage([(.743, 0), (.877, .198), (1, .504), (.982, .614), (.793, .637),
                    (.636, .325), (0, .316)], 'roche', 0xB2A596, 24)
        for i in range(1, n):
            a = 2*pi*i/n
            xx, zz = .915*sin(a), .915*cos(a)
            h = g.uniform(.628, .812)
            o.pave(5.693/n, h, .346, 'roche', g.choice(GRIS), (xx, .127, zz),
                   (8, degrees(a), g.uniform(-7, 7)), g.uniform(.061, .096), evase=1.178)
            if i%3!=1:
                o.feuillage(.194, .115, .153, 19, .236, g.choice(MOUSSE), 0, (xx, .119+h, zz))
        for s in (-1, 1):
            o.pave(.277, .776, .308, 'roche', GRIS[1], (s*.243, .066, .948), s*11, .066)
        o.bassin(.914, (0, .708, 0), couleur, eclat=.47)
        o.nappe(lambda u, v: (.217*(u-.5), .709, .894+.176*v), 'eau', couleur, 2, 2, eclat=.47)
    return y+.708*.728*rz, z+1.044*rz


def fontaine():
    o = ouvrage('fontaine')
    g = o.hasard
    # Trois hauteurs d'eau, trois déversoirs décalés en quinconce.
    bas, fuite = vasque(o, -.189, .054, .364, 1.73, 1.341, 15, 0x198589)
    haut, seuil = vasque(o, -.678, 1.213, -.547, 1.197, .838, 12, 0x24A397)
    for i, (x, y, z, dx, dy, dz) in enumerate((
            (-1.547, 0, -.829, 1.255, 1.344, 1.239), (.652, 0, -1.05, 1.351, 1.654, 1.44),
            (-.68, 0, -1.06, 1.482, 1.377, 1.431), (.319, 1.336, -1.167, 1.105, 1.144, 1.143),
            (-.171, 1.594, -1.313, 1.213, 1.054, 1.123), (-.964, 1.136, -1.573, 1.119, .977, .911))):
        o.roche(dx, dy, dz, i+37, 2, LAIT, (x, y, z), 9*i, 10, doux=.169)
        o.feuillage(dx*.369, .184, .378, 31, .377, g.choice(MOUSSE), 0, (x, y+dy-.121, z))
    o.tournage([(.221, 0), (.178, .494), (.156, .579), (.108, .588), (.104, .388)],
               'roche', 0xD8CAA8, 11, (-.281, 2.28, -1.186), (90, 0, 0))
    chute(o, -.281, 2.329, -.656, .312, haut, .177)
    chute(o, -.678, haut, seuil, .469, bas, .273)
    chute(o, -.189, bas, fuite, .345, .112, .34)
    o.bassin(.759, (-.189, .106, 1.988), EAU, .396)
    for i in range(18):
        a = 2*pi*(i+.434)/18
        x, z = 2.084*sin(a)-.134, 1.889*cos(a)
        if abs(x)<.752 and z>0:
            continue
        o.roche(.936, g.uniform(.32, .722), .757, i+774, 1, g.choice(GRIS), (x, 0, z), i*20)
        o.feuillage(.316, .197, .313, 16, .426, g.choice(MOUSSE), 0, (x, .318, z))
        if i%3:
            fougere(o, (x, .273, z), .689, 0xC78D2E if i%2 else 0x929E33)
    arbre(o)
    finir(o, mousse=.42, crasse=.24, ao=.775)


def poutre(o, p, q, h, d, teinte=MIEL):
    x, y, z = p
    a, b = q
    o.pave(h, hypot(a-x, b-y), d, 'bois', teinte, (x, y, z), (0, 0, degrees(atan2(x-a, b-y))),
           biseau=min(.042, h*.18), sens='v')


def treuil(o):
    """Une roue à gorge prise entre les deux joues du chevalement."""
    with o.repere((1.785, 0, -.104), 12):
        for z in (-.652, .334):
            for s in (-1, 1):
                poutre(o, (.83*s, .117, z), (.082*s, 2.681), .216, .228)
            o.pave(1.338, .163, .288, 'bois_sombre', MIEL, (0, 1.789, z))
            o.pave(.827, .26, .273, 'bois', MIEL, (0, 2.268, z))
            for s in (-1, 1):
                o.cylindre(.066, .34, 'fer', FER, n=6, at=(s*.292, 2.401, z-.153), tour=(90, 0, 0))
        for s in (-1, 1):
            o.pave(.184, .203, 1.618, 'bois', MIEL, (s*.316, 1.091, -.077))
        with o.repere((0, 2.391, -.152), (90, 0, 0)):
            o.tournage([(.731, -.153), (.936, -.153), (.958, -.113), (.951, -.087),
                        (.872, -.061), (.869, .073), (.943, .094), (.946, .152), (.71, .153),
                        (.731, -.153)], 'planche', MIEL, 28, vif=26)
            for y in (-.157, .142):
                o.tournage([(.812, 0), (.864, 0), (.862, .019), (.809, .019)],
                           'fer', FER, 28, (0, y, 0))
            for i in range(12):
                with o.repere(tour=i*30):
                    o.pave(.103, .18, .699, 'bois', MIEL, (0, -.083, .427), biseau=.009, evase=1.044)
                    o.cylindre(.038, .365, 'fer', FER, n=6, at=(0, -.181, .835))
            o.cylindre(.17, 1.518, 'bois_sombre', MIEL, n=12, at=(0, -.731, 0))
            o.cylindre(.202, .124, 'fer', 0xA59C88, n=8, at=(0, .555, 0))
            o.cylindre(.093, .13, 'or', OR, n=8, at=(0, .666, 0))
        # La corde descend dans la gorge. À l'autre extrémité, le
        # grappin retient un seau ferré au-dessus des déblais.
        o.tube([(.874, 1.696, -.158), (.877, 2.41, -.158), (.835, 2.697, -.158),
                (.669, 2.989, -.158), (.322, 3.221, -.158), (.038, 3.278, -.158),
                (-.754, 3.153, -.177), (-1.714, 3.027, -.194), (-2.267, 3.041, -.163)],
               .036, 'etoffe', 0xB88648, 6)
        with o.repere((.874, .983, -.158)):
            o.tournage([(.183, 0), (.26, .473), (.208, .473), (.141, .059), (0, .059)],
                       'planche', MIEL, 10)
            for y in (.076, .339):
                o.cylindre(.211+.16*y, .063, 'fer', FER, n=10, at=(0, y, 0))
            o.tube([(.236*cos(i*pi/9), .387+.333*sin(i*pi/9), 0) for i in range(10)],
                   .024, 'fer', 0xB8AA86, 5)
    o.tournage([(.116, 0), (.132, .127), (.091, .147), (.084, .249), (.106, .274), (0, .342)],
               'fer', FER, 8, (-.484, 2.854, .212))
    for i in range(3):
        o.tube([(-.484+.11*sin(pi*j/6), 3.004+.038*i, .212+.11*cos(pi*j/6)) for j in range(13)],
               .023, 'etoffe', 0xB88648, 5)


def wagon(o):
    """Une berline à flancs évasés. Les ferrures suivent le biais des planches."""
    with o.repere((.023, .195, 1.969), 22):
        for z in (-.429, .429):
            o.cylindre(.067, 1.117, 'fer', FER, n=7, at=(.557, .244, z), tour=(0, 0, 90))
            for s in (-1, 1):
                with o.repere((s*.419, .239, z), (0, 0, -s*90)):
                    o.tournage([(0, -.068), (.24, -.068), (.244, .068), (.197, .068),
                                (.172, .02), (.088, .02), (.078, .13), (0, .13)], 'fer', 0x898388, 11)
                    o.cylindre(.057, .043, 'or', BRONZE, n=6, at=(0, .121, 0))
        o.pave(.926, .142, 1.269, 'bois_sombre', MIEL, (0, .364, 0))
        for i in range(4):
            y = .483+.161*i
            for s in (-1, 1):
                o.pave(1.02+i*.086, .169, .123, 'planche', 0xF7C58F,
                       (0, y, s*(.57+.05*i)), (s*17, 0, 0), biseau=.018)
                o.pave(.094, .169, 1.038+.104*i, 'planche', MIEL,
                       (s*(.443+.041*i), y, 0), (0, 0, -s*14), biseau=.013)
        for s in (-1, 1):
            o.pave(1.429, .093, .153, 'fer', 0x978675, (0, 1.111, .781*s), biseau=.012)
            o.pave(.137, .093, 1.474, 'fer', 0x978675, (.638*s, 1.111, 0), biseau=.012)
            for t in (-1, 1):
                o.pave(.146, .738, .061, 'fer', FER, (s*.401, .438, t*.641), (t*17, 0, -s*11), biseau=.01)
                o.pave(.049, .698, .132, 'fer', FER, (s*.522, .447, t*.361), (t*14, 0, -s*13), biseau=.01)
                for i in range(3):
                    o.cylindre(.042, .09, 'or', BRONZE, n=6, at=(s*(.421+.042*i), .515+.224*i,
                               t*(.627+.072*i)), tour=(t*90, 0, 0))
        for i in range(16):
            a = 2.398*i
            r = .114+.353*(i/16)**.66
            h = o.hasard.uniform(.257, .514)
            o.roche(.411, h, .513, i, 1, (0x696D79, 0x928A8A, 0xB17D62)[i%3],
                    (r*sin(a), 1.217-.656*r, 1.237*r*cos(a)), i*15, 9, doux=.21)


def front(o):
    """Des cadres de chêne de plus en plus sombres guident l'œil dans la galerie."""
    with o.repere((-.484, .057, 0)):
        o.prisme([(-1.163, 0), (1.163, 0), (1.064, 2.062), (0, 2.654), (-1.077, 2.091)],
                 1.913, 'uni', 0x1E1920, (0, 0, -.993))
        for j, (z, teinte) in enumerate(((.832, MIEL), (.311, 0xC39871), (.029, 0x836350))):
            for s in (-1, 1):
                poutre(o, (1.101*s, 0, z), (.931*s, 2.123), .288, .314, teinte)
                poutre(o, (1.304*s, 1.845, z), (-.086*s, 2.647), .319, .382, teinte)
                poutre(o, (1.007*s, 1.281, z), (.329*s, 2.36), .177, .207, teinte)
                if not j:
                    for y in (.306, 1.378, 1.924):
                        x = s*(1.101-.079*y)
                        o.pave(.357, .174, .353, 'fer', FER, (x, y, z), biseau=.016)
                        o.cylindre(.063, .096, 'or', BRONZE, n=6, at=(x, y+.087, z+.143), tour=(90, 0, 0))
                    for x, y in ((s*1.011, 2.042), (s*.218, 2.531)):
                        o.pave(.168, .377, .435, 'fer', FER, (x-.082*s, y-.154, z),
                               (0, 0, -s*30), biseau=.017)
        o.pave(2.665, .29, .423, 'bois', MIEL, (0, 1.894, .647), biseau=.047)
        for s in (-1, 1):
            for j in range(6):
                o.pave(.337, .086, 1.676, 'planche', o.hasard.choice((0xD6BB91, MIEL, 0xCDA57A)),
                       (s*(.163+.243*j), 2.765-.138*j, .283), (0, 0, -s*30), biseau=.017)
        o.pave(.244, .166, 1.882, 'bois_sombre', MIEL, (0, 2.796, .322), biseau=.032)
        o.cylindre(.228, .112, 'fer', FER, n=8, at=(0, 2.493, 1.009), tour=(90, 0, 0))
        o.cylindre(.122, .135, 'or', OR, n=8, at=(0, 2.493, 1.017), tour=(90, 0, 0), eclat=.136)
    x, y, z = FICHES[o.nom]['foyers'][0]
    o.tube([(x-.252, y+.038, z-.312), (x, y+.071, z), (x, y-.06, z)], .061, 'fer', FER, 6)
    o.lanterne((x, y, z), 1.926)


def mine():
    o = ouvrage('mine')
    g = o.hasard
    # Filon de fer sous des lames fracturées qui basculent vers la droite.
    for i, (x, z, l, h, p) in enumerate(((-2.351, -.177, .971, 1.846, 1.382),
                                        (-1.999, -.928, 1.035, 2.764, 1.523),
                                        (-1.426, -1.338, 1.164, 3.213, 1.627),
                                        (-.573, -1.394, 1.386, 3.377, 1.841),
                                        (.366, -1.31, 1.238, 2.975, 1.744),
                                        (.891, -1.651, .887, 2.303, 1.321),
                                        (1.884, -1.664, 1.388, 1.716, 1.866))):
        with o.repere((x, -.052, z), (0, 5*i, -6)):
            o.pave(l, h*.87, p, 'roche', 0x9E9898, biseau=.183, evase=.87)
            for j in range(3):
                o.roche(l*1.16, h*.212, p*1.14, i*3+j, 1, g.choice(GRIS),
                        (0, h*(.45+.166*j), 0), (2*i, 0, -9), 8, doux=.11, enfonce=.09)
            o.feuillage(l*.34, .159, p*.271, 13, .413, g.choice(MOUSSE), 0, (0, h*.926, 0))
    for i, (x, z, h, l) in enumerate(((-2.375, .71, 1.334, 1.114), (-1.875, .862, .794, .769),
                                     (1.085, .036, 1.537, .904), (1.849, -.343, 1.229, 1.406),
                                     (2.429, .314, .869, .974), (1.896, .787, .716, 1.163),
                                     (2.405, -1.481, 1.063, 1.074))):
        o.roche(l, h, l*1.321, 52+i, 2, g.choice(GRIS), (x, 0, z), i*21, 11, doux=.232)
    front(o)
    treuil(o)
    # Les rails quittent le parement dans un virage, puis redeviennent
    # droits sous la berline. Les traverses pivotent avec la voie.
    bord = [(.036, .025, 1.064)]
    for j in range(17):
        a = j*2*pi/17
        r = 1.697+.165*sin(8*a)
        bord.append((1.063*r*sin(a), .023, 1.148+r*cos(a)))
    o.ajouter(bord, [(0, 1, 0)]*18, [(x, z) for x, _, z in bord],
              [(0, j+1, (j+1)%17+1) for j in range(17)], 'enduit', 0xAE9477)
    for i in range(9):
        z = -.063+.362*i
        x = -.489+.075*z+.12*max(0, z-.268)**2
        with o.repere((x, .012, z), 4+10*z):
            o.pave(1.352, .102, .201, 'bois_sombre', MIEL, biseau=.016)
            for s in (-1, 1):
                o.pave(.107, .095, .413, 'fer', 0xACA99D, (s*.425, .101, 0), biseau=.018)
    wagon(o)
    # Le pic de taille et les déblais, au premier plan.
    with o.repere((1.48, .034, 1.579), (-14, -9, -14)):
        o.tube([(0, 0, 0), (0, 1.694, 0), (0, 1.893, 0)], [.092, .059, .089], 'bois', MIEL, 8)
        o.tube([(-.744, 1.457, 0), (-.391, 1.702, 0), (0, 1.759, 0), (.326, 1.71, 0),
                (.729, 1.586, 0)], [.006, .087, .137, .092, .043], 'fer', 0xDDD7C5, 7)
        o.cylindre(.125, .178, 'fer', FER, n=7, at=(0, 1.512, 0))
    for x, z, r in [(-2.188, 1.307, .659), (-1.787, -2.031, .611), (2.428, -1.884, .501),
                    (.345, -2.193, .657), (2.423, 1.061, .479), (-1.652, 2.221, .446)]:
        talus(o, x, z, 0, r)
    for i in range(24):
        r = g.uniform(.184, .461)
        x = g.uniform(-1.76, -1.006) if i%2 else g.uniform(1.28, 1.943)
        z = g.uniform(1.268, 2.439)
        o.roche(r, r*.787, r*.93, 400+i, 1, g.choice((0x9797A2, 0xB68061, 0x6F6A67)), (x, 0, z))
    finir(o, mousse=.284, ao=.83, crasse=.356, decoupe=1.67)


if __name__ == '__main__':
    ateliers = {'ermitage-source': source, 'fontaine': fontaine, 'mine': mine}
    for nom in sys.argv[1:] or ateliers:
        ateliers[nom]()
