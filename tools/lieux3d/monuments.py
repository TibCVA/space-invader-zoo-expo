"""Les monuments des douze pays : un par pays, plus grand que tout ce qu'on visite, vu de loin.

    python tools/lieux3d/monuments.py [nom …]

L'emprise est de neuf mètres de côté (le viaduc : quatorze sur cinq) ; `carte/monuments.ts` les met à l'échelle.
"""
import math
import sys

import numpy as np

from atelier import OR, hexa
from lieux_petits import Ouvrage as Nature, bougie, cailloux, champignons, croix_pierre, effiler, feuilles_mortes, flot, fougere, foyer, graver, menhir, moussir, roue, sapin, spirale, torsade
from lieux_villes import ARDOISE, GRANIT, Ouvrage as Bati, corps, croupe, epi, fanion, merlons, ogive, pans, pic, pol

sin, cos, rad, pi = math.sin, math.cos, math.radians, math.pi


def finir(o, budget=9000, **k):
    return o.finir(**{**dict(budget=budget, decoupe=2.4, mousse=0.45, portee=2.6), **k})


def cairn():
    """Arconsat : mille pierres empilées par mille marcheurs, un bonnet de laine oublié tout en haut."""
    o = Nature('monument-cairn', 301)
    g = o.hasard
    y = 0.0
    for k in range(9):
        t = k / 8
        r = 3.5 * (1 - t) ** 0.8 + 0.5
        h = 1.2 - 0.42 * t
        n = max(3, round(2 * pi * r / 2.15))
        for i in range(n):
            a = 360 / n * (i + 0.5 * (k % 2)) + g.uniform(-6, 6)
            x, z = pol(a, max(0.0, r - 0.55))
            c = hexa((0xE9E2D2, 0xD2CDC2, 0xF3EAD4, 0xC2BFB9)[int(g.integers(4))])
            o.roche(2.4, h * g.uniform(1.0, 1.25), 1.6, k * 40 + i, 1, c, (x, y, z), a + g.uniform(-14, 14), 10, doux=0.2)
        o.cylindre(max(0.2, r - 0.6), h, 'roche', 0x8C887E, n=9, at=(0, y, 0))
        y += h * 0.9
    menhir(o, 0.95, 2.3, 0.7, 9, 0xF1E9D6, (0, y - 0.25, 0), 12, 1)
    o.tournage([(0.44, 0), (0.46, 0.18), (0.4, 0.2), (0.34, 0.46), (0.14, 0.62), (0, 0.66)], 'uni', 0xC8402E, 10, (0.02, y + 1.72, 0), vif=60)
    o.roche(0.24, 0.24, 0.24, 1, 1, 0xF6E8C8, (0.02, y + 2.3, 0), 0, 30, 'uni', 0, 1)
    # les perches des bergers et leurs rubans
    for a, h in ((38, 5.2), (-52, 4.6), (168, 4.8)):
        x, z = pol(a, 3.1)
        o.tube([(x, 0, z), (x * 1.02, h * 0.5, z), (x * 0.96, h, z)], [0.1, 0.08, 0.05], 'bois_sombre', 0xE8D8C0, 6)
        for j, c in enumerate((0xC8402E, 0x3E78B8, 0xE8B83C)):
            flot(o, (x * 0.97, h - 0.1 - j * 0.42, z), 1.5, 0.3, c, (0.9, -0.4, 0.2), (0, 1, 0), phase=j)
    cailloux(o, 4.1, 4.0, 13, 0.75, 0xDED7C6, graine=4)
    finir(o, 9500, mousse=0.12)


def roue_moulin():
    o = Bati('monument-moulin-roue', 303)
    R = 3.1
    for z in (-0.5, 0.5):
        o.tournage([(R * 0.84, z - 0.09), (R * 0.97, z - 0.09), (R * 0.97, z + 0.09), (R * 0.84, z + 0.09), (R * 0.84, z - 0.09)], 'bois', 0xC2A070, 28, tour=(90, 0, 0))
        for i in range(6):
            with o.repere((0, 0, z), (0, 0, 30 * i)):
                o.pave(0.22, R * 1.74, 0.14, 'bois_sombre', 0xE0C8A8, (0, -R * 0.87, 0))
    for i in range(24):
        with o.repere((0, 0, 0), (0, 0, 15 * i)):
            o.pave(0.1, 0.62, 1.05, 'planche', 0xA87C4C if i % 2 else 0xC2935E, (0.1, R * 0.8, 0), (0, 0, 14))
    o.tournage([(0, -0.95), (0.36, -0.95), (0.36, 0.85), (0.2, 1.0), (0, 1.0)], 'bois_sombre', 0xE0C8A8, 12, tour=(90, 0, 0))
    o.finir(ao=0, crasse=0, mousse=0, budget=2500)


def moulin():
    """La Durolle : la plus grande roue du pays. Elle affûte tout, même les nez trop curieux."""
    roue_moulin()
    o = Bati('monument-moulin', 302)
    vert, toit = (0.92, 1.0, 0.72), (0.62, 0.86, 0.5)
    with o.repere((-1.7, 0, -1.0)):
        corps(o, 4.6, 4.6, 4.6, teinte=vert, chaine=0xBFC8AE, nc=8)
        o.pave(5.0, 2.0, 5.0, 'planche', 0xB08A58, (0, 4.55, 0))
        for x in (-1.6, 0.0, 1.6):
            o.fenetre(0.8, 1.0, (x, 5.05, 2.5), cadre='bois_sombre', arche=False)
        for s in (-1, 1):
            o.pignon(5.0, 3.0, (s * 2.4, 6.5, 0), 90 * s, 'planche', 0xB08A58, 0.24)
        pans(o, 5.0, 5.0, 3.0, (0, 6.5, 0), teinte=toit, nu=7, nv=5, debord=0.6, rive=0.55, creux=0.2, faite=0x86946E)
        o.lucarne(1.5, 1.2, (-0.6, 6.9, 1.7), teinte=toit, mur='planche', teinte_mur=0xB08A58)
        o.cheminee(1.8, (-1.6, 8.3, -0.6), 0.75, teinte=vert)
        o.porte(1.3, 2.3, (-1.0, 0, 2.3), teinte=0x5E8A4A, marches=1)
        o.fenetre(0.7, 0.9, (-1.9, 2.9, 2.3))
        o.lanterne((-0.05, 2.7, 2.55), 1.8)
    # le contrefort qui porte la roue, l'aqueduc de bois et l'eau qui tombe
    o.pave(1.3, 4.4, 1.2, 'moellon', vert, (2.4, 0, -0.55), biseau=0.08, evase=0.9)
    o.mobile('monument-moulin-roue', (2.4, 3.25, 1.35), 'z', 0.045)
    o.pave(0.7, 3.0, 0.5, 'moellon', vert, (2.4, 0, 2.55), biseau=0.06)
    for x in (3.2, 4.8):
        for z in (0.75, 1.95):
            o.pave(0.24, 6.7, 0.24, 'bois_sombre', at=(x, 0, z))
        o.pave(0.2, 0.2, 1.5, 'bois_sombre', at=(x, 4.6, 1.35))
    for z in (0.7, 2.0):
        o.pave(3.4, 0.5, 0.12, 'planche', 0xC2935E, (3.7, 6.65, z))
    o.pave(3.4, 0.12, 1.3, 'planche', 0xA87C4C, (3.7, 6.6, 1.35))
    o.ajouter([(2.0, 6.98, 0.75), (5.4, 6.98, 0.75), (5.4, 6.98, 1.95), (2.0, 6.98, 1.95)], [(0, 1, 0)] * 4, [(0, 0), (0, 3.4), (1.2, 3.4), (1.2, 0)], [(0, 2, 1), (0, 3, 2)], 'eau', 0x6FDAC8, 0.3)
    o.nappe(lambda u, v: (2.05 - 1.75 * v ** 0.6, 6.98 - 6.6 * v ** 1.9, 1.95 - u * 1.2), 'eau', 0xA8F2E6, 3, 9, 0, 1.2, 6.8, eclat=0.35)
    # le bassin de chute, rond et bordé de blocs moussus
    with o.repere((1.6, 0, 1.9)):
        o.bassin(2.75, (0, 0.2, 0), 0x2FA79A, 2.1)
    for i in range(14):
        a = 360 / 14 * i
        x, z = pol(a, 1)
        if abs(a - 335) > 30:
            o.roche(1.0, 0.62, 0.8, i, 1, 0xA9BC8A, (1.6 + x * 2.9, 0, 1.9 + z * 2.25), a, 12)
    # les meules à couteaux, en rang d'oignons
    for i, x in enumerate((-3.7, -2.9, -4.3)):
        o.tournage([(0.12, -0.16), (0.72, -0.16), (0.72, 0.16), (0.12, 0.16)], 'taille', 0xD8D0B8, 14, (x, 0.68, 2.35 + 0.35 * i), (90, 16 * i - 10, 0))
    for x, z, r in ((-4.3, 0.6, 0.7), (4.6, 2.9, 0.7), (4.4, -0.8, 0.8), (-4.0, -3.0, 0.8), (0.0, 3.9, 0.5), (-1.2, 2.4, 0.4)):
        o.buisson((x, 0, z), r, 0x5E9A3C)
    for i in range(7):
        fougere(o, (-0.9 + (i % 4) * 1.5, 0.05, 4.1 + 0.25 * (i % 3)), 0.75, 0x7FB83A)
    finir(o, 11000, mousse=0.95)


