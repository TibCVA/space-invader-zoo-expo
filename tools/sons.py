#!/usr/bin/env python3
"""
Fabrique la musique et les bruitages de apps/client/public/son/, et les tableaux de docs/SONS.md.

  python3 tools/sons.py <atelier> [clef...]     (numpy, scipy et ffmpeg requis)

Les prises d'origine, toutes CC0, sont telechargees dans <atelier>, hors du depot.
Chaque fichier livre est une recette : une ou plusieurs prises coupees, calees,
melangees, puis ramenees au meme niveau percu. Pour changer un bruit, on change
sa recette et on relance avec sa clef. Un morceau de musique est un enregistrement
entier, ou des passages recolles la ou il se repete.
"""
import json, re, subprocess, sys, zipfile
from pathlib import Path
from urllib.parse import unquote
import numpy as np
from scipy.ndimage import minimum_filter1d, uniform_filter1d
from scipy.signal import butter, lfilter, sosfilt

SR = 44100
NIVEAU = -16.0   # sonie momentanee maximale de chaque fichier, en LUFS
# Un claquement de quelques millisecondes ne monte pas si haut sans s'ecraser : ces clefs visent
# plus bas, et leur « niveau » dans prises.ts les remonte d'autant.
NIVEAUX = {'corde': -20, 'fleche': -22, 'pas_pierre': -22, 'pas_terre': -20, 'piece': -20, 'coffre': -22, 'foyer': -29, 'mort': -18}
CRETE = -1.5     # plafond des cretes avant encodage, en dBFS
PLAFOND = -1.0   # et apres : le MP3 les fait deborder, et WebKit ecrete au-dela de 0
RACINE = Path(__file__).resolve().parent.parent
SORTIE = RACINE / 'apps/client/public/son'

# paquets d'OpenGameArt : page, auteur, archive
OGA = 'https://opengameart.org'
PAQUETS = {
    'kenney': ('50-rpg-sound-effects', 'Kenney', 'RPGsounds_Kenney.zip'),
    'epees': ('20-sword-sound-effects-attacks-and-clashes', 'StarNinjas', 'sword_-_starninjas_1.zip'),
    'sifflets': ('swishes-sound-pack', 'artisticdude', 'swishes.zip'),
    'rpg': ('rpg-sound-pack', 'artisticdude', 'rpg_sound_pack.zip'),
    'coups': ('37-hitspunches', 'Independent.nu', 'independent_nu_ljudbank-hits_and_punches.7z'),
    'casse': ('75-cc0-breaking-falling-hit-sfx', 'rubberduck', 'sfx_breaking_and_falling.zip'),
    'bois': ('100-cc0-metal-and-wood-sfx', 'rubberduck', '100-CC0-wood-metal-SFX.zip'),
    'betes': ('80-cc0-creature-sfx', 'rubberduck', '80-CC0-creature-SFX_0.zip'),
    'betes2': ('80-cc0-creture-sfx-2', 'rubberduck', '80-CC0-creature-sfx-2.zip'),
    'bangs': ('25-cc0-bang-firework-sfx', 'rubberduck', '25-CC0-bang-sfx.zip'),
    'rpg80': ('80-cc0-rpg-sfx', 'rubberduck', '80-CC0-RPG-SFX_0.zip'),
}


def P(src, a=None, b=None, en=0.0, db=0.0, vit=1.0, hp=0, lp=0, fi=0.002, fo=0.03):
    """Une prise : source, coupe de a a b (s), posee a `en` (s), dosee en dB.
    Sans `a`, elle part a son attaque. `vit` change la hauteur ; hp et lp filtrent."""
    return dict(src=src, a=a, b=b, en=en, db=db, vit=vit, hp=hp, lp=lp, fi=fi, fo=fo)


