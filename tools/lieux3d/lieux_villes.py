"""Les villes, les villages et leurs voisins : capitoles, porte, auberges, fermes, chapelles, moulin.

    python tools/lieux3d/lieux_villes.py [nom …]
"""
import math
import sys

import numpy as np

from atelier import MATIERES, OR, Ouvrage as Etabli, trianguler, unit

GRANIT, GRANIT_BLOND, CLAIR = (1.02, 1.03, 1.1), 0xE2DDD2, (1.45, 1.36, 1.16)
ARDOISE, LAUZE, VERDET = (0.9, 0.86, 0.84), (0.98, 0.78, 0.5), 0x86DDB0
BLONDE, MOUSSUE = (1.35, 1.08, 0.66), (0.8, 0.76, 0.42)
ROUGE = 0xA52330


class Ouvrage(Etabli):
    """L'établi, sans biseau sur les pièces trop fines pour qu'on le voie : trois fois moins de triangles."""
    fin = 0.24

    def pave(self, l, h, p, *a, biseau=0.04, **k):
        return super().pave(l, h, p, *a, biseau=0 if min(l, h, p) < self.fin else biseau, **k)

    def lucarne(self, l, h, at, tour=0, matiere='ardoise', teinte=0xFFFFFF, mur='enduit', teinte_mur=0xF1E4CB, prof=1.3):
        with self.repere(at, tour):
            self.pave(l, h, prof, mur, teinte_mur, (0, 0, -prof / 2), biseau=0)
            self.pignon(l, l * 0.5, (0, h, -0.08), 0, mur, teinte_mur, 0.16)
            self.fenetre(l * 0.5, h * 0.8, (0, h * 0.16, 0.0), cadre='bois_sombre', arche=False, appui=False)
            with self.repere((0, h, -prof / 2 + 0.06), 90):
                pans(self, prof, l, l * 0.5, (0, 0, 0), 0, matiere, teinte, 0.13, 0.08, 0.08, 0, nu=2, nv=2, fait=0.11)
        return self


def pol(a, r):
    a = math.radians(a)
    return math.sin(a) * r, math.cos(a) * r


# ── la charpente commune ─────────────────────────────────────────────────────

def pans(o, l, p, h, at=(0, 0, 0), tour=0, matiere='ardoise', teinte=ARDOISE, debord=0.3, rive=0.28, ep=0.14, creux=0.07, faite=0x9C988E, nu=6, nv=4, epis=False, fait=0.2):
    """Deux pans, faîte le long de x : comme `toit`, en plus léger, avec des épis d'or si on veut."""
    L, D, k = l + rive * 2, p / 2 + debord, h / (p / 2)
    y = lambda u, v: h - v * D * k + 0.05 * D * max(0, v - 0.7) ** 2 * 11 + creux * (2 * u - 1) ** 2 + ep + 0.07
    with o.repere(at, tour):
        for s in (-1, 1):
            o.nappe(lambda u, v, s=s: ((u - 0.5) * L * s, y(u, v), v * D * s), matiere, teinte, nu, nv, ep, L, math.hypot(D, D * k))
        n = max(3, round(L / 0.55))
        for i in range(n):
            u = (i + 0.5) / n
            o.pave(L / n * 1.03, fait, fait, 'taille', faite, ((u - 0.5) * L, y(u, 0) - fait / 2 + (0.015 if i % 2 else 0), 0), (45, 0, 0), biseau=0)
        for s in (-1, 1) if epis else ():
            epi(o, (s * (L / 2 - 0.08), y(0, 0) + 0.06, 0))
    return o


def epi(o, at, ech=1.0):
    x, y, z = at
    e = ech
    return o.tournage([(0.0, -0.1 * e), (0.09 * e, 0), (0.05 * e, 0.14 * e), (0.12 * e, 0.24 * e), (0.03 * e, 0.36 * e), (0.0, 0.7 * e)], 'or', OR, 6, (x, y, z))


def croupe(o, l, p, h, at=(0, 0, 0), tour=0, matiere='ardoise', teinte=ARDOISE, debord=0.25, faite=None, ep=0.14, nu=4, nv=4, cambre=0.05, arete=0x8E8C88, bout=True):
    """Un toit à quatre pans : pavillon si `faite` vaut 0, croupe sinon. Le bas des pans s'adoucit (`cambre`)."""
    f = max(0.0, l - p) if faite is None else faite
    L, D = l / 2 + debord, p / 2 + debord
    # le profil passe juste au-dessus du mur : rien ne perce les ardoises
    creuse = lambda v: v + cambre * math.sin(math.pi * v)
    H = h / creuse(min(p / 2 / D, (l - f) / 2 / (L - f / 2)))
    y = lambda v: h - H * creuse(v) + ep + 0.06
    dy = lambda v: -H * (1 + cambre * math.pi * math.cos(math.pi * v))
    pas = MATIERES[matiere][1]
    cotes = [((-f / 2, 0), (f / 2, 0), (-L, D), (L, D)), ((f / 2, 0), (f / 2, 0), (L, D), (L, -D)), ((f / 2, 0), (-f / 2, 0), (L, -D), (-L, -D)), ((-f / 2, 0), (-f / 2, 0), (-L, -D), (-L, D))]
    with o.repere(at, tour):
        for a0, a1, b0, b1 in cotes:
            a0, a1, b0, b1 = (np.array(q, float) for q in (a0, a1, b0, b1))
            d = unit(b1 - b0)
            nh = np.array([-d[1], d[0]]) * (1 if np.dot([-d[1], d[0]], (b0 + b1) / 2) > 0 else -1)
            large = abs(np.dot((b0 + b1) / 2 - (a0 + a1) / 2, nh))
            P, N, U, I = [], [], [], []
            for j in range(nv + 1):
                v = j / nv
                n = unit(np.array([nh[0] * -dy(v) / large, 1, nh[1] * -dy(v) / large]))
                for i in range(nu + 1):
                    u = i / nu
                    a, b = a0 + (a1 - a0) * u, b0 + (b1 - b0) * u
                    q = a + (b - a) * v
                    P.append((q[0], y(v), q[1]))
                    N.append(n)
                    U.append((np.dot(q, d) / pas, v * math.hypot(large, H) / pas))
            for j in range(nv):
                for i in range(nu):
                    a = j * (nu + 1) + i
                    I += [(a, a + nu + 1, a + nu + 2)] + ([(a, a + nu + 2, a + 1)] if j or np.linalg.norm(a1 - a0) > 0.01 else [])
            P = np.array(P)
            c = np.cross(P[I[-1][1]] - P[I[-1][0]], P[I[-1][2]] - P[I[-1][0]])
            o.ajouter(P, N, U, np.array(I) if c @ N[-1] > 0 else np.array(I)[:, ::-1], matiere, teinte)
            # la rive, sous les ardoises
            m = (b0 + b1) / 2
            o.pave(np.linalg.norm(b1 - b0) + 0.02, ep, 0.06, 'bois_sombre', 0xD8C8B0, (m[0] - nh[0] * 0.03, y(1) - ep, m[1] - nh[1] * 0.03), math.degrees(math.atan2(nh[0], nh[1])), biseau=0)
        for (sx, sz) in ((-1, 1), (1, 1), (1, -1), (-1, -1)):
            o.tube([(sx * (f / 2 + (L - f / 2) * v), y(v) + 0.02, sz * D * v) for v in (0, 0.25, 0.5, 0.75, 1)], 0.075, 'taille', arete, 4)
        e = y(1) - ep
        o.ajouter([(-L, e, -D), (L, e, -D), (L, e, D), (-L, e, D)], [(0, -1, 0)] * 4, [(-L, -D), (L, -D), (L, D), (-L, D)], [(0, 1, 2), (0, 2, 3)], 'planche', 0x4A3826)
        if f > 0.2:
            o.pave(f + 0.1, 0.18, 0.18, 'taille', arete, (0, h + ep - 0.12, 0), (45, 0, 0), biseau=0)
        if bout:
            for s in (-1, 1) if f > 0.2 else (0,):
                epi(o, (s * f / 2, h + ep, 0))
    return o


def corps(o, l, h, p, at=(0, 0, 0), tour=0, matiere='moellon', teinte=GRANIT, chaine=0xB9B8B8, nc=0, fond=0.25, evase=1.0):
    """Des murs, avec leurs chaînes d'angle (`nc` pierres par arête)."""
    x, y, z = at
    with o.repere((x, y, z), tour):
        o.pave(l, h + fond, p, matiere, teinte, (0, -fond, 0), biseau=0.05, evase=evase)
        for i in range(nc):
            a, b = (0.36, 0.22) if i % 2 else (0.22, 0.36)
            e = 1 + (evase - 1) * (i + 0.5) / nc
            for sx in (-1, 1):
                for sz in (-1, 1):
                    o.pave(a, h / nc * 0.93, b, 'taille', chaine, (sx * (l / 2 * e - a / 2 + 0.04), i * h / nc, sz * (p / 2 * e - b / 2 + 0.04)), biseau=0)
    return o


def merlons(o, l, p, at, teinte=GRANIT, n=3, m=3, h=0.36, ep=0.18, matiere='moellon', chaine=0xCBC8C2):
    """Une couronne crénelée carrée en encorbellement ; at = centre, au ras du mur."""
    with o.repere(at):
        L, P = l + 0.26, p + 0.26
        o.pave(L + 0.06, 0.16, P + 0.06, 'taille', chaine, (0, -0.16, 0), biseau=0.04)
        for t, a, b, k in ((0, L, P, n), (180, L, P, n), (90, P, L, m), (-90, P, L, m)):
            with o.repere((0, 0, 0), t):
                o.pave(a, 0.24, ep, matiere, teinte, (0, 0, b / 2 - ep / 2), biseau=0)
                for i in range(k):
                    w = a / (k * 2 - 1)
                    o.pave(w, h, ep, matiere, teinte, (-a / 2 + w / 2 + i * 2 * w, 0.24, b / 2 - ep / 2), biseau=0.03)
    return o


def tour_carree(o, l, h, at, teinte=GRANIT, p=None, nc=5, couronne=True, toit=0.0, hourd=False, n=3, evase=0.94, teinte_toit=ARDOISE, tour=0, bout=True):
    p = p or l
    with o.repere(at, tour):
        corps(o, l, h, p, teinte=teinte, nc=nc, evase=evase)
        y = h
        if hourd:
            o.pave(l + 0.28, 0.6, p + 0.28, 'planche', 0xB08457, (0, h - 0.05, 0), biseau=0.03)
            for s in (-1, 1):
                for q in (-1, 1):
                    o.pave(0.13, 0.62, 0.13, 'bois_sombre', at=(s * (l / 2 + 0.12), h - 0.05, q * (p / 2 + 0.12)), biseau=0)
            for t, d in ((0, p), (90, l), (-90, l)):
                with o.repere((0, 0, 0), t):
                    for x in (-0.24, 0.24):
                        o.pave(l * 0.2, 0.2, 0.03, 'uni', 0x1A1512, (x * l, h + 0.18, d / 2 + 0.14), biseau=0)
            y = h + 0.55
        elif couronne:
            merlons(o, l * evase, p * evase, (0, h, 0), teinte, n, n)
            y = h + (0.3 if toit else 0)
        if toit:
            croupe(o, l * (0.98 if couronne and not hourd else 1.12), p * (0.98 if couronne and not hourd else 1.12), toit, (0, y, 0), teinte=teinte_toit, nu=2, nv=3, faite=0, debord=0.2, bout=bout)
    return o


def fanion(o, at, h=1.3, l=1.5, teinte=ROUGE, tour=0):
    """Une flamme à deux pointes au bout d'une hampe (at = pied de la hampe)."""
    with o.repere(at, tour):
        o.tube([(0, 0, 0), (0, h, 0)], 0.045, 'bois_sombre', n=5)
        epi(o, (0, h, 0), 0.5)
        o.nappe(lambda u, v: (0.03 + u * l, h - 0.06 - v * 0.62 * (1 - 0.72 * u) - 0.16 * u + 0.09 * math.sin(u * 6), 0.12 * math.sin(u * 7) * u), 'etoffe', teinte, 7, 2, 0.015, l, 0.6, souple=lambda u, v: u * 0.7)
        o.nappe(lambda u, v: (0.03 + u * l * 0.5, h - 0.2 - v * 0.24 * (1 - 0.6 * u) - 0.09 * u + 0.09 * math.sin(u * 3), 0.03 + 0.12 * math.sin(u * 3.5) * u * 0.5), 'or', OR, 3, 1, 0, 1, 1, souple=lambda u, v: u * 0.35)
    return o


def pic(o, l, h, p, graine, at, tour=0, teinte=0x8E909B, n=7):
    """Une aiguille de granit : sept faces cassées qui montent vers une pointe de travers."""
    g = np.random.default_rng(graine)
    P, I = [], []
    dx, dz = g.uniform(-0.16, 0.16, 2)
    for j, (y, r) in enumerate(((-0.12, 1.0), (0.34, 0.76), (0.68, 0.45), (0.9, 0.2))):
        for i in range(n):
            a = 2 * math.pi * (i + 0.5 * (j % 2)) / n
            k = r * g.uniform(0.8, 1.15) / 2
            P.append((math.sin(a) * k * l + dx * y * l, (y + g.uniform(-0.07, 0.07) * (j > 0)) * h, math.cos(a) * k * p + dz * y * p))
    P.append((dx * l, h, dz * p))
    for j in range(3):
        for i in range(n):
            a, b, c, d = j * n + i, j * n + (i + 1) % n, (j + 1) * n + i, (j + 1) * n + (i + 1) % n
            I += [(a, b, c), (b, d, c)] if j % 2 == 0 else [(a, b, d), (a, d, c)]
    I += [(3 * n + i, 3 * n + (i + 1) % n, 4 * n) for i in range(n)]
    return o.brut(P, I, 'roche', teinte, at, tour, doux=0.12)


def ogive(o, l, h, at, tour=0, teinte=0xDCD6C8, meneau=True, cadre=0.13, eclat=1.0):
    """Une haute baie en arc brisé, allumée."""
    def contour(l, h, y0=0):
        k = h - l * 0.95
        return [(-l / 2, y0), (l / 2, y0), (l / 2, k), (l * 0.4, k + l * 0.45), (l * 0.2, k + l * 0.76), (0, h), (-l * 0.2, k + l * 0.76), (-l * 0.4, k + l * 0.45), (-l / 2, k)]
    with o.repere(at, tour):
        o.prisme(contour(l + cadre * 2, h + cadre * 1.4, -cadre), 0.2, 'taille', teinte)
        c = np.array(contour(l, h))
        o.ajouter([(x, y, 0.115) for x, y in c], [(0, 0, 1)] * len(c), c / 0.9, trianguler(c), 'verre', 0x5A6470, eclat)
        if meneau:
            o.pave(0.07, h * 0.92, 0.07, 'taille', teinte, (0, 0, 0.12), biseau=0)
            o.pave(l, 0.06, 0.06, 'taille', teinte, (0, h * 0.5, 0.12), biseau=0)
    return o


def contrefort(o, at, tour=0, d=0.5, h=1.6, e=0.4, teinte=0xCFCBC2, matiere='moellon', haut=0.3):
    """Un contrefort en pente, dos au mur, qui avance de `d`."""
    with o.repere(at, tour):
        o.prisme([(0, -0.2), (d, -0.2), (d, h * 0.2), (d * haut, h), (0, h)], e, matiere, teinte, tour=-90)
    return o


