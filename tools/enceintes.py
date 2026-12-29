#!/usr/bin/env python3
"""Taille l'enceinte des cités dans les dessins déjà peints.

    python3 tools/enceintes.py [dossier d'aperçus]

Une courtine est une bande qui se répète : on prélève un pan de mur dans un
dessin, on le redresse à l'horizontale, on fond ses deux bouts l'un dans
l'autre. Le jeu la tend ensuite d'une tour à l'autre (`cite/courtine.ts`). Les
bastions et les donjons sont détourés dans leur dessin d'origine. Chaque image
sort avec son relief, dans apps/client/public/img/batiments.
"""
import pathlib
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

IMG = pathlib.Path(__file__).resolve().parent.parent / "apps/client/public/img/batiments"
APERCUS = pathlib.Path(sys.argv[1]) if __name__ == "__main__" and len(sys.argv) > 1 else None


def lire(nom):
    """Le dessin et son relief, à la même taille, couleurs prémultipliées."""
    a = Image.open(IMG / f"{nom}.webp").convert("RGBA")
    r = Image.open(IMG / f"relief/{nom}.webp").convert("RGB").resize(a.size, Image.BICUBIC)
    c, r = np.asarray(a).astype(float) / 255, np.asarray(r).astype(float) / 255
    n = c.shape[0]
    # l'ombre bleutée peinte sous le dessin n'est pas du mur
    ombre = (c[..., 2] - 1.25 * np.maximum(c[..., 0], c[..., 1]) > 0.03) & (np.arange(n)[:, None] / n > 0.55)
    c[..., 3] *= ~ombre
    c[..., :3] *= c[..., 3:]
    return np.dstack([c, r[..., :2]])


def prelever(d, x, y):
    """Échantillon bilinéaire du dessin aux points voulus."""
    h, l = d.shape[:2]
    x, y = np.clip(x, 0, l - 1.001), np.clip(y, 0, h - 1.001)
    i, j = x.astype(int), y.astype(int)
    a, b = (x - i)[..., None], (y - j)[..., None]
    return (d[j, i] * (1 - a) + d[j, i + 1] * a) * (1 - b) + (d[j + 1, i] * (1 - a) + d[j + 1, i + 1] * a) * b


def redresser(d, haut, bas, l, h):
    """Le pan de mur entre deux lignes en pente, `haut` et `bas` = (x0, y0, x1, y1), rendu d'aplomb."""
    u, v = np.meshgrid((np.arange(l) + 0.5) / l, (np.arange(h) + 0.5) / h)
    x = haut[0] + u * (haut[2] - haut[0])
    y0 = haut[1] + u * (haut[3] - haut[1])
    y1 = bas[1] + u * (bas[3] - bas[1])
    return prelever(d, x, y0 + v * (y1 - y0))


def boucler(pans, fondu):
    """Met les pans bout à bout, chaque joint fondu, le dernier rejoignant le premier."""
    l = sum(p.shape[1] - fondu for p in pans)
    out = np.zeros((pans[0].shape[0], l, 6))
    k = (np.arange(fondu) + 0.5) / fondu
    x = 0
    for p in pans:
        w = np.ones(p.shape[1])
        w[:fondu], w[-fondu:] = k, k[::-1]
        for c in range(p.shape[1]):
            out[:, (x + c) % l] += p[:, c] * w[c]
        x += p.shape[1] - fondu
    return out


def dessus(a, b):
    """`a` posé sur `b`."""
    k = 1 - a[..., 3:4]
    r = a + b * k
    r[..., 4:] = np.where(a[..., 3:4] > 0.5, a[..., 4:], b[..., 4:])
    return r