# une source est un numero de freesound.org, ou « paquet/fichier »
RECETTES = {
    # --- tir -----------------------------------------------------------------
    'corde-1': [P(443832, b=.48), P('sifflets/swish-10.wav', en=.03, db=-9)],
    'corde-2': [P(394178), P('rpg/swing3.wav', en=.02, db=-5)],
    'corde-3': [P(394179), P('rpg/swing2.wav', en=.02, db=-5)],
    'sifflement-1': [P(394004, .75, 1.95, fi=.03, fo=.25)],
    'sifflement-2': [P(394004, 2.05, 3.3, fi=.03, fo=.25)],
    'fleche-1': [P(205938, .0, .5)],
    'fleche-2': [P(534956, .09, .45), P('bois/wood_hit_03.ogg', db=-7)],
    'fleche-3': [P(708223, .36, .8), P('casse/bfh1_wood_hit_01.ogg', db=-8)],
    'fleche-4': [P(574044, .58, 1.2)],
    'lancer': [P('bois/wood_slam_03.ogg'), P(479921, .05, 1.1, en=.05, db=-5, fo=.5),
               P('sifflets/swish-9.wav', en=.08, vit=.45, db=-2), P('kenney/creak3.ogg', en=.0, db=-9, vit=.7)],
    # --- pierre, feu, elements -------------------------------------------------
    'fracas-1': [P(711657, 0, 1.9), P(569510, en=.06, db=-6)],
    'fracas-2': [P(522099), P(569510, db=-3), P('casse/bfh1_rock_falling_01.ogg', en=.28, db=-9), P('casse/bfh1_rock_falling_03.ogg', en=.6, db=-13)],
    'fracas-3': [P(703248, 0, 2.0, hp=50, fo=.7), P(522099, db=-3)],
    'flamme-1': [P(267887), P(124372, .45, 1.7, en=.05, db=-5, fo=.4)],
    'flamme-2': [P(683179), P(124372, .45, 1.6, en=.12, db=-6, vit=.85, fo=.4)],
    'explosion-1': [P(251759, .04, 2.9, fo=.8), P(587194, 0, 2.6, db=-3, fo=.8), P('bangs/cannon_03.ogg', db=-6), P(569510, en=.3, db=-17)],
    'explosion-2': [P(587193, .04, 3.0, fo=.9), P(522099, db=-3, lp=400), P('bangs/cannon_05.ogg', db=-6), P(703248, .1, 2.0, en=.35, db=-15, fo=.8)],
    'tonnerre-1': [P(840628, .42, 3.9, en=.02, fo=1.4), P(436790, .75, 3.6, en=.3, db=-6, fo=1.2), P('bangs/bang_06.ogg', b=.35, db=-2, hp=300),
                   P('bangs/bang_05.ogg', b=.2, en=.07, db=-5, hp=500), P('bangs/bang_06.ogg', b=.2, en=.13, db=-8, hp=700)],
    'tonnerre-2': [P(536903, 2.1, 5.6, en=.05, fo=1.4), P(840628, .42, 2.4, db=-1, fo=1), P('bangs/bang_05.ogg', b=.35, db=-2, hp=300),
                   P('bangs/bang_02.ogg', b=.2, en=.06, db=-5, hp=500), P('bangs/bang_05.ogg', b=.2, en=.11, db=-8, hp=700)],
    'vague-1': [P(469608, 0, 1.9, fo=.6), P(316744, db=-3, vit=.8, fo=.5)],
    'vague-2': [P(316744, 0, 1.7, fo=.6), P(469608, 0, 1.6, en=.12, db=-4, vit=.88, fo=.5)],
    'givre': [P(719973), P(709888, .1, 1.75, en=.03, db=-3, fo=.5), P(262635, en=.12, db=-10)],
    'ronces-1': [P(183453, .04, .8), P(354103, .55, 1.45, en=.08, db=-5), P(766406, 0, 1.3, en=.1, db=-9)],
    'ronces-2': [P(501302, 0, 1.3, hp=120), P('bois/wood_breaking_01.ogg', en=.2, db=-6), P(452570, en=.55, db=-10)],
    'spectre': [P(338344, 3.7, 6.2, fi=.35, fo=.8), P(152721, .5, 2.6, db=-6, vit=.8, fi=.2, fo=.6)],
    'soin': [P(880761, .05, 2.8, fo=1.0)],
    'faveur': [P(880764, .3, 3.5, fo=1.3)],
    'malefice': [P(880763, .1, 2.8, fo=1.0), P('rpg80/creature_monster_03.ogg', en=.1, db=-8, vit=.6)],
    'foyer': [P(164471, 9.6, 13.2, fi=.12, fo=.8), P(418274, 2.0, 5.6, db=-4, hp=70, fi=.12, fo=.8)],
    # --- melee -----------------------------------------------------------------
    'lame-1': [P('epees/sword.4.ogg', lp=9000), P('sifflets/swish-7.wav', db=-3), P('coups/hit14.mp3.flac', en=.07, db=-7)],
    'lame-2': [P('epees/sword.6.ogg', lp=9000), P('sifflets/swish-9.wav', db=-3), P('coups/hit15.mp3.flac', en=.07, db=-7)],
    'lame-3': [P('epees/sword.1.ogg', b=.75, lp=9000), P('sifflets/swish-3.wav', db=-3), P('coups/hit17.mp3.flac', en=.06, db=-7)],
    'lame-4': [P('epees/sword.8.ogg', lp=9000), P('sifflets/swish-6.wav', db=-3), P('coups/hit12.mp3.flac', en=.08, db=-7)],
    'griffe-1': [P('rpg/wolfman.wav'), P('rpg80/blade_01.ogg', en=.1, db=-6, vit=.7), P('sifflets/swish-7.wav', en=.08, db=-5)],
    'griffe-2': [P('betes/roar_03.ogg'), P('rpg80/blade_03.ogg', en=.12, db=-6, vit=.65), P('sifflets/swish-9.wav', en=.1, db=-5)],
    'griffe-3': [P('betes/monster_05.ogg', b=.3), P('rpg80/creature_roar_03.ogg', db=-4, b=.6), P('rpg80/blade_02.ogg', en=.1, db=-7, vit=.7)],
    'masse-1': [P('coups/hit19.mp3.flac'), P('bois/metal_slam_01.ogg', db=-4), P('sifflets/swish-9.wav', db=-8, vit=.7)],
    'masse-2': [P('coups/hit34.mp3.flac'), P('bois/wood_slam_04.ogg', db=-3, vit=.85), P('bois/metal_hit_03.ogg', db=-9, vit=.8)],
    'impact-1': [P('coups/hit03.mp3.flac'), P('rpg/cloth-heavy.wav', db=-8)],
    'impact-2': [P('coups/hit23.mp3.flac'), P('rpg/armor-light.wav', db=-9)],
    'impact-3': [P('coups/hit30.mp3.flac'), P('kenney/dropLeather.ogg', db=-8)],
    'impact-4': [P('coups/hit13.mp3.flac'), P('rpg/chainmail1.wav', db=-10)],
    'mort-1': [P(504626, .1, 1.35, en=.18), P('betes/hurt_05.ogg', db=-7)],
    'mort-2': [P(395331, en=.22), P('betes2/human_06.ogg', db=-7), P('rpg/chainmail2.wav', en=.27, db=-9)],
    'mort-3': [P(504626, .1, 1.35, en=.14, vit=.88), P('betes/grunt_04.ogg', db=-8), P('rpg/armor-light.wav', en=.2, db=-10)],
    # --- troupes ---------------------------------------------------------------
    'clameur-1': [P(521831, 0, 2.3, fo=.5), P(621373, 1.9, 4.3, db=-4, fi=.05, fo=.6)],
    'clameur-2': [P(521830, 0, 1.6, fo=.5), P(521832, en=.12, db=-3), P(621373, 4.6, 6.7, db=-5, fi=.05, fo=.7)],
    'pas-1': [P(384885), P(384889, en=.045, db=-3), P(384886, en=.1, db=-5), P('kenney/footstep01.ogg', en=.01, db=-3)],
    'pas-2': [P(384887), P(384890, en=.05, db=-4), P(384888, en=.09, db=-5), P('kenney/footstep03.ogg', en=.01, db=-3)],
    'pas-3': [P(384888), P(384885, en=.035, db=-4), P(384887, en=.11, db=-4), P('kenney/footstep07.ogg', en=.01, db=-3)],
    'pas-4': [P(384889), P(384886, en=.055, db=-3), P(384890, en=.1, db=-5), P('kenney/footstep02.ogg', en=.01, db=-3)],
    'galop-1': [P(564628, .28, 1.75, fo=.25), P(479691, .6, 2.1, db=-6, fo=.3)],
    'galop-2': [P(564628, 4.35, 5.8, fo=.25), P(479691, 1.6, 3.1, db=-6, fo=.3)],
    'ailes-1': [P(389634, .1, .6), P(389634, .1, .6, en=.42, db=-2, vit=.92)],
    'ailes-2': [P(389634, .1, .6, vit=.8), P(386706, .05, 1.1, db=-4, hp=60), P(389634, .1, .6, en=.5, db=-3, vit=.74)],
    'pas_terre-1': [P(487862, hp=70), P(443278, db=-9)],
    'pas_terre-2': [P(487864, hp=70), P(443276, db=-9)],
    'pas_terre-3': [P(487863, hp=70), P(488071, db=-9, hp=90)],
    'pas_terre-4': [P(487869, hp=70), P(443278, db=-10, vit=1.12)],
    'pas_pierre-1': [P('kenney/footstep00.ogg'), P(422762, b=.2, db=-8)],
    'pas_pierre-2': [P('kenney/footstep01.ogg'), P(505135, b=.25, db=-9)],
    'pas_pierre-3': [P('kenney/footstep03.ogg'), P(422762, b=.2, db=-9, vit=1.1)],
    'pas_pierre-4': [P('kenney/footstep07.ogg'), P(505135, b=.25, db=-10, vit=.9)],
    # --- cite et tresor --------------------------------------------------------
    'porte-1': [P('bois/lock_open_01.ogg', db=-7), P('kenney/doorOpen_2.ogg', en=.12), P(219492, .3, 1.3, en=.3, db=-11, vit=.8, fi=.1, fo=.4)],
    'porte-2': [P('bois/lock_open_01.ogg', db=-7, vit=.9), P(125958, 0, 1.15, en=.1, fo=.4), P('kenney/creak1.ogg', en=.3, db=-9, vit=.85)],
    'grille': [P('rpg80/chain_03.ogg', db=-8, vit=.6), P(483228, .0, 2.1, hp=50, fi=.05, fo=.3), P(481931, .3, 2.2, en=.1, db=-7, vit=.8, fi=.1, fo=.3),
               P('bois/metal_slam_01.ogg', en=2.05, db=1, vit=.75, fo=.1), P(522099, b=.7, en=2.06, db=-3, fo=.4)],
    'coffre': [P('rpg80/lock_01.ogg', db=-4, vit=.8), P(573654, .0, 1.75, en=.22, hp=60, fo=.4)],
    'construction-1': [P('bois/wood_hammer_01.ogg'), P('bois/hammer_04.ogg', db=-10), P('bois/wood_hammer_02.ogg', en=.21, db=-1), P('bois/hammer_01.ogg', en=.21, db=-10),
                       P('bois/wood_hammer_01.ogg', en=.44, vit=.92, db=1), P(711657, 0, .8, en=.46, db=-7, fo=.4)],
    'construction-2': [P(540139, .22, .7), P('bois/wood_hammer_02.ogg', en=.26, db=-1), P('bois/hammer_03.ogg', en=.26, db=-10),
                       P('bois/wood_slam_04.ogg', en=.5, db=0), P('casse/bfh1_rock_falling_01.ogg', en=.52, db=-9)],
    'piece-1': [P('kenney/handleCoins.ogg')],
    'piece-2': [P('kenney/handleCoins2.ogg'), P('rpg80/item_coins_01.ogg', en=.05, db=-5)],
    'piece-3': [P('rpg80/item_coins_03.ogg'), P('kenney/handleCoins.ogg', b=.5, en=.04, db=-6)],
    # --- siege et grandes heures -------------------------------------------------
    'tocsin': [P(824588, .12, 1.7, en=i * .46, db=-(i % 2) * 2.5, vit=1.06, fo=.3) for i in range(8)] + [P(824588, .12, 1.72, en=8 * .46, vit=1.06, fo=1.2)],
    'cor': [P(482686, .36, 6.8, fo=2.6), P(512490, .1, 5.4, db=-9, fo=1.5)],
    'treuil': [P(193058, .03, .27, en=i * .27, db=-3 - i * .4, vit=.62, fo=.1) for i in range(7)]
              + [P('kenney/creak1.ogg', db=-3, vit=.55), P('kenney/creak3.ogg', en=.95, db=-2, vit=.5), P(444389, en=.35, db=-6, vit=.6)],
    'catapulte': [P('bois/wood_slam_03.ogg', vit=.72), P(479921, .05, 1.5, en=.03, db=-2, vit=.85, fo=.6), P('casse/bfh1_wood_hit_01.ogg', en=.01, db=-6, vit=.6),
                  P('sifflets/swish-9.wav', en=.1, vit=.32, db=-1)],
    'impact_mur-1': [P(512243, .34, 1.2, fo=.3), P(522099, db=-1, vit=.8), P(703248, .0, 1.6, en=.05, db=-7, hp=50, fo=.6), P('casse/bfh1_rock_falling_01.ogg', en=.35, db=-11)],
    'impact_mur-2': [P(512243, 6.63, 8.3, fo=.4), P(522099, db=-1, vit=.7), P(711657, 0, 1.6, en=.04, db=-7, fo=.6), P('casse/bfh1_rock_falling_03.ogg', en=.45, db=-12)],
    'breche': [P(522099, vit=.65), P(829103, .24, 3.3, en=.04, fo=.7), P(703247, 0, 4.2, en=.12, db=-3, fo=1.6), P('casse/bfh1_rock_falling_03.ogg', en=1.7, db=-12)],
    'belier-1': [P(675969, .68, 1.75, fo=.4), P(522099, db=-7, lp=300)],
    'belier-2': [P(675969, 5.36, 6.5, fo=.4), P(522099, db=-7, lp=300, vit=.9)],
    'porte_brisee': [P(675969, 2.21, 3.0, fo=.3), P(723974, .06, 1.1, en=.08, db=1), P(257752, .1, 2.3, en=.12, db=-3, vit=.85, fo=.8), P('bois/metal_slam_01.ogg', en=1.0, db=-9, vit=.7)],
    'ville_prise': [P(486195, 1.0, 6.2, fi=.5, fo=2), P(480793, 14, 19, en=.2, db=-2, fi=.4, fo=2), P(521831, 0, 2.3, en=.5, db=-3, fo=.6), P(621373, 1.9, 4.3, en=1.5, db=-6, fi=.05, fo=.8)],
    'sacre': [P(350428, .08, 8.2, fo=1.4), P(479985, .05, 7.3, en=.4, db=-6, fo=2.5), P(486195, 6, 11.5, en=4.4, db=-9, fi=1, fo=2.5)],
    # --- nature : ce qu'on entend de loin en loin --------------------------------
    'nature/chouette-1': [P(745208, 5.2, 8.0, hp=250, lp=2200, fi=.3, fo=.9)],
    'nature/chouette-2': [P(745208, 26.2, 29.2, hp=250, lp=2200, fi=.3, fo=.9)],
    'nature/hibou': [P(465697, .05, 4.35, hp=220, lp=2600, fi=.1, fo=.8)],
    'nature/loup': [P(378334, .25, 7.4, hp=180, lp=3200, fi=.3, fo=1.4)],
    'nature/alouette': [P(277149, 57, 65, hp=1800, fi=1.5, fo=2.5)],
    'nature/corbeau-1': [P(67356, .42, 2.0, hp=350, fi=.05, fo=.25)],
    'nature/corbeau-2': [P(611151, .05, 1.45, hp=350, lp=6000, fi=.05, fo=.3)],
    'nature/coq': [P(510906, .62, 3.4, hp=300, lp=5000, fo=.5)],
    'nature/cloches-1': [P(479985, .8, 8.1, lp=3500, fo=2.6)],
    'nature/cloches-2': [P(120833, 0, 5.8, en=i * 2.1, db=-i, lp=3000, fo=2.5) for i in range(3)],
    'nature/troupeau-1': [P(402638, 3, 10.5, hp=300, fi=1.2, fo=2.4)],
    'nature/troupeau-2': [P(583809, 20, 27.5, hp=300, fi=1.4, fo=2.4), P(692899, 2.3, 3.6, en=3.1, db=-6, hp=250, fi=.08, fo=.3)],
    'nature/estive': [P(363106, 19.4, 27.8, hp=350, fi=1.4, fo=2.4)],
    'nature/forge-1': [P(434339, 2.35, 7.5, hp=250, lp=6500, fo=.8)],
    'nature/forge-2': [P(321889, .1, 7.4, hp=250, lp=5000, fo=1.4)],
    'nature/moulin': [P(347628, 6, 13.5, hp=90, lp=4200, fi=1.4, fo=2.4)],
    'nature/grincement': [P(726217, 4.8, 6.4, hp=120, lp=4500, fi=.1, fo=.4), P(726217, 18.2, 19.4, en=2.2, db=-4, hp=120, lp=4500, fi=.1, fo=.4)],
    'nature/tambours': [P(487076, 5.2, 12.9, lp=900, fi=.05, fo=2.2)],
}
NIVEAUX |= {'treuil': -18, 'tocsin': -17, 'ville_prise': -18, 'sacre': -17}

