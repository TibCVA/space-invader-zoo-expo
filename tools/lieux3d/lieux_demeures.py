"""Les demeures des créatures (sept au Granit, sept à l'Ermitage) et cinq lieux de la carte.

    python tools/lieux3d/lieux_demeures.py [nom …]
"""
import math
import sys

import numpy as np

from atelier import OR, Ouvrage, hexa, icosphere

ROUGE, IVOIRE, PAILLE = 0xA52330, 0xEFE6CF, 0xE2B85C
ARDOISE, VERT = 0xBDB2A4, 0x86B89A
GRANIT, BLOND = 0xD2D0CE, 0xE2DDD6


class Demeure(Ouvrage):
    """Un ouvrage au bois grisé par les hivers et à la paille moins dorée."""
    FANE = {'bois_sombre': (0.72, 0.95, 1.15), 'bois': (0.8, 0.95, 1.1), 'planche': (0.75, 0.95, 1.15), 'ecorce': (0.85, 0.95, 1.05), 'chaume': (0.9, 0.93, 1.3)}

    def ajouter(self, pos, nor, uv, idx, matiere, teinte=0xFFFFFF, *a, **k):
        if matiere in self.FANE:
            teinte = hexa(teinte) * np.array(self.FANE[matiere], np.float32)
        return super().ajouter(pos, nor, uv, idx, matiere, teinte, *a, **k)

    def finir(self, **k):
        """Recentre l'emprise au sol sur l'origine, puis finit."""
        P = np.concatenate([x['p'] for x in self.lots])
        d = (P.min(0) + P.max(0)) / 2 * [1, 0, 1]
        for x in self.lots:
            x['p'] = x['p'] - d
        self.portes = [[*(np.array(q[:3]) - d), *q[3:]] for q in self.portes]
        self.fumees, self.foyers = [np.array(q) - d for q in self.fumees], [np.array(q) - d for q in self.foyers]
        return super().finir(**k)


# ── pièces communes ──────────────────────────────────────────────────────────

def boule(o, rx, ry, rz, matiere, teinte, at=(0, 0, 0), tour=0, detail=1, doux=1, **k):
    P, I = icosphere(detail)
    return o.brut(P * [rx, ry, rz], I, matiere, teinte, at, tour, doux=doux, **k)


def pic(o, l, h, at, graine=0, tour=0, teinte=0xC6C4C0, cime=0.34, n=9, penche=0.0):
    """Un pan de falaise : des arêtes verticales qui montent en se brisant. 100 triangles."""
    g = np.random.default_rng(graine)
    col = np.where(np.arange(n) % 2, 1.0, 0.74) * g.uniform(0.86, 1.14, n)
    P = []
    for k, y in enumerate((-0.06, 0.24, 0.5, 0.76, 1.0)):
        ray = (1, 0.9, 0.74, 0.57, cime)[k]
        for j in range(n):
            a = 2 * math.pi * (j + 0.12 * (k % 2)) / n
            c = ray * col[j] * g.uniform(0.92, 1.08) * l / 2
            P.append((math.sin(a) * c, h * (y - (g.uniform(0, 0.17) if k == 4 else 0)), math.cos(a) * c + penche * y))
    P.append((0, h * 1.02, penche))
    I = [t for k in range(4) for j in range(n) for t in ((k * n + j, k * n + (j + 1) % n, k * n + n + (j + 1) % n), (k * n + j, k * n + n + (j + 1) % n, k * n + n + j))]
    I += [(4 * n + j, 4 * n + (j + 1) % n, 5 * n) for j in range(n)]
    return o.brut(P, I, 'roche', teinte, at, tour, doux=0.12)


def disque(o, r, at, matiere, teinte, rz=None, n=20):
    """Un sol plat, rond ou ovale : cour, plage, plancher."""
    a = np.linspace(0, 2 * math.pi, n, endpoint=False)
    P = [(0, 0, 0)] + [(math.cos(t) * r * (1 + 0.05 * math.sin(3 * t)), 0, math.sin(t) * (rz or r) * (1 + 0.05 * math.cos(4 * t))) for t in a]
    return o.ajouter(P, [(0, 1, 0)] * (n + 1), [(x / 2, z / 2) for x, _, z in P], [(0, (i + 1) % n + 1, i + 1) for i in range(n)], matiere, teinte, at=at)


def escalier(o, pts, l=0.9, n=10, teinte=0xCFC8B8, matiere='taille', plein=True):
    """Des marches le long d'une ligne brisée montante ; pleines, elles descendent jusqu'au sol."""
    q = np.array(pts, float)
    lon = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q[:, [0, 2]], axis=0), axis=1))])
    for i in range(n):
        s = lon[-1] * (i + 0.5) / n
        x, y, z = (np.interp(s, lon, q[:, k]) for k in range(3))
        k = min(np.searchsorted(lon, s), len(q) - 1)
        d = q[k] - q[k - 1]
        a = math.degrees(math.atan2(d[0], d[2]))
        h = y + 0.12 if plein else 0.12
        o.pave(l * (1.06 if i % 2 else 0.97), h, lon[-1] / n * 1.2, matiere, teinte, (x, 0 if plein else y, z), a + (3 if i % 3 else -4), biseau=0.035 if h > 0.1 else 0)


def drapeau(o, at, h, l=1.0, teinte=ROUGE, r=0.05, haut=0.55, tour=0, pointe=OR):
    """Un mât et sa flamme fendue qui claque au vent."""
    with o.repere(at, tour):
        o.tube([(0, 0, 0), (0, h, 0)], r, 'bois_sombre', n=6)
        o.tournage([(0, -0.03), (r * 2, 0.06), (0, 0.24)], 'or', pointe, 6, (0, h, 0))
        f = lambda u, v: (u * l, h - 0.06 - v * haut * (1 - 0.62 * u) - 0.12 * u, 0.13 * math.sin(u * 6) * u)
        o.nappe(f, 'etoffe', teinte, 6, 2, 0.02, l, haut, souple=lambda u, v: u * 0.8)


def cloture(o, l, at, tour=0, h=0.75, matiere='bois_sombre', teinte=0xFFFFFF):
    n = max(1, round(l / 0.95))
    with o.repere(at, tour):
        for i in range(n + 1):
            o.pave(0.13, h * (1.05 if i % 2 else 0.95), 0.13, matiere, teinte, ((i / n - 0.5) * l, 0, 0), 5 * (i % 3), biseau=0)
        for y in (0.42, 0.78):
            o.pave(l, 0.1, 0.07, matiere, teinte, (0, h * y, 0), (0, 0, 1.2 if y > 0.5 else -1), biseau=0)


def pieux(o, pts, h=1.0, r=0.1, pas=0.26, teinte=0xFFFFFF, matiere='ecorce', ecart=0.25):
    """Une palissade de pieux taillés en pointe le long d'une ligne."""
    q = np.array(pts, float)
    lon = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
    g = o.hasard
    for s in np.arange(0, lon[-1] + 0.01, pas):
        x, y, z = (np.interp(s, lon, q[:, k]) for k in range(3))
        k = h * g.uniform(1 - ecart, 1 + ecart)
        o.tournage([(r, -0.1), (r * 0.92, k * 0.8), (0, k)], matiere, teinte, 5, (x, y, z), (g.uniform(-6, 6), g.uniform(0, 90), g.uniform(-6, 6)), repete=1)


def croix(o, at, h=1.4, tour=0, matiere='bois_sombre', teinte=0xFFFFFF, e=0.13):
    with o.repere(at, tour):
        o.pave(e, h, e, matiere, teinte, biseau=0.02)
        o.pave(h * 0.52, e, e * 0.9, matiere, teinte, (0, h * 0.62, 0), biseau=0.02)


def cible(o, r, at, tour=0, penche=18, traits=0):
    """Une butte ronde de paille tressée aux cercles peints ; `traits` : les carreaux qui y sont restés."""
    with o.repere(at, (-penche, tour, 0)):
        with o.repere((0, 0, 0), (90, 0, 0)):
            o.tournage([(r * 0.9, -0.16), (r, -0.1), (r, 0.12), (r * 0.92, 0.16)], 'chaume', PAILLE, 18, repete=4)
            o.tournage([(0, -0.16), (r * 0.9, -0.16)], 'chaume', 0xA88A4A, 18)
            for k, t in ((0.93, IVOIRE), (0.72, ROUGE), (0.5, IVOIRE), (0.27, ROUGE)):
                o.tournage([(r * k, 0.13 + (1 - k) * 0.08), (r * k * 0.98, 0.17 + (1 - k) * 0.08), (0, 0.17 + (1 - k) * 0.08)], 'etoffe', t, 18)
        for i in range(traits):
            a = i * 2.4 + 0.6
            x, y = math.cos(a) * r * (0.12 + 0.2 * i), math.sin(a) * r * (0.12 + 0.2 * i)
            o.tube([(x, y, 0.15), (x + 0.05, y + 0.08, 0.15 + r * 0.55)], 0.045, 'bois', n=4)
            for w in (0, 90):
                o.pave(0.2, 0.02, 0.24, 'etoffe', ROUGE if i % 2 else IVOIRE, (x + 0.045, y + 0.07, 0.1 + r * 0.5), (0, 0, w + 30), biseau=0)


def feu(o, at, r=0.45, pierres=8, h=0.9):
    """Un feu de camp : pierres, bûches croisées, flammes qui éclairent."""
    x, y, z = at
    with o.repere(at):
        for i in range(pierres):
            a = 2 * math.pi * i / pierres
            o.roche(r * 0.62, r * 0.42, r * 0.5, i, 1, 0xB9B4A8, (math.cos(a) * r, 0, math.sin(a) * r), i * 40, doux=0.4)
        for a in (20, 95, 160):
            o.tube([(-r * 0.6, 0.06, 0), (r * 0.6, r * 0.5, 0)], r * 0.13, 'ecorce', 0x8A6A50, 5, tour=a)
        for i, (dx, dz, k, t) in enumerate(((0, 0, 1, 0xFF9A2E), (r * 0.3, 0.05, 0.66, 0xFF6A1E), (-r * 0.28, r * 0.12, 0.7, 0xFFB43C), (0.02, r * 0.3, 0.5, 0xFFE07A))):
            o.tournage([(0.02, 0), (r * 0.34 * k, h * 0.2 * k), (r * 0.22 * k, h * 0.55 * k), (0, h * k)], 'uni', t, 6, (dx, 0.08, dz), (0, i * 30, 7 * (-1) ** i), eclat=1.0, souple=0.3)
        o.foyers.append((o.pile[-1] @ [0, 0.5, 0, 1])[:3])


def sapin(o, at, h=2.2, teinte=0x4C7A45):
    x, y, z = at
    o.tube([(x, y - 0.1, z), (x, y + h * 0.5, z)], h * 0.035, 'ecorce', n=5)
    r = h * 0.25
    for y0, y1, k, t in ((0.12, 0.55, 1.0, 0x35583A), (0.34, 0.78, 0.76, 0x3D6640), (0.58, 1.0, 0.5, 0x497848)):
        o.tournage([(r * k * 0.5, h * (y0 + 0.05)), (r * k, h * y0), (r * k * 0.45, h * (y0 + (y1 - y0) * 0.5)), (0, h * y1)], 'uni', t, 8, at, y0 * 200, vif=60)
        o.feuillage(r * k, h * 0.05, r * k, 11, h * 0.22 * (0.5 + 0.5 * k), teinte, 3, (x, y + h * (y0 + 0.06), z), k * 90)


def chene(o, at, h=3.0, r=1.1, teinte=0x6F9440, tour=0, boules=5, n=26, penche=0.25):
    """Un vieux chêne trapu : tronc tors, branches, grosses touffes."""
    with o.repere(at, tour):
        k = h * 0.085
        o.tube([(0, -0.15, 0), (0.05, h * 0.05, 0), (penche * 0.4, h * 0.28, 0.05), (penche, h * 0.55, 0)], [k * 2.1, k * 1.35, k, k * 0.8], 'ecorce', 0xB39A7C, 7)
        for i in range(boules):
            a = i * 2.4 + 0.5
            d = r * 0.68 if i else 0
            c = (penche + math.cos(a) * d, h * (0.98 if not i else 0.7 + 0.09 * (i % 3)), math.sin(a) * d)
            if i:
                o.tube([(penche, h * 0.46, 0), (penche + math.cos(a) * d * 0.5, h * 0.55, math.sin(a) * d * 0.5), c], [k * 0.6, k * 0.45, k * 0.2], 'ecorce', 0xB39A7C, 5)
            b = r * (0.62 if not i else 0.5)
            boule(o, b * 0.72, b * 0.55, b * 0.72, 'uni', 0x34502A, c)
            o.feuillage(b, b * 0.75, b, n, b * 0.95, teinte, 1, c)


def bois_de_cerf(o, at, h=0.9, tour=0, teinte=0xD9C49A):
    """Une paire de bois, assez gros pour se voir de loin."""
    with o.repere(at, tour):
        for s in (-1, 1):
            o.tube([(s * 0.06 * h, 0, 0), (s * 0.4 * h, h * 0.25, 0.05), (s * 0.52 * h, h * 0.62, 0), (s * 0.34 * h, h, 0.05)], [h * 0.085, h * 0.075, h * 0.06, 0.004], 'enduit', teinte, 5)
            for y, l in ((0.25, 0.36), (0.6, 0.32)):
                x = 0.4 * h if y < 0.5 else 0.52 * h
                o.tube([(s * x, h * y, 0.03), (s * (x + l * 0.75 * h), h * (y + l), 0.12 * h)], [h * 0.055, 0.004], 'enduit', teinte, 4)


def oeuf(o, at, h, teinte=0xF0D9A0, tour=0, matiere='enduit', **k):
    o.tournage([(0, 0), (h * 0.24, h * 0.07), (h * 0.36, h * 0.3), (h * 0.33, h * 0.55), (h * 0.19, h * 0.85), (0, h)], matiere, teinte, 9, at, tour, vif=80, **k)


def rubans(o, at, n=3, l=0.7, teintes=(ROUGE, IVOIRE, 0xD98E32)):
    x, y, z = at
    for i in range(n):
        o.nappe(lambda u, v, i=i: (x + (i - (n - 1) / 2) * 0.17 + (u - 0.5) * 0.12, y - v * l * (0.75 + 0.25 * (i % 2)), z + 0.06 * math.sin(v * 5 + i)), 'etoffe', teintes[i % len(teintes)], 1, 3, 0.012, 0.12, l, souple=lambda u, v: v)


def corps(o, l, h, p, ht, mur='moellon', teinte=BLOND, at=(0, 0, 0), tour=0, couvert='ardoise', tuile=ARDOISE, haut_mur=None, **k):
    """Un corps de logis : murs, deux pignons, un toit."""
    with o.repere(at, tour):
        o.pave(l, h, p, mur, teinte, biseau=0.05)
        for s in (-1, 1):
            o.pignon(p, ht, (s * (l / 2 - 0.15), h, 0), 90 * s, haut_mur or mur, teinte)
        o.toit(l, p, ht, (0, h, 0), matiere=couvert, teinte=tuile, **k)


def pente(o, l, p, y0, y1, at, tour=0, matiere='ardoise', teinte=ARDOISE, ep=0.14, nu=4, nv=3):
    """Un toit à un seul pan : bord haut en y0 contre le mur (at), bord bas en y1, avancé de p."""
    o.nappe(lambda u, v: ((u - 0.5) * l, y0 + (y1 - y0) * v + 0.05 * (2 * u - 1) ** 2, p * v), matiere, teinte, nu, nv, ep, l, math.hypot(p, y0 - y1), at=at, tour=tour)


# ── le Granit ────────────────────────────────────────────────────────────────

