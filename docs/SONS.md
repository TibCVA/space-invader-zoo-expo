# La musique et les bruits

Tout ce qu'on entend du monde est enregistré, dans `apps/client/public/son/` :

- `musique/` : dix morceaux, MP3 stéréo à 32 kHz, tous à -18 LUFS (même volume perçu), 7,8 Mo en tout. Ils se
  lisent au fil de l'eau, un seul à la fois, jamais décodés d'un bloc.
- `nature/` : neuf boucles de fond (MP3 mono à 24 kHz, -26 LUFS) et les bruits qu'on entend de loin en loin,
  cloches, chouette, troupeau, forge.
- les autres : bruits du jeu, MP3 mono à 44,1 kHz, -16 LUFS pour la plupart. Les bruits très brefs (cordes, flèches,
  pas, pièces, coffre, feu, chutes) visent de -18 à -29 : plus haut, leurs crêtes s'écraseraient. Leur dosage
  les remonte d'autant.

Une fois décodé, aucun fichier ne dépasse -1 dBFS. L'interface reste synthétisée par `apps/client/src/audio/`, et
le compositeur y joue encore quand un morceau manque ou tarde.

**Droits.** Toutes les prises sont en [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/deed.fr) :
usage commercial libre, sans mention obligatoire. La licence a été lue sur la page de chaque source, et
`tools/sons.py` refuse un morceau ou une prise dont la page dirait autre chose. Les auteurs sont cités par
courtoisie. Les fichiers de freesound viennent de l'écoute en haute qualité du site (MP3 128 kbit/s),
l'original demandant un compte.

**Choisis sans les entendre.** Les morceaux ont été jugés par la mesure : durée, sonie, écrêtage, silences, clics,
début et fin. Écartés : *Market Day* (écrasé, -8 LUFS), *Imminent Battle* (cinq décibels au-dessus du plafond),
*Death to the King* (écrêté), *Winter Courtyard*, *Grasslands* et *Some Militaristic Tune* (coupés net à la fin),
*War Theme* (chœurs). Quatre morceaux sont abrégés là où ils se répètent : les deux passages se recollent sur la
même attaque, calés à l'échantillon près.

**Boucles.** La fin d'une boucle se fond dans son début, et le fichier déborde d'un quart de seconde de chaque côté :
quel que soit le décalage ajouté par le décodeur, `loopStart` et `loopEnd` tombent sur un signal continu.

**Changer un bruit.** Modifier sa recette dans `tools/sons.py`, puis :

```sh
python3 -m venv /tmp/sons && /tmp/sons/bin/pip install numpy scipy py7zr   # et ffmpeg
/tmp/sons/bin/python tools/sons.py /tmp/sons/prises lame-1 lame-2          # sans clef : tout
/tmp/sons/bin/python tools/sons.py /tmp/sons/prises musique/barde nature/foret
```

Les prises vont dans le dossier donné, hors du dépôt ; les fichiers et les tableaux ci-dessous sont
réécrits. Dosage, nombre de variantes et de voix, synthèse de secours : `apps/client/src/audio/prises.ts`.
`epee` et `arc`, les anciennes clefs, jouent les fichiers de `lame` et de `corde`.

## Musique

<!-- musique : tools/sons.py -->

