/**
 * Les joueurs et le classement mondial : ce que le navigateur et le serveur se disent.
 *
 * Un joueur, c'est un nom et un pays, rien d'autre. Les deux sont publics : ils
 * s'affichent dans le classement dès la première partie finie. L'écran qui les
 * demande le dit. Aucune réponse ne porte l'identité du cookie.
 */
import { z } from 'zod';
import { PartyCodeSchema } from './parties.js';
import { SlotIdSchema } from './schemas.js';

export const JOUEURS_API = {
  /** Mon nom et mon pays : GET, PUT, DELETE. */
  joueur: '/api/joueur',
  /** Un code à recopier sur mon autre appareil : POST. */
  code: '/api/joueur/code',
  /** « J'ai déjà un nom » : rattache cet appareil au joueur du code. POST. */
  lier: '/api/joueur/lier',
  /** Le classement mondial, ou celui d'un pays (`?pays=FR`) : GET. */
  classement: '/api/classement',
  /** Compte une partie finie et rend ses points : POST. */
  compter: '/api/classement/partie',
} as const;

/** Codes ISO 3166-1 des pays et territoires habités, plus XK. Chacun a son drapeau dans `img/drapeaux`. */
export const PAYS: readonly string[] = (
  'AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET ' +
  'FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY ' +
  'MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ ' +
  'TC TD TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'
).split(' ');
const CONNUS = new Set(PAYS);

export const NOM_MAX = 20;

/** Un nom lisible : des lettres d'abord, dans n'importe quel alphabet. */
export const NomDeJoueurSchema = z
  .string()
  .transform((s) => s.normalize('NFC').replace(/\s+/g, ' ').trim())
  .pipe(
    z
      .string()
      .min(2, 'Il faut au moins deux lettres.')
      .max(NOM_MAX, `Ce nom est trop long : ${NOM_MAX} caractères au plus.`)
      .regex(/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .'’-]*$/u, 'Des lettres, des chiffres, des espaces et des tirets, rien d’autre.')
      .refine((s) => (s.match(/\p{L}/gu) ?? []).length >= 2, 'Il faut au moins deux lettres.'),
  );

export const PaysSchema = z.string().refine((p) => CONNUS.has(p), 'Choisissez votre pays dans la liste.');

export const JoueurSchema = z.object({ nom: NomDeJoueurSchema, pays: PaysSchema }).strict();
export type Joueur = z.infer<typeof JoueurSchema>;

/**
 * Ce que l'appareil envoie pour s'inscrire. Le jeton est tiré sur place avant le
 * premier envoi : si la réponse se perd en route, le même envoi refait retrouve
 * le même joueur au lieu de s'entendre dire que son nom est déjà pris.
 */
export const InscriptionSchema = JoueurSchema.extend({ jeton: z.string().regex(/^[\w-]{16,64}$/).optional() }).strict();

/** Deux noms qui se lisent pareil n'en font qu'un : « Loïc », « loic » et « LOIC ». */
export const clefDuNom = (nom: string): string => nom.normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '').toLocaleLowerCase('fr');

/** Sans 0 ni O, sans 1 ni I : le code se recopie à la main d'un écran à l'autre. */
export const ALPHABET_DU_CODE = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const CODE_MINUTES = 15;
export const LierSchema = z
  .object({ code: z.string().transform((s) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')).pipe(z.string().length(6, 'Un code fait six signes.')) })
  .strict();

/** Une partie à compter : celle d'un emplacement solo, ou une partie en ligne. */
export const CompterSchema = z.union([z.object({ id: SlotIdSchema }).strict(), z.object({ code: PartyCodeSchema }).strict()]);
export type CompterRequest = z.infer<typeof CompterSchema>;

export const ClassementQuerySchema = z.object({ pays: PaysSchema.optional() });

/* ── Le barème ──────────────────────────────────────────────────────────── */

/**
 * Ce que rapporte une partie finie : des points pour chaque maison laissée
 * derrière soi. Gagner double la mise, la grande guerre aussi.
 */
export const BAREME = {
  ordinateur: { prudent: 10, equilibre: 20, agressif: 30, expert: 50 },
  cousin: 60,
  victoire: 2,
  guerre: 2,
  /** en deçà, personne n'a encore eu le temps de se battre : zéro point */
  jours: 8,
} as const;

/** Le compte d'une partie finie, pour un joueur. */
export interface Compte {
  points: number;
  victoire: boolean;
  /** sa place dans cette partie, et combien de maisons y jouaient */
  rang: number;
  maisons: number;
  /** maisons laissées derrière soi */
  cousins: number;
  ordinateurs: number;
  /** la grande guerre, par opposition à la partie d'une soirée */
  guerre: boolean;
}

export interface LigneClassement {
  /** `null` tant qu'aucune partie n'est finie */
  rang: number | null;
  nom: string;
  pays: string;
  points: number;
  victoires: number;
  parties: number;
  moi: boolean;
}

export interface ClassementPayload {
  /** Les cent premiers. */
  lignes: LigneClassement[];
  /** Ma ligne, où que je sois ; `null` si je n'ai pas dit mon nom. */
  moi: LigneClassement | null;
  /** Combien sont classés, et combien ont dit leur nom. */
  classes: number;
  inscrits: number;
}

export interface JoueurPayload {
  joueur: Joueur | null;
}

export interface CodePayload {
  code: string;
  minutes: number;
}

export interface ComptePayload {
  /** `null` : cette partie ne compte pas, `raison` dit pourquoi */
  compte: Compte | null;
  raison: string | null;
  moi: LigneClassement | null;
}
