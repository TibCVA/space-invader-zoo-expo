"""La faille des routiers. Les dalles ont glissé à droite de l'étai."""
from math import sin, cos, pi

from sculpture import ouvrage, finir
from lieux_demeures import boule, disque
from lieux_petits import fougere

OR, ROUILLE, LIN, NOIR = 0xFFBA41, 0xC1321F, 0xE8CBA1, 0x221A21
GRES = [0xC5AE96, 0x978D8A, 0xACA498, 0xB6AA99, 0x958B80, 0x877F78]


def ecaille(o, x, z, rx, rz, h, devers, teinte, pied=-.17):
    """Plaques érodées, à lit oblique. Une même fracture traverse toutes les assises."""
    g = o.hasard
    n = 10
    points, faces = [], []
    rg = [g.uniform(.77, 1.13) for _ in range(n)]
    for i, (y, rayon) in enumerate([(0, .9), (.19, 1), (.6, .85), (.85, .78), (.953, .615), (1, .36)]):
        for j in range(n):
            a = 2*pi*(j+.09*(i % 2))/n
            r = rayon*rg[j]*g.uniform(.9, 1.08)
            dx, dz = sin(a)*r, cos(a)*r
            points.append((x+dx*rx+devers*y, pied+(h-pied)*(y+.112*dx-.06*dz+g.uniform(-.032, .032)), z+rz*dz-.24*y))
            if i:
                u, v = (i-1)*n+j, (i-1)*n+(j+1) % n
                faces.extend([(u, v, v+n), (v+n, u+n, u)])
    points.append((x+devers, h, z-.24))
    faces.extend((5*n+j, 5*n+(j+1) % n, 6*n) for j in range(n))
    o.brut(points, faces, 'roche', teinte, doux=.26)


def butin(o):
    # La garniture de fer suit la courbe du couvercle rabattu.
    with o.repere((.04, .078, 1.72), -9):
        o.pave(1.49, .65, .882, 'planche', 0xCD8853)
        for y in (.038, .55):
            o.pave(1.57, .101, .955, 'bois_sombre', LIN, (0, y, 0), biseau=.018)
        for x in (-.683, -.44, .44, .683):
            o.pave(.078, .661, .974, 'or', 0xD1923D, (x, 0, 0), biseau=.014)
            for y in (.093, .544):
                boule(o, .026, .026, .023, 'or', OR, (x, y, .493), detail=0)
        with o.repere((0, .625, -.411), (-19, 0, 0)):
            o.pave(1.517, .91, .194, 'planche', 0xAC734D, biseau=.059)
            o.pave(1.3, .7, .07, 'bois_sombre', 0x7C533D, (0, .1, .086))
            for x in (-.683, -.44, .44, .683):
                o.pave(.072, .92, .249, 'or', 0xE7AB52, (x, 0, 0), biseau=.016)
            o.pave(1.54, .078, .23, 'or', OR, (0, .83, 0), biseau=.012)
        o.prisme([(-.16, .57), (-.14, .356), (0, .25), (.14, .356), (.16, .57)], .072, 'or', OR, (0, 0, .5))
        boule(o, .03, .064, .017, 'uni', NOIR, (0, .436, .541), detail=0)
        boule(o, .66, .29, .38, 'uni', 0xF49720, (0, .64, 0), eclat=.52)
        for i in range(43):
            r, a = (i/43)**.5, i*2.4
            x, z = r*.63*sin(a), r*.408*cos(a)
            o.cylindre(.089, .041, 'or', [OR, 0xFFE59A, 0xFEB52C][i % 3], n=7,
                       at=(x, .902-.185*r*r, z), tour=(21*cos(a), 0, -23*sin(a)), eclat=.52)
        for x, z, c in [(-.27, 0, 0xDF3237), (.3, .17, 0x00B8A8), (.08, .31, 0xFF6725)]:
            boule(o, .11, .132, .108, 'uni', c, (x, .911, z), doux=.1, detail=0, eclat=.45)
    for i in range(19):
        a, r = 2.4*i, .23+.035*i
        o.cylindre(.09, .034, 'or', OR, n=6, at=(.29+r*sin(a), .12+.022*(i % 4), 2.57+.53*r*cos(a)), eclat=.28)


