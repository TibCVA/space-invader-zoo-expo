"""En-Bas : les monuments des cinq contrées, les descentes et les remontées, les petits riens et ce qui barre une case.

    python tools/lieux3d/dessous.py [nom …]

Mêmes règles d'échelle que `monuments.py` (neuf mètres), `signes.py` (un mètre cinquante) et `obstacles.py` (rayon 1,15).
Sous terre, ce qui se voit de loin luit : lamelles des cèpes, eau du lavoir, minerai, lave.
"""
import math
import sys

import numpy as np

from atelier import OR, hexa
from lieux_petits import Ouvrage as Nature, bougie, cailloux, fougere, foyer, roue
from lieux_villes import Ouvrage as Bati, pol

sin, cos, rad, pi = math.sin, math.cos, math.radians, math.pi
CALCAIRE, SCHISTE, BASALTE, MINERAI, LAVE = 0xE6DECB, 0x6E747E, 0x5A565C, 0xD8F05A, 0xFF7A28


# ── ce qui pousse et ce qui coule ────────────────────────────────────────────

def cepe(o, at, h, r, chapeau, tour=0, lueur=0.0, lamelles=0xF6E6B8, pied=0xF2E4C8, n=14):
    """Un champignon : le pied ventru, le chapeau bombé, et dessous les lamelles, qui éclairent."""
    with o.repere(at, tour):
        o.tournage([(r * 0.5, -0.02), (r * 0.52, h * 0.1), (r * 0.36, h * 0.36), (r * 0.28, h * 0.6), (r * 0.32, h * 0.74)], 'uni', pied, n, vif=70)
        o.tournage([(r * 0.3, h * 0.7), (r * 0.92, h * 0.64)], 'uni', lamelles, n, vif=70, eclat=lueur)
        o.tournage([(r * 0.92, h * 0.64), (r * 1.02, h * 0.67), (r, h * 0.75), (r * 0.82, h * 0.88), (r * 0.5, h * 0.97), (0, h)], 'uni', chapeau, n, vif=70)


def pointe(o, at, h, r, teinte=CALCAIRE, tour=0, graine=0, n=9, eclat=0.0):
    """Une stalagmite : des bourrelets de plus en plus minces, jamais tout à fait droits."""
    g = np.random.default_rng(graine + 7)
    prof, y = [(r, -0.05)], 0.0
    for k in range(6):
        t = (k + 1) / 6
        prof += [(r * (1 - t) ** 0.8 * g.uniform(0.98, 1.16) + 0.02, h * (t - 0.06)), (r * (1 - t) ** 0.85 * 0.86 + 0.012, h * t)]
    prof.append((0, h * 1.02))
    o.tournage(prof, 'roche', teinte, n, at, tour, vif=60, eclat=eclat)


def cristal(o, at, h, r, teinte, tour=0, eclat=0.45):
    """Une aiguille à six pans, taillée en pointe d'un seul côté."""
    with o.repere(at, tour):
        o.tournage([(r * 0.86, -0.05), (r, h * 0.62), (0, h)], 'uni', teinte, 6, vif=10, eclat=eclat)


def gerbe(o, at, h, teinte, n=6, graine=0, eclat=0.45):
    g = np.random.default_rng(graine + 3)
    cristal(o, at, h, h * 0.17, teinte, (g.uniform(-5, 5), 0, g.uniform(-6, 6)), eclat)
    for i in range(n - 1):
        a = 360 / (n - 1) * i + g.uniform(-14, 14)
        x, z = pol(a, h * 0.16)
        k = h * g.uniform(0.42, 0.78)
        cristal(o, (at[0] + x, at[1], at[2] + z), k, k * 0.18, hexa(teinte) * g.uniform(0.75, 1.15), (cos(rad(a)) * g.uniform(18, 34), 0, -sin(rad(a)) * g.uniform(18, 34)), eclat)


def orgue(o, x, z, h, r=0.62, teinte=BASALTE, k=0):
    """Une colonne de basalte, à six pans, coupée net."""
    with o.repere((x, 0, z), 30 + (k % 3 - 1) * 3):
        o.cylindre(r, h, 'roche', hexa(teinte) * (0.86 + 0.1 * (k % 4)), n=6)
        o.cylindre(r * 0.94, 0.05, 'roche', hexa(teinte) * (1.5 + 0.12 * (k % 3)), n=6, at=(0, h - 0.02, 0))


def drap(o, a, b, h, teinte, phase=0.0, creux=0.12):
    """Un drap sur sa corde, de `a` à `b`, qui remue à peine."""
    a, b = np.array(a, float), np.array(b, float)

    def f(u, v):
        p = a + (b - a) * u
        d = 0.09 * sin(u * 7 + phase) * v
        return (p[0] + d * 0.4, p[1] - creux * sin(pi * u) - h * v, p[2] + d + 0.12 * v * sin(phase))

    o.nappe(f, 'etoffe', teinte, 6, 4, 0, 1.6, 1.4, souple=lambda u, v: v * 0.5)


def perche(o, x, z, h, tour=0):
    o.tube([(x, -0.1, z), (x + 0.04, h, z)], [0.09, 0.06], 'bois_sombre', 0xD8C4A0, 6)
    o.tube([(x - 0.32, h - 0.12, z), (x + 0.36, h - 0.08, z)], 0.05, 'bois_sombre', 0xD8C4A0, 5)


