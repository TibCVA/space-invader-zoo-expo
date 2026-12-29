#!/usr/bin/env python3
"""Des peintures d'origine aux figures du jeu.

    python3 tools/figures.py [granit_t1 heros_ermitage …]

Repart des tableaux de 1024 points (docs/reference/creatures/renders) et rend, pour chacun :
  creatures/<nom>.webp         le dessin seul, sans poussière ni gravats, bord franc, couleur prolongée
                               au-delà du bord, un peu d'éclat rendu aux ombres ;
  creatures/relief/<nom>.webp  rouge = profondeur, vert = épaisseur (ce que lit RELIEF dans modeles.ts),
                               bleu = étoffe à teindre ou lueur propre, alpha = 1 dans la silhouette puis
                               de moins en moins en s'éloignant d'elle : le trait de contour se lit dedans ;
  src/rendu/anatomie.ts        les pieds, les hanches, l'encombrement : l'ombre, la marche, la visée.
Les dessins de la vague 4 (docs/reference/vague4, fond magenta) donnent <créature>_garde, _frappe, _chute et heros_<nom> ;
ceux de la vague 5 (docs/reference/vague5), les bêtes d'En-Bas.
Les contours des membres pris dans la poussière viennent de outils-3d/contours.py (docs/reference/creatures/contours),
les profondeurs de outils-3d/profondeurs.py (…/profondeurs). Ici, rien que PIL, numpy et scipy : tout se rejoue.
"""
import hashlib
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.signal import find_peaks

from figures_fiches import FIGURES

RACINE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SOURCES = f'{RACINE}/docs/reference/creatures'
IMAGES = f'{RACINE}/apps/client/public/img'
N = 1024
TAILLE, RELIEF = 640, 320
# marge autour du dessin et portée du champ de contour, en part de la toile
MARGE, PORTEE = 0.046, 0.044


