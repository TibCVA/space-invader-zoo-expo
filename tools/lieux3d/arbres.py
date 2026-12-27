"""Les planches de la végétation : ramures dessinées feuille à feuille, écorces (Quaternius, CC0), herbes et fleurs.
python tools/lieux3d/arbres.py <dossier Textures de l'Ultimate Stylized Nature>
Écrit tex/arbres.webp (lu par carte/arbres.ts) et la moitié haute de tex/feuillage.webp (lue par carte/foret.ts)."""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

TEX = Path(__file__).resolve().parents[2] / 'apps/client/public/tex'
S = 4  # suréchantillonnage


def rampe(c, t):
    """Couleur le long d'une rampe de trois tons (creux, moyen, lumière)."""
    t = min(1, max(0, t)) * 2
    a, b = (c[0], c[1]) if t < 1 else (c[1], c[2])
    f = t if t < 1 else t - 1
    return tuple(int(a[k] + (b[k] - a[k]) * f) for k in range(3)) + (255,)


def ovale(u):
    return math.sin(math.pi * u ** 0.8) * 0.33


def lobee(u):
    return (math.sin(math.pi * u ** 0.75) * 0.3) * (0.78 + 0.34 * math.cos(u * math.pi * 7))


def losange(u):
    return (u / 0.35 if u < 0.35 else (1 - u) / 0.65) * 0.38


def feuille(d, x, y, a, l, profil, ton, c):
    """Deux moitiés, l'une au jour, l'autre à l'ombre, et la nervure."""
    n = 14
    ca, sa = math.cos(a), math.sin(a)
    axe = [(x + ca * l * i / n, y + sa * l * i / n) for i in range(n + 1)]
    for m, k in ((1, 0.1), (-1, -0.1)):
        bord = [(axe[i][0] - sa * profil(i / n) * l * m, axe[i][1] + ca * profil(i / n) * l * m) for i in range(n, -1, -1)]
        d.polygon(axe + bord, fill=rampe(c, ton + k))
    d.line([axe[0], axe[-2]], fill=rampe(c, ton + 0.28), width=max(2, int(l * 0.035)))


def ramure(t, graine, nombre, longueur, profil, c, lobes=5, bois=(74, 58, 44)):
    g = np.random.default_rng(graine)
    T = t * S
    im = Image.new('RGBA', (T, T), c[0] + (0,))
    d = ImageDraw.Draw(im)
    L = [(0.5 + 0.235 * math.cos(k * 6.283 / lobes + g.random() * 0.7), 0.5 + 0.235 * math.sin(k * 6.283 / lobes + g.random() * 0.7), 0.17 + g.random() * 0.055) for k in range(lobes)] + [(0.5, 0.5, 0.24)]
    for lx, ly, _ in L:
        d.line([(T * 0.5, T * 0.5), (T * (lx + 0.5) / 2 + g.random() * 20, T * (ly + 0.5) / 2), (T * lx, T * ly)], fill=bois + (255,), width=int(T * 0.012))
    for i in range(nombre):
        f = i / nombre
        lx, ly, lr = L[g.integers(len(L))]
        a = g.random() * 6.283
        r = lr * math.sqrt(g.random()) * (1.12 - 0.35 * f)
        x, y = lx + math.cos(a) * r, ly + math.sin(a) * r
        sens = math.atan2(y - 0.5, x - 0.5) + (g.random() - 0.5) * 1.9
        l = longueur * (0.75 + g.random() * 0.5)
        x -= math.cos(sens) * l * 0.5
        y -= math.sin(sens) * l * 0.5
        feuille(d, x * T, y * T, sens, l * T, profil, 0.06 + f * 0.62 + (g.random() - 0.5) * 0.34, c)
    return im.resize((t, t), Image.LANCZOS)


def bouleau(t, graine, c):
    """Des rameaux qui pendent, de petites feuilles en losange, du jour entre les brins."""
    g = np.random.default_rng(graine)
    T = t * S
    im = Image.new('RGBA', (T, T), c[0] + (0,))
    d = ImageDraw.Draw(im)
    for k in range(46):
        f = k / 46
        x = 0.5 + (g.random() - 0.5) * 0.72
        y = 0.05 + abs(x - 0.5) * 0.5 + g.random() * 0.22
        long = (0.62 - abs(x - 0.5) * 0.55) * (0.65 + g.random() * 0.4)
        pente = (x - 0.5) * 0.35 + (g.random() - 0.5) * 0.12
        pts = [(x + pente * u + 0.012 * math.sin(u * 9 + k), y + long * u) for u in np.linspace(0, 1, 17)]
        d.line([(a * T, b * T) for a, b in pts], fill=(82, 58, 48, 255), width=int(T * 0.004))
        for a, b in pts:
            for m in (-1, 1):
                if g.random() < 0.9:
                    feuille(d, a * T, b * T, math.pi / 2 - m * (0.35 + g.random() * 0.8), T * 0.046 * (0.7 + g.random() * 0.6), losange, 0.1 + f * 0.6 + (g.random() - 0.5) * 0.36, c)
    return im.resize((t, t), Image.LANCZOS)