def clocher():
    """Les Sagnes : le village est au fond, le clocher dépasse. Certains soirs, on jure qu'il sonne la soupe."""
    o = Bati('monument-clocher', 304)
    o.bassin(4.6, (0, 0.06, 0.2), 0x4A6460, 4.1, 28, 0.02)
    # l'eau noire des sagnes : un miroir, pas un torrent
    o.lots[-1]['c'][:], o.lots[-1]['m'][:], o.lots[-1]['t'][:] = 12, 0.7, hexa(0x5E8286)
    gris, verdi = (0.92, 0.95, 0.96), (0.52, 0.66, 0.62)
    with o.repere((-0.6, -0.9, -0.7), (4, 14, -7)):
        corps(o, 3.4, 6.2, 3.4, teinte=gris, chaine=0xC6CCC8, nc=8, evase=0.95)
        o.pave(3.6, 0.24, 3.6, 'taille', 0xC6CCC8, (0, 3.3, 0))
        for t in (0, 90, -90):
            with o.repere((0, 0, 0), t):
                for x in (-0.68, 0.68):
                    ogive(o, 0.85, 1.9, (x, 3.95, 1.62), meneau=False, eclat=0.0)
        merlons(o, 3.25, 3.25, (0, 6.2, 0), gris, 4, 4)
        # la flèche, bosselée, à qui il manque des ardoises
        o.tournage([(2.0, 6.5), (1.5, 7.35), (0.75, 9.6), (0.05, 11.8)], 'ardoise', verdi, 8, tour=22, vif=20, repete=4)
        o.tube([(0, 11.6, 0), (0, 12.9, 0)], 0.07, 'fer', 0x5A6470, 5)
        o.pave(0.95, 0.1, 0.1, 'fer', 0x5A6470, (0, 12.3, 0))
        # le coq a gardé sa place
        o.prisme([(-0.5, 0.1), (-0.1, 0.0), (0.35, 0.08), (0.62, 0.42), (0.42, 0.5), (0.2, 0.3), (-0.2, 0.32), (-0.45, 0.62), (-0.66, 0.4)], 0.08, 'or', 0xD8A040, (0, 12.8, 0))
        # la cloche, et une lueur que personne n'explique
        o.tournage([(0.66, 4.05), (0.5, 4.25), (0.4, 4.8), (0.14, 5.05), (0, 5.05)], 'or', 0xB08A48, 12, vif=60)
        o.roche(0.5, 0.5, 0.5, 4, 1, 0x8FF0D8, (0, 4.4, 0.95), 0, 30, 'uni', 0, 1, eclat=0.85)
        foyer(o, (0, 4.4, 1.4))
        for x, y, z, r in ((-1.75, 1.6, 1.0, 0.6), (1.7, 2.3, 0.6, 0.55), (0.9, 1.5, 1.75, 0.5)):
            o.feuillage(r, r * 1.3, r * 0.6, 26, 0.6, 0x55703A, 0, (x, y, z))
    # le faîte de la nef affleure encore
    with o.repere((2.1, -1.35, -1.0), (0, 14, -9)):
        for s in (-1, 1):
            o.pignon(3.0, 2.0, (s * 1.7, 0, 0), 90 * s, 'moellon', gris, 0.3)
        pans(o, 3.4, 3.0, 2.0, (0, 0, 0), teinte=verdi, nu=5, nv=4)
    # la barque du curieux
    with o.repere((-2.3, 0.0, 2.5), 24):
        f = lambda u, v: ((u - 0.5) * 2.9, 0.12 + 0.5 * abs(2 * v - 1) ** 1.6 + 0.34 * abs(2 * u - 1) ** 2.6, (v - 0.5) * 1.15 * (1 - abs(2 * u - 1) ** 2.4) ** 0.6)
        o.nappe(f, 'planche', 0xB07A48, 10, 6, 0.07, 2.9, 1.3)
        o.pave(0.24, 0.06, 0.95, 'planche', 0xD0A068, (-0.4, 0.42, 0))
        o.lanterne((1.25, 1.35, 0), 1.6)
        o.tube([(1.3, 0.4, 0), (1.34, 1.0, 0), (1.25, 1.4, 0)], 0.05, 'bois_sombre', n=5)
    # nénuphars, joncs et pieux
    for i in range(16):
        x, z = pol(37 * i, 2.5 + (i % 4) * 0.5)
        o.tournage([(0.34 - 0.05 * (i % 3), 0), (0, 0.03)][::-1], 'uni', (0x6E8A44, 0x8A7A3C)[i % 2], 8, (x, 0.1, z + 0.4), arc=330, tour=i * 50)
        if i % 5 == 0:
            o.roche(0.2, 0.16, 0.2, i, 1, 0xF6F0EC, (x, 0.12, z + 0.4), 0, 30, 'uni', 0, 1)
    for i in range(34):
        a = i * 137.5
        x, z = pol(a, 4.0 + 0.5 * sin(i * 3.1))
        if 330 > a % 360 > 25 or i % 3 == 0:
            h = 1.0 + 0.7 * abs(sin(i * 1.7))
            o.nappe(lambda u, v: (x + (u - 0.5) * 0.1 + v * v * 0.3 * sin(i), h * v, z + v * v * 0.2 * cos(i * 2)), 'uni', (0xA8883C, 0x8A7A34, 0xC09A4A)[i % 3], 1, 3, souple=lambda u, v: v * 0.6)
            if i % 2:
                o.tube([(x, h * 0.72, z), (x + 0.02, h * 0.95, z)], 0.07, 'uni', 0x6A3E22, 5)
    finir(o, 9500, mousse=0.9)


