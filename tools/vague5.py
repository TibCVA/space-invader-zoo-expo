#!/usr/bin/env python3
"""La vague 5 (V4) : les Fades, leur cité et les bêtes d'en bas. Pour l'instant, l'essai de neuf dessins.

    python3 tools/vague5.py consignes          écrit docs/reference/vague5/consignes.json
    python3 tools/vague5.py verifier [clef…]   contrôle les dessins livrés (tous, ou ceux nommés)
    python3 tools/vague5.py planche            docs/reference/vague5/planche.webp : chaque dessin près d'un modèle de style

Les contrôles sont ceux de la vague 4. Le folklore et ses sources : docs/27-PLAN-V4.md.
"""
import json
import os
import sys

import vague4 as v4

DOSSIER = v4.DOSSIER = 'docs/reference/vague5'
RENDUS, IMG = 'docs/reference/creatures/renders', 'apps/client/public/img'

FAMILLE = ('This creature belongs to a NEW people, the Fades: the fairies of the Forez and Livradois hills, driven underground centuries ago. Their mark: any dyed cloth is '
           'plain deep amethyst #5B3A8C, any metal is warm red copper, skin and fur are pale, wet or velvety, eyes hold a faint inner glow. '
           'Strange, proud and a little funny; never demonic, never cute.')
STYLE = v4.STYLE.replace('Exactly the same brush', 'New subject, but exactly the same brush')
POSE = ('Full figure in three-quarter view from a slightly raised camera, FACING RIGHT, standing guard, ready, with a silhouette recognisable at 90 px high. '
        'Feet or lowest contact point near 91% of the height; the figure fills 80 to 90% of the canvas in its longest direction.')

# clef : (modèles de style, sujet)
CREATURES = {
    'fades_t1': (['granit_t1', 'granit_t5'], 'a Darbon: a fairy who was turned into a mole long ago and never saw daylight again. The size of a sturdy child, stout, upright on short legs; '
                 'thick velvety charcoal fur, tiny closed eyes, a soft pink snout with long whiskers, and two surprisingly delicate, pale, human-like hands with strong digging nails. '
                 'It wears a patched hood of amethyst cloth and a leather apron, a little copper lantern with a lit candle hangs from the belt, and it grips a short miner’s pick with both hands'),
    'fades_t3': (['granit_t4', 'ermitage_t1'], 'a Night Washerwoman, a fairy who does her laundry under the moon: a tall ageless woman, moon-pale skin, calm severe face, fully clothed in a long heavy '
                 'homespun dress of grey-blue linen darkened with water, amethyst shawl knotted at the chest, sleeves rolled to the elbows, white coif, long wet dark hair. '
                 'With both hands she swings a tightly twisted soaked linen sheet over her shoulder like a sling, about to hurl it; a carved wooden washing paddle hangs at her belt'),
    'fades_t4': (['ermitage_t3', 'granit_t1'], 'a Galipote, the werewolf of the Livradois farms: half peasant, half wolf, standing hunched on two legs, lean and long-armed, rough russet fur, '
                 'wolf head with torn ear and clever yellow eyes, big clawed hands. Remains of its human clothes: ragged brown breeches held by a rope, a burst waistcoat of amethyst cloth, '
                 'and one single wooden clog still on the left foot'),
    'fades_t5': (['ermitage_t5', 'granit_t6'], 'the Drac, a trickster spirit who takes the shape of a far too beautiful white horse to tempt riders: powerful pearl-white stallion, coat wet and gleaming, '
                 'mane and tail plaited into dozens of tight, impossible little braids tied with amethyst ribbons, goat-like amber eyes with horizontal pupils, and the hint of a mocking smile. '
                 'No saddle, no rider, no horn, no wings. One foreleg raised, neck arched, looking back at the viewer from the corner of its eye'),
    'fades_t7': (['granit_t5_up', 'ermitage_t7'], 'the Lébraude, the most feared beast of the Puy-de-Dôme tales: a colossal lizard halfway to a salamander, low, massive and long as three oxen, '
                 'glossy jet-black skin with large blazing yellow blotches, broad flat head, small copper-gold eyes, wrinkled throat swollen like a bellows because it breathes only once a day, '
                 'thick tail curled around itself, stubby powerful legs with rounded toes. Mouth closed, holding its breath. No wings, no horns, no spikes, no fire'),
}
FACE = 'Head-and-shoulders portrait, 1024x1280, the face in the upper half, painted background. No text, no frame, no signature. Invented face, resembling no real person.'
CITE = ('The city of the Fades, seen from the same raised camera and at the same scale as Image 1: a huge underground cavern of dark granite behind a great waterfall. '
        'The waterfall enters through the open sky of a crack at the top left and lights the whole cave with cool blue daylight; the river crosses the city and leaves on the right. '
        'Terraces cut in the rock carry {n} EMPTY FLAT GROUNDS of beaten earth and pale gravel, well separated, bare, where the game will place its buildings; draw no large building on them. '
        'Around them only: small stairs, rope bridges, a few cave-dwelling doors with warm windows, copper lanterns, giant pale mushrooms with a violet glow, hanging roots, amethyst crystals in the walls, '
        'and one long stone washing-basin whose rim is lined with old gold. The upper edge shows the vault and its stalactites. Deep, inhabited, magical and welcoming, not frightening. '
        'Three planes of depth: dark rock edge in the foreground, terraces, misty far wall.')


