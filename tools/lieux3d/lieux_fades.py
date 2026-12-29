"""La Cour des Fades sur la carte : cinq enceintes, le donjon, le palais de la Cascade et le repaire.

    python tools/lieux3d/lieux_fades.py [nom …]

Même tracé, même échelle et mêmes règles que `lieux_cites.py`. La signature du clan : pierre sombre,
toits de cuivre creusés en cloche, eau qui tombe et qui luit, tentures violettes, champignons et améthystes.
"""
import math
import sys

import numpy as np

from atelier import MATIERES, OR, hexa, trianguler
from dessous import cepe, pointe
from lieux_cites import COINS, TRACE, pan_de, pave_rond
from lieux_villes import Ouvrage, corps, croupe, epi, fanion, pol

NUIT, CLAIRE = (0.5, 0.53, 0.76), (0.84, 0.84, 1.06)
CUIVRE, LAITON = (1.95, 0.56, 0.22), 0xE0A060
VIOLET, LILAS, AMETHYSTE = 0x6A3A8E, 0x9A78BE, 0x9A5AE0
EAU, ECUME = 0x3C9AD8, 0x7CC4EE
cos, sin, rad = math.cos, math.sin, math.radians


# ── le vocabulaire du clan ───────────────────────────────────────────────────

def cloche(o, r, h, at, n=9, teinte=CUIVRE, pointu=1.0):
    """Un toit qui se creuse comme une robe : évasé en bas, effilé en haut, l'épi d'or au bout."""
    x, y, z = at
    o.tournage([(r * 0.82, -0.02), (r * 1.06, 0.02), (r * 0.8, h * 0.13), (r * 0.5, h * 0.32), (r * 0.27, h * 0.56), (r * 0.11, h * 0.82), (0.02, h)], 'ardoise', teinte, n, (x, y, z), vif=55, repete=max(2, round(2.4 * r)))
    epi(o, (x, y + h - 0.02, z), pointu)
    return o


def vitrail(o, l, h, at, tour=0, teinte=0xB07AF0, cadre=0.12, eclat=0.75):
    """Une baie en arc brisé où veille une lueur mauve."""
    c = lambda l, h, y0=0: [(-l / 2, y0), (l / 2, y0), (l / 2, h - l * 0.95), (l * 0.32, h - l * 0.36), (0, h), (-l * 0.32, h - l * 0.36), (-l / 2, h - l * 0.95)]
    with o.repere(at, tour):
        o.prisme(c(l + cadre * 2, h + cadre * 1.5, -cadre), 0.18, 'taille', LAITON)
        q = np.array(c(l, h))
        o.ajouter([(x, y, 0.11) for x, y in q], [(0, 0, 1)] * len(q), q / 0.9, trianguler(q), 'uni', teinte, eclat)
        o.pave(0.06, h * 0.9, 0.06, 'bois_sombre', at=(0, 0, 0.11), biseau=0)
    return o


def aiguille(o, at, h, tour=(0, 0, 0), teinte=AMETHYSTE, eclat=0.4):
    with o.repere(at, tour):
        o.tournage([(h * 0.13, -0.05), (h * 0.17, h * 0.62), (0, h)], 'uni', teinte, 6, vif=10, eclat=eclat)


def amethystes(o, at, h, n=5, graine=0, vers=0):
    """Un bouquet d'améthystes, couché du côté `vers`."""
    g = np.random.default_rng(graine)
    x, y, z = at
    aiguille(o, at, h, (g.uniform(2, 10), vers, 0))
    for i in range(n - 1):
        a = vers + (i - (n - 2) / 2) * 52
        q, w = pol(a, h * 0.15)
        aiguille(o, (x + q, y, z + w), h * g.uniform(0.45, 0.78), (g.uniform(18, 38), a, 0), hexa(AMETHYSTE) * g.uniform(0.8, 1.2))


def nuage(o, at, r, n=5, graine=0):
    """L'écume au pied d'une chute."""
    g = np.random.default_rng(graine)
    for i in range(n):
        x, z = pol(360 / n * i, r * g.uniform(0.3, 0.8))
        o.roche(r * 0.7, r * 0.3, r * 0.6, i, 1, 0xDCEFFA, (at[0] + x, at[1], at[2] + z), i * 40, 30, 'uni', 0, 1, eclat=0.05)


