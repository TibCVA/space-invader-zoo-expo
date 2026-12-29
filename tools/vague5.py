#!/usr/bin/env python3
"""La vague 5 (V4) : les Fades, leur cité et les bêtes d'en bas. L'essai de neuf dessins, puis deux livraisons.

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
                 'No saddle, no rider, no horn, no wings. One foreleg raised, neck proudly arched, HEAD TURNED TO THE RIGHT, muzzle pointing right towards the enemy, seen almost in profile'),
    'fades_t7': (['granit_t5_up', 'ermitage_t7'], 'the Lébraude, the most feared beast of the Puy-de-Dôme tales: a colossal lizard halfway to a salamander, low, massive and long as three oxen, '
                 'glossy jet-black skin with large blazing yellow blotches, broad flat head, small copper-gold eyes, wrinkled throat swollen like a bellows because it breathes only once a day, '
                 'thick tail curled around itself, stubby powerful legs with rounded toes. Mouth closed, holding its breath. No wings, no horns, no spikes, no fire'),
}
# les rangs qui manquaient, puis les formes supérieures : le même individu, monté en grade
CREATURES_2 = {
    'fades_t2': (['granit_t1', 'granit_t5'], 'a Tsoutsu, the goblin of the Puy-de-Dôme who sits on the chest of sleepers until they cannot breathe: knee-high to a man but as heavy as an anvil, squat, very broad, '
                 'big round belly, short bowed legs, enormous flat palms and feet, grey-pink wrinkled skin, puffed cheeks, wide smug mouth, half-closed eyes. It wears only an amethyst nightcap '
                 'far too long for it, a coarse linen nightshirt, and a string of stolen bed-knobs of red copper. Crouched low on bent knees, arms open, about to jump on somebody'),
    'fades_t6': (['granit_t6', 'granit_t6_up'], 'a Scarlet Whipper-in of the Cursed Hunt of the Cantal, condemned to hunt for ever without a sound: a gaunt rider with moon-pale face and hollow proud eyes, '
                 'long old-fashioned hunting coat of FADED BRICK SCARLET, amethyst sash and saddle cloth, black tricorn-like felt hat, a red-copper hunting horn on the back whose mouth is stopped with wax. '
                 'He rides a very lean ash-grey hunting horse and holds a very long coiled hunting whip in the raised right hand. Horse and rider together, one single mounted figure, no dog'),
}
SUPERIEURES = {
    'fades_t1': 'the Great Darbon: half as tall again, much broader, streaks of silver in the velvet fur; the hood is now a full amethyst cloak, both hands wear massive digging gauntlets of red copper with long blunt claws instead of holding a pick, '
                'and a small copper miner’s helmet with a lit candle sits on the head',
    'fades_t2': 'the Retsousu: twice as heavy, belly like a boulder, a wide red-copper anvil strapped on its back with leather belts, three stolen nightcaps of dull colours stacked on its head over the amethyst one, eyes now wide awake and gleaming',
    'fades_t3': 'the Washerwoman of the Golden Paddle: same severe face, now with a thin copper circlet over the white coif, the dress hemmed with a broad amethyst band; the twisted soaked sheet is wound round her left forearm, '
                'and her right hand raises a big washing paddle of worn old gold, faintly luminous',
    'fades_t4': 'the Great Galipote: a head taller and far more muscular, fur turned dark grey with silver tips, the waistcoat replaced by the remains of a long amethyst tailcoat, a broken red-copper collar with three chain links round the neck, '
                'both wooden clogs now hanging from the rope belt, bare clawed feet',
    'fades_t5': 'the White Drac, whose disguise is slipping: the same white stallion, bigger, with two small curled goat horns showing through the plaits, pale pearly fish scales covering the four legs up to the shoulder, '
                'hooves of polished red copper and little copper bells hanging in the braids; muzzle pointing right',
    'fades_t6': 'the Great Huntsman himself: taller, on a huge ash-grey horse with a bridle ornamented by two stag antlers of copper; coat of deeper scarlet with a high collar, long amethyst mantle, white hair, '
                'the wax-stopped horn now as large as a cartwheel worn round the body, and a very long straight boar-sword in the raised right hand instead of the whip',
    'fades_t7': 'the Great Lébraude, older than the hills: half as big again, a crest of raw amethyst crystals grown all along the spine, the yellow blotches brighter, moss and small ferns on the shoulders, '
                'the swollen throat translucent with a dull amber glow inside, eyes wide open, mouth just beginning to open',
}

# les bêtes d'en bas, sans maître : (modèles de style, sujet)
BETES = {
    'souffle': (['ermitage_t3', 'ermitage_t2'], 'the Souffle, the little beast of the wells of Châteaugay whose look kills whoever it sees first: no bigger than a cat, long low body between weasel and newt, '
                'wet cream-white fur plastered flat, a ruff of drooping gills, cheeks swollen with held breath, two enormous round pale eyes like moons. Low on its four paws, neck stretched, staring'),
    'chien': (['ermitage_t3', 'ermitage_t3_up'], 'a Mute Hound of the Cursed Hunt: a very tall gaunt pack hound, ash-white short coat, ribs showing, long ears, torn collar of dark leather with a red-copper bell without clapper, '
              'jaws shut tight with a dim ember glow leaking between the teeth, no flame, no smoke. Tense, one front paw lifted, scenting'),
    'serpent': (['ermitage_t7', 'granit_t5'], 'a Stone-keeping Serpent: as thick as a barrel, slate-grey and rust scales worn smooth, raised on three heavy coils, blunt noble head, a single big rough-cut ruby set in the forehead, '
                'small raw gems grown between the scales of the neck. No wings, no crown, no legs'),
    'mouton': (['ermitage_t5', 'granit_t5'], 'the Talking Sheep, a favourite disguise of evil spirits on the night roads of Auvergne: a very large, far too clean sheep standing square, thick cream fleece perfectly combed, black face, '
               'horizontal pupils, one eyebrow raised and the mouth open as if finishing a sentence, a small copper bell on a rope collar. Funny at first look, disquieting at the second'),
    'ecrevisse': (['granit_t5_up', 'ermitage_t7'], 'the Great Crayfish of the Gour, the unique monster of the washhouse caverns: a colossal old river crayfish, dark olive-brown and blue-black shell, one claw much larger than the other, '
                  'thin flakes of old gold encrusted on the claws and the back, long whip antennae, river weed and small freshwater mussels on the shell, tail tucked under'),
    'cepe': (['ermitage_t6', 'ermitage_t1'], 'the Old Cep, the unique monster of the mushroom caverns: a giant walking mushroom as tall as a house, thick pale stem forming a heavy bearded body with two root-like legs and two long root arms, '
             'huge brown velvety cap pulled down like a hat over two small patient eyes, smaller ceps growing on the shoulders, a gnarled log carried like a club. Grumpy patriarch, not a cute toy'),
    'contremaitre': (['ermitage_t6', 'ermitage_t6_up'], 'the Foreman, the unique monster of the glowing seam: a colossal miner-shaped golem of black uranium ore, broad and stooping, veins and eyes of pale yellow-green light, '
                     'broken pit-props and rails sunk in its shoulders, half a mine cart as its left forearm, a pickaxe the size of a tree in its right hand'),
    'silure': (['granit_t5_up', 'ermitage_t7'], 'the Great Catfish of the sunless sea, the unique monster of the hot lake under Montrond: an immense river catfish hauling itself on two powerful muscular fins, slate and olive slimy skin, '
               'very wide flat mouth, six long whiskers, small pale eyes, an old fishing net and two broken oars caught across its back, a rusted anchor hanging from its lip like a ring'),
    'belier': (['granit_t5', 'ermitage_t6_up'], 'the Ram of the Chimneys, the unique monster of the volcanic caverns: a gigantic ram whose fleece is made of tight hexagonal columns of black basalt, two enormous spiral horns of dark lava stone '
               'with thin glowing orange cracks, iron-grey face, amber eyes, heavy cloven hooves. Head low, ready to charge'),
}
BETE = ('This is a wild creature of the underground world, it belongs to no clan: natural mineral and animal colours only, no crimson, no emerald, no amethyst cloth. '
        'Dangerous, strange, rooted in old country tales; never a demon, never a toy.')

# clef : (attitude « en frappe », à terre)
GESTES = {
    'fades_t1': ('lunging, the short pick swung down hard far in front of it with both hands, front knee bent, hood thrown back by the movement, mouth open', 'lying on its side curled up like a sleeping mole, the pick dropped in front, the little lantern tipped over and dark'),
    'fades_t1_up': ('lunging, both copper gauntlets thrust far forward one above the other, claws open, cloak flying behind', 'lying on its belly, arms stretched out in front, copper gauntlets open and slack, helmet rolled beside the head, candle out'),
    'fades_t2': ('in mid-jump, whole body thrown forward and upwards, both huge palms and both flat feet stretched in front to land on somebody, nightcap streaming behind, delighted grimace', 'flat on its back like an overturned beetle, belly up, arms and legs spread, nightcap over the eyes'),
    'fades_t2_up': ('in mid-jump, body turned to crush with its back and the anvil, fists clenched, the stacked nightcaps streaming behind', 'face down under the weight of its own anvil, arms spread, nightcaps scattered beside it'),
    'fades_t3': ('at the very end of the throw: both arms stretched far forward, the twisted wet sheet lashing out at full length in front of her, wet hair and dress whirling, front knee bent', 'lying on her side, dress spread like a fan, the wet sheet half covering her, eyes closed, peaceful'),
    'fades_t3_up': ('striking with the golden paddle at full stretch far in front of her, the wet sheet whirling behind her like a wing', 'lying on her side, one arm stretched forward, the dress spread around her, the golden paddle flat on the ground in front of her, eyes closed'),
    'fades_t4': ('leaping forward, both clawed hands stretched out wide open, jaws open, rags streaming behind, the clog about to fly off', 'lying on its flank, legs folded, one arm under the head, the wooden clog lying beside its bare foot'),
    'fades_t4_up': ('leaping forward, both clawed hands stretched out wide open, jaws open, the torn tailcoat streaming behind', 'lying on its back, one knee bent, arms spread, the tailcoat spread under it'),
    'fades_t5': ('at full gallop, all four legs stretched, head low and forward to the right, braids and ribbons streaming straight back, ears flat', 'lying on its flank, legs folded, neck stretched on the ground, plaits spread around the head, eyes closed'),
    'fades_t5_up': ('charging, head lowered to strike with its small curled horns, both front legs folded in the leap, braids and little bells streaming back', 'lying on its flank, legs folded, neck stretched on the ground, plaits spread around the head, eyes closed'),
    'fades_t6': ('full gallop, the rider leaning far over the neck of the horse, the long whip lashing out forward at full length, coat streaming behind', 'the horse lying on its flank, the rider fallen beside it on one elbow, hat rolled away, the whip slack on the ground'),
    'fades_t6_up': ('full gallop, the long boar-sword swung in a wide horizontal cut far in front of the horse, mantle streaming behind', 'the horse lying on its flank, the rider fallen beside it on one elbow, the great copper horn on the ground, the mantle spread over them'),
    'fades_t7': ('exhaling at last: neck stretched far forward and low, mouth wide open, throat emptied and flat, front legs braced, tail uncurled behind. Do not draw the breath itself', 'flattened on its belly like an empty skin, legs spread, throat slack, chin on the ground, eyes closed'),
    'fades_t7_up': ('exhaling at last: neck stretched far forward and low, mouth wide open, throat blazing amber inside, crystals raised along the spine, front legs braced. Do not draw the breath itself', 'fallen on its flank, legs folded, crystals dull, throat dark, chin on the ground, eyes closed'),
    'souffle': ('reared on its hind legs, neck stretched forward, cheeks collapsing, small round mouth wide open, gills spread. Do not draw the breath itself', 'curled on its side, eyes closed, gills limp'),
    'chien': ('leaping to bite, all four paws off the ground, body fully stretched, jaws wide open with an ember glow inside, no flame, no smoke', 'lying on its flank, legs stretched, head on the ground, eyes closed, the ember gone out'),
    'serpent': ('striking, neck stretched out long and low far forward, jaws wide open, coils uncoiling behind', 'coils slack and flat on the ground, head laid down, eyes closed, the ruby dull'),
    'mouton': ('charging like a battering ram, head lowered, all its weight thrown forward, front hooves off the ground, a very pleased smile', 'lying on its side, four legs straight out, tongue out, as if playing dead'),
    'ecrevisse': ('the larger claw thrown far forward and wide open, the smaller one raised behind, body tilted by the effort, antennae streaming back', 'overturned on its back, legs folded, claws open and slack'),
    'cepe': ('swinging the gnarled log down far in front of it with both root arms, cap thrown back by the movement, small mouth open in the beard', 'fallen flat on its face like a felled tree, cap crumpled on the ground, arms spread, the log beside it'),
    'contremaitre': ('bringing the enormous pickaxe down far in front of it, torso twisted, front leg planted, the glowing veins at their brightest', 'collapsed on its back into a low heap of black ore blocks, still readable as a body: head, shoulders, one open hand; the glowing veins almost out'),
    'silure': ('lunging, body thrown forward on its two fins, the immense flat mouth gaping, whiskers streaming back, tail raised', 'lying on its flank, mouth half open, whiskers slack on the ground, fins flat'),
    'belier': ('charging, head lowered, both horns thrust far forward, hind legs pushing, front hooves off the ground, the cracks in the horns bright', 'lying on its flank, legs folded, one horn resting on the ground, the glowing cracks almost dark'),
}

# demeures : la première, puis la même enrichie
DEMEURES = {
    1: ('the Molehill Quarters, home of the mole-folk: three big mounds of dark earth and granite dug with round doors, tiny lit round windows, wooden props, a hoist with a red-copper bucket, small lanterns at the doors',
        'a fourth, taller mound with a copper-shod gallery entrance and rails coming out of it, a winch wheel, more lit windows'),
    2: ('the House of Heavy Sleep, home of the Tsoutsu: a crooked little house shaped like an enormous old four-poster bed built in stone and carved wood, mattress-like bulging roof of slate, long amethyst curtains, one round lit window like a drowsy eye',
        'the roof now weighed down by three huge copper anvils hung on chains, dozens of stolen nightcaps drying on lines, a second bed-shaped wing'),
    3: ('the Moon Drying-ground, home of the Night Washerwomen: a stone terrace under a natural shaft through which a pale moonbeam falls, tall drying-poles of copper with long white and amethyst sheets hanging still, a small arched washhouse in the rock',
        'golden washing-boards leaning along the wall, a second row of taller drying-poles joined by a stone arch, and a round moon-dial of old gold set in the ground'),
    4: ('the Clog Den, home of the Galipotes: a rough farmhouse half swallowed by a cave mouth, thatch and roots, a door scratched by claws, dozens of single wooden clogs nailed on the beams, a pack of straw beds, a well-gnawed fence',
        'a circle of tall beech trunks around it with clogs hanging from every branch, a copper cauldron in the middle, a carved wolf-tooth gate'),
    5: ('the Doorless Stable, home of the Drac: an elegant round stable of pale granite, no door and no window at ground level, wide water-basin all around, horseshoes of copper nailed upside down, plaited white horsehair ropes hanging from the slate roof',
        'a tall copper weathervane shaped like a galloping horse, amethyst ribbons between the pillars, and a second ring of water with a little stone bridge that stops halfway'),
    6: ('the Lodge of the Mute Hunt, home of the scarlet hunters: a tall narrow hunting lodge of black granite with steep slate roofs, copper stag antlers above the porch, rows of hunting horns whose mouths are stopped with wax, empty kennels, faded brick-scarlet shutters',
        'a second, higher tower with a great bell without clapper, a wide staircase flanked by two stone hounds, large copper antlers on the ridge'),
    7: ('the Breathing Hole, lair of the Lébraude: a huge low cave mouth of dark rock worn smooth, bleached dead ferns in front of it, a few copper warning bells on ropes, big raw amethyst crystals, a dull amber glow deep inside. The beast is not visible',
        'the crystals grown to three times the height, a broken stone arch of an ancient temple around the mouth, copper chains, and a stronger amber glow inside'),
}
OUVRAGES = {
    'fades-champignonniere': 'the Mushroom Garden of the Vaure: a terraced underground garden of giant pale mushrooms with violet light under their caps, one big mushroom hollowed out as a two-storey gardener’s house with lit windows, copper watering pipes, baskets, a spiral stair round the stem',
    'fades-berceau': 'the Cradle House, where the fairies kept the children the miners had stolen from them: a small domed nursery of white-veined granite, a great stone cradle under an open copper canopy, amethyst veils, hanging glass lamps like stars, little empty shoes in a row on the step. Tender and solemn, nobody visible',
    'fades-porte-eau': 'the Water Gate, the fortification of the Fades: a long defensive wall of dark granite with copper-roofed towers, its central gate closed by a curtain of falling water coming from a channel on top of the wall, carved basins overflowing on both sides, lanterns. '
                       'The wall runs from the upper left to the lower right exactly like in Image 1, its left half is a regular repeating stretch without tower, and one complete tower stands at the right end',
    'fades-capitole': 'the Palace behind the Waterfall, seat of the queen of the Fades: a high palace carved in one single needle of dark granite, terraces, slender copper roofs, tall windows of violet glass lit from inside, a waterfall coming out of the middle of the facade and running down stone steps into a basin rimmed with old gold, giant pale mushrooms at the foot. The tallest and most splendid building of the city',
}
BATIR = 'No text, letter, number, logo, signature, watermark, frame. No character, no animal, no creature.'

# huit chefs inventés, tirés des contes : (visage et habit, monture, geste)
CHEFS = {
    'liancade': ('the old sorceress of the portrait: seventy, wild grey hair under a black felt hat, wolf-tooth brooch', 'a gigantic russet she-wolf with a torn ear, walking, head low', 'one hand in the fur of its neck, the other raising a small bone whistle to her lips'),
    'morel': ('Morel of the Rocks, an old stonecutter fairy of the Forez: broad face like weathered granite, moss-green eyes, thick white moustache and beard in which small ferns grow, bald, one pointed ear chipped like a stone, leather apron over a dark tunic, a mason’s chisel behind the ear. '
              'Behind him: great boulders in a dim cave lit by a lantern', 'a huge grizzled badger with a leather harness', 'a heavy square stonecutter’s mallet resting on his shoulder'),
    'fadou': ('Fadou, a grown fairy child once stolen and raised by miners: a young man of twenty-five, moon-pale skin with a miner’s soot on one cheek, very light almost white tousled hair, violet-grey eyes, slightly pointed ears half hidden under a workman’s leather cap, coarse miner’s jacket with one amethyst patch at the heart, wary half-smile. '
              'Behind him: a mine gallery whose end opens on a blue cavern', 'a giant red fox at a trot', 'a miner’s lamp held high in one hand, a coil of rope across the chest'),
    'vaure': ('the Lady of the Vaure, queen in exile of the Fades: a tall majestic ageless woman of about fifty, pearl-white skin, high forehead, long silver hair braided with tiny luminous mushrooms, a thin crown of red copper roots, high-collared gown of deep amethyst velvet, calm eyes that have not forgotten. '
              'Behind her: a cavern of giant pale mushrooms with violet light', 'an immense white billy goat with long spiral horns, stepping slowly', 'she sits side-saddle, very straight, one hand holding a long sceptre of twisted copper root'),
    'grelotin': ('Grelotin, a goblin of the night roads of the Puy-de-Dôme: a tiny old fellow, face wrinkled like a winter apple, long nose, huge ears with copper rings, amused black eyes, pointed amethyst cap covered with little copper sleigh bells, patched brown jacket. '
                 'Behind him: a moonlit sunken lane between hedges', 'an enormous white rabbit in full leap', 'he clings to its ears with one hand and shakes a strap of copper bells with the other'),
    'brezonne': ('Brézonne, a huntress who deserted the Cursed Hunt: a woman of forty, angular weather-beaten face, short black hair with one white lock, a thin scar through the left eyebrow, coat of faded brick scarlet with an amethyst sash across it, a copper horn stopped with wax hanging on her chest. '
                 'Behind her: a bare high plateau of the Cantal at dusk', 'a lean black hunting horse at a gallop', 'she stands in the stirrups, a long hunting spear in the right hand'),
    'darbonne': ('Captain Darbonne, chief of the mole-folk diggers: a stout strong woman of forty-five, round flushed face, small short-sighted eyes behind thick round copper spectacles pushed up on a miner’s leather cap with a candle, brown plaits, collar of black velvet mole fur, amethyst scarf, earth under her nails, big frank laugh. '
                 'Behind her: a freshly dug gallery with timber props', 'a colossal velvet-black mole with pink snout and huge digging hands, wearing a harness with two lanterns', 'she points straight ahead with a short copper pick'),
    'durolle': ('Durolle, daughter of the waterfall and cutler of Thiers: a woman of thirty, brown skin with a wet sheen, sharp grey-green eyes, long black hair always dripping, leather cutler’s apron over an amethyst blouse with rolled sleeves, a row of fine knives with copper handles across the chest, a thin confident smile. '
                'Behind her: a grindstone and the waterfall seen from behind', 'a giant dark river otter, wet coat gleaming, running', 'a long slender copper-hilted blade in each hand'),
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
    # le cheval de l'essai se retournait : il est redemandé en tête de la première livraison
    out = [e | {'livraison': 0} for e in out if e['clef'] != 'fades_t5']
    out += suite()
    return out


def suite():
    """Livraison 1 : tout ce qui ne dépend que de l'essai. Livraison 2 : les gestes et les montures, tirés de la première."""
    out = []
    essai = [f'{DOSSIER}/fades_t1.webp', f'{DOSSIER}/fades_t3.webp']

    def ajouter(livraison, lot, clef, modeles, lignes, taille=(1024, 1024), fond='magenta'):
        out.append(dict(clef=clef, lot=lot, fichier=f'{DOSSIER}/{clef}.webp', modeles=modeles, largeur=taille[0], hauteur=taille[1], fond=fond, invite='\n'.join(lignes), livraison=livraison))

    m, t = CREATURES['fades_t5']
    ajouter(1, 'fades', 'fades_t5', [f'{RENDUS}/{x}.webp' for x in m], ['Images 1 and 2 only give the painting style, the light and the scale: do not copy their characters.', f'Draw {t}.', FAMILLE, POSE, STYLE, v4.LUMIERE, v4.TOILE, v4.VIDE, v4.JAMAIS])
    for k, (m, t) in CREATURES_2.items():
        ajouter(1, 'fades', k, [essai[1 if k == 'fades_t6' else 0], f'{RENDUS}/{m[0]}.webp'], [
            'Image 1 is a member of the same people: same painting style, light, amethyst and copper. Image 2 only gives the scale and the way such a figure stands. Do not copy their characters.',
            f'Draw {t}.', FAMILLE, POSE, STYLE, v4.LUMIERE, v4.TOILE, v4.VIDE, v4.JAMAIS])
    for k, t in SUPERIEURES.items():
        ajouter(1, 'fades', f'{k}_up', [f'{DOSSIER}/{k}.webp'], [
            'Image 1 is a creature of the game. Draw its superior form: clearly the same kind, but recognisable at first sight as stronger, with a DIFFERENT silhouette and different equipment.',
            f'It is {t}.', FAMILLE, POSE, STYLE, v4.LUMIERE, v4.TOILE, v4.VIDE, v4.JAMAIS])
    for k, (m, t) in BETES.items():
        ajouter(1, 'betes', f'bete_{k}', [f'{RENDUS}/{x}.webp' for x in m], ['Images 1 and 2 only give the painting style, the light and the scale: do not copy their characters.', f'Draw {t}.', BETE, POSE, STYLE, v4.LUMIERE, v4.TOILE, v4.VIDE, v4.JAMAIS])
    lavoir = f'{DOSSIER}/fades-lavoir.webp'
    camera = 'Image 1 is a building of the same city: match its exact camera angle, scale, painting style, light, dark granite, slate, red copper and old gold.'
    for n, (t, plus) in DEMEURES.items():
        d = f'fades-demeure-{n}'
        ajouter(1, 'batiments', d, [lavoir], [camera, f'Draw one single building: {t}.', 'Its size on the canvas: about 80% of the width, resting on a small patch of rock and beaten earth.', STYLE, v4.LUMIERE, v4.TOILE, v4.VIDE, BATIR])
        ajouter(1, 'batiments', f'fades-amelioration-{n}', [f'{DOSSIER}/{d}.webp'], [
            'Image 1 is a building of the game. Draw THE SAME building, same angle, same size, same walls and roofs at the same place on the canvas, after it has been enlarged and embellished.',
            f'What has been added: {plus}.', STYLE, v4.LUMIERE, v4.TOILE, v4.VIDE, BATIR])
    for k, t in OUVRAGES.items():
        mur = k == 'fades-porte-eau'
        ajouter(1, 'batiments', k, [f'{IMG}/batiments/ermitage-mur-racines.webp', lavoir] if mur else [lavoir], [
            'Image 1 gives the exact camera angle, the direction and the length of a city wall of this game; do not copy its trees. Image 2 is a building of the city: match its painting style, granite, copper and old gold.' if mur else camera,
            f'Draw one single building: {t}.', STYLE, v4.LUMIERE, v4.TOILE, v4.VIDE, BATIR])
    for k, (t, *_) in CHEFS.items():
        if k == 'liancade':
            continue
        ajouter(1, 'chefs', k, [f'{DOSSIER}/liancade.webp'], ['Image 1 only gives the painting style, the framing and the light of the hero portraits: do not copy its face.', f'Portrait of {t}.', FACE, STYLE, 'Warm key light #FFE9C2 from the upper left, cool blue-violet shadows #3A4657.'], (1024, 1280), 'plein')
    for k, t in {
        'reveil': 'Deep in a mine, three medieval miners seen from behind have just broken through a rock wall: beyond the hole opens an immense blue and violet cavern, and dozens of pale quiet eyes look back at them. One dropped pick, one raised lantern. Wonder more than fear.',
        'descente': 'A small company of medieval travellers with lanterns and a loaded mule comes down a giant spiral stair carved around a sinkhole; far below glow a turquoise lake, a violet forest of giant mushrooms and a line of orange lava. Vertigo and promise of treasure.',
        'tresor': 'At the very bottom of a cavern, a sleeping mountain of old treasure: washing-boards of gold, copper vessels, raw gems, votive crowns, half drowned in clear blue water under a ray of light falling from an impossibly high crack. In the foreground, a tiny lantern set on the ground by someone who hesitates.',
    }.items():
        ajouter(1, 'tableaux', f'tableau-{k}', ['docs/reference/creatures/renders/granit_t2.webp', f'{DOSSIER}/cite-fades.webp'], [
            'Image 1 only gives the painting style. Image 2 shows the underground world: same rock, same light, another place.', t,
            'Wide painted scene 1536x1024. The meaning must stay readable when only the central square is visible: main subject in the centre, quiet edges. Real depth in three planes.',
            STYLE, 'No text, letter, number, logo, signature, watermark, frame. No blood. No recognisable real person.'], (1536, 1024), 'plein')
    for k, (frappe, chute) in GESTES.items():
        clef = k if k.startswith('fades') else f'bete_{k}'
        for pose, t in (('frappe', frappe), ('chute', chute)):
            sol = ' The body rests on an invisible flat ground, lowest point near 91% of the height, seen from the same slightly raised three-quarter camera.' if pose == 'chute' else ''
            ajouter(2, 'troupes', f'{clef}-{pose}', [f'{DOSSIER}/{clef}.webp'], [
                'Image 1 is the authoritative character. Draw the very same individual again: same face, same species, same proportions, same clothes, same equipment, same colours, facing RIGHT.',
                f'New attitude, the only thing that changes: {t}.{sol}',
                'Same body scale as Image 1: the head must have the same size on the canvas; if the pose is too wide, reduce the whole figure, never crop it.' + ('' if sol else ' Feet or lowest contact point on the same horizontal line as in Image 1.'),
                STYLE, v4.LUMIERE, v4.TOILE, v4.VIDE, v4.JAMAIS])
    for k, (qui, monture, geste) in CHEFS.items():
        ajouter(2, 'cavaliers', f'cavalier-{k}', [f'{DOSSIER}/{k}.webp', f'{RENDUS}/granit_t6_up.webp'], [
            f'Image 1 is the face and clothing of the hero: {qui.split(" Behind ")[0]} Keep this invented face recognisable. Image 2 only gives the painting style, the light and the scale of a mounted figure: do not copy its rider or its horse.',
            f'Draw this hero riding {monture}; {geste}. Full mounted figure in three-quarter view, FACING RIGHT, moving, with a silhouette recognisable at 90 px high.',
            'The cloak or scarf and the saddle cloth are plain deep amethyst #5B3A8C, without pattern, and nothing else in the image has that colour. All other metals are red copper, leathers and coats keep natural muted colours.',
            'The lowest paw or hoof touches near 91% of the height; the figure fills 84 to 90% of the height.', STYLE, v4.LUMIERE, v4.TOILE, v4.VIDE, v4.JAMAIS.replace(', no second character', '')])
    return out


v4.consignes = consignes

if __name__ == '__main__':
    quoi = sys.argv[1] if len(sys.argv) > 1 else 'verifier'
    if quoi == 'consignes':
        os.makedirs(f'{v4.RACINE}/{DOSSIER}', exist_ok=True)
        L = [e for e in consignes() if e['livraison']]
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
