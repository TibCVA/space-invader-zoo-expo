/**
 * Parties en ligne asynchrones — contrat réseau.
 *
 * Spécification : `docs/04-MULTIJOUEUR.md`. Cinq cousins, chacun chez soi, une
 * partie qui dure des semaines. Aucun compte, aucun mot de passe : un seul lien
 * partagé, et un **jeton de joueur** que le navigateur mémorise.
 *
 * Ce module ne contient que des routes, des schémas Zod et des types de
 * réponse. Aucune règle de jeu, aucune dépendance à Node ni au DOM : le client
 * et le serveur l'importent tous les deux.
 *
 * Trois invariants portés par les schémas :
 *
 *  1. **Le code de partie est court et lisible à voix haute** — `FOREZ-7K2P`.
 *     L'alphabet exclut `O`, `0`, `I` et `1`, qu'on confond au téléphone.
 *  2. **Toute commande porte une clef d'idempotence.** Une reconnexion mobile
 *     rejoue l'envoi ; le serveur doit renvoyer le résultat déjà calculé au
 *     lieu d'appliquer deux fois l'action.
 *  3. **Toute commande annonce la séquence attendue.** Un client en retard
 *     reçoit `409` avec l'état à jour plutôt que d'écraser le monde.
 */
import { z } from 'zod';
import {
  AiProfileSchema,
  CommandSchema,
  ContentIdSchema,
  DurationSchema,
  FactionIdSchema,
  IntSchema,
  PlayerIdSchema,
  StartKeySchema,
  TimestampSchema,
  VictorySchema,
} from './schemas.js';

/* ── Constantes ─────────────────────────────────────────────────────────── */

/** En-tête portant le jeton secret d'un joueur. */
export const PLAYER_TOKEN_HEADER = 'x-jeton-joueur';

/** Posé par les pages qui savent se battre à deux : une page ouverte avant cela n'attendrait pas le défenseur. */
export const REMPARTS_HEADER = 'x-forez-remparts';

/** Le plus récent numéro de règles que la page sait jouer. Une page qui ne le dit pas date des règles 4. */
export const REGLES_HEADER = 'x-forez-regles';

/** Alphabet du suffixe d'un code de partie : ni `O`, ni `0`, ni `I`, ni `1`. */
export const PARTY_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Préfixes de code : des noms du Forez, faciles à dicter. */
export const PARTY_CODE_PREFIXES: readonly string[] = [
  'FOREZ',
  'GRANIT',
  'DUROLLE',
  'SAGNES',
  'PAMOLE',
  'ARCONSAT',
  'CERVIERES',
  'RENAUDIE',
  'HERMITAGE',
  'VOLLORE',
];

/** Bannières minimales et maximales d'une partie en ligne. */
export const MIN_PARTY_SEATS = 2;
export const MAX_PARTY_SEATS = 5;

/** La carte d'une soirée n'a que trois capitales. */
export const PLACES_D_UNE_SOIREE = 3;

/** Longueur exacte d'un jeton de joueur (hexadécimal). */
export const PARTY_TOKEN_CHARS = 32;

/** Journal de commandes conservé par partie en ligne. */
export const MAX_PARTY_COMMANDS = 20_000;

/**
 * Rythmes d'interrogation, en millisecondes (`docs/04-MULTIJOUEUR.md` §2).
 * Le client n'invente aucune de ces valeurs : il les lit ici.
 */
export const POLL_INTERVALS = {
  /** Onglet actif, ce n'est pas mon tour. */
  actif: 5_000,
  /** Onglet en arrière-plan. */
  arrierePlan: 60_000,
  /** Après dix minutes sans le moindre geste. */
  assoupi: 120_000,
  /** Délai au bout duquel on considère le joueur assoupi. */
  inactiviteMs: 600_000,
  /** Une bataille entre deux cousins : chacun attend le coup de l'autre. */
  bataille: 1_500,
} as const;

/**
 * Un cousin attaqué commande ses troupes lui-même, s'il est là. Ces délais disent quand l'attaquant peut se passer de
 * lui : ses capitaines prennent alors le relais, et il peut leur reprendre le commandement quand il veut.
 */
export const DEFENSE = {
  /** On le croit devant l'écran s'il a donné signe de vie depuis moins longtemps que cela. */
  presentMs: 15_000,
  /** Présent, il a ce temps pour répondre à l'appel. */
  appelMs: 30_000,
  /** Il a répondu : le temps de ranger ses troupes. */
  rangementMs: 60_000,
  /** Le temps de jouer une troupe. */
  coupMs: 75_000,
} as const;

