"""Finition de l'atelier du jeu, dans un répertoire réservé aux deux essais."""
import sys
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'lieux3d'))
import atelier


def finir(o, **options):
    assert o.nom in ('temple', 'granit-enceinte-2')
    with patch.object(atelier, 'SORTIE', atelier.SORTIE / 'refonte'), \
         patch.object(atelier, 'inscrire', lambda nom, fiche: print(nom, fiche)):
        o.finir(**options)
