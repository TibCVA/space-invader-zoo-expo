"""Les petits riens des douze pays : moutons, gerbes, ruches, bornes… Semés par dizaines, ils restent minuscules.

    python tools/lieux3d/signes.py [nom …]

Un signe tient dans un mètre cinquante, sous cinq cents triangles : `carte/signes.ts` les fond tous dans un seul dessin par tuile.
"""
import math
import sys

import numpy as np

from atelier import hexa
from lieux_petits import Ouvrage, bougie, champignons, feuilles_mortes, fougere, roue
from lieux_villes import pol

sin, cos, rad, pi = math.sin, math.cos, math.radians, math.pi


def finir(o, **k):
    return o.finir(**{**dict(budget=520, decoupe=3, mousse=0.1, crasse=0.2, portee=0.8, rayons=24), **k})


def bete(o, robe, tete, l, h, r, cornes=None, laine=0.0, at=(0, 0, 0), tour=0):
    """Une bête paisible : le corps en bosses, quatre pattes, le mufle dans l'herbe."""
    with o.repere(at, tour):
        o.tube([(-l / 2, h * 0.98, 0), (-l * 0.38, h, 0), (-l * 0.1, h * (1 - 0.04 * (laine == 0)), 0), (l * 0.2, h * 1.04, 0), (l * 0.42, h * 1.08, 0), (l / 2, h * 1.05, 0)], [r * 0.45, r * (0.95 + laine), r * (0.96 - laine), r * (0.98 + laine), r * 0.85, r * 0.4], 'uni', robe, 7)
        for x in (-l * 0.36, l * 0.34):
            for z in (-r * 0.5, r * 0.5):
                o.pave(r * 0.24, h * 0.75, r * 0.24, 'uni', tete, (x, 0, z), biseau=0)
        y = h * 0.42
        o.tube([(l * 0.4, h * 1.12, 0), (l * 0.6, h * 1.08, 0), (l * 0.72, h * 0.78, 0), (l * 0.8, y, 0)], [r * 0.5, r * 0.44, r * 0.32, r * 0.2], 'uni', tete, 6)
        if cornes:
            o.tube([(l * 0.66, h * 1.32, -r * 0.85), (l * 0.63, h * 1.1, -r * 0.5), (l * 0.62, h * 1.08, r * 0.5), (l * 0.66, h * 1.32, r * 0.85)], [0.012, r * 0.12, r * 0.12, 0.012], 'uni', cornes, 4)
            o.tube([(-l * 0.5, h * 1.05, 0), (-l * 0.6, h * 0.8, 0.02), (-l * 0.6, h * 0.35, 0.03)], [r * 0.1, r * 0.07, r * 0.13], 'uni', tete, 4)
        else:
            o.pave(r * 0.14, r * 0.14, r * 1.05, 'uni', tete, (l * 0.62, h * 1.0, 0), biseau=0)


def moutons():
    o = Ouvrage('signe-moutons', 401)
    bete(o, 0xE8DCC4, 0x3C342E, 0.56, 0.34, 0.2, laine=0.12, at=(-0.35, 0, 0.1), tour=20)
    bete(o, 0xD8CBB0, 0x3C342E, 0.5, 0.32, 0.18, laine=0.12, at=(0.42, 0, -0.25), tour=165)
    finir(o, crasse=0)


def muret():
    """Un bout de muret de pierres sèches, que personne ne se rappelle avoir monté."""
    o = Ouvrage('signe-muret', 402)
    g = o.hasard
    for y, n in ((0, 5), (0.26, 4), (0.5, 3)):
        for i in range(n):
            o.pave(0.46 * g.uniform(0.85, 1.1), 0.27, 0.42, 'roche', hexa(0xE4DCCB) * g.uniform(0.85, 1.12), ((i - (n - 1) / 2) * 0.46 + g.uniform(-0.05, 0.05), y, g.uniform(-0.04, 0.04)), g.uniform(-9, 9), biseau=0.0)
    o.roche(0.4, 0.3, 0.34, 3, 1, 0xDCD2C0, (1.35, 0, 0.2))
    finir(o)