def lisse(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lum(c):
    return c @ np.array([0.3, 0.59, 0.11])


def flou(x, s):
    return nd.gaussian_filter(x, (s, s, 0) if x.ndim == 3 else s)


def polygone(pts):
    im = Image.new('L', (N, N))
    ImageDraw.Draw(im).polygon([tuple(p) for p in pts], fill=255)
    return np.asarray(im) > 0


def rectangles(l):
    z = np.zeros((N, N), bool)
    for x0, y0, x1, y1 in l:
        z[y0:y1, x0:x1] = True
    return z


def lire(chemin, mode='RGBA'):
    return np.asarray(Image.open(chemin).convert(mode)).astype(np.float32) / 255


def prolonger(rgb, al, seuil=0.93, retrait=1):
    """La couleur du dedans déborde au-delà du bord : ni frange sombre, ni dorure sale."""
    dedans = nd.binary_erosion(al > seuil, iterations=retrait) if retrait else al > seuil
    if not dedans.any():
        return rgb
    d, i = nd.distance_transform_edt(~dedans, return_indices=True)
    plein = rgb[i[0], i[1]]
    doux = flou(plein, 1.6)
    loin = lisse(1.5, 5, d)[..., None]
    bord = plein * (1 - loin) + doux * loin
    # une volute translucide garde ses teintes ; seul le vrai bord les emprunte
    k = np.where((al > seuil) | ((al > 0.04) & (d > 4 + retrait)), 0, 1)[..., None]
    return rgb * (1 - k) + bord * k


def nettoyer(nom, a, fiche):
    rgb, al = a[..., :3].copy(), lisse(0.16, 0.86, a[..., 3])
    zones = rectangles(fiche['zones'])
    if fiche['zones']:
        prise = zones
        if 'fondu' in fiche:
            # les volutes ne s'éteignent pas toutes à la même hauteur
            alea = nd.gaussian_filter(np.random.default_rng(7).standard_normal((N, N)), (26, 5))
            prise = zones * lisse(0, fiche['fondu'], np.cumsum(zones, 0) + alea / alea.std() * fiche['fondu'] * 0.3)
        m = flou(lire(f'{SOURCES}/contours/{nom}.png', 'L'), 0.8)
        # la poussière déteint sur le trait de coupe : on rentre d'un point, la couleur du dedans fera le bord
        reste = 1 - prise * (1 - lisse(0.35, 0.65, m))
        al = al * reste if 'fondu' in fiche else np.minimum(al, reste)
        coupe = (prise > 0.95) & (nd.distance_transform_edt(m > 0.6) < 2.5)
        franc = (al > 0.9) & ~coupe
        i = nd.distance_transform_edt(~franc, return_distances=False, return_indices=True)
        k = (coupe * 0.85)[..., None]
        rgb = rgb * (1 - k) + rgb[i[0], i[1]] * k
    for p in fiche.get('ote', []):
        al = al * (1 - flou(polygone(p).astype(np.float32), 1))
    for (x0, y0, x1, y1), force in fiche.get('voile', []):
        z = np.zeros((N, N), np.float32)
        z[y0:y1, x0:x1] = 1
        z *= lisse(0.35, 0.6, lire(f'{SOURCES}/contours/{nom}.png', 'L'))
        al = np.maximum(al, z)
        rgb = rgb * (1 - z[..., None] * (1 - force))
    for pts, (dx, dy), sombre, (haut, bas) in fiche.get('greffes', []):
        m = polygone(pts) * al
        g, gm = np.roll(rgb, (dy, dx), (0, 1)), np.roll(m, (dy, dx), (0, 1))
        y = np.arange(N)[:, None]
        gm = gm * lisse(haut, bas, y)
        # ce qui est déjà peint devant reste devant : la greffe ne remplace que le membre perdu
        devant = polygone(fiche['devant']) * al if 'devant' in fiche else np.zeros_like(al)
        gm = gm * (1 - devant)
        rgb = rgb * (1 - gm[..., None]) + g * sombre * gm[..., None]
        al = np.maximum(al, gm)
    return rgb, morceaux(rgb, al, fiche)


def morceaux(rgb, al, fiche):
    """La plus grande pièce, et celles qu'on a voulu garder ; les petits trous se bouchent."""
    lab, n = nd.label(al > 0.3, np.ones((3, 3)))
    if n > 1:
        t = nd.sum_labels(np.ones_like(al), lab, range(1, n + 1))
        bons = {int(np.argmax(t)) + 1}
        z = rectangles(fiche.get('garde', []))
        for k in range(1, n + 1):
            if t[k - 1] > 6 and (lab == k)[z].sum() > 0.9 * t[k - 1]:
                bons.add(k)
        garde = np.isin(lab, list(bons))
        al = al * (nd.binary_dilation(garde, iterations=2) & (garde | (lab == 0)))
    trous, n = nd.label(~(al > 0.5))
    if n > 1:
        t = nd.sum_labels(np.ones_like(al), trous, range(1, n + 1))
        petits = np.isin(trous, [k for k in range(1, n + 1) if t[k - 1] < (12 if 'dessin' in fiche else 70)])
        al = np.maximum(al, flou(petits.astype(np.float32), 0.6))
        al[petits] = 1
    return al


def jour(rgb, al, cible=0.37):
    """De combien relever les ombres d'un tableau."""
    return np.clip(np.log(cible) / np.log(np.median(lum(rgb)[al > 0.9])), 0.66, 1)


def eclairer(rgb, al, g):
    """Les tableaux sont peints pour un fond noir : on rend du jour aux ombres sans toucher aux noirs ni aux ors."""
    L = lum(rgb)
    M = np.power(np.clip(L, 1e-4, 1), g)
    M = M * lisse(-0.02, 0.10, L) * 0.55 + M * 0.45
    # un peu de modelé en plus : ce que la réduction efface
    p = al + 1e-3
    moyen = flou(M * al, 9) / flou(p, 9)
    M = np.clip(M + (M - moyen) * 0.22, 0, 1)
    k = np.minimum(M / np.maximum(L, 1e-3), 3)[..., None]
    # les rouges et les ors sont déjà francs : les pousser autant les ferait crier
    vif = (rgb.max(-1, keepdims=True) - rgb.min(-1, keepdims=True)) / (rgb.max(-1, keepdims=True) + 0.05)
    c = rgb * (1 + (k - 1) * (1 - 0.55 * lisse(0.45, 0.85, vif)))
    l = lum(c)[..., None]
    c = l + (c - l) * (1.12 - 0.10 * vif)
    haut = c.max(-1, keepdims=True)
    return np.clip(np.where(haut > 0.9, c * (0.9 + 0.1 * np.tanh((haut - 0.9) / 0.1)) / np.maximum(haut, 1e-3), c), 0, 1)


def cadrer(al):
    """Le carré qui serre le dessin : les pieds toujours à la même hauteur."""
    ys, xs = np.where(al > 0.4)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    c = max(x1 - x0, y1 - y0) / (1 - 2 * MARGE)
    return (x0 + x1) / 2 - c / 2, y1 + MARGE * c - c, c


def accorder(rgb, al, fiche):
    """Une attitude se cadre pour elle-même ; `toile` dit de combien l'agrandir et l'avancer pour retrouver la figure de repos, dont elle prend le jour."""
    x0, y0, c = cadrer(al)
    base = FIGURES[fiche['comme']]
    Rgb, Al = tableau(fiche['comme'], base)
    X0, _, C = cadrer(Al)
    # même clarté moyenne qu'au repos une fois relevée, sinon la troupe clignoterait en frappant
    but = np.median(lum(Rgb)[Al > 0.9]) ** jour(Rgb, Al)
    s = fiche.get('echelle', 1)
    e, dx = c * s / C, ((x0 + c / 2) - (X0 + C / 2)) * s / C + fiche.get('avance', 0)
    return (x0, y0, c), [round(float(e), 3), round(float(-dx if base.get('miroir') else dx), 3)], np.log(but) / np.log(np.median(lum(rgb)[al > 0.9]))


def tailler(x, cadre, t):
    """Coupe et réduit : deux fois la taille voulue, puis la moyenne de quatre points."""
    x0, y0, c = cadre
    plans = [x[..., i] for i in range(x.shape[2])] if x.ndim == 3 else [x]
    boite = (x0, y0, x0 + c, y0 + c)
    r = [np.asarray(Image.fromarray(p.astype(np.float32)).transform((t * 2, t * 2), Image.Transform.EXTENT, boite, Image.Resampling.BICUBIC).resize((t, t), Image.Resampling.BOX)) for p in plans]
    return np.stack(r, -1) if x.ndim == 3 else r[0]


def affiner(al):
    """Hampes, cordes et fils ne font plus qu'un ou deux points : on leur rend du corps."""
    gros = nd.grey_opening(al, size=(4, 4))
    return np.clip(gros + (al - gros) * 1.9, 0, 1)


def etoffe(rgb, al, fiche):
    """Ce qui se teint : l'étoffe d'une couleur donnée ; les ors, le cuir et le fer n'en sont pas."""
    m = np.zeros((N, N), np.float32)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    for quoi, ou in fiche.get('teint', []):
        if quoi == 'rouge':
            w = lisse(0.5, 0.36, np.maximum(g, b) / (r + 1e-3)) * lisse(0.05, 0.11, r - g)
        elif quoi == 'cramoisi':
            # le rouge froid d'une cape, jamais le roux chaud d'une robe de bœuf ou d'un cuir
            w = lisse(0.55, 0.4, np.maximum(g, b) / (r + 1e-3)) * lisse(-0.03, 0.05, (b - g) / (r + 1e-3)) * lisse(0.05, 0.11, r - g)
        elif quoi == 'cape':
            # le rouge froid en donne le cœur ; de proche en proche, ses reflets chauds et ses plis noirs en sont aussi, jamais un alezan ni un cuir
            R, G, B = (flou(c, 1.6) for c in (r, g, b))
            coeur = (np.maximum(G, B) < 0.42 * R) & (B > G - 0.03 * R) & (R - G > 0.12)
            tiede = lisse(0.62, 0.46, np.maximum(G, B) / (R + 1e-3)) * lisse(0.2, 0.12, (G - B) / (R + 1e-3)) * lisse(0.035, 0.07, R - G)
            pans, n = nd.label(tiede > 0.3)
            grands = np.bincount(pans[coeur], minlength=n + 1) > np.maximum(60, 0.06 * np.bincount(pans.ravel(), minlength=n + 1))
            grands[0] = False
            w = tiede * flou(grands[pans].astype(np.float32), 0.8)
        elif quoi == 'violet':
            w = lisse(0.04, 0.1, b - g) * lisse(0.03, 0.1, r - g) * lisse(1.55, 1.3, r / (b + 1e-3))
        elif quoi == 'prune':
            # une cape violette, de proche en proche comme la rouge : ses reflets roses et ses plis noirs en sont, jamais un crin ni un cuir
            R, G, B = (flou(c, 1.6) for c in (r, g, b))
            coeur = (B > 1.35 * G) & (R > 1.1 * G) & (B > 0.62 * R) & (B - G > 0.07)
            tiede = lisse(1.02, 1.16, B / (G + 1e-3)) * lisse(1.0, 1.1, R / (G + 1e-3)) * lisse(0.42, 0.52, B / (R + 1e-3)) * lisse(0.012, 0.035, B - G)
            pans, n = nd.label(tiede > 0.3)
            grands = np.bincount(pans[coeur], minlength=n + 1) > np.maximum(60, 0.1 * np.bincount(pans.ravel(), minlength=n + 1))
            grands[0] = False
            w = tiede * flou(grands[pans].astype(np.float32), 0.8)
        elif quoi == 'sapin':
            # un vert franc, jamais le bleu-vert de l'eau
            w = lisse(1.0, 1.12, g / (r + 1e-3)) * lisse(1.12, 1.26, g / (b + 1e-3)) * lisse(0.02, 0.05, g - np.minimum(r, b))
        elif quoi == 'vert':
            w = lisse(0.97, 1.08, g / (r + 1e-3)) * lisse(0.9, 1.02, g / (b + 1e-3)) * lisse(0.008, 0.028, g - np.minimum(r, b))
        else:
            w = lisse(0.24, 0.14, r - b) * lisse(0.62, 0.5, r)
        m = np.maximum(m, w * (polygone(ou) if ou else 1))
    # le grain se referme : un pli noir au milieu d'une étoffe en est encore
    return np.clip(nd.grey_closing(flou(m, 0.7), size=(5, 5)), 0, 1) * (al > 0.3)


def lueur(rgb, al, quoi):
    """Flammes, sève et souffle : ce qui brille de soi-même, la nuit surtout."""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    if quoi == 'bleu':
        w = lisse(0.42, 0.8, b) * lisse(0.03, 0.14, b - r)
    elif quoi == 'braise':
        # les fentes rougeoient, la corne et la laine non
        w = lisse(0.5, 0.8, r) * lisse(0.3, 0.55, r - b) * lisse(0.12, 0.3, r - g)
    elif quoi == 'seve':
        # la lumière du minerai tire sur le vert ; la mousse, plus sombre, n'éclaire pas
        w = lisse(0.55, 0.85, g) * lisse(0.18, 0.4, g - b)
    else:
        w = lisse(0.55, 0.85, r) * lisse(0.28, 0.5, r - b) * lisse(0.45, 0.6, g)
    return flou(w, 0.8) * al


def contour(al):
    """1 dans la silhouette pleine, puis de moins en moins jusqu'à PORTEE : un seul trait, dehors, sans dents ni trous."""
    t = al.shape[0]
    s = al > 0.45
    # les jours minuscules (mailles, franges) ne méritent pas leur propre trait
    vides, n = nd.label(~s)
    petits = np.flatnonzero(np.bincount(vides.ravel(), minlength=n + 1) < 45)
    s |= np.isin(vides, petits[petits > 0])
    s = (flou(s.astype(np.float32), t * 0.0028) > 0.5) | (al > 0.6)
    # une fente trop étroite pour deux traits se remplit d'encre
    y, x = np.mgrid[-2:3, -2:3]
    s = ~nd.binary_opening(np.pad(~s, 4, constant_values=True), x * x + y * y <= 5)[4:-4, 4:-4]
    d = nd.distance_transform_edt(~s)
    return np.clip(1 - flou(d, 0.8) / (PORTEE * t), 0, 1)


def relief(nom, al, plan, t=RELIEF):
    """Quatre canaux dans une petite image : profondeur, épaisseur, étoffe ou lueur, champ de contour."""
    a = np.asarray(Image.fromarray(al).resize((t, t), Image.Resampling.BOX))
    m = a > 0.43
    f = f'{SOURCES}/profondeurs/{nom}.webp'
    q = np.asarray(Image.open(f).convert('L').resize((t, t), Image.Resampling.BICUBIC)).astype(np.float32) / 255 if os.path.exists(f) else np.full((t, t), 0.5, np.float32)
    dedans = nd.binary_erosion(m, iterations=2)
    q = flou(q[tuple(nd.distance_transform_edt(~dedans, return_distances=False, return_indices=True))], 0.8)
    e = flou(1 - np.exp(-nd.distance_transform_edt(m) / (t * 0.035)), 1.2)
    b = np.asarray(Image.fromarray(plan).resize((t, t), Image.Resampling.BOX))
    k = contour(a)
    # hors de portée du trait, l'image ne sert plus : tout y est plat, donc léger
    return np.dstack([q, e, b, np.round(k * 40) / 40])


def ecrire(x, chemin, **o):
    os.makedirs(os.path.dirname(chemin), exist_ok=True)
    Image.fromarray((np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8)).save(chemin, method=6, **o)
    return os.path.getsize(chemin)


def appuis(al, c):
    """Où une figure sans fiche de membres touche terre : les creux du bas de sa silhouette."""
    plein = nd.binary_opening(al > 0.5, iterations=3)
    bas = nd.gaussian_filter1d(np.where(plein.any(0), N - 1.0 - np.argmax(plein[::-1], 0), 0), 4)
    creux = find_peaks(np.pad(bas, 1), height=bas.max() - 0.1 * c, prominence=0.03 * c, distance=0.05 * c)[0] - 1
    return [(x, bas[x], 0.055 * c) for x in sorted(sorted(creux, key=lambda x: -bas[x])[:4])]


def anatomie(nom, rgb, al, plan, cadre, fiche):
    x0, y0, c = cadre
    miroir = fiche.get('miroir', False)
    X = lambda x: round(float((-1 if miroir else 1) * ((x - x0) / c - 0.5)), 3)
    Y = lambda y: round(float(1 - (y - y0) / c), 3)
    haut = np.percentile(np.where(al > 0.5)[0], 0.4)
    lin = np.where(rgb < 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    sorte = {'lueur': True} if 'lueur' in fiche else {'ton': round(float((lin @ np.array([0.55, 0.4, 0.05]))[plan > 0.7].mean()), 4)} if 'teint' in fiche else {}
    pose = {'appuis': [[X(x), Y(y), round(float(l) / c, 3)] for x, y, l in appuis(al, c)]} if 'comme' in fiche and not nom.endswith('_chute') else {}
    return {
        'haut': Y(haut),
        'membres': [[X(hx), Y(hy), X(px), Y(py), round(float(l) / c, 3), ph] for hx, hy, px, py, l, ph in fiche.get('membres', [])],
        **pose,
        **sorte,
    }


def deteindre(f, al, sur, brut, violet=False):
    """Un poil, une plume, une mèche : leur teinte vient de la touffe dont ils sortent, jamais du fond ; leur clarté reste la leur."""
    fine = (al > 0.25) & ~sur
    c = np.dstack([f * sur[..., None], sur]).astype(np.float32)
    reste = fine.copy()
    for _ in range(60):
        # de proche en proche le long du poil, sans sauter par-dessus le vide
        m = nd.uniform_filter(c, (3, 3, 1))
        neuf = reste & (m[..., 3] > 1e-4)
        if not neuf.any():
            break
        c[neuf] = m[neuf] / m[neuf][:, 3:]
        reste &= ~neuf
    fine &= ~reste
    c = c[..., :3]
    # le fond n'apporte jamais de vert : il suffit de rendre le rouge et le bleu qu'il a mis en trop
    v, cv = np.maximum(f[..., 1], 0.01), np.maximum(c[..., 1], 0.01)
    trop = lisse(0.0, 0.05, np.minimum(f[..., 0], f[..., 2]) - f[..., 1] - np.maximum(np.minimum(c[..., 0], c[..., 2]) - c[..., 1], 0)) * fine
    for i, jeu in ((0, 1.35), (2, 0.8)):
        juste = np.minimum(f[..., i], v * np.maximum(1.08 * c[..., i] / cv, jeu))
        f[..., i] += (juste - f[..., i]) * trop
    if not violet:
        # crin, fourrure, cheveux et cuir : sur une touffe chaude, le bleu ne dépasse pas le vert
        chaud = lisse(1.0, 1.06, c[..., 0] / cv) * fine
        juste = np.minimum(f[..., 2], v * np.clip(1.05 * c[..., 2] / cv, 0.55, 0.88))
        f[..., 2] += (juste - f[..., 2]) * chaud
    # à demi transparent ou presque fond, on ne sait plus ce qu'on voit : la couleur de la touffe
    w = np.maximum(lisse(0.95, 0.6, al), brut) * fine
    f = f + (c - f) * w[..., None]
    vu = (al > 0.25) & ~reste
    i = nd.distance_transform_edt(~vu, return_distances=False, return_indices=True)
    return f[i[0], i[1]]


def detourer(nom, fiche):
    """Un dessin de la vague 4 : le magenta du fond part, ce qu'il a déteint sur le bord aussi."""
    a = lire(f"{RACINE}/docs/reference/vague{fiche.get('vague', 4)}/{fiche['dessin']}.webp")
    if 'tourne' in fiche:
        # un corps vu de trop haut se couche ; la toile s'agrandit d'autant, `echelle` en tient compte
        i = Image.fromarray((a[..., :3] * 255).astype(np.uint8)).rotate(-fiche['tourne'], Image.Resampling.BICUBIC, expand=True, fillcolor=tuple(int(v * 255) for v in a[4, 4, :3]))
        a = np.dstack([np.asarray(i.resize((N, N), Image.Resampling.LANCZOS)).astype(np.float32) / 255, np.ones((N, N), np.float32)])
    if (a[..., 3] < 0.03).mean() > 0.05:
        return a[..., :3], morceaux(a[..., :3], lisse(0.16, 0.86, a[..., 3]), fiche)
    rgb = a[..., :3]
    fond = np.median(np.concatenate([rgb[:10].reshape(-1, 3), rgb[-10:].reshape(-1, 3), rgb[:, :10].reshape(-1, 3), rgb[:, -10:].reshape(-1, 3)]), 0)
    rose = np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1]
    plein, propre = min(fond[0], fond[2]) - fond[1], fiche.get('violet', 0.08)
    al = 1 - np.clip((rose - propre) / (0.93 * plein - propre), 0, 1)
    # au cœur du dessin, une teinte rosée est de la peinture, pas du fond
    coeur = nd.binary_erosion(nd.binary_opening(al > 0.6, iterations=1), iterations=5)
    al[coeur & (al > 0.6)] = 1
    # le fond vu à l'ombre, entre deux mèches, est encore du fond
    brut = rose / np.maximum(np.maximum(rgb[..., 0], rgb[..., 2]), 0.1)
    brut = (lisse(0.7, 0.92, brut) if 'violet' in fiche else lisse(0.45, 0.8, brut)) * ~coeur
    al = np.minimum(al, 1 - brut)
    f = (rgb - (1 - al[..., None]) * fond) / np.maximum(al, 0.25)[..., None]
    trop = np.maximum(np.minimum(f[..., 0], f[..., 2]) - f[..., 1] - propre, 0) * ~coeur
    f[..., 0] -= trop
    f[..., 2] -= trop
    dedans = nd.distance_transform_edt(al > 0.5) > 16
    f = deteindre(np.clip(f, 0, 1), al, coeur & (dedans | (rose < (propre - 0.045 if 'violet' in fiche else 0))), brut, 'violet' in fiche)
    if fiche.get('lueur') == 'bleu':
        # une flamme bleue à demi transparente a pris le rose du fond : elle n'a pas plus de rouge que de vert
        flamme = lisse(0.02, 0.12, f[..., 2] - f[..., 1]) * (1 - coeur)
        f[..., 0] = f[..., 0] * (1 - flamme) + np.minimum(f[..., 0], 0.9 * f[..., 1]) * flamme
    return np.clip(f, 0, 1), morceaux(f, lisse(0.08, 0.92, al), fiche)


def tableau(nom, fiche):
    if 'dessin' in fiche:
        return detourer(nom, fiche)
    if 'monture' in fiche:
        return monter(fiche)
    return nettoyer(nom, lire(f'{SOURCES}/renders/{nom}.webp'), fiche)


def puiser(x, X, Y):
    """Relit une image aux points demandés ; hors de la toile, rien."""
    return np.stack([nd.map_coordinates(x[..., i], [Y, X], order=1, mode='constant') for i in range(x.shape[2])], -1)


def poser(dessous, dessus):
    a = dessus[..., 3:]
    return np.concatenate([dessous[..., :3] * (1 - a) + dessus[..., :3] * a, np.maximum(dessous[..., 3:], a)], -1)


def monter(fiche):
    """Un cavalier pris à un tableau, une monture à un autre : la lance se redresse, les bois s'écartent."""
    Y, X = np.mgrid[0:N, 0:N].astype(np.float32)
    nom = fiche['monture']
    bete = np.dstack(nettoyer(nom, lire(f'{SOURCES}/renders/{nom}.webp'), dict(FIGURES[nom], ote=fiche['ote'])))
    bete[..., :3] = prolonger(bete[..., :3], bete[..., 3])
    (cx, cy), e = fiche['ramure']
    k = 1 + (1 / e - 1) * lisse(cy + 14, cy - 34, Y)
    bete = puiser(bete, cx + (X - cx) * k, np.where(Y < cy, cy + (Y - cy) * k, Y))

    src = lire(f"{SOURCES}/renders/{fiche['source']}.webp")
    src[..., 3] = lisse(0.16, 0.86, src[..., 3])
    homme = src.copy()
    # l'ancienne lance s'efface du torse, de l'écu et de la cape : la couleur passe d'un bord à l'autre
    v = Y - np.interp(X, *zip(*fiche['hampe']))
    bande = (np.abs(v) < 12) & ((X < 364) | (X > 426)) & (X > 200)
    t = ((v + 14) / 28)[..., None]
    homme[bande] = (puiser(src, X, Y - 14 - v) * (1 - t) + puiser(src, X, Y + 14 - v) * t)[bande]
    homme[bande, :3] = flou(homme[..., :3], 1.6)[bande]
    homme[..., 3][bande] = lisse(0.4, 0.7, homme[..., 3][bande])
    homme[..., 3] *= polygone(fiche['cavalier']) * (X < 634)
    homme[..., 3] = morceaux(homme[..., :3], homme[..., 3], {})
    homme[..., :3] = prolonger(homme[..., :3], homme[..., 3])
    # son armure sombre se perdrait devant la robe blanche : on la fourbit
    homme[..., :3] = np.clip(homme[..., :3], 0, 1) ** 0.82 * 1.14
    (ax, ay), (px, py), e = fiche['assise']
    homme = puiser(homme, ax + (X - px) / e, ay + (Y - py) / e)

    # la lance neuve : le fer et le fanion d'origine, le bois nu répété jusqu'au talon
    (mx, my), (hx, hy), (bx, by), nue, angle, haut = fiche['lance']
    n = np.hypot(hx - mx, hy - my)
    ux, uy = (hx - mx) / n, (hy - my) / n
    long = (bx - mx) * ux + (by - my) * uy
    a = np.deg2rad(angle)
    ox, oy = px + (mx - ax) * e, py + (my - ay) * e
    dx, dy = np.cos(a), -np.sin(a)
    s2, v2 = ((X - ox) * dx + (Y - oy) * dy) / e, ((X - ox) * dy - (Y - oy) * dx) / e
    fer = s2 + long - haut
    ici = np.where(fer > nue, fer, nue + 20 - np.abs((nue - fer) % 40 - 20))
    # le fanion prend de l'ampleur : c'est lui qui porte la couleur du clan
    etroit = np.where(v2 > 12, 12 + (v2 - 12) * (0.55 + 0.45 * lisse(400, 440, fer)), v2)
    lance = puiser(src, mx + ici * ux - etroit * uy, my + ici * uy + etroit * ux)
    lance[..., 3] *= (s2 > -150) * np.where(fer > nue, (v2 > -30) & (etroit < 90), np.abs(v2) < 10)
    lance[..., :3] = prolonger(lance[..., :3], lance[..., 3], 0.9, 1)

    ombre = flou(np.roll(homme[..., 3], (10, 6), (0, 1)), 9)[..., None] * 0.55
    bete[..., :3] *= 1 - ombre
    tout = poser(bete, homme)
    main = homme * np.ones(4, np.float32)
    main[..., 3] *= np.hypot((X - ox) / 1.15, Y - oy) < 25 * e
    tout = poser(poser(tout, lance), main)
    return tout[..., :3], morceaux(tout[..., :3], tout[..., 3], {})


def produire(nom):
    fiche = FIGURES[nom]
    rgb, al = tableau(nom, fiche)
    plan = lueur(rgb, al, fiche['lueur']) if 'lueur' in fiche else etoffe(rgb, al, fiche)
    cadre, toile, g = accorder(rgb, al, fiche) if 'comme' in fiche else (cadrer(al), None, jour(rgb, al))
    rgb = eclairer(prolonger(rgb, al), al, g)
    t = fiche.get('taille', TAILLE)
    fin = affiner(tailler(al, cadre, t))
    fin[fin < 0.03] = 0
    couleur = prolonger(tailler(rgb, cadre, t), fin, 0.9, 0)
    p = tailler(plan, cadre, t)
    if fiche.get('miroir'):
        couleur, fin, p = couleur[:, ::-1], fin[:, ::-1], p[:, ::-1]
    # loin du dessin, la couleur ne sert plus à rien : une teinte unie ne pèse rien
    loin = nd.distance_transform_edt(fin < 0.03) > 14
    couleur = np.where(loin[..., None], couleur[fin > 0.9].mean(0), couleur)
    poids = ecrire(np.dstack([couleur, fin]), f'{IMAGES}/creatures/{nom}.webp', quality=86, exact=True)
    pr = ecrire(relief(nom, np.ascontiguousarray(fin), np.ascontiguousarray(p), RELIEF // 2 if nom.endswith('_chute') else RELIEF), f'{IMAGES}/creatures/relief/{nom}.webp', quality=86, exact=True)
    print(f'{nom:18s} {poids / 1024:6.1f} Ko  relief {pr / 1024:5.1f} Ko', flush=True)
    mesures = anatomie(nom, rgb, al, plan, cadre, fiche)
    return {**mesures, 'toile': toile} if toile else mesures


def consigner(parts):
    """Les mesures des figures, relues et complétées : on peut n'en refaire qu'une."""
    f = f'{RACINE}/apps/client/src/rendu/anatomie.ts'
    tout = {}
    if os.path.exists(f):
        tout = json.loads(open(f, encoding='utf-8').read().split('/* mesures */')[1].split('/* fin */')[0])
    tout.update(parts)
    lignes = ',\n'.join(f'  {json.dumps(k)}: {json.dumps(tout[k], separators=(", ", ": "))}' for k in FIGURES if k in tout)
    open(f, 'w', encoding='utf-8').write(ENTETE + '{\n' + lignes + '\n}' + '/* fin */;\n')
    m = f'{IMAGES}/manifeste.json'
    man = json.loads(open(m, encoding='utf-8').read())
    par = {e['fichier']: e for e in man['entrees']}
    for k in parts:
        fichier = f'creatures/{k}.webp'
        if fichier not in par:
            par[fichier] = dict(clef=f'creature_{k}', fichier=fichier)
            man['entrees'].append(par[fichier])
        par[fichier].update(largeur=FIGURES[k].get('taille', TAILLE), hauteur=FIGURES[k].get('taille', TAILLE), octets=os.path.getsize(f'{IMAGES}/{fichier}'), sha256=hashlib.sha256(open(f'{IMAGES}/{fichier}', 'rb').read()).hexdigest())
    # le poids des deux premières se compte à part : elles ne viennent qu'en bataille, ou avec leur héros
    for k, fiche in FIGURES.items():
        if (e := par.get(f'creatures/{k}.webp')):
            e['categorie'] = 'attitude' if 'comme' in fiche else 'cavalier' if k.startswith('heros_') and 'dessin' in fiche else 'creature'
    open(m, 'w', encoding='utf-8').write(json.dumps(man, ensure_ascii=False, indent=1) + '\n')


ENTETE = '''/**
 * Mesures des figures peintes, relevées par tools/figures.py : ne pas retoucher à la main.
 * Repère de la toile : x de -0,5 (derrière) à 0,5 (devant), y de 0 (bas) à 1.
 */
export interface Anatomie {
  /** le sommet du dessin */
  readonly haut: number;
  /** hanche x, y, pied x, y, demi-largeur, phase du pas en tours */
  readonly membres: readonly (readonly [number, number, number, number, number, number])[];
  /** clarté moyenne de l'étoffe à teindre */
  readonly ton?: number;
  /** des flammes, une sève ou un souffle brillent d'eux-mêmes */
  readonly lueur?: boolean;
  /** une attitude : où elle touche terre, [x, y, demi-largeur] */
  readonly appuis?: readonly (readonly [number, number, number])[];
  /** une attitude : de combien agrandir sa toile, et de combien l'avancer, pour la poser sur la figure de repos */
  readonly toile?: readonly [number, number];
}

export const ANATOMIES: Readonly<Record<string, Anatomie>> = /* mesures */'''

if __name__ == '__main__':
    faits = {nom: produire(nom) for nom in (sys.argv[1:] or FIGURES)}
    consigner(faits)