def aiguille(d, x, y, a, l, w, col):
    ca, sa = math.cos(a), math.sin(a)
    d.polygon([(x - sa * w, y + ca * w), (x + ca * l, y + sa * l), (x + sa * w, y - ca * w)], fill=col)


def pin(t, graine, c):
    g = np.random.default_rng(graine)
    T = t * S
    im = Image.new('RGBA', (T, T), c[0] + (0,))
    d = ImageDraw.Draw(im)
    P = [(0.5 + 0.38 * math.sqrt(g.random()) * math.cos(k * 2.4), 0.5 + 0.38 * math.sqrt(g.random()) * math.sin(k * 2.4)) for k in range(64)]
    P = sorted([(x, y) for x, y in P if math.hypot(x - 0.5, y - 0.5) < 0.385] + [(0.5 + 0.09 * math.cos(k), 0.5 + 0.09 * math.sin(k)) for k in range(6)], key=lambda q: -math.hypot(q[0] - 0.5, q[1] - 0.5))
    for x, y in P:
        d.line([(T * 0.5, T * 0.5), (T * x, T * y)], fill=(44, 50, 34, 255), width=int(T * 0.004))
    for k, (x, y) in enumerate(P):
        f = k / len(P)
        sens = math.atan2(y - 0.5, x - 0.5)
        for j in range(64):
            a = sens + (g.random() - 0.5) * 4.4
            q = j / 64
            aiguille(d, x * T, y * T, a, T * (0.07 + g.random() * 0.035) * (1.08 - q * 0.45), T * 0.0034, rampe(c, 0.05 + f * 0.4 + q * 0.42 + (g.random() - 0.5) * 0.2))
    return im.resize((t, t), Image.LANCZOS)


def sapin(l, h, graine, c):
    """Une branche vue de dessus : l'axe, ses rameaux en arête, les aiguilles serrées."""
    g = np.random.default_rng(graine)
    W, H = l * S, h * S
    im = Image.new('RGBA', (W, H), c[0] + (0,))
    d = ImageDraw.Draw(im)
    d.line([(W / 2, H), (W / 2, H * 0.05)], fill=(70, 50, 36, 255), width=int(W * 0.02))
    n = 17
    for i in range(n):
        u = i / (n - 1)
        for m in (-1, 1):
            y0 = H * (0.97 - u * 0.86)
            long = W * 0.47 * min(1, 0.55 + u * 2.4) * (1 - u) ** 0.62 * (0.85 + g.random() * 0.25) + W * 0.06
            a = -math.pi / 2 + m * (1.02 - u * 0.35 + (g.random() - 0.5) * 0.12)
            pas = int(long / (W * 0.012))
            for j in range(pas):
                v = j / pas
                x = W / 2 + math.cos(a) * long * v
                y = y0 + math.sin(a) * long * v + long * 0.12 * v * v
                for s in (-1, 1):
                    aiguille(d, x, y, a + s * (0.62 + g.random() * 0.4), W * 0.066 * (1.15 - v * 0.5), W * 0.0092, rampe(c, 0.05 + v * 0.7 + u * 0.12 + (g.random() - 0.5) * 0.3))
    for j in range(70):
        aiguille(d, W / 2, H * (0.95 - j / 70 * 0.9), -math.pi / 2 + (g.random() - 0.5) * 1.7, W * 0.06, W * 0.009, rampe(c, 0.4 + g.random() * 0.4))
    return im.resize((l, h), Image.LANCZOS)


def ecorce(f, t, teinte, contraste=1.0, sature=1.0):
    a = np.asarray(Image.open(f).convert('RGB').resize((t, t), Image.LANCZOS)).astype(np.float32) / 255
    g = a.mean(-1, keepdims=True)
    a = g + (a - g) * sature
    a = (a - a.mean()) * contraste + a.mean()
    return Image.fromarray((np.clip(a * np.array(teinte, np.float32), 0, 1) * 255).astype(np.uint8)).convert('RGBA')


