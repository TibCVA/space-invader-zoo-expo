"""Une forme brute + la peinture d'une créature + son relevé d'articulations -> la créature en volume du jeu.

usage : monter.py coque  NOM forme.vox.npz coques/        (la forme fermée et calée, une fois pour toutes)
        monter.py monter NOM coques/ [--tri 9000] [--vue apercu.png]

La forme est calée sur la peinture, puis étirée jusqu'à épouser son contour ; une dentelle de petits carreaux porte ce que
le volume n'a pas su rendre (cordes, barbes, bords de cape, flammes) et le trait d'encre du tour. Chaque point sait où il est
sur la peinture : vue sous l'angle du peintre, la créature EST son dessin. Les os viennent de `squelettes.py`.
Repère : x vers la droite de la toile, y en haut, z vers le spectateur ; la toile vaut 1.
"""
import argparse, gzip, json, pathlib, struct, sys, time, zlib
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import cKDTree
ICI = pathlib.Path(__file__).resolve().parent; RACINE = ICI.parents[1]
sys.path.insert(0, str(ICI.parent / 'figures3d'))
from squelettes import FICHES  # noqa: E402
from relever import assouplir, caler, composantes, deborder, enveloppe, etaler, lisser, normales, rot, tracer  # noqa: E402
import fast_simplification  # noqa: E402
TOILES = RACINE / 'apps/client/public/img/creatures'
# le contour se lit dans le champ de distance du relief (tools/figures.py) : il porte jusqu'à .044 de la toile
BANDE = .03


def peinture(nom):
    im = np.array(Image.open(TOILES / f'{nom}.webp').convert('RGBA')); return im, nd.binary_opening(im[..., 3] > 128)


def relief(Z, couvert, H):
    """La profondeur d'une articulation : celle de la peau peinte là, ou de la plus proche, moins son rayon."""
    i = nd.distance_transform_edt(~couvert, return_distances=False, return_indices=True)
    def prof(u, w, r):
        y, x = int(np.clip(w * H, 0, H - 1)), int(np.clip(u * H, 0, H - 1)); k = 4; m = couvert[max(0, y - k):y + k + 1, max(0, x - k):x + k + 1]; z = Z[max(0, y - k):y + k + 1, max(0, x - k):x + k + 1][m]
        return (np.median(z) if len(z) else Z[i[0][y, x], i[1][y, x]]) - r
    return prof


def coque(nom, forme, ou):
    t0 = time.time(); z = np.load(forme); v = z['v'].astype(float); f = z['f'].astype(np.int64)
    v = np.stack([-v[:, 1], v[:, 2], -v[:, 0]], 1); v, f = composantes(v, f, .0015); _, masque = peinture(nom)
    mieux = None
    for k in range(4):
        w = v @ rot(np.pi / 2 * k, 0, 0).T; q, note = caler(w, f, masque)
        if mieux is None or note > mieux[1] + .012: mieux = (q, note, w)
        if k == 0 and note > .86: break
    q, note, v = mieux
    ev, ef = enveloppe(v, f, R=320, remplir=True); ev = lisser(ev, ef, 5)
    # la coque déborde d'un demi-carreau tout autour : une dent de fourche en sortirait deux fois trop grosse
    ev -= normales(ev, ef) * .7 * (v.max(0) - v.min(0)).max() / 319; ev, ef = composantes(ev, ef, .003)
    pathlib.Path(ou).mkdir(exist_ok=True, parents=True); np.savez_compressed(f'{ou}/{nom}.npz', v=ev.astype(np.float32), f=ef.astype(np.int32), q=q, note=note)
    print(f'{nom} : lacet {np.degrees(q[0]):.0f}, site {np.degrees(q[1]):.0f}, roulis {np.degrees(q[2]):.0f}, ressemblance {note:.3f}, {len(ef)} faces, {time.time() - t0:.0f} s', flush=True)


def segment(p, a, b):
    """Distance de chaque point au segment, et où il s'y projette."""
    d = b - a; t = np.clip(((p - a) @ d) / max(d @ d, 1e-12), 0, 1); return np.linalg.norm(p - a - t[:, None] * d, axis=1), t