def granit_demeure_1():
    """La corvée du bourg : la chaumière des manants, ses piques et la grosse cloche de la levée."""
    o = Demeure('granit-demeure-1', 11)
    o.dalles(3.0, 1.5, (0.4, 0, 2.1), nombre=14)
    with o.repere((-0.1, 0, -0.5), 14):
        corps(o, 5.0, 2.35, 3.3, 1.75, couvert='chaume', tuile=0xF2D09A, debord=0.4, rive=0.45, ep=0.34, creux=0.14, retrousse=0.05, faitage='chaume', teinte_faitage=0xB98A48)
        # les perches qui tiennent la paille
        for x in (-1.9, -0.6, 0.7, 2.0):
            for s in (-1, 1):
                o.tube([(x, 4.48, 0.02 * s), (x, 3.5, 0.98 * s), (x, 2.5, 1.95 * s)], 0.055, 'bois_sombre', n=4)
        o.cheminee(1.5, (1.7, 3.4, -0.35), 0.7)
        o.porte(1.15, 1.75, (-0.35, 0.05, 1.65), arche=False, marches=1)
        o.fenetre(0.8, 0.7, (1.35, 0.85, 1.65), arche=False, cadre='bois_sombre', volets=0x8E5B34)
        o.fenetre(0.5, 0.6, (-2.52, 2.35, 0), -90, arche=False, cadre='bois_sombre')
        # l'appentis au bois
        with o.repere((-2.5, 0, 0.1), -90):
            pente(o, 2.9, 1.5, 2.0, 1.4, (0, 0, 0), matiere='planche', teinte=0xC08A55, ep=0.1)
            for s in (-1, 1):
                o.pave(0.17, 1.35, 0.17, 'bois_sombre', at=(s * 1.25, 0, 1.3), biseau=0.02)
            for i, (x, y) in enumerate(((0.1, 0.16), (0.46, 0.16), (0.82, 0.16), (0.28, 0.46), (0.64, 0.46), (0.46, 0.76))):
                o.grume(1.1, 0.17, (x, y, 0.75), 90, n=7)
    # la cloche
    with o.repere((2.35, 0, 1.75), -12):
        o.pave(1.9, 0.22, 0.95, 'taille', 0xC9C0AC, biseau=0.05)
        for s in (-1, 1):
            o.pave(0.2, 2.35, 0.24, 'bois_sombre', at=(s * 0.72, 0.1, 0), biseau=0.03)
        o.pave(1.95, 0.22, 0.3, 'bois_sombre', at=(0, 2.35, 0), biseau=0.03)
        o.tournage([(0.5, 0), (0.52, 0.08), (0.38, 0.28), (0.31, 0.62), (0.2, 0.82), (0, 0.88)], 'or', OR, 14, (0, 1.42, 0), vif=60)
        o.tournage([(0, 0), (0.5, 0)][::-1], 'or', 0x7A5418, 14, (0, 1.44, 0))
        o.tube([(0, 1.6, 0), (0.05, 0.75, 0.12)], 0.05, 'etoffe', ROUGE, 5)
    # le râtelier : fourche et piques plus hautes qu'un homme
    with o.repere((-2.6, 0, 2.35), 30):
        o.pave(1.5, 0.12, 0.14, 'bois_sombre', at=(0, 0.95, 0), biseau=0)
        for s in (-1, 1):
            o.pave(0.14, 1.1, 0.14, 'bois_sombre', at=(s * 0.7, 0, 0), biseau=0)
        for i, x in enumerate((-0.45, 0.0, 0.45)):
            o.tube([(x, 0, 0.35), (x + 0.04, 2.3, -0.2)], 0.05, 'bois', n=5)
            if i == 1:
                for d in (-0.2, 0, 0.2):
                    o.tube([(x + 0.04, 2.25, -0.18), (x + d, 2.45, -0.22), (x + d * 1.1, 2.9, -0.3)], [0.05, 0.045, 0.01], 'fer', 0xC9CDD6, 4)
            else:
                o.tournage([(0.0, 0), (0.12, 0.12), (0, 0.6)], 'fer', 0xD5D9E2, 4, (x + 0.04, 2.25, -0.18), (-13, 0, 0))
    # une meule de foin
    o.tournage([(0.55, 0), (0.68, 0.35), (0.5, 0.8), (0, 1.15)], 'chaume', 0xFFD684, 10, (3.35, 0, -0.4), repete=3)
    o.buisson((-3.1, 0, -1.6), 0.5)
    o.buisson((1.1, 0, 1.5), 0.32)
    o.finir(budget=7500, decoupe=2.0)


def granit_demeure_2():
    """Le grenier à sel : la tourelle du guet, le tas blanc et la grande balance dorée."""
    o = Demeure('granit-demeure-2', 12)
    o.dalles(3.2, 1.6, (0.4, 0, 1.9), nombre=14)
    with o.repere((-0.2, 0, -0.7), 0):
        corps(o, 4.4, 2.6, 3.3, 2.1)
        o.cheminee(1.4, (-0.3, 4.2, -0.4), 0.65)
        o.lucarne(0.95, 0.75, (0.95, 2.95, 1.35), teinte=ARDOISE)
        # la tourelle d'entrée
        with o.repere((-1.35, 0, 1.45)):
            o.pave(1.95, 3.7, 1.95, 'moellon', 0xDDD6CA, biseau=0.06)
            o.pave(2.15, 0.18, 2.15, 'taille', 0xD3CDC0, (0, 3.55, 0), biseau=0.04)
            o.poivriere(1.72, 1.75, (0, 3.7, 0), 'ardoise', ARDOISE, cotes=4)
            o.porte(1.05, 1.9, (0, 0.1, 0.98), marches=1)
            o.banniere(0.62, 1.1, (0, 3.45, 1.0))
        # le bas-côté
        with o.repere((-2.2, 0, -0.3), -90):
            o.pave(2.4, 1.5, 1.2, 'moellon', 0xD6CEC1, (0, 0, 0.6), biseau=0.05)
            pente(o, 2.8, 1.55, 2.35, 1.5, (0, 0, 0))
            o.fenetre(0.6, 0.65, (0.1, 0.6, 1.2), arche=False, cadre='bois_sombre', volets=0x9A4A34)
        # la halle ouverte à droite
        with o.repere((2.2, 0, -0.1), 90):
            pente(o, 3.4, 2.1, 2.6, 1.95, (0, 0, 0))
            for s in (-1, 1):
                o.pave(0.42, 0.6, 0.42, 'taille', 0xBDB5A6, (s * 1.4, 0, 1.75), biseau=0.05)
                o.pave(0.24, 1.4, 0.24, 'bois_sombre', at=(s * 1.4, 0.55, 1.75), biseau=0.03)
        o.auvent(2.0, 1.0, (0.95, 2.35, 1.68), bandes=5, chute=0.4)
    # le sel, blanc comme neige, une pelle dedans
    with o.repere((3.05, 0, 0.75)):
        for x, z, k in ((0, 0, 1.0), (-0.75, 0.35, 0.55), (0.55, 0.6, 0.5)):
            o.tournage([(1.05 * k, 0), (0.82 * k, 0.32 * k), (0.4 * k, 1.0 * k), (0.12 * k, 1.38 * k), (0, 1.42 * k)], 'enduit', 0xF2F6FF, 11, (x, 0, z), k * 90, vif=70)
        o.tube([(0.2, 0.9, 0.3), (0.75, 2.05, 0.85)], 0.055, 'bois', n=5)
        o.pave(0.4, 0.5, 0.06, 'fer', 0xC9CDD6, (0.12, 0.68, 0.22), (-25, 25, 0), biseau=0.02)
    for x, z, h in ((2.05, 1.75, 0.75), (2.6, 2.05, 0.65), (1.85, 2.3, 0.55)):
        o.sac((x, 0, z), h, 0xE8DCC0)
        o.roche(h * 0.42, h * 0.2, h * 0.42, 3, 1, 0xF2F6FF, (x, h * 0.9, z), matiere='enduit', facettes=30, doux=1)
    # la balance géante sur son comptoir
    with o.repere((0.35, 0, 2.15), 6):
        o.pave(1.5, 0.75, 0.75, 'planche', 0xB9824C, biseau=0.04)
        o.pave(1.65, 0.12, 0.9, 'bois_sombre', at=(0, 0.72, 0), biseau=0.03)
        o.tournage([(0.24, 0), (0.24, 0.07), (0.07, 0.16), (0.06, 1.5), (0.12, 1.58), (0, 1.75)], 'or', OR, 9, (0, 0.82, 0))
        o.pave(1.95, 0.1, 0.1, 'or', OR, (0, 2.28, 0), (0, 0, 7), biseau=0.02)
        for s, y in ((-1, 1.35), (1, 1.6)):
            for a in (0, 120, 240):
                o.tube([(s * 0.95, y + 0.8 + (0.02 * s), 0), (s * 0.95 + 0.34 * math.sin(math.radians(a)), y + 0.05, 0.34 * math.cos(math.radians(a)))], 0.018, 'or', OR, 3)
            o.tournage([(0, 0), (0.25, 0.02), (0.38, 0.12), (0.34, 0.12), (0, 0.06)], 'or', OR, 12, (s * 0.95, y - 0.06, 0), vif=60)
        o.roche(0.55, 0.3, 0.55, 6, 1, 0xF2F6FF, (-0.95, 1.36, 0), matiere='enduit', facettes=30, doux=1)
        o.cylindre(0.14, 0.24, 'fer', 0x5A5D66, 0.11, 8, (0.95, 1.6, 0))
    o.tonneau((-3.2, 0, 1.3), 0.95)
    o.buisson((-3.5, 0, -1.6), 0.5)
    o.finir(budget=8000, decoupe=2.0)


def granit_demeure_3():
    """La butte de tir des Farges : la longue halle ouverte et ses cibles, dont une énorme."""
    o = Demeure('granit-demeure-3', 13)
    disque(o, 3.7, (0.1, 0.03, 0.9), 'enduit', 0xB59A6E, 2.3)
    with o.repere((0, 0, -1.0), 10):
        for x in (-3.0, 0, 3.0):
            for z in (-1.1, 1.1):
                o.pave(0.62, 1.35, 0.62, 'moellon', BLOND, (x, 0, z), biseau=0.06, evase=0.86)
                o.pave(0.28, 1.1, 0.28, 'bois_sombre', at=(x, 1.3, z), biseau=0.03)
        for z in (-1.1, 1.1):
            o.pave(6.7, 0.24, 0.26, 'bois_sombre', at=(0, 2.2, z), biseau=0.03)
        for x in (-1.5, 1.5):
            for s in (-1, 1):
                o.pave(0.13, 0.95, 0.13, 'bois_sombre', at=(x + s * 1.1, 1.5, 1.1), tour=(0, 0, s * -38), biseau=0)
        o.pave(6.0, 1.5, 0.2, 'moellon', GRANIT, (0, 0, -1.2), biseau=0.04)
        for s in (-1, 1):
            o.prisme([(-1.25, 0), (1.25, 0), (0, 1.5)], 0.14, 'planche', 0x9A7046, (s * 3.0, 2.35, 0), 90)
        o.toit(6.4, 2.6, 1.55, (0, 2.4, 0), matiere='ardoise', teinte=ARDOISE, debord=0.5, rive=0.35, creux=0.16, nu=9)
        for x in (-3.0, 0, 3.0):
            o.banniere(0.5, 1.05, (x, 2.15, 1.28))
        # le râtelier d'arbalètes, à l'abri
        for x in (-2.2, -1.5, -0.8):
            with o.repere((x, 0.75, 0.3), (-20, 0, 0)):
                o.pave(0.12, 1.1, 0.12, 'bois', 0xC9925A, (0, -0.4, 0), biseau=0)
                o.tube([(-0.42, 0.35, 0), (0, 0.58, 0.02), (0.42, 0.35, 0)], [0.03, 0.06, 0.03], 'fer', 0xC9CDD6, 4)
    # la grande cible et ses deux petites sœurs
    cible(o, 1.25, (0.45, 1.3, 1.75), 4, 24, 3)
    cible(o, 0.72, (-1.65, 0.8, 1.7), 14, 20, 2)
    cible(o, 0.72, (2.45, 0.8, 1.55), -12, 20, 1)
    for x, z, h in ((0.45, 1.75, 2.1), (-1.65, 1.7, 1.25), (2.45, 1.55, 1.25)):
        for s in (-1, 1):
            o.tube([(x + s * h * 0.36, 0, z + 0.1), (x + s * 0.08, h * 1.12, z - h * 0.42)], 0.07, 'bois_sombre', n=5)
    # l'arbalète géante, posée en enseigne sur son billot
    with o.repere((-2.9, 0, 1.95), 28):
        o.tournage([(0.42, 0), (0.36, 0.7), (0, 0.7)], 'ecorce', 0xC8AE8C, 9)
        with o.repere((0, 0.8, 0), (-24, 0, 0)):
            o.pave(0.2, 0.2, 1.9, 'planche', 0xB97A42, (0, 0, 0.1), biseau=0.03)
            o.tube([(-0.95, 0.12, 0.35), (-0.55, 0.12, 0.78), (0, 0.12, 0.92), (0.55, 0.12, 0.78), (0.95, 0.12, 0.35)], [0.03, 0.07, 0.1, 0.07, 0.03], 'fer', 0xC9CDD6, 6)
            o.tube([(-0.95, 0.14, 0.35), (0, 0.24, -0.25), (0.95, 0.14, 0.35)], 0.022, 'etoffe', IVOIRE, 3)
            o.tube([(0, 0.27, -0.3), (0, 0.27, 1.25)], 0.045, 'bois', n=5)
    for x, z in ((3.7, 0.4), (3.75, -1.6), (-3.8, -1.2)):
        o.buisson((x, 0, z), 0.45)
    o.finir(budget=7500, decoupe=2.0)


def granit_demeure_4():
    """La maison des Grenadières : hauts vitrages de brodeuses et bobines de fil d'or grandes comme des tonneaux."""
    o = Demeure('granit-demeure-4', 14)
    o.dalles(3.0, 1.4, (0.6, 0, 2.3), nombre=12)
    # l'aile en retour, basse, à deux lucarnes
    with o.repere((1.5, 0, -0.75)):
        o.pave(3.8, 2.4, 2.9, 'moellon', BLOND, biseau=0.05)
        o.pave(3.8, 0.9, 2.9, 'enduit', 0xF0DDB8, (0, 2.4, 0), biseau=0)
        o.pignon(2.9, 1.8, (1.75, 3.3, 0), 90, 'enduit', 0xF0DDB8)
        o.toit(3.8, 2.9, 1.8, (0, 3.3, 0), matiere='ardoise', teinte=ARDOISE, nu=5, nv=4)
        for x in (-0.15, 1.15):
            o.lucarne(0.85, 0.7, (x, 3.55, 1.2), teinte=ARDOISE)
        o.cheminee(1.5, (0.75, 4.5, -0.35), 0.62)
    # le grand corps, pignon sur cour, tout en verre
    with o.repere((-1.45, 0, 0)):
        o.pave(3.1, 2.3, 4.2, 'moellon', BLOND, biseau=0.05)
        o.pave(3.3, 1.9, 4.4, 'enduit', 0xF0DDB8, (0, 2.3, 0), biseau=0.03)
        o.pignon(3.3, 2.0, (0, 4.2, 2.05), 0, 'enduit', 0xF0DDB8)
        with o.repere((0, 4.2, 0), 90):
            o.toit(4.4, 3.3, 2.0, (0, 0, 0), matiere='ardoise', teinte=ARDOISE, nu=5, nv=4, rive=0.45)
        for y, h, l in ((0.35, 1.75, 2.0), (2.5, 1.55, 2.3)):
            o.ajouter([(-l / 2, 0, 0.05), (l / 2, 0, 0.05), (l / 2, h, 0.05), (-l / 2, h, 0.05)], [(0, 0, 1)] * 4, [(0, 0), (l, 0), (l, h), (0, h)], [(0, 1, 2), (0, 2, 3)], 'verre', 0x6A6458, 1.0, (0, y, 2.12 if y < 1 else 2.22))
            for i in range(5):
                o.pave(0.14 if i in (0, 4) else 0.08, h + 0.1, 0.16, 'bois_sombre', at=((i / 4 - 0.5) * l, y - 0.05, 2.2 if y < 1 else 2.3), biseau=0)
            for k in (0, 0.55, 1):
                o.pave(l + 0.2, 0.12, 0.18, 'bois_sombre', at=(0, y - 0.05 + k * h, 2.2 if y < 1 else 2.3), biseau=0)
        with o.repere((0, 4.2, 2.24)):
            o.pave(3.2, 0.18, 0.12, 'bois_sombre', at=(0, -0.05, 0), biseau=0.02)
            for s in (-1, 1):
                o.pave(2.0, 0.16, 0.1, 'bois_sombre', at=(s * 0.72, 0.72, 0), tour=(0, 0, -s * 50), biseau=0)
            # la grenade d'or des brodeuses
            boule(o, 0.36, 0.38, 0.14, 'or', OR, (0, 0.72, 0.06))
            for d in (-0.13, 0, 0.13):
                o.tube([(d * 0.4, 1.02, 0.06), (d * 1.4, 1.3, 0.06)], [0.06, 0.01], 'or', OR, 4)
            boule(o, 0.12, 0.24, 0.07, 'etoffe', 0xC4273A, (0, 0.72, 0.16))
        for s in (-1, 1):
            o.pave(0.5, 2.2, 0.6, 'moellon', GRANIT, (s * 1.5, 0, 2.05), biseau=0.05, evase=0.75)
        for z in (-0.9, 0.6):
            o.fenetre(0.8, 1.1, (-1.66, 2.75, z), -90, arche=False, cadre='bois_sombre')
        o.tournage([(0, -0.1), (0.1, 0.05), (0.05, 0.15), (0, 0.7)], 'or', OR, 7, (0, 6.35, 2.5))
    # le porche de l'atelier
    with o.repere((1.65, 0, 0.7)):
        pente(o, 3.3, 1.6, 2.65, 2.05, (0, 0, 0))
        for x in (-1.45, 1.45):
            o.pave(0.24, 2.0, 0.24, 'bois_sombre', at=(x, 0, 1.4), biseau=0.03)
        o.porte(1.05, 1.95, (-0.85, 0, 0.02))
        o.fenetre(1.0, 1.0, (0.7, 0.75, 0.02), arche=False, cadre='bois_sombre')
        o.lanterne((1.45, 1.95, 1.65), 1.3)
    # les bobines
    def bobine(at, h, t, tour=0):
        with o.repere(at, tour):
            for y in (0, h * 0.86):
                o.cylindre(h * 0.42, h * 0.14, 'planche', 0xF0C894, n=12, at=(0, y, 0))
            o.tournage([(h * 0.26, h * 0.14), (h * 0.36, h * 0.3), (h * 0.36, h * 0.7), (h * 0.26, h * 0.86)], 'or' if t == OR else 'etoffe', t, 12)
    bobine((1.05, 0, 3.0), 1.35, OR)
    bobine((2.2, 0, 2.95), 0.95, 0xC4273A)
    # les écheveaux au séchoir
    with o.repere((3.7, 0, 2.2), -28):
        for s in (-1, 1):
            o.pave(0.14, 1.7, 0.14, 'bois_sombre', at=(s * 1.05, 0, 0), biseau=0)
        o.pave(2.4, 0.09, 0.09, 'bois_sombre', at=(0, 1.6, 0), biseau=0)
        for i, t in enumerate((OR, 0xC4273A, OR, OR, 0xC4273A)):
            o.tournage([(0.05, 0), (0.17, 0.2), (0.12, 0.7), (0.03, 0.85)], 'etoffe', 0xE8A930 if t == OR else t, 6, ((i - 2) * 0.4, 0.78, 0), souple=0.2, vif=80)
    o.buisson((-3.4, 0, -1.6), 0.5)
    o.finir(budget=8500, decoupe=2.2)


