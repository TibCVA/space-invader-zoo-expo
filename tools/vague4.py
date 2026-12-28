#!/usr/bin/env python3
"""La vague 4 : les attitudes des troupes, un cavalier par héros, quatre grands tableaux.

    python3 tools/vague4.py consignes          écrit docs/reference/vague4/consignes.json
    python3 tools/vague4.py verifier [clef…]   contrôle les dessins livrés (tous, ou ceux nommés)
    python3 tools/vague4.py planche            docs/reference/vague4/planche.webp : chaque dessin près de son modèle

Un dessin de référence sert déjà de « garde » ou de « frappe » : on ne commande que l'attitude qui manque, et la chute.
Les figures se posent sur un fond magenta uni que le jeu enlève lui-même : pas de transparence à extraire.
"""
import json
import os
import sys

RACINE = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
DOSSIER = 'docs/reference/vague4'
FOND = (255, 0, 255)

STYLE = ('Original medieval heroic-fantasy illustration of the Forez hills: hand-painted, deep pigments, rich painted matter, credible anatomy, '
         'tactile textures, crisp modern silhouette. Exactly the same brush, contrast, level of detail and light as the reference images. '
         'Not photorealistic, not cartoon, not anime, not smooth 3D. No reference to any franchise, studio, artist or real person.')
LUMIERE = 'Warm key light #FFE9C2 from the upper left, cool blue-violet shadows #3A4657 on the subject itself, very thin old-gold rim on the opposite edge.'
VIDE = ('Background: one single flat uniform magenta #FF00FF filling the whole canvas edge to edge, nothing else. No cast shadow, no ground, no dust, no splashes, '
        'no smoke, no sparks, no flying debris, no leaves in the air. No magenta light or reflection on the subject. Never a checkerboard, never a gradient.')
JAMAIS = 'No text, letter, number, logo, signature, watermark, frame. No blood, no wound, no gore. No extra limb, no duplicate weapon, no second character.'
TOILE = 'Square canvas 1024x1024. The whole subject, weapon, wings, tail and cloth included, stays inside with at least 45 px of empty margin on every side.'

