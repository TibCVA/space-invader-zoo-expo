"""Une forme brute + la peinture d'un héros -> le cavalier en volume du jeu.

usage : relever.py NOM forme.vox.npz peinture.webp sortie.bin [--tri 12000] [--vue apercu.png]

La forme est calée sur la peinture (sens, inclinaison, taille), fermée, allégée, puis chaque point
retient l'endroit de la peinture qu'il montre. Là où le peintre n'a rien pu voir (le dos, le poitrail,
le dessus), il retient la couleur du point bien vu le plus proche.
Repère de la toile : x de -0,5 (derrière) à 0,5 (devant), y de 0 (bas) à 1 (haut), z vers le spectateur.
"""
import argparse, gzip, json, pathlib, struct, time, zlib
import numpy as np, numba as nb, fast_simplification
from PIL import Image
from scipy import ndimage as nd
from scipy.optimize import minimize
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from skimage.measure import marching_cubes


@nb.njit(cache=True)
def tracer(P, F, R):
    """Tampon de profondeur vu du spectateur : quelle face on voit en chaque point, et à quelle profondeur."""
    Z = np.full((R, R), -1e9); T = np.full((R, R), -1, np.int32)
    for t in range(len(F)):
        a = P[F[t, 0]]; b = P[F[t, 1]]; c = P[F[t, 2]]
        ax, ay, bx, by, cx, cy = (a[0] + .5) * R, (1 - a[1]) * R, (b[0] + .5) * R, (1 - b[1]) * R, (c[0] + .5) * R, (1 - c[1]) * R
        d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
        if abs(d) < 1e-12: continue
        for y in range(max(0, int(min(ay, by, cy) - .5)), min(R - 1, int(max(ay, by, cy) + .5)) + 1):
            for x in range(max(0, int(min(ax, bx, cx) - .5)), min(R - 1, int(max(ax, bx, cx) + .5)) + 1):
                px, py = x + .5, y + .5
                w1 = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / d; w2 = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / d; w0 = 1 - w1 - w2
                if w0 < -1e-3 or w1 < -1e-3 or w2 < -1e-3: continue
                z = w0 * a[2] + w1 * b[2] + w2 * c[2]
                if z > Z[y, x]: Z[y, x] = z; T[y, x] = t
    return Z, T


def rot(lacet, site, roulis):
    c, s = np.cos(lacet), np.sin(lacet); A = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    c, s = np.cos(site), np.sin(site); B = np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
    c, s = np.cos(roulis), np.sin(roulis); C = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
    return C @ B @ A


def points(v, f, n, seed=1):
    r = np.random.default_rng(seed); a = v[f[:, 0]]; b = v[f[:, 1]]; c = v[f[:, 2]]
    ar = np.linalg.norm(np.cross(b - a, c - a), axis=1); i = r.choice(len(f), n, p=ar / ar.sum()); u = np.sqrt(r.random((n, 1))); w = r.random((n, 1))
    return a[i] * (1 - u) + b[i] * (u * (1 - w)) + c[i] * (u * w)


def silhouette(p, R):
    m = np.zeros((R, R), bool); x = ((p[:, 0] + .5) * R).astype(int); y = ((1 - p[:, 1]) * R).astype(int); k = (x >= 0) & (y >= 0) & (x < R) & (y < R); m[y[k], x[k]] = True
    return nd.binary_closing(np.pad(m, 3), iterations=2)[3:-3, 3:-3] | m


def caler(v, f, masque, sens=(-36, -24, -12, 0, 12, 24, 36), borne=None):
    """Le sens du regard, l'inclinaison et la taille qui font coïncider les deux silhouettes."""
    p = points(v, f, 60000); R = 128
    M = np.array(Image.fromarray(masque.astype(np.uint8) * 255).resize((R, R), Image.BOX)) > 110
    D = nd.distance_transform_edt(~M) + nd.distance_transform_edt(M)
    ys, xs = np.where(M); cible = (xs.min() / R - .5, xs.max() / R - .5, 1 - ys.max() / R, 1 - ys.min() / R)

    def pose(q):
        A = rot(q[0], q[1], q[2]); w = p @ A.T; return A, w

    def initial(l, s):
        A, w = pose((l, s, 0)); x0, x1, y0, y1 = w[:, 0].min(), w[:, 0].max(), w[:, 1].min(), w[:, 1].max()
        k = ((cible[1] - cible[0]) / (x1 - x0) + (cible[3] - cible[2]) / (y1 - y0)) / 2
        return [l, s, 0, k, (cible[0] + cible[1]) / 2 - k * (x0 + x1) / 2, (cible[2] + cible[3]) / 2 - k * (y0 + y1) / 2]

    def cout(q):
        _, w = pose(q); w = w * q[3] + np.array([q[4], q[5], 0]); S = silhouette(w, R)
        return 1 - (S & M).sum() / max(1, (S | M).sum()) + .3 * (np.minimum(D, 12) * (S ^ M)).sum() / M.sum() / 6 + .02 * ((q[0] if borne is None else 0) ** 2 + q[1] ** 2 + q[2] ** 2) + (0 if borne is None else 6 * max(0, q[0] - borne) ** 2)

    essais = sorted((cout(q), q) for q in (initial(l, s) for l in np.radians(sens) for s in np.radians([-6, 4, 14, 24])))
    mieux = None
    for _, q in essais[:4]:
        q = np.array(q); pas = np.array([.12, .1, .05, .04, .02, .02]); sx = np.vstack([q] + [q + pas * e for e in np.eye(6)])
        r = minimize(cout, q, method='Nelder-Mead', options={'initial_simplex': sx, 'maxiter': 260, 'xatol': 1e-4, 'fatol': 1e-4})
        if mieux is None or r.fun < mieux.fun: mieux = r
    q = mieux.x; _, w = pose(q); S = silhouette(w * q[3] + np.array([q[4], q[5], 0]), R)
    return q, (S & M).sum() / (S | M).sum()