def depouille(o, pos, angle, e):
    with o.repere(pos, angle, e):
        boule(o, .201, .188, .22, 'uni', 0xF9DEAF, (0, .213, 0))
        o.pave(.25, .16, .22, 'uni', 0xDDC8A9, (0, .02, .088), biseau=.043)
        for s in (1, -1):
            boule(o, .073, .063, .047, 'uni', NOIR, (.081*s, .192, .18))
        boule(o, .037, .052, .023, 'uni', NOIR, (0, .108, .207), detail=0)
        for i in range(-2, 3):
            o.pave(.025, .063, .051, 'uni', LIN, (.041*i, 0, .198), biseau=0)


def repaire():
    o = ouvrage('banque')
    g = o.hasard
    disque(o, 2, (0, .044, 1.37), 'enduit', 0xA89472, 1.42)
    for i in range(26):
        x, z = g.uniform(-1.7, 1.7), g.uniform(.54, 2.93)
        o.roche(.37+g.random()*.51, .155, .48, i, 0, g.choice(GRES), (x, .033, z), i*71)
    # Deux surplombs au-dessus d'une cavité profonde, fermée au revers.
    ecaille(o, -.38, -1.084, 1.845, 1.56, 3.418, -.57, GRES[1])
    ecaille(o, -1.38, -.626, 1.08, 1.53, 4.076, -.66, GRES[2])
    ecaille(o, 1.07, -.69, 1.425, 1.36, 2.572, -.63, GRES[5])
    ecaille(o, -.346, .462, 1.48, .962, 3.22, -.717, GRES[3], 2.57)
    ecaille(o, -1.257, .49, .91, 1.114, 3.66, -.39, GRES[0], 2.53)
    ecaille(o, .665, .398, 1.205, .865, 2.92, -.24, GRES[2], 2.46)
    o.prisme([(-1.5, 0), (1.5, 0), (1.22, 2.28), (.25, 2.93), (-1.24, 2.32)], .28,
             'uni', 0x271C20, (0, 0, .298))
    for s in (-1, 1):
        for j, (x, z, rx, rz, h, dx) in enumerate([
                (2.07, -.35, .96, 1.41, 2.12-.62*s, -.328), (2, .9, .88, .89, 2.63-.57*s, -.29),
                (2.38, 1.47, .62, .731, 1.96-.54*s, -.277), (1.97, 2.04, .78, .7, 1.025, .105),
                (1.696, 2.438, .599, .53, .437, .12), (2.32, -.887, .84, .941, 1.827-.54*s, -.32)]):
            ecaille(o, s*x, z, rx, rz, h, s*dx, GRES[(j+s) % len(GRES)])
        for j in range(12):
            a = j*.324-.28
            if a < .501:
                continue
            o.roche(.625, .43, .62, 83+j, 1, g.choice(GRES), (2.71*s*sin(a), .02, 2.75*cos(a)), j*17)
        # Jambes de force sombres, équarries puis ligaturées.
        with o.repere((s*1.36, .03, 1.285), (0, 0, 5*s)):
            o.pave(.302, 2.9, .447, 'bois', 0xDAB48A, biseau=.045)
            for y in (.36, 2.24):
                for j in range(4):
                    o.pave(.345, .049, .486, 'etoffe', 0xAF8854, (0, y+j*.053, 0), (0, 0, j-2), .022)
            o.pave(.21, 1.28, .239, 'bois', LIN, (0, 1.625, .27), (0, 0, 40*s), .024)
        o.tube([(s*1.62, 0, 2.11), (s*1.37, .86, 1.81), (s*1.18, 2.05, 1.48)],
               [.14, .141, .09], 'ecorce', LIN, 7)
    o.pave(3.29, .36, .53, 'bois', 0xEDCE9E, (0, 2.52, 1.34), (0, 0, -7), .074)
    # Étoffes déchirées qui s'enroulent par-dessus le linteau.
    for x, w, h, teinte in [(-.556, .269, .656, LIN), (.967, .751, 1.279, ROUILLE)]:
        def pli(u, v):
            a = (u-.5)*w
            t = max(0, v-.26)/.74
            bout = .85+.16*cos(19*u)+.067*sin(29*u)
            return (x+a*(1-.16*t)+.16*t*t, 2.95-.118*(x+a)-h*t*bout+.035*sin(5*pi*u),
                    1.153+min(1, v/.26)*.56+.041*sin(22*u-1.4*t)+.09*t*t)
        o.nappe(pli, 'etoffe', teinte, 16, 8, ep=.023, lu=w, lv=h, souple=lambda u, v: .12*v*v)
    o.tube([(-1.05, 2.914, 1.25), (-1.05, 2.97, 1.89), (-1.05, 2.59, 1.89)], .044, 'fer', NOIR, 6)
    o.lanterne((-1.05, 2.59, 1.89), 1.61)
    # Le massacre au-dessus du seuil se détache sur le creux de la faille.
    os = 0xF4E3B6
    with o.repere((.035, 3.041, 1.47), (10, 7, -8)):
        boule(o, .404, .354, .236, 'uni', os, detail=1, doux=.45)
        o.tube([(0, .067, .047), (0, -.22, .116), (0, -.659, .19)],
               [.321, .253, .101], 'uni', os, 8)
        for s in (-1, 1):
            boule(o, .109, .129, .087, 'uni', NOIR, (.226*s, -.085, .182), detail=1)
            boule(o, .023, .097, .024, 'uni', NOIR, (.051*s, -.544, .311), detail=0)
            o.tube([(.248*s, .136, .004), (.657*s, .065, .02), (.986*s, .189, .041),
                    (1.182*s, .562, .167), (1.291*s, .951, .366)],
                   [.183, .156, .133, .083, .009], 'taille', os, 9, eclat=.067)
    butin(o)
    with o.repere((-1.5, .772, 2.197), (-15, 21, 8), (.79, 1, 1)):
        with o.repere(tour=(90, 0, 0)):
            o.tournage([(0, 0), (.715, 0), (.715, .104), (0, .166)], 'planche', 0xEB6655, 16)
            o.tournage([(.661, .112), (.686, .143), (.739, .141), (.741, .013)], 'fer', 0xC6B289, 16)
            o.tournage([(.25, .135), (.15, .237), (0, .3)], 'or', 0xD19C63, 10)
            for j in range(10):
                boule(o, .032, .037, .032, 'or', OR, (.59*sin(j*pi/5), .141, .59*cos(j*pi/5)), detail=0)
    with o.repere((-1.43, .043, 2.14), (0, 0, 19)):
        o.cylindre(.044, 2.13, 'bois', LIN, n=6)
        o.tournage([(.082, 2), (.085, 2.23), (.14, 2.32), (0, 2.78)], 'fer', 0xCBBAAB, 5)
    depouille(o, (-.89, .143, 2.72), (-10, 38, -14), 1.08)
    depouille(o, (1.03, .149, 2.67), (-16, -33, 7), .85)
    for i in range(23):
        a = i*2*pi/23
        x, z = 2.52*sin(a), 2.23*cos(a)
        if z < .8 or abs(x) > 1.6:
            fougere(o, (x, .25, z), g.uniform(.38, .68), g.choice([0x808A39, 0xABB347, 0x72803A]), n=6)
    for i in range(13):
        x, y = 1.31+.128*i, 2.576-.179*i
        o.feuillage(.207, .235, .254, 12, .25, g.choice([0x7F942F, 0xA99F42, 0x485F32]), 0,
                    (x+.15*sin(i), y, .782+.061*i))
    finir(o, mousse=.56, crasse=.299, ao=.87, decoupe=1.35)


if __name__ == '__main__':
    repaire()