# clef : (sujet, rôle du dessin existant, attitude qui manque, chute)
TROUPES = {
    'granit_t1': ('the peasant with his pitchfork', 'garde',
                  'lunging hard, front knee deeply bent, both arms fully extended, the pitchfork thrust straight forward at chest height, back leg stretched, mouth open in a shout',
                  'lying on his side, one arm folded under his head, the pitchfork dropped in front of him, eyes closed'),
    'granit_t1_up': ('the free serf in kettle hat with his spear', 'garde',
                     'lunging hard, front knee deeply bent, the spear thrust straight forward at full reach, shoulders turned into the blow',
                     'lying on his back, knees slightly bent, the kettle hat tipped over his eyes, the spear flat beside him'),
    'granit_t2': ('the salt guard with his polearm', 'garde',
                  'bringing the polearm down in a great overhead chop, both hands high on the shaft, blade far forward and low, whole body folding over the front leg',
                  'lying face down, one arm stretched forward, the polearm under his hand, his salt pouch spilled open'),
    'granit_t2_up': ('the robed salt provost with his wheel-headed staff', 'frappe',
                     'standing upright and stern, the staff planted vertically beside him, the other hand resting on his ring of keys, the long cloak hanging still',
                     'sitting collapsed on the ground, back rounded, chin on his chest, the staff lying across his legs, the cloak spread around him'),
    'granit_t3': ('the hooded crossbowman with his round shield on the back', 'frappe',
                  'standing guard, crossbow held low across the belly with both hands, weight on the back leg, eyes looking ahead',
                  'lying on his side, hood fallen forward, the crossbow lying flat in front of him'),
    'granit_t3_up': ('the master crossbowman in helmet and green cloak', 'frappe',
                     'standing guard, crossbow resting on the shoulder in one hand, the other hand on the quiver, cloak hanging, eyes looking ahead',
                     'lying on his back on the spread green cloak, helmet still on, the crossbow lying on his chest'),
    'granit_t4': ('the embroideress-fighter in crimson and black with her golden needle and thread', 'frappe',
                  'standing upright and proud, the golden thread wound between both hands at waist height, the needle ready, the skirts falling still',
                  'lying gracefully on her side, the skirts spread like a fan, one hand still holding the golden thread, eyes closed'),
    'granit_t4_up': ('the great embroideress with her embroidered crimson banner on the back', 'frappe',
                     'standing upright and proud, both hands holding the golden thread taut at waist height, the crimson banner hanging still behind her',
                     'kneeling and fallen forward on one arm, head bowed, the crimson banner collapsed over her shoulders'),
    'granit_t5': ('the armoured boar', 'garde',
                  'mid-charge, both front hooves off the ground, head thrown up and forward in a violent upward tusk blow, back legs pushing',
                  'lying heavily on its flank, legs folded, plates slack, snout on the ground, eyes closed'),
    'granit_t5_up': ('the giant granite boar carrying a small fortress and fir trees on its back', 'garde',
                     'mid-charge, both front hooves off the ground, head thrown up and forward in a violent upward tusk blow, jaws open, the little fortress leaning with the movement',
                     'collapsed on its flank like a fallen hill, legs folded, the little fortress tilted, snout on the ground, eyes closed'),
    'granit_t6': ('the armoured knight on his warhorse', 'garde',
                  'full gallop charge, lance couched under the arm and perfectly horizontal pointing forward, horse stretched out, front legs reaching',
                  'the warhorse lying on its flank, the knight fallen beside it on one elbow, helmet down, the lance on the ground'),
    'granit_t6_up': ('the crimson banneret on his caparisoned horse', 'garde',
                     'full gallop charge, the banner pole lowered like a lance and pointing forward, the crimson banner streaming back, horse stretched out',
                     'the horse lying on its flank, the banneret fallen beside it on one elbow, the crimson banner spread on the ground over them'),
    'granit_t7': ('the dark griffin', 'garde',
                  'pouncing, both front talons stretched far forward and open, wings swept back and high, beak wide open, back legs pushing off',
                  'collapsed on its belly, one great wing spread flat on the ground, the other folded, head resting on the ground, eyes closed'),
    'granit_t7_up': ('the crowned griffin with golden talons', 'garde',
                     'pouncing, both golden front talons stretched far forward and open, wings swept back and high, beak wide open, back legs pushing off',
                     'collapsed on its flank, one great wing spread flat on the ground, golden talons slack, head resting on the ground, eyes closed'),
    'ermitage_t1': ('the pilgrim with his walking staff and shell', 'garde',
                    'striking with the staff swung horizontally with both hands, far forward at shoulder height, cloak whirling behind, front knee bent',
                    'lying on his side, the hat rolled off beside his head, the staff under his arm, the backpack behind him'),
    'ermitage_t1_up': ('the barefoot white penitent with his staff', 'garde',
                       'striking downwards with the staff held in both hands, far forward, the white robe whirling, front knee bent',
                       'lying on his back, hands joined on the staff laid along his body, peaceful, eyes closed'),
    'ermitage_t2': ('the great tawny owl', 'frappe',
                    'hovering upright, both wings half raised, talons tucked under the belly, head turned forward, calm and watchful',
                    'fallen on the ground on its side, both wings limp and half spread, talons curled, eyes closed'),
    'ermitage_t2_up': ('the blue and gold oracle owl with chains and pendants', 'frappe',
                       'hovering upright, both wings half raised, talons tucked under the belly, chains hanging straight, golden eyes calm and watchful',
                       'fallen on the ground on its side, both blue wings limp and half spread, chains slack, eyes closed'),
    'ermitage_t3': ('the black wolf', 'garde',
                    'leaping to bite, all four paws off the ground, body fully stretched, jaws wide open and far forward, tail straight behind',
                    'lying on its flank, legs stretched, head on the ground, tongue out a little, eyes closed'),
    'ermitage_t3_up': ('the grey wolf with blue flames along its mane and tail and a jewelled collar', 'garde',
                       'leaping to bite, all four paws off the ground, body fully stretched, jaws wide open and far forward, blue flames streaming back attached to the mane',
                       'lying on its flank, legs stretched, head on the ground, the blue flames nearly out, only small ones attached to the mane, eyes closed'),
    'ermitage_t4': ('the forest hunter in leaf cloak with his longbow', 'frappe',
                    'standing guard, the bow held low in one hand, an arrow nocked but not drawn, the leaf cloak hanging, eyes looking ahead',
                    'lying on his side on the leaf cloak, the bow flat in front of him, eyes closed'),
    'ermitage_t4_up': ('the forest warden in green cloak and leather armour with his longbow', 'frappe',
                       'standing guard, one foot slightly forward, the bow held low, an arrow nocked but not drawn, the green cloak hanging, eyes looking ahead',
                       'fallen on his back over the spread green cloak, one hand still on the bow, eyes closed'),
    'ermitage_t5': ('the moss-covered stag with dripping antlers', 'garde',
                    'charging, head lowered, antlers thrust far forward, hind legs pushing, one front leg lifted',
                    'lying on its flank, legs folded, neck stretched, antlers resting on the ground, eyes closed'),
    'ermitage_t5_up': ('the white miraculous stag with a pale blue flame between its antlers', 'garde',
                       'charging, head lowered, antlers thrust far forward, hind legs pushing, one front leg lifted, the pale blue flame flattened back between the antlers',
                       'lying on its flank, legs folded, neck stretched, antlers resting on the ground, the flame between them nearly out, eyes closed'),
    'ermitage_t6': ('the mossy granite colossus', 'frappe',
                    'standing upright, huge and still, both arms hanging with the fists near the knees, shoulders square, head turned forward',
                    'collapsed on its back into a low heap of mossy boulders, still readable as a body: head, shoulders, one open hand'),
    'ermitage_t6_up': ('the colossus with fir trees on its shoulders and glowing amber cracks', 'garde',
                       'just after the throw: the right arm stretched far forward, hand open and empty, torso twisted into the movement, front leg planted. Do not draw the boulder',
                       'collapsed on its flank into a low heap of mossy boulders with its little fir trees, still readable as a body: head, shoulders, one open hand, the amber cracks almost dark'),
    'ermitage_t7': ('the green serpent wyvern without front legs', 'garde',
                    'striking like a snake, the neck stretched out long and low far forward, jaws wide open, wings thrown back, coils uncoiling behind',
                    'coils slack and flat on the ground, neck laid down, head flat, one wing draped over the body, eyes closed'),
    'ermitage_t7_up': ('the black and gold crowned wyvern', 'frappe',
                       'sitting tall on its coils, mouth closed, no breath, wings half folded, looking ahead with majesty',
                       'collapsed on its flank, neck laid down, one great wing spread flat on the ground, the other folded, eyes closed'),
}