/* ── Routes ─────────────────────────────────────────────────────────────── */

/**
 * Adresses des parties en ligne. `mes-parties` est une route **statique** :
 * Fastify la fait passer avant `/api/parties/:code`, et aucun code valide ne
 * peut valoir `mes-parties` (les codes sont en majuscules).
 */
export const PARTIES_API = {
  /** `POST` crée une partie. */
  racine: '/api/parties',
  /** Les parties où ce navigateur possède un jeton. */
  mesParties: '/api/parties/mes-parties',
  /** Salon ou état public d'une partie. */
  partie: (code: string): string => `/api/parties/${encodeURIComponent(code)}`,
  rejoindre: (code: string): string => `/api/parties/${encodeURIComponent(code)}/rejoindre`,
  modifier: (code: string): string => `/api/parties/${encodeURIComponent(code)}/modifier`,
  ia: (code: string): string => `/api/parties/${encodeURIComponent(code)}/ia`,
  lancer: (code: string): string => `/api/parties/${encodeURIComponent(code)}/lancer`,
  etat: (code: string): string => `/api/parties/${encodeURIComponent(code)}/etat`,
  pouls: (code: string): string => `/api/parties/${encodeURIComponent(code)}/pouls`,
  commande: (code: string): string => `/api/parties/${encodeURIComponent(code)}/commande`,
  abandonner: (code: string): string => `/api/parties/${encodeURIComponent(code)}/abandonner`,
  /** `GET` : le monde figé au lancement, à lire par `deserializeWorld`. */
  monde: (code: string): string => `/api/parties/${encodeURIComponent(code)}/monde`,
  /** `POST` : passer le tour de celui qu'on attend, avec son accord. */
  passer: (code: string): string => `/api/parties/${encodeURIComponent(code)}/passer`,
  /** `POST` : s'asseoir à une place de l'ordinateur, ou retrouver la sienne (« C'est moi, Jean »). */
  prendre: (code: string): string => `/api/parties/${encodeURIComponent(code)}/prendre`,
  /** `POST` : j'ai lu ce qu'on a fait de ma bannière en mon absence. */
  vu: (code: string): string => `/api/parties/${encodeURIComponent(code)}/vu`,
  /** `POST` : confier à l'ordinateur la bannière de quelqu'un, avec son accord. */
  confier: (code: string): string => `/api/parties/${encodeURIComponent(code)}/confier`,
  /** `POST` : reprendre sa propre bannière, confiée pendant une absence. */
  reprendre: (code: string): string => `/api/parties/${encodeURIComponent(code)}/reprendre`,
  /** `POST` : on m'attaque, et je réponds à l'appel. */
  defendre: (code: string): string => `/api/parties/${encodeURIComponent(code)}/defendre`,
  /** `POST` : partie finie, remettre la table pour les mêmes. Le second à le demander rejoint celle du premier. */
  revanche: (code: string): string => `/api/parties/${encodeURIComponent(code)}/revanche`,
} as const;

/**
 * Lien à partager pour rejoindre une partie : `https://…/p/FOREZ-7K2P`.
 *
 * Une vraie adresse et non un fragment `#…` : le serveur la voit passer, et
 * peut donner à WhatsApp un aperçu au nom de celui qui invite.
 */
export function partyLink(origin: string, code: string): string {
  return `${origin.replace(/\/+$/, '')}${PARTY_LINK_PREFIX}${encodeURIComponent(code)}`;
}
export const PARTY_LINK_PREFIX = '/p/';

/* ── Primitives ─────────────────────────────────────────────────────────── */

/** Code de partie : `PREFIXE-XXXX`, majuscules, sans caractère ambigu. */
export const PartyCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(
    /^[A-Z]{4,10}-[A-HJ-NP-Z2-9]{4}$/,
    'Code de partie invalide. Il ressemble à « FOREZ-7K2P ».',
  );

/** Jeton secret d'un joueur : 32 caractères hexadécimaux. */
export const PartyTokenSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-f]{32}$/, 'Jeton de joueur invalide.');

/** Nom choisi par un cousin pour sa bannière. */
export const SeatNameSchema = z
  .string()
  .trim()
  .min(1, 'Il faut un nom pour cette bannière.')
  .max(28, 'Le nom est trop long (28 caractères au maximum).');

/** Clef d'idempotence d'une commande. */
export const IdempotencyKeySchema = z
  .string()
  .min(8, "Clef d'idempotence trop courte.")
  .max(64, "Clef d'idempotence trop longue.")
  .regex(/^[A-Za-z0-9_-]+$/, "Clef d'idempotence invalide.");

