"""Ce qui barre une case sur le champ de bataille, assorti à chaque pays : muret, ruches, tonneaux, barque, genêts…

    python tools/lieux3d/obstacles.py [nom …]

Une case fait 2,40 m d'une arête à l'autre : l'obstacle la remplit sans en sortir (rayon 1,15), pour qu'on la sache prise
d'un coup d'œil. Ce qui arrête aussi les flèches monte à hauteur d'homme ; une broussaille reste sous 1,40 m.
Quel pays prend quoi : `CHAMPS`, dans `apps/client/src/combat/champs.ts`.
"""
import math
import sys

import numpy as np

from atelier import hexa
from lieux_petits import Ouvrage, buche, cailloux, champignons, croix_pierre, feuilles, feuilles_mortes, fougere, roue, sapin, torsade
from lieux_villes import pol

sin, cos, rad, pi = math.sin, math.cos, math.radians, math.pi


def finir(o, **k):
    return o.finir(**{**dict(budget=1700, decoupe=2, mousse=0.25, crasse=0.35, portee=1.4, rayons=32), **k})


def obstacle(nom, graine):
    return Ouvrage(f'obstacle-{nom}', graine)


def brins(o, n, r, haut, teintes, large=0.05, at=(0, 0, 0), ouvre=0.5):
    """Une touffe de brins qui s'ouvre : joncs, épis, herbes raides."""
    g = o.hasard
    for i in range(n):
        x, z = pol(137.5 * i, r * math.sqrt((i + 0.5) / n))
        h = haut * g.uniform(0.7, 1.1)
        dx, dz = x * ouvre + g.uniform(-0.12, 0.12), z * ouvre + g.uniform(-0.12, 0.12)
        a = g.uniform(0, pi)
        f = lambda u, v: (at[0] + x + dx * v * v + (u - 0.5) * large * (1.15 - v) * cos(a), at[1] + h * v, at[2] + z + dz * v * v + (u - 0.5) * large * (1.15 - v) * sin(a))
        o.nappe(f, 'uni', hexa(teintes[i % len(teintes)]) * g.uniform(0.85, 1.2), 1, 3, 0, souple=lambda u, v: v * 0.3)


# ── pierres ──────────────────────────────────────────────────────────────────

def rocher(nom, graine, teinte, mousse, haut=1.0, plante=None):
    o = obstacle(nom, graine)
    o.roche(1.5, 1.75 * haut, 1.3, graine, 2, teinte, (-0.22, 0, -0.12), 14, 13)
    o.roche(1.0, 1.0 * haut, 0.95, graine + 1, 2, hexa(teinte) * 1.1, (0.58, 0, 0.28), 40, 12)
    o.roche(0.62, 0.42, 0.6, graine + 2, 1, hexa(teinte) * 0.9, (-0.45, 0, 0.78), 70, 11)
    if plante:
        plante(o)
    finir(o, mousse=mousse)


def rocher_clair():
    rocher('rocher-clair', 501, 0xE8DFCC, 0.12)


def rocher_moussu():
    rocher('rocher-moussu', 512, 0xA8AEA0, 1.3, 0.86, lambda o: (fougere(o, (0.72, 0, 0.72), 0.75, 0x7FB83A, 8), fougere(o, (-0.95, 0, 0.3), 0.6, 0x7FB83A, 7)))


def rocher_noir():
    """Le granit des Bois Noirs, et le sapin qui a décidé d'y pousser."""
    rocher('rocher-noir', 523, 0x98A4B2, 0.5, 1.05, lambda o: sapin(o, (0.55, 0.75, 0.2), 1.5, 0x4E7A62))


def bloc():
    """Un bloc bleu à moitié débité : les coins sont encore dedans, les carriers sont allés manger."""
    o = obstacle('bloc', 504)
    o.pave(1.75, 0.95, 1.2, 'taille', 0xC4D2E2, (0, -0.04, 0), 8, biseau=0.05)
    o.pave(0.92, 0.72, 0.95, 'taille', 0xD6E2EE, (-0.32, 0.9, -0.04), (0, -14, 3), biseau=0.05)
    for i in range(3):
        o.pave(0.1, 0.24, 0.1, 'fer', 0xA8B0B8, (0.3 + 0.19 * i, 0.84, 0.16 - 0.03 * i), biseau=0)
    o.pave(0.5, 0.3, 0.42, 'taille', 0xAAB8C8, (0.72, 0, 0.78), 34, biseau=0.04)
    o.tube([(0.98, 0, -0.1), (0.62, 1.5, 0.1)], 0.05, 'bois', 0xE0B878, 5)
    finir(o, mousse=0.05)