# nature, sans cesse : longueur (s) et prises d'une boucle refermee sur elle-meme.
NAPPES = {
    'foret': (24, [P(434080, 26.5, hp=120)]),
    'nuit': (24, [P(175020, 8, hp=300, lp=5200), P(662095, 5, db=-5, hp=110, lp=2500)]),
    'prairie': (24, [P(815552, 6, hp=200, lp=9000)]),
    'monts': (24, [P(352436, 8.5, hp=80, lp=4500), P(181801, 6.5, db=-5, hp=120)]),
    'ruisseau': (24, [P(559955, 6, hp=130)]),
    'etang': (18, [P(528067, .4, hp=120)]),
    'pluie': (18, [P(799518, .8, hp=220)]),
    'bourg': (24, [P(578072, 2, hp=110, lp=8000)]),
    'melee': (18, [P(675093, 1.5, hp=130, lp=5000)]),
}
SONIE_NAPPE = -26.0
RACCORD = 2.5            # la fin d'une boucle se fond dans son debut, en secondes
MARGE = .25              # et le fichier deborde d'autant de chaque cote : le decodeur peut decaler, pas couper

# musique : page d'OpenGameArt, auteur, fichier, passages gardes (s), fondu de sortie (s).
# Deux passages se touchent la ou le morceau se repete : meme mesure, meme attaque, meme phase.
MORCEAUX = {
    'chemins': ('medieval-exploration', 'RandomMind', 'Exploration_0.mp3', [(1.05, 7.7261), (103.71821, 234.5)], .8),
    'barde': ('medieval-the-bards-tale', 'RandomMind', 'The_Bards_Tale.mp3', [(2.15, 155.5)], .8),
    'moissons': ('medieval-harvest-season', 'RandomMind', 'harvestseason_2.mp3', [(.5, 63.7152), (156.07141, 213.5)], .8),
    'festin': ('medieval-kings-feast', 'RandomMind', 'Kings_Feast_0.mp3', [(1.1, 44.3614), (99.31542, 129.9)], 1.2),
    'ermitage': ('medieval-the-old-tower-inn', 'RandomMind', 'The_Old_Tower_Inn.mp3', [(0, 101)], .8),
    'bataille': ('medieval-battle', 'RandomMind', 'battle_8.mp3', [(0, 73)], .4),
    'siege': ('the-march-of-devils-dome', 'Eldritch Grim', 'the_march_of_devils_dome_2.mp3', [(.6, 70.7102), (114.06834, 134)], 1.6),
    'guet': ('medieval-standoff', 'Umplix', 'medieval_standoff.wav', [(0, 24.4)], .6),
    'victoire': ('medieval-victory-theme', 'RandomMind', 'victory_0.mp3', [(0, 31.5)], .6),
    'defaite': ('medieval-defeat-theme', 'RandomMind', 'defeat_0.mp3', [(0, 44.5)], 1.5),
}
SONIE_MUSIQUE = -18.0   # sonie integree de chaque morceau, en LUFS : partout le meme volume percu