/** Numéro de séquence : il ne recule jamais. */
export const SeqSchema = IntSchema.min(0, 'Numéro de séquence invalide.');

/* ── Corps de requête ───────────────────────────────────────────────────── */

/** `POST /api/parties`. */
export const CreatePartySchema = z
  .object({
    bannieres: IntSchema.min(MIN_PARTY_SEATS, 'Il faut au moins deux bannières.').max(
      MAX_PARTY_SEATS,
      'Cinq bannières au maximum.',
    ),
    duree: DurationSchema,
    victoire: VictorySchema,
    graine: IntSchema.min(0, 'La graine doit être un entier positif.')
      .max(1_000_000_000, 'Graine trop grande.')
      .optional(),
  })
  .strict()
  .refine((p) => p.victoire !== 'conquerant' || p.bannieres <= PLACES_D_UNE_SOIREE, {
    message: 'Une soirée se joue à deux ou trois : la carte n’a que trois capitales.',
    path: ['bannieres'],
  });

export type CreatePartyRequest = z.infer<typeof CreatePartySchema>;

/** `POST /api/parties/:code/rejoindre`. */
export const JoinPartySchema = z
  .object({
    slot: PlayerIdSchema,
    nom: SeatNameSchema,
    faction: FactionIdSchema,
    heros: ContentIdSchema,
    depart: StartKeySchema,
  })
  .strict();

export type JoinPartyRequest = z.infer<typeof JoinPartySchema>;

/** `POST /api/parties/:code/modifier` — avant le lancement seulement. */
export const ModifyPartySchema = z
  .object({
    nom: SeatNameSchema.optional(),
    faction: FactionIdSchema.optional(),
    heros: ContentIdSchema.optional(),
    depart: StartKeySchema.optional(),
    pret: z.boolean().optional(),
  })
  .strict();

export type ModifyPartyRequest = z.infer<typeof ModifyPartySchema>;

/** `POST /api/parties/:code/ia` — l'hôte remplit ou vide une bannière libre. */
export const PartySeatAiSchema = z
  .object({
    slot: PlayerIdSchema,
    action: z.enum(['confier', 'retirer'], {
      errorMap: () => ({ message: 'Action inconnue : « confier » ou « retirer ».' }),
    }),
    profil: AiProfileSchema.optional(),
  })
  .strict();

export type PartySeatAiRequest = z.infer<typeof PartySeatAiSchema>;

/** `POST /api/parties/:code/commande`. */
export const PartyCommandSchema = z
  .object({
    commande: CommandSchema,
    cleIdempotence: IdempotencyKeySchema,
    seqAttendu: SeqSchema,
  })
  .strict();

export type PartyCommandRequest = z.infer<typeof PartyCommandSchema>;

/** `POST …/passer` et `POST …/confier` : la bannière visée, pour ne jamais en toucher une autre par mégarde. */
export const PartySeatSchema = z.object({ slot: PlayerIdSchema }).strict();
export type PartySeatRequest = z.infer<typeof PartySeatSchema>;

/**
 * `POST …/defendre`. « pret » : mes troupes sont rangées, que l'assaut commence. `depuis` : la séquence affichée ici, pour
 * recevoir les ordres donnés entre-temps.
 */
export const DefendSchema = z.object({ combat: z.string().min(1).max(80), reponse: z.enum(['oui', 'pret', 'non']), depuis: SeqSchema }).strict();
export type DefendRequest = z.infer<typeof DefendSchema>;

/** `POST …/prendre`. Le nom ne sert que pour une place tenue par l'ordinateur. */
export const TakeSeatSchema = z.object({ slot: PlayerIdSchema, nom: SeatNameSchema.optional() }).strict();
export type TakeSeatRequest = z.infer<typeof TakeSeatSchema>;

/** `GET` : la clef publique des rappels. `POST` : cet appareil veut être prévenu, page fermée. */
export const RAPPELS_API = '/api/rappels';
export interface RappelsPayload {
  clef: string;
}
/** L'adresse que le navigateur a reçue de sa messagerie. */
export const RappelSchema = z.object({ adresse: z.string().url('Adresse de rappel illisible.').max(1024) }).strict();
export type RappelRequest = z.infer<typeof RappelSchema>;

/** `POST …/mes-parties` : les jetons que ce navigateur a gardés, par code de partie. */
export const MyPartiesSchema = z
  .object({ jetons: z.record(PartyCodeSchema, PartyTokenSchema).refine((r) => Object.keys(r).length <= 40, 'Trop de parties à la fois.') })
  .strict();