def lierre(o, l, h, at, tour=0, n=None, teinte=0x55803A):
    return o.feuillage(l / 2, h / 2, 0.14, n or max(10, int(l * h * 11)), 0.46, teinte, 0, at, tour)


def marches(o, l, n, at, tour=0, h=0.2, p=0.34, teinte=0xC6C0B2):
    """Une volée qui descend vers +z depuis `at` (nez de la plus haute marche)."""
    with o.repere(at, tour):
        for i in range(n):
            o.pave(l + 0.06 * (i % 2), h * 1.6, p * 1.25, 'taille', teinte, (0, -h * (i + 1) - h * 0.6, p * (i + 0.5)), biseau=0.03)
    return o


def muret(o, pts, h=0.6, ep=0.34, teinte=GRANIT_BLOND, chapeau=0xB3AB96):
    """Un mur de pierres sèches qui suit une ligne de points (x, z), coiffé de dalles inégales."""
    g = o.hasard
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        L = math.hypot(x1 - x0, z1 - z0)
        t = math.degrees(math.atan2(-(z1 - z0), x1 - x0))
        hh = h * g.uniform(0.9, 1.1)
        o.pave(L + ep * 0.7, hh + 0.2, ep, 'moellon', teinte, ((x0 + x1) / 2, -0.2, (z0 + z1) / 2), t, biseau=0.05)
        k = max(1, round(L / 0.6))
        for i in range(k):
            u = (i + 0.5) / k
            o.pave(L / k * 1.05, g.uniform(0.1, 0.18), ep * g.uniform(1.1, 1.35), 'taille', chapeau, (x0 + (x1 - x0) * u, hh - 0.02, z0 + (z1 - z0) * u), t + g.uniform(-5, 5), biseau=0)
    return o


def cloture(o, pts, h=0.75, teinte=0xE6D2B0):
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        L = math.hypot(x1 - x0, z1 - z0)
        t = math.degrees(math.atan2(-(z1 - z0), x1 - x0))
        for y in (0.4, 0.8):
            o.pave(L, 0.1, 0.07, 'bois', teinte, ((x0 + x1) / 2, h * y, (z0 + z1) / 2), (0, t, o.hasard.uniform(-3, 3)), biseau=0)
    for x, z in pts:
        o.pave(0.14, h * 1.15, 0.14, 'bois_sombre', teinte, (x, 0, z), o.hasard.uniform(-10, 10), biseau=0)
    return o


def torche(o, at, tour=0):
    with o.repere(at, tour):
        o.tube([(0, -0.2, 0.05), (0, 0.12, 0.22)], 0.04, 'bois_sombre', n=5)
        o.tournage([(0, 0), (0.1, 0.03), (0.07, 0.16), (0, 0.34)], 'uni', 0xFFB24A, 6, (0, 0.1, 0.22), eclat=1.0)
        o.foyers.append((o.pile[-1] @ [0, 0.25, 0.35, 1])[:3])
    return o


def bucher(o, at, tour=0, l=1.0, rangs=3, r=0.13):
    with o.repere(at, tour):
        for j in range(rangs):
            for i in range(int(l / (2 * r)) - j % 2):
                o.grume(0.55, r * 0.96, (-l / 2 + r * (2 * i + 1 + j % 2), r + j * r * 1.75, 0), 90, 0xE0C8A8, 6)
    return o


def four(o, at, tour=0, r=0.6, toit=False):
    """Le four à pain : un dôme d'argile sur sa table de pierre, la gueule rouge."""
    with o.repere(at, tour):
        o.pave(r * 2.1, 0.55, r * 2.0, 'moellon', GRANIT_BLOND, biseau=0.06)
        o.tournage([(r * 0.95, 0.55), (r * 0.92, 0.55 + r * 0.4), (r * 0.6, 0.55 + r * 0.82), (0, 0.55 + r * 0.98)], 'enduit', 0xE9CFA6, 12, vif=80)
        o.pave(r * 1.15, r * 0.95, r * 0.5, 'moellon', 0xD9CDB8, (0, 0.55, r * 0.78), biseau=0.05)
        c = np.array([(-0.28, 0), (0.28, 0), (0.28, 0.2), (0.18, 0.38), (0, 0.44), (-0.18, 0.38), (-0.28, 0.2)]) * r / 0.6
        o.ajouter([(x, y + 0.6, r * 1.035) for x, y in c], [(0, 0, 1)] * 7, c * 3, trianguler(c), 'uni', 0xFF7A22, 1.0)
        o.foyers.append((o.pile[-1] @ [0, 0.75, r * 1.3, 1])[:3])
        o.pave(0.3, 0.55, 0.3, 'brique', 0xC46A48, (0, 0.5 + r * 0.9, -r * 0.2), biseau=0.03)
        if toit:
            croupe(o, r * 2, r * 2, 0.65, (0, 0.55 + r, 0), teinte=LAUZE, matiere='ardoise', nu=2, nv=2, faite=0, bout=False)
            o.pave(0.3, 0.5, 0.3, 'moellon', GRANIT_BLOND, (0, 1.1 + r, 0), biseau=0.03)
    return o


def charrette(o, at, tour=0, plein=0xF4F2EA, ech=1.0, matiere='uni'):
    with o.repere(at, tour, ech):
        o.pave(1.3, 0.12, 0.8, 'planche', 0xB98A58, (0, 0.5, 0), biseau=0)
        for s in (-1, 1):
            o.pave(1.35, 0.32, 0.07, 'planche', 0xC2935E, (0, 0.6, s * 0.4), biseau=0.02)
            o.pave(0.07, 0.32, 0.8, 'planche', 0xB98A58, (s * 0.66, 0.6, 0), biseau=0)
            o.pave(1.1, 0.08, 0.08, 'bois_sombre', at=(1.15, 0.5, s * 0.26), tour=(0, 0, -20), biseau=0)
            o.tournage([(0.3, -0.05), (0.42, -0.05), (0.42, 0.05), (0.3, 0.05), (0.3, -0.05)], 'bois_sombre', 0xFFFFFF, 12, (-0.05, 0.42, s * 0.52), (90, 0, 0))
            for a in (0, 60, 120):
                o.pave(0.07, 0.68, 0.06, 'bois_sombre', at=(-0.05 + math.sin(math.radians(a)) * 0.34, 0.42 - math.cos(math.radians(a)) * 0.34, s * 0.52), tour=(0, 0, a), biseau=0)
        o.roche(1.22, 0.34, 0.72, 4, 1, plein, (0, 0.62, 0), matiere=matiere, facettes=30, doux=1)
    return o


def cypres(o, at, h=2.6, r=0.42, teinte=0x5C8A44, n=110):
    x, y, z = at
    o.tube([(x, y, z), (x, y + h * 0.3, z)], 0.09, 'ecorce', n=5)
    for i, (k, q) in enumerate(((0.32, 1.0), (0.62, 0.8), (0.88, 0.42))):
        o.feuillage(r * q, h * 0.24, r * q, int(n * q / 2), 0.62 * q + 0.12, teinte, 3, (x, y + h * k, z))
    return o


def croix(o, at, h=0.9, tour=0, teinte=0xC8C4BA):
    with o.repere(at, tour):
        o.pave(0.42, 0.2, 0.36, 'taille', teinte, biseau=0.03)
        o.pave(0.17, h, 0.15, 'taille', teinte, (0, 0.1, 0), biseau=0.03)
        o.pave(h * 0.62, 0.17, 0.15, 'taille', teinte, (0, h * 0.62, 0), biseau=0.03)
    return o


def croix_fer(o, at, h=0.8, tour=0):
    with o.repere(at, tour):
        o.pave(0.09, h, 0.09, 'uni', 0x54402E, biseau=0)
        o.pave(h * 0.72, 0.09, 0.09, 'uni', 0x54402E, (0, h * 0.6, 0), biseau=0)
        for x, y in ((-h * 0.36, h * 0.6 + 0.045), (h * 0.36, h * 0.6 + 0.045), (0, h)):
            o.tournage([(0, -0.09), (0.09, 0), (0, 0.09)], 'or', 0xC9963A, 5, (x, y, 0))
    return o


def cloche(o, at, r=0.26):
    x, y, z = at
    return o.tournage([(r, 0), (r * 0.78, r * 0.35), (r * 0.6, r * 1.1), (r * 0.25, r * 1.45), (0, r * 1.5)], 'or', 0xC98F38, 10, (x, y, z))


def tombe(o, at, tour=0, h=0.6):
    with o.repere(at, (0, tour, o.hasard.uniform(-6, 6))):
        o.prisme([(-0.2, -0.1), (0.2, -0.1), (0.2, h * 0.7), (0.1, h * 0.95), (0, h), (-0.1, h * 0.95), (-0.2, h * 0.7)], 0.14, 'taille', 0xBDBAB0)
    return o


# ── les capitoles ────────────────────────────────────────────────────────────

def granit_capitole():
    """Le donjon sur son rocher : cinq gradins, du ravin à la flamme rouge."""
    o = Ouvrage('granit-capitole', 11)
    Y = 1.6
    g = np.random.default_rng(4)
    o.tournage([(5.0, -0.2), (4.7, 0.7), (4.3, Y - 0.05), (0, Y)], 'roche', 0x74757E, 18, vif=30)
    o.tournage([(3.75, 0), (3.7, 0.05), (0, 0.06)], 'galet', 0xC9C2B4, 16, (0, Y, 0))
    # les aiguilles de roche ; le devant s'ouvre pour la rampe
    for i in range(20):
        a = 18 * i + 9 + g.uniform(-3, 3)
        d = min(a, 360 - a)
        if d < 14:
            continue
        for r, h, l in ((4.5, g.uniform(1.75, 2.45), g.uniform(2.0, 2.5)), (5.15, g.uniform(0.8, 1.5), g.uniform(1.6, 2.1))):
            x, z = pol(a + (7 if r > 5 else 0), r + g.uniform(-0.12, 0.12))
            pic(o, l, h, l * g.uniform(0.6, 0.8), i + int(r * 100), (x, 0, z), a, (0xA6A8B2, 0xC0C2CA, 0x92949F)[i % 3], 6)
    # l'enceinte
    pts = [(-1.5, 3.2), (-3.35, 2.15), (-3.95, -0.6), (-2.9, -3.0), (2.9, -3.0), (3.95, -0.6), (3.35, 2.15), (1.5, 3.2)]
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        L = math.hypot(x1 - x0, z1 - z0)
        mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
        t = math.degrees(math.atan2(-(z1 - z0), x1 - x0))
        t += 0 if math.sin(math.radians(t)) * mx + math.cos(math.radians(t)) * mz > 0 else 180
        with o.repere((mx, Y - 0.3, mz), t):
            o.pave(L, 1.6, 0.5, 'moellon', GRANIT, biseau=0.04)
            o.pave(L, 0.12, 0.66, 'taille', 0xC4C2BE, (0, 1.52, 0), biseau=0)
            k = max(2, round(L / 0.62))
            for i in range(k):
                o.pave(L / k * 0.55, 0.36, 0.2, 'moellon', GRANIT, ((i + 0.5) / k * L - L / 2, 1.62, 0.2), biseau=0.03)
    tour_carree(o, 1.15, 2.35, (-3.35, Y - 0.2, 2.1), nc=3)
    tour_carree(o, 1.0, 2.2, (-3.9, Y - 0.2, -0.7), nc=0, hourd=True, toit=1.0)
    tour_carree(o, 1.05, 2.0, (3.4, Y - 0.2, 2.1), nc=3)
    tour_carree(o, 1.05, 2.5, (3.9, Y - 0.2, -0.7), nc=0, hourd=True, toit=1.05)
    for s in (-1, 1):
        tour_carree(o, 1.1, 2.4, (s * 2.9, Y - 0.2, -3.0), nc=0)
    # le châtelet, sa herse, ses bannières, la rampe
    for s in (-1, 1):
        tour_carree(o, 1.3, 2.35, (s * 1.22, Y - 0.35, 3.35), nc=3, hourd=True, toit=1.25)
        o.banniere(0.52, 1.35, (s * 1.22, Y + 1.85, 4.0))
        torche(o, (s * 0.62, Y + 0.85, 4.02))
    corps(o, 1.3, 1.95, 0.9, (0, Y - 0.1, 3.3))
    merlons(o, 1.0, 0.8, (0, Y + 1.85, 3.3), n=3, m=2)
    o.porte(1.0, 1.45, (0, Y, 3.76), teinte=0x9A7850)
    for x in (-0.32, 0, 0.32):
        o.pave(0.06, 0.42, 0.06, 'fer', 0x3A3C42, (x, Y + 0.98 + (0 if x else 0.08), 3.92), biseau=0)
    o.pave(1.9, 0.5, 0.9, 'taille', 0xA8A498, (0, Y - 0.5, 4.2), biseau=0.05)
    marches(o, 1.35, 6, (0, Y, 4.5), h=0.24, p=0.23, teinte=0xBDB6A6)
    for s in (-1, 1):
        pic(o, 0.9, 1.3, 0.9, 20 + s, (s * 1.12, 0, 4.7))
    # le donjon
    with o.repere((0, Y, -1.0)):
        for i in range(9):
            x, z = pol(40 * i + 20, 1.95)
            pic(o, 1.1, 1.0, 0.8, i, (x, -0.1, z), 40 * i + 20)
        corps(o, 2.9, 4.7, 2.9, evase=0.96)
        o.pave(2.96, 0.16, 2.96, 'taille', 0xCFCCC6, (0, 2.0, 0), biseau=0.03)
        for sx in (-1, 1):
            for sz in (-1, 1):
                tour_carree(o, 0.74, 4.45 if sz > 0 else 5.5, (sx * 1.45, 0, sz * 1.45), nc=0 if sz < 0 else 7, n=2)
        o.pave(3.0, 0.16, 3.0, 'taille', 0xC4C2BE, (0, 4.62, 0), biseau=0.04)
        croupe(o, 2.9, 2.9, 2.6, (0, 5.2, 0), faite=0, nu=4, nv=5, debord=0.26, bout=False)
        corps(o, 2.8, 0.62, 2.8, (0, 4.7, 0), fond=0)
        for t in (0, 90, -90):
            with o.repere((0, 0, 0), t):
                o.lucarne(0.66, 0.52, (0, 5.75, 1.12), teinte=ARDOISE, mur='moellon', teinte_mur=GRANIT, prof=0.8)
        fanion(o, (0, 7.7, 0), 1.5, 2.4)
        for x in (-0.36, 0.36):
            o.fenetre(0.5, 1.15, (x, 2.75, 1.41), teinte=0xE4DDCB)
        o.fenetre(0.6, 1.15, (1.41, 2.75, 0), 90, teinte=0xE4DDCB)
        for s in (-1, 1):
            o.banniere(0.5, 2.5, (s * 0.84, 4.45, 1.42))
        o.porte(0.7, 1.15, (0, 0.95, 1.44), teinte=0x9A7850)
        marches(o, 0.9, 5, (0, 0.95, 1.5), h=0.19, p=0.22)
        o.cheminee(1.7, (0.95, 5.5, -0.6), 0.42, teinte=GRANIT)
    # le logis à pans de bois et l'écurie, adossés à l'enceinte
    with o.repere((2.55, Y, 0.55), 90):
        corps(o, 2.3, 1.05, 1.5, nc=0)
        o.colombage(2.3, 1.0, (0, 0.05, -0.75), 180, 4)
        o.pave(2.36, 0.75, 1.56, 'enduit', 0xE8D3AC, (0, 0.95, 0), biseau=0.02)
        for t, z, l in ((180, 0.78, 2.36), (90, 1.18, 1.56), (-90, 1.18, 1.56)):
            with o.repere((0, 0.95, 0), t):
                o.colombage(l, 0.75, (0, 0, z), 0, 3 if l > 2 else 2, e=0.11)
        for s in (-1, 1):
            o.pignon(1.56, 0.8, (s * 1.08, 1.7, 0), 90 * s, teinte=0xE8D3AC, ep=0.2)
        pans(o, 2.36, 1.56, 0.8, (0, 1.68, 0), nu=4, nv=3)
        o.fenetre(0.4, 0.42, (-1.2, 1.1, 0), -90, arche=False, cadre='bois_sombre')
    with o.repere((-2.55, Y, 0.5), 90):
        corps(o, 1.9, 0.95, 1.2)
        for s in (-1, 1):
            o.pignon(1.2, 0.6, (s * 0.85, 0.95, 0), 90 * s, 'moellon', GRANIT, 0.2)
        pans(o, 1.9, 1.2, 0.6, (0, 0.92, 0), nu=3, nv=3)
    o.tonneau((-1.5, Y, 1.6), 0.6)
    o.caisse((1.45, Y, 1.9), 0.5, 25)
    for a, r, k in ((24, 4.7, 0.45), (52, 4.6, 0.5), (80, 5.0, 0.45), (-28, 4.75, 0.5), (-58, 4.75, 0.45), (-88, 4.9, 0.5), (130, 4.7, 0.5), (-135, 4.8, 0.5)):
        x, z = pol(a, r)
        o.buisson((x, 0.95 if r < 4.8 else 0.3, z), k, 0x5C7A34)
    o.finir(budget=14000, decoupe=3.0, mousse=0.3)