# clef : (clan, qui, monture, geste et objets)
CAVALIERS = {
    'paul': ('granit', 'a man in his thirties, short brown hair and short beard, chain mail, gold horse-head clasp', 'a heavy black warhorse, one front leg raised',
             'he raises a plain sword straight ahead as if everyone were already following him'),
    'thibaut': ('granit', 'a man with a big moustache and a brown leather cap with ear flaps', 'a stocky chestnut draught horse at a walk',
                'he holds an open leather notebook in one hand and a long wooden measuring staff in the other, frowning at the road'),
    'loic': ('granit', 'a round-faced cheerful man, dark curls under a cream and grey hood, gold scales clasp', 'a sturdy dapple-grey mule loaded with two big salt sacks',
             'he lifts a small pair of brass scales and looks at them with love'),
    'matthieu': ('granit', 'a lean man with shaved temples, a top knot and a short beard, grey quilted jacket', 'a nervous bay horse at a trot, a coil of rope and a short siege ladder strapped to the saddle',
                 'a broad leather belt of many knives across his chest, he swings a grappling hook'),
    'clotilde': ('granit', 'a woman with red hair in two braided buns and a cream headband, grey dress with red sleeves', 'a light chestnut mare at full gallop',
                 'she leans forward like a runner, a healer satchel flying behind her, a golden thread streaming from her hand'),
    'caroline': ('granit', 'a thin calm woman with a pointed gable hood', 'a white palfrey at a quiet amble, ridden side-saddle',
                 'she holds a builder square and a rolled plan; one brown hen sits perfectly at ease on the horse croup behind her'),
    'thomas': ('granit', 'a man with very short dark hair and a grey hood on the shoulders', 'a huge mountain ibex with great ridged horns, front hooves on the move as if climbing',
               'a crossbow in one hand, perfectly relaxed'),
    'georges': ('granit', 'an old broad man with a full white beard, dark coif, chain mail and fur-lined coat', 'a massive grey draught horse with riveted iron barding',
                'he carries a tall plain tower shield and a short mace, solid as a wall'),
    'auguste': ('granit', 'a dignified man with a long grey goatee and a tall dark blue hat', 'a tall black horse stepping ceremonially, neck arched',
                'he holds up an unrolled blank parchment with hanging wax seals, mouth open as if proclaiming'),
    'josephine': ('granit', 'a warm smiling woman with a cream headscarf, gold clasp of two joined hands', 'a big mahogany-red Salers ox with long lyre-shaped horns and a bell',
                  'she sits comfortably, one hand open in greeting, a round loaf under the other arm'),
    'anastasia': ('ermitage', 'an elegant severe woman with silver-streaked hair under a tall pointed hood', 'a pale silver-grey horse with a very long mane like combed mist',
                  'she holds a closed ledger against her and a lit lantern on a short pole'),
    'mathilde': ('ermitage', 'a sturdy kind woman in a white wimple', 'a big shaggy brown donkey carrying two wicker baskets full of mushrooms and three trout',
                 'a small cauldron hangs from the saddle, she holds a wooden ladle like a sceptre'),
    'agathe': ('ermitage', 'a young woman with a long auburn braid and a pointed green felt hat', 'a slender red deer stag at full run',
               'a tawny owl with open wings stands on her leather glove, she looks far ahead'),
    'roxane': ('ermitage', 'a dark-haired woman half hidden in a deep hood, cloak sewn with leaves', 'a slender dark brown horse with a bridle of woven ivy, moving silently, head low',
               'a short bow across her lap, one hand on an arrow'),
    'jean': ('ermitage', 'a man with short curly hair, a trimmed beard and a thick fur collar', 'a gigantic black wolf walking, head low',
             'no reins, one hand resting on the wolf neck, a coiled leash and a horn at his belt'),
    'alice': ('ermitage', 'a young woman with wild brown hair and a crown of brambles', 'a large wild boar with ivy and brambles growing on its back',
              'she waves with an open smile, living brambles curling around her arm'),
    'ines': ('ermitage', 'a woman with two long braids under a light green hood, a leather map tube', 'a small sturdy cream mountain pony with a thick mane',
             'she holds a tall pilgrim staff topped with a small wayside cross and two bells'),
    'gustave': ('ermitage', 'a huge bald man with a short grizzled beard, sleeveless leather jerkin, one hand white with stone dust', 'a massive bull made of mossy granite boulders',
                'he rests a long quarry hammer on his shoulder'),
    'come': ('ermitage', 'a very thin old man with wild white hair and a long dark blue pointed cap', 'a tall bony old white horse, one ear forward',
             'he holds up a pole with an iron weathercock and looks at the sky, a thick book tied to the saddle'),
    'lise': ('ermitage', 'a pale young woman with a very long black braid and a moonstone pendant', 'a dark teal water-horse, its mane and tail made of flowing river water attached to the body',
             'she sits very straight, one hand trailing in the mane, a slender fishing spear in the other'),
    'jules': ('neutre', 'a man with shoulder-length brown hair and a short beard, one bronze clasp and one verdigris clasp', 'a solid dun horse with a carved granite boundary stone roped behind the saddle',
              'he holds a stonemason mallet and looks from one side to the other'),
}
ETOFFE = {'granit': 'deep crimson #8E1B2A', 'ermitage': 'emerald green #1F7A4A', 'neutre': 'deep violet #5A2F7A'}