/** Paramètre de route `:code`. */
export const PartyParamsSchema = z.object({ code: PartyCodeSchema }).strict();

/** `GET /api/parties/:code/etat?depuis=12`. */
export const PartyStateQuerySchema = z
  .object({
    depuis: z.string().regex(/^\d{1,9}$/, 'Paramètre « depuis » invalide.').optional(),
  })
  .strict();

/** `GET /api/parties/:code/pouls?ici=1` : la page est sous les yeux du joueur. */
export const PartyPulseQuerySchema = z.object({ ici: z.literal('1').optional() }).strict();

/* ── Réponses ───────────────────────────────────────────────────────────── */

/** Occupation d'une bannière, telle qu'elle est **publique** dans le salon. */
export interface PartySeatPublic {
  slot: 'P1' | 'P2' | 'P3' | 'P4' | 'P5';
  /** Couleur imposée par la bannière, pour l'affichage. */
  couleur: string;
  kind: 'libre' | 'humain' | 'ia';
  nom: string | null;
  faction: 'granit' | 'ermitage' | 'fades' | null;
  heros: string | null;
  /** Identifiant de héros servant d'avatar. Égal à `heros`. */
  avatar: string | null;
  depart: string | null;
  profilIa: 'prudent' | 'equilibre' | 'agressif' | 'expert' | null;
  pret: boolean;
  /** Vrai si c'est la bannière du navigateur qui interroge. */
  moi: boolean;
  /** Dernière présence constatée, ou `null`. */
  dernierVuLe: string | null;
  /**
   * Vrai si l'ordinateur tient la bannière d'un cousin absent, qui peut la
   * reprendre (`kind` vaut alors `ia`). Absent d'un serveur plus ancien.
   */
  confiee?: boolean;
  /** Vrai si cette maison est tombée : plus personne ne peut s'y asseoir. */
  eteinte?: boolean;
}

/** Ce que les autres ont fait de ma bannière pendant mon absence. */
export interface PartySeatNotice {
  quoi: 'passe' | 'confie';
  /** Nom de celui qui l'a décidé. */
  par: string;
  /** Jour de jeu concerné. */
  jour: number;
  le: string;
}

/** Corps de `GET /api/parties/:code` — le salon, ou l'en-tête d'une partie. */
export interface PartySalonPayload {
  code: string;
  lien: string;
  statut: 'salon' | 'en_cours' | 'terminee';
  seq: number;
  activePlayer: string | null;
  bannieres: number;
  duree: 'eclair' | 'standard' | 'saga';
  victoire: z.infer<typeof VictorySchema>;
  graine: number;
  joueurs: PartySeatPublic[];
  /** Vrai si le navigateur qui interroge est l'hôte. */
  hote: boolean;
  /** Bannière du navigateur qui interroge, ou `null`. */
  monSlot: string | null;
  /** Ce qu'on a fait de ma bannière depuis ma dernière visite, à lire puis à fermer (`…/vu`). */
  avis?: PartySeatNotice[];
  creeLe: string;
  majLe: string;
  gagnant: string | null;
  /** Ce qui empêcherait un lancement immédiat. Vide si tout va bien. */
  obstacles: string[];
  versions: { moteur: string; contenu: string; carte: string };
}

/** Corps de `POST /api/parties` — ce que l'hôte doit conserver. */
export interface PartyCreatedPayload {
  code: string;
  lien: string;
  jeton: string;
  salon: PartySalonPayload;
}

/** Corps de `POST /api/parties/:code/revanche` : la table neuve. `jeton` est celui de ma place, qui m'y attend déjà ; `null` si je l'ai quittée. */
export interface PartyRematchPayload {
  code: string;
  lien: string;
  jeton: string | null;
  salon: PartySalonPayload;
}

/** Corps de `POST /api/parties/:code/rejoindre`. */
export interface PartyJoinedPayload {
  jeton: string;
  slot: string;
  salon: PartySalonPayload;
}

/** Corps de `GET /api/parties/:code/pouls` — quelques dizaines d'octets. */
export interface PartyPulsePayload {
  seq: number;
  activePlayer: string | null;
  updatedAt: string;
  /** Date du dernier ordre joué : le tour attend depuis. Même valeur qu'`updatedAt`. */
  majLe?: string;
}

/**
 * La bataille en cours oppose deux cousins. `appel` : le défenseur n'a pas répondu, ses capitaines tiennent la place.
 * `range` puis `tient` : il commande en personne. `cede` : il a choisi de laisser faire.
 */
