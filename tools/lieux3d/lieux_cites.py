"""Les cités de la carte d'aventure : elles grandissent couche après couche avec ce qu'on y bâtit.

    python tools/lieux3d/lieux_cites.py [nom …]

Toutes les enceintes partagent le même tracé (`TRACE`, en mètres, la porte devant) et la même échelle :
chaque niveau de défense s'ajoute au précédent sans rien déplacer. `carte/lieux.ts` les assemble et le
jeu fond le tout en une seule géométrie, donc un seul appel de dessin par ville.
"""
import math
import sys

import numpy as np

from atelier import OR
from lieux_villes import (ARDOISE, BLONDE, CLAIR, GRANIT, GRANIT_BLOND, LAUZE, MOUSSUE, ROUGE, VERDET, Ouvrage, chataigner, contrefort,
                          corps, croupe, epi, fanion, kiosque, marches, merlons, ogive, pans, pic, pol, torche, tour_carree)

# le tracé, de la gauche de la porte à sa droite en passant par le fond
TRACE = [(-1.3, 5.0), (-4.3, 4.2), (-5.6, 0.2), (-4.1, -4.2), (4.1, -4.2), (5.6, 0.2), (4.3, 4.2), (1.3, 5.0)]
COINS = TRACE[1:-1]
BOIS = 0xE9C48C


def pan_de(a, b):
    """Milieu, cap (le dehors en +z) et longueur d'un pan du tracé."""
    (x0, z0), (x1, z1) = a, b
    mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
    t = math.degrees(math.atan2(-(z1 - z0), x1 - x0))
    dehors = math.sin(math.radians(t)) * mx + math.cos(math.radians(t)) * mz
    return (mx, mz), t if dehors > 0 else t + 180, math.hypot(x1 - x0, z1 - z0)


def pieu(o, x, z, r, h, teinte, n=5):
    g = o.hasard
    return o.tournage([(r, -0.2), (r * 0.94, h), (0, h + r * 2.1)], 'ecorce', teinte, n, (x, 0, z), (g.uniform(-3, 3), g.uniform(0, 90), g.uniform(-3, 3)), repete=1, vif=30)


def pave_rond(o, rayon, y, teinte, n=18):
    """Une cour pavée : texture projetée à plat, pour que les pavés ne filent pas vers le centre."""
    P = [(0, y, 0)] + [(pol(360 / n * i, rayon)[0], y - 0.05, pol(360 / n * i, rayon)[1]) for i in range(n)]
    return o.brut(P, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], 'moellon', teinte, doux=1)


# ── ce que toutes les cités ont ──────────────────────────────────────────────

def cour():
    """La terre battue, et le chemin qui descend de la porte."""
    o = Ouvrage('cite-cour', 1)
    g = np.random.default_rng(5)
    n = 22
    P, I = [(0, 0.09, 0)], []
    for i in range(n):
        a = 360 / n * i
        x, z = pol(a, 5.5 + g.uniform(-0.35, 0.35))
        P.append((x, 0.07, z))
    for i in range(n):
        x, _, z = P[1 + i]
        P.append((x * 1.08, -0.12, z * 1.08))
    for i in range(n):
        j = (i + 1) % n
        I += [(0, 1 + i, 1 + j), (1 + i, 1 + n + i, 1 + n + j), (1 + i, 1 + n + j, 1 + j)]
    o.brut(P, I, 'enduit', (0.62, 0.46, 0.29), doux=1)
    o.nappe(lambda u, v: ((u - 0.5) * (1.9 + 0.5 * v) * 1.0, 0.085 - 0.2 * max(0, v - 0.8), 4.6 + v * 2.6), 'moellon', (0.8, 0.7, 0.54), 1, 3, 0, 2, 2.6)
    o.finir(budget=200, decoupe=6, mousse=0.0, crasse=0.0)


def chaumiere(o, l, p, h, toit, mat, teinte_toit, mur=CLAIR, soubassement=GRANIT_BLOND, chem=True, porte=True):
    """Une maisonnette : soubassement de pierre, pans de bois, gros toit."""
    o.pave(l, h * 0.42 + 0.2, p, 'moellon', soubassement, (0, -0.2, 0), biseau=0)
    o.pave(l * 0.98, h * 0.58, p * 0.98, 'enduit', mur, (0, h * 0.42, 0), biseau=0)
    for s in (-1, 1):
        o.pignon(p * 0.98, toit, (s * (l / 2 - 0.12), h, 0), 90 * s, teinte=mur, ep=0.2)
        for q in (-1, 1):
            o.pave(0.15, h * 0.6, 0.15, 'bois_sombre', at=(s * (l / 2 - 0.05), h * 0.42, q * (p / 2 - 0.05)), biseau=0)
    o.pave(l, 0.14, p * 1.01, 'bois_sombre', at=(0, h * 0.42 - 0.05, 0), biseau=0)
    pans(o, l, p, toit, (0, h - 0.04, 0), matiere=mat, teinte=teinte_toit, nu=3, nv=3, debord=0.3, rive=0.22, fait=0.17, creux=0.09)
    if porte:
        o.pave(0.5, h * 0.72, 0.08, 'planche', 0x8A5A36, (-l * 0.2, 0, p / 2 + 0.02), biseau=0)
        o.pave(0.66, 0.12, 0.14, 'bois_sombre', at=(-l * 0.2, h * 0.72, p / 2 + 0.03), biseau=0)
    o.fenetre(0.36, 0.4, (l * 0.24, h * 0.46, p / 2 + 0.01), arche=False, cadre='bois_sombre', appui=False)
    o.fenetre(0.32, 0.38, (l / 2, h * 0.5, 0), 90, arche=False, cadre='bois_sombre', appui=False)
    if chem:
        o.cheminee(toit + 0.45, (l * 0.28, h, -p * 0.16), 0.34, teinte=GRANIT_BLOND)
    return o


def maison(k):
    """Trois maisonnettes à semer dans la cour ; la teinte des toits suit la faction dans le jeu."""
    o = Ouvrage(f'cite-maison-{k}', 60 + k)
    if k == 1:
        chaumiere(o, 2.3, 1.7, 1.15, 1.15, 'ardoise', ARDOISE)
        o.buisson((-1.35, 0, 0.7), 0.26)
    elif k == 2:
        chaumiere(o, 1.7, 1.6, 1.35, 1.25, 'ardoise', ARDOISE, chem=True)
        o.tonneau((1.15, 0, 0.6), 0.6)
    else:
        chaumiere(o, 2.0, 1.6, 0.9, 1.2, 'chaume', (1.25, 1.0, 0.6), chem=False)
        o.tournage([(0.55, -0.1), (0.62, 0.35), (0.42, 0.85), (0, 1.15)], 'chaume', 0xF6D98A, 9, (1.55, 0, -0.1), vif=80)
    o.finir(budget=700, decoupe=4, mousse=0.2)