def wagonnet(o, at, tour=0, k=1.0, plein=MINERAI, eclat=0.6):
    """Le wagonnet de la mine, plein à ras bord ; personne ne le pousse."""
    with o.repere(at, tour, k):
        for x in (-0.5, 0.5):
            for z in (-0.46, 0.46):
                o.tournage([(0.08, -0.05), (0.26, -0.05), (0.26, 0.05), (0.08, 0.05)], 'fer', 0x6A6E76, 9, (x, 0.26, z), (90, 0, 0))
        o.pave(1.7, 0.14, 0.7, 'fer', 0x5A5E66, (0, 0.34, 0), biseau=0)
        o.pave(1.45, 0.72, 0.92, 'planche', 0x9A6A3C, (0, 0.46, 0), biseau=0, evase=1.22)
        for x in (-0.62, 0.0, 0.62):
            o.pave(0.1, 0.76, 1.12, 'fer', 0x6A6E76, (x, 0.45, 0), biseau=0, evase=1.06)
        for i in range(8):
            x, z = pol(137.5 * i, 0.16 * math.sqrt(i))
            o.roche(0.5, 0.4, 0.46, i + 60, 1, plein if i % 3 else SCHISTE, (x * 1.3, 1.08 + 0.05 * (i % 3), z), i * 50, 10, 'uni' if i % 3 else 'roche', 0, 0.2, eclat=eclat if i % 3 else 0)


def rails(o, x0, x1, z, pas=0.62):
    n = max(2, round((x1 - x0) / pas))
    for i in range(n):
        o.pave(0.2, 0.09, 1.35, 'bois_sombre', 0xB09878, (x0 + (i + 0.5) * (x1 - x0) / n, 0, z), (0, (i % 3 - 1) * 4, 0), biseau=0)
    for s in (-0.46, 0.46):
        o.pave(x1 - x0, 0.09, 0.08, 'fer', 0x8A8E96, ((x0 + x1) / 2, 0.09, z + s), biseau=0)


# ── les cinq monuments ───────────────────────────────────────────────────────

def lavoir():
    """Le Gour : le grand lavoir des Fades. Ne jamais aider à tordre le linge, elles tordent aussi les bras."""
    o = Bati('monument-lavoir', 601)
    # la margelle ovale, ses pierres à battre penchées vers l'eau, et l'eau qui éclaire
    with o.repere((0, 0, 0.7), 0, (1.18, 1, 0.92)):
        o.tournage([(3.75, -0.1), (3.75, 0.62), (3.3, 0.7), (3.2, 0.3)], 'taille', CALCAIRE, 22, vif=30, repete=9)
    o.bassin(3.75, (0, 0.46, 0.7), 0x3FD8CC, 2.95, 26, 0.5)
    for i in range(9):
        a = -100 + 25 * i
        x, z = pol(a, 1)
        o.pave(1.0, 0.16, 0.85, 'taille', 0xF4EEDF, (x * 4.0, 0.62, 0.7 + z * 3.15), (18, a, 0), biseau=0.03)
    # le rocher d'où tombe la source
    for i, (x, z, l, h, p) in enumerate(((0, -2.9, 3.2, 3.6, 2.2), (-2.5, -2.7, 2.6, 2.6, 2.0), (2.5, -2.8, 2.7, 2.9, 2.0), (0.7, -3.5, 2.6, 4.9, 1.8), (-1.0, -3.4, 2.2, 4.2, 1.6))):
        o.roche(l, h, p, i + 200, 2, hexa(CALCAIRE) * (0.8 + 0.07 * (i % 3)), (x, 0, z), i * 40, 13, doux=0.3)
    o.nappe(lambda u, v: ((u - 0.5) * (1.1 + 0.7 * v), 3.1 - 2.65 * v ** 1.7, -1.95 + 0.95 * v ** 0.55), 'eau', 0xA8FFF2, 4, 8, 0, 1.1, 3.2, eclat=0.6)
    for x, z, h in ((-3.9, -1.9, 2.3), (4.0, -1.8, 2.7), (-4.4, -0.6, 1.2), (4.5, -0.5, 1.4), (3.2, -3.9, 3.4), (-3.2, -3.8, 3.0)):
        pointe(o, (x, 0, z), h, h * 0.24, hexa(CALCAIRE) * 1.05, 0, int(h * 10))
    # le linge des Fades : des draps d'argent, une chemise d'or
    for x, z in ((-3.6, 0.0), (-0.1, -1.05), (3.6, 0.0)):
        perche(o, x, z, 3.6)
    for (a, b, c, ph) in (((-3.4, 3.5, 0.0), (-2.0, 3.36, -0.45), 0xF6FAFF, 0), ((-1.85, 3.36, -0.5), (-0.4, 3.5, -0.98), 0xBFE6F4, 2), ((0.2, 3.5, -0.98), (1.7, 3.36, -0.5), 0xF4C24A, 4), ((1.9, 3.36, -0.45), (3.4, 3.5, 0.0), 0xFFFFFF, 1)):
        drap(o, a, b, 1.55, c, ph)
    # un battoir oublié, un panier, deux lanternes
    o.pave(0.34, 0.09, 0.8, 'or', OR, (1.5, 0.84, 3.7), (0, 24, 6), biseau=0.02)
    o.tube([(1.68, 0.88, 4.05), (1.85, 0.9, 4.45)], 0.06, 'or', OR, 6)
    o.tournage([(0.42, 0), (0.6, 0.5), (0.5, 0.5), (0.4, 0.12)], 'bois', 0xD0A060, 12, (-2.9, 0, 3.7))
    for i, c in enumerate((0xF6FAFF, 0xBFE6F4, 0xF6FAFF)):
        o.roche(0.55, 0.36, 0.5, i, 1, c, (-2.9 + 0.2 * (i - 1), 0.4, 3.7 + 0.12 * (i % 2)), i * 60, 30, 'uni', 0, 0.8)
    for s in (-1, 1):
        o.tube([(s * 4.3, 0, 2.5), (s * 4.3, 2.0, 2.5)], 0.08, 'bois_sombre', n=6)
        o.lanterne((s * 4.3, 2.35, 2.5), 2.0)
    for x, z in ((-4.6, 1.2), (4.7, 1.0), (-1.2, 4.3), (3.6, 3.6)):
        fougere(o, (x, 0, z), 0.8, 0x6FC09A)
    o.finir(budget=9500, decoupe=2.4, mousse=0.7, portee=2.6)


