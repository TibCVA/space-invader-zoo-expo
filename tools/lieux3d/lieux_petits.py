"""Les petits lieux de la carte : ressources, coffres, pierres levées, oratoires, étals, rochers, croix et souches.

    python tools/lieux3d/lieux_petits.py [nom …]
"""
import math
import sys

import numpy as np

from atelier import MATIERES, OR, Ouvrage as Etabli, Rayons, hexa, lisser, unit

ROUILLE, MOUSSE, SAPIN = 0xCC7A2C, 0x98AC34, 0x7C983A
PIERRE, FONCE, BOIS, CUIR = 0xB9B6AE, 0x8F929A, 0xC08A4C, 0x7A4526
ROUGE, CIRE, PARCHEMIN, FER = 0xB3262E, 0xC01D24, 0xE9D2A0, 0x3E424C
cos, sin, rad, pi = math.cos, math.sin, math.radians, math.pi


class Ouvrage(Etabli):
    """L'établi, avec des bois et des fers aux teintes plus franches de loin, et des tubes qui ne se retournent jamais."""

    def ajouter(self, pos, nor, uv, idx, matiere, teinte=0xFFFFFF, eclat=0.0, *a, **k):
        if matiere in ('bois', 'planche', 'bois_sombre'):
            teinte = hexa(teinte) ** 0.42
        elif matiere == 'fer' and not eclat:
            teinte = float(hexa(teinte).mean()) ** 0.5 * np.array([1.12, 1.0, 0.86], np.float32)
        elif matiere == 'uni':
            uv = np.full((len(pos), 2), 0.5)
        nor = np.array(nor, float)
        nor[np.linalg.norm(nor, axis=1) < 1e-6] = (0, 1, 0)
        return super().ajouter(pos, nor, uv, idx, matiere, teinte, eclat, *a, **k)

    def tube(self, points, rayon, matiere, teinte=0xFFFFFF, n=8, **k):
        if self.fin:
            points, rayon, n = lisser(points, rayon, n)
        q = np.array(points, float)
        r = np.full(len(q), rayon, float) if isinstance(rayon, (int, float)) else np.array(rayon, float)
        t = unit(np.gradient(q, axis=0))
        a = unit(np.cross([0, 0, 1.0] if abs(t[0][2]) < 0.8 else [1.0, 0, 0], t[0]))
        _, pas, bande, _ = MATIERES[matiere]
        L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
        rep = max(1, round(2 * pi * r.max() / pas))
        P, N, U, I = [], [], [], []
        for i in range(len(q)):
            a = unit(a - t[i] * (a @ t[i]))
            b = np.cross(t[i], a)
            for j in range(n + 1):
                d = a * cos(2 * pi * j / n) + b * sin(2 * pi * j / n)
                P.append(q[i] + d * r[i])
                N.append(d)
                U.append((rep * j / n, L[i] / pas) if bande is None else (L[i] / pas, bande[0] + (bande[1] - bande[0]) * j / n))
        for i in range(len(q) - 1):
            for j in range(n):
                c = i * (n + 1) + j
                I += [(c, c + 1, c + n + 2), (c, c + n + 2, c + n + 1)]
        for i, s in ((0, -1), (len(q) - 1, 1)):
            if r[i] < 0.025:
                continue
            o = len(P)
            P += [P[i * (n + 1) + j] for j in range(n)]
            N += [t[i] * s] * n
            U += [(0.5, 0.45 if bande else 0.5)] * n
            I += [(o, o + j, o + j + 1) if s > 0 else (o, o + j + 1, o + j) for j in range(1, n - 1)]
        return self.ajouter(P, N, U, I, matiere, teinte, **k)


# ── petites pièces communes ──────────────────────────────────────────────────

def feuilles(o, quads, uv, teintes, souple=0.2, normales=None, clair=2.4):
    """Des bandes de feuilles découpées dans la planche des feuillages ; `uv` = (u0, u1, v_pied, v_pointe)."""
    P, N, U, I, T = [], [], [], [], []
    for q, t, nn in zip(quads, teintes, normales or [(0, 1, 0)] * len(quads)):
        n = len(q) // 2
        k = len(P)
        for j in range(n):
            v = uv[2] + (uv[3] - uv[2]) * j / (n - 1)
            P += [q[2 * j], q[2 * j + 1]]
            U += [(uv[0], v), (uv[1], v)]
            N += [unit(np.array(nn, float))] * 2
            T += [hexa(t) * clair * (0.6 + 0.6 * j / (n - 1))] * 2
        for j in range(n - 1):
            a = k + 2 * j
            I += [(a, a + 1, a + 3), (a, a + 3, a + 2)]
    o.ajouter(P, N, U, I, None, np.array(T, np.float32), couche=13, souple=souple)
    o.lots[-1]['f'] = True


def fougere(o, at, r=0.6, teinte=MOUSSE, n=9):
    """Une touffe de fougère : des palmes qui retombent."""
    g, Q, T, N = o.hasard, [], [], []
    for k in range(n):
        a = 2 * pi * k / n + g.uniform(-0.3, 0.3)
        L = r * g.uniform(0.8, 1.2)
        d, s = np.array([sin(a), 0, cos(a)]), np.array([cos(a), 0, -sin(a)]) * L * 0.25
        p = np.array(at, float)
        Q.append([p - s, p + s, p + d * L * 0.5 + [0, L * 0.55, 0] - s, p + d * L * 0.5 + [0, L * 0.55, 0] + s, p + d * L + [0, L * 0.38, 0] - s, p + d * L + [0, L * 0.38, 0] + s])
        T.append(hexa(teinte) * g.uniform(0.8, 1.25))
        N.append(d * 0.4 + [0, 1, 0])
    feuilles(o, Q, (0.53, 0.86, 0.985, 0.52), T, 0.25, N)


def feuilles_mortes(o, places, taille=0.5, teintes=(0xD88A30, 0xC85E1E, 0xE4AC44, 0xB8541C)):
    """Des feuilles d'érable, une par place (x, y, z, inclinaison vers dehors en degrés, cap)."""
    g, Q, T, N = o.hasard, [], [], []
    for i, (x, y, z, inc, cap) in enumerate(places):
        t = taille * g.uniform(0.75, 1.25) / 2
        a, b = rad(cap), rad(inc)
        d = np.array([sin(a) * cos(b), -sin(b), cos(a) * cos(b)])
        s = np.array([cos(a), 0, -sin(a)])
        n = np.array([sin(a) * sin(b), cos(b), cos(a) * sin(b)])
        p = np.array([x, y, z])
        Q.append([p - d * t - s * t, p - d * t + s * t, p + n * t * 0.3 - s * t * 1.05, p + n * t * 0.3 + s * t * 1.05, p + d * t - s * t, p + d * t + s * t])
        T.append(hexa(teintes[i % len(teintes)]) * g.uniform(0.9, 1.3))
        N.append(n)
    feuilles(o, Q, (0.187, 0.333, 0.64, 0.787), T, 0.03, N, 1.9)


def sapin(o, at, h=1.2, teinte=SAPIN):
    """Un petit sapin : quatre étages de palmes."""
    g, Q, T, N = o.hasard, [], [], []
    x, y, z = at
    for e in range(5):
        L = h * (0.42 - 0.075 * e)
        y0 = y + h * (0.3 + 0.17 * e)
        for k in range(6 if e < 4 else 4):
            a = 2 * pi * (k / 6 + e * 0.13) + g.uniform(-0.2, 0.2)
            d, s = np.array([sin(a), 0, cos(a)]), np.array([cos(a), 0, -sin(a)]) * L * 0.5
            p = np.array([x, y0, z])
            f = p + d * L - [0, L * 0.45, 0]
            Q.append([p - s, p + s, f - s, f + s])
            T.append(hexa(teinte) * g.uniform(0.9, 1.35))
            N.append(d * 0.7 + [0, 0.8, 0])
    feuilles(o, Q, (0.53, 0.86, 0.985, 0.52), T, 0.08, N)
    o.tube([(x, y, z), (x, y + h * 0.5, z), (x, y + h, z)], [h * 0.05, h * 0.03, 0.005], 'ecorce', 0x9A7A5A, 5)


def cailloux(o, rx, rz, n, t=0.5, teinte=PIERRE, at=(0, 0, 0), a0=0, a1=360, graine=0, detail=1, haut=0.7):
    """Un cercle (ou un arc) de pierres inégales posées au sol."""
    g = np.random.default_rng(graine + 50)
    for i in range(n):
        a = rad(a0 + (a1 - a0) * (i + g.uniform(-0.25, 0.25)) / (n if a1 - a0 >= 360 else max(1, n - 1)))
        k = t * g.uniform(0.7, 1.35)
        o.roche(k * 1.25, k * haut * g.uniform(0.8, 1.2), k, graine * 31 + i, detail, hexa(teinte) * g.uniform(0.82, 1.18), (at[0] + sin(a) * rx, at[1], at[2] + cos(a) * rz), math.degrees(a) + g.uniform(-25, 25), 11, doux=0.25)


def ruban(o, pts, l, teinte, axe=(1, 0, 0), vent=0.5, matiere='etoffe', eclat=0.0, nu=1):
    """Une bande d'étoffe le long d'une ligne, large de `l` selon `axe`."""
    q, w = np.array(pts, float), np.array(axe, float) * l
    n = len(q) - 1
    f = lambda u, v: tuple(q[round(v * n)] + w * (u - 0.5))
    return o.nappe(f, matiere, teinte, nu, n, 0, l, float(np.linalg.norm(np.diff(q, axis=0), axis=1).sum()), eclat, souple=lambda u, v: v * vent)


def flot(o, at, L, l, teinte, vers=(0.5, -1, 0.1), axe=(1, 0, 0), vent=0.7, n=6, phase=0.0):
    """Un ruban qui flotte depuis son nœud."""
    d = unit(np.array(vers, float))
    e = unit(np.cross(d, np.array(axe, float)))
    return ruban(o, [np.array(at) + d * L * k / n + e * sin(k * 1.5 + phase) * L * 0.09 * k / n * 2 for k in range(n + 1)], l, teinte, axe, vent)


def torsade(o, pts, rayons, matiere='ecorce', teinte=0xFFFFFF, n=12, lobes=3, ampl=0.16, tours=0.6, doux=0.6, graine=1, aplati=1.0):
    """Un fût tordu le long d'une ligne : des côtes qui s'enroulent. Troncs, aiguilles vrillées."""
    g = np.random.default_rng(graine)
    q, r = np.array(pts, float), np.array(rayons, float)
    t = unit(np.gradient(q, axis=0))
    P, I, m = [], [], len(q)
    for i in range(m):
        a = unit(np.cross([0, 0, 1.0], t[i]))
        b = np.cross(t[i], a)
        for j in range(n):
            w = 2 * pi * j / n
            k = r[i] * (1 + ampl * cos(lobes * (w - 2 * pi * tours * i / (m - 1))) + g.uniform(-0.05, 0.05))
            P.append(q[i] - a * cos(w) * k + b * sin(w) * k * aplati)
    P += [q[0], q[-1]]
    for i in range(m - 1):
        for j in range(n):
            a, b = i * n + j, i * n + (j + 1) % n
            I += [(a, b, b + n), (a, b + n, a + n)]
    I += [(m * n, (j + 1) % n, j) for j in range(n)] + [(m * n + 1, (m - 1) * n + j, (m - 1) * n + (j + 1) % n) for j in range(n)]
    P, I = np.array(P), np.array(I)
    # l'orientation se vérifie au premier anneau
    a, b, c = P[I[0]]
    if np.cross(b - a, c - a) @ ((a + b + c) / 3 - q[0]) < 0:
        I = I[:, ::-1]
    return o.brut(P, I, matiere, teinte, doux=doux)


def spirale(cx, cy, r, tours=2.0, sens=1, n=22, a0=0.0):
    return [(cx + r * (1 - 0.92 * k / n) * cos(a0 + sens * 2 * pi * tours * k / n), cy + r * (1 - 0.92 * k / n) * sin(a0 + sens * 2 * pi * tours * k / n)) for k in range(n + 1)]


def onde(x0, y0, x1, y1, ampl, ondes=2.0, n=16):
    return [(x0 + (x1 - x0) * k / n + ampl * sin(2 * pi * ondes * k / n), y0 + (y1 - y0) * k / n) for k in range(n + 1)]


def projeter(o, lignes, lot=-1, axe=(0, 0, 1), saillie=0.0):
    """Pose des lignes (x, y) sur une pierre déjà là : la face (axe z) ou le dessus (axe y). Points rendus dans le repère du monde."""
    x = o.lots[lot]
    sonde = Rayons(x['p'], x['i'])
    m = o.pile[-1]
    d = m[:3, :3] @ np.array(axe, float)
    d = d / np.linalg.norm(d)
    out = []
    for l in lignes:
        pts = []
        for a, b in l:
            q = m @ np.array([a, b, 0, 1] if axe[2] else [a, 0, b, 1], float)
            h = sonde.point(q[:3] + d * 20, -d)
            if h is not None:
                pts.append(h + d * saillie)
        out.append(pts)
    return out


def graver(o, lignes, r=0.035, teinte=0xE2C48A, eclat=0.0, matiere='uni', lot=-1, axe=(0, 0, 1), n=4):
    """Des traits en relief posés sur la dernière pierre."""
    L = projeter(o, lignes, lot, axe, r * 0.25)
    o.pile.append(np.eye(4))
    for pts in L:
        if len(pts) > 2:
            o.tube(pts, r, matiere, teinte, n, eclat=eclat)
    o.pile.pop()
    return o


def effiler(o, k, cime=None):
    """Resserre le haut de la dernière pierre ; `cime` = (hauteur, pente) la tranche net."""
    x = o.lots[-1]
    q = x['p']
    h = q[:, 1].max()
    c = (q.max(0) + q.min(0)) / 2
    q[:, [0, 2]] = c[[0, 2]] + (q[:, [0, 2]] - c[[0, 2]]) * (1 - k * np.clip(q[:, 1:2] / h, 0, 1))
    if cime:
        y = cime[0] + cime[1] * (q[:, 0] - c[0])
        f = (q[:, 1] > y).reshape(-1, 3).any(1)
        q[:, 1] = np.minimum(q[:, 1], y)
        t = q.reshape(-1, 3, 3)
        x['n'][np.repeat(f, 3)] = np.repeat(unit(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])), 3, 0)[np.repeat(f, 3)]


def moussir(o, force=0.8, y0=0.0):
    """La mousse gagne le dessus des écorces."""
    for x in o.lots:
        if x['c'][0] == 10:
            q, n = x['p'], x['n']
            g = 0.5 + 0.5 * np.sin(q[:, 0] * 3.1 + 2 * np.sin(q[:, 2] * 2.3)) * np.sin(q[:, 2] * 3.7 + q[:, 1] * 1.5)
            k = (np.clip(n[:, 1] * 1.5 - 0.1, 0, 1) * np.clip(g * 1.8 - 0.2, 0, 1) * force * (q[:, 1] > y0))[:, None]
            x['t'] = (x['t'] * (1 - k) + np.array([1.15, 1.9, 0.4]) * k).astype(np.float32)


def menhir(o, l, h, p, graine, teinte=PIERRE, at=(0, 0, 0), tour=0, detail=2, facettes=12, **k):
    return o.roche(l, h, p, graine, detail, teinte, at, tour, facettes, enfonce=0.3, **k)


def buche(o, l, r, at, tour=0, teinte=0xFFFFFF, fendue=False):
    """Une bûche le long de x, ronde ou fendue en quartier."""
    if not fendue:
        o.grume(l, r, at, tour, teinte, 8)
        # un nœud de branche, une fente de séchage sur la tranche
        with o.repere(at, tour):
            a = 1.1 + 2.1 * math.modf(abs(at[2]) * 3.7 + at[1] * 1.9)[0]
            o.tube([(l * 0.18, cos(a) * r * 0.85, sin(a) * r * 0.85), (l * 0.2, cos(a) * r * 1.2, sin(a) * r * 1.2), (l * 0.23, cos(a) * r * 1.42, sin(a) * r * 1.42)], [r * 0.34, r * 0.27, r * 0.2], 'ecorce', teinte, 6)
            for s in (-1, 1):
                o.pave(0.015, r * 0.72, r * 0.07, 'uni', 0x4A2C14, (s * (l / 2 + 0.012), 0, 0), (math.degrees(a) * s, 0, 0), biseau=0)
        return o
    with o.repere(at, tour):
        c = [(-r, -r * 0.35), (r, -r * 0.35), (r * 0.75, r * 0.45), (0, r * 0.95), (-r * 0.75, r * 0.45)]
        o.prisme(c, l, 'ecorce', 0xD8A878, tour=90)
        for s in (-1, 1):
            o.prisme([(x * 0.9, y * 0.9 + 0.02 * r) for x, y in c], 0.03, 'bois', 0xF6D9A6, (s * l / 2, 0, 0), 90)
    return o


