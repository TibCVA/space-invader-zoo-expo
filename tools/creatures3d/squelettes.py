"""Les articulations de chaque créature, relevées sur sa peinture : [u, v, rayon] en part de la toile, u vers la droite, v vers le bas,
et au besoin un quatrième nombre, de combien l'os est plus loin que la peau peinte à cet endroit.
« d » est son flanc droit, celui que voit le peintre ; « g » l'autre.

Un os : [parent, point, point, …] ; plusieurs points font une chaîne (nom, nom2, nom3…).
Un os marqué « ! » est d'une seule pièce, si ramifié soit-il : [parent, [point, point], [point, point]…].
"""


def bipede(p, arme=None, plus=None, **o):
    """`arme` : ses points, du talon à la pointe ; tenue à deux mains, elle dépend du torse, sinon de la main nommée."""
    os = {'bassin': [None, 'bassin', 'taille'], 'torse': ['bassin', 'taille', 'cou'], 'cou': ['torse', 'cou', 'tete'], 'tete': ['cou', 'tete', 'crane']}
    for c in 'dg':
        os |= {f'bras_{c}': ['torse', f'epaule_{c}', f'coude_{c}'], f'avant_{c}': [f'bras_{c}', f'coude_{c}', f'main_{c}'], f'main_{c}': [f'avant_{c}', f'main_{c}', f'doigts_{c}'],
               f'cuisse_{c}': ['bassin', f'hanche_{c}', f'genou_{c}'], f'jambe_{c}': [f'cuisse_{c}', f'genou_{c}', f'cheville_{c}'], f'pied_{c}': [f'jambe_{c}', f'cheville_{c}', f'orteil_{c}']}
    raides = []
    if arme: os['arme!'] = [arme[0], *zip(arme[1:-1], arme[2:])]; raides = ['arme']
    return dict(points=p, os=os | (plus or {}), raides=raides, visage=['tete'], **o)


def quadrupede(p, plus=None, **o):
    """L'échine de la croupe à la tête, quatre pattes ; l'arrière a un os de plus, le jarret."""
    cou = sorted((k for k in p if k[:3] == 'cou' and k[3:].isdigit()), key=lambda k: int(k[3:])) or ['cou']
    os = {'bassin': [None, 'croupe', 'dos'], 'torse': ['bassin', 'dos', 'garrot'], 'cou': ['torse', 'garrot', *cou, 'tete'], 'tete': [f'cou{len(cou) + 1}', 'tete', 'museau']}
    if 'machoire' in p: os['machoire'] = ['tete', 'machoire', 'menton']
    for c in 'dg':
        if f'hanche_{c}' in p: os |= {f'cuisse_{c}': ['bassin', f'hanche_{c}', f'genou_{c}'], f'jambe_{c}': [f'cuisse_{c}', f'genou_{c}', f'jarret_{c}'], f'canon_{c}': [f'jambe_{c}', f'jarret_{c}', f'cheville_{c}'], f'pied_r{c}': [f'canon_{c}', f'cheville_{c}', f'griffes_{c}']}
        if f'epaule_{c}' in p: os |= {f'bras_{c}': ['torse', f'epaule_{c}', f'coude_{c}'], f'avant_{c}': [f'bras_{c}', f'coude_{c}', f'poignet_{c}'], f'pied_a{c}': [f'avant_{c}', f'poignet_{c}', f'doigts_{c}']}
    n = sum(k.startswith('queue') for k in p)
    if n: os['queue'] = ['bassin', *[f'queue{i}' for i in range(1, n + 1)]]
    return dict(points=p, os=os | (plus or {}), raides=[], visage=[], **o)


def cavalier(p, arme=None, plus=None, **o):
    """Une monture, et par-dessus le haut du corps de qui la monte ; ses jambes sont à la selle. `arme` : celui qui la tient, puis ses points."""
    os = {'tronc': ['torse', 'selle', 'nuque'], 'chef': ['tronc', 'nuque', 'casque']}
    for c in 'dg':
        if f'epaule_c{c}' in p: os |= {f'haut_{c}': ['tronc', f'epaule_c{c}', f'coude_c{c}'], f'poing_{c}': [f'haut_{c}', f'coude_c{c}', f'main_c{c}'], f'serre_{c}': [f'poing_{c}', f'main_c{c}', f'doigts_c{c}']}
    if arme: os['arme!'] = [arme[0], *zip(arme[1:-1], arme[2:])]
    q = quadrupede(p, os | (plus or {}), **o); q['raides'] = ['arme']; q['visage'] = ['chef']; return q


def rampant(p, plus=None, **o):
    """Un corps lové (`love1a`-`love1b`…), un cou en chaîne, une tête."""
    loves = sorted({k[:-1] for k in p if k.startswith('love')}); cou = sorted((k for k in p if k.startswith('cou')), key=lambda k: int(k[3:])); queue = [k for k in p if k.startswith('queue')]
    os = {'bassin!': [None, *[(f'{l}a', f'{l}b') for l in loves]], 'cou': ['bassin', *cou]}
    n = len(cou) - 1; os['tete'] = [f'cou{n}' if n > 1 else 'cou', 'tete', 'museau']
    if 'machoire' in p: os['machoire'] = ['tete', 'machoire', 'menton']
    if queue: os['queue'] = ['bassin', *queue]
    return dict(points=p, os=os | (plus or {}), raides=[], visage=[], **o)


def oiseau(p, plus=None, **o):
    """Un corps, deux serres, deux ailes en pièces ramifiées (dans `plus`)."""
    os = {'bassin': [None, 'croupe', 'dos'], 'torse': ['bassin', 'dos', 'gorge'], 'cou': ['torse', 'gorge', 'tete'], 'tete': ['cou', 'tete', 'bec']}
    for c in 'dg': os |= {f'cuisse_{c}': ['bassin', f'hanche_{c}', f'genou_{c}'], f'jambe_{c}': [f'cuisse_{c}', f'genou_{c}', f'cheville_{c}'], f'pied_{c}': [f'jambe_{c}', f'cheville_{c}', f'griffes_{c}']}
    n = sum(k.startswith('queue') for k in p)
    if n: os['queue'] = ['bassin', *[f'queue{i}' for i in range(1, n + 1)]]
    return dict(points=p, os=os | (plus or {}), raides=[], visage=['tete'], **o)


