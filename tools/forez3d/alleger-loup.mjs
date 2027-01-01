/**
 * La version légère du Loup des Bois Noirs : mêmes points, mêmes os, moins de faces.
 *   node tools/forez3d/alleger-loup.mjs
 * Lit apps/client/public/modeles/refonte/bois-noirs.glb sans y toucher et écrit à côté bois-noirs-leger.bin :
 * une simple liste d'indices (Uint16) vers les points du modèle complet. Le jeu s'en sert pour l'ombre et
 * quand le loup est petit à l'écran. Simplification : meshoptimizer (Arseny Kapoulkine, licence MIT).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier as S } from '../../node_modules/.pnpm/node_modules/meshoptimizer/index.js';

const dossier = new URL('../../apps/client/public/modeles/refonte/', import.meta.url);
const CORPS = Number(process.argv[2] ?? 2700), MECHES = Number(process.argv[3] ?? 2);
/** hauteur au-dessus de laquelle un détail peint en plein appartient au regard */
const REGARD = Number(process.argv[4] ?? 0.44);

const b = readFileSync(new URL('bois-noirs.glb', dossier));
const n = b.readUInt32LE(12), doc = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n);
const lire = (i) => {
  const a = doc.accessors[i], v = doc.bufferViews[a.bufferView];
  const T = { 5121: Uint8Array, 5123: Uint16Array, 5126: Float32Array }[a.componentType];
  const c = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
  const o = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  return new T(bin.buffer.slice(o, o + a.count * c * T.BYTES_PER_ELEMENT));
};
const prim = doc.meshes[0].primitives[0], A = prim.attributes;
const I = lire(prim.indices), P = lire(A.POSITION), N = lire(A.NORMAL), F = lire(A._FINI), C = lire(A.COLOR_0);
const points = P.length / 3, pasC = C.length / points;

/* chaque mèche est un ruban de quatre faces, détaché du corps */
const pere = Int32Array.from({ length: points }, (_, i) => i);
const racine = (x) => { while (pere[x] !== x) x = pere[x] = pere[pere[x]]; return x; };
for (let i = 0; i < I.length; i += 3) { pere[racine(I[i])] = racine(I[i + 1]); pere[racine(I[i + 1])] = racine(I[i + 2]); }
const groupes = new Map();
for (let i = 0; i < I.length; i += 3) { const r = racine(I[i]); (groupes.get(r) ?? groupes.set(r, []).get(r)).push(I[i], I[i + 1], I[i + 2]); }
const corps = [], rubans = [];
for (const g of groupes.values()) (g.length === 12 && g.some((v) => F[v * 4 + 1] >= 0.16 * 255) ? rubans : corps).push(g);

/* une mèche sur deux, et deux faces au lieu de quatre : de la racine à la pointe, sans le pli du milieu */
const meches = rubans.filter((_, k) => k % MECHES === 0).flatMap((g) => {
  const v = [...new Set(g)].sort((x, y) => F[x * 4 + 1] - F[y * 4 + 1]);
  if (v.length !== 6) return g;
  const bord = (x, y) => (F[x * 4 + 2] <= F[y * 4 + 2] ? [x, y] : [y, x]);
  const [a, c] = bord(v[0], v[1]), [d, e] = bord(v[4], v[5]);
  /* la face garde le côté que regardaient les quatre d'origine : c'est lui que le soleil éclaire */
  const face = (i, j, k) => { const s = (q, r) => P[q * 3 + r] - P[i * 3 + r]; return [s(j, 1) * s(k, 2) - s(j, 2) * s(k, 1), s(j, 2) * s(k, 0) - s(j, 0) * s(k, 2), s(j, 0) * s(k, 1) - s(j, 1) * s(k, 0)]; };
  const avant = [0, 3, 6, 9].map((i) => face(g[i], g[i + 1], g[i + 2])).reduce((s, x) => s.map((y, r) => y + x[r]));
  const droit = face(a, c, d).reduce((s, x, r) => s + x * avant[r], 0) >= 0;
  return droit ? [a, c, d, c, e, d] : [a, d, c, c, d, e];
});

await S.ready;
const att = new Float32Array(points * 8);
for (let i = 0; i < points; i++) {
  att.set([N[i * 3], N[i * 3 + 1], N[i * 3 + 2], C[i * pasC] / 255, C[i * pasC + 1] / 255, C[i * pasC + 2] / 255, F[i * 4 + 1] / 255, F[i * 4 + 3] / 255], i * 8);
}
/* la dernière composante dit la zone du corps (flanc, patte, tête, dents) : ne pas la mélanger */
const reduire = (indices, faces, fige, erreur, options) => S.simplifyWithAttributes(Uint32Array.from(indices), P, 3, att, 8, [0.25, 0.25, 0.25, 0.3, 0.3, 0.3, 0.3, 2], fige, faces * 3, erreur, options)[0];
/* yeux, crocs et truffe sont des pièces à part, peintes en plein : le regard se garde entier, les paupières ne bougent pas autour */
const plein = (g) => g.every((v) => F[v * 4 + 3] >= 0.49 * 255);
const detail = corps.filter(plein).flat(), peau = corps.filter((g) => !plein(g)).flat();
const yeux = [...new Set(detail)].filter((v) => P[v * 3 + 1] > REGARD);
const fige = new Uint8Array(points);
for (const v of new Set(peau)) if (yeux.some((w) => Math.hypot(P[v * 3] - P[w * 3], P[v * 3 + 1] - P[w * 3 + 1], P[v * 3 + 2] - P[w * 3 + 2]) < 0.02)) fige[v] = 1;
const oeil = corps.filter((g) => plein(g) && g.some((v) => P[v * 3 + 1] > REGARD)).flat(), gueule = corps.filter((g) => plein(g) && g.every((v) => P[v * 3 + 1] <= REGARD)).flat();
const parts = [reduire(peau, CORPS, fige, 0.08, ['Prune']), oeil, reduire(gueule, 380, null, 0.03, [])];
console.log('peau, yeux, gueule :', parts.map((x) => x.length / 3).join(', '), '; points figés', fige.reduce((x, y) => x + y));
const leger = Uint16Array.from([...parts.flatMap((x) => [...x]), ...meches]);
writeFileSync(new URL('bois-noirs-leger.bin', dossier), new Uint8Array(leger.buffer));
console.log(`${I.length / 3} faces → ${leger.length / 3} (mèches ${meches.length / 3}), ${leger.byteLength} octets ; rubans ${rubans.length}, à six points ${rubans.filter((g) => new Set(g).size === 6).length}`);