def os_de(fiche, prof):
    """Les os : nom, parent, tête, bout, rayons. Une articulation est relevée sur la peinture : [u, v, rayon, recul éventuel]."""
    J = {}
    for n, a in fiche['points'].items():
        u, w, r = a[:3]; J[n] = (np.array([u - .5, 1 - w, prof(u, w, r) - (a[3] if len(a) > 3 else 0)]), r)
    os = []; bout = lambda a, b: (J[a][0], J[b][0], J[a][1], J[b][1])
    for n, (parent, *pts) in fiche['os'].items():
        if n.endswith('!'): seg = [bout(a, b) for a, b in pts]; os.append(dict(nom=n[:-1], parent=parent, seg=seg, a=seg[0][0], b=seg[-1][1])); continue
        for i, (a, b) in enumerate(zip(pts[:-1], pts[1:])): os.append(dict(nom=n if i == 0 else f'{n}{i + 1}', parent=(parent if i == 0 else (n if i == 1 else f'{n}{i}')), seg=[bout(a, b)], a=J[a][0], b=J[b][0]))
    # un os vient toujours après celui qui le porte
    rangs, reste = [], os
    while reste:
        faits = {o['nom'] for o in rangs}; pris = [o for o in reste if o['parent'] is None or o['parent'] in faits]; assert pris, [(o['nom'], o['parent']) for o in reste]
        rangs += pris[:1]; reste = [o for o in reste if o is not pris[0]]
    os = rangs
    noms = [o['nom'] for o in os]
    for o in os:
        assert o['parent'] is None or o['parent'] in noms, (o['nom'], o['parent']); o['p'] = -1 if o['parent'] is None else noms.index(o['parent'])
    return os


def rapports(p, os, plan=False):
    """La distance de chaque point à chaque os, rapportée à sa grosseur : 1 à la surface. `plan` : sur la toile, sans la profondeur."""
    k = 2 if plan else 3; R = np.full((len(p), len(os)), 1e9)
    for i, o in enumerate(os):
        for a, b, ra, rb in o['seg']: d, t = segment(p[:, :k], a[:k], b[:k]); R[:, i] = np.minimum(R[:, i], d / (ra * (1 - t) + rb * t))
    return R


def poids(p, os, raides, f=None, n=0, seuls=None):
    """À quel os tient chaque point : le plus proche, rapporté à sa grosseur ; seuls ses voisins d'articulation partagent."""
    N = len(os); R = rapports(p, os)
    # une hampe fine passe devant un corps bien plus épais : ce qui est dessus est à elle
    for i, o in enumerate(os):
        if o['nom'] not in raides or max(max(s[2:]) for s in o['seg']) > .03: continue
        for a, b, ra, rb in o['seg']:
            d, t = segment(p[:, :2], a[:2], b[:2]); c = ra * (1 - t) + rb * t; z = a[2] * (1 - t) + b[2] * t - p[:, 2]; m = (d < 1.35 * c) & (np.abs(z) < 2.6 * c + .012); R[m, i] = np.minimum(R[m, i], .5 * d[m] / c[m])
    # le tissu d'une voile ne tient qu'à elle : `seuls` dit, point par point, quels os il a le droit de suivre
    if seuls is not None: R = np.where(seuls, R, R + 50)
    chef = R.argmin(1); lie = np.eye(N, dtype=bool)
    for i, o in enumerate(os):
        if o['p'] >= 0 and o['nom'] not in raides and os[o['p']]['nom'] not in raides: lie[i, o['p']] = lie[o['p'], i] = True
    w = np.exp(-3.2 * (R - R.min(1, keepdims=True)) / np.maximum(.35, R.min(1, keepdims=True))) * lie[chef]
    w /= w.sum(1, keepdims=True)
    if f is not None: w = etaler(w, f, len(p), n)
    return w, chef


