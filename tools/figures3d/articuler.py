"""Range les articulations relevées à la main sur les cavaliers, et leur donne leur profondeur.

    python articuler.py <dossier des relevés>

Un relevé (un fichier JSON par héros) donne des points `[x, y, demi-épaisseur]`, lus sur le flanc de la forme : l'échine de la monture
(croupe, dos, garrot, cou, tete, museau), sa queue, ses pattes, le cavalier (selle, nuque, casque, bras, jambes), sa cape, ce qu'il tient.
La profondeur vient de la forme elle-même : le milieu de la chair pour ce qui est au centre, la patte connue pour une patte, le dessus
pour un bras qui passe devant le corps. Le résultat est `apps/client/src/rendu/cavaliers-os.json`, que lit `rendu/ossature.ts`.
"""
import gzip, json, pathlib, struct, sys
import numpy as np

RACINE = pathlib.Path(__file__).parents[2]
MEMBRES = json.loads((RACINE / 'apps/client/src/rendu/cavaliers.json').read_text())


def forme(nom):
    """Les points de la forme, et la part d'étoffe de chacun (le chemin inverse de `relever.py`)."""
    b = gzip.decompress((RACINE / f'apps/client/public/modeles/{nom}.bin').read_bytes()); ns, _, q = struct.unpack('<IIf', b[:12]); o = np.frombuffer(b, np.uint8, offset=12).astype(np.int64)
    def colonne(k):
        e = o[k * ns * 3:][:ns] | (o[k * ns * 3 + ns:][:ns] << 8) | (o[k * ns * 3 + ns * 2:][:ns] << 16); return np.cumsum((e >> 1) ^ -(e & 1))
    return np.stack([colonne(k) for k in range(3)], 1) / 32767 * q, (np.cumsum(o[ns * 21 + ns * 5:][:ns]) & 255) / 255


def profondeur(P, E, nom, x, y, r, membres):
    """Où passe l'os, d'un flanc à l'autre."""
    d = np.hypot(P[:, 0] - x, P[:, 1] - y); m = d < max(r * 1.1, .02)
    if nom.startswith(('cape', 'arme')) and (m & (E > .5)).sum() > 6 and nom.startswith('cape'): m &= E > .5
    if m.sum() < 6: m = d <= np.sort(d)[8]
    z = P[m, 2]; lo, hi = np.percentile(z, [4, 96]); cote = nom.rstrip('123')[-1]
    patte = next((k for k in (('hanche', 'genou', 'jarret', 'cheville', 'griffes'), ('epaule', 'coude', 'poignet', 'doigts')) if nom[:-2] in k), None)
    if patte and len(nom.split('_')[1]) == 1:
        paire = membres[:2] if patte[0] == 'hanche' else membres[2:]
        if not paire: return float(z.mean())
        h = (max if cote == 'd' else min)(paire, key=lambda k: k[5]); t = patte.index(nom[:-2]) / (len(patte) - 1); vise = h[2] * (1 - t) + h[5] * t
        # la chair la plus proche de là où l'on sait que passe cette patte
        pres = z[np.abs(z - vise) < max(.045, r * 1.3)]; return float((pres.min() + pres.max()) / 2) if len(pres) > 3 else vise
    if '_c' in nom:
        # un bras, une jambe du cavalier : contre le flanc du bon côté s'il passe devant le corps, au milieu de lui-même s'il est au large
        if hi - lo < r * 3: return float((lo + hi) / 2)
        return float(hi - r * .9 if cote == 'd' else lo + r * .9)
    return float((lo + hi) / 2)


def relever(nom, brut):
    P, E = forme(nom); membres = MEMBRES[nom]['membres']; p3 = lambda n, a: [round(float(a[0]), 3), round(float(a[1]), 3), round(profondeur(P, E, n, *a[:3], membres), 3), round(float(a[2]), 3)]
    o = dict(points={n: p3(n, a) for n, a in brut.items() if isinstance(a, list) and n != 'cornes'})
    if brut.get('arme_main'): o['main'] = brut['arme_main'][-1]
    lignes, l = [], []
    for a in [*brut.get('cornes', []), None]:
        if a is None: lignes += [l] if len(l) > 1 else []; l = []
        else: l.append(p3('corne', a))
    if lignes: o['cornes'] = lignes
    return o


if __name__ == '__main__':
    sortie = RACINE / 'apps/client/src/rendu/cavaliers-os.json'; d = json.loads(sortie.read_text()) if sortie.exists() else {}
    for f in sorted(pathlib.Path(sys.argv[1]).glob('heros_*.json')):
        for nom, brut in json.loads(f.read_text()).items(): d[nom] = relever(nom, brut)
    sortie.write_text('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(d[k], separators=(",", ":"))}' for k in sorted(d)) + '\n}\n'); print(len(d), 'cavaliers', sortie.stat().st_size // 1024, 'Ko')
