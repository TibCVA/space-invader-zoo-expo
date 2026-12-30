"""Un corps de serpent, sculpté à la main quand la forme devinée s'emmêle dans ses anneaux.

usage : sculpter.py NOM coques/        puis monter.py monter NOM coques/

Chaque trait suit le corps sur la peinture : [u, v, rayon, z], z vers le spectateur. Le long d'un trait la matière est
continue ; d'un trait à l'autre elle ne se fond qu'à peine, et le pli entre deux anneaux reste net.

Une bête à quatre pattes se déduit de sa fiche (`BETES`) : l'échine court dans un plan qui s'approche de nous d'un côté
(`pente`), les pattes droites sont `large` devant ce plan, les gauches autant derrière. On n'ajoute que le reste, à la main.
"""
import pathlib, sys
import numpy as np
from skimage.measure import marching_cubes
ICI = pathlib.Path(__file__).resolve().parent; sys.path.insert(0, str(ICI.parent / 'figures3d'))
from relever import lisser, rot  # noqa: E402
from squelettes import FICHES  # noqa: E402

TRAITS = {
    'ermitage_t7': dict(site=.15, borne=.09, traits=[
        # la tête et le cou en S, puis le premier anneau
        [(.70, .275, .060, .05), (.62, .290, .060, .03), (.54, .305, .064, .01), (.485, .355, .068, .0), (.470, .44, .070, .0), (.525, .55, .082, .03), (.60, .64, .085, .06), (.648, .73, .086, .08), (.635, .81, .090, .10), (.57, .86, .080, .12), (.47, .83, .072, .11), (.37, .82, .066, .09), (.27, .855, .070, .08), (.24, .80, .064, .03), (.30, .735, .068, -.02), (.42, .73, .068, -.05), (.55, .745, .066, -.08)],
        # l'anneau de droite, qui repasse dessous
        [(.64, .73, .060, -.09), (.75, .735, .062, -.08), (.79, .80, .050, -.02), (.80, .86, .045, .03), (.76, .905, .045, .06), (.68, .915, .036, .07), (.57, .90, .040, .06), (.44, .895, .045, .07), (.32, .885, .050, .09), (.25, .865, .055, .08)],
        # l'anneau du fond et la queue
        [(.56, .70, .055, -.13), (.47, .675, .052, -.15), (.41, .625, .050, -.16), (.34, .578, .048, -.17), (.25, .547, .042, -.17), (.16, .56, .044, -.16), (.115, .615, .040, -.14), (.15, .67, .034, -.12), (.235, .705, .026, -.09)],
        # le bout de la queue, devant
        [(.27, .85, .028, .165), (.34, .845, .034, .18), (.42, .865, .030, .18), (.50, .905, .026, .17), (.55, .935, .012, .16)],
        # la gueule
        [(.66, .265, .058, .04), (.73, .285, .060, .06), (.80, .325, .048, .08), (.85, .355, .036, .10), (.885, .375, .022, .11)], [(.69, .33, .045, .05), (.735, .39, .036, .06), (.775, .475, .024, .09)], [(.64, .33, .040, .03), (.70, .37, .035, .04)],
        [(.77, .395, .008, .08), (.82, .44, .007, .10), (.88, .475, .006, .12), (.925, .51, .004, .13)],
    ], lames=[
        # les nageoires : des lames, de la racine à la pointe
        [(.62, .235, .016, .0), (.52, .13, .014, -.04), (.42, .065, .012, -.08), (.26, .062, .008, -.13)], [(.60, .25, .014, .0), (.48, .20, .013, -.05), (.34, .175, .011, -.09), (.19, .24, .007, -.14)], [(.55, .245, .014, -.01), (.42, .27, .013, -.05), (.30, .31, .011, -.09), (.20, .40, .007, -.13)], [(.47, .29, .014, -.02), (.37, .38, .011, -.06), (.29, .50, .007, -.10)], [(.45, .38, .012, -.02), (.39, .47, .010, -.05), (.385, .54, .006, -.07)],
        [(.66, .235, .014, .02), (.60, .13, .010, -.01), (.55, .06, .006, -.03)], [(.72, .245, .014, .03), (.68, .16, .010, .01), (.63, .122, .006, .0)], [(.76, .255, .012, .05), (.735, .14, .006, .03)], [(.80, .275, .012, .07), (.78, .20, .006, .05)], [(.845, .315, .014, .10), (.865, .29, .010, .10)],
        [(.69, .57, .016, -.02), (.80, .595, .012, -.07), (.91, .67, .006, -.12)], [(.71, .62, .016, -.02), (.80, .67, .012, -.07), (.88, .775, .006, -.11)], [(.57, .42, .014, -.02), (.64, .455, .010, -.04), (.69, .472, .006, -.06)], [(.62, .50, .014, -.01), (.68, .53, .010, -.04), (.745, .535, .006, -.06)],
        [(.13, .54, .014, -.16), (.18, .48, .008, -.18), (.25, .482, .005, -.19)], [(.12, .60, .014, -.14), (.09, .62, .008, -.15)],
    ]),
    'granit_t7': dict(site=.08, traits=[
        # l'échine, de la croupe à la tête ; le poitrail
        [(.395, .66, .058, -.08), (.47, .645, .070, -.04), (.54, .62, .084, .0), (.61, .585, .102, .05), (.665, .53, .096, .07), (.695, .47, .076, .07), (.725, .42, .056, .08)], [(.62, .62, .085, .05), (.69, .62, .090, .06), (.735, .60, .070, .04)],
        [(.725, .405, .062, .09), (.775, .408, .048, .11), (.82, .425, .030, .12), (.838, .46, .012, .12)], [(.745, .45, .036, .095), (.772, .485, .021, .11), (.788, .512, .010, .115)],
        # la patte arrière de devant, puis celle du fond
        [(.43, .67, .068, -.02), (.39, .75, .050, .02), (.325, .79, .036, .0), (.29, .85, .030, .0), (.275, .905, .034, .03)], [(.275, .90, .026, .03), (.235, .925, .018, .06)], [(.275, .90, .026, .03), (.265, .93, .016, .08)], [(.28, .90, .026, .03), (.31, .925, .016, .06)],
        [(.50, .68, .058, -.12), (.57, .75, .044, -.09), (.52, .80, .034, -.13), (.545, .855, .030, -.11), (.60, .88, .028, -.06), (.65, .895, .016, -.02)],
        # la serre levée : le bras, puis trois doigts
        [(.60, .60, .066, .11), (.56, .645, .046, .14), (.625, .655, .044, .18), (.69, .655, .030, .22)], [(.69, .655, .022, .22), (.735, .66, .016, .24), (.765, .69, .012, .26), (.772, .73, .004, .255)], [(.69, .66, .020, .22), (.702, .70, .015, .255), (.70, .745, .004, .255)], [(.68, .66, .020, .21), (.665, .695, .013, .25), (.668, .73, .004, .25)], [(.55, .655, .036, .13), (.535, .70, .012, .12)],
        # la serre posée
        [(.735, .62, .072, .02), (.765, .72, .050, .03), (.81, .79, .038, .05), (.85, .84, .026, .07), (.875, .875, .024, .09)], [(.86, .86, .018, .08), (.81, .855, .013, .11), (.795, .89, .004, .12)], [(.87, .87, .020, .09), (.86, .905, .013, .13), (.835, .935, .004, .14)], [(.88, .875, .020, .09), (.905, .915, .013, .14), (.882, .948, .004, .15)], [(.88, .87, .018, .09), (.92, .895, .013, .11), (.928, .94, .004, .12)],
        # la queue et son plumet
        [(.40, .64, .034, -.11), (.35, .655, .018, -.14), (.28, .64, .016, -.17), (.21, .62, .026, -.19), (.14, .645, .038, -.20), (.10, .71, .044, -.20), (.11, .775, .044, -.19), (.165, .82, .034, -.18), (.24, .795, .016, -.17)],
    ], lames=[
        [(.64, .46, .040, .03), (.585, .37, .036, .03), (.575, .27, .034, .02), (.53, .18, .024, .0), (.46, .11, .010, -.02)], *[[(a, b, .020, .025), ((a + c) / 2, (b + d) / 2, .016, .0), (c, d, .006, -.05)] for a, b, c, d in ((.52, .20, .18, .08), (.53, .24, .06, .115), (.54, .28, .06, .20), (.54, .32, .06, .275), (.55, .36, .09, .35), (.56, .40, .13, .40), (.57, .43, .18, .445), (.58, .46, .22, .49), (.58, .50, .31, .535), (.57, .54, .39, .58))],
        [(.79, .43, .036, -.02), (.87, .36, .034, -.06), (.93, .29, .028, -.10), (.90, .21, .022, -.10), (.82, .145, .008, -.10)], *[[(a, b, .018, -.08), ((a + c) / 2, (b + d) / 2, .014, -.09), (c, d, .006, -.10)] for a, b, c, d in ((.90, .24, .74, .17), (.90, .27, .72, .265), (.88, .32, .61, .36), (.89, .37, .93, .51), (.87, .42, .93, .59), (.85, .47, .915, .69), (.83, .52, .86, .71))],
    ]),
}