def hameau():
    """Le cœur du hameau : la maison du bailli, le puits, le tilleul. Pas encore d'hôtel de ville."""
    o = Ouvrage('cite-hameau', 70)
    with o.repere((-0.5, 0, -0.9), 0):
        chaumiere(o, 3.1, 2.2, 1.35, 1.5, 'ardoise', ARDOISE, porte=False)
        o.porte(0.62, 1.1, (-0.62, 0, 1.12), teinte=0x9A7850, arche=False, cadre='bois_sombre')
        o.lucarne(0.62, 0.5, (0.55, 1.75, 0.86), teinte=ARDOISE, prof=0.7)
    # le puits
    with o.repere((1.75, 0, 1.0)):
        o.tournage([(0.55, -0.1), (0.52, 0.55), (0.36, 0.55), (0.36, 0.2)], 'moellon', GRANIT_BLOND, 9)
        for s in (-1, 1):
            o.pave(0.12, 1.35, 0.12, 'bois_sombre', at=(s * 0.48, 0, 0), biseau=0)
        croupe(o, 1.1, 0.8, 0.5, (0, 1.3, 0), nu=1, nv=2, bout=False, debord=0.12)
    # le tilleul de la place
    o.tube([(2.5, -0.1, -1.6), (2.45, 1.1, -1.6), (2.6, 2.0, -1.7)], [0.26, 0.2, 0.12], 'ecorce', 0xCDB998, 6)
    for x, y, z, r in ((2.5, 2.7, -1.7, 1.15), (3.1, 2.2, -1.1, 0.75), (1.8, 2.25, -1.4, 0.7)):
        o.feuillage(r, r * 0.85, r, int(46 * r * r), 0.85, 0x6E9A3A, 1, (x, y, z))
    o.finir(budget=2000, decoupe=4, mousse=0.25)


def taverne():
    """La taverne du bourg, reconnaissable à ses lucarnes allumées, son enseigne et ses tonneaux."""
    o = Ouvrage('cite-taverne', 71)
    chaumiere(o, 2.7, 1.9, 1.3, 1.35, 'ardoise', ARDOISE, mur=CLAIR)
    for x in (-0.6, 0.6):
        o.lucarne(0.6, 0.48, (x, 1.62, 0.78), teinte=ARDOISE, prof=0.7)
    o.enseigne((-1.38, 1.6, 0.55), -90)
    for x, z, h in ((0.75, 1.35, 0.6), (1.15, 1.25, 0.55), (0.95, 1.62, 0.5)):
        o.tonneau((x, 0, z), h)
    o.finir(budget=1900, decoupe=4, mousse=0.2)


def marche():
    """La halle du marché : un grand toit sur poteaux, des toiles rayées autour."""
    o = Ouvrage('cite-marche', 72)
    for x in (-0.95, 0.95):
        for z in (-0.7, 0.7):
            o.pave(0.22, 1.2, 0.22, 'bois', 0xE8CFA2, (x, 0, z), biseau=0)
            o.pave(0.34, 0.4, 0.34, 'moellon', GRANIT_BLOND, (x, 0, z), biseau=0)
    croupe(o, 2.2, 1.7, 1.0, (0, 1.2, 0), nu=2, nv=3, faite=0.8, debord=0.22)
    o.auvent(1.7, 0.8, (0, 1.15, 0.95), teintes=(0xC0392B, 0xF3E6C8), bandes=5, chute=0.3, poteaux=0.75)
    for i, (x, z, c) in enumerate(((-0.5, 1.35, 0xE08A2C), (0.05, 1.4, 0x7FA83A), (0.55, 1.35, 0xC8442E))):
        o.pave(0.42, 0.34, 0.4, 'planche', 0xC2935E, (x, 0, z), 0, biseau=0)
        o.roche(0.36, 0.2, 0.34, 9 + i, 0, c, (x, 0.32, z), matiere='uni', facettes=30, doux=1)
    o.finir(budget=1200, decoupe=4, mousse=0.1)


def guilde():
    """La tour des mages : fût clair, balcon de bois, flèche haute et cristal qui veille jour et nuit."""
    o = Ouvrage('cite-guilde', 73)
    o.tournage([(1.02, -0.2), (0.98, 0.35), (0.84, 0.5), (0.78, 2.5)], 'moellon', GRANIT_BLOND, 10, vif=50)
    o.tournage([(0.78, 2.45), (1.12, 2.7), (1.12, 2.82), (0.98, 2.82), (0.98, 3.6)], 'enduit', CLAIR, 10, vif=30)
    for i in range(10):
        x, z = pol(36 * i + 18, 0.99)
        o.pave(0.13, 0.8, 0.1, 'bois_sombre', at=(x, 2.8, z), tour=36 * i + 18, biseau=0)
    o.poivriere(1.36, 2.3, (0, 3.55, 0), 'ardoise', ARDOISE, 10, epi=False)
    # le cristal, tenu par trois griffes d'or
    o.tournage([(0, -0.1), (0.3, 0.28), (0.24, 0.62), (0, 1.05)], 'uni', 0x46F0D8, 6, (0, 5.85, 0), vif=10, eclat=0.9)
    for i in range(3):
        a = 120 * i
        o.tube([(*[pol(a, 0.12)[0]], 5.6, pol(a, 0.12)[1]), (pol(a, 0.42)[0], 6.0, pol(a, 0.42)[1]), (pol(a, 0.26)[0], 6.5, pol(a, 0.26)[1])], 0.05, 'or', OR, 4)
    o.foyers.append((0, 6.2, 0))
    o.porte(0.6, 1.1, (0, 0.1, 0.86), teinte=0x9A7850)
    o.portes.clear()
    for a in (0, 72, -72):
        x, z = pol(a, 0.98)
        o.fenetre(0.4, 0.62, (x, 2.92, z), a, cadre='bois_sombre', appui=False)
    x, z = pol(35, 0.8)
    o.fenetre(0.3, 0.55, (x, 1.45, z), 35, appui=False)
    o.finir(budget=1600, decoupe=4, mousse=0.15)