def draper(p, W, chef, os, fiche):
    """Une robe est d'un seul tissu : elle tient à la taille, et passe sans couture du pan arrière au pan avant. Seules les bottes tiennent aux jambes."""
    if 'botte_d' not in fiche['points']: return W, chef
    J = {n: (np.array([a[0] - .5, 1 - a[1]]), a[2]) for n, a in fiche['points'].items()}; rang = {o['nom']: i for i, o in enumerate(os)}; q = p[:, :2]; y = q[:, 1]; lisse = lambda t: (lambda t: t * t * (3 - 2 * t))(np.clip(t, 0, 1))
    W, chef = W.copy(), chef.copy(); jambes = [rang[f'{a}_{c}'] for a in ('cuisse', 'jambe', 'pied') for c in 'dg']; tissu = [i for n, i in rang.items() if n.startswith('jupe')]
    corps = np.isin(chef, jambes + tissu + [rang['bassin']])
    for c in 'dg':
        l = [J[f'{a}_{c}'] for a in ('botte', 'cheville', 'orteil')]; R = np.min([(lambda d, t: d / (ra * (1 - t) + rb * t))(*segment(q, a, b)) for (a, ra), (b, rb) in zip(l[:-1], l[1:])], 0); b = corps & (R < 1.5) & (y < l[0][0][1] + .01)
        D = rapports(p[b], [os[rang[f'jambe_{c}']], os[rang[f'pied_{c}']]]); w = np.exp(-3.2 * (D - D.min(1, keepdims=True)) / np.maximum(.35, D.min(1, keepdims=True))); W[b] = 0; W[np.ix_(b, [rang[f'jambe_{c}'], rang[f'pied_{c}']])] = w / w.sum(1, keepdims=True); chef[b] = rang[f'pied_{c}']; corps &= ~b
    haut = J['taille'][0][1]; h = lisse((haut - .02 - y) / .13) * corps
    reste = W.copy(); reste[:, rang['bassin']] += reste[:, jambes + tissu].sum(1); reste[:, jambes + tissu] = 0; pans = np.zeros_like(W); X = []
    for n in ('jupe_ar', 'jupe', 'jupe_av'): l = [J[f'{n}{k}'][0] for k in (3, 2, 1)]; X.append(np.interp(y, [a[1] for a in l], [a[0] for a in l]))
    a, b = lisse((q[:, 0] - X[0]) / np.maximum(X[1] - X[0], .03)), lisse((q[:, 0] - X[1]) / np.maximum(X[2] - X[1], .03))
    for n, part in (('jupe_ar', 1 - a), ('jupe', a * (1 - b)), ('jupe_av', a * b)): v = lisse((J[f'{n}2'][0][1] + .06 - y) / .12); pans[:, rang[n]] = part * (1 - v); pans[:, rang[f'{n}2']] = part * v
    W = np.where(corps[:, None], reste * (1 - h[:, None]) + pans * h[:, None], W); chef = np.where(corps & (h > .5), rang['jupe'], chef); return W, chef