def lingot(o, at, tour=0, l=1.3, teinte=0x8E9AB4, eclat=0.0):
    o.pave(l, l * 0.29, l * 0.44, 'fer', teinte, at, tour, 0.05, eclat, 0.72)
    # le creux du poinçon, et la marque de la forge en relief
    with o.repere(at, tour):
        o.pave(l * 0.4, 0.02, l * 0.17, 'fer', hexa(teinte) * 0.55, (0, l * 0.285, 0), biseau=0.01)
        for x in (-0.1, 0.0, 0.1):
            o.pave(l * 0.05, 0.035, l * 0.1, 'fer', hexa(teinte) * 1.25, (l * x, l * 0.288, 0), 45 if x == 0 else 0, biseau=0.01)
    return o


def rivet(o, at, tour=0, r=0.045, matiere='fer', teinte=0xC8D0DC):
    return o.tournage([(r, 0), (r * 0.86, r * 0.42), (r * 0.45, r * 0.7), (0, r * 0.78)], matiere, teinte, 4, at, tour, vif=60)


def piece_or(o, at, r=0.3, tour=0, teinte=OR, frappe=False):
    e = r * 0.13
    o.tournage([(r, -e * 0.6), (r * 0.98, e * 1.1), (r * 0.85, e * 1.1), (r * 0.79, e * 0.5), (0, e * 0.5)], 'or', teinte, 8 if r < 0.35 else 14, at, tour, vif=10)
    if frappe:
        # la tour du comté, frappée au milieu du grènetis
        with o.repere(at, tour):
            c = [(-0.3, -0.42), (0.3, -0.42), (0.22, -0.3), (0.22, 0.12), (0.34, 0.2), (0.34, 0.42), (0.2, 0.42), (0.2, 0.3), (0.07, 0.3), (0.07, 0.42), (-0.07, 0.42), (-0.07, 0.3), (-0.2, 0.3), (-0.2, 0.42), (-0.34, 0.42), (-0.34, 0.2), (-0.22, 0.12), (-0.22, -0.3)]
            o.prisme([(x * r * 1.25, y * r * 1.25) for x, y in c], e * 1.1, 'or', hexa(teinte) * 1.3, (0, e * 0.7, 0), (-90, 0, 0))
    return o


def lauzes(o, l, p, h, at, tour=0, teinte=0x9A9CA0, debord=0.3, rive=0.25):
    """Un petit toit de lauzes épaisses."""
    return o.toit(l, p, h, at, tour, 'bardeau', teinte, debord, rive, 0.2, 0.05, 0.1, nu=5, nv=4)


def bourse(o, at, h=0.9, teinte=0xD6A45C, lien=ROUGE, tour=0):
    """Un sac plein, froncé sous son lien."""
    with o.repere(at, tour, h):
        pr = [(0.0, 1.0), (0.24, 1.02), (0.3, 0.92), (0.13, 0.76), (0.3, 0.64), (0.47, 0.42), (0.5, 0.2), (0.36, 0.0)]
        def f(u, v):
            j = round(v * 7)
            q, y = pr[j]
            a = 2 * pi * u
            k = q * (1 + (0.16 if j in (1, 2) else 0.05 if j < 6 else 0) * cos(7 * a)) * (1 + 0.05 * sin(a + 1))
            return (sin(a) * k, y, cos(a) * k * 0.94)
        o.nappe(f, 'etoffe', teinte, 21, 7, 0, 3, 1.4)
        o.tube([(0.16 * sin(a), 0.76, 0.16 * cos(a)) for a in np.linspace(0, 2 * pi, 10)], 0.045, 'uni', lien, 5)
    return o


def laurier(o, at, L, cap, inc, teinte):
    """Une feuille charnue qui part du sol."""
    l = L * 0.2
    return o.nappe(lambda u, v: ((u - 0.5) * 2 * l * (0.05 + sin(pi * min(1, v * 0.97 + 0.03)) ** 0.8), sin(rad(inc)) * L * v - L * 0.42 * v * v + abs(u - 0.5) * l * 0.7, cos(rad(inc)) * L * v), 'uni', teinte, 2, 4, 0, at=at, tour=cap, souple=lambda u, v: v * 0.15)


def roue(o, r, at, tour=0, teinte=0xA87444, rais=8):
    """Une roue de charrette dans le plan (x, y)."""
    with o.repere(at, tour):
        a = np.linspace(0, 2 * pi, 17)
        o.tube([(cos(t) * r, sin(t) * r, 0) for t in a], r * 0.12, 'bois', teinte, 5)
        o.tournage([(0, -0.14), (r * 0.16, -0.14), (r * 0.2, 0), (r * 0.16, 0.14), (0, 0.14)], 'bois_sombre', 0xFFFFFF, 8, tour=(90, 0, 0))
        for k in range(rais):
            o.pave(r * 0.1, r * 0.95, r * 0.09, 'bois', teinte, tour=(0, 0, 360 / rais * k), biseau=0)
    return o


def parchemin(o, l, r, at, tour=0, cire=True):
    """Un rouleau de parchemin le long de x, scellé de cire."""
    with o.repere(at, tour):
        o.tube([(-l / 2, 0, 0), (0, 0, 0), (l / 2, 0, 0)], r, 'uni', PARCHEMIN, 9)
        for s in (-1, 1):
            o.tube([(s * l * 0.5, 0, 0), (s * (l * 0.5 + r * 0.5), 0, 0), (s * (l * 0.5 + r * 1.1), 0, 0)], [r * 0.45, r * 0.7, r * 0.3], 'bois_sombre', 0xFFFFFF, 6)
        if cire:
            o.tournage([(r * 0.95, 0), (r * 0.9, r * 0.3), (0, r * 0.35)], 'uni', CIRE, 9, (0, 0, r * 0.95), (90, 0, 0))
    return o


def bougie(o, at, h=0.35, r=0.07):
    x, y, z = at
    o.cylindre(r, h, 'uni', 0xF6E8C4, n=7, at=at)
    o.tournage([(0, 0), (r * 0.85, r * 1.1), (0, r * 4)], 'uni', 0xFFC050, 6, (x, y + h, z), eclat=1.0)


def foyer(o, at):
    o.foyers.append((o.pile[-1] @ [*at, 1])[:3])


# ── à ramasser ───────────────────────────────────────────────────────────────

def petit(o, **k):
    return o.finir(**{**dict(mousse=0.15, crasse=0.15, portee=1.0, decoupe=1.2, budget=2000), **k})


def ressource():
    o = Ouvrage('ressource', 11)
    with o.repere((-0.6, 0, -0.1), 58):
        for i, (y, z) in enumerate(((0.24, -0.5), (0.24, 0.0), (0.24, 0.5), (0.66, -0.24), (0.66, 0.26), (1.05, 0.02))):
            buche(o, 1.7 + 0.12 * (i % 3), 0.27, (0.06 * (i % 2), y, z), (0, 3 * (i % 3) - 3, 0), fendue=i in (1, 4))
    for x, y, z, t in ((0.55, 0, -0.75, 8), (1.15, 0, -0.45, -14), (0.8, 0.44, -0.65, 22)):
        o.pave(0.8, 0.44, 0.6, 'roche', 0xCFD0D4, (x, y, z), t, 0.07)
    lingot(o, (0.05, 0, 0.8), 65, 1.05)
    lingot(o, (0.5, 0, 0.72), 58, 1.05)
    lingot(o, (0.27, 0.3, 0.76), 72, 1.05, 0xD0D8E4)
    bourse(o, (1.15, 0, 0.3), 1.05)
    for x, z, t in ((0.98, 0.95, 20), (1.32, 0.88, 0), (1.18, 1.08, 0)):
        piece_or(o, (x, 0.05, z), 0.17, (t, 0, 0))
    petit(o)


def ressource_bois():
    o = Ouvrage('ressource-bois', 12)
    with o.repere((0, 0, 0), 52):
        k = 0
        for n, y in ((4, 0.3), (3, 0.78), (2, 1.26), (1, 1.7)):
            for i in range(n):
                k += 1
                buche(o, 2.35 + 0.13 * (k * 7 % 4 - 1.5), 0.3, (0.05 * (k * 5 % 3 - 1), y, (i - (n - 1) / 2) * 0.6), (0, (k * 5 % 5 - 2) * 1.2, 0), 0xD8B088 if k % 3 else 0xFFFFFF, k in (3, 6))
        # deux cordes serrent le tas
        for x in (-0.55, 0.55):
            c = [(1.24, 0.03), (1.28, 0.32), (0.82, 1.05), (0.33, 1.96), (0, 2.06), (-0.33, 1.96), (-0.82, 1.05), (-1.28, 0.32), (-1.24, 0.03)]
            o.tube([(x, y, z) for z, y in c], 0.065, 'etoffe', 0xE4C68C, 5)
        o.tube([(0.55, 2.05, 0), (0.65, 2.2, 0.16), (0.7, 2.1, 0.32), (0.6, 2.04, 0.05)], 0.055, 'etoffe', 0xE4C68C, 5)
    petit(o)


def ressource_ecus():
    o = Ouvrage('ressource-ecus', 13)
    g = o.hasard
    o.tournage([(1.25, 0), (1.05, 0.16), (0.62, 0.55), (0.25, 0.82), (0, 0.88)], 'or', 0xB87E1E, 14, vif=80)
    for i in range(27):
        r = 1.28 * math.sqrt((i + 0.5) / 27)
        a = i * 2.39996
        y = 0.9 - 0.72 * (r / 1.28) ** 1.15 if r < 1.2 else 0.07
        piece_or(o, (sin(a) * r, y, cos(a) * r), 0.29, (g.uniform(8, 34), math.degrees(a), g.uniform(-14, 14)), 0xE6DECE if i % 6 == 4 else hexa(OR) * g.uniform(0.85, 1.25), i % 4 == 0)
    piece_or(o, (0.12, 1.06, 0.2), 0.42, (68, 14, 6), hexa(OR) * 1.2, True)
    for x, z in ((1.45, 0.45), (-1.35, 0.75), (0.5, 1.5)):
        piece_or(o, (x, 0.05, z), 0.27)
    petit(o, mousse=0, crasse=0.05)


def ressource_essence():
    o = Ouvrage('ressource-essence', 14)
    for x, z, t, k in ((-0.52, -0.2, 8, 0.95), (0.55, -0.25, -9, 0.9), (0.03, 0.38, 3, 1.05)):
        with o.repere((x, 0.05, z), (4, 0, t), k):
            o.tournage([(0.2, 0), (0.45, 0.1), (0.58, 0.42), (0.51, 0.7)], 'uni', 0x08B4C4, 13, vif=80, eclat=0.6)
            o.tournage([(0.51, 0.7), (0.4, 0.84), (0.2, 0.96), (0.17, 1.12)], 'uni', 0x6FDCDC, 13, vif=80, eclat=0.2)
            o.tournage([(0.18, 1.08), (0.27, 1.1), (0.27, 1.2), (0.18, 1.22)], 'or', OR, 10)
            o.tournage([(0.17, 1.2), (0.21, 1.46), (0, 1.48)], 'bois', 0xD8965A, 8)
            # le reflet et les bulles qui le font verre
            o.roche(0.2, 0.34, 0.1, 1, 1, 0xF4FFFF, (-0.26, 0.45, 0.45), (-14, -28, 20), 30, 'uni', 0, 1, eclat=0.8)
            o.roche(0.13, 0.13, 0.08, 1, 0, 0xCFFFFF, (0.26, 0.26, 0.5), 0, 30, 'uni', 0, 1, eclat=0.8)
    for i in range(19):
        a = 360 / 19 * i
        k = i % 2
        laurier(o, (sin(rad(a)) * 0.55, 0.02, cos(rad(a)) * 0.45), 1.15 - 0.2 * k, a + 7 * (i % 3 - 1), 28 + 22 * k, (0x6E9A3A, 0x8FB04A, 0x55843A)[i % 3])
    for x, z in ((-1.05, 0.55), (1.1, 0.5), (0.45, 1.05)):
        o.roche(0.3, 0.22, 0.26, int(x * 10) + 30, 1, 0xB9B6AE, (x, 0, z))
    petit(o, mousse=0, crasse=0.05)


def ressource_fer():
    o = Ouvrage('ressource-fer', 15)
    with o.repere((0, 0, 0), 24):
        for i in range(3):
            lingot(o, ((i - 1) * 0.02, 0, (i - 1) * 0.68), 2 * i - 2, 1.5, (0x9AA2B0, 0xC0C8D4, 0x8A92A0)[i])
        for i in range(2):
            lingot(o, (0.02, 0.43, (i - 0.5) * 0.7), 88 + 4 * i if i else 94, 1.45, (0xC8D0DC, 0xA2AAB8)[i])
        lingot(o, (0.0, 0.85, 0), 4, 1.45, 0xDDE4EE)
        for x in (-0.32, 0.32):
            ruban(o, [(x, 0.86, 0.37), (x, 1.29, 0.27), (x, 1.31, 0), (x, 1.29, -0.27), (x, 0.86, -0.37)], 0.14, CUIR, vent=0)
    lingot(o, (1.12, 0, 0.72), -48, 1.15, 0xC0C8D4)
    # un lingot sort de la forge
    o.pave(1.0, 0.29, 0.44, 'uni', 0xFF7420, (-1.02, 0, 0.8), 38, 0.05, 0.8, 0.72)
    for x, z, k in ((0.2, 1.3, 0.24), (-0.15, 1.42, 0.17), (1.35, 0.05, 0.22), (-1.35, 0.05, 0.25), (0.65, 1.3, 0.16)):
        o.roche(k * 1.3, k, k, int(k * 100), 1, 0x7F879A, (x, 0, z))
    petit(o, mousse=0, crasse=0.1)


def ressource_fil_dor():
    o = Ouvrage('ressource-filDor', 16)
    for y in (0.0, 1.62):
        o.tournage([(0, y), (1.0, y), (1.08, y + 0.07), (1.08, y + 0.17), (1.0, y + 0.25), (0.3, y + 0.25), (0.24, y + 0.12), (0, y + 0.12)], 'planche', 0xA8703E, 16, vif=50, repete=3)
    pr, n = [(0.72, 0.25)], 8
    for i in range(n):
        y = 0.27 + 1.33 * i / n
        k = 0.8 + 0.1 * sin(i / (n - 1) * pi)
        pr += [(k - 0.06, y + 0.01), (k + 0.05, y + 0.08), (k - 0.06, y + 0.155)]
    o.tournage(pr + [(0.72, 1.62)], 'or', 0xFFBE3A, 16, vif=75, eclat=0.22)
    # des fils croisés, et le bout qui s'échappe
    for a0, y0, y1 in ((0.2, 0.5, 1.45), (2.6, 1.3, 0.45), (4.4, 0.4, 1.2)):
        o.tube([(sin(a0 + t * 1.9) * 0.96, y0 + (y1 - y0) * t, cos(a0 + t * 1.9) * 0.96) for t in np.linspace(0, 1, 9)], 0.04, 'or', 0xFFD978, 4, eclat=0.3)
    o.tube([(0.5, 0.42, 0.82), (0.95, 0.3, 1.0), (1.3, 0.06, 0.85), (1.6, 0.06, 0.45), (1.45, 0.06, 0.1), (1.2, 0.07, 0.35), (1.42, 0.07, 0.8), (1.75, 0.06, 1.0)], 0.05, 'or', 0xFFCB4C, 5, eclat=0.3)
    petit(o, mousse=0, crasse=0.05)


def ressource_granit():
    o = Ouvrage('ressource-granit', 17)
    g = o.hasard
    for i, (x, y, z, l, h, p, t) in enumerate(((-0.75, 0, -0.35, 0.95, 0.62, 0.8, 14), (0.25, 0, -0.5, 1.0, 0.66, 0.8, -8), (1.05, 0, -0.1, 0.75, 0.55, 0.85, 30), (-0.55, 0, 0.5, 1.0, 0.55, 0.7, -16), (0.45, 0, 0.45, 0.85, 0.6, 0.75, 20), (-0.25, 0.6, -0.15, 1.0, 0.55, 0.8, 30), (0.6, 0.62, -0.1, 0.75, 0.5, 0.7, -14), (0.12, 1.13, -0.12, 0.8, 0.52, 0.66, 8))):
        o.pave(l, h, p, 'roche', hexa(0xD2D4DC) * g.uniform(0.82, 1.2), (x, y, z), (g.uniform(-4, 4), t, g.uniform(-4, 4)), 0.11)
    cailloux(o, 1.25, 1.0, 8, 0.32, 0xC2C5CE, graine=4)
    # la masse et le coin du carrier
    with o.repere((0.95, 0.0, 0.82), (-28, 28, 8)):
        o.cylindre(0.06, 1.25, 'bois', 0xE0A860, n=6)
        o.pave(0.62, 0.3, 0.3, 'fer', 0x5C6474, (0, 1.15, 0), biseau=0.05)
    petit(o, mousse=0.25)


