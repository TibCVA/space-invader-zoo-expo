/**
 * `online/` — le multijoueur asynchrone, côté client.
 *
 * Cinq cousins, chacun sur son iPhone ou son PC, une partie qui dure des
 * semaines. Spécification : `docs/04-MULTIJOUEUR.md`. Contrat réseau :
 * `packages/protocol/src/parties.ts` — importé, jamais réécrit.
 *
 * Baril du module. `App.tsx` ne connaît que ce fichier ; tout le reste est
 * interne :
 *
 * | Fichier         | Rôle |
 * |-----------------|------|
 * | `api.ts`        | transport HTTP, trousseau de jetons, erreurs françaises |
 * | `session.ts`    | la boucle d'interrogation, une session par code |
 * | `commandes.ts`  | l'envoi rejouable, à clef d'idempotence stable |
 * | `rappels.ts`    | titre d'onglet, notification locale, bandeau d'accueil |
 * | `partie.ts`     | entrée dans la partie : l'état distant devient l'état local |
 *
 * Aucune règle de jeu n'est écrite dans ce module : le serveur est
 * autoritaire, le client n'envoie que des intentions.
 */

/* ── Rappels « c'est ton tour » ─────────────────────────────────────────── */

export {
  abonnerRappels,
  autorisationNotifications,
  bandeauCourant,
  demanderNotifications,
  marquerMonTour,
  notifierMonTour,
  oublierPartie,
  partiesEnAttente,
  reinitialiserRappels,
  titreDocument,
} from './rappels.js';
export type { EtatAutorisation } from './rappels.js';

/* ── Réseau ─────────────────────────────────────────────────────────────── */

export {
  CLEF_JETONS,
  ErreurConflit,
  ErreurPartie,
  ErreurReseau,
  abandonner,
  aDesParties,
  codeValide,
  codesConnus,
  copierDansPressePapier,
  creerPartie,
  dernierePartie,
  estEnRetard,
  estTemporaire,
  installerTransport,
  jetonDe,
  lancer,
  lienDePartage,
  lireEtat,
  lireJetons,
  lireSalon,
  memoriserJeton,
  mesParties,
  mesPartiesSilencieuses,
  modifier,
  normaliserCode,
  nouvelleCle,
  oublierJeton,
  pouls,
  reglerIa,
  rejoindre,
  retenirJeton,
} from './api.js';
export type { Transport } from './api.js';

/* ── Commandes ──────────────────────────────────────────────────────────── */

export {
  ATTENTE_BASE_MS,
  ATTENTE_MAX_MS,
  MESSAGE_CONFLIT,
  TENTATIVES_MAX,
  attenteRetrait,
  envoyerCommandeFiable,
  nouvelleCleIdempotence,
} from './commandes.js';
export type {
  EnvoiApplique,
  EnvoiConflit,
  EnvoiEchec,
  OptionsEnvoi,
  ResultatEnvoi,
} from './commandes.js';

/* ── Session ────────────────────────────────────────────────────────────── */

export {
  SessionPartie,
  obtenirSession,
  reinitialiserSessions,
  relacherSession,
  retenirSession,
  rythmePoll,
  useSession,
  useSessionDe,
} from './session.js';
export type { ConditionsPoll, EtatSession, OptionsSession } from './session.js';

/* ── Entrée en jeu ──────────────────────────────────────────────────────── */

export { ErreurEntree, installerPartieEnLigne, lireSetup } from './partie.js';