# --- herbes et fleurs, 256 x 256 par case, pied au ras du bas ---

def brin(d, x, y, l, penche, w, bas, haut):
    n = 8
    P = [(x + penche * (i / n) ** 1.8, y - l * (i / n) * (1 - 0.12 * (i / n) * abs(penche) / max(l, 1))) for i in range(n + 1)]
    for i in range(n):
        u = i / n
        w0, w1 = w * (1 - u) + 1, w * (1 - u - 1 / n) + 1
        c = tuple(int(bas[k] + (haut[k] - bas[k]) * u) for k in range(3)) + (255,)
        d.polygon([(P[i][0] - w0, P[i][1]), (P[i + 1][0] - w1, P[i + 1][1]), (P[i + 1][0] + w1, P[i + 1][1]), (P[i][0] + w0, P[i][1])], fill=c)
    return P[-1]


VERTS = ((54, 72, 26), (150, 166, 74))


def pre(graine, tiges, fleur=None, brins=44, haut=0.5, verts=VERTS, large=0.34, epi=0.0):
    g = np.random.default_rng(graine)
    T = 256 * S
    im = Image.new('RGBA', (T, T), verts[1] + (0,))
    d = ImageDraw.Draw(im)
    for _ in range(brins):
        x = 0.5 + (g.random() - 0.5) * 2 * large
        t = 0.75 + g.random() * 0.45
        brin(d, x * T, T, T * haut * (0.5 + g.random() * 0.7), (x - 0.5) * T * 0.5 + (g.random() - 0.5) * T * 0.18, T * 0.009, tuple(int(v * t) for v in verts[0]), tuple(min(255, int(v * t)) for v in verts[1]))
    bouts = []
    for _ in range(tiges):
        x = 0.5 + (g.random() - 0.5) * 2 * large * 0.9
        bouts.append(brin(d, x * T, T, T * (haut + (0.94 - haut) * (0.35 + 0.65 * g.random())), (x - 0.5) * T * 0.45 + (g.random() - 0.5) * T * 0.1, T * 0.0055, verts[0], verts[1]))
    for x, y in bouts:
        if epi:
            for j in range(16):
                a = -math.pi / 2 + (1 if j % 2 else -1) * 0.5
                aiguille(d, x, y + j * T * 0.0085, a, T * 0.03, T * 0.006, rampe(((120, 96, 48), (186, 158, 88), (226, 204, 138)), 0.2 + g.random() * 0.8))
        if fleur:
            fleur(d, x, y, T, g)
    return im.resize((256, 256), Image.LANCZOS)


def corolle(petales, r, c, coeur, long=1.0):
    def f(d, x, y, T, g):
        R = T * r * (0.8 + g.random() * 0.4)
        a0 = g.random() * 6.28
        ap = 0.55 + g.random() * 0.45  # la fleur se penche
        for k in range(petales):
            a = a0 + k * 6.283 / petales
            px, py = x + math.cos(a) * R * 0.6, y + math.sin(a) * R * 0.6 * ap
            q = R * 3.4 / petales * long + R * 0.12
            col = rampe(c, 0.35 + 0.4 * (0.5 - 0.5 * math.sin(a)) + g.random() * 0.3)
            d.ellipse([px - q, py - q * ap, px + q, py + q * ap], fill=col)
        d.ellipse([x - R * 0.26, y - R * 0.26 * ap, x + R * 0.26, y + R * 0.26 * ap], fill=coeur + (255,))
    return f


def digitale(d, x, y, T, g):
    for j in range(13):
        r = T * (0.008 + j * 0.0016)
        yy = y + j * T * 0.026
        for m in (-1, 1):
            xx = x + m * r * 1.15
            d.ellipse([xx - r, yy - r * 1.2, xx + r, yy + r * 1.3], fill=rampe(((96, 38, 84), (164, 78, 138), (214, 150, 190)), 0.25 + g.random() * 0.7))