def grand_cepe():
    """La Vaure : un cèpe à trois chambres, bien exposé. Le propriétaire refuse qu'on lui parle d'omelette."""
    o = Bati('monument-cepe', 602)
    n = 22
    o.tournage([(2.5, -0.1), (2.55, 0.7), (2.0, 2.1), (1.55, 3.5), (1.6, 4.4)], 'enduit', 0xF4E6CA, n, vif=70, repete=4)
    o.tournage([(1.5, 4.25), (4.15, 3.75)], 'uni', 0xFFE9A8, n, vif=70, eclat=0.55)
    for i in range(22):
        a = 360 / 22 * i
        (x0, z0), (x1, z1) = pol(a, 1.62), pol(a, 4.05)
        o.tube([(x0, 4.18, z0), (x1, 3.72, z1)], [0.05, 0.03], 'uni', 0xE0B868, 4)
    o.tournage([(4.15, 3.75), (4.5, 3.95), (4.45, 4.5), (3.8, 5.4), (2.6, 6.25), (1.2, 6.7), (0, 6.8)], 'uni', 0x9A4E26, n, vif=70)
    for i in range(16):
        # des taches plus claires, là où l'eau goutte du plafond
        t = 0.16 + 0.72 * ((i * 0.618) % 1)
        x, z = pol(137.5 * i, 4.3 * math.sqrt(t))
        y = 6.8 - 2.55 * t ** 1.55
        o.roche(0.9 - 0.3 * t, 0.2, 0.8 - 0.3 * t, i, 1, 0xC07A40, (x, y - 0.06, z), 137.5 * i, 30, 'uni', 0, 0.9)
    o.porte(1.35, 2.2, (0, 0, 2.32), teinte=0x5E8A4A, marches=2)
    o.fenetre(0.8, 0.95, (-1.35, 2.35, 1.35), -45)
    o.fenetre(0.8, 0.95, (1.35, 2.35, 1.35), 45)
    o.fenetre(0.6, 0.7, (0, 3.1, 1.66))
    o.cheminee(1.5, (1.7, 5.9, -0.9), 0.6)
    o.lanterne((0.95, 2.75, 2.55), 1.9)
    # la famille
    for x, z, h, r, c, l in ((-3.5, 1.6, 2.6, 1.15, 0x7A4AA0, 0xC8A0FF), (3.6, 1.9, 2.1, 0.95, 0xC8622A, 0xFFD890), (-2.7, 3.2, 1.3, 0.62, 0xE0A040, 0xFFE9A8), (3.0, 3.4, 1.1, 0.5, 0x4A90B0, 0x9AF0FF), (-4.0, -1.7, 3.3, 1.2, 0x3E86A8, 0x8AECFF), (4.0, -1.9, 3.0, 1.2, 0x7A4AA0, 0xC8A0FF), (1.7, 3.9, 0.7, 0.36, 0x7A4AA0, 0xC8A0FF)):
        cepe(o, (x, 0, z), h, r, c, 0, 0.8, l, n=12)
    for x, z in ((-1.7, 3.7), (4.3, 0.4), (-4.4, 0.2), (0.6, 4.3)):
        fougere(o, (x, 0, z), 0.85, 0x7FA83A)
    # une échelle et un panier de ramasseur très imprudent
    for s in (-0.22, 0.22):
        o.tube([(-2.3 + s, 0, 2.6), (-2.6 + s, 3.9, 3.6)], 0.05, 'bois', 0xE0B878, 5)
    for i in range(8):
        t = (i + 0.6) / 8.4
        o.pave(0.5, 0.06, 0.09, 'bois', 0xE0B878, (-2.3 - 0.3 * t, 3.9 * t, 2.62 + 1.0 * t), biseau=0)
    o.finir(budget=10500, decoupe=2.4, mousse=0.35, portee=2.6)


