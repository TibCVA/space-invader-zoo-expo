"""L'atelier des lieux en volume.

Un lieu est un `Ouvrage` : on y pose des pièces (primitives d'ici ou pièces du MegaKit de
Quaternius), puis `finir()` calcule l'ombre des creux, la crasse et la mousse, et écrit
`apps/client/public/modeles/<nom>.bin` ainsi que sa fiche dans `apps/client/src/rendu/batis.json`.

Repère : mètres, y vers le haut, la façade regarde +z (le joueur), l'ouvrage est posé en y = 0 et
centré sur l'origine. Le jeu met ensuite à l'échelle (voir `t` dans carte/lieux.ts).
Une matière se dit par son nom (`MATIERES`), une teinte par un hexadécimal qui la multiplie.
"""
import gzip
import json
import math
import os
import struct
import zlib
from contextlib import contextmanager
from pathlib import Path

import numpy as np
from embreex.mesh_construction import TriangleMesh
from embreex.rtcore_scene import EmbreeScene

RACINE = Path(__file__).resolve().parents[2]
SORTIE = RACINE / 'apps/client/public/modeles'
FICHES = RACINE / 'apps/client/src/rendu/batis.json'
KIT = Path(os.environ.get('MEGAKIT', '/home/user/j-ponzo/gltf-medieval-village-megakit/glTF'))

# nom : (couche de texture, mètres par répétition, bande v utile ou None si la matière se répète, métal)
MATIERES = {
    'moellon': (1, 2.4, None, 0), 'brique': (2, 2.4, None, 0), 'enduit': (3, 3.0, None, 0),
    'tuile': (5, 2.0, None, 0), 'ardoise': (6, 2.6, None, 0), 'chaume': (7, 1.8, None, 0), 'bardeau': (14, 2.4, None, 0),
    'roche': (9, 3.0, None, 0), 'ecorce': (10, 1.6, None, 0), 'planche': (11, 1.7, None, 0), 'etoffe': (12, 1.2, None, 0), 'verre': (15, 1.1, None, 0),
    'taille': (0, 2.4, (0.345, 0.565), 0), 'appareil': (0, 2.4, (0.6, 0.99), 0), 'galet': (0, 2.4, (0.02, 0.3), 0),
    'bois': (4, 2.0, (0.02, 0.29), 0), 'bois_sombre': (4, 2.0, (0.33, 0.6), 0),
    # l'eau s'écoule vers les v croissants ; sa teinte est sa couleur, son éclat une lueur propre
    'eau': (16, 1.0, None, 0),
    'uni': (12, 40.0, None, 0), 'or': (12, 40.0, None, 1), 'fer': (4, 2.0, (0.81, 0.93), 0.85),
}
# ce qu'il faut d'éclaircie à chaque matière pour que, sous la lumière du jeu, elle se lise de loin
GAINS = {'taille': 2.0, 'appareil': 1.7, 'galet': 1.5, 'moellon': 1.7, 'brique': 1.5, 'enduit': 1.6, 'tuile': 1.35, 'ardoise': 1.9, 'chaume': 1.1, 'bardeau': 1.6, 'roche': 1.9, 'ecorce': 1.9, 'planche': 1.5, 'bois': 1.4, 'bois_sombre': 1.9}
KIT_COUCHES = {'RockTrim': 0, 'UnevenBrick': 1, 'Brick': 2, 'RedBrick': 2, 'Plaster': 3, 'WoodTrim': 4, 'WoodTrim_Wear': 4, 'RoundTiles': 5, 'MetalOrnaments': 8, 'Vine': 13, 'WindowGlass': 15}
OR = 0xF2B43C

# Ce qu'on touche sur la carte se regarde de près : ces modèles-là sont ciselés (voir `Ouvrage.fin`).
CISELES = frozenset(('ressource coffre coffre-couvercle artefact borne obelisque monolithe sanctuaire fontaine temple quete sceau belvedere cartographe ecole marche-noir '
                     'maison-tresor demeure mine banque garde-frontiere tente-clef caravane auberge source tour-3 halle-sel ferme-1 ferme-3 moulin-0 moulin-0-roue ermitage-source '
                     'granit-atelier-fildor chapelle-1 descente remontee rocher-0 rocher-1 rocher-2 rocher-3 rocher-4 aiguille-2 aiguille-4 croix-0 croix-1 croix-2 croix-3 souche-0 souche-1 souche-3 ' + ' '.join(f'ressource-{r}' for r in 'bois ecus essence fer filDor granit sel'.split())
                     + ' ' + ' '.join(f'{c}-demeure-{i}' for c in ('granit', 'ermitage') for i in range(1, 8))).split())
# une ardoise, une tuile, un bardeau posé à la main : sa texture, sa couleur moyenne sur la planche du toit, sa largeur, sa hauteur, son épaisseur
ECAILLES = {'ardoise': ('roche', (0.078, 0.099, 0.140), 0.34, 0.36, 0.05), 'bardeau': ('planche', (0.259, 0.215, 0.147), 0.26, 0.44, 0.05), 'tuile': ('enduit', (0.307, 0.09, 0.043), 0.3, 0.42, 0.06)}
MOYENNES = {'roche': (0.224, 0.214, 0.208), 'planche': (0.305, 0.163, 0.074), 'enduit': (0.426, 0.344, 0.211)}


def hexa(c):
    """0xRRGGBB (sRGB) vers linéaire ; un flottant est un gris linéaire."""
    if isinstance(c, float):
        return np.array([c, c, c], np.float32)
    if isinstance(c, (tuple, list, np.ndarray)):
        return np.array(c, np.float32)
    v = np.array([(c >> 16) & 255, (c >> 8) & 255, c & 255], np.float32) / 255
    return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4).astype(np.float32)


def matrice(at=(0, 0, 0), tour=0, ech=1):
    """`tour` : degrés autour de y, ou (rx, ry, rz) appliqués dans l'ordre x, z, y."""
    rx, ry, rz = (0, tour, 0) if isinstance(tour, (int, float)) else tour
    rx, ry, rz = map(math.radians, (rx, ry, rz))
    cx, sx, cy, sy, cz, sz = math.cos(rx), math.sin(rx), math.cos(ry), math.sin(ry), math.cos(rz), math.sin(rz)
    X = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    Y = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Z = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    e = np.array([ech] * 3 if isinstance(ech, (int, float)) else ech, float)
    m = np.eye(4)
    m[:3, :3] = (Y @ Z @ X) * e
    m[:3, 3] = at
    return m


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def trianguler(c):
    """Un contour simple, découpé oreille par oreille."""
    c = np.asarray(c, float)
    sens = lambda a, b, d: (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])
    reste = list(range(len(c)))
    if sum(c[i - 1][0] * c[i][1] - c[i][0] * c[i - 1][1] for i in reste) < 0:
        reste.reverse()
    T = []
    while len(reste) > 3:
        # l'oreille la moins pointue d'abord : des triangles pleins, sans aiguilles
        meilleure = None
        for k in range(len(reste)):
            a, b, d = reste[k - 1], reste[k], reste[(k + 1) % len(reste)]
            aire = sens(c[a], c[b], c[d])
            if aire <= 1e-12 or any(sens(c[a], c[b], c[q]) >= 0 and sens(c[b], c[d], c[q]) >= 0 and sens(c[d], c[a], c[q]) >= 0 for q in reste if q not in (a, b, d)):
                continue
            forme = aire / (((c[d] - c[a]) ** 2).sum() + 1e-9)
            if meilleure is None or forme > meilleure[0]:
                meilleure = (forme, k)
        k = meilleure[1] if meilleure else 0
        T.append((reste[k - 1], reste[k], reste[(k + 1) % len(reste)]))
        reste.pop(k)
    return [*T, tuple(reste)]


class Rayons:
    """Un maillage que l'on sonde en lançant des rayons."""

    def __init__(self, P, I):
        self.scene = EmbreeScene()
        TriangleMesh(self.scene, np.asarray(P, np.float32)[np.asarray(I, np.int32)])

    def toucher(self, O, D):
        """La distance parcourue depuis chaque origine, énorme si rien n'arrête le rayon."""
        return self.scene.run(np.atleast_2d(np.asarray(O, np.float32)), np.atleast_2d(np.asarray(D, np.float32)), query='DISTANCE')

    def point(self, o, d):
        """Le point touché par un seul rayon, ou rien."""
        h = float(self.toucher(o, d)[0])
        return np.asarray(o, float) + np.asarray(d, float) * h if h < 1e6 else None