def aiguille():
    o = obstacle('aiguille', 505)
    for i, (x, z, l, h, a) in enumerate(((-0.1, -0.1, 0.95, 2.5, 9), (0.6, 0.18, 0.7, 1.6, -20), (-0.68, 0.2, 0.66, 1.3, 34), (0.14, 0.7, 0.75, 0.65, 60))):
        o.pave(l, h, l * 0.8, 'taille', hexa(0xC4D0DE) * (0.92 + 0.1 * (i % 3)), (x, -0.12, z), (3 - 4 * (i % 2), a, 6 - 5 * i), biseau=0.07, evase=0.42)
    finir(o, mousse=0.35)


def menhir():
    """On ne sait plus qui l'a levé. Elle, si."""
    o = obstacle('menhir', 506)
    o.roche(1.15, 2.5, 0.85, 12, 2, 0xD2D6CE, (0, 0, -0.05), 8, 12, enfonce=0.18, doux=0.4)
    cailloux(o, 0.85, 0.72, 6, 0.36, 0xC4C8C0, graine=6, detail=1)
    o.feuillage(0.42, 0.34, 0.36, 14, 0.42, 0x5E8A44, 3, (0.72, 0.3, 0.42))
    o.feuillage(0.44, 0.38, 0.38, 14, 0.26, 0xF6CE34, 1, (0.72, 0.38, 0.44), ecart=0.04)
    finir(o, mousse=0.7)


def muret(nom='muret', teinte=0xDCD2C0, mousse=0.15, graine=507):
    o = obstacle(nom, graine)
    g = o.hasard
    for y, n, p in ((0, 5, 0.86), (0.31, 5, 0.78), (0.62, 4, 0.7), (0.92, 2, 0.62)):
        l = 2.1 / 5
        for i in range(n):
            for z in (-p / 4, p / 4):
                o.pave(l * g.uniform(0.86, 1.08), 0.33 * g.uniform(0.9, 1.08), p * 0.52, 'taille', hexa(teinte) * g.uniform(0.72, 1.15), (-1.05 + l * (i + 0.5 + 0.5 * (y in (0.31, 0.92))) - 0.1 * (y > 0.3) + g.uniform(-0.04, 0.04), y, z + g.uniform(-0.04, 0.04)), g.uniform(-7, 7), biseau=0.03)
    o.roche(0.5, 0.34, 0.44, 3, 1, teinte, (0.85, 0, 0.62), 20)
    o.roche(0.36, 0.26, 0.34, 4, 1, teinte, (0.45, 0, 0.78), 70)
    if mousse > 0.8:
        fougere(o, (-0.7, 0, 0.62), 0.6, 0x7FB83A, 8)
    finir(o, mousse=mousse, budget=1900)


def muret_moussu():
    muret('muret-moussu', 0xA8AEA0, 1.3, 517)


def muret_rose():
    muret('muret-rose', 0xE4B4A0, 0.1, 527)


def croix():
    o = obstacle('croix', 508)
    o.pave(1.7, 0.3, 1.5, 'taille', 0xD6CFDA, biseau=0.05)
    o.pave(1.15, 0.3, 1.0, 'taille', 0xD6CFDA, (0, 0.3, 0), 4, biseau=0.05)
    croix_pierre(o, 2.0, (0, 0.58, 0), (0, 6, 3), 0.27, 0xE2DAE4)
    o.feuillage(0.34, 0.22, 0.3, 10, 0.36, 0xB868A8, 3, (-0.78, 0.18, 0.62))
    finir(o, mousse=0.5)


def puits():
    """Il est profond, on ne dit pas ce qu'il y a dedans."""
    o = obstacle('puits', 509)
    o.tournage([(0.98, 0), (0.95, 0.75), (1.0, 0.78), (1.0, 0.92), (0.72, 0.92), (0.7, 0.4)], 'moellon', 0xF0C4B0, 16, repete=3)
    o.tournage([(0.72, 0.5), (0, 0.5)], 'uni', 0x16323C, 12)
    for s in (-1, 1):
        o.pave(0.14, 1.5, 0.14, 'bois_sombre', 0xE0C8A8, (s * 0.84, 0.8, 0), biseau=0)
    o.tube([(-0.9, 1.75, 0), (0.9, 1.75, 0)], 0.09, 'bois', 0xD8B080, 7)
    o.toit(1.5, 1.0, 0.5, (0, 2.12, 0), matiere='ardoise', debord=0.1, rive=0.14, ep=0.08, nu=2, nv=1)
    o.tournage([(0.17, 0), (0.2, 0.3), (0.16, 0.3), (0.13, 0.03)], 'planche', 0xC89A60, 9, (0.1, 1.05, 0))
    o.tube([(0.1, 1.34, 0), (0.1, 1.72, 0)], 0.02, 'uni', 0xD8C49A, 4)
    finir(o, mousse=0.1, budget=1900)