def chene():
    """Le Trésor : on dit que l'arbre pousse sur le coffre, et que ses feuilles en ont pris la couleur."""
    o = Nature('monument-chene', 305)
    ecorce = 0xD8B898
    torsade(o, [(0, -0.2, 0), (0.1, 0.9, 0), (-0.05, 2.2, 0.05), (0.1, 3.6, 0), (0.0, 4.9, 0)], [2.1, 1.5, 1.22, 1.25, 1.5], teinte=ecorce, n=18, lobes=5, ampl=0.2, tours=0.35)
    for k in range(9):
        a = 40 * k + 12
        (x, z), (x1, z1), (x2, z2) = pol(a, 1.3), pol(a + 8, 2.5), pol(a + 22, 3.9 + 0.5 * (k % 2))
        o.tube([(x, 1.0, z), (x1, 0.42, z1), (x2, -0.1, z2)], [0.55, 0.36, 0.1], 'ecorce', ecorce, 7)
    branches = ((20, 3.4, 7.2), (75, 3.2, 6.6), (130, 3.0, 7.0), (185, 3.2, 7.4), (240, 3.3, 6.8), (300, 3.5, 6.5), (345, 1.4, 8.6))
    for a, r, h in branches:
        (x, z), (x1, z1) = pol(a, r * 0.42), pol(a + 10, r)
        o.tube([(0, 4.2, 0), (x, 5.3, z), (x1, h - 0.7, z1)], [0.85, 0.5, 0.16], 'ecorce', ecorce, 7)
    ors = (0xF2B838, 0xE89A2C, 0xF6CC58, 0xDE7E28)
    for i, (a, r, h) in enumerate(branches):
        x, z = pol(a + 10, r)
        o.feuillage(1.9, 1.3, 1.8, 105, 1.15, ors[i % 4], 1, (x, h, z), ecart=0.3)
    o.feuillage(2.6, 1.7, 2.5, 170, 1.25, 0xF6C446, 1, (0.1, 8.9, 0), ecart=0.3)
    o.feuillage(1.5, 1.1, 1.5, 60, 1.05, 0xFAD870, 1, (-0.4, 10.4, 0.2), ecart=0.3)
    # la petite porte au pied du tronc : personne n'a trouvé la clef
    o.porte(0.95, 1.5, (0.1, 0.02, 1.42), 6, teinte=0xB4503A, cadre='bois_sombre')
    o.tournage([(0.3, 0), (0.24, 0.08), (0.0, 0.1)], 'uni', 0xFFC45A, 9, (0.6, 2.35, 1.12), (84, 0, 0), eclat=0.9)
    for a, r, h, l in ((0, 2.4, 5.4, 1.4), (48, 2.9, 5.2, 1.1), (-46, 2.8, 5.3, 1.7), (100, 2.6, 5.4, 1.0), (-95, 2.7, 5.4, 1.3)):
        x, z = pol(a, r)
        o.tube([(x, h + 0.6, z), (x, h - l, z)], 0.025, 'bois_sombre', n=4)
        o.lanterne((x, h - l, z), 2.0)
    # des écus dans l'herbe, comme par hasard
    for i in range(26):
        x, z = pol(i * 137.5, 1.9 + 0.09 * i)
        o.tournage([(0.2, 0), (0.2, 0.05), (0, 0.05)], 'or', OR, 8, (x, 0.02 + 0.03 * (i % 3), z), (10 * (i % 3), i * 40, 8))
    feuilles_mortes(o, [(*(lambda q: (q[0], 0.06, q[1]))(pol(i * 71, 2.0 + 0.055 * i)), 6 * (i % 3), i * 47) for i in range(44)], 0.62, (0xF2B838, 0xE08A2C, 0xF6CC58, 0xD0662A))
    champignons(o, ((1.6, 0.0, 1.9, 0.5), (1.95, 0.0, 1.6, 0.36), (-1.9, 0.0, 1.7, 0.42)), 0xD8402E)
    moussir(o, 0.6)
    finir(o, 9000, mousse=0, crasse=0.2)


def tour_guet():
    """Cervières : du haut de ses pierres roses, le guetteur voit tout, sauf l'heure de la relève."""
    o = Bati('monument-tour', 306)
    rose, clair, toit = (1.42, 0.98, 0.9), 0xF0CFC0, (0.98, 0.62, 0.56)
    o.dalles(4.2, 3.9, (0, 0, 0.3), 0xD8B4A4, 30)
    # la motte de rocher
    for i, (a, r, l, h) in enumerate(((0, 2.4, 2.2, 0.8), (62, 2.5, 2.4, 1.1), (125, 2.5, 2.5, 1.4), (188, 2.4, 2.6, 1.5), (248, 2.5, 2.4, 1.2), (308, 2.5, 2.2, 0.9))):
        x, z = pol(a, r)
        o.roche(l, h, l * 0.8, i + 60, 2, 0xE0B0A0, (x, 0, z), a)
    o.tournage([(2.5, 0), (2.35, 0.9), (2.0, 1.9), (1.86, 7.4)], 'moellon', rose, 20, vif=50)
    for y in (2.0, 4.8):
        o.tournage([(2.04, y), (2.14, y + 0.05), (2.14, y + 0.22), (1.98, y + 0.27)], 'taille', clair, 20)
    # le hourd de bois en encorbellement, sa galerie, son grand toit
    for i in range(12):
        x, z = pol(30 * i + 15, 2.25)
        o.pave(0.2, 0.2, 1.3, 'bois_sombre', at=(x, 7.0, z), tour=(-38, 30 * i + 15, 0))
    o.tournage([(1.8, 7.35), (2.72, 7.35), (2.72, 7.6), (0, 7.6)], 'planche', 0xB8875A, 16, vif=30)
    o.tournage([(2.62, 7.6), (2.62, 8.5), (2.5, 8.5), (2.5, 7.6)], 'planche', 0xC2935E, 16, vif=30)
    o.tournage([(1.6, 7.6), (1.6, 9.6)], 'enduit', 0xF4D8C4, 16)
    for i in range(8):
        x, z = pol(45 * i + 22, 2.52)
        o.pave(0.18, 2.1, 0.18, 'bois_sombre', at=(x, 7.55, z), tour=45 * i + 22)
    for a in (0, 90, -90):
        x, z = pol(a, 1.58)
        o.fenetre(0.7, 1.15, (x, 7.95, z), a, cadre='bois_sombre')
    o.poivriere(3.1, 4.6, (0, 9.6, 0), 'ardoise', toit, 16)
    fanion(o, (0, 14.1, 0), 1.5, 2.2, 0xD0607A)
    o.fenetre(0.6, 1.1, (0, 5.4, 1.83))
    o.fenetre(0.6, 1.1, (0.95, 3.2, 1.62), 30)
    # l'escalier qui monte à la porte, et le rosier qui monte plus vite que le guetteur
    o.porte(1.15, 2.0, (0, 1.15, 2.14), teinte=0xA85060)
    for i in range(6):
        o.pave(1.7 + 0.12 * i, 0.26, 0.6, 'taille', clair, (0, 1.15 - 0.22 * (i + 1), 2.45 + 0.42 * i), biseau=0.04)
    o.lanterne((-0.95, 3.35, 2.25), 1.8)
    for x, y, z, r in ((-1.7, 1.6, 1.4, 0.75), (-1.75, 2.9, 1.0, 0.6), (-1.85, 4.0, 0.6, 0.5), (2.1, 0.8, 1.6, 0.7)):
        o.feuillage(r, r * 1.15, r * 0.75, 40, 0.62, 0x5E8A44, 0, (x, y, z))
        o.feuillage(r * 1.05, r * 1.2, r * 0.8, 14, 0.4, 0xF090A8, 1, (x, y, z), ecart=0.05)
    # un bout de muraille et son brasero
    with o.repere((3.2, 0, -0.9), -24):
        o.rempart(2.8, 2.5, (0, 0, 0), 0, 0.8, 'moellon', rose)
    with o.repere((-3.2, 0, -0.8), 24):
        o.rempart(2.6, 1.8, (0, 0, 0), 0, 0.8, 'moellon', rose)
    with o.repere((3.1, 0, 2.6)):
        o.tournage([(0.1, 0), (0.12, 1.0), (0.42, 1.25), (0.5, 1.6), (0.36, 1.5), (0, 1.4)], 'fer', 0x4A4C52, 8)
        o.tournage([(0.36, 1.45), (0.4, 1.75), (0.18, 2.1), (0, 2.5)], 'uni', 0xFF9A3C, 7, eclat=1.0)
        foyer(o, (0, 1.9, 0))
    finir(o, 11000, mousse=0.2)