def composantes(v, f, garde):
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]]]); n, l = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(v), len(v))), directed=False)
    q = np.bincount(l[f[:, 0]], minlength=n); f = f[(q >= max(60, garde * len(f)))[l[f[:, 0]]]]; u, i = np.unique(f, return_inverse=True); return v[u], i.reshape(-1, 3)


def dedans(g, part=.88):
    """Le vide enfermé, même si la peau est trouée : de là, presque toutes les directions butent sur la forme."""
    m = [n // 2 for n in g.shape]; g = g[:m[0] * 2, :m[1] * 2, :m[2] * 2].reshape(m[0], 2, m[1], 2, m[2], 2).any((1, 3, 5)); vus = np.zeros(g.shape, np.uint8); tous = 0
    for d in np.ndindex(3, 3, 3):
        d = np.array(d) - 1
        if not d.any(): continue
        # l'axe de marche passe devant ; chaque tranche regarde la précédente, décalée d'autant
        a = int(np.argmax(np.abs(d))); G = np.moveaxis(g, a, 0); V = np.moveaxis(vus, a, 0); G, V = (G, V) if d[a] > 0 else (G[::-1], V[::-1]); dy, dx = np.delete(d, a); vu = np.zeros(G.shape[1:], bool); tous += 1
        for k in range(len(G)): vu = np.roll(vu, (dy, dx), (0, 1)) | G[k]; V[k] += vu
    return (vus >= part * tous) & ~g


def enveloppe(v, f, R=288, sig=.7, niv=.34, remplir=False):
    """La forme brute est faite de feuilles ouvertes ; en voici la coque, fermée et pleine."""
    P = 6; p = points(v, f, 3_000_000); b0 = v.min(0); e = (v.max(0) - b0).max(); g = np.zeros((R + 2 * P,) * 3, bool)
    i = np.floor((p - b0) / e * (R - 1)).astype(int) + P; g[i[:, 0], i[:, 1], i[:, 2]] = True
    r = max(2, R // 64); loin = nd.distance_transform_edt(~g); lb = nd.label(loin > r)[0]; ext = lb == lb[0, 0, 0]
    ext = (nd.distance_transform_edt(~ext) <= r + .9) & ~g
    if remplir:
        c = dedans(g).repeat(2, 0).repeat(2, 1).repeat(2, 2); q = np.zeros_like(g); q[tuple(slice(0, n) for n in c.shape)] = c
        ext &= ~nd.binary_dilation(q & ~g, iterations=3, mask=~g); lb = nd.label(ext)[0]; ext = lb == lb[0, 0, 0]
    s = nd.gaussian_filter((~ext).astype(np.float32), sig); q, t, _, _ = marching_cubes(s, niv)
    q = (q - P + .5) / (R - 1) * e + b0; t = t[:, ::-1]
    if np.einsum('ij,ij->i', np.cross(q[t[:, 0]] - q.mean(0), q[t[:, 1]] - q.mean(0)), q[t[:, 2]] - q.mean(0)).sum() < 0: t = t[:, ::-1]
    return q, t


def lisser(v, f, n, lam=.5, mu=-.52):
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); W = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(v),) * 2).tocsr(); W = ((W + W.T) > 0).astype(float); d = np.asarray(W.sum(1)).ravel()
    for _ in range(n):
        for k in (lam, mu): v = v + k * (W @ v / d[:, None] - v)
    return v


def normales(v, f):
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); o = np.zeros_like(v)
    for k in range(3): np.add.at(o, f[:, k], n)
    return o / np.maximum(np.linalg.norm(o, axis=1, keepdims=True), 1e-12)


def deborder(rgb, m):
    """La peinture prolongée au-delà de son bord : un point qui tombe à côté prend la couleur du bord."""
    i = nd.distance_transform_edt(~m, return_distances=False, return_indices=True); return rgb[i[0], i[1]]