def meule():
    o = Ouvrage('signe-meule', 403)
    for x, z, a, t in ((-0.25, 0.0, 14, 24), (0.32, 0.16, -10, -18)):
        o.tournage([(0.1, -0.12), (0.52, -0.12), (0.52, 0.12), (0.1, 0.12), (0.1, -0.12)], 'taille', 0xD8D2BC, 12, (x, 0.44, z), (78, t, a))
    fougere(o, (0.75, 0, 0.35), 0.45, 0x7FB83A, 7)
    fougere(o, (-0.75, 0, 0.3), 0.4, 0x7FB83A, 6)
    finir(o, mousse=0.9)


def barque():
    o = Ouvrage('signe-barque', 404)
    f = lambda u, v: ((u - 0.5) * 1.7, 0.03 + 0.3 * abs(2 * v - 1) ** 1.6 + 0.2 * abs(2 * u - 1) ** 2.6, (v - 0.5) * 0.72 * (1 - abs(2 * u - 1) ** 2.4) ** 0.6)
    with o.repere((0, 0.05, 0), (12, 20, 4)):
        o.nappe(f, 'planche', 0x9A7A5A, 8, 4, 0.05, 1.7, 0.8)
        o.pave(0.16, 0.05, 0.6, 'planche', 0xC0A07A, (-0.2, 0.28, 0), biseau=0)
        o.tube([(-0.6, 0.35, 0.1), (0.75, 0.42, 0.42)], 0.025, 'bois', 0xD0B088, 4)
    finir(o)


def tourbe():
    """Les briques de tourbe qui sèchent, en pyramide."""
    o = Ouvrage('signe-tourbe', 405)
    g = o.hasard
    for y, n in ((0, 4), (0.2, 3), (0.4, 2), (0.6, 1)):
        for i in range(n):
            o.pave(0.3, 0.19, 0.52, 'uni', hexa(0x6A4630) * g.uniform(0.8, 1.35), ((i - (n - 1) / 2) * 0.33, y, 0), g.uniform(-8, 8), biseau=0.03)
    o.tube([(0.95, 0, 0.1), (0.8, 1.0, 0.0)], 0.03, 'bois', 0xE0B878, 5)
    o.pave(0.22, 0.3, 0.04, 'fer', 0x8A929C, (0.96, -0.02, 0.1), (0, 0, 8), biseau=0)
    finir(o, mousse=0)


def lanterne():
    o = Ouvrage('signe-lanterne', 406)
    o.tube([(0, 0, 0), (0.02, 1.3, 0), (0.12, 1.55, 0), (0.36, 1.58, 0)], 0.055, 'bois_sombre', 0xE8D8C0, 5)
    o.lanterne((0.34, 1.56, 0), 1.2)
    feuilles_mortes(o, [(*(lambda q: (q[0], 0.04, q[1]))(pol(70 * i, 0.2 + 0.05 * i)), 8, i * 47) for i in range(6)], 0.32, (0xF2B838, 0xE08A2C, 0xD0662A))
    finir(o, mousse=0)


def cepes():
    o = Ouvrage('signe-cepes', 407)
    champignons(o, ((0, 0, 0, 0.42), (0.36, 0, 0.16, 0.3), (-0.3, 0, 0.2, 0.26)), 0xD8402E)
    finir(o, mousse=0)


def cloture():
    """Une claie de noisetier tressé, un rosier qui passe la tête."""
    o = Ouvrage('signe-cloture', 408)
    for i in range(5):
        o.tube([((i - 2) * 0.42, 0, 0), ((i - 2) * 0.42 + 0.02, 0.72 + 0.05 * (i % 2), 0)], 0.04, 'bois_sombre', 0xE8D8C0, 4)
    for j in range(4):
        o.nappe(lambda u, v: ((u - 0.5) * 1.75, 0.16 + 0.14 * j + 0.1 * v, 0.055 * sin(u * 4 * pi + j * pi)), 'planche', (0xC2935E, 0xAA7E4E)[j % 2], 8, 1, 0, 1.8, 0.2)
    o.feuillage(0.3, 0.26, 0.24, 12, 0.34, 0x5E8A44, 1, (0.55, 0.62, 0.02))
    o.feuillage(0.32, 0.28, 0.27, 9, 0.2, 0xF090B0, 1, (0.55, 0.66, 0.04), ecart=0.03)
    finir(o, mousse=0)