def hotel_ville_2():
    """La maison de ville : deux étages de pans de bois en saillie, la tourelle d'escalier et sa flèche."""
    o = Ouvrage('hotel-ville-2', 42)
    corps(o, 5.6, 1.7, 3.0, teinte=GRANIT_BLOND, nc=4)
    o.pave(5.9, 1.35, 3.3, 'enduit', CLAIR, (0, 1.7, 0), biseau=0.02)
    o.pave(6.0, 0.18, 3.4, 'bois_sombre', at=(0, 1.62, 0), biseau=0)
    for t, z, l, k in ((0, 1.66, 5.9, 7), (90, 2.96, 3.3, 4), (-90, 2.96, 3.3, 4)):
        with o.repere((0, 0, 0), t):
            o.colombage(l, 1.35, (0, 1.7, z), 0, k, e=0.13)
    for x in (-2.1, -0.95, 0.2):
        o.fenetre(0.46, 0.62, (x, 2.05, 1.7), arche=False, cadre='bois_sombre', appui=False)
        o.fenetre(0.42, 0.6, (x, 0.6, 1.51), arche=False)
    for s in (-1, 1):
        o.pignon(3.3, 2.1, (s * 2.8, 3.05, 0), 90 * s, teinte=CLAIR, ep=0.26)
        o.fenetre(0.46, 0.62, (s * 2.95, 3.4, 0), 90 * s, arche=False, cadre='bois_sombre', appui=False)
    pans(o, 5.9, 3.3, 2.1, (0, 3.0, 0), nu=6, nv=4, debord=0.34, creux=0.1, epis=True)
    for x in (-1.7, -0.3):
        o.lucarne(0.78, 0.66, (x, 3.55, 1.3), teinte=ARDOISE, prof=1.0)
    # la tourelle d'escalier, plus haute que le toit
    with o.repere((1.75, 0, 1.75)):
        o.tournage([(1.0, -0.2), (0.95, 0.4), (0.84, 0.6), (0.8, 4.6)], 'moellon', GRANIT_BLOND, 10, vif=50)
        o.tournage([(0.8, 4.55), (1.02, 4.78), (1.02, 5.5)], 'enduit', CLAIR, 10, vif=30)
        for a in (0, 60, -60):
            x, z = pol(a, 1.02)
            o.fenetre(0.36, 0.5, (x, 4.88, z), a, arche=False, cadre='bois_sombre', appui=False)
        o.poivriere(1.32, 2.4, (0, 5.45, 0), 'ardoise', ARDOISE, 10)
        o.fenetre(0.34, 0.6, (0.42, 2.6, 0.72), 30, appui=False)
        o.porte(0.72, 1.3, (0, 0.1, 0.9), teinte=0x9A7850)
        o.banniere(0.4, 1.5, (0, 4.1, 0.86))
    marches(o, 1.2, 2, (1.75, 0.1, 2.75), h=0.1, p=0.28)
    # le porche
    with o.repere((-1.6, 0, 1.9)):
        for s in (-1, 1):
            o.pave(0.2, 1.1, 0.2, 'bois', 0xE8CFA2, (s * 0.6, 0, 0.45), biseau=0)
        croupe(o, 1.4, 1.1, 0.55, (0, 1.05, 0.05), nu=2, nv=2, bout=False, debord=0.14)
    o.cheminee(1.5, (-2.2, 4.0, -0.55), 0.5, teinte=GRANIT_BLOND)
    o.finir(budget=4600, decoupe=3, mousse=0.2)


def hotel_ville_3():
    """Le palais de la ville : l'arcade, le beffroi à l'horloge d'or, les tourelles d'angle."""
    o = Ouvrage('hotel-ville-3', 43)
    corps(o, 6.4, 3.0, 3.2, (0, 0, -0.3), teinte=GRANIT_BLOND, nc=5)
    o.pave(6.55, 0.2, 3.35, 'taille', 0xDAD4C6, (0, 1.55, -0.3), biseau=0)
    croupe(o, 6.4, 3.2, 2.1, (0, 2.98, -0.3), nu=6, nv=3, debord=0.3)
    # l'arcade en saillie et son balcon
    for x in (-2.35, -1.25, 1.25, 2.35):
        o.pave(0.34, 1.5, 0.34, 'taille', 0xE0D9CA, (x, 0, 1.95), biseau=0)
    o.pave(6.0, 0.34, 1.0, 'taille', 0xE0D9CA, (0, 1.45, 1.65), biseau=0.03)
    for i in range(13):
        o.pave(0.13, 0.42, 0.13, 'taille', 0xE9E3D6, (-2.9 + i * 0.483, 1.78, 2.08), biseau=0)
    o.pave(6.0, 0.1, 0.2, 'taille', 0xE9E3D6, (0, 2.18, 2.08), biseau=0)
    for x in (-2.5, -1.65, 1.65, 2.5):
        ogive(o, 0.46, 0.95, (x, 1.85, 1.32), meneau=False)
        o.pave(0.7, 1.15, 0.05, 'uni', 0x2A211B, (x * 0.94, 0, 1.33), biseau=0)
    # le beffroi
    with o.repere((0, 0, 0.75)):
        corps(o, 1.9, 5.6, 1.9, teinte=GRANIT_BLOND, nc=9, evase=0.95)
        o.pave(2.1, 0.22, 2.1, 'taille', 0xE0D9CA, (0, 3.3, 0), biseau=0)
        o.porte(0.95, 1.6, (0, 0.24, 0.98), teinte=0x9A7850)
        for a in (0, 90, -90):
            with o.repere((0, 0, 0), a):
                o.tournage([(0.72, 0), (0.72, 0.1), (0.6, 0.13), (0, 0.13)], 'or', OR, 14, (0, 4.35, 0.9), (90, 0, 0), vif=20)
                o.tournage([(0.56, 0.0), (0, 0.02)], 'uni', 0xFFF1CC, 14, (0, 4.35, 1.035), (90, 0, 0), eclat=0.4)
                o.pave(0.08, 0.44, 0.04, 'uni', 0x2A211B, (0, 4.35, 1.08), biseau=0)
                o.pave(0.3, 0.08, 0.04, 'uni', 0x2A211B, (0.13, 4.32, 1.08), biseau=0)
        merlons(o, 1.8, 1.8, (0, 5.6, 0), n=3, m=3, teinte=GRANIT_BLOND)
        for x in (-0.62, 0.62):
            for z in (-0.62, 0.62):
                o.pave(0.2, 1.0, 0.2, 'taille', 0xE0D9CA, (x, 5.7, z), biseau=0)
        o.tournage([(0.4, 0), (0.32, 0.14), (0.24, 0.45), (0, 0.6)], 'or', 0xC98F38, 8, (0, 5.95, 0))
        croupe(o, 1.5, 1.5, 2.1, (0, 6.65, 0), nu=2, nv=3, faite=0, debord=0.24)
        for s in (-1, 1):
            o.banniere(0.42, 1.7, (s * 0.72, 3.2, 1.02))
    marches(o, 1.9, 3, (0, 0.24, 1.75), h=0.12, p=0.3)
    # les tourelles
    for s in (-1, 1):
        with o.repere((s * 3.2, 0, 1.25)):
            o.tournage([(0.72, -0.2), (0.7, 0.3), (0.6, 0.45), (0.6, 3.4), (0.74, 3.55), (0.74, 4.0)], 'moellon', GRANIT_BLOND, 9, vif=40)
            o.poivriere(0.95, 1.7, (0, 3.98, 0), 'ardoise', ARDOISE, 9)
            o.fenetre(0.28, 0.6, (0, 2.1, 0.6), appui=False)
    for x in (-1.9, 1.9):
        o.lucarne(0.7, 0.55, (x, 3.45, 1.0), teinte=ARDOISE, prof=0.9)
    o.finir(budget=5400, decoupe=3, mousse=0.15)