def curl(url):
    return subprocess.run(['curl', '-sL', '--fail', '--max-time', '180', url], capture_output=True, check=True).stdout


def deballer(atelier, nom):
    """Le dossier d'un paquet, telecharge et ouvert au premier besoin."""
    dossier = atelier / 'paquets' / nom
    if not dossier.exists():
        archive = PAQUETS[nom][2]
        zipe = atelier / archive
        zipe.write_bytes(curl(f'{OGA}/sites/default/files/{archive}'))
        if archive.endswith('.7z'):
            import py7zr
            py7zr.SevenZipFile(zipe).extractall(dossier)
        else:
            zipfile.ZipFile(zipe).extractall(dossier)
    return dossier


def freesound(atelier, n):
    """La fiche et l'ecoute haute qualite d'un son de freesound.org ; refuse tout ce qui n'est pas CC0."""
    fiche, son = atelier / f'{n}.json', atelier / f'{n}.mp3'
    if not (fiche.exists() and son.exists()):
        page = curl(f'https://freesound.org/s/{n}/').decode('utf8', 'ignore')
        url = re.search(r'<meta property="og:url" content="([^"]+)"', page).group(1)
        licences = set(re.findall(r'creativecommons\.org/(?:licenses|publicdomain)/[a-z0-9./-]+', page))
        assert licences == {'creativecommons.org/publicdomain/zero/1.0/'}, f'{url} : {licences}'
        titre = re.search(r'<title>\s*Freesound - (.*?) by ', page, re.S).group(1)
        son.write_bytes(curl(re.search(r'data-mp3="([^"]+)"', page).group(1).replace('-lq.', '-hq.')))
        fiche.write_text(json.dumps({'url': url, 'titre': titre, 'auteur': url.split('/')[4]}, ensure_ascii=False))
    return son