def souche():
    o = Ouvrage('signe-souche', 410)
    o.tournage([(0.52, 0), (0.36, 0.12), (0.31, 0.42)], 'ecorce', 0xD8C4A8, 9, vif=60)
    o.tournage([(0.31, 0.42), (0, 0.44)], 'bois', 0xF6DDB0, 9)
    o.tube([(-0.05, 0.46, 0.02), (0.36, 1.0, 0.06)], 0.035, 'bois', 0xE0B878, 5)
    o.pave(0.3, 0.19, 0.05, 'fer', 0xA8B0B8, (-0.05, 0.42, 0.02), (0, 0, -38), biseau=0)
    o.grume(0.5, 0.13, (0.5, 0.12, 0.35), 40, 0xE8D4B8, 6)
    finir(o, mousse=0.5)


def lueurs():
    """Des champignons qui n'ont pas besoin de la lune."""
    o = Ouvrage('signe-lueurs', 411)
    for x, z, k in ((0, 0, 0.44), (0.34, 0.14, 0.32), (-0.28, 0.2, 0.3), (0.1, 0.36, 0.22)):
        o.cylindre(k * 0.22, k * 0.8, 'uni', 0xD8E8F0, k * 0.16, 5, (x, 0, z))
        o.tournage([(k * 0.62, 0), (k * 0.5, k * 0.36), (0, k * 0.58)], 'uni', 0x58C8E8, 8, (x, k * 0.68, z), vif=80, eclat=0.75)
    finir(o, mousse=0)


def corbeau():
    """Un pieu, un corbeau. Le même corbeau partout, disent les gens."""
    o = Ouvrage('signe-corbeau', 412)
    o.tube([(0, 0, 0), (0.04, 0.6, 0.02), (0.0, 1.1, 0)], [0.1, 0.085, 0.07], 'ecorce', 0xC8D0D4, 6)
    noir = 0x23262E
    o.tube([(-0.32, 1.16, 0), (-0.1, 1.24, 0), (0.1, 1.33, 0), (0.18, 1.45, 0), (0.24, 1.5, 0)], [0.03, 0.11, 0.12, 0.085, 0.05], 'uni', noir, 6)
    o.tournage([(0.04, 0), (0, 0.16)], 'uni', 0x4A4A44, 4, (0.26, 1.5, 0), (0, 0, -100))
    finir(o, mousse=0.5)


def gerbes():
    """Trois gerbes appuyées l'une sur l'autre, comme après le bal."""
    o = Ouvrage('signe-gerbes', 413)
    for i in range(3):
        x, z = pol(120 * i, 0.27)
        o.tournage([(0.25, 0), (0.12, 0.46), (0.14, 0.56), (0.31, 1.0), (0.12, 1.1), (0, 1.02)], 'chaume', 0xFFDE88, 7, (x, 0, z), (14 * cos(rad(120 * i)) * -1, 0, 14 * sin(rad(120 * i))), vif=80)
        o.tournage([(0.15, 0.44), (0.16, 0.5), (0.15, 0.56)], 'uni', 0xC8402E, 6, (x, 0, z), (14 * cos(rad(120 * i)) * -1, 0, 14 * sin(rad(120 * i))))
    finir(o, mousse=0)


def meulon():
    o = Ouvrage('signe-meulon', 414)
    o.tournage([(0.62, 0), (0.72, 0.28), (0.58, 0.74), (0.26, 1.12), (0, 1.22)], 'chaume', 0xF6CE70, 11, vif=80)
    o.tube([(0, 1.1, 0), (0.02, 1.5, 0)], 0.035, 'bois', 0xE0B878, 4)
    o.tube([(0.5, 0.3, 0.5), (0.85, 1.15, 0.72)], 0.03, 'bois', 0xE0B878, 4)
    finir(o, mousse=0)