def abreuvoir():
    """L'auge des estives. Les moutons y font la queue, les loups aussi."""
    o = obstacle('abreuvoir', 510)
    with o.repere((0, 0, 0), 10):
        for z in (-0.44, 0.44):
            o.pave(2.05, 0.72, 0.2, 'taille', 0xE8DFCC, (0, 0, z), biseau=0.05)
        for x in (-0.93, 0.93):
            o.pave(0.2, 0.72, 0.72, 'taille', 0xDCD2C0, (x, 0, 0), biseau=0.04)
        o.ajouter([(-0.85, 0.6, -0.36), (0.85, 0.6, -0.36), (0.85, 0.6, 0.36), (-0.85, 0.6, 0.36)], [(0, 1, 0)] * 4, [(0, 0), (1.7, 0), (1.7, 0.7), (0, 0.7)], [(0, 2, 1), (0, 3, 2)], 'eau', 0x3A6A70, 0.1)
    o.pave(0.5, 1.45, 0.44, 'taille', 0xE8DFCC, (-0.62, 0, -0.72), (0, 8, 3), biseau=0.06, evase=0.8)
    o.tube([(-0.6, 1.12, -0.5), (-0.56, 1.1, -0.2)], 0.06, 'fer', 0x8A929C, 6)
    o.tube([(-0.56, 1.08, -0.2), (-0.55, 0.86, -0.12), (-0.55, 0.6, -0.1)], [0.035, 0.045, 0.06], 'eau', 0xBFE8F0, 5)
    finir(o, mousse=0.35)


def meule():
    """Une meule d'émouleur fendue : la Durolle en a mangé des centaines."""
    o = obstacle('meule', 511)
    pierre = lambda at, tour, k: o.tournage([(0.16, -0.19), (0.9 * k, -0.19), (0.95 * k, -0.13), (0.95 * k, 0.13), (0.9 * k, 0.19), (0.16, 0.19), (0.16, -0.19)], 'taille', 0xD8D2BC, 18, at, tour)
    pierre((-0.3, 0.86, -0.12), (76, 16, 10), 1.0)
    pierre((0.42, 0.62, 0.38), (64, -24, -8), 0.78)
    o.pave(0.3, 0.8, 0.3, 'bois_sombre', 0xE0C8A8, (-0.1, 0, -0.5), (0, 12, 6), biseau=0.02)
    fougere(o, (0.95, 0, 0.55), 0.6, 0x7FB83A, 8)
    fougere(o, (-0.95, 0, 0.5), 0.6, 0x7FB83A, 8)
    finir(o, mousse=0.9)


def borne():
    """Une borne des lieues et les pavés qui attendent les paveurs."""
    o = obstacle('borne', 513)
    g = o.hasard
    o.tournage([(0.52, 0), (0.42, 0.22), (0.37, 0.26), (0.35, 1.6), (0.24, 1.86), (0, 1.94)], 'taille', 0xF0DCB4, 14, (-0.42, 0, -0.1))
    o.tournage([(0.375, 1.08), (0.375, 1.32)], 'uni', 0xB4442E, 14, (-0.42, 0, -0.1))
    for y, n in ((0, 3), (0.32, 2), (0.64, 1)):
        for i in range(n):
            for z in (-0.2, 0.2):
                o.pave(0.38, 0.31, 0.38, 'galet', hexa(0xE0CDAA) * g.uniform(0.8, 1.15), (0.55 + (i - (n - 1) / 2) * 0.41, y, 0.15 + z), g.uniform(-9, 9), biseau=0.05)
    finir(o, mousse=0)


# ── bois ─────────────────────────────────────────────────────────────────────

def souche_de(nom, graine, ecorce, r, h, dents, plante=None, mousse=0.6):
    """Un fût scié ou déchiré, cramponné à sa case par ses racines."""
    o = obstacle(nom, graine)
    g = o.hasard
    n = 14
    cime = [h * (1 + dents * (0.55 * (j % 2) + 0.5 * max(0, cos(2 * pi * j / n - 2.4)))) for j in range(n)]
    f = lambda u, v: (lambda j, a, k: (sin(a) * k, cime[j] * v, cos(a) * k))(round(u * n) % n, 2 * pi * u, r * (1.55 - 1.7 * v + 1.15 * v * v) * (1 + 0.09 * cos(5 * 2 * pi * u)))
    o.nappe(f, 'ecorce', ecorce, n, 5, 0, 2 * pi * r, h)
    if dents:
        o.tournage([(r * 0.95, h * 0.72), (0, h * 0.62)], 'uni', 0x4A2A18, 10)
    else:
        o.tournage([(r * 1.02, h * 0.985), (0, h * 1.0)], 'bois', 0xF8DFB4, n, repete=1)
        for k in (0.35, 0.68):
            o.tournage([(r * k, h * 1.0), (r * (k + 0.05), h * 1.0)], 'uni', 0xA87848, n, (0, 0.012, 0))
    for k in range(6):
        a = 60 * k + g.uniform(-9, 9)
        p = lambda t, y: (*(lambda q: (q[0], y, q[1]))(pol(a + 14 * sin(t * 5), r * 0.8 + (1.08 - r * 0.8) * t)),)
        o.tube([p(0, 0.3), p(0.3, 0.17), p(0.65, 0.08), p(1, -0.03)], [0.2, 0.16, 0.1, 0.03], 'ecorce', hexa(ecorce) * g.uniform(0.85, 1.12), 6)
    if plante:
        plante(o)
    finir(o, mousse=mousse)