def lire(fichier, voies=1):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', fichier, '-ac', str(voies), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True)
    x = np.frombuffer(r.stdout, np.float32).astype(float)
    return x if voies == 1 else x.reshape(-1, voies)


def prise(atelier, src):
    if isinstance(src, int):
        return lire(freesound(atelier, src))
    paquet, nom = src.split('/')
    return lire(next(f for f in deballer(atelier, paquet).rglob(nom) if '__MACOSX' not in f.parts))


def db(v):
    return 20 * np.log10(max(v, 1e-9))


def sonie(x):
    """Sonie momentanee maximale (ITU-R BS.1770, fenetres de 400 ms), en LUFS."""
    x = np.pad(x, (int(SR * .4), int(SR * .4)))
    x = lfilter([1.5308412300503478, -2.6509799951547297, 1.169079079921587], [1, -1.6636551132560204, .7125954280732254], x)
    x = lfilter([1, -2, 1], [1, -1.9891696736297957, .9891990357870394], x)
    c = np.cumsum(x ** 2)
    n = int(SR * .4)
    return -.691 + 10 * np.log10(max((c[n:] - c[:-n]).max() / n, 1e-12))


def fondre(x, entree, sortie):
    e, s = min(len(x), max(1, int(entree * SR))), min(len(x), max(1, int(sortie * SR)))
    x = x.copy()
    x[:e] *= np.linspace(0, 1, e)
    x[-s:] *= np.linspace(1, 0, s) ** 1.6
    return x