class Ouvrage:
    def __init__(self, nom, graine=1):
        self.nom = nom
        self.lots = []
        self.pile = [np.eye(4)]
        self.hasard = np.random.default_rng(graine)
        self.portes, self.fumees, self.foyers, self.mobiles = [], [], [], []
        # ciselé : rondeurs lisses, arêtes usées qui prennent la lumière, toits couverts pièce à pièce, pierres en saillie
        self.fin = nom in CISELES

    # ── repères ──────────────────────────────────────────────────────────────

    @contextmanager
    def repere(self, at=(0, 0, 0), tour=0, ech=1):
        """Tout ce qu'on pose dans le bloc se compte depuis ce repère : `with o.repere((2,0,0), 30): …`"""
        self.pile.append(self.pile[-1] @ matrice(at, tour, ech))
        yield self
        self.pile.pop()

    def ajouter(self, pos, nor, uv, idx, matiere, teinte=0xFFFFFF, eclat=0.0, at=(0, 0, 0), tour=0, ech=1, souple=0.0, couche=None, metal=None, usure=None):
        m = self.pile[-1] @ matrice(at, tour, ech)
        pos = np.asarray(pos, float)
        p = pos @ m[:3, :3].T + m[:3, 3]
        inv = np.linalg.inv(m[:3, :3])
        n = unit(np.asarray(nor, float) @ inv)
        idx = np.asarray(idx, np.int64).reshape(-1, 3)
        if np.linalg.det(m[:3, :3]) < 0:
            idx = idx[:, ::-1]
        c = MATIERES[matiere] if matiere in MATIERES else (couche, 1, None, 0)
        k = len(p)
        col = np.broadcast_to(hexa(teinte), (k, 3)).copy() if not (isinstance(teinte, np.ndarray) and teinte.ndim == 2) else teinte.copy()
        col *= GAINS.get(matiere, 1.0) if couche is None else {0: 1.6, 1: 1.7, 2: 1.4, 3: 1.6, 4: 1.5, 5: 1.35}.get(couche, 1.0)
        if usure is not None:
            col = col * np.asarray(usure, np.float32)[:, None]
        s = souple if isinstance(souple, np.ndarray) else np.full(k, float(souple))
        self.lots.append(dict(p=p, n=n, uv=np.asarray(uv, float), i=idx, c=np.full(k, c[0] if couche is None else couche), t=col, e=np.full(k, float(eclat)), m=np.full(k, float(c[3] if metal is None else metal)), s=s))
        return self

    # ── primitives ───────────────────────────────────────────────────────────

    def pave(self, l, h, p, matiere, teinte=0xFFFFFF, at=(0, 0, 0), tour=0, biseau=0.04, eclat=0.0, evase=1.0, sens=None, **k):
        """Un bloc l × h × p posé sur sa base (y de 0 à h), arêtes adoucies (44 triangles ; 12 avec `biseau=0`). `evase` : largeur du haut / largeur du bas."""
        b = min(biseau, l * 0.35, h * 0.35, p * 0.35)
        P, N, U = [], [], []
        d = np.array([l, h, p]) / 2
        _, pas, bande, _ = MATIERES[matiere]
        for ax in range(3):
            for s in (-1, 1):
                u, v = [(2, 1), (0, 2), (0, 1)][ax]
                for a, c in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    q = np.zeros(3)
                    q[ax] = s * d[ax]
                    q[u] = a * (d[u] - b)
                    q[v] = c * (d[v] - b)
                    P.append(q)
                    n = np.zeros(3)
                    n[ax] = s
                    N.append(n)
                    U.append(self._uv(q[u], q[v], d[u] * 2, d[v] * 2, pas, bande, sens if ax != 1 else None))
        P, N = np.array(P), np.array(N)
        I = []
        f = lambda ax, s: (ax * 2 + (s > 0)) * 4
        centre = lambda t: P[list(t)].mean(0)
        def tri(a, b_, c):
            g = np.cross(P[b_] - P[a], P[c] - P[a])
            I.append((a, b_, c) if g @ centre((a, b_, c)) > 0 else (a, c, b_))
        for q in range(6):
            tri(q * 4, q * 4 + 1, q * 4 + 2)
            tri(q * 4, q * 4 + 2, q * 4 + 3)
        # biseaux : on relie les sommets voisins de deux faces, puis les huit coins
        coin = {}
        for q in range(24 if b > 0 else 0):
            coin.setdefault(tuple(np.sign(P[q]).astype(int)), []).append(q)
        for ax in range(3 if b > 0 else 0):
            u, v = [x for x in range(3) if x != ax]
            for su in (-1, 1):
                for sv in (-1, 1):
                    bouts = []
                    for sa in (-1, 1):
                        cle = [0, 0, 0]
                        cle[ax], cle[u], cle[v] = sa, su, sv
                        g = coin[tuple(cle)]
                        bouts.append((next(x for x in g if N[x][u]), next(x for x in g if N[x][v])))
                    (a, b_), (c, e) = bouts
                    tri(a, b_, c)
                    tri(b_, e, c)
        for g in coin.values():
            tri(*g)
        P[:, 1] += h / 2
        P[:, [0, 2]] *= (1 + (evase - 1) * P[:, 1:2] / h)
        if self.fin and b > 0:
            # l'arête a ses propres sommets, plus clairs : elle s'use et accroche la lumière
            J = np.array(I[12:]).reshape(-1)
            k['usure'] = np.concatenate([np.ones(24), np.full(len(J), 1.0 + USURES.get(matiere, 0.32))])
            P, N, U = np.concatenate([P, P[J]]), np.concatenate([N, N[J]]), np.concatenate([U, np.array(U)[J]])
            I = np.concatenate([np.array(I[:12]), 24 + np.arange(len(J)).reshape(-1, 3)])
        self.ajouter(P, N, U, I, matiere, teinte, eclat, at, tour, **k)
        if self.fin and matiere in ('moellon', 'appareil', 'brique') and h > 0.7 and max(l, p) > 0.9:
            self.saillies(l, h, p, matiere, teinte, at, tour, evase)
        return self

    def saillies(self, l, h, p, matiere, teinte, at, tour, evase=1.0):
        """Des pierres qui dépassent du mur, au hasard : la lumière rasante les trouve."""
        g = np.random.default_rng(int(abs(l * 97 + h * 31 + p * 13 + at[0] * 7 + at[2] * 5) * 10))
        with self.repere(at, tour):
            for (lon, prof, cap) in ((l, p, 0), (l, p, 180), (p, l, 90), (p, l, -90)):
                if lon < 0.7:
                    continue
                with self.repere((0, 0, 0), cap):
                    for _ in range(min(26, round(lon * h * 1.5))):
                        a, c = g.uniform(0.2, 0.42), g.uniform(0.13, 0.24)
                        x, y = g.uniform(-lon / 2 + a / 2, lon / 2 - a / 2), g.uniform(0.02, h - c - 0.04)
                        k = 1 + (evase - 1) * y / h
                        self.moellon(a, c, g.uniform(0.045, 0.09), hexa(teinte) * [1.15, 1.0, 0.84] * g.uniform(0.82, 1.2), (x * k, y, prof / 2 * k - 0.01), g.uniform(-4, 4))

    def moellon(self, l, h, e, teinte, at, roulis=0.0):
        """Une pierre de parement bombée, 10 triangles : le mur est derrière elle."""
        g = self.hasard
        x, y, q = l / 2, h / 2, min(l, h) * 0.2
        A = np.array([(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0)]) + np.column_stack([g.uniform(-0.12, 0.12, (4, 2)) * [l, h], np.zeros(4)])
        B = A * (1 - q / max(x, y), 1 - q / max(x, y), 0) + (0, 0, e)
        P = np.concatenate([A, B]) + (0, y, 0)
        N = np.concatenate([unit(A * (1, 1, 0)) * 0.9 + (0, 0, 0.45), unit(A * (1, 1, 0)) * 0.35 + (0, 0, 1)])
        I = [(4, 5, 6), (4, 6, 7)] + [t for i in range(4) for t in ((i, (i + 1) % 4, 4 + (i + 1) % 4), (i, 4 + (i + 1) % 4, 4 + i))]
        u = P[:, :2] / 3.0 + g.uniform(0, 1, 2)
        return self.ajouter(P, unit(N), u, I, 'roche', teinte, at=at, tour=(0, 0, roulis), usure=[0.8] * 4 + [1.12] * 4)

    @staticmethod
    def _uv(a, b, la, lb, pas, bande, sens=None):
        if bande is None:
            return (a / pas, -b / pas)
        # moulures et poutres : le fil court dans la longueur, la largeur tient dans sa bande
        if sens == 'v' or (sens is None and lb > la):
            a, b, la, lb = b, a, lb, la
        v0, v1 = bande
        w = min(v1 - v0, lb / pas)
        return (a / pas, (v0 + v1) / 2 + b / max(lb, 1e-6) * w)

    def tournage(self, profil, matiere, teinte=0xFFFFFF, n=16, at=(0, 0, 0), tour=0, repete=None, vif=35, arc=360, **k):
        """Une pièce tournée autour de y : `profil` = [(rayon, hauteur), …] de bas en haut. Tours, cônes, dômes, tonneaux, colonnes.
        `vif` : angle au-delà duquel l'arête reste nette."""
        pr = np.array(profil, float)
        us = np.ones(len(pr))
        if self.fin and vif > 12 and n > 5:
            n = min(max(n, 40), round(n * 1.9))
            pr, us = arrondir(pr, vif, USURES.get(matiere, 0.32))
        seg = unit(np.diff(pr, axis=0))
        ns = np.stack([seg[:, 1], -seg[:, 0]], 1)
        _, pas, bande, _ = MATIERES[matiere]
        rmax = pr[:, 0].max()
        rep = repete or (max(1, round(2 * math.pi * rmax / pas)))
        lon = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pr, axis=0), axis=1))])
        P, N, U, I, W = [], [], [], [], []
        for s in range(len(seg)):
            na = ns[s] if s == 0 or math.degrees(math.acos(np.clip(ns[s] @ ns[s - 1], -1, 1))) > vif else ns[s] + ns[s - 1]
            nb = ns[s] if s == len(seg) - 1 or math.degrees(math.acos(np.clip(ns[s] @ ns[s + 1], -1, 1))) > vif else ns[s] + ns[s + 1]
            o = len(P)
            for j in range(n + 1):
                a = math.radians(arc) * j / n
                c, z = math.sin(a), math.cos(a)
                for (r, y), nn, L in ((pr[s], na, lon[s]), (pr[s + 1], nb, lon[s + 1])):
                    P.append((r * c, y, r * z))
                    N.append((nn[0] * c, nn[1], nn[0] * z))
                    W.append(us[s] if L == lon[s] else us[s + 1])
                    v = -L / pas if bande is None else bande[0] + (bande[1] - bande[0]) * (L / max(lon[-1], 1e-6))
                    U.append((rep * j / n, v))
            for j in range(n):
                a = o + j * 2
                I += [(a, a + 2, a + 3), (a, a + 3, a + 1)]
        P, I = np.array(P), np.array(I)
        aire = np.linalg.norm(np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]), axis=1)
        return self.ajouter(P, N, U, I[aire > 1e-7], matiere, teinte, at=at, tour=tour, usure=W, **k)

    def cylindre(self, r, h, matiere, teinte=0xFFFFFF, r2=None, n=16, at=(0, 0, 0), tour=0, **k):
        r2 = r if r2 is None else r2
        return self.tournage([(0, 0), (r, 0), (r2, h), (0, h)], matiere, teinte, n, at, tour, **k)

    def nappe(self, f, matiere, teinte=0xFFFFFF, nu=8, nv=6, ep=0.0, lu=1.0, lv=1.0, eclat=0.0, souple=None, at=(0, 0, 0), tour=0, **k):
        """Une surface libre f(u, v) → (x, y, z), u et v de 0 à 1, v descendant la pente ; `ep` lui donne une épaisseur vers l'intérieur.
        `lu`, `lv` : dimensions en mètres, pour la texture. Toits qui ploient, tentes, bannières."""
        if self.fin:
            nu, nv = affiner(f, nu, nv)
        g = np.array([[f(i / nu, j / nv) for i in range(nu + 1)] for j in range(nv + 1)], float)
        du, dv = np.gradient(g, axis=1), np.gradient(g, axis=0)
        N = unit(np.cross(dv, du))
        _, pas, bande, _ = MATIERES[matiere]
        U = np.array([[(i / nu * lu / pas, j / nv * lv / pas if bande is None else bande[0] + (bande[1] - bande[0]) * j / nv) for i in range(nu + 1)] for j in range(nv + 1)])
        I = []
        for j in range(nv):
            for i in range(nu):
                a = j * (nu + 1) + i
                I += [(a, a + nu + 1, a + nu + 2), (a, a + nu + 2, a + 1)]
        I = np.array(I)
        P = g.reshape(-1, 3)
        N, U = N.reshape(-1, 3), U.reshape(-1, 2)
        s = 0.0 if souple is None else np.array([souple(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)])
        self.ajouter(P, N, U, I, matiere, teinte, eclat, at, tour, souple=s, **k)
        if ep:
            Q = P - N * ep
            self.ajouter(Q, -N, U, I[:, ::-1], matiere, hexa(teinte) * 0.55, eclat, at, tour, souple=s, **k)
            bord = [[j * (nu + 1) for j in range(nv + 1)], [nv * (nu + 1) + i for i in range(nu + 1)], [j * (nu + 1) + nu for j in range(nv, -1, -1)], [i for i in range(nu, -1, -1)]]
            for b in bord:
                a, c = P[b], Q[b]
                p2, n2, u2, i2 = [], [], [], []
                for q in range(len(b) - 1):
                    nn = unit(np.cross(c[q] - a[q], a[q + 1] - a[q]))
                    o = len(p2)
                    p2 += [a[q], a[q + 1], c[q + 1], c[q]]
                    n2 += [nn] * 4
                    x0, x1 = U[b[q]], U[b[q + 1]]
                    u2 += [x0, x1, x1 + (0, ep / pas), x0 + (0, ep / pas)]
                    i2 += [(o, o + 3, o + 2), (o, o + 2, o + 1)]
                self.ajouter(p2, n2, u2, i2, matiere, hexa(teinte) * 0.8, eclat, at, tour, **k)
        return self

    def prisme(self, contour, p, matiere, teinte=0xFFFFFF, at=(0, 0, 0), tour=0, **k):
        """Un contour plan [(x, y), …] épais de `p`, centré en z. Pignons, arcs, silhouettes découpées."""
        c = np.array(contour, float)
        if np.sum(c[:, 0] * np.roll(c[:, 1], -1) - np.roll(c[:, 0], -1) * c[:, 1]) < 0:
            c = c[::-1]
        t = trianguler(c)
        _, pas, bande, _ = MATIERES[matiere]
        ext = np.ptp(c, axis=0)
        uv = [self._uv(x, y, ext[0], ext[1], pas, bande) for x, y in c]
        n = len(c)
        P = [(x, y, p / 2) for x, y in c] + [(x, y, -p / 2) for x, y in c]
        N = [(0, 0, 1)] * n + [(0, 0, -1)] * n
        I = [tuple(q) for q in t] + [(a + n, d + n, b + n) for a, b, d in t]
        U = uv + uv
        L = 0
        for i in range(n):
            a, b = c[i], c[(i + 1) % n]
            l = np.linalg.norm(b - a)
            nn = (b[1] - a[1], -(b[0] - a[0]), 0)
            o = len(P)
            P += [(a[0], a[1], p / 2), (b[0], b[1], p / 2), (b[0], b[1], -p / 2), (a[0], a[1], -p / 2)]
            N += [nn] * 4
            if bande:
                v0, v1 = bande
                w = min(v1 - v0, p / pas)
                U += [(L / pas, v0), ((L + l) / pas, v0), ((L + l) / pas, v0 + w), (L / pas, v0 + w)]
            else:
                U += [(L / pas, 0), ((L + l) / pas, 0), ((L + l) / pas, p / pas), (L / pas, p / pas)]
            I += [(o, o + 3, o + 2), (o, o + 2, o + 1)]
            L += l
        return self.ajouter(P, N, U, I, matiere, teinte, at=at, tour=tour, **k)

    def tube(self, points, rayon, matiere, teinte=0xFFFFFF, n=8, at=(0, 0, 0), tour=0, **k):
        """Un tuyau le long d'une ligne ; `rayon` constant ou liste. Troncs, branches, cordes, câbles."""
        if self.fin:
            points, rayon, n = lisser(points, rayon, n)
        q = np.array(points, float)
        r = np.full(len(q), rayon, float) if isinstance(rayon, (int, float)) else np.array(rayon, float)
        t = unit(np.gradient(q, axis=0))
        a = unit(np.cross([0, 0, 1.0] if abs(t[0][2]) < 0.8 else [1.0, 0, 0], t[0]))
        P, N, U, I = [], [], [], []
        _, pas, bande, _ = MATIERES[matiere]
        L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
        rep = max(1, round(2 * math.pi * r.max() / pas))
        for i in range(len(q)):
            a = unit(a - t[i] * (a @ t[i]))  # le repère suit la ligne : jamais de normale nulle
            b = np.cross(t[i], a)
            for j in range(n + 1):
                w = 2 * math.pi * j / n
                d = a * math.cos(w) + b * math.sin(w)
                P.append(q[i] + d * r[i])
                N.append(d)
                U.append((rep * j / n, L[i] / pas) if bande is None else (L[i] / pas, bande[0] + (bande[1] - bande[0]) * j / n))
        for i in range(len(q) - 1):
            for j in range(n):
                c = i * (n + 1) + j
                I += [(c, c + 1, c + n + 2), (c, c + n + 2, c + n + 1)]
        # les bouts
        for i, s in ((0, -1), (len(q) - 1, 1)):
            if r[i] < 0.01:
                continue
            o = len(P)
            P.append(q[i])
            N.append(t[i] * s)
            U.append((0.5, 0.45 if bande else 0.5))
            for j in range(n + 1):
                P.append(P[i * (n + 1) + j])
                N.append(t[i] * s)
                U.append((0.5 + 0.1 * math.cos(2 * math.pi * j / n), 0.45 + 0.05 * math.sin(2 * math.pi * j / n)))
            I += [(o, o + 1 + j, o + 2 + j) if s > 0 else (o, o + 2 + j, o + 1 + j) for j in range(n)]
        return self.ajouter(P, N, U, I, matiere, teinte, at=at, tour=tour, **k)

    def roche(self, l, h, p, graine=0, detail=2, teinte=0xC9CBD0, at=(0, 0, 0), tour=0, facettes=16, matiere='roche', enfonce=0.12, doux=0.3, **k):
        """Un bloc de granit : une bille taillée par des plans au hasard, posée et un peu enfoncée. detail 2 = 320 triangles, 3 = 1280.
        `facettes` : 9 taille des blocs francs, 16 des rochers, 30 des galets ; `doux` arrondit la lumière."""
        g = np.random.default_rng(graine)
        if self.fin and max(l, h, p) > 0.42 and detail < 4:
            detail += 1
        P, I = icosphere(detail)
        d = unit(g.normal(size=(facettes, 3)))
        r = g.uniform(0.55, 0.95, facettes)
        c = np.maximum(P @ d.T, 1e-3)
        ray = np.minimum((r / c).min(1), 1.0)
        plans = None
        if self.fin and matiere == 'roche' and detail > 1:
            # chaque pan de la taille garde sa propre normale : arêtes franches, et trois fois moins de sommets
            m = unit(P[I].mean(1))
            q = r / np.maximum(m @ d.T, 1e-3)
            plans = np.where((q.min(1) < 1)[:, None], d[q.argmin(1)], unit(np.round(m * 1.6)))
        ray *= 1 + 0.03 * np.sin(P @ d[:3].T * 7).sum(1) / 3
        if self.fin and matiere == 'roche':
            ray *= 1 + 0.018 * np.sin(P @ d[3:7].T * 19 + g.uniform(0, 6, 4)).sum(1) / 2
        P = P * ray[:, None]
        P = P - [0, P[:, 1].min(), 0]
        if plans is not None:
            plans = unit(plans * np.ptp(P, axis=0) / [l, h * (1 + enfonce), p])
            doux = min(doux + 0.12, 1)
        P = P / np.ptp(P, axis=0) * [l, h * (1 + enfonce), p]
        P[:, 1] -= h * enfonce
        P[:, [0, 2]] -= (P[:, [0, 2]].max(0) + P[:, [0, 2]].min(0)) / 2
        return self.brut(P, I, matiere, teinte, at, tour, doux=doux, plans=plans, **k)

    def brut(self, P, I, matiere, teinte=0xFFFFFF, at=(0, 0, 0), tour=0, doux=0.5, plans=None, **k):
        """Un maillage quelconque : normales mi-vives mi-douces, texture projetée sur les trois axes. `plans` : la normale du pan de chaque triangle."""
        P, I = np.asarray(P, float), np.asarray(I)
        if self.fin and plans is None and matiere == 'roche' and len(I) < 420 and np.ptp(P, axis=0).max() > 0.9:
            P, I, plans = eroder(P, I)
        f = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
        nv = np.zeros_like(P)
        for j in range(3):
            np.add.at(nv, I[:, j], f)
        nv, f = unit(nv), unit(f)
        if self.fin and k.get('usure') is None:
            # une bosse s'éclaire, un creux s'assombrit
            som, voi = np.zeros(len(P)), np.zeros(len(P))
            for a, b in ((0, 1), (1, 2), (2, 0), (1, 0), (2, 1), (0, 2)):
                c = np.einsum('ij,ij->i', nv[I[:, a]], unit(P[I[:, a]] - P[I[:, b]]))
                np.add.at(som, I[:, a], c)
                np.add.at(voi, I[:, a], 1)
            c = som / np.maximum(voi, 1)
            k['usure'] = np.clip(1 + (c - np.median(c)) * 3.2, 0.72, 1.55)[I].reshape(-1)
        Q = P[I].reshape(-1, 3)
        F = np.repeat(f if plans is None else plans, 3, 0)
        N = unit(nv[I].reshape(-1, 3) * doux + F * (1 - doux))
        ax = np.argmax(np.abs(F), 1)
        pas = MATIERES[matiere][1]
        U = np.where((ax == 0)[:, None], Q[:, [2, 1]], np.where((ax == 1)[:, None], Q[:, [0, 2]], Q[:, [0, 1]])) / pas * [1, -1]
        return self.ajouter(Q, N, U, np.arange(len(Q)).reshape(-1, 3), matiere, teinte, at=at, tour=tour, **k)

    def feuillage(self, rx, ry, rz, nombre=90, taille=0.7, teinte=0x6F9A3C, motif=1, at=(0, 0, 0), tour=0, ecart=0.22, **k):
        """Une boule de feuilles : des grappes tournées vers dehors, éclairées comme un seul volume. motif 0 lierre, 1 chêne, 2 érable, 3 sapin."""
        g = self.hasard
        P, N, U, I, T = [], [], [], [], []
        base = hexa(teinte)
        uo = np.array([[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5]][motif])
        for q in range(nombre):
            y = 1 - 2 * (q + 0.5) / nombre
            a = q * 2.39996 + g.uniform(-0.3, 0.3)
            d = np.array([math.cos(a) * math.sqrt(1 - y * y), y, math.sin(a) * math.sqrt(1 - y * y)])
            r = 1 - g.uniform(0, ecart * 2)
            c = d * [rx, ry, rz] * r
            n = unit(d + g.normal(size=3) * 0.55)
            t = unit(np.cross(n, g.normal(size=3)))
            b = np.cross(n, t)
            s = taille * g.uniform(0.75, 1.25) / 2
            o = len(P)
            P += [c - t * s - b * s, c + t * s - b * s, c + t * s + b * s, c - t * s + b * s]
            N += [unit(d * [1, 1.15, 1] + [0, 0.12, 0])] * 4
            U += [uo + (0.01, 0.49), uo + (0.49, 0.49), uo + (0.49, 0.01), uo + (0.01, 0.01)]
            I += [(o, o + 1, o + 2), (o, o + 2, o + 3)]
            # plus sombre dedans et dessous, plus clair au soleil
            T += [base * g.uniform(0.8, 1.2) * (0.62 + 0.38 * r) * (0.78 + 0.3 * (y * 0.5 + 0.5))] * 4
        self.ajouter(P, N, U, I, None, np.array(T, np.float32), at=at, tour=tour, couche=13, souple=0.25, **k)
        self.lots[-1]['f'] = True
        return self

    # ── pièces du MegaKit ────────────────────────────────────────────────────

    _kit = {}

    def piece(self, nom, at=(0, 0, 0), tour=0, ech=1, teinte=0xFFFFFF, teintes=None, sans=(), change=None, eclat=1.0):
        """Une pièce du kit (`Wall_Plaster_Straight`, `Roof_RoundTiles_4x4`…). `teintes` : {matière du kit: teinte},
        `sans` : matières à retirer, `change` : {matière du kit: nom d'une matière d'ici} (la tuile devient ardoise…)."""
        if nom not in self._kit:
            self._kit[nom] = lire_gltf(KIT / f'{nom}.gltf')
        for mat, p, n, u, i in self._kit[nom]:
            if mat in sans:
                continue
            c = KIT_COUCHES[mat]
            t = (teintes or {}).get(mat, teinte)
            if change and mat in change:
                c = MATIERES[change[mat]][0]
            if mat == 'RedBrick':
                t = hexa(t) * [1.5, 0.75, 0.5]
            self.ajouter(p, n, u, i, None, t, eclat if mat == 'WindowGlass' else 0.0, at, tour, ech, couche=c, metal=0.7 if mat == 'MetalOrnaments' else 0)
            if mat == 'Vine':
                self.lots[-1]['f'] = True
                self.lots[-1]['uv'] = self.lots[-1]['uv'] * 0.5
                self.lots[-1]['t'][:] = hexa(0x5F7F35)
        return self

    # ── assemblages ──────────────────────────────────────────────────────────

    def fenetre(self, l, h, at, tour=0, arche=True, cadre='taille', teinte=0xD8D2C4, volets=None, appui=True):
        """Une baie allumée : vitrail, encadrement, appui, et des volets si on leur donne une teinte. `at` = milieu du bas, sur le mur."""
        with self.repere(at, tour):
            y1 = h - l / 2 if arche else h
            arc = [(-l / 2, 0), (l / 2, 0), (l / 2, y1)] + ([(l / 2 * math.cos(a), y1 + l / 2 * math.sin(a)) for a in np.linspace(0, math.pi, 7)[1:-1]] if arche else []) + [(-l / 2, y1)]
            c = np.array(arc)
            t = trianguler(c)
            self.ajouter([(x, y, 0.03) for x, y in c], [(0, 0, 1)] * len(c), c / 0.9, t, 'verre', 0x5A6470, 1.0)
            e = 0.11
            for s in (-1, 1):
                self.pave(e, y1, 0.16, cadre, teinte, (s * (l / 2 + e / 2), 0, 0.04), biseau=0.02)
            if arche:
                for a in np.linspace(0, 180, 6)[:-1] + 18:
                    self._voussoir(l / 2, e, a, y1, cadre, teinte)
            else:
                self.pave(l + e * 2.6, e * 1.2, 0.2, cadre, teinte, (0, y1, 0.05), biseau=0.02)
            if appui:
                self.pave(l + e * 3, 0.1, 0.26, cadre, teinte, (0, -0.1, 0.08), biseau=0.02)
            if volets is not None:
                for s in (-1, 1):
                    self.pave(l * 0.52, y1, 0.05, 'planche', volets, (s * (l * 0.79 + e), 0, 0.09), biseau=0.015)
                    for y in (0.2, 0.75):
                        self.pave(l * 0.46, 0.06, 0.03, 'bois_sombre', volets, (s * (l * 0.79 + e), y1 * y, 0.125), biseau=0.01)
        return self

    def _voussoir(self, r, e, a, y, cadre, teinte):
        w = math.pi / 5 / 2 * 0.96
        a = math.radians(a)
        q = [(r * math.cos(a - w), r * math.sin(a - w)), ((r + e) * math.cos(a - w), (r + e) * math.sin(a - w)), ((r + e) * math.cos(a + w), (r + e) * math.sin(a + w)), (r * math.cos(a + w), r * math.sin(a + w))]
        self.prisme(q, 0.17, cadre, teinte, (0, y, 0.04))

    def porte(self, l, h, at, tour=0, arche=True, teinte=0xB08A5C, cadre='taille', teinte_cadre=0xD8D2C4, marches=0):
        """Une porte de planches ferrée (`marches` descend du seuil) ; le jeu sait où elle est et l'ouvre quand le héros entre. `at` = milieu du seuil, sur le mur."""
        with self.repere(at, tour):
            y1 = h - l / 2 if arche else h
            arc = [(-l / 2, 0), (l / 2, 0), (l / 2, y1)] + ([(l / 2 * math.cos(a), y1 + l / 2 * math.sin(a)) for a in np.linspace(0, math.pi, 7)[1:-1]] if arche else []) + [(-l / 2, y1)]
            self.prisme(arc, 0.08, 'planche', teinte, (0, 0, 0.03))
            for y in (0.22, 0.68):
                self.pave(l * 0.86, 0.09, 0.05, 'fer', 0x3A3C42, (0, y1 * y, 0.075), biseau=0.015)
            self.tournage([(0.0, -0.05), (0.05, -0.02), (0.05, 0.02), (0, 0.05)], 'or', 0xB98A3A, 8, (l * 0.3, y1 * 0.45, 0.11))
            e = 0.17
            for s in (-1, 1):
                self.pave(e, y1, 0.24, cadre, teinte_cadre, (s * (l / 2 + e / 2), 0, 0.05), biseau=0.03)
            if arche:
                for a in np.linspace(0, 180, 6)[:-1] + 18:
                    self._voussoir(l / 2, e, a, y1, cadre, teinte_cadre)
            else:
                self.pave(l + e * 2.6, e * 1.3, 0.3, cadre, teinte_cadre, (0, y1, 0.06), biseau=0.03)
            for m in range(marches):
                self.pave(l + e * 2 + 0.3 * m, 0.13, 0.4, 'taille', 0xBDB8AC, (0, -0.13 * (m + 1) + 0.02, 0.25 + 0.3 * m), biseau=0.03)
            m = self.pile[-1]
            c = m[:3, :3] @ [0, 0, 1]
            self.portes.append([*(m @ [0, 0, 0.1, 1])[:3], l * np.linalg.norm(m[:3, 0]), h * np.linalg.norm(m[:3, 1]), math.atan2(c[0], c[2])])
        return self

    def cheminee(self, h, at, l=0.55, matiere='moellon', teinte=0xD8D0C4):
        """Une souche de cheminée ; la fumée en sort."""
        x, y, z = at
        self.pave(l, h, l, matiere, teinte, at, biseau=0.05)
        self.pave(l * 1.3, 0.14, l * 1.3, 'taille', 0xC8C2B6, (x, y + h - 0.1, z), biseau=0.03)
        for s in (-1, 1):
            self.cylindre(l * 0.15, 0.25, 'uni', 0xA85A38, at=(x + s * l * 0.24, y + h, z), n=8)
        self.fumees.append((self.pile[-1] @ [x, y + h + 0.3, z, 1])[:3])
        return self

    def mobile(self, nom, at, axe='z', vitesse=0.0):
        """Accroche ici une pièce articulée : un autre `Ouvrage` (nommé `nom`, son origine sur l'axe) qui tourne à `vitesse`
        tours par seconde autour de `axe`. Vitesse 0 : un couvercle, que le jeu lève quand on l'ouvre."""
        x, y, z = (self.pile[-1] @ [*at, 1])[:3]
        self.mobiles.append([nom, round(float(x), 3), round(float(y), 3), round(float(z), 3), axe, vitesse])
        return self

    def lanterne(self, at, ech=1.0):
        """Une lanterne de fer suspendue par le haut."""
        with self.repere(at, 0, ech):
            self.pave(0.17, 0.24, 0.17, 'uni', 0xFFD9A0, (0, -0.4, 0), eclat=1.0, biseau=0.02)
            self.tournage([(0.17, 0), (0.0, 0.16)], 'fer', 0x33353B, 4, (0, -0.17, 0), 45, vif=10)
            self.pave(0.24, 0.05, 0.24, 'fer', 0x33353B, (0, -0.44, 0), biseau=0.01)
            for x in (-1, 1):
                for z in (-1, 1):
                    self.pave(0.025, 0.26, 0.025, 'fer', 0x33353B, (x * 0.095, -0.41, z * 0.095), biseau=0.005)
            self.foyers.append((self.pile[-1] @ [0, 0, 0, 1])[:3])
        return self

    def toit(self, l, p, h, at, tour=0, matiere='tuile', teinte=0xFFFFFF, debord=0.35, rive=0.35, ep=0.16, creux=0.06, retrousse=0.12, faitage='taille', teinte_faitage=0xB9A68C, nu=8, nv=5):
        """Un toit à deux pans, faîte le long de x, posé sur des murs de l × p. `creux` : la charpente qui ploie, `retrousse` : le bas qui se relève."""
        L, D = l + rive * 2, p / 2 + debord
        pente = h / (p / 2)
        long = math.hypot(D, D * pente)
        with self.repere(at, tour):
            for s in (-1, 1):
                def f(u, v, s=s):
                    x = (u - 0.5) * L
                    z = v * D
                    y = h - z * pente + retrousse * max(0, v - 0.72) ** 2 * 12 * D * 0.35
                    return (x if s > 0 else -x, y - creux * (1 - (2 * u - 1) ** 2) + ep, z * s)
                if self.fin and matiere in ECAILLES:
                    self.nappe(f, matiere, hexa(teinte) * 0.6, nu, nv, ep, L, long)
                    self.couvrir(f, matiere, teinte, L, long, s)
                else:
                    self.nappe(f, matiere, teinte, nu, nv, ep, L, long)
            n = max(3, round(L / 0.42))
            for i in range(n):
                u = (i + 0.5) / n
                self.pave(L / n * 1.08, 0.15, 0.32, faitage, teinte_faitage, ((u - 0.5) * L, h + ep - 0.06 - creux * (1 - (2 * u - 1) ** 2) + (0.012 if i % 2 else 0), 0), biseau=0.05)
        return self

    def couvrir(self, f, matiere, teinte, L, long, cote=1, rangs=None, reste=lambda v: 1.0):
        """Pose les ardoises une à une sur la nappe f(u, v), du bas vers le faîte ; aucune n'est tout à fait à sa place. 8 triangles l'une."""
        etoffe, moyenne, l, h, e = ECAILLES[matiere]
        ton = hexa(teinte) * np.array(moyenne) / MOYENNES[etoffe] * GAINS[matiere] / GAINS[etoffe]
        g, pas = self.hasard, MATIERES[etoffe][1]
        n = rangs or max(3, round(long / h))
        P, N, U, I, T, W = [], [], [], [], [], []
        V = lambda u, v: np.array(f(min(1, max(0, u)), min(1, max(0, v))), float)
        for j in range(n):
            v0, v1 = max(0.0, (j - 0.12) / n), (j + 1.06) / n
            m = max(3, round(L * reste((j + 0.5) / n) / l))
            for i in range(-1 if j % 2 else 0, m):
                a, b = (i + (0.5 if j % 2 else 0)) / m, (i + 1 + (0.5 if j % 2 else 0)) / m
                a, b = max(a, 0) + 0.02 / m * g.uniform(0.4, 2), min(b, 1) - 0.02 / m * g.uniform(0.4, 2)
                if b - a < 0.25 / m:
                    continue
                bas = v1 + g.uniform(-0.09, 0.09) / n
                A, B, C, D = V(a, v0), V(b, v0), V(b, min(bas, 1.0)), V(a, min(bas, 1.0))
                nn = np.cross(D - A, B - A)
                nn = unit(nn)
                if nn[1] < 0:
                    nn = -nn
                sort = (C + D - A - B) / 2 * max(0.0, bas - 1.0) / max(bas - v0, 1e-6)
                C, D = C + sort, D + sort
                h1, r = e * g.uniform(0.8, 1.5), g.uniform(-0.25, 0.25) * e
                A, B, C, D = A + nn * 0.004, B + nn * 0.004, C + nn * (h1 + r), D + nn * (h1 - r)
                bas_n = unit((C + D - A - B) * [1, 1, 1])
                fl = unit(B - A)
                c = ton * g.uniform(0.74, 1.28) * (g.uniform(0.94, 1.06, 3))
                x0, y0 = g.uniform(0, 4, 2)
                lu, lv = np.linalg.norm(B - A) / pas, np.linalg.norm(D - A) / pas
                o = len(P)
                P += [A, B, C, D, D, C, C - nn * h1 * 1.1, D - nn * h1 * 1.1, A, D, D - nn * h1, A - nn * 0.03, B, C, C - nn * h1, B - nn * 0.03]
                N += [nn] * 4 + [unit(bas_n + nn * 0.4)] * 4 + [-fl] * 4 + [fl] * 4
                U += [(x0, y0), (x0 + lu, y0), (x0 + lu, y0 + lv), (x0, y0 + lv)] + [(x0, y0), (x0 + lu, y0), (x0 + lu, y0 + 0.02), (x0, y0 + 0.02)] * 3
                W += [0.72, 0.72, 1.12, 1.12] + [1.5, 1.5, 0.9, 0.9] + [0.8] * 8
                T += [c] * 16
                sens = np.cross(B - A, C - A) @ nn > 0
                for q in range(4):
                    k0 = o + q * 4
                    t = [(k0, k0 + 1, k0 + 2), (k0, k0 + 2, k0 + 3)]
                    G = np.cross(np.array(P[k0 + 1]) - P[k0], np.array(P[k0 + 2]) - P[k0]) @ N[k0] > 0
                    I += t if G else [x[::-1] for x in t]
        return self.ajouter(P, N, U, I, etoffe, np.array(T, np.float32), usure=W)

    def auvent(self, l, p, at, tour=0, teintes=(0xB03A2E, 0xE9DCC0), bandes=6, chute=0.45, poteaux=0.0):
        """Une toile rayée tendue devant un mur (at = milieu du bord haut, contre le mur), qui bat au vent. `poteaux` : leur hauteur, 0 sans."""
        with self.repere(at, tour):
            for i in range(bandes):
                x0 = (i / bandes - 0.5) * l
                f = lambda u, v, x0=x0: (x0 + u * l / bandes, -chute * v - 0.09 * math.sin(v * math.pi), p * v)
                self.nappe(f, 'etoffe', teintes[i % len(teintes)], 1, 4, 0.02, l / bandes, p, souple=lambda u, v: 0.25 * v * v)
                self.pave(l / bandes * 0.96, 0.16, 0.03, 'etoffe', teintes[i % len(teintes)], (x0 + l / bandes / 2, -chute - 0.15, p), biseau=0)
            if poteaux:
                for s in (-1, 1):
                    self.pave(0.12, poteaux, 0.12, 'bois_sombre', at=(s * (l / 2 - 0.1), -chute - poteaux, p - 0.08), biseau=0.03)
        return self

    def lucarne(self, l, h, at, tour=0, matiere='ardoise', teinte=0xFFFFFF, mur='enduit', teinte_mur=0xF1E4CB, prof=1.3):
        """Une lucarne à deux pans avec sa fenêtre ; at = milieu du bas de sa façade, elle s'enfonce de `prof` dans le toit."""
        with self.repere(at, tour):
            self.pave(l, h, prof, mur, teinte_mur, (0, 0, -prof / 2), biseau=0.02)
            self.pignon(l, l * 0.5, (0, h, -0.12), 0, mur, teinte_mur, 0.24)
            self.fenetre(l * 0.46, h * 0.82, (0, h * 0.16, 0.0), cadre='bois_sombre', arche=False)
            with self.repere((0, h, -prof / 2 + 0.12), 90):
                self.toit(prof, l, l * 0.5, (0, 0, 0), 0, matiere, teinte, 0.16, 0.14, 0.09, 0, 0.05, nu=3, nv=3)
        return self

    def enseigne(self, at, tour=0, teinte=0xC9A25E, motif=OR):
        """Une enseigne de bois qui pend à une potence ferrée, perpendiculaire au mur (at = au mur, en haut)."""
        with self.repere(at, tour):
            self.pave(0.07, 0.07, 0.95, 'fer', 0x3A3C42, (0, 0, 0.47), biseau=0.01)
            self.tube([(0, -0.45, 0.02), (0, -0.2, 0.25), (0, 0.0, 0.6)], 0.025, 'fer', 0x3A3C42, 5)
            self.pave(0.07, 0.5, 0.62, 'planche', teinte, (0, -0.62, 0.55), biseau=0.02)
            for s in (-1, 1):
                self.cylindre(0.15, 0.03, 'or', motif, at=(s * 0.035 + (0 if s > 0 else -0.03), -0.37, 0.55), tour=(0, 0, -90), n=12)
                self.tube([(0, -0.12, 0.55 + s * 0.2), (0, 0.02, 0.55 + s * 0.2)], 0.012, 'fer', 0x3A3C42, 4)
        return self

    def dalles(self, rx, rz, at=(0, 0, 0), teinte=0xB9B2A2, nombre=26):
        """Un parvis de grosses dalles irrégulières, en ellipse, qui assoit l'ouvrage sur le sol."""
        g = self.hasard
        for i in range(nombre):
            r = math.sqrt((i + 0.5) / nombre)
            a = i * 2.39996
            c = g.uniform(0.85, 1.15)
            k = g.uniform(0.8, 1.15) * math.sqrt(rx * rz / nombre) * 1.65
            self.pave(k, 0.14, k * g.uniform(0.7, 1.0), 'taille', hexa(teinte) * c, (at[0] + math.cos(a) * r * rx, at[1] - 0.07 + g.uniform(0, 0.03), at[2] + math.sin(a) * r * rz), g.uniform(0, 90), biseau=0.04)
        return self

    def pignon(self, p, h, at, tour=0, matiere='enduit', teinte=0xFFFFFF, ep=0.3, pans=None):
        """Le triangle de mur sous un toit à deux pans : large de `p`, haut de `h`."""
        return self.prisme([(-p / 2, 0), (p / 2, 0), (0, h)], ep, matiere, teinte, at, tour)

    def colombage(self, l, h, at, tour=0, travees=2, croix=True, teinte=0xFFFFFF, matiere='bois_sombre', e=0.16):
        """Des poutres apparentes sur un pan de mur l × h (at = milieu du bas)."""
        with self.repere(at, tour):
            for y in (0, h - e):
                self.pave(l, e, 0.09, matiere, teinte, (0, y, 0.03), biseau=0.02)
            for i in range(travees + 1):
                self.pave(e, h, 0.1, matiere, teinte, ((i / travees - 0.5) * (l - e), 0, 0.03), biseau=0.02)
            if croix:
                w = (l - e) / travees
                d = math.hypot(w - e, h - 2 * e)
                a = math.degrees(math.atan2(h - 2 * e, w - e))
                for i in range(travees):
                    s = 1 if i % 2 else -1
                    c = ((i + 0.5) / travees - 0.5) * (l - e)
                    self.pave(d, e * 0.8, 0.07, matiere, teinte, (c - s * 0 + math.sin(math.radians(a * s)) * e * 0.4, h / 2 - math.cos(math.radians(a)) * e * 0.4, 0.03), (0, 0, a * s), biseau=0.02)
        return self

    def tour(self, r, h, matiere='moellon', teinte=0xFFFFFF, at=(0, 0, 0), n=18, fruit=0.08, couronne='creneaux', toit=None, teinte_toit=0xFFFFFF, haut_toit=None, base=True, chaine='taille', teinte_chaine=0xD3CDC0):
        """Une tour ronde : empattement, bandeau, encorbellement crénelé (`couronne='creneaux'`), et un toit en poivrière si `toit` nomme une matière."""
        with self.repere(at):
            r1 = r * (1 - fruit)
            self.tournage(([(r * 1.16, 0), (r * 1.12, h * 0.05), (r, h * 0.11)] if base else [(r, 0)]) + [(r1, h)], matiere, teinte, n, vif=50)
            self.tournage([(r1 * 1.0, h * 0.62), (r1 * 1.08 + 0.02, h * 0.625), (r1 * 1.08 + 0.02, h * 0.65), (r1, h * 0.655)], chaine, teinte_chaine, n)
            R = r1 * 1.22
            y = h
            if couronne:
                k = max(8, round(2 * math.pi * R / 0.5))
                for i in range(k):
                    a = 360 / k * i
                    self.pave(0.18, 0.34, R - r1 + 0.12, chaine, teinte_chaine, (math.sin(math.radians(a)) * (r1 + R) / 2, h - 0.32, math.cos(math.radians(a)) * (r1 + R) / 2), a, biseau=0.04)
                self.tournage([(r1, h), (R, h), (R, h + 0.42), (R - 0.16, h + 0.42), (R - 0.16, h + 0.1), (0, h + 0.1)], matiere, teinte, n)
                if couronne == 'creneaux':
                    k = max(6, round(2 * math.pi * R / 0.95))
                    for i in range(k):
                        a = 360 / k * i
                        self.pave(2 * math.pi * R / k * 0.55, 0.42, 0.2, matiere, teinte, (math.sin(math.radians(a)) * (R - 0.1), h + 0.42, math.cos(math.radians(a)) * (R - 0.1)), a, biseau=0.04)
                    y = h + 0.5
            if toit:
                Rt = (R if couronne else r1) * (0.96 if couronne == 'creneaux' else 1.22)
                H = haut_toit or Rt * 2.1
                y0 = y if couronne == 'creneaux' else h + (0.42 if couronne else 0)
                if couronne == 'creneaux':
                    self.tournage([(R * 0.72, h + 0.1), (R * 0.72, y0 + 0.2)], matiere, teinte, n)
                self.poivriere(Rt, H, (0, y0, 0), toit, teinte_toit, n)
        return self

    def poivriere(self, r, h, at, matiere='ardoise', teinte=0xFFFFFF, n=18, epi=True, cotes=None):
        """Un toit en cône, évasé au bas, avec son épi. `cotes=4` en fait un pavillon carré."""
        k = cotes or n
        if self.fin and matiere in ECAILLES and cotes != 4:
            pr = np.array([(r * 1.02, -0.01), (r * 0.8, h * 0.13), (r * 0.42, h * 0.52), (r * 0.03, h)])
            lon = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pr, axis=0), axis=1))])
            def f(u, v):
                x = (1 - v) * lon[-1]
                q, y = np.interp(x, lon, pr[:, 0]), np.interp(x, lon, pr[:, 1])
                return (q * math.sin(2 * math.pi * u), y, q * math.cos(2 * math.pi * u))
            with self.repere(at):
                self.couvrir(f, matiere, teinte, 2 * math.pi * r, lon[-1], reste=lambda v: max(0.16, f(0, v)[2] / r))
            teinte = hexa(teinte) * 0.6
        self.tournage([(r * 0.9, -0.02), (r, 0), (r * 0.8, h * 0.13), (r * 0.42, h * 0.52), (r * 0.03, h)], matiere, teinte, k, at, 45 if cotes == 4 else 0, vif=60 if not cotes else 5, repete=max(3, round(2 * math.pi * r / 2.6)))
        if epi:
            x, y, z = at
            self.tournage([(0.0, -0.1), (0.07, 0), (0.05, 0.12), (0.11, 0.2), (0.03, 0.32), (0.0, 0.75)], 'or', OR, 8, (x, y + h - 0.06, z))
        return self

    def rempart(self, l, h, at=(0, 0, 0), tour=0, ep=0.7, matiere='moellon', teinte=0xFFFFFF, creneaux=True):
        """Un pan de muraille crénelée, long de l selon x."""
        with self.repere(at, tour):
            self.pave(l, h, ep, matiere, teinte, biseau=0.05)
            self.pave(l, 0.14, ep + 0.18, 'taille', 0xC9C3B6, (0, h - 0.1, 0), biseau=0.04)
            if creneaux:
                k = max(2, round(l / 0.95))
                for i in range(k):
                    self.pave(l / k * 0.55, 0.48, 0.22, matiere, teinte, ((i + 0.5) / k * l - l / 2, h, ep / 2 - 0.05), biseau=0.04)
                self.pave(l, 0.2, 0.2, matiere, teinte, (0, h, ep / 2 - 0.05), biseau=0.03)
        return self

    def banniere(self, l, h, at, tour=0, teinte=0xA52330, galon=OR, pointe=True, vent=0.6):
        """Une bannière pendue par le haut (at = milieu du haut), qui bouge au vent, avec sa hampe et son galon."""
        with self.repere(at, tour):
            bas = lambda u: 1 - (0.2 * abs(2 * u - 1) if pointe else 0)
            f = lambda u, v: ((u - 0.5) * l, -v * h * bas(u), 0.05 + 0.05 * math.sin(v * 4 + u * 5) * v)
            self.nappe(f, 'etoffe', teinte, 5, 6, 0.012, l, h, souple=lambda u, v: v * vent)
            g = lambda u, v: ((u - 0.5) * l * 0.42, -h * (0.22 + 0.36 * v), 0.075 + 0.05 * math.sin((0.22 + 0.36 * v) * 4 + (0.5 + (u - 0.5) * 0.42) * 5) * (0.22 + 0.36 * v))
            self.nappe(g, 'or', galon, 2, 2, 0, 1, 1, souple=lambda u, v: (0.22 + 0.36 * v) * vent)
            self.pave(l * 1.15, 0.06, 0.06, 'bois_sombre', at=(0, 0, 0.03), biseau=0.02)
            for s in (-1, 1):
                self.tournage([(0, -0.07), (0.06, 0), (0, 0.07)], 'or', OR, 6, (s * l * 0.6, 0.03, 0.03))
        return self

    def bassin(self, r, at, teinte=0x35B4AE, rz=None, n=24, eclat=0.3):
        """Une nappe d'eau calme, ronde ou ovale : l'eau posée à plat ondule, l'eau en pente ruisselle."""
        rz = rz or r
        a = np.linspace(0, 2 * math.pi, n, endpoint=False)
        P = [(0, 0, 0)] + [(math.cos(t) * r, 0, math.sin(t) * rz) for t in a]
        return self.ajouter(P, [(0, 1, 0)] * (n + 1), [(x, z) for x, _, z in P], [(0, (i + 1) % n + 1, i + 1) for i in range(n)], 'eau', teinte, eclat, at)

    def tonneau(self, at, h=0.8, teinte=0xB98A58, tour=0):
        with self.repere(at, tour):
            r = h * 0.36
            self.tournage([(0, 0), (r * 0.8, 0), (r, h * 0.33), (r, h * 0.67), (r * 0.8, h), (r * 0.72, h - 0.04), (0, h - 0.04)], 'planche', teinte, 12, vif=40, repete=2)
            for y, k in ((0.16, 0.92), (0.84, 0.92)):
                self.tournage([(r * k, h * (y - 0.05)), (r * (k + 0.05), h * (y - 0.05)), (r * (k + 0.05), h * (y + 0.05)), (r * k, h * (y + 0.05))], 'fer', 0x4A4C52, 12)
        return self

    def caisse(self, at, c=0.7, tour=0, teinte=0xFFFFFF):
        return self.piece('Prop_Crate', at, tour, c / 1.08, teinte)

    def sac(self, at, h=0.5, teinte=0xCDB58A, tour=0):
        return self.tournage([(0, 0), (h * 0.36, 0.01), (h * 0.46, h * 0.28), (h * 0.36, h * 0.66), (h * 0.13, h * 0.8), (h * 0.2, h), (0, h * 0.94)], 'etoffe', teinte, 9, at, tour, vif=80)

    def grume(self, l, r, at, tour=0, teinte=0xFFFFFF, n=9):
        """Un tronc couché le long de x, coupe claire aux deux bouts."""
        with self.repere(at, tour):
            self.tube([(-l / 2, 0, 0), (0, 0, 0), (l / 2, 0, 0)], r, 'ecorce', teinte, n)
            for s in (-1, 1):
                self.tournage([(0, 0), (r * 0.93, 0)][::-1], 'bois', 0xF6DDB0, n, (s * (l / 2 + 0.012), 0, 0), (0, 0, -90 * s), repete=1)
        return self

    def buisson(self, at, r=0.4, teinte=0x5E8636, motif=1):
        x, y, z = at
        return self.feuillage(r, r * 0.8, r, max(14, int(60 * r)), r * 0.9, teinte, motif, (x, y + r * 0.55, z))

    # ── finition ─────────────────────────────────────────────────────────────

    def finir(self, mousse=0.35, crasse=0.35, ao=1.0, rayons=40, decoupe=1.5, portee=2.2, budget=None):
        if self.fin:
            rayons, decoupe, budget = 144, min(decoupe, 1.5) * 0.52, budget and budget * 4
        lot = lambda k: np.concatenate([x[k] for x in self.lots])
        base = np.cumsum([0] + [len(x['p']) for x in self.lots])
        P, N, U, C, T, E, M, S = (lot(k) for k in ('p', 'n', 'uv', 'c', 't', 'e', 'm', 's'))
        I = np.concatenate([x['i'] + b for x, b in zip(self.lots, base)])
        Fe = np.concatenate([np.full(len(x['p']), x.get('f', False)) for x in self.lots])
        A = np.column_stack([P, N, U, C, T, E, M, S, Fe])
        A, I = decouper(A, I, decoupe)
        P, N = A[:, :3], unit(A[:, 3:6])
        feuille = A[:, 15] > 0.5
        ombre = occlusion(P, N, I, rayons, portee) if ao else np.ones(len(P))
        o = 1 - (1 - ombre) * ao * np.where(feuille, 0.6, 0.92)
        col = A[:, 9:12] * np.column_stack([o, o ** 1.08, o ** 1.12])
        # la crasse monte du sol, la mousse descend du ciel
        bas = np.clip(1 - P[:, 1] / 0.9, 0, 1) ** 2 * crasse * (A[:, 8] != 16)
        col *= 1 - bas[:, None] * [0.38, 0.42, 0.52]
        c = A[:, 8]
        dessus = np.isin(c, [0, 1, 2, 5, 6, 7, 9, 14]) * np.clip(N[:, 1] * 1.4 - 0.15, 0, 1)
        g = np.sin(P[:, 0] * 2.1 + 1.7 * np.sin(P[:, 2] * 1.3)) * np.sin(P[:, 2] * 2.7 + P[:, 1]) * 0.5 + 0.5
        v = (dessus * np.clip(g * 1.7 - 0.45 + (1 - ombre) * 0.6, 0, 1) * np.clip(mousse * np.where(c == 9, 1.7, 1.0), 0, 1))[:, None]
        col = col * (1 - v) + np.array([0.42, 0.62, 0.13]) * (0.5 + 0.7 * o[:, None]) * v
        # les couleurs dépassent parfois 1 : on garde de la réserve (le jeu multiplie par 2)
        octets = np.clip(np.sqrt(np.clip(col, 0, 4) / 4) * 255, 0, 255).astype(np.uint8)
        q = np.abs(P).max()
        som = np.zeros(len(P), dtype=[('p', '<i2', 4), ('n', 'i1', 4), ('u', '<i2', 2), ('c', 'u1', 4), ('t', 'u1', 4)])
        som['p'][:, :3] = np.round(P / q * 32767)
        som['n'][:, :3] = np.round(N * 127)
        som['u'] = np.clip(np.round(A[:, 6:8] * 2048), -32768, 32767)
        som['c'] = np.column_stack([A[:, 8], np.clip(A[:, 12], 0, 1) * 255, np.clip(A[:, 13], 0, 1) * 255, np.clip(A[:, 14], 0, 1) * 255])
        som['t'][:, :3] = octets
        som, I = souder(som, I)
        SORTIE.mkdir(parents=True, exist_ok=True)
        octets = ranger(som, I, q)
        (SORTIE / f'{self.nom}.bin').write_bytes(octets)
        mn, mx = P.min(0), P.max(0)
        r = lambda v: [round(float(x), 3) for x in v]
        fiche = dict(tri=len(I), v=f'{zlib.crc32(octets):08x}', boite=r([*mn, *mx]))
        if len(self.portes):
            fiche['portes'] = [r(x) for x in self.portes]
        if len(self.fumees):
            fiche['fumees'] = [r(x) for x in self.fumees]
        if len(self.foyers):
            fiche['foyers'] = [r(x) for x in self.foyers]
        if self.mobiles:
            fiche['mobiles'] = self.mobiles
        inscrire(self.nom, fiche)
        t = len(I)
        print(f'{self.nom:24} {t:6} triangles  {len(som):6} sommets  {len(octets) // 1024} Ko' + (f'  ⚠ dépasse le budget de {budget}' if budget and t > budget else ''))
        return self