def chute(o, l, y0, y1, z0, z1, at=(0, 0, 0), tour=0, nv=6):
    """Une nappe d'eau de (y0, z0) à (y1, z1) : elle file à plat, puis tombe."""
    o.nappe(lambda u, v: ((u - 0.5) * l * (1 + 0.18 * v), y0 + (y1 - y0) * v ** 1.7, z0 + (z1 - z0) * v ** 0.55), 'eau', ECUME, 3, nv, 0, l, y0 - y1, eclat=0.2, at=at, tour=tour)


def tenture(o, l, h, at, tour=0):
    return o.banniere(l, h, at, tour, teinte=VIOLET)


# ── les enceintes ────────────────────────────────────────────────────────────

def enceinte_1():
    """La haie de pierre : des stalagmites serrées, des cordes à linge entre elles, deux cèpes pour portiers."""
    o = Ouvrage('fades-enceinte-1', 181)
    g = np.random.default_rng(4)
    for k, (a, b) in enumerate(zip(TRACE, TRACE[1:])):
        (mx, mz), t, L = pan_de(a, b)
        n = round(L / 0.62)
        for i in range(n):
            u = (i + 0.5) / n
            x, z = a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u
            h = g.uniform(1.15, 1.75) + (0.35 if i % 3 == 1 else 0)
            o.tournage([(0.4, -0.2), (0.33, h * 0.34), (0.22, h * 0.68), (0, h)], 'roche', hexa(0x9A94AC) * g.uniform(0.85, 1.15), 5, (x, 0, z), (g.uniform(-5, 5), g.uniform(0, 60), g.uniform(-5, 5)), vif=40)
        with o.repere((mx, 0, mz), t):
            o.pave(L, 0.34, 0.62, 'moellon', NUIT, (0, -0.2, 0), biseau=0)
            o.tube([(-L / 2, 1.22, 0.3), (0, 1.02, 0.42), (L / 2, 1.22, 0.3)], 0.045, 'bois', 0xF0DCB0, 4)
            for j in range(max(1, round(L / 1.5))):
                x = ((j + 0.5) / max(1, round(L / 1.5)) - 0.5) * L
                o.nappe(lambda u, v, x=x: (x + (u - 0.5) * 0.7, 1.12 - 0.78 * v, 0.46 + 0.05 * sin(u * 5 + v * 4)), 'etoffe', VIOLET if (j + k) % 2 else 0xF2EAF6, 3, 2, 0, 0.7, 0.8, souple=lambda u, v: v * 0.6)
    for i, (x, z) in enumerate(COINS):
        pointe(o, (x, 0, z), 2.5, 0.52, 0xA49EB8, 0, i, 7)
        amethystes(o, (x * 1.09, 0, z * 1.09), 0.95, 3, i, math.degrees(math.atan2(x, z)))
    for s in (-1, 1):
        cepe(o, (s * 1.5, 0, 5.0), 2.9, 0.98, LILAS, s * 8, 0.75, 0xB884FF, 0xEFE4F2, 12)
        o.lanterne((s * 0.98, 1.35, 5.42), 1.5)
    o.porte(1.35, 1.6, (0, 0.05, 5.02), cadre='taille', teinte_cadre=0xB8B0C6, teinte=0x8A5A4A)
    o.finir(budget=4300, decoupe=6, mousse=0.35)


def courtine(o, L, H, ep=0.72):
    """Un pan de mur sombre : ses arcades aveugles où l'eau luit, son bandeau de cuivre, ses merlons en ogive."""
    o.pave(L + ep * 0.55, H + 0.2, ep, 'moellon', NUIT, (0, -0.2, 0), biseau=0.05)
    o.pave(L + ep * 0.5, 0.17, ep + 0.24, 'taille', LAITON, (0, H - 0.14, 0.03), biseau=0)
    n = max(2, round(L / 1.05))
    for i in range(n):
        x = ((i + 0.5) / n - 0.5) * L
        w = L / n * 0.6
        o.prisme([(-w / 2, 0), (w / 2, 0), (w / 2, 0.34), (0, 0.78), (-w / 2, 0.34)], 0.3, 'moellon', CLAIRE, (x, H, ep / 2 - 0.02))
    return o