def epouvantail():
    """Il a perdu un bras, un corbeau l'a rapporté."""
    o = Ouvrage('signe-epouvantail', 415)
    o.tube([(0, 0, 0), (0, 1.3, 0)], 0.045, 'bois', 0xD8B080, 4)
    o.tube([(-0.55, 0.98, 0), (0.55, 1.04, 0)], 0.04, 'bois', 0xD8B080, 4)
    o.tournage([(0.3, 0.42), (0.2, 0.8), (0.24, 1.08), (0, 1.14)], 'etoffe', 0x8A5A3A, 7, vif=70)
    for s in (-1, 1):
        o.tournage([(0.1, 0), (0.07, 0.34)], 'etoffe', 0x8A5A3A, 5, (s * 0.52, 1.02, 0), (0, 0, 90 * s))
    o.roche(0.3, 0.32, 0.28, 2, 1, 0xF2DCA0, (0, 1.14, 0), 0, 30, 'uni', 0, 1)
    o.tournage([(0.32, 1.38), (0.17, 1.4), (0.13, 1.62), (0, 1.66)], 'chaume', 0xE8C070, 8, vif=60)
    finir(o, mousse=0)


def ruches():
    """Deux ruches de paille sur leur banc ; l'ermite leur parle."""
    o = Ouvrage('signe-ruches', 416)
    o.pave(1.35, 0.08, 0.45, 'planche', 0xB88A58, (0, 0.26, 0), biseau=0)
    for x in (-0.5, 0.5):
        o.pave(0.1, 0.27, 0.38, 'bois_sombre', at=(x, 0, 0), biseau=0)
    for x, k in ((-0.33, 1.0), (0.33, 0.9)):
        o.tournage([(0.24 * k, 0), (0.28 * k, 0.16 * k), (0.23 * k, 0.36 * k), (0.1 * k, 0.5 * k), (0, 0.53 * k)], 'chaume', 0xFFD880, 9, (x, 0.34, 0), vif=80)
        o.pave(0.12, 0.09, 0.05, 'uni', 0x3A2616, (x, 0.36, 0.26 * k), biseau=0)
    finir(o, mousse=0)


def calvaire():
    o = Ouvrage('signe-calvaire', 417)
    o.pave(0.62, 0.26, 0.55, 'roche', 0xCFC8D2, biseau=0.04)
    with o.repere((0, 0.24, 0), (0, 0, 4)):
        o.pave(0.19, 1.05, 0.16, 'roche', 0xD6CFDA, biseau=0.03)
        o.pave(0.66, 0.18, 0.15, 'roche', 0xD6CFDA, (0, 0.64, 0), biseau=0.03)
    bougie(o, (0.28, 0.24, 0.2), 0.16, 0.05)
    o.feuillage(0.22, 0.14, 0.2, 7, 0.3, 0xB868A8, 3, (-0.42, 0.1, 0.18))
    finir(o, mousse=0.5)


def dalles():
    """De grandes dalles bleues dressées l'une contre l'autre, en attendant un toit."""
    o = Ouvrage('signe-dalles', 418)
    for i, (x, l, h, a) in enumerate(((-0.3, 0.8, 0.86, -16), (-0.12, 0.72, 0.98, -13), (0.06, 0.86, 0.74, -10), (0.24, 0.6, 0.66, -17))):
        o.pave(0.09, h, l, 'roche', hexa(0xC9D4E0) * (0.9 + 0.12 * (i % 3)), (x, -0.03, 0.05 * (i % 2)), (0, 24, -a), biseau=0)
    o.pave(0.5, 0.08, 0.4, 'roche', hexa(0xD8E0EA), (0.62, 0, 0.42), 30, biseau=0)
    finir(o, mousse=0.1)


def gravats():
    o = Ouvrage('signe-gravats', 419)
    g = o.hasard
    for i in range(6):
        x, z = pol(137.5 * i, 0.16 + 0.1 * i)
        k = 0.5 - 0.045 * i
        o.pave(k, k * 0.7, k * 0.85, 'roche', hexa(0xD2DBE6) * g.uniform(0.85, 1.2), (x, -0.04, z), (g.uniform(-18, 18), i * 50, g.uniform(-18, 18)), biseau=0.03)
    finir(o, mousse=0)


