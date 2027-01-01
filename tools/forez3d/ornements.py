"""L'atelier des ajouts en volume. Les pièces restent dans le repère de la fiche historique."""
import json
import sys
import zlib
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'lieux3d'))
import atelier

FICHES = json.loads(atelier.FICHES.read_text())
DESTINATION = atelier.SORTIE / 'refonte' / 'bati'


def ouvrage(nom, graine=None):
    if nom not in FICHES or nom in ('temple', 'granit-enceinte-2'):
        raise ValueError(nom)
    o = atelier.Ouvrage(nom, zlib.crc32(nom.encode()) if graine is None else graine)
    o.fin = False
    return o


def livrer(o, **options):
    """Le binaire contient la sculpture complémentaire seule. Aucune écriture dans le registre."""
    def verifier(nom, fiche):
        boite = fiche['boite']
        ref = FICHES[nom]['boite']
        ecarts = [max(0, (v - a) * (-1 if i < 3 else 1)) for i, (v, a) in enumerate(zip(boite, ref))]
        if max(ecarts) > .02:
            print(nom, 'débords x y z min/max', [round(e, 3) for e in ecarts])
    if o.nom not in FICHES or not o.lots:
        raise ValueError(o.nom)
    with patch.object(atelier, 'SORTIE', DESTINATION), patch.object(atelier, 'inscrire', verifier):
        o.finir(**dict(dict(rayons=32, decoupe=2.4, ao=.84, crasse=.29, mousse=.24), **options))