def ressource_sel():
    o = Ouvrage('ressource-sel', 18)
    g = o.hasard
    o.tournage([(0.75, 0), (1.05, 0.12), (1.42, 0.62), (1.5, 0.66), (1.5, 0.78), (1.36, 0.78), (1.24, 0.6), (0, 0.55)], 'planche', 0xD08A4C, 18, vif=50, repete=5)
    o.tournage([(1.25, 0.34), (1.33, 0.36), (1.4, 0.48), (1.34, 0.5)], 'bois_sombre', 0xFFFFFF, 18)
    o.tournage([(1.3, 0.62), (0.85, 0.88), (0.35, 1.1), (0, 1.15)], 'uni', 0xF1E3DC, 14, vif=80, eclat=0.12)
    for i in range(23):
        r = 1.16 * math.sqrt((i + 0.4) / 23)
        a = i * 2.39996
        k = g.uniform(0.32, 0.52) * (1.15 if i < 5 else 0.85)
        o.pave(k, k * 0.9, k, 'uni', (0xFFFFFF, 0xFBE3DA, 0xF3F5FF)[i % 3], (sin(a) * r, 1.1 - 0.36 * r ** 1.6, cos(a) * r), (g.uniform(-35, 35), g.uniform(0, 90), g.uniform(-35, 35)), 0.05, 0.16)
    # la pelle à sel
    with o.repere((0.75, 1.02, 0.55), (0, -35, 28)):
        o.tube([(0, 0, 0), (0.55, 0.05, 0), (1.05, 0.0, 0)], 0.055, 'bois', 0xE8B070, 6)
        o.pave(0.45, 0.07, 0.36, 'bois', 0xE8B070, (-0.2, -0.05, 0), biseau=0.02)
    for x, z in ((1.55, 0.7), (1.3, 1.05), (-1.4, 0.95)):
        o.pave(0.2, 0.18, 0.2, 'uni', 0xFFF4F0, (x, 0, z), 30, 0.03, 0.12)
    petit(o, mousse=0, crasse=0.1)


# ── coffres ──────────────────────────────────────────────────────────────────

def caisson(o, L, h, p, mat, teinte, cercle, tc, ouvert=True):
    """Le corps d'un coffre : quatre parois, ses fers, sa serrure ; ouvert, il montre l'or."""
    e = 0.13
    if ouvert:
        for s in (-1, 1):
            o.pave(L, h, e, mat, teinte, (0, 0, s * (p - e) / 2), biseau=0.02)
            o.pave(e, h, p - 2 * e, mat, teinte, (s * (L - e) / 2, 0, 0), biseau=0.02)
    else:
        o.pave(L, h, p, mat, teinte, biseau=0.03)
    for s in (-1, 1):
        for y, k in ((0.0, 0.17), (h - 0.16, 0.16)):
            o.pave(L + 0.08, k, 0.08, cercle, tc, (0, y, s * p / 2), biseau=0)
            o.pave(0.08, k, p + 0.08, cercle, tc, (s * L / 2, y, 0), biseau=0)
        for x in (-1, 1):
            o.pave(0.2, h, 0.2, cercle, tc, (x * (L / 2 - 0.05), 0, s * (p / 2 - 0.05)), biseau=0.03)
        o.pave(0.16, h, 0.07, cercle, tc, (s * L * 0.24, 0, p / 2), biseau=0)
        # des planches, pas un bloc ; des rivets partout où le fer tient le bois
        if mat == 'planche':
            for y in (0.36, 0.64):
                o.pave(L - 0.2, 0.022, 0.02, 'uni', 0x3A2010, (0, h * y, s * p / 2), biseau=0)
                o.pave(0.02, 0.022, p - 0.2, 'uni', 0x3A2010, (s * L / 2, h * y, 0), biseau=0)
        clou = hexa(tc) * 1.3
        for y in (0.085, h - 0.08):
            for x in (-0.38, -0.12, 0.12, 0.38):
                rivet(o, (L * x, y, s * (p / 2 + 0.035)), (90 * s, 0, 0), 0.042, cercle, clou)
            for z in (-0.25, 0.25):
                rivet(o, (s * (L / 2 + 0.035), y, p * z), (0, 0, -90 * s), 0.042, cercle, clou)
        for y in (0.32, 0.5, 0.68):
            for x in (-1, 1):
                rivet(o, (x * (L / 2 - 0.05), h * y, s * (p / 2 + 0.045)), (90 * s, 0, 0), 0.042, cercle, clou)
            rivet(o, (s * L * 0.24, h * y, p / 2 + 0.03), (90, 0, 0), 0.042, cercle, clou)
        o.tube([(s * (L / 2 + 0.05 + 0.1 * sin(a)), h * 0.64 - h * 0.26 * sin(a), 0.2 * cos(a)) for a in np.linspace(0, pi, 7)], 0.045, cercle, tc, 5)
    return o


def dome(o, L, p, k, mat, teinte, cercle, tc, bandes):
    """Le couvercle bombé, charnière en (y = 0, z = 0), qui s'avance vers +z."""
    R = p / 2
    f = lambda r, l, x=0: lambda u, v: (x + (u - 0.5) * l, r * k * sin(pi * v), R - r * cos(pi * v))
    o.nappe(f(R, L - 0.1), mat, teinte, 2, 7, 0.09, L, p * 1.5)
    for s in (-1, 1):
        o.prisme([(R * 0.97 * cos(a), R * 0.97 * k * sin(a)) for a in np.linspace(0, pi, 9)], 0.1, mat, teinte, (s * (L / 2 - 0.07), 0, R), 90)
    for x in bandes:
        o.nappe(f(R + 0.06, 0.2, x), cercle, tc, 1, 7, 0.07, 0.2, p * 1.5)
        for v in (0.12, 0.27, 0.42, 0.58, 0.73, 0.88):
            a = pi * v
            rivet(o, (x, (R + 0.06) * k * sin(a), R - (R + 0.06) * cos(a)), (math.degrees(math.atan2(-cos(a) * k, sin(a))), 0, 0), 0.045, cercle, hexa(tc) * 1.3)
    if mat == 'planche':
        for v in (0.18, 0.34, 0.5, 0.66, 0.82):
            o.tube([(sx * (L / 2 - 0.1), (R + 0.002) * k * sin(pi * v), R - (R + 0.002) * cos(pi * v)) for sx in (-1, 0, 1)], 0.016, 'uni', 0x3A2010, 4)
    o.pave(L + 0.06, 0.13, 0.09, cercle, tc, (0, 0, p), biseau=0.02)
    for s in (-1, 1):
        o.pave(0.09, 0.13, p, cercle, tc, (s * L / 2, 0, R), biseau=0.02)
    o.pave(0.42, 0.34, 0.12, cercle, tc, (0, -0.2, p + 0.06), biseau=0.03)
    o.pave(0.1, 0.18, 0.04, 'uni', 0x15120F, (0, -0.12, p + 0.13), biseau=0)
    return o


def coffre():
    c = Ouvrage('coffre-couvercle', 20)
    dome(c, 2.5, 1.6, 0.78, 'planche', 0xD88A48, 'fer', 0xA2AAB8, (-1.15, -0.45, 0.45, 1.15))
    feuilles_mortes(c, [(-0.8, 0.68, 0.7, 5, 30), (-0.2, 0.7, 0.9, 12, 80), (-0.95, 0.52, 1.3, 45, 5), (0.7, 0.68, 0.6, -10, 140), (0.1, 0.5, 0.2, -40, 10)], 0.6)
    c.finir(mousse=0, crasse=0, portee=1.0, budget=900)
    o = Ouvrage('coffre', 20)
    caisson(o, 2.5, 1.05, 1.6, 'planche', 0xD88A48, 'fer', 0xA2AAB8)
    o.pave(0.5, 0.42, 0.1, 'fer', 0xA4ACBE, (0, 0.45, 0.83), biseau=0.04)
    for x in (-0.18, 0.18):
        for y in (0.53, 0.79):
            rivet(o, (x, y, 0.88), (90, 0, 0), 0.04, 'or', OR)
    # le cadenas pend, ouvert
    o.tube([(-0.1, 0.42, 0.93), (-0.1, 0.55, 0.94), (0, 0.61, 0.94), (0.1, 0.55, 0.94), (0.1, 0.46, 0.94)], 0.026, 'fer', 0xD0D6E0, 6)
    o.pave(0.3, 0.25, 0.12, 'or', 0xD89A34, (0, 0.2, 0.93), biseau=0.03)
    o.pave(0.05, 0.1, 0.02, 'uni', 0x15120F, (0, 0.26, 0.995), biseau=0)
    # l'or attend dedans
    o.nappe(lambda u, v: ((u - 0.5) * 2.24, 0.74 + 0.2 * sin(pi * u) * sin(pi * v), (v - 0.5) * 1.34), 'or', 0xE09A20, 6, 4, 0, 1, 1, 0.3)
    for i in range(9):
        piece_or(o, (-0.9 + 0.225 * i, 0.93, 0.35 * (i % 3 - 1)), 0.2, (15 * (i % 3), 40 * i, 12), hexa(OR) * 1.15)
    g = o.hasard
    F = []
    for i in range(26):
        a = 2 * pi * i / 26 + g.uniform(-0.1, 0.1)
        k = g.uniform(1.0, 1.22)
        F.append((sin(a) * 1.55 * k, 0.06 + 0.2 * (i % 3 == 0) + g.uniform(0, 0.08), cos(a) * 1.15 * k, g.uniform(-25, 40), math.degrees(a) + g.uniform(-40, 40)))
    feuilles_mortes(o, F, 0.72)
    fougere(o, (1.1, 0, -0.95), 0.95, ROUILLE, 6)
    fougere(o, (-1.35, 0, -0.6), 0.7, 0xA8872E, 6)
    o.mobile('coffre-couvercle', (0, 1.05, -0.8), 'x', 0)
    petit(o, crasse=0.1, decoupe=1.7)


def artefact():
    o = Ouvrage('artefact', 21)
    for i, (l, h, p, x, z, t) in enumerate(((1.9, 0.62, 1.7, -0.45, 0.05, 12), (1.7, 0.6, 1.6, 0.55, 0.0, -20), (1.3, 0.42, 0.9, 0.1, 0.75, 6))):
        o.roche(l, h, p, i + 5, 2 if i < 2 else 1, 0xBDBBB2, (x, 0, z), t, 9)
    with o.repere((0, 0.56, 0), 14):
        caisson(o, 1.7, 0.85, 1.1, 'uni', 0xA81E2A, 'or', 0xE8A935, False)
        with o.repere((0, 0.85, -0.55)):
            dome(o, 1.7, 1.1, 0.85, 'uni', 0xC22430, 'or', 0xF2B43C, (-0.72, 0, 0.72))
        # des rinceaux d'or sur la laque, des cabochons sur les coins
        for sx in (-1, 1):
            v = [(0.42 + 0.17 * (1 - 0.72 * t) * cos(t * 7.5), 0.42 + 0.17 * (1 - 0.72 * t) * sin(t * 7.5), 0.565) for t in np.linspace(0, 1, 12)]
            o.tube([(sx * x, y, z) for x, y, z in [(0.23, 0.2, 0.565), (0.4, 0.17, 0.565)] + v], [0.02] * 2 + [0.024 - 0.012 * t for t in np.linspace(0, 1, 12)], 'or', 0xFFCB58, 5)
            for y, t in ((0.14, 0xF24A5A), (0.72, 0x4FD08A)):
                o.roche(0.13, 0.13, 0.09, 3, 1, t, (sx * 0.8, y - 0.02, 0.64), 0, 30, 'uni', 0, 0.5, eclat=0.45)
        # une pierre bleue veille sur la serrure
        o.roche(0.22, 0.22, 0.14, 2, 1, 0x35C4F0, (0, 0.5, 0.6), 0, 30, 'uni', 0, 0.3, eclat=0.9)
    for x, z, t in ((-1.15, 0.75, MOUSSE), (1.2, 0.65, ROUILLE), (0.95, -0.7, MOUSSE)):
        fougere(o, (x, 0.05, z), 0.55, t, 7)
    petit(o, mousse=0.3, decoupe=1.7)


# ── pierres levées ───────────────────────────────────────────────────────────

def borne():
    o = Ouvrage('borne', 22)
    o.pave(2.5, 0.42, 2.5, 'roche', 0xB4B4B0, (0, 0, 0), 3, 0.08)
    o.pave(1.95, 0.42, 1.95, 'roche', 0xC4C3BC, (0, 0.4, 0), 0, 0.08)
    o.pave(1.5, 2.9, 1.3, 'roche', 0xC9C7BF, (0, 0.8, 0), 0, 0.07, evase=0.62)
    c = len(o.lots) - 1
    o.tournage([(0.68, 0), (0.0, 0.62)], 'roche', 0xC9C7BF, 4, (0, 3.7, 0), 45, vif=5)
    L = [[(x + (0.52 - 0.26 * t) * sin(t * 2 * pi * 1.0 + s * pi), 1.0 + t * 2.3) for t in np.linspace(0, 1, 26)] for s in (0, 1) for x in (0,)]
    graver(o, L, 0.08, 0xDDD2B8, matiere='roche', lot=c)
    o.tournage([(0.0, -0.2), (0.16, -0.12), (0.2, 0), (0.16, 0.12), (0, 0.2)], 'or', OR, 10, (0, 3.3, 0.42), eclat=0.3, vif=80)
    o.tournage([(0.0, -0.12), (0.12, 0), (0, 0.12)], 'or', OR, 8, (0, 1.35, 0.62), eclat=0.3)
    cailloux(o, 1.45, 1.45, 7, 0.4, graine=3)
    fougere(o, (-1.05, 0.05, 1.15), 0.8, ROUILLE)
    fougere(o, (1.2, 0.05, 0.7), 0.7, MOUSSE)
    petit(o, mousse=0.45, portee=1.5)


def obelisque():
    o = Ouvrage('obelisque', 23)
    for i, (l, h, p, x, y, z, t) in enumerate(((2.2, 1.1, 1.8, -0.55, 0, 0, 12), (2.0, 0.9, 1.6, 0.85, 0, 0.15, -18), (1.8, 0.75, 1.5, 0.05, 0.85, -0.1, 8), (1.5, 0.45, 1.3, 0.35, 1.35, -0.1, -20), (1.6, 0.62, 1.2, -0.05, 1.68, -0.1, 6))):
        o.roche(l, h, p, i + 61, 2, hexa(0xB6B4AC) * (0.9 + 0.08 * (i % 3)), (x, y, z), t, 10)
    cailloux(o, 1.75, 1.45, 9, 0.6, graine=6)
    # la stèle gravée, un peu de guingois
    with o.repere((-0.05, 2.12, -0.05), (0, 4, -5)):
        c = [(-0.62, 0), (0.55, 0), (0.86, 0.95), (0.72, 1.9), (0.42, 2.5), (0.12, 2.55), (-0.5, 1.75), (-0.84, 0.85)]
        o.prisme(c, 0.55, 'roche', 0xD2C9B4)
        graver(o, [spirale(-0.12, 1.12, 0.42, 1.9, n=20), spirale(0.28, 1.82, 0.3, 1.6, -1, 16), [(-0.6 + 0.1 * k, 0.32 + 0.1 * sin(k * 1.3)) for k in range(12)], spirale(0.44, 0.75, 0.2, 1.2, n=10)], 0.045, 0xFFD27A, 0.35)
    # les vœux noués
    o.tube([(0.85 * sin(a), 1.72 + 0.05 * sin(a * 3), -0.1 + 0.72 * cos(a)) for a in np.linspace(0, 2 * pi, 13)], 0.06, 'etoffe', 0xD6A24A, 5)
    for x, t, d in ((0.1, 0xC8262C, (0.15, -1, 0.25)), (0.32, 0xF0B53A, (0.3, -1, 0.25)), (-0.15, 0xC8262C, (-0.2, -1, 0.3))):
        flot(o, (x, 1.75, 0.66), 1.35, 0.2, t, d, vent=0.35, phase=x * 9)
    flot(o, (-0.75, 1.78, 0.2), 1.3, 0.2, 0xD8302E, (-1, -0.12, 0.25), (0, 1, 0), 0.8)
    fougere(o, (-1.6, 0, 0.75), 0.9, ROUILLE)
    fougere(o, (1.65, 0, 0.75), 0.85, MOUSSE)
    fougere(o, (1.35, 0, -0.95), 0.9, MOUSSE)
    o.finir(mousse=0.6, budget=5000)