def enceinte_2():
    """Le rempart : la courtine sombre et la porte d'eau, dont le rideau ne s'ouvre qu'aux invités."""
    o = Ouvrage('fades-enceinte-2', 182)
    pave_rond(o, 5.3, 0.16, (0.62, 0.62, 0.8))
    H = 1.8
    for a, b in zip(TRACE, TRACE[1:]):
        (mx, mz), t, L = pan_de(a, b)
        with o.repere((mx, 0, mz), t):
            courtine(o, L, H)
            o.pave(L, 0.46, 0.22, 'moellon', CLAIRE, (0, -0.2, 0.42), biseau=0)
            for x in (-0.25, 0.25) if L > 3 else (0,):
                vitrail(o, 0.34, 0.82, (x * L, 0.5, 0.36), teinte=0x74B8FF, cadre=0.09, eclat=0.6)
    for i, (x, z) in enumerate(COINS):
        o.tournage([(1.0, -0.2), (0.92, 0.3), (0.8, 0.7), (0.78, H + 0.1), (0.98, H + 0.38), (0.98, H + 0.62), (0, H + 0.62)], 'moellon', NUIT, 9, (x, 0, z), vif=45)
        o.tournage([(1.02, H + 0.3), (1.02, H + 0.46)], 'taille', LAITON, 9, (x, 0, z))
    # le châtelet : deux tourelles, l'arc de cuivre, l'eau qui tombe au fond du passage
    for s in (-1, 1):
        o.tournage([(0.92, -0.2), (0.84, 0.35), (0.72, 0.8), (0.7, 2.75), (0.88, 2.98), (0.88, 3.2), (0, 3.2)], 'moellon', NUIT, 10, (s * 1.42, 0, 5.0), vif=45)
        vitrail(o, 0.32, 0.85, (s * 1.42, 1.65, 5.7))
        o.lanterne((s * 0.86, 1.72, 5.62), 1.5)
    o.prisme([(-0.95, 2.6), (-0.95, 1.2)] + [(0.66 * cos(q), 1.2 + 0.72 * sin(q)) for q in np.linspace(math.pi, 0, 7)] + [(0.95, 1.2), (0.95, 2.6)], 0.8, 'moellon', CLAIRE, (0, 0, 5.05))
    o.pave(2.0, 0.18, 1.0, 'taille', LAITON, (0, 2.55, 5.05), biseau=0)
    o.nappe(lambda u, v: ((u - 0.5) * 1.3, 1.85 - 1.72 * v, 4.95 + 0.16 * v * v), 'eau', ECUME, 3, 4, 0, 1.2, 1.8, eclat=0.2)
    o.bassin(0.82, (0, 0.14, 5.4), EAU, 0.42, 12, 0.5)
    nuage(o, (0, 0.13, 5.18), 0.5, 5, 2)
    amethystes(o, (0, 2.7, 5.1), 0.7, 4, 9)
    o.finir(budget=4700, decoupe=5, mousse=0.35)


def enceinte_3():
    """Les tours : une à chaque angle, sa lanterne mauve, sa grande cloche de cuivre."""
    o = Ouvrage('fades-enceinte-3', 183)
    for x, z in COINS:
        h = 3.0 if z > 0 else 3.4
        k = 1.06
        with o.repere((x * k, 0, z * k), math.degrees(math.atan2(x * 0.6, z))):
            o.tournage([(1.2, -0.2), (1.12, 0.3), (0.92, 0.75), (0.84, h)], 'moellon', NUIT, 9, vif=50)
            o.tournage([(0.84, h - 0.3), (1.16, h), (1.16, h + 0.14), (0, h + 0.14)], 'taille', LAITON, 9, vif=25)
            o.tournage([(0.8, h + 0.1), (0.8, h + 1.0)], 'uni', 0xA070E8, 8, eclat=0.55)
            for i in range(8):
                q, w = pol(45 * i + 22.5, 0.98)
                o.pave(0.17, 1.0, 0.17, 'bois_sombre', 0xE6B98C, (q, h + 0.12, w), 45 * i + 22.5, biseau=0)
            cloche(o, 1.5, 2.5, (0, h + 1.06, 0), 10)
            vitrail(o, 0.32, 0.85, (0, 1.55, 0.88))
    for s in (-1, 1):
        cloche(o, 1.12, 2.1, (s * 1.42, 3.2, 5.0), 9, pointu=0.8)
    o.finir(budget=3000, decoupe=5, mousse=0.25)


