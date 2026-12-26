/**
 * `online/relais.ts` — LE COURRIER ENTRE LES ÉCRANS DE JEU ET LE SERVEUR.
 *
 * Les vues — carte, cité, combat — émettent une `Command` par `dispatch()`,
 * comme en solo : elles n'ont aucune idée du réseau, et c'est voulu. L'ordre
 * est joué tout de suite sur le moteur local, puis confié à ce module.
 *
 * Trois règles, et tout en découle :
 *
 *  1. **Un seul ordre en route à la fois.** Le suivant part quand le serveur a
 *     répondu au précédent, avec la séquence qu'il vient de rendre. Deux envois
 *     simultanés porteraient la même séquence, et le second serait refusé.
 *  2. **L'état du serveur n'est adopté que file vide.** Avant, il ignore les
 *     ordres encore en file : l'adopter ferait reculer l'écran.
 *  3. **Une coupure ne perd rien.** L'ordre garde sa place et sa clef
 *     d'idempotence, et repart au retour du réseau. Seul un refus définitif
 *     vide la file ; on relit alors l'état du serveur, qui fait foi.
 */

import type { Command } from '@auvergne/engine';
import type { PartyStatePayload } from '@auvergne/protocol';
import { magasin } from '../ui/magasin.js';
import { ErreurPartie, estTemporaire, lireEtat } from './api.js';
import { MESSAGE_CONFLIT, attenteRetrait, envoyerCommandeFiable, nouvelleCleIdempotence } from './commandes.js';

/** Ce qu'il faut savoir pour parler au serveur d'une partie en cours. */
export interface ContexteEnLigne {
  readonly code: string;
  /** dernière séquence connue ; toute commande l'annonce */
  seq: number;
  /** bannière tenue par ce navigateur */
  readonly monSlot: string;
}

/** Ce que le relais rapporte à la coquille après chaque échange. */
export interface EchoRelais {
  /** journal français produit par le serveur, prêt à afficher */
  readonly journal: readonly string[];
  /** bannières d'IA jouées dans la foulée */
  readonly toursIa: readonly string[];
  /** message d'avertissement à montrer au joueur, ou `null` */
  readonly avertissement: string | null;
  /** code du refus définitif, ou `null` */
  readonly refus: string | null;
  /** état autoritaire à adopter, ou `null` tant que des ordres attendent */
  readonly etat: PartyStatePayload | null;
}

type Auditeur = (echo: EchoRelais) => void;

interface Ordre {
  readonly commande: Command;
  readonly cle: string;
}

/** Le courrier d'une partie : il finit sa tournée même si l'on quitte l'écran. */
interface Courrier extends ContexteEnLigne {
  /** ordres joués à l'écran et pas encore confirmés, du plus ancien au plus récent */
  file: Ordre[];
  enRoute: boolean;
}

let contexte: Courrier | null = null;
let auditeur: Auditeur | null = null;
/** les courriers qui ont encore des ordres à porter */
const tournees = new Map<string, Courrier>();
/** ceux qui attendent le retour du réseau entre deux essais */
const endormis = new Set<() => void>();

/** Vrai quand un ordre n'arrive pas à partir : l'écran le dit discrètement. */
export const panne = magasin<{ enAttente: boolean }>({ enAttente: false });

/** Plus long délai entre deux essais, réseau absent. */
const RENVOI_MAX_MS = 5_000;

/* ═════════════════════════════ Le branchement ════════════════════════════ */

/** Déclare la partie en ligne affichée, et qui écoute les réponses. */
export function brancherRelais(ctx: ContexteEnLigne, ecoute: Auditeur): void {
  /* des ordres de cette partie sont encore en route : on reprend leur courrier */
  contexte = tournees.get(ctx.code) ?? { ...ctx, file: [], enRoute: false };
  auditeur = ecoute;
}

/** Plus personne n'écoute. Les ordres déjà donnés partent quand même. */
export function couperRelais(): void {
  contexte = null;
  auditeur = null;
}

/** Contexte courant, ou `null` hors ligne. Lecture seule. */
export function relaisActif(): ContexteEnLigne | null {
  return contexte === null ? null : { code: contexte.code, seq: contexte.seq, monSlot: contexte.monSlot };
}

/** Met à jour la séquence connue, quand elle vient d'ailleurs (le pouls). */
export function noterSeq(seq: number): void {
  if (contexte !== null && seq > contexte.seq) contexte.seq = seq;
}

/** Ordres de la partie affichée que le serveur n'a pas encore confirmés. */
export function envoisEnVol(): number {
  return contexte === null ? 0 : contexte.file.length + Number(contexte.enRoute && contexte.file.length === 0);
}

/** Le réseau est revenu, ou le joueur : on n'attend pas la fin du délai. */
export function reessayer(): void {
  for (const f of [...endormis]) f();
}
if (typeof window !== 'undefined') {
  window.addEventListener('online', reessayer);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') reessayer();
  });
}

