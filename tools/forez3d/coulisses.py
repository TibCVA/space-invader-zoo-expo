"""Sélection des faces du château complet du Granit, pièce autonome par pièce.

Depuis la racine, avec les dépendances de lieux3d (NumPy, embreex) et après
export des compléments, lancer dans un terminal

    OPENBLAS_NUM_THREADS=1 python tools/forez3d/coulisses.py > /tmp/masques.json

Seule la sortie standard reçoit la table JSON. Aucun export de maillage
et aucune publication. Le premier bit de l'octet est le bit faible. Il vaut
1 si le triangle peut être écarté du dessin de la variante. Les deux v sont
les CRC32 des binaires gzip. L'empreinte FNV-1a porte sur les indices entiers
dans l'ordre de fusion, ce qui protège aussi d'une inversion des pièces.

Les deux côtés de chaque triangle sont opaques dans le moteur. On garde et
on exclut des occultants les tissus animés, le feu des torches et les feuilles
ajourées. Aucune hypothèse sur la présence du sol ou d'une tour voisine.
Une campagne finie de rayons est un test de visibilité, pas une preuve
mathématique. Réexaminer les images si la sculpture ou le rendu change.
"""

import gzip
import json
import struct
import sys
import zlib

import numpy as np

from ornements import DESTINATION, FICHES, atelier


PILOTE = 'granit-enceinte-2'
PIECES = ('granit-capitole', 'granit-repaire', 'granit-donjon', PILOTE,
          'granit-enceinte-3', 'granit-enceinte-4', 'granit-enceinte-5',
          'cite-guilde', 'cite-marche', 'cite-taverne')


def lire(chemin):
    """Même ordre de sommets et même dépliage des écarts que batisse.ts."""
    fichier = chemin.read_bytes()
    brut = gzip.decompress(fichier)
    n, m, q = struct.unpack_from('<IIf', brut)
    if not n or not m or m % 3 or len(brut) != 12 + 25*n + 3*m:
        raise ValueError(chemin)
    a = np.frombuffer(brut, dtype='u1', offset=12).astype('i')

    def colonne(d, l):
        e = d[:l] + (d[l:2*l] << 8) + (d[2*l:3*l] << 16)
        return np.cumsum((e >> 1) ^ -(e & 1))

    p = np.column_stack([colonne(a[k*3*n:], n) for k in range(3)])*q/32767
    i = colonne(a[25*n:], m).reshape(-1, 3)
    mat = np.column_stack([np.cumsum(a[k*n:(k+1)*n]) % 256 for k in range(18, 22)])
    if i.min() < 0 or i.max() >= n:
        raise ValueError(chemin)
    return p, i, mat, f'{zlib.crc32(fichier):08x}'


def assembler(nom):
    # Le rempart déjà validé remplace le socle entier, sans ornement séparé.
    if nom == PILOTE:
        return (*lire(DESTINATION.parent / f'{nom}.bin'), '')
    p, i, a, v = lire(atelier.SORTIE / f'{nom}.bin')
    if v != FICHES[nom]['v']:
        raise ValueError(f'{nom} ne correspond plus à sa fiche')
    q, j, b, w = lire(DESTINATION / f'{nom}.bin')
    return np.vstack([p, q]), np.vstack([i, j+len(p)]), np.vstack([a, b]), v, w


def directions(n):
    """Les six axes puis une spirale au nombre d'or sur la sphère entière."""
    j = np.arange(n)
    z = 2*(j+.5)/n-1
    w = j*np.pi*(3-np.sqrt(5))
    rayon = np.sqrt(1-z*z)
    return np.vstack([np.eye(3), -np.eye(3), np.column_stack([rayon*np.cos(w), rayon*np.sin(w), z])])


def dedans(p, i, candidats, occultants, poids, nombre):
    """Depuis le triangle, rejeter la moindre ouverture sur le ciel.

    Décaler l'origine vers le côté testé pour ne pas rencontrer sa propre
    face. Les points du bord restent juste en deçà de l'arête commune.
    """
    scene = atelier.Rayons(p, i[occultants])
    t = p[i]
    v = np.cross(t[:, 1]-t[:, 0], t[:, 2]-t[:, 0])
    normale = v/np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-20)
    points = poids @ t
    ids = np.flatnonzero(candidats)
    for d in directions(nombre):
        if not len(ids):
            break
        sens = np.where(normale[ids] @ d >= 0, 1, -1)[:, None]
        origine = points[ids] + (1e-5*sens*normale[ids] + d*1.5e-6)[:, None, :]
        origine = origine.reshape(-1, 3)
        hit = scene.toucher(origine, np.broadcast_to(d, origine.shape))
        ids = ids[(hit.reshape(len(ids), -1) < 1e5).all(axis=1)]
    resultat = np.zeros(len(i), bool)
    resultat[ids] = True
    return resultat