def icosphere(n):
    t = (1 + 5 ** 0.5) / 2
    P = [unit(np.array(v, float)) for v in [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]]
    I = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    for _ in range(n):
        vu, J = {}, []
        def mil(a, b):
            k = (min(a, b), max(a, b))
            if k not in vu:
                vu[k] = len(P)
                P.append(unit(P[a] + P[b]))
            return vu[k]
        for a, b, c in I:
            x, y, z = mil(a, b), mil(b, c), mil(c, a)
            J += [(a, x, z), (b, y, x), (c, z, y), (x, y, z)]
        I = J
    return np.array(P), np.array(I)


# ce que gagne une arête usée : le métal poli brille, la pierre blanchit, le bois s'éclaircit
USURES = {'or': 0.55, 'fer': 0.75, 'uni': 0.22, 'etoffe': 0.15, 'roche': 0.3, 'taille': 0.34, 'verre': 0.0, 'eau': 0.0, 'chaume': 0.2}


def arrondir(pr, vif, usure):
    """Double chaque arête vive d'un profil d'un petit congé, plus clair : la rondeur se lit même de loin."""
    P, W = [pr[0]], [1.0]
    for i in range(1, len(pr) - 1):
        a, b = pr[i - 1] - pr[i], pr[i + 1] - pr[i]
        la, lb = np.linalg.norm(a), np.linalg.norm(b)
        angle = 180 - math.degrees(math.acos(np.clip(a @ b / max(la * lb, 1e-9), -1, 1)))
        c = min(0.035, la * 0.22, lb * 0.22)
        if angle < max(vif, 30) or c < 0.004 or pr[i][0] < 1e-6:
            P.append(pr[i])
            W.append(1.0)
            continue
        dehors = a[0] * b[1] - a[1] * b[0] < 0
        w = 1 + usure if dehors else 0.82
        for q in (pr[i] + a / la * c, pr[i] + b / lb * c):
            P.append(q)
            W.append(w)
    return np.array(P + [pr[-1]]), np.array(W + [1.0])