def ajuster(uv, masque):
    """Glisse les points tombés à côté de la peinture vers son bord."""
    H, W = masque.shape; dedans = nd.binary_erosion(masque, iterations=5); d, i = nd.distance_transform_edt(~dedans, return_indices=True)
    x = np.clip((uv[:, 0] * W).astype(int), 0, W - 1); y = np.clip((uv[:, 1] * H).astype(int), 0, H - 1)
    q = uv.copy(); k = d[y, x] > 0; q[k] = np.stack([(i[1][y[k], x[k]] + .5) / W, (i[0][y[k], x[k]] + .5) / H], 1)
    return q, d[y, x]


def lire(nom_fichier, nom):
    """Les pattes relevées sur la peinture (tools/figures.py)."""
    for l in open(nom_fichier, encoding='utf8'):
        if l.strip().startswith(f'"{nom}":'): return json.loads(l.strip().rstrip(',').split(':', 1)[1])
    raise SystemExit(f'{nom} : aucun relevé dans anatomie.ts')


def etaler(x, f, n, tours):
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); V = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr(); V = V + V.T; d = np.maximum(np.asarray(V.sum(1)).ravel(), 1)
    d = d if x.ndim == 1 else d[:, None]
    for _ in range(tours): x = .5 * x + .5 * (V @ x) / d
    return x


def poser(v, f, masque):
    """La forme dans le sens de la marche, et le regard du peintre."""
    q, note = caler(v, f, masque)
    mieux = v
    if note < .84:  # la forme sort parfois tournée d'un ou deux quarts de tour : on garde le sens qui ressemble
        for k in (1, 2, 3):
            w = v @ rot(np.pi / 2 * k, 0, 0).T; r, n2 = caler(w, f, masque)
            if n2 > note + .01: q, note, mieux = r, n2, w
        v = mieux
    # l'échine dans l'axe de la marche : la forme sort parfois de biais ; de ses deux bouts, l'avant est celui que le peintre voit venir à droite
    bas = v[v[:, 1] < np.percentile(v[:, 1], 45)]; e = bas[:, [0, 2]] - bas[:, [0, 2]].mean(0); a = np.linalg.eigh(e.T @ e)[1][:, 1]; biais = np.arctan2(a[1], a[0]) % np.pi
    biais = min((biais + np.pi * k for k in (-2, -1, 0, 1)), key=lambda b: abs(q[0] - b + np.radians(35)))
    if abs(biais) > np.radians(9): v = v @ rot(biais, 0, 0).T; q = np.array([q[0] - biais, *q[1:]])
    # de trois quarts avant ou arrière, la silhouette est presque la même ; le peintre, lui, voit toujours venir son cavalier
    if q[0] > np.radians(8): q, note = caler(v, f, masque, (-36, -28, -20, -12), np.radians(-14))
    return v, q, note


def assouplir(M, masque, tours=240, borne=.09):
    """Le glissement, doux et borné, qui mène chaque point de la silhouette du volume à la même place sur la peinture : une lanterne plus haute, un museau plus long."""
    R = len(M); m = np.asarray(Image.fromarray(masque).resize((R, R))); sd = lambda x: np.clip(nd.distance_transform_edt(x) - nd.distance_transform_edt(~x), -18, 18); a, b = nd.gaussian_filter(sd(M), 1), nd.gaussian_filter(sd(m), 1)
    gy, gx = np.gradient(b); Y, X = np.mgrid[:R, :R].astype(float); D = np.zeros((2, R, R)); en = lambda x: nd.map_coordinates(x, (Y + D[0], X + D[1]), order=1, mode='nearest')
    for i in range(tours):
        e = en(b) - a; g = np.stack([en(gy), en(gx)]); D -= nd.gaussian_filter(e * g / ((g ** 2).sum(0) + .04 * e ** 2 + .3), (0, 3, 3)); large = 14 - 8 * i / tours; D = np.clip(nd.gaussian_filter(D, (0, large / 4, large / 4)), -borne * R, borne * R)
    j = lambda x, y: (x & y).sum() / (x | y).sum(); print(f'   assoupli : {j(M, m):.3f} -> {j(M, en(m.astype(float)) > .5):.3f}, au plus {np.abs(D).max() / R:.3f}', flush=True)
    return lambda p: np.column_stack([p[:, 0] + nd.map_coordinates(D[1], ((1 - p[:, 1]) * R - .5, (p[:, 0] + .5) * R - .5), order=1, mode='nearest') / R, p[:, 1] - nd.map_coordinates(D[0], ((1 - p[:, 1]) * R - .5, (p[:, 0] + .5) * R - .5), order=1, mode='nearest') / R, p[:, 2]])


