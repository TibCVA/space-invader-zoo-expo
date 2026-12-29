#!/usr/bin/env python3
"""Les grands tableaux du jeu, à partir des peintures de docs/reference/vague4 et vague5 (le Pays d'En-Bas).

    python3 tools/tableaux.py

Chaque tableau tient dans 120 Ko et ne se charge qu'au moment de sa scène. Un tableau à bannières a son « drap » : un
masque, à la même échelle, qui dit au jeu où poser la couleur de la maison. Les tentures rouges et vertes de la fête
sont d'abord ramenées à l'écru, pour prendre celles du vainqueur.
"""
import hashlib
import io
import json
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

RACINE = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
SOURCES = [os.path.join(RACINE, 'docs/reference', v) for v in ('vague4', 'vague5')]
IMAGES = os.path.join(RACINE, 'apps/client/public/img')
TAILLE = (1200, 800)
PLAFOND = 119_000

# contour de chaque étoffe, dans la peinture de 1536 × 1024 : « net » suit le bord, sinon c'est la teinte qui fait le tri
ETOFFES = {
    'cite_prise': [('net', [(893, 19), (905, 22), (920, 25), (937.5, 30.5), (950, 35.5), (960, 41.2), (970, 46.2), (982.5, 48), (995, 49), (1005, 52), (1015, 58), (1025, 64.5), (1037.5, 68), (1048.8, 71.2), (1056.2, 75.8), (1057, 83), (1051.2, 87.5), (1047.5, 96.2), (1046.2, 102.5), (1048.8, 112.5), (1052.5, 122.5), (1055.8, 135), (1048.8, 130), (1040, 122.5), (1032.5, 118.5), (1020, 116.2), (1007.5, 115), (995, 111.2), (985, 107.5), (972.5, 103.8), (962.5, 98.8), (952.5, 91.2), (942.5, 87.5), (927.5, 87), (915, 83), (905, 83), (894, 84.5)])],
    'victoire': [
        ('rouge', [(34, 6), (62, 14), (120, 56), (168, 58), (168, 334), (110, 308), (28, 282)]),
        ('ecru', [(222, 48), (250, 66), (300, 92), (314, 92), (314, 258), (300, 322), (216, 308)]),
        ('vert', [(1232, 92), (1290, 76), (1322, 50), (1330, 310), (1228, 320)]),
        ('ecru', [(1378, 82), (1440, 62), (1500, 14), (1506, 288), (1440, 316), (1376, 344)]),
    ],
    'defaite': [],
    'descente': [],
    'tresor': [],
}
NOMS = {'cite_prise': 'cite-prise', 'victoire': 'sacre'}


def etoffe(a: np.ndarray, teinte: str, contour) -> np.ndarray:
    zone = Image.new('L', (a.shape[1], a.shape[0]))
    ImageDraw.Draw(zone).polygon(contour, fill=255)
    if teinte == 'net':
        return np.asarray(zone.filter(ImageFilter.GaussianBlur(0.8))).astype(float) / 255
    r, v, b = a[..., 0], a[..., 1], a[..., 2]
    clair = r * 0.3 + v * 0.59 + b * 0.11
    dit = {'ecru': (clair > 88) & (r > b * 1.12), 'rouge': (r > v * 1.55) & (r > 34), 'vert': (v > b * 1.2) & (v >= r * 0.8) & (v > 24)}[teinte]
    m = Image.fromarray(((np.asarray(zone) > 0) & dit).astype(np.uint8) * 255)
    # les fils sombres d'un pli restent de l'étoffe, les grains de pierre qui lui ressemblent n'en sont pas
    m = m.filter(ImageFilter.MaxFilter(13)).filter(ImageFilter.MinFilter(17)).filter(ImageFilter.MaxFilter(5))
    return np.asarray(m.filter(ImageFilter.GaussianBlur(0.9))).astype(float) / 255


def ecrire(clef: str, nom: str, im: Image.Image, **reglages) -> dict:
    fichier = f'tableaux/{nom}.webp'
    tampon = io.BytesIO()
    if reglages:
        im.save(tampon, 'WEBP', method=6, **reglages)
    else:
        bas, haut = 5, 92
        while haut - bas > 1:
            q = (bas + haut) // 2
            tampon = io.BytesIO()
            im.save(tampon, 'WEBP', method=6, quality=q, use_sharp_yuv=True)
            bas, haut = (q, haut) if tampon.tell() <= PLAFOND else (bas, q)
        tampon = io.BytesIO()
        im.save(tampon, 'WEBP', method=6, quality=bas, use_sharp_yuv=True)
        print(f'{nom} : qualité {bas}')
    octets = tampon.getvalue()
    with open(os.path.join(IMAGES, fichier), 'wb') as f:
        f.write(octets)
    print(f'{fichier} : {len(octets)} octets')
    return {'clef': clef, 'fichier': fichier, 'categorie': 'tableau', 'largeur': im.width, 'hauteur': im.height, 'octets': len(octets), 'sha256': hashlib.sha256(octets).hexdigest()}


def main() -> None:
    os.makedirs(os.path.join(IMAGES, 'tableaux'), exist_ok=True)
    entrees = []
    for source, etoffes in ETOFFES.items():
        fichier = next(f for f in (os.path.join(d, f'tableau-{source}.webp') for d in SOURCES) if os.path.exists(f))
        a = np.asarray(Image.open(fichier).convert('RGB')).astype(float)
        drap = np.zeros(a.shape[:2])
        for teinte, contour in etoffes:
            m = etoffe(a, teinte, contour)
            drap = np.maximum(drap, m)
            if teinte in ('rouge', 'vert'):
                clair = a @ np.array([0.3, 0.59, 0.11])
                clair *= 150 / clair[m > 0.5].mean()
                ecru = np.clip(clair[..., None] * np.array([1.14, 0.98, 0.76]), 0, 255)
                a = a * (1 - m[..., None]) + ecru * m[..., None]
        nom = NOMS.get(source, source)
        clef = nom.replace('-', '_')
        entrees.append(ecrire(f'tableau_{clef}', nom, Image.fromarray(a.astype(np.uint8)).resize(TAILLE, Image.LANCZOS)))
        if etoffes:
            alpha = Image.fromarray((drap * 255).astype(np.uint8)).resize(TAILLE, Image.LANCZOS)
            masque = Image.merge('RGBA', [Image.new('L', TAILLE, 255)] * 3 + [alpha])
            entrees.append(ecrire(f'tableau_{clef}_drap', f'{nom}-drap', masque, quality=1, alpha_quality=70))

    chemin = os.path.join(IMAGES, 'manifeste.json')
    with open(chemin, encoding='utf-8') as f:
        manifeste = json.load(f)
    miennes = {e['clef'] for e in entrees}
    manifeste['entrees'] = [e for e in manifeste['entrees'] if e['clef'] not in miennes] + entrees
    with open(chemin, 'w', encoding='utf-8') as f:
        json.dump(manifeste, f, ensure_ascii=False, indent=1)
        f.write('\n')


if __name__ == '__main__':
    main()