def souche():
    souche_de('souche', 531, 0xD8C4A8, 0.62, 1.0, 0, lambda o: (o.tube([(0.1, 1.02, 0.05), (0.75, 1.75, 0.2)], 0.055, 'bois', 0xE0B878, 6), o.pave(0.5, 0.3, 0.09, 'fer', 0xB8C0C8, (0.02, 0.93, 0.03), (0, -14, -42), biseau=0), champignons(o, ((-0.6, 0.2, 0.42, 0.24), (-0.42, 0.12, 0.62, 0.18)))))


def souche_noire():
    """La foudre est tombée là. Depuis, ça luit."""
    souche_de('souche-noire', 532, 0x8E98A4, 0.58, 1.35, 1.0, lambda o: [(o.cylindre(k * 0.22, k * 0.7, 'uni', 0xD8E8F0, k * 0.16, 5, (x, y, z)), o.tournage([(k * 0.62, 0), (k * 0.5, k * 0.36), (0, k * 0.58)], 'uni', 0x6CD8B8, 8, (x, y + k * 0.6, z), vif=80, eclat=0.5)) for x, y, z, k in ((0.52, 0.28, 0.5, 0.4), (0.78, 0.06, 0.55, 0.3), (0.2, 0.2, 0.78, 0.34), (-0.6, 0.1, 0.62, 0.3))], 0.4)


def chandelle():
    """Un bouleau mort debout, cassé par le vent d'il y a trois hivers : blanc, creux, plein de pics."""
    o = obstacle('chandelle', 533)
    o.tube([(0, 0, 0), (0.05, 0.35, 0), (-0.07, 1.0, 0.04), (0.06, 1.75, 0)], [0.46, 0.31, 0.27, 0.23], 'uni', 0xE6DCCA, 10)
    for x, z, h, a in ((-0.1, 0.08, 0.62, 10), (0.12, -0.06, 0.4, -40), (0.2, 0.12, 0.24, 60), (-0.02, -0.14, 0.3, 90)):
        o.pave(0.2, h, 0.08, 'bois', 0xE8C89A, (x + 0.05, 1.68, z), (0, a, 4), biseau=0, evase=0.2)
    for i in range(8):
        a, y = 137.5 * i, 0.32 + 0.18 * i
        x, z = pol(a, 0.29 - 0.03 * (y / 1.8))
        o.pave(0.26, 0.06, 0.03, 'uni', 0x4A423A, (x - 0.05 * (0.7 < y < 1.4), y, z), a, biseau=0)
    o.tube([(-0.05, 1.15, 0), (-0.5, 1.45, 0.12), (-0.62, 1.9, 0.1), (-0.95, 2.15, 0.16)], [0.11, 0.08, 0.05, 0.015], 'uni', 0xD8CCB8, 6)
    o.tube([(0.03, 0.85, 0.05), (0.42, 1.1, 0.24), (0.8, 1.12, 0.3)], [0.1, 0.06, 0.015], 'uni', 0xD8CCB8, 6)
    o.grume(1.5, 0.2, (0.25, 0.18, 0.66), 14, 0xF4EEE4, 8)
    o.grume(0.8, 0.15, (-0.6, 0.14, 0.5), -52, 0xF4EEE4, 7)
    champignons(o, ((0.26, 0.5, 0.2, 0.28), (0.24, 0.74, 0.14, 0.22), (-0.3, 0.6, 0.12, 0.2)), 0xE8A050)
    finir(o, mousse=0.5)


def tronc():
    o = obstacle('tronc', 534)
    with o.repere((0, 0, -0.05), 12):
        o.grume(2.1, 0.45, (0, 0.44, 0), (0, 0, 2), 0xD0BEA4, 12)
        o.tube([(-0.35, 0.8, 0.05), (-0.45, 1.25, 0.15), (-0.3, 1.6, 0.2)], [0.13, 0.09, 0.03], 'ecorce', 0xC8B49A, 6)
        o.tube([(0.45, 0.78, -0.1), (0.62, 1.2, -0.2)], [0.12, 0.07], 'ecorce', 0xC8B49A, 6)
    o.grume(1.1, 0.24, (0.42, 0.22, 0.72), -16, 0xD0BEA4, 9)
    champignons(o, ((-0.62, 0.62, 0.38, 0.26), (-0.36, 0.56, 0.42, 0.2)))
    fougere(o, (-0.85, 0, 0.62), 0.6, 0x86A84A, 8)
    finir(o, mousse=0.9)