def chataigner(o, tronc, grappes, teinte=0x54792F, n=88):
    """Un arbre géant : un tronc noueux, ses racines, des branches vers chaque grappe de feuilles."""
    x, y, z = tronc[0]
    o.tube(tronc, [1.45, 1.0, 0.85, 0.8, 0.6], 'ecorce', 0xD9C6A8, 12)
    for i in range(8):
        a = 45 * i + 12
        c, s = pol(a, 1)
        L = 1.9 if abs(a - 180) > 70 else 1.4
        o.tube([(x + c * 0.5, y + 1.7, z + s * 0.5), (x + c * 1.0, y + 0.85, z + s * 1.0), (x + c * 1.5 + 0.2 * (i % 2), y + 0.3, z + s * 1.5), (x + c * L * 1.2, y - 0.25, z + s * L * 1.2)], [0.42, 0.36, 0.25, 0.1], 'ecorce', 0xCDB998, 7)
    h = np.array(tronc[-2], float)
    for i, (c, r) in enumerate(grappes):
        c = np.array(c, float)
        m = h + (c - h) * 0.5 + [0, -0.35, 0.1]
        o.tube([h - [0, 0.5, 0], m, c - [0, 0.2, 0]], [0.42, 0.3, 0.12], 'ecorce', 0xCDB998, 7)
        o.feuillage(*r, int(n * (r[0] * r[2]) ** 0.75 / 2.2), 1.15, teinte if i % 2 else 0x67883A, 1, tuple(c))
    return o


def kiosque(o, at, r=0.85, h=1.25, pied=0.0, cotes=6, teinte=VERDET, ht=1.35):
    """Un belvédère de bois au toit vert-de-gris, sur pilotis si `pied`."""
    with o.repere(at):
        o.tournage([(r * 1.18, -0.16), (r * 1.18, 0), (0, 0)], 'planche', 0xC79A66, cotes * 2, vif=20)
        for i in range(cotes):
            x, z = pol(360 / cotes * i + 180 / cotes, r)
            o.pave(0.13, h, 0.13, 'bois', 0xE8CFA2, (x, 0, z), 360 / cotes * i, biseau=0)
            if pied:
                o.tube([(x * 0.55, -pied, z * 0.55), (x, -0.1, z)], 0.09, 'bois_sombre', n=5)
            t = 360 / cotes * i
            c, s = pol(t, r * math.cos(math.pi / cotes) + 0.06)
            o.pave(2 * r * math.sin(math.pi / cotes) + 0.1, 0.09, 0.09, 'bois', 0xE8CFA2, (c, 0.42, s), t, biseau=0)
            o.pave(2 * r * math.sin(math.pi / cotes) + 0.1, 0.14, 0.1, 'bois_sombre', at=(c, h - 0.14, s), tour=t, biseau=0)
        o.poivriere(r * 1.45, ht, (0, h - 0.04, 0), 'ardoise', teinte, 12)
        o.lanterne((0, h, 0), 1.5)
    return o


def ermitage_capitole():
    """L'abbaye claire sous le grand chêne : toits vert-de-gris, cascade, belvédères et lanternes."""
    o = Ouvrage('ermitage-capitole', 21)
    g = np.random.default_rng(8)
    Y = 1.15
    o.tournage([(5.0, -0.2), (4.7, 0.35), (4.0, Y - 0.12), (0, Y)], 'roche', 0x93A268, 20, vif=80)
    for i in range(24):
        a = 15 * i + g.uniform(-4, 4)
        d = min(a, 360 - a)
        if 8 < a < 42 or 318 < a < 345:
            continue
        x, z = pol(a, g.uniform(4.3, 4.8))
        h = g.uniform(0.8, 1.35) * (1.7 if d > 110 else 1)
        o.roche(g.uniform(1.1, 1.6), h, g.uniform(0.9, 1.3), i + 30, 2 if d < 60 and i % 2 else 1, 0xC6C3B4 if i % 2 else 0xAEB09E, (x, 0, z), a)
    chataigner(o, [(-1.35, 0.9, -2.2), (-1.85, 2.3, -2.4), (-1.65, 3.8, -2.6), (-0.8, 4.9, -2.65), (-0.5, 6.2, -2.9)],
               [((-3.9, 5.5, -2.0), (1.6, 0.9, 1.35)), ((-2.6, 6.9, -2.9), (1.95, 1.15, 1.5)), ((-0.3, 7.9, -3.1), (2.1, 1.2, 1.6)), ((2.2, 7.2, -3.0), (1.95, 1.1, 1.5)), ((4.2, 6.0, -2.4), (1.55, 0.85, 1.25)), ((-1.3, 6.3, -4.0), (1.7, 1.0, 1.0)), ((1.4, 6.0, -4.0), (1.6, 0.9, 1.0))])
    # l'abbatiale : nef, transept, clocher à la croisée
    with o.repere((1.75, Y, -0.35)):
        with o.repere((0, 0, 0.35), 90):
            corps(o, 3.5, 1.95, 1.9, matiere='enduit', teinte=CLAIR, nc=6, fond=0.4)
            for s in (-1, 1):
                o.pignon(1.9, 1.35, (s * 1.62, 1.95, 0), 90 * s, teinte=CLAIR, ep=0.26)
            pans(o, 3.5, 1.9, 1.35, (0, 1.9, 0), teinte=VERDET, faite=0xC9B27C, epis=True, nu=6, debord=0.24)
        with o.repere((0, 0, -0.75)):
            corps(o, 4.1, 1.9, 1.6, matiere='enduit', teinte=CLAIR, nc=6, fond=0.4)
            for s in (-1, 1):
                o.pignon(1.6, 1.15, (s * 1.92, 1.9, 0), 90 * s, teinte=CLAIR, ep=0.26)
            pans(o, 4.1, 1.6, 1.15, (0, 1.85, 0), teinte=VERDET, faite=0xC9B27C, epis=True, nu=6, debord=0.24)
            for s in (-1, 1):
                ogive(o, 0.46, 1.25, (s * 1.5, 0.45, 0.8))
                ogive(o, 0.55, 1.35, (s * 2.05, 0.4, 0), 90 * s)
            corps(o, 1.15, 4.0, 1.15, matiere='enduit', teinte=CLAIR, nc=0)
            o.pave(1.3, 0.14, 1.3, 'taille', 0xDDD4BE, (0, 3.95, 0), biseau=0.03)
            for t in (0, 90, -90):
                with o.repere((0, 0, 0), t):
                    ogive(o, 0.42, 0.75, (0, 3.12, 0.58), meneau=False, cadre=0.1)
            croupe(o, 1.15, 1.15, 2.5, (0, 4.05, 0), teinte=VERDET, faite=0, debord=0.2, cambre=0.18, nu=2, nv=5, arete=0xC9B27C, ep=0.1)
        # la façade : la rose, le portail, deux bannières
        z = 2.1
        with o.repere((0, 1.85, z + 0.04), (90, 0, 0)):
            o.tournage([(0.4, 0), (0.55, 0), (0.55, 0.1), (0.4, 0.1)], 'taille', 0xE6DCC2, 14)
            o.tournage([(0.41, 0.05), (0, 0.05)], 'verre', 0x5A6470, 14, repete=1, eclat=1.0)
            for a in (0, 45, 90, 135):
                o.pave(0.82, 0.05, 0.06, 'taille', 0xE6DCC2, (0, 0.05, 0), a, biseau=0)
        o.porte(0.72, 1.15, (0, 0, z), teinte=0xC08A50, teinte_cadre=0xE6DCC2)
        for s in (-1, 1):
            o.banniere(0.3, 0.95, (s * 0.66, 1.5, z + 0.02))
            contrefort(o, (s * 0.95, 0, 1.2), 90 * s, 0.4, 1.6, 0.3, 0xE2DAC6)
        lierre(o, 0.9, 1.5, (-0.97, 0.9, 0.55), -90)
        lierre(o, 0.8, 1.4, (1.75, 0.7, 0.1))
    for i, (x, z) in enumerate(((1.75, 2.1), (1.6, 2.65), (1.8, 3.15), (1.7, 3.65))):
        o.pave(1.15 - 0.1 * (i % 2), 0.16, 0.5, 'taille', 0xD8D0BC, (x, Y - 0.06, z), 6 - 5 * i, biseau=0.04)
    marches(o, 1.15, 5, (1.75, Y, 3.9), 8, h=0.22, p=0.3, teinte=0xD8D0BC)
    # la cascade en deux bonds, sa vasque et le ruisseau
    for x, z, l, h in ((-1.05, -0.45, 1.2, 3.3), (-2.85, -0.55, 1.3, 3.5), (-1.95, -0.85, 1.4, 3.4), (-0.85, 0.6, 1.0, 2.3), (-2.95, 0.6, 1.0, 2.4), (-1.9, 0.3, 1.6, 2.15)):
        o.roche(l, h, l * 0.9, int(abs(x) * 40), 2 if z > 0 else 1, 0xBDBBA9, (x, 0, z), x * 40)
    o.nappe(lambda u, v: (-1.95 + (u - 0.5) * (0.7 + 0.15 * v), 3.3 - 1.05 * v ** 1.6, -0.22 + 0.5 * v ** 0.7), 'eau', 0x8FE8E8, 3, 6, 0, 0.7, 1.2, eclat=0.3)
    o.bassin(0.66, (-1.93, 2.26, 0.6), 0x35B4AE, 0.5, 12)
    o.nappe(lambda u, v: (-1.9 + (u - 0.5) * (0.85 + 0.35 * v), 2.28 - 1.05 * v ** 1.8, 1.0 + 0.6 * v ** 0.6), 'eau', 0x8FE8E8, 3, 7, 0, 0.8, 1.6, eclat=0.3)
    o.bassin(1.4, (-1.75, Y + 0.09, 2.6), 0x2FB7B0, 1.2, 18)
    o.nappe(lambda u, v: (-1.5 + (u - 0.5) * (0.95 + 0.2 * v) + 0.2 * v, Y + 0.1 - 1.12 * v ** 1.5, 3.7 + 1.15 * v ** 0.8), 'eau', 0x8FE8E8, 3, 7, 0, 0.9, 1.8, eclat=0.3)
    o.bassin(0.85, (-1.25, 0.06, 5.0), 0x2FB7B0, 0.45, 12)
    for i, (x, z) in enumerate(((-3.2, 2.3), (-3.0, 3.2), (-2.3, 3.85), (-0.7, 3.85), (-0.3, 3.2), (-0.35, 2.3), (-0.45, 4.6), (-2.2, 4.6))):
        o.roche(0.8, 0.75, 0.7, i + 5, 1, 0xCBC8B8, (x, Y - 0.35 if i < 6 else 0, z), i * 50)
    for x, z in ((-1.7, 1.65), (-2.1, 1.7), (-1.4, 1.75), (-1.95, 1.9)):
        o.roche(0.36, 0.18, 0.3, 3, 1, 0xFFFFFF, (x, Y + 0.03, z), matiere='uni', facettes=30, doux=1, eclat=0.25)
    # le belvédère de gauche et sa passerelle, celui de droite sur son rocher
    kiosque(o, (-3.75, 2.55, 0.85), 0.82, pied=2.2)
    for i in range(7):
        u = i / 6
        o.pave(0.34, 0.08, 0.85, 'planche', 0xC79A66, (-3.0 + 0.95 * u, 2.5 + 0.16 * math.sin(u * 3), 0.35 - 1.05 * u), 48, biseau=0)
    o.roche(1.5, 1.75, 1.4, 12, 2, 0xBDBBA9, (4.15, 0, 1.55), 20)
    kiosque(o, (4.1, 1.75, 1.5), 0.62, 1.1, ht=1.25)
    # la vie : lanternes et rubans dans les branches, buissons, sapins
    for x, y, z in ((-3.9, 4.6, -1.2), (-2.4, 5.2, -1.5), (3.6, 5.1, -1.4)):
        o.pave(0.03, 0.6, 0.03, 'bois_sombre', at=(x, y, z), biseau=0)
        o.lanterne((x, y, z), 1.7)
    for x, y, z, h in ((-3.1, 5.3, -1.0, 1.3), (-0.2, 6.4, -1.55, 1.4), (4.3, 5.4, -1.35, 1.2)):
        o.banniere(0.42, h, (x, y, z), pointe=True)
    for x, z, r in ((0.55, 1.6, 0.45), (3.0, 2.3, 0.5), (2.9, 3.5, 0.5), (0.65, 3.6, 0.42), (-3.95, 2.6, 0.5), (4.6, 0.2, 0.55), (-4.6, 0.0, 0.55), (0.0, 0.9, 0.4), (3.9, 2.7, 0.4)):
        o.buisson((x, Y - 0.1 if math.hypot(x, z) < 4.2 else 0.3, z), r, 0x5E8636)
    for x, z, h in ((4.25, -1.3, 2.6), (3.75, -2.4, 3.0), (-4.3, -1.6, 2.4)):
        cypres(o, (x, 0.8, z), h, 0.62, 0x55853F, 64)
    o.finir(budget=14000, mousse=0.55, decoupe=2.0, crasse=0.25)


# ── les voisins du capitole ──────────────────────────────────────────────────