def sanglier(o, at, e=1.0, tour=0):
    """Un sanglier bardé d'ardoise ; le long de x, le groin vers +x."""
    poil = 0xC2A088
    with o.repere(at, tour, e):
        boule(o, 0.92, 0.56, 0.5, 'ecorce', poil, (0, 0.78, 0), detail=2)
        boule(o, 0.5, 0.44, 0.4, 'ecorce', poil, (0.82, 0.82, 0))
        o.tube([(1.05, 0.76, 0), (1.55, 0.6, 0)], [0.3, 0.17], 'ecorce', 0x9A7658, 8)
        o.tube([(1.53, 0.605, 0), (1.62, 0.58, 0)], 0.185, 'uni', 0xC98A7C, 8)
        for s in (-1, 1):
            o.tube([(1.3, 0.55, s * 0.17), (1.52, 0.62, s * 0.34), (1.5, 0.92, s * 0.36)], [0.075, 0.065, 0.005], 'uni', 0xFFF6DC, 5)
            o.tournage([(0.13, 0), (0.0, 0.36)], 'ecorce', poil, 4, (0.7, 1.12, s * 0.24), (s * 25, 0, 15))
            boule(o, 0.05, 0.05, 0.04, 'uni', 0xFF8A2A, (1.12, 0.95, s * 0.25), detail=0, eclat=0.8)
            for x in (-0.55, 0.55):
                o.tube([(x, 0.6, s * 0.28), (x + 0.03, 0, s * 0.3)], [0.17, 0.09], 'ecorce', poil, 5)
        for x in (-0.72, -0.3, 0.12):
            f = lambda u, v, x=x: (x + v * 0.46, 0.78 + math.cos((0.5 - u) * 2.7) * (0.62 + 0.05 * v), -math.sin((0.5 - u) * 2.7) * (0.56 + 0.05 * v))
            o.nappe(f, 'ardoise', 0xD8DCE4, 6, 1, 0.05, 1.6, 0.46)
        for i, x in enumerate((-0.72, -0.38, 0.0, 0.38, 0.7)):
            o.tournage([(0.11, 0), (0, 0.42 if i > 2 else 0.32)], 'ecorce', 0x4A3226, 4, (x, 1.3, 0), (0, 45, 18))
        o.tube([(-0.9, 0.95, 0), (-1.12, 1.05, 0.05), (-1.1, 0.82, 0.1)], 0.035, 'ecorce', poil, 4)


def granit_demeure_5():
    """La soue cuirassée : une cour murée, de la boue, et le verrat bardé d'ardoise qui y règne."""
    o = Demeure('granit-demeure-5', 15)
    disque(o, 3.3, (0, 0.05, 0.6), 'enduit', 0xCBA270, 2.6, 24)
    disque(o, 1.5, (0.4, 0.08, 1.3), 'enduit', 0x8E6440, 1.0, 16)
    # l'étable au fond
    with o.repere((0.5, 0, -1.9)):
        o.pave(4.2, 1.9, 2.2, 'moellon', BLOND, biseau=0.06)
        for s in (-1, 1):
            o.pignon(2.2, 1.4, (s * 1.95, 1.9, 0), 90 * s, 'planche', 0x9A7046)
        o.toit(4.2, 2.2, 1.4, (0, 1.9, 0), matiere='ardoise', teinte=ARDOISE, debord=0.45, creux=0.14)
        arc = [(-0.75, 0), (0.75, 0), (0.75, 0.7)] + [(0.75 * math.cos(a), 0.7 + 0.7 * math.sin(a)) for a in np.linspace(0, math.pi, 7)[1:-1]] + [(-0.75, 0.7)]
        o.prisme(arc, 0.08, 'uni', 0x1A1210, (0, 0, 1.09))
        for a in np.linspace(0, 180, 6)[:-1] + 18:
            with o.repere((0, 0, 1.1), 0, (1, 1, 1)):
                o._voussoir(0.75, 0.2, a, 0.7, 'taille', 0xD8D2C4)
        for s in (-1, 1):
            o.pave(0.26, 0.72, 0.3, 'taille', 0xD8D2C4, (s * 0.88, 0, 1.12), biseau=0.04)
        o.cheminee(1.0, (-1.4, 2.8, -0.3), 0.5)
        # la hure et ses défenses, clouée au-dessus de l'arche
        o.lanterne((1.55, 1.85, 1.45), 1.2)
    # l'appentis de gauche, et sa tour carrée
    with o.repere((-2.75, 0, -0.4), 78):
        o.pave(2.6, 1.6, 0.35, 'moellon', GRANIT, (0, 0, -0.5), biseau=0.05)
        pente(o, 2.9, 1.5, 1.95, 1.4, (0, 0, -0.6))
        for s in (-1, 1):
            o.pave(0.18, 1.35, 0.18, 'bois_sombre', at=(s * 1.2, 0, 0.7), biseau=0.02)
        o.pave(2.2, 0.5, 0.14, 'planche', 0xB98A58, (0, 0.1, 0.72), biseau=0.02)
    with o.repere((-2.95, 0, 1.55), 20):
        o.pave(1.5, 1.7, 1.5, 'moellon', BLOND, biseau=0.06, evase=0.88)
        o.poivriere(1.25, 0.95, (0, 1.68, 0), 'ardoise', ARDOISE, cotes=4, epi=False)
    # le mur d'enceinte, en arc, et sa barrière
    for i, a in enumerate((-52, -34, -16, 38, 57, 76, 95)):
        x, z = 3.35 * math.sin(math.radians(a)), 0.45 + 2.75 * math.cos(math.radians(a))
        t = math.degrees(math.atan2(math.sin(math.radians(a)) / 3.35, math.cos(math.radians(a)) / 2.75))
        o.pave(1.18, 0.95 + 0.1 * (i % 2), 0.46, 'moellon', (BLOND, GRANIT)[i % 2], (x, 0, z), t, biseau=0.07)
        o.pave(1.2, 0.15, 0.6, 'taille', 0xCFC8BA, (x, 0.93 + 0.1 * (i % 2), z), t, biseau=0.05)
    with o.repere((0.65, 0, 3.12), 11):
        for s in (-1, 1):
            o.pave(0.44, 1.35, 0.5, 'taille', 0xD3CDC0, (s * 0.95, 0, 0), biseau=0.06)
            boule(o, 0.2, 0.2, 0.2, 'taille', 0xD3CDC0, (s * 0.95, 1.5, 0))
        for y in (0.15, 0.42, 0.69):
            o.pave(1.5, 0.15, 0.1, 'planche', 0xB07A46, (0, y, 0), biseau=0.02)
        o.pave(1.6, 0.13, 0.08, 'planche', 0x9A6A3C, (0, 0.42, 0.07), (0, 0, 21), biseau=0)
    # l'auge et les glands
    with o.repere((2.45, 0, -0.1), 80):
        o.pave(1.5, 0.45, 0.65, 'taille', 0xCFC8BA, biseau=0.06)
        o.pave(1.2, 0.05, 0.4, 'eau', 0x4C8C8A, (0, 0.43, 0), biseau=0, eclat=0.2)
    for i, (x, z) in enumerate(((-1.7, 1.6), (-1.35, 1.85), (-1.8, 2.0))):
        o.tournage([(0, 0), (0.14, 0.05), (0.16, 0.22), (0.2, 0.22), (0.18, 0.32), (0, 0.4)], 'bois', 0xB97A36, 7, (x, 0.05, z), (30 * i, 40 * i, 60 - 50 * i), vif=50)
    sanglier(o, (0.2, 0.04, 0.75), 1.3, -60)
    for x, z in ((3.5, -1.4), (-3.4, -1.5), (-1.7, 3.1)):
        o.buisson((x, 0, z), 0.42)
    o.finir(budget=8000, decoupe=2.0)


def granit_demeure_6():
    """La cour des Bannerets : le manoir à la tour pointue, la quintaine et l'étendard plus grand que la porte."""
    o = Demeure('granit-demeure-6', 16)
    # le manoir
    with o.repere((-0.1, 0, -1.2)):
        o.pave(3.6, 0.7, 2.9, 'taille', 0xC4BDAF, biseau=0.06)
        corps(o, 3.4, 3.3, 2.5, 1.9, 'appareil', 0xE0D9CC, nu=5, nv=4)
        with o.repere((-1.0, 0, 0.55), 90):
            o.pave(1.9, 3.3, 1.7, 'appareil', 0xE0D9CC, biseau=0.05)
            o.pignon(1.7, 1.45, (-0.8, 3.3, 0), -90, 'appareil', 0xE0D9CC)
            o.toit(1.9, 1.7, 1.45, (0, 3.3, 0), matiere='ardoise', teinte=ARDOISE, debord=0.25, rive=0.2, nu=3, nv=3)
        o.lucarne(0.8, 0.7, (1.0, 3.55, 1.05), teinte=ARDOISE)
        # la tour
        with o.repere((0.15, 0, 0.75)):
            o.pave(1.35, 5.4, 1.35, 'appareil', 0xD8D0C2, biseau=0.05)
            o.pave(1.6, 0.2, 1.6, 'taille', 0xD3CDC0, (0, 5.25, 0), biseau=0.05)
            o.poivriere(1.32, 2.5, (0, 5.4, 0), 'ardoise', ARDOISE, cotes=4)
            drapeau(o, (0, 7.6, 0), 1.35, 1.5, haut=0.7)
            o.banniere(1.0, 2.5, (0, 5.1, 0.7))
            o.porte(1.05, 1.75, (0, 0.72, 0.7))
        for x, y in ((-1.0, 1.1), (-1.0, 2.45), (1.15, 1.1), (1.15, 2.2)):
            o.fenetre(0.55, 0.85, (x, y, 1.5 if x < 0 else 1.25))
        o.cheminee(1.3, (1.35, 4.4, -0.35), 0.5)
    escalier(o, [(0.05, 0.0, 2.05), (0.05, 0.62, 0.55)], 1.5, 6)
    for s in (-1, 1):
        o.pave(0.3, 1.0, 1.4, 'taille', 0xD3CDC0, (0.05 + s * 0.92, 0, 1.15), biseau=0.05)
        boule(o, 0.24, 0.24, 0.24, 'or', OR, (0.05 + s * 0.92, 1.2, 1.65))
    # les écuries à droite
    with o.repere((3.0, 0, -0.75), -14):
        o.pave(2.9, 1.7, 1.9, 'moellon', BLOND, biseau=0.05)
        o.pignon(1.9, 1.25, (1.3, 1.7, 0), 90, 'planche', 0x9A7046)
        o.toit(2.9, 1.9, 1.25, (0, 1.7, 0), matiere='ardoise', teinte=ARDOISE, nu=5, nv=4)
        for x in (-0.75, 0.55):
            o.porte(0.95, 1.4, (x, 0, 0.95), teinte=0x9A5A34)
        o.cheminee(0.9, (0.9, 2.5, -0.2), 0.42)
    # la lice, sa barrière et la quintaine
    with o.repere((-3.1, 0, 0.9), 0):
        disque(o, 1.95, (0, 0.05, 0), 'enduit', 0xD2AE70, 1.85, 20)
        o.pave(3.7, 0.9, 0.35, 'moellon', GRANIT, (0, 0, -1.8), biseau=0.05)
        o.pave(0.35, 0.8, 3.4, 'moellon', GRANIT, (-1.85, 0, -0.1), biseau=0.05)
        cloture(o, 3.6, (0, 0, 1.75), h=0.8)
        for i in range(4):
            o.pave(0.07, 0.45, 0.05, 'etoffe', ROUGE, (-1.3 + i * 0.86, 0.3, 1.82), biseau=0)
        with o.repere((0.05, 0, 0.1), 32):
            o.tournage([(0.4, 0), (0.12, 0.25), (0.1, 1.75), (0, 1.8)], 'bois_sombre', n=8)
            o.pave(2.5, 0.16, 0.16, 'bois_sombre', at=(0, 1.62, 0), biseau=0.02)
            with o.repere((-1.05, 1.35, 0.12)):
                o.prisme([(-0.42, 0.45), (0.42, 0.45), (0.42, -0.05), (0, -0.6), (-0.42, -0.05)], 0.1, 'planche', 0xC4273A)
                o.pave(0.12, 0.8, 0.04, 'or', OR, (0, -0.35, 0.06), biseau=0)
                o.pave(0.7, 0.12, 0.04, 'or', OR, (0, 0.05, 0.06), biseau=0)
            o.sac((1.1, 0.75, 0), 0.75, 0xD9C49A)
        drapeau(o, (-1.85, 0.7, 1.75), 2.0, 0.95)
    # l'épée du serment, fichée dans la pierre levée
    with o.repere((1.75, 0, 1.75), -8):
        o.roche(1.2, 0.75, 0.95, 5, 1, 0xC9C3B6)
        o.pave(0.2, 1.35, 0.07, 'fer', 0xE4E8F0, (0, 0.6, 0), (0, 0, 7), biseau=0.02)
        with o.repere((-0.16, 1.92, 0), (0, 0, 7)):
            o.pave(0.8, 0.14, 0.14, 'or', OR, biseau=0.03)
            o.pave(0.11, 0.42, 0.11, 'etoffe', ROUGE, (0, 0.12, 0), biseau=0)
            boule(o, 0.12, 0.12, 0.12, 'or', OR, (0, 0.6, 0))
    o.buisson((3.6, 0, 0.75), 0.4)
    o.finir(budget=9000, decoupe=2.4)