def buches():
    """Le bois de l'hiver, bien rangé : on ne dérange pas un tas de bûches sans raison."""
    o = obstacle('buches', 535)
    g = o.hasard
    for y, n in ((0.24, 4), (0.63, 3), (1.02, 2), (1.4, 1)):
        for i in range(n):
            with o.repere((0, 0, (i - (n - 1) / 2) * 0.46), 0):
                o.grume(1.9 * g.uniform(0.92, 1.05), 0.225, (g.uniform(-0.06, 0.06), y, 0), g.uniform(-2, 2), hexa(0xD8C2A4) * g.uniform(0.8, 1.1), 9)
    for s in (-1, 1):
        o.tube([(s * 0.7, 0, 1.02), (s * 0.7, 0.9, 0.98)], 0.06, 'bois', 0xD8B080, 5)
    finir(o, mousse=0.2)


def pin_tordu():
    """Un pin que le vent a élevé seul."""
    o = obstacle('pin-tordu', 536)
    torsade(o, [(-0.2, -0.05, 0), (-0.1, 0.5, 0.05), (0.3, 0.95, 0), (0.2, 1.45, -0.1), (-0.2, 1.8, 0)], [0.36, 0.24, 0.2, 0.15, 0.08], 'ecorce', 0xE0A880, 9, 3, 0.18, 0.7)
    o.tube([(0.28, 1.05, 0), (0.7, 1.35, 0.15)], [0.12, 0.05], 'ecorce', 0xE0A880, 5)
    for x, y, z, r in ((-0.25, 2.0, 0, 0.62), (0.72, 1.52, 0.14, 0.46), (-0.72, 1.62, 0.12, 0.38)):
        o.feuillage(r, r * 0.5, r * 0.85, int(34 * r), 0.52, 0x5E8A62, 3, (x, y, z))
    for k in range(5):
        x, z = pol(72 * k + 10, 0.85)
        o.tube([(-0.2, 0.22, 0), (x * 0.5 - 0.1, 0.14, z * 0.5), (x, -0.03, z)], [0.16, 0.1, 0.03], 'ecorce', 0xD09A74, 5)
    o.roche(0.7, 0.45, 0.6, 4, 1, 0xC8C8CC, (0.62, 0, 0.5), 30)
    finir(o, mousse=0.3)


# ── ce que les gens ont laissé ───────────────────────────────────────────────

def tonneaux():
    """Pleins, à en juger par l'air innocent des soldats."""
    o = obstacle('tonneaux', 541)
    o.tonneau((-0.5, 0, -0.22), 1.3, 0xC89A60, 10)
    o.tonneau((0.5, 0, -0.32), 1.25, 0xB88A54, 50)
    o.tonneau((0.0, 1.27, -0.25), 0.95, 0xC89A60, 0)
    with o.repere((0.62, 0.42, 0.66), 24):
        o.tonneau((-0.58, 0, 0), 1.16, 0xD2A468, (0, 0, -90))
    finir(o, mousse=0)


def charrette():
    """Une roue en moins. Le marchand est parti en chercher une, il y a trois semaines."""
    o = obstacle('charrette', 542)
    with o.repere((0, 0.62, -0.05), (0, 0, -9)):
        o.pave(1.9, 0.1, 1.05, 'planche', 0xC2935E, biseau=0)
        for z in (-0.52, 0.52):
            o.pave(1.95, 0.38, 0.08, 'planche', 0xAA7E4E, (0, 0.08, z), biseau=0)
        for x in (-0.94, 0.94):
            o.pave(0.08, 0.38, 1.05, 'planche', 0xAA7E4E, (x, 0.08, 0), biseau=0)
        o.sac((-0.48, 0.1, 0.05), 0.8)
        o.sac((0.08, 0.1, -0.15), 0.85, 0xBFA270, 40)
        o.tonneau((0.6, 0.1, 0.08), 0.72, 0xB88A54)
    roue(o, 0.62, (-0.42, 0.62, 0.68), 0, 0xB47E4A, 8)
    roue(o, 0.6, (0.82, 0.24, 0.62), (62, 24, 0), 0xB47E4A, 8)
    finir(o, mousse=0, budget=2300)