def eroder(P, I):
    """Un caillou de quelques pans devient une vraie pierre : chaque triangle en fait quatre ou seize, un peu bosselés, sans perdre ses arêtes."""
    plans = unit(np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]))
    taille = np.ptp(P, axis=0).max()
    fois = 2 if taille > 2.6 else 1
    for _ in range(fois):
        P, vu, J = list(P), {}, []
        def mil(a, b):
            k = (min(a, b), max(a, b))
            if k not in vu:
                vu[k] = len(P)
                P.append((P[a] + P[b]) / 2)
            return vu[k]
        for a, b, c in I:
            x, y, z = mil(a, b), mil(b, c), mil(c, a)
            J += [(a, x, z), (x, b, y), (z, y, c), (x, y, z)]
        P, I, plans = np.array(P), np.array(J), np.repeat(plans, 4, 0)
    q = P / taille
    onde = lambda k, d: np.column_stack([np.sin(q @ np.roll([k, k * 0.7, -k * 1.3], j) + j * 2 + d) * np.sin(q @ np.roll([-k * 0.6, k * 1.1, k], j) + d) for j in range(3)])
    return P + (onde(11, 0.4) * 0.016 + onde(27, 1.7) * 0.008) * taille, I, plans


def affiner(f, nu, nv):
    """Deux fois plus de mailles là où la nappe tourne ; une nappe posée sur des points comptés garde les siens."""
    p = lambda u, v: np.array(f(u, v), float)
    def courbe(g, n):
        ecart = 0.0
        for q in (0.12, 0.5, 0.88):
            for j in range(n):
                a, m, b = g(j / n, q), g((j + 0.5) / n, q), g((j + 1) / n, q)
                if n > 1 and np.linalg.norm(b - a) > 1e-6 and min(np.linalg.norm(m - a), np.linalg.norm(m - b)) < 1e-9:
                    return 0.0  # des paliers : entre deux points, rien
                ecart = max(ecart, np.linalg.norm(m - (a + b) / 2))
        return ecart
    return nu * (2 if courbe(p, nu) > 0.006 else 1), nv * (2 if courbe(lambda v, u: p(u, v), nv) > 0.006 else 1)