def granit_demeure_7():
    """L'aiguille de Pamole : une tour sur son piton, un nid d'aigle démesuré et trois œufs d'or."""
    o = Demeure('granit-demeure-7', 17)
    for i, (x, z, l, h) in enumerate(((-1.75, -0.6, 2.5, 3.7), (1.8, -0.6, 2.6, 4.1), (0.1, -1.9, 2.8, 3.9), (-0.2, 0.0, 4.6, 2.4), (-0.9, -1.6, 2.0, 3.2), (1.95, 0.95, 2.1, 2.7), (-2.35, 0.9, 1.9, 2.4), (3.0, 0.1, 1.5, 2.2), (-3.1, -0.3, 1.5, 2.0), (1.1, 2.1, 1.4, 1.5), (2.7, 1.9, 1.4, 1.4), (-2.9, 2.0, 1.2, 1.0), (-1.9, -2.3, 1.8, 2.5), (2.0, -2.2, 1.9, 2.7), (0.5, -3.1, 1.5, 1.7), (3.1, -1.4, 1.2, 1.3))):
        pic(o, l * 1.12, h, (x, 0, z), 40 + i, i * 50, 0xD0CECA if i % 2 else 0xBDBBB8, 0.4 if i == 3 else 0.3)
    for i, (x, z) in enumerate(((3.4, 1.0), (-3.4, 1.0), (2.3, 2.9), (-2.3, 2.9))):
        o.roche(0.8, 0.5, 0.7, 60 + i, 1, 0xC6C4C0, (x, 0, z), i * 50, facettes=9)
    escalier(o, [(1.2, 0.05, 3.5), (-1.25, 0.95, 2.75), (-1.5, 1.35, 2.3), (0, 2.45, 1.55)], 0.95, 15)
    with o.repere((0, 2.2, -0.35)):
        o.tour(1.55, 4.4, 'moellon', 0xE0D9CC, fruit=0.12, n=14, couronne='creneaux', base=True)
        with o.repere((0, 0, 0)):
            o.porte(1.0, 1.65, (0, 0.25, 1.6))
        o.banniere(0.7, 1.9, (1.0, 3.55, 1.2), 40)
        o.banniere(0.7, 1.9, (-1.0, 3.55, 1.2), -40)
        o.fenetre(0.5, 0.8, (0, 2.55, 1.45))
        # les potences : lanternes et plumes
        for a, y in ((75, 3.3), (-80, 3.9), (-60, 2.2)):
            with o.repere((0, y, 0), a):
                o.pave(0.15, 0.15, 2.9, 'bois', 0xC89A60, (0, 0, 1.45), (-4, 0, 0), biseau=0.02)
                o.lanterne((0, 0.12, 2.7), 1.35)
                for d in (-0.1, 0.12):
                    o.prisme([(0, 0), (0.12, -0.3), (0, -0.85), (-0.12, -0.3)], 0.03, 'etoffe', 0xF7F0E0, (d, 0.05, 2.15), 90 + d * 200, souple=0.4)
        # le nid
        with o.repere((0, 4.65, 0)):
            g = o.hasard
            for i in range(46):
                a, r = i * 2.39996, 1.32 + g.uniform(-0.28, 0.3)
                p = np.array([math.cos(a) * r, g.uniform(0.15, 0.85), math.sin(a) * r])
                t = np.array([-math.sin(a), g.uniform(-0.3, 0.35), math.cos(a)]) * g.uniform(0.55, 0.95) + [math.cos(a) * g.uniform(-0.2, 0.3), 0, math.sin(a) * g.uniform(-0.2, 0.3)]
                o.tube([p - t, p, p + t], [0.03, 0.07, 0.03], 'bois' if i % 3 else 'ecorce', 0xC99E62 if i % 2 else 0xA87B48, 4)
            o.tournage([(1.5, 0.1), (1.62, 0.5), (1.25, 0.72), (0.9, 0.35), (0, 0.25)], 'chaume', 0xD9A855, 14, vif=70)
            for x, z, h, t in ((-0.34, 0.1, 0.95, OR), (0.36, 0.22, 0.85, 0xFFF2D2), (0.05, -0.38, 0.9, OR)):
                oeuf(o, (x, 0.3, z), h, t, (12 * (1 if z > 0 else -1), 0, -x * 40), matiere='or' if t == OR else 'enduit')
            for a, l in ((35, 1.5), (150, 1.3), (250, 1.6)):
                with o.repere((math.sin(math.radians(a)) * 1.3, 0.5, math.cos(math.radians(a)) * 1.3), (35, a, 0)):
                    o.prisme([(-0.03, 0), (0.03, 0), (0.2, 0.45), (0.16, l * 0.8), (0, l), (-0.16, l * 0.8), (-0.2, 0.45)], 0.04, 'etoffe', 0xFFFFFF if a != 150 else 0x8E6B48, souple=0.3)
            drapeau(o, (-0.95, 0, -1.15), 3.3, 1.7, haut=0.8, r=0.08)
    for x, y, z, r in ((-2.4, 1.6, 0.2, 0.5), (2.2, 2.0, -0.3, 0.5), (2.5, 0.5, 2.0, 0.45), (-2.7, 0.3, 1.9, 0.45), (0.2, 0.4, 3.1, 0.35)):
        o.buisson((x, y, z), r, 0x74913C)
    o.finir(mousse=0.45, budget=10000, decoupe=2.4)


# ── l'Ermitage ───────────────────────────────────────────────────────────────

def bete(o, at, tour=0, e=1.0, teinte=0xD8C8B0, garrot=1.05, long=1.15, gros=0.27, cou=(0.32, 0.45), tete=0.42, museau=0.55, oreilles=0.2, queue=0.35, matiere='enduit'):
    """Un quadrupède en quelques volumes, tourné vers +x : cerf, loup, mulet selon les mesures."""
    with o.repere(at, tour, e):
        y = garrot - gros * 0.8
        boule(o, long * 0.55, gros, gros * 0.82, matiere, teinte, (0, y, 0))
        boule(o, long * 0.26, gros * 1.12, gros * 0.95, matiere, teinte, (long * 0.27, y + 0.02, 0))
        for x in (-long * 0.38, long * 0.36):
            for s in (-1, 1):
                o.tube([(x, y, s * gros * 0.5), (x - 0.05 * (x < 0), y * 0.45, s * gros * 0.55), (x + 0.02, 0, s * gros * 0.55)], [gros * 0.42, gros * 0.22, gros * 0.2], matiere, teinte, 5)
        n = (long * 0.42 + cou[0], y + cou[1], 0)
        o.tube([(long * 0.32, y + 0.02, 0), n], [gros * 0.72, gros * 0.42], matiere, teinte, 6)
        o.tube([(n[0] - 0.08, n[1] + 0.05, 0), (n[0] + tete * 0.45, n[1] - 0.02, 0), (n[0] + tete, n[1] - 0.12, 0)], [gros * 0.45, gros * 0.46, gros * 0.46 * museau], matiere, teinte, 6)
        boule(o, 0.05, 0.05, gros * 0.22, 'uni', 0x2A2020, (n[0] + tete + 0.01, n[1] - 0.1, 0), detail=0)
        for s in (-1, 1):
            o.tournage([(oreilles * 0.35, 0), (0, oreilles)], matiere, teinte, 4, (n[0], n[1] + gros * 0.35, s * gros * 0.28), (s * 28, 0, 8))
        o.tube([(-long * 0.52, y + gros * 0.4, 0), (-long * 0.52 - queue * 0.6, y + gros * 0.2, 0), (-long * 0.52 - queue, y - queue * 0.4, 0)], [gros * 0.2, gros * 0.32, 0.01], matiere, teinte, 5)
        return n


def coquille(o, r, at, tour=0, penche=0, teinte=0xFFE9C4):
    """La coquille des pèlerins, à neuf côtes."""
    with o.repere(at, (-penche, tour, 0)):
        def f(u, v):
            a, k = (0.5 - u) * 3.7, (0.08 + 0.92 * v) * r * (0.93 + 0.07 * math.cos(u * 9 * 2 * math.pi - math.pi * 9))
            return (math.sin(a) * k, math.cos(a) * k, 0.24 * r * math.sin(min(1, v * 1.1) * math.pi) + 0.06 * r * v * math.cos(u * 18 * math.pi - math.pi * 9))
        o.nappe(f, 'enduit', teinte, 36, 3, 0, 1, 1)
        o.pave(r * 0.55, r * 0.3, r * 0.2, 'enduit', teinte, (0, -r * 0.3, 0.02), biseau=0.05)
        o.prisme([(math.sin(a) * r * 0.97, math.cos(a) * r * 0.97) for a in np.linspace(-1.85, 1.85, 12)] + [(0, -r * 0.2)], 0.06, 'enduit', 0xC98A5A)


def ermitage_demeure_1():
    """L'hospice des Pèlerins : une salle basse au toit vert, ses croix, son chaudron et une coquille géante."""
    o = Demeure('ermitage-demeure-1', 21)
    o.dalles(2.6, 1.4, (-0.6, 0, 2.2), nombre=13)
    with o.repere((0.35, 0, -0.45), -32):
        o.pave(2.9, 0.8, 4.9, 'moellon', BLOND, biseau=0.06)
        o.pave(2.7, 2.3, 4.7, 'enduit', 0xF0E4C8, biseau=0.04)
        for s in (-1, 1):
            for z in (-2.2, -0.75, 0.75, 2.2):
                o.pave(0.18, 2.15, 0.18, 'bois_sombre', at=(s * 1.32, 0, z), biseau=0)
            o.pignon(2.7, 1.7, (0, 2.3, s * 2.2), 0 if s > 0 else 180, 'planche', 0xB9A078)
        o.toit(4.7, 2.7, 1.6, (0, 2.3, 0), 90, matiere='bardeau', teinte=VERT, creux=0.2, debord=0.28, teinte_faitage=0x9AA08A)
        o.cheminee(1.3, (-0.35, 3.1, -0.2), 0.55)
        for z in (-1.4, 0.1, 1.45):
            o.fenetre(0.7, 0.8, (1.36, 0.8, z), 90, cadre='bois_sombre', arche=False, volets=0x5E7A5A if z != 0.1 else None)
        o.lucarne(0.8, 0.55, (0.95, 2.75, 0.8), 90, matiere='bardeau', teinte=VERT, mur='planche', teinte_mur=0xB9A078)
        # le clocheton
        with o.repere((0, 3.55, -1.75)):
            o.pave(0.75, 0.7, 0.75, 'planche', 0xA98C64, biseau=0.02)
            o.poivriere(0.72, 0.8, (0, 0.65, 0), 'bardeau', VERT, cotes=4, epi=False)
            croix(o, (0, 1.35, 0), 0.95, 32, 'or', OR, 0.1)
        # le porche
        with o.repere((0, 0, 2.35)):
            o.porte(1.2, 1.75, (0, 0, 0.03), marches=0)
            for s in (-1, 1):
                o.pave(0.5, 0.5, 0.5, 'moellon', BLOND, (s * 1.0, 0, 1.25), biseau=0.05)
                o.pave(0.2, 1.4, 0.2, 'bois_sombre', at=(s * 1.0, 0.45, 1.25), biseau=0.02)
            o.toit(1.5, 2.2, 1.05, (0, 1.8, 0.75), 90, matiere='bardeau', teinte=VERT, debord=0.28, rive=0.12, nu=4, nv=3, teinte_faitage=0x9AA08A)
            o.lanterne((0.75, 1.75, 1.5), 1.2)
            coquille(o, 0.8, (0, 2.8, 1.66), 0, 14)
    # le bourdon et sa gourde, plus hauts que la porte
    with o.repere((-2.75, 0, 1.2), (4, 0, 9)):
        o.tube([(0, 0, 0), (0.02, 2.0, 0), (0, 3.6, 0)], [0.1, 0.085, 0.08], 'bois', 0xE6B878, 6)
        boule(o, 0.17, 0.17, 0.17, 'or', OR, (0, 3.7, 0))
        o.tournage([(0, 0), (0.27, 0.12), (0.3, 0.32), (0.15, 0.52), (0.19, 0.68), (0.07, 0.86), (0, 0.9)], 'enduit', 0xC97F36, 10, (0.24, 2.2, 0.12), vif=80)
        o.nappe(lambda u, v: (0.1 + (u - 0.5) * 0.32, 2.2 - v * 1.0, 0.12 + 0.05 * math.sin(v * 5)), 'etoffe', ROUGE, 1, 3, 0.015, 0.3, 1.0, souple=lambda u, v: v * 0.6)
    # le calvaire
    o.roche(1.4, 0.55, 1.2, 8, 1, 0xCBC7B8, (-3.0, 0, -0.5))
    croix(o, (-3.0, 0.3, -0.5), 2.2, 25, e=0.19)
    croix(o, (-3.55, 0, 0.25), 1.2, 10, e=0.14)
    # la soupe
    with o.repere((2.35, 0, 2.2)):
        feu(o, (0, 0, 0), 0.5, 7, 0.6)
        for a in (0, 120, 240):
            o.tube([(0.75 * math.sin(math.radians(a)), 0, 0.75 * math.cos(math.radians(a))), (0, 1.75, 0)], 0.045, 'bois_sombre', n=4)
        o.tournage([(0, 0.62), (0.3, 0.68), (0.42, 0.9), (0.36, 1.12), (0.42, 1.18), (0.3, 1.18), (0, 1.1)], 'fer', 0x5C606A, 11)
    o.pave(1.5, 0.12, 0.42, 'planche', 0xC9A270, (1.0, 0.42, 2.75), 14, biseau=0.03)
    for s in (-0.5, 0.5):
        o.pave(0.14, 0.42, 0.36, 'bois_sombre', at=(1.0 + s, 0, 2.75 - s * 0.25), tour=14, biseau=0)
    for x, z, r in ((3.0, -1.2, 0.5), (-1.7, 0.6, 0.4), (1.9, 0.7, 0.35)):
        o.buisson((x, 0, z), r)
    o.finir(mousse=0.55, budget=7500, decoupe=2.0)


def hibou(o, at, h=1.0, tour=0, teinte=0xB08E68, oeil=0xFFB52E):
    with o.repere(at, tour, h):
        boule(o, 0.29, 0.42, 0.27, 'chaume', teinte, (0, 0.4, 0))
        boule(o, 0.2, 0.3, 0.12, 'enduit', 0xEAD9BC, (0, 0.38, 0.17))
        boule(o, 0.3, 0.24, 0.25, 'chaume', teinte, (0, 0.84, 0.02))
        for s in (-1, 1):
            boule(o, 0.09, 0.32, 0.2, 'chaume', 0x8A6A4A, (s * 0.28, 0.4, -0.02), (0, 0, s * 8))
            with o.repere((s * 0.12, 0.88, 0.23), (75, s * 12, 0)):
                o.cylindre(0.13, 0.04, 'enduit', 0xF7EBD2, n=9)
                o.cylindre(0.095, 0.06, 'uni', oeil, n=9, eclat=0.9)
                o.cylindre(0.045, 0.08, 'uni', 0x140E0C, n=7)
            o.tournage([(0.08, 0), (0, 0.26)], 'chaume', 0x8A6A4A, 4, (s * 0.2, 0.98, 0.02), (0, 0, -s * 22))
        o.tournage([(0.055, 0), (0, 0.16)], 'or', OR, 4, (0, 0.82, 0.24), (150, 0, 0))


