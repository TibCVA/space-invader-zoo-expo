/** Les tableaux « un départ par colonne » : moyenne et pire cas sur les graines, puis l'écart entre départs. */

export const moyenne = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

/** Du mieux au moins bien servi, rapporté à la moyenne des départs, en %. Zéro : tous pareils. */
export function ecart(parDepart: readonly number[]): number {
  const m = moyenne(parDepart);
  return m === 0 ? 0 : (100 * (Math.max(...parDepart) - Math.min(...parDepart))) / m;
}

/**
 * L'écart que le tirage des graines donnerait à des départs égaux, en %. Un écart qui ne le dépasse pas
 * franchement ne prouve rien. (Bruit de `releves[départ][graine]` une fois ôté ce que la graine fait à tous ;
 * 2,326 est l'étendue moyenne de cinq tirages d'une loi normale, 1,693 celle de trois.)
 */
export function hasard(releves: readonly (readonly number[])[]): number {
  const n = releves[0]!.length;
  const departs = releves.map(moyenne);
  const graines = releves[0]!.map((_, g) => moyenne(releves.map((xs) => xs[g]!)));
  const m = moyenne(departs);
  if (m === 0) return 0;
  const carres = releves.flatMap((xs, d) => xs.map((x, g) => (x - departs[d]! - graines[g]! + m) ** 2));
  const variance = carres.reduce((a, b) => a + b, 0) / ((releves.length - 1) * (n - 1));
  return (100 * (releves.length === 3 ? 1.693 : 2.326) * Math.sqrt(variance / n)) / m;
}

/** Une seule graine ne dit rien du hasard : un tiret plutôt qu'un NaN. */
export const pourcent = (x: number, decimales = 0): string => (Number.isNaN(x) ? '—' : `${x.toFixed(decimales)} %`);

const NOM = 34;
const COLONNE = 16;
export const entete = (titre: string, departs: readonly string[]): string => titre.padEnd(NOM) + departs.map((d) => d.padStart(COLONNE)).join('') + '     écart    hasard';

/** `releves[départ][graine]` ; `moins` : ici le mieux est le plus petit, le pire cas est donc le plus grand. */
export function ligne(nom: string, releves: readonly (readonly number[])[], moins = false): string {
  const n = (x: number): string => (x >= 100 ? Math.round(x).toString() : x.toFixed(1));
  const cases = releves.map((xs) => `${n(moyenne(xs))} (${n(moins ? Math.max(...xs) : Math.min(...xs))})`.padStart(COLONNE));
  return `${`  ${nom}`.padEnd(NOM)}${cases.join('')}  ${pourcent(ecart(releves.map(moyenne))).padStart(8)}${pourcent(hasard(releves)).padStart(10)}`;
}