def chevalement():
    """Le Filon : le grand chevalement. La roue tourne encore, et personne n'a trouvé qui paie l'électricité."""
    r = Bati('monument-chevalement-roue', 604)
    r.tournage([(1.1, -0.1), (1.28, -0.16), (1.2, 0), (1.28, 0.16), (1.1, 0.1), (1.1, -0.1)], 'fer', 0x9A9EA8, 22, tour=(90, 0, 0))
    for i in range(6):
        with r.repere((0, 0, 0), (0, 0, 30 * i)):
            r.pave(0.09, 2.3, 0.09, 'fer', 0x9A9EA8, (0, -1.15, 0), biseau=0)
    r.tournage([(0, -0.3), (0.2, -0.3), (0.2, 0.3), (0, 0.3)], 'fer', 0x6A6E76, 10, tour=(90, 0, 0))
    r.finir(ao=0, crasse=0, mousse=0, budget=1200)
    o = Bati('monument-chevalement', 603)
    H, bois = 6.4, 0xC8AC84
    for x in (-1, 1):
        for z in (-1, 1):
            o.tube([(x * 1.9, -0.1, -0.4 + z * 1.5), (x * 0.75, H, -0.4 + z * 0.7)], [0.24, 0.2], 'bois_sombre', bois, 7)
    for t in (0.22, 0.5, 0.78):
        a, b, y = 1.9 - 1.15 * t, 1.5 - 0.8 * t, H * t
        for z in (-1, 1):
            o.pave(2 * a + 0.4, 0.22, 0.2, 'bois_sombre', bois, (0, y, -0.4 + z * b), biseau=0)
        for x in (-1, 1):
            o.pave(0.2, 0.22, 2 * b + 0.3, 'bois_sombre', bois, (x * a, y, -0.4), biseau=0)
    for z in (-1, 1):
        for t0, t1 in ((0.0, 0.22), (0.22, 0.5), (0.5, 0.78)):
            a0, a1, b0, b1 = 1.9 - 1.15 * t0, 1.9 - 1.15 * t1, 1.5 - 0.8 * t0, 1.5 - 0.8 * t1
            o.tube([(-a0, H * t0 + 0.1, -0.4 + z * b0), (a1, H * t1, -0.4 + z * b1)], 0.09, 'bois_sombre', bois, 5)
    o.pave(2.3, 0.22, 2.2, 'planche', 0xB08A58, (0, H - 0.05, -0.4))
    # la grande béquille, la roue et son câble, la guérite du guetteur
    for z in (-0.85, 0.05):
        o.tube([(0.7, H + 0.3, z), (4.2, 0, z - 0.2)], [0.18, 0.22], 'bois_sombre', bois, 7)
    for z in (-0.95, 0.15):
        o.pave(0.24, 1.6, 0.24, 'bois_sombre', bois, (0, H + 0.1, z), biseau=0)
    o.mobile('monument-chevalement-roue', (0, H + 1.55, -0.4), 'z', 0.05)
    o.tube([(-1.22, H + 1.5, -0.4), (-1.22, 0.8, -0.4)], 0.045, 'fer', 0x5A5E66, 4)
    o.tube([(1.0, H + 2.2, -0.4), (3.9, 1.7, -0.5)], 0.045, 'fer', 0x5A5E66, 4)
    o.toit(2.6, 1.7, 0.9, (0, H + 1.7, -0.4), 0, 'planche', 0x9A7A50, 0.25, 0.25, 0.14, 0.04, 0.05, nu=4, nv=3)
    # la machinerie sous son appentis
    o.pave(2.0, 1.6, 1.9, 'planche', 0xA88050, (4.0, 0, -0.6))
    o.toit(2.3, 2.2, 0.8, (4.0, 1.6, -0.6), 0, 'planche', 0x8A6A44, 0.25, 0.25, 0.14, 0.05, 0.05, nu=4, nv=3)
    o.fenetre(0.7, 0.7, (4.0, 0.7, 0.36), arche=False, cadre='bois_sombre')
    # le puits, d'où monte la lueur, et le minerai qui déborde
    o.pave(2.4, 0.5, 2.2, 'moellon', 0xB8BCC4, (0, 0, -0.4))
    o.cylindre(0.85, 0.06, 'uni', MINERAI, n=14, at=(0, 0.5, -0.4), eclat=0.85)
    rails(o, -4.6, 2.6, 2.4)
    wagonnet(o, (-0.9, 0.12, 2.4), 0, 1.25)
    wagonnet(o, (-3.5, 0.12, 2.4), 0, 1.25)
    for i, (x, z, l, h) in enumerate(((-3.6, -1.6, 3.0, 3.4), (-4.0, 0.3, 1.8, 1.9), (-2.7, -3.2, 3.4, 4.6), (0.4, -3.6, 3.4, 3.8), (3.0, -3.0, 2.8, 3.0))):
        o.roche(l, h, l * 0.75, i + 220, 2, hexa(SCHISTE) * (0.9 + 0.12 * (i % 3)), (x, 0, z), i * 50, 12, doux=0.15)
    for x, y, z, h, k in ((-3.3, 1.9, -0.7, 1.5, 1), (-2.4, 3.2, -2.2, 1.7, 2), (0.9, 2.6, -2.6, 1.4, 3), (3.4, 0, 2.6, 1.5, 4), (-4.5, 0.6, 1.2, 1.1, 5), (2.6, 1.8, -2.4, 1.2, 6)):
        gerbe(o, (x, y, z), h, MINERAI, 6, k, 0.55)
    o.lanterne((1.35, 2.35, 1.25), 1.9)
    o.finir(budget=10500, decoupe=2.4, mousse=0.1, crasse=0.5, portee=2.6)