# les héros dont la peinture s'étire pour épouser la silhouette de leur volume
SOUPLES = {'heros_vaure', 'heros_liancade', 'heros_fadou', 'heros_grelotin', 'heros_brezonne', 'heros_darbonne', 'heros_durolle'}
# une tête que la forme tourne ou grossit autrement que la peinture : où elle est peinte (part de la toile), de combien de degrés la reprendre, sa taille peinte pour 1 de volume, et où prendre la couleur des cheveux (rien : coiffé)
TETES = {'heros_lise': (.556, .145, -20, .82, .548, .098), 'heros_vaure': (.465, .155, -30, .92, .41, .11), 'heros_grelotin': (.55, .235, -55, 1), 'heros_brezonne': (.555, .165, -30, 1, .595, .137)}
# une lance que la forme tient un peu autrement : son talon et sa pointe sur la forme, puis sa ligne sur la peinture
HAMPES = {'heros_brezonne': ((.238, .457), (.916, .168), (.1695, .497), (.453, .36), (.609, .279), (.797, .1875), (.894, .1453))}
# une robe noire sous une lumière dorée : ses reflets y feraient des zébrures. Où prendre la vraie couleur de la robe, et jusqu'où va l'arrière-main (part de la longueur)
SOMBRES = {'heros_brezonne': (.66, .58, .45)}