def nappes(t, f, os, Zf, Tf, voiles, H, chair=()):
    """Une aile est trop mince pour rester entière dans la forme : elle devient une voile, tendue sur la peinture.
    `chair` : le bras d'une aile, qui garde son épaisseur.
    Sa profondeur est une surface courbe et lisse, réglée sur ce que la forme en a gardé. Rend les faces du corps seul, et la voile."""
    cotes = sorted({next(v for v in voiles if o['nom'].startswith(v)) for o in os if o['nom'].startswith(tuple(voiles))}); de = np.array([next((cotes.index(v) for v in cotes if o['nom'].startswith(v)), -1) if o['nom'] not in chair else -1 for o in os])
    def a_qui(R):
        # ce qui est dans l'épaisseur du corps est au corps, si près que soit l'aile
        q = de[R.argmin(1)]; q[(R[:, de < 0].min(1) < 1.05) & (q >= 0)] = -1; return q
    qui = a_qui(rapports(t, os)); ici = np.where(Tf >= 0, np.median(qui[f[np.maximum(Tf, 0)]], axis=2), -1)
    # une cape garde son volume là où le corps la cache : on ne voit pas au travers quand la créature tourne
    m = t[f].mean(1); dessous = ici[np.clip(((1 - m[:, 1]) * H).astype(int), 0, H - 1), np.clip(((m[:, 0] + .5) * H).astype(int), 0, H - 1)] < 0; cape = np.isin(np.median(qui[f], axis=1), [k for k, v in enumerate(cotes) if v.startswith('cape')])
    corps = f[((qui[f] < 0).sum(1) >= 2) | (cape & dessous)]
    Y, X = np.mgrid[0:H, 0:H]; x, y = (X / H - .5).ravel(), (1 - Y / H).ravel(); base = lambda x, y: np.stack([np.ones_like(x), x, y, x * x, x * y, y * y], 1)
    # hors de ce que la forme couvre, un point de la peinture est à l'os le plus proche
    n = 160; gy, gx = np.mgrid[0:n, 0:n]; g = np.stack([gx.ravel() / n - .5, 1 - gy.ravel() / n], 1)
    pres = de[rapports(g, os, True).argmin(1)].reshape(n, n)[(Y * n) // H, (X * n) // H]; Z = np.full((H, H), -9.)
    for k in range(len(cotes)):
        m = (ici == k).ravel()
        if m.sum() < 400: continue
        j = np.where(m)[0]; j = j[:: max(1, len(j) // 20000)]; B, z = base(x[j], y[j]), Zf.ravel()[j]; w = np.ones(len(j))
        for _ in range(12): c = np.linalg.lstsq(B * w[:, None], z * w, rcond=None)[0]; e = np.abs(B @ c - z); w = 1 / np.sqrt(np.maximum(e, .01))
        lo, hi = np.percentile(z, [4, 96]); o = ((ici == k) | ((ici < 0) & (pres == k))).ravel(); Z.ravel()[o] = np.clip(base(x[o], y[o]) @ c, lo, hi)
    return corps, Z


def redresser(t, f, fiche, H):
    """De face, une hampe est droite ; en profondeur, la forme l'a souvent pliée là où elle croise un bras ou un écu. On la remet d'aplomb,
    sans la bouger dans la main qui la tient."""
    J = {n: np.array([a[0] - .5, 1 - a[1]]) for n, a in fiche['points'].items()}; R = {n: a[2] for n, a in fiche['points'].items()}; Zf = None
    for n, (_, *pts) in fiche['os'].items():
        if not n.endswith('!'): continue
        noms = [pts[0][0], *[b for _, b in pts]]; A, B = J[noms[0]], J[noms[-1]]
        if max(R[k] for k in noms) > .03 or np.linalg.norm(B - A) < .35 or any(segment(J[k][None], A, B)[0][0] > .025 for k in noms): continue
        if Zf is None: Zf, Tf = tracer(t, f, H); Zf = np.where(Tf >= 0, Zf, -9.)
        d, s = segment(t[:, :2], A, B); c = np.interp(s, [segment(J[k][None], A, B)[1][0] for k in noms], [R[k] for k in noms])
        cy, cx = np.clip(((1 - t[:, 1]) * H).astype(int), 0, H - 1), np.clip(((t[:, 0] + .5) * H).astype(int), 0, H - 1); vis = (Zf[cy, cx] - t[:, 2] < .01) & (d < .8 * c) & (s > 0) & (s < 1)
        N = 48; b = np.minimum((s * N).astype(int), N - 1); z = np.array([np.median(t[vis & (b == k), 2] - .6 * c[vis & (b == k)]) if (vis & (b == k)).sum() > 5 else np.nan for k in range(N)]); x = (np.arange(N) + .5) / N; ok = ~np.isnan(z)
        if ok.sum() < N * .5: continue
        z = nd.gaussian_filter1d(nd.median_filter(np.interp(x, x[ok], z[ok]), 5), 1)
        mains = [(segment(J[k][None], A, B), k) for k in J if k.startswith(('main', 'doigts'))]; mains = [m[0][1][0] for m in mains if m[0][0][0] < .045]; w = np.ones(N)
        for _ in range(20): p = np.polyfit(x, z, 1, w=w); w = 1 / np.sqrt(np.maximum(np.abs(np.polyval(p, x) - z), .004))
        if mains: h = float(np.mean(mains)); p[1] += np.interp(h, x, z) - np.polyval(p, h)
        dz = np.polyval(p, x) - z; de = np.interp(s, x, dz)
        if np.abs(dz).max() < .012: continue
        part = np.clip(1 - (d - 1.35 * c - .004) / .01, 0, 1) * np.clip(1 - (np.abs(t[:, 2] - np.interp(s, x, z)) - 2.4 * c - .008) / .012, 0, 1)
        for m, (parent, *q) in fiche['os'].items():
            # ce qui pend à la hampe la suit
            if parent != n[:-1] or m.endswith('!'): continue
            dm = np.min([segment(t[:, :2], J[a], J[b])[0] / (.5 * (R[a] + R[b])) for a, b in zip(q[:-1], q[1:])], 0); h = segment(J[q[0]][None], A, B)[1][0]; o = (dm < 1.6) & (np.abs(t[:, 2] - np.interp(h, x, z)) < .1) & (part < .5); part[o] = 1; de[o] = np.interp(h, x, dz)
        t = t.copy(); t[:, 2] += part * de; Zf = None; print(f'   {n[:-1]} redressée, au plus {np.abs(dz).max():.3f}', flush=True)
    return t


def dentelle(im, masque, couvert, Z, voile=None, C=52):
    """Les petits carreaux derrière le volume : le tour de la figure, et tout ce que la forme n'a pas."""
    H = len(masque); a = im[..., 3] > 40; loin = nd.distance_transform_edt(~a) / H; besoin = (loin < BANDE) & ~nd.binary_erosion(couvert, iterations=2)
    c = H / C; g = np.zeros((C, C), bool)
    for y in range(C):
        for x in range(C): g[y, x] = besoin[int(y * c):int((y + 1) * c), int(x * c):int((x + 1) * c)].any()
    # la profondeur du bord le plus proche, prolongée sans à-coups
    su = couvert if voile is None else couvert | (voile > -5); Z = Z if voile is None else np.where(couvert, Z, voile)
    i = nd.distance_transform_edt(~su, return_distances=False, return_indices=True); P = nd.gaussian_filter(Z[i[0], i[1]], 7)
    num = -np.ones((C + 1, C + 1), int); pts, tri = [], []
    def coin(y, x):
        if num[y, x] < 0:
            num[y, x] = len(pts); py, px = min(H - 1, int(y * c)), min(H - 1, int(x * c)); pts.append((x / C - .5, 1 - y / C, P[py, px] - .012))
        return num[y, x]
    for y, x in zip(*np.where(g)):
        q = [coin(y, x), coin(y, x + 1), coin(y + 1, x + 1), coin(y + 1, x)]
        tri += [[q[0], q[3], q[2]], [q[0], q[2], q[1]]] if (x + y) % 2 else [[q[0], q[3], q[1]], [q[1], q[3], q[2]]]
    return np.array(pts, float).reshape(-1, 3), np.array(tri, int).reshape(-1, 3)


def alleger(v, f, tri):
    lv, lf = v.astype(np.float32), f.astype(np.int32)
    for ag in (4, 6, 8):
        if len(lf) > tri * 1.03: lv, lf = fast_simplification.simplify(lv, lf, target_count=tri, agg=ag)
    return composantes(lv.astype(float), lf.astype(np.int64), .003)


def monter(nom, ou, tri=9000, vue=None):
    t0 = time.time(); z = np.load(f'{ou}/{nom}.npz'); ev, ef, q = z['v'].astype(float), z['f'].astype(np.int64), z['q']; fiche = FICHES[nom]
    im, masque = peinture(nom); H = len(masque); A = rot(*q[:3]); L = rot(q[0], 0, 0); T = np.array([q[4], q[5], 0])
    # 1. sur la toile, puis étirée jusqu'au contour peint
    t = (ev @ A.T) * q[3] + T; plein = lambda p, f, R: tracer(p, f, R)[1] >= 0
    glisse = assouplir(plein(t, ef, 320), masque, 300, float(z['borne']) if 'borne' in z else .09); t2 = glisse(t); t = t2
    # ce que la forme a inventé à côté de la peinture (une dent de fourche de plus) s'en va
    loin = nd.distance_transform_edt(~masque)[np.clip(((1 - t[:, 1]) * H).astype(int), 0, H - 1), np.clip(((t[:, 0] + .5) * H).astype(int), 0, H - 1)] > .008 * H
    ef = ef[~loin[ef].any(1)]; k = np.unique(ef); n = np.full(len(t), -1); n[k] = np.arange(len(k)); t, ef = composantes(t[k], n[ef], .003); t = redresser(t, ef, fiche, H)
    # les ailes à part
    voiles = fiche.get('voiles', ('aile_d', 'aile_g', 'cape')); voile = None
    if any(k.startswith(tuple(voiles)) for k in fiche['os']) and voiles:
        Zf, Tf = tracer(t, ef, H); sur = Zf.copy(); os0 = os_de(fiche, relief(np.where(Tf >= 0, sur, -9.), Tf >= 0, H))
        corps, voile = nappes(t, ef, os0, Zf, Tf, voiles, H, fiche.get('chair', ())); k = np.unique(corps); n = np.full(len(t), -1); n[k] = np.arange(len(k)); t, ef = composantes(t[k], n[corps], .01)
    # d'aplomb : on défait le regard plongeant du peintre, seul son trois-quarts reste
    vers = lambda p: (p - T) @ A @ L.T
    g = vers(t)
    hn = normales(g, ef); hp = normales(t, ef)
    lv, lf = alleger(np.hstack([g]), ef, tri)
    # chaque point allégé retrouve sa place sur la toile
    d, i = cKDTree(g).query(lv, k=4, workers=4); w = 1 / (d + 1e-5); w /= w.sum(1, keepdims=True); face = (t[i] * w[..., None]).sum(1)
    n = hn[i].sum(1); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); nf = hp[i].sum(1); nf /= np.maximum(np.linalg.norm(nf, axis=1, keepdims=True), 1e-9)
    # 2. ce que le peintre voyait
    Zf, Tf = tracer(t, ef, H); couvert = Tf >= 0; Zf = np.where(couvert, Zf, -9.)
    Zl, Tl = tracer(face, lf, H); couvert_l = Tl >= 0; iou = (couvert_l & masque).sum() / (couvert_l | masque).sum()
    cy, cx = np.clip(((1 - face[:, 1]) * H).astype(int), 0, H - 1), np.clip(((face[:, 0] + .5) * H).astype(int), 0, H - 1); fond = nd.maximum_filter(Zf, 3)[cy, cx] - face[:, 2]
    vu = np.clip((nf[:, 2] - .2) / .22, 0, 1) * np.clip((.05 - fond) / .02, 0, 1); envers = np.clip((-nf[:, 2] - .2) / .22, 0, 1) * np.clip((.3 - fond) / .05, 0, 1)
    # 3. les os : la profondeur d'une articulation est celle de la peau peinte là, moins son rayon
    ou = couvert_l if voile is None else couvert_l | (voile > -5); prof = relief(Zl if voile is None else np.where(couvert_l, Zl, voile), ou, H)
    os = os_de(fiche, prof); raides = set(fiche.get('raides', []))
    W, chef = draper(face, *poids(face, os, raides, lf, 3), os, fiche)
    nomme = {o['nom']: i for i, o in enumerate(os)}
    def cordes(p, W):
        # une corde tendue entre deux os : chaque point tient à l'un et à l'autre selon sa place
        for a, pa, b, pb in fiche.get('cordes', []):
            A, B = (np.array([fiche['points'][k][0] - .5, 1 - fiche['points'][k][1]]) for k in (pa, pb)); d, t = segment(p[:, :2], A, B); o = (d < .016) & (t > .02) & (t < .98); W[o] = 0; W[o, nomme[a]] = 1 - t[o]; W[o, nomme[b]] = t[o]
        return W
    # 4. la dentelle
    dv, df = dentelle(im, masque, couvert_l, Zl, voile); px = (np.clip(((1 - dv[:, 1]) * H).astype(int), 0, H - 1), np.clip(((dv[:, 0] + .5) * H).astype(int), 0, H - 1))
    # une voile se laisse tendre bien plus que la peau : le jeu la reconnaît à cette marque
    sorte = np.ones(len(dv)) if voile is None else np.where((voile > -5)[px] | (voile > -5)[np.maximum(px[0] - 8, 0), px[1]] | (voile > -5)[np.minimum(px[0] + 8, H - 1), px[1]], .78, 1)
    bord = np.where((vu > .2) | (fond < .06))[0]; d, i = cKDTree(face[bord][:, :2]).query(dv[:, :2], k=5, workers=4); w = 1 / (d + .004) ** 2; w /= w.sum(1, keepdims=True); Wd = (W[bord[i]] * w[..., None]).sum(1); 
    pans = [k for k in voiles if k.startswith('cape') and any(o['nom'].startswith(k) for o in os)] if voile is not None else []; tissu = np.zeros(len(dv), bool); seuls = None
    if pans:
        a_elle = np.array([o['nom'].startswith(tuple(pans)) for o in os]); tissu = ((voile > -5) & ~couvert_l)[px]; seuls = np.where(tissu[:, None], a_elle[None], True)
        R = rapports(dv, os, True); tissu &= R[:, a_elle].min(1) < R[:, ~a_elle].min(1) * 1.6; seuls = np.where(tissu[:, None], a_elle[None], True); sorte[tissu] = 1
    Ws, _ = draper(dv, *poids(dv, os, raides, seuls=seuls), os, fiche); loin = np.maximum(np.clip((d[:, :1] - .02) / .03, 0, 1), tissu[:, None]); Wd = cordes(dv, Wd * (1 - loin) + Ws * loin)
    # 5. les couleurs devinées : celles des voisins bien vus
    rgb = deborder(im[..., :3].astype(float), nd.binary_erosion(im[..., 3] > 200, iterations=2)); rel = np.array(Image.open(TOILES / 'relief' / f'{nom}.webp').convert('RGBA').resize((H, H)))[..., 2].astype(float)
    doux = np.stack([nd.gaussian_filter(rgb[..., k], 3) for k in range(3)] + [nd.gaussian_filter(rel, 2)], -1); c = doux[cy, cx]; prf = nd.distance_transform_edt(masque)[cy, cx]
    tetes = np.isin(chef, [i for i, o in enumerate(os) if o['nom'] in fiche.get('visage', [])]); envers = envers * ~tetes
    w1 = etaler(np.maximum(vu, envers), lf, len(lv), 1); w1 = (lambda t: t * t * (3 - 2 * t))(np.clip((w1 - .1) / .5, 0, 1))
    # le liseré d'or du bord n'est pas la couleur de l'étoffe : on la prend plus avant, là où la figure est assez large
    large = nd.maximum_filter(nd.distance_transform_edt(masque), 41)[cy, cx]; bons = np.where((vu > .6) & (prf > np.clip(large * .45, 3, 14)))[0]; bw = W[bons]
    d, i = cKDTree(np.column_stack([face[bons], nf[bons] * .04, bw * .12])).query(np.column_stack([face, nf * .04, W * .12]), k=24, workers=4); w = 1 / (d + .015) ** 2; w /= w.sum(1, keepdims=True); c = (c[bons[i]] * w[..., None]).sum(1); c = etaler(c, lf, len(lv), 2)
    # 6. tout ensemble, les pieds au sol, autour du milieu des appuis
    dg = vers(dv); dn = np.tile([0, .25, .97], (len(dv), 1)); N = len(lv)
    V = np.vstack([lv, dg]); nn = np.vstack([n, dn]); F = np.vstack([lf, df + N]); UV = np.vstack([face[:, :2], dv[:, :2]]); WW = np.vstack([W, Wd]); w1 = np.r_[w1, np.ones(len(dv))]; carte = np.r_[np.zeros(N), sorte]
    c = np.vstack([c, doux[px]])
    for o in os: o['a'], o['b'] = vers(o['a'][None])[0], vers(o['b'][None])[0]
    pieds = [o for o in os if o['nom'].startswith('pied')]; sol = np.percentile(lv[:, 1], .25)
    bas = {o['nom']: np.percentile(lv[chef == os.index(o), 1], 3) if (chef == os.index(o)).sum() > 8 else o['b'][1] for o in pieds}
    pose = [o for o in pieds if bas[o['nom']] < sol + fiche.get('leve', .09)]; X = np.array([(o['a'] + o['b']) / 2 for o in pose]) if pose else lv[lv[:, 1] < sol + .05]
    O = np.array([(X[:, 0].min() + X[:, 0].max()) / 2 + fiche.get('centre', 0), sol, (X[:, 2].min() + X[:, 2].max()) / 2]); V = V - O
    r = lambda x: [round(float(y), 4) for y in x]; sortie = []
    for o in os: sortie.append([o['nom'], o['p'], *r(o['a'] - O), *r(o['b'] - O), round(float(np.mean([s[2:] for s in o['seg']])), 3)])
    # 7. la version légère : ses points sont ceux de l'autre, seules les faces changent
    sv, sf = alleger(lv, lf, max(1500, tri // 4)); _, i = cKDTree(np.column_stack([lv, n * .02])).query(np.column_stack([sv, normales(sv, sf) * .02]), workers=4); sf = i[sf]; sf = sf[(sf[:, 0] != sf[:, 1]) & (sf[:, 1] != sf[:, 2]) & (sf[:, 0] != sf[:, 2])]; S2 = np.vstack([sf, df + N])
    o = ecrire(V, UV, nn, w1, c, carte, WW, F, S2); (RACINE / f'apps/client/public/modeles/{nom}.bin').write_bytes(o)
    j = RACINE / 'apps/client/src/rendu/creatures.json'; dd = json.loads(j.read_text()) if j.exists() else {}
    dd[nom] = dict(v=f'{zlib.crc32(o):08x}', tri=len(F), haut=round(float(lv[:, 1].max() - sol), 3), cap=fiche.get('cap', 25), toile=[round(float(O[0] + T[0] + .5), 3), round(float(O[1] + T[1]), 3)], sol={k: round(float(b - sol), 3) for k, b in bas.items()}, os=sortie)
    j.write_text('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(dd[k], separators=(",", ":"))}' for k in sorted(dd)) + '\n}\n')
    print(f'{nom} : recouvrement {iou:.3f}, {len(lf)} faces + {len(df)} de dentelle, légère {len(S2)}, {len(os)} os, vus {np.mean(vu > .5):.2f}, {len(o) // 1024} Ko, {time.time() - t0:.0f} s', flush=True)
    if vue: apercu(vue, im, face, lf, chef, W, os, fiche, dv, df, prof)


def ecrire(V, UV, n, w1, c, carte, W, F, S2):
    plat = F.reshape(-1); _, prem = np.unique(plat, return_index=True); vus = plat[np.sort(prem)]; ordre = np.full(len(V), -1, np.int64); ordre[vus] = np.arange(len(vus)); I = ordre[F].reshape(-1); I2 = ordre[S2]; I2 = I2[(I2 >= 0).all(1)].reshape(-1)
    q = np.abs(V).max(); num = np.argsort(-W, axis=1)[:, :4]; wp = np.take_along_axis(W, num, 1); wp /= wp.sum(1, keepdims=True); wi = np.floor(wp * 255 + .5).astype(int); wi[:, 0] += 255 - wi.sum(1); num = np.where(wi > 0, num, 0)
    def ecarts(x, m):
        d = np.diff(x.astype(np.int64), prepend=0); d = ((d << 1) ^ (d >> 63)) & 0xFFFFFFFF; return [((d >> (8 * k)) & 255).astype(np.uint8).tobytes() for k in range(m)]
    petit = lambda x: [(np.diff(x.astype(np.int64), prepend=0) & 255).astype(np.uint8).tobytes()]
    lin = np.where(c[:, :3] <= 10.3, c[:, :3] / 255 / 12.92, ((c[:, :3] / 255 + .055) / 1.055) ** 2.4); corps = []
    for k in range(3): corps += ecarts(np.round(V[vus, k] / q * 32767), 3)
    for k in range(2): corps += ecarts(np.round(np.clip(UV[vus, k] + (.5 if k == 0 else 0), 0, 1) * 32767), 3)
    for x in [*(np.round(n[vus].T * 127)), np.round(w1[vus] * 255), np.round(c[vus, 3]), carte[vus] * 255, *np.round(np.sqrt(np.clip(lin[vus], 0, 1)).T * 255), *num[vus].T, *wi[vus, 1:].T]: corps += petit(x)
    corps += ecarts(np.r_[I, I2], 3)
    return gzip.compress(struct.pack('<IIIf', len(vus), len(I), len(I2), q) + b''.join(corps), 9, mtime=0)


def apercu(chemin, im, face, lf, chef, W, os, fiche, dv, df, prof, R=900):
    """La peinture et ses os ; à qui tient chaque morceau."""
    from PIL import ImageDraw
    rng = np.random.default_rng(4); pal = rng.uniform(60, 255, (len(os), 3)); Z, Tt = tracer(face, lf, R); m = Tt >= 0; o = np.full((R, R, 3), 60.); col = (W @ pal)[lf].mean(1); o[m] = col[Tt[m]]
    e = nd.sobel(np.where(m, Z, Z[m].min()), 0); o[m] *= np.clip(1 - .12 * e[m] * 40, .6, 1.25)[:, None]
    b = Image.new('RGBA', (R, R), (130, 138, 120, 255)); b.alpha_composite(Image.fromarray(im).resize((R, R), Image.LANCZOS)); W2 = Image.new('RGB', (2 * R, R)); W2.paste(b.convert('RGB'), (0, 0)); W2.paste(Image.fromarray(np.clip(o, 0, 255).astype(np.uint8)), (R, 0)); d = ImageDraw.Draw(W2)
    J = {n: (a[0] * R, a[1] * R, a[2] * R) for n, a in fiche['points'].items()}
    for i, (n, (par, *pts)) in enumerate(fiche['os'].items()):
        for a, c in (pts if n.endswith('!') else zip(pts[:-1], pts[1:])): d.line((*J[a][:2], *J[c][:2]), fill=(255, 40, 200), width=3); d.line((J[a][0] + R, J[a][1], J[c][0] + R, J[c][1]), fill=(255, 255, 255), width=2)
    for n, (x, y, r) in J.items(): d.ellipse((x - r, y - r, x + r, y + r), outline=(0, 255, 255)); d.text((x + 4, y - 5), n, fill=(255, 255, 0))
    W2.save(chemin, quality=88)


if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('quoi', choices=('coque', 'monter')); p.add_argument('nom'); p.add_argument('source'); p.add_argument('ou', nargs='?'); p.add_argument('--tri', type=int, default=9000); p.add_argument('--vue'); a = p.parse_args()
    coque(a.nom, a.source, a.ou) if a.quoi == 'coque' else monter(a.nom, a.source, a.tri, a.vue)
