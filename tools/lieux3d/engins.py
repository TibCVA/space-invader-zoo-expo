"""Les engins de siège : la catapulte de l'assaillant. Elle regarde +z ; le bras, à part, tourne autour de x.

    python tools/lieux3d/engins.py
"""
import math

from lieux_petits import BOIS, CUIR, FER, PIERRE, Ouvrage, roue

SOMBRE, CORDE, ROUGE, OR_PALE = 0x7E5834, 0xD9C08A, 0xA52330, 0xE2B456


def poutre(o, a, b, e=0.2, teinte=BOIS, matiere='bois'):
    """Une poutre carrée d'un point à l'autre, dans un plan parallèle à (y, z) ou à x."""
    dx, dy, dz = (b[i] - a[i] for i in range(3))
    l = math.sqrt(dx * dx + dy * dy + dz * dz)
    with o.repere(a, (math.degrees(math.atan2(math.hypot(dx, dz), dy)), math.degrees(math.atan2(dx, dz)), 0)):
        o.pave(e, l, e, matiere, teinte, biseau=0.035)


def bras():
    """Le bras, debout, son pivot à l'origine : la cuiller et sa pierre en haut, le contrepoids de corde en bas."""
    o = Ouvrage('catapulte-bras', 902)
    o.tube([(0, -0.42, 0), (0, 0.2, 0), (0, 1.3, 0.02), (0, 2.35, 0)], [0.17, 0.17, 0.12, 0.1], 'bois', BOIS, 8)
    for y in (0.35, 0.95, 1.55):
        o.cylindre(0.19 - y * 0.035, 0.09, 'fer', FER, n=10, at=(0, y, 0))
    # la cuiller : une coupe de cuir cerclée de fer
    with o.repere((0, 2.42, 0.02), (90, 0, 0)):
        o.tournage([(0, -0.2), (0.24, -0.16), (0.38, 0.02), (0.41, 0.12), (0.34, 0.12), (0.2, -0.05), (0, -0.09)], 'etoffe', CUIR, 14, vif=60)
        o.tournage([(0.37, 0.07), (0.44, 0.07), (0.44, 0.15), (0.37, 0.15)], 'fer', FER, 14)
    # l'écheveau de cordes qui le lance
    for x in (-0.3, 0.3):
        with o.repere((x, 0, 0), (0, 0, 90)):
            o.cylindre(0.2, 0.34, 'etoffe', CORDE, n=10, at=(0, -0.17, 0))
    o.finir(mousse=0, crasse=0.1, budget=1500)


def catapulte():
    o = Ouvrage('catapulte', 901)
    # le châssis : deux longerons, trois traverses, un plancher
    for s in (-1, 1):
        o.pave(0.26, 0.3, 3.5, 'bois', BOIS, (s * 0.72, 0.5, 0), biseau=0.05)
        for z in (-1.76, 1.76):
            o.pave(0.3, 0.34, 0.08, 'fer', FER, (s * 0.72, 0.48, z), biseau=0.02)
        roue(o, 0.52, (s * 1.02, 0.52, 1.12), 90, 0x9A6A3C, 8)
        roue(o, 0.52, (s * 1.02, 0.52, -1.12), 90, 0x9A6A3C, 8)
        # le portique et ses jambes de force
        poutre(o, (s * 0.72, 0.78, 0.35), (s * 0.72, 2.3, 0.35), 0.24)
        poutre(o, (s * 0.72, 0.78, 1.5), (s * 0.72, 2.02, 0.42), 0.17, SOMBRE)
        poutre(o, (s * 0.72, 0.78, -0.75), (s * 0.72, 1.75, 0.28), 0.17, SOMBRE)
        o.pave(0.3, 0.12, 0.3, 'fer', FER, (s * 0.72, 1.05, 0.35), biseau=0.02)
        # le moyeu où passe l'écheveau
        with o.repere((s * 0.86, 0.98, 0.0), (0, 0, 90)):
            o.cylindre(0.24, 0.12, 'fer', OR_PALE, n=12, at=(0, -0.06, 0))
    for z in (-1.55, -0.1, 1.55):
        o.pave(1.5, 0.22, 0.24, 'bois', SOMBRE, (0, 0.54, z), biseau=0.04)
    for i in range(4):
        o.pave(0.27, 0.07, 1.5, 'planche', BOIS, (-0.43 + i * 0.285, 0.76, 0.78), biseau=0.015)
    # la traverse où le bras vient buter, matelassée de cuir et de corde
    o.pave(1.85, 0.26, 0.28, 'bois', BOIS, (0, 2.2, 0.35), biseau=0.05)
    with o.repere((0, 2.33, 0.16), (0, 0, 90)):
        o.cylindre(0.19, 0.8, 'etoffe', ROUGE, n=10, at=(0, -0.4, 0))
        for y in (-0.36, 0, 0.3):
            o.cylindre(0.205, 0.06, 'etoffe', CORDE, n=10, at=(0, y, 0))
    # le treuil, à l'arrière, et ses poignées
    with o.repere((0, 0.98, -1.35), (0, 0, 90)):
        o.cylindre(0.13, 2.0, 'bois', SOMBRE, n=9, at=(0, -1.0, 0))
        o.cylindre(0.17, 0.5, 'etoffe', CORDE, n=9, at=(0, -0.25, 0))
    for s in (-1, 1):
        o.pave(0.16, 0.42, 0.24, 'bois', BOIS, (s * 0.72, 0.78, -1.35), biseau=0.03)
        for a in (35, 125):
            with o.repere((s * 1.0, 0.98, -1.35), (a, 0, 0)):
                o.tube([(0, -0.42, 0), (0, 0, 0), (0, 0.42, 0)], 0.045, 'bois', BOIS, 6)
    # la réserve de pierres, à portée des servants
    for i, (x, y, z, r) in enumerate(((1.75, 0.16, -0.35, 0.27), (1.7, 0.15, 0.25, 0.24), (2.15, 0.14, -0.05, 0.25), (1.85, 0.48, -0.06, 0.22))):
        o.roche(r * 2.1, r * 2, r * 2.1, 40 + i, 1, PIERRE, (x, y - 0.12, z), i * 50, 12, doux=0.2)
    # le fanion de l'assaillant reste au jeu : ici, une simple hampe
    o.mobile('catapulte-bras', (0, 0.98, 0), 'x', 0)
    o.finir(mousse=0, crasse=0.4, budget=5000)


if __name__ == '__main__':
    bras()
    catapulte()