def attaque(x, seuil):
    return int(np.argmax(np.abs(x) > np.abs(x).max() * 10 ** (seuil / 20)))


def melanger(atelier, recette):
    total = np.zeros(SR * 14)
    for p in recette:
        x = prise(atelier, p['src'])
        debut = max(0, attaque(x, -24) - int(.004 * SR)) if p['a'] is None else int(p['a'] * SR)
        fin = len(x) if p['b'] is None else (int(p['b'] * SR) if p['a'] is not None else debut + int(p['b'] * SR))
        x = x[debut:fin]
        if p['vit'] != 1:
            x = np.interp(np.arange(0, len(x) - 1, p['vit']), np.arange(len(x)), x)
        for f, genre in ((p['hp'], 'highpass'), (p['lp'], 'lowpass')):
            if f:
                x = sosfilt(butter(2, f, genre, fs=SR, output='sos'), x)
        x = fondre(x, p['fi'], p['fo']) * 10 ** ((p['db'] - 20 - sonie(x)) / 20)
        i = int(p['en'] * SR)
        total[i:i + len(x)] += x
    # l'infra-grave ne s'entend pas et mange la marge
    total = sosfilt(butter(2, 42, 'highpass', fs=SR, output='sos'), total)
    pic = np.abs(total).max()
    audible = np.nonzero(np.abs(total) > pic * 10 ** (-52 / 20))[0]
    x = total[max(0, attaque(total, -34) - int(.002 * SR)):audible[-1]]
    return fondre(x, .0015, min(.4, len(x) / SR * .3))


