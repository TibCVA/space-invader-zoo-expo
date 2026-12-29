#!/usr/bin/env python3
"""Relève le bord avant de chaque bâtiment peint (là où il touche le sol).

Sortie : apps/client/src/cite/emprises.json, lue par plan.test.ts pour vérifier
qu'aucun ouvrage ne mord sur les murs. À relancer si un dessin change.
Unités : largeurs d'image, origine au pied du dessin, y vers le bas.
"""
import json
import pathlib

import numpy as np
from PIL import Image

RACINE = pathlib.Path(__file__).resolve().parent.parent / "apps/client"
PIED = 0.035
sortie = {}
for f in sorted((RACINE / "public/img/batiments").glob("*.webp")):
    if f.stem.startswith(("enceinte-", "bastion-", "donjon-")):  # taillés par enceintes.py, posés sur les murs et non sur un terrain
        continue
    a = np.asarray(Image.open(f).convert("RGBA")).astype(float) / 255
    n = a.shape[0]
    # l'ombre bleutée peinte sous le dessin est effacée au rendu : elle ne compte pas
    ombre = (a[..., 2] - 1.25 * np.maximum(a[..., 0], a[..., 1]) > 0.03) & (np.arange(n)[:, None] / n > 0.55)
    if f.stem.startswith("fades-"):  # dessins livrés sans ombre : ce bleu est de l'eau ou de l'améthyste
        ombre[:] = False
    plein = (a[..., 3] > 0.5) & ~ombre
    q = 32
    blocs = plein.reshape(128, n // 128, 128, n // 128).mean((1, 3)) > 0.4
    pts = []
    for c in range(q):
        k = 128 // q
        lignes = np.nonzero(blocs[:, c * k : (c + 1) * k].any(1))[0]
        if len(lignes) and 1 - PIED - (lignes[-1] + 1) / 128 < 0.3:  # plus haut : un toit ou une branche
            pts.append([round((c + 0.5) / q - 0.5, 3), round((lignes[-1] + 1) / 128 - 1 + PIED, 3)])
    sortie[f.stem] = pts
(RACINE / "src/cite/emprises.json").write_text(json.dumps(sortie, separators=(",", ":")) + "\n")
print(len(sortie), "dessins relevés")