def lisser(points, rayon, n):
    """Une ligne brisée devient une courbe qui passe par les mêmes points, et le tuyau gagne des pans."""
    q = np.array(points, float)
    r = np.full(len(q), rayon, float) if isinstance(rayon, (int, float)) else np.array(rayon, float)
    n = n if n < 4 else min(max(n, 16), round(n * 1.7))
    if len(q) < 3:
        return q, r, n
    d = unit(np.diff(q, axis=0))
    if (np.einsum('ij,ij->i', d[1:], d[:-1]) > 0.995).all():
        return q, r, n
    Q, R = [], []
    for i in range(len(q) - 1):
        a, b, c, e = q[max(i - 1, 0)], q[i], q[i + 1], q[min(i + 2, len(q) - 1)]
        for t in (0.0, 0.5):
            Q.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - e) * t * t + (3 * b - a - 3 * c + e) * t ** 3))
            R.append(r[i] + (r[i + 1] - r[i]) * t)
    return np.array(Q + [q[-1]]), np.array(R + [r[-1]]), n


def decouper(A, I, long):
    """Coupe les arêtes trop longues : l'ombre des creux se pose sur les sommets, il en faut assez."""
    if not long:
        return A, I
    for _ in range(4):
        P = A[:, :3]
        feuille = A[I[:, 0], 15] > 0.5
        lon = np.stack([np.linalg.norm(P[I[:, (k + 1) % 3]] - P[I[:, k]], axis=1) for k in range(3)], 1) > long
        lon[feuille] = False
        if not lon.any():
            break
        neuf, vu, J = [], {}, []
        def mil(a, b):
            k = (min(a, b), max(a, b))
            if k not in vu:
                vu[k] = len(A) + len(neuf)
                m = (A[a] + A[b]) / 2
                neuf.append(m)
            return vu[k]
        garde = I[~lon.any(1)]
        for (a, b, c), (x, y, z) in zip(I[lon.any(1)], lon[lon.any(1)]):
            # on tourne le triangle pour ramener ses arêtes longues à (ab), (ab, bc) ou (ab, bc, ca)
            while not (x and (y or not z)):
                a, b, c, x, y, z = b, c, a, y, z, x
            if x and y and z:
                p, q, r = mil(a, b), mil(b, c), mil(c, a)
                J += [(a, p, r), (p, b, q), (r, q, c), (p, q, r)]
            elif x and y:
                p, q = mil(a, b), mil(b, c)
                J += [(a, p, c), (p, q, c), (p, b, q)]
            else:
                p = mil(a, b)
                J += [(a, p, c), (p, b, c)]
        A = np.concatenate([A, np.array(neuf)])
        I = np.concatenate([garde, np.array(J, np.int64)])
    return A, I