def ecrire(nom, d, qualite=86):
    c = d.copy()
    c[..., :3] /= np.maximum(c[..., 3:4], 1e-3)
    im = Image.fromarray((np.clip(c[..., :4], 0, 1) * 255).round().astype("uint8"), "RGBA")
    im.save(IMG / f"{nom}.webp", quality=qualite, method=6, alpha_quality=90)
    # l'épaisseur (vert) s'annule au bord du dessin : le jeu y éteint l'ombre et la pierre
    r = np.dstack([c[..., 4:6], np.zeros(c.shape[:2])])
    rel = Image.fromarray((np.clip(r, 0, 1) * 255).round().astype("uint8"), "RGB")
    rel.resize((max(1, im.width // 2), max(1, im.height // 2)), Image.LANCZOS).save(IMG / f"relief/{nom}.webp", quality=80, method=6)
    poids = (IMG / f"{nom}.webp").stat().st_size + (IMG / f"relief/{nom}.webp").stat().st_size
    print(f"{nom:24} {im.width}x{im.height}  {poids / 1024:.1f} Ko")
    if APERCUS:
        f = Image.new("RGB", (im.width * (3 if im.width > im.height else 1), im.height), (90, 110, 90))
        for i in range(f.width // im.width):
            f.paste(im, (i * im.width, 0), im)
        f.resize((f.width * 2, f.height * 2), Image.LANCZOS).save(APERCUS / f"{nom}.png")


def epaissir(d, pied=True):
    """Un relief franc pour une bande : plein partout, mince au ras du sol et des crêtes."""
    a = Image.fromarray((d[..., 3] * 255).astype("uint8"))
    if not pied:
        a = Image.fromarray(np.pad(np.asarray(a), ((0, 12), (0, 0)), mode="edge"))
    g = np.asarray(a.filter(ImageFilter.GaussianBlur(3))).astype(float)[: d.shape[0]] / 255
    d[..., 5] = np.clip((g - 0.35) * 1.7, 0, 1) * d[..., 3]
    return d


def detourer(d, contour, boite, adouci=0.8):
    m = Image.new("L", (d.shape[1], d.shape[0]), 0)
    ImageDraw.Draw(m).polygon(contour, fill=255)
    k = np.asarray(m.filter(ImageFilter.GaussianBlur(adouci))).astype(float)[..., None] / 255
    x0, y0, x1, y1 = boite
    d = d.copy()
    d[..., :4] *= k
    d[..., 5:6] *= k
    return d[y0:y1, x0:x1]


def rempart():
    d = lire("rempart")
    # quatre merlons, du creux d'un créneau au même creux quatre merlons plus loin
    b = boucler([redresser(d, (195, 312, 351, 240), (195, 449, 351, 373), 200, 172)], 10)
    ecrire("enceinte-rempart", epaissir(b))


def palissade():
    d = lire("palissade")
    pans = [((350, 361, 392, 375), (350, 416, 392, 427)), ((64, 306, 102, 318), (64, 347, 102, 361)), ((411, 380, 447, 390), (411, 427, 447, 441)), ((122, 325, 148, 332), (122, 362, 148, 373))]
    H, T = 88, 118
    pieux = [redresser(d, a, b, round((a[2] - a[0]) * 1.7), H) for a, b in pans]
    b = boucler(pieux, 6)
    # une claire-voie n'arrête personne : un second rang de pieux, plus sombre, ferme les jours
    second = np.roll(b, 7, 1)
    second[..., :3] *= 0.62
    second = np.vstack([np.zeros((3, *second.shape[1:])), second[:-3]])
    mur = dessus(b, dessus(second, np.roll(second, 5, 1)))
    l = mur.shape[1]
    # un talus bas, pris entre deux étais pour que le motif ne saute pas aux yeux
    larges = [round(l * k) + 10 for k in (0.27, 0.3)]
    larges.append(l - sum(larges) + 30)
    sols = [((52, 345, 82, 354), (52, 397, 82, 407)), ((398, 437, 446, 449), (398, 481, 446, 491)), ((98, 362, 131, 372), (98, 411, 131, 424))]
    talus = boucler([redresser(d, a, c, n, T - H + 8) for (a, c), n in zip(sols, larges)], 10)
    b = np.zeros((T, l, 6))
    b[:H] = mur[:H] * (0.74, 0.64, 0.5, 1, 1, 1)
    b[H - 8 :] = dessus(talus * (0.66, 0.68, 0.66, 1, 1, 1), b[H - 8 :])
    b[..., 4] = 0.5
    ecrire("enceinte-palissade", epaissir(b))


def racines():
    d = lire("ermitage-mur-racines")
    # deux pans, arbres compris, puis les mêmes en miroir : le motif ne revient que tous les quatre pans
    pans = [redresser(d, (102, 226, 214, 252), (102, 394, 214, 424), 118, 172), redresser(d, (316, 292, 396, 318), (316, 466, 396, 490), 84, 172)]
    b = boucler([*pans, *(p[:, ::-1] for p in pans)], 14)
    b[..., :3] = np.minimum(b[..., :3] * (1.12, 1.12, 1.06), b[..., 3:4])
    ecrire("enceinte-racines", epaissir(b), 84)


def bastions():
    d = lire("rempart")
    ecrire("bastion-granit", detourer(d, [(10, 300), (130, 296), (160, 330), (178, 336), (178, 470), (110, 500), (10, 470)], (14, 300, 184, 498)))
    d = lire("ermitage-mur-racines")
    # le tronc est peint à l'ombre bleue, que le jeu efface au pied des dessins : on le réchauffe
    d[..., :3] = np.minimum(d[..., :3] * (1.25, 1.15, 0.85), d[..., 3:4])
    ecrire("bastion-ermitage", detourer(d, [(404, 281), (500, 281), (500, 500), (392, 500), (384, 440), (396, 372), (386, 330)], (384, 284, 492, 494), 2.2))


def donjons():
    d = lire("citadelle")
    ecrire("donjon-citadelle", detourer(d, [(190, 100), (350, 100), (350, 236), (334, 236), (326, 262), (300, 268), (276, 300), (196, 300), (194, 210)], (192, 104, 350, 300)))
    d = lire("chateau")
    ecrire("donjon-chateau", detourer(d, [(170, 60), (390, 60), (382, 206), (352, 250), (318, 292), (290, 300), (196, 292), (168, 262)], (168, 62, 384, 300)))


if __name__ == "__main__":
    rempart()
    palissade()
    racines()
    bastions()
    donjons()