def ermitage_demeure_2():
    """La clairière des Chouettes : un colombier dont les deux lucarnes rondes sont des yeux."""
    o = Demeure('ermitage-demeure-2', 22)
    o.dalles(1.8, 1.2, (0, 0, 2.2), nombre=9)
    o.tournage([(1.95, 0), (1.75, 0.5), (1.58, 1.4), (1.5, 3.9), (1.62, 5.0)], 'moellon', 0xEDE6D8, 18, vif=50)
    # le chemin de ronde de bois
    o.tournage([(1.5, 4.0), (1.98, 4.32), (1.98, 4.46), (1.5, 4.46)], 'planche', 0xB9946A, 16, vif=40)
    for i in range(12):
        a = math.radians(i * 30 + 15)
        o.pave(0.14, 0.8, 0.14, 'bois_sombre', at=(math.sin(a) * 1.88, 4.4, math.cos(a) * 1.88), tour=i * 30 + 15, biseau=0)
    o.tournage([(1.86, 4.82), (1.97, 4.82), (1.97, 4.92), (1.86, 4.92), (1.86, 4.82)], 'bois_sombre', n=16)
    # le chapeau
    o.tournage([(2.1, 4.98), (2.5, 4.94), (2.05, 5.5), (1.15, 6.6), (0.55, 7.35)], 'bardeau', 0x93AC7C, 18, vif=70, repete=6)
    for i in range(8):
        a = math.radians(i * 45 + 22)
        o.tube([(math.sin(a) * r, y + 0.04, math.cos(a) * r) for r, y in ((2.48, 5.0), (2.05, 5.52), (1.15, 6.62), (0.55, 7.35))], 0.06, 'bois_sombre', n=4)
    o.tournage([(0.6, 7.25), (0.72, 7.35), (0.72, 7.45), (0, 7.45)], 'planche', 0xB9946A, 10)
    o.cylindre(0.3, 0.7, 'uni', 0xFFC766, n=8, at=(0, 7.42, 0), eclat=0.9)
    for i in range(6):
        a = math.radians(i * 60)
        o.pave(0.1, 0.75, 0.1, 'bois_sombre', at=(math.sin(a) * 0.5, 7.42, math.cos(a) * 0.5), biseau=0)
    o.poivriere(0.85, 1.15, (0, 8.1, 0), 'bardeau', 0x93AC7C, 10)
    # le regard : deux grands yeux ronds, un bec
    for s in (-1, 1):
        with o.repere((s * 0.62, 3.0, 1.36), (84, s * 24, 0)):
            o.tournage([(0.44, 0), (0.62, 0), (0.62, 0.2), (0.44, 0.26), (0.44, 0)], 'bois_sombre', 0xF0E0C8, 16, vif=40)
            o.cylindre(0.46, 0.1, 'uni', 0xFFB42E, n=16, eclat=1.0)
            o.cylindre(0.21, 0.15, 'uni', 0x15100C, n=12)
            boule(o, 0.06, 0.05, 0.06, 'uni', 0xFFFFFF, (0.09, 0.15, -0.09), detail=0, eclat=0.6)
        o.pave(1.15, 0.2, 0.34, 'bois_sombre', at=(s * 0.66, 3.52, 1.5), tour=(0, s * 24, s * 17), biseau=0.04)
    o.tournage([(0.28, 0), (0.2, 0.22), (0, 0.72)], 'or', 0xD9942E, 4, (0, 2.72, 1.62), (168, 0, 0), vif=10)
    o.porte(1.05, 1.6, (0, 0, 1.72), marches=0)
    with o.repere((0, 0, 1.62)):
        o.toit(1.0, 1.5, 0.6, (0, 1.72, 0.25), 90, matiere='bardeau', teinte=0x93AC7C, debord=0.15, rive=0.1, nu=3, nv=2)
    # les nichoirs
    for a, y in ((62, 2.3), (50, 1.4), (85, 3.3), (-58, 2.1), (-80, 3.2), (-72, 1.2), (110, 2.0)):
        b = math.radians(a)
        with o.repere((math.sin(b) * 1.53, y, math.cos(b) * 1.53), a):
            o.pave(0.44, 0.4, 0.14, 'planche', 0xD0A878, biseau=0.02)
            o.pave(0.26, 0.26, 0.17, 'uni', 0x15100C, (0, 0.07, 0), biseau=0)
            o.pave(0.5, 0.08, 0.36, 'bois_sombre', at=(0, -0.06, 0.12), biseau=0)
    # le lierre
    for a, y, r in ((-35, 0.5, 0.55), (-42, 1.3, 0.5), (-52, 2.6, 0.45), (38, 0.5, 0.5), (28, 1.6, 0.3), (-95, 1.8, 0.6), (105, 0.9, 0.6), (-48, 4.0, 0.42), (72, 4.1, 0.38)):
        b = math.radians(a)
        o.feuillage(r, r * 1.15, 0.3, 14, 0.5, 0x64923A, 0, (math.sin(b) * 1.66, y, math.cos(b) * 1.66), a)
    # les potences, leurs lanternes, et la hulotte
    for a, y in ((-70, 4.75), (74, 4.55)):
        with o.repere((0, y, 0), a):
            o.pave(0.17, 0.17, 1.7, 'bois', 0xC89A60, (0, 0, 2.55), biseau=0.02)
            o.lanterne((0, 0.05, 3.2), 1.7)
    hibou(o, (1.75, 0.95, 1.95), 1.25, 20)
    o.tournage([(0.48, 0), (0.36, 0.25), (0.34, 0.98), (0, 1.0)], 'ecorce', 0xC8AE8C, 9, (1.75, 0, 1.95))
    o.tournage([(0.34, 0), (0, 0.02)], 'bois', 0xF6DDB0, 9, (1.75, 0.99, 1.95), repete=1)
    for x, z, r in ((-1.9, 1.0, 0.5), (2.1, 0.3, 0.45), (-1.4, 1.75, 0.35)):
        o.buisson((x, 0, z), r)
    o.finir(mousse=0.55, budget=8000, decoupe=2.0)


def crane(o, at, e=1.0, tour=0, os=0xF3E8CC):
    """Un crâne de loup, crocs dehors, tourné vers +z."""
    with o.repere(at, tour, e):
        boule(o, 0.42, 0.36, 0.4, 'enduit', os, (0, 0.05, -0.1))
        o.tube([(0, 0.0, 0.1), (0, -0.08, 0.5), (0, -0.14, 0.85)], [0.3, 0.2, 0.15], 'enduit', os, 7)
        for s in (-1, 1):
            boule(o, 0.12, 0.13, 0.08, 'uni', 0x1A1010, (s * 0.2, 0.12, 0.24), (0, s * 25, 0), detail=0)
            boule(o, 0.16, 0.07, 0.2, 'enduit', os, (s * 0.38, -0.08, 0.05))
            o.tournage([(0.055, 0), (0, 0.3)], 'enduit', 0xFFF8E6, 4, (s * 0.12, -0.2, 0.78), (180, 0, 0))
            o.tournage([(0.045, 0), (0, 0.18)], 'enduit', 0xFFF8E6, 4, (s * 0.16, -0.18, 0.55), (180, 0, 0))
        boule(o, 0.06, 0.06, 0.05, 'uni', 0x1A1010, (0, -0.06, 0.97), detail=0)


def ermitage_demeure_3():
    """Le chenil des Brumes : une tanière sous un roc penché, des pieux, et le crâne du premier loup."""
    o = Demeure('ermitage-demeure-3', 23)
    disque(o, 2.7, (0, 0.05, 0.8), 'enduit', 0xB8A68E, 2.1, 20)
    roc = 0xC4C6BE
    for i, (x, z, l, h, d) in enumerate(((-2.1, -1.0, 2.0, 1.9, 2), (2.2, -0.9, 2.2, 2.0, 2), (0, -2.3, 3.6, 2.4, 2), (-3.0, 0.4, 1.5, 1.2, 1), (3.1, 0.5, 1.5, 1.2, 1), (-1.4, -1.9, 1.9, 2.4, 1))):
        o.roche(l, h, l * 0.85, 60 + i, d, roc, (x, 0, z), i * 47, facettes=12)
    o.roche(4.9, 1.9, 3.1, 71, 2, roc, (0.15, 1.75, -1.35), (12, 8, -7), facettes=11, enfonce=0)
    # la gueule sombre et son boisage
    o.pave(2.9, 1.9, 0.1, 'uni', 0x100C0C, (0, 0, -0.75), biseau=0)
    for s in (-1, 1):
        o.tube([(s * 1.3, 0, 0.15), (s * 1.12, 1.95, -0.05)], 0.16, 'ecorce', 0xD0B08C, 7)
    o.tube([(-1.75, 1.92, 0.05), (0, 2.02, 0.12), (1.75, 1.88, 0.0)], 0.18, 'ecorce', 0xD0B08C, 7)
    for x in (-0.85, -0.5, 0.55, 0.9):
        o.prisme([(-0.13, 0), (0.13, 0), (0.05, -0.55 - 0.2 * abs(x)), (-0.05, -0.4)], 0.03, 'etoffe', ROUGE if x < 0 else 0x9A7A5A, (x, 1.85, 0.2), souple=0.3)
    crane(o, (0, 2.3, 0.3), 1.15)
    feu(o, (-0.25, 0.03, 1.0), 0.42, 7, 0.95)
    # la palissade, ouverte devant
    pieux(o, [(-3.1, 0, 1.1), (-2.3, 0, 2.2), (-1.0, 0, 2.85)], 1.25, 0.14, 0.27, 0xD8B890)
    pieux(o, [(0.55, 0, 2.9), (1.9, 0, 2.5), (3.0, 0, 1.4)], 1.25, 0.14, 0.27, 0xD8B890)
    for x, z in ((-0.8, 2.9), (0.4, 2.95)):
        o.tube([(x, 0, z), (x, 1.75, z)], 0.13, 'ecorce', 0xD8B890, 6)
        o.tournage([(0.1, 0), (0.22, 0.22), (0.18, 0.22), (0, 0.1)], 'fer', 0x4A4C52, 7, (x, 1.7, z))
        for k, t in ((1, 0xFF8A26), (0.6, 0xFFD060)):
            o.tournage([(0.04, 0), (0.15 * k, 0.16), (0, 0.6 * k)], 'uni', t, 6, (x, 1.86, z + 0.05 * (1 - k)), eclat=1.0, souple=0.3)
        o.foyers.append((x, 2.1, z))
    # la meute
    loup = dict(garrot=0.92, long=1.15, gros=0.27, cou=(0.2, 0.3), tete=0.44, museau=0.5, oreilles=0.22, queue=0.6, matiere='etoffe')
    bete(o, (1.25, 0.03, 1.5), -40, 1.55, 0xD6D0C4, **loup)
    bete(o, (-1.6, 0.03, 1.5), 215, 1.3, 0x8F8880, **loup)
    # la carcasse
    for i in range(4):
        x = 2.0 + i * 0.27
        o.tube([(x, 0, 3.0), (x + 0.03, 0.62 - 0.07 * i, 3.1), (x + 0.05, 0.75 - 0.07 * i, 3.45)], [0.06, 0.055, 0.01], 'enduit', 0xF3E8CC, 5)
    for x, y, z, h in ((-1.55, 1.9, -1.9, 2.4), (1.3, 3.0, -1.6, 2.5), (2.35, 1.7, -1.5, 1.9), (-2.9, 0.7, -0.6, 1.7)):
        sapin(o, (x, y, z), h)
    drapeau(o, (2.7, 1.0, 0.2), 1.7, 0.85)
    for x, y, z, r in ((-2.6, 0, 2.8, 0.35), (3.3, 0, 1.9, 0.4), (-0.9, 3.1, -0.9, 0.42)):
        o.buisson((x, y, z), r, 0x67863C)
    o.finir(mousse=0.55, budget=8500, decoupe=2.2)


def ermitage_demeure_4():
    """La loge des Veneurs : une cabane sur pilotis au toit vert-de-gris, coiffée d'une ramure immense."""
    o = Demeure('ermitage-demeure-4', 24)
    b = 0xDCC09A
    with o.repere((0, 0, -0.1), 16):
        for x in (-2.0, 2.0):
            for z in (-1.5, 1.5):
                o.roche(1.0, 0.4, 0.9, int(x * 3 + z + 20), 1, 0xC4C6BE, (x, 0, z))
                o.tube([(x * 1.08, 0, z * 1.1), (x, 2.5, z)], [0.27, 0.21], 'ecorce', b, 8)
                o.tournage([(0.3, 1.0), (0.32, 1.12), (0.3, 1.24)], 'chaume', 0xE8CC96, 8, (x * 1.045, 0, z * 1.055))
            o.tube([(x, 0.9, -1.4), (x, 2.4, 0.9)], 0.1, 'ecorce', b, 5)
        o.tube([(-1.9, 0.9, 1.55), (0.6, 2.4, 1.5)], 0.1, 'ecorce', b, 5)
        # le plancher
        for i in range(9):
            o.pave(0.5, 0.16, 3.9, 'planche', 0xD6AE7C if i % 2 else 0xC49A68, (-2.2 + i * 0.55, 2.5, 0), 0.8 * (-1) ** i, biseau=0.03)
        # la cabane
        with o.repere((0.95, 2.62, -0.35)):
            o.pave(2.5, 1.7, 2.4, 'planche', 0xA9B49A, biseau=0.03)
            for x in (-1.22, 1.22):
                for z in (-1.17, 1.17):
                    o.pave(0.22, 1.75, 0.22, 'bois_sombre', at=(x, 0, z), biseau=0.02)
            for s in (-1, 1):
                o.pignon(2.4, 1.55, (s * 1.1, 1.7, 0), 90 * s, 'planche', 0xA9B49A)
            o.toit(2.5, 2.4, 1.55, (0, 1.7, 0), matiere='bardeau', teinte=0x7CC4B4, debord=0.38, rive=0.55, creux=0.12, faitage='bois_sombre', teinte_faitage=0xFFFFFF)
            for s in (-1, 1):
                for t in (-1, 1):
                    o.tube([(s * 1.72, 2.55, -t * 0.95), (s * 1.8, 3.75, t * 0.4)], 0.09, 'ecorce', b, 5)
            o.porte(0.95, 1.22, (-0.55, 0, 1.2), arche=False, cadre='bois_sombre')
            o.fenetre(0.65, 0.5, (0.6, 0.55, 1.22), arche=False, cadre='bois_sombre')
            o.fenetre(0.8, 0.75, (1.26, 0.6, 0), 90, arche=False, cadre='bois_sombre')
            bois_de_cerf(o, (0, 3.2, 0.12), 1.7)
            crane(o, (0, 3.15, 0.35), 0.95)
        # la toile de l'affût
        o.nappe(lambda u, v: (-2.45 + u * 2.2, 4.2 + 0.3 * u - 0.25 * math.sin(u * math.pi) - 0.35 * v, -1.5 + v * 3.1), 'etoffe', 0xC9B48C, 5, 4, 0.03, 2.2, 3.1, souple=lambda u, v: 0.25 * math.sin(u * math.pi) * v)
        for z in (-1.5, 1.6):
            o.tube([(-2.38, 2.5, z), (-2.5, 4.4 if z < 0 else 4.1, z)], 0.09, 'ecorce', b, 6)
        o.lanterne((-2.4, 3.95, 1.75), 1.5)
        # la rambarde
        with o.repere((0, 2.65, 0)):
            cloture(o, 3.7, (-2.35, 0, 0), 90, 0.7)
            cloture(o, 2.1, (1.25, 0, 1.85), 0, 0.7)
            cloture(o, 0.8, (-1.95, 0, 1.85), 0, 0.7)
        # l'échelle
        with o.repere((-0.7, 0, 0)):
            for s in (-1, 1):
                o.tube([(s * 0.42, 0, 3.2), (s * 0.42, 2.85, 1.85)], 0.075, 'ecorce', b, 5)
            for i in range(8):
                t = (i + 0.6) / 8.2
                o.pave(0.95, 0.09, 0.26, 'planche', 0xD6AE7C, (0, 2.8 * t, 3.2 - 1.33 * t), biseau=0)
        # peau tendue, épieux, carquois
        o.prisme([(-0.4, 0.1), (-0.15, 0), (0, -0.2), (0.15, 0), (0.4, 0.1), (0.3, 0.5), (0.42, 0.95), (0.1, 0.95), (0, 1.15), (-0.1, 0.95), (-0.42, 0.95), (-0.3, 0.5)], 0.04, 'etoffe', 0xB98A5C, (1.9, 0.75, 1.78), 0, souple=0.2)
        o.tube([(1.2, 1.95, 1.68), (2.9, 1.95, 1.68)], 0.05, 'ecorce', b, 4)
        for i, x in enumerate((1.95, 2.15, 2.35)):
            o.tube([(x, 2.6, 1.9), (x + 0.15 * (i - 1), 4.9, 1.55)], 0.045, 'bois', n=4)
            o.tournage([(0, 0), (0.11, 0.14), (0, 0.55)], 'fer', 0xD5D9E2, 4, (x + 0.15 * (i - 1), 4.85, 1.55), (-8, 0, 0))
    # l'arc géant contre un pilier
    with o.repere((-2.35, 0.05, 2.15), (-12, 24, 0)):
        o.tube([(-0.05, 0, 0), (-0.42, 0.6, 0), (-0.5, 1.2, 0), (-0.42, 1.8, 0), (-0.05, 2.4, 0)], [0.03, 0.07, 0.09, 0.07, 0.03], 'bois', 0xE09A50, 6)
        o.tube([(-0.05, 0.03, 0), (-0.05, 2.37, 0)], 0.02, 'etoffe', IVOIRE, 3)
    o.grume(1.5, 0.2, (1.3, 0.2, 0.9), 25)
    o.grume(1.4, 0.18, (1.5, 0.18, 1.35), 15)
    for x, z, r in ((2.6, 2.0, 0.42), (-2.9, -1.3, 0.5), (0.6, -1.4, 0.4)):
        o.buisson((x, 0, z), r)
    o.finir(mousse=0.4, budget=8500, decoupe=2.2)