def monolithe():
    o = Ouvrage('monolithe', 24)
    menhir(o, 1.55, 4.9, 1.15, 5, 0xC2BFB6, (-0.55, 0, 0), (0, 10, 2), 3, 10)
    with o.repere((-0.6, 0, 0), 0):
        graver(o, [spirale(0.0, 3.35, 0.4, 2.1), spirale(0.03, 2.4, 0.46, 2.2, -1), spirale(-0.02, 1.45, 0.42, 2.0), onde(-0.1, 3.8, -0.05, 4.4, 0.1, 1, 8)], 0.05, 0x9FE0FF, 0.6)
    menhir(o, 1.15, 3.7, 0.95, 9, 0xB4B2AC, (0.95, 0, 0.1), (0, -14, -4), 2, 10)
    with o.repere((0.98, 0, 0.1)):
        graver(o, [spirale(0.05, 2.45, 0.3, 1.8), spirale(0.0, 1.7, 0.33, 1.9, -1), onde(0.0, 0.7, 0.0, 1.3, 0.14, 1, 8)], 0.045, 0x9FE0FF, 0.6)
    # l'esprit du lieu s'enroule entre les pierres
    for ph, R, y0, y1, r in ((0.4, 1.35, 0.35, 3.3, 0.075), (3.5, 1.5, 0.6, 2.7, 0.06)):
        T = np.linspace(0, 1, 26)
        o.tube([(0.2 + sin(ph + t * 8.2) * R * (1 - 0.25 * t), y0 + (y1 - y0) * t + 0.12 * sin(t * 15), cos(ph + t * 8.2) * R * 0.72) for t in T], [max(0.008, r * sin(pi * t) ** 0.7) for t in T], 'uni', 0x6FC4FF, 5, eclat=1.0)
    cailloux(o, 1.7, 1.25, 9, 0.62, graine=9)
    for x, z, t in ((-1.6, 0.7, ROUILLE), (1.75, 0.6, ROUILLE), (0.3, 1.25, MOUSSE), (-1.3, -0.8, MOUSSE)):
        fougere(o, (x, 0, z), 0.8, t)
    o.finir(mousse=0.5, budget=5000)


def sceau():
    o = Ouvrage('sceau', 25)
    menhir(o, 1.9, 5.0, 1.35, 23, 0xBAB9B4, (0, 0, 0), (0, 8, 1), 3, 9)
    # le parchemin ceint la pierre, le cachet de cire la tient close
    sonde = Rayons(o.lots[-1]['p'], o.lots[-1]['i'])

    def tour_de(y, a):
        d = np.array([sin(a), 0, cos(a)])
        h = sonde.point(np.array([0, y, 0]) + d * 10, -d)
        return (d if h is None else h) + d * 0.05
    for y0, l in ((3.1, 0.3), (2.72, 0.24)):
        o.nappe(lambda u, v: tuple(tour_de(y0 - v * l + 0.12 * sin(u * 2 * pi), u * 2 * pi)), 'uni', PARCHEMIN, 22, 1, 0.04, 6, l)
    z = tour_de(2.85, 0)[2] + 0.1
    for x, L, t in ((-0.32, 1.5, 6), (0.18, 1.85, -5)):
        with o.repere((x, 2.75, z - 0.04), (0, 0, t)):
            o.nappe(lambda u, v: ((u - 0.5) * (0.48 + 0.1 * v), -L * v * (1 - 0.13 * (u > 0.4) * (u < 0.6)), 0.06 + 0.07 * sin(v * 5)), 'uni', PARCHEMIN, 3, 7, 0.02, 0.5, L, souple=lambda u, v: v * 0.3)
    g = np.random.default_rng(2)
    o.tournage([(0.62, 0), (0.6, 0.12), (0.46, 0.2), (0.42, 0.14), (0, 0.14)], 'uni', CIRE, 14, (0, 2.9, z), (90, 0, 0), vif=60, eclat=0.12)
    with o.repere((0, 2.9, z + 0.17)):
        o.tube([(0, -0.26, 0), (0, 0, 0.01), (0, 0.27, 0)], 0.05, 'uni', 0xF05A4C, 5)
        o.tube([(-0.2, 0.08, 0), (0, 0.08, 0.01), (0.2, 0.08, 0)], 0.05, 'uni', 0xF05A4C, 5)
    cailloux(o, 1.35, 1.1, 11, 0.62, graine=int(g.integers(9)))
    for x, zz, t in ((-1.4, 0.6, ROUILLE), (1.4, 0.5, MOUSSE), (-0.9, -0.9, MOUSSE)):
        fougere(o, (x, 0.05, zz), 0.8, t)
    o.finir(mousse=0.45, budget=4000)


# ── oratoires et eaux ────────────────────────────────────────────────────────

def croix_pierre(o, h, at, tour=0, e=0.16, teinte=0xCFCABB, matiere='roche'):
    """Une croix aux bouts tréflés."""
    with o.repere(at, tour):
        o.pave(e, h, e, matiere, teinte, biseau=0.03)
        o.pave(h * 0.68, e, e * 0.96, matiere, teinte, (0, h * 0.6, 0), biseau=0.03)
        for x, y in ((0, h), (-h * 0.34, h * 0.6 + e / 2), (h * 0.34, h * 0.6 + e / 2)):
            o.roche(e * 1.7, e * 1.7, e * 1.2, 3, 1, teinte, (x, y - e * 0.85, 0), 0, 30, matiere, 0, 0.7)
    return o


def sanctuaire():
    o = Ouvrage('sanctuaire', 26)
    o.dalles(1.9, 2.3, (0, 0, 0.4), nombre=16)
    o.pave(2.6, 2.3, 3.2, 'moellon', 0xEADFCB, (0, 0, -0.3), biseau=0.05)
    for x in (-1.3, 1.3):
        for z in (-1.75, 1.2):
            o.pave(0.42, 2.35, 0.42, 'taille', 0xD8D2C2, (x, 0, z), biseau=0.06, evase=0.85)
    for z, s in ((1.18, 1), (-1.78, -1)):
        o.pignon(2.6, 1.35, (0, 2.3, z), 0, 'moellon', 0xEADFCB)
    with o.repere((0, 2.3, -0.3), 90):
        o.toit(3.2, 2.6, 1.35, (0, 0, 0), matiere='bardeau', teinte=0x6FC0AE, debord=0.32, rive=0.28, nu=6, nv=4, teinte_faitage=0x86B8A8)
    # le portail ouvert sur les cierges
    with o.repere((0, 0.35, 1.33)):
        c = [(-0.52, 0), (0.52, 0), (0.52, 1.1), (0.3, 1.55), (0, 1.82), (-0.3, 1.55), (-0.52, 1.1)]
        o.prisme(c, 0.04, 'uni', 0xE8801E, (0, 0, 0.02), eclat=0.75)
        o.prisme([(x * 0.62, y * 0.62) for x, y in c], 0.05, 'uni', 0xFFC860, (0, 0.05, 0.04), eclat=1.0)
        for s in (-1, 1):
            o.pave(0.2, 1.15, 0.36, 'taille', 0xD8D2C2, (s * 0.62, 0, 0.1), biseau=0.04)
            o.pave(0.2, 0.98, 0.34, 'taille', 0xD8D2C2, (s * 0.64, 1.1, 0.1), (0, 0, s * 38), biseau=0.04)
        bougie(o, (-0.24, 0, 0.12), 0.35)
        bougie(o, (0.22, 0, 0.12), 0.5)
        foyer(o, (0, 0.8, 0.4))
        o.portes.append([*(o.pile[-1] @ [0, 0, 0.14, 1])[:3], 1.04, 1.8, 0.0])
    for i in range(3):
        o.pave(1.5 + 0.22 * i, 0.16, 0.42, 'taille', 0xC4BDAE, (0, 0.24 - 0.12 * i, 1.6 + 0.36 * i), biseau=0.04)
    for s in (-1, 1):
        o.fenetre(0.4, 0.8, (s * 1.31, 0.95, -0.4), 90 * s)
    # le clocheton
    with o.repere((0, 3.55, 0.6)):
        for x in (-1, 1):
            o.pave(0.2, 0.85, 0.6, 'taille', 0xD8D2C2, (x * 0.3, 0, 0), biseau=0.04)
        o.pave(0.86, 0.18, 0.72, 'taille', 0xD8D2C2, (0, 0.82, 0), biseau=0.04)
        o.tournage([(0.24, 0.14), (0.2, 0.22), (0.12, 0.52), (0, 0.58)], 'or', 0xE0A030, 9)
        o.poivriere(0.62, 0.62, (0, 1.0, 0), 'bardeau', 0x6FC0AE, epi=False, cotes=4)
        croix_pierre(o, 0.75, (0, 1.55, 0), 0, 0.12, 0xE8C060, 'or')
    cailloux(o, 1.85, 2.2, 9, 0.5, graine=12, a0=40, a1=320)
    o.feuillage(0.4, 1.0, 0.7, 26, 0.5, 0x5F8A36, 0, (-1.42, 1.2, -0.9))
    for x, z, r in ((-1.7, 1.0, 0.45), (1.75, 0.9, 0.4), (1.7, -1.6, 0.5)):
        o.buisson((x, 0, z), r)
    o.finir(budget=7000)


def fontaine():
    o = Ouvrage('fontaine', 27)
    # la vasque taillée dans un bloc
    o.tournage([(1.15, 0), (1.35, 0.35), (1.55, 0.95), (1.5, 1.12), (1.22, 1.14), (1.12, 0.9), (0, 0.85)], 'roche', 0xC2C0B8, 18, vif=45, repete=4)
    for i in range(12):
        a = rad(30 * i + 7)
        o.roche(0.72, 0.42, 0.5, i + 3, 1, hexa(0xC4C1B6) * (0.86 + 0.1 * (i % 4)), (sin(a) * 1.42, 0.86, cos(a) * 1.42), math.degrees(a), 9)
    o.bassin(1.25, (0, 1.06, 0), 0x2BA6B4)
    # le rocher d'où elle sort
    for i, (l, h, p, x, y, z) in enumerate(((1.9, 1.7, 1.2, -0.3, 0, -1.55), (1.5, 1.4, 1.1, 1.05, 0, -1.3), (1.4, 0.85, 1.0, -0.05, 1.5, -1.35), (1.2, 1.1, 1.0, -1.4, 0, -0.95))):
        o.roche(l, h, p, i + 40, 2, 0xB4B2A8, (x, y, z), 15 * i, 11)
    o.nappe(lambda u, v: ((u - 0.5) * (0.36 + 0.25 * v) - 0.05, 2.15 - 1.08 * v ** 1.7, -0.82 + 0.5 * v ** 0.6), 'eau', 0x9FE6F2, 3, 7, 0, 0.6, 1.4, eclat=0.35)
    o.nappe(lambda u, v: ((u - 0.5) * (0.34 + 0.2 * v) + 0.1, 1.12 - 1.05 * v ** 1.4, 1.5 + 0.42 * v ** 0.6), 'eau', 0x9FE6F2, 3, 7, 0, 0.6, 1.4, eclat=0.35)
    o.bassin(0.62, (0.1, 0.09, 2.0), 0x2BA6B4, 0.4, 12)
    cailloux(o, 1.95, 1.95, 13, 0.62, graine=15)
    # la branche penchée et ses rubans
    torsade(o, [(1.35, 0.1, -1.15), (1.5, 1.2, -1.05), (1.35, 2.3, -0.9), (0.95, 3.1, -0.7), (0.3, 3.55, -0.45), (-0.45, 3.72, -0.2), (-1.15, 3.6, 0.0)], [0.36, 0.28, 0.25, 0.21, 0.17, 0.12, 0.05], teinte=0xC8A684, n=9, tours=1.2)
    o.tube([(1.4, 2.1, -0.95), (1.85, 2.65, -0.8), (2.1, 2.9, -0.6)], [0.13, 0.09, 0.03], 'ecorce', 0xC8A684, 6)
    for x, y, z, n in ((-1.15, 3.62, 0.0, 16), (-0.4, 3.85, -0.2, 12), (2.05, 2.95, -0.6, 14), (0.6, 3.6, -0.6, 10)):
        o.feuillage(0.5, 0.32, 0.45, n, 0.62, 0xC7A02E if x < 0 else 0x86A336, 2, (x, y, z))
    for x, y, z, t, L in ((-0.75, 3.6, -0.1, 0xD02A2E, 1.5), (-0.55, 3.6, -0.12, 0xF4B63C, 1.15), (-0.95, 3.55, -0.05, 0xF4EBD8, 1.3), (1.95, 2.75, -0.65, 0xD02A2E, 1.35), (2.05, 2.8, -0.55, 0xF4EBD8, 1.0), (0.25, 3.45, -0.42, 0xD02A2E, 0.95)):
        flot(o, (x, y, z), L, 0.17, t, (0.35, -1, 0.15), vent=0.8, phase=x * 5)
    for x, z, t in ((-1.75, 1.0, ROUILLE), (1.75, 1.0, ROUILLE), (-2.0, -0.2, MOUSSE), (1.9, 0.1, MOUSSE)):
        fougere(o, (x, 0, z), 0.8, t)
    o.finir(mousse=0.55, budget=7000)


def temple():
    o = Ouvrage('temple', 28)
    cailloux(o, 1.55, 1.25, 15, 0.7, graine=21)
    o.pave(2.9, 0.75, 2.3, 'moellon', 0xD8D0C0, biseau=0.08, evase=0.95)
    o.pave(2.3, 0.3, 0.6, 'taille', 0xD0CABC, (0, 0.72, 0.85), biseau=0.05)
    with o.repere((0, 0.75, 0)):
        o.pave(2.6, 2.6, 0.5, 'moellon', 0xD8D0C0, (0, 0, -0.75), biseau=0.04)
        for s in (-1, 1):
            o.pave(0.5, 2.0, 1.5, 'moellon', 0xD8D0C0, (s * 1.05, 0, -0.2), biseau=0.05)
            o.tournage([(0.3, 0), (0.3, 0.14), (0.2, 0.24), (0.18, 1.45), (0.24, 1.5), (0.32, 1.8), (0.32, 1.95), (0, 1.95)], 'taille', 0xE0DACB, 10, (s * 1.0, 0, 0.72))
        # le fond bleu nuit de la niche
        o.prisme([(-0.8, 0), (0.8, 0)] + [(0.8 * cos(a), 1.95 + 0.8 * sin(a)) for a in np.linspace(0, pi, 9)], 0.06, 'uni', 0xB86A2C, (0, 0, -0.46), eclat=0.4)
        arc = [(1.32 * cos(a), 1.95 + 1.02 * sin(a)) for a in np.linspace(0, pi, 11)] + [(0.8 * cos(a), 1.95 + 0.8 * sin(a)) for a in np.linspace(pi, 0, 11)]
        o.prisme(arc, 1.5, 'taille', 0xE0DACB, (0, 0, 0.15))
        o.pignon(3.0, 1.45, (0, 2.5, -0.05), 0, 'moellon', 0xD8D0C0, 1.75)
        with o.repere((0, 2.5, 0.05), 90):
            lauzes(o, 1.9, 2.9, 1.5, (0, 0, 0), teinte=0xA2A5AA, debord=0.35, rive=0.12)
        # la dame voilée
        o.tournage([(0.42, 0), (0.36, 0.12), (0.28, 0.6), (0.3, 1.0), (0.22, 1.28), (0.2, 1.5), (0.1, 1.72), (0, 1.76)], 'uni', 0xF2E8D2, 12, (0, 0.28, 0.1), vif=70, eclat=0.3)
        o.pave(0.95, 0.28, 0.8, 'taille', 0xD0CABC, (0, 0, 0.05), biseau=0.05)
        for x, h in ((-0.62, 0.45), (-0.45, 0.28), (0.6, 0.34)):
            bougie(o, (x, 0.02, 0.55), h, 0.075)
        foyer(o, (0, 0.8, 0.7))
        o.pave(0.42, 0.1, 0.06, 'or', OR, (0, 2.25, 0.93), biseau=0)
        # un bouquet
        o.tournage([(0.1, 0), (0.15, 0.2), (0.11, 0.26)], 'uni', 0xC87038, 7, (0.38, 0.0, 0.72))
        o.feuillage(0.2, 0.2, 0.2, 7, 0.32, 0xE84C5C, 1, (0.38, 0.42, 0.72))
    croix_pierre(o, 1.0, (0, 4.72, 0.35), 0, 0.2)
    o.feuillage(0.3, 1.2, 0.6, 26, 0.5, 0x5B8A34, 0, (-1.4, 1.9, 0.1))
    for x, z, t in ((1.65, 0.9, ROUILLE), (-1.6, 1.1, MOUSSE), (1.5, -0.7, MOUSSE)):
        fougere(o, (x, 0, z), 0.8, t)
    o.finir(mousse=0.45, budget=7000)


# ── poteau, tour de guet, étals ──────────────────────────────────────────────