def consignes():
    out = []
    for k, (modeles, sujet) in CREATURES.items():
        out.append(dict(clef=k, lot='essai', fichier=f'{DOSSIER}/{k}.webp', modeles=[f'{RENDUS}/{m}.webp' for m in modeles], largeur=1024, hauteur=1024, fond='magenta', invite='\n'.join([
            'Images 1 and 2 only give the painting style, the light and the scale: do not copy their characters.',
            f'Draw {sujet}.', FAMILLE, POSE, STYLE, v4.LUMIERE, v4.TOILE, v4.VIDE, v4.JAMAIS])))
    out.append(dict(clef='fades-lavoir', lot='essai', fichier=f'{DOSSIER}/fades-lavoir.webp', modeles=[f'{IMG}/batiments/ermitage-source.webp', f'{IMG}/batiments/granit-atelier-fildor.webp'],
                    largeur=1024, hauteur=1024, fond='magenta', invite='\n'.join([
        'Images 1 and 2 give the exact camera angle, the scale, the painting style and the light of a building of this game: match them.',
        'Draw one single building: the Golden Washhouse of the Fades. A long low stone basin of dark granite, its rim and washing-boards of old gold worn smooth, still dark water that glows faintly blue; '
        'a roof of slate and copper on carved posts, half grown out of the living rock and of a giant pale mushroom; white sheets and amethyst cloths drying on a line; two copper lanterns.',
        STYLE, v4.LUMIERE, v4.TOILE, v4.VIDE, 'No text, letter, number, logo, signature, watermark, frame. No character, no animal.'])))
    out.append(dict(clef='liancade', lot='essai', fichier=f'{DOSSIER}/liancade.webp', modeles=[f'{IMG}/portraits/anastasia.webp', f'{IMG}/portraits/josephine.webp'], largeur=1024, hauteur=1280, fond='plein',
                    invite='\n'.join([
        'Images 1 and 2 only give the painting style, the framing and the light of the hero portraits of this game: do not copy their faces.',
        'Portrait of Liancade, the old sorceress who leads the werewolves of the Livradois: a wiry countrywoman of seventy, sharp humorous eyes of two different colours, wind-tanned wrinkled skin, wild grey hair '
        'under a black felt hat, heavy amethyst wool cape closed by a copper wolf-tooth brooch, a small bone whistle on a cord, one eyebrow raised as if she already knew the end of the story. '
        'Behind her at night: beech forest, a clearing, two pairs of yellow eyes in the dark.', FACE, STYLE, 'Warm key light #FFE9C2 from the upper left, cool blue-violet shadows #3A4657.'])))
    for k, (l, h, n, m, coupe) in {'cite-fades': (1536, 1024, 'about sixteen', 'ermitage-midi', 'The top and bottom 8% may be cropped away: keep nothing important there.'),
                                   'cite-fades-portrait': (1024, 1536, 'about sixteen', 'ermitage-midi-portrait', 'The left and right 8% may be cropped away: keep nothing important there.')}.items():
        out.append(dict(clef=k, lot='essai', fichier=f'{DOSSIER}/{k}.webp', modeles=[f'{IMG}/cites/{m}.webp'] + ([f'{DOSSIER}/cite-fades.webp'] if h > l else []), largeur=l, hauteur=h, fond='plein', invite='\n'.join([
            'Image 1 gives the raised camera, the scale of the empty building grounds and the painting style; its forest is not to be copied.',
            *(['Image 2 is this very city, already painted in landscape format: paint the SAME place, same waterfall, same colours, recomposed for a tall canvas, the terraces rising one above the other.'] if h > l else []),
            CITE.format(n=n), f'Canvas {l}x{h}. {coupe}', STYLE, 'No text, letter, number, logo, signature, watermark, frame. No character, no animal, no creature.'])))
    return out


v4.consignes = consignes

if __name__ == '__main__':
    quoi = sys.argv[1] if len(sys.argv) > 1 else 'verifier'
    if quoi == 'consignes':
        os.makedirs(f'{v4.RACINE}/{DOSSIER}', exist_ok=True)
        L = consignes()
        for e in L:
            for m in e['modeles']:
                assert os.path.exists(f'{v4.RACINE}/{m}') or m.startswith(DOSSIER), m
        with open(f'{v4.RACINE}/{DOSSIER}/consignes.json', 'w', encoding='utf8') as g:
            json.dump(L, g, ensure_ascii=False, indent=1)
        print(len(L), 'consignes')
    elif quoi == 'planche':
        v4.planche()
    else:
        sys.exit(v4.verifier(sys.argv[2:]))