export interface PartyDefense {
  combat: string;
  joueur: string;
  etat: 'appel' | 'range' | 'tient' | 'cede';
  /** Il a donné signe de vie il y a quelques secondes. */
  present: boolean;
  /** Depuis combien de temps on attend, en millisecondes : l'horloge du serveur fait foi. */
  attenteMs: number;
}

/** Un ordre de bataille donné sur un autre écran : on le rejoue pour le montrer. */
export interface PartyCoup {
  seq: number;
  joueur: string;
  action: unknown;
}

/** Corps de `GET /api/parties/:code/etat`. */
export interface PartyStatePayload {
  code: string;
  seq: number;
  statut: 'salon' | 'en_cours' | 'terminee';
  activePlayer: string | null;
  /** Ma bannière. `null` si j'observe sans jeton valide. */
  monSlot: string | null;
  /** Vrai si c'est à moi de jouer. */
  monTour: boolean;
  setup: unknown;
  /**
   * État sérialisé par `serializeState`, **expurgé** de ce que cette bannière
   * n'a pas à savoir : brouillard, trésor, héros et garnisons des autres hors
   * de sa vue, et hasard à venir quand ce n'est pas son tour. L'empreinte
   * interne reste celle de l'état autoritaire : ne la vérifiez pas côté client.
   */
  etat: string;
  /** Empreinte de l'état autoritaire, avant expurgation. */
  hash: string;
  /** Vrai si du brouillard a été masqué (toujours vrai hors solo). */
  brouillardMasque: boolean;
  joueurs: PartySeatPublic[];
  updatedAt: string;
  /** Date du dernier ordre joué : le tour attend depuis. Même valeur qu'`updatedAt`. */
  majLe?: string;
  gagnant: string | null;
  /** Ce qu'on a fait de ma bannière depuis ma dernière visite, à lire puis à fermer (`…/vu`). */
  avis?: PartySeatNotice[];
  /** Présent tant qu'une bataille oppose deux cousins, pour ces deux-là seulement. */
  defense?: PartyDefense;
  /** Les ordres de cette bataille que je n'ai pas encore vus, du plus ancien au plus récent. */
  coups?: PartyCoup[];
}

/** Corps de `POST /api/parties/:code/commande`, en cas de succès. */
export interface PartyCommandPayload {
  ok: boolean;
  /** Vrai si cette clef d'idempotence avait déjà été appliquée. */
  rejeu: boolean;
  seq: number;
  activePlayer: string | null;
  monTour: boolean;
  /** Journal français des événements produits, prêt à afficher. */
  journal: string[];
  /** Bannières jouées par le serveur juste après (les IA). */
  toursIa: string[];
  etat: PartyStatePayload;
}

/** Une ligne de `GET /api/parties/mes-parties`. */
export interface MyPartyEntry {
  code: string;
  lien: string;
  statut: 'salon' | 'en_cours' | 'terminee';
  monSlot: string;
  monNom: string;
  avatar: string | null;
  activePlayer: string | null;
  /** Vrai si c'est mon tour : le bandeau d'accueil s'allume. */
  monTour: boolean;
  /** On m'attaque, et l'on attend ma réponse aux remparts. */
  attaque?: boolean;
  /** Nom de la bannière qu'on attend, pour « En attente de Jean ». */
  attendu: string | null;
  seq: number;
  joueurs: number;
  majLe: string;
  hote: boolean;
}

/** Corps de `GET /api/parties/mes-parties`. */
export interface MyPartiesPayload {
  parties: MyPartyEntry[];
  /** Combien de parties attendent mon coup. */
  monTour: number;
  /** Bandeau prêt à afficher, ou `null`. */
  bandeau: string | null;
}

/* ── Textes partagés ────────────────────────────────────────────────────── */

/** Titre d'onglet quand c'est au joueur de jouer (`docs/04-MULTIJOUEUR.md` §6). */
export const TITRE_MON_TOUR = '▸ À toi de jouer — Auvergne';

/** Bandeau d'accueil, accordé en nombre. */
export function bandeauMonTour(parties: number): string | null {
  if (parties <= 0) return null;
  if (parties === 1) return "C'est ton tour dans une partie.";
  return `C'est ton tour dans ${String(parties)} parties.`;
}

/** « En attente de Jean », ou l'attente générique si le nom manque. */
export function libelleAttente(nom: string | null): string {
  return nom === null || nom.length === 0 ? "En attente d'une autre bannière" : `En attente de ${nom}`;
}

/* ── Validation d'un timestamp de service ───────────────────────────────── */

/** Réexport pratique : les charges utiles ci-dessus portent des ISO 8601 UTC. */
export const PartyTimestampSchema = TimestampSchema;
