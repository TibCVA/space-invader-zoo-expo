/**
 * Les rappels « c'est ton tour » — `docs/04-MULTIJOUEUR.md` §6.
 *
 * Aucun courriel, aucun SMS. Trois rappels :
 *
 *  1. **Le titre de l'onglet** devient `TITRE_A_VOUS`. Il n'est écrit qu'à
 *     un seul endroit — `App.tsx` s'abonne au petit magasin de ce fichier —
 *     pour qu'aucun écran ne se batte avec un autre pour le `document.title`.
 *  2. **Une notification du navigateur**, et seulement si le joueur l'a
 *     autorisée. **On ne demande jamais l'autorisation de nous-mêmes** :
 *     `demanderNotifications()` n'est appelée que par le bouton « Me
 *     prévenir », au clic, comme les navigateurs l'exigent désormais. Page
 *     ouverte, elle part d'ici ; page fermée, le serveur réveille `sw.js`
 *     (`apps/server/src/rappels.ts`) si l'appareil a pu s'abonner.
 *  3. **Le bandeau d'accueil**, rendu par `bandeauMonTour()` du protocole à
 *     partir du compte tenu ici.
 */

import { bandeauMonTour } from '@auvergne/protocol';

import { abonnerAppareil, clefDesRappels } from './api.js';

export const TITRE_A_VOUS = '● À vous — Les Comtes du Forez';

/* ═══════════════════════════ Le petit magasin ═════════════════════════════ */

/** Les parties dont c'est mon tour, par code. */
const enAttente = new Map<string, boolean>();
const abonnes = new Set<() => void>();
/** Codes déjà annoncés par une notification : on ne sonne qu'une fois. */
const dejaSonne = new Set<string>();

let compte = 0;

function recompter(): void {
  let n = 0;
  for (const actif of enAttente.values()) if (actif) n += 1;
  if (n === compte) return;
  compte = n;
  for (const a of [...abonnes]) a();
}

/** Combien de parties attendent mon coup. Référence stable : un nombre. */
export function partiesEnAttente(): number {
  return compte;
}

/** Abonnement au compte, compatible `useSyncExternalStore`. */
export function abonnerRappels(ecouteur: () => void): () => void {
  abonnes.add(ecouteur);
  return () => {
    abonnes.delete(ecouteur);
  };
}

/** Le bandeau d'accueil, ou `null`. Le texte vient du protocole. */
export function bandeauCourant(): string | null {
  return bandeauMonTour(compte);
}

/**
 * Déclare l'état d'une partie. Au passage de `false` à `true`, la
 * notification part — si et seulement si elle a été autorisée. `attaque` : on
 * n'attend pas mon tour, mais ma défense.
 */
export function marquerMonTour(code: string, monTour: boolean, attaque = false): void {
  const avant = enAttente.get(code) === true;
  enAttente.set(code, monTour);
  if (monTour && !avant && !dejaSonne.has(code)) {
    dejaSonne.add(code);
    void notifierMonTour(code, attaque);
  }
  if (!monTour) dejaSonne.delete(code);
  recompter();
}

/** Retire une partie du suivi (écran quitté, partie abandonnée). */
export function oublierPartie(code: string): void {
  if (!enAttente.has(code)) return;
  enAttente.delete(code);
  dejaSonne.delete(code);
  recompter();
}

/** Remet le suivi à zéro. Réservé aux tests. */
export function reinitialiserRappels(): void {
  enAttente.clear();
  dejaSonne.clear();
  compte = 0;
  for (const a of [...abonnes]) a();
}

/* ═══════════════════════════ Titre de l'onglet ════════════════════════════ */

/**
 * Le titre à poser sur le document : `TITRE_A_VOUS` dès qu'une partie attend,
 * le titre ordinaire sinon. Fonction pure, testable.
 */
export function titreDocument(titreDeRoute: string, attentes = compte): string {
  return attentes > 0 ? TITRE_A_VOUS : titreDeRoute;
}

/* ════════════════════════ Notifications locales ═══════════════════════════ */

/** « granted » : tant que la page est ouverte. « abonne » : même fermée. */
export type EtatAutorisation = 'indisponible' | 'default' | 'granted' | 'denied' | 'abonne';

function apiNotification(): typeof Notification | null {
  const globale = globalThis as { Notification?: typeof Notification };
  return typeof globale.Notification === 'function' ? globale.Notification : null;
}

/** Où en est l'autorisation, sans jamais la demander. */
export function autorisationNotifications(): EtatAutorisation {
  const api = apiNotification();
  if (!api || typeof navigator === 'undefined' || !navigator.serviceWorker) return 'indisponible';
  const etat = api.permission;
  return etat === 'granted' || etat === 'denied' ? etat : 'default';
}

/**
 * Le facteur, prêt à servir, ou `null`. Android n'accepte de notification que
 * par lui ; le demander deux fois rend le même.
 */
async function facteur(): Promise<ServiceWorkerRegistration | null> {
  try {
    await navigator.serviceWorker.register('/sw.js');
    return await navigator.serviceWorker.ready;
  } catch {
    return null;
  }
}

/** Confie cet appareil au serveur, qui le réveillera page fermée. Faux si le navigateur ou le réseau s'y refusent. */
async function abonner(poste: ServiceWorkerRegistration): Promise<boolean> {
  try {
    const clef = await clefDesRappels();
    const octets = Uint8Array.from(atob(clef.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    let abonnement = await poste.pushManager.getSubscription();
    const sienne = abonnement?.options.applicationServerKey;
    if (abonnement && sienne && !octets.every((o, i) => o === new Uint8Array(sienne)[i])) {
      await abonnement.unsubscribe();
      abonnement = null;
    }
    abonnement ??= await poste.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: octets });
    await abonnerAppareil(abonnement.endpoint);
    return true;
  } catch {
    return false;
  }
}

/** Où en sont les rappels. « granted » : une notification peut vraiment partir. */
export async function verifierNotifications(): Promise<EtatAutorisation> {
  const etat = autorisationNotifications();
  if (etat !== 'granted') return etat;
  const poste = await facteur();
  if (!poste) return 'indisponible';
  return (await abonner(poste)) ? 'abonne' : 'granted';
}

/**
 * Demande l'autorisation. **À n'appeler que depuis un clic explicite** sur le
 * bouton « Me prévenir » : une demande spontanée est une mauvaise manière, et
 * les navigateurs la refusent de plus en plus souvent.
 */
export async function demanderNotifications(): Promise<EtatAutorisation> {
  try {
    await apiNotification()?.requestPermission();
  } catch {
    /* Refus du navigateur : l'état relu juste après le dira. */
  }
  return await verifierNotifications();
}

/**
 * Sonne, si le joueur l'a autorisé et ne regarde pas déjà la page. Silencieuse
 * dans tous les autres cas : ce n'est pas à une notification de faire échouer
 * un écran.
 */
export async function notifierMonTour(code: string, attaque = false): Promise<boolean> {
  if (autorisationNotifications() !== 'granted') return false;
  if (document.visibilityState === 'visible' && document.hasFocus()) return false;
  try {
    const poste = await facteur();
    if (!poste) return false;
    await poste.showNotification(attaque ? 'Aux remparts !' : 'À vous de jouer', {
      body: attaque ? `Partie ${code} : un cousin vous attaque. Venez défendre, ou vos capitaines le feront.` : `Partie ${code} : le comté retient son souffle.`,
      tag: `forez-${code}`,
      lang: 'fr',
      icon: '/img/teaser/partage.jpg',
      data: `/#/en-ligne/${code}`,
    });
    return true;
  } catch {
    return false;
  }
}