def cascade():
    """Viscomtat : l'eau saute du rocher depuis toujours et n'a jamais touché le fond de la bouteille d'un bûcheron."""
    o = Nature('monument-cascade', 307)
    blond = 0xC9C6A6
    for i, (x, z, l, h, p) in enumerate(((0.0, -2.6, 4.6, 8.6, 2.8), (-2.7, -2.0, 3.6, 7.2, 3.0), (2.8, -2.0, 3.4, 7.9, 2.9), (-3.6, -0.3, 2.4, 4.6, 2.6), (3.7, -0.2, 2.3, 5.2, 2.6), (-1.35, -1.25, 1.7, 5.6, 1.6), (1.55, -1.2, 1.6, 6.3, 1.6), (-3.5, 1.7, 1.8, 2.2, 1.8), (3.6, 1.8, 1.8, 2.6, 1.8))):
        o.roche(l, h, p, i + 70, 2, hexa(blond) * (0.86 + 0.07 * (i % 4)), (x, 0, z), i * 47 % 40 - 20, 13, doux=0.2)
    o.roche(2.2, 3.1, 1.7, 90, 2, hexa(blond) * 0.95, (0.1, 0, -0.5), 10, 12)
    # deux sauts : le grand, puis le bond sur le bloc du milieu
    def lache(u, v):
        # les bords se déchirent en tombant : une cascade n'est pas un ruban
        return (u - 0.5) * (1 + 0.1 * sin(v * 11 + u * 4) + 0.06 * sin(v * 29 + u * 9))

    o.nappe(lambda u, v: (lache(u, v) * (1.5 + 0.9 * v), 8.35 - 5.2 * v ** 1.6, -1.35 + 0.95 * v ** 0.55 + 0.16 * sin(pi * u)), 'eau', 0x9CE8E0, 6, 14, 0, 1.9, 6.0, eclat=0.35)
    o.nappe(lambda u, v: (lache(u, v + 0.3) * (2.1 + 1.3 * v), 3.25 - 3.0 * v ** 1.7, -0.4 + 1.55 * v ** 0.6 + 0.2 * sin(pi * u)), 'eau', 0xA8F0E8, 6, 9, 0, 2.4, 3.6, eclat=0.35)
    o.nappe(lambda u, v: (-1.6 + (u - 0.5) * 0.5, 5.2 - 4.9 * v ** 1.7, -0.45 + 0.6 * v ** 0.6), 'eau', 0xA8F0E8, 2, 8, 0, 0.5, 5.0, eclat=0.35)
    o.bassin(3.0, (0, 0.2, 1.6), 0x3FB7A6, 2.1, 24, 0.12)
    for i in range(11):
        x, z = pol(-140 + 28 * i, 1)
        o.roche(0.45 + 0.2 * (i % 3), 0.3, 0.4, i, 1, 0xFFFFFF, (x * 1.5 * (0.5 + 0.12 * (i % 4)), 0.14, 1.3 + z * 0.35), 0, 30, 'uni', 0, 1, eclat=0.3)
    cailloux(o, 3.35, 2.4, 13, 0.85, blond, (0, 0, 1.6), -112, 112, 5)
    # la forêt s'est installée sur la corniche
    for x, y, z, r, c in ((-2.9, 7.6, -2.3, 1.5, 0x9ABF4E), (2.9, 8.4, -2.4, 1.7, 0x8AB244), (-3.9, 5.0, -0.8, 1.0, 0xA6C85A), (3.9, 5.7, -0.9, 1.05, 0x9ABF4E), (0.4, 9.0, -3.2, 1.3, 0x86AE42)):
        o.tube([(x, y - 1.1, z), (x + 0.1, y - 0.2, z)], [0.2, 0.12], 'ecorce', 0xC8B8A0, 6)
        o.feuillage(r, r * 0.78, r * 0.95, int(62 * r), 0.95, c, 1, (x, y + 0.2, z), ecart=0.3)
    for x, y, z, r in ((-1.9, 5.5, -0.4, 0.55), (2.1, 6.0, -0.5, 0.6), (-0.95, 3.1, 0.4, 0.45), (1.25, 3.0, 0.4, 0.45), (-3.0, 4.2, 0.9, 0.6), (3.1, 4.7, 1.0, 0.6)):
        o.feuillage(r, r * 1.1, r * 0.7, 24, 0.5, 0x7FA83C, 0, (x, y, z))
    for i, (x, z) in enumerate(((-3.2, 3.2), (-2.4, 3.7), (3.3, 3.3), (2.5, 3.8), (-4.2, 2.5), (4.3, 2.7), (0.6, 4.1))):
        fougere(o, (x, 0, z), 0.8, (0x9ABF3A, 0xC07A34)[i % 2])
    # le banc du bûcheron, sa hache et sa gourde au frais
    o.grume(1.8, 0.28, (-1.9, 0.3, 4.2), 14, 0xE8D0B0)
    o.tube([(-1.3, 0.55, 4.15), (-1.05, 1.35, 4.1)], 0.05, 'bois', 0xE0B878, 5)
    o.pave(0.4, 0.26, 0.07, 'fer', 0xA8B0B8, (-1.18, 0.45, 4.13), (0, 0, -16))
    finir(o, 10500, mousse=0.85)