def aiguille():
    """La pierre qui pousse toute seule, au pays des carriers. On la taille, elle repousse."""
    o = Ouvrage('signe-aiguille', 424)
    for i, (x, z, l, h, a) in enumerate(((0, 0, 0.62, 1.95, 9), (0.42, 0.12, 0.46, 1.25, -20), (-0.4, 0.14, 0.44, 1.0, 34), (0.12, 0.44, 0.5, 0.5, 60))):
        o.pave(l, h, l * 0.72, 'roche', hexa(0xC4D0DE) * (0.92 + 0.1 * (i % 3)), (x, -0.12, z), (3 - 4 * (i % 2), a, 7 - 5 * i), biseau=0.05, evase=0.42)
    finir(o, mousse=0.35)


def vache():
    """Une Ferrandaise, rouge et blanche, cornes en lyre, qui a vu passer d'autres héros."""
    o = Ouvrage('signe-vache', 420)
    bete(o, 0xB05A34, 0xF4EADA, 1.1, 0.62, 0.28, cornes=0xE8D8B0)
    # sa grande tache blanche, de l'échine au ventre, et la croupe
    o.tube([(-0.16, 0.63, 0), (0.0, 0.625, 0), (0.17, 0.64, 0)], [0.24, 0.3, 0.25], 'uni', 0xF4EADA, 7)
    o.tube([(-0.56, 0.61, 0), (-0.5, 0.62, 0), (-0.42, 0.63, 0)], [0.13, 0.27, 0.24], 'uni', 0xF4EADA, 7)
    finir(o, crasse=0, mousse=0)


def pierrelevee():
    o = Ouvrage('signe-pierre-levee', 421)
    o.roche(0.5, 1.15, 0.36, 12, 1, 0xD2D6CE, (0, 0, 0), 8, 12, enfonce=0.3, doux=0.5)
    o.feuillage(0.3, 0.24, 0.26, 9, 0.32, 0x5E8A44, 3, (0.36, 0.2, 0.16))
    o.feuillage(0.32, 0.27, 0.28, 10, 0.22, 0xF6CE34, 1, (0.36, 0.26, 0.17), ecart=0.04)
    finir(o, mousse=0.6)


def lieue():
    """Une borne des lieues. Le chiffre est faux, mais il est gravé."""
    o = Ouvrage('signe-lieue', 422)
    o.tournage([(0.3, 0), (0.24, 0.12), (0.21, 0.14), (0.2, 0.82), (0.13, 0.96), (0, 1.0)], 'taille', 0xF0DCB4, 9)
    o.tournage([(0.215, 0.56), (0.215, 0.68)], 'uni', 0xB4442E, 9)
    o.roche(0.3, 0.2, 0.26, 3, 1, 0xD8C8A4, (0.34, 0, 0.12))
    finir(o, mousse=0)


def charrette():
    """Une charrette à bout de souffle, une roue par terre."""
    o = Ouvrage('signe-charrette', 423)
    with o.repere((0, 0.3, 0), (0, 0, -11)):
        o.pave(1.15, 0.07, 0.6, 'planche', 0xC2935E, biseau=0)
        for z in (-0.3, 0.3):
            o.pave(1.15, 0.2, 0.05, 'planche', 0xAA7E4E, (0, 0.06, z), biseau=0)
        o.tube([(-0.55, 0.03, 0), (-1.15, 0.12, 0)], 0.035, 'bois', 0xD8B080, 4)
    roue(o, 0.33, (0.05, 0.3, 0.38), 0, 0xA87444, 5)
    o.sac((-0.15, 0.32, 0), 0.34)
    o.sac((0.2, 0.25, 0.05), 0.3, 0xBFA270)
    finir(o, mousse=0)


SIGNES = {f.__name__: f for f in (moutons, muret, meule, barque, tourbe, lanterne, cepes, cloture, souche, lueurs, corbeau, gerbes, meulon, epouvantail, ruches, calvaire, dalles, gravats, aiguille, vache, pierrelevee, lieue, charrette)}

if __name__ == '__main__':
    for nom in sys.argv[1:] or SIGNES:
        SIGNES[nom]()
