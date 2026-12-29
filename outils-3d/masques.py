"""Masques des panoramas de cité : rouge = eau courante, vert = feuillage.

    python masques.py apps/client/public/img/cites [fades]

L'eau est cherchée le long d'un tracé posé à la main, puis affinée par la couleur ;
le feuillage par la teinte seule. Écrit `profondeur/<nom>-masque.webp`.
"""
import sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

racine = sys.argv[1]
# (points du lit en pixels de l'image, demi-largeur)
LITS = {
    'granit': [((520, 262, 8), (575, 300, 12), (560, 350, 16), (530, 400, 20), (470, 470, 26), (440, 520, 30))],
    'granit-portrait': [((395, 320, 14), (370, 400, 26), (300, 440, 26), (330, 490, 30), (380, 540, 36), (260, 600, 36), (180, 650, 40), (200, 720, 46), (110, 850, 50))],
    'ermitage': [((1640, 275, 40), (1500, 310, 60), (1420, 360, 62), (1450, 440, 56), (1520, 530, 72), (1440, 610, 80), (1300, 690, 80), (1190, 760, 70), (1170, 860, 74), (1170, 960, 84), (1190, 1060, 96), (1190, 1152, 110))],
    'ermitage-portrait': [((980, 560, 40), (880, 640, 50), (880, 740, 50), (900, 830, 50), (820, 910, 60), (730, 990, 54), (690, 1080, 50), (690, 1190, 50), (670, 1280, 50), (660, 1400, 50), (610, 1500, 80), (500, 1620, 90), (440, 1760, 110), (420, 1900, 130), (420, 2048, 140))],
    # la cascade du fond, puis le ruisseau et son bras de droite
    'fades': [((417, 45, 100), (442, 150, 95), (467, 260, 80), (512, 325, 60), (622, 440, 62), (752, 450, 50)), ((1277, 330, 50), (1192, 395, 40), (1242, 470, 60), (1252, 520, 60), (1122, 560, 60), (1092, 650, 55), (1122, 690, 45), (1012, 760, 70), (1062, 830, 70), (1122, 920, 80), (1112, 1010, 90)), ((1372, 235, 40), (1292, 330, 40)), ((1522, 520, 46), (1622, 545, 20))],
    'fades-portrait': [((150, 180, 40), (230, 260, 95), (240, 380, 90), (240, 470, 80), (190, 560, 40), (280, 640, 50)), ((780, 500, 50), (680, 620, 50), (640, 660, 30)), ((510, 700, 50), (600, 800, 70), (460, 880, 80), (420, 1010, 60), (520, 1080, 60), (440, 1190, 70), (310, 1290, 100), (330, 1380, 110), (560, 1440, 120)), ((800, 830, 34), (880, 860, 34))],
}
SEUL = sys.argv[2] if len(sys.argv) > 2 else ''
for nom, lits in LITS.items():
    if SEUL and nom.split('-')[0] != SEUL:
        continue
    im = Image.open(f"{racine}/{nom.split('-')[0]}-midi{'-portrait' if 'portrait' in nom else ''}.webp").convert('RGB')
    w, h = im.size
    lit = Image.new('L', im.size)
    d = ImageDraw.Draw(lit)
    for l in lits:
        for (x0, y0, r0), (x1, y1, r1) in zip(l, l[1:]):
            for k in np.linspace(0, 1, 60):
                x, y, r = x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, r0 + (r1 - r0) * k
                d.ellipse((x - r, y - r * .8, x + r, y + r * .8), fill=255)
    a = np.asarray(im, np.float32) / 255
    lit = nd.gaussian_filter(np.asarray(lit, np.float32) / 255, 5)
    r, v, b = a[..., 0], a[..., 1], a[..., 2]
    bleu = nd.gaussian_filter(np.clip((b - r) * (9 if 'granit' in nom else 7) + (.55 if 'granit' in nom else .25), 0, 1), 3)
    eau = np.clip((lit * bleu - .35) * 3, 0, 1)
    vert = np.clip((v - b) * 7 - .15, 0, 1) * np.clip((v - r) * 14 + .75, 0, 1)
    vert = np.clip(nd.gaussian_filter(vert, 6) * 1.5 - .12, 0, 1) * (1 - eau)
    k = 960 / max(w, h)
    m = np.stack([eau, vert, np.zeros_like(eau)], -1)
    Image.fromarray((m * 255).astype(np.uint8)).resize((round(w * k), round(h * k)), Image.LANCZOS).save(f'{racine}/profondeur/{nom}-masque.webp', quality=88, method=6)
    print(nom, f'eau {eau.mean():.3f} feuillage {vert.mean():.3f}')