function sommeil(ms: number): Promise<void> {
  return new Promise((fin) => {
    const f = (): void => {
      clearTimeout(t);
      endormis.delete(f);
      fin();
    };
    const t = setTimeout(f, ms);
    endormis.add(f);
  });
}

/* ═══════════════════════ La file, gardée sur l'appareil ═══════════════════ */

/**
 * Un téléphone ferme volontiers une page laissée en arrière-plan. Les ordres
 * pas encore partis sont donc notés sur l'appareil, avec la séquence sur
 * laquelle ils ont été donnés.
 */
const clefDeFile = (code: string): string => `forez.ordres.${code}`;

function noterFile(c: Courrier): void {
  try {
    if (c.file.length === 0) localStorage.removeItem(clefDeFile(c.code));
    else localStorage.setItem(clefDeFile(c.code), JSON.stringify({ seq: c.seq, commandes: c.file.map((o) => o.commande) }));
  } catch {
    /* Stockage refusé : la file vit au moins le temps de la page. */
  }
}

/**
 * Les ordres restés en plan à la fermeture de la page, à rejouer. Rien si la
 * partie a avancé depuis : ils ne s'appliquent qu'à l'état où ils ont été donnés.
 */
export function ordresOublies(code: string, seq: number): Command[] {
  if (tournees.has(code)) return [];
  try {
    const lu = JSON.parse(localStorage.getItem(clefDeFile(code)) ?? 'null') as { seq?: number; commandes?: Command[] } | null;
    localStorage.removeItem(clefDeFile(code));
    return lu?.seq === seq && Array.isArray(lu.commandes) ? lu.commandes : [];
  } catch {
    return [];
  }
}

/* ═══════════════════════════════ L'envoi ═════════════════════════════════ */

/**
 * Transmet une commande déjà acceptée en local. Ne lève jamais et ne bloque
 * pas : la réponse arrive à l'auditeur. Retourne `false` hors ligne.
 */
export function transmettre(commande: Command): boolean {
  const c = contexte;
  if (c === null) return false;
  c.file.push({ commande, cle: nouvelleCleIdempotence() });
  noterFile(c);
  if (c.enRoute) reessayer();
  else void porter(c);
  return true;
}

/** Porte les ordres un par un, jusqu'au dernier ou jusqu'à un refus définitif. */
async function porter(c: Courrier): Promise<void> {
  c.enRoute = true;
  tournees.set(c.code, c);
  let essais = 0;
  let echo: EchoRelais | null = null;
  while (echo === null) {
    const ordre = c.file[0]!;
    const r = await envoyerCommandeFiable(c.code, ordre.commande, c.seq, { cle: ordre.cle, tentatives: 1 });
    if (r.issue === 'echec' && r.temporaire) {
      panne.poser({ enAttente: true });
      essais += 1;
      await sommeil(attenteRetrait(essais, 1_000, RENVOI_MAX_MS));
      continue;
    }
    essais = 0;
    panne.poser({ enAttente: false });
    if (r.issue === 'applique') {
      c.file.shift();
      c.seq = r.charge.seq;
      noterFile(c);
      const { journal, toursIa, etat } = r.charge;
      if (c.file.length === 0) echo = { journal, toursIa, avertissement: null, refus: null, etat };
      else annoncer(c, { journal, toursIa, avertissement: null, refus: null, etat: null });
      continue;
    }
    /* Refusé pour de bon : ce qui suivait dans la file reposait sur cet ordre. */
    const relu = r.issue === 'conflit' && r.etat ? r.etat : await relire(c);
    const etat = relu instanceof ErreurPartie ? null : relu;
    c.file = [];
    noterFile(c);
    if (etat) c.seq = etat.seq;
    echo = {
      journal: [],
      toursIa: [],
      avertissement: r.issue === 'conflit' ? MESSAGE_CONFLIT : r.message,
      refus: relu instanceof ErreurPartie ? relu.code : r.issue === 'echec' ? r.code : null,
      etat,
    };
  }
  c.enRoute = false;
  tournees.delete(c.code);
  /* en dernier : l'écran peut répondre par un nouvel ordre, donc une nouvelle tournée */
  annoncer(c, echo);
}

/** L'état qui fait foi, quitte à attendre le réseau ; ou la raison pour laquelle on ne l'aura pas. */
async function relire(c: Courrier): Promise<PartyStatePayload | ErreurPartie | null> {
  for (let essai = 1; contexte === c; essai += 1) {
    try {
      return await lireEtat(c.code);
    } catch (e) {
      if (e instanceof ErreurPartie && !estTemporaire(e)) return e;
      await sommeil(attenteRetrait(essai, 1_000, RENVOI_MAX_MS));
    }
  }
  return null;
}

/**
 * Le joueur a pu quitter la partie, ou en ouvrir une autre, pendant que l'ordre
 * voyageait : adopter alors cette réponse écraserait ce qu'il regarde.
 */
function annoncer(c: Courrier, echo: EchoRelais): void {
  if (contexte === c) auditeur?.(echo);
}