def dehors(p, i, fixes, nombre, taille):
    """Rendre des vues orthographiques indépendantes, dessous compris.

    Chaque rayon de la grille conserve le premier triangle rencontré.
    Décaler la grille à chaque vue évite de manquer toujours la même fente.
    """
    ids = np.flatnonzero(fixes)
    scene = atelier.Rayons(p, i[ids])
    vu = np.zeros(len(i), bool)
    u = np.arange(taille, dtype='f')/taille
    grille = np.array(np.meshgrid(u, u)).reshape(2, -1).T
    hasard = np.random.default_rng(4907)
    for d in directions(nombre):
        x = np.cross(d, np.eye(3)[np.argmin(np.abs(d))])
        x = x/np.linalg.norm(x)
        base = np.array([x, np.cross(d, x)])
        q = p @ base.T
        origine = (q.min(0) + (grille + hasard.random(2)/taille)*np.ptp(q, axis=0)) @ base
        origine += ((p @ d).max()+1)*d
        tir = np.repeat(np.asarray([-d], 'f'), len(origine), axis=0)
        faces = scene.scene.run(np.asarray(origine, 'f'), tir, query='INTERSECT')
        vu[ids[np.unique(faces[faces >= 0])]] = True
    return vu


def selection(p, i, mat):
    couche, eclat, _, vent = mat.T
    protege = (vent > 0) | (couche == 13) | ((couche == 12) & (eclat == 255))
    fixes = ~protege[i].any(axis=1)
    # Sept points et 73 directions pour éliminer les faces les plus exposées.
    premier = np.vstack([np.eye(3)*.9997+.0001, [[1/3]*3], (1-np.eye(3))*.49985+.0001])
    essais = dedans(p, i, fixes, fixes, premier, 67)

    # Quinze points par triangle, sur les arêtes et au milieu. Les premiers
    # admis restent masqués par des faces gardées à coup sûr. Les autres
    # passent un deuxième examen après réintégration des fragments visibles.
    grille = np.array([[a, b, 4-a-b] for a in range(5) for b in range(5-a)])/4
    grille = grille*(1-3*.0003)+.0003
    certains = dedans(p, i, essais, fixes & ~essais, grille, 141)
    restants = dedans(p, i, essais & ~certains, fixes, grille, 141)
    visibles = dehors(p, i, fixes, 85, 216)
    candidats = (certains | restants) & ~visibles
    admis = dedans(p, i, candidats & ~certains, fixes & ~candidats, grille, 141)
    retirer = ((certains & candidats) | admis) & ~dehors(p, i, fixes, 34, 248)

    # Aucun groupe retiré ne peut servir d'écran aux autres. Contrôler aussi
    # la silhouette englobante calculée sur les seuls indices conservés.
    assert not (retirer & ~fixes).any()
    assert not (retirer & visibles).any()
    avant, apres = p[i.ravel()], p[i[~retirer].ravel()]
    assert np.array_equal(avant.min(0), apres.min(0))
    assert np.array_equal(avant.max(0), apres.max(0))
    return retirer


def table(nom):
    p, i, mat, v, relief = assembler(nom)
    retirer = selection(p, i, mat)
    h = 2166136261
    for indice in i.ravel():
        h = ((h ^ int(indice))*16777619) & 0xffffffff
    masque = np.packbits(retirer, bitorder='little').tobytes().hex()
    return dict(v=v, relief=relief, avant=len(i), apres=int((~retirer).sum()),
                masque=masque, empreinte=f'{h:08x}')


if __name__ == '__main__':
    donnees = {}
    for cle in sys.argv[1:] or PIECES:
        entree = table(cle)
        print(cle, entree['avant'], '→', entree['apres'], file=sys.stderr)
        donnees[cle] = entree
    print(json.dumps(donnees, indent=2))