def ruches():
    """L'ermite leur parle. Elles répondent."""
    o = obstacle('ruches', 543)
    o.pave(2.05, 0.12, 0.8, 'planche', 0xC89A60, (0, 0.52, 0), biseau=0)
    for x in (-0.8, 0.8):
        o.pave(0.18, 0.53, 0.7, 'bois_sombre', 0xE0C8A8, (x, 0, 0), biseau=0)
    for x, k in ((-0.62, 1.0), (0.08, 1.12), (0.72, 0.9)):
        o.tournage([(0.32 * k, 0), (0.37 * k, 0.2 * k), (0.32 * k, 0.5 * k), (0.17 * k, 0.72 * k), (0.05, 0.8 * k), (0, 0.9 * k)], 'chaume', 0xFFD880, 12, (x, 0.64, 0), vif=80)
        o.pave(0.17, 0.12, 0.08, 'uni', 0x3A2616, (x, 0.68, 0.34 * k), biseau=0)
    for x, z in ((-0.75, 0.6), (0.55, 0.66), (0.0, 0.75)):
        o.feuillage(0.32, 0.22, 0.28, 9, 0.34, 0xB868A8, 3, (x, 0.18, z))
    finir(o, mousse=0)


def tourbe():
    """Les briques qui sèchent, et la bêche qui a tout fait."""
    o = obstacle('tourbe', 544)
    g = o.hasard
    for y, n in ((0, 5), (0.3, 4), (0.6, 3), (0.9, 2), (1.2, 1)):
        for i in range(n):
            for z in (-0.3, 0.3):
                o.pave(0.42, 0.28, 0.56, 'enduit', hexa(0x74604E) * g.uniform(0.75, 1.3), ((i - (n - 1) / 2) * 0.43, y, z), g.uniform(-7, 7), biseau=0.04)
    o.tube([(1.0, 0.1, 0.55), (0.8, 1.7, 0.3)], 0.05, 'bois', 0xE0B878, 5)
    o.pave(0.36, 0.5, 0.06, 'fer', 0x9AA2AC, (1.02, -0.04, 0.56), (8, 0, 8), biseau=0)
    finir(o, mousse=0)


def barque():
    """Retournée pour l'hiver. Quelqu'un dort dessous, on ne dira pas qui."""
    o = obstacle('barque', 545)
    f = lambda u, v: ((u - 0.5) * 2.25, 0.32 + 0.72 * (1 - abs(2 * v - 1) ** 2.2) * (1 - 0.35 * abs(2 * u - 1) ** 2.4) - 0.12 * abs(2 * u - 1) ** 2, (v - 0.5) * 1.35 * (1 - abs(2 * u - 1) ** 2.6) ** 0.55)
    with o.repere((0, 0, 0), 16):
        o.nappe(f, 'planche', 0xB08E68, 12, 8, 0.06, 2.2, 1.4)
        o.tube([(-1.08, 0.62, 0), (0, 1.08, 0), (1.08, 0.62, 0)], 0.05, 'bois', 0xD0B088, 5)
        for x in (-0.6, 0.6):
            o.grume(1.3, 0.15, (x, 0.15, 0), 90, 0xD8C2A4, 7)
        o.tube([(-0.7, 0.1, 0.85), (0.95, 0.24, 0.72)], 0.045, 'bois', 0xE0C49A, 5)
        o.pave(0.5, 0.05, 0.2, 'planche', 0xD0B088, (0.95, 0.22, 0.72), (0, 4, 4), biseau=0)
    brins(o, 12, 0.22, 1.0, (0x9AA05A, 0xB0A860), 0.06, (-0.92, 0, -0.5))
    finir(o, mousse=0.1)


def meulon():
    o = obstacle('meulon', 546)
    o.tournage([(0.92, 0), (1.06, 0.45), (0.9, 1.15), (0.45, 1.75), (0, 1.95)], 'chaume', 0xF6CE70, 16, vif=80, repete=3)
    o.tube([(0, 1.8, 0), (0.02, 2.35, 0)], 0.055, 'bois', 0xE0B878, 5)
    o.tube([(0.7, 0.3, 0.75), (0.95, 1.75, 0.55)], 0.045, 'bois', 0xE0B878, 5)
    for i in range(7):
        x, z = pol(51 * i, 1.0)
        o.feuillage(0.2, 0.1, 0.2, 2, 0.4, 0xF2C860, 3, (x, 0.08, z))
    finir(o, mousse=0)