BETES = {
    'bete_mouton': dict(pente=.5, large=.11, plus=['cornes'], lames=[], traits=[[(.735, .165, .080, .14), (.785, .20, .064, .18), (.825, .235, .042, .205), (.825, .27, .026, .20)]], z={'museau': -.02, 'oreille_g1': -.13, 'oreille_g2': -.17, 'front2': -.05}),
    'bete_souffle': dict(pente=.45, large=.07, plus=[], lames=[], traits=[[(.595, .69, .075, .04), (.70, .70, .098, .08), (.80, .70, .080, .11), (.88, .72, .045, .13)]]),
    'fades_t5_up': dict(pente=.35, large=.065, plus=['cornes', 'criniere', 'criniere_b'], lames=[], traits=[]),
    'ermitage_t5_up': dict(pente=.4, large=.06, plus=['bois'], lames=[], traits=[]),
    'ermitage_t3_up': dict(pente=.5, large=.075, plus=[], lames=[], traits=[]),
}


def bete(nom):
    """Les traits d'une bête, tirés de sa fiche : chaque chaîne d'os est un membre, à sa place dans l'épaisseur."""
    b, f = BETES[nom], FICHES[nom]; P = f['points']; milieu = (P['croupe'][0] + P['garrot'][0]) / 2; T = []
    def en(n, cote=0): u, v, r = P[n][:3]; return u, v, r, b['pente'] * (u - milieu) + cote * b['large'] + b.get('z', {}).get(n, 0)
    tete = [n for n in ('tete', 'museau') if n in P]; T.append([en(n) for n in ['croupe', 'dos', 'garrot', *sorted(k for k in P if k[:3] == 'cou' and k[3:].isdigit() or k == 'cou'), *tete]])
    if 'machoire' in P: T.append([en('machoire'), en('menton')])
    q = sorted((k for k in P if k.startswith('queue')), key=lambda k: int(k[5:]))
    if q: T.append([en('croupe')[:2] + (en(q[0])[2], en('croupe')[3])] * (abs(P['croupe'][0] - P[q[0]][0]) > .04) + [en(k) for k in q])
    for c, m in (('d', 1), ('g', -1)):
        for l in (('hanche', 'genou', 'jarret', 'cheville', 'griffes'), ('epaule', 'coude', 'poignet', 'doigts')):
            if f'{l[0]}_{c}' in P: T.append([en(f'{n}_{c}', m) for n in l])
    for n in b['plus']:
        o = next(v for k, v in f['os'].items() if k.rstrip('!') == n)[1:]; T += [[en(a), en(c)] for a, c in o] if isinstance(o[0], (tuple, list)) else [[en(k) for k in o]]
    pieds = np.array([(P[k][1] + P[k][2], en(k, 1 if k.endswith('d') else -1)[3]) for k in P if k[:6] in ('griffe', 'doigts') and k not in b.get('leve', ())])
    site = b.get('site', float(np.clip(np.arctan(np.polyfit(pieds[:, 1], pieds[:, 0], 1)[0]), 0, .4)) if len(pieds) > 2 else .1)
    return dict(site=site, borne=b.get('borne', .05), traits=T + b['traits'], lames=b['lames'])