| Fichier | Durée | Sonie (LUFS) | Crête (dBTP) | Ko | Enregistrement d’origine — auteur (tous CC0) |
|---|---|---|---|---|---|
| `musique/chemins.mp3` | 137 s, abrégé | -18.0 | -1.5 | 1197 | [Exploration_0.mp3](https://opengameart.org/content/medieval-exploration) — RandomMind |
| `musique/barde.mp3` | 153 s, entier | -18.0 | -2.8 | 1322 | [The_Bards_Tale.mp3](https://opengameart.org/content/medieval-the-bards-tale) — RandomMind |
| `musique/moissons.mp3` | 121 s, abrégé | -18.0 | -5.3 | 1084 | [harvestseason_2.mp3](https://opengameart.org/content/medieval-harvest-season) — RandomMind |
| `musique/festin.mp3` | 74 s, abrégé | -18.0 | -3.5 | 704 | [Kings_Feast_0.mp3](https://opengameart.org/content/medieval-kings-feast) — RandomMind |
| `musique/ermitage.mp3` | 101 s, entier | -18.0 | -2.3 | 998 | [The_Old_Tower_Inn.mp3](https://opengameart.org/content/medieval-the-old-tower-inn) — RandomMind |
| `musique/bataille.mp3` | 73 s, entier | -17.9 | -4.3 | 703 | [battle_8.mp3](https://opengameart.org/content/medieval-battle) — RandomMind |
| `musique/siege.mp3` | 90 s, abrégé | -17.9 | -4.2 | 816 | [the_march_of_devils_dome_2.mp3](https://opengameart.org/content/the-march-of-devils-dome) — Eldritch Grim |
| `musique/guet.mp3` | 24 s, entier | -18.0 | -5.2 | 153 | [medieval_standoff.wav](https://opengameart.org/content/medieval-standoff) — Umplix |
| `musique/victoire.mp3` | 32 s, entier | -18.0 | -6.0 | 270 | [victory_0.mp3](https://opengameart.org/content/medieval-victory-theme) — RandomMind |
| `musique/defaite.mp3` | 44 s, entier | -17.9 | -8.0 | 374 | [defeat_0.mp3](https://opengameart.org/content/medieval-defeat-theme) — RandomMind |

<!-- fin -->

## Nature, en boucle

<!-- nappes : tools/sons.py -->

| Boucle | Durée | Sonie (LUFS) | Crête (dBTP) | Ko | Prises d’origine — auteur (toutes CC0) |
|---|---|---|---|---|---|
| `nature/foret.mp3` | 24 s | -25.9 | -12.1 | 153 | [English Spring](https://freesound.org/people/GowlerMusic/sounds/434080/) — GowlerMusic |
| `nature/nuit.mp3` | 24 s | -25.8 | -16.9 | 145 | [AMBIENCE NIGHT FIELD CRICKET 01.wav](https://freesound.org/people/sengjinn/sounds/175020/) — sengjinn ; [amb_forest_night.wav](https://freesound.org/people/Dokuta_Gerovv/sounds/662095/) — Dokuta_Gerovv |
| `nature/prairie.mp3` | 24 s | -26.3 | -13.2 | 142 | [Summer meadow - Houghton Lodge](https://freesound.org/people/richwise/sounds/815552/) — richwise |
| `nature/monts.mp3` | 24 s | -25.8 | -8.9 | 142 | [Forest, Winter, Light Wind](https://freesound.org/people/Kinoton/sounds/352436/) — Kinoton ; [breeze.wav](https://freesound.org/people/keweldog/sounds/181801/) — keweldog |
| `nature/ruisseau.mp3` | 24 s | -26.1 | -8.4 | 281 | [Small stream in forest](https://freesound.org/people/Cinetony/sounds/559955/) — Cinetony |
| `nature/etang.mp3` | 18 s | -26.0 | -8.2 | 183 | [Water lapping on lake Pukaki,South Island,New Zealand.mp3](https://freesound.org/people/laughatlantic/sounds/528067/) — laughatlantic |
| `nature/pluie.mp3` | 18 s | -26.1 | -8.4 | 132 | [Rainy forest](https://freesound.org/people/Throndronis/sounds/799518/) — Throndronis |
| `nature/bourg.mp3` | 24 s | -26.0 | -11.1 | 161 | [medieval_village_atmosphere.wav](https://freesound.org/people/ramonmineiro/sounds/578072/) — ramonmineiro |
| `nature/melee.mp3` | 18 s | -26.0 | -12.3 | 130 | [S30-20 Large crowd fighting indoors with swords in BG.wav](https://freesound.org/people/craigsmith/sounds/675093/) — craigsmith |

<!-- fin -->

## Bruits

<!-- bruits : tools/sons.py -->

| Fichier | Durée | Sonie (LUFS) | Crête (dBFS) | Ko | Prises d’origine — auteur (toutes CC0) |
|---|---|---|---|---|---|
| `corde-1.mp3` | 0.41 s | -20.0 | -2.1 | 4 | [42 Disparar Flecha.wav](https://freesound.org/people/checholio/sounds/443832/) — checholio ; [swish-10.wav](https://opengameart.org/content/swishes-sound-pack) — artisticdude |
| `corde-2.mp3` | 0.44 s | -20.0 | -2.0 | 5 | [Longbow Release 1.wav](https://freesound.org/people/saturdaysoundguy/sounds/394178/) — saturdaysoundguy ; [swing3.wav](https://opengameart.org/content/rpg-sound-pack) — artisticdude |
| `corde-3.mp3` | 0.18 s | -20.0 | -1.5 | 3 | [Longbow Release 2.wav](https://freesound.org/people/saturdaysoundguy/sounds/394179/) — saturdaysoundguy ; [swing2.wav](https://opengameart.org/content/rpg-sound-pack) — artisticdude |
| `sifflement-1.mp3` | 1.13 s | -16.0 | -3.2 | 11 | [Arrows Fly By.mp3](https://freesound.org/people/DigPro120/sounds/394004/) — DigPro120 |
| `sifflement-2.mp3` | 1.19 s | -16.0 | -4.6 | 12 | [Arrows Fly By.mp3](https://freesound.org/people/DigPro120/sounds/394004/) — DigPro120 |
| `fleche-1.mp3` | 0.46 s | -22.5 | -3.3 | 5 | [Arrow Impact](https://freesound.org/people/Twisted_Euphoria/sounds/205938/) — Twisted_Euphoria |
| `fleche-2.mp3` | 0.29 s | -22.0 | -2.0 | 4 | [ARROW_WOOD_IMPACT_SINGLE_ARCHERY_01](https://freesound.org/people/JoeDinesSound/sounds/534956/) — JoeDinesSound ; [wood_hit_03.ogg](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) — rubberduck |
| `fleche-3.mp3` | 0.32 s | -22.0 | -1.7 | 4 | [Arrow_Hit_1](https://freesound.org/people/Mythmazter/sounds/708223/) — Mythmazter ; [bfh1_wood_hit_01.ogg](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) — rubberduck |
| `fleche-4.mp3` | 0.61 s | -22.0 | -9.6 | 7 | [Arrow.mp3](https://freesound.org/people/thecrow_br/sounds/574044/) — thecrow_br |
| `lancer.mp3` | 1.04 s | -16.0 | -2.3 | 10 | [wood_slam_03.ogg](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) — rubberduck ; [R01-03-Catapult Launch and Hit Target.wav](https://freesound.org/people/craigsmith/sounds/479921/) — craigsmith ; [swish-9.wav](https://opengameart.org/content/swishes-sound-pack) — artisticdude ; [creak3.ogg](https://opengameart.org/content/50-rpg-sound-effects) — Kenney |
| `fracas-1.mp3` | 1.76 s | -16.1 | -1.8 | 16 | [Stone crash](https://freesound.org/people/discofield/sounds/711657/) — discofield ; [Stone Impact Rubble Debris 14](https://freesound.org/people/Sheyvan/sounds/569510/) — Sheyvan |
| `fracas-2.mp3` | 1.25 s | -16.0 | -2.0 | 17 | [Concrete SMASH 2](https://freesound.org/people/magnuswaker/sounds/522099/) — magnuswaker ; [Stone Impact Rubble Debris 14](https://freesound.org/people/Sheyvan/sounds/569510/) — Sheyvan ; [bfh1_rock_falling_01.ogg](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) — rubberduck ; [bfh1_rock_falling_03.ogg](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) — rubberduck |
| `fracas-3.mp3` | 1.88 s | -16.0 | -4.5 | 19 | [Fall debris (crash)](https://freesound.org/people/xkeril/sounds/703248/) — xkeril ; [Concrete SMASH 2](https://freesound.org/people/magnuswaker/sounds/522099/) — magnuswaker |
| `flamme-1.mp3` | 1.14 s | -16.0 | -3.4 | 11 | [Short-Fireball-Woosh.flac](https://freesound.org/people/wjl/sounds/267887/) — wjl ; [23 FIACCOLA PASS.aiff](https://freesound.org/people/lollosound/sounds/124372/) — lollosound |
| `flamme-2.mp3` | 1.47 s | -16.0 | -4.2 | 14 | [Fireball](https://freesound.org/people/NearTheAtmoshphere/sounds/683179/) — NearTheAtmoshphere ; [23 FIACCOLA PASS.aiff](https://freesound.org/people/lollosound/sounds/124372/) — lollosound |
| `explosion-1.mp3` | 2.31 s | -16.0 | -3.7 | 21 | [BOOMING PUNCHY EXPLOSION - close, big SCHOEPS MK41.wav](https://freesound.org/people/misosound/sounds/251759/) — misosound ; [explosion_big_01.ogg](https://freesound.org/people/derplayer/sounds/587194/) — derplayer ; [cannon_03.ogg](https://opengameart.org/content/25-cc0-bang-firework-sfx) — rubberduck ; [Stone Impact Rubble Debris 14](https://freesound.org/people/Sheyvan/sounds/569510/) — Sheyvan |
| `explosion-2.mp3` | 2.53 s | -16.0 | -2.5 | 23 | [explosion_big_02.ogg](https://freesound.org/people/derplayer/sounds/587193/) — derplayer ; [Concrete SMASH 2](https://freesound.org/people/magnuswaker/sounds/522099/) — magnuswaker ; [cannon_05.ogg](https://opengameart.org/content/25-cc0-bang-firework-sfx) — rubberduck ; [Fall debris (crash)](https://freesound.org/people/xkeril/sounds/703248/) — xkeril |
| `tonnerre-1.mp3` | 3.08 s | -16.0 | -2.6 | 30 | [Closeup Thunder Strike 01](https://freesound.org/people/loganzsound/sounds/840628/) — loganzsound ; [Thunder Clap](https://freesound.org/people/roboroo/sounds/436790/) — roboroo ; [bang_06.ogg](https://opengameart.org/content/25-cc0-bang-firework-sfx) — rubberduck ; [bang_05.ogg](https://opengameart.org/content/25-cc0-bang-firework-sfx) — rubberduck |
| `tonnerre-2.mp3` | 3.34 s | -16.0 | -1.7 | 26 | [thunder dry crack rumble.wav](https://freesound.org/people/cognito%20perceptu/sounds/536903/) — cognito perceptu ; [Closeup Thunder Strike 01](https://freesound.org/people/loganzsound/sounds/840628/) — loganzsound ; [bang_05.ogg](https://opengameart.org/content/25-cc0-bang-firework-sfx) — rubberduck ; [bang_02.ogg](https://opengameart.org/content/25-cc0-bang-firework-sfx) — rubberduck |
| `vague-1.mp3` | 1.95 s | -16.0 | -1.7 | 18 | [Watersplash](https://freesound.org/people/Sheyvan/sounds/469608/) — Sheyvan ; [Big Splash.wav](https://freesound.org/people/Bird_man/sounds/316744/) — Bird_man |
| `vague-2.mp3` | 1.73 s | -16.0 | -3.0 | 17 | [Big Splash.wav](https://freesound.org/people/Bird_man/sounds/316744/) — Bird_man ; [Watersplash](https://freesound.org/people/Sheyvan/sounds/469608/) — Sheyvan |
| `givre.mp3` | 1.53 s | -16.0 | -1.7 | 18 | [ICEBrk_Break04_InMotionAudio_FREESampleSunday](https://freesound.org/people/InMotionAudio/sounds/719973/) — InMotionAudio ; [Ice Magic Arrow_type 01](https://freesound.org/people/lotteria001/sounds/709888/) — lotteria001 ; [Ice Crack 1](https://freesound.org/people/j_p_higgins/sounds/262635/) — j_p_higgins |
| `ronces-1.mp3` | 1.35 s | -16.5 | -1.1 | 19 | [Wood Crack 1](https://freesound.org/people/utsuru/sounds/183453/) — utsuru ; [few small branches snapping, close up, high frequency,H6.wav](https://freesound.org/people/Bini_trns/sounds/354103/) — Bini_trns ; [Branch Break](https://freesound.org/people/DariusOW/sounds/766406/) — DariusOW |
| `ronces-2.mp3` | 1.16 s | -16.3 | -1.1 | 20 | [Cracking wood](https://freesound.org/people/JappeHallunken/sounds/501302/) — JappeHallunken ; [wood_breaking_01.ogg](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) — rubberduck ; [branch breaking forest twig snap crunch.wav](https://freesound.org/people/kyles/sounds/452570/) — kyles |
| `spectre.mp3` | 2.32 s | -16.0 | -5.2 | 23 | [Ghost Breath.wav](https://freesound.org/people/Argon098/sounds/338344/) — Argon098 ; [Spirit-Breath1.aif](https://freesound.org/people/timgormly/sounds/152721/) — timgormly |
| `soin.mp3` | 2.49 s | -16.0 | -7.5 | 23 | [Healing Spell](https://freesound.org/people/Qvantor/sounds/880761/) — Qvantor |
| `faveur.mp3` | 3.09 s | -16.0 | -5.4 | 28 | [Holy Light Spell](https://freesound.org/people/Qvantor/sounds/880764/) — Qvantor |
| `malefice.mp3` | 2.60 s | -16.0 | -5.3 | 21 | [Dark Magic Curse](https://freesound.org/people/Qvantor/sounds/880763/) — Qvantor ; [creature_monster_03.ogg](https://opengameart.org/content/80-cc0-rpg-sfx) — rubberduck |
| `foyer.mp3` | 3.41 s | -29.0 | -1.1 | 56 | [Crackle (fire).wav](https://freesound.org/people/deleted_user_2104797/sounds/164471/) — deleted_user_2104797 ; [Fire_Wood_Crackle_Dry.WAV](https://freesound.org/people/29chaza/sounds/418274/) — 29chaza |
| `lame-1.mp3` | 0.51 s | -16.1 | -4.4 | 6 | [sword.4.ogg](https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes) — StarNinjas ; [swish-7.wav](https://opengameart.org/content/swishes-sound-pack) — artisticdude ; [hit14.mp3.flac](https://opengameart.org/content/37-hitspunches) — Independent.nu |
| `lame-2.mp3` | 0.50 s | -15.9 | -2.0 | 6 | [sword.6.ogg](https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes) — StarNinjas ; [swish-9.wav](https://opengameart.org/content/swishes-sound-pack) — artisticdude ; [hit15.mp3.flac](https://opengameart.org/content/37-hitspunches) — Independent.nu |
| `lame-3.mp3` | 0.71 s | -16.0 | -4.4 | 7 | [sword.1.ogg](https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes) — StarNinjas ; [swish-3.wav](https://opengameart.org/content/swishes-sound-pack) — artisticdude ; [hit17.mp3.flac](https://opengameart.org/content/37-hitspunches) — Independent.nu |
| `lame-4.mp3` | 0.61 s | -15.9 | -1.8 | 6 | [sword.8.ogg](https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes) — StarNinjas ; [swish-6.wav](https://opengameart.org/content/swishes-sound-pack) — artisticdude ; [hit12.mp3.flac](https://opengameart.org/content/37-hitspunches) — Independent.nu |
| `griffe-1.mp3` | 0.43 s | -16.0 | -3.5 | 5 | [wolfman.wav](https://opengameart.org/content/rpg-sound-pack) — artisticdude ; [blade_01.ogg](https://opengameart.org/content/80-cc0-rpg-sfx) — rubberduck ; [swish-7.wav](https://opengameart.org/content/swishes-sound-pack) — artisticdude |
| `griffe-2.mp3` | 0.53 s | -16.0 | -3.3 | 6 | [roar_03.ogg](https://opengameart.org/content/80-cc0-creature-sfx) — rubberduck ; [blade_03.ogg](https://opengameart.org/content/80-cc0-rpg-sfx) — rubberduck ; [swish-9.wav](https://opengameart.org/content/swishes-sound-pack) — artisticdude |
| `griffe-3.mp3` | 0.59 s | -16.0 | -2.1 | 7 | [monster_05.ogg](https://opengameart.org/content/80-cc0-creature-sfx) — rubberduck ; [creature_roar_03.ogg](https://opengameart.org/content/80-cc0-rpg-sfx) — rubberduck ; [blade_02.ogg](https://opengameart.org/content/80-cc0-rpg-sfx) — rubberduck |
| `masse-1.mp3` | 0.61 s | -16.0 | -2.4 | 6 | [hit19.mp3.flac](https://opengameart.org/content/37-hitspunches) — Independent.nu ; [metal_slam_01.ogg](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) — rubberduck ; [swish-9.wav](https://opengameart.org/content/swishes-sound-pack) — artisticdude |
| `masse-2.mp3` | 0.72 s | -16.0 | -2.7 | 7 | [hit34.mp3.flac](https://opengameart.org/content/37-hitspunches) — Independent.nu ; [wood_slam_04.ogg](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) — rubberduck ; [metal_hit_03.ogg](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) — rubberduck |
| `impact-1.mp3` | 0.54 s | -16.0 | -2.6 | 6 | [hit03.mp3.flac](https://opengameart.org/content/37-hitspunches) — Independent.nu ; [cloth-heavy.wav](https://opengameart.org/content/rpg-sound-pack) — artisticdude |
| `impact-2.mp3` | 0.37 s | -16.1 | -2.7 | 4 | [hit23.mp3.flac](https://opengameart.org/content/37-hitspunches) — Independent.nu ; [armor-light.wav](https://opengameart.org/content/rpg-sound-pack) — artisticdude |
| `impact-3.mp3` | 0.50 s | -15.9 | -3.1 | 5 | [hit30.mp3.flac](https://opengameart.org/content/37-hitspunches) — Independent.nu ; [dropLeather.ogg](https://opengameart.org/content/50-rpg-sound-effects) — Kenney |
| `impact-4.mp3` | 0.55 s | -16.0 | -1.7 | 6 | [hit13.mp3.flac](https://opengameart.org/content/37-hitspunches) — Independent.nu ; [chainmail1.wav](https://opengameart.org/content/rpg-sound-pack) — artisticdude |
| `mort-1.mp3` | 1.42 s | -18.0 | -2.0 | 17 | [BODY FALL - V HVY - DIRT](https://freesound.org/people/leonelmail/sounds/504626/) — leonelmail ; [hurt_05.ogg](https://opengameart.org/content/80-cc0-creature-sfx) — rubberduck |
| `mort-2.mp3` | 0.95 s | -18.0 | -2.5 | 10 | [Body falling on the ground 1](https://freesound.org/people/ihitokage/sounds/395331/) — ihitokage ; [human_06.ogg](https://opengameart.org/content/80-cc0-creture-sfx-2) — rubberduck ; [chainmail2.wav](https://opengameart.org/content/rpg-sound-pack) — artisticdude |
| `mort-3.mp3` | 1.55 s | -18.0 | -2.1 | 17 | [BODY FALL - V HVY - DIRT](https://freesound.org/people/leonelmail/sounds/504626/) — leonelmail ; [grunt_04.ogg](https://opengameart.org/content/80-cc0-creature-sfx) — rubberduck ; [armor-light.wav](https://opengameart.org/content/rpg-sound-pack) — artisticdude |
| `clameur-1.mp3` | 2.37 s | -16.0 | -5.9 | 24 | [Middle Ages War Cry 3.wav](https://freesound.org/people/joelcarrsound/sounds/521831/) — joelcarrsound ; [Rowdy Group Hype Yell 1 - WITHOUT reverb.wav](https://freesound.org/people/WelvynZPorterSamples/sounds/621373/) — WelvynZPorterSamples |
| `clameur-2.mp3` | 2.05 s | -15.9 | -5.5 | 20 | [Middle Ages War Cry.wav](https://freesound.org/people/joelcarrsound/sounds/521830/) — joelcarrsound ; [Middle Ages War Cry 2.wav](https://freesound.org/people/joelcarrsound/sounds/521832/) — joelcarrsound ; [Rowdy Group Hype Yell 1 - WITHOUT reverb.wav](https://freesound.org/people/WelvynZPorterSamples/sounds/621373/) — WelvynZPorterSamples |
| `pas-1.mp3` | 0.55 s | -15.9 | -1.7 | 7 | [Knight Left Footstep on Gravel 4 (With Chainmail)](https://freesound.org/people/Ali_6868/sounds/384885/) — Ali_6868 ; [Knight Right Footstep on Gravel 3 (With Chainmail)](https://freesound.org/people/Ali_6868/sounds/384889/) — Ali_6868 ; [Knight Right Footstep on Gravel 2 (With Chainmail)](https://freesound.org/people/Ali_6868/sounds/384886/) — Ali_6868 ; [footstep01.ogg](https://opengameart.org/content/50-rpg-sound-effects) — Kenney |
| `pas-2.mp3` | 0.54 s | -15.9 | -1.7 | 7 | [Knight Right Footstep on Gravel 1 (With Chainmail)](https://freesound.org/people/Ali_6868/sounds/384887/) — Ali_6868 ; [Knight Right Footstep on Gravel 5 (With Chainmail)](https://freesound.org/people/Ali_6868/sounds/384890/) — Ali_6868 ; [Knight Right Footstep on Gravel 4 (With Chainmail)](https://freesound.org/people/Ali_6868/sounds/384888/) — Ali_6868 ; [footstep03.ogg](https://opengameart.org/content/50-rpg-sound-effects) — Kenney |
| `pas-3.mp3` | 0.53 s | -16.0 | -1.6 | 7 | [Knight Right Footstep on Gravel 4 (With Chainmail)](https://freesound.org/people/Ali_6868/sounds/384888/) — Ali_6868 ; [Knight Left Footstep on Gravel 4 (With Chainmail)](https://freesound.org/people/Ali_6868/sounds/384885/) — Ali_6868 ; [Knight Right Footstep on Gravel 1 (With Chainmail)](https://freesound.org/people/Ali_6868/sounds/384887/) — Ali_6868 ; [footstep07.ogg](https://opengameart.org/content/50-rpg-sound-effects) — Kenney |
| `pas-4.mp3` | 0.57 s | -15.9 | -1.6 | 7 | [Knight Right Footstep on Gravel 3 (With Chainmail)](https://freesound.org/people/Ali_6868/sounds/384889/) — Ali_6868 ; [Knight Right Footstep on Gravel 2 (With Chainmail)](https://freesound.org/people/Ali_6868/sounds/384886/) — Ali_6868 ; [Knight Right Footstep on Gravel 5 (With Chainmail)](https://freesound.org/people/Ali_6868/sounds/384890/) — Ali_6868 ; [footstep02.ogg](https://opengameart.org/content/50-rpg-sound-effects) — Kenney |
| `galop-1.mp3` | 1.46 s | -16.0 | -3.1 | 17 | [Single Horse Galopp](https://freesound.org/people/D4XX/sounds/564628/) — D4XX ; [R13-19-Muffled Hooves.wav](https://freesound.org/people/craigsmith/sounds/479691/) — craigsmith |
| `galop-2.mp3` | 1.46 s | -16.0 | -2.9 | 18 | [Single Horse Galopp](https://freesound.org/people/D4XX/sounds/564628/) — D4XX ; [R13-19-Muffled Hooves.wav](https://freesound.org/people/craigsmith/sounds/479691/) — craigsmith |
| `ailes-1.mp3` | 0.92 s | -16.0 | -1.2 | 10 | [Wing Flap 1.wav](https://freesound.org/people/_stubb/sounds/389634/) — _stubb |
| `ailes-2.mp3` | 1.14 s | -16.0 | -1.4 | 12 | [Wing Flap 1.wav](https://freesound.org/people/_stubb/sounds/389634/) — _stubb ; [wings flapping.wav](https://freesound.org/people/tommy_mooney/sounds/386706/) — tommy_mooney |
| `pas_terre-1.mp3` | 0.48 s | -20.0 | -2.1 | 6 | [Footsteps_Dirt_Single_05.wav](https://freesound.org/people/BenDrain/sounds/487862/) — BenDrain ; [GravelFootstep001.wav](https://freesound.org/people/loscolt890/sounds/443278/) — loscolt890 |
| `pas_terre-2.mp3` | 0.46 s | -20.0 | -2.3 | 6 | [Footsteps_Dirt_Single_07.wav](https://freesound.org/people/BenDrain/sounds/487864/) — BenDrain ; [GravelFootstep003.wav](https://freesound.org/people/loscolt890/sounds/443276/) — loscolt890 |
| `pas_terre-3.mp3` | 0.62 s | -20.0 | -3.6 | 7 | [Footsteps_Dirt_Single_06.wav](https://freesound.org/people/BenDrain/sounds/487863/) — BenDrain ; [Footsteps_Gravel_Single_03.wav](https://freesound.org/people/BenDrain/sounds/488071/) — BenDrain |
| `pas_terre-4.mp3` | 0.48 s | -20.0 | -2.4 | 6 | [Footsteps_Dirt_Single_04.wav](https://freesound.org/people/BenDrain/sounds/487869/) — BenDrain ; [GravelFootstep001.wav](https://freesound.org/people/loscolt890/sounds/443278/) — loscolt890 |
| `pas_pierre-1.mp3` | 0.20 s | -22.0 | -1.8 | 3 | [footstep00.ogg](https://opengameart.org/content/50-rpg-sound-effects) — Kenney ; [Footsteps_Stone_4.wav](https://freesound.org/people/KieranKeegan/sounds/422762/) — KieranKeegan |
| `pas_pierre-2.mp3` | 0.22 s | -22.0 | -2.8 | 3 | [footstep01.ogg](https://opengameart.org/content/50-rpg-sound-effects) — Kenney ; [Foot_Stone1.wav](https://freesound.org/people/mitchanary/sounds/505135/) — mitchanary |
| `pas_pierre-3.mp3` | 0.23 s | -22.0 | -2.8 | 3 | [footstep03.ogg](https://opengameart.org/content/50-rpg-sound-effects) — Kenney ; [Footsteps_Stone_4.wav](https://freesound.org/people/KieranKeegan/sounds/422762/) — KieranKeegan |
| `pas_pierre-4.mp3` | 0.23 s | -22.0 | -1.8 | 4 | [footstep07.ogg](https://opengameart.org/content/50-rpg-sound-effects) — Kenney ; [Foot_Stone1.wav](https://freesound.org/people/mitchanary/sounds/505135/) — mitchanary |
| `porte-1.mp3` | 1.48 s | -16.0 | -1.5 | 16 | [lock_open_01.ogg](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) — rubberduck ; [doorOpen_2.ogg](https://opengameart.org/content/50-rpg-sound-effects) — Kenney ; [Door - Creak 02.wav](https://freesound.org/people/JarredGibb/sounds/219492/) — JarredGibb |
| `porte-2.mp3` | 1.12 s | -16.2 | -1.2 | 12 | [lock_open_01.ogg](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) — rubberduck ; [Wooden door open-close](https://freesound.org/people/Ryding/sounds/125958/) — Ryding ; [creak1.ogg](https://opengameart.org/content/50-rpg-sound-effects) — Kenney |
| `grille.mp3` | 2.69 s | -16.0 | -1.7 | 27 | [chain_03.ogg](https://opengameart.org/content/80-cc0-rpg-sfx) — rubberduck ; [R27-47-Drawbridge Opens.wav](https://freesound.org/people/craigsmith/sounds/483228/) — craigsmith ; [R27-41-Metal Gear Rattles on Army.wav](https://freesound.org/people/craigsmith/sounds/481931/) — craigsmith ; [metal_slam_01.ogg](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) — rubberduck ; [Concrete SMASH 2](https://freesound.org/people/magnuswaker/sounds/522099/) — magnuswaker |
| `coffre.mp3` | 1.79 s | -22.0 | -1.9 | 19 | [lock_01.ogg](https://opengameart.org/content/80-cc0-rpg-sfx) — rubberduck ; [Wooden Chest Open.wav](https://freesound.org/people/The_Frisbee_of_Peace/sounds/573654/) — The_Frisbee_of_Peace |
| `construction-1.mp3` | 1.19 s | -16.0 | -2.2 | 12 | [wood_hammer_01.ogg](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) — rubberduck ; [hammer_04.ogg](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) — rubberduck ; [wood_hammer_02.ogg](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) — rubberduck ; [hammer_01.ogg](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) — rubberduck ; [Stone crash](https://freesound.org/people/discofield/sounds/711657/) — discofield |
| `construction-2.mp3` | 1.21 s | -16.0 | -1.5 | 12 | [Hitting nails with Hammer.wav](https://freesound.org/people/aidansamuel/sounds/540139/) — aidansamuel ; [wood_hammer_02.ogg](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) — rubberduck ; [hammer_03.ogg](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) — rubberduck ; [wood_slam_04.ogg](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) — rubberduck ; [bfh1_rock_falling_01.ogg](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) — rubberduck |
| `piece-1.mp3` | 0.70 s | -20.2 | -1.2 | 10 | [handleCoins.ogg](https://opengameart.org/content/50-rpg-sound-effects) — Kenney |
| `piece-2.mp3` | 0.38 s | -20.1 | -2.3 | 6 | [handleCoins2.ogg](https://opengameart.org/content/50-rpg-sound-effects) — Kenney ; [item_coins_01.ogg](https://opengameart.org/content/80-cc0-rpg-sfx) — rubberduck |
| `piece-3.mp3` | 0.51 s | -20.0 | -1.3 | 7 | [item_coins_03.ogg](https://opengameart.org/content/80-cc0-rpg-sfx) — rubberduck ; [handleCoins.ogg](https://opengameart.org/content/50-rpg-sound-effects) — Kenney |
| `tocsin.mp3` | 4.98 s | -17.0 | -7.0 | 50 | [St Peters Church, Kinver - Distant Tolling Bell](https://freesound.org/people/TicAshfield/sounds/824588/) — TicAshfield |
| `cor.mp3` | 5.93 s | -16.0 | -5.0 | 48 | [War Horn Blast](https://freesound.org/people/jocmusic/sounds/482686/) — jocmusic ; [Distant War Horn.wav](https://freesound.org/people/DeVern/sounds/512490/) — DeVern |
| `treuil.mp3` | 3.37 s | -18.0 | -3.9 | 46 | [ratchet.wav](https://freesound.org/people/Nomadyag/sounds/193058/) — Nomadyag ; [creak1.ogg](https://opengameart.org/content/50-rpg-sound-effects) — Kenney ; [creak3.ogg](https://opengameart.org/content/50-rpg-sound-effects) — Kenney ; [Bed creak.wav](https://freesound.org/people/MootMcnoodles/sounds/444389/) — MootMcnoodles |
| `catapulte.mp3` | 1.67 s | -16.0 | -2.4 | 15 | [wood_slam_03.ogg](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) — rubberduck ; [R01-03-Catapult Launch and Hit Target.wav](https://freesound.org/people/craigsmith/sounds/479921/) — craigsmith ; [bfh1_wood_hit_01.ogg](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) — rubberduck ; [swish-9.wav](https://opengameart.org/content/swishes-sound-pack) — artisticdude |
| `impact_mur-1.mp3` | 1.56 s | -16.0 | -1.9 | 16 | [Rock Smash](https://freesound.org/people/NeoSpica/sounds/512243/) — NeoSpica ; [Concrete SMASH 2](https://freesound.org/people/magnuswaker/sounds/522099/) — magnuswaker ; [Fall debris (crash)](https://freesound.org/people/xkeril/sounds/703248/) — xkeril ; [bfh1_rock_falling_01.ogg](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) — rubberduck |
| `impact_mur-2.mp3` | 1.78 s | -16.0 | -2.2 | 21 | [Rock Smash](https://freesound.org/people/NeoSpica/sounds/512243/) — NeoSpica ; [Concrete SMASH 2](https://freesound.org/people/magnuswaker/sounds/522099/) — magnuswaker ; [Stone crash](https://freesound.org/people/discofield/sounds/711657/) — discofield ; [bfh1_rock_falling_03.ogg](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) — rubberduck |
| `breche.mp3` | 3.34 s | -16.0 | -3.1 | 40 | [Concrete SMASH 2](https://freesound.org/people/magnuswaker/sounds/522099/) — magnuswaker ; [Smashed/demolished brick wall crumbling/caving in](https://freesound.org/people/Squirrel_404/sounds/829103/) — Squirrel_404 ; [Big falling debris (crash)](https://freesound.org/people/xkeril/sounds/703247/) — xkeril ; [bfh1_rock_falling_03.ogg](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) — rubberduck |
| `belier-1.mp3` | 1.23 s | -16.0 | -2.6 | 10 | [S35-06 Battering ram bangs against heavy door.wav](https://freesound.org/people/craigsmith/sounds/675969/) — craigsmith ; [Concrete SMASH 2](https://freesound.org/people/magnuswaker/sounds/522099/) — magnuswaker |
| `belier-2.mp3` | 1.37 s | -16.0 | -2.7 | 11 | [S35-06 Battering ram bangs against heavy door.wav](https://freesound.org/people/craigsmith/sounds/675969/) — craigsmith ; [Concrete SMASH 2](https://freesound.org/people/magnuswaker/sounds/522099/) — magnuswaker |
| `porte_brisee.mp3` | 2.61 s | -16.0 | -4.8 | 32 | [S35-06 Battering ram bangs against heavy door.wav](https://freesound.org/people/craigsmith/sounds/675969/) — craigsmith ; [Wooden Door breaks](https://freesound.org/people/Saladsounds/sounds/723974/) — Saladsounds ; [Wooden Ship Break](https://freesound.org/people/Kodack/sounds/257752/) — Kodack ; [metal_slam_01.ogg](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) — rubberduck |
| `ville_prise.mp3` | 5.08 s | -18.0 | -7.5 | 50 | [R25-22-Large Excited Crowd.wav](https://freesound.org/people/craigsmith/sounds/486195/) — craigsmith ; [R08-07-Men Cheering at Event.wav](https://freesound.org/people/craigsmith/sounds/480793/) — craigsmith ; [Middle Ages War Cry 3.wav](https://freesound.org/people/joelcarrsound/sounds/521831/) — joelcarrsound ; [Rowdy Group Hype Yell 1 - WITHOUT reverb.wav](https://freesound.org/people/WelvynZPorterSamples/sounds/621373/) — WelvynZPorterSamples |
| `sacre.mp3` | 9.72 s | -17.0 | -6.2 | 85 | [Trumpet Fanfare](https://freesound.org/people/bevibeldesign/sounds/350428/) — bevibeldesign ; [R04-59-Short Bell Tolls.wav](https://freesound.org/people/craigsmith/sounds/479985/) — craigsmith ; [R25-22-Large Excited Crowd.wav](https://freesound.org/people/craigsmith/sounds/486195/) — craigsmith |
| `nature/chouette-1.mp3` | 2.49 s | -16.0 | -9.2 | 21 | [Tawny owl hooting](https://freesound.org/people/Patrick_Corra/sounds/745208/) — Patrick_Corra |
| `nature/chouette-2.mp3` | 2.67 s | -16.0 | -8.7 | 24 | [Tawny owl hooting](https://freesound.org/people/Patrick_Corra/sounds/745208/) — Patrick_Corra |
| `nature/hibou.mp3` | 4.15 s | -16.0 | -9.0 | 26 | [Owl Hoot](https://freesound.org/people/Breviceps/sounds/465697/) — Breviceps |
| `nature/loup.mp3` | 6.37 s | -16.0 | -11.0 | 44 | [Howling wolves](https://freesound.org/people/Kingcornz/sounds/378334/) — Kingcornz |
| `nature/alouette.mp3` | 7.79 s | -16.0 | -7.1 | 83 | [skylark.wav](https://freesound.org/people/Andy_Gardner/sounds/277149/) — Andy_Gardner |
| `nature/corbeau-1.mp3` | 1.54 s | -16.0 | -6.8 | 15 | [Raven 2.mp3](https://freesound.org/people/Bidone/sounds/67356/) — Bidone |
| `nature/corbeau-2.mp3` | 1.38 s | -16.0 | -4.1 | 14 | [Crow 01.wav](https://freesound.org/people/LiftPizzas/sounds/611151/) — LiftPizzas |
| `nature/coq.mp3` | 2.37 s | -16.0 | -7.0 | 21 | [Rooster_crowing.wav](https://freesound.org/people/Lydmakeren/sounds/510906/) — Lydmakeren |
| `nature/cloches-1.mp3` | 7.22 s | -16.0 | -6.2 | 51 | [R04-59-Short Bell Tolls.wav](https://freesound.org/people/craigsmith/sounds/479985/) — craigsmith |
| `nature/cloches-2.mp3` | 9.51 s | -16.0 | -6.0 | 66 | [enkhuizen catholic church.wav](https://freesound.org/people/odilonmarcenaro/sounds/120833/) — odilonmarcenaro |
| `nature/troupeau-1.mp3` | 7.04 s | -16.0 | -2.7 | 74 | [sheep bells.wav](https://freesound.org/people/runeble/sounds/402638/) — runeble |
| `nature/troupeau-2.mp3` | 7.02 s | -16.0 | -1.8 | 75 | [Sheep bells.wav](https://freesound.org/people/banasz/sounds/583809/) — banasz ; [Lambs bleating](https://freesound.org/people/satoristudios3/sounds/692899/) — satoristudios3 |
| `nature/estive.mp3` | 8.13 s | -16.0 | -3.9 | 84 | [Cows in the Alps 002](https://freesound.org/people/TheWoodlandNomad/sounds/363106/) — TheWoodlandNomad |
| `nature/forge-1.mp3` | 3.73 s | -16.1 | -1.4 | 22 | [Hammer hitting an anvil](https://freesound.org/people/draftcraft/sounds/434339/) — draftcraft |
| `nature/forge-2.mp3` | 6.42 s | -16.0 | -5.4 | 34 | [Hammer and anvil](https://freesound.org/people/Duasun/sounds/321889/) — Duasun |
| `nature/moulin.mp3` | 7.25 s | -16.0 | -2.3 | 67 | [Wooden Gear inside of old Watermill](https://freesound.org/people/tombinambur/sounds/347628/) — tombinambur |
| `nature/grincement.mp3` | 3.18 s | -16.0 | -1.3 | 40 | [Tree creaks](https://freesound.org/people/Sacha.Julien/sounds/726217/) — Sacha.Julien |
| `nature/tambours.mp3` | 7.60 s | -16.0 | -7.3 | 46 | [R29-58-Huge Drum or Fantasy Footsteps..wav](https://freesound.org/people/craigsmith/sounds/487076/) — craigsmith |