TABLEAUX = {
    'attaque': 'Night alarm: a small walled hill town of grey granite seen from its rampart, a bell being rung in the foreground by a sentry, dozens of torches of an army climbing the road below, fir forest, dramatic but not horrific.',
    'cite_prise': 'Dawn after a siege: the broken wooden gate of a granite hill town, a large plain banner without any emblem being raised on the keep, villagers watching from doorways, half worried, half curious, warm light through smoke.',
    'victoire': 'Coronation feast in a great granite hall: an empty carved seat of the count in the centre lit by a ray of sun, a plain gold crown resting on it, long tables of joyful relatives raising cups on both sides, hanging plain cloths, a brown hen on a table.',
    'defaite': 'A dignified and funny departure: seen from behind, a defeated lord walks away on a hill road at sunset with one suitcase-like wooden chest on the shoulder and a goose following, the lost castle small in the distance, tender mood.',
}
ESSAI = ['granit_t2-frappe', 'granit_t2-chute', 'ermitage_t3-frappe', 'ermitage_t3-chute', 'granit_t7-frappe', 'granit_t7-chute', 'cavalier-agathe', 'cavalier-josephine', 'cavalier-paul']


def consignes():
    out = []
    for k, (sujet, existe, geste, chute) in TROUPES.items():
        modele = f'docs/reference/creatures/renders/{k}.webp'
        manque = 'garde' if existe == 'frappe' else 'frappe'
        for pose, texte in ((manque, geste), ('chute', chute)):
            echelle = ('Same body scale as Image 1: the head must have the same size on the canvas; if the pose is too wide, reduce the whole figure, never crop it.'
                       + ('' if pose == 'chute' else ' Feet or lowest contact point on the same horizontal line as in Image 1.'))
            sol = ' The body rests on an invisible flat ground, lowest point near 91% of the height, seen from the same slightly raised three-quarter camera.' if pose == 'chute' else ''
            out.append(dict(clef=f'{k}-{pose}', lot='troupes', fichier=f'{DOSSIER}/{k}-{pose}.webp', modeles=[modele], largeur=1024, hauteur=1024, fond='magenta', invite='\n'.join([
                f'Image 1 is the authoritative character: {sujet}. Draw the very same individual again: same face, same species, same proportions, same clothes, same weapon, same colours, facing the same side as in Image 1.',
                f'New attitude, the only thing that changes: {texte}.{sol}', echelle, STYLE, LUMIERE, TOILE, VIDE, JAMAIS])))
    for k, (clan, qui, monture, geste) in CAVALIERS.items():
        cav = 'docs/reference/creatures/renders/granit_t6_up.webp'
        out.append(dict(clef=f'cavalier-{k}', lot='cavaliers', fichier=f'{DOSSIER}/cavalier-{k}.webp', modeles=[f'apps/client/public/img/portraits/{k}.webp', cav], largeur=1024, hauteur=1024, fond='magenta', invite='\n'.join([
            f'Image 1 is the face and clothing of the hero: {qui}. Keep this invented face recognisable. Image 2 only gives the painting style, the light and the scale of a mounted figure: do not copy its rider or its horse.',
            f'Draw this hero riding {monture}; {geste}. Full mounted figure in three-quarter view, FACING RIGHT, moving, with a silhouette recognisable at 90 px high.',
            f'The cloak and the saddle cloth are plain {ETOFFE[clan]}, without pattern, and nothing else in the image has that colour. All other metals, leathers and coats keep natural muted colours.',
            'The lowest hoof or paw touches near 91% of the height; the figure fills 84 to 90% of the height.', STYLE, LUMIERE, TOILE, VIDE, JAMAIS.replace(', no second character', '')])))
    for k, t in TABLEAUX.items():
        out.append(dict(clef=f'tableau-{k}', lot='tableaux', fichier=f'{DOSSIER}/tableau-{k}.webp', modeles=['docs/reference/creatures/renders/granit_t2.webp'], largeur=1536, hauteur=1024, fond='plein', invite='\n'.join([
            'Image 1 only gives the painting style.', t, 'Wide painted scene 1536x1024. The meaning must stay readable when only the central square is visible: main subject in the centre, quiet edges. Real depth in three planes: foreground, subject, far hills of the Forez.',
            STYLE, 'No text, letter, number, logo, signature, watermark, frame. No blood. No recognisable real person.'])))
    out.sort(key=lambda e: (ESSAI.index(e['clef']) if e['clef'] in ESSAI else 99))
    return out