def porte_farges():
    """Deux grosses tours, le hourd de bois entre elles, la herse levée et le pont-levis baissé."""
    o = Ouvrage('granit-porte-farges', 31)
    for s in (-1, 1):
        with o.repere((s * 2.35, 0, 0)):
            h = 3.3 if s < 0 else 3.0
            o.tour(1.3, h, 'moellon', GRANIT, n=14, fruit=0.12, teinte_chaine=0xC4C2BE)
            o.tournage([(0.8, h), (0.8, h + 0.95)], 'planche', 0xB08457, 12)
            for i in range(6):
                x, z = pol(60 * i, 0.8)
                o.pave(0.24, 0.26, 0.04, 'uni', 0x1A1512, (x, h + 0.58, z), 60 * i, biseau=0)
            croupe(o, 1.62, 1.62, 1.75, (0, h + 0.98, 0), faite=0, nu=3, nv=4, bout=False, debord=0.16, cambre=0.1)
            fanion(o, (0, h + 2.65, 0), 1.0, 1.35)
            for a in ((55, 150, -55) if s > 0 else (-55, 55, -150)):
                x, z = pol(a, 1.2)
                contrefort(o, (x, 0, z), a, 0.55, 1.9, 0.42, GRANIT)
            o.banniere(0.62, 1.55, (0.1 * s, h - 0.35, 1.24))
            x, z = pol(62 * s, 1.42)
            with o.repere((x, h - 0.9, z), 62 * s):
                o.pave(0.8, 0.8, 0.6, 'planche', 0xB08457, biseau=0.03)
                o.nappe(lambda u, v: ((u - 0.5) * 1.0, 1.2 - 0.42 * v, -0.35 + 0.8 * v), 'ardoise', ARDOISE, 3, 2, 0.1, 1.0, 0.9)
    # la courtine : passage voûté, hourd, galerie d'ardoise et ses lucarnes
    for s in (-1, 1):
        o.pave(0.55, 2.5, 1.5, 'moellon', GRANIT, (s * 1.02, 0, -0.1), biseau=0.04)
    arc = [(-1.2, 2.6), (-1.2, 1.35), (-0.78, 1.35)] + [(0.78 * math.cos(a), 1.35 + 0.72 * math.sin(a)) for a in np.linspace(math.pi, 0, 9)[1:-1]] + [(0.78, 1.35), (1.2, 1.35), (1.2, 2.6)]
    o.prisme(arc, 1.5, 'moellon', GRANIT, (0, 0, -0.1))
    for a in np.linspace(0, 180, 8)[:-1] + 180 / 14:
        w = math.radians(12)
        b = math.radians(a)
        q = [(k * math.cos(b + e), k * 0.94 * math.sin(b + e)) for k, e in ((0.78, -w), (1.02, -w), (1.02, w), (0.78, w))]
        o.prisme(q, 0.24, 'taille', 0xD6D3CC, (0, 1.35, 0.68))
    for x in (-0.54, -0.27, 0, 0.27, 0.54):
        o.pave(0.08, 0.85, 0.08, 'fer', 0x4A4640, (x, 1.18 + 0.12 * (abs(x) > 0.4), 0.35), biseau=0)
    for y in (1.4, 1.72):
        o.pave(1.5, 0.08, 0.06, 'fer', 0x4A4640, (0, y, 0.35), biseau=0)
    o.pave(1.56, 0.06, 1.5, 'uni', 0x2A221C, (0, 0.0, -0.1), biseau=0)
    o.pave(3.0, 0.75, 1.75, 'planche', 0xB08457, (0, 2.55, -0.05), biseau=0.03)
    for i in range(7):
        o.pave(0.12, 0.8, 0.12, 'bois_sombre', at=(-1.2 + 0.4 * i, 2.5, 0.85), biseau=0)
    for i in range(6):
        o.pave(0.2, 0.24, 0.04, 'uni', 0x1A1512, (-1.0 + 0.4 * i, 2.85, 0.83), biseau=0)
    o.pave(3.0, 0.14, 0.14, 'bois_sombre', at=(0, 2.52, 0.86), biseau=0)
    pans(o, 2.9, 1.8, 0.95, (0, 3.25, -0.05), rive=0, nu=5, nv=3)
    for x in (-0.55, 0.55):
        o.lucarne(0.42, 0.34, (x, 3.45, 0.7), teinte=ARDOISE, mur='planche', teinte_mur=0xB08457, prof=0.6)
    o.cheminee(1.0, (-1.05, 3.7, -0.45), 0.36, teinte=GRANIT)
    # le pont-levis et ses chaînes
    for i in range(5):
        o.pave(1.6, 0.13, 0.36, 'planche', 0xC79A66 if i % 2 else 0xB58A58, (0, 0.05, 0.95 + 0.37 * i), biseau=0.03)
    for s in (-1, 1):
        o.pave(0.14, 0.1, 1.9, 'bois_sombre', at=(s * 0.74, 0.17, 1.7), biseau=0)
        o.tube([(s * 0.8, 2.2, 0.72), (s * 0.8, 1.15, 1.75), (s * 0.78, 0.2, 2.5)], 0.04, 'fer', 0x55524C, 4)
        torche(o, (s * 0.98, 1.35, 0.7))
    o.pave(2.4, 0.12, 0.6, 'taille', 0xB9B2A2, (0, -0.04, 2.95), 2)
    for x, z, r in ((-3.75, 0.7, 0.45), (3.75, 0.8, 0.42), (-1.35, 1.35, 0.35), (1.4, 1.4, 0.32), (-2.6, -1.6, 0.5), (2.8, -1.5, 0.45)):
        o.buisson((x, 0, z), r)
    o.finir(budget=8000, decoupe=2.0)


def hotel_ville():
    """La maison commune : la halle ouverte à gauche, le pignon au blason au milieu, le logis à droite."""
    o = Ouvrage('hotel-ville-1', 41)
    o.dalles(3.0, 2.2, (0, 0, 0.7), nombre=20)
    # la halle : trois arcades sous un étage de pans de bois
    o.pave(6.0, 1.8, 0.4, 'moellon', GRANIT_BLOND, (0, 0, -1.4), biseau=0.05)
    for x in (-2.85, -1.45):
        o.pave(0.42, 1.0, 0.42, 'moellon', GRANIT_BLOND, (x, 0, 1.1), biseau=0.05)
    o.pave(0.4, 1.8, 2.6, 'moellon', GRANIT_BLOND, (-2.86, 0, -0.35), biseau=0.05)
    r = 0.49
    for x in (-2.15, -0.75):
        o.prisme([(-0.72, 1.85), (-0.72, 1.0), (-r, 1.0)] + [(r * math.cos(a), 1.0 + r * math.sin(a)) for a in np.linspace(math.pi, 0, 8)[1:-1]] + [(r, 1.0), (0.72, 1.0), (0.72, 1.85)], 0.42, 'moellon', GRANIT_BLOND, (x, 0, 1.1))
        for a in np.linspace(0, 180, 6)[:-1] + 18:
            o.prisme([(k * math.cos(math.radians(a) + e), 1.0 + k * math.sin(math.radians(a) + e)) for k, e in ((r, -0.3), (r + 0.17, -0.3), (r + 0.17, 0.3), (r, 0.3))], 0.12, 'taille', 0xE2DCCE, (x, 0, 1.32))
    o.pave(1.5, 0.08, 0.4, 'planche', 0xC79A66, (-1.7, 0.45, -0.6))
    o.pave(3.4, 0.95, 2.9, 'enduit', CLAIR, (-1.3, 1.8, -0.1), biseau=0.02)
    o.colombage(3.4, 0.95, (-1.3, 1.8, 1.35), 0, 4, e=0.14)
    o.colombage(2.9, 0.95, (-3.0, 1.8, -0.1), -90, 3, e=0.14)
    for x in (-2.2, -1.05):
        o.fenetre(0.42, 0.55, (x, 2.0, 1.38), arche=False, cadre='bois_sombre')
    # le logis à droite
    corps(o, 2.7, 2.75, 2.9, (1.65, 0, -0.1), teinte=GRANIT_BLOND, nc=6)
    o.colombage(2.9, 1.0, (3.02, 1.8, -0.1), 90, 3, e=0.14)
    for z in (-0.7, 0.6):
        o.fenetre(0.45, 0.6, (3.03, 0.8, z), 90, arche=False, cadre='bois_sombre')
    for s in (-1, 1):
        o.pignon(2.9, 1.75, (s * 2.85, 2.72, -0.1), 90 * s, teinte=CLAIR, ep=0.3)
    o.fenetre(0.5, 0.6, (3.02, 3.0, -0.1), 90, cadre='bois_sombre', arche=False)
    pans(o, 6.0, 2.9, 1.75, (0, 2.7, -0.1), nu=8, nv=5, debord=0.34, creux=0.1)
    # le pignon du milieu, son portail, ses bannières, le blason
    with o.repere((0.95, 0, 1.25), 90):
        corps(o, 1.5, 2.6, 1.9, teinte=GRANIT_BLOND, nc=6)
        o.pignon(1.9, 1.35, (-0.62, 2.6, 0), -90, teinte=CLAIR, ep=0.26)
        pans(o, 2.6, 1.9, 1.35, (0.45, 2.55, 0), nu=5, nv=4, debord=0.28)
    with o.repere((0.95, 0, 2.0)):
        o.colombage(1.9, 0.3, (0, 2.45, 0.02), 0, 4, croix=False, e=0.13)
        for a, x in ((52, -0.38), (-52, 0.38)):
            o.pave(1.1, 0.13, 0.08, 'bois_sombre', at=(x * 1.2, 3.05, 0.04), tour=(0, 0, a), biseau=0)
        o.porte(0.85, 1.55, (0, 0.24, 0), marches=0)
        marches(o, 1.6, 2, (0, 0.24, 0.05), h=0.13, p=0.3)
        o.prisme([(-0.26, 0.55), (-0.26, 0.2), (-0.12, 0.03), (0, -0.04), (0.12, 0.03), (0.26, 0.2), (0.26, 0.55)], 0.1, 'uni', ROUGE, (0, 2.62, 0.1))
        o.prisme([(-0.17, 0.48), (-0.17, 0.22), (0, 0.06), (0.17, 0.22), (0.17, 0.48)], 0.1, 'or', OR, (0, 2.62, 0.13))
        for s in (-1, 1):
            o.banniere(0.3, 1.0, (s * 0.72, 2.0, 0.02))
            torche(o, (s * 0.72, 0.72, 0.03))
    o.lucarne(0.72, 0.6, (2.3, 3.0, 1.1), teinte=ARDOISE, prof=1.0)
    o.cheminee(1.7, (2.1, 3.6, -0.55), 0.52, teinte=GRANIT_BLOND)
    # l'appentis à bois
    o.pave(0.9, 1.0, 1.2, 'planche', 0xB08457, (3.4, 0, -0.8), biseau=0.03)
    o.nappe(lambda u, v: (3.0 + v * 1.05, 1.5 - v * 0.5, 0.0 - u * 1.6), 'ardoise', ARDOISE, 3, 2, 0.1, 1.6, 1.1)
    o.tonneau((3.5, 0, 0.35), 0.72)
    o.tonneau((3.4, 0, 1.0), 0.62)
    for x, z, r in ((-3.3, 0.6, 0.4), (-3.2, -1.1, 0.45), (2.2, 1.6, 0.34), (3.0, 1.6, 0.36)):
        o.buisson((x, 0, z), r)
    o.finir(budget=8000, decoupe=2.0)


def taverne():
    """La taverne : deux grandes lucarnes allumées, un porche, une enseigne à chope, des tonneaux partout."""
    o = Ouvrage('taverne', 51)
    o.dalles(3.3, 2.5, (0, 0, 0.7), nombre=22)
    corps(o, 4.6, 1.9, 3.0, teinte=GRANIT_BLOND, nc=5)
    o.pave(4.7, 0.75, 3.1, 'enduit', CLAIR, (0, 1.85, 0), biseau=0.02)
    for t, l, z in ((0, 4.7, 1.55), (90, 3.1, 2.35), (-90, 3.1, 2.35)):
        with o.repere((0, 1.85, 0), t):
            o.colombage(l, 0.75, (0, 0, z), 0, 5 if l > 4 else 3, e=0.14)
    for s in (-1, 1):
        o.pignon(3.1, 1.95, (s * 2.2, 2.6, 0), 90 * s, teinte=CLAIR)
        with o.repere((0, 2.6, 0), 90 * s):
            for x, a in ((-0.75, 50), (0.75, -50)):
                o.pave(1.5, 0.14, 0.08, 'bois_sombre', at=(x, 0.4, 2.37), tour=(0, 0, a), biseau=0)
            o.pave(0.14, 1.6, 0.08, 'bois_sombre', at=(0, 0, 2.37), biseau=0)
            o.fenetre(0.5, 0.65, (0, 0.35, 2.4), arche=False, cadre='bois_sombre')
    pans(o, 4.6, 3.1, 1.95, (0, 2.58, 0), nu=8, nv=6, debord=0.4, creux=0.12, epis=True)
    for x in (-1.45, 0.75):
        o.lucarne(1.05, 0.95, (x, 2.75, 1.5), teinte=ARDOISE, teinte_mur=CLAIR, prof=1.35)
        epi(o, (x, 4.32, 1.45), 0.6)
    o.cheminee(1.5, (1.5, 3.7, -0.5), 0.6, teinte=GRANIT_BLOND)
    # le porche
    with o.repere((-0.35, 0, 1.5)):
        o.porte(0.95, 1.5, (0, 0.24, 0), arche=False)
        marches(o, 1.9, 2, (0, 0.24, 0.75), h=0.13, p=0.3)
        o.pave(1.8, 0.24, 0.85, 'taille', 0xC6C0B2, (0, 0, 0.42), biseau=0.03)
        for s in (-1, 1):
            o.pave(0.17, 1.65, 0.17, 'bois', 0xE8CFA2, (s * 0.78, 0.2, 0.72), biseau=0)
        o.nappe(lambda u, v: ((u - 0.5) * 2.1, 2.4 - 0.62 * v, 1.12 * v), 'ardoise', ARDOISE, 4, 3, 0.12, 2.1, 1.25)
        o.lanterne((0.5, 1.9, 0.85), 1.4)
    for x in (-1.75, 1.15):
        o.fenetre(0.8, 0.85, (x, 0.75, 1.5), arche=False, cadre='bois_sombre', volets=0x7E3B2C)
        o.feuillage(0.5, 0.12, 0.12, 9, 0.34, 0xB8483A if x > 0 else 0x7A9A3A, 1, (x, 0.72, 1.68))
    # l'appentis de droite
    corps(o, 1.3, 1.45, 2.1, (2.95, 0, -0.2), teinte=GRANIT_BLOND)
    o.nappe(lambda u, v: (2.25 + v * 1.65, 2.35 - v * 0.85, 1.05 - u * 2.5), 'ardoise', ARDOISE, 4, 3, 0.13, 2.5, 1.8)
    o.fenetre(0.45, 0.5, (2.95, 0.65, 0.86), arche=False, cadre='bois_sombre')
    # l'enseigne : une chope d'or dans son cercle
    with o.repere((-2.35, 2.35, 1.35), -68):
        o.pave(0.09, 0.09, 1.25, 'fer', 0x3A3C42, (0, 0, 0.6))
        o.tube([(0, -0.5, 0.05), (0, -0.2, 0.35), (0, 0, 0.85)], 0.035, 'fer', 0x3A3C42, 4)
        with o.repere((0, -0.55, 0.85), 90):
            o.tournage([(0, -0.05), (0.29, -0.05), (0.42, -0.05), (0.42, 0.05), (0.29, 0.05), (0, 0.05)], 'planche', 0xF2C98A, 14, tour=(90, 0, 0))
            o.tournage([(0.38, -0.07), (0.47, -0.07), (0.47, 0.07), (0.38, 0.07), (0.38, -0.07)], 'fer', 0x4A4640, 14, tour=(90, 0, 0))
            for s in (-1, 1):
                o.pave(0.26, 0.32, 0.04, 'or', OR, (-0.03, -0.17, s * 0.07))
                o.pave(0.32, 0.09, 0.05, 'uni', 0xFFF6E0, (-0.03, 0.13, s * 0.07))
                o.pave(0.09, 0.2, 0.04, 'or', OR, (0.17, -0.11, s * 0.07))
    for x, z, h in ((-2.75, 0.9, 0.95), (-2.65, 1.65, 0.8), (-2.1, 1.95, 0.7), (2.1, 1.9, 0.95), (2.75, 1.55, 0.8), (1.75, 2.35, 0.65)):
        o.tonneau((x, 0, z), h)
    o.pave(1.3, 0.09, 0.36, 'planche', 0xD2A468, (0.95, 0.42, 2.25), -6)
    for x in (0.5, 1.4):
        o.pave(0.1, 0.42, 0.3, 'bois_sombre', at=(x, 0, 2.25))
    for x, z, r in ((-2.8, -0.4, 0.5), (3.75, 0.7, 0.42), (-2.6, -1.3, 0.42)):
        o.buisson((x, 0, z), r)
    o.finir(budget=8000, decoupe=2.0)


