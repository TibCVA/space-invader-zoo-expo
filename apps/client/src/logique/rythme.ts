/**
 * Le rythme du jeu, au même endroit et mesuré.
 *
 * Repère : les cadences de Heroes III relevées par le projet libre VCMI
 * (`client/battle/CreatureAnimation.cpp`). En bataille, une troupe y franchit
 * 2, 4 ou 6 cases par seconde selon le réglage lent, moyen ou rapide ; sur la
 * carte, un héros met de l'ordre d'un sixième de seconde par case.
 *
 * Nos choix : on doit VOIR partir la troupe, la suivre et la voir arriver, sans
 * jamais attendre. Un petit trajet se fait au pas ; un long trajet prend le galop.
 */

/** Secondes de marche d'un héros sur la carte pour `n` cases. */
export function dureeMarche(n: number): number {
  let d = 0;
  for (let i = 0; i < n; i++) d += Math.max(0.17, 0.33 - i * 0.014);
  return d;
}

/** Secondes de déplacement d'une troupe en bataille pour `n` cases. */
export function dureeTroupe(n: number, vol = false): number {
  let d = 0.2;
  for (let i = 0; i < n; i++) d += vol ? Math.max(0.17, 0.26 - i * 0.012) : Math.max(0.21, 0.33 - i * 0.014);
  return d;
}

/** Pause avant que l'adversaire ne joue : le temps de lire ce qui vient de se passer. */
export const REFLEXION = 0.42;
/** Après une marche, il n'y a rien à lire ; après un massacre, si. */
export function pauseApres(marquant: boolean): number {
  return marquant ? 0.55 : 0.3;
}

/**
 * Avancement le long du trajet : départ et arrivée adoucis sur une demi-case
 * environ, allure constante entre les deux. `t` et le résultat vont de 0 à 1.
 */
export function allure(t: number, n: number): number {
  const e = Math.min(0.5, 0.6 / Math.max(1, n));
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  if (t < e) return (t * t) / (2 * e * (1 - e));
  if (t > 1 - e) return 1 - ((1 - t) * (1 - t)) / (2 * e * (1 - e));
  return (t - e / 2) / (1 - e);
}

const CLEF = 'forez.allure.v1';

/** L'allure de combat choisie la dernière fois : 1 posée, 2 rapide. */
export function allureChoisie(): number {
  try {
    return localStorage.getItem(CLEF) === '2' ? 2 : 1;
  } catch {
    return 1;
  }
}

export function choisirAllure(v: number): void {
  try {
    localStorage.setItem(CLEF, String(v));
  } catch {
    /* navigation privée : le choix ne vaudra que pour cette partie */
  }
}