def ermitage_demeure_5():
    """Le bassin des Cerfs : l'eau froide, les chênes à rubans, et le cerf blanc venu boire."""
    o = Demeure('ermitage-demeure-5', 25)
    disque(o, 3.0, (0, 0.05, 0.3), 'enduit', 0xB9B48C, 2.6, 22)
    # la margelle
    for i in range(16):
        a = math.radians(i * 22.5)
        if i in (1, 2):
            continue
        o.pave(0.68, 0.62 + 0.1 * (i % 3), 0.48, 'taille', 0xD3CFC0 if i % 2 else 0xBDB9A8, (math.sin(a) * 1.62, 0, 0.45 + math.cos(a) * 1.62), i * 22.5 + (i % 3) * 3, biseau=0.09)
    o.bassin(1.5, (0, 0.5, 0.45), 0x2FA9A6, eclat=0.12)
    # le trop-plein : deux chutes et une mare devant à droite
    o.nappe(lambda u, v: (0.98 + (u - 0.5) * (0.75 + 0.5 * v) + 0.35 * v, 0.5 - 0.42 * min(1, v * 1.3) ** 2, 1.72 + v * 1.0), 'eau', 0x6FD6DA, 3, 6, 0, 0.9, 1.5, eclat=0.3)
    o.bassin(0.95, (1.5, 0.09, 2.85), 0x3FBDB6, 0.6, 14, eclat=0.12)
    for i in range(9):
        a = i * 0.7 + 0.1
        o.roche(0.55, 0.38, 0.5, 80 + i, 1, 0xBFC2B4, (1.5 + math.cos(a) * 1.12, 0, 2.85 + math.sin(a) * 0.72), i * 40, facettes=20)
    # l'oratoire et sa ramure
    with o.repere((-1.25, 0, -1.55), 24):
        for x in (-0.85, 0.85):
            for z in (-0.65, 0.65):
                o.pave(0.5, 1.0, 0.5, 'moellon', BLOND, (x, 0, z), biseau=0.05, evase=0.8)
                o.pave(0.22, 1.2, 0.22, 'bois_sombre', at=(x, 0.95, z), biseau=0.02)
        o.pave(1.9, 1.5, 0.2, 'moellon', BLOND, (0, 0, -0.7), biseau=0.04)
        for s in (-1, 1):
            o.pignon(1.6, 1.15, (0, 2.1, s * 0.85), 0, 'planche', 0xB9A078, 0.12)
        o.pave(2.1, 0.2, 0.2, 'bois_sombre', at=(0, 2.05, 0.75), biseau=0.02)
        o.toit(1.9, 1.7, 1.15, (0, 2.1, 0), 90, matiere='bardeau', teinte=0x86C4A8, debord=0.42, rive=0.3, faitage='bois_sombre', teinte_faitage=0xFFFFFF, nu=5, nv=4)
        bois_de_cerf(o, (0, 3.25, 1.2), 1.35)
        # la source sort d'une auge
        o.pave(0.6, 0.3, 1.1, 'taille', 0xC9C6B6, (0, 0.75, 0.55), biseau=0.05)
        o.pave(0.7, 0.8, 0.7, 'moellon', BLOND, (0, 0, 0.3), biseau=0.05)
        o.nappe(lambda u, v: ((u - 0.5) * (0.42 + 0.2 * v), 1.07 - 0.55 * v ** 2.2, 0.85 + 0.62 * v ** 0.7), 'eau', 0x9FEAEA, 2, 6, 0, 0.5, 1.2, eclat=0.35)
    # le cercle de hêtres et leurs rubans
    chene(o, (2.15, 0, -1.5), 4.4, 1.75, 0x7C9C46, 160, 6, 30, 0.35)
    chene(o, (-3.0, 0, 0.35), 3.0, 1.1, 0x6E9440, 60, 4, 24, 0.2)
    chene(o, (0.5, 0, -2.7), 3.3, 1.15, 0x5F8638, 10, 4, 22, 0.1)
    for x, y, z in ((1.35, 2.55, -0.4), (2.6, 2.7, -0.2), (3.25, 2.5, -1.0), (-2.7, 1.75, 1.05), (-3.35, 1.7, 0.95)):
        rubans(o, (x, y, z), 3, 0.95)
    # la pierre levée, la lampe des Sagnes
    o.roche(0.85, 1.7, 0.6, 33, 2, 0xD0CEC4, (0.9, 0, -1.55), 10, facettes=12)
    o.roche(0.7, 0.55, 0.6, 34, 1, 0xBFC2B4, (-2.05, 0, 2.05))
    with o.repere((-2.05, 0.5, 2.05)):
        o.pave(0.1, 1.2, 0.1, 'bois_sombre', biseau=0)
        o.lanterne((0, 1.55, 0), 1.6)
    n = bete(o, (1.95, 0.06, 0.55), 180, 1.35, 0xFFFFFF, garrot=1.15, long=1.1, gros=0.25, cou=(0.38, 0.5), tete=0.4, museau=0.5, oreilles=0.2, queue=0.2)
    with o.repere((1.95, 0.06, 0.55), 180, 1.35):
        with o.repere((n[0], n[1] + 0.08, 0), 90):
            bois_de_cerf(o, (0, 0, 0), 0.85, teinte=OR)
    for x, z, r, t in ((-1.0, 2.75, 0.45, 0x78903C), (-0.1, 2.9, 0.36, 0x5E8636), (2.9, 1.6, 0.5, 0x5E8636), (3.1, 0.3, 0.45, 0x78903C), (-2.8, 1.6, 0.45, 0x5E8636), (-2.7, -1.7, 0.6, 0x5E8636)):
        o.buisson((x, 0, z), r, t)
    o.finir(mousse=0.6, budget=9000, decoupe=2.2)


def colosse(o, at, h=4.0, tour=0, teinte=(1.15, 1.12, 1.04)):
    """Un géant de granit qui sort de la falaise jusqu'aux genoux."""
    p = dict(matiere='roche', teinte=teinte)
    with o.repere(at, tour, h / 4):
        boule(o, 0.78, 0.6, 0.5, at=(0, 2.45, 0), detail=2, doux=0.6, **p)
        boule(o, 0.6, 0.65, 0.42, at=(0, 1.75, 0), doux=0.6, **p)
        for s in (-1, 1):
            boule(o, 0.38, 0.26, 0.2, at=(s * 0.33, 2.6, 0.38), doux=0.7, **p)
            boule(o, 0.36, 0.34, 0.36, at=(s * 0.85, 2.68, 0), doux=0.7, **p)
            o.tube([(s * 0.42, 1.25, 0.05), (s * 0.5, 0.7, 0.45), (s * 0.52, 0, 0.35)], [0.42, 0.36, 0.3], 'roche', teinte, 8)
        # un bras au repos, l'autre sur la massue
        o.tube([(-0.95, 2.6, 0.05), (-1.12, 1.95, 0.2), (-0.7, 1.45, 0.62)], [0.27, 0.22, 0.17], 'roche', teinte, 7)
        boule(o, 0.22, 0.2, 0.22, at=(-0.6, 1.42, 0.68), **p)
        o.tube([(0.95, 2.6, 0.05), (1.22, 1.98, 0.2), (1.12, 1.55, 0.6)], [0.27, 0.22, 0.17], 'roche', teinte, 7)
        boule(o, 0.22, 0.2, 0.22, at=(1.12, 1.5, 0.68), **p)
        o.tube([(1.12, 1.75, 0.68), (1.12, 0.8, 0.75), (1.12, 0.0, 0.8)], [0.12, 0.17, 0.36], 'roche', teinte, 7)
        # la tête : arcade, nez, grande barbe
        o.tube([(0, 2.85, 0), (0, 3.2, 0.08)], 0.26, 'roche', teinte, 7)
        boule(o, 0.38, 0.45, 0.4, at=(0, 3.48, 0.08), detail=2, doux=0.8, **p)
        o.pave(0.62, 0.13, 0.2, 'roche', teinte, (0, 3.55, 0.4), biseau=0.04)
        o.pave(0.14, 0.3, 0.2, 'roche', teinte, (0, 3.28, 0.46), biseau=0.04)
        o.tournage([(0.36, 0), (0.33, 0.25), (0.18, 0.6), (0, 0.85)], 'roche', (1.35, 1.32, 1.24), 7, (0, 3.32, 0.24), (164, 0, 0))
        for s in (-1, 1):
            boule(o, 0.075, 0.06, 0.05, 'uni', 0xFFC24A, (s * 0.15, 3.47, 0.45), detail=0, eclat=1.0)
            boule(o, 0.13, 0.36, 0.3, at=(s * 0.36, 3.5, -0.02), doux=0.7, **p)
        # le drapé
        o.tournage([(0.85, 0.35), (0.72, 0.8), (0.62, 1.3), (0.55, 1.45)], 'roche', teinte, 9, vif=60)


def ermitage_demeure_6():
    """Le cercle des Colosses : la carrière, sa grue, et le géant que l'on réveille à coups de ciseau."""
    o = Demeure('ermitage-demeure-6', 26)
    roc = 0xC2C2B8
    disque(o, 3.3, (0, 0.04, 0.9), 'enduit', 0xD6C9A8, 2.4, 22)
    for i, (x, z, l, h) in enumerate(((-1.6, -1.7, 2.6, 4.0), (0.1, -2.2, 3.2, 5.3), (1.9, -1.7, 2.7, 4.2), (-2.8, -1.0, 2.0, 2.6), (2.95, -0.9, 2.1, 2.9), (3.35, 0.5, 1.2, 1.2), (-3.5, 0.1, 1.2, 1.1), (-0.9, -2.5, 2.2, 4.4), (1.2, -2.6, 2.2, 4.3))):
        pic(o, l * 1.1, h, (x, 0, z), 90 + i, i * 31, roc if i % 2 else 0xAEB0A8, 0.42)
    o.pave(3.2, 0.5, 2.0, 'taille', 0xC9C6B6, (0, 0, -0.4), 2, biseau=0.12)
    colosse(o, (-0.1, 0.45, -0.7), 4.5)
    # l'échafaud et la grue
    with o.repere((1.95, 0, -0.35), -8):
        for x in (-0.6, 0.6):
            for z in (-0.5, 0.5):
                o.pave(0.16, 3.6, 0.16, 'bois_sombre', at=(x, 0, z), biseau=0)
        for y in (1.2, 2.4, 3.55):
            o.pave(1.6, 0.13, 1.3, 'planche', 0xD6AE7C, (0, y, 0), 2, biseau=0.02)
        for y, s in ((0.0, 1), (1.3, -1), (2.5, 1)):
            o.pave(0.1, 1.55, 0.1, 'bois_sombre', at=(-0.55 * s, y, 0.56), tour=(0, 0, -s * 42), biseau=0)
        o.pave(1.2, 0.5, 0.03, 'etoffe', 0xB5452E, (0, 1.75, 0.66), (12, 0, 0), biseau=0)
        with o.repere((0, 3.65, 0), -18):
            o.pave(0.2, 1.2, 0.2, 'bois_sombre', biseau=0.02)
            o.tube([(0.9, 0.45, 0), (0, 1.15, 0), (-1.55, 1.75, 0.35)], [0.09, 0.1, 0.07], 'bois', 0xD8A868, 5)
            o.tube([(-1.5, 1.72, 0.35), (-1.5, 0.35, 0.4)], 0.03, 'etoffe', 0xD9C49A, 4)
            o.pave(0.62, 0.55, 0.55, 'taille', 0xEDE8DA, (-1.5, -0.2, 0.4), 20, biseau=0.06)
            o.tournage([(0.3, 0), (0.3, 0.16), (0, 0.16)], 'planche', 0xC49A68, 10, (0.25, 0.75, 0.08), (90, 0, 0))
    # la loge des carriers
    with o.repere((-2.55, 0, 0.55), 26):
        o.pave(1.8, 0.55, 1.6, 'moellon', BLOND, biseau=0.06)
        for x in (-0.75, 0.75):
            for z in (-0.65, 0.65):
                o.pave(0.18, 1.4, 0.18, 'bois_sombre', at=(x, 0.5, z), biseau=0)
        o.pave(1.5, 1.35, 0.8, 'planche', 0xB9A078, (0, 0.5, -0.3), biseau=0.02)
        o.fenetre(0.6, 0.6, (0.2, 0.95, 0.12), arche=False, cadre='bois_sombre')
        o.poivriere(1.5, 1.05, (0, 1.85, 0), 'bardeau', 0x86C4A8, cotes=4, epi=False)
        o.cheminee(0.8, (0.45, 2.3, -0.35), 0.4)
    # blocs taillés, coins et maillet géant
    for i, (x, z, c) in enumerate(((-0.9, 1.75, 0.75), (0.1, 2.35, 0.6), (-1.6, 2.5, 0.55), (1.3, 1.5, 0.85), (2.4, 1.3, 0.6), (1.45, 1.55, 0.5), (-0.75, 2.75, 0.45))):
        o.pave(c * 1.2, c * 0.85, c, 'taille', 0xEDE8DA if i % 2 else 0xD9D3C4, (x, 0.72 if i == 5 else 0, z), i * 37, biseau=0.06)
    with o.repere((0.75, 0, 2.75), (0, 24, 24)):
        o.tube([(0, 0, 0), (0, 1.9, 0)], 0.075, 'bois', 0xE6B878, 6)
        o.tube([(-0.5, 1.9, 0), (0, 1.9, 0), (0.5, 1.9, 0)], 0.3, 'planche', 0xC8955A, 9)
        for x in (-0.38, 0.38):
            o.tube([(x - 0.05, 1.9, 0), (x + 0.05, 1.9, 0)], 0.325, 'fer', 0x9A9EA8, 9)
    escalier(o, [(-1.75, 0.1, 1.55), (-1.1, 0.42, 0.6)], 0.8, 4)
    for x, y, z, h in ((-1.4, 3.3, -1.9, 1.9), (-2.7, 1.7, -1.4, 1.9), (2.6, 3.0, -2.0, 1.7), (-3.4, 0, -0.4, 1.8), (3.1, 1.9, -1.0, 1.6)):
        sapin(o, (x, y, z), h)
    for x, y, z, r in ((0.7, 4.2, -2.0, 0.45), (3.0, 0, 1.6, 0.42), (-3.2, 0, 1.9, 0.42), (-0.9, 4.0, -2.0, 0.4)):
        o.buisson((x, y, z), r, 0x67863C)
    o.finir(mousse=0.45, budget=9500, decoupe=2.4)