def scriptorium():
    """La bibliothèque des moines : hautes verrières, toit vert-de-gris, clocheton, l'escalier des copistes."""
    o = Ouvrage('ermitage-scriptorium', 61)
    o.dalles(3.2, 1.7, (0, 0, 1.1), 0xC9C4B0, 18)
    with o.repere((0.7, 0, -0.1)):
        corps(o, 4.4, 2.6, 2.5, matiere='enduit', teinte=CLAIR, nc=0)
        o.pave(4.56, 0.55, 2.66, 'moellon', GRANIT_BLOND, (0, -0.1, 0), biseau=0.05)
        for s in (-1, 1):
            o.pignon(2.5, 1.75, (s * 2.06, 2.6, 0), 90 * s, teinte=CLAIR)
        pans(o, 4.4, 2.5, 1.75, (0, 2.56, 0), teinte=VERDET, faite=0xC9B27C, epis=True, nu=8, nv=5, debord=0.14)
        for x in (-1.45, -0.05, 1.35):
            ogive(o, 0.82, 1.85, (x, 0.5, 1.25), teinte=0xE6DCC2)
            o.lucarne(0.66, 0.46, (x, 3.2, 0.92), teinte=VERDET, teinte_mur=0xC9A070, mur='planche', prof=0.8)
        for x in (-2.12, -0.75, 0.65, 2.05):
            contrefort(o, (x, 0, 1.25), 0, 0.6, 2.0, 0.34, 0xE6E0D0)
        ogive(o, 0.95, 2.1, (2.2, 0.55, 0), 90, teinte=0xE6DCC2)
        for z in (-1.1, 1.1):
            contrefort(o, (2.2, 0, z), 90, 0.5, 2.0, 0.32, 0xE6E0D0)
        # le clocheton
        with o.repere((-0.75, 4.15, 0)):
            o.pave(0.62, 0.75, 0.62, 'planche', 0xC79A66, biseau=0.03)
            for t in (0, 90, -90):
                with o.repere((0, 0, 0), t):
                    o.fenetre(0.24, 0.42, (0, 0.24, 0.31), cadre='bois_sombre', arche=False, appui=False)
            croupe(o, 0.66, 0.66, 1.15, (0, 0.72, 0), faite=0, teinte=VERDET, nu=2, nv=3, debord=0.18, arete=0xC9B27C)
        o.cheminee(1.5, (-1.75, 3.2, -0.5), 0.45, teinte=0xE6DCC8)
        lierre(o, 1.2, 1.9, (2.27, 1.0, 0.85), 90)
        lierre(o, 0.7, 1.7, (-0.75, 1.2, 1.5))
    # l'aile des copistes, son balcon et son porche
    with o.repere((-2.1, 0, 0.45)):
        corps(o, 1.7, 1.5, 2.3, teinte=GRANIT_BLOND, nc=4)
        o.pave(1.76, 1.05, 2.36, 'enduit', CLAIR, (0, 1.5, 0), biseau=0.02)
        o.colombage(1.76, 1.05, (0, 1.5, 1.18), 0, 2, e=0.13)
        o.colombage(2.36, 1.05, (-0.88, 1.5, 0), -90, 3, e=0.13)
        o.fenetre(0.5, 0.62, (0.0, 1.72, 1.2), arche=False, cadre='bois_sombre')
        with o.repere((0, 2.5, -0.1), 90):
            o.pignon(1.76, 1.15, (-1.12, 0, 0), -90, teinte=CLAIR, ep=0.24)
            pans(o, 2.6, 1.76, 1.15, (0, 0, 0), teinte=VERDET, faite=0xC9B27C, epis=True, nu=5, nv=4)
        o.porte(0.72, 1.2, (-0.2, 0.25, 1.15), arche=False)
        marches(o, 1.3, 2, (-0.2, 0.25, 1.5), h=0.14, p=0.3, teinte=0xD8D0BC)
        o.pave(1.9, 0.12, 0.75, 'planche', 0xC79A66, (0, 1.4, 1.5))
        for x in (-0.86, 0.86):
            o.pave(0.13, 2.0, 0.13, 'bois', 0xE8CFA2, (x, 0, 1.8))
        for y in (1.62, 1.88):
            o.pave(1.85, 0.08, 0.08, 'bois', 0xE8CFA2, (0, y, 1.8))
        o.auvent(1.5, 0.75, (0, 2.6, 1.2), teintes=(0xA8402E, 0xB85238), bandes=4, chute=0.3)
        o.lanterne((0.45, 1.4, 1.7), 1.3)
    # la petite chute d'eau à gauche
    for x, z, h in ((-3.35, -0.4, 1.8), (-3.4, 0.55, 1.2), (-3.0, -1.2, 1.9)):
        o.roche(0.9, h, 0.9, int(h * 10), 2, 0xC0BEAC, (x, 0, z))
    o.nappe(lambda u, v: (-3.42 - 0.15 * v + (u - 0.5) * 0.4, 1.55 - 1.45 * v ** 1.6, 0.0 + 1.5 * v ** 0.8), 'eau', 0x8FE8E8, 2, 7, 0, 0.5, 1.8, eclat=0.3)
    o.bassin(0.5, (-3.45, 0.1, 1.6), 0x2FB7B0, 0.4, 10)
    for x, z, r in ((3.2, 1.35, 0.45), (3.35, -0.6, 0.5), (0.0, 1.75, 0.34), (1.4, 1.8, 0.36), (-3.0, 1.9, 0.36), (2.4, 1.75, 0.35)):
        o.buisson((x, 0, z), r)
    o.finir(budget=8000, mousse=0.45, decoupe=2.0)


def ermitage_source():
    """Le lavoir des moines : un grand toit moussu sur quatre poteaux, la roue de pierre qui verse l'eau."""
    o = Ouvrage('ermitage-source', 71)
    o.dalles(2.5, 1.9, (0, 0, 0.35), 0xC4BFAC, 20)
    # la cuve et la bouche
    for x, z, l, p in ((0.55, 1.15, 2.5, 0.36), (0.55, -0.95, 2.5, 0.36), (-0.6, 0.1, 0.36, 1.9), (1.7, 0.1, 0.36, 1.9)):
        o.pave(l, 0.72, p, 'moellon', GRANIT_BLOND, (x, 0, z), biseau=0.05)
        o.pave(l + 0.06, 0.14, p + 0.1, 'taille', 0xDAD4C4, (x, 0.7, z), biseau=0.04)
    o.ajouter([(-0.5, 0.62, -0.85), (1.6, 0.62, -0.85), (1.6, 0.62, 1.05), (-0.5, 0.62, 1.05)], [(0, 1, 0)] * 4, [(-0.5, -0.8), (1.6, -0.8), (1.6, 1), (-0.5, 1)], [(0, 2, 1), (0, 3, 2)], 'eau', 0x2FB7B0, 0.35)
    o.prisme([(-0.75, 0), (0.75, 0), (0.75, 1.1)] + [(0.75 * math.cos(a), 1.1 + 0.75 * math.sin(a)) for a in np.linspace(0, math.pi, 9)[1:-1]] + [(-0.75, 1.1)], 0.36, 'taille', 0xD6D0C0, (0.55, 0, -1.05))
    with o.repere((0.55, 1.15, -0.85), (90, 0, 0)):
        o.tournage([(0.32, 0), (0.5, 0), (0.5, 0.12), (0.32, 0.12)], 'taille', 0xB9B4A2, 12)
        o.tournage([(0.32, 0.02), (0, 0.02)], 'uni', 0x2A3A34, 12, repete=1)
    o.nappe(lambda u, v: (0.55 + (u - 0.5) * (0.3 + 0.2 * v), 1.2 - 0.57 * v ** 1.8, -0.72 + 0.62 * v ** 0.6), 'eau', 0xA8F2F0, 2, 7, 0, 0.4, 1.2, eclat=0.35)
    for x, z in ((0.45, -0.05), (0.7, -0.08), (0.56, 0.08)):
        o.roche(0.24, 0.12, 0.22, 3, 1, 0xFFFFFF, (x, 0.6, z), matiere='uni', facettes=30, doux=1, eclat=0.25)
    # le trop-plein, vers le joueur
    o.pave(0.42, 0.1, 0.6, 'planche', 0xC79A66, (0.95, 0.66, 1.5))
    o.nappe(lambda u, v: (0.95 + (u - 0.5) * 0.36, 0.78 - 0.72 * v ** 1.7, 1.3 + 0.75 * v ** 0.7), 'eau', 0xA8F2F0, 2, 6, 0, 0.4, 1.1, eclat=0.35)
    o.bassin(0.55, (0.95, 0.07, 2.15), 0x2FB7B0, 0.38, 12)
    # la charpente et son toit, reculé : l'eau reste au soleil
    for x in (-1.75, 1.95):
        for z in (-1.35, 0.55):
            o.pave(0.5, 0.75, 0.5, 'moellon', GRANIT_BLOND, (x, 0, z), biseau=0.05)
            o.pave(0.24, 1.75, 0.24, 'bois', 0xE2C79A, (x, 0.7, z), biseau=0.03)
            for s in (-1, 1):
                o.pave(0.62, 0.13, 0.13, 'bois', 0xE2C79A, (x + s * 0.24, 2.0, z), (0, 0, 45 * s))
        o.pave(0.2, 0.2, 2.4, 'bois', 0xE2C79A, (x, 2.4, -0.4))
        o.pave(0.14, 0.9, 0.14, 'bois_sombre', at=(x, 2.5, -0.4))
    for z in (-1.35, 0.55):
        o.pave(4.4, 0.2, 0.2, 'bois', 0xE2C79A, (0.1, 2.4, z))
    pans(o, 3.9, 2.1, 1.1, (0.1, 2.55, -0.4), teinte=0x8FD8A0, faite=0xB98E5C, epis=True, nu=7, nv=5, debord=0.42, creux=0.12)
    o.lanterne((1.95, 2.35, 0.75), 1.5)
    # à gauche, le seau, le banc ; autour, le vert
    with o.repere((-1.2, 0, 1.0), -10):
        o.pave(1.0, 0.1, 0.4, 'planche', 0xD2A468, (0, 0.42, 0))
        for x in (-0.38, 0.38):
            o.pave(0.1, 0.42, 0.34, 'bois_sombre', at=(x, 0, 0))
    o.tournage([(0, 0), (0.17, 0), (0.23, 0.36), (0.18, 0.36), (0.15, 0.08), (0, 0.08)], 'planche', 0xB9813F, 10, (-1.1, 0.84, 1.15))
    lierre(o, 1.3, 1.0, (1.75, 3.0, 0.55), 0, 20)
    lierre(o, 0.7, 1.7, (2.12, 1.5, -1.2), 90, 16)
    for x, z, r in ((-2.4, 0.9, 0.5), (-2.3, -0.4, 0.45), (2.6, 0.9, 0.5), (2.4, -1.4, 0.5), (-1.3, -1.8, 0.45)):
        o.buisson((x, 0, z), r, 0x6F9438)
    for i, (x, z) in enumerate(((0.2, 2.05), (1.75, 2.05), (2.3, 1.6), (-0.6, 1.9))):
        o.roche(0.6, 0.36, 0.5, i, 1, 0xCBC8B8, (x, 0, z), i * 40)
    o.finir(budget=7000, mousse=0.6)


