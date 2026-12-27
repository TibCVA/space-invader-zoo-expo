/**
 * Après une mise en ligne, les morceaux de l'ancien jeu ont quitté le serveur :
 * une page ouverte depuis la veille ne peut plus charger ses scènes. On la
 * recharge, une fois. Si cela ne suffit pas, l'écran qui a échoué prend le relais.
 */
import { viderSauvegarde } from './state/store.js';

const CLEF = 'forez.recharge';
const REPIT_MS = 60_000;
let enCours: Promise<boolean> | null = null;

async function essayer(): Promise<boolean> {
  try {
    if (Date.now() - Number(sessionStorage.getItem(CLEF)) < REPIT_MS) return false;
    /* sans serveur, recharger remplacerait le jeu par la page d'erreur du navigateur */
    if (!(await fetch('/health', { cache: 'no-store' })).ok) return false;
    sessionStorage.setItem(CLEF, String(Date.now()));
    await viderSauvegarde();
    location.reload();
    return true;
  } catch {
    return false;
  }
}

let avances = 0;
/** Prend de l'avance sans conséquence : un morceau qui manque ici ne recharge pas la page, la vraie demande s'en chargera. */
export async function sansRecharger(faire: () => Promise<unknown>): Promise<void> {
  avances++;
  try {
    await faire();
  } catch {
    /* rien n'était encore attendu */
  } finally {
    avances--;
  }
}

/** Un morceau du jeu manque à l'appel. */
export function morceauManquant(): void {
  if (!avances) void rechargerUneFois();
}

export function rechargerUneFois(): Promise<boolean> {
  enCours ??= essayer().finally(() => (enCours = null));
  return enCours;
}

/** Vrai si la page est en train de se recharger : inutile alors de s'excuser. */
export async function enRechargement(): Promise<boolean> {
  return (await enCours) ?? false;
}