def geyser():
    """La Mer : le geyser de Montrond, vu du côté où il prend son élan. Une serviette attend depuis 1883."""
    o = Nature('monument-geyser', 605)
    creme, eau = 0xF0DEB8, 0x52D0E0
    # les vasques, l'une dans l'autre, chacune déborde dans la suivante
    for i, (x, z, r, y) in enumerate(((0, -0.7, 2.5, 1.9), (-2.4, 1.0, 1.75, 1.15), (2.3, 0.9, 1.9, 1.0), (-0.2, 2.5, 1.9, 0.5), (-3.6, 2.7, 1.1, 0.3), (3.3, 2.9, 1.3, 0.25), (-3.5, -1.5, 1.4, 0.8), (3.6, -1.5, 1.3, 0.7))):
        o.tournage([(r * 1.18, -0.1), (r * 1.1, y * 0.5), (r * 1.06, y * 0.9), (r, y + 0.16), (r * 0.9, y + 0.14), (r * 0.86, y - 0.05)], 'taille', hexa(creme) * (0.92 + 0.05 * (i % 3)), 20, (x, 0, z), i * 20, vif=60, repete=4)
        o.bassin(r * 0.88, (x, y + 0.02, z), eau, r * 0.88, 16, 0.45)
    for x, y, z, a, l in ((-1.45, 1.95, 0.75, -40, 1.0), (1.45, 1.95, 0.75, 40, 1.0), (0, 1.95, 1.55, 0, 1.2), (-0.9, 1.15, 2.0, 40, 0.7)):
        with o.repere((x, y, z), a):
            o.nappe(lambda u, v: ((u - 0.5) * l, 0.05 - (y - 0.55) * v ** 1.6, 0.42 * v ** 0.6), 'eau', 0xA8F4FF, 3, 5, 0, 1.0, 1.4, eclat=0.5)
    # le jet : une colonne qui s'ouvre et retombe en corolle
    o.tournage([(0.75, 1.9), (0.5, 3.0), (0.46, 4.6), (0.62, 5.6), (1.15, 6.5), (1.75, 6.75), (2.0, 6.3), (2.05, 5.6)], 'eau', 0xD8FBFF, 14, (0, 0, -0.7), vif=80, repete=3, eclat=0.6)
    for i in range(12):
        x, z = pol(30 * i, 2.0 + 0.25 * (i % 3))
        o.roche(0.3, 0.42, 0.3, i, 1, 0xD8FBFF, (x, 4.6 - 0.55 * (i % 4), z - 0.7), 0, 30, 'uni', 0, 1, eclat=0.6)
    for x, z, h, k in ((-4.2, -2.9, 2.6, 1), (4.3, -2.8, 2.9, 2), (-2.2, -3.7, 3.4, 3), (2.2, -3.8, 3.0, 4)):
        gerbe(o, (x, 0, z), h, 0x5AA8F0, 6, k, 0.4)
    for x, z, h in ((-3.2, -3.3, 2.4), (3.3, -3.4, 2.2), (-4.6, 0.6, 1.4), (4.7, 0.6, 1.6)):
        pointe(o, (x, 0, z), h, h * 0.24, 0xC8BCA8, 0, int(h * 10))
    # la chaise longue, la serviette rayée, le seau
    with o.repere((1.5, 0, 5.1), 200):
        for s in (-0.3, 0.3):
            o.tube([(s, 0.1, -0.7), (s, 0.42, 0.1), (s, 1.05, 0.75)], 0.05, 'bois', 0xE0B878, 5)
        o.nappe(lambda u, v: ((u - 0.5) * 0.6, 0.18 + 0.32 * v + 0.5 * max(0, v - 0.55) * 1.3, -0.7 + 1.45 * v), 'uni', 0xE4483A, 1, 5, 0.03)
        o.nappe(lambda u, v: ((u - 0.5) * 0.2, 0.2 + 0.32 * v + 0.5 * max(0, v - 0.55) * 1.3, -0.7 + 1.45 * v), 'uni', 0xFFFFFF, 1, 5, 0.03)
    o.tournage([(0.16, 0), (0.24, 0.36), (0.18, 0.36), (0.12, 0.06)], 'uni', 0x3E78B8, 10, (2.6, 0, 4.9))
    o.finir(budget=10000, decoupe=2.4, mousse=0.15, portee=2.6)


def orgues():
    """Les Cheminées : les grandes orgues de basalte. Le vent en joue la nuit ; il ne connaît qu'un morceau."""
    o = Nature('monument-orgues', 606)
    pas, k = 1.14, 0
    for j in range(8):
        for i in range(9):
            x, z = (i - 4 + 0.5 * (j % 2)) * pas, -4.2 + j * pas * 0.86
            d = math.hypot(x / 4.6, (z + 3.4) / 4.4)
            coulee = abs(x + 0.1) < 0.75 and z > -2.6
            if abs(x) > 4.7 or d > 1.12 or coulee:
                continue
            # la montre d'un orgue : de grands tuyaux au milieu et aux tourelles
            h = (6.6 - 5.0 * d ** 1.3) * (1 + 0.16 * cos(x * 1.9)) + 0.35 * ((k * 0.618) % 1)
            orgue(o, x, z, max(0.35, h), pas * 0.57, BASALTE, k)
            k += 1
    # la lave descend entre deux jeux de tuyaux et s'étale
    o.nappe(lambda u, v: ((u - 0.5) * (1.05 + 0.8 * v), 5.1 - 4.95 * v ** 0.8, -2.55 + 4.1 * v ** 1.6), 'eau', LAVE, 4, 12, 0, 1.2, 4.5, eclat=0.85)
    with o.repere((0, 0, 2.6), 0, (1.5, 1, 0.85)):
        o.bassin(1.9, (0, 0.12, 0), LAVE, 1.9, 20, 0.85)
    for i in range(15):
        a = 24 * i
        x, z = pol(a, 1)
        if abs((a + 180) % 360 - 0) < 24:
            continue
        o.roche(0.9, 0.55, 0.75, i + 240, 1, hexa(BASALTE) * (0.8 + 0.1 * (i % 3)), (x * 3.1, 0, 2.6 + z * 1.85), a, 10, doux=0.1)
    # le tabouret de l'organiste, et sa partition
    o.tournage([(0.42, 0.0), (0.3, 0.1), (0.3, 0.62), (0.46, 0.7), (0.46, 0.82), (0, 0.86)], 'uni', 0xA52330, 12, (-3.9, 0, 2.5))
    with o.repere((-3.1, 0, 1.6), 24):
        o.tube([(0, 0, 0), (0, 1.35, 0)], 0.05, 'fer', 0x6A6E76, 5)
        o.pave(1.0, 0.7, 0.07, 'uni', 0xF4E6C4, (0, 1.3, 0), (-24, 0, 0), biseau=0)
    for x, z in ((3.9, 2.4), (4.3, 1.4)):
        o.roche(0.9, 0.7, 0.8, int(x * 9), 1, hexa(BASALTE) * 1.2, (x, 0, z), 30, 10, doux=0.1)
        o.roche(0.4, 0.2, 0.36, 3, 1, LAVE, (x, 0.6, z), 0, 30, 'uni', 0, 0.8, eclat=0.8)
    foyer(o, (0, 1.4, 2.6))
    o.finir(budget=10500, decoupe=2.6, mousse=0, crasse=0.3, portee=2.4)