def releve(nom, forme, peinture, sortie, tri=12000, vue=None):
    t0 = time.time(); z = np.load(forme); v = z['v'].astype(float); f = z['f'].astype(np.int64)
    v = np.stack([-v[:, 1], v[:, 2], -v[:, 0]], 1); v, f = composantes(v, f, .002)
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]]]); mx = np.bincount(connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(v), len(v))), directed=False)[1]); print(f'   ATTENTION : forme en morceaux ({1 - mx.max() / mx.sum():.1%} détachés), à regarder de près\n' if mx.max() < .992 * mx.sum() else '', end='')
    im = np.array(Image.open(peinture).convert('RGBA')); H, W = im.shape[:2]; masque = nd.binary_opening(im[..., 3] > 128)
    v, q, note = poser(v, f, masque)
    print(f'{nom} : lacet {np.degrees(q[0]):.0f}°, site {np.degrees(q[1]):.0f}°, roulis {np.degrees(q[2]):.0f}°, taille {q[3]:.2f}, ressemblance {note:.3f}', flush=True)
    ev, ef = enveloppe(v, f); ev = lisser(ev, ef, 6); ev, ef = composantes(ev, ef, .003); hn = normales(ev, ef); n0 = len(ef)
    A = rot(*q[:3]); T = np.array([q[4], q[5], 0]); toile = lambda x: (x @ A.T) * q[3] + T; face = toile(ev)
    lv, lf = ev.astype(np.float32), ef.astype(np.int32)
    for ag in (4, 6, 8):
        if len(lf) > tri * 1.03: lv, lf = fast_simplification.simplify(lv, lf, target_count=tri, agg=ag)
    lv, lf = composantes(lv.astype(float), lf.astype(np.int64), .004); N = len(lv)
    _, pres = cKDTree(ev).query(lv, k=6, workers=4); n = hn[pres].sum(1); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)

    # 1. ce que le peintre voyait de chaque point : tourné vers lui, et devant tout le reste
    R = 512; Zf, _ = tracer(face, ef, R); Zf = np.where(Zf > -1e8, Zf, -9); cadre = lambda p: (np.clip(((1 - p[:, 1]) * R).astype(int), 0, R - 1), np.clip(((p[:, 0] + .5) * R).astype(int), 0, R - 1))
    p = toile(lv); nv = n @ A.T; fond = Zf[cadre(p)] - p[:, 2]
    if nom in TETES:
        # le milieu du crâne : à sa place sur la peinture, un rayon derrière le visage ; sous le menton, la torsion s'éteint
        tu, tw, tour, ech = TETES[nom][:4]; o = np.hypot(p[:, 0] + .5 - tu, 1 - p[:, 1] - tw) < .03; ho = A.T @ ((np.array([tu - .5, 1 - tw, np.percentile(p[o, 2], 90) - .06]) - T) / q[3])
        part = np.clip((.115 - np.linalg.norm((lv - ho) * [1, .9, 1], axis=1) * q[3]) / .035, 0, 1); an = np.radians(tour) * part; co, si = np.cos(an), np.sin(an)
        tourne = lambda x: np.stack([co * x[:, 0] + si * x[:, 2], x[:, 1], co * x[:, 2] - si * x[:, 0]], 1)
        p = toile(tourne(lv - ho) + ho); nv = tourne(n) @ A.T; fond = fond * (1 - part); k = (1 - (1 - ech) * part)[:, None]; m = np.array([tu - .5, 1 - tw]); p[:, :2] = m + (p[:, :2] - m) * k
    vu = np.clip((nv[:, 2] - .22) / .2, 0, 1) * np.clip((.045 - fond) / .015, 0, 1)
    # une cape, une patte, une lame : si minces que leur envers est comme leur endroit
    envers = np.clip((-nv[:, 2] - .22) / .2, 0, 1); mince = envers * np.clip((.07 - fond) / .02, 0, 1)
    # 2. l'autre flanc : un cheval est pareil des deux côtés, à droite comme à gauche de son échine
    corps = lv[(lv[:, 1] > np.percentile(lv[:, 1], 25)) & (lv[:, 1] < np.percentile(lv[:, 1], 55))]; axe = (np.percentile(corps[:, 2], 4) + np.percentile(corps[:, 2], 96)) / 2
    mv = lv * [1, 1, -1] + [0, 0, 2 * axe]; mn = n * [1, 1, -1]; mp = toile(mv); mz = mn @ A.T; mfond = Zf[cadre(mp)] - mp[:, 2]
    miroir = np.clip((mz[:, 2] - .22) / .2, 0, 1) * np.clip((.11 - np.abs(mfond)) / .04, 0, 1)
    # sauf le visage : il n'y en a qu'un. Autour de la tête du cavalier, ce qu'on ne voit pas de face ni de côté n'est que chevelure ou capuche ; sa nuque et son dos, eux, se devinent
    hx, hy = lv[:, 0], lv[:, 1]; x0, x1 = np.percentile(hx, [2, 98]); y0, y1 = hy.min(), np.percentile(hy, 99.5)
    tete = ((hy - y0) / (y1 - y0) > .68) & (np.abs(hx - (x0 + x1) / 2) < .17 * (x1 - x0))
    seul = np.clip(((hy - y0) / (y1 - y0) - .62) / .08, 0, 1) * np.clip((.15 - np.abs((hx - (x0 + x1) / 2) / (x1 - x0))) / .04, 0, 1) * np.clip((n[:, 0] + .35) / .3, 0, 1)
    miroir *= 1 - seul; envers *= 1 - seul
    if nom in TETES: miroir *= 1 - part; envers *= 1 - part; mince *= 1 - part
    # à côté du dessin, on ne trouverait que son liseré de lumière, étiré : mieux vaut deviner
    if nom in SOUPLES: glisse = assouplir(tracer(face, ef, 256)[1] >= 0, masque); p, mp = glisse(p), glisse(mp)
    hampe = np.zeros(N, bool)
    if nom in HAMPES:
        va, vb, *peinte = (np.array([x - .5, 1 - y]) for x, y in HAMPES[nom]); peinte = np.array(peinte); q0 = toile(ev); d = vb - va; L = np.linalg.norm(d); d /= L; bis = np.array([-d[1], d[0]])
        sur_ligne = lambda x: ((x[:, :2] - va) @ d / L, (x[:, :2] - va) @ bis); t, e = sur_ligne(q0); k = np.linspace(.03, .97, 48); a, b = np.zeros(2), np.zeros(2)
        # son axe : ce qui passe devant tout le reste, le long de sa ligne, sans la main qui la serre
        for large in (.03, .024, .018, .018):
            pas = [(x, q0[o, 2].max(), np.median(e[o][q0[o, 2] > q0[o, 2].max() - .012])) for x in k for o in [(np.abs(t - x) < .015) & (np.abs(e - np.polyval(b, t)) < large)] if o.sum() > 3]; x, zz, ee = np.array(pas).T
            ok = np.ones(len(x), bool)
            for _ in range(5): a, b = np.polyfit(x[ok], zz[ok], 1), np.polyfit(x[ok], ee[ok], 1); m = np.abs(np.polyval(a, x) - zz) + np.abs(np.polyval(b, x) - ee); ok = m <= max(np.percentile(m, 70), .004)
        t, e = sur_ligne(toile(lv)); e = e - np.polyval(b, t); ray = np.where(t > .8, .036, .02); prof_l = toile(lv)[:, 2] - np.polyval(a, t) + .009; hampe = (t > -.03) & (t < 1.03) & (np.hypot(e, prof_l) < ray)
        print(f'   hampe : {hampe.sum()} points, écart {m[ok].max():.3f}, décalage {b.round(3)}, profondeur {a.round(3)}')
        # chaque point à la même hauteur de la lance peinte, bien au milieu de son bois
        pl = np.r_[0, np.cumsum(np.linalg.norm(np.diff(peinte, axis=0), axis=1))]; o = np.where(t > .8, 1, .4) * e; p[hampe, :2] = np.stack([np.interp(t, pl / pl[-1], peinte[:, c]) for c in (0, 1)], 1)[hampe] + (o[:, None] * bis)[hampe]
    uv1, dehors = ajuster(np.stack([p[:, 0] + .5, 1 - p[:, 1]], 1), masque); uv2, dehors2 = ajuster(np.stack([mp[:, 0] + .5, 1 - mp[:, 1]], 1), masque)
    dedans, dedans2 = (np.clip((9 - d) / 5, 0, 1) for d in (dehors, dehors2)); vu *= dedans; mince *= dedans; envers *= dedans; miroir *= dedans2
    # l'autre flanc quand les deux se répondent ; sinon la peinture vue au travers, comme sur un calque
    sur = np.maximum(vu, mince); w2 = etaler(miroir * (1 - sur), lf, N, 2); w1 = np.minimum(etaler(np.maximum(sur, envers * (1 - miroir)), lf, N, 2), 1 - w2)
    fr = lambda x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - .12) / .4, 0, 1)); w1, w2 = fr(w1), fr(w2)
    w1[hampe], w2[hampe] = 1, 0

    # 3. le reste emprunte sa couleur à ses voisins bien vus
    rgb = deborder(im[..., :3].astype(float), nd.binary_erosion(im[..., 3] > 200, iterations=2)); rel = np.array(Image.open(pathlib.Path(peinture).parent / 'relief' / pathlib.Path(peinture).name).convert('RGBA').resize((W, H)))[..., 2].astype(float)
    doux = np.stack([nd.gaussian_filter(rgb[..., k], 3.5) for k in range(3)] + [nd.gaussian_filter(rel, 2)], -1); en = lambda uv: doux[np.clip((uv[:, 1] * H).astype(int), 0, H - 1), np.clip((uv[:, 0] * W).astype(int), 0, W - 1)]
    if nom in SOMBRES:
        ru, rv, fin = SOMBRES[nom]; robe = en(np.array([[ru, rv]]))[0]; print('   robe', robe.round()); bete = np.clip((.5 - (hy - y0) / (y1 - y0)) / .05, 0, 1) * np.clip((x0 + fin * (x1 - x0) - hx) / .04, 0, 1) * ~hampe
        for w_, uv_ in ((w1, uv1), (w2, uv2)): k = en(uv_); w_ *= 1 - bete * (k[:, 3] < 110) * np.clip((k[:, :3].sum(1) / robe[:3].sum() - 1.25) / .4, 0, 1)
    s = np.maximum(w1 + w2, 1e-6)[:, None]; c = (en(uv1) * w1[:, None] + en(uv2) * w2[:, None]) / s; bons = np.where(w1 + w2 > .6)[0]
    d, i = cKDTree(np.column_stack([lv[bons], n[bons] * .05])).query(np.column_stack([lv, n * .05]), k=40, workers=4); w = 1 / (d + .006) ** 2; tissu = c[:, 3] > 110
    # le bord du dessin porte un liseré de lumière chaude : on emprunte à la robe, vue bien en face, plutôt qu'à lui
    prof = nd.distance_transform_edt(masque); au = lambda uv: prof[np.clip((uv[:, 1] * H).astype(int), 0, H - 1), np.clip((uv[:, 0] * W).astype(int), 0, W - 1)]
    franc = np.where(w1 > w2, np.clip((au(uv1) - 4) / 10, .02, 1) * np.clip(np.abs(nv[:, 2]) * 1.6 - .4, .05, 1), np.clip((au(uv2) - 4) / 10, .02, 1) * np.clip(mz[:, 2] * 1.6 - .4, .05, 1)); w = w * franc[bons[i]]
    # d'abord étoffe ou non, à la majorité, puis la couleur des seuls voisins de même nature : jamais de la peau mêlée à la cape
    # (la voix des voisins dans l'espace, et celle du même tissu suivi de proche en proche : derrière un poing, la cape reste une cape)
    ab = np.concatenate([lf[:, [0, 1]], lf[:, [1, 2]], lf[:, [2, 0]]]); G = coo_matrix((np.ones(2 * len(ab)), (np.r_[ab[:, 0], ab[:, 1]], np.r_[ab[:, 1], ab[:, 0]])), (N, N)).tocsr(); G.data[:] = 1; dg = np.maximum(np.asarray(G.sum(1)).ravel(), 1)
    x = pr = (tissu[bons[i]] * w).sum(1) / w.sum(1)
    for _ in range(80): x = G @ x / dg; x[bons] = tissu[bons]
    de = etaler((pr + x) / 2, lf, N, 3) > .42
    # un reflet pâle au milieu d'une cape en est encore : les petits trous se bouchent
    ar = np.concatenate([lf[:, [0, 1]], lf[:, [1, 2]], lf[:, [2, 0]]]); ar = ar[~de[ar].any(1)]; ilot = connected_components(coo_matrix((np.ones(len(ar)), (ar[:, 0], ar[:, 1])), (N, N)), directed=False)[1]
    gr = (c[bons[i]] * w[..., None]).sum(1) / w.sum(1, keepdims=True); moy = np.stack([np.bincount(ilot, gr[:, k], N) for k in range(3)] + [np.bincount(ilot, tete, N)], 1) / np.maximum(np.bincount(ilot, minlength=N), 1)[:, None]
    chair = (moy[:, 3] > .5) & ((moy[:, 1] < .9 * moy[:, 0]) | (moy[:, 2] > .75 * moy[:, 0]))  # un visage, une guimpe : à la tête, seul un vrai reflet de l'étoffe compte
    # un reflet est entouré d'étoffe ; un bâton, une lame ne la touchent que d'un bout
    bout = np.concatenate([lf[:, [0, 1]], lf[:, [1, 2]], lf[:, [2, 0]]]); bout = np.r_[bout, bout[:, ::-1]]; bout = bout[~de[bout[:, 0]]]; cerne = np.bincount(ilot[bout[:, 0]], de[bout[:, 1]], N) / np.maximum(np.bincount(ilot[bout[:, 0]], minlength=N), 1)
    de &= ~hampe; de |= ~hampe & (np.bincount(ilot, minlength=N) < N * .012)[ilot] & ~chair[ilot] & (cerne > .12)[ilot]
    w = w * np.where(tissu[bons[i]] == de[:, None], 1, 1e-4)
    c = (c[bons[i]] * w[..., None]).sum(1) / w.sum(1, keepdims=True); c[:, :3] = etaler(c[:, :3], lf, N, 1); c[:, 3] = etaler(np.where(de, 255., 0.), lf, N, 1)

    if nom in SOMBRES:
        k = c[:, :3].sum(1, keepdims=True); k = c[:, :3] * np.minimum(1, robe[:3].sum() * 1.15 / np.maximum(k, 1)); g = (bete * (1 - c[:, 3] / 255))[:, None]; c[:, :3] = c[:, :3] * (1 - g) + (.35 * k + .65 * robe[:3]) * g

    if len(TETES.get(nom, ())) > 4:  # le crâne que le peintre ne voit pas est tout en cheveux
        k = (part * (1 - np.clip(w1 + w2, 0, 1)) * np.clip((n[:, 1] + .75) / .3, 0, 1))[:, None]; c[:, :3] = c[:, :3] * (1 - k) + en(np.array([TETES[nom][4:]]))[0, :3] * k; c[:, 3] *= 1 - k[:, 0]

    # 4. d'aplomb, les pieds au sol, tournant autour du milieu de ses appuis ; les pattes relevées sur la peinture trouvent leur place en profondeur
    k = q[3]; bas = np.percentile(lv[:, 1], .2); membres = []
    An = A * k
    for hx, hy, px, py, large, phase in lire(pathlib.Path(__file__).parents[2] / 'apps/client/src/rendu/anatomie.ts', nom)['membres']:
        # une patte levée plus haut sur la forme que sur la peinture : on cherche un peu plus loin
        for pres in (1.1, 1.6, 2.2, 3):
            o = np.hypot(p[:, 0] - px, p[:, 1] - py) < large * pres
            if o.sum() >= 4: break
        if pres > 1.1: print(f'   patte cherchée à {pres} largeurs', px, py)
        if o.sum() < 4: print('   patte introuvable', px, py); continue
        devant = p[o, 2].max(); o &= p[:, 2] > devant - .1; pied = lv[o].mean(0)
        # la hanche : à sa place sur la peinture, dans le plan de sa patte
        m = np.array([[An[0, 0], An[0, 1]], [An[1, 0], An[1, 1]]]); hz = axe + (pied[2] - axe) * .9; h = np.linalg.solve(m, np.array([hx - T[0] - An[0, 2] * hz, hy - T[1] - An[1, 2] * hz])); membres.append((np.array([h[0], h[1], hz]), pied, large / k, phase))
    # peinte en plein bond, une monture flotterait : ses deux sabots les plus bas touchent terre
    ys = sorted(m[1][1] for m in membres); bas = max(bas, ys[1] - .027 / k) if len(ys) > 1 else bas
    X = np.array([m[1][0] for m in membres]); O = np.array([(X.min() + X.max()) / 2, bas, axe]); g = (lv - O) * k
    r = lambda x: [round(float(y), 3) for y in x]; membres = [r([*(h - O) * k, *(pd - O) * k, l * k, ph]) for h, pd, l, ph in membres]
    print(f'   {n0} -> {len(lf)} faces, {N} points, vus {np.mean(w1 > .5):.2f}, miroir {np.mean((w2 > .5) & (w1 <= .5)):.2f}, à côté {np.mean(dehors > 6):.3f}, {time.time() - t0:.0f} s', flush=True)
    ecrire(nom, sortie, g, n, lf, uv1, uv2, w1, w2, c[:, 3] / 255, c[:, :3], membres)
    if vue: apercu(vue, g, n, lf, uv1, uv2, w1, w2, c[:, :3], rgb, membres)