def quete():
    o = Ouvrage('quete', 29)
    cailloux(o, 0.95, 0.9, 9, 0.62, graine=30, at=(-0.5, 0, 0))
    o.pave(1.15, 0.9, 1.05, 'roche', 0xBDBBB2, (-0.5, 0, 0), 8, 0.12, evase=0.82)
    o.pave(0.62, 4.6, 0.62, 'bois', 0xC99A5E, (-0.5, 0.6, 0), (0, 4, 1.5), 0.07, evase=0.9)
    o.tournage([(0.52, 0), (0.05, 0.5)], 'bardeau', 0x9A9CA0, 4, (-0.62, 5.15, 0), 49, vif=5)
    for y in (0.95, 4.35):
        o.pave(0.78, 0.18, 0.78, 'fer', 0x5C6474, (-0.52 - (y > 2) * 0.07, y, 0), (0, 4, 1.5), 0.04)
    o.pave(2.6, 0.4, 0.42, 'bois', 0xC99A5E, (0.75, 4.32, 0), (0, 0, -2), 0.06)
    o.pave(1.25, 0.24, 0.26, 'bois_sombre', 0xFFFFFF, (0.25, 3.78, 0), (0, 0, 45), 0.04)
    # l'avis de quête, roulé, qui balance
    for s in (-1, 1):
        o.tube([(1.45, 4.3, 0), (1.45 + s * 0.35, 3.85, 0.02), (1.45 + s * 0.68, 3.35, 0.05)], 0.05, 'etoffe', 0xD8B070, 5)
    parchemin(o, 1.45, 0.34, (1.45, 3.05, 0.05), (0, 0, -4), False)
    o.nappe(lambda u, v: (1.45 + (u - 0.5) * 1.15, 2.95 - v * 1.35 - 0.12 * sin(u * pi) * (v > 0.9), 0.38 + 0.1 * sin(v * 4)), 'uni', PARCHEMIN, 4, 6, 0.03, 1, 1, souple=lambda u, v: v * 0.35)
    for y in (2.55, 2.3):
        o.pave(0.75, 0.07, 0.03, 'uni', 0x7A5A3A, (1.45, y, 0.5), biseau=0)
    o.tournage([(0.3, 0), (0.28, 0.1), (0.2, 0.13), (0, 0.1)], 'uni', CIRE, 10, (1.45, 1.92, 0.42), (90, 0, 0), eclat=0.15)
    o.lanterne((-0.5, 3.6, 0.55), 1.7)
    o.pave(0.1, 0.1, 0.5, 'fer', FER, (-0.5, 3.6, 0.4), biseau=0)
    fougere(o, (-1.3, 0, 0.6), 0.75, ROUILLE)
    fougere(o, (0.35, 0, 0.7), 0.7, MOUSSE)
    o.finir(mousse=0.4, budget=3500)


def belvedere():
    o = Ouvrage('belvedere', 30)
    H, c = 3.1, 1.25
    for x in (-1, 1):
        for z in (-1, 1):
            o.roche(0.95, 0.6, 0.9, 5 + x + 2 * z, 1, PIERRE, (x * 1.35, 0, z * 1.35), 30 * x, 10)
            o.pave(0.34, H, 0.34, 'bois', 0xC99A5E, (x * 1.35, 0.1, z * 1.35), (z * -2, 0, x * 2), 0.05)
    for t in range(4):
        with o.repere((0, 0, 0), 90 * t):
            for s in (-1, 1) if t else ():
                o.pave(3.2, 0.17, 0.1, 'bois_sombre', 0xFFFFFF, (0, 1.45, 1.36 + 0.06 * s), (0, 0, s * 39), 0)
            o.pave(3.1, 0.26, 0.24, 'bois', 0xB98850, (0, H - 0.3, 1.35), biseau=0.04)
    for i in range(6):
        o.pave(3.4, 0.14, 0.54, 'planche', (0xD8A468, 0xC8925A, 0xE0B074)[i % 3], (0.04 * (i % 2), H, -1.4 + 0.56 * i), biseau=0.03)
    # le garde-corps, ouvert devant à gauche pour l'échelle
    for t, l, x0 in ((0, 1.9, 0.68), (90, 3.3, 0), (180, 3.3, 0), (270, 3.3, 0)):
        with o.repere((0, H + 0.1, 0), t):
            o.pave(l, 0.18, 0.2, 'bois', 0xD0A064, (x0, 0.85, 1.6), biseau=0.04)
            o.pave(l, 0.11, 0.1, 'bois_sombre', 0xFFFFFF, (x0, 0.42, 1.6), biseau=0)
            for k in range(4 if l > 2 else 3):
                o.pave(0.2, 0.98, 0.2, 'bois', 0xC08A4C, (x0 - l / 2 + 0.1 + (l - 0.2) * k / (3 if l > 2 else 2), 0, 1.6), biseau=0.03)
    # l'échelle
    with o.repere((-0.85, 0, 2.75), (-19, 0, 0)):
        for s in (-1, 1):
            o.pave(0.17, 3.75, 0.17, 'bois', 0xD8A864, (s * 0.42, 0, 0), biseau=0.03)
        for k in range(8):
            o.pave(0.8, 0.12, 0.2, 'planche', 0xE0B074, (0, 0.3 + 0.44 * k, 0), biseau=0)
    # la longue-vue de laiton pointée sur l'horizon
    with o.repere((0.65, H + 0.14, 0.65)):
        for a in (0, 120, 240):
            o.pave(0.1, 1.4, 0.1, 'bois_sombre', 0xFFFFFF, (sin(rad(a)) * 0.38, 0, cos(rad(a)) * 0.38), (-15, a, 0), 0.02)
        with o.repere((0, 1.42, 0), (0, -28, 14)):
            o.tube([(-0.85, 0, 0), (-0.1, 0, 0), (-0.09, 0, 0), (0.6, 0, 0), (0.61, 0, 0), (1.15, 0, 0)], [0.11, 0.13, 0.17, 0.19, 0.23, 0.26], 'or', 0xBE8430, 9)
    # la toile et le fanion
    o.pave(0.22, 4.0, 0.22, 'bois', 0xC99A5E, (-1.45, H, -1.45), biseau=0.04)
    for x, z in ((0.6, -1.45), (-1.45, -0.15)):
        o.pave(0.13, 2.0, 0.13, 'bois', 0xC99A5E, (x, H, z), biseau=0)
    o.nappe(lambda u, v: (-1.6 + 2.3 * u, H + 2.1 + 0.42 * (1 - u) * (1 - v) - 0.24 * sin(pi * u) * sin(pi * v) - 0.18 * (v > 0.9) * (round(u * 8) % 2), -1.6 + 1.55 * v), 'etoffe', 0xE8CF98, 8, 5, 0.03, 2.3, 2, souple=lambda u, v: 0.2 * sin(pi * u))
    o.nappe(lambda u, v: (-1.4 + 1.75 * u, H + 3.9 - 0.85 * v * (1 - 0.35 * u) - 0.16 * u, -1.45 + 0.13 * sin(u * 6)), 'etoffe', 0xC8242E, 8, 3, 0, 1.7, 0.8, souple=lambda u, v: u * 0.9)
    o.tournage([(0, 0), (0.13, 0.12), (0, 0.32)], 'or', OR, 7, (-1.45, H + 4.0, -1.45))
    o.lanterne((1.75, H - 0.1, 1.6), 1.5)
    o.caisse((0.1, 0, -0.2), 0.8, 20)
    for x, z in ((1.7, 0.9), (-1.7, -1.0)):
        fougere(o, (x, 0, z), 0.8, MOUSSE)
    o.finir(mousse=0.3, budget=7000)


def cartographe():
    o = Ouvrage('cartographe', 31)
    with o.repere((0, 0, -0.35), 24):
        # la caisse, sa bâche cerclée, ses roues
        o.pave(2.3, 0.22, 3.0, 'planche', 0xB07A48, (0, 0.95, -0.5), biseau=0.04)
        for s in (-1, 1):
            o.pave(0.14, 0.8, 3.0, 'planche', 0x3F7A74, (s * 1.12, 1.1, -0.5), biseau=0.03)
            o.pave(0.2, 0.14, 3.15, 'bois', 0xD8A864, (s * 1.14, 1.88, -0.5), biseau=0.03)
        o.prisme([(-1.1, 0), (1.1, 0)] + [(1.1 * cos(a), 0.85 + 1.08 * sin(a)) for a in np.linspace(0, pi, 9)], 0.1, 'planche', 0x8A5A36, (0, 1.1, -1.95))
        R = 1.22
        bache = lambda r, z0, z1, a0=0.0, a1=1.0: lambda u, v: (-r * cos(pi * (a0 + (a1 - a0) * v)), 1.95 + r * 0.98 * sin(pi * (a0 + (a1 - a0) * v)), z0 + (z1 - z0) * u)
        fr = lambda u, v: (lambda p: (p[0] * (1 - 0.05 * sin(u * pi * 3) ** 2), p[1] - 0.06 * sin(u * pi * 3) ** 2, p[2]))(bache(R, 1.25, -2.15)(u, v))
        o.nappe(fr, 'etoffe', 0xE4D0A4, 9, 9, 0.05, 3.4, 3.8)
        o.nappe(bache(R + 0.06, 0.15, -0.85, 0.12, 0.95), 'etoffe', 0xB8242E, 2, 8, 0.03, 1, 3)
        for z in (1.2, -2.1):
            o.tube([(R * 1.03 * cos(a), 1.95 + R * 1.02 * sin(a), z) for a in np.linspace(0, pi, 9)], 0.08, 'bois', 0xC99A5E, 5)
        roue(o, 1.0, (1.42, 1.0, -0.9), 90)
        roue(o, 1.0, (-1.42, 1.0, -0.9), 90)
        for s in (-1, 1):
            o.pave(0.15, 0.95, 0.15, 'bois_sombre', 0xFFFFFF, (s * 0.95, 0, 0.7), biseau=0)
        # le fond de la boutique : rouleaux, carte au mur, lampe
        for i in range(9):
            o.tube([(-0.7 + 0.3 * (i % 5) + 0.12 * (i > 4), 1.35 + 0.26 * (i > 4), 0.55), (-0.7 + 0.3 * (i % 5) + 0.12 * (i > 4), 1.35 + 0.26 * (i > 4), -0.6)], 0.14, 'uni', (PARCHEMIN, 0xE0C690)[i % 2], 7)
        o.pave(1.3, 0.95, 0.05, 'uni', PARCHEMIN, (0.1, 1.85, -0.35), (-6, 0, 0), 0)
        with o.repere((0.1, 2.32, -0.3), (-6, 0, 0)):
            o.tube([(-0.5, -0.25, 0.06), (-0.2, 0.05, 0.06), (0.15, -0.1, 0.06), (0.5, 0.25, 0.06)], 0.03, 'uni', 0x2F8FB0, 4)
            o.roche(0.16, 0.16, 0.06, 1, 1, CIRE, (0.2, 0.05, 0.05), 0, 30, 'uni', 0, 1)
        o.lanterne((-0.85, 2.75, 1.25), 1.5)
    # la grande table et sa carte
    with o.repere((0.35, 0, 1.7), 10):
        o.pave(2.7, 0.12, 1.35, 'planche', 0xC8925A, (0, 1.05, 0), biseau=0.03)
        for x in (-1.15, 1.15):
            for z in (-0.5, 0.5):
                o.pave(0.15, 1.08, 0.15, 'bois_sombre', 0xFFFFFF, (x, 0, z), (0, 0, -x * 6), 0)
        carte = lambda u, v: ((u - 0.5) * 2.0 - 0.1, 1.2 + 0.05 * (2 * u - 1) ** 4 - (0.42 * (v - 0.86) / 0.14 if v > 0.86 else 0), (v - 0.5) * 1.3 + 0.08)
        o.nappe(carte, 'uni', 0xF6E6BC, 6, 7, 0.02, 1, 1)
        # le pays : un lac, une rivière, des monts, une croix rouge
        o.roche(0.42, 0.04, 0.28, 2, 1, 0x35A0C0, (-0.45, 1.215, 0.2), 0, 30, 'uni', 0, 1)
        o.tube([(-0.35, 1.225, 0.1), (-0.05, 1.225, -0.12), (0.25, 1.225, -0.05), (0.65, 1.225, -0.35)], 0.028, 'uni', 0x35A0C0, 4)
        for x, z in ((0.3, 0.2), (0.5, 0.12), (0.42, 0.34)):
            o.tournage([(0.1, 0), (0, 0.13)], 'uni', 0x8A9A52, 4, (x, 1.21, z))
        for a in (45, -45):
            o.pave(0.3, 0.03, 0.07, 'uni', CIRE, (-0.6, 1.22, -0.25), a, 0)
        # compas de laiton, encrier et plume, rouleaux
        for a in (16, -16):
            o.pave(0.05, 0.62, 0.05, 'or', OR, (0.86, 1.18, 0.12), (0, 30, a), 0)
        o.tournage([(0.14, 0), (0.16, 0.14), (0.07, 0.2), (0.07, 0.26)], 'uni', 0x24556A, 8, (1.15, 1.17, -0.4))
        o.nappe(lambda u, v: (1.42 - 0.3 * v + (u - 0.5) * 0.24 * (0.12 + sin(pi * v)), 2.05 - 0.72 * v, -0.45), 'uni', 0xF4F0E4, 2, 5, 0, 1, 1, souple=lambda u, v: 0.2 * (1 - v))
        parchemin(o, 0.8, 0.12, (-1.1, 1.3, -0.4), 60)
        o.nappe(lambda u, v: (1.2 + (u - 0.5) * 0.7, 1.19 - 0.65 * v * (1 - 0.3 * abs(2 * u - 1)), 0.7), 'etoffe', 0x35507E, 4, 3, 0, 1, 1)
    o.tonneau((-1.35, 0, 1.75), 0.85)
    for k, (x, z) in enumerate(((-1.45, 1.7), (-1.25, 1.85), (-1.32, 1.6))):
        o.tube([(x, 0.7, z), (x + 0.05 * k, 1.35, z + 0.04)], 0.09, 'uni', (PARCHEMIN, 0xE0C690, 0xF4E8CC)[k], 7)
    o.caisse((1.75, 0, 0.55), 0.75, 30)
    o.finir(mousse=0.1, crasse=0.25, budget=7000)


def ecole():
    o = Ouvrage('ecole', 32)
    # la dalle du maître d'armes, gravée d'or
    with o.repere((0.1, 0.0, -0.05), (7, 0, 0)):
        c = [(-1.95, 0.7), (-1.6, -0.85), (-0.6, -1.3), (0.9, -1.25), (1.9, -0.55), (1.8, 0.65), (0.9, 1.25), (-0.9, 1.2)]
        with o.repere((0, 0.42, 0), (-90, 0, 0)):
            o.prisme([(x, -z) for x, z in c], 0.75, 'roche', 0xCFCFCC)
        G = [[(cos(a) * r, sin(a) * r * 0.86) for a in np.linspace(0, 2 * pi, 29)] for r in (1.0, 0.68)]
        # un escrimeur en garde
        G += [[(-0.05, -0.32), (0.0, -0.05), (0.02, 0.18)], [(0.02, 0.16), (-0.22, 0.4), (-0.38, 0.68)], [(0.02, 0.16), (0.3, 0.36), (0.42, 0.7)], [(-0.05, -0.22), (0.3, -0.3), (0.62, -0.42), (1.05, -0.6)], [(-0.05, -0.22), (-0.32, -0.1), (-0.5, -0.32)]]
        graver(o, G, 0.045, 0xFFC95A, 0.3, axe=(0, 1, 0))
        o.tournage([(0, 0), (0.15, 0.0), (0.12, 0.05), (0, 0.06)], 'uni', 0xFFC95A, 9, (-0.08, 0.8, -0.5), eclat=0.3)
        cailloux(o, 2.0, 1.4, 14, 0.62, graine=41, at=(0, -0.05, 0))
    # le poteau d'entraînement
    with o.repere((-1.55, 0, -1.55), (0, 20, 2)):
        o.cylindre(0.36, 3.1, 'bois', 0xD0A068, 0.3, 10)
        o.tournage([(0.32, 0), (0.22, 0.16), (0, 0.2)], 'bois', 0xF0CC90, 10, (0, 3.1, 0))
        for y in (1.75, 1.88, 2.55, 2.68, 1.1):
            o.tournage([(0.32, 0), (0.41, 0.03), (0.41, 0.1), (0.32, 0.13)], 'etoffe', 0xE8D2A0, 10, (0, y, 0))
        for y, a in ((1.45, 20), (2.2, -65), (2.2, 115)):
            o.pave(0.17, 0.17, 1.05, 'bois', 0xE0B074, (sin(rad(a)) * 0.7, y, cos(rad(a)) * 0.7), a, 0.04)
        flot(o, (0.3, 2.7, 0.15), 1.4, 0.24, 0xC8242E, (1, -0.45, 0.2), (0, 1, 0), 0.9)
        flot(o, (0.3, 2.6, 0.2), 1.1, 0.2, 0xC8242E, (0.8, -0.8, 0.3), (0, 1, 0), 0.9, phase=2)
        cailloux(o, 0.5, 0.5, 6, 0.5, graine=44)
    # la bannière à l'éclair
    with o.repere((1.65, 0, -1.45), -8):
        o.pave(0.16, 3.4, 0.16, 'bois', 0xC99A5E, biseau=0.03)
        o.tournage([(0.0, 0), (0.12, 0.08), (0, 0.42)], 'or', OR, 6, (0, 3.4, 0))
        o.banniere(1.15, 1.9, (0, 3.1, 0.1), galon=0xC8242E)
        o.lots[-14:] = [x for x in o.lots[-14:]]
        o.prisme([(0.12, 0.45), (-0.24, -0.06), (-0.02, -0.04), (-0.14, -0.48), (0.24, 0.1), (0.03, 0.08)], 0.05, 'or', OR, (0, 2.2, 0.27))
        cailloux(o, 0.35, 0.35, 5, 0.45, graine=47)
    # le banc et le parchemin de leçon
    with o.repere((-1.0, 0, 1.6), 12):
        o.pave(1.9, 0.15, 0.55, 'planche', 0xD8A468, (0, 0.56, 0), biseau=0.03)
        for x in (-0.7, 0.7):
            o.cylindre(0.14, 0.58, 'bois_sombre', 0xFFFFFF, n=7, at=(x, 0, 0))
        o.nappe(lambda u, v: ((u - 0.5) * 0.7 + 0.1, 0.74 - (0.5 * (v - 0.5) * 2 * (1 - 0.3 * abs(2 * u - 1)) if v > 0.5 else 0), -0.25 + 0.55 * min(v * 2, 1) + 0.02), 'etoffe', 0xC8242E, 4, 8, 0, 1, 1)
        parchemin(o, 0.85, 0.13, (0.1, 0.88, 0), 8)
    for x, z, t in ((1.9, 1.2, ROUILLE), (-2.2, 0.3, MOUSSE), (0.6, 1.55, MOUSSE), (2.15, -0.4, MOUSSE)):
        fougere(o, (x, 0, z), 0.75, t)
    o.finir(mousse=0.25, budget=7000)