def croix():
    """Les Bois Noirs : elle était là avant les arbres, et les arbres le savent."""
    o = Nature('monument-croix', 308)
    pierre, sombre = 0xC9D2DC, 0x9AA4B2
    for k, (r, h) in enumerate(((4.1, 0.55), (3.2, 0.55), (2.35, 0.6))):
        n = 16 - 3 * k
        for i in range(n):
            a = 360 / n * i
            x, z = pol(a, r - 0.45)
            o.pave(2 * pi * r / n * 0.98, h, 1.05, 'taille' if k else 'roche', hexa(pierre) * (0.8 + 0.09 * ((i * 7 + k) % 4)), (x, k * 0.55, z), a, biseau=0.08)
        o.cylindre(r - 0.8, h - 0.04, 'roche', sombre, n=12, at=(0, k * 0.55, 0))
    o.roche(2.6, 1.5, 2.2, 5, 2, sombre, (0, 1.6, 0), 10, 14)
    with o.repere((0, 2.5, 0), (0, 0, 2.5)):
        # le fût, le nimbe et les bras : la croix des vieux chemins, en plus grand que les vieux chemins
        o.pave(1.45, 8.9, 1.0, 'roche', pierre, biseau=0.14, evase=0.8)
        o.pave(5.4, 1.2, 0.94, 'roche', pierre, (0, 5.3, 0), biseau=0.14)
        for s in (-1, 1):
            o.pave(0.62, 1.75, 1.08, 'roche', pierre, (s * 2.62, 5.02, 0), biseau=0.12)
        o.pave(1.9, 0.55, 1.12, 'roche', pierre, (0, 8.6, 0), biseau=0.12)
        n = 24
        for i in range(n):
            a = 360 / n * (i + 0.5)
            if min(abs((a + 45) % 90 - 45), 99) > 17:
                o.pave(0.52, 0.5, 0.72, 'roche', hexa(pierre) * 0.94, (sin(rad(a)) * 2.05, 5.9 + cos(rad(a)) * 2.05 - 0.25, 0), (0, 0, -a), biseau=0.05)
        # les entrelacs veillent, à peine plus clairs que la nuit
        for x, y, r, s in ((0, 5.9, 0.42, 1), (0, 3.6, 0.36, -1), (0, 2.2, 0.32, 1), (-1.75, 5.9, 0.34, 1), (1.75, 5.9, 0.34, -1), (0, 7.6, 0.34, 1)):
            p = spirale(x, y, r, 1.7, s, 18)
            o.tube([(a, b, 0.52 if abs(x) < 1 else 0.5) for a, b in p], 0.055, 'uni', 0x8FD8FF, 4, eclat=0.55)
        for x, y, z, r in ((-0.6, 0.9, 0.5, 0.6), (0.7, 1.7, 0.3, 0.55), (-2.4, 6.5, 0.1, 0.5), (0.3, 9.2, 0.1, 0.5)):
            o.feuillage(r, r * 1.2, r * 0.7, 26, 0.5, 0x4E6E44, 0, (x, y, z))
    # les cierges des gens d'ici, tous allumés, jamais les mêmes
    for i in range(22):
        a = -78 + 156 * (i / 21)
        k = i % 3
        x, z = pol(a, (3.55, 2.75, 1.95)[k])
        bougie(o, (x, 0.55 * (k + 1), z), 0.36 + 0.2 * ((i * 5) % 4) / 3, 0.12)
    for a in (-55, 0, 55):
        foyer(o, (*pol(a, 3)[:1], 1.4, pol(a, 3)[1]))
    for a in (-38, 38):
        x, z = pol(a, 4.2)
        o.tube([(x, 0, z), (x, 2.3, z), (x * 0.9, 2.6, z * 0.96)], 0.08, 'fer', 0x4A4E58, 6)
        o.lanterne((x * 0.9, 2.6, z * 0.96), 2.3)
    for x, z, h in ((-3.9, -2.4, 4.6), (4.1, -2.1, 5.2), (-2.9, -3.7, 5.8), (3.0, -3.7, 4.4)):
        sapin(o, (x, 0, z), h, 0x4E6E62)
    champignons(o, ((-4.2, 0, 1.6, 0.6), (-4.5, 0, 1.0, 0.45), (4.4, 0, 1.4, 0.55), (4.0, 0, 2.2, 0.4)), 0x6FC8E0)
    finir(o, 9500, mousse=0.7)


def viaduc():
    """Noirétable : trois arches pour enjamber un ruisseau qu'on passe à pied. Le devis était déjà signé."""
    o = Bati('monument-viaduc', 309)
    blond, clef = (1.5, 1.3, 0.94), 0xF2E2BE
    L, H, P = 14.2, 7.4, 2.5
    # le mur percé de trois arches, d'un seul contour
    c = [(-L / 2, 0), (-L / 2, H), (L / 2, H), (L / 2, 0)]
    arches = [(4.55, 1.75), (0.0, 1.95), (-4.55, 1.75)]
    for x, r in arches:
        k = H - 1.15 - r
        c += [(x + r, 0), (x + r, k)] + [(x + r * cos(t), k + r * sin(t)) for t in np.linspace(0, pi, 11)[1:-1]] + [(x - r, k), (x - r, 0)]
    o.prisme(c, P, 'moellon', blond)
    for x, r in arches:
        k = H - 1.15 - r
        for s in (-1, 1):
            for i in range(11):
                a = 180 / 11 * (i + 0.5)
                o.pave(0.5, 0.5 if i != 5 else 0.72, 0.24, 'taille', clef, (x + (r + 0.02) * cos(rad(a)), k + (r + 0.02) * sin(rad(a)), s * (P / 2 + 0.03)), (0, 0, a - 90), biseau=0)
    # les avant-becs, les bandeaux, le parapet
    for x in (-6.7, -2.38, 2.38, 6.7):
        for s in (-1, 1):
            with o.repere((x, 0, s * P / 2), 0 if s > 0 else 180):
                o.pave(0.95, 4.4, 0.95, 'moellon', blond, (0, 0, 0.1), 45, evase=0.9)
                croupe(o, 0.95, 0.95, 0.7, (0, 4.35, 0.1), 45, teinte=(1.3, 1.1, 0.8), nu=1, nv=2, faite=0, debord=0.08, bout=False)
    for s in (-1, 1):
        o.pave(L + 0.3, 0.26, 0.36, 'taille', clef, (0, H - 0.1, s * (P / 2 + 0.06)))
        o.pave(L, 0.75, 0.3, 'moellon', blond, (0, H, s * (P / 2 - 0.1)))
        for i in range(12):
            o.pave(L / 12 * 0.96, 0.18, 0.42, 'taille', clef, ((i + 0.5) * L / 12 - L / 2, H + 0.73, s * (P / 2 - 0.1)))
    o.pave(L, 0.1, P - 0.6, 'galet', 0xE8D8B8, (0, H, 0))
    # la charrette de foin est restée au milieu, le bœuf est rentré seul
    with o.repere((0.4, H + 0.1, 0), 6):
        for x in (-0.75, 0.75):
            for z in (-0.72, 0.72):
                roue(o, 0.5, (x, 0.5, z), 0, 0xB07A44, 6)
        o.pave(2.7, 0.16, 1.2, 'planche', 0xC2935E, (0, 0.62, 0))
        o.tournage([(1.25, 0), (1.4, 0.5), (1.1, 1.2), (0.5, 1.75), (0, 1.9)], 'chaume', 0xFFDC82, 10, (0, 0.75, 0), vif=80)
        o.tube([(0.6, 1.7, 0.4), (1.35, 3.0, 0.7)], 0.05, 'bois', 0xE0B878, 5)
    for x, h in ((-5.9, 1.3), (5.9, 1.3)):
        o.tube([(x, H + 0.8, P / 2 - 0.1), (x, H + 0.8 + h, P / 2 - 0.1)], 0.05, 'fer', 0x4A4C52, 5)
        o.lanterne((x, H + 0.85 + h, P / 2 - 0.1), 1.9)
    # la vigne grimpe, les blés viennent au pied, les coquelicots s'invitent
    for x, y, z, r in ((-2.4, 3.4, 1.5, 0.75), (-2.6, 5.2, 1.35, 0.6), (6.9, 4.2, 1.3, 0.8), (2.5, 2.0, 1.6, 0.6)):
        o.feuillage(r, r * 1.5, r * 0.5, 34, 0.62, 0x86A03C, 0, (x, y, z))
    for i in range(20):
        x = -6.8 + 13.6 * ((i * 0.618) % 1)
        z = (1 if i % 3 else -1) * (2.0 + 0.25 * (i % 4))
        o.feuillage(0.42, 0.5, 0.42, 8, 0.7, (0xF2CC5A, 0xE4B244)[i % 2], 3, (x, 0.42, z), ecart=0.1)
        if i % 3 == 0:
            o.roche(0.2, 0.16, 0.2, i, 1, 0xE0402A, (x + 0.4, 0.7, z + 0.15), 0, 30, 'uni', 0, 1)
    for i, x in enumerate((-4.6, 0.2, 4.4)):
        o.roche(1.0, 0.5, 0.8, i + 20, 1, 0xE2D4B0, (x, 0, 0.6 - i * 0.4), i * 40)
    finir(o, 11500, mousse=0.3)