def atelier_fildor():
    """La filature du fil d'or : sa verrière, ses cuves de couleur, ses écheveaux qui sèchent au soleil."""
    o = Ouvrage('granit-atelier-fildor', 81)
    o.dalles(3.4, 2.2, (0, 0, 0.8), nombre=22)
    with o.repere((0, 0, -0.9)):
        corps(o, 5.6, 2.2, 2.4)
        for s in (-1, 1):
            # les pignons montent plus haut que le toit, gardés par des pinacles d'or
            with o.repere((s * 2.78, 0, 0), 90 * s):
                o.prisme([(-1.35, -0.2), (1.35, -0.2), (1.35, 2.55), (0, 4.25), (-1.35, 2.55)], 0.36, 'moellon', GRANIT)
                for x, a in ((-0.68, 51.5), (0.68, -51.5)):
                    o.pave(2.25, 0.14, 0.46, 'taille', 0xC4C2BE, (x - math.sin(math.radians(a)) * 0.02, 3.36, 0), (0, 0, a), biseau=0)
                epi(o, (0, 4.35, 0), 0.9)
                for x in (-1.35, 1.35):
                    o.pave(0.44, 3.0, 0.48, 'moellon', GRANIT, (x, -0.2, 0), biseau=0.04)
                    o.pave(0.52, 0.14, 0.56, 'taille', 0xC4C2BE, (x, 2.78, 0))
                    epi(o, (x, 2.95, 0), 0.75)
                o.fenetre(0.45, 0.85, (0, 2.3, 0.19))
        pans(o, 5.1, 2.4, 1.75, (0, 2.15, 0), rive=0, nu=8, nv=5, debord=0.25)
        for x in (-1.4, 0.2, 1.7):
            with o.repere((x, 3.3, 0.72), (55.5, 0, 0)):
                o.pave(0.42, 0.06, 0.5, 'bois_sombre', at=(0, 0.12, 0))
                o.pave(0.3, 0.05, 0.38, 'verre', 0x5A6470, (0, 0.16, 0), eclat=1.0)
    # le portail à gauche
    with o.repere((-2.0, 0, 0.3)):
        o.porte(0.85, 1.5, (0, 0.13, 0), teinte=0xB08A5C)
        marches(o, 1.3, 1, (0, 0.13, 0.05), h=0.13)
    o.banniere(0.42, 1.3, (-2.78, 2.45, 0.76))
    o.banniere(0.42, 1.3, (2.78, 2.45, 0.76))
    # la verrière : un toit de verre sur des montants dorés
    x0, x1, z0, z1 = -1.2, 2.45, 0.3, 1.35
    L = x1 - x0
    o.nappe(lambda u, v: (x0 + u * L, 2.2 - 0.78 * v, z0 + (z1 - z0 + 0.12) * v), 'verre', 0xA8D4EE, 6, 2, 0.03, L, 1.3, eclat=0.45)
    o.ajouter([(x0, 0.5, z1), (x1, 0.5, z1), (x1, 1.42, z1), (x0, 1.42, z1)], [(0, 0, 1)] * 4, [(0, 0), (L, 0), (L, 0.9), (0, 0.9)], [(0, 1, 2), (0, 2, 3)], 'verre', 0x6A7C8C, 0.8)
    o.pave(L + 0.1, 0.55, 0.2, 'moellon', GRANIT, ((x0 + x1) / 2, 0, z1 - 0.06), biseau=0.03)
    for i in range(7):
        x = x0 + L * i / 6
        o.pave(0.1, 1.45, 0.1, 'bois', 0xF0C878, (x, 0, z1 + 0.03))
        o.pave(0.09, 0.09, 1.42, 'bois', 0xF0C878, (x, 1.76, (z0 + z1) / 2 + 0.06), (36.5, 0, 0))
    for y, z in ((1.4, z1 + 0.08), (2.16, z0 + 0.1), (0.95, z1 + 0.03)):
        o.pave(L + 0.12, 0.09, 0.09, 'bois', 0xF0C878, ((x0 + x1) / 2, y, z))
    # les cuves de teinture
    for x, z, k, c in ((-2.35, 1.6, 1.0, 0xC22338), (-1.55, 2.05, 1.05, 0xF0B21E), (-0.75, 1.75, 0.9, 0x2A62B8)):
        r = 0.42 * k
        o.tournage([(r * 0.9, 0), (r, 0.1), (r, 0.5), (r * 0.86, 0.5), (r * 0.86, 0.4)], 'planche', 0xB98A58, 12, (x, 0, z))
        o.tournage([(r * 1.03, 0.12), (r * 1.03, 0.2)], 'fer', 0x5A5C62, 12, (x, 0, z))
        o.bassin(r * 0.87, (x, 0.43, z), c, n=12, eclat=0.25)
    # la bobine et les séchoirs
    with o.repere((0.35, 0, 1.95)):
        for s in (-1, 1):
            o.pave(0.1, 0.6, 0.5, 'bois_sombre', at=(s * 0.42, 0, 0))
            o.tournage([(0.0, 0), (0.36, 0), (0.36, 0.07), (0, 0.07)], 'planche', 0xC2935E, 12, (s * 0.32 + 0.035, 0.55, 0), (0, 0, 90))
        o.tournage([(0.26, -0.3), (0.29, 0), (0.26, 0.3)], 'etoffe', 0xF4BC2C, 12, (0, 0.55, 0), (0, 0, 90), eclat=0.12)
    for z, h in ((1.85, 1.35), (2.75, 1.2)):
        for x in (1.05, 3.05):
            o.pave(0.13, h + 0.12, 0.13, 'bois', 0xE8CFA2, (x, 0, z), biseau=0)
            epi(o, (x, h + 0.14, z), 0.35)
        o.pave(2.2, 0.09, 0.09, 'bois_sombre', at=(2.05, h - 0.05, z))
    for i in range(4):
        x = 1.35 + 0.47 * i
        o.nappe(lambda u, v, x=x: (x + (u - 0.5) * 0.36, 1.36 - 0.16 * v - 0.28 * math.sin(math.pi * v), 1.85 + 0.9 * v), 'etoffe', 0xF4BC2C if i % 2 else 0xE09A1C, 2, 6, 0.015, 0.4, 1.1, eclat=0.12, souple=lambda u, v: 0.4 * math.sin(math.pi * v))
        o.nappe(lambda u, v, x=x: (x + (u - 0.5) * 0.36, 1.2 - 0.75 * v, 2.8 + 0.04 * math.sin(v * 5 + i)), 'etoffe', 0xF4BC2C if i % 2 else 0xE09A1C, 2, 4, 0.015, 0.4, 0.8, eclat=0.12, souple=lambda u, v: 0.5 * v)
    for x, z, r in ((-3.2, 0.7, 0.4), (3.3, 0.7, 0.4), (3.1, -2.1, 0.45)):
        o.buisson((x, 0, z), r)
    o.finir(budget=8000, decoupe=2.0)


def tour_guet():
    """La tour du péage : un fût ventru, un chemin de ronde en bois et son grand chapeau d'ardoise."""
    o = Ouvrage('tour-3', 91)
    o.dalles(1.7, 1.2, (0, 0, 1.0), nombre=12)
    o.tournage([(1.72, -0.2), (1.62, 0.25), (1.22, 1.4), (1.05, 2.3), (1.02, 3.6), (1.2, 4.15)], 'moellon', GRANIT_BLOND, 16, vif=60)
    for a in (48, -48, 128, -128):
        x, z = pol(a, 1.02)
        contrefort(o, (x, 0, z), a, 1.0, 2.1, 0.5, GRANIT_BLOND, haut=0.12)
    o.tournage([(1.1, 2.0), (1.2, 2.02), (1.18, 2.16), (1.05, 2.18)], 'taille', 0xD6D0C0, 16)
    with o.repere((0, 0.24, 1.42)):
        o.pave(1.05, 1.5, 0.5, 'moellon', GRANIT_BLOND, (0, -0.4, -0.14), biseau=0.05)
        o.porte(0.7, 1.05, (0, 0, 0.12))
        marches(o, 1.0, 2, (0, 0, 0.15), h=0.13, p=0.26)
    for a, y in ((0, 2.65), (62, 2.95), (-58, 2.5), (110, 2.6)):
        x, z = pol(a, 1.02)
        o.fenetre(0.3, 0.55, (x, y, z), a, arche=False)
    # le chemin de ronde
    n = 10
    o.tournage([(1.05, 4.0), (1.72, 4.12), (1.72, 4.26), (0, 4.26)], 'planche', 0xC2935E, n * 2, vif=20)
    o.tournage([(1.0, 4.2), (1.0, 5.4)], 'enduit', CLAIR, 14)
    for i in range(n):
        a = 360 / n * i
        x, z = pol(a, 1.62)
        o.pave(0.14, 1.2, 0.14, 'bois', 0xE2C79A, (x, 4.2, z), a)
        x, z = pol(a, 1.35)
        o.pave(0.14, 0.14, 0.75, 'bois_sombre', at=(x, 3.82, z), tour=(-38, a, 0))
        a += 180 / n
        r = 1.62 * math.cos(math.pi / n)
        l = 2 * 1.62 * math.sin(math.pi / n)
        x, z = pol(a, r)
        for y in (4.42, 4.8):
            o.pave(l, 0.1, 0.09, 'bois', 0xE2C79A, (x, y, z), a)
        o.pave(l * 1.1, 0.09, 0.06, 'bois_sombre', at=(x, 4.58, z), tour=(0, a, 32 if i % 2 else -32))
        o.pave(l, 0.16, 0.13, 'bois_sombre', at=(x, 5.28, z), tour=a)
    for a in (0, 72, -72):
        x, z = pol(a, 1.0)
        o.fenetre(0.36, 0.55, (x, 4.55, z), a, arche=False, cadre='bois_sombre')
    o.tournage([(1.9, 5.36), (2.02, 5.32), (1.5, 5.85), (0.85, 6.7), (0.06, 8.15)], 'ardoise', ARDOISE, 16, vif=70, repete=5)
    o.tournage([(0, 5.3), (1.95, 5.32)][::-1], 'planche', 0x5A4430, 16)
    for a in (28, -75):
        x, z = pol(a, 1.42)
        o.lucarne(0.62, 0.5, (x, 5.72, z), a, teinte=ARDOISE, mur='planche', teinte_mur=0xB98A58, prof=0.75)
    # la guérite au toit pointu, le palan et sa caisse, la bannière
    with o.repere((*pol(118, 1.45)[:1], 5.2, pol(118, 1.45)[1])):
        o.cylindre(0.34, 0.75, 'planche', 0xB98A58, n=8)
        o.poivriere(0.5, 1.3, (0, 0.72, 0), 'ardoise', ARDOISE, 8)
    with o.repere((-1.55, 4.95, 0.75), -50):
        o.pave(0.13, 0.13, 1.2, 'bois_sombre', at=(0, 0, 0.35))
        o.tube([(0, 0, 0.85), (0, -1.6, 0.85)], 0.03, 'etoffe', 0xD8C49A, 4)
        o.caisse((0, -2.05, 0.85), 0.48, 15)
    x, z = pol(35, 1.72)
    o.banniere(0.46, 1.5, (x, 4.3, z), 35)
    fanion(o, (0, 7.95, 0), 1.3, 1.6)
    lierre(o, 0.8, 2.0, (-0.55, 1.5, 1.05), -28, 26)
    lierre(o, 0.7, 1.7, (0.98, 1.9, 0.5), 62, 20)
    for a, r, k in ((30, 1.85, 0.4), (-32, 1.85, 0.42), (90, 1.8, 0.45), (-92, 1.8, 0.45), (180, 1.8, 0.5)):
        x, z = pol(a, r)
        o.buisson((x, 0, z), k)
    o.finir(budget=7000, decoupe=2.0)


def halle_sel():
    """La halle au sel : un grand toit bas, des contreforts trapus, une porte de charrois et sa charrette blanche."""
    o = Ouvrage('halle-sel', 101)
    o.dalles(2.6, 1.6, (0, 0, 1.9), nombre=16)
    with o.repere((0, 0, -0.3)):
        corps(o, 3.8, 1.6, 3.4, (0, 0, 0.4))
        with o.repere((0, 1.6, 0), 90):
            for s in (-1, 1):
                o.pignon(3.8, 1.8, (s * 1.6 - 0.4, 0, 0), 90 * s, 'planche', 0xB98A58, 0.24)
            pans(o, 3.5, 3.8, 1.8, (-0.4, 0, 0), faite=0xC06A3C, epis=True, nu=7, nv=6, debord=0.42, rive=0.34, creux=0.14)
        for x, z in ((-1.95, 0.75), (1.95, 0.75), (-1.95, -0.9), (1.95, -0.9)):
            o.pave(1.1, 1.35, 0.75, 'moellon', GRANIT, (x, -0.1, z), biseau=0.07, evase=0.72)
        for x in (-1.6, 1.6):
            o.pave(1.2, 1.75, 0.95, 'moellon', GRANIT, (x, -0.1, 2.25), biseau=0.08, evase=0.7)
        # le pignon de bois
        with o.repere((0, 0, 2.12)):
            o.pave(3.6, 0.2, 0.18, 'bois_sombre', at=(0, 1.6, 0.05))
            for s in (-1, 1):
                o.pave(2.7, 0.2, 0.18, 'bois', 0xE2C79A, (s * 1.0, 2.42, 0.32), (0, 0, -43.5 * s))
                o.pave(1.35, 0.15, 0.1, 'bois_sombre', at=(s * 0.62, 2.05, 0.05), tour=(0, 0, 50 * s))
            o.pave(0.17, 1.55, 0.12, 'bois_sombre', at=(0, 1.7, 0.05))
            o.fenetre(0.34, 0.55, (0, 2.3, 0.12), arche=False, cadre='bois_sombre')
            o.porte(1.6, 1.62, (0, 0, 0), teinte=0xC08E58)
            o.pave(0.07, 1.5, 0.05, 'uni', 0x241A12, (0, 0, 0.09))
            for s in (-1, 1):
                o.tournage([(0.06, -0.02), (0.11, -0.02), (0.11, 0.02), (0.06, 0.02)], 'fer', 0x3A3C42, 8, (s * 0.2, 0.75, 0.13), (90, 0, 0))
                torche(o, (s * 1.1, 1.0, 0.45))
    charrette(o, (1.75, 0, 2.75), -28, ech=1.05)
    for i, (x, z) in enumerate(((-1.95, 2.75), (-2.3, 2.45), (-1.7, 3.05))):
        o.sac((x, 0, z), 0.62, 0xBFA67C, i * 40)
    o.roche(0.8, 0.45, 0.7, 5, 1, 0xF8F6F0, (-2.35, -0.03, 1.9), matiere='uni', facettes=30, doux=1)
    for x, z, r in ((-2.4, 0.4, 0.4), (2.45, 0.2, 0.42), (2.2, -2.1, 0.45), (-2.2, -2.1, 0.45)):
        o.buisson((x, 0, z), r)
    o.finir(budget=7000, decoupe=2.0)


def enclos(o, r=2.45, trou=(-16, 16), teinte=GRANIT_BLOND, n=15, h=0.6):
    """Le mur rond du cimetière, ouvert vers `trou`, ses piliers et son portillon."""
    a0, a1 = trou
    muret(o, [pol(a, r + 0.12 * math.sin(a)) for a in np.linspace(a1, 360 + a0, n)], h, 0.36, teinte)
    for a in trou:
        x, z = pol(a, r)
        o.pave(0.48, 0.95, 0.48, 'moellon', teinte, (x, -0.1, z), a, biseau=0.05)
        o.pave(0.58, 0.14, 0.58, 'taille', 0xCFC9B8, (x, 0.84, z), a, biseau=0.03)


