"""Le péage. Guette au-dessus de la chambre des pesées et escalier en vis dans une tour satellite."""
from math import sin, cos, radians

from sculpture import ouvrage, finir
from lieux_villes import fanion

CALCAIRE, SABLE, CRAIE = 0xD8C6AD, 0xB6AC9C, 0xEEE0C4
CHENE, BOIS, TOIT, LAITON = 0xBA8958, 0xDDB689, 0xACA8A0, 0xE6A545


def rayon(a, r, y):
    return (r*sin(radians(a)), y, r*cos(radians(a)))


def fleche(o, y, r, h, pans, rangs):
    # Un égout très évasé et un coyau brisé, puis les lits de lauzes
    # dont les bords se relèvent en s'approchant des arêtiers.
    def section(v):
        return r*(.031+.969*(1-v)**1.59), y+h*v
    o.tournage([(0, y-.123), (r*.939, y-.123), (r, y-.021), (r, y+.024)], 'planche', CHENE, pans)
    profil = []
    for i in range(rangs):
        v = i/rangs
        a, b = section(v)
        profil.extend([(a-.053, b), (a+.023, b+.018)])
    profil.append(section(1))
    o.tournage(profil, 'ardoise', TOIT, pans, vif=15, repete=4 if r > 1 else 2)
    for i in range(pans):
        a = i*360/pans
        o.tube([rayon(a, section(k/8)[0]+.005, section(k/8)[1]+.018) for k in range(9)],
               .031 if r > 1 else .019, 'bois_sombre', BOIS, 5)
    o.tournage([(.11, -.105), (.098, .09), (.144, .17), (.095, .25), (.042, .29), (0, .602)],
               'or', LAITON, 8, (0, y+h, 0), eclat=.122)


def vis(o):
    # La tour de l'escalier conserve une silhouette propre au revers.
    with o.repere((1.308, 0, -.831)):
        o.tournage([(.97, -.17), (.924, .37), (.724, 1.35), (.664, 3.64), (.637, 5.8),
                    (.811, 6.08), (.815, 6.27), (0, 6.27)], 'moellon', CALCAIRE, 14)
        for y, r in ((.26, .954), (1.32, .743), (3.6, .728), (5.83, .723), (6.18, .855)):
            o.tournage([(r-.102, -.06), (r, 0), (r, .076), (r-.103, .1)], 'taille', CRAIE, 14, (0, y, 0))
        for i, a in enumerate((8, 70, 145, 201, 240, 4, 72, 143, 192)):
            with o.repere(rayon(a, max(.63, .75-.019*i), 1.51+.439*i), a):
                o.pave(.162, .403, .091, 'uni', 0x3A2623, biseau=.009)
                o.pave(.297, .083, .164, 'taille', CALCAIRE, (0, .402, .033), biseau=.012)
        for i in range(12):
            a = i*30
            o.pave(.164, .302, .161, 'taille', CALCAIRE, rayon(a, .742, 5.878), (-21, a, 0), .016)
        fleche(o, 6.328, 1.003, 1.672, 10, 6)


def hourd(o):
    # Dix travées chantournées en encorbellement, ajourées sous le toit.
    o.tournage([(1.06, 3.483), (1.684, 3.71), (1.71, 3.902), (0, 3.902)], 'planche', BOIS, 10, vif=18)
    o.tournage([(1.049, 3.88), (1.049, 5.419)], 'enduit', 0xF1D1A1, 20)
    for i in range(10):
        a = i*36
        with o.repere(rayon(a, 1.551, 3.732), a):
            o.pave(.184, 1.646, .179, 'bois', BOIS, biseau=.018)
            o.pave(.259, .237, .236, 'bois_sombre', BOIS, (0, 1.316, 0), biseau=.023, evase=1.29)
            o.pave(.21, .95, .203, 'bois', CHENE, (0, -.708, -.53), (35, 0, 0), .027)
            o.pave(.217, .156, .285, 'bois_sombre', BOIS, (0, -.063, .006), biseau=.019)
        a += 18
        with o.repere(rayon(a, 1.488, 3.861), a):
            o.pave(.957, .496, .097, 'planche', 0xD29358, biseau=.015)
            for b in (-1, 1):
                o.pave(.095, .619, .1, 'bois_sombre', BOIS, (b*.394, .044, .066), (0, 0, b*47), 0)
                o.prisme([(b*.457, .974), (b*.456, 1.42), (b*.048, 1.422),
                          (b*.263, 1.323), (b*.367, 1.193)], .115, 'bois', CHENE, (0, 0, 0))
            o.pave(1.04, .128, .191, 'bois', 0xEDC391, (0, .453, .042), biseau=.016)
            o.pave(1.04, .132, .186, 'bois_sombre', BOIS, (0, 1.329, .018), biseau=.012)
            if i % 2 == 0:
                o.fenetre(.385, .726, (0, .452, -.454), cadre='bois_sombre', teinte=BOIS)
            else:
                o.pave(.13, 1.532, .148, 'bois_sombre', BOIS, (0, .009, -.466), biseau=0)
    for a in (18, 162, 270):
        o.banniere(.644, 1.728, rayon(a, 1.659, 4.392), a, teinte=0xB3242D, vent=.204)