def marche_noir():
    o = Ouvrage('marche-noir', 33)
    o.dalles(2.0, 1.7, (0, 0, 0.2), 0x9A958C, 14)
    for x, z, h in ((-1.75, -1.2, 3.7), (1.75, -1.2, 3.2), (-1.75, 0.75, 3.0), (1.65, 0.75, 2.6)):
        o.pave(0.18, h, 0.18, 'bois', 0xA87A4C, (x, 0, z), (0, 0, 2 if x < 0 else -2), 0.04)
    # la toile sombre, rapiécée, au bord déchiqueté
    def toile(u, v):
        x = -1.95 + 3.9 * u
        y = (3.55 - 0.5 * u) - 0.75 * v - 0.32 * sin(pi * u) * (0.4 + 0.6 * v) - 0.12 * sin(pi * v)
        if v > 0.99:
            y -= 0.22 + 0.2 * (round(u * 12) % 2)
        return (x, y, -1.35 + 2.4 * min(v, 0.86) / 0.86 + (0.06 if v > 0.99 else 0))
    o.nappe(toile, 'etoffe', 0x36404F, 12, 7, 0.04, 3.9, 2.9, souple=lambda u, v: 0.35 * v * v)
    for a, b, k, m, t in ((0.28, 0.34, 0.15, 0.2, 0x8A3A44), (0.62, 0.55, 0.12, 0.17, 0x6A6248), (0.8, 0.14, 0.11, 0.15, 0x52607A)):
        o.nappe(lambda u, v: tuple(np.array(toile(a + (u - 0.5) * k + 0.02 * (v - 0.5), b + (v - 0.5) * m)) + [0, 0.035, 0.015]), 'etoffe', t, 2, 2, 0, 0.5, 0.5)
    o.nappe(lambda u, v: (-1.7 + 3.4 * u, 3.1 - 0.5 * u - 2.1 * v, -1.2 + 0.1 * sin(u * 19)), 'etoffe', 0x7E2030, 14, 3, 0, 3.4, 2, souple=lambda u, v: v * 0.25)
    # l'étal, sa nappe à pointes, ses marchandises louches
    with o.repere((-0.15, 0, 0.75)):
        o.pave(2.9, 0.13, 1.05, 'planche', 0xB07A48, (0, 1.05, 0), biseau=0.03)
        for x in (-1.25, 1.25):
            o.pave(0.18, 1.06, 0.8, 'bois_sombre', 0xFFFFFF, (x, 0, 0), biseau=0.03)
        for x, l, t, L in ((-0.75, 1.15, 0x2F6A5C, 0.75), (0.55, 1.15, 0x2F6A5C, 0.75), (-0.1, 0.8, 0xB3262E, 0.6)):
            o.nappe(lambda u, v: (x + (u - 0.5) * l, 1.2 - max(0, v - 0.35) / 0.65 * L * (1 - 0.65 * abs(2 * u - 1)), -0.15 + 0.7 * min(v / 0.35, 1) + 0.02 * (l < 1)), 'etoffe', t, 6, 6, 0, l, 1.4, souple=lambda u, v: max(0, v - 0.5) * 0.3)
        # la balance de laiton
        with o.repere((0.55, 1.2, 0.05)):
            o.tournage([(0.24, 0), (0.2, 0.08), (0.05, 0.12), (0.045, 0.85), (0.1, 0.92), (0, 1.02)], 'or', OR, 8)
            o.tube([(-0.55, 0.72, 0), (0, 0.86, 0), (0.55, 0.9, 0)], 0.04, 'or', OR, 5)
            for x, y in ((-0.55, 0.72), (0.55, 0.9)):
                for s in (-1, 1):
                    o.tube([(x, y, 0), (x + s * 0.19, y - 0.45, 0)], 0.016, 'or', OR, 3)
                o.tournage([(0, 0), (0.17, 0.03), (0.24, 0.12)], 'or', OR, 9, (x, y - 0.56, 0))
        for x, z, c in ((-0.55, 0.2, 0x8A4AC0), (-0.32, 0.05, 0x3FB060), (-0.1, 0.22, 0xD04A30)):
            o.tournage([(0.1, 0), (0.13, 0.2), (0.05, 0.3), (0.05, 0.42), (0, 0.42)], 'uni', c, 8, (x, 1.21, z), eclat=0.55)
        with o.repere((-1.05, 1.2, 0.05), 20):
            caisson(o, 0.62, 0.3, 0.45, 'planche', 0xB07A48, 'or', OR, False)
            o.pave(0.62, 0.45, 0.07, 'planche', 0xB07A48, (0, 0.28, -0.24), (-22, 0, 0), 0.02)
            for k in range(4):
                piece_or(o, (-0.18 + 0.12 * k, 0.33, 0.04 * (k % 2)), 0.11, (20 * (k % 2), 0, 10))
        o.sac((1.15, 1.18, -0.1), 0.45, 0xC9B07A)
    # le marchand sans visage
    with o.repere((1.55, 0, 1.2), -28):
        o.tournage([(0.62, 0), (0.56, 0.12), (0.42, 0.95), (0.44, 1.45), (0.3, 1.78), (0.16, 1.88)], 'etoffe', 0x2B3040, 11, vif=70)
        o.nappe(lambda u, v: (0.34 * sin((u - 0.5) * 4.6) * (1 - 0.55 * v ** 3), 1.72 + 0.72 * v + 0.0, 0.06 + 0.32 * cos((u - 0.5) * 4.6) * (-1) + 0.26 * v), 'etoffe', 0x343B50, 8, 5, 0.04, 1, 1)
        o.roche(0.4, 0.5, 0.36, 3, 1, 0x0C0D14, (0, 1.78, 0.02), 0, 30, 'uni', 0, 1)
        for s in (-1, 1):
            o.roche(0.07, 0.07, 0.05, 1, 1, 0xFFB648, (s * 0.08, 2.02, 0.2), 0, 30, 'uni', 0, 1, eclat=1.0)
        o.tournage([(0, 0), (0.1, 0.02), (0, 0.05)], 'or', OR, 8, (0, 1.6, 0.42), (90, 0, 0))
        for s in (-1, 1):
            o.tube([(s * 0.4, 1.45, 0.05), (s * 0.5, 1.12, 0.32), (s * 0.16, 1.05, 0.55)], [0.14, 0.15, 0.17], 'etoffe', 0x343B50, 7)
    o.tonneau((-1.9, 0, 0.95), 1.05)
    o.pave(0.55, 0.4, 0.5, 'planche', 0xC08A4C, (-1.9, 1.05, 0.95), 15, 0.03)
    o.caisse((0.95, 0, 1.75), 0.7, 14)
    o.sac((2.0, 0, 0.4), 0.85, 0x9A8462)
    # la lanterne à sa potence
    o.pave(0.75, 0.11, 0.11, 'bois', 0xA87A4C, (-2.0, 2.9, 0.8), (0, 0, 0), 0.02)
    o.lanterne((-2.25, 2.9, 0.8), 1.8)
    o.finir(mousse=0.1, budget=7500)


def maison_tresor():
    o = Ouvrage('maison-tresor', 34)
    # le tertre
    o.roche(5.4, 4.3, 3.6, 71, 3, 0xAEB0A8, (0.1, 0, -1.3), 5, 14)
    for i, (l, h, p, x, z) in enumerate(((2.6, 2.6, 2.4, -2.2, -0.7), (2.8, 2.9, 2.5, 2.25, -0.8), (2.0, 1.4, 1.6, -2.6, 0.6), (2.0, 1.5, 1.6, 2.7, 0.5), (1.6, 1.0, 1.3, -1.9, 1.6), (1.5, 0.9, 1.2, 2.0, 1.6), (2.2, 1.5, 1.6, 0.2, -2.6))):
        o.roche(l, h, p, i + 80, 2 if i < 4 else 1, hexa(0xB2B2AA) * (0.88 + 0.07 * (i % 4)), (x, 0, z), 40 * i, 11)
    with o.repere((0, 0, 0.75)):
        # la porte : une voûte, de l'or derrière la grille
        r, y1 = 0.98, 1.35
        voute = lambda k, d=0.0: [(-r * k, d), (r * k, d)] + [(r * k * cos(a), y1 + r * k * sin(a)) for a in np.linspace(0, pi, 9)]
        o.pave(3.1, 2.75, 1.4, 'moellon', 0xD8D2C2, (0, 0, -0.62), biseau=0.06)
        o.prisme(voute(1.0), 0.05, 'uni', 0x4A2408, (0, 0, 0.1))
        o.prisme([(x * 0.92, y * 0.8) for x, y in voute(0.9)], 0.03, 'uni', 0xE87A18, (0, 0.02, 0.14), eclat=0.8)
        o.tournage([(0.85, 0), (0.6, 0.35), (0.2, 0.62), (0, 0.66)], 'or', 0xFFC040, 10, (0, 0.02, 0.2), eclat=0.7, vif=80)
        for a in np.arange(9) * 22.5:
            c, s = cos(rad(a)), sin(rad(a))
            o.pave(0.4, 0.42, 0.6, 'taille', 0xDDD7C8 if int(a / 22.5) % 2 else 0xC8C2B4, (1.2 * c, y1 + 1.2 * s - 0.21, 0.2), (0, 0, 0), 0.06) if a in (0, 180) else o.pave(0.44, 0.42, 0.6, 'taille', 0xDDD7C8 if int(a / 22.5) % 2 else 0xC8C2B4, (1.0 * c, y1 + 1.0 * s, 0.2), (0, 0, a - 90), 0.06)
        for s in (-1, 1):
            o.pave(0.42, 1.2, 0.62, 'taille', 0xD8D2C4, (s * 1.2, 0, 0.2), biseau=0.06)
        for k in range(5):
            x = (k - 2) * 0.4
            o.pave(0.09, y1 + math.sqrt(max(0, 1 - (x / r) ** 2)) * r, 0.1, 'fer', 0x565E70, (x, 0, 0.42), biseau=0.02)
        for y in (0.5, 1.15, 1.75):
            o.pave(r * (1.9 if y < 1.4 else 1.65), 0.11, 0.12, 'fer', 0x565E70, (0, y, 0.44), biseau=0.02)
        o.tournage([(0.34, 0), (0.34, 0.1), (0.2, 0.14), (0, 0.14)], 'or', OR, 12, (0, 1.2, 0.48), (90, 0, 0), eclat=0.35)
        o.pave(0.09, 0.2, 0.05, 'uni', 0x201408, (0, 1.1, 0.62), biseau=0)
        o.portes.append([*(o.pile[-1] @ [0, 0, 0.52, 1])[:3], 1.9, 2.3, 0.0])
        # les deux piliers, leurs bannières et leurs lanternes
        for s in (-1, 1):
            o.pave(0.66, 2.55, 0.72, 'taille', 0xD0CABC, (s * 1.85, 0, 0.15), biseau=0.07, evase=0.92)
            o.pave(0.86, 0.24, 0.92, 'taille', 0xDDD7C8, (s * 1.8, 2.5, 0.15), biseau=0.05)
            o.roche(0.55, 0.5, 0.55, 4, 1, 0xDDD7C8, (s * 1.8, 2.72, 0.15), 0, 30, 'roche', 0, 1)
            o.banniere(0.62, 1.55, (s * 1.85, 2.35, 0.5), vent=0.35)
            o.lanterne((s * 1.32, 2.0, 0.62), 1.45)
        for i in range(3):
            o.pave(2.4 + 0.35 * i, 0.16, 0.55, 'taille', 0xC4BDAE, (0, 0.06 - 0.06 * i, 0.75 + 0.42 * i), 2 * i - 2, 0.05)
        for i, (x, z) in enumerate(((-0.5, 0.75), (0.35, 0.85), (0.6, 1.2), (-0.2, 1.3), (-0.7, 1.55))):
            piece_or(o, (x, 0.19 - 0.05 * (i > 1), z), 0.15)
    sapin(o, (-1.9, 1.7, -1.3), 2.0)
    sapin(o, (1.5, 2.6, -2.1), 1.6)
    for x, y, z, k in ((-0.7, 3.6, -0.3, 0.55), (0.9, 3.45, -0.35, 0.5), (2.4, 2.1, 0.2, 0.5), (-2.5, 1.9, 0.0, 0.45)):
        o.buisson((x, y, z), k, 0x6E8F34)
    for x, z, t in ((-3.0, 1.35, ROUILLE), (3.0, 1.3, MOUSSE), (-1.4, 2.35, MOUSSE), (1.55, 2.35, ROUILLE)):
        fougere(o, (x, 0, z), 0.8, t)
    o.finir(mousse=0.55, budget=8000)