def granit_repaire():
    """Le nid de la guivre, tel qu'on le voit de loin : une tour rompue, son nid de lances et ses œufs d'or."""
    o = Ouvrage('granit-repaire', 74)
    for i in range(6):
        x, z = pol(60 * i + 20, 1.0)
        pic(o, 0.95, 0.9, 0.75, i, (x, -0.1, z), 60 * i, 0xA6A8B2, 5)
    o.tournage([(0.95, -0.1), (0.8, 0.8), (0.74, 2.9), (0.98, 3.15), (0.98, 3.5), (0, 3.5)], 'moellon', GRANIT, 10, vif=40)
    o.tournage([(0.7, 3.4), (1.25, 3.95), (1.15, 4.1), (0.75, 3.7), (0, 3.65)], 'chaume', 0xC79A5A, 10, vif=30)
    g = np.random.default_rng(3)
    for i in range(11):
        a = 360 / 11 * i
        x, z = pol(a, 1.05)
        o.tube([(x * 0.7, 3.5, z * 0.7), (x * 1.35, 4.15 + g.uniform(0, 0.35), z * 1.35)], [0.07, 0.03], 'bois_sombre', 0xD8C0A0, 3)
    for x, z, c in ((-0.3, 0.1, OR), (0.32, 0.2, 0xF4E6C4), (0.02, -0.32, OR)):
        o.tournage([(0, 0), (0.24, 0.14), (0.25, 0.3), (0.13, 0.52), (0, 0.6)], 'or' if c == OR else 'uni', c, 8, (x, 3.68, z), vif=80)
    o.banniere(0.5, 1.4, (0, 3.0, 0.82))
    ogive(o, 0.36, 0.8, (0.62, 1.7, 0.5), 50, meneau=False)
    o.finir(budget=1700, decoupe=4, mousse=0.2)


def ermitage_repaire():
    """La vasque du dragon d'eau : la grotte moussue, la lueur turquoise et le long cou qui en sort."""
    o = Ouvrage('ermitage-repaire', 75)
    o.roche(2.3, 2.1, 1.3, 4, 1, 0xAEB694, (0, 0, -0.75), facettes=12)
    for x, z, k in ((-1.05, 0.1, 0.9), (1.05, 0.0, 1.0), (-0.95, 0.8, 0.6), (1.0, 0.85, 0.6)):
        o.roche(k, k * 0.8, k, int(k * 90 + x * 9), 0, 0xC2C6A6, (x, 0, z), facettes=10)
    o.bassin(1.0, (0, 0.22, 0.45), 0x35D4C8, 0.85, 14, 0.45)
    o.tournage([(0.55, 0), (0, 0.02)], 'uni', 0x46F0D8, 9, (0, 0.75, -0.1), (90, 0, 0), eclat=0.5)
    cou = [(-0.25, 0.1, 0.35), (-0.45, 0.8, 0.45), (-0.1, 1.5, 0.35), (0.25, 2.0, 0.55), (0.3, 2.05, 0.95)]
    o.tube(cou, [0.3, 0.28, 0.23, 0.2, 0.12], 'uni', 0x1F7F86, 7)
    o.tube([(0.32, 2.0, 0.85), (0.32, 1.98, 1.25), (0.32, 1.92, 1.5)], [0.2, 0.17, 0.09], 'uni', 0x2A97A0, 6)
    for s in (-1, 1):
        o.tube([(0.3 + s * 0.1, 2.15, 0.85), (0.3 + s * 0.24, 2.5, 0.6)], [0.07, 0.02], 'uni', 0xF0E0B0, 4)
        o.pave(0.08, 0.08, 0.08, 'uni', 0xFFD35A, (0.32 + s * 0.15, 2.08, 1.12), biseau=0, eclat=1.0)
    for x, y, z, r in ((-0.6, 2.0, -0.8, 0.6), (0.6, 1.9, -0.9, 0.55), (0, 2.2, -1.0, 0.5)):
        o.feuillage(r, r * 0.6, r, 16, 0.6, 0x6E9A3A, 1, (x, y, z))
    o.finir(budget=1500, decoupe=4, mousse=0.6)


# ── le Granit : bois, puis pierre, puis ardoise, puis or ─────────────────────

def cavalier(o, pan):
    return o.repere((pan[0][0], 0, pan[0][1]), pan[1])


def granit_enceinte_1():
    """La palissade : des troncs épointés, une porte entre deux guettes, un mirador au fond."""
    o = Ouvrage('granit-enceinte-1', 81)
    g = np.random.default_rng(3)
    for a, b in zip(TRACE, TRACE[1:]):
        (mx, mz), t, L = pan_de(a, b)
        n = round(L / 0.36)
        for i in range(n):
            u = (i + 0.5) / n
            x, z = a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u
            c = g.uniform(0.85, 1.15)
            pieu(o, x, z, 0.21, 1.45 + g.uniform(-0.12, 0.22), (1.5 * c, 1.12 * c, 0.72 * c))
        with o.repere((mx, 0, mz), t):
            o.pave(L, 0.16, 0.12, 'bois', BOIS, (0, 1.0, 0.24), biseau=0)
            o.pave(L, 0.1, 0.6, 'planche', 0xC79A66, (0, 0.78, -0.45), biseau=0)
            # le talus
            o.prisme([(0.15, -0.2), (0.85, -0.2), (0.15, 0.42)], L, 'enduit', (0.55, 0.5, 0.24), tour=-90)
    for x, z in COINS:
        pieu(o, x, z, 0.3, 2.0, (1.5, 1.1, 0.7), 6)
    for s in (-1, 1):
        with o.repere((s * 1.32, 0, 5.0)):
            corps(o, 1.05, 1.5, 1.05, teinte=GRANIT_BLOND)
            for x in (-0.42, 0.42):
                for z in (-0.42, 0.42):
                    o.pave(0.14, 0.95, 0.14, 'bois', BOIS, (x, 1.5, z), biseau=0)
            o.pave(1.15, 0.36, 1.15, 'planche', 0xC79A66, (0, 1.5, 0), biseau=0)
            croupe(o, 1.0, 1.0, 0.85, (0, 2.4, 0), teinte=LAUZE, nu=2, nv=2, faite=0, debord=0.22)
            o.banniere(0.4, 1.05, (0, 1.55, 0.58))
    o.porte(1.45, 1.5, (0, 0.05, 5.02), arche=False, cadre='bois_sombre', teinte_cadre=0xFFFFFF, teinte=0xB88A58)
    o.pave(2.1, 0.2, 0.3, 'bois', BOIS, (0, 1.9, 5.0), biseau=0)
    # le mirador
    with o.repere((3.7, 0, -3.6), -30):
        for x in (-0.55, 0.55):
            for z in (-0.55, 0.55):
                o.tube([(x * 1.25, -0.1, z * 1.25), (x, 2.9, z)], 0.09, 'bois', BOIS, 4)
        o.pave(1.5, 0.12, 1.5, 'planche', 0xC79A66, (0, 2.3, 0), biseau=0)
        for t in (0, 90, 180, 270):
            with o.repere((0, 0, 0), t):
                o.pave(1.45, 0.4, 0.06, 'planche', 0xD5AC74, (0, 2.42, 0.7), biseau=0)
        croupe(o, 1.3, 1.3, 0.9, (0, 3.35, 0), teinte=LAUZE, nu=2, nv=2, faite=0, debord=0.24)
        for x in (-0.55, 0.55):
            for z in (-0.55, 0.55):
                o.pave(0.11, 0.7, 0.11, 'bois', BOIS, (x, 2.8, z), biseau=0)
    o.finir(budget=4200, decoupe=6, mousse=0.25)