# ── descendre, remonter ──────────────────────────────────────────────────────

def descente():
    """Le trou : un porche de rochers, une échelle, une lanterne. Quelqu'un a écrit « Attention à la marche »."""
    o = Bati('descente', 611)
    gris = 0xB9B6AE
    for i, (x, z, l, h, p, t) in enumerate(((-2.0, -0.3, 1.9, 3.0, 2.4, 10), (2.05, -0.3, 1.9, 3.3, 2.4, -14), (0, -1.9, 4.2, 3.4, 1.7, 0), (-2.7, 1.0, 1.4, 1.5, 1.4, 40), (2.8, 1.0, 1.5, 1.3, 1.4, 70))):
        o.roche(l, h, p, i + 250, 2, hexa(gris) * (0.9 + 0.07 * (i % 3)), (x, 0, z), t, 13, doux=0.3)
    o.roche(4.6, 1.35, 2.5, 261, 2, hexa(gris) * 1.06, (0.1, 2.65, -0.5), 6, 13, doux=0.3)
    # la gueule noire, et tout au fond la lueur d'En-Bas
    o.pave(2.7, 2.9, 0.12, 'uni', 0x07090C, (0, 0, -0.75), biseau=0)
    o.nappe(lambda u, v: ((u - 0.5) * 2.5, 0.06 - 0.02 * v, 1.45 - 2.2 * v), 'uni', 0x0C1216, 2, 2, 0)
    o.nappe(lambda u, v: ((u - 0.5) * (1.9 - 0.5 * v), 0.1 + 0.9 * v, -0.66), 'uni', 0x2FB8A8, 4, 3, 0, eclat=0.75)
    # les étais et le linteau
    for s in (-1, 1):
        o.pave(0.3, 2.75, 0.32, 'bois_sombre', 0xC8AC84, (s * 1.32, 0, 0.7), (0, 0, -s * 3), biseau=0.03)
    o.pave(3.3, 0.34, 0.4, 'bois_sombre', 0xC8AC84, (0, 2.68, 0.7), (0, 0, 2), biseau=0.03)
    o.pave(1.5, 0.52, 0.08, 'planche', 0xD8B078, (0.1, 2.72, 0.95), (0, 0, -3), biseau=0)
    o.prisme([(-0.3, 0.16), (0.3, 0.16), (0, -0.22)], 0.06, 'uni', 0x2E2620, (0.1, 2.98, 1.0))
    # l'échelle dépasse du trou
    for s in (-0.3, 0.3):
        o.tube([(0.35 + s, 0, 0.1), (0.5 + s, 1.55, 1.0)], 0.06, 'bois', 0xE8C080, 6)
    for i in range(5):
        t = 0.12 + 0.2 * i
        o.pave(0.64, 0.08, 0.1, 'bois', 0xE8C080, (0.35 + 0.15 * t, 1.55 * t, 0.1 + 0.9 * t), biseau=0)
    o.lanterne((-1.0, 2.35, 1.15), 2.2)
    o.dalles(1.7, 1.0, (0, 0, 2.0), 0xA8A296, 9)
    for x, z in ((-2.4, 1.9), (2.5, 1.9), (-3.2, 0.0)):
        o.buisson((x, 0, z), 0.5, 0x6E8E3E)
    fougere(o, (1.7, 0, 1.9), 0.6, 0x7FB83A)
    o.finir(budget=5200, decoupe=2.0, mousse=0.7, portee=2.2)


def remontee():
    """Le puits de jour : une échelle, une corde, et cette lumière qu'on avait oubliée."""
    o = Bati('remontee', 612)
    pierre = 0xA49C94
    for i, (x, z, l, h, p) in enumerate(((-1.7, -1.2, 2.0, 4.0, 1.8), (1.7, -1.3, 2.1, 4.6, 1.8), (0, -2.0, 2.8, 5.4, 1.5), (-2.4, 0.3, 1.3, 1.7, 1.3), (2.5, 0.3, 1.4, 2.0, 1.3))):
        o.roche(l, h, p, i + 270, 2, hexa(pierre) * (0.86 + 0.08 * (i % 3)), (x, 0, z), i * 37, 13, doux=0.3)
    # le jour tombe d'en haut : une coulée claire sur la roche, une flaque de soleil au sol
    o.nappe(lambda u, v: ((u - 0.5) * (0.7 + 0.8 * v), 5.2 - 5.05 * v, -1.15 + 0.9 * v), 'uni', 0xFFF2C4, 4, 6, 0, eclat=1.0)
    o.cylindre(1.65, 0.05, 'uni', 0xFFEFB4, n=20, at=(0, 0.03, 0.8), eclat=0.85)
    for s in (-0.34, 0.34):
        o.tube([(s, 0, 0.55), (s, 5.3, -0.75)], 0.075, 'bois', 0xE8C080, 6)
    for i in range(13):
        t = (i + 0.5) / 13
        o.pave(0.76, 0.09, 0.12, 'bois', 0xE8C080, (0, 5.3 * t, 0.58 - 1.3 * t), (0, 0, (i % 3 - 1) * 3), biseau=0)
    # la corde à nœuds, pour les pressés, et le panier qu'on hisse
    o.tube([(1.0, 5.0, -0.6), (1.08, 3.0, 0.0), (1.0, 0.9, 0.35)], 0.05, 'uni', 0xE0C890, 5)
    for y in (4.2, 3.4, 2.6, 1.8):
        o.roche(0.2, 0.2, 0.2, int(y * 5), 1, 0xE0C890, (1.05, y, 0.15 - 0.12 * y), 0, 30, 'uni', 0, 1)
    o.tournage([(0.34, 0.4), (0.46, 0.85), (0.38, 0.85), (0.3, 0.5)], 'bois', 0xD0A060, 12, (1.0, 0, 0.35))
    # ce que le jour a fait pousser : trois fleurs têtues
    for i, (x, z) in enumerate(((-0.9, 1.5), (0.7, 1.9), (-0.2, 2.1), (1.3, 1.3))):
        fougere(o, (x, 0, z), 0.42, 0x8FD048, 6)
        o.roche(0.24, 0.2, 0.24, i, 1, (0xF6D24A, 0xFFFFFF, 0xF08AA8, 0xF6D24A)[i], (x, 0.42, z), 0, 30, 'uni', 0, 1)
    o.lanterne((-1.35, 2.1, 0.35), 2.0)
    o.dalles(1.9, 1.1, (0, 0, 2.1), 0x9A948A, 10)
    o.finir(budget=5200, decoupe=2.0, mousse=0.4, portee=2.2)