def ranger(som, I, q):
    """Un en-tête, puis des colonnes d'écarts d'un sommet au suivant, octets forts et faibles séparés, le tout en gzip ; `rendu/cavalier.ts` fait le chemin inverse."""
    def ecarts(x):
        d = np.diff(x.astype(np.int32), axis=0, prepend=0); d = (((d << 1) ^ (d >> 31)) & 0xFFFFFFFF).astype(np.uint32); return [d & 255, (d >> 8) & 255, (d >> 16) & 255]
    corps = []
    for a, m in (('p', 3), ('u', 4)):
        for k in range(m): corps += ecarts(som[a][:, k])
    for a, m in (('n', 3), ('s', 3), ('t', 3)):
        for k in range(m): corps.append(np.diff(som[a][:, k].astype(np.int32), prepend=0) & 255)
    corps += ecarts(I.reshape(-1))
    return gzip.compress(struct.pack('<IIf', len(som), I.size, q) + b''.join(c.astype(np.uint8).tobytes() for c in corps), 9, mtime=0)


def ecrire(nom, sortie, v, n, f, uv1, uv2, w1, w2, etoffe, couleur, membres):
    # l'ordre d'apparition : le cache de la carte graphique y gagne, et le fichier aussi
    plat = f.reshape(-1); _, prem = np.unique(plat, return_index=True); vus = plat[np.sort(prem)]; ordre = np.full(len(v), -1, np.int64); ordre[vus] = np.arange(len(vus)); I = ordre[f]
    q = np.abs(v).max(); som = np.zeros(len(vus), dtype=[('p', '<i2', 3), ('u', '<i2', 4), ('n', 'i1', 3), ('s', 'u1', 3), ('t', 'u1', 3)])
    som['p'] = np.round(v[vus] / q * 32767); som['n'] = np.round(n[vus] * 127); som['u'] = np.round(np.clip(np.stack([uv1[:, 0], 1 - uv1[:, 1], uv2[:, 0], 1 - uv2[:, 1]], 1), 0, 1)[vus] * 32767)
    som['s'] = np.round(np.clip(np.stack([w1, w2, etoffe], 1), 0, 1)[vus] * 255)
    lin = np.where(couleur <= 10.3, couleur / 255 / 12.92, ((couleur / 255 + .055) / 1.055) ** 2.4); som['t'] = np.round(np.sqrt(np.clip(lin, 0, 1)[vus]) * 255)
    o = ranger(som, I, q); pathlib.Path(sortie).write_bytes(o)
    j = pathlib.Path(__file__).parents[2] / 'apps/client/src/rendu/cavaliers.json'; d = json.loads(j.read_text()); d[nom] = dict(tri=len(I), v=f'{zlib.crc32(o):08x}', membres=membres)
    j.write_text('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(d[k])}' for k in sorted(d)) + '\n}\n'); print(f'   {len(o) // 1024} Ko', flush=True)