def courtine(o, L, h, ep, teinte, chapeau, k=0.95, mat='moellon'):
    """Un pan de mur, son bandeau, ses gros merlons, son chemin de ronde ; le dehors en +z."""
    o.pave(L + ep * 0.55, h + 0.2, ep, mat, teinte, (0, -0.2, 0), biseau=0.05)
    o.pave(L + ep * 0.5, 0.16, ep + 0.22, 'taille', chapeau, (0, h - 0.14, 0.03), biseau=0)
    n = max(2, round(L / k))
    for i in range(n):
        o.pave(L / n * 0.58, 0.55, 0.28, mat, teinte, ((i + 0.5) / n * L - L / 2, h, ep / 2), biseau=0.03)
    return o


def granit_enceinte_2():
    """Le rempart : une courtine de granit continue, des merlons francs, le châtelet et sa herse."""
    o = Ouvrage('granit-enceinte-2', 82)
    pave_rond(o, 5.3, 0.16, (0.92, 0.88, 0.8))
    H = 1.75
    for a, b in zip(TRACE, TRACE[1:]):
        (mx, mz), t, L = pan_de(a, b)
        with o.repere((mx, 0, mz), t):
            courtine(o, L, H, 0.72, GRANIT, 0xD6D2CA)
            o.pave(L, 0.5, 0.2, 'moellon', (0.8, 0.81, 0.86), (0, -0.2, 0.42), biseau=0)
    # des saillants carrés aux angles
    for i, (x, z) in enumerate(COINS):
        cap = math.degrees(math.atan2(x, z))
        tour_carree(o, 1.35, H + 0.35, (x, 0, z), nc=0, n=2, tour=cap, evase=0.96)
    for s in (-1, 1):
        tour_carree(o, 1.45, 2.75, (s * 1.42, 0, 5.0), nc=4, n=3)
        o.banniere(0.56, 1.5, (s * 1.42, 2.35, 5.76))
        torche(o, (s * 0.8, 1.15, 5.52))
    corps(o, 1.6, 2.2, 1.1, (0, 0, 4.9))
    for x in (-0.42, 0.42):
        o.pave(0.42, 0.5, 0.28, 'moellon', GRANIT, (x, 2.2, 5.3), biseau=0.03)
    o.porte(1.15, 1.7, (0, 0.05, 5.46), teinte=0xA98055)
    for x in (-0.36, 0, 0.36):
        o.pave(0.07, 0.5, 0.06, 'fer', 0x3A3C42, (x, 1.12 + (0 if x else 0.1), 5.6), biseau=0)
    o.finir(budget=4400, decoupe=5, mousse=0.18)


def tour_ronde(o, r, h, at, n=10, teinte=GRANIT, toit=1.9, teinte_toit=ARDOISE, chaine=0xD6D2CA, dents=8, epi_or=True):
    """Une tour ronde trapue : fruit au pied, mâchicoulis, créneaux, chapeau pointu."""
    with o.repere(at):
        o.tournage([(r * 1.2, -0.2), (r * 1.14, 0.25), (r, 0.6), (r * 0.94, h)], 'moellon', teinte, n, vif=50)
        R = r * 1.2
        o.tournage([(r * 0.94, h - 0.32), (R, h - 0.05), (R, h + 0.42), (R - 0.2, h + 0.42), (R - 0.2, h + 0.1), (0, h + 0.1)], 'moellon', teinte, n, vif=30)
        o.tournage([(R + 0.04, h - 0.06), (R + 0.04, h + 0.08)], 'taille', chaine, n)
        for i in range(dents):
            a = 360 / dents * i + 180 / dents
            x, z = pol(a, R - 0.1)
            o.pave(2 * math.pi * R / dents * 0.52, 0.42, 0.24, 'moellon', teinte, (x, h + 0.4, z), a, biseau=0)
        if toit:
            o.tournage([(R * 0.74, h + 0.1), (R * 0.74, h + 0.95)], 'moellon', teinte, n)
            o.poivriere(R * 1.02, toit, (0, h + 0.86, 0), 'ardoise', teinte_toit, n, epi=epi_or)
    return o


def granit_enceinte_3():
    """Les tours : une ronde à chaque angle, coiffée d'ardoise bleue ; le châtelet prend ses toits."""
    o = Ouvrage('granit-enceinte-3', 83)
    for x, z in COINS:
        devant = z > 0
        k = 1.06
        tour_ronde(o, 0.98, 3.0 if devant else 3.3, (x * k, 0, z * k), toit=2.0)
        if z > 2:
            a = math.degrees(math.atan2(x * 0.5, z))
            q, w = pol(a, 0.99)
            o.fenetre(0.26, 0.62, (x * k + q, 1.5, z * k + w), a, appui=False)
    for s in (-1, 1):
        croupe(o, 1.5, 1.5, 1.75, (s * 1.42, 3.05, 5.0), nu=2, nv=3, faite=0, debord=0.16)
    o.finir(budget=3900, decoupe=5, mousse=0.12)


def granit_donjon():
    """Le donjon carré de la citadelle, à part : la carte le pose à l'angle du fond, le siège derrière les lignes."""
    o = Ouvrage('granit-donjon', 86)
    with o.repere((0, 0, 0)):
        corps(o, 3.3, 7.0, 3.3, teinte=GRANIT, nc=9, evase=0.93)
        for h in (2.6, 4.9):
            o.pave(3.34, 0.18, 3.34, 'taille', 0xD6D2CA, (0, h, 0), biseau=0)
        merlons(o, 3.1, 3.1, (0, 7.0, 0), n=4, m=4, h=0.5, ep=0.26)
        corps(o, 2.4, 1.0, 2.4, (0, 7.0, 0), fond=0)
        croupe(o, 2.5, 2.5, 2.4, (0, 7.9, 0), nu=3, nv=3, faite=0, debord=0.24)
        for sx in (-1, 1):
            with o.repere((sx * 1.62, 5.0, 1.62)):
                o.tournage([(0.0, 0.0), (0.44, 0.7), (0.44, 2.75)], 'moellon', GRANIT, 8, vif=50)
                o.poivriere(0.62, 1.35, (0, 2.7, 0), 'ardoise', ARDOISE, 8)
        for x in (-0.55, 0.55):
            ogive(o, 0.44, 1.1, (x, 5.35, 1.56), meneau=False)
        ogive(o, 0.44, 1.1, (1.56, 5.35, 0), 90, meneau=False)
        o.banniere(0.95, 2.5, (0, 4.75, 1.62))
        ogive(o, 0.4, 0.9, (1.6, 3.1, 0.3), 90, meneau=False)
        for s in (-1, 1):
            contrefort(o, (s * 0.95, 0, 1.6), 0, 0.5, 2.4, 0.5)
            contrefort(o, (1.6, 0, s * 0.95), 90, 0.5, 2.4, 0.5)
    o.finir(budget=2450, decoupe=5, mousse=0.12)