def cepes():
    """On en a fait une omelette pour quarante."""
    o = obstacle('cepes', 547)
    for x, z, k, t in ((-0.25, -0.15, 1.65, 0xC8502E), (0.62, 0.1, 1.15, 0xD8662E), (-0.6, 0.62, 0.8, 0xD8662E), (0.3, 0.75, 0.62, 0xC8502E)):
        o.tournage([(k * 0.26, 0), (k * 0.3, k * 0.18), (k * 0.2, k * 0.72)], 'uni', 0xF6E8CC, 11, (x, 0, z), vif=80)
        o.tournage([(k * 0.2, 0.02), (k * 0.56, 0), (k * 0.58, k * 0.1), (k * 0.44, k * 0.34), (k * 0.2, k * 0.46), (0, k * 0.49)], 'uni', t, 13, (x, k * 0.66, z), vif=70)
        for i in range(4):
            a, b = 90 * i + 20, 0.36 * k
            p, q = pol(a, b)
            o.roche(0.15 * k, 0.06 * k, 0.15 * k, 1, 0, 0xF8ECD8, (x + p, k * 0.66 + k * 0.36, z + q), 0, 30, 'uni', 0, 1)
    feuilles_mortes(o, [(*(lambda q: (q[0], 0.06, q[1]))(pol(41 * i, 0.6 + 0.05 * i)), 8, i * 47) for i in range(9)], 0.5, (0xF2B838, 0xE08A2C, 0xD0662A))
    finir(o, mousse=0)


# ── broussailles : les pas s'y prennent, les flèches passent au-dessus ────────

def ronces():
    """Des mûres au milieu, bien sûr. Hors de portée, bien sûr."""
    o = obstacle('ronces', 551)
    g = o.hasard
    o.feuillage(1.05, 0.62, 0.95, 60, 0.56, 0x4E7234, 2, (0, 0.5, 0))
    for i in range(7):
        x, z = pol(51 * i + 9, 1.05)
        q, r = pol(51 * i + 40, 0.35)
        o.tube([(q, 0.1, r), ((x + q) * 0.55, 1.35 * g.uniform(0.8, 1.05), (z + r) * 0.55), (x, 0.05, z)], [0.05, 0.04, 0.02], 'uni', 0xA0483E, 5)
    for i in range(12):
        x, z = pol(137.5 * i, 0.3 + 0.05 * i)
        o.roche(0.14, 0.15, 0.14, i, 1, (0x3A1E4E, 0xB02A3A)[i % 3 == 0], (x, 0.98 - 0.045 * i, z), 0, 30, 'uni', 0, 1)
    finir(o, mousse=0)


def fougeres():
    o = obstacle('fougeres', 552)
    o.roche(0.9, 0.5, 0.8, 9, 1, 0xA8AEA0, (0.1, 0, -0.1), 20)
    for x, z, r, t in ((-0.3, 0.2, 0.95, 0x9AD04C), (0.35, 0.2, 0.9, 0x86C040), (0.0, -0.3, 1.0, 0x8CC644), (0.1, 0.45, 0.75, 0xA8DC58)):
        fougere(o, (x, 0.05, z), r, t, 11)
    finir(o, mousse=1.2)


def gerbes():
    """Six gerbes en rond, comme au bal."""
    o = obstacle('gerbes', 553)
    for i in range(5):
        x, z = pol(72 * i + 10, 0.52)
        t = (13 * cos(rad(72 * i + 10)) * -1, 0, 13 * sin(rad(72 * i + 10)))
        o.tournage([(0.4, 0), (0.2, 0.62), (0.23, 0.74), (0.44, 1.2), (0.36, 1.42), (0.16, 1.55), (0, 1.58)], 'chaume', (0xFFDE88, 0xF4CC6C)[i % 2], 9, (x, 0, z), t, vif=80)
        o.tournage([(0.23, 0.6), (0.25, 0.68), (0.24, 0.76)], 'uni', 0xC8402E, 8, (x, 0, z), t)
    brins(o, 24, 0.75, 0.5, (0xFFE8A0, 0xF0C860), 0.09, (0, 1.32, 0), 0.5)
    finir(o, mousse=0)


def genets():
    o = obstacle('genets', 554)
    for x, z, r in ((-0.4, -0.12, 0.7), (0.45, 0.05, 0.62), (0.0, 0.52, 0.5)):
        brins(o, 9, r * 0.35, 1.0 + r * 0.45, (0x4E7A3A, 0x5E8A44), 0.07, (x, 0, z), 1.1)
        o.feuillage(r * 0.92, r * 0.8, r * 0.86, 16, 0.4, 0x5E8A44, 3, (x, r * 0.95, z))
        o.feuillage(r, r * 0.86, r * 0.92, 28, 0.27, 0xFFD42E, 1, (x, r * 1.05, z), ecart=0.05)
    finir(o, mousse=0)