def chapelle_ronde():
    """La chapelle de village : pierre blonde, toit de lauze, clocher-mur et son petit cimetière."""
    o = Ouvrage('chapelle-0', 111)
    with o.repere((0, 0, -0.4), 0, 1.16):
        with o.repere((0, 0, 0), 90):
            corps(o, 2.9, 1.75, 2.0, teinte=GRANIT_BLOND, chaine=0xE2DCCE, nc=5)
            o.pignon(2.0, 1.15, (1.3, 1.75, 0), 90, 'moellon', GRANIT_BLOND)
            pans(o, 2.7, 2.0, 1.1, (0.1, 1.72, 0), matiere='ardoise', teinte=BLONDE, nu=6, nv=4, debord=0.26, rive=0.16, creux=0.1)
        # la façade et le clocher-mur
        with o.repere((0, 0, 1.5)):
            o.prisme([(-1.15, -0.2), (1.15, -0.2), (1.15, 1.95), (0.5, 2.75), (-0.5, 2.75), (-1.15, 1.95)], 0.42, 'moellon', GRANIT_BLOND)
            for s in (-1, 1):
                o.pave(1.15, 0.13, 0.54, 'taille', 0xD8D2C2, (s * 0.85, 2.32, 0), (0, 0, -51 * s))
                o.pave(0.3, 1.0, 0.46, 'moellon', GRANIT_BLOND, (s * 0.42, 2.7, 0), biseau=0.04)
            o.prisme([(-0.57, 3.95), (-0.57, 3.65), (-0.28, 3.65)] + [(0.28 * math.cos(a), 3.65 + 0.25 * math.sin(a)) for a in np.linspace(math.pi, 0, 7)[1:-1]] + [(0.28, 3.65), (0.57, 3.65), (0.57, 3.95), (0, 4.4)], 0.46, 'moellon', GRANIT_BLOND)
            with o.repere((0, 3.95, 0), 90):
                pans(o, 0.46, 1.14, 0.5, matiere='ardoise', teinte=BLONDE, nu=2, nv=2, debord=0.14, rive=0.12, ep=0.1, creux=0, fait=0.13)
            o.pave(0.62, 0.09, 0.1, 'bois_sombre', at=(0, 3.5, 0))
            cloche(o, (0, 3.02, 0), 0.24)
            croix_fer(o, (0, 4.6, 0), 0.8)
            o.fenetre(0.3, 0.55, (0, 1.95, 0.21))
            o.porte(0.72, 1.35, (0, 0.13, 0.21), teinte_cadre=0xE2DCCE)
            for a in np.linspace(0, 180, 8)[:-1] + 180 / 14:
                b = math.radians(a)
                o.prisme([(k * math.cos(b + e), k * math.sin(b + e)) for k, e in ((0.56, -0.2), (0.7, -0.2), (0.7, 0.2), (0.56, 0.2))], 0.16, 'taille', 0xE2DCCE, (0, 1.12, 0.27))
            marches(o, 1.2, 1, (0, 0.13, 0.25), h=0.13)
        for s in (-1, 1):
            o.fenetre(0.34, 0.8, (s * 1.0, 0.65, 0.2), 90 * s)
            contrefort(o, (s * 1.0, 0, -0.75), 90 * s, 0.4, 1.4, 0.34, GRANIT_BLOND)
            contrefort(o, (s * 1.1, 0, 1.5), 90 * s, 0.4, 1.6, 0.42, GRANIT_BLOND)
    enclos(o)
    for i in range(3):
        o.pave(0.7, 0.12, 0.4, 'taille', 0xCFC9B8, (0.04 * (-1) ** i, -0.05, 1.55 + 0.42 * i), 5 - 6 * i)
    with o.repere((-0.35, 0.08, 2.4), -18):
        for i in range(5):
            o.pave(0.07, 0.6 + 0.08 * math.sin(i), 0.05, 'bois_sombre', at=(0.08 + 0.13 * i, 0, 0))
        for y in (0.14, 0.44):
            o.pave(0.66, 0.07, 0.07, 'bois_sombre', at=(0.33, y, 0.01))
    cypres(o, (-1.85, 0, -0.35), 3.0, 0.46)
    cypres(o, (-1.75, 0, -1.35), 2.4, 0.4)
    croix(o, (-1.2, 0, 1.55), 0.85, 12)
    croix(o, (1.75, 0, 1.0), 0.6, -20)
    for x, z, a in ((-1.75, 0.75, 20), (1.15, 1.65, -15), (1.85, 0.1, -30)):
        tombe(o, (x, 0, z), a)
    for x, z, r in ((-2.55, 0.9, 0.36), (2.5, 1.1, 0.36), (1.75, -1.2, 0.5), (-0.9, 2.55, 0.3), (1.0, 2.6, 0.3)):
        o.buisson((x, 0, z), r, 0x7C8E38 if x > 0 else 0x5E8636)
    o.finir(budget=7000, decoupe=2.0, mousse=0.45)


def chapelle_ruinee():
    """La crypte du prieuré : un auvent de bois, un clocher écroulé, le lierre qui gagne et une lueur rouge derrière la porte."""
    o = Ouvrage('chapelle-1', 121)
    G = 0xA8A69E
    with o.repere((0, 0, -0.45), 0, 1.1):
        with o.repere((0, 0, -0.1), 90):
            corps(o, 2.5, 1.6, 2.0, teinte=G, chaine=0xC4BFB0, nc=4)
            o.pignon(2.0, 1.1, (1.1, 1.6, 0), 90, 'moellon', G)
            pans(o, 3.9, 2.0, 1.15, (-0.55, 1.62, 0), matiere='ardoise', teinte=MOUSSUE, nu=8, nv=5, debord=0.36, rive=0.12, creux=0.16)
        # l'auvent de bois sur ses piles
        for s in (-1, 1):
            o.pave(0.48, 0.85, 0.48, 'moellon', G, (s * 0.98, 0, 1.95), biseau=0.05)
            o.pave(0.2, 0.95, 0.2, 'bois_sombre', at=(s * 0.98, 0.8, 1.95), biseau=0)
            o.pave(0.17, 0.17, 1.1, 'bois_sombre', at=(s * 0.98, 1.6, 1.5))
            o.pave(1.5, 0.17, 0.17, 'bois', 0xC9AC80, (s * 0.6, 2.02, 2.35), (0, 0, -49 * s))
            o.pave(0.75, 0.13, 0.13, 'bois_sombre', at=(s * 0.4, 1.95, 2.1), tour=(0, 0, 40 * s))
        o.pave(2.2, 0.17, 0.17, 'bois', 0xC9AC80, (0, 1.68, 2.1))
        o.pave(0.15, 0.9, 0.15, 'bois_sombre', at=(0, 1.75, 2.1))
        o.lanterne((-0.45, 1.68, 2.1), 1.3)
        o.porte(0.78, 1.35, (0, 0.13, 1.18), teinte=0x8A3A30, teinte_cadre=0xC4BFB0)
        marches(o, 1.5, 2, (0, 0.13, 1.7), h=0.12, p=0.35)
        for s in (-1, 1):
            ogive(o, 0.36, 0.9, (s * 1.0, 0.5, 0.2), 90 * s, teinte=0xC4BFB0, meneau=False)
            contrefort(o, (s * 1.0, 0, -0.7), 90 * s, 0.42, 1.35, 0.36, G)
        # le clocher-mur en ruine, au fond
        with o.repere((0.35, 0, -1.55)):
            o.prisme([(-0.95, -0.2), (0.95, -0.2), (0.95, 2.7), (0.8, 2.7), (0.8, 3.3), (0.62, 3.35), (0.6, 3.75), (0.34, 3.8), (0.34, 2.75), (-0.34, 2.75), (-0.34, 3.8), (-0.62, 3.75), (-0.66, 3.3), (-0.8, 3.25), (-0.84, 2.85), (-0.95, 2.8)], 0.55, 'moellon', G)
            o.prisme([(-0.62, 3.75), (-0.34, 3.75)] + [(0.34 * math.cos(a), 3.72 + 0.32 * math.sin(a)) for a in np.linspace(math.pi, 0, 7)[1:-1]] + [(0.34, 3.75), (0.6, 3.75), (0.52, 4.15), (0.25, 4.2), (0.2, 4.45), (-0.12, 4.5), (-0.2, 4.3), (-0.5, 4.2)], 0.55, 'moellon', G)
            o.pave(0.75, 0.1, 0.12, 'bois_sombre', at=(0, 3.7, 0))
            cloche(o, (0, 3.18, 0), 0.27)
            lierre(o, 0.7, 1.6, (-0.75, 3.0, 0.32), 0, 18)
            lierre(o, 0.8, 2.2, (0.98, 2.2, 0.1), 90, 22)
        croix_fer(o, (0, 2.9, 2.42), 0.85)
        lierre(o, 1.2, 1.3, (1.08, 1.0, 0.6), 90, 18)
    enclos(o, trou=(4, 38), teinte=G, h=0.68)
    x, z = pol(38, 2.45)
    with o.repere((x - 0.2, 0.06, z + 0.02), -62):
        for i in range(5):
            o.pave(0.07, 0.75, 0.05, 'bois_sombre', at=(-0.1 - 0.14 * i, 0, 0))
        for y in (0.16, 0.55):
            o.pave(0.72, 0.07, 0.07, 'bois_sombre', at=(-0.38, y, 0.01))
    for i in range(3):
        o.pave(0.7, 0.12, 0.42, 'taille', 0xBDB8A6, (0.15 + 0.2 * i, -0.05, 1.65 + 0.42 * i), 18)
    croix(o, (1.85, 0, 0.9), 0.75, -25, 0xB5B1A2)
    croix(o, (-1.85, 0, 0.6), 0.6, 15, 0xB5B1A2)
    for x, z, a in ((1.35, 1.35, -20), (1.95, 0.0, -40), (-1.7, 1.35, 25), (-1.2, 1.75, 10)):
        tombe(o, (x, 0, z), a, 0.65)
    for x, z, r, c in ((-1.2, 2.6, 0.36, 0xA9703A), (1.95, 1.9, 0.34, 0x5E7A34), (-2.55, -0.2, 0.45, 0x5E7A34), (2.6, -0.6, 0.45, 0x5E7A34), (-0.4, 2.65, 0.28, 0x55803A), (-1.9, -1.2, 0.5, 0x55803A)):
        o.buisson((x, 0, z), r, c)
    o.finir(budget=7000, decoupe=2.0, mousse=0.7, crasse=0.45)


# ── les fermes et le moulin ──────────────────────────────────────────────────

def meule(o, at, r=0.7, h=0.95, teinte=0xF2D27A):
    x, y, z = at
    return o.tournage([(r, 0), (r * 0.98, h * 0.3), (r * 0.68, h * 0.72), (r * 0.15, h), (0, h * 1.02)], 'chaume', teinte, 11, (x, y, z), vif=80)


def ferme_four():
    """La ferme au four : le logis carré sous son grand chapeau, la grange basse, la cour et le pain qui cuit."""
    o = Ouvrage('ferme-0', 131)
    o.dalles(2.6, 1.6, (0, 0, 0.9), 0xC4B99E, 24)
    with o.repere((1.2, 0, -0.85)):
        corps(o, 2.7, 2.2, 2.4, teinte=GRANIT_BLOND, chaine=0xD6D0C0, nc=5)
        croupe(o, 2.7, 2.4, 2.0, (0, 2.2, 0), matiere='ardoise', teinte=LAUZE, faite=0.7, debord=0.24, bout=False)
        o.lucarne(0.8, 0.62, (0.0, 2.65, 1.0), matiere='ardoise', teinte=LAUZE, mur='planche', teinte_mur=0xC2935E, prof=0.9)
        o.cheminee(1.0, (0.2, 3.75, -0.1), 0.5, teinte=GRANIT_BLOND)
        o.porte(0.72, 1.3, (-0.55, 0.13, 1.2), arche=False, marches=1)
        o.fenetre(0.55, 0.6, (0.6, 0.75, 1.2), arche=False, cadre='bois_sombre', volets=0x9A5A34)
        o.fenetre(0.45, 0.42, (-0.55, 1.58, 1.2), arche=False, cadre='bois_sombre')
        o.fenetre(0.5, 0.6, (1.35, 1.1, 0.4), 90, arche=False, cadre='bois_sombre')
        with o.repere((1.35, 0, -0.6), 90):
            marches(o, 0.9, 4, (0, 0.85, 0), h=0.2, p=0.24)
            o.porte(0.6, 1.1, (0, 0.85, 0), arche=False)
        lierre(o, 0.8, 1.7, (1.2, 1.1, 1.26), 0, 18)
    with o.repere((-1.65, 0, -0.85)):
        corps(o, 3.0, 1.45, 1.9, teinte=GRANIT_BLOND, chaine=0xD6D0C0, nc=3)
        o.pignon(1.9, 1.05, (-1.4, 1.45, 0), -90, 'planche', 0xC2935E, 0.2)
        pans(o, 3.0, 1.9, 1.05, (0.05, 1.42, 0), matiere='ardoise', teinte=LAUZE, nu=7, nv=4, debord=0.32, creux=0.14)
        # la porte de grange ouverte sur le foin
        o.pave(1.15, 1.2, 0.05, 'uni', 0x1A130C, (0.35, 0, 0.94))
        for s, a in ((-1, -65), (1, 70)):
            with o.repere((0.35 + s * 0.6, 0, 0.98), a * s if s > 0 else 65 + 180):
                o.pave(0.58, 1.2, 0.07, 'planche', 0xB98A58, (s * 0.29 if s > 0 else 0.29, 0, 0))
        o.pave(1.45, 0.17, 0.2, 'bois_sombre', at=(0.35, 1.2, 0.98))
        meule(o, (0.35, 0, 1.05), 0.42, 0.6)
        o.fenetre(0.36, 0.36, (-0.95, 0.75, 0.95), arche=False, cadre='bois_sombre')
    four(o, (1.35, 0, 1.55), -12, 0.62)
    meule(o, (-2.15, 0, 1.35), 0.72, 1.0)
    cloture(o, [(-3.0, 0.7), (-2.95, 1.6), (-2.5, 2.25), (-1.6, 2.35)])
    o.tube([(-1.9, 0.5, 1.45), (-1.35, 1.35, 1.75)], 0.035, 'bois', 0xE8CFA2, 4)
    bucher(o, (0.15, 0, 0.55), 0, 0.8)
    o.tonneau((2.35, 0, 0.75), 0.7)
    o.sac((2.2, 0, 1.6), 0.5)
    for x, z, r in ((-3.2, -0.3, 0.42), (2.85, 0.4, 0.42), (2.75, -1.9, 0.45), (-3.1, -1.6, 0.42), (0.1, 2.25, 0.28)):
        o.buisson((x, 0, z), r)
    o.finir(budget=7000, decoupe=2.0, mousse=0.45)


def ferme_grange():
    """La grange aux grumes : un immense toit de lauze, sa porte de charrois, le four rond et le tas de fumier."""
    o = Ouvrage('ferme-1', 141)
    o.dalles(2.4, 1.0, (-0.6, 0, 1.4), 0xC4B99E, 14)
    with o.repere((-0.65, 0, -0.45)):
        corps(o, 4.0, 2.1, 3.0, teinte=GRANIT_BLOND, chaine=0xD6D0C0, nc=4)
        croupe(o, 4.0, 3.0, 1.9, (0, 2.1, 0), matiere='ardoise', teinte=LAUZE, faite=1.2, debord=0.26, nu=6, nv=5, bout=False)
        o.cheminee(0.95, (0.7, 3.4, -0.1), 0.48, teinte=GRANIT_BLOND)
        g = np.random.default_rng(2)
        for i in range(6):
            v = g.uniform(0.35, 0.8)
            o.roche(0.24, 0.13, 0.22, i, 1, 0xD8D4C6, (g.uniform(-1.2, 1.2), 4.05 - 2.2 * v, 1.76 * v))
        with o.repere((-0.75, 0, 1.5)):
            o.porte(1.5, 1.62, (0, 0, 0), arche=False, teinte=0xC08E58, cadre='bois_sombre', teinte_cadre=0xFFFFFF)
            o.pave(0.07, 1.5, 0.05, 'uni', 0x241A12, (0, 0, 0.09))
            o.pave(2.1, 0.22, 0.24, 'bois', 0xE2C79A, (0, 1.64, 0.06), (0, 0, 2), biseau=0)
        o.fenetre(0.5, 0.55, (0.75, 0.8, 1.5), arche=False, cadre='bois_sombre', volets=0x9A5A34)
        o.fenetre(0.4, 0.45, (1.6, 0.8, 1.5), arche=False, cadre='bois_sombre')
        lierre(o, 0.6, 1.4, (-1.85, 0.9, 1.56), 0, 14, 0xA9803A)
    bucher(o, (1.0, 0, 1.35), 0, 0.95)
    # le four rond au toit de lauze
    with o.repere((2.15, 0, -0.35), 12):
        o.cylindre(0.72, 1.35, 'moellon', GRANIT_BLOND, n=12)
        c = np.array([(-0.24, 0), (0.24, 0), (0.24, 0.2), (0, 0.4), (-0.24, 0.2)])
        o.pave(0.8, 0.8, 0.3, 'taille', 0xD6D0C0, (0, 0.45, 0.62))
        o.ajouter([(x, y + 0.62, 0.78) for x, y in c], [(0, 0, 1)] * 5, c * 3, trianguler(c), 'uni', 0xFF7A22, 1.0)
        o.foyers.append((o.pile[-1] @ [0, 0.8, 1.0, 1])[:3])
        o.tournage([(0.95, 1.28), (0.9, 1.38), (0.25, 1.95), (0, 1.98)], 'ardoise', LAUZE, 10, repete=3)
        o.cheminee(0.55, (0, 1.75, -0.15), 0.32, teinte=GRANIT_BLOND)
    # l'enclos au fumier
    muret(o, [(1.55, 2.25), (2.35, 2.35), (3.0, 1.95), (3.25, 1.2), (3.05, 0.35)], 0.62)
    cloture(o, [(1.5, 1.35), (1.5, 2.15)], 0.7)
    o.tournage([(0.75, 0), (0.6, 0.35), (0.25, 0.62), (0, 0.66)], 'chaume', 0x8A5A30, 10, (2.35, 0, 1.4), vif=80)
    o.tube([(2.5, 0.35, 1.5), (2.95, 1.25, 1.7)], 0.035, 'bois', 0xE8CFA2, 4)
    o.tonneau((1.55, 0, 0.75), 0.62)
    for x, z, r in ((-2.95, 0.9, 0.42), (-2.9, -1.4, 0.45), (3.2, -0.6, 0.42), (-0.2, 1.5, 0.28), (2.0, -1.6, 0.45)):
        o.buisson((x, 0, z), r)
    o.finir(budget=7000, decoupe=2.0, mousse=0.45)