def granit_enceinte_4():
    """La citadelle, autour de son donjon : l'autre angle du fond grandit, les contreforts épaulent les murs."""
    o = Ouvrage('granit-enceinte-4', 84)
    # l'autre angle du fond grandit aussi
    with o.repere((4.35, 0, -4.45)):
        o.tournage([(1.5, -0.2), (1.44, 0.4), (1.26, 0.8), (1.2, 4.1), (1.48, 4.45), (1.48, 5.05), (1.24, 5.05), (1.24, 4.7), (0, 4.7)], 'moellon', GRANIT, 12, vif=40)
        for i in range(9):
            x, z = pol(40 * i + 20, 1.37)
            o.pave(0.52, 0.45, 0.26, 'moellon', GRANIT, (x, 5.0, z), 40 * i + 20, biseau=0)
        o.tournage([(0.98, 4.7), (0.98, 5.6)], 'moellon', GRANIT, 12)
        o.poivriere(1.36, 2.6, (0, 5.5, 0), 'ardoise', ARDOISE, 12)
    # contreforts au pied des courtines de devant et des flancs
    for a, b in ((TRACE[0], TRACE[1]), (TRACE[1], TRACE[2]), (TRACE[5], TRACE[6]), (TRACE[6], TRACE[7])):
        (mx, mz), t, L = pan_de(a, b)
        with o.repere((mx, 0, mz), t):
            for u in (-0.17, 0.17):
                contrefort(o, (u * L, 0, 0.3), 0, 0.62, 1.55, 0.46, teinte=(0.92, 0.93, 1.0))
    o.finir(budget=3900, decoupe=5, mousse=0.12)


def granit_enceinte_5():
    """Le château : galeries couvertes sur les courtines, barbacane, étendards et or."""
    o = Ouvrage('granit-enceinte-5', 85)
    for i, (a, b) in enumerate(zip(TRACE, TRACE[1:])):
        (mx, mz), t, L = pan_de(a, b)
        l = L - (1.5 if 0 < i < 6 else 0.9)
        dx = 0 if 0 < i < 6 else (-0.25 if (i == 0) == (math.cos(math.radians(t)) > 0) else 0.25)
        with o.repere((mx, 0, mz), t):
            # le hourd de bois et sa toiture
            o.pave(l, 0.72, 1.15, 'planche', 0xC08C55, (dx, 1.72, 0.12), biseau=0)
            for x in np.linspace(-l / 2 + 0.1, l / 2 - 0.1, max(3, round(l / 1.1))):
                o.pave(0.14, 0.76, 1.22, 'bois_sombre', at=(dx + float(x), 1.7, 0.12), biseau=0)
            pans(o, l, 1.15, 0.72, (dx, 2.42, 0.12), nu=2, nv=2, debord=0.16, rive=0.02, fait=0.15, creux=0)
            if 0 < i < 6 and i != 3:
                o.banniere(0.66, 1.35, (0, 1.62, 0.52))
    # la barbacane, serrée contre la porte : devant elle passent les héros (une case vaut 4,3 m, leur dessin se dresse à 6,5 m)
    for s in (-1, 1):
        tour_ronde(o, 0.6, 1.9, (s * 1.45, 0, 5.62), n=9, toit=1.6, dents=6)
        o.pave(0.42, 1.55, 0.9, 'moellon', GRANIT, (s * 1.35, -0.2, 5.1), biseau=0.03)
    o.prisme([(-0.95, 2.35), (-0.95, 1.35)] + [(0.7 * math.cos(q), 1.35 + 0.62 * math.sin(q)) for q in np.linspace(math.pi, 0, 7)] + [(0.95, 1.35), (0.95, 2.35)], 0.55, 'moellon', GRANIT, (0, 0, 5.75))
    pans(o, 1.6, 0.7, 0.45, (0, 2.32, 5.75), nu=2, nv=2, debord=0.14, rive=0.02, fait=0.14, creux=0)
    o.pave(1.5, 0.12, 0.9, 'planche', 0xC79A66, (0, 0.05, 6.35), biseau=0)
    o.prisme([(-0.28, 0.6), (-0.28, 0.22), (0, 0), (0.28, 0.22), (0.28, 0.6)], 0.1, 'or', OR, (0, 1.98, 6.04))
    # l'or : un cercle sous chaque toit, de grands étendards aux sommets, une bannière au front des tours
    for x, z in COINS:
        q, w, h = x * 1.06, z * 1.06, 3.0 if z > 0 else 3.3
        gros = (x, z) == COINS[3]
        if (x, z) != COINS[2]:
            r, y = (1.44, 5.5) if gros else (1.27, h + 0.86)
            if gros:
                q, w = 4.35, -4.45
            o.tournage([(r, y - 0.16), (r + 0.1, y - 0.1), (r + 0.1, y + 0.02), (r - 0.04, y + 0.12)], 'or', OR, 10, (q, 0, w), vif=20)
            fanion(o, (q, 8.0 if gros else h + 2.75, w), 1.3, 2.3)
        if z > 0:
            a = math.degrees(math.atan2(x * 0.55, z))
            i, j = pol(a, 1.22)
            o.banniere(0.8, 1.9, (q + i, h + 0.1, w + j), a)
    for s in (-1, 1):
        o.tournage([(1.02, 0), (1.12, 0.06), (1.12, 0.18), (0.98, 0.26)], 'or', OR, 4, (s * 1.42, 3.0, 5.0), 45, vif=20)
    # la couronne d'or du donjon
    for a in range(4):
        x, z = pol(90 * a + 45, 2.2)
        epi(o, (-4.0 + x, 7.85, -4.0 + z), 1.7)
    o.pave(3.5, 0.22, 3.5, 'or', OR, (-4.0, 6.72, -4.0), biseau=0)
    o.finir(budget=3900, decoupe=5, mousse=0.08)


# ── l'Ermitage : bois vif, racines, mousse, puis eau ─────────────────────────

VERT, OSIER = 0x5C8A34, (1.25, 1.02, 0.62)


def racine(o, pts, r, teinte=0xD2BD98, n=6):
    return o.tube(pts, r, 'ecorce', teinte, n)


def ermitage_enceinte_1():
    """La haie vive : pieux tressés d'osier, ronces en fleur, deux belvédères de bois à la porte."""
    o = Ouvrage('ermitage-enceinte-1', 91)
    g = np.random.default_rng(6)
    for a, b in zip(TRACE, TRACE[1:]):
        (mx, mz), t, L = pan_de(a, b)
        n = round(L / 0.78)
        for i in range(n + 1):
            u = i / n
            pieu(o, a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, 0.13, 1.25 + g.uniform(-0.1, 0.25), OSIER, 4)
        with o.repere((mx, 0, mz), t):
            for y, s in ((0.18, 1), (0.52, -1), (0.86, 1)):
                m = n * 2
                o.tube([(-L / 2 + L * i / m, y, 0.13 * s * math.cos(math.pi * i / 2)) for i in range(0, m + 1)], 0.13, 'chaume', (0.95, 0.72, 0.4), 4)
            k = max(2, round(L / 1.5))
            for i in range(k):
                x = (i + 0.5) / k * L - L / 2 + g.uniform(-0.2, 0.2)
                r = g.uniform(0.5, 0.68)
                o.feuillage(r * 1.2, r * 0.85, r * 0.8, 15, 0.72, VERT if i % 2 else 0x6E9A3A, 1, (x, 0.62 + g.uniform(0, 0.5), 0.3))
    for s in (-1, 1):
        kiosque(o, (s * 1.42, 1.3, 5.0), 0.62, 0.95, pied=1.4, cotes=4, ht=1.15)
    o.porte(1.4, 1.45, (0, 0.05, 5.02), cadre='bois', teinte_cadre=0xE8CFA2, teinte=0x8FA868)
    o.finir(budget=3400, decoupe=6, mousse=0.5)