def occlusion(P, N, I, rayons, portee):
    """L'ombre des creux, à chaque sommet : la part du ciel que cachent l'ouvrage et le sol."""
    q = float(np.abs(P[:, [0, 2]]).max()) * 3
    n = len(P)
    sonde = Rayons(np.concatenate([P, [(-q, 0, -q), (-q, 0, q), (q, 0, q), (q, 0, -q)]]), np.concatenate([I, [(n, n + 1, n + 2), (n, n + 2, n + 3)]]))
    k = (np.arange(rayons) + 0.5) / rayons
    a = np.arange(rayons) * 2.39996
    loc = np.column_stack([np.cos(a) * np.sqrt(k), np.sin(a) * np.sqrt(k), np.sqrt(1 - k)])
    # un sommet partagé par la même position et la même normale n'est calculé qu'une fois
    _, un, inv = np.unique(np.round(np.column_stack([P * 200, N * 8])).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    nn = N[un]
    t = unit(np.cross(nn, np.where(np.abs(nn[:, 1:2]) < 0.9, [[0.0, 1, 0]], [[1.0, 0, 0]])))
    b = np.cross(nn, t)
    s = np.zeros(len(un))
    for x, y, z in loc:
        h = sonde.toucher(P[un] + nn * 0.02, t * x + b * y + nn * z)
        s += np.where(h < portee, 1 - (np.clip(h, 0, portee) / portee) ** 0.8 * 0.75, 0)
    return np.clip(1 - s[inv.reshape(-1)] / rayons, 0.0, 1) ** 0.8 * 0.85 + 0.15


def souder(som, I):
    u, inv = np.unique(som, return_inverse=True)
    I = inv.reshape(-1)[I]
    I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]
    # l'ordre d'apparition : le cache de la carte graphique y gagne
    ordre = np.full(len(u), -1, np.int64)
    plat = I.reshape(-1)
    _, prem = np.unique(plat, return_index=True)
    vus = plat[np.sort(prem)]
    ordre[vus] = np.arange(len(vus))
    return u[vus], ordre[I]