def ferme_cour():
    """La ferme des écorcheurs : un logis de pierre, la remise à charrette ouverte, le bûcher, une cour close."""
    o = Ouvrage('ferme-3', 151)
    o.dalles(2.0, 1.2, (0.4, 0, 1.0), 0xC4B99E, 16)
    with o.repere((0.75, 0, -1.0)):
        corps(o, 3.4, 2.1, 2.2, teinte=GRANIT_BLOND, chaine=0xD6D0C0, nc=5)
        croupe(o, 3.4, 2.2, 1.85, (0, 2.1, 0), matiere='ardoise', teinte=LAUZE, faite=1.5, debord=0.24, nu=6, bout=False)
        o.lucarne(0.75, 0.55, (0.0, 2.6, 0.95), matiere='ardoise', teinte=LAUZE, mur='planche', teinte_mur=0xC2935E, prof=0.9)
        o.cheminee(1.0, (0.45, 3.55, -0.05), 0.5, teinte=GRANIT_BLOND)
        o.porte(0.7, 1.25, (0.1, 0.1, 1.1), arche=False, marches=1)
        for x in (0.95,):
            o.fenetre(0.5, 0.55, (x, 0.75, 1.1), arche=False, cadre='bois_sombre', volets=0x9A5A34)
        o.fenetre(0.4, 0.4, (0.1, 1.55, 1.1), arche=False, cadre='bois_sombre')
    # la remise, pignon ouvert vers la cour
    with o.repere((-1.75, 0, 0.2)):
        o.pave(0.3, 1.45, 2.9, 'moellon', GRANIT_BLOND, (-0.9, -0.1, 0), biseau=0.04)
        o.pave(0.3, 1.45, 1.6, 'moellon', GRANIT_BLOND, (0.9, -0.1, -0.65), biseau=0.04)
        o.pave(1.9, 1.45, 0.3, 'moellon', GRANIT_BLOND, (0, -0.1, -1.3), biseau=0.04)
        o.pave(1.9, 0.05, 2.9, 'uni', 0x5A452C, (0, 0, 0))
        for x in (-0.88, 0.88):
            o.pave(0.24, 1.5, 0.24, 'bois', 0xD8BC8C, (x, 0, 1.42), biseau=0)
            o.pave(0.7, 0.14, 0.14, 'bois_sombre', at=(x * 0.68, 1.12, 1.42), tour=(0, 0, 45 if x > 0 else -45))
            o.pave(1.5, 0.17, 0.17, 'bois', 0xD8BC8C, (x * 0.62, 1.98, 1.62), (0, 0, -46 if x > 0 else 46))
        o.pave(2.1, 0.2, 0.2, 'bois', 0xD8BC8C, (0, 1.42, 1.42), biseau=0)
        o.pave(0.15, 0.85, 0.15, 'bois_sombre', at=(0, 1.55, 1.42))
        with o.repere((0, 1.5, 0), 90):
            pans(o, 3.1, 2.0, 1.05, matiere='ardoise', teinte=LAUZE, nu=6, nv=4, debord=0.32, rive=0.24, creux=0.12)
        meule(o, (-0.2, 0, -0.35), 0.6, 0.85)
        with o.repere((-1.05, 0, 1.55), -125):
            o.pave(0.75, 1.35, 0.07, 'planche', 0xB98A58, (0.37, 0, 0))
    charrette(o, (-0.95, 0, 2.35), 28, 0xF2D27A, 0.85, 'chaume')
    # le bûcher sous son petit toit, le four au coin
    with o.repere((2.45, 0, 0.75)):
        for x in (-0.6, 0.6):
            for z, h in ((-0.4, 1.35), (0.45, 1.05)):
                o.pave(0.13, h, 0.13, 'bois', 0xD8BC8C, (x, 0, z))
        o.nappe(lambda u, v: ((u - 0.5) * 1.6, 1.6 - 0.45 * v, -0.6 + 1.25 * v), 'ardoise', LAUZE, 3, 2, 0.12, 1.6, 1.3)
        bucher(o, (0, 0, 0), 0, 1.05, 4)
    four(o, (2.95, 0, -0.65), 25, 0.5, toit=True)
    # la cour close
    muret(o, [(-0.1, 2.75), (0.75, 2.65)], 0.55)
    cloture(o, [(0.9, 2.6), (1.7, 2.35), (2.5, 1.95)], 0.72)
    muret(o, [(2.6, 1.95), (3.2, 1.5), (3.4, 0.8)], 0.55)
    o.tonneau((1.25, 0, 0.45), 0.66)
    o.tonneau((1.7, 0, 0.55), 0.55)
    o.caisse((0.0, 0, 1.0), 0.5, 18)
    for x, z, r in ((-3.0, 0.9, 0.45), (-3.0, -0.8, 0.42), (2.9, -1.8, 0.5), (3.45, 1.9, 0.34), (1.2, 3.0, 0.3), (-0.9, -2.0, 0.42)):
        o.buisson((x, 0, z), r)
    o.finir(budget=7000, decoupe=2.0, mousse=0.45)


def roue():
    """La roue du moulin, son origine sur l'axe : deux jantes, huit rayons, seize aubes."""
    o = Ouvrage('moulin-0-roue', 162)
    R = 1.28
    for z in (-0.27, 0.27):
        o.tournage([(R * 0.8, z - 0.05), (R * 0.95, z - 0.05), (R * 0.95, z + 0.05), (R * 0.8, z + 0.05), (R * 0.8, z - 0.05)], 'bois', 0xC2A070, 20, tour=(90, 0, 0))
        for i in range(4):
            a = 45 * i
            with o.repere((0, 0, z), (0, 0, a)):
                o.pave(0.13, R * 1.7, 0.08, 'bois_sombre', 0xE0C8A8, (0, -R * 0.85, 0))
    for i in range(16):
        with o.repere((0, 0, 0), (0, 0, 22.5 * i)):
            o.pave(0.07, 0.34, 0.56, 'planche', 0xA87C4C if i % 2 else 0xC2935E, (0.05, R * 0.76, 0), (0, 0, 14))
    o.tournage([(0, -0.5), (0.17, -0.5), (0.17, 0.42), (0.1, 0.5), (0, 0.5)], 'bois_sombre', 0xE0C8A8, 10, tour=(90, 0, 0))
    o.tournage([(0.2, 0.3), (0.2, 0.4)], 'fer', 0x5A5C62, 10, tour=(90, 0, 0))
    o.finir(ao=0, crasse=0, mousse=0, budget=1200)


def moulin():
    """Le moulin de la Durolle : la maison du meunier, l'auvent de lauze, le bief de bois et la roue qui tourne."""
    roue()
    o = Ouvrage('moulin-0', 161)
    o.dalles(1.5, 0.9, (-1.15, 0, 1.75), 0xC4BFAC, 12)
    with o.repere((-1.1, 0, -0.35)):
        corps(o, 2.4, 2.45, 2.8, teinte=GRANIT_BLOND, chaine=0xD6D0C0, nc=6)
        with o.repere((0, 2.45, 0), 90):
            for s in (-1, 1):
                o.pignon(2.4, 1.35, (s * 1.28, 0, 0), 90 * s, 'moellon', GRANIT_BLOND, 0.24)
            pans(o, 2.8, 2.4, 1.35, (0, 0, 0), matiere='ardoise', teinte=BLONDE, nu=6, nv=5, debord=0.34, rive=0.36, creux=0.13)
        o.cheminee(1.35, (-0.62, 3.1, 0.35), 0.5, teinte=GRANIT_BLOND)
        o.fenetre(0.55, 0.62, (0.05, 2.35, 1.4), arche=False, cadre='bois_sombre', volets=0xB87A44)
        # la porte rouge sous son auvent
        o.porte(0.75, 1.35, (-0.45, 0.24, 1.4), arche=False, teinte=0xB4503A, marches=2)
        o.nappe(lambda u, v: (-1.35 + u * 1.75, 2.2 - 0.5 * v, 1.35 + 0.95 * v), 'ardoise', BLONDE, 4, 3, 0.12, 1.75, 1.1)
        for x in (-1.2, 0.25):
            o.pave(0.13, 0.13, 0.95, 'bois_sombre', at=(x, 1.42, 1.72), tour=(-38, 0, 0))
        o.lanterne((-1.15, 1.72, 2.15), 1.2)
        o.fenetre(0.42, 0.45, (0.72, 0.95, 1.4), arche=False, cadre='bois_sombre')
        lierre(o, 0.5, 1.9, (1.12, 1.4, 1.46), 0, 14)
    # le mur du bief, le chenal de bois, l'eau qui tombe sur les aubes
    o.pave(2.5, 1.55, 0.7, 'moellon', GRANIT, (1.45, 0, -0.35), biseau=0.06)
    o.pave(0.6, 2.75, 0.75, 'moellon', GRANIT, (2.45, 0, -0.35), biseau=0.06)
    with o.repere((1.45, 0, 0)):
        o.pave(0.5, 0.5, 0.3, 'taille', 0xC4BFB0, (0, 1.2, 0.05))
        o.mobile('moulin-0-roue', (0, 1.45, 0.62), 'z', 0.07)
    o.pave(0.34, 1.5, 0.3, 'moellon', GRANIT_BLOND, (1.45, -0.1, 1.2), biseau=0.05)
    o.pave(0.44, 0.12, 0.4, 'taille', 0xD6D0C0, (1.45, 1.38, 1.2))
    for z in (0.28, 0.96):
        o.pave(1.75, 0.26, 0.07, 'planche', 0xC2935E, (2.35, 2.86, z))
    o.pave(1.75, 0.07, 0.7, 'planche', 0xA87C4C, (2.35, 2.84, 0.62))
    for x in (2.05, 3.05):
        for z in (0.26, 0.98):
            o.pave(0.13, 3.25, 0.13, 'bois_sombre', at=(x + 0.12, 0, z))
    o.ajouter([(1.45, 2.99, 0.32), (3.2, 2.99, 0.32), (3.2, 2.99, 0.92), (1.45, 2.99, 0.92)], [(0, 1, 0)] * 4, [(0, 0), (0, 1.7), (0.6, 1.7), (0.6, 0)], [(0, 2, 1), (0, 3, 2)], 'eau', 0x5FD6D2, 0.35)
    o.nappe(lambda u, v: (1.46 - 0.62 * v ** 0.6, 2.99 - 0.9 * v ** 1.9, 0.92 - u * 0.6), 'eau', 0xA8F2F0, 2, 5, 0, 0.6, 1.0, eclat=0.35)
    # la fosse et le ruisseau qui file vers le joueur
    o.pave(2.6, 0.12, 1.6, 'galet', 0x7C8A80, (1.4, -0.06, 0.9))
    P = [(0.35, 0.25), (2.6, 0.25), (2.6, 1.5), (1.75, 1.95), (1.55, 2.75), (0.6, 2.75), (0.55, 1.7)]
    c = np.array([(x, -z) for x, z in P])
    o.ajouter([(x, 0.13, z) for x, z in P], [(0, 1, 0)] * len(P), [(x, z) for x, z in P], trianguler(c), 'eau', 0x2FB7B0, 0.3)
    muret(o, [(2.75, 0.2), (2.8, 1.45), (1.95, 2.05), (1.75, 2.85)], 0.62, 0.42, GRANIT)
    muret(o, [(0.35, 1.45), (0.42, 2.75)], 0.32, 0.34, GRANIT)
    for x, z in ((0.55, 0.7), (0.8, 0.5), (0.62, 1.0)):
        o.roche(0.32, 0.16, 0.28, 3, 1, 0xFFFFFF, (x, 0.1, z), matiere='uni', facettes=30, doux=1, eclat=0.25)
    # les sacs de farine, un râteau, le vert
    for i, (x, z, h) in enumerate(((-2.35, 1.35, 0.62), (-2.6, 1.75, 0.55), (-2.1, 1.75, 0.52))):
        o.sac((x, 0, z), h, 0xC4AB80, i * 50)
    o.tonneau((-0.25, 0, 1.4), 0.62)
    for x, z, r in ((-2.75, 0.5, 0.42), (3.2, 1.0, 0.45), (3.15, -0.6, 0.45), (-2.5, -1.7, 0.45), (0.15, 2.4, 0.3), (2.3, 2.6, 0.36)):
        o.buisson((x, 0, z), r)
    for i, (x, z) in enumerate(((-3.0, 1.2), (-0.1, 2.75), (2.4, 2.3), (0.5, 3.0))):
        o.roche(0.6, 0.36, 0.5, i + 3, 1, 0xCBC8B8, (x, 0, z), i * 40)
    o.finir(budget=7000, decoupe=2.0, mousse=0.5)


TOUS = {
    'granit-capitole': granit_capitole, 'granit-porte-farges': porte_farges, 'ermitage-capitole': ermitage_capitole, 'hotel-ville-1': hotel_ville,
    'taverne': taverne, 'ermitage-scriptorium': scriptorium, 'ermitage-source': ermitage_source, 'granit-atelier-fildor': atelier_fildor,
    'tour-3': tour_guet, 'halle-sel': halle_sel, 'chapelle-0': chapelle_ronde, 'chapelle-1': chapelle_ruinee,
    'ferme-0': ferme_four, 'ferme-1': ferme_grange, 'ferme-3': ferme_cour, 'moulin-0': moulin,
}
if __name__ == '__main__':
    for nom in sys.argv[1:] or TOUS:
        TOUS[nom]()