def donjon():
    """La tour du Reflet, à part comme les autres donjons : un piton de roche, trois étages de cuivre, une chute."""
    o = Ouvrage('fades-donjon', 186)
    for i, (x, z, l, h) in enumerate(((0, 0, 3.7, 4.0), (-1.1, 0.7, 2.0, 2.9), (1.2, -0.5, 2.1, 3.2), (0.9, 1.1, 1.6, 1.7), (-0.6, -1.2, 2.2, 3.4))):
        o.roche(l, h, l * 0.92, i + 60, 2 if not i else 1, hexa(0xA8A4BA) * (0.9 + 0.06 * (i % 3)), (x, -0.2, z), i * 47, 12)
    for r, y, h, t in ((1.36, 3.2, 1.7, 0.95), (0.98, 5.1, 1.7, 0.85)):
        o.tournage([(r * 1.02, y - 0.6), (r * 0.94, y + h)], 'moellon', NUIT, 10, vif=45)
        o.tournage([(r * 0.94, y + h - 0.24), (r * 1.2, y + h), (r * 1.2, y + h + 0.12), (0, y + h + 0.12)], 'taille', LAITON, 10, vif=25)
        o.tournage([(r * 1.42, y + h + 0.02), (r * 1.12, y + h + t * 0.42), (r * 0.76, y + h + t)], 'ardoise', CUIVRE, 10, vif=55, repete=3)
        for i in range(4):
            x, z = pol(90 * i, r * 0.93)
            vitrail(o, 0.4 if r > 1 else 0.34, 1.0, (x, y + 0.35, z), 90 * i)
    o.tournage([(0.66, 6.8), (0.62, 8.5)], 'moellon', CLAIRE, 9, vif=45)
    cloche(o, 1.16, 3.0, (0, 8.45, 0), 10, pointu=1.4)
    for a in (40, 160, 280):
        x, z = pol(a, 1.42)
        o.tournage([(0.0, 3.7), (0.34, 4.3), (0.34, 5.5)], 'moellon', CLAIRE, 7, (x, 0, z), vif=50)
        cloche(o, 0.52, 1.3, (x, 5.45, z), 7, pointu=0.6)
    chute(o, 0.72, 3.5, 0.35, 1.32, 2.15, tour=0, nv=6)
    nuage(o, (0, 0.1, 2.05), 0.55, 5, 3)
    amethystes(o, (1.75, 0.5, 0.95), 1.25, 4, 5, 60)
    amethystes(o, (-1.8, 0.9, 0.6), 1.0, 3, 6, -70)
    tenture(o, 0.8, 1.9, (0, 7.9, 0.68))
    o.finir(budget=2600, decoupe=6, mousse=0.35)


def enceinte_4():
    """La citadelle, autour de son donjon : la seconde tour grandit, un aqueduc de cuivre les joint et goutte."""
    o = Ouvrage('fades-enceinte-4', 184)
    with o.repere((4.35, 0, -4.4)):
        o.tournage([(1.5, -0.2), (1.42, 0.4), (1.2, 0.9), (1.1, 4.4), (1.42, 4.75), (1.42, 5.0), (0, 5.0)], 'moellon', NUIT, 11, vif=45)
        o.tournage([(1.47, 4.7), (1.47, 4.9)], 'taille', LAITON, 11)
        o.tournage([(1.0, 4.95), (1.0, 6.0)], 'uni', 0xA070E8, 8, eclat=0.55)
        for i in range(8):
            x, z = pol(45 * i + 22.5, 1.2)
            o.pave(0.2, 1.1, 0.2, 'bois_sombre', 0xE6B98C, (x, 4.95, z), 45 * i + 22.5, biseau=0)
        cloche(o, 1.85, 3.2, (0, 6.0, 0), 11, pointu=1.3)
        for a in (-20, -80):
            x, z = pol(a, 1.15)
            vitrail(o, 0.4, 1.1, (x, 2.9, z), a)
    # l'aqueduc : ses piles, son auge de cuivre, l'eau qui y court et qui en tombe
    for i in range(3):
        x = -1.9 + 1.95 * i
        o.pave(0.42, 4.0, 0.6, 'moellon', NUIT, (x, -0.2, -4.2), biseau=0)
        o.prisme([(-0.95, 0.62), (-0.95, 0.0)] + [(0.76 * cos(q), 0.0 + 0.5 * sin(q)) for q in np.linspace(math.pi, 0, 6)] + [(0.95, 0.0), (0.95, 0.62)], 0.5, 'moellon', CLAIRE, (x + 0.975, 3.2, -4.2)) if i < 2 else None
    for z in (-3.86, -4.54):
        o.pave(6.4, 0.42, 0.1, 'taille', LAITON, (0.35, 3.8, z), biseau=0)
    o.nappe(lambda u, v: (-2.8 + 6.3 * v, 4.06, -4.2 + (0.5 - u) * 0.6), 'eau', EAU, 1, 6, 0, 0.6, 6, eclat=0.5)
    for x in (-0.9, 1.0):
        o.nappe(lambda u, v, x=x: (x + (u - 0.5) * 0.4, 4.0 - 3.7 * v ** 1.6, -3.82 + 0.5 * v ** 0.6), 'eau', ECUME, 2, 5, 0, 0.4, 3.6, eclat=0.2)
    # le pied des murs se peuple : cèpes et améthystes, jamais devant la porte
    for x, z, h in ((-3.4, 5.35, 1.5), (3.3, 5.45, 1.2), (-6.05, 1.5, 1.6), (6.0, 2.3, 1.35), (6.1, -1.7, 1.7), (-6.0, -2.1, 1.25)):
        cepe(o, (x, 0, z), h, h * 0.46, LILAS, 0, 0.8, 0xB884FF, 0xEFE4F2, 9)
        cepe(o, (x * 1.02 + 0.5, 0, z + 0.32), h * 0.5, h * 0.25, 0xB294D0, 0, 0.8, 0xB884FF, 0xEFE4F2, 7)
    for i, (x, z) in enumerate(((-4.9, 4.65), (4.9, 4.7), (-6.3, -0.2), (6.35, 0.3))):
        amethystes(o, (x, 0, z), 1.25, 4, i + 20, math.degrees(math.atan2(x, z)))
    o.finir(budget=3900, decoupe=5, mousse=0.35)