def silhouette(im):
    """Ce qui n'est pas le fond : transparence vraie, sinon écart au magenta."""
    import numpy as np
    a = np.asarray(im.convert('RGBA')).astype(int)
    if (a[..., 3] < 8).mean() > 0.05:
        return a[..., 3] > 40, True
    r, v, b = a[..., 0], a[..., 1], a[..., 2]
    return ~((r > 190) & (b > 190) & (v < 90)), False


def verifier(clefs):
    import numpy as np
    from PIL import Image
    try:
        from scipy import ndimage as nd
    except ImportError:
        nd = None
        print('scipy absent : les petits morceaux détachés ne sont pas comptés (pip install scipy)')
    fautes = manquants = bons = 0
    for e in consignes():
        if clefs and e['clef'] not in clefs:
            continue
        p = f"{RACINE}/{e['fichier']}"
        if not os.path.exists(p):
            manquants += 1
            continue
        im, dire = Image.open(p), []
        if im.size != (e['largeur'], e['hauteur']):
            dire.append(f"taille {im.size}, attendu {(e['largeur'], e['hauteur'])}")
        elif e['fond'] == 'magenta':
            s, alpha = silhouette(im)
            cadre = np.concatenate([s[:12].ravel(), s[-12:].ravel(), s[:, :12].ravel(), s[:, -12:].ravel()])
            if cadre.mean() > 0.4:
                dire.append('le fond n’est pas un magenta uni #FF00FF (damier, dégradé ou décor ?)')
            elif cadre.any():
                dire.append('le sujet touche le bord de l’image')
            if not alpha:
                rgb = np.asarray(im.convert('RGB')).astype(int)
                coin = rgb[:24, :24].reshape(-1, 3)
                if np.abs(coin - np.array(FOND)).max(1).mean() > 30:
                    dire.append('le magenta du fond est trop loin de #FF00FF')
            part = s.mean()
            if not 0.08 < part < 0.75:
                dire.append(f'le sujet couvre {part:.0%} de l’image')
            l, n = nd.label(nd.binary_opening(s, iterations=2)) if nd else (None, 0)
            if n:
                t = nd.sum_labels(np.ones_like(l), l, range(1, n + 1))
                # collé au personnage, un grain part tout seul au détourage ; c'est le nuage alentour qui gêne
                loin = nd.minimum(nd.distance_transform_edt(l != 1 + int(np.argmax(t))), l, range(1, n + 1))
                petits = int(((t < 0.004 * t.max()) & (np.asarray(loin) > 45)).sum())
                if petits > 6:
                    dire.append(f'{petits} petits morceaux détachés (poussière, éclats ?)')
            if e['lot'] == 'troupes':
                m, _ = silhouette(Image.open(f"{RACINE}/{e['modeles'][0]}"))
                if (s & m).sum() / max(1, (s | m).sum()) > 0.82:
                    dire.append('même silhouette que le modèle : l’attitude n’a pas changé')
                if e['clef'].endswith('chute'):
                    y, x = np.nonzero(s)
                    if np.ptp(y) > 1.15 * np.ptp(x):
                        dire.append('la figure est debout : elle doit être à terre, plus large que haute')
        if dire:
            fautes += 1
            print(f"✗ {e['clef']} : " + ' ; '.join(dire))
        else:
            bons += 1
            print(f"✓ {e['clef']}")
    print(f'\n{bons} bons, {fautes} à refaire, {manquants} pas encore dessinés')
    return 1 if fautes else 0