def guette(o):
    # La toiture est interrompue par le jour de la cloche.
    fleche(o, 5.409, 1.985, 1.711, 10, 7)
    with o.repere((0, 6.54, 0)):
        o.tournage([(.48, -.18), (.671, -.057), (.648, .096), (0, .096)], 'bois_sombre', BOIS, 8)
        o.tournage([(.465, .061), (.465, .851)], 'planche', CHENE, 8)
        for i in range(8):
            a = 45*i
            o.pave(.104, .873, .102, 'bois_sombre', BOIS, rayon(a, .559, 0), a, .01)
            a += 22.5
            o.pave(.226, .484, .097, 'uni', 0xFFB63E, rayon(a, .426, .177), a, eclat=.39)
        fleche(o, .827, .843, 1.147, 8, 5)
        fanion(o, (0, 1.935, 0), .891, 1.932)
    for a in (18, 126, 234):
        with o.repere(rayon(a, 1.581, 5.527), a):
            o.prisme([(-.378, -.034), (.378, -.034), (.378, .446), (0, .811), (-.378, .446)],
                     1.192, 'planche', 0xD9A16A, (0, 0, -.541))
            for s in (1, -1):
                o.pave(.739, .093, 1.138, 'ardoise', TOIT, (.238*s, .558, -.324), (0, 0, -41*s), .012)
                o.pave(.764, .102, .092, 'bois', BOIS, (.247*s, .577, .235), (0, 0, -41*s), .015)
            o.fenetre(.295, .382, (0, .076, .065), cadre='bois_sombre', teinte=BOIS)


def peage():
    o = ouvrage('tour-3')
    g = o.hasard
    vis(o)
    with o.repere((-.48, 0, .105)):
        o.tournage([(1.708, -.213), (1.636, .276), (1.296, 1.14), (1.128, 2.05),
                    (1.102, 2.969), (1.22, 3.62)], 'moellon', CALCAIRE, 24)
        for r, y in ((1.674, .229), (1.212, 1.924), (1.207, 2.978), (1.331, 3.522)):
            o.tournage([(r-.08, -.09), (r+.018, .014), (r-.009, .117), (r-.147, .136)],
                       'taille', CRAIE, 20, (0, y, 0))
        for a in (-14, 49, 94, 154, 204, 254, 299):
            with o.repere(tour=a):
                o.prisme([(1.63, -.14), (2.111, -.14), (1.49, 1.955), (1.229, 2.246),
                          (.907, 2.02), (.88, -.14)], .466, 'appareil', SABLE, tour=-90)
                for j in range(4):
                    o.pave(.525, .471, .241, 'taille', [CALCAIRE, SABLE, CRAIE][j % 3],
                           (0, .04+j*.459, 1.931-.136*j), (-16, 0, 0), .046)
                o.pave(.52, .195, .64, 'taille', CRAIE, (0, 1.959, 1.279), (28, 0, 0), .024)
        for a in (19, 73, 148, 221, 271, 331):
            o.fenetre(.304, .717, rayon(a, 1.071, 2.133), a, teinte=CALCAIRE)
        hourd(o)
        guette(o)
        for i in range(16):
            a = i*22.5
            o.roche(.671, .54, .634, 153+i, 0, SABLE, rayon(a, 1.794, .031), a)
            if i not in (0, 1, 2, 3, 5, 6):
                o.feuillage(.338, .36, .33, 23, .445, g.choice([0x7F952B, 0x556F32, 0x92932A]),
                            1, rayon(a, 1.911, .299))
        for j in range(24):
            y = .112*j
            a = -12+4*sin(j)
            o.feuillage(.125, .147, .157, 9, .193, g.choice([0x93A432, 0x687421, 0x628433]),
                        0, rayon(a, max(1.129, 2.038-.301*y), y))
    o.pave(1.176, 1.296, .649, 'moellon', CALCAIRE, (0, 0, 1.214))
    o.porte(.7, 1.05, (0, .24, 1.54), teinte_cadre=CRAIE, marches=2)
    for s in (-1, 1):
        o.pave(.958, .118, .978, 'taille', SABLE, (.322*s, 1.46, 1.28), (0, 0, -31*s), .046)
    finir(o, mousse=.28, ao=.848, crasse=.265)


if __name__ == '__main__':
    peage()