FICHES = {
    'granit_t1': bipede({
        'bassin': [.385, .50, .09], 'taille': [.39, .42, .085], 'cou': [.47, .225, .055], 'tete': [.515, .17, .06], 'crane': [.53, .11, .055],
        'epaule_d': [.30, .23, .06], 'coude_d': [.195, .31, .05], 'main_d': [.255, .405, .035], 'doigts_d': [.29, .425, .03],
        'epaule_g': [.575, .28, .05], 'coude_g': [.635, .395, .045], 'main_g': [.65, .35, .035], 'doigts_g': [.665, .33, .03],
        'hanche_d': [.33, .53, .07], 'genou_d': [.205, .69, .055], 'cheville_d': [.115, .845, .035], 'orteil_d': [.065, .905, .03],
        'hanche_g': [.47, .55, .07], 'genou_g': [.635, .65, .06], 'cheville_g': [.675, .865, .04], 'orteil_g': [.775, .93, .03],
        'talon': [.155, .46, .02], 'col': [.76, .31, .022], 'dents': [.92, .245, .05], 'pan1': [.37, .53, .07], 'pan2': [.41, .66, .06], 'basque1': [.27, .50, .05], 'basque2': [.18, .585, .035],
    }, ['torse', 'talon', 'col', 'dents'], {'pan': ['bassin', 'pan1', 'pan2'], 'basque': ['bassin', 'basque1', 'basque2']}),
    'ermitage_t3': quadrupede({
        'croupe': [.357, .44, .10], 'dos': [.48, .43, .11], 'garrot': [.64, .42, .13], 'cou': [.76, .47, .11], 'tete': [.855, .52, .08], 'museau': [.893, .615, .035], 'machoire': [.845, .60, .025], 'menton': [.863, .68, .02],
        'queue1': [.30, .45, .05], 'queue2': [.20, .505, .05], 'queue3': [.11, .575, .045], 'queue4': [.08, .66, .035], 'queue5': [.10, .72, .015],
        'hanche_d': [.357, .49, .085], 'genou_d': [.355, .64, .055], 'jarret_d': [.222, .672, .03], 'cheville_d': [.189, .80, .03], 'griffes_d': [.19, .85, .03],
        'hanche_g': [.45, .54, .05], 'genou_g': [.485, .65, .04], 'jarret_g': [.405, .708, .028], 'cheville_g': [.459, .80, .025], 'griffes_g': [.51, .83, .025],
        'epaule_d': [.61, .52, .085], 'coude_d': [.58, .65, .05], 'poignet_d': [.678, .80, .035], 'doigts_d': [.714, .885, .035],
        'epaule_g': [.765, .62, .06], 'coude_g': [.785, .71, .045], 'poignet_g': [.875, .845, .033], 'doigts_g': [.93, .93, .035],
    }, cap=35),
    'granit_t7': quadrupede({
        'croupe': [.42, .645, .075], 'dos': [.52, .60, .085], 'garrot': [.62, .54, .10], 'cou': [.68, .465, .085], 'tete': [.745, .405, .06], 'museau': [.83, .435, .03], 'machoire': [.765, .445, .022], 'menton': [.783, .50, .015],
        'queue1': [.40, .64, .035], 'queue2': [.28, .645, .025], 'queue3': [.17, .64, .045], 'queue4': [.10, .72, .055], 'queue5': [.16, .81, .055], 'queue6': [.24, .78, .025],
        'hanche_d': [.42, .67, .07], 'genou_d': [.395, .765, .05], 'jarret_d': [.315, .785, .033], 'cheville_d': [.285, .87, .03], 'griffes_d': [.255, .92, .03],
        'hanche_g': [.53, .71, .05], 'genou_g': [.575, .755, .035], 'jarret_g': [.505, .81, .03], 'cheville_g': [.545, .865, .028], 'griffes_g': [.63, .895, .028],
        'epaule_d': [.60, .58, .07], 'coude_d': [.555, .655, .05], 'poignet_d': [.68, .655, .03], 'doigts_d': [.71, .70, .04],
        'epaule_g': [.73, .64, .06], 'coude_g': [.755, .72, .04], 'poignet_g': [.845, .86, .03], 'doigts_g': [.89, .93, .035],
        'aile_d1': [.57, .43, .05], 'aile_d2': [.47, .32, .14], 'aile_d3': [.28, .30, .17], 'aile_d4': [.08, .25, .15],
        'aile_g1': [.80, .38, .05], 'aile_g2': [.875, .29, .07], 'aile_g3': [.80, .17, .06], 'aile_g4': [.64, .36, .05], 'aile_g5': [.88, .42, .05], 'aile_g6': [.88, .66, .05],
    }, {'aile_d': ['torse', 'aile_d1', 'aile_d2', 'aile_d3', 'aile_d4'], 'aile_g': ['torse', 'aile_g1', 'aile_g2'], 'aile_g2!': ['aile_g', ['aile_g2', 'aile_g3'], ['aile_g2', 'aile_g4'], ['aile_g5', 'aile_g6']]}, cap=30, leve=.12, voiles=('aile_d', 'aile_g', 'queue')),
    'ermitage_t6': bipede({
        'bassin': [.444, .49, .10], 'taille': [.44, .43, .085], 'cou': [.44, .20, .14], 'tete': [.43, .13, .08], 'crane': [.434, .075, .04],
        'epaule_d': [.276, .194, .08], 'coude_d': [.24, .30, .065], 'main_d': [.155, .36, .075], 'doigts_d': [.143, .45, .065],
        'epaule_g': [.62, .295, .08], 'coude_g': [.725, .355, .085], 'main_g': [.80, .43, .09], 'doigts_g': [.857, .50, .07],
        'hanche_d': [.337, .53, .09], 'genou_d': [.286, .66, .09], 'cheville_d': [.28, .775, .075], 'orteil_d': [.21, .83, .05],
        'hanche_g': [.53, .55, .10], 'genou_g': [.65, .65, .10], 'cheville_g': [.74, .82, .09], 'orteil_g': [.76, .92, .06],
    }, cap=55),
    'ermitage_t4': bipede({
        'bassin': [.515, .51, .08], 'taille': [.515, .44, .07], 'cou': [.52, .26, .05], 'tete': [.53, .205, .055], 'crane': [.53, .15, .045],
        'epaule_d': [.43, .30, .05], 'coude_d': [.325, .258, .04], 'main_d': [.50, .265, .03], 'doigts_d': [.54, .27, .02],
        'epaule_g': [.60, .31, .045], 'coude_g': [.73, .33, .035], 'main_g': [.84, .325, .03], 'doigts_g': [.885, .325, .028],
        'hanche_d': [.44, .56, .065], 'genou_d': [.345, .70, .05], 'cheville_d': [.265, .86, .03], 'orteil_d': [.22, .91, .025],
        'hanche_g': [.60, .57, .065], 'genou_g': [.725, .69, .05], 'cheville_g': [.80, .865, .035], 'orteil_g': [.885, .94, .025],
        'arc1': [.745, .055, .02], 'arc2': [.845, .16, .02], 'arc3': [.875, .32, .02], 'arc4': [.855, .43, .02], 'arc5': [.755, .585, .02], 'empenne': [.55, .27, .008], 'pointe': [.945, .303, .012], 'corde_h': [.735, .09, .008], 'corde_b': [.75, .55, .008],
        'cape1': [.40, .32, .05], 'cape2': [.30, .45, .10], 'cape3': [.17, .58, .10], 'traine1': [.40, .48, .06, .08], 'traine2': [.31, .64, .08, .10], 'traine3': [.24, .73, .07, .10], 'pan1': [.50, .58, .05], 'pan2': [.46, .78, .06], 'pan3': [.70, .58, .035], 'pan4': [.82, .75, .025],
    }, None, {'arc!': ['main_g', ('arc1', 'arc2'), ('arc2', 'arc3'), ('arc3', 'arc4'), ('arc4', 'arc5')], 'fleche!': ['main_d', ('empenne', 'pointe')], 'cape': ['torse', 'cape1', 'cape2', 'cape3'], 'cape_b': ['torse', 'traine1', 'traine2', 'traine3'], 'pan': ['bassin', 'pan1', 'pan2'], 'pan_g': ['cuisse_g', 'pan3', 'pan4']},
        cordes=[('arc', 'corde_h', 'main_d', 'doigts_d'), ('arc', 'corde_b', 'main_d', 'doigts_d')]),
    'granit_t6': cavalier({
        'croupe': [.29, .54, .11], 'dos': [.45, .55, .12], 'garrot': [.60, .53, .13], 'cou': [.70, .42, .10], 'tete': [.775, .39, .055], 'museau': [.785, .555, .04],
        'queue1': [.24, .51, .05], 'queue2': [.153, .571, .06], 'queue3': [.10, .66, .05], 'queue4': [.153, .745, .02],
        'hanche_d': [.296, .57, .08], 'genou_d': [.316, .665, .06], 'jarret_d': [.24, .714, .04], 'cheville_d': [.25, .816, .045], 'griffes_d': [.28, .888, .035],
        'hanche_g': [.43, .61, .06], 'genou_g': [.45, .704, .05], 'jarret_g': [.362, .76, .035], 'cheville_g': [.43, .847, .045], 'griffes_g': [.464, .913, .03],
        'epaule_d': [.56, .60, .09], 'coude_d': [.53, .653, .06], 'poignet_d': [.612, .704, .04], 'doigts_d': [.53, .852, .04],
        'epaule_g': [.684, .633, .07], 'coude_g': [.684, .694, .05], 'poignet_g': [.755, .786, .04], 'doigts_g': [.837, .918, .045],
        'selle': [.449, .367, .07], 'nuque': [.47, .22, .05], 'casque': [.49, .115, .045], 'epaule_cd': [.378, .205, .05], 'coude_cd': [.316, .25, .04], 'main_cd': [.398, .27, .03], 'doigts_cd': [.423, .275, .03],
        'ecu1': [.53, .22, .05], 'ecu2': [.57, .36, .04], 'cuisse_c1': [.45, .38, .045], 'cuisse_c2': [.42, .45, .045], 'cuisse_c3': [.378, .633, .035], 'plume1': [.487, .10, .02], 'plume2': [.43, .06, .035],
        'talon': [.214, .321, .012], 'col': [.816, .184, .015], 'fer': [.944, .143, .025], 'fanion1': [.826, .204, .015], 'fanion2': [.776, .245, .025], 'fanion3': [.643, .275, .01], 'cape1': [.367, .194, .04], 'cape2': [.224, .265, .08], 'cape3': [.102, .296, .07],
    }, ['tronc', 'talon', 'col', 'fer'], {'ecu!': ['tronc', ('ecu1', 'ecu2')], 'etrier!': ['torse', ('cuisse_c1', 'cuisse_c2'), ('cuisse_c2', 'cuisse_c3')], 'meche': ['chef', 'plume1', 'plume2'], 'fanion': ['arme', 'fanion1', 'fanion2', 'fanion3'], 'cape': ['tronc', 'cape1', 'cape2', 'cape3']}, cap=28, leve=.12),
    'fades_t2': bipede({
        'bassin': [.42, .72, .13], 'taille': [.47, .62, .16], 'cou': [.53, .45, .10], 'tete': [.56, .36, .13], 'crane': [.50, .24, .09],
        'epaule_d': [.27, .44, .08], 'coude_d': [.20, .50, .07], 'main_d': [.285, .505, .05], 'doigts_d': [.34, .50, .06],
        'epaule_g': [.69, .45, .06], 'coude_g': [.745, .47, .05], 'main_g': [.82, .405, .05], 'doigts_g': [.885, .38, .06],
        'hanche_d': [.31, .69, .05], 'genou_d': [.265, .71, .055], 'cheville_d': [.23, .83, .05], 'orteil_d': [.21, .905, .06],
        'hanche_g': [.64, .71, .055], 'genou_g': [.71, .70, .05], 'cheville_g': [.645, .80, .045], 'orteil_g': [.77, .85, .04],
        'robe1': [.30, .60, .09], 'robe2': [.18, .70, .055], 'robe3': [.68, .61, .06], 'robe4': [.75, .67, .04],
        'bonnet1': [.38, .20, .07], 'bonnet2': [.20, .28, .07], 'bonnet3': [.09, .48, .04], 'bonnet4': [.085, .70, .035], 'bonnet5': [.09, .80, .04], 'pan1': [.47, .75, .06], 'pan2': [.46, .84, .04],
    }, None, {'meche': ['tete', 'bonnet1', 'bonnet2', 'bonnet3', 'bonnet4', 'bonnet5'], 'pan': ['bassin', 'pan1', 'pan2'], 'pan_d': ['bassin', 'robe1', 'robe2'], 'pan_g': ['bassin', 'robe3', 'robe4']}, cap=35),
    'bete_serpent': rampant({
        'love1a': [.12, .72, .10], 'love1b': [.50, .80, .12], 'love2a': [.50, .80, .12], 'love2b': [.88, .75, .10], 'love3a': [.20, .55, .09], 'love3b': [.55, .60, .10], 'love4a': [.30, .88, .08], 'love4b': [.85, .85, .08],
        'cou1': [.72, .60, .10], 'cou2': [.66, .46, .10], 'cou3': [.51, .37, .09], 'cou4': [.42, .25, .08], 'cou5': [.53, .125, .07], 'tete': [.64, .15, .08], 'museau': [.88, .20, .05], 'machoire': [.70, .235, .018], 'menton': [.90, .255, .018],
        'queue1': [.12, .60, .06], 'queue2': [.085, .47, .055], 'queue3': [.13, .37, .035], 'queue4': [.25, .36, .012],
    }, cap=25),
    'granit_t2': bipede({
        'bassin': [.355, .49, .085], 'taille': [.36, .41, .08], 'cou': [.385, .22, .055], 'tete': [.43, .155, .055], 'crane': [.41, .08, .05],
        'epaule_d': [.245, .21, .05], 'coude_d': [.145, .245, .04], 'main_d': [.20, .29, .035], 'doigts_d': [.23, .305, .03],
        'epaule_g': [.50, .265, .055], 'coude_g': [.57, .35, .045], 'main_g': [.625, .41, .035], 'doigts_g': [.645, .43, .03],
        'hanche_d': [.285, .57, .07], 'genou_d': [.19, .69, .05], 'cheville_d': [.135, .815, .033], 'orteil_d': [.085, .85, .025],
        'hanche_g': [.49, .57, .07], 'genou_g': [.595, .70, .055], 'cheville_g': [.64, .875, .035], 'orteil_g': [.71, .93, .028],
        'talon': [.08, .27, .013], 'col': [.71, .445, .016], 'fer': [.935, .522, .03], 'sac1': [.255, .41, .02], 'sac2': [.19, .52, .06], 'pan1': [.36, .53, .07], 'pan2': [.36, .65, .06],
    }, ['torse', 'talon', 'col', 'fer'], {'sac': ['bassin', 'sac1', 'sac2'], 'pan': ['bassin', 'pan1', 'pan2']}, cap=35),
    'granit_t3': bipede({
        'bassin': [.36, .46, .085], 'taille': [.37, .385, .08], 'cou': [.415, .21, .055], 'tete': [.47, .155, .055], 'crane': [.44, .09, .06],
        'epaule_d': [.29, .19, .06], 'coude_d': [.295, .285, .045], 'main_d': [.455, .245, .035], 'doigts_d': [.50, .23, .025],
        'epaule_g': [.50, .28, .045], 'coude_g': [.58, .335, .035], 'main_g': [.67, .275, .03], 'doigts_g': [.70, .265, .025],
        'hanche_d': [.30, .55, .07], 'genou_d': [.205, .71, .055], 'cheville_d': [.105, .865, .035], 'orteil_d': [.075, .93, .035],
        'hanche_g': [.51, .55, .07], 'genou_g': [.60, .69, .055], 'cheville_g': [.64, .885, .035], 'orteil_g': [.75, .93, .028],
        'talon': [.375, .21, .02], 'col': [.83, .255, .022], 'fer': [.95, .265, .01], 'arc_h': [.79, .185, .012], 'arc_b': [.775, .315, .014], 'ecu1': [.53, .36, .04], 'ecu2': [.565, .50, .04],
        'pan1': [.38, .51, .06], 'pan2': [.40, .69, .06], 'basque1': [.27, .52, .06], 'basque2': [.13, .62, .05], 'carquois1': [.24, .45, .03], 'carquois2': [.19, .38, .035],
    }, None, {'arme!': ['torse', ('talon', 'col'), ('col', 'fer'), ('arc_h', 'col'), ('col', 'arc_b')], 'ecu!': ['bassin', ('ecu1', 'ecu2')], 'carquois!': ['bassin', ('carquois1', 'carquois2')], 'pan': ['bassin', 'pan1', 'pan2'], 'basque': ['bassin', 'basque1', 'basque2']}, cap=35),
    'granit_t4': bipede({
        'bassin': [.475, .49, .065], 'taille': [.49, .41, .055], 'cou': [.525, .235, .045], 'tete': [.565, .17, .045], 'crane': [.54, .115, .045],
        'epaule_d': [.405, .28, .045], 'coude_d': [.30, .315, .035], 'main_d': [.23, .375, .028], 'doigts_d': [.215, .395, .025],
        'epaule_g': [.605, .27, .04], 'coude_g': [.71, .275, .035], 'main_g': [.80, .24, .026], 'doigts_g': [.84, .232, .02],
        'hanche_d': [.41, .54, .06], 'genou_d': [.28, .70, .05], 'cheville_d': [.185, .86, .033], 'orteil_d': [.14, .93, .028],
        'hanche_g': [.53, .54, .06], 'genou_g': [.69, .63, .05], 'cheville_g': [.735, .85, .033], 'orteil_g': [.81, .91, .025],
        'chas': [.85, .227, .006], 'pointe': [.95, .223, .006], 'fil_d1': [.24, .39, .01], 'fil_d2': [.15, .49, .012], 'fil_d3': [.20, .54, .012], 'fil_g1': [.92, .24, .01], 'fil_g2': [.82, .36, .012], 'fil_g3': [.70, .37, .012],
        'jupe1': [.46, .55, .07], 'jupe2': [.42, .72, .09], 'jupe3': [.40, .87, .07], 'jupe_av1': [.66, .62, .06], 'jupe_av2': [.72, .78, .07], 'jupe_ar1': [.37, .58, .06], 'jupe_ar2': [.23, .68, .07], 'jupe_ar3': [.12, .77, .04], 'traine1': [.32, .52, .035], 'traine2': [.12, .59, .04],
        'cape1': [.40, .34, .035], 'cape2': [.35, .44, .035], 'cape3': [.27, .50, .025], 'voile1': [.47, .15, .03], 'voile2': [.40, .215, .02],
    }, None, {'aiguille!': ['main_g', ('chas', 'pointe')], 'ruban_d': ['main_d', 'fil_d1', 'fil_d2', 'fil_d3'], 'ruban_g': ['aiguille', 'fil_g1', 'fil_g2', 'fil_g3'], 'jupe': ['bassin', 'jupe1', 'jupe2', 'jupe3'], 'jupe_av': ['cuisse_g', 'jupe_av1', 'jupe_av2'], 'jupe_ar': ['bassin', 'jupe_ar1', 'jupe_ar2', 'jupe_ar3'], 'jupe_tr': ['bassin', 'traine1', 'traine2'], 'cape': ['torse', 'cape1', 'cape2', 'cape3'], 'voile': ['tete', 'voile1', 'voile2']}),
    'granit_t5': quadrupede({
        'croupe': [.205, .54, .10], 'dos': [.36, .47, .15], 'garrot': [.53, .42, .18], 'cou': [.66, .50, .15], 'tete': [.74, .55, .12], 'museau': [.85, .71, .06], 'queue1': [.13, .595, .02], 'queue2': [.06, .62, .025],
        'hanche_d': [.20, .62, .09], 'genou_d': [.19, .71, .06], 'jarret_d': [.135, .755, .04], 'cheville_d': [.12, .85, .035], 'griffes_d': [.115, .885, .035],
        'hanche_g': [.33, .66, .06], 'genou_g': [.34, .73, .045], 'jarret_g': [.32, .765, .035], 'cheville_g': [.40, .84, .03], 'griffes_g': [.41, .875, .03],
        'epaule_d': [.50, .60, .10], 'coude_d': [.53, .73, .07], 'poignet_d': [.585, .85, .05], 'doigts_d': [.63, .92, .05],
        'epaule_g': [.72, .70, .07], 'coude_g': [.76, .77, .05], 'poignet_g': [.83, .855, .04], 'doigts_g': [.86, .905, .035],
    }, cap=48),
    'ermitage_t1': bipede({
        'bassin': [.54, .53, .075], 'taille': [.55, .445, .07], 'cou': [.59, .245, .055], 'tete': [.62, .18, .045], 'crane': [.605, .11, .055],
        'epaule_d': [.545, .315, .055], 'coude_d': [.565, .41, .045], 'main_d': [.68, .44, .03], 'doigts_d': [.735, .435, .025],
        'epaule_g': [.68, .27, .05], 'coude_g': [.74, .325, .045], 'main_g': [.815, .27, .03], 'doigts_g': [.85, .24, .025],
        'hanche_d': [.47, .59, .065], 'genou_d': [.345, .71, .05], 'cheville_d': [.265, .85, .033], 'orteil_d': [.225, .895, .028],
        'hanche_g': [.62, .59, .065], 'genou_g': [.715, .67, .055], 'cheville_g': [.725, .87, .038], 'orteil_g': [.835, .92, .028],
        'talon': [.40, .91, .016], 'col': [.875, .20, .018], 'pomme': [.92, .095, .03], 'coquille1': [.893, .21, .01], 'coquille2': [.895, .28, .028], 'hotte1': [.39, .25, .05], 'hotte2': [.365, .36, .045], 'sac1': [.46, .49, .04], 'sac2': [.45, .57, .045],
        'cape1': [.46, .30, .06], 'cape2': [.33, .47, .06], 'cape3': [.18, .54, .055], 'cape4': [.07, .60, .035], 'cape_b1': [.40, .50, .05], 'cape_b2': [.27, .62, .05], 'cape_b3': [.17, .68, .04], 'pan1': [.51, .58, .05], 'pan2': [.48, .70, .04], 'pan_g1': [.76, .61, .03], 'pan_g2': [.82, .75, .03], 'fond1': [.59, .66, .04], 'fond2': [.58, .80, .04],
    }, ['torse', 'talon', 'col', 'pomme'], {'pendant': ['arme', 'coquille1', 'coquille2'], 'hotte!': ['torse', ('hotte1', 'hotte2')], 'sac': ['bassin', 'sac1', 'sac2'], 'cape': ['torse', 'cape1', 'cape2', 'cape3', 'cape4'], 'cape_b': ['torse', 'cape_b1', 'cape_b2', 'cape_b3'], 'pan': ['bassin', 'pan1', 'pan2'], 'pan_g': ['cuisse_g', 'pan_g1', 'pan_g2'], 'pan_f': ['bassin', 'fond1', 'fond2']}),
    'ermitage_t2': oiseau({
        'croupe': [.50, .67, .08], 'dos': [.60, .61, .11], 'gorge': [.68, .56, .12], 'tete': [.755, .535, .10], 'bec': [.805, .565, .04], 'queue1': [.49, .67, .05], 'queue2': [.40, .72, .075], 'queue3': [.30, .74, .06],
        'hanche_d': [.59, .70, .075], 'genou_d': [.665, .765, .045], 'cheville_d': [.715, .77, .035], 'griffes_d': [.78, .80, .055], 'hanche_g': [.55, .755, .045], 'genou_g': [.545, .81, .03], 'cheville_g': [.50, .865, .025], 'griffes_g': [.475, .91, .04],
        'aile_d1': [.62, .455, .05], 'aile_d2': [.49, .29, .08], 'aile_d3': [.33, .22, .11], 'aile_d4': [.07, .20, .12], 'aile_d5': [.52, .44, .08], 'aile_d6': [.34, .53, .08], 'aile_d7': [.40, .36, .10], 'aile_d8': [.18, .38, .08],
        'aile_g1': [.70, .43, .04], 'aile_g2': [.87, .42, .04], 'aile_g3': [.72, .36, .035], 'aile_g4': [.94, .36, .035], 'aile_g5': [.86, .30, .04], 'aile_g6': [.78, .33, .035],
    }, {'aile_d!': ['torse', ('aile_d1', 'aile_d2'), ('aile_d5', 'aile_d6')], 'aile_d2!': ['aile_d', ('aile_d2', 'aile_d3'), ('aile_d7', 'aile_d8')], 'aile_d3!': ['aile_d2', ('aile_d3', 'aile_d4')], 'aile_g!': ['torse', ('aile_g1', 'aile_g2'), ('aile_g1', 'aile_g3')], 'aile_g2!': ['aile_g', ('aile_g2', 'aile_g4'), ('aile_g2', 'aile_g5'), ('aile_g3', 'aile_g6')]}, cap=40),
    'ermitage_t5': quadrupede({
        'croupe': [.29, .575, .08], 'dos': [.44, .56, .09], 'garrot': [.59, .55, .11], 'cou': [.665, .44, .075], 'tete': [.70, .35, .05], 'museau': [.79, .385, .03], 'queue1': [.25, .57, .035], 'queue2': [.225, .625, .025],
        'hanche_d': [.31, .60, .075], 'genou_d': [.30, .68, .05], 'jarret_d': [.185, .725, .03], 'cheville_d': [.145, .86, .025], 'griffes_d': [.135, .92, .03],
        'hanche_g': [.42, .64, .05], 'genou_g': [.42, .71, .04], 'jarret_g': [.35, .75, .025], 'cheville_g': [.40, .815, .02], 'griffes_g': [.44, .85, .02],
        'epaule_d': [.53, .60, .07], 'coude_d': [.52, .66, .05], 'poignet_d': [.605, .72, .03], 'doigts_d': [.49, .89, .035],
        'epaule_g': [.68, .66, .055], 'coude_g': [.69, .71, .045], 'poignet_g': [.75, .80, .028], 'doigts_g': [.82, .92, .033],
        'bois_d1': [.685, .29, .02], 'bois_d2': [.52, .22, .04], 'bois_d3': [.42, .17, .05], 'bois_d4': [.49, .10, .05], 'bois_g1': [.735, .29, .02], 'bois_g2': [.79, .22, .04], 'bois_g3': [.76, .12, .04], 'bois_g4': [.86, .24, .04],
    }, {'bois!': ['tete', ('bois_d1', 'bois_d2'), ('bois_d2', 'bois_d3'), ('bois_d2', 'bois_d4'), ('bois_g1', 'bois_g2'), ('bois_g2', 'bois_g3'), ('bois_g2', 'bois_g4')]}, leve=.12),
    'ermitage_t7': rampant({
        'love1a': [.24, .80, .06], 'love1b': [.47, .72, .07], 'love2a': [.30, .88, .05], 'love2b': [.55, .91, .05], 'love3a': [.72, .73, .06], 'love3b': [.80, .84, .05], 'love4a': [.57, .92, .05], 'love4b': [.78, .90, .05], 'love5a': [.35, .80, .07], 'love5b': [.60, .88, .07],
        'cou1': [.61, .84, .075], 'cou2': [.635, .70, .08], 'cou3': [.53, .55, .07], 'cou4': [.44, .42, .06], 'cou5': [.49, .30, .06], 'cou6': [.61, .26, .06], 'tete': [.71, .28, .055], 'museau': [.86, .345, .035], 'machoire': [.735, .37, .025], 'menton': [.775, .48, .025],
        'langue1': [.76, .40, .012], 'langue2': [.83, .47, .01], 'langue3': [.93, .515, .008],
        'aile_d1': [.50, .23, .04], 'aile_d2': [.26, .07, .05], 'aile_d3': [.45, .27, .05], 'aile_d4': [.19, .23, .05], 'aile_d5': [.41, .32, .05], 'aile_d6': [.21, .39, .05], 'aile_d7': [.40, .40, .04], 'aile_d8': [.32, .49, .04],
        'aile_g1': [.73, .60, .035], 'aile_g2': [.90, .65, .05], 'aile_g3': [.75, .63, .04], 'aile_g4': [.86, .76, .04], 'crete1': [.52, .10, .03], 'crete2': [.63, .21, .035], 'crete3': [.65, .14, .03], 'crete4': [.76, .24, .03],
        'queue1': [.42, .62, .05], 'queue2': [.30, .56, .045], 'queue3': [.17, .545, .045], 'queue4': [.12, .60, .045], 'queue5': [.17, .68, .04], 'queue6': [.27, .70, .03],
    }, {'ruban': ['machoire', 'langue1', 'langue2', 'langue3'], 'aile_d!': ['cou4', ('aile_d1', 'aile_d2'), ('aile_d3', 'aile_d4'), ('aile_d5', 'aile_d6'), ('aile_d7', 'aile_d8')], 'aile_g!': ['cou2', ('aile_g1', 'aile_g2'), ('aile_g3', 'aile_g4')], 'crete!': ['cou5', ('crete1', 'crete2'), ('crete3', 'crete4')]}),
    'fades_t1': bipede({
        'bassin': [.46, .65, .15], 'taille': [.47, .53, .14], 'cou': [.48, .30, .09], 'tete': [.50, .20, .10], 'crane': [.61, .16, .06],
        'epaule_d': [.27, .40, .08], 'coude_d': [.255, .49, .065], 'main_d': [.39, .50, .05], 'doigts_d': [.42, .52, .04], 'epaule_g': [.66, .39, .06], 'coude_g': [.72, .50, .05], 'main_g': [.675, .43, .045], 'doigts_g': [.665, .41, .04],
        'hanche_d': [.34, .71, .09], 'genou_d': [.27, .775, .08], 'cheville_d': [.25, .88, .055], 'orteil_d': [.225, .925, .04], 'hanche_g': [.60, .73, .09], 'genou_g': [.635, .80, .07], 'cheville_g': [.65, .89, .05], 'orteil_g': [.725, .915, .035],
        'talon': [.29, .575, .022], 'col': [.81, .345, .028], 'pic_h': [.725, .24, .015], 'pic_b': [.885, .53, .012], 'lanterne1': [.365, .585, .015], 'lanterne2': [.365, .71, .055], 'pan1': [.52, .64, .08], 'pan2': [.54, .81, .07], 'capuche1': [.38, .12, .06], 'capuche2': [.24, .23, .04],
        'cape1': [.29, .32, .06], 'cape2': [.20, .42, .05], 'cape3': [.15, .53, .03], 'basque1': [.27, .59, .05], 'basque2': [.19, .70, .04],
    }, None, {'arme!': ['torse', ('talon', 'col'), ('pic_h', 'col'), ('col', 'pic_b')], 'lanterne': ['bassin', 'lanterne1', 'lanterne2'], 'pan': ['bassin', 'pan1', 'pan2'], 'meche': ['tete', 'capuche1', 'capuche2'], 'cape': ['torse', 'cape1', 'cape2', 'cape3'], 'basque': ['bassin', 'basque1', 'basque2']}, cap=40),
    'fades_t3': bipede({
        'bassin': [.57, .48, .065], 'taille': [.585, .405, .055], 'cou': [.605, .20, .04], 'tete': [.65, .13, .045], 'crane': [.62, .07, .045],
        'epaule_d': [.42, .25, .045], 'coude_d': [.335, .265, .035], 'main_d': [.26, .125, .025], 'doigts_d': [.255, .105, .025], 'epaule_g': [.69, .26, .05], 'coude_g': [.645, .32, .04], 'main_g': [.53, .215, .025], 'doigts_g': [.505, .20, .025],
        'hanche_d': [.49, .56, .06], 'genou_d': [.32, .73, .05], 'cheville_d': [.20, .86, .033], 'orteil_d': [.14, .93, .028], 'hanche_g': [.63, .56, .06], 'genou_g': [.76, .62, .05], 'cheville_g': [.80, .86, .033], 'orteil_g': [.89, .92, .025],
        'linge_a': [.245, .11, .025], 'linge_b': [.51, .20, .025], 'linge1': [.24, .13, .03], 'linge2': [.19, .28, .07], 'linge3': [.145, .45, .04], 'jupe1': [.54, .55, .07], 'jupe2': [.48, .72, .10], 'jupe3': [.47, .86, .09], 'jupe_av1': [.72, .62, .055], 'jupe_av2': [.79, .76, .05], 'jupe_ar1': [.40, .62, .06], 'jupe_ar2': [.25, .76, .06],
        'chale1': [.50, .33, .045], 'chale2': [.40, .46, .05], 'chale3': [.22, .60, .045], 'battoir1': [.51, .45, .012], 'battoir2': [.44, .60, .035], 'meche1': [.56, .14, .03], 'meche2': [.46, .165, .02], 'meche3': [.38, .31, .025], 'meche4': [.33, .44, .02],
    }, None, {'arme!': ['torse', ('linge_a', 'linge_b')], 'linge': ['arme', 'linge1', 'linge2', 'linge3'], 'jupe': ['bassin', 'jupe1', 'jupe2', 'jupe3'], 'jupe_av': ['cuisse_g', 'jupe_av1', 'jupe_av2'], 'jupe_ar': ['bassin', 'jupe_ar1', 'jupe_ar2'], 'voile': ['torse', 'chale1', 'chale2', 'chale3'], 'pendant': ['bassin', 'battoir1', 'battoir2'], 'meche': ['tete', 'meche1', 'meche2'], 'meche_b': ['torse', 'meche3', 'meche4']}),
    'fades_t4': bipede({
        'bassin': [.49, .51, .085], 'taille': [.49, .41, .08], 'cou': [.585, .20, .10], 'tete': [.65, .18, .085], 'crane': [.785, .245, .035], 'machoire': [.72, .26, .015], 'menton': [.78, .285, .012],
        'epaule_d': [.42, .21, .075], 'coude_d': [.235, .285, .05], 'main_d': [.185, .52, .04], 'doigts_d': [.18, .63, .05], 'epaule_g': [.65, .32, .05], 'coude_g': [.70, .41, .045], 'main_g': [.80, .53, .035], 'doigts_g': [.82, .62, .05],
        'hanche_d': [.39, .57, .07], 'genou_d': [.34, .69, .055], 'cheville_d': [.24, .85, .045], 'orteil_d': [.225, .92, .04], 'hanche_g': [.61, .56, .07], 'genou_g': [.665, .65, .055], 'cheville_g': [.61, .83, .04], 'orteil_g': [.73, .895, .038],
        'pan1': [.41, .37, .05], 'pan2': [.41, .49, .035], 'pan3': [.36, .39, .03], 'pan4': [.29, .42, .025], 'corde1': [.50, .47, .02], 'corde2': [.495, .62, .022],
    }, None, {'machoire': ['tete', 'machoire', 'menton'], 'pan': ['torse', 'pan1', 'pan2'], 'pan_d': ['torse', 'pan3', 'pan4'], 'corde': ['bassin', 'corde1', 'corde2']}, cap=35),
    'fades_t5': quadrupede({
        'croupe': [.34, .43, .085], 'dos': [.48, .44, .09], 'garrot': [.66, .43, .11], 'cou': [.72, .27, .085], 'tete': [.79, .145, .055], 'museau': [.905, .215, .03],
        'queue1': [.33, .37, .04], 'queue2': [.23, .37, .055], 'queue3': [.16, .50, .075], 'queue4': [.13, .65, .065], 'queue5': [.10, .82, .035],
        'hanche_d': [.32, .52, .07], 'genou_d': [.33, .59, .055], 'jarret_d': [.22, .69, .035], 'cheville_d': [.185, .85, .035], 'griffes_d': [.20, .91, .035], 'hanche_g': [.47, .56, .05], 'genou_g': [.455, .61, .045], 'jarret_g': [.365, .69, .03], 'cheville_g': [.42, .85, .03], 'griffes_g': [.47, .895, .025],
        'epaule_d': [.66, .50, .065], 'coude_d': [.65, .58, .05], 'poignet_d': [.625, .72, .035], 'doigts_d': [.645, .92, .038], 'epaule_g': [.78, .50, .06], 'coude_g': [.80, .54, .045], 'poignet_g': [.90, .55, .035], 'doigts_g': [.78, .72, .03],
        'crin1': [.69, .13, .04], 'crin2': [.62, .25, .04], 'crin3': [.58, .38, .04], 'crin4': [.575, .50, .025], 'crin5': [.68, .28, .035], 'crin6': [.72, .42, .035], 'crin7': [.735, .60, .025],
    }, {'criniere': ['cou2', 'crin1', 'crin2', 'crin3', 'crin4'], 'criniere_b': ['cou', 'crin5', 'crin6', 'crin7']}, leve=.12),
    'fades_t6': cavalier({
        'croupe': [.32, .55, .08], 'dos': [.45, .56, .09], 'garrot': [.62, .52, .09], 'cou': [.70, .40, .07], 'tete': [.775, .31, .045], 'museau': [.84, .44, .03], 'queue1': [.24, .53, .035], 'queue2': [.16, .58, .05], 'queue3': [.15, .68, .045], 'queue4': [.13, .78, .03],
        'hanche_d': [.31, .63, .06], 'genou_d': [.33, .68, .045], 'jarret_d': [.245, .76, .028], 'cheville_d': [.20, .86, .025], 'griffes_d': [.19, .92, .026], 'hanche_g': [.41, .66, .045], 'genou_g': [.43, .70, .035], 'jarret_g': [.375, .755, .025], 'cheville_g': [.39, .865, .02], 'griffes_g': [.435, .90, .022],
        'epaule_d': [.62, .60, .06], 'coude_d': [.61, .66, .045], 'poignet_d': [.585, .76, .03], 'doigts_d': [.555, .93, .028], 'epaule_g': [.71, .62, .055], 'coude_g': [.725, .68, .04], 'poignet_g': [.765, .78, .028], 'doigts_g': [.85, .92, .026],
        'selle': [.48, .42, .065], 'nuque': [.495, .22, .04], 'casque': [.495, .14, .05], 'epaule_cd': [.42, .265, .04], 'coude_cd': [.325, .265, .035], 'main_cd': [.30, .155, .026], 'doigts_cd': [.31, .135, .025], 'epaule_cg': [.54, .29, .035], 'coude_cg': [.575, .35, .03], 'main_cg': [.59, .375, .023], 'doigts_cg': [.605, .385, .02],
        'manche1': [.275, .17, .012], 'manche2': [.37, .105, .01], 'fouet2': [.48, .06, .01], 'fouet3': [.60, .05, .01], 'fouet4': [.71, .09, .01], 'fouet5': [.81, .145, .01], 'fouet6': [.87, .20, .01], 'fouet7': [.895, .255, .015],
        'cuisse_c1': [.49, .43, .04], 'cuisse_c2': [.525, .50, .04], 'cuisse_c3': [.47, .67, .033], 'cape1': [.42, .42, .05], 'cape2': [.33, .53, .08], 'cape3': [.24, .66, .055], 'voile1': [.46, .38, .03], 'voile2': [.37, .44, .035], 'voile3': [.25, .51, .035], 'cor1': [.42, .33, .02], 'cor2': [.31, .335, .03], 'crin1': [.73, .28, .025], 'crin2': [.65, .33, .03], 'crin3': [.60, .45, .025],
    }, None, {'arme!': ['poing_d', ('manche1', 'manche2')], 'fouet': ['arme', 'manche2', 'fouet2', 'fouet3', 'fouet4', 'fouet5', 'fouet6', 'fouet7'], 'etrier!': ['torse', ('cuisse_c1', 'cuisse_c2'), ('cuisse_c2', 'cuisse_c3')], 'cape': ['tronc', 'cape1', 'cape2', 'cape3'], 'voile': ['tronc', 'voile1', 'voile2', 'voile3'], 'sac': ['tronc', 'cor1', 'cor2'], 'criniere': ['cou2', 'crin1', 'crin2', 'crin3']}),
    'fades_t7': quadrupede({
        'croupe': [.20, .59, .10], 'dos': [.34, .62, .14], 'garrot': [.52, .62, .16], 'cou': [.66, .57, .12], 'tete': [.73, .52, .075], 'museau': [.92, .54, .04], 'machoire': [.70, .67, .11], 'menton': [.87, .65, .08],
        'queue1': [.12, .63, .08], 'queue2': [.075, .58, .06], 'queue3': [.13, .49, .06], 'queue4': [.27, .415, .05], 'queue5': [.41, .41, .045], 'queue6': [.485, .47, .04],
        'hanche_d': [.20, .67, .07], 'genou_d': [.155, .72, .06], 'jarret_d': [.125, .78, .045], 'cheville_d': [.13, .83, .04], 'griffes_d': [.14, .87, .045],
        'epaule_d': [.44, .68, .09], 'coude_d': [.40, .77, .06], 'poignet_d': [.455, .86, .05], 'doigts_d': [.51, .92, .05], 'epaule_g': [.80, .76, .06], 'coude_g': [.81, .80, .05], 'poignet_g': [.84, .845, .04], 'doigts_g': [.87, .88, .04],
    }, cap=40),
    'bete_belier': quadrupede({
        'croupe': [.19, .52, .13], 'dos': [.34, .50, .17], 'garrot': [.50, .47, .19], 'cou': [.62, .50, .12], 'tete': [.70, .53, .09], 'museau': [.76, .69, .05],
        'hanche_d': [.14, .62, .08], 'genou_d': [.12, .69, .06], 'jarret_d': [.10, .74, .04], 'cheville_d': [.10, .81, .04], 'griffes_d': [.10, .86, .04], 'hanche_g': [.28, .66, .06], 'genou_g': [.29, .71, .045], 'jarret_g': [.26, .755, .035], 'cheville_g': [.32, .81, .03], 'griffes_g': [.35, .85, .03],
        'epaule_d': [.47, .65, .10], 'coude_d': [.48, .73, .07], 'poignet_d': [.525, .83, .05], 'doigts_d': [.57, .92, .05], 'epaule_g': [.70, .70, .07], 'coude_g': [.72, .75, .055], 'poignet_g': [.79, .82, .045], 'doigts_g': [.83, .89, .045],
        'corne_d1': [.72, .42, .06], 'corne_d2': [.58, .38, .055], 'corne_d3': [.45, .50, .05], 'corne_d4': [.50, .63, .045], 'corne_d5': [.60, .59, .03], 'corne_g1': [.78, .40, .05], 'corne_g2': [.88, .42, .05], 'corne_g3': [.915, .55, .04], 'corne_g4': [.86, .65, .035],
    }, {'cornes!': ['tete', ('corne_d1', 'corne_d2'), ('corne_d2', 'corne_d3'), ('corne_d3', 'corne_d4'), ('corne_d4', 'corne_d5'), ('corne_g1', 'corne_g2'), ('corne_g2', 'corne_g3'), ('corne_g3', 'corne_g4')]}, cap=45),
    'bete_chien': quadrupede({
        'croupe': [.23, .43, .06], 'dos': [.38, .40, .07], 'garrot': [.54, .36, .08], 'cou': [.655, .28, .065], 'tete': [.76, .20, .055], 'museau': [.93, .18, .025], 'machoire': [.80, .25, .015], 'menton': [.92, .225, .012], 'queue1': [.17, .45, .03], 'queue2': [.10, .55, .025], 'queue3': [.06, .66, .018], 'queue4': [.07, .75, .012],
        'hanche_d': [.23, .50, .055], 'genou_d': [.22, .60, .045], 'jarret_d': [.105, .72, .022], 'cheville_d': [.085, .87, .022], 'griffes_d': [.08, .91, .026], 'hanche_g': [.30, .52, .05], 'genou_g': [.335, .61, .04], 'jarret_g': [.265, .72, .022], 'cheville_g': [.36, .855, .02], 'griffes_g': [.41, .875, .02],
        'epaule_d': [.52, .46, .055], 'coude_d': [.425, .59, .035], 'poignet_d': [.585, .635, .028], 'doigts_d': [.53, .74, .03], 'epaule_g': [.58, .50, .05], 'coude_g': [.605, .60, .035], 'poignet_g': [.64, .82, .025], 'doigts_g': [.71, .93, .028],
        'cloche1': [.65, .42, .015], 'cloche2': [.655, .50, .035], 'oreille1': [.72, .22, .025], 'oreille2': [.73, .38, .025], 'oreille3': [.80, .29, .015], 'oreille4': [.825, .38, .018],
    }, {'cloche': ['cou', 'cloche1', 'cloche2'], 'meche': ['tete', 'oreille1', 'oreille2'], 'meche_g': ['tete', 'oreille3', 'oreille4']}, leve=.12),
    'granit_t1_up': bipede({
        'bassin': [.385, .48, .08], 'taille': [.385, .405, .075], 'cou': [.435, .205, .05], 'tete': [.495, .15, .05], 'crane': [.465, .09, .05],
        'epaule_d': [.24, .21, .055], 'coude_d': [.165, .26, .045], 'main_d': [.225, .35, .033], 'doigts_d': [.25, .365, .025], 'epaule_g': [.535, .28, .05], 'coude_g': [.62, .36, .045], 'main_g': [.575, .30, .03], 'doigts_g': [.56, .295, .028],
        'hanche_d': [.31, .55, .065], 'genou_d': [.21, .70, .055], 'cheville_d': [.145, .865, .035], 'orteil_d': [.085, .92, .028], 'hanche_g': [.51, .54, .065], 'genou_g': [.635, .65, .055], 'cheville_g': [.665, .87, .038], 'orteil_g': [.76, .93, .028],
        'talon': [.165, .365, .013], 'col': [.75, .26, .016], 'fer': [.94, .222, .025], 'pan1': [.39, .50, .07], 'pan2': [.39, .69, .06], 'basque1': [.28, .49, .05], 'basque2': [.15, .61, .035],
    }, ['torse', 'talon', 'col', 'fer'], {'pan': ['bassin', 'pan1', 'pan2'], 'basque': ['bassin', 'basque1', 'basque2']}, cap=30),
    'granit_t2_up': bipede({
        'bassin': [.36, .50, .10], 'taille': [.36, .42, .09], 'cou': [.395, .225, .05], 'tete': [.44, .17, .05], 'crane': [.405, .12, .045],
        'epaule_d': [.225, .30, .06], 'coude_d': [.17, .41, .045], 'main_d': [.145, .465, .03], 'doigts_d': [.14, .495, .028], 'epaule_g': [.51, .25, .045], 'coude_g': [.59, .275, .038], 'main_g': [.685, .265, .028], 'doigts_g': [.72, .27, .028],
        'hanche_d': [.30, .58, .07], 'genou_d': [.20, .72, .055], 'cheville_d': [.145, .86, .035], 'orteil_d': [.11, .93, .03], 'hanche_g': [.47, .58, .07], 'genou_g': [.545, .71, .05], 'cheville_g': [.585, .855, .033], 'orteil_g': [.66, .89, .026],
        'masse1': [.525, .405, .016], 'masse2': [.80, .185, .018], 'masse3': [.88, .135, .055], 'masse4': [.93, .09, .02], 'jupe1': [.37, .56, .08], 'jupe2': [.36, .76, .09], 'jupe_ar1': [.24, .56, .05], 'jupe_ar2': [.16, .72, .05], 'jupe_av1': [.51, .57, .05], 'jupe_av2': [.56, .73, .045],
        'cape1': [.53, .35, .04], 'cape2': [.61, .50, .06], 'cape3': [.74, .65, .065], 'cape4': [.84, .74, .035], 'cape_b1': [.59, .37, .03], 'cape_b2': [.72, .48, .05], 'cape_b3': [.84, .57, .05], 'cape_c1': [.18, .52, .045], 'cape_c2': [.07, .66, .035], 'ruban1': [.21, .26, .015], 'ruban2': [.12, .30, .018],
        'clef1': [.285, .47, .015], 'clef2': [.265, .57, .03], 'sceau1': [.445, .49, .015], 'sceau2': [.465, .56, .035], 'sceau3': [.495, .68, .02],
    }, None, {'sceptre!': ['main_g', ('masse1', 'masse2'), ('masse2', 'masse3'), ('masse3', 'masse4')], 'jupe': ['bassin', 'jupe1', 'jupe2'], 'jupe_ar': ['bassin', 'jupe_ar1', 'jupe_ar2'], 'jupe_av': ['bassin', 'jupe_av1', 'jupe_av2'], 'cape': ['torse', 'cape1', 'cape2', 'cape3', 'cape4'], 'cape_b': ['torse', 'cape_b1', 'cape_b2', 'cape_b3'], 'cape_c': ['torse', 'cape_c1', 'cape_c2'], 'ruban': ['torse', 'ruban1', 'ruban2'], 'pendant': ['bassin', 'clef1', 'clef2'], 'pendant_b': ['bassin', 'sceau1', 'sceau2', 'sceau3']}, cap=45),
    'granit_t3_up': bipede({
        'bassin': [.47, .61, .08], 'taille': [.475, .54, .075], 'cou': [.465, .375, .04], 'tete': [.53, .32, .045], 'crane': [.49, .265, .05],
        'epaule_d': [.375, .36, .05], 'coude_d': [.325, .385, .045], 'main_d': [.49, .385, .033], 'doigts_d': [.53, .385, .025], 'epaule_g': [.57, .43, .045], 'coude_g': [.645, .445, .04], 'main_g': [.735, .405, .028], 'doigts_g': [.77, .39, .022],
        'hanche_d': [.41, .66, .065], 'genou_d': [.32, .755, .05], 'cheville_d': [.225, .87, .035], 'orteil_d': [.195, .935, .03], 'hanche_g': [.54, .65, .065], 'genou_g': [.65, .71, .05], 'cheville_g': [.65, .88, .036], 'orteil_g': [.76, .92, .027],
        'talon': [.535, .37, .022], 'col': [.84, .365, .024], 'fer': [.945, .368, .01], 'arc_h': [.755, .28, .012], 'arc_b': [.785, .465, .012], 'carquois1': [.27, .56, .03], 'carquois2': [.29, .73, .026], 'pan1': [.48, .63, .05], 'pan2': [.47, .76, .04], 'pan3': [.41, .70, .04], 'pan4': [.36, .83, .035],
        'cape1': [.37, .45, .05], 'cape2': [.27, .53, .075], 'cape3': [.15, .63, .085], 'cape4': [.09, .70, .05], 'cape5': [.59, .47, .03], 'cape6': [.61, .55, .03],
    }, None, {'arme!': ['torse', ('talon', 'col'), ('col', 'fer'), ('arc_h', 'col'), ('col', 'arc_b')], 'carquois!': ['bassin', ('carquois1', 'carquois2')], 'pan': ['bassin', 'pan1', 'pan2'], 'pan_b': ['bassin', 'pan3', 'pan4'], 'cape': ['torse', 'cape1', 'cape2', 'cape3', 'cape4'], 'cape_g': ['torse', 'cape5', 'cape6']}),
    'granit_t4_up': bipede({
        'bassin': [.46, .50, .06], 'taille': [.47, .43, .055], 'cou': [.525, .265, .045], 'tete': [.565, .205, .045], 'crane': [.54, .15, .045],
        'epaule_d': [.40, .31, .045], 'coude_d': [.31, .33, .038], 'main_d': [.24, .385, .03], 'doigts_d': [.22, .40, .025], 'epaule_g': [.60, .29, .04], 'coude_g': [.685, .315, .038], 'main_g': [.755, .275, .028], 'doigts_g': [.80, .26, .023],
        'hanche_d': [.41, .55, .055], 'genou_d': [.28, .70, .05], 'cheville_d': [.185, .87, .033], 'orteil_d': [.135, .93, .028], 'hanche_g': [.53, .54, .055], 'genou_g': [.70, .64, .05], 'cheville_g': [.72, .86, .033], 'orteil_g': [.805, .92, .026],
        'chas': [.82, .258, .006], 'pointe': [.95, .253, .006], 'fil_d1': [.24, .41, .01], 'fil_d2': [.15, .51, .012], 'fil_d3': [.23, .57, .012], 'fil_g1': [.93, .26, .01], 'fil_g2': [.84, .36, .012], 'fil_g3': [.73, .415, .012],
        'fanion1': [.32, .19, .03], 'fanion2': [.21, .30, .085], 'fanion3': [.11, .48, .06], 'fanion4': [.09, .59, .04], 'jupe1': [.45, .56, .065], 'jupe2': [.42, .72, .085], 'jupe3': [.42, .87, .065], 'jupe_ar1': [.36, .60, .055], 'jupe_ar2': [.26, .73, .08], 'jupe_ar3': [.13, .78, .045], 'jupe_av1': [.67, .62, .05], 'jupe_av2': [.73, .77, .045],
        'cape1': [.39, .42, .035], 'cape2': [.25, .54, .035], 'cape3': [.06, .66, .035], 'voile1': [.47, .19, .03], 'voile2': [.39, .24, .02],
    }, None, {'aiguille!': ['main_g', ('chas', 'pointe')], 'ruban_d': ['main_d', 'fil_d1', 'fil_d2', 'fil_d3'], 'ruban_g': ['aiguille', 'fil_g1', 'fil_g2', 'fil_g3'], 'fanion': ['torse', 'fanion1', 'fanion2', 'fanion3', 'fanion4'], 'jupe': ['bassin', 'jupe1', 'jupe2', 'jupe3'], 'jupe_ar': ['bassin', 'jupe_ar1', 'jupe_ar2', 'jupe_ar3'], 'jupe_av': ['cuisse_g', 'jupe_av1', 'jupe_av2'], 'cape': ['torse', 'cape1', 'cape2', 'cape3'], 'voile': ['tete', 'voile1', 'voile2']}),
    'granit_t5_up': quadrupede({
        'croupe': [.18, .64, .10], 'dos': [.34, .60, .16], 'garrot': [.50, .58, .17], 'cou': [.62, .60, .14], 'tete': [.72, .64, .10], 'museau': [.88, .75, .055], 'machoire': [.70, .78, .035], 'menton': [.80, .86, .03],
        'hanche_d': [.14, .70, .08], 'genou_d': [.12, .75, .06], 'jarret_d': [.10, .79, .045], 'cheville_d': [.095, .84, .04], 'griffes_d': [.09, .88, .045], 'hanche_g': [.37, .77, .05], 'genou_g': [.39, .80, .045], 'jarret_g': [.375, .82, .045], 'cheville_g': [.38, .85, .04], 'griffes_g': [.385, .88, .045],
        'epaule_d': [.42, .66, .10], 'coude_d': [.47, .76, .07], 'poignet_d': [.50, .85, .055], 'doigts_d': [.545, .93, .055], 'epaule_g': [.72, .79, .05], 'coude_g': [.76, .84, .05], 'poignet_g': [.80, .88, .045], 'doigts_g': [.86, .93, .04],
        'bourg1': [.28, .42, .06], 'bourg2': [.52, .36, .08], 'bourg3': [.66, .38, .06],
    }, {'bourg!': ['torse', ('bourg1', 'bourg2'), ('bourg2', 'bourg3')]}, cap=45),
    'granit_t6_up': cavalier({
        'croupe': [.36, .68, .09], 'dos': [.50, .68, .10], 'garrot': [.66, .62, .11], 'cou': [.77, .49, .08], 'tete': [.845, .45, .05], 'museau': [.90, .53, .03], 'queue1': [.26, .62, .05], 'queue2': [.16, .64, .06], 'queue3': [.09, .70, .05], 'queue4': [.03, .73, .03],
        'hanche_d': [.36, .73, .055], 'genou_d': [.35, .775, .045], 'jarret_d': [.24, .815, .033], 'cheville_d': [.22, .88, .035], 'griffes_d': [.27, .935, .032], 'hanche_g': [.45, .74, .045], 'genou_g': [.46, .79, .045], 'jarret_g': [.48, .82, .035], 'cheville_g': [.52, .88, .04], 'griffes_g': [.58, .93, .032],
        'epaule_d': [.66, .70, .06], 'coude_d': [.68, .74, .05], 'poignet_d': [.755, .78, .035], 'doigts_d': [.70, .89, .035], 'epaule_g': [.80, .70, .05], 'coude_g': [.82, .73, .04], 'poignet_g': [.89, .75, .03], 'doigts_g': [.90, .89, .035],
        'selle': [.58, .52, .055], 'nuque': [.60, .375, .045], 'casque': [.625, .33, .04], 'epaule_cd': [.54, .40, .04], 'coude_cd': [.53, .47, .035], 'main_cd': [.595, .50, .025], 'doigts_cd': [.62, .51, .02], 'epaule_cg': [.66, .41, .035], 'coude_cg': [.685, .45, .03], 'main_cg': [.71, .40, .025], 'doigts_cg': [.715, .38, .02],
        'hampe1': [.72, .45, .012], 'hampe2': [.75, .20, .012], 'hampe3': [.765, .08, .02], 'fanion1': [.74, .21, .05], 'fanion2': [.60, .24, .065], 'fanion3': [.45, .27, .055], 'fanion4': [.30, .31, .05], 'fanion5': [.18, .355, .03], 'fanion6': [.48, .33, .03], 'fanion7': [.33, .38, .035], 'fanion8': [.235, .46, .025],
        'cape1': [.52, .42, .045], 'cape2': [.40, .50, .06], 'cape3': [.26, .55, .055], 'housse1': [.38, .64, .06], 'housse2': [.26, .74, .06], 'housse3': [.65, .66, .045], 'housse4': [.57, .79, .04], 'cuisse_c1': [.53, .55, .04], 'cuisse_c2': [.555, .60, .035], 'cuisse_c3': [.525, .73, .03],
    }, ['tronc', 'hampe1', 'hampe2', 'hampe3'], {'fanion': ['arme', 'fanion1', 'fanion2', 'fanion3', 'fanion4', 'fanion5'], 'fanion_b': ['fanion2', 'fanion6', 'fanion7', 'fanion8'], 'etrier!': ['torse', ('cuisse_c1', 'cuisse_c2'), ('cuisse_c2', 'cuisse_c3')], 'cape': ['tronc', 'cape1', 'cape2', 'cape3'], 'basque': ['bassin', 'housse1', 'housse2'], 'basque_b': ['torse', 'housse3', 'housse4']}, leve=.12),
    'granit_t7_up': quadrupede({
        'croupe': [.37, .68, .075], 'dos': [.46, .64, .09], 'garrot': [.55, .60, .10], 'cou': [.59, .49, .09], 'tete': [.66, .41, .06], 'museau': [.755, .425, .028], 'machoire': [.69, .46, .016], 'menton': [.725, .49, .013],
        'queue1': [.30, .66, .04], 'queue2': [.18, .65, .045], 'queue3': [.09, .71, .04], 'queue4': [.14, .80, .04], 'queue5': [.28, .82, .035], 'queue6': [.37, .86, .035], 'queue7': [.30, .89, .02],
        'hanche_d': [.35, .71, .065], 'genou_d': [.285, .77, .05], 'jarret_d': [.19, .78, .03], 'cheville_d': [.165, .86, .03], 'griffes_d': [.175, .915, .035], 'hanche_g': [.52, .72, .05], 'genou_g': [.59, .785, .04], 'jarret_g': [.51, .82, .025], 'cheville_g': [.525, .87, .025], 'griffes_g': [.53, .91, .025],
        'epaule_d': [.48, .66, .06], 'coude_d': [.465, .73, .05], 'poignet_d': [.575, .84, .045], 'doigts_d': [.62, .92, .05], 'epaule_g': [.71, .65, .05], 'coude_g': [.745, .66, .045], 'poignet_g': [.82, .645, .035], 'doigts_g': [.90, .64, .06],
        'aile_d1': [.47, .50, .05], 'aile_d2': [.39, .38, .05], 'aile_d3': [.42, .56, .06], 'aile_d4': [.22, .56, .06], 'aile_d5': [.43, .24, .05], 'aile_d6': [.36, .40, .07], 'aile_d7': [.12, .46, .08], 'aile_d8': [.22, .21, .07], 'aile_d9': [.08, .30, .08],
        'aile_g1': [.73, .47, .04], 'aile_g2': [.70, .32, .045], 'aile_g3': [.78, .45, .05], 'aile_g4': [.80, .55, .05], 'aile_g5': [.68, .23, .045], 'aile_g6': [.76, .32, .06], 'aile_g7': [.90, .42, .06], 'aile_g8': [.72, .21, .04], 'aile_g9': [.87, .22, .05],
    }, {'aile_d!': ['torse', ('aile_d1', 'aile_d2'), ('aile_d3', 'aile_d4')], 'aile_d2!': ['aile_d', ('aile_d2', 'aile_d5'), ('aile_d6', 'aile_d7')], 'aile_d3!': ['aile_d2', ('aile_d5', 'aile_d8'), ('aile_d8', 'aile_d9')], 'aile_g!': ['torse', ('aile_g1', 'aile_g2'), ('aile_g3', 'aile_g4')], 'aile_g2!': ['aile_g', ('aile_g2', 'aile_g5'), ('aile_g6', 'aile_g7'), ('aile_g8', 'aile_g9')]}, cap=35),
    'ermitage_t1_up': bipede({
        'bassin': [.42, .50, .085], 'taille': [.42, .42, .08], 'cou': [.46, .21, .05], 'tete': [.53, .15, .045], 'crane': [.50, .08, .05],
        'epaule_d': [.29, .25, .065], 'coude_d': [.26, .40, .055], 'main_d': [.33, .48, .035], 'doigts_d': [.36, .495, .028], 'epaule_g': [.56, .25, .055], 'coude_g': [.66, .35, .05], 'main_g': [.615, .33, .03], 'doigts_g': [.60, .32, .028],
        'hanche_d': [.33, .57, .065], 'genou_d': [.20, .73, .055], 'cheville_d': [.11, .86, .03], 'orteil_d': [.085, .91, .025], 'hanche_g': [.50, .56, .065], 'genou_g': [.62, .66, .055], 'cheville_g': [.60, .87, .03], 'orteil_g': [.69, .93, .022],
        'talon': [.065, .665, .014], 'col': [.75, .25, .016], 'fer': [.94, .105, .022], 'jupe1': [.40, .56, .075], 'jupe2': [.37, .70, .09], 'jupe3': [.36, .82, .065], 'jupe_av1': [.61, .64, .05], 'jupe_av2': [.645, .78, .04], 'jupe_ar1': [.28, .62, .055], 'jupe_ar2': [.14, .77, .055],
        'manche1': [.65, .39, .035], 'manche2': [.64, .48, .03], 'manche3': [.24, .42, .035], 'manche4': [.21, .49, .03], 'hotte1': [.26, .20, .05], 'hotte2': [.23, .27, .05], 'hotte3': [.16, .33, .05], 'hotte4': [.18, .40, .045], 'sac1': [.24, .52, .03], 'sac2': [.26, .60, .05], 'cordon1': [.41, .45, .015], 'cordon2': [.41, .60, .02], 'cordon3': [.37, .73, .015],
        'ruban_a1': [.755, .25, .012], 'ruban_a2': [.755, .42, .014], 'ruban_a3': [.76, .55, .014], 'ruban_b1': [.86, .19, .012], 'ruban_b2': [.87, .26, .02], 'ruban_b3': [.92, .32, .012],
    }, ['torse', 'talon', 'col', 'fer'], {'jupe': ['bassin', 'jupe1', 'jupe2', 'jupe3'], 'jupe_av': ['cuisse_g', 'jupe_av1', 'jupe_av2'], 'jupe_ar': ['bassin', 'jupe_ar1', 'jupe_ar2'], 'manche_g': ['avant_g', 'manche1', 'manche2'], 'manche_d': ['avant_d', 'manche3', 'manche4'], 'hotte!': ['torse', ('hotte1', 'hotte2'), ('hotte3', 'hotte4')], 'sac': ['bassin', 'sac1', 'sac2'], 'corde': ['bassin', 'cordon1', 'cordon2', 'cordon3'], 'ruban_a': ['arme', 'ruban_a1', 'ruban_a2', 'ruban_a3'], 'ruban_b': ['arme', 'ruban_b1', 'ruban_b2', 'ruban_b3']}, cap=35),
    'ermitage_t2_up': oiseau({
        'croupe': [.45, .66, .08], 'dos': [.48, .56, .11], 'gorge': [.50, .46, .10], 'tete': [.54, .38, .09], 'bec': [.60, .43, .04], 'queue1': [.42, .70, .055], 'queue2': [.36, .79, .065], 'queue3': [.27, .86, .05],
        'hanche_d': [.47, .70, .07], 'genou_d': [.49, .76, .05], 'cheville_d': [.555, .84, .03], 'griffes_d': [.62, .90, .055], 'hanche_g': [.63, .58, .065], 'genou_g': [.68, .64, .05], 'cheville_g': [.71, .67, .035], 'griffes_g': [.765, .71, .05],
        'aile_d1': [.42, .46, .045], 'aile_d2': [.32, .42, .05], 'aile_d3': [.36, .50, .05], 'aile_d4': [.26, .52, .05], 'aile_d5': [.30, .30, .05], 'aile_d6': [.28, .42, .07], 'aile_d7': [.14, .40, .07], 'aile_d8': [.10, .80, .06], 'aile_d9': [.10, .12, .08], 'aile_d10': [.22, .32, .06], 'aile_d11': [.07, .26, .06],
        'aile_g1': [.62, .43, .035], 'aile_g2': [.67, .40, .04], 'aile_g3': [.67, .50, .04], 'aile_g4': [.78, .68, .045], 'aile_g5': [.66, .28, .045], 'aile_g6': [.72, .38, .06], 'aile_g7': [.84, .36, .06], 'aile_g8': [.70, .26, .06], 'aile_g9': [.85, .12, .06], 'aile_g10': [.87, .80, .04],
        'ruban_a1': [.78, .47, .015], 'ruban_a2': [.88, .50, .025], 'ruban_a3': [.94, .58, .015], 'ruban_b1': [.79, .50, .015], 'ruban_b2': [.87, .57, .02], 'ruban_b3': [.92, .67, .018], 'chaine1': [.33, .57, .015], 'chaine2': [.29, .73, .015], 'chaine3': [.33, .91, .02], 'joyau1': [.575, .50, .03], 'joyau2': [.575, .59, .03], 'joyau3': [.575, .71, .015],
    }, {'aile_d!': ['torse', ('aile_d1', 'aile_d2'), ('aile_d3', 'aile_d4')], 'aile_d2!': ['aile_d', ('aile_d2', 'aile_d5'), ('aile_d6', 'aile_d7'), ('aile_d4', 'aile_d8')], 'aile_d3!': ['aile_d2', ('aile_d5', 'aile_d9'), ('aile_d10', 'aile_d11')], 'aile_g!': ['torse', ('aile_g1', 'aile_g2'), ('aile_g3', 'aile_g4')], 'aile_g2!': ['aile_g', ('aile_g2', 'aile_g5'), ('aile_g6', 'aile_g7'), ('aile_g8', 'aile_g9'), ('aile_g4', 'aile_g10')],
        'ruban_a': ['aile_g', 'ruban_a1', 'ruban_a2', 'ruban_a3'], 'ruban_b': ['aile_g', 'ruban_b1', 'ruban_b2', 'ruban_b3'], 'corde': ['aile_d', 'chaine1', 'chaine2', 'chaine3'], 'pendant': ['torse', 'joyau1', 'joyau2', 'joyau3']}, cap=45),
    'ermitage_t3_up': quadrupede({
        'croupe': [.34, .55, .09], 'dos': [.47, .51, .11], 'garrot': [.60, .51, .13], 'cou': [.70, .53, .11], 'tete': [.79, .57, .075], 'museau': [.86, .635, .035], 'machoire': [.76, .63, .02], 'menton': [.81, .68, .018], 'queue1': [.25, .60, .05], 'queue2': [.17, .66, .06], 'queue3': [.11, .77, .05],
        'hanche_d': [.34, .61, .075], 'genou_d': [.33, .68, .05], 'jarret_d': [.215, .74, .03], 'cheville_d': [.185, .85, .03], 'griffes_d': [.17, .89, .032], 'hanche_g': [.42, .64, .05], 'genou_g': [.42, .71, .035], 'jarret_g': [.355, .745, .025], 'cheville_g': [.40, .83, .025], 'griffes_g': [.45, .86, .025],
        'epaule_d': [.52, .62, .07], 'coude_d': [.50, .71, .05], 'poignet_d': [.565, .83, .04], 'doigts_d': [.61, .92, .042], 'epaule_g': [.71, .68, .055], 'coude_g': [.74, .73, .045], 'poignet_g': [.83, .85, .035], 'doigts_g': [.90, .915, .038],
        'feu1': [.50, .41, .03], 'feu2': [.36, .375, .035], 'feu3': [.24, .29, .035], 'feu4': [.36, .46, .025], 'feu5': [.25, .425, .025], 'feu6': [.18, .395, .02], 'feu7': [.22, .55, .035], 'feu8': [.13, .56, .035], 'feu9': [.07, .60, .025], 'feu10': [.57, .38, .025], 'feu11': [.49, .31, .025],
    }, {'flamme': ['torse', 'feu1', 'feu2', 'feu3'], 'flamme_b': ['bassin', 'feu4', 'feu5', 'feu6'], 'flamme_c': ['queue', 'feu7', 'feu8', 'feu9'], 'flamme_d': ['torse', 'feu10', 'feu11']}, cap=30),
    'ermitage_t4_up': bipede({
        'bassin': [.45, .58, .08], 'taille': [.45, .52, .07], 'cou': [.47, .36, .045], 'tete': [.50, .31, .045], 'crane': [.48, .265, .045],
        'epaule_d': [.40, .42, .05], 'coude_d': [.325, .38, .042], 'main_d': [.465, .385, .03], 'doigts_d': [.505, .385, .02], 'epaule_g': [.57, .42, .045], 'coude_g': [.67, .425, .038], 'main_g': [.76, .44, .028], 'doigts_g': [.785, .43, .024],
        'hanche_d': [.38, .64, .065], 'genou_d': [.30, .71, .05], 'cheville_d': [.235, .83, .035], 'orteil_d': [.17, .875, .028], 'hanche_g': [.54, .65, .065], 'genou_g': [.635, .71, .05], 'cheville_g': [.715, .87, .035], 'orteil_g': [.76, .93, .03],
        'arc1': [.65, .165, .018], 'arc2': [.73, .24, .018], 'arc3': [.775, .35, .02], 'arc4': [.765, .50, .02], 'arc5': [.71, .61, .018], 'arc6': [.625, .67, .018], 'empenne': [.51, .387, .008], 'pointe': [.945, .43, .012], 'corde_h': [.67, .205, .008], 'corde_b': [.65, .635, .008],
        'carquois1': [.37, .35, .035], 'carquois2': [.37, .27, .035], 'cape1': [.32, .45, .05], 'cape2': [.24, .55, .065], 'cape3': [.10, .61, .05], 'cape4': [.33, .59, .05], 'cape5': [.24, .70, .06], 'cape6': [.18, .78, .04], 'cape7': [.66, .50, .045], 'cape8': [.77, .60, .065], 'cape9': [.90, .70, .045], 'cape10': [.66, .62, .05], 'cape11': [.70, .73, .055], 'cape12': [.45, .73, .05], 'cape13': [.41, .82, .045], 'pan1': [.44, .57, .04], 'pan2': [.435, .66, .03],
    }, None, {'arc!': ['main_g', ('arc1', 'arc2'), ('arc2', 'arc3'), ('arc3', 'arc4'), ('arc4', 'arc5'), ('arc5', 'arc6')], 'fleche!': ['main_d', ('empenne', 'pointe')], 'carquois!': ['torse', ('carquois1', 'carquois2')], 'cape': ['torse', 'cape1', 'cape2', 'cape3'], 'cape_b': ['torse', 'cape4', 'cape5', 'cape6'], 'cape_g': ['torse', 'cape7', 'cape8', 'cape9'], 'cape_f': ['torse', 'cape10', 'cape11'], 'cape_c': ['bassin', 'cape12', 'cape13'], 'pan': ['bassin', 'pan1', 'pan2']},
        cordes=[('arc', 'corde_h', 'main_d', 'doigts_d'), ('arc', 'corde_b', 'main_d', 'doigts_d')]),
    'ermitage_t5_up': quadrupede({
        'croupe': [.28, .57, .08], 'dos': [.42, .555, .09], 'garrot': [.57, .53, .10], 'cou': [.66, .42, .08], 'tete': [.685, .285, .05], 'museau': [.775, .325, .03], 'queue1': [.22, .57, .035], 'queue2': [.14, .58, .03],
        'hanche_d': [.30, .60, .07], 'genou_d': [.29, .66, .05], 'jarret_d': [.185, .70, .03], 'cheville_d': [.145, .85, .024], 'griffes_d': [.13, .92, .03], 'hanche_g': [.37, .63, .05], 'genou_g': [.40, .695, .038], 'jarret_g': [.32, .73, .026], 'cheville_g': [.41, .85, .022], 'griffes_g': [.465, .90, .024],
        'epaule_d': [.60, .58, .06], 'coude_d': [.61, .65, .045], 'poignet_d': [.67, .77, .03], 'doigts_d': [.74, .93, .032], 'epaule_g': [.74, .60, .055], 'coude_g': [.76, .63, .04], 'poignet_g': [.83, .68, .028], 'doigts_g': [.74, .84, .03],
        'bois1': [.655, .245, .02], 'bois2': [.50, .22, .035], 'bois3': [.38, .16, .035], 'bois4': [.42, .08, .035], 'bois5': [.55, .10, .04], 'bois6': [.70, .24, .02], 'bois7': [.77, .15, .035], 'bois8': [.73, .08, .035], 'bois9': [.82, .07, .035], 'bois10': [.88, .17, .035],
        'tapis1': [.47, .55, .045], 'tapis2': [.43, .72, .04], 'feu1': [.55, .41, .02], 'feu2': [.45, .42, .035], 'feu3': [.39, .45, .025], 'feu4': [.66, .20, .05], 'feu5': [.66, .12, .04], 'joyau1': [.755, .57, .02], 'joyau2': [.77, .72, .02],
    }, {'bois!': ['tete', ('bois1', 'bois2'), ('bois2', 'bois3'), ('bois2', 'bois4'), ('bois2', 'bois5'), ('bois6', 'bois7'), ('bois7', 'bois8'), ('bois7', 'bois9'), ('bois7', 'bois10')], 'basque': ['torse', 'tapis1', 'tapis2'], 'flamme': ['torse', 'feu1', 'feu2', 'feu3'], 'flamme_b': ['tete', 'feu4', 'feu5'], 'pendant': ['torse', 'joyau1', 'joyau2']}, cap=30, leve=.12),
    'ermitage_t6_up': bipede({
        'bassin': [.47, .55, .10], 'taille': [.48, .47, .11], 'cou': [.53, .33, .08], 'tete': [.565, .30, .055], 'crane': [.575, .23, .04],
        'epaule_d': [.31, .34, .09], 'coude_d': [.19, .43, .085], 'main_d': [.16, .56, .08], 'doigts_d': [.17, .64, .06], 'epaule_g': [.64, .42, .065], 'coude_g': [.79, .45, .06], 'main_g': [.82, .31, .05], 'doigts_g': [.835, .23, .055],
        'hanche_d': [.37, .61, .085], 'genou_d': [.34, .70, .075], 'cheville_d': [.24, .83, .08], 'orteil_d': [.21, .90, .055], 'hanche_g': [.59, .62, .075], 'genou_g': [.72, .67, .06], 'cheville_g': [.67, .81, .07], 'orteil_g': [.72, .88, .05],
        'roc1': [.72, .17, .11], 'roc2': [.82, .13, .10], 'pan1': [.49, .61, .055], 'pan2': [.49, .73, .045],
    }, None, {'roc!': ['main_g', ('roc1', 'roc2')], 'pan': ['bassin', 'pan1', 'pan2']}, cap=40),
    'ermitage_t7_up': quadrupede({
        'croupe': [.38, .76, .09], 'dos': [.46, .72, .10], 'garrot': [.55, .68, .10], 'cou1': [.575, .57, .07], 'cou2': [.50, .47, .065], 'cou3': [.50, .38, .055], 'tete': [.59, .365, .05], 'museau': [.71, .405, .03], 'machoire': [.635, .45, .018], 'menton': [.655, .52, .012],
        'queue1': [.32, .77, .05], 'queue2': [.20, .70, .05], 'queue3': [.22, .61, .045], 'queue4': [.34, .575, .04],
        'hanche_d': [.34, .75, .065], 'genou_d': [.355, .80, .05], 'jarret_d': [.25, .81, .035], 'cheville_d': [.25, .86, .03], 'griffes_d': [.26, .905, .035],
        'epaule_d': [.47, .65, .055], 'coude_d': [.36, .69, .045], 'poignet_d': [.45, .84, .035], 'doigts_d': [.49, .91, .05], 'epaule_g': [.57, .74, .05], 'coude_g': [.60, .78, .04], 'poignet_g': [.67, .86, .03], 'doigts_g': [.73, .905, .045],
        'qb1': [.52, .83, .035], 'qb2': [.66, .775, .035], 'qb3': [.74, .83, .03], 'qb4': [.62, .865, .02],
        'aile_d1': [.46, .60, .045], 'aile_d2': [.33, .43, .045], 'aile_d3': [.50, .17, .045], 'aile_d4': [.28, .42, .06], 'aile_d5': [.18, .55, .06], 'aile_d6': [.16, .30, .06], 'aile_d7': [.05, .58, .05], 'aile_d8': [.14, .56, .04], 'aile_d9': [.13, .74, .035],
        'aile_g1': [.65, .62, .05], 'aile_g2': [.76, .46, .055], 'aile_g3': [.80, .25, .045], 'aile_g4': [.83, .36, .055], 'aile_g5': [.90, .58, .055], 'aile_g6': [.86, .66, .045], 'aile_g7': [.77, .80, .04], 'feu1': [.69, .475, .02], 'feu2': [.78, .52, .05], 'feu3': [.77, .68, .05],
    }, {'queue_b': ['bassin', 'qb1', 'qb2', 'qb3', 'qb4'], 'aile_d!': ['torse', ('aile_d1', 'aile_d2')], 'aile_d2!': ['aile_d', ('aile_d2', 'aile_d3'), ('aile_d4', 'aile_d5')], 'aile_d3!': ['aile_d2', ('aile_d3', 'aile_d6'), ('aile_d6', 'aile_d7'), ('aile_d8', 'aile_d9')], 'aile_g!': ['torse', ('aile_g1', 'aile_g2')], 'aile_g2!': ['aile_g', ('aile_g2', 'aile_g3'), ('aile_g4', 'aile_g5'), ('aile_g6', 'aile_g7')], 'flamme': ['tete', 'feu1', 'feu2', 'feu3']}, cap=35, leve=.12),
    'fades_t1_up': bipede({
        'bassin': [.53, .65, .14], 'taille': [.54, .555, .13], 'cou': [.52, .34, .10], 'tete': [.55, .24, .09], 'crane': [.67, .22, .05],
        'epaule_d': [.28, .42, .08], 'coude_d': [.25, .51, .075], 'main_d': [.36, .56, .07], 'doigts_d': [.41, .62, .05], 'epaule_g': [.72, .45, .06], 'coude_g': [.79, .51, .06], 'main_g': [.83, .56, .05], 'doigts_g': [.86, .66, .05],
        'hanche_d': [.40, .72, .08], 'genou_d': [.34, .79, .07], 'cheville_d': [.27, .87, .05], 'orteil_d': [.24, .92, .04], 'hanche_g': [.66, .72, .08], 'genou_g': [.73, .79, .06], 'cheville_g': [.71, .88, .045], 'orteil_g': [.79, .91, .035],
        'chandelle1': [.56, .16, .045], 'chandelle2': [.58, .08, .025], 'lanterne1': [.51, .54, .015], 'lanterne2': [.505, .68, .045], 'pan1': [.59, .63, .07], 'pan2': [.60, .79, .06],
        'cape1': [.22, .36, .07], 'cape2': [.14, .55, .065], 'cape3': [.13, .74, .075], 'cape4': [.11, .86, .05], 'cape5': [.30, .60, .05], 'cape6': [.31, .72, .05], 'cape7': [.76, .40, .04], 'cape8': [.80, .68, .05], 'cape9': [.89, .84, .045],
    }, None, {'chandelle!': ['tete', ('chandelle1', 'chandelle2')], 'lanterne': ['bassin', 'lanterne1', 'lanterne2'], 'pan': ['bassin', 'pan1', 'pan2'], 'cape': ['torse', 'cape1', 'cape2', 'cape3', 'cape4'], 'cape_b': ['torse', 'cape5', 'cape6'], 'cape_g': ['torse', 'cape7', 'cape8', 'cape9']}, cap=40),
    'fades_t2_up': bipede({
        'bassin': [.50, .74, .14], 'taille': [.56, .62, .17], 'cou': [.58, .42, .10], 'tete': [.60, .30, .10], 'crane': [.53, .15, .08],
        'epaule_d': [.27, .44, .08], 'coude_d': [.20, .50, .07], 'main_d': [.28, .52, .05], 'doigts_d': [.34, .51, .06], 'epaule_g': [.74, .42, .055], 'coude_g': [.77, .46, .045], 'main_g': [.84, .41, .05], 'doigts_g': [.88, .39, .055],
        'hanche_d': [.30, .69, .08], 'genou_d': [.27, .72, .07], 'cheville_d': [.23, .84, .05], 'orteil_d': [.21, .905, .055], 'hanche_g': [.66, .74, .07], 'genou_g': [.73, .755, .055], 'cheville_g': [.67, .82, .045], 'orteil_g': [.79, .86, .038],
        'enclume1': [.08, .16, .05], 'enclume2': [.78, .10, .04], 'enclume3': [.18, .20, .05], 'enclume4': [.13, .34, .045], 'bonnet1': [.47, .12, .05], 'bonnet2': [.36, .17, .04], 'bonnet3': [.28, .28, .035], 'tresse1': [.22, .35, .04], 'tresse2': [.11, .48, .04], 'tresse3': [.08, .62, .035], 'tresse4': [.08, .79, .045], 'grelot1': [.665, .54, .025], 'grelot2': [.68, .63, .04], 'pan1': [.42, .67, .05], 'pan2': [.42, .81, .045],
    }, None, {'enclume!': ['torse', ('enclume1', 'enclume2'), ('enclume3', 'enclume4')], 'meche': ['tete', 'bonnet1', 'bonnet2', 'bonnet3'], 'meche_b': ['torse', 'tresse1', 'tresse2', 'tresse3', 'tresse4'], 'pendant': ['torse', 'grelot1', 'grelot2'], 'pan': ['bassin', 'pan1', 'pan2']}, cap=35),
    'fades_t3_up': bipede({
        'bassin': [.58, .51, .065], 'taille': [.595, .445, .055], 'cou': [.615, .26, .04], 'tete': [.65, .19, .045], 'crane': [.61, .15, .045],
        'epaule_d': [.48, .29, .045], 'coude_d': [.41, .31, .038], 'main_d': [.35, .225, .028], 'doigts_d': [.335, .205, .028], 'epaule_g': [.70, .33, .04], 'coude_g': [.755, .43, .04], 'main_g': [.81, .50, .028], 'doigts_g': [.825, .53, .025],
        'hanche_d': [.51, .58, .06], 'genou_d': [.36, .73, .05], 'cheville_d': [.22, .86, .033], 'orteil_d': [.185, .935, .028], 'hanche_g': [.63, .58, .06], 'genou_g': [.70, .68, .05], 'cheville_g': [.745, .86, .033], 'orteil_g': [.835, .925, .026],
        'manche1': [.28, .305, .015], 'manche2': [.37, .185, .015], 'pale1': [.39, .155, .045], 'pale2': [.48, .08, .045], 'linge1': [.82, .54, .035], 'linge2': [.83, .66, .05], 'linge3': [.845, .77, .03], 'jupe1': [.54, .58, .065], 'jupe2': [.48, .74, .10], 'jupe3': [.46, .86, .07], 'jupe_av1': [.69, .62, .045], 'jupe_av2': [.74, .76, .045], 'jupe_ar1': [.40, .64, .06], 'jupe_ar2': [.22, .76, .06],
        'chale1': [.50, .38, .045], 'chale2': [.35, .45, .055], 'chale3': [.18, .50, .045], 'chale4': [.40, .47, .045], 'chale5': [.25, .57, .05], 'chale6': [.13, .65, .035], 'meche1': [.57, .20, .025], 'meche2': [.48, .24, .02], 'seau1': [.50, .47, .015], 'seau2': [.47, .56, .05], 'savon1': [.565, .48, .012], 'savon2': [.56, .57, .028],
    }, None, {'battoir!': ['main_d', ('manche1', 'manche2'), ('pale1', 'pale2')], 'linge': ['main_g', 'linge1', 'linge2', 'linge3'], 'jupe': ['bassin', 'jupe1', 'jupe2', 'jupe3'], 'jupe_av': ['cuisse_g', 'jupe_av1', 'jupe_av2'], 'jupe_ar': ['bassin', 'jupe_ar1', 'jupe_ar2'], 'voile': ['torse', 'chale1', 'chale2', 'chale3'], 'voile_b': ['torse', 'chale4', 'chale5', 'chale6'], 'meche': ['tete', 'meche1', 'meche2'], 'pendant': ['bassin', 'seau1', 'seau2'], 'pendant_b': ['bassin', 'savon1', 'savon2']}),
    'fades_t4_up': bipede({
        'bassin': [.50, .55, .085], 'taille': [.50, .45, .08], 'cou': [.58, .20, .10], 'tete': [.65, .15, .085], 'crane': [.77, .215, .035], 'machoire': [.72, .225, .013], 'menton': [.77, .242, .012],
        'epaule_d': [.40, .24, .075], 'coude_d': [.22, .32, .055], 'main_d': [.205, .52, .04], 'doigts_d': [.20, .62, .05], 'epaule_g': [.68, .32, .05], 'coude_g': [.69, .42, .045], 'main_g': [.80, .55, .035], 'doigts_g': [.82, .65, .05],
        'hanche_d': [.40, .61, .075], 'genou_d': [.33, .70, .06], 'cheville_d': [.255, .86, .045], 'orteil_d': [.265, .92, .04], 'hanche_g': [.60, .60, .07], 'genou_g': [.66, .68, .055], 'cheville_g': [.595, .80, .04], 'orteil_g': [.74, .90, .035],
        'pan1': [.42, .43, .04], 'pan2': [.35, .58, .04], 'pan3': [.20, .72, .04], 'pan4': [.15, .85, .025], 'pan5': [.50, .67, .03], 'pan6': [.43, .79, .035], 'sabot1': [.46, .49, .012], 'sabot2': [.45, .60, .04], 'sabot3': [.54, .49, .012], 'sabot4': [.565, .60, .04], 'corde1': [.50, .49, .012], 'corde2': [.50, .62, .015], 'chaine1': [.62, .29, .015], 'chaine2': [.62, .365, .015],
    }, None, {'machoire': ['tete', 'machoire', 'menton'], 'pan': ['torse', 'pan1', 'pan2', 'pan3', 'pan4'], 'pan_b': ['bassin', 'pan5', 'pan6'], 'pendant': ['bassin', 'sabot1', 'sabot2'], 'pendant_b': ['bassin', 'sabot3', 'sabot4'], 'corde': ['bassin', 'corde1', 'corde2'], 'pendant_c': ['cou', 'chaine1', 'chaine2']}, cap=35),
    'fades_t5_up': quadrupede({
        'croupe': [.35, .43, .085], 'dos': [.48, .44, .09], 'garrot': [.67, .43, .11], 'cou': [.74, .27, .085], 'tete': [.80, .145, .055], 'museau': [.92, .215, .03], 'queue1': [.34, .34, .03], 'queue2': [.29, .26, .05], 'queue3': [.19, .30, .06], 'queue4': [.16, .45, .065], 'queue5': [.14, .60, .06], 'queue6': [.12, .76, .04],
        'hanche_d': [.32, .52, .07], 'genou_d': [.32, .60, .055], 'jarret_d': [.225, .685, .035], 'cheville_d': [.19, .85, .035], 'griffes_d': [.21, .905, .035], 'hanche_g': [.42, .58, .05], 'genou_g': [.43, .64, .045], 'jarret_g': [.375, .69, .03], 'cheville_g': [.42, .84, .03], 'griffes_g': [.48, .88, .025],
        'epaule_d': [.68, .52, .065], 'coude_d': [.67, .60, .05], 'poignet_d': [.65, .73, .035], 'doigts_d': [.66, .92, .038], 'epaule_g': [.78, .54, .055], 'coude_g': [.79, .62, .045], 'poignet_g': [.815, .72, .032], 'doigts_g': [.90, .89, .033],
        'housse1': [.50, .55, .045], 'housse2': [.51, .71, .035], 'housse3': [.86, .52, .035], 'housse4': [.865, .65, .025], 'housse5': [.28, .53, .035], 'housse6': [.23, .63, .025], 'crin1': [.69, .12, .04], 'crin2': [.62, .22, .04], 'crin3': [.57, .33, .035], 'crin4': [.68, .28, .035], 'crin5': [.63, .40, .035], 'crin6': [.615, .58, .025], 'corne1': [.77, .08, .025], 'corne2': [.69, .075, .025],
    }, {'basque': ['torse', 'housse1', 'housse2'], 'basque_b': ['torse', 'housse3', 'housse4'], 'basque_c': ['bassin', 'housse5', 'housse6'], 'criniere': ['cou2', 'crin1', 'crin2', 'crin3'], 'criniere_b': ['cou', 'crin4', 'crin5', 'crin6'], 'cornes!': ['tete', ('corne1', 'corne2')]}),
    'fades_t6_up': cavalier({
        'croupe': [.31, .66, .08], 'dos': [.46, .64, .10], 'garrot': [.64, .58, .10], 'cou': [.72, .44, .08], 'tete': [.80, .31, .05], 'museau': [.865, .395, .032], 'queue1': [.22, .63, .035], 'queue2': [.17, .70, .05], 'queue3': [.15, .78, .05], 'queue4': [.12, .86, .035],
        'hanche_d': [.32, .72, .055], 'genou_d': [.32, .755, .04], 'jarret_d': [.235, .795, .03], 'cheville_d': [.21, .87, .035], 'griffes_d': [.205, .915, .033], 'hanche_g': [.38, .76, .04], 'genou_g': [.40, .79, .035], 'jarret_g': [.37, .82, .03], 'cheville_g': [.40, .865, .03], 'griffes_g': [.455, .895, .025],
        'epaule_d': [.64, .65, .06], 'coude_d': [.635, .70, .045], 'poignet_d': [.61, .775, .032], 'doigts_d': [.605, .92, .036], 'epaule_g': [.73, .64, .05], 'coude_g': [.735, .70, .04], 'poignet_g': [.745, .78, .03], 'doigts_g': [.79, .905, .03],
        'selle': [.49, .45, .06], 'nuque': [.49, .245, .04], 'casque': [.48, .17, .05], 'epaule_cd': [.41, .29, .04], 'coude_cd': [.335, .255, .035], 'main_cd': [.275, .165, .026], 'doigts_cd': [.285, .145, .025], 'epaule_cg': [.545, .30, .035], 'coude_cg': [.58, .35, .03], 'main_cg': [.595, .375, .023], 'doigts_cg': [.61, .385, .02],
        'pommeau': [.23, .16, .016], 'garde': [.32, .14, .014], 'lame': [.80, .05, .012], 'garde1': [.315, .105, .012], 'garde2': [.325, .185, .012], 'cuisse_c1': [.505, .47, .04], 'cuisse_c2': [.535, .53, .035], 'cuisse_c3': [.505, .68, .033],
        'cape1': [.36, .32, .055], 'cape2': [.22, .42, .08], 'cape3': [.10, .50, .065], 'cape4': [.07, .66, .05], 'cape5': [.44, .46, .05], 'cape6': [.35, .60, .065], 'cape7': [.27, .69, .055], 'cor1': [.47, .36, .025], 'cor2': [.35, .43, .04], 'cor3': [.24, .48, .04], 'crin1': [.76, .28, .025], 'crin2': [.67, .32, .035], 'crin3': [.63, .45, .03], 'crin4': [.625, .55, .02],
        'housse1': [.46, .70, .045], 'housse2': [.38, .80, .05], 'housse3': [.69, .57, .045], 'housse4': [.76, .71, .04], 'bois1': [.77, .24, .02], 'bois2': [.70, .20, .03], 'bois3': [.74, .14, .03], 'bois4': [.84, .25, .02], 'bois5': [.90, .18, .035],
    }, None, {'arme!': ['poing_d', ('pommeau', 'garde'), ('garde', 'lame'), ('garde1', 'garde2')], 'etrier!': ['torse', ('cuisse_c1', 'cuisse_c2'), ('cuisse_c2', 'cuisse_c3')], 'cape': ['tronc', 'cape1', 'cape2', 'cape3', 'cape4'], 'cape_b': ['tronc', 'cape5', 'cape6', 'cape7'], 'sac': ['tronc', 'cor1', 'cor2', 'cor3'], 'criniere': ['cou2', 'crin1', 'crin2', 'crin3', 'crin4'], 'basque': ['bassin', 'housse1', 'housse2'], 'basque_b': ['torse', 'housse3', 'housse4'], 'bois!': ['tete', ('bois1', 'bois2'), ('bois2', 'bois3'), ('bois4', 'bois5')]}),
    'fades_t7_up': quadrupede({
        'croupe': [.20, .54, .11], 'dos': [.33, .58, .14], 'garrot': [.50, .56, .15], 'cou': [.62, .49, .12], 'tete': [.70, .385, .075], 'museau': [.85, .375, .035], 'machoire': [.68, .50, .10], 'menton': [.82, .46, .045], 'queue1': [.12, .50, .07], 'queue2': [.10, .41, .065], 'queue3': [.17, .33, .07], 'queue4': [.28, .285, .065], 'queue5': [.42, .29, .045],
        'hanche_d': [.18, .62, .07], 'genou_d': [.155, .68, .055], 'jarret_d': [.14, .74, .045], 'cheville_d': [.145, .80, .045], 'griffes_d': [.15, .84, .045], 'epaule_d': [.46, .62, .085], 'coude_d': [.42, .72, .065], 'poignet_d': [.46, .85, .055], 'doigts_d': [.50, .92, .05], 'epaule_g': [.80, .68, .06], 'coude_g': [.82, .75, .05], 'poignet_g': [.83, .83, .04], 'doigts_g': [.87, .875, .04],
        'pan1': [.71, .69, .045], 'pan2': [.70, .84, .04], 'pan3': [.22, .63, .025], 'pan4': [.22, .77, .025], 'pan5': [.56, .65, .025], 'pan6': [.57, .77, .02],
    }, {'pan': ['torse', 'pan1', 'pan2'], 'pan_b': ['bassin', 'pan3', 'pan4'], 'pan_c': ['torse', 'pan5', 'pan6']}, cap=40),
    'bete_cepe': bipede({
        'bassin': [.40, .64, .10], 'taille': [.41, .52, .11], 'cou': [.47, .37, .11], 'tete': [.53, .25, .07], 'crane': [.43, .13, .14],
        'epaule_d': [.25, .36, .06], 'coude_d': [.12, .47, .05], 'main_d': [.27, .63, .05], 'doigts_d': [.31, .66, .04], 'epaule_g': [.64, .38, .04], 'coude_g': [.69, .55, .05], 'main_g': [.73, .42, .045], 'doigts_g': [.72, .39, .035],
        'hanche_d': [.30, .70, .08], 'genou_d': [.22, .77, .06], 'cheville_d': [.17, .87, .055], 'orteil_d': [.14, .925, .04], 'hanche_g': [.58, .64, .08], 'genou_g': [.62, .75, .065], 'cheville_g': [.60, .86, .055], 'orteil_g': [.68, .925, .04],
        'talon': [.16, .70, .04], 'col': [.75, .38, .04], 'bout': [.91, .26, .06], 'barbe1': [.50, .37, .05], 'barbe2': [.47, .55, .06], 'barbe3': [.41, .73, .045], 'bolet1': [.12, .31, .05], 'bolet2': [.33, .29, .05],
    }, ['torse', 'talon', 'col', 'bout'], {'barbe': ['tete', 'barbe1', 'barbe2', 'barbe3'], 'bolets!': ['torse', ('bolet1', 'bolet2')]}, cap=40),
    'bete_contremaitre': bipede({
        'bassin': [.46, .56, .10], 'taille': [.48, .47, .11], 'cou': [.58, .31, .07], 'tete': [.65, .30, .055], 'crane': [.63, .23, .05],
        'epaule_d': [.34, .34, .08], 'coude_d': [.17, .42, .07], 'main_d': [.255, .45, .065], 'doigts_d': [.30, .46, .05], 'epaule_g': [.71, .39, .06], 'coude_g': [.73, .49, .06], 'main_g': [.79, .64, .055], 'doigts_g': [.81, .69, .045],
        'hanche_d': [.39, .62, .075], 'genou_d': [.28, .73, .07], 'cheville_d': [.25, .84, .07], 'orteil_d': [.235, .91, .05], 'hanche_g': [.60, .64, .075], 'genou_g': [.64, .74, .065], 'cheville_g': [.62, .83, .06], 'orteil_g': [.68, .88, .045],
        'manche1': [.33, .65, .035], 'manche2': [.20, .13, .04], 'pic1': [.07, .27, .02], 'pic2': [.35, .085, .04], 'pic3': [.50, .11, .015], 'benne1': [.75, .55, .07], 'benne2': [.89, .50, .07], 'pan1': [.49, .61, .04], 'pan2': [.49, .75, .035],
    }, None, {'arme!': ['main_d', ('manche1', 'manche2'), ('manche2', 'pic1'), ('manche2', 'pic2'), ('pic2', 'pic3')], 'benne!': ['main_g', ('benne1', 'benne2')], 'pan': ['bassin', 'pan1', 'pan2']}, cap=40),
    'bete_ecrevisse': dict(points={
        'croupe': [.18, .46, .13], 'dos': [.36, .42, .15], 'garrot': [.56, .41, .10], 'tete': [.60, .44, .075], 'museau': [.74, .47, .035],
        'p1': [.31, .52, .06], 'p2': [.25, .61, .07], 'p3': [.42, .72, .12], 'p4': [.42, .82, .08], 'p5': [.71, .92, .03], 'd1': [.46, .68, .06], 'd2': [.71, .84, .03], 'g1': [.66, .60, .035], 'g2': [.77, .56, .045], 'g3': [.90, .70, .045],
        'ad1': [.71, .44, .012], 'ad2': [.63, .30, .012], 'ad3': [.52, .20, .012], 'ad4': [.34, .135, .012], 'ad5': [.20, .17, .012], 'ad6': [.125, .26, .01], 'ag1': [.76, .43, .012], 'ag2': [.83, .34, .012], 'ag3': [.78, .25, .012], 'ag4': [.69, .195, .012], 'ag5': [.575, .18, .01],
        'a1': [.15, .57, .03], 'a2': [.06, .65, .025], 'a3': [.045, .82, .018], 'b1': [.18, .65, .03], 'b2': [.11, .75, .025], 'b3': [.13, .90, .018], 'c1': [.42, .60, .025], 'c2': [.475, .51, .025], 'c3': [.49, .63, .015], 'e1': [.50, .61, .02], 'e2': [.55, .575, .025], 'e3': [.605, .69, .015], 'h1': [.63, .61, .025], 'h2': [.73, .66, .022], 'h3': [.82, .81, .015],
    }, os={'bassin': [None, 'croupe', 'dos'], 'torse': ['bassin', 'dos', 'garrot'], 'tete': ['torse', 'tete', 'museau'], 'pince_d': ['torse', 'p1', 'p2'], 'pince_d2!': ['pince_d', ('p2', 'p3'), ('p4', 'p5')], 'doigt_d': ['pince_d2', 'd1', 'd2'], 'pince_g': ['torse', 'g1', 'g2', 'g3'], 'antenne_d': ['tete', 'ad1', 'ad2', 'ad3', 'ad4', 'ad5', 'ad6'], 'antenne_g': ['tete', 'ag1', 'ag2', 'ag3', 'ag4', 'ag5'],
           'patte_a': ['bassin', 'a1', 'a2', 'a3'], 'patte_b': ['bassin', 'b1', 'b2', 'b3'], 'patte_c': ['torse', 'c1', 'c2', 'c3'], 'patte_e': ['torse', 'e1', 'e2', 'e3'], 'patte_h': ['torse', 'h1', 'h2', 'h3']}, raides=[], visage=[], cap=30),
    'bete_mouton': quadrupede({
        'croupe': [.22, .45, .15], 'dos': [.38, .44, .18], 'garrot': [.58, .46, .19], 'cou': [.66, .30, .11], 'tete': [.74, .165, .075], 'museau': [.835, .22, .035], 'machoire': [.77, .265, .018], 'menton': [.84, .287, .015],
        'hanche_d': [.17, .62, .09], 'genou_d': [.165, .70, .05], 'jarret_d': [.135, .77, .033], 'cheville_d': [.12, .85, .033], 'griffes_d': [.125, .905, .033], 'hanche_g': [.32, .66, .06], 'genou_g': [.325, .72, .045], 'jarret_g': [.31, .77, .03], 'cheville_g': [.34, .84, .03], 'griffes_g': [.37, .88, .027],
        'epaule_d': [.51, .62, .10], 'coude_d': [.52, .70, .05], 'poignet_d': [.515, .80, .035], 'doigts_d': [.52, .92, .038], 'epaule_g': [.73, .65, .07], 'coude_g': [.74, .73, .045], 'poignet_g': [.765, .80, .033], 'doigts_g': [.80, .90, .033], 'cloche1': [.745, .42, .02], 'cloche2': [.75, .50, .035],
    }, {'cloche': ['cou', 'cloche1', 'cloche2']}, cap=35),
    'bete_silure': quadrupede({
        'croupe': [.17, .54, .13], 'dos': [.32, .55, .15], 'garrot': [.48, .56, .14], 'cou': [.55, .56, .12], 'tete': [.62, .55, .08], 'museau': [.82, .55, .04], 'machoire': [.55, .67, .06], 'menton': [.80, .635, .03], 'queue1': [.12, .48, .07], 'queue2': [.18, .41, .06], 'queue3': [.30, .35, .05], 'queue4': [.36, .28, .045],
        'nage1': [.36, .26, .04], 'nage2': [.20, .19, .04], 'nage3': [.33, .30, .04], 'nage4': [.07, .35, .05], 'nage5': [.18, .27, .045],
        'epaule_d': [.27, .64, .07], 'coude_d': [.22, .73, .055], 'poignet_d': [.255, .80, .055], 'doigts_d': [.27, .905, .06], 'epaule_g': [.64, .73, .05], 'coude_g': [.675, .765, .045], 'poignet_g': [.70, .80, .045], 'doigts_g': [.715, .875, .05],
        'ma1': [.59, .53, .01], 'ma2': [.42, .525, .01], 'ma3': [.335, .62, .01], 'mb1': [.62, .54, .01], 'mb2': [.46, .60, .01], 'mb3': [.40, .72, .01], 'mc1': [.60, .57, .01], 'mc2': [.50, .67, .01], 'mc3': [.47, .82, .01], 'md1': [.70, .61, .01], 'md2': [.64, .70, .01], 'md3': [.63, .83, .01],
        'me1': [.80, .51, .01], 'me2': [.90, .51, .01], 'me3': [.95, .58, .01], 'mf1': [.84, .54, .01], 'mf2': [.92, .58, .01], 'mf3': [.95, .69, .01], 'mg1': [.85, .57, .01], 'mg2': [.89, .65, .01], 'mg3': [.895, .73, .01], 'ancre1': [.80, .61, .015], 'ancre2': [.815, .76, .045],
    }, {'nageoire!': ['queue3', ('nage1', 'nage2'), ('nage3', 'nage4'), ('nage1', 'nage5')], 'antenne_a': ['tete', 'ma1', 'ma2', 'ma3'], 'antenne_b': ['tete', 'mb1', 'mb2', 'mb3'], 'antenne_c': ['tete', 'mc1', 'mc2', 'mc3'], 'antenne_d': ['machoire', 'md1', 'md2', 'md3'], 'antenne_e': ['tete', 'me1', 'me2', 'me3'], 'antenne_f': ['tete', 'mf1', 'mf2', 'mf3'], 'antenne_g': ['tete', 'mg1', 'mg2', 'mg3'], 'pendant': ['machoire', 'ancre1', 'ancre2']}, cap=30),
    'bete_souffle': quadrupede({
        'croupe': [.23, .60, .07], 'dos': [.34, .61, .09], 'garrot': [.48, .69, .08], 'cou': [.58, .71, .09], 'tete': [.70, .70, .10], 'museau': [.86, .73, .045], 'queue1': [.17, .62, .055], 'queue2': [.10, .68, .045], 'queue3': [.07, .75, .03], 'queue4': [.12, .80, .02], 'queue5': [.17, .82, .01],
        'hanche_d': [.24, .65, .055], 'genou_d': [.255, .70, .04], 'jarret_d': [.19, .745, .022], 'cheville_d': [.215, .80, .02], 'griffes_d': [.25, .825, .028], 'hanche_g': [.32, .69, .04], 'genou_g': [.32, .73, .03], 'jarret_g': [.285, .755, .02], 'cheville_g': [.315, .785, .018], 'griffes_g': [.35, .795, .02],
        'epaule_d': [.48, .77, .06], 'coude_d': [.45, .82, .035], 'poignet_d': [.51, .89, .025], 'doigts_d': [.56, .925, .032], 'epaule_g': [.71, .82, .04], 'coude_g': [.73, .84, .03], 'poignet_g': [.765, .885, .022], 'doigts_g': [.82, .90, .028],
        'ouie1': [.56, .70, .045], 'ouie2': [.55, .80, .035], 'ouie3': [.63, .75, .045], 'ouie4': [.65, .87, .035],
    }, {'meche': ['tete', 'ouie1', 'ouie2'], 'meche_b': ['tete', 'ouie3', 'ouie4']}, cap=35),
}
