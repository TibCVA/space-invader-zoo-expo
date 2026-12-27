/** Les tableaux « un départ par colonne » : moyenne et pire cas sur les graines, puis l'écart entre départs. */

export const moyenne = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

/** Du mieux au moins bien servi, rapporté à la moyenne des départs, en %. Zéro : tous pareils. */
export function ecart(parDepart: readonly number[]): number {
  const m = moyenne(parDepart);
  return m === 0 ? 0 : (100 * (Math.max(...parDepart) - Math.min(...parDepart))) / m;
}

const NOM = 34;
const COLONNE = 16;
export const entete = (titre: string, departs: readonly string[]): string => titre.padEnd(NOM) + departs.map((d) => d.padStart(COLONNE)).join('') + '     écart';

/** `releves[départ][graine]` ; `moins` : ici le mieux est le plus petit, le pire cas est donc le plus grand. */
export function ligne(nom: string, releves: readonly (readonly number[])[], moins = false): string {
  const n = (x: number): string => (x >= 100 ? Math.round(x).toString() : x.toFixed(1));
  const cases = releves.map((xs) => `${n(moyenne(xs))} (${n(moins ? Math.max(...xs) : Math.min(...xs))})`.padStart(COLONNE));
  return `${`  ${nom}`.padEnd(NOM)}${cases.join('')}  ${`${ecart(releves.map(moyenne)).toFixed(0)} %`.padStart(8)}`;
}