def planche():
    from PIL import Image
    L = [e for e in consignes() if os.path.exists(f"{RACINE}/{e['fichier']}") and e['fond'] == 'magenta']
    if not L:
        return print('rien à montrer')
    C, n = 256, 6
    W = Image.new('RGB', (n * C, -(-len(L) // (n // 2)) * C), (84, 104, 70))
    for i, e in enumerate(L):
        for j, p in enumerate((e['modeles'][0], e['fichier'])):
            im = Image.open(f'{RACINE}/{p}').convert('RGBA')
            s, _ = silhouette(im)
            im.putalpha(Image.fromarray((s * 255).astype('uint8')))
            im.thumbnail((C, C))
            W.paste(im, ((i % (n // 2) * 2 + j) * C, i // (n // 2) * C), im)
    W.save(f'{RACINE}/{DOSSIER}/planche.webp', quality=85)
    print(f'{DOSSIER}/planche.webp', W.size)


if __name__ == '__main__':
    quoi = sys.argv[1] if len(sys.argv) > 1 else 'verifier'
    if quoi == 'consignes':
        os.makedirs(f'{RACINE}/{DOSSIER}', exist_ok=True)
        L = consignes()
        with open(f'{RACINE}/{DOSSIER}/consignes.json', 'w', encoding='utf8') as g:
            json.dump(L, g, ensure_ascii=False, indent=1)
        print(len(L), 'consignes')
    elif quoi == 'planche':
        planche()
    else:
        sys.exit(verifier(sys.argv[2:]))