# ── les petits riens ─────────────────────────────────────────────────────────

def signe(nom, graine):
    return Nature(f'signe-{nom}', graine)


def petit(o, **k):
    return o.finir(**{**dict(budget=560, decoupe=3, mousse=0.05, crasse=0.2, portee=0.8, rayons=24), **k})


def signe_linge():
    o = signe('linge', 621)
    for x in (-0.85, 0.85):
        o.tube([(x, 0, 0), (x, 1.25, 0)], 0.045, 'bois_sombre', 0xD8C4A0, 5)
    for a, b, c, p in ((-0.8, -0.28, 0xF6FAFF, 0), (-0.22, 0.24, 0xBFE6F4, 2), (0.3, 0.8, 0xF4C24A, 4)):
        drap(o, (a, 1.2, 0), (b, 1.2, 0), 0.72, c, p, 0.03)
    petit(o, mousse=0)


def signe_wagonnet():
    o = signe('wagonnet', 622)
    rails(o, -0.95, 0.95, 0, 0.38)
    wagonnet(o, (0, 0.1, 0), 6, 0.72)
    petit(o, budget=760, mousse=0)


def signe_etai():
    """Deux étais, un linteau, une lanterne : le plafond n'a rien demandé, mais ça rassure."""
    o = signe('etai', 623)
    for s in (-1, 1):
        o.pave(0.16, 1.45, 0.16, 'bois_sombre', 0xC8AC84, (s * 0.6, 0, 0), (0, 0, -s * 5), biseau=0)
    o.pave(1.55, 0.18, 0.2, 'bois_sombre', 0xC8AC84, (0, 1.42, 0), (0, 0, 3), biseau=0)
    o.roche(0.2, 0.28, 0.2, 1, 1, 0xFFC860, (0.25, 1.02, 0), 0, 30, 'uni', 0, 0.8, eclat=0.9)
    o.tube([(0.25, 1.3, 0), (0.25, 1.42, 0)], 0.03, 'fer', 0x4A4E58, 4)
    petit(o, mousse=0)


def signe_fumerolle():
    o = signe('fumerolle', 624)
    o.tournage([(0.62, -0.02), (0.44, 0.22), (0.26, 0.46), (0.2, 0.44), (0.16, 0.36)], 'roche', 0x6A5A56, 10, vif=60)
    o.cylindre(0.2, 0.03, 'uni', LAVE, n=9, at=(0, 0.37, 0), eclat=0.95)
    for i in range(5):
        x, z = pol(72 * i + 10, 0.62)
        o.roche(0.3, 0.2, 0.26, i, 1, hexa(BASALTE) * (0.9 + 0.1 * (i % 3)), (x, 0, z), i * 40, 9, doux=0.1)
    petit(o, mousse=0)


def signe_mousserons():
    o = signe('mousserons', 625)
    for x, z, h, r, c, l in ((-0.2, 0.0, 0.62, 0.3, 0x4A90B0, 0x9AF0FF), (0.26, 0.12, 0.44, 0.22, 0x7A4AA0, 0xC8A0FF), (0.02, 0.34, 0.28, 0.15, 0x4A90B0, 0x9AF0FF), (0.32, -0.24, 0.34, 0.17, 0xC8622A, 0xFFD890)):
        cepe(o, (x, 0, z), h, r, c, 0, 0.85, l, n=7)
    petit(o, mousse=0)


def signe_cristaux():
    o = signe('cristaux', 626)
    gerbe(o, (0, 0, 0), 0.8, 0x7AD0FF, 6, 2, 0.5)
    petit(o, mousse=0)


def signe_filon():
    o = signe('filon', 627)
    o.roche(0.8, 0.5, 0.6, 4, 1, SCHISTE, (0, 0, -0.05), 20, 10, doux=0.1)
    gerbe(o, (0.05, 0.25, 0.05), 0.6, MINERAI, 5, 5, 0.6)
    petit(o, mousse=0)


# ── ce qui barre une case ────────────────────────────────────────────────────

def obstacle(nom, graine):
    return Nature(f'obstacle-{nom}', graine)


def barre(o, **k):
    return o.finir(**{**dict(budget=1700, decoupe=2, mousse=0.1, crasse=0.3, portee=1.4, rayons=32), **k})


def stalagmite():
    o = obstacle('stalagmite', 631)
    pointe(o, (-0.2, 0, -0.1), 2.5, 0.56, CALCAIRE, 0, 1, 10)
    pointe(o, (0.55, 0, 0.2), 1.5, 0.4, hexa(CALCAIRE) * 1.06, 0, 2, 9)
    pointe(o, (-0.6, 0, 0.55), 0.95, 0.3, hexa(CALCAIRE) * 0.94, 0, 3, 8)
    o.roche(1.7, 0.36, 1.5, 9, 1, hexa(CALCAIRE) * 0.9, (0, 0, 0.1), 0, 12)
    barre(o)