def nappe(atelier, duree, prises):
    """Une boucle de `duree` secondes, et de quoi la lire a cheval sur son raccord."""
    n, f, y = duree * SR, int(RACCORD * SR), 0
    for p in prises:
        x = prise(atelier, p['src'])
        for f0, genre in ((p['hp'], 'highpass'), (p['lp'], 'lowpass')):
            if f0:
                x = sosfilt(butter(2, f0, genre, fs=SR, output='sos'), x)
        x = x[int(p['a'] * SR):][:n + f].copy()
        assert len(x) == n + f, f"{p['src']} : trop court"
        r = np.linspace(0, np.pi / 2, f)
        x[:f] = x[:f] * np.sin(r) + x[n:] * np.cos(r)
        x = x[:n]
        y = y + x / np.sqrt((x ** 2).mean()) * 10 ** (p['db'] / 20)
    # un oiseau trop pres, une rafale : la moitie de l'ecart, sinon on n'entend plus que cela
    y = y * (uniform_filter1d(y ** 2, int(1.5 * SR), mode='wrap') / (y ** 2).mean()) ** -.25
    m = int(MARGE * SR)
    return np.concatenate([y[-m:], y, y[:m]])


def niveler(x, vise):
    """A la sonie visee. Une saturation douce arrondit les cretes, et le coup gagne en corps."""
    plafond = 10 ** (CRETE / 20)
    x = x / np.abs(x).max() * plafond
    bas, haut = -30.0, 12.0
    for _ in range(12):
        g = (bas + haut) / 2
        y = plafond * np.tanh(x * 10 ** (g / 20) / plafond)
        bas, haut = (g, haut) if sonie(y) < vise else (bas, g)
    return y


def encoder(x, fichier):
    """Ecrit le MP3 et rend sa crete une fois decode, en dBFS."""
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1',
                    '-c:a', 'libmp3lame', '-q:a', '4', fichier], input=x.astype(np.float32).tobytes(), check=True)
    return db(np.abs(lire(fichier)).max())


def morceau(atelier, page, fichier, passages, fondu):
    """Les passages d'un morceau, recolles en 40 ms juste avant l'attaque qu'ils partagent."""
    original = atelier / 'musique' / fichier
    if not original.exists():
        fiche = curl(f'{OGA}/content/{page}').decode('utf8', 'ignore')
        licences = re.findall(r"license-name'>([^<]+)<", fiche)
        assert licences == ['CC0'], f'{page} : {licences}'
        original.parent.mkdir(parents=True, exist_ok=True)
        original.write_bytes(curl(f'{OGA}/sites/default/files/{fichier}'))
    x, n, y = lire(original, 2), int(.04 * SR), np.zeros((0, 2))
    for a, b in passages:
        z = x[round(a * SR) - (n if len(y) else 0):round(b * SR)]
        if len(y):
            r = np.linspace(0, 1, n)[:, None]
            z = np.concatenate([y[-n:] * (1 - r) + z[:n] * r, z[n:]])
            y = y[:-n]
        y = np.concatenate([y, z])
    e, s = int(.005 * SR), int(fondu * SR)
    y[:e] *= np.linspace(0, 1, e)[:, None]
    y[-s:] *= (np.linspace(1, 0, s) ** 1.6)[:, None]
    return y


def mesurer(source, entree=None, voies=2):
    """Sonie integree (LUFS) et vraie crete (dBFS). Une voie seule compte comme deux : le jeu la joue des deux cotes."""
    r = subprocess.run(['ffmpeg', '-nostats', *(['-f', 'f32le', '-ar', str(SR), '-ac', '2'] if entree is not None else []), '-i', source,
                        '-af', f'pan=stereo|c0=c0|c1=c{voies - 1},ebur128=peak=true', '-f', 'null', '-'], input=entree, capture_output=True, check=True).stderr.decode()
    fin = r[r.rfind('Summary'):]
    return float(re.search(r'I:\s+(-?[\d.]+) LUFS', fin).group(1)), float(re.search(r'Peak:\s+(-?[\d.]+) dBFS', fin).group(1))


def niveler_long(x, vise, crete):
    """A la sonie integree visee. Les rares cretes qui depassent sont retenues, 5 ms avant et 50 ms apres."""
    plafond = 10 ** (crete / 20)
    gain = vise
    for _ in range(3):
        y = x * 10 ** ((gain - mesurer('-', x.astype(np.float32).tobytes())[0]) / 20)
        frein = np.minimum(1, plafond / np.maximum(np.abs(y).max(axis=1), 1e-9))
        frein = uniform_filter1d(minimum_filter1d(frein, int(.055 * SR), origin=-int(.0225 * SR)), int(.01 * SR))
        y *= frein[:, None]
        gain += vise - mesurer('-', y.astype(np.float32).tobytes())[0]
    return y