def demeure():
    o = Ouvrage('demeure', 35)
    o.dalles(2.4, 2.1, (0, 0, 0.6), nombre=18)
    with o.repere((0.15, 0, -0.35)):
        o.pave(3.5, 1.95, 3.2, 'moellon', 0xE4DCCB, biseau=0.09)
        for z in (1.45, -1.45):
            o.pignon(3.5, 1.45, (0, 1.95, z), 0, 'moellon', 0xE4DCCB)
        with o.repere((0, 1.92, 0.1), 90):
            lauzes(o, 3.3, 3.5, 1.5, (0, 0, 0), teinte=0x868B94, debord=0.45, rive=0.36)
        # la charpente en rondins au-dessus du seuil
        for s in (-1, 1):
            o.tube([(s * 2.0, 1.55, 1.95), (s * 1.0, 2.45, 1.95), (0, 3.32, 1.95)], 0.13, 'ecorce', 0xD8B088, 6)
            o.pave(0.24, 2.15, 0.24, 'bois', 0xC99A5E, (s * 0.92, 0, 1.92), (0, 0, s * -2), 0.05)
        o.grume(2.6, 0.17, (0, 2.22, 1.95), (0, 0, 2), 0xD8B088, 8)
        # la porte grande ouverte sur l'âtre
        with o.repere((-0.1, 0, 1.6)):
            o.pave(1.5, 1.9, 0.06, 'uni', 0x5A2A0C, (0, 0, 0.0), biseau=0)
            o.pave(1.1, 1.0, 0.05, 'uni', 0xC0601C, (0, 0.05, 0.03), biseau=0, eclat=0.6)
            for x, z, k, t in ((-0.22, 0.1, 0.62, 0xFF7A1E), (0.3, 0.1, 0.7, 0xFF7A1E), (0.04, 0.16, 0.9, 0xFFA428), (-0.06, 0.24, 0.5, 0xFFE070), (0.17, 0.24, 0.4, 0xFFE070)):
                o.tournage([(0.1, 0), (0.17, 0.16), (0.1, 0.55), (0.0, 1.0)], 'uni', t, 6, (x, 0.14, z), (0, 0, 9 * (0.05 - x) / 0.3), vif=80, ech=(k, k, k * 0.6), eclat=1.0)
            o.tournage([(0, 0), (0.2, 0.03), (0.24, 0.2), (0.2, 0.26)], 'fer', 0x2A2C32, 8, (0.05, 0.95, 0.2))
            for x, a in ((0.25, 14), (-0.12, -14)):
                o.tube([(x - 0.3, 0.1, 0.25), (x + 0.3, 0.16, 0.25)], 0.08, 'ecorce', 0xFFFFFF, 6)
            o.pave(0.1, 1.8, 0.95, 'planche', 0xB07A48, (-0.8, 0, 0.5), -18, 0.02)
            for y in (0.35, 1.35):
                o.pave(0.13, 0.12, 0.85, 'fer', 0x565E70, (-0.8, y, 0.5), -18, 0)
            foyer(o, (0, 0.8, 0.5))
            o.portes.append([*(o.pile[-1] @ [0, 0, 0.1, 1])[:3], 1.4, 1.85, 0.0])
        o.lanterne((0.55, 2.1, 2.05), 1.3)
        o.fenetre(0.6, 0.65, (1.76, 0.85, 0.3), 90, False, 'bois_sombre', volets=0x8A5A36)
        o.fenetre(0.6, 0.65, (-1.76, 0.85, -0.5), -90, False, 'bois_sombre', volets=0x8A5A36)
        o.cheminee(1.9, (1.0, 2.3, -0.9), 0.7)
    # le tas de bois et son billot, la hache plantée
    for n, y in ((4, 0.2), (3, 0.55), (2, 0.9), (1, 1.22)):
        for i in range(n):
            buche(o, 0.95, 0.2, (-2.05 - 0.04 * n + (i - (n - 1) / 2) * 0.42, y, 1.15 + 0.03 * i), 90, 0xD8B088)
    o.cylindre(0.36, 0.5, 'ecorce', 0xD8B088, 0.33, 9, (-1.25, 0, 2.25))
    o.tournage([(0.33, 0), (0, 0.02)], 'bois', 0xF6DDB0, 9, (-1.25, 0.5, 2.25), repete=1)
    with o.repere((-1.2, 0.5, 2.25), (0, 30, -32)):
        o.pave(0.08, 0.95, 0.08, 'bois', 0xE0B074, biseau=0)
        o.pave(0.4, 0.26, 0.08, 'fer', 0xA4ACBE, (0.1, 0.0, 0), biseau=0.02)
    cailloux(o, 2.2, 2.2, 7, 0.6, graine=52, a0=25, a1=200)
    sapin(o, (2.25, 0, 0.95), 1.5)
    fougere(o, (1.75, 0, 1.85), 0.75, MOUSSE)
    fougere(o, (2.3, 0, 0.2), 0.7, ROUILLE)
    o.buisson((-1.9, 0, -1.6), 0.5)
    o.finir(mousse=0.45, budget=7500)


# ── rochers ──────────────────────────────────────────────────────────────────

def herbes(o, liste):
    for i, (x, z, r) in enumerate(liste):
        fougere(o, (x, 0, z), r, (MOUSSE, ROUILLE, 0x6F9A38)[i % 3], 8)


def rocher_0():
    o = Ouvrage('rocher-0', 40)
    o.roche(4.7, 1.75, 2.9, 12, 3, 0xBAB9B2, (0.15, 0, 0), 8, 18, doux=0.4)
    o.roche(3.4, 2.05, 2.5, 21, 2, 0xC0BEB5, (-0.6, 0, -0.1), 8, 20, doux=0.45)
    o.roche(1.5, 1.2, 1.1, 7, 1, 0xC6C4BA, (-0.75, 0, 1.15), 20, 10)
    cailloux(o, 2.3, 1.5, 2, 0.45, graine=61, a0=30, a1=250)
    herbes(o, ((-2.1, 0.9, 0.75), (2.2, 0.8, 0.65), (0.5, 1.6, 0.6)))
    petit(o, mousse=0.7, crasse=0.35, portee=2, decoupe=1.5)


def rocher_1():
    o = Ouvrage('rocher-1', 41)
    o.roche(2.0, 1.9, 1.9, 21, 2, 0xB2AFA8, (-0.75, 0, 0.1), 0, 15, doux=0.45)
    o.roche(1.5, 1.35, 1.4, 22, 2, 0xBCB8AE, (0.95, 0, 0.25), 30, 15, doux=0.45)
    o.roche(1.7, 1.6, 1.3, 25, 2, 0xAAA8A2, (0.35, 0, -0.75), 60, 15, doux=0.45)
    o.roche(2.7, 1.75, 2.1, 27, 2, 0xC6C2B8, (0.1, 1.15, -0.1), (0, 15, -12), 18, enfonce=0, doux=0.45)
    cailloux(o, 1.75, 1.3, 5, 0.42, graine=62, a0=-60, a1=80)
    herbes(o, ((-1.6, 0.9, 0.7), (1.7, 0.6, 0.65), (0.2, 1.25, 0.55)))
    petit(o, mousse=0.7, crasse=0.35, portee=2, decoupe=1.5)


def rocher_2():
    o = Ouvrage('rocher-2', 42)
    # la grande dalle qui pointe vers le ciel
    with o.repere((-1.45, -0.55, -0.1), (0, 0, 32)):
        o.roche(4.7, 1.75, 1.9, 34, 3, 0xBEBCB4, (1.95, 0, 0), 0, 13, enfonce=0, doux=0.25)
    for i, (l, h, p, x, z) in enumerate(((1.4, 0.85, 1.2, -1.5, 0.75), (1.6, 1.5, 1.4, 0.95, -0.05), (1.2, 0.75, 1.0, -0.2, 0.95))):
        o.roche(l, h, p, i + 90, 1, hexa(0xB4B2AA) * (0.92 + 0.08 * i), (x, 0, z), 50 * i, 10)
    cailloux(o, 1.9, 1.1, 4, 0.42, graine=63, a0=-80, a1=100)
    herbes(o, ((-1.95, 0.75, 0.7), (0.4, 1.15, 0.6), (1.6, 0.5, 0.55)))
    petit(o, mousse=0.65, crasse=0.35, portee=2, decoupe=1.5)


def rocher_3():
    o = Ouvrage('rocher-3', 43)
    # la pierre dressée, fendue d'une veine de quartz qui luit
    o.roche(2.7, 3.7, 1.7, 46, 3, 0xC4C0B4, (0, 0, 0), (0, 4, 1), 14, enfonce=0.35, doux=0.35)
    effiler(o, 0.3)
    v = [(0.3 + 0.13 * sin(k * 0.55) + 0.012 * k, 3.5 - 0.2 * k) for k in range(18)]
    for k, q in enumerate(projeter(o, [v])[0]):
        o.roche(0.2 + 0.09 * (k * 5 % 3), 0.24 + 0.06 * (k % 2), 0.22, k + 5, 0, (0xF2E4C0, 0xDCD0AC, 0xFFF4D8)[k % 3], q + [0.07 * (k % 3 - 1), -0.13, -0.05], 40 * k, 30, 'uni', 0, 0.15, eclat=0.28)
    cailloux(o, 1.45, 1.05, 3, 0.6, graine=64, a0=-100, a1=140)
    herbes(o, ((-1.35, 0.75, 0.75), (1.4, 0.65, 0.75), (0.2, 1.2, 0.5)))
    petit(o, mousse=0.6, crasse=0.35, portee=2, decoupe=1.5, budget=2300)


def rocher_4():
    o = Ouvrage('rocher-4', 44)
    # l'œuf en équilibre
    o.roche(1.9, 1.45, 1.6, 51, 2, 0xB0AEA8, (-0.85, 0, 0.1), 0, 26, doux=0.75)
    o.roche(1.7, 2.1, 1.5, 52, 2, 0xB8B4AA, (0.75, 0, -0.1), (0, 20, 5), 24, doux=0.7)
    o.roche(0.95, 0.85, 0.9, 53, 1, 0xC4C0B6, (-0.1, 0, 0.95), 0, 30, doux=0.8)
    o.roche(1.05, 0.65, 0.8, 54, 1, 0xBAB6AC, (1.05, 0, 0.85), 0, 26, doux=0.8)
    o.roche(2.2, 1.45, 1.4, 55, 2, 0xCAC6BC, (-0.25, 1.45, 0.0), (0, 10, 36), 28, enfonce=0, doux=0.75)
    cailloux(o, 1.65, 1.3, 5, 0.32, graine=65, a0=-80, a1=90)
    herbes(o, ((-1.6, 0.7, 0.7), (1.65, 0.35, 0.7), (0.55, 1.3, 0.5)))
    petit(o, mousse=0.65, crasse=0.35, portee=2, decoupe=1.5)


# ── croix ────────────────────────────────────────────────────────────────────

def croix_0():
    o = Ouvrage('croix-0', 45)
    o.pave(1.15, 0.95, 1.05, 'roche', 0xC0BEB6, (0, 0, 0), 6, 0.14, evase=0.76)
    o.pave(0.36, 4.1, 0.34, 'bois', 0xC08A54, (0, 0.6, 0), (0, 0, 1.5), 0.05)
    o.pave(2.0, 0.34, 0.32, 'bois', 0xC08A54, (-0.07, 2.95, 0.02), (0, 0, -2), 0.05)
    for s in (-1, 1):
        for x, y in ((0.1, 0.14), (0.1, -0.14), (0.24, 0)):
            o.roche(0.32, 0.32, 0.32, 1, 1, 0xC08A54, (-0.07 + s * (0.92 + x), 2.96 + y - s * 0.03, 0.02), 0, 30, 'uni', 0, 1) if x > 0.2 else None
        o.pave(0.7, 0.14, 0.16, 'bois_sombre', 0xFFFFFF, (s * 0.35 - 0.05, 2.62, 0), (0, 0, s * 45), 0.03)
        # l'auvent à deux planches
        o.pave(1.75, 0.13, 0.75, 'bardeau', 0xB8A48C, (s * 0.72 - 0.08, 4.02, 0), (0, 0, -s * 41), 0.03)
        o.pave(1.6, 0.13, 0.13, 'bois_sombre', 0xFFFFFF, (s * 0.7 - 0.08, 3.86, 0.3), (0, 0, -s * 41), 0)
    o.tournage([(0, 0), (0.13, 0.03), (0, 0.1)], 'fer', 0x565E70, 7, (-0.06, 3.12, 0.18), (90, 0, 0))
    o.feuillage(0.3, 1.1, 0.3, 20, 0.42, 0x5B8A34, 0, (-0.08, 1.75, 0.05))
    cailloux(o, 0.75, 0.7, 6, 0.36, graine=66)
    herbes(o, ((-0.75, 0.55, 0.6), (0.8, 0.45, 0.6)))
    petit(o, mousse=0.4, portee=1.6)


def croix_1():
    o = Ouvrage('croix-1', 46)
    o.pave(1.5, 0.4, 1.35, 'roche', 0xB4B2AC, (0, 0, 0), 2, 0.07)
    o.pave(1.15, 0.95, 1.0, 'appareil', 0xD8D4C8, (0, 0.38, 0), 0, 0.07, evase=0.86)
    o.pave(1.2, 0.16, 1.05, 'taille', 0xCFCABD, (0, 1.3, 0), 0, 0.05)
    o.pave(0.6, 0.3, 0.55, 'taille', 0xCFCABD, (0, 1.44, 0), 0, 0.06, evase=0.75)
    f = 0xB8A690
    with o.repere((0, 1.7, 0)):
        o.tube([(0, 0, 0), (0, 1.5, 0), (0, 3.1, 0)], [0.11, 0.095, 0.08], 'fer', f, 6)
        o.tube([(-1.0, 2.05, 0), (0, 2.05, 0), (1.0, 2.05, 0)], 0.085, 'fer', f, 6)
        # les fleurs de lys
        for x, y, a in ((0, 3.05, 0), (-0.95, 2.05, 90), (0.95, 2.05, -90)):
            with o.repere((x, y, 0), (0, 0, a)):
                o.prisme([(-0.07, 0), (0.07, 0), (0.16, 0.22), (0, 0.55), (-0.16, 0.22)], 0.1, 'fer', f)
                for s in (-1, 1):
                    o.tube([(0, 0.0, 0), (s * 0.18, 0.1, 0), (s * 0.27, 0.26, 0), (s * 0.34, 0.14, 0)], [0.06, 0.06, 0.05, 0.02], 'fer', f, 5)
        for a in (45, 135, 225, 315):
            with o.repere((0, 2.05, 0), (0, 0, a)):
                o.tube([(0.08, 0.02, 0), (0.42, 0.14, 0), (0.6, -0.02, 0), (0.48, -0.16, 0), (0.36, -0.06, 0)], [0.05, 0.05, 0.045, 0.04, 0.02], 'fer', f, 5)
        o.tournage([(0.2, 0), (0.17, 0.08), (0, 0.13)], 'or', 0xD09A40, 9, (0, 2.05, 0.06), (90, 0, 0))
    cailloux(o, 0.85, 0.8, 6, 0.34, graine=67)
    herbes(o, ((-0.85, 0.6, 0.6), (0.9, 0.5, 0.55)))
    petit(o, mousse=0.45, portee=1.6)


def croix_2():
    o = Ouvrage('croix-2', 47)
    for i, (l, h, y) in enumerate(((2.5, 0.42, 0), (1.95, 0.4, 0.4), (1.45, 0.4, 0.78))):
        o.pave(l, h, l * 0.86, 'roche', hexa(0xBDBBB2) * (0.92 + 0.06 * i), (0, y, 0), 3 * i - 3, 0.09)
    with o.repere((0, 1.15, 0), (0, 0, -2)):
        c = [(-0.42, 0), (0.42, 0), (0.24, 1.55), (0.9, 1.5), (0.9, 2.02), (0.24, 1.98), (0.27, 2.75), (-0.27, 2.75), (-0.24, 1.98), (-0.9, 2.02), (-0.9, 1.5), (-0.24, 1.55)]
        o.prisme(c, 0.42, 'roche', 0xCBC8BE)
        for x, y in ((0, 2.78), (-0.95, 1.76), (0.95, 1.76)):
            o.roche(0.62, 0.62, 0.44, 5, 1, 0xCBC8BE, (x, y - 0.31, 0), 0, 24, 'roche', 0, 0.5)
        a = np.linspace(0, 2 * pi, 21)
        o.tube([(0.68 * cos(t), 1.76 + 0.68 * sin(t), 0) for t in a], 0.12, 'roche', 0xBDBAB0, 6)
        o.tournage([(0.2, 0), (0.15, 0.1), (0, 0.13)], 'roche', 0xDAD6CA, 9, (0, 1.76, 0.2), (90, 0, 0))
        o.pave(1.0, 0.16, 0.62, 'roche', 0xBDBAB0, (0, 0.05, 0), biseau=0.04)
    cailloux(o, 1.4, 1.25, 9, 0.42, graine=68)
    herbes(o, ((-1.35, 0.8, 0.7), (1.35, 0.7, 0.65), (0.9, -0.9, 0.6)))
    petit(o, mousse=0.6, portee=1.6)


def croix_3():
    o = Ouvrage('croix-3', 48)
    o.pave(2.0, 0.4, 1.8, 'roche', 0xB4B2AC, (0, 0, 0), 3, 0.09)
    o.pave(1.5, 0.36, 1.35, 'roche', 0xBEBCB4, (0, 0.38, 0), -2, 0.08)
    o.pave(1.05, 0.7, 0.9, 'taille', 0xC9C4B6, (0, 0.72, 0), 0, 0.06)
    o.pave(1.25, 0.16, 1.1, 'taille', 0xCFCABD, (0, 1.4, 0), 0, 0.05)
    with o.repere((0, 1.55, 0)):
        o.pave(0.95, 1.35, 0.28, 'taille', 0xC9C4B6, (0, 0, -0.28), biseau=0.03)
        for s in (-1, 1):
            o.pave(0.22, 1.35, 0.8, 'taille', 0xD6D1C2, (s * 0.39, 0, 0), biseau=0.04)
        o.pave(0.58, 1.3, 0.04, 'uni', 0x2A3348, (0, 0, -0.12), biseau=0)
        o.prisme([(-0.5, 1.3), (-0.29, 1.3), (-0.29, 0.95), (-0.2, 1.15), (0, 1.3), (0.2, 1.15), (0.29, 0.95), (0.29, 1.3), (0.5, 1.3), (0, 1.9)], 0.78, 'taille', 0xD6D1C2)
        for s in (-1, 1):
            o.pave(0.92, 0.16, 1.05, 'taille', 0xC4BFB2, (s * 0.36, 1.52, 0), (0, 0, -s * 40), 0.04)
        # une veilleuse et une petite sainte
        o.tournage([(0.16, 0), (0.12, 0.35), (0.13, 0.5), (0.07, 0.68), (0, 0.72)], 'uni', 0xF0E6D0, 8, (0.06, 0, 0.05), vif=70)
        bougie(o, (-0.17, 0, 0.2), 0.16, 0.05)
        foyer(o, (0, 0.4, 0.4))
        o.pave(0.3, 0.32, 0.3, 'roche', 0xC4C1B8, (0, 1.72, 0), biseau=0.04)
        croix_pierre(o, 0.95, (0, 1.98, 0), 0, 0.2)
    cailloux(o, 1.1, 1.0, 7, 0.4, graine=69)
    herbes(o, ((-1.05, 0.7, 0.65), (1.1, 0.6, 0.65)))
    petit(o, mousse=0.55, portee=1.6)