def larges(graine):
    """Gentiane et rumex : de grandes feuilles couchées, pour les creux et les talus."""
    g = np.random.default_rng(graine)
    T = 256 * S
    c = ((38, 58, 26), (86, 116, 50), (150, 172, 88))
    im = Image.new('RGBA', (T, T), c[1] + (0,))
    d = ImageDraw.Draw(im)
    for i in range(17):
        f = i / 17
        a = -math.pi / 2 + (g.random() - 0.5) * 2.5 * (1.1 - f * 0.4)
        feuille(d, T * (0.5 + (g.random() - 0.5) * 0.14), T * 0.98, a, T * (0.3 + g.random() * 0.2) * (1.15 - f * 0.35), ovale, 0.12 + f * 0.6 + (g.random() - 0.5) * 0.2, c)
    return im.resize((256, 256), Image.LANCZOS)


def saigner(im):
    """Étale la couleur des bords sous le transparent : ni liseré clair, ni liseré noir au loin."""
    a = np.asarray(im).astype(np.float32)
    al = a[..., 3:] / 255
    c, w = a[..., :3] * al, al.copy()
    for r in (2, 6, 18):
        fl = lambda x: np.asarray(Image.fromarray(np.clip(x, 0, 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(r))).astype(np.float32)
        cf, wf = fl(c), fl(np.repeat(w * 255, 3, 2))[..., :1] / 255
        m = w < 0.02
        c, w = np.where(m, cf, c), np.where(m, wf, w)
    rgb = c / np.maximum(w, 1e-3)
    o = np.where(al > 0.98, a[..., :3], np.where(w > 0.004, rgb, a[..., :3]))
    return Image.fromarray(np.dstack([np.clip(o, 0, 255), a[..., 3]]).astype(np.uint8))


def main(nature):
    n = Path(nature)
    o = Image.new('RGBA', (1024, 1024))
    hetre = ((30, 48, 20), (84, 116, 42), (164, 184, 86))
    o.paste(ramure(384, 3, 760, 0.074, ovale, hetre), (0, 0))
    o.paste(ramure(384, 5, 520, 0.096, lobee, ((30, 42, 20), (80, 98, 40), (152, 160, 80)), 5), (384, 0))
    o.paste(bouleau(384, 8, ((44, 62, 24), (104, 130, 52), (174, 188, 98))), (0, 384))
    o.paste(pin(384, 9, ((24, 42, 26), (70, 98, 52), (146, 166, 92))), (384, 384))
    o.paste(sapin(256, 512, 4, ((16, 34, 22), (46, 80, 42), (112, 144, 74))), (768, 0))
    o.paste(ramure(256, 12, 800, 0.085, ovale, ((24, 40, 18), (70, 98, 38), (140, 162, 74)), 6), (768, 512))
    for i, (f, t, k, s) in enumerate((('NormalTree', (0.86, 0.95, 0.98), 0.85, 0.35), ('MapleTree', (1.15, 1.0, 0.82), 1.25, 1.0), ('BirchTree', (1.08, 1.06, 1.02), 1.1, 0.8), ('NormalTree', (1.06, 0.95, 0.84), 1.15, 0.24))):
        o.paste(ecorce(n / f'{f}_Bark.png', 256, t, k, s), (i * 256, 768))
    saigner(o).save(TEX / 'arbres.webp', quality=82, method=6, alpha_quality=88)
    h = Image.open(TEX / 'feuillage.webp').convert('RGBA')
    dores = ((92, 92, 40), (196, 178, 96))
    cases = [
        pre(21, 15, None, 46, 0.52, dores, 0.32, 1.0), pre(22, 9, corolle(5, 0.05, ((112, 30, 20), (184, 58, 38), (222, 112, 78)), (36, 22, 26)), 40, 0.42),
        pre(23, 14, corolle(9, 0.036, ((44, 52, 140), (86, 98, 196), (150, 160, 230)), (64, 44, 120)), 40, 0.42), pre(24, 5, digitale, 30, 0.34),
        pre(25, 15, corolle(11, 0.04, ((190, 194, 186), (236, 238, 228), (255, 255, 250)), (222, 172, 46), 0.8), 40, 0.42), pre(26, 0, None, 90, 0.62, VERTS, 0.36),
        larges(27), pre(28, 18, corolle(6, 0.026, ((150, 112, 20), (222, 184, 56), (246, 222, 120)), (170, 120, 30)), 44, 0.46),
    ]
    haut = Image.new('RGBA', (1024, 512))
    for i, c in enumerate(cases):
        haut.paste(c, (i % 4 * 256, i // 4 * 256))
    h.paste(saigner(haut), (0, 0))
    h.save(TEX / 'feuillage.webp', quality=84, method=6, alpha_quality=88)


if __name__ == '__main__':
    main(*sys.argv[1:])