def enceinte_5():
    """Le château du Reflet : la douve bleue où tout se dédouble, les galeries de cuivre, les flèches d'or."""
    o = Ouvrage('fades-enceinte-5', 185)
    n = 26
    rr = lambda a: 1 / math.sqrt((sin(rad(a)) / 6.55) ** 2 + (cos(rad(a)) / (6.3 if cos(rad(a)) > 0 else 5.9)) ** 2)
    for i in range(n):
        a0, a1 = 360 / n * i, 360 / n * (i + 1)
        P = []
        for a in (a0, a1):
            for d in (-0.95, 0.75):
                x, z = pol(a, rr(a) + d)
                P.append((x, 0.16, z))
        o.ajouter(P, [(0, 1, 0)] * 4, [(x, z) for x, _, z in P], [(0, 1, 3), (0, 3, 2)], 'eau', EAU, 0.5)
        if i % 2 or abs(a0 - 180) > 150:
            continue
        x, z = pol(a0, rr(a0) + 0.85)
        o.roche(1.1, 0.5, 0.65, i, 0, 0x9C97AE, (x, 0, z), a0, facettes=10)
    # le pont : des dalles claires, deux lampadaires serrés contre la porte
    for i in range(7):
        o.pave(1.6, 0.14, 0.27, 'taille', 0xD8D0E0, (0, 0.24 + 0.2 * sin(math.pi * (i + 0.5) / 7), 5.55 + i * 0.29), biseau=0)
    for s in (-1, 1):
        o.pave(0.14, 1.7, 0.14, 'bois_sombre', at=(s * 1.25, -0.1, 6.05), biseau=0)
        o.lanterne((s * 1.25, 1.75, 6.2), 1.7)
    # les tours de devant versent dans la douve
    for x, z in (COINS[0], COINS[5]):
        with o.repere((x * 1.06, 0, z * 1.06), math.degrees(math.atan2(x, z))):
            chute(o, 0.66, 2.15, 0.12, 0.95, 1.7)
            o.pave(0.95, 0.24, 0.6, 'taille', LAITON, (0, 2.02, 0.92), biseau=0)
            nuage(o, (0, 0.14, 1.66), 0.45, 4, 4)
    # sur chaque mur, la galerie : un toit de cuivre sur des arcs, la tenture violette dessous
    for i, (a, b) in enumerate(zip(TRACE, TRACE[1:])):
        (mx, mz), t, L = pan_de(a, b)
        l = L - (1.5 if 0 < i < 6 else 0.9)
        dx = 0 if 0 < i < 6 else (-0.25 if (i == 0) == (cos(rad(t)) > 0) else 0.25)
        with o.repere((mx, 0, mz), t):
            k = max(2, round(l / 0.95))
            for j in range(k + 1):
                o.pave(0.15, 0.95, 0.15, 'bois_sombre', 0xE6B98C, (dx + (j / k - 0.5) * l, 1.8, 0.42), biseau=0)
            o.pave(l + 0.1, 0.14, 0.18, 'taille', LAITON, (dx, 2.66, 0.42), biseau=0)
            for s in (-1, 1):
                o.nappe(lambda u, v, s=s: ((u - 0.5) * (l + 0.4) * s, 3.45 - 0.72 * v ** 0.72, v * 0.78 * s), 'ardoise', CUIVRE, 2, 3, 0.1, l, 1.1, at=(dx, 0, 0.05))
            o.pave(l + 0.44, 0.14, 0.14, 'or', OR, (dx, 3.44, 0.05), (45, 0, 0), biseau=0)
            if i != 3:
                for q in (-0.5, 0.5) if L > 4 else (0,):
                    tenture(o, 0.6, 1.25, (dx + q * l * 0.6, 1.72, 0.52))
    for x, z in COINS:
        if (x, z) in (COINS[2], COINS[3]):
            continue
        h = 3.0 if z > 0 else 3.4
        o.tournage([(1.56, h + 1.0), (1.64, h + 1.06), (1.6, h + 1.18), (1.44, h + 1.2)], 'or', OR, 10, (x * 1.06, 0, z * 1.06), vif=20)
        fanion(o, (x * 1.06, h + 3.9, z * 1.06), 0.9, 1.5, VIOLET)
    fanion(o, (4.35, 9.5, -4.4), 1.1, 1.9, VIOLET)
    o.finir(budget=5600, decoupe=6, mousse=0.25)