def chapelle():
    """L'Hermitage : trois cents marches. L'ermite les descend pour le pain et les remonte pour la paix."""
    o = Nature('monument-chapelle', 310)
    mauve = 0xBFB6C6
    # le piton, en trois étages
    for i, (x, z, l, h, p) in enumerate(((0, -0.4, 6.6, 3.6, 5.8), (-0.3, -0.7, 5.0, 5.2, 4.6), (1.9, 0.3, 2.6, 4.4, 2.6), (-2.7, 0.2, 2.8, 3.0, 2.8), (0.2, -0.8, 4.1, 6.1, 4.0))):
        o.roche(l, h, p, i + 110, 2, hexa(mauve) * (0.84 + 0.08 * (i % 3)), (x, 0, z), i * 31, 15, doux=0.2)
    y = 5.75
    o.cylindre(2.15, 0.5, 'taille', 0xD6CCD6, n=14, at=(0.1, y - 0.3, -0.75))
    B = Bati('x')
    B.pile, B.lots, B.foyers, B.portes, B.fumees, B.hasard = o.pile, o.lots, o.foyers, o.portes, o.fumees, o.hasard
    with o.repere((0.1, y + 0.15, -0.75), 12):
        blanc, toit = 0xF6EEE4, (0.86, 0.72, 0.98)
        o.pave(2.3, 2.1, 2.9, 'enduit', blanc, biseau=0.04)
        with o.repere((0, 2.1, 0), 90):
            o.pignon(2.3, 1.6, (1.4, 0, 0), 90, 'enduit', blanc, 0.2)
            o.pignon(2.3, 1.6, (-1.4, 0, 0), -90, 'enduit', blanc, 0.2)
            pans(B, 2.9, 2.3, 1.6, teinte=toit, nu=4, nv=4)
        o.porte(0.8, 1.35, (0, 0, 1.45), teinte=0x7A5A9A)
        o.fenetre(0.5, 0.5, (0, 1.95, 1.45))
        for s in (-1, 1):
            o.fenetre(0.45, 1.05, (s * 1.15, 0.65, 0.3), 90 * s)
        # le clocheton et sa cloche
        with o.repere((0, 3.1, 0.75)):
            for x in (-0.42, 0.42):
                for z in (-0.34, 0.34):
                    o.pave(0.2, 1.35, 0.2, 'taille', 0xE6DCE0, (x, 0, z), biseau=0)
            o.pave(1.15, 0.4, 1.0, 'enduit', blanc, (0, 0, 0))
            o.tournage([(0.3, 0.55), (0.24, 0.68), (0.18, 0.95), (0, 1.05)], 'or', 0xE0A848, 9, vif=60)
            o.tournage([(0.92, 1.3), (0.62, 1.75), (0.3, 2.6), (0.02, 3.6)], 'ardoise', toit, 4, tour=45, vif=10, repete=2)
            croix_pierre(o, 0.8, (0, 3.45, 0), 0, 0.09, OR, 'or')
        o.lanterne((0.75, 1.7, 1.7), 1.5)
    # l'escalier s'enroule autour du piton
    n = 26
    for i in range(n):
        t = i / (n - 1)
        a = -62 + 250 * t
        r = 3.65 - 1.25 * t
        x, z = pol(a, r)
        o.pave(1.15, 0.42, 0.62, 'taille', 0xD0C6CE, (x, 5.35 * t, z - 0.5), a + 90, biseau=0.05)
        if i % 5 == 2:
            x2, z2 = pol(a, r + 0.5)
            o.tube([(x2, 5.35 * t, z2 - 0.5), (x2, 5.35 * t + 1.1, z2 - 0.5)], 0.05, 'bois_sombre', n=5)
            if i % 2 == 0:
                bougie(o, (x2, 5.35 * t + 1.1, z2 - 0.5), 0.16, 0.08)
    # la bruyère a tout pris au pied, un pin a pris le vent
    for i in range(24):
        x, z = pol(137.5 * i, 3.3 + 0.9 * ((i * 0.618) % 1))
        r = 0.5 + 0.2 * (i % 3)
        o.feuillage(r, r * 0.55, r, 15, 0.5, (0xB868A8, 0x9A5AA0, 0xCE80B4)[i % 3], 3, (x, r * 0.35, z), ecart=0.15)
    for x, yy, z, r in ((-1.9, 2.95, 0.9, 0.5), (1.8, 4.3, 0.7, 0.45), (-1.5, 4.9, -0.2, 0.45)):
        o.feuillage(r, r * 0.6, r * 0.8, 16, 0.45, 0xB868A8, 3, (x, yy, z), ecart=0.15)
    o.tube([(-2.7, 2.6, -0.9), (-3.1, 3.8, -0.8), (-3.9, 4.7, -0.6)], [0.24, 0.18, 0.08], 'ecorce', 0xD8A888, 7)
    for x, yy, z, r in ((-4.0, 5.0, -0.6, 1.0), (-3.2, 4.6, -0.9, 0.7)):
        o.feuillage(r, r * 0.42, r * 0.9, 44, 0.75, 0x5E7E4C, 3, (x, yy, z), ecart=0.2)
    finir(o, 10500, mousse=0.35)


