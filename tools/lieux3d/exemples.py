"""Deux lieux de référence : une maison (l'auberge) et un lieu de nature (la source).

    python tools/lieux3d/exemples.py [nom …]
"""
import math
import sys

from atelier import Ouvrage


def auberge():
    o = Ouvrage('auberge', 3)
    o.dalles(3.6, 2.9, (0.1, 0, 0.6))
    # rez-de-chaussée de moellons, étage à colombages en encorbellement : la peinture est trapue, on l'est aussi
    o.pave(4.2, 2.5, 3.2, 'moellon', 0xE8DFD0, biseau=0.06)
    with o.repere((0, 2.5, 0)):
        o.pave(4.6, 1.9, 3.6, 'enduit', 0xF0DDB8)
        for l, z, t, n in ((4.6, 1.8, 0, 4), (3.6, 2.3, 90, 3), (3.6, 2.3, -90, 3)):
            with o.repere((0, 0, 0), t):
                o.colombage(l, 1.9, (0, 0, z), travees=n)
        for x in (-1.45, 1.45):
            o.fenetre(0.62, 0.95, (x, 0.5, 1.8), cadre='bois_sombre', arche=False, volets=0x7E3B2C)
        for s in (-1, 1):
            o.pignon(3.6, 2.0, (s * 2.15, 1.9, 0), 90 * s, teinte=0xF0DDB8)
            o.fenetre(0.6, 0.8, (s * 2.31, 2.2, 0), 90 * s, cadre='bois_sombre')
        o.toit(4.6, 3.6, 2.0, (0, 1.9, 0), matiere='bardeau', teinte=0x8E8F92)
        o.lucarne(1.25, 1.0, (0.1, 2.0, 1.65), matiere='bardeau', teinte=0x8E8F92)
        o.cheminee(1.9, (-1.35, 2.9, -0.5), 0.62)
    # l'appentis
    o.pave(1.5, 1.7, 2.3, 'moellon', 0xDCD3C4, (2.75, 0, -0.3))
    o.nappe(lambda u, v: (2.0 + v * 1.75, 2.45 - v * 0.75, 1.1 - u * 2.8), 'bardeau', 0x8E8F92, 4, 3, 0.14, 2.8, 1.9)
    o.porte(1.15, 2.0, (-0.75, 0, 1.6), marches=1)
    o.fenetre(0.85, 1.05, (0.95, 0.85, 1.6))
    o.auvent(4.0, 1.5, (0, 2.5, 1.65), poteaux=1.95)
    o.enseigne((-2.1, 2.9, 1.3), -60)
    o.lanterne((-1.75, 1.9, 1.85), 1.3)
    o.lanterne((0.1, 1.95, 3.0), 1.2)
    # la terrasse : un banc, une table, des tonneaux
    with o.repere((1.05, 0, 2.55), 4):
        o.pave(1.5, 0.1, 0.7, 'planche', 0xD2A468, (0, 0.72, 0))
        for x in (-0.55, 0.55):
            o.pave(0.12, 0.72, 0.55, 'bois_sombre', at=(x, 0, 0), biseau=0)
        o.pave(1.5, 0.08, 0.28, 'planche', 0xC29457, (0, 0.42, 0.65))
        for x, r in ((-0.4, 0xC9A25E), (0.35, 0xB98A50)):
            o.tournage([(0, 0), (0.09, 0), (0.1, 0.2), (0.08, 0.2), (0.07, 0.05), (0, 0.05)], 'planche', r, 8, (x, 0.82, 0.05))
    o.tonneau((-2.45, 0, 1.7), 1.0)
    o.tonneau((-2.95, 0, 1.15), 0.85)
    o.caisse((3.35, 0, 1.5), 0.75, 20)
    o.sac((2.6, 0, 1.55), 0.6)
    for x, z, r in ((-2.55, -0.9, 0.55), (3.75, 0.7, 0.5), (-2.4, 0.2, 0.4)):
        o.buisson((x, 0, z), r)
    o.finir(budget=9000)


def source():
    o = Ouvrage('source', 5)
    # le cirque de rochers, plus haut au fond, d'où tombe l'eau
    for a, r, h, l in ((-70, 1.75, 1.0, 1.3), (-105, 1.7, 1.7, 1.5), (-140, 1.7, 2.4, 1.5), (180, 1.75, 2.9, 1.7), (140, 1.7, 2.5, 1.5), (105, 1.7, 1.8, 1.4), (72, 1.75, 1.0, 1.2)):
        x, z = math.sin(math.radians(a)) * r, math.cos(math.radians(a)) * r
        o.roche(l, h, l * 0.9, int(a) + 200, 2, 0xB9B4A6, (x, 0, z), a)
    o.roche(1.1, 2.3, 0.9, 77, 2, 0xC4BEB0, (0, 0, -1.15))
    # la margelle : de grosses pierres taillées, une marche devant
    for i in range(13):
        a = -110 + 220 * i / 12
        o.pave(0.62, 0.5 + 0.08 * (i % 3), 0.42, 'taille', 0xC9C0AC if i % 2 else 0xB5AD9A, (math.sin(math.radians(a)) * 1.5, 0, math.cos(math.radians(a)) * 1.5), a + (i % 3) * 3, biseau=0.09)
    o.pave(1.5, 0.2, 0.55, 'taille', 0xBDB49F, (0, 0, 2.0), 3, biseau=0.06)
    # le bassin et la chute
    o.bassin(1.42, (0, 0.4, 0), 0x2FB7B0)
    o.nappe(lambda u, v: ((u - 0.5) * (0.5 + 0.35 * v), 2.2 - 1.8 * v ** 1.7, -0.72 + 0.42 * v ** 0.6), 'eau', 0x7FE3E6, 4, 8, 0, 0.7, 2.2, eclat=0.3)
    for i, (x, z) in enumerate(((-0.28, -0.2), (0.3, -0.16), (0.02, 0.02), (-0.1, -0.3), (0.16, -0.32))):
        o.roche(0.34, 0.2, 0.3, i, 1, 0xFFFFFF, (x, 0.36, z), matiere='uni', facettes=30, doux=1, eclat=0.25)
    # une écuelle de bois, des fougères, du lierre
    o.tournage([(0, 0), (0.12, 0), (0.2, 0.13), (0.17, 0.13), (0.1, 0.03), (0, 0.03)], 'planche', 0xB9813F, 10, (0.95, 0.52, 1.18))
    for x, z, r in ((-1.75, 0.95, 0.42), (1.9, 0.7, 0.4), (-2.05, -0.9, 0.55), (1.95, -1.1, 0.55)):
        o.buisson((x, 0, z), r, 0x55803A)
    o.feuillage(0.55, 0.4, 0.5, 26, 0.55, 0x5B8A3E, 0, (-0.75, 2.35, -1.35))
    o.feuillage(0.5, 0.5, 0.4, 22, 0.5, 0x4F7D38, 0, (0.95, 1.9, -1.2))
    o.finir(mousse=0.6, budget=6000)


if __name__ == '__main__':
    for f in (auberge, source):
        if len(sys.argv) < 2 or f.__name__ in sys.argv[1:]:
            f()