def suivre(trait, pas=.004):
    """Le trait en une courbe douce (Catmull-Rom), un point tous les `pas`."""
    P = np.array(trait, float); P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); L = []
    for a, b, c, d in zip(P[:-3], P[1:-2], P[2:-1], P[3:]):
        n = max(2, int(np.ceil(np.linalg.norm((c - b)[[0, 1, 3]]) / pas))); t = np.linspace(0, 1, n, endpoint=False)[:, None]
        L.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    L.append(P[-2:-1]); q = np.vstack(L); q[:, 2] = np.maximum(q[:, 2], .003); return np.stack([q[:, 0] - .5, 1 - q[:, 1], q[:, 3], q[:, 2]], 1)


def sculpter(nom, ou, R=300):
    f = TRAITS[nom] if nom in TRAITS else bete(nom); T = [suivre(t) for t in f['traits']] + [suivre(t) for t in f['lames']]; tous = np.vstack(T)
    bas, haut = (tous[:, :3] - tous[:, 3:]).min(0) - .03, (tous[:, :3] + tous[:, 3:]).max(0) + .03; e = (haut - bas).max() / R; n = np.ceil((haut - bas) / e).astype(int) + 1
    D = np.full(n, .05, np.float32)
    for q in T:
        d = np.full(n, .05, np.float32)
        for x, y, z, r in q:
            m = r + .03; i = np.maximum(np.floor((np.array([x, y, z]) - m - bas) / e).astype(int), 0); j = np.minimum(np.ceil((np.array([x, y, z]) + m - bas) / e).astype(int) + 1, n)
            g = np.ogrid[tuple(slice(a, b) for a, b in zip(i, j))]; c = np.sqrt(sum((bas[k] + g[k] * e - v) ** 2 for k, v in enumerate((x, y, z)))) - r
            s = tuple(slice(a, b) for a, b in zip(i, j)); d[s] = np.minimum(d[s], c)
        k = .012; h = np.clip(.5 + .5 * (D - d) / k, 0, 1); D = D * (1 - h) + d * h - k * h * (1 - h)
    v, t, _, _ = marching_cubes(D, 0); v = v * e + bas; t = t[:, ::-1]; o = v.mean(0)
    if np.einsum('ij,ij->i', np.cross(v[t[:, 0]] - o, v[t[:, 1]] - o), v[t[:, 2]] - o).sum() < 0: t = t[:, ::-1]
    v = lisser(v, t, 4); q = np.array([0, f['site'], 0, 1, 0, .5]); v = (v - np.array([0, .5, 0])) @ rot(*q[:3])
    np.savez_compressed(f'{ou}/{nom}.npz', v=v.astype(np.float32), f=t.astype(np.int32), q=q, note=1., borne=f.get('borne', .025)); print(f'{nom} : sculpté, site {np.degrees(f["site"]):.0f}, {len(t)} faces')


if __name__ == '__main__': sculpter(sys.argv[1], sys.argv[2])
