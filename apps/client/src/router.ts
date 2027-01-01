/**
 * Routeur par fragment d'URL (`location.hash`) : aucune dépendance, et le serveur
 * n'a qu'une page à servir. `route()` rend la même référence tant que le
 * fragment n'a pas changé, ce qui suffit à `useSyncExternalStore`.
 */

import { useSyncExternalStore } from 'react';
import type { TownUid } from '@auvergne/engine';
import { jetonDe, retenirJeton } from './online/api.js';

const SIMPLES = ['nouvelle-partie', 'charger', 'codex', 'regles', 'options', 'en-ligne', 'siege', 'classement', 'partie'] as const;

export type Route =
  | { readonly name: 'accueil' }
  | { readonly name: (typeof SIMPLES)[number] }
  | { readonly name: 'en-ligne-partie'; readonly code: string }
  | { readonly name: 'partie-cite'; readonly uid: TownUid }
  | { readonly name: 'introuvable'; readonly fragment: string };

function decode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

/** Analyse un fragment d'URL. Ne lève jamais : au pire `introuvable`. */
export function parseRoute(fragment: string): Route {
  const [un, deux, trois] = (fragment.replace(/^#/, '').split('?')[0] ?? '').split('/').map((s) => decode(s.trim())).filter(Boolean);
  if (!un) return { name: 'accueil' };
  if (un === 'partie' && deux) return deux === 'cite' && trois ? { name: 'partie-cite', uid: trois } : { name: 'introuvable', fragment };
  /* un code recopié à la main arrive souvent en minuscules */
  if (un === 'en-ligne' && deux) return { name: 'en-ligne-partie', code: deux.toUpperCase() };
  const simple = SIMPLES.find((n) => n === un);
  return simple ? { name: simple } : { name: 'introuvable', fragment };
}

/** Fragment canonique d'une route, prêt pour `location.hash`. */
export function formatRoute(route: Route): string {
  if (route.name === 'accueil' || route.name === 'introuvable') return '#/';
  if (route.name === 'en-ligne-partie') return `#/en-ligne/${encodeURIComponent(route.code)}`;
  if (route.name === 'partie-cite') return `#/partie/cite/${encodeURIComponent(route.uid)}`;
  return `#/${route.name}`;
}

/* ────────────────────────────── Le magasin ──────────────────────────────── */

/**
 * Lit l'adresse. Un lien privé `#/en-ligne/CODE/JETON` donne la clef d'une
 * bannière : on la range, puis on l'efface de l'adresse et de l'historique,
 * pour qu'elle ne parte pas dans une capture d'écran ou un lien recopié.
 */
export function lireAdresse(): string {
  /* le lien d'invitation `/p/CODE` est une vraie adresse, pour l'aperçu dans les messageries */
  const invite = /^\/p\/([^/]+)\/?$/.exec(location.pathname)?.[1];
  if (invite && !/^#\/./.test(location.hash)) history.replaceState(null, '', `/${location.search}#/en-ligne/${invite}`);
  const [, code, jeton] = /^#\/en-ligne\/([^/]+)\/([0-9a-f]{32})$/i.exec(location.hash) ?? [];
  if (!code || !jeton) return location.hash;
  const deja = jetonDe(code);
  if (deja === null || deja === jeton || window.confirm('Cet appareil tient déjà une autre bannière dans cette partie. Prendre celle du lien à la place ?')) retenirJeton(code, jeton);
  history.replaceState(null, '', `${location.pathname}${location.search}#/en-ligne/${code}`);
  return location.hash;
}

const listeners = new Set<() => void>();
let fragmentConnu = typeof location === 'undefined' ? '#/' : lireAdresse();
let courante: Route = parseRoute(fragmentConnu);

function relire(): void {
  const fragment = lireAdresse();
  if (fragment === fragmentConnu) return;
  fragmentConnu = fragment;
  courante = parseRoute(fragment);
  for (const l of [...listeners]) l();
}

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', relire);
}

/** Route courante. Référence stable tant que le fragment ne change pas. */
export function route(): Route {
  return courante;
}

/** Abonnement au changement de route. Retourne la fonction de désabonnement. */
export function subscribeRoute(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Change de route. `remplacer` évite d'empiler une entrée d'historique — utile
 * pour les redirections (par exemple `#/partie` sans partie chargée).
 */
export function navigate(cible: Route | string, remplacer = false): void {
  const fragment = typeof cible === 'string' ? cible : formatRoute(cible);
  if (typeof location === 'undefined') return;
  if (location.hash === fragment) {
    relire();
    return;
  }
  if (remplacer) {
    const url = `${location.pathname}${location.search}${fragment}`;
    history.replaceState(null, '', url);
  } else {
    location.hash = fragment;
  }
  /* « hashchange » n'arrive qu'après coup : qui quitte une partie la vide à la ligne
     suivante, et l'écran, se croyant encore en jeu, la rouvrirait aussitôt. */
  relire();
}

/** La route courante, dans un composant React. */
export function useRoute(): Route {
  return useSyncExternalStore(subscribeRoute, route, route);
}