def carriere():
    """Vollore : la pierre bleue sort d'ici en cubes. Il en manque un ; il est sur le pied du contremaître."""
    o = Nature('monument-carriere', 311)
    bleu = np.array(hexa(0xB4C6DA))
    t = lambda k: bleu * (0.84 + 0.09 * (k % 4))
    # les gradins en fer à cheval, du plus haut au plus bas
    for g, (h, z, larg) in enumerate(((5.6, -3.5, 9.0), (3.9, -2.1, 9.0), (2.2, -0.8, 9.0))):
        n = 5
        for i in range(n):
            w = larg / n
            hh = h + 0.35 * sin(i * 2.4 + g)
            o.pave(w * 0.99, hh, 1.75, 'roche', t(i + g), (-larg / 2 + w * (i + 0.5), 0, z), 0, biseau=0.1)
    for s in (-1, 1):
        for g, (h, z) in enumerate(((4.4, 0.4), (2.8, 1.7), (1.5, 2.9))):
            o.pave(1.7, h + 0.2 * sin(g + s), 1.35, 'roche', t(g + 1 + s), (s * 3.85, 0, z), 0, biseau=0.1)
    for i, (x, z, l, h) in enumerate(((-3.4, -4.3, 3.2, 6.6), (0.3, -4.5, 3.6, 7.0), (3.6, -4.2, 3.0, 6.2))):
        o.roche(l, h, 2.0, i + 130, 2, t(i), (x, 0, z), i * 20, 12)
    # les traits de scie et les coins de fer dans le front de taille
    for i in range(9):
        o.pave(0.1, 0.55, 0.06, 'fer', 0x5A6470, (-3.6 + i * 0.9, 1.3, 0.1), biseau=0)
    # les blocs débités, prêts à partir
    for i, (x, y, z, c, a) in enumerate(((-2.3, 0, 1.3, 1.25, 8), (-1.05, 0, 1.6, 1.15, -4), (-1.75, 1.2, 1.45, 1.1, 14), (-2.4, 0, 2.9, 1.1, 30), (2.4, 0, 3.6, 0.9, -20), (-0.7, 0, 3.7, 0.75, 40))):
        o.pave(c * 1.25, c, c, 'roche', bleu * (1.12 + 0.08 * (i % 3)), (x, y, z), a, biseau=0.06)
    # la grue à roue d'écureuil : le mât, la flèche, la grande roue où l'on marche sans avancer
    with o.repere((1.5, 0, 1.6), -16):
        for x, z in ((-0.95, -0.95), (0.95, -0.95), (-0.95, 0.95), (0.95, 0.95)):
            o.tube([(x, 0, z), (x * 0.25, 5.2, z * 0.25)], 0.15, 'bois_sombre', 0xE8D4B4, 6)
        o.pave(2.3, 0.2, 0.2, 'bois_sombre', 0xE8D4B4, (0, 0.5, 0.95))
        o.pave(2.3, 0.2, 0.2, 'bois_sombre', 0xE8D4B4, (0, 0.5, -0.95))
        o.pave(0.4, 6.6, 0.4, 'bois', 0xD8A868, (0, 0.4, 0))
        o.tube([(1.5, 5.6, 0), (-1.0, 7.0, 0), (-4.0, 8.6, 0)], [0.26, 0.22, 0.14], 'bois', 0xD8A868, 7)
        o.tube([(0, 5.2, 0), (-2.2, 7.5, 0)], 0.12, 'bois_sombre', 0xE8D4B4, 6)
        for z in (-0.42, 0.42):
            o.tournage([(1.42, z - 0.06), (1.62, z - 0.06), (1.62, z + 0.06), (1.42, z + 0.06), (1.42, z - 0.06)], 'bois', 0xE0B070, 22, (1.05, 3.1, 0.75), (90, 0, 0))
            for i in range(3):
                with o.repere((1.05, 3.1, 0.75 + z), (0, 0, 60 * i)):
                    o.pave(0.11, 3.0, 0.09, 'bois_sombre', 0xE8D4B4, (0, -1.5, 0), biseau=0)
        for i in range(18):
            a = rad(20 * i)
            o.pave(0.3, 0.06, 0.84, 'planche', 0xD8A868, (1.05 + sin(a) * 1.48, 3.1 + cos(a) * 1.48, 0.75), (0, 0, -20 * i), biseau=0)
        # le bloc qui pend, et la poulie
        o.tube([(-3.9, 8.5, 0), (-3.9, 3.6, 0)], 0.04, 'uni', 0xB89868, 5)
        o.tournage([(0, -0.12), (0.3, -0.12), (0.3, 0.12), (0, 0.12)], 'bois_sombre', n=10, at=(-3.9, 8.35, 0), tour=(90, 0, 0))
        o.pave(1.35, 1.0, 1.0, 'roche', bleu * 1.2, (-3.9, 2.2, 0), 14, biseau=0.06)
        for s in (-1, 1):
            o.tube([(-3.9, 3.6, 0), (-3.9 + s * 0.62, 3.2, 0), (-3.9 + s * 0.68, 2.2, 0)], 0.035, 'uni', 0xB89868, 4)
        o.lanterne((-1.2, 6.7, 0.1), 1.8)
    # la gravière, les outils, la soupe
    cailloux(o, 3.4, 1.2, 22, 0.42, 0xC8D4E0, (0, 0, 3.9), -90, 90, 9)
    o.tube([(0.2, 0.05, 2.7), (0.95, 0.9, 2.3)], 0.05, 'bois', 0xE0B878, 5)
    o.pave(0.9, 0.1, 0.1, 'fer', 0x8A929C, (0.95, 0.88, 2.3), 40)
    o.tournage([(0.3, 0.3), (0.42, 0.45), (0.42, 0.75), (0.34, 0.75), (0.3, 0.5), (0, 0.45)], 'fer', 0x3A3C42, 9, (3.0, 0, 4.4))
    o.tournage([(0.3, 0), (0.12, 0.2), (0, 0.42)], 'uni', 0xFF9A3C, 7, (3.0, 0, 4.4), eclat=1.0)
    foyer(o, (3.0, 0.4, 4.4))
    finir(o, 9000, mousse=0.08, crasse=0.2)


