"""Un corps de serpent, sculpté à la main quand la forme devinée s'emmêle dans ses anneaux.

usage : sculpter.py NOM coques/        puis monter.py monter NOM coques/

Chaque trait suit le corps sur la peinture : [u, v, rayon, z], z vers le spectateur. Le long d'un trait la matière est
continue ; d'un trait à l'autre elle ne se fond qu'à peine, et le pli entre deux anneaux reste net.
"""
import pathlib, sys
import numpy as np
from skimage.measure import marching_cubes
ICI = pathlib.Path(__file__).resolve().parent; sys.path.insert(0, str(ICI.parent / 'figures3d'))
from relever import lisser, rot  # noqa: E402

TRAITS = {
    'ermitage_t7': dict(site=.15, traits=[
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
}


def suivre(trait, pas=.004):
    """Le trait en une courbe douce (Catmull-Rom), un point tous les `pas`."""
    P = np.array(trait, float); P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); L = []
    for a, b, c, d in zip(P[:-3], P[1:-2], P[2:-1], P[3:]):
        n = max(2, int(np.ceil(np.linalg.norm((c - b)[[0, 1, 3]]) / pas))); t = np.linspace(0, 1, n, endpoint=False)[:, None]
        L.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    L.append(P[-2:-1]); q = np.vstack(L); q[:, 2] = np.maximum(q[:, 2], .003); return np.stack([q[:, 0] - .5, 1 - q[:, 1], q[:, 3], q[:, 2]], 1)


def sculpter(nom, ou, R=300):
    f = TRAITS[nom]; T = [suivre(t) for t in f['traits']] + [suivre(t) for t in f['lames']]; tous = np.vstack(T)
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
    np.savez_compressed(f'{ou}/{nom}.npz', v=v.astype(np.float32), f=t.astype(np.int32), q=q, note=1.); print(f'{nom} : sculpté, {len(t)} faces')


if __name__ == '__main__': sculpter(sys.argv[1], sys.argv[2])