def bruyere():
    o = obstacle('bruyere', 555)
    o.roche(1.0, 0.62, 0.8, 21, 1, 0xC4C0CC, (0.1, 0, -0.15), 30)
    for x, z, r, t in ((-0.55, 0.15, 0.62, 0xC070B4), (0.55, 0.4, 0.58, 0xD088C4), (0.0, 0.65, 0.5, 0xB060A4), (0.62, -0.4, 0.52, 0xC070B4), (-0.35, -0.6, 0.52, 0xD088C4)):
        o.feuillage(r, r * 0.72, r, 15, 0.42, 0x6A7A4A, 3, (x, r * 0.32, z))
        o.feuillage(r * 1.05, r * 0.85, r * 1.05, 18, 0.34, t, 3, (x, r * 0.5, z), ecart=0.06)
    finir(o, mousse=0.3)


def genevrier():
    o = obstacle('genevrier', 556)
    for x, z, r, h in ((-0.45, -0.15, 0.56, 0.72), (0.42, -0.25, 0.5, 0.64), (0.08, 0.48, 0.52, 0.5)):
        o.feuillage(r, h, r, 44, 0.3, 0x62865E, 3, (x, h * 0.9, z), ecart=0.1)
        for i in range(5):
            q, s = pol(137.5 * i, r * 0.92)
            o.roche(0.1, 0.1, 0.1, i, 1, 0x4A5AA0, (x + q, h * (0.6 + 0.2 * i % 1), z + s), 0, 30, 'uni', 0, 1)
    o.roche(0.6, 0.34, 0.5, 14, 1, 0xD8D8D4, (0.72, 0, 0.4), 30)
    finir(o, mousse=0.2)


def rosier():
    """Les roses de la châtelaine. On s'y pique, on s'excuse."""
    o = obstacle('rosier', 557)
    o.feuillage(1.05, 0.68, 0.95, 54, 0.52, 0x527E3E, 1, (0, 0.62, 0))
    for i in range(17):
        y = 1 - 1.15 * (i + 0.5) / 17
        a = 137.5 * i
        k = math.sqrt(1 - y * y)
        o.roche(0.27, 0.24, 0.27, i, 1, (0xF07AA8, 0xF8B0C8, 0xE04A7E)[i % 3], (sin(rad(a)) * k * 1.06, 0.56 + y * 0.72, cos(rad(a)) * k * 0.98), 0, 30, 'uni', 0, 1)
    finir(o, mousse=0)


def joncs():
    o = obstacle('joncs', 558)
    o.tournage([(1.02, -0.02), (0.7, 0.14), (0, 0.2)], 'uni', 0x7A6040, 12, vif=80)
    for x, z in ((-0.42, -0.1), (0.4, -0.2), (0.05, 0.45)):
        brins(o, 15, 0.3, 1.25, (0x9A9A4E, 0xB4A458, 0x7E8E46), 0.085, (x, 0.1, z), 0.9)
    for i in range(9):
        x, z = pol(137.5 * i, 0.25 + 0.075 * i)
        o.tube([(x * 0.7, 0.1, z * 0.7), (x, 0.95 + 0.04 * (i % 4), z)], 0.02, 'uni', 0xB8B070, 4)
        o.roche(0.24, 0.26, 0.24, i, 1, 0xFCF8EE, (x, 0.92 + 0.04 * (i % 4), z), 0, 30, 'uni', 0, 1)
    finir(o, mousse=0)


def tas_de_feuilles():
    """Quelqu'un avait tout ratissé. Puis les cousins sont passés."""
    o = obstacle('feuilles', 559)
    g = o.hasard
    o.tournage([(1.02, -0.02), (0.82, 0.3), (0.45, 0.62), (0, 0.74)], 'uni', 0xB8682A, 14, vif=80)
    feuilles_mortes(o, [(lambda r, a: (sin(rad(a)) * r, 0.78 * (1 - (r / 1.1) ** 1.6) + 0.06, cos(rad(a)) * r, 34 * r + g.uniform(-10, 14), a))(1.08 * math.sqrt((i + 0.5) / 64), 137.5 * i) for i in range(64)], 0.52, (0xF6BE3A, 0xE8902C, 0xD8642A, 0xF2AC30, 0xC84A26))
    o.tube([(0.85, 0.05, 0.6), (0.1, 1.5, -0.3)], 0.045, 'bois', 0xE0B878, 5)
    finir(o, mousse=0)


FAITS = {f.__name__.replace('_', '-'): f for f in (rocher_clair, rocher_moussu, rocher_noir, bloc, aiguille, menhir, muret, muret_moussu, muret_rose, croix, puits, abreuvoir, meule, borne, souche, souche_noire, chandelle, tronc, buches, pin_tordu, tonneaux, charrette, ruches, tourbe, barque, meulon, cepes, ronces, fougeres, gerbes, genets, bruyere, genevrier, rosier, joncs, tas_de_feuilles)}

if __name__ == '__main__':
    for nom in sys.argv[1:] or FAITS:
        FAITS[nom]()