def menhirs():
    """La Renaudie : ils dansaient, l'aube les a pris. Le plus petit était en train de rire."""
    o = Nature('monument-menhirs', 312)
    gris = 0xF0EAD8
    o.nappe(lambda u, v: ((4.5 + 0.35 * sin(10 * pi * u) + 0.2 * sin(26 * pi * u)) * v * cos(2 * pi * u), 0.24 - 0.5 * v ** 6, -(4.5 + 0.35 * sin(10 * pi * u) + 0.2 * sin(26 * pi * u)) * v * sin(2 * pi * u)), 'chaume', 0x9CC468, 40, 4, 0, 14, 2.4)
    n = 9
    for i in range(n):
        a = 360 / n * i + 18
        x, z = pol(a, 3.55)
        h = (4.4, 5.3, 4.0, 5.8, 6.4, 6.0, 5.2, 4.3, 3.0)[i]
        with o.repere((x, 0, z), (0, a, (-1) ** i * (3 + i % 4))):
            menhir(o, 1.95 + 0.2 * (i % 3), h, 1.2, 150 + i, hexa(gris) * (0.88 + 0.07 * (i % 3)), detail=2)
            effiler(o, 0.34)
            graver(o, [spirale(0, h * 0.62, 0.36, 1.8, (-1) ** i, 18)], 0.075, 0xFFE27A, 0.7)
    # deux danseurs se tenaient la main : on les a coiffés d'une table
    x, z = pol(158, 3.5)
    o.roche(4.6, 0.95, 1.5, 171, 2, hexa(gris) * 1.05, (x * 0.98, 5.75, z * 1.0), 158 + 180, 12, enfonce=0)
    # au milieu, la pierre plate, sa coupe et les fleurs de la Saint-Jean
    o.roche(2.4, 0.85, 1.7, 172, 2, hexa(gris) * 1.1, (0, 0, 0), 16, 14)
    o.tournage([(0.12, 0), (0.42, 0.22), (0.5, 0.42), (0.38, 0.36), (0, 0.3)], 'or', OR, 10, (0.1, 0.78, 0))
    o.tournage([(0.36, 0.34), (0.3, 0.6), (0.12, 0.85), (0, 1.15)], 'uni', 0xFFC860, 7, (0.1, 0.78, 0), eclat=1.0)
    foyer(o, (0.1, 1.5, 0))
    # une couronne de fleurs sur le plus petit, un cercle d'herbe foulée
    x, z = pol(360 / n * 8 + 18, 3.55)
    for i in range(9):
        a = 40 * i
        dx, dz = pol(a, 0.62)
        o.roche(0.3, 0.24, 0.3, i, 1, (0xF6D84A, 0xF6F2E4, 0xF2C23A)[i % 3], (x + dx, 2.55 + 0.1 * sin(i), z + dz), 0, 30, 'uni', 0, 1)
    # les genêts, partout où ils ont pu
    for i, (a, r, k) in enumerate(((0, 4.5, 0.8), (42, 4.4, 0.65), (78, 4.6, 0.85), (118, 4.5, 0.7), (200, 4.5, 0.8), (238, 4.6, 0.7), (282, 4.5, 0.9), (322, 4.4, 0.65), (62, 2.3, 0.45), (250, 2.2, 0.45))):
        x, z = pol(a, r)
        o.feuillage(k, k * 0.9, k, 20, 0.6, 0x5E8A44, 3, (x, k * 0.55, z))
        o.feuillage(k * 1.06, k * 0.95, k * 1.06, 26, 0.42, 0xF6CE34, 1, (x, k * 0.68, z), ecart=0.06)
    for i in range(10):
        x, z = pol(i * 36 + 9, 2.7)
        fougere(o, (x, 0, z), 0.5, 0x6FA24E, 7)
    finir(o, 9000, mousse=0.5)


def porte():
    """La Grande Chaussée : tout le monde est passé dessous. Le péage est fermé depuis cent ans, on salue quand même."""
    o = Bati('monument-porte', 313)
    ocre, clef, toit = (1.5, 1.2, 0.82), 0xF0DCB4, (1.25, 0.82, 0.56)
    for i in range(18):
        o.pave(0.95, 0.16, 0.95, 'taille', hexa(0xD8C8A4) * (0.9 + 0.06 * (i % 4)), (-1.0 + 1.0 * (i % 3), -0.05, -2.6 + 1.0 * (i // 3) + 0.2 * (i % 2)), 3 * (i % 5), biseau=0.05)
    for s in (-1, 1):
        with o.repere((s * 2.85, 0, 0)):
            corps(o, 2.9, 7.2, 3.3, teinte=ocre, chaine=clef, nc=9, evase=0.95)
            o.pave(3.1, 0.26, 3.5, 'taille', clef, (0, 4.2, 0))
            merlons(o, 2.75, 3.1, (0, 7.2, 0), ocre, 3, 3, chaine=clef)
            croupe(o, 2.7, 3.0, 2.6, (0, 7.55, 0), teinte=toit, matiere='tuile', nu=3, nv=4, faite=0)
            o.fenetre(0.7, 1.4, (0, 5.1, 1.6))
            o.banniere(1.15, 2.6, (0, 4.05, 1.72), 0, 0xC4853A if s < 0 else 0x8A6A4A)
            fanion(o, (0, 10.1, 0), 1.2, 1.6, 0xC4853A if s < 0 else 0x8A6A4A)
    # l'arche et sa galerie
    r, H = 1.42, 6.1
    k = 3.0
    c = [(-r, 0), (-r - 0.1, 0), (-r - 0.1, H), (r + 0.1, H), (r + 0.1, 0), (r, 0), (r, k)] + [(r * cos(t), k + r * sin(t)) for t in np.linspace(0, pi, 11)[1:-1]] + [(-r, k)]
    o.prisme(c, 2.4, 'moellon', ocre)
    for z in (-1.22, 1.22):
        for i in range(11):
            a = 180 / 11 * (i + 0.5)
            o.pave(0.42, 0.5 if i != 5 else 0.8, 0.26, 'taille', clef, (r * cos(rad(a)), k + r * sin(rad(a)), z), (0, 0, a - 90), biseau=0)
    o.pave(3.1, 1.5, 2.7, 'planche', 0xC2935E, (0, H, 0))
    for x in (-0.8, 0.8):
        o.fenetre(0.6, 0.85, (x, H + 0.3, 1.35), arche=False, cadre='bois_sombre')
    pans(o, 3.0, 2.7, 1.5, (0, H + 1.5, 0), matiere='tuile', teinte=toit, nu=4, nv=4)
    # l'écu au-dessus de la clef, la herse relevée, les lanternes
    o.prisme([(-0.5, 0.65), (0.5, 0.65), (0.5, 0.05), (0, -0.6), (-0.5, 0.05)], 0.16, 'or', OR, (0, 5.45, 1.32))
    o.prisme([(-0.36, 0.5), (0.36, 0.5), (0.36, 0.08), (0, -0.4), (-0.36, 0.08)], 0.2, 'uni', 0xA52330, (0, 5.45, 1.34))
    for i in range(5):
        o.pave(0.1, 0.8, 0.1, 'fer', 0x4A4C52, (-1.0 + 0.5 * i, 3.45 + (0.0 if i in (0, 4) else 0.4), 0.9), biseau=0)
    for s in (-1, 1):
        o.lanterne((s * 1.75, 3.3, 1.95), 2.0)
        o.pave(0.08, 0.08, 0.6, 'fer', 0x4A4C52, (s * 1.75, 3.3, 1.7), biseau=0)
    # la borne des lieues et la malle qui attend toujours la diligence
    o.tournage([(0.55, 0), (0.5, 0.2), (0.42, 0.25), (0.42, 1.7), (0.3, 2.0), (0, 2.1)], 'taille', clef, 12, (-3.6, 0, 3.3))
    o.tournage([(0.45, 1.1), (0.45, 1.3)], 'uni', 0xB4442E, 12, (-3.6, 0, 3.3))
    o.pave(1.2, 0.6, 0.7, 'planche', 0x9A6238, (3.3, 0, 2.9), 12)
    o.tonneau((2.4, 0, 2.7), 1.0)
    o.sac((4.1, 0, 2.6), 0.75)
    for x, z, q in ((-4.4, 1.9, 0.6), (4.5, 1.4, 0.55), (-2.4, 2.4, 0.4), (4.3, -2.0, 0.7), (-4.3, -2.0, 0.7)):
        o.buisson((x, 0, z), q, 0x8A9A48)
    finir(o, 10500, mousse=0.15, crasse=0.5)


MONUMENTS = {'cairn': cairn, 'moulin': moulin, 'clocher': clocher, 'chene': chene, 'tour': tour_guet, 'cascade': cascade, 'croix': croix, 'viaduc': viaduc, 'chapelle': chapelle, 'carriere': carriere, 'menhirs': menhirs, 'porte': porte}

if __name__ == '__main__':
    for nom in sys.argv[1:] or MONUMENTS:
        MONUMENTS[nom]()