def ermitage_demeure_7():
    """Le nid de la Vouivre : la grotte verte, et la bête à l'escarboucle qui en déroule ses anneaux."""
    o = Demeure('ermitage-demeure-7', 27)
    roc = 0xB9BCAC
    # l'arche de roc
    for i, (a, r, l, h) in enumerate(((-82, 2.5, 1.7, 2.2), (-58, 2.45, 1.8, 3.1), (-30, 2.5, 1.9, 3.7), (0, 2.6, 2.2, 3.9), (30, 2.5, 1.9, 3.7), (58, 2.45, 1.8, 3.0), (82, 2.5, 1.7, 2.0))):
        x, z = math.sin(math.radians(a)) * r, -math.cos(math.radians(a)) * r * 0.82 + 0.1
        pic(o, l * 1.3, h * 1.08, (x, 0, z), 120 + i, i * 53, roc, 0.5)
    o.roche(4.4, 1.9, 2.5, 137, 2, roc, (0.1, 2.7, -1.2), (7, 25, 0), facettes=18, enfonce=0)
    arc = [(-1.75, 0), (1.75, 0), (1.6, 1.6), (1.1, 2.6), (0.2, 3.05), (-0.8, 2.85), (-1.5, 1.9)]
    o.prisme(arc, 0.1, 'uni', 0x06211E, (0, 0, -1.25), eclat=0.35)
    for i, x in enumerate((-1.2, -0.75, -0.25, 0.3, 0.8, 1.25)):
        o.tournage([(0.22, 0), (0.13, 0.35), (0, 0.75 + 0.3 * (i % 3))], 'roche', roc, 6, (x, 3.0 - 0.35 * abs(x), -0.35 + 0.1 * (i % 2)), (180, i * 40, 0))
    # la fosse d'eau verte et son bief
    o.bassin(2.15, (0, 0.16, 0.5), 0x22C49A, 1.95, 26, eclat=0.55)
    o.bassin(1.25, (-0.6, 0.12, 2.75), 0x3AC7A6, 0.75, 16, eclat=0.35)
    for i in range(15):
        a = math.radians(-100 + i * 14.5)
        if i in (5, 6):
            continue
        o.roche(0.72, 0.4 + 0.18 * (i % 3), 0.62, 140 + i, 1, roc, (math.sin(a) * 2.35, 0, 0.55 + math.cos(a) * 2.15), i * 40, facettes=18)
    for i, (x, z) in enumerate(((-2.0, 2.9), (-1.4, 3.45), (-0.4, 3.6), (0.55, 3.25), (0.85, 2.7))):
        o.roche(0.62, 0.4, 0.55, 160 + i, 1, roc, (x, 0, z), i * 60, facettes=18)
    # la cascade de gauche et la cabane du guetteur
    o.nappe(lambda u, v: (-2.35 + (u - 0.5) * (0.6 + 0.35 * v) + 0.45 * v, 2.1 - 1.95 * v ** 1.6, 0.0 + 0.95 * v ** 0.6), 'eau', 0x8FEDE0, 3, 7, 0, 0.8, 2.4, eclat=0.35)
    with o.repere((-2.75, 2.1, -0.7), 22):
        o.pave(1.6, 0.14, 1.5, 'planche', 0xC49A68, (0, 0, 0.1), biseau=0.02)
        o.pave(1.15, 0.95, 1.0, 'planche', 0xB9A078, (0, 0.1, 0), biseau=0.02)
        o.fenetre(0.45, 0.4, (0, 0.32, 0.52), arche=False, cadre='bois_sombre')
        for s in (-1, 1):
            o.pignon(1.0, 0.7, (s * 0.5, 1.05, 0), 90, 'planche', 0xB9A078, 0.12)
        o.toit(1.15, 1.0, 0.7, (0, 1.05, 0), matiere='bardeau', teinte=0x86C4A8, debord=0.28, rive=0.22, nu=3, nv=3, faitage='bois_sombre', teinte_faitage=0xFFFFFF)
        for x in (-0.7, 0.7):
            o.tube([(x, -2.0, 0.75), (x, 0.05, 0.75)], 0.08, 'ecorce', 0xD8B890, 5)
        o.lanterne((0.75, 1.1, 0.8), 1.2)
    # la vouivre : trois anneaux hors de l'eau, le col dressé, l'escarboucle au front
    peau, ventre = 0x9CFFDC, 0xE8E2A0
    def anneau(pts, r, n=9):
        o.tube(pts, r, 'ardoise', peau, n)
    def arche(c, d, l, h, r, m=9):
        q = [(c[0] + d[0] * l * math.cos(t), 0.0 + h * math.sin(t), c[1] - d[1] * l * math.cos(t)) for t in np.linspace(-0.25, math.pi + 0.25, m)]
        anneau(q, r, 8)
        for t in np.linspace(0.45, math.pi - 0.45, 5):
            x, y, z = c[0] + d[0] * l * math.cos(t), h * math.sin(t) + r * 0.85, c[1] - d[1] * l * math.cos(t)
            o.tournage([(0.13, 0), (0, 0.42)], 'uni', 0x1F7F74, 4, (x, y, z), (0, 0, 0))
    arche((-0.95, 0.35), (0.6, 0.35), 0.75, 1.15, 0.3)
    arche((-1.45, 1.35), (0.42, -0.3), 0.6, 0.72, 0.21)
    col = [(0.35, -0.1, 0.3), (0.75, 0.75, 0.15), (0.85, 1.55, 0.25), (0.55, 2.2, 0.6), (0.4, 2.55, 1.05)]
    anneau(col, [0.42, 0.38, 0.31, 0.26, 0.25], 10)
    for (x, y, z), k in zip(((1.02, 0.95, -0.12), (1.08, 1.5, 0.05), (0.85, 2.1, 0.25), (0.62, 2.55, 0.62)), (0.5, 0.46, 0.42, 0.38)):
        o.tournage([(0.13, 0), (0, k)], 'uni', 0x1F7F74, 4, (x - 0.05, y, z), (-30, 0, -35))
    with o.repere((0.4, 2.6, 1.15), (14, -8, 0)):
        boule(o, 0.36, 0.28, 0.42, 'ardoise', peau, (0, 0, 0.02))
        o.tube([(0, 0.02, 0.2), (0, -0.05, 0.62), (0, -0.07, 0.9)], [0.27, 0.21, 0.14], 'ardoise', peau, 8)
        o.tube([(0, -0.17, 0.15), (0, -0.26, 0.55), (0, -0.24, 0.8)], [0.2, 0.15, 0.09], 'uni', ventre, 6)
        for s in (-1, 1):
            boule(o, 0.085, 0.08, 0.07, 'uni', 0xFFD23A, (s * 0.24, 0.12, 0.28), detail=0, eclat=1.0)
            o.tube([(s * 0.22, 0.16, -0.15), (s * 0.42, 0.4, -0.5), (s * 0.4, 0.75, -0.75)], [0.09, 0.065, 0.004], 'enduit', 0xF7E7C0, 5)
            o.tournage([(0.04, 0), (0, 0.2)], 'uni', 0xFFFFFF, 4, (s * 0.1, -0.12, 0.82), (180, 0, 0))
        boule(o, 0.13, 0.15, 0.11, 'uni', 0xFF2A3C, (0, 0.3, 0.2), detail=1, eclat=0.95, doux=0.2)
        o.foyers.append((o.pile[-1] @ [0, 0.35, 0.3, 1])[:3])
    # le nid : trois œufs et des écailles
    with o.repere((2.45, 0, 2.1)):
        o.tournage([(0.85, 0), (0.92, 0.28), (0.66, 0.42), (0.45, 0.2), (0, 0.16)], 'chaume', 0xB9A058, 12, vif=70)
        for i, (x, z) in enumerate(((-0.22, 0.05), (0.25, 0.12), (0.02, -0.25))):
            oeuf(o, (x, 0.16, z), 0.75, (0x7FE0C0, 0xBDF0D8, 0x54C8B0)[i], (10, i * 60, 12 - 12 * i), 'enduit')
    # la forêt d'au-dessus
    for x, y, z, h in ((-1.6, 3.5, -1.7, 1.8), (1.7, 3.5, -1.6, 1.7), (2.7, 1.7, -0.9, 1.7), (-3.3, 0.9, -1.2, 1.7)):
        sapin(o, (x, y, z), h)
    chene(o, (0.1, 4.1, -1.4), 1.6, 0.95, 0x7C9C46, 30, 4, 20, 0.15)
    for x, y, z, r in ((-0.9, 3.7, -0.2, 0.42), (1.0, 3.6, -0.2, 0.4), (3.2, 0, 1.0, 0.45), (-3.2, 0, 1.6, 0.45), (1.75, 2.9, -0.4, 0.4)):
        o.buisson((x, y, z), r, 0x67863C)
    o.finir(mousse=0.65, budget=10000, decoupe=2.4)


# ── cinq lieux de la carte ───────────────────────────────────────────────────

def galerie(o, l, h, z=0.5, teinte=0xD8B890, penche=0):
    """Une bouche de galerie : le noir, puis un cadre de rondins étayé."""
    o.pave(l, h, 0.1, 'uni', 0x0E0A0A, (0, 0, z - 0.75), biseau=0)
    for k, dz in ((1, 0), (0.88, -0.5)):
        for s in (-1, 1):
            o.tube([(s * l / 2 * 1.04 * k, -0.1, z + dz), (s * l / 2 * 0.92 * k, h, z + dz)], 0.17, 'ecorce', teinte, 7)
        o.tube([(-l / 2 * 1.25 * k, h * (1.02 + penche), z + dz + 0.04), (l / 2 * 1.25 * k, h * (1.02 - penche), z + dz + 0.04)], 0.19, 'ecorce', teinte, 7)
    for s in (-1, 1):
        o.tube([(s * l / 2 * 0.98, h * 0.62, z + 0.05), (s * l / 2 * 0.5, h * 1.0, z + 0.05)], 0.1, 'ecorce', teinte, 5)


def mine():
    """La mine : une bouche étayée dans le roc, le wagonnet plein et un pic grand comme la porte."""
    o = Demeure('mine', 31)
    disque(o, 2.1, (0, 0.04, 1.0), 'enduit', 0xA8927A, 1.6, 18)
    roc = 0xC2C2C0
    for i, (x, z, l, h, d) in enumerate(((-1.75, -0.3, 1.9, 2.4, 2), (1.8, -0.35, 1.9, 2.2, 2), (0, -1.5, 3.3, 3.2, 2), (-2.35, 0.8, 1.1, 1.0, 1), (2.4, 0.75, 1.2, 1.1, 1))):
        pic(o, l * 1.25, h * 1.05, (x, 0, z), 200 + i, i * 47, roc, 0.45)
    o.roche(3.6, 1.3, 1.9, 208, 2, roc, (0.05, 1.95, -0.55), (5, 6, 4), facettes=10, enfonce=0, doux=0.15)
    galerie(o, 2.0, 2.05, 0.6)
    # les rails et le wagonnet
    for s in (-1, 1):
        o.pave(0.1, 0.12, 3.0, 'fer', 0xB9BDC8, (s * 0.38, 0.1, 1.5), biseau=0)
    for i in range(6):
        o.pave(1.15, 0.12, 0.2, 'bois_sombre', at=(0, 0.02, 0.25 + i * 0.52), tour=(i % 3 - 1) * 5, biseau=0)
    with o.repere((0, 0.22, 1.75), 4):
        for x in (-0.42, 0.42):
            for z in (-0.4, 0.4):
                o.cylindre(0.2, 0.09, 'fer', 0x9A9EA8, n=9, at=(x + 0.045, 0.18, z), tour=(0, 0, 90))
        o.pave(1.0, 0.72, 1.3, 'planche', 0xC49A68, (0, 0.24, 0), biseau=0.03, evase=1.16)
        for z in (-0.5, 0.5):
            o.pave(1.16, 0.7, 0.1, 'fer', 0x9A9EA8, (0, 0.26, z), biseau=0, evase=1.1)
        for i, (x, z, r) in enumerate(((-0.25, -0.3, 0.55), (0.25, -0.15, 0.6), (-0.1, 0.3, 0.62), (0.28, 0.4, 0.42))):
            o.roche(r, r * 0.8, r, 220 + i, 1, (0x9AA2B4, 0xC98A5A)[i % 2], (x, 0.82, z), i * 50, facettes=9, doux=0.1)
    o.lanterne((-1.15, 2.0, 0.95), 1.7)
    # le pic
    with o.repere((1.75, 0, 1.75), (-12, -18, 14)):
        o.tube([(0, 0, 0), (0, 2.0, 0)], [0.085, 0.07], 'bois', 0xE6B878, 6)
        o.tube([(-0.85, 1.68, 0), (-0.42, 1.92, 0), (0, 2.0, 0), (0.42, 1.92, 0), (0.85, 1.68, 0)], [0.01, 0.09, 0.13, 0.09, 0.01], 'fer', 0xC9CDD6, 6)
    for i, (x, z, r) in enumerate(((-1.35, 1.75, 0.55), (-1.75, 1.4, 0.42), (-1.0, 2.15, 0.35))):
        o.roche(r, r * 0.75, r, 230 + i, 1, (0xC98A5A, 0x9AA2B4)[i % 2], (x, 0, z), i * 50, facettes=9, doux=0.1)
    for x, y, z, r in ((-1.4, 2.2, -0.6, 0.4), (1.5, 2.0, -0.7, 0.36), (2.4, 0, 1.5, 0.35), (-2.5, 0, 1.5, 0.35)):
        o.buisson((x, y, z), r, 0x6E8E3C)
    o.finir(mousse=0.45, budget=6000, decoupe=2.0)


def banque():
    """Le repaire : le coffre qui luit au fond, les crânes de ceux qui l'ont vu les premiers."""
    o = Demeure('banque', 32)
    disque(o, 2.0, (0, 0.04, 1.2), 'enduit', 0xB9A078, 1.5, 18)
    roc = 0xB6B8B4
    for i, (x, z, l, h, d) in enumerate(((-1.8, 0.0, 1.8, 2.6, 2), (1.85, -0.1, 1.8, 2.8, 2), (0.1, -1.5, 3.4, 3.7, 2), (-2.3, 1.1, 1.3, 1.2, 1), (2.45, 1.0, 1.2, 1.3, 1), (-1.7, 1.9, 0.9, 0.6, 1))):
        pic(o, l * 1.25, h * 1.08, (x, 0, z), 240 + i, i * 61, roc, 0.42)
    o.roche(4.1, 1.7, 2.4, 252, 2, roc, (0.05, 2.05, -0.8), (6, 20, -4), facettes=9, enfonce=0, doux=0.12)
    galerie(o, 2.3, 2.3, 0.65, 0xC8A880, 0.05)
    o.tube([(1.75, 0, 1.35), (0.85, 2.2, 0.75)], 0.13, 'ecorce', 0xC8A880, 6)
    # les loques du linteau
    for x, l, t in ((-0.55, 0.8, 0xD9C49A), (-0.25, 0.55, 0xD9C49A), (0.95, 1.15, ROUGE)):
        o.nappe(lambda u, v, x=x, l=l: (x + (u - 0.5) * 0.36 * (1 - 0.4 * v), 2.45 - v * l * (1 - 0.3 * abs(u - 0.4)), 0.9 + 0.06 * math.sin(v * 4)), 'etoffe', t, 2, 3, 0.015, 0.4, l, souple=lambda u, v: v * 0.6)
    # le coffre ouvert et l'or qui déborde
    with o.repere((0.1, 0.05, 1.15), -10):
        o.pave(1.35, 0.62, 0.85, 'planche', 0xB9824C, biseau=0.03)
        with o.repere((0, 0.62, -0.42), (-62, 0, 0)):
            o.pave(1.35, 0.3, 0.85, 'planche', 0xB9824C, (0, 0, 0.42), biseau=0.08)
        for x in (-0.58, 0, 0.58):
            o.pave(0.13, 0.66, 0.91, 'or', OR, (x, -0.01, 0), biseau=0)
        o.pave(0.26, 0.26, 0.06, 'or', OR, (0, 0.34, 0.45), biseau=0.02)
        boule(o, 0.6, 0.27, 0.36, 'uni', 0xFFC23A, (0, 0.6, 0), eclat=0.4)
        for i in range(16):
            a = i * 2.4
            k = 0.15 + 0.035 * i
            o.cylindre(0.11, 0.035, 'or', OR, n=7, at=(math.cos(a) * k * 0.95, 0.86 - k * 0.32, math.sin(a) * k * 0.55), tour=(20 * math.sin(a), i * 40, 20 * math.cos(a)))
        for i in range(11):
            a = i * 2.4
            o.cylindre(0.12, 0.04, 'or', OR, n=7, at=(math.cos(a) * 0.75, 0.0, 0.7 + math.sin(a) * 0.28), tour=(8, i * 40, 6))
        boule(o, 0.1, 0.12, 0.1, 'uni', 0xE8304A, (0.25, 0.86, 0.12), detail=0, eclat=0.7)
        o.foyers.append((o.pile[-1] @ [0, 0.9, 0.2, 1])[:3])
    # l'écu et la lance
    with o.repere((-1.5, 0.75, 1.5), (-20, 22, 6)):
        with o.repere((0, 0, 0), (90, 0, 0), (0.78, 1, 1.2)):
            o.tournage([(0.7, 0), (0.7, 0.06), (0.6, 0.09), (0, 0.17)], 'planche', 0xC4303A, 14)
            o.tournage([(0.62, 0.05), (0.74, 0.05), (0.74, 0.12), (0.62, 0.12)], 'fer', 0xB9BDC8, 14)
            o.tournage([(0.2, 0.1), (0.16, 0.24), (0, 0.28)], 'or', OR, 9)
    o.tube([(-1.75, 0, 1.75), (-1.45, 2.4, 1.0)], 0.05, 'bois', n=5)
    o.tournage([(0, 0), (0.13, 0.16), (0, 0.65)], 'fer', 0xD5D9E2, 4, (-1.45, 2.35, 1.0), (-18, 0, -7))
    # les curieux
    for i, (x, y, z, a) in enumerate(((0.95, 0.2, 2.1, -20), (-0.55, 0.18, 2.35, 30), (1.35, 0.17, 1.75, 50))):
        k = 1.15 - 0.15 * i
        boule(o, 0.23 * k, 0.23 * k, 0.26 * k, 'enduit', 0xF0E6CC, (x, y + 0.06, z))
        with o.repere((x, y, z), a, k):
            o.pave(0.24, 0.16, 0.2, 'enduit', 0xF0E6CC, (0, -0.17, 0.14), biseau=0.03)
            for s in (-1, 1):
                boule(o, 0.065, 0.075, 0.05, 'uni', 0x140C0C, (s * 0.09, 0.07, 0.23), detail=0)
    for x, z, a in ((0.3, 2.45, 30), (0.45, 2.3, -50)):
        o.tube([(x - 0.3, 0.08, z), (x, 0.06, z), (x + 0.3, 0.08, z)], [0.075, 0.04, 0.075], 'enduit', 0xF0E6CC, 5)
    o.lanterne((-1.05, 2.25, 1.0), 1.7)
    sapin(o, (2.0, 0.2, 1.35), 1.5)
    for x, y, z, r in ((-1.5, 2.4, -0.5, 0.4), (1.5, 2.6, -0.6, 0.4), (-2.6, 0, 1.7, 0.36)):
        o.buisson((x, y, z), r, 0x6E8E3C)
    o.finir(mousse=0.55, budget=6500, decoupe=2.0)