def ranger(som, I, q):
    """Le fichier : un en-tête, puis des colonnes d'écarts d'un sommet au suivant, octets forts et faibles séparés, le tout en gzip.
    Trois fois plus léger que les sommets bruts ; `rendu/batisse.ts` fait le chemin inverse."""
    def ecarts(x):
        d = np.diff(x.astype(np.int32), axis=0, prepend=0)
        return (((d << 1) ^ (d >> 31)) & 0xFFFFFFFF).astype(np.uint32)
    corps = []
    for col in [som['p'][:, k] for k in range(3)] + [som['u'][:, k] for k in range(2)]:
        e = ecarts(col)
        corps += [(e & 255), (e >> 8) & 255, (e >> 16) & 255]
    for col in [som['n'][:, k] for k in range(3)] + [som['c'][:, k] for k in range(4)] + [som['t'][:, k] for k in range(3)]:
        corps.append(np.diff(col.astype(np.int32), prepend=0) & 255)
    e = ecarts(I.reshape(-1))
    corps += [(e & 255), (e >> 8) & 255, (e >> 16) & 255]
    brut = struct.pack('<IIf', len(som), I.size, q) + b''.join(c.astype(np.uint8).tobytes() for c in corps)
    return gzip.compress(brut, 9, mtime=0)