# ── souches, aiguilles, vieux hêtre ──────────────────────────────────────────

def souche(nom, graine, r, h, racines, longueur, rac, dents, creux, mousse=0.8):
    """Un fût creux déchiqueté, cramponné par ses racines."""
    o = Ouvrage(nom, graine)
    g = np.random.default_rng(graine)
    n = 16
    haut = [h * (0.5 + 0.35 * abs(sin(j * dents + graine)) ** 1.3 + 0.55 * max(0, cos(2 * pi * j / n - 2.6)) ** 1.8) * (1.0 if j % 2 else 0.78) for j in range(n)]
    haut.append(haut[0])
    bosse = g.uniform(-0.08, 0.08, n)
    def f(u, v):
        j = round(u * n)
        a = 2 * pi * u
        k = r * (0.82 + 0.75 * v ** 3) * (1 + 0.13 * cos(racines * a) * (0.4 + v) + bosse[j % n])
        return (sin(a) * k + 0.12 * h * (1 - v), haut[j] * (1 - v), cos(a) * k)
    o.nappe(f, 'ecorce', 0xD2C6B4, n, 5, r * 0.2, 2 * pi * r, h, tour=0)
    o.tournage([(r * 0.8, 0), (0, 0.02)], 'uni', creux, 10, (0.05, h * 0.3, 0))
    for k in range(racines):
        a = 2 * pi * k / racines + g.uniform(-0.12, 0.12)
        L = longueur * g.uniform(0.8, 1.15)
        d, s = np.array([sin(a), 0, cos(a)]), np.array([cos(a), 0, -sin(a)])
        w = 0.16 * (1 if k % 2 else -1)
        pts = [d * (r * 0.58 + L * t) + [0, rac * (0.75 * (1 - t) + 0.35 * sin(t * 9 + k)) + h * 0.24 * max(0, 1 - t * 3.0) ** 1.3, 0] + s * w * L * sin(t * 6.5 + k * 0.7) for t in (0, 0.14, 0.32, 0.52, 0.72, 0.88, 1.05)]
        o.tube(pts, [rac * 1.35, rac * 1.1, rac * 0.88, rac * 0.7, rac * 0.5, rac * 0.32, 0.02], 'ecorce', hexa(0xCEC2B0) * g.uniform(0.88, 1.15), 6)
        if k % 2 == 0:
            q = np.array(pts[3])
            o.tube([q, q + d * L * 0.3 + s * L * 0.28 * (1 if k % 4 else -1) - [0, rac * 0.35, 0], q + d * L * 0.45 + s * L * 0.42 * (1 if k % 4 else -1) - [0, rac * 0.6, 0]], [rac * 0.6, rac * 0.35, 0.02], 'ecorce', 0xC8BCA8, 5)
    moussir(o, mousse)
    return o


def champignons(o, liste, teinte=0xE07A34):
    for x, y, z, k in liste:
        o.cylindre(k * 0.3, k * 0.75, 'uni', 0xF2E4C8, k * 0.22, 6, (x, y, z))
        o.tournage([(k * 0.7, 0), (k * 0.55, k * 0.35), (0, k * 0.55)], 'uni', teinte, 9, (x, y + k * 0.65, z), vif=80)


def souche_0():
    o = souche('souche-0', 7, 0.72, 2.0, 8, 1.35, 0.2, 1.7, 0x6A2E16, 0.6)
    champignons(o, ((0.55, 0.75, 0.72, 0.16), (0.75, 0.6, 0.62, 0.12)))
    herbes(o, ((-0.95, 0.85, 0.5), (0.95, 0.75, 0.5)))
    petit(o, mousse=0, crasse=0.25, portee=1.6)


def souche_1():
    o = souche('souche-1', 11, 0.85, 2.5, 5, 1.35, 0.36, 1.15, 0x8A4420, 1.0)
    champignons(o, ((-0.2, 1.1, 0.98, 0.18), (0.12, 0.95, 1.05, 0.14), (0.0, 1.3, 0.92, 0.12)), 0xF0C070)
    herbes(o, ((-1.2, -0.2, 0.6), (1.3, 0.1, 0.5)))
    petit(o, mousse=0, crasse=0.25, portee=1.6)


def souche_3():
    o = souche('souche-3', 5, 0.8, 2.2, 7, 1.35, 0.25, 2.2, 0x232638, 0.8)
    # des yeux dans le noir
    for s in (-1, 1):
        o.roche(0.15, 0.17, 0.1, 2, 1, 0xFFC23A, (0.12 + s * 0.17, 0.78, 0.35), 0, 30, 'uni', 0, 1, eclat=1.0)
    champignons(o, ((-0.55, 0.85, 0.78, 0.17), (-0.75, 0.6, 0.72, 0.14)))
    herbes(o, ((-1.05, 0.9, 0.6), (1.15, 0.7, 0.6), (0.2, 1.4, 0.45)))
    petit(o, mousse=0, crasse=0.25, portee=1.6)


def aiguille_2():
    o = Ouvrage('aiguille-2', 50)
    # la lame de granit qui penche, et ses sœurs couchées contre elle
    for i, (l, h, p, x, z, t, y, e) in enumerate(((2.3, 6.9, 1.8, 0.1, -0.2, -17, 24, 0.5), (1.9, 5.5, 1.6, 1.15, -0.7, -12, 40, 0.5), (1.9, 5.0, 1.5, -0.95, 0.15, -19, 30, 0.42), (1.7, 3.5, 1.5, -1.75, 0.3, -22, 14, 0.4), (1.5, 2.3, 1.3, 1.85, -0.1, -8, 48, 0.5), (1.4, 2.3, 1.2, 0.35, 0.95, -20, 38, 0.45), (1.5, 1.9, 1.3, -2.5, 0.25, -26, 34, 0.45))):
        # des lames franches, tranchées net, dont deux faces prennent la lumière
        with o.repere((x, -0.25, z), (0, 0, t)):
            o.pave(l, h, p, 'roche', hexa((0xCFCDC4, 0xA9AEBA, 0xC2C0B8, 0xB4B6B8)[i % 4]), (0, 0, 0), y, 0.16, evase=e)
            q = o.lots[-1]['p']
            # arêtes un peu déjetées, sommet en biais
            q += 0.07 * np.column_stack([np.sin(q[:, 1] * 2.3 + i), 0 * q[:, 0], np.sin(q[:, 1] * 1.9 + 2 * i)])
            q[:, 1] += np.where(q[:, 1] > q[:, 1].max() - 1.0, 0.3 * (q[:, 0] - q[:, 0].mean()), 0)
            if i == 0:
                graver(o, [spirale(0.0, 4.3, 0.42, 2.0, n=22), spirale(0.0, 3.2, 0.3, 1.7, -1, 16), spirale(0.02, 5.3, 0.25, 1.5, -1, 14)], 0.055, 0xFFD27A, 0.7)
    o.roche(1.7, 1.2, 1.4, 133, 2, 0xBAB8B0, (-1.3, 0, 1.0), 30, 10)
    o.roche(1.5, 1.1, 1.3, 134, 2, 0xB0B0AE, (1.5, 0, 0.85), 60, 10)
    cailloux(o, 2.35, 1.5, 12, 0.85, graine=70, detail=1)
    sapin(o, (-2.35, 0.3, 0.6), 1.7)
    sapin(o, (-1.75, 2.0, 0.55), 1.0)
    sapin(o, (2.4, 0.5, 0.3), 1.4)
    o.buisson((0.45, 4.6, 0.25), 0.4, 0x7E9A34)
    herbes(o, ((-1.2, 1.7, 0.8), (0.6, 1.8, 0.8), (1.9, 1.4, 0.7)))
    o.finir(mousse=0.45, budget=5000, decoupe=2.0)


def aiguille_4():
    o = Ouvrage('aiguille-4', 51)
    # le grand sarment de pierre, vrillé, qui finit en griffe
    v = [(-0.35, -0.3, 0), (-0.3, 0.8, 0), (-0.2, 1.8, 0), (-0.05, 2.8, 0), (0.05, 3.7, 0), (0.1, 4.6, 0), (0.12, 5.4, 0), (0.2, 6.1, 0), (0.42, 6.75, 0), (0.78, 7.25, 0), (1.2, 7.5, 0), (1.5, 7.52, 0)]
    torsade(o, v, [1.55, 1.35, 1.2, 1.05, 0.9, 0.78, 0.66, 0.54, 0.42, 0.3, 0.17, 0.03], 'roche', 0xCCC8BC, 15, 3, 0.27, 1.25, 0.3, 4)
    sonde = Rayons(o.lots[-1]['p'], o.lots[-1]['i'])
    # l'ergot
    torsade(o, [(0.3, 4.1, 0.1), (0.85, 4.55, 0.15), (1.35, 4.75, 0.15), (1.8, 4.55, 0.15)], [0.55, 0.38, 0.22, 0.03], 'roche', 0xC2BEB2, 8, 2, 0.1, 0.4, 0.35, 5)
    for i, (l, h, p, x, z, t) in enumerate(((1.8, 3.4, 1.6, 1.1, -0.3, -5), (1.7, 2.6, 1.5, -1.45, 0.0, 8), (1.6, 1.5, 1.3, -1.75, 0.85, 4), (1.6, 1.7, 1.3, 1.65, 0.75, -6), (1.4, 1.0, 1.1, 0.0, 1.45, 0))):
        o.roche(l, h, p, i + 140, 2, hexa(0xB6B4AC) * (0.9 + 0.07 * (i % 3)), (x, 0, z), (0, 30 * i, t), 10, enfonce=0.18, doux=0.25)
    # la veine d'or qui monte en spirale
    pts = []
    for t in np.linspace(0, 1, 46):
        y, a = 1.2 + 5.3 * t, 0.6 + t * 11
        c = np.array([np.interp(y, [q[1] for q in v], [q[0] for q in v]), y, 0])
        d = np.array([sin(a), 0, cos(a)])
        q = sonde.point(c + d * 5, -d)
        if q is not None:
            pts.append(q + d * 0.02)
    o.tube(pts, [0.065 * (0.5 + 0.5 * sin(pi * k / (len(pts) - 1))) + 0.02 for k in range(len(pts))], 'or', 0xFFC040, 5, eclat=0.75)
    cailloux(o, 2.4, 1.75, 10, 0.75, graine=71)
    sapin(o, (-2.2, 1.0, 0.1), 2.0)
    sapin(o, (-1.15, 2.4, 0.25), 1.2)
    sapin(o, (2.35, 0.6, 0.2), 1.3)
    o.buisson((0.95, 4.75, 0.2), 0.35, 0xA8872E)
    herbes(o, ((-1.0, 1.9, 0.8), (1.0, 1.85, 0.8), (2.2, 1.3, 0.7)))
    o.finir(mousse=0.45, budget=5000, decoupe=2.0)


def hetre_2():
    o = Ouvrage('hetre-2', 52)
    t = 0xD6C4AE
    torsade(o, [(0, -0.2, 0), (0.02, 0.5, 0), (-0.05, 1.3, 0), (-0.1, 2.1, 0), (0.0, 2.9, 0), (0.05, 3.5, 0)], [1.25, 0.85, 0.68, 0.62, 0.62, 0.25], teinte=t, n=14, lobes=4, ampl=0.17, tours=0.7)
    torsade(o, [(0, 3.0, 0), (-0.55, 3.8, 0.05), (-0.95, 4.7, 0.05), (-1.1, 5.6, 0.0), (-1.3, 6.4, 0)], [0.6, 0.48, 0.38, 0.27, 0.1], teinte=t, n=9, tours=0.6)
    torsade(o, [(0.05, 3.0, 0), (0.75, 3.7, 0), (1.35, 4.4, 0.05), (1.75, 5.1, 0.1)], [0.55, 0.42, 0.34, 0.2], teinte=t, n=9, tours=0.6)
    # le bras cassé, blanchi
    o.tube([(1.0, 3.95, 0), (1.05, 4.8, -0.1), (1.0, 5.5, -0.15)], [0.26, 0.18, 0.03], 'ecorce', 0xEADFCC, 6)
    for q in ([(-0.75, 4.2, 0), (-1.6, 4.6, 0.3), (-2.4, 4.7, 0.5)], [(-0.9, 4.6, 0), (-0.4, 5.4, -0.4), (0.1, 6.1, -0.6)], [(1.3, 4.35, 0), (2.1, 4.3, 0.3), (2.7, 3.8, 0.5)], [(-0.3, 3.4, 0.2), (-1.2, 3.55, 0.7), (-1.9, 3.3, 1.0)]):
        o.tube(q, [0.24, 0.15, 0.05], 'ecorce', t, 6)
    for k in range(8):
        a = 2 * pi * k / 8 + 0.2
        L = 1.1 + 0.35 * (k % 3)
        o.tube([(sin(a) * 0.6, 0.55, cos(a) * 0.6), (sin(a) * (0.7 + L * 0.4), 0.2, cos(a) * (0.7 + L * 0.4)), (sin(a + 0.12) * (0.8 + L), -0.06, cos(a + 0.12) * (0.8 + L))], [0.36, 0.2, 0.04], 'ecorce', t, 6)
    # le creux du tronc : une lueur y dort
    o.tournage([(0.3, 0), (0.24, 0.08), (0.17, 0.02), (0, 0.0)], 'ecorce', 0xB89878, 9, (-0.08, 2.15, 0.68), (84, 0, 0))
    o.roche(0.3, 0.36, 0.08, 1, 1, 0xFFB040, (-0.08, 1.98, 0.7), 0, 30, 'uni', 0, 1, eclat=0.9)
    # le feuillage d'automne en nuages, du rouge à l'or
    for x, y, z, r, c, n in ((-1.25, 6.75, 0.0, 1.35, 0xE0782E, 150), (-2.45, 5.6, 0.4, 1.2, 0xD2622A, 120), (-0.1, 6.1, -0.7, 1.15, 0xD86A2A, 100), (-2.35, 3.8, 0.95, 0.95, 0xCC5A26, 80), (2.0, 5.6, 0.1, 1.15, 0xE08634, 110), (2.8, 4.3, 0.5, 1.0, 0xD0622A, 90), (-0.95, 5.3, 0.9, 0.95, 0xDA7A2E, 80), (-2.1, 6.5, -0.6, 1.0, 0xCE5A26, 80), (-3.1, 4.7, 0.3, 0.75, 0xD86A2A, 50), (0.4, 4.9, 0.3, 0.6, 0xE08634, 36)):
        o.feuillage(r, r * 0.74, r * 0.95, n, 0.72, c, 2, (x, y, z), ecart=0.34)
    moussir(o, 0.7)
    champignons(o, ((0.45, 0.95, 0.66, 0.16), (0.6, 0.75, 0.6, 0.13)))
    feuilles_mortes(o, [(sin(i * 2.4) * (1.3 + 0.06 * i), 0.05, cos(i * 2.4) * (1.2 + 0.055 * i), 8 * (i % 3), i * 47) for i in range(16)], 0.5)
    o.finir(mousse=0, budget=5000, decoupe=2.0)


LIEUX = dict(zip(
    'ressource ressource-bois ressource-ecus ressource-essence ressource-fer ressource-filDor ressource-granit ressource-sel coffre artefact borne obelisque monolithe sanctuaire fontaine temple quete sceau belvedere cartographe ecole marche-noir maison-tresor demeure rocher-0 rocher-1 rocher-2 rocher-3 rocher-4 croix-0 croix-1 croix-2 croix-3 souche-0 souche-1 souche-3 aiguille-2 aiguille-4 hetre-2'.split(),
    (ressource, ressource_bois, ressource_ecus, ressource_essence, ressource_fer, ressource_fil_dor, ressource_granit, ressource_sel, coffre, artefact, borne, obelisque, monolithe, sanctuaire, fontaine, temple, quete, sceau, belvedere, cartographe, ecole, marche_noir, maison_tresor, demeure, rocher_0, rocher_1, rocher_2, rocher_3, rocher_4, croix_0, croix_1, croix_2, croix_3, souche_0, souche_1, souche_3, aiguille_2, aiguille_4, hetre_2)))

if __name__ == '__main__':
    for nom in sys.argv[1:] or LIEUX:
        LIEUX[nom]()