def garde_frontiere():
    """Le poste frontière : des pieux croisés, un feu, l'écu du comte et sa lanterne."""
    o = Demeure('garde-frontiere', 33)
    disque(o, 1.75, (0, 0.04, 0.15), 'enduit', 0xB9A078, 1.45, 18)
    # le cheval de frise
    o.tube([(-1.75, 0.95, -0.45), (1.75, 0.95, -0.45)], 0.15, 'ecorce', 0xD8B890, 7)
    for i in range(4):
        x = -1.2 + i * 0.8
        for s in (-1, 1):
            a = o.hasard.uniform(-0.12, 0.12)
            p, q = np.array([x - 0.72 * s + a, 0.0, -0.45 + s * 0.42]), np.array([x + 0.85 * s + a, 2.05 + 0.3 * (i % 2), -0.2 - s * 0.25])
            d = q - p
            o.tube([p, p + d * 0.8, q], [0.15, 0.13, 0.004], 'ecorce', 0xE2C29A if i % 2 else 0xC8A47C, 6)
            m = p + d * 0.8
            o.tube([m - d * 0.03, m + d * 0.03], 0.15, 'fer', 0x9A9EA8, 7)
    for x in (-0.9, 0.3, 1.2):
        o.tube([(x - 0.08, 0.95, -0.45), (x + 0.08, 0.95, -0.45)], 0.19, 'chaume', 0xF0D9A8, 7)
    # le poteau, sa lanterne, la bannière du comte
    with o.repere((0.15, 0, -0.1), -8):
        o.tube([(0, 0, 0), (0.02, 3.3, 0)], [0.15, 0.12], 'ecorce', 0xD8B890, 7)
        o.pave(1.9, 0.16, 0.16, 'bois_sombre', at=(0, 2.95, 0.05), biseau=0.02)
        o.lanterne((-0.8, 2.95, 0.08), 2.1)
        o.banniere(0.75, 1.45, (0.62, 2.93, 0.12))
    # l'écu géant
    with o.repere((1.12, 0.95, 0.85), (-20, -14, -5)):
        with o.repere((0, 0, 0), (90, 0, 0), (0.78, 1, 1.12)):
            o.tournage([(0.85, 0), (0.85, 0.07), (0.7, 0.12), (0, 0.22)], 'planche', 0xD2343E, 16)
            o.tournage([(0.74, 0.05), (0.89, 0.05), (0.89, 0.15), (0.74, 0.15), (0.74, 0.05)], 'fer', 0xB9BDC8, 16)
            o.tournage([(0.24, 0.12), (0.2, 0.3), (0, 0.36)], 'or', OR, 10)
        o.pave(0.09, 1.7, 0.05, 'or', OR, (0, -0.85, 0.15), biseau=0)
    o.tube([(1.75, 0, 0.6), (1.6, 2.5, -0.1)], 0.055, 'bois', n=5)
    o.tournage([(0, 0), (0.14, 0.17), (0, 0.7)], 'fer', 0xD5D9E2, 4, (1.6, 2.45, -0.1), (-15, 0, 4))
    feu(o, (-0.1, 0.02, 1.0), 0.45, 8, 1.0)
    o.tonneau((-1.4, 0, 0.55), 1.0)
    o.sac((-0.95, 0, 0.95), 0.62)
    o.caisse((-1.65, 0, -0.1), 0.6, 20)
    for x, z in ((-1.7, 1.1), (1.75, 0.1)):
        o.buisson((x, 0, z), 0.28)
    o.finir(budget=5000, decoupe=2.0)


def clef(o, at, h, tour=0):
    """Une clef d'or debout, plus haute qu'un homme."""
    with o.repere(at, tour, h):
        a = [(0.17 * math.sin(t), 0.82 + 0.17 * math.cos(t), 0) for t in np.linspace(0, 2 * math.pi, 15)]
        o.tube(a, 0.04, 'or', OR, 6)
        for t in (0.9, -0.9, math.pi):
            boule(o, 0.05, 0.05, 0.05, 'or', OR, (0.2 * math.sin(t) * 1.05, 0.82 - 0.2 * math.cos(t) * -1.05, 0), detail=0)
        o.tube([(0, 0, 0), (0, 0.66, 0)], 0.042, 'or', OR, 8)
        for y in (0.55, 0.63):
            o.tube([(0, y - 0.015, 0), (0, y + 0.015, 0)], 0.07, 'or', OR, 8)
        for y, l in ((0.05, 0.22), (0.19, 0.16)):
            o.pave(l, 0.08, 0.06, 'or', OR, (l / 2, y, 0), biseau=0.01)
        boule(o, 0.075, 0.075, 0.04, 'uni', 0xC4273A, (0, 0.82, 0), eclat=0.35)


def tente_clef():
    """La tente du gardien des clefs : toile crème, lambrequin bleu, et la clef qui dépasse tout le monde."""
    o = Demeure('tente-clef', 34)
    toile, bleu = 0xDCCBA2, 0x4A6EA8
    R, H = 1.75, 1.9
    with o.repere((0, 0, -0.25), 14):
        n = 8
        coin = [(math.sin(math.radians(a)) * R, math.cos(math.radians(a)) * R) for a in range(-180, 181, 45)]
        q = lambda a, r: (math.sin(a) * r, math.cos(a) * r)
        disque(o, R * 0.98, (0, 0.05, 0), 'etoffe', 0x9A3A34)
        o.tournage([(R * 0.93, 0), (R * 0.9, H)], 'uni', 0x2A1C18, 16, arc=360)
        # les pans de toile, ouverts devant
        def pan(a0, a1, plis, ouvert=0):
            def f(u, v):
                a = math.radians(a0 + (a1 - a0) * u)
                r = R * (1 + 0.1 * v) * (1 + 0.035 * math.sin(u * plis * 2 * math.pi) * (0.3 + v))
                x, z = q(a, r)
                return (x, H * (1 - v), z)
            o.nappe(f, 'etoffe', toile, plis * 4, 3, 0, math.radians(a1 - a0) * R, H, souple=lambda u, v: 0.15 * math.sin(v * math.pi))
        pan(38, 322, 9)
        for s in (-1, 1):
            # les rideaux relevés
            def g(u, v, s=s):
                k = 0.38 + 0.62 * abs(v - 0.55) ** 0.8 * 1.3
                a = math.radians(s * (40 - 36 * u * min(1, k)))
                x, z = q(a, R * (1.02 + 0.08 * v + 0.05 * math.sin(u * 9)))
                return (x, H * (1 - v), z)
            o.nappe(g if s < 0 else (lambda u, v, g=g: g(1 - u, v)), 'etoffe', toile, 6, 6, 0.02, 0.9, H)
        # le toit et ses galons
        o.tournage([(R * 1.12, H - 0.06), (R * 0.72, H + 0.5), (R * 0.34, H + 1.15), (0.05, H + 1.95)], 'etoffe', toile, 16, vif=60)
        for i in range(8):
            a = math.radians(i * 45 + 22.5)
            o.tube([(*[q(a, r)[0]], y + 0.03, q(a, r)[1]) for r, y in ((R * 1.12, H - 0.06), (R * 0.72, H + 0.5), (R * 0.34, H + 1.15), (0.05, H + 1.95))], 0.045, 'etoffe', bleu, 4)
        for i in range(16):
            a0, a1 = math.radians(i * 22.5), math.radians(i * 22.5 + 22.5)
            f = lambda u, v, a0=a0, a1=a1: (math.sin(a0 + (a1 - a0) * u) * R * 1.15, H - 0.02 - v * (0.2 + 0.24 * math.sin(u * math.pi)), math.cos(a0 + (a1 - a0) * u) * R * 1.15)
            o.nappe(f, 'etoffe', bleu if i % 2 else 0xD9A43C, 4, 1, 0, 0.7, 0.4, souple=lambda u, v: v * 0.3)
        o.tournage([(0.0, -0.1), (0.12, 0), (0.08, 0.2), (0.15, 0.3), (0, 0.5)], 'or', OR, 8, (0, H + 1.9, 0))
        drapeau(o, (0, H + 2.2, 0), 1.25, 1.35, haut=0.62)
        # le coffre sur son tréteau
        o.pave(1.0, 0.65, 0.6, 'planche', 0xB9824C, (0, 0.05, 1.25), biseau=0.03)
        o.pave(0.4, 0.55, 0.03, 'etoffe', ROUGE, (0, 0.15, 1.57), biseau=0)
        o.pave(0.8, 0.32, 0.5, 'planche', 0x9A3A2C, (0, 0.7, 1.25), biseau=0.02)
        o.tube([(-0.4, 1.02, 1.25), (0.4, 1.02, 1.25)], 0.25, 'planche', 0x9A3A2C, 10)
        for x in (-0.3, 0.3):
            o.tube([(x - 0.05, 1.02, 1.25), (x + 0.05, 1.02, 1.25)], 0.27, 'or', OR, 10)
        o.pave(0.2, 0.22, 0.05, 'or', OR, (0, 0.88, 1.52), biseau=0.02)
        # les haubans
        for a in (62, 118, 180, 242, 298):
            b = math.radians(a)
            o.tube([(*[q(b, R * 1.12)[0]], H - 0.05, q(b, R * 1.12)[1]), (q(b, R * 1.75)[0], 0.12, q(b, R * 1.75)[1])], 0.03, 'chaume', 0xF0D9A8, 4)
            o.tube([(q(b, R * 1.7)[0], 0.35, q(b, R * 1.7)[1]), (q(b, R * 1.76)[0], -0.05, q(b, R * 1.76)[1])], 0.07, 'bois', n=5)
        o.lanterne((-1.2, 1.7, 1.75), 1.7)
    # la clef
    o.roche(1.0, 0.4, 0.85, 7, 1, 0xC9C6BE, (1.75, 0, 1.45))
    clef(o, (1.75, 0.25, 1.45), 2.5, -14)
    with o.repere((-1.7, 0, 1.35)):
        o.tonneau((0, 0, 0), 0.85)
        for i, (x, z) in enumerate(((-0.1, 0.05), (0.12, -0.05), (0.02, 0.14))):
            o.tube([(x, 0.6, z), (x * 2.2, 1.35 - 0.12 * i, z * 1.8)], 0.085, 'enduit', 0xF4E6C4, 7)
    o.sac((-1.25, 0, 1.85), 0.55)
    o.finir(budget=6000, decoupe=2.0)


def caravane():
    """La caravane : un chariot bâché bien trop chargé et le mulet qui n'est pas d'accord."""
    o = Demeure('caravane', 35)
    with o.repere((-0.55, 0, 0), 24):
        def roue(at, r):
            with o.repere(at, (90, 0, 0)):
                o.tournage([(r * 0.8, -0.07), (r, -0.07), (r, 0.07), (r * 0.8, 0.07), (r * 0.8, -0.07)], 'bois', 0xD8A868, 14, vif=40)
                o.tournage([(r * 1.0, -0.075), (r * 1.05, -0.075), (r * 1.05, 0.075), (r, 0.075)], 'fer', 0x8A8E98, 14)
                o.tournage([(0.17, -0.12), (0.17, 0.12), (0, 0.17)], 'bois', 0xB98A50, 8)
                for i in range(4):
                    o.pave(r * 1.7, 0.07, 0.11, 'bois', 0xD8A868, (0, -0.035, 0), i * 45, biseau=0)
        for x, r in ((-0.95, 0.62), (0.95, 0.52)):
            for s in (-1, 1):
                roue((x, r, s * 0.95), r)
            o.tube([(x, r, -0.95), (x, r, 0.95)], 0.07, 'bois_sombre', n=5)
        o.pave(3.0, 0.16, 1.5, 'planche', 0xC49A68, (0, 0.85, 0), biseau=0.03)
        for s in (-1, 1):
            o.pave(3.0, 0.5, 0.1, 'planche', 0xB07A46, (0, 0.98, s * 0.76), (s * 9, 0, 0), biseau=0.02)
            o.pave(0.1, 0.5, 1.5, 'planche', 0xB07A46, (s * 1.47, 0.98, 0), biseau=0.02)
            for x in (-1.2, 0, 1.2):
                o.pave(0.12, 0.6, 0.07, 'bois_sombre', at=(x, 0.94, s * 0.84), tour=(s * 9, 0, 0), biseau=0)
        # la bâche, ses arceaux, la bande rouge au milieu
        def bache(x0, x1, t, nu, g=0):
            f = lambda u, v: (x0 + (x1 - x0) * u, 1.35 + math.sin(math.pi * v) * (1.32 + g + 0.06 * math.cos(((x0 + (x1 - x0) * u) * 1.05) * 2 * math.pi)), -math.cos(math.pi * v) * (0.92 + g))
            o.nappe(f, 'etoffe', t, nu, 10, 0.03, x1 - x0, 3.6, souple=lambda u, v: 0.12 * math.sin(math.pi * v))
        bache(-1.55, 1.55, 0xD8C69E, 9)
        bache(-0.42, 0.42, ROUGE, 3, 0.025)
        o.pave(0.05, 0.9, 1.1, 'uni', 0x2A1C18, (1.35, 1.4, 0), biseau=0)
        o.pave(0.05, 0.9, 1.1, 'uni', 0x2A1C18, (-1.35, 1.4, 0), biseau=0)
        # le chargement qui déborde
        o.tonneau((-1.75, 0.95, 0.3), 0.8)
        o.pave(0.7, 0.1, 1.4, 'planche', 0xC49A68, (-1.75, 0.85, 0), biseau=0.02)
        o.sac((-1.75, 0.95, -0.35), 0.6)
        o.pave(0.5, 0.12, 1.2, 'planche', 0xC49A68, (1.6, 1.15, 0), biseau=0.02)
        for z, t in ((-0.35, 0x6A8AB8), (0.35, ROUGE)):
            with o.repere((-0.75 + z, 2.6, z * 0.5), (0, 12 * z, 0)):
                o.tube([(-0.65, 0.12, 0), (0.65, 0.12, 0)], 0.17, 'etoffe', t, 7)
        o.lanterne((1.75, 2.3, 0.7), 1.6)
        o.pave(0.5, 0.06, 0.06, 'fer', 0x3A3C42, (1.6, 2.3, 0.7), biseau=0)
        # les brancards et le mulet
        for s in (-1, 1):
            o.tube([(1.4, 0.75, s * 0.45), (3.3, 0.85, s * 0.38)], 0.06, 'bois', 0xD8A868, 5)
        n = bete(o, (2.75, 0, 0), 0, 1.25, 0xA8968C, garrot=1.15, long=1.1, gros=0.3, cou=(0.24, 0.42), tete=0.5, museau=0.85, oreilles=0.32, queue=0.3, matiere='etoffe')
        with o.repere((2.75, 0, 0), 0, 1.25):
            o.nappe(lambda u, v: (-0.32 + 0.6 * u, 0.93 + 0.33 * math.sin(math.pi * v), -math.cos(math.pi * v) * 0.3), 'etoffe', ROUGE, 2, 8, 0.03, 0.6, 1.0)
            for x in (-0.3, 0.27):
                o.nappe(lambda u, v, x=x: (x + 0.05 * (u - 0.5), 0.935 + 0.335 * math.sin(math.pi * v), -math.cos(math.pi * v) * 0.31), 'or', OR, 1, 8, 0.02, 0.1, 1.0)
            o.tournage([(0.3, -0.06), (0.36, 0), (0.3, 0.06), (0.25, 0), (0.3, -0.06)], 'planche', 0x9A3A2C, 10, (0.52, 1.02, 0), (0, 0, -52))
            boule(o, 0.08, 0.09, 0.08, 'or', OR, (0.74, 0.86, 0))
    o.finir(budget=5000, decoupe=2.0)


LIEUX = [v for k, v in list(globals().items()) if k.startswith(('granit_demeure_', 'ermitage_demeure_'))] + [mine, banque, garde_frontiere, tente_clef, caravane]

if __name__ == '__main__':
    for f in LIEUX:
        if len(sys.argv) < 2 or f.__name__.replace('_', '-') in sys.argv[1:]:
            f()