def encoder_long(x, fichier, voies, taux, qualite):
    """MP3 a debit variable, rabaisse tant qu'une crete passe le plafond ; rend sa sonie et sa vraie crete."""
    fichier.parent.mkdir(parents=True, exist_ok=True)
    while True:
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(voies), '-i', '-', '-map_metadata', '-1',
                        '-ar', str(taux), '-c:a', 'libmp3lame', '-q:a', str(qualite), fichier], input=x[:, :voies].astype(np.float32).tobytes(), check=True)
        sonie_, crete = mesurer(fichier, voies=voies)
        if crete <= PLAFOND:
            return sonie_, crete
        x = x * 10 ** (-.25 / 20)


def source(atelier, src):
    if isinstance(src, int):
        f = json.loads((atelier / f'{src}.json').read_text())
        return f"[{f['titre']}]({f['url']})", unquote(f['auteur'])
    paquet, nom = src.split('/')
    page, auteur, _ = PAQUETS[paquet]
    return f'[{nom}]({OGA}/content/{page})', auteur


def tableau(nom, entete, faites):
    """Reecrit un tableau de docs/SONS.md ; une ligne vide garde celle d'avant."""
    doc = RACINE / 'docs/SONS.md'
    texte = doc.read_text()
    marque = re.compile(rf'(<!-- {nom} : tools/sons\.py -->\n).*?(?=\n<!-- |\Z)', re.S)
    avant = dict((n, ligne) for ligne, n in re.findall(r'^(\| `([\w/-]+)\.mp3`.*)$', texte, re.M))
    lignes = [ligne or avant[n] for n, ligne in faites.items() if ligne or n in avant]
    doc.write_text(marque.sub(lambda m: m.group(1) + '\n'.join(['', entete, '|---' * (entete.count('|') - 1) + '|', *lignes, '']), texte))


def citer(atelier, prises):
    return ' ; '.join('{} — {}'.format(*source(atelier, s)) for s in dict.fromkeys(p['src'] for p in prises))


def main():
    atelier, demandes = Path(sys.argv[1]), sys.argv[2:]
    atelier.mkdir(parents=True, exist_ok=True)
    voulu = lambda nom: not demandes or nom in demandes or re.sub(r'-\d$', '', nom) in demandes

    lignes = {}
    for nom, (page, auteur, fichier, passages, fondu) in MORCEAUX.items():
        cle = f'musique/{nom}'
        lignes[cle] = ''
        if voulu(cle):
            x = niveler_long(morceau(atelier, page, fichier, passages, fondu), SONIE_MUSIQUE, CRETE)
            sonie_, crete = encoder_long(x, SORTIE / f'{cle}.mp3', 2, 32000, 7)
            ko = (SORTIE / f'{cle}.mp3').stat().st_size / 1024
            entier = 'entier' if len(passages) == 1 else 'abrégé'
            lignes[cle] = f'| `{cle}.mp3` | {len(x) / SR:.0f} s, {entier} | {sonie_:.1f} | {crete:.1f} | {ko:.0f} | [{fichier}]({OGA}/content/{page}) — {auteur} |'
            print(lignes[cle])
    tableau('musique', '| Fichier | Durée | Sonie (LUFS) | Crête (dBTP) | Ko | Enregistrement d’origine — auteur (tous CC0) |', lignes)

    lignes = {}
    for nom, (duree, prises) in NAPPES.items():
        cle = f'nature/{nom}'
        lignes[cle] = ''
        if voulu(cle):
            x = nappe(atelier, duree, prises)
            sonie_, crete = encoder_long(niveler_long(np.stack([x, x], 1), SONIE_NAPPE, -9), SORTIE / f'{cle}.mp3', 1, 24000, 4)
            ko = (SORTIE / f'{cle}.mp3').stat().st_size / 1024
            lignes[cle] = f'| `{cle}.mp3` | {duree} s | {sonie_:.1f} | {crete:.1f} | {ko:.0f} | {citer(atelier, prises)} |'
            print(lignes[cle])
    tableau('nappes', '| Boucle | Durée | Sonie (LUFS) | Crête (dBTP) | Ko | Prises d’origine — auteur (toutes CC0) |', lignes)

    lignes = {}
    for nom, recette in RECETTES.items():
        lignes[nom] = ''
        if voulu(nom):
            fichier = SORTIE / f'{nom}.mp3'
            fichier.parent.mkdir(parents=True, exist_ok=True)
            x = niveler(melanger(atelier, recette), NIVEAUX.get(re.sub(r'-\d$', '', nom), NIVEAU))
            while encoder(x, fichier) > PLAFOND:
                x *= 10 ** (-.25 / 20)
            x = lire(fichier)
            lignes[nom] = f'| `{nom}.mp3` | {len(x) / SR:.2f} s | {sonie(x):.1f} | {db(np.abs(x).max()):.1f} | {fichier.stat().st_size / 1024:.0f} | {citer(atelier, recette)} |'
            print(lignes[nom])
    tableau('bruits', '| Fichier | Durée | Sonie (LUFS) | Crête (dBFS) | Ko | Prises d’origine — auteur (toutes CC0) |', lignes)


if __name__ == '__main__':
    main()