def ermitage_enceinte_2():
    """Le mur de mousse : de gros blocs verdis, des racines qui les tiennent, la porte entre deux troncs vivants."""
    o = Ouvrage('ermitage-enceinte-2', 92)
    g = np.random.default_rng(12)
    pave_rond(o, 5.3, 0.14, (0.74, 0.8, 0.5))
    H = 1.5
    for j, (a, b) in enumerate(zip(TRACE, TRACE[1:])):
        (mx, mz), t, L = pan_de(a, b)
        with o.repere((mx, 0, mz), t):
            o.pave(L + 0.35, H + 0.1, 0.8, 'moellon', (0.95, 0.98, 0.72), (0, -0.2, 0), biseau=0.05)
            k = max(2, round(L / 0.95))
            for i in range(k):
                x = (i + 0.5) / k * L - L / 2
                o.roche(L / k * 1.12, g.uniform(0.55, 0.85), 1.0, j * 20 + i, 1 if j in (0, 6) else 0, 0xC9CBA8 if i % 2 else 0xB3BC8C, (x, H - 0.18, 0), g.uniform(-8, 8), facettes=12)
            # les racines par-dessus
            for i in range(max(1, round(L / 1.7))):
                x = -L / 2 + 0.8 + i * 1.7 + g.uniform(-0.2, 0.2)
                racine(o, [(x - 0.6, -0.2, 0.75), (x - 0.25, 0.7, 0.58), (x + 0.2, H + 0.45, 0.35), (x + 0.6, H + 0.4, -0.2), (x + 0.9, 0.6, -0.55)], [0.2, 0.19, 0.17, 0.14, 0.09], n=5)
    for x, z in COINS:
        o.roche(1.7, 2.3, 1.7, int(x * 7 + 50), 1, 0xBFC69C, (x, 0, z), facettes=14)
        o.feuillage(0.75, 0.55, 0.75, 14, 0.75, VERT, 1, (x, 2.35, z))
    # la porte : deux troncs qui se rejoignent
    for s in (-1, 1):
        racine(o, [(s * 1.9, -0.2, 5.5), (s * 1.42, 0.7, 5.1), (s * 1.3, 2.0, 5.0), (s * 0.75, 2.85, 5.0), (-s * 0.35, 3.0, 5.0)], [0.6, 0.5, 0.42, 0.34, 0.16], n=8)
        racine(o, [(s * 1.35, 0.9, 5.2), (s * 1.7, 0.3, 5.75), (s * 2.3, -0.2, 6.0)], [0.3, 0.22, 0.08], n=5)
        o.lanterne((s * 0.72, 2.35, 5.4), 1.7)
        o.feuillage(1.0, 0.7, 0.9, 24, 0.85, 0x6E9A3A if s > 0 else VERT, 1, (s * 1.0, 3.2, 5.0))
    o.porte(1.35, 1.75, (0, 0.05, 5.12), cadre='bois', teinte_cadre=0xC9B48A, teinte=0x7E9A5A)
    o.finir(budget=4600, decoupe=5, mousse=0.75)


def tour_verte(o, at, r=0.92, h=2.5, ht=2.3, n=10):
    """Une tour de l'Ermitage : pied de pierre moussue, étage de bois ajouré, chapeau vert-de-gris très pointu."""
    with o.repere(at):
        o.tournage([(r * 1.3, -0.2), (r * 1.18, 0.3), (r * 0.96, 0.8), (r * 0.88, h)], 'moellon', (1.0, 1.02, 0.78), n, vif=50)
        o.tournage([(r * 0.88, h - 0.3), (r * 1.28, h), (r * 1.28, h + 0.14), (0, h + 0.14)], 'planche', 0xD5AC74, n, vif=20)
        o.tournage([(r * 0.86, h + 0.1), (r * 0.86, h + 1.15)], 'uni', 0xFFC873, 6, eclat=0.35)
        for i in range(6):
            x, z = pol(60 * i + 30, r * 1.16)
            o.pave(0.15, 1.12, 0.15, 'bois', 0xE8CFA2, (x, h + 0.12, z), 60 * i + 30, biseau=0)
            q, w = pol(60 * i, r * 1.03)
            o.pave(r * 1.18, 0.1, 0.1, 'bois', 0xE8CFA2, (q, h + 0.5, w), 60 * i, biseau=0)
        o.poivriere(r * 1.62, ht, (0, h + 1.15, 0), 'ardoise', VERDET, n)
    return o


def ermitage_enceinte_3():
    """Les belvédères : une tour de guet à chaque angle, son feu dedans, son toit vert-de-gris."""
    o = Ouvrage('ermitage-enceinte-3', 93)
    for x, z in COINS:
        tour_verte(o, (x * 1.06, 0, z * 1.06), h=2.5 if z > 0 else 3.0)
    for s in (-1, 1):
        with o.repere((s * 1.75, 0, 4.9)):
            o.poivriere(1.0, 1.7, (0, 3.3, 0), 'ardoise', VERDET, 8)
            o.tournage([(0.62, 2.4), (0.72, 3.35)], 'planche', 0xD5AC74, 8)
    o.finir(budget=3000, decoupe=5, mousse=0.35)


def ermitage_donjon():
    """L'arbre-donjon de l'Ermitage et sa flèche, à part comme celui du Granit."""
    o = Ouvrage('ermitage-donjon', 96)
    with o.repere((0, 0, 0)):
        o.tube([(0, -0.2, 0), (0.05, 1.2, 0), (-0.1, 3.4, 0.05), (0.1, 5.4, -0.05), (0, 6.4, 0)], [2.1, 1.55, 1.3, 1.25, 1.35], 'ecorce', 0xDCC8A2, 11)
        for i in range(7):
            a = 51 * i + 8
            c, s = pol(a, 1)
            racine(o, [(c * 1.0, 2.0, s * 1.0), (c * 1.7, 0.8, s * 1.7), (c * 2.7, -0.2, s * 2.7)], [0.5, 0.42, 0.1], 0xCDB998, 6)
        # la plateforme et son logis
        o.tournage([(1.3, 5.7), (2.1, 6.2), (2.1, 6.4), (0, 6.4)], 'planche', 0xD5AC74, 12, vif=20)
        for i in range(12):
            x, z = pol(30 * i, 2.02)
            o.pave(0.12, 0.62, 0.12, 'bois', 0xE8CFA2, (x, 6.4, z), 30 * i, biseau=0)
        o.tournage([(2.06, 6.9), (2.06, 7.02), (1.94, 7.02), (1.94, 6.9)], 'bois', 0xE8CFA2, 12)
        o.tournage([(1.35, 6.4), (1.3, 8.1)], 'enduit', CLAIR, 10)
        for i in range(5):
            x, z = pol(72 * i, 1.32)
            ogive(o, 0.46, 1.05, (x, 6.65, z), 72 * i, meneau=False)
        o.poivriere(2.0, 3.6, (0, 8.0, 0), 'ardoise', VERDET, 12)
        for a, y, r in ((60, 5.6, 1.2), (200, 5.2, 1.25), (310, 4.9, 1.0), (130, 4.6, 0.9)):
            x, z = pol(a, 1.9)
            o.feuillage(r, r * 0.75, r, int(24 * r), 0.95, VERT if a > 150 else 0x6E9A3A, 1, (x, y, z))
        for a in (20, -35):
            x, z = pol(a, 1.42)
            ogive(o, 0.42, 0.95, (x, 3.3, z), a, meneau=False)
        o.banniere(0.8, 2.0, (0, 6.15, 2.1))
    o.finir(budget=2200, decoupe=5, mousse=0.4)