def cristaux():
    o = obstacle('cristaux', 632)
    o.roche(1.7, 0.6, 1.4, 11, 2, 0x7E8694, (0, 0, 0), 20, 12, doux=0.2)
    gerbe(o, (-0.1, 0.25, 0), 2.1, 0x6AB8F8, 7, 3, 0.42)
    barre(o, mousse=0)


def minerai():
    o = obstacle('minerai', 633)
    o.roche(1.7, 1.15, 1.4, 21, 2, SCHISTE, (0, 0, -0.1), 30, 12, doux=0.15)
    gerbe(o, (0.15, 0.7, 0.1), 1.35, MINERAI, 6, 7, 0.5)
    gerbe(o, (-0.6, 0.15, 0.55), 0.8, MINERAI, 5, 8, 0.5)
    barre(o, mousse=0)


def cepe_geant():
    o = obstacle('grand-cepe', 634)
    cepe(o, (-0.1, 0, -0.1), 2.1, 0.95, 0x9A4E26, 0, 0.6, 0xFFE9A8)
    cepe(o, (0.68, 0, 0.5), 1.0, 0.45, 0x7A4AA0, 0, 0.8, 0xC8A0FF, n=10)
    cepe(o, (-0.72, 0, 0.6), 0.7, 0.33, 0xE0A040, 0, 0.8, 0xFFE9A8, n=9)
    barre(o)


def mousserons():
    """Bas sur pied : on y perd ses pas, pas ses flèches."""
    o = obstacle('mousserons', 635)
    teintes = ((0x4A90B0, 0x9AF0FF), (0x7A4AA0, 0xC8A0FF), (0xC8622A, 0xFFD890))
    for i in range(9):
        x, z = pol(137.5 * i, 0.95 * math.sqrt((i + 0.4) / 9))
        h = 1.05 - 0.07 * i
        c, l = teintes[i % 3]
        cepe(o, (x, 0, z), h, h * 0.36, c, 0, 0.85, l, n=9)
    barre(o)


def benne():
    o = obstacle('wagonnet', 636)
    rails(o, -1.1, 1.1, 0, 0.44)
    wagonnet(o, (0, 0.1, 0), 5, 1.12)
    barre(o, mousse=0)


def basaltes():
    o = obstacle('orgues', 637)
    for k, (i, j, h) in enumerate(((0, 0, 2.2), (1, 0, 1.6), (-1, 0, 1.5), (0, 1, 1.0), (-1, 1, 0.7), (0, -1, 2.0), (1, -1, 1.2), (1, 1, 0.45))):
        orgue(o, (i + 0.5 * (j % 2) - 0.12) * 0.66, j * 0.57 - 0.05, h, 0.37, BASALTE, k)
    o.roche(0.5, 0.18, 0.42, 3, 1, LAVE, (0.35, 0.02, 0.92), 0, 30, 'uni', 0, 0.8, eclat=0.8)
    barre(o, mousse=0)


def bac():
    """Le bac à rincer. Il y a quelqu'un dedans ? Non. Plus maintenant."""
    o = obstacle('bac', 638)
    o.pave(2.05, 0.95, 1.2, 'taille', CALCAIRE, (0, 0, 0), 4, biseau=0.06)
    o.pave(1.7, 0.05, 0.86, 'uni', 0x3FD8CC, (0, 0.93, 0), 4, biseau=0, eclat=0.5)
    for x in (-0.95, 0.95):
        o.tube([(x, 0, -0.75), (x, 2.0, -0.75)], 0.06, 'bois_sombre', 0xD8C4A0, 6)
    for a, b, c, p in ((-0.9, -0.05, 0xF6FAFF, 0), (0.05, 0.9, 0xBFE6F4, 2)):
        drap(o, (a, 1.92, -0.75), (b, 1.92, -0.75), 1.05, c, p, 0.04)
    barre(o)


def etais():
    o = obstacle('etai', 639)
    for x, t in ((-0.72, 6), (0.0, -4), (0.72, 3)):
        o.pave(0.26, 2.1, 0.26, 'bois_sombre', 0xC8AC84, (x, 0, 0), (0, 10, t), biseau=0.03)
    o.pave(2.15, 0.28, 0.34, 'bois_sombre', 0xC8AC84, (0, 2.02, 0), (0, 0, 2), biseau=0.03)
    for y in (0.5, 1.15):
        o.pave(2.0, 0.34, 0.1, 'planche', 0xB08A58, (0, y, 0.16), (0, 0, 3 if y < 1 else -4), biseau=0)
    o.roche(1.5, 0.5, 0.9, 8, 1, SCHISTE, (0.1, 0, 0.5), 30, 10, doux=0.15)
    barre(o, mousse=0)


FAITS = {
    'lavoir': lavoir, 'cepe': grand_cepe, 'chevalement': chevalement, 'geyser': geyser, 'orgues': orgues,
    'descente': descente, 'remontee': remontee,
    'signe-linge': signe_linge, 'signe-wagonnet': signe_wagonnet, 'signe-etai': signe_etai, 'signe-fumerolle': signe_fumerolle,
    'signe-mousserons': signe_mousserons, 'signe-cristaux': signe_cristaux, 'signe-filon': signe_filon,
    'obstacle-stalagmite': stalagmite, 'obstacle-cristaux': cristaux, 'obstacle-minerai': minerai, 'obstacle-grand-cepe': cepe_geant, 'obstacle-mousserons': mousserons,
    'obstacle-wagonnet': benne, 'obstacle-orgues': basaltes, 'obstacle-bac': bac, 'obstacle-etai': etais,
}

if __name__ == '__main__':
    for nom in sys.argv[1:] or FAITS:
        FAITS[nom]()