# ── ce qui se dresse dedans ──────────────────────────────────────────────────

def capitole():
    """Le palais de la Cascade : une volée de tours qui monte avec la roche, et l'eau qui en descend l'escalier."""
    o = Ouvrage('fades-capitole', 121)
    g = np.random.default_rng(12)
    Y = 0.9
    o.tournage([(5.2, -0.2), (4.9, 0.35), (4.3, Y - 0.1), (0, Y)], 'roche', 0x8E8AA2, 20, vif=80)
    # l'éperon : il part bas à gauche, il culmine derrière
    for i, (x, z, l, h) in enumerate(((0.4, -2.3, 4.4, 5.0), (-1.9, -2.0, 3.0, 3.6), (2.6, -1.7, 3.2, 3.8), (-3.4, -0.9, 2.3, 2.2), (3.8, -0.3, 2.2, 2.2), (1.2, -0.9, 2.4, 3.5), (-1.1, -0.7, 2.2, 2.7), (2.5, 0.4, 2.0, 1.9), (-2.4, 0.4, 1.8, 1.7))):
        o.roche(l, h, l * 0.86, i + 90, 2 if i < 3 else 1, hexa(0xA6A2B8) * (0.86 + 0.07 * (i % 3)), (x, 0.3, z), i * 53, 13)
    for i in range(18):
        a = 20 * i + g.uniform(-5, 5)
        if a < 34 or a > 332:
            continue
        x, z = pol(a, g.uniform(4.6, 5.0))
        o.roche(g.uniform(0.9, 1.5), g.uniform(0.6, 1.1), g.uniform(0.8, 1.2), i, 1, 0x9A96AC, (x, 0, z), a)
    # le grand corps gothique, en haut
    with o.repere((0.35, 4.6, -2.0)):
        corps(o, 2.5, 2.3, 1.9, teinte=NUIT, chaine=0xE0B488, nc=6, fond=0.9)
        croupe(o, 1.95, 2.4, 2.5, (0, 2.25, 0), 90, teinte=CUIVRE, faite=1.3, cambre=0.16, nu=3, nv=5, arete=LAITON, debord=0.22)
        o.prisme([(-0.95, 0), (0.95, 0), (0.95, 0.35), (0, 2.1), (-0.95, 0.35)], 0.3, 'moellon', CLAIRE, (0, 2.2, 0.92))
        epi(o, (0, 4.25, 0.95), 1.0)
        vitrail(o, 0.8, 2.3, (0, 1.0, 1.02), cadre=0.16, eclat=0.95)
        for s in (-1, 1):
            vitrail(o, 0.42, 1.35, (s * 0.88, 0.6, 0.94))
            vitrail(o, 0.5, 1.3, (s * 1.24, 0.6, 0), 90 * s)
            o.tournage([(0.0, -0.7), (0.38, 0.0), (0.36, 2.9)], 'moellon', CLAIRE, 8, (s * 1.3, 0, 0.95), vif=50)
            cloche(o, 0.62, 1.7, (s * 1.3, 2.85, 0.95), 8, pointu=0.8)
        o.tournage([(0.62, 1.5), (0.58, 5.4), (0.78, 5.65), (0.78, 5.8), (0, 5.8)], 'moellon', NUIT, 9, (-0.55, 0, -0.75), vif=45)
        for a in (0, 72, -72):
            x, z = pol(a, 0.55)
            vitrail(o, 0.3, 0.85, (-0.55 + x, 4.4, -0.75 + z), a, cadre=0.09)
        cloche(o, 1.02, 3.0, (-0.55, 5.75, -0.75), 10, pointu=1.6)
    # les ailes en escalier : à gauche elles descendent vers la porte, à droite elles veillent
    for x, y, z, r, h, H, t in ((-1.75, 3.2, -1.35, 0.74, 2.7, 2.2, 0), (-2.95, 2.2, -0.65, 0.64, 2.3, 1.9, -12), (2.35, 3.3, -1.3, 0.72, 2.5, 2.1, 10), (3.45, 2.0, -0.35, 0.6, 2.1, 1.8, 20)):
        with o.repere((x, y, z), t):
            o.tournage([(r * 1.1, -1.0), (r, 0.2), (r * 0.94, h - 0.2), (r * 1.18, h), (r * 1.18, h + 0.12), (0, h + 0.12)], 'moellon', NUIT, 9, vif=45)
            for a in (0, 60, -60):
                q, w = pol(a, r * 0.96)
                vitrail(o, 0.32, 0.95, (q, h - 1.4, w), a, cadre=0.09)
            cloche(o, r * 1.5, H, (0, h + 0.08, 0), 9, pointu=0.9)
    for (x, y, z, l, t) in ((-2.4, 2.1, -0.75, 1.5, 38), (2.95, 2.2, -0.6, 1.5, -42), (-3.6, 1.1, 0.35, 1.9, 48)):
        with o.repere((x, y, z), t):
            corps(o, l, 1.3, 0.95, teinte=CLAIRE, fond=0.9)
            croupe(o, l, 0.95, 0.85, (0, 1.28, 0), teinte=CUIVRE, cambre=0.12, nu=2, nv=3, arete=LAITON, debord=0.2)
            for q in (-0.28, 0.28):
                vitrail(o, 0.34, 0.85, (q * l, 0.2, 0.48), cadre=0.08)
    # l'eau : elle sort sous la grande rose, saute trois marches et remplit la vasque
    marches = ((4.75, -0.85, 3.45, -0.15, 0.95), (3.4, -0.1, 2.2, 0.75, 1.15), (2.15, 0.8, 1.15, 1.75, 1.4))
    for i, (y0, z0, y1, z1, l) in enumerate(marches):
        for s in (-1, 1):
            o.roche(0.85, y0 - 0.2, 0.95, i * 7 + s + 1, 1, 0xA6A2B8, (0.35 + s * (l / 2 + 0.34), 0.2, z0 + 0.15), i * 30 + s * 20, 11)
        o.pave(l + 0.3, y0 - 0.35, 0.9, 'moellon', CLAIRE, (0.35, 0.2, z0 - 0.3), biseau=0.05)
        o.pave(l + 0.42, 0.14, 1.0, 'taille', LAITON, (0.35, y0 - 0.17, z0 - 0.3), biseau=0)
        chute(o, l, y0, y1, z0 - 0.35, z1 - 0.1, (0.35, 0, 0))
        nuage(o, (0.35, y1 - 0.02, z1 - 0.05), 0.5 + 0.1 * i, 5, i)
    o.tournage([(1.95, 0.2), (1.95, Y + 0.42), (1.68, Y + 0.48), (1.62, Y + 0.1)], 'taille', 0xC8C0D6, 20, (0.35, 0, 2.85), vif=30, repete=5)
    o.tournage([(1.98, Y + 0.34), (2.0, Y + 0.44), (1.86, Y + 0.5)], 'or', OR, 20, (0.35, 0, 2.85), vif=30)
    o.bassin(1.72, (0.35, Y + 0.34, 2.85), EAU, n=20, eclat=0.5)
    # le perron de gauche, qui mène aux ailes
    for i in range(9):
        u = i / 8
        o.pave(1.15, 0.3, 0.46, 'taille', 0xCFC8DA, (-2.35 - 0.75 * sin(u * 2.2), Y + 1.55 * (1 - u) - 0.2, 1.0 + 3.0 * u), -14 + 30 * u, biseau=0.03)
    for x, z in ((-1.55, 3.6), (-3.2, 3.95), (2.6, 3.3)):
        o.pave(0.16, 1.5, 0.16, 'bois_sombre', at=(x, Y - 0.3, z), biseau=0)
        o.lanterne((x, Y + 1.3, z), 1.8)
    # les cèpes géants à droite, leurs petits, et les améthystes
    for x, z, h, r in ((3.35, 2.2, 2.7, 1.25), (4.25, 1.1, 2.0, 0.9), (2.55, 3.05, 1.25, 0.6), (3.95, 3.0, 0.95, 0.46), (-4.2, 1.9, 1.5, 0.7), (-3.9, 2.8, 0.8, 0.4)):
        cepe(o, (x, Y - 0.35, z), h, r, LILAS, 0, 0.8, 0xB884FF, 0xF2E8F4, 13)
    for i, (x, y, z, h, v) in enumerate(((4.4, 0.7, -1.6, 1.6, 90), (-4.4, 0.6, -0.6, 1.4, -80), (1.9, 0.8, 1.5, 0.9, 40), (-1.0, 0.8, 1.6, 0.8, -40), (2.9, 3.4, -2.6, 1.3, 130))):
        amethystes(o, (x, y, z), h, 5, i + 40, v)
    for x, y, z, h in ((-0.55, 7.0, -0.98, 1.6), (1.25, 7.0, -0.98, 1.6)):
        tenture(o, 0.42, h, (x, y - 0.2, z + 0.02))
    fanion(o, (-0.2, 14.0, -2.75), 0.8, 1.5, VIOLET)
    o.finir(budget=14000, mousse=0.45, decoupe=2.0, crasse=0.25)