def ermitage_enceinte_4():
    """La citadelle verte, autour de son arbre : la seconde tour grandit, une passerelle les relie."""
    o = Ouvrage('ermitage-enceinte-4', 94)
    # la seconde tour du fond grandit
    tour_verte(o, (4.35, 0, -4.4), 1.25, 4.2, 3.0, 10)
    # la passerelle suspendue entre les deux
    n = 9
    for i in range(n):
        u = (i + 0.5) / n
        o.pave(6.3 / n * 0.86, 0.1, 0.75, 'planche', 0xD5AC74, (-2.4 + 5.7 * u, 4.9 - 0.9 * math.sin(math.pi * u) * 0.6 - 0.35 * u, -4.1), biseau=0)
    for z in (-3.75, -4.45):
        o.tube([(-2.4 + 5.7 * u, 5.35 - 0.54 * math.sin(math.pi * u) - 0.35 * u, z) for u in np.linspace(0, 1, 7)], 0.05, 'bois_sombre', 0xFFFFFF, 4)
    for i in range(3):
        o.lanterne((-1.0 + 1.6 * i, 4.35, -3.7), 1.8)
    o.finir(budget=3900, decoupe=5, mousse=0.4)


def ermitage_enceinte_5():
    """Le château des eaux : la douve turquoise, le pont de bois, les cascades, les flèches d'or."""
    o = Ouvrage('ermitage-enceinte-5', 95)
    n = 26
    for i in range(n):
        a0, a1 = 360 / n * i, 360 / n * (i + 1)
        rr = lambda a: 1 / math.sqrt((math.sin(math.radians(a)) / 6.55) ** 2 + (math.cos(math.radians(a)) / (6.3 if math.cos(math.radians(a)) > 0 else 5.9)) ** 2)
        P = []
        for a in (a0, a1):
            for d in (-0.95, 0.75):
                x, z = pol(a, rr(a) + d)
                P.append((x, 0.16, z))
        o.ajouter(P, [(0, 1, 0)] * 4, [(x, z) for x, _, z in P], [(0, 1, 3), (0, 3, 2)], 'eau', 0x35D4C8, 0.45)
        if i % 2 or abs(a0 - 180) > 150:
            continue
        x, z = pol(a0, rr(a0) + 0.85)
        o.roche(1.1, 0.5, 0.65, i, 0, 0xC9CBA8, (x, 0, z), a0, facettes=10)
    # le pont
    for i in range(7):
        o.pave(1.7, 0.12, 0.27, 'planche', 0xD5AC74, (0, 0.24 + 0.2 * math.sin(math.pi * (i + 0.5) / 7), 5.5 + i * 0.3), biseau=0)
    for s in (-1, 1):
        o.tube([(s * 0.9, 0.8, 5.5), (s * 0.95, 0.75, 6.3), (s * 0.9, 0.35, 7.2)], 0.08, 'bois', 0xE8CFA2, 5)
        for z, h in ((5.6, 1.0), (7.15, 0.55)):
            o.pave(0.18, h, 0.18, 'bois', 0xE8CFA2, (s * 0.92, -0.1, z), biseau=0)
        # les lanternes restent contre la porte : le bout du pont, un héros s'y tient
        o.pave(0.14, 1.7, 0.14, 'bois_sombre', at=(s * 1.25, -0.1, 6.05), biseau=0)
        o.lanterne((s * 1.25, 1.75, 6.2), 1.7)
    # les cascades tombent des tours de devant dans la douve
    for x, z in (COINS[0], COINS[5]):
        a = math.degrees(math.atan2(x, z))
        with o.repere((x * 1.06, 0, z * 1.06), a):
            o.nappe(lambda u, v: ((u - 0.5) * (0.62 + 0.3 * v), 2.05 - 1.95 * v, 1.0 + 0.62 * math.sin(v * 1.5)), 'eau', 0x6FE6DC, 2, 4, 0, 0.8, 2.2, eclat=0.35)
            o.pave(0.95, 0.24, 0.6, 'taille', 0xC6CBA6, (0, 1.95, 0.95), biseau=0)
    # sur chaque mur, une galerie de feuillage tenue par des arceaux d'or
    for i, (a, b) in enumerate(zip(TRACE, TRACE[1:])):
        (mx, mz), t, L = pan_de(a, b)
        with o.repere((mx, 0, mz), t):
            k = 1 if L < 3.5 else 2
            for j in range(k):
                x = (j + 0.5) / k * L - L / 2
                if i != 3:
                    o.banniere(0.6, 1.3, (x, 1.75, 0.72), teinte=0x1F7F78)
                o.tube([(x - 0.75, 1.5, 0), (x - 0.6, 2.35, 0), (x, 2.75, 0), (x + 0.6, 2.35, 0), (x + 0.75, 1.5, 0)], 0.09, 'or', OR, 5)
                o.lanterne((x, 2.72, 0), 1.9)
    for x, z in (COINS[0], COINS[1], COINS[4], COINS[5]):
        epi(o, (x * 1.06, 5.95 if z > 0 else 6.4, z * 1.06), 2.0)
    fanion(o, (4.35, 8.2, -4.4), 1.2, 1.8, 0x1F7F78)
    o.finir(budget=3900, decoupe=5, mousse=0.3)


TOUS = {
    'cite-cour': cour, 'cite-maison-1': lambda: maison(1), 'cite-maison-2': lambda: maison(2), 'cite-maison-3': lambda: maison(3), 'cite-hameau': hameau,
    'cite-taverne': taverne, 'cite-marche': marche, 'cite-guilde': guilde, 'granit-repaire': granit_repaire, 'ermitage-repaire': ermitage_repaire, 'hotel-ville-2': hotel_ville_2, 'hotel-ville-3': hotel_ville_3,
    'granit-enceinte-1': granit_enceinte_1, 'granit-enceinte-2': granit_enceinte_2, 'granit-enceinte-3': granit_enceinte_3, 'granit-enceinte-4': granit_enceinte_4, 'granit-enceinte-5': granit_enceinte_5, 'granit-donjon': granit_donjon,
    'ermitage-enceinte-1': ermitage_enceinte_1, 'ermitage-enceinte-2': ermitage_enceinte_2, 'ermitage-enceinte-3': ermitage_enceinte_3, 'ermitage-enceinte-4': ermitage_enceinte_4, 'ermitage-enceinte-5': ermitage_enceinte_5, 'ermitage-donjon': ermitage_donjon,
}

if __name__ == '__main__':
    for nom in sys.argv[1:] or TOUS:
        TOUS[nom]()