def apercu(chemin, v, n, f, uv1, uv2, w1, w2, c, rgb, membres, R=460):
    H, W = rgb.shape[:2]; tout = []
    for site in (12, 32):
        rang = []
        for lacet in (0, -40, -90, -140, 180, 90, 40):
            A = rot(0, np.radians(site), 0) @ rot(np.radians(lacet), 0, 0); p = v @ A.T; p[:, 1] += .1; P = p.copy(); P[:, :2] *= .8; Z, T = tracer(P, f, R); m = T >= 0; t = T[m]
            Y, X = np.where(m); a, b, d = (P[f[t, k]] for k in range(3)); ax, ay = (a[:, 0] + .5) * R, (1 - a[:, 1]) * R; bx, by = (b[:, 0] + .5) * R, (1 - b[:, 1]) * R; cx, cy = (d[:, 0] + .5) * R, (1 - d[:, 1]) * R
            D = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); e1 = ((X + .5 - ax) * (cy - ay) - (cx - ax) * (Y + .5 - ay)) / D; e2 = ((bx - ax) * (Y + .5 - ay) - (X + .5 - ax) * (by - ay)) / D; B = np.stack([1 - e1 - e2, e1, e2], 1)[..., None]
            lu = lambda uv: (lambda u: rgb[np.clip((u[:, 1] * H).astype(int), 0, H - 1), np.clip((u[:, 0] * W).astype(int), 0, W - 1)])((uv[f[t]] * B).sum(1)); k1, k2 = (w1[f[t]][..., None] * B).sum(1), (w2[f[t]][..., None] * B).sum(1); k3 = np.maximum(1 - k1 - k2, 0) ** 2; cc = (c[f[t]] * B).sum(1); nn = (n[f[t]] * B).sum(1) @ A.T; nn /= np.linalg.norm(nn, axis=1, keepdims=True)
            col = (lu(uv1) * k1 + lu(uv2) * k2 + cc * k3) / (k1 + k2 + k3); L = np.array([-.45, .75, .5]); L /= np.linalg.norm(L)
            o = np.full((R, R, 3), (104, 112, 84), float); o[m] = col * (.55 + .75 * np.clip(nn @ L, 0, 1))[:, None]
            if site == 32:
                for h in membres:
                    for q in np.linspace(0, 1, 30):
                        x = (np.array(h[:3]) * (1 - q) + np.array(h[3:6]) * q) @ A.T; x[1] += .1; x[:2] *= .8; o[min(R - 1, int((1 - x[1]) * R)), min(R - 1, int((x[0] + .5) * R))] = (255, 255, 0)
            rang.append(o)
        tout.append(np.hstack(rang))
    Image.fromarray(np.clip(np.vstack(tout), 0, 255).astype(np.uint8)).save(chemin)


if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('nom'); p.add_argument('forme'); p.add_argument('peinture'); p.add_argument('sortie'); p.add_argument('--tri', type=int, default=12000); p.add_argument('--vue'); a = p.parse_args()
    releve(a.nom, a.forme, a.peinture, a.sortie, a.tri, a.vue)