def repaire():
    """La gueule de la salamandre : la voûte de roche, la braise au fond, les cloches qui préviennent."""
    o = Ouvrage('fades-repaire', 175)
    for i, (x, z, l, h) in enumerate(((0, -0.95, 2.6, 2.3), (-1.15, -0.2, 1.3, 1.7), (1.15, -0.2, 1.3, 1.6), (-1.35, 0.6, 0.85, 0.8), (1.35, 0.6, 0.85, 0.75))):
        o.roche(l, h, l * 0.85, i + 30, 1, 0xA6A2B8, (x, 0, z), i * 41, 11)
    o.roche(2.5, 0.8, 1.3, 77, 1, 0x9A96AC, (0, 1.5, -0.05), 10, 11)
    o.tournage([(1.0, 0), (0, 0.02)], 'uni', 0x1C0E10, 10, (0, 0.55, 0.1), (90, 0, 0))
    o.tournage([(0.62, 0), (0.3, 0.01)], 'uni', 0x8A2A14, 10, (0, 0.28, 0.13), (90, 0, 0), eclat=0.4)
    o.tournage([(0.34, 0), (0, 0.02)], 'uni', 0xFF8A30, 8, (0, 0.2, 0.15), (90, 0, 0), eclat=0.9)
    for x, z, h in ((-0.6, 0.55, 0.2), (0.45, 0.6, 0.16), (0.05, 0.75, 0.22)):
        o.roche(0.42, h, 0.36, int(h * 90), 0, 0xFF9A3C, (x, 0, z), 0, 10, 'uni', eclat=0.7)
    o.tube([(-1.15, 1.75, 0.5), (0, 1.42, 0.72), (1.15, 1.7, 0.5)], 0.05, 'or', OR, 4)
    for x, y in ((-0.62, 1.52), (0, 1.38), (0.62, 1.5)):
        o.tournage([(0.17, -0.34), (0.12, -0.12), (0.05, 0), (0, 0.02)], 'or', OR, 7, (x, y, 0.68), vif=40)
    amethystes(o, (0.55, 2.0, -0.6), 1.35, 5, 3, 40)
    amethystes(o, (-1.4, 0.35, 0.85), 0.7, 4, 4, -30)
    amethystes(o, (1.5, 0.3, 0.9), 0.65, 4, 5, 40)
    o.finir(budget=1500, decoupe=4, mousse=0.4)


TOUS = {
    'fades-enceinte-1': enceinte_1, 'fades-enceinte-2': enceinte_2, 'fades-enceinte-3': enceinte_3, 'fades-enceinte-4': enceinte_4, 'fades-enceinte-5': enceinte_5,
    'fades-donjon': donjon, 'fades-capitole': capitole, 'fades-repaire': repaire,
}

if __name__ == '__main__':
    for nom in sys.argv[1:] or TOUS:
        TOUS[nom]()