def inscrire(nom, fiche):
    """Une ligne par modèle dans batis.json ; un verrou, car plusieurs mains peuvent bâtir à la fois."""
    import fcntl
    import tempfile
    with open(Path(tempfile.gettempdir()) / ('batis' + str(FICHES).replace('/', '_') + '.verrou'), 'w') as v:
        fcntl.flock(v, fcntl.LOCK_EX)
        d = json.loads(FICHES.read_text()) if FICHES.exists() else {}
        d[nom] = fiche
        neuf = FICHES.with_suffix('.neuf')
        neuf.write_text('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(d[k])}' for k in sorted(d)) + '\n}\n')
        neuf.replace(FICHES)


def lire_gltf(f):
    d = json.loads(Path(f).read_text())
    bufs = [(Path(f).parent / b['uri']).read_bytes() for b in d['buffers']]
    def acc(i):
        a = d['accessors'][i]
        v = d['bufferViews'][a['bufferView']]
        t = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: 'u1'}[a['componentType']]
        n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        x = np.frombuffer(bufs[v['buffer']], t, a['count'] * n, v.get('byteOffset', 0) + a.get('byteOffset', 0))
        return x.reshape(-1, n) if n > 1 else x
    out = []
    def noeud(i, m):
        nd = d['nodes'][i]
        if 'matrix' in nd:
            m = m @ np.array(nd['matrix']).reshape(4, 4).T
        else:
            x, y, z, w = nd.get('rotation', (0, 0, 0, 1))
            R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
            q = np.eye(4)
            q[:3, :3] = R * np.array(nd.get('scale', (1, 1, 1)))
            q[:3, 3] = nd.get('translation', (0, 0, 0))
            m = m @ q
        if 'mesh' in nd:
            for p in d['meshes'][nd['mesh']]['primitives']:
                a = p['attributes']
                pos = acc(a['POSITION']) @ m[:3, :3].T + m[:3, 3]
                nor = unit(acc(a['NORMAL']) @ np.linalg.inv(m[:3, :3]))
                out.append((d['materials'][p['material']]['name'].replace('MI_', ''), pos, nor, acc(a['TEXCOORD_0']), acc(p['indices']).reshape(-1, 3)))
        for c in nd.get('children', []):
            noeud(c, m)
    for s in d['scenes'][0]['nodes']:
        noeud(s, np.eye(4))
    return out
