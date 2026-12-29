/**
 * Entrer dans une partie en ligne.
 *
 * Le serveur est autoritaire : ce qu'il envoie dans `PartyStatePayload.etat`
 * est **l'état du monde tel qu'il fait foi**, déjà expurgé du brouillard des
 * autres bannières. Ce module fait le dernier mètre — vérifier le `setup`,
 * désérialiser l'état, reconstruire la carte, poser le tout dans le magasin du
 * client — pour que les écrans de jeu existants n'aient rien à savoir du
 * réseau : ils lisent le même `AppState` que pour une partie solo.
 *
 * La carte se reconstruit depuis la graine (`construireMonde`). Elle n'est
 * demandée au serveur que si le jeu a changé de carte depuis le lancement.
 */

import type { CombatAction, GameSetup, GameState, PlayerId, WorldMap } from '@auvergne/engine';
import { CARTE_DE_SOIREE, CARTE_DU_JOUR, carteConnue, construireMonde } from '@auvergne/map/versions';
import { GameSetupSchema, deserializeState, memeCarte } from '@auvergne/protocol';
import type { PartyStatePayload } from '@auvergne/protocol';
import { adopterEtatDuServeur, brancherRelaisDeCommandes, chargerPartie, dispatch, getState, poserNotice } from '../state/store.js';
import { magasin } from '../ui/magasin.js';
import { duel } from '../state/duel.js';
import { defendre, ErreurPartie, ErreurReseau, lireMonde } from './api.js';
import { brancherRelais, envoisEnVol, noterSeq, ordresOublies, transmettre, type EchoRelais } from './relais.js';
import { obtenirSession, relacherSession, retenirSession } from './session.js';

const PANNE = 'Le serveur des parties est injoignable. Réessayez dans un instant : rien n’est perdu.';
/** La phrase à montrer pour une erreur, d'où qu'elle vienne. */
export const dire = (e: unknown): string => (e instanceof ErreurReseau ? PANNE : e instanceof ErreurPartie || e instanceof ErreurEntree ? e.message : PANNE);

/** Ce que l'écran obtient quand l'entrée échoue : un message, en français. */
export class ErreurEntree extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ErreurEntree';
  }
}

/** Lit le `setup` d'une charge d'état, ou explique pourquoi c'est impossible. */
export function lireSetup(charge: PartyStatePayload): GameSetup {
  const analyse = GameSetupSchema.safeParse(charge.setup);
  if (!analyse.success) {
    throw new ErreurEntree(
      'La configuration de cette partie n’est pas lisible par cette version du jeu. Rechargez la page ; si le message revient, la partie a été créée par une version plus récente.',
    );
  }
  return analyse.data as GameSetup;
}

/* ───────────────────── La chronique de l'absence ─────────────────────────── */

/** Une ligne de journal, identifiée sans ambiguïté. */
function clefDeLigne(e: { turn: number; player: PlayerId | null; text: string }): string {
  return `${String(e.turn)}|${e.player ?? ''}|${e.text}`;
}

interface JournalLu {
  readonly journal: readonly Ligne[];
}
type Ligne = Pick<GameState['journal'][number], 'turn' | 'player' | 'text' | 'portee'>;

/**
 * Les lignes du journal que le joueur N'A PAS ENCORE VUES — la chronique de
 * son absence, au jeu par correspondance.
 *
 * Le repère est la DERNIÈRE ligne vue (retenue par partie, dans le
 * navigateur) : tout ce qui la suit est nouveau. Si elle a été poussée hors
 * du journal (il est borné), on retombe sur le tour : nouveau = plus récent
 * que le dernier tour vu. Seules comptent les lignes des AUTRES — le serveur
 * ne sert d'ailleurs que les nôtres, celles du monde et les faits publics.
 */
export function lignesNouvelles(
  apres: JournalLu,
  moi: PlayerId,
  repere: { clef: string; tour: number } | null,
): Ligne[] {
  const autres = apres.journal.filter((e) => e.player !== moi);
  if (!repere) return [];
  const i = apres.journal.map(clefDeLigne).lastIndexOf(repere.clef);
  if (i >= 0) {
    return apres.journal.slice(i + 1).filter((e) => e.player !== moi);
  }
  return autres.filter((e) => e.turn > repere.tour);
}

/** Le repère « dernière ligne vue » d'une partie, dans le navigateur. */
function lireRepere(code: string): { clef: string; tour: number } | null {
  try {
    const brut = localStorage.getItem(`auvergne.chronique.${code}`);
    if (!brut) return null;
    const forme = JSON.parse(brut) as { clef?: unknown; tour?: unknown };
    if (typeof forme.clef !== 'string' || typeof forme.tour !== 'number') return null;
    return { clef: forme.clef, tour: forme.tour };
  } catch {
    return null;
  }
}

function poserRepere(code: string, journal: JournalLu['journal'], tour: number): void {
  try {
    const derniere = journal[journal.length - 1];
    if (!derniere) return;
    localStorage.setItem(
      `auvergne.chronique.${code}`,
      JSON.stringify({ clef: clefDeLigne(derniere), tour }),
    );
  } catch {
    /* Navigation privée ou stockage plein : la chronique se tait, le jeu vit. */
  }
}

/* ───────────────────────── L'entrée en partie ────────────────────────────── */

/** Le jeu et la partie ne parlent plus la même langue : l'écran l'explique. */
export const rupture = magasin<{ message: string | null }>({ message: null });

const VERSIONS = 'versions_incompatibles';
const EXPLICATION = 'Le jeu a changé depuis le début de cette partie, et sa carte n’est plus la même.';

/** Vrai si l'erreur est un désaccord de versions ; l'explication est alors affichée. */
export function signalerRupture(cause: unknown): boolean {
  if (!(cause instanceof ErreurPartie) || cause.code !== VERSIONS) return false;
  rupture.poser({ message: cause.message });
  return true;
}

/**
 * La carte de la partie. D'ordinaire elle se reconstruit depuis la graine ; si
 * le jeu a changé de carte depuis le lancement, on demande au serveur celle
 * qu'il a gardée.
 */
async function mondeDe(code: string, setup: GameSetup): Promise<WorldMap> {
  if (setup.mapVersion === CARTE_DU_JOUR || setup.mapVersion === CARTE_DE_SOIREE) return construireMonde(setup.mapVersion, setup.seed);
  try {
    return await lireMonde(code);
  } catch (cause) {
    if (cause instanceof ErreurReseau) throw cause;
    if (carteConnue(setup.mapVersion)) return construireMonde(setup.mapVersion, setup.seed);
    throw new ErreurPartie(EXPLICATION, VERSIONS, 409);
  }
}

function lireEtatRecu(charge: PartyStatePayload): GameState {
  try {
    return deserializeState(charge.etat);
  } catch {
    throw new ErreurEntree(
      'L’état de la partie envoyé par le serveur n’a pas pu être ouvert. Réessayez dans un instant.',
    );
  }
}

/** Séquence de l'état affiché : on n'adopte jamais plus vieux que lui. */
let seqAffichee = -1;

/**
 * Ouvre une partie en ligne. Ne navigue pas : l'écran appelant décide où aller,
 * et quand. Si la partie est déjà ouverte, l'état est seulement mis à jour.
 */
export async function installerPartieEnLigne(charge: PartyStatePayload): Promise<void> {
  if (!charge.monSlot) throw new ErreurEntree('Cet appareil ne tient aucune bannière dans cette partie.');
  if (getState().enLigne === charge.code) return adopter(charge);

  const setup = lireSetup(charge);
  const state = lireEtatRecu(charge);
  const world = await mondeDe(charge.code, setup);
  if (!memeCarte(state, world)) throw new ErreurPartie(EXPLICATION, VERSIONS, 409);
  const code = charge.code;
  seqAffichee = charge.seq;
  noterLeDuel(charge);
  brancherRelais({ code, seq: charge.seq, monSlot: charge.monSlot }, (echo) => surEcho(code, echo));
  chargerPartie({ state, world, setup, localPlayer: charge.monSlot as PlayerId, enLigne: code });
  chroniquer(charge, state, true);
  /* la page s'était fermée avec des ordres encore en poche : on les redonne */
  for (const commande of ordresOublies()) if (!dispatch(commande).ok) break;
}

/** Remplace l'état affiché par celui du serveur, s'il est plus frais et si aucun ordre n'attend. */
function adopter(charge: PartyStatePayload): void {
  if (getState().enLigne !== charge.code || charge.seq < seqAffichee || envoisEnVol() > 0) return;
  const state = lireEtatRecu(charge);
  const { game } = getState();
  const laMainRevient = game?.activePlayer !== charge.monSlot;
  const vus = (charge.coups ?? []).filter((c) => c.seq > seqAffichee && c.joueur !== charge.monSlot).map((c) => c.action as CombatAction);
  seqAffichee = charge.seq;
  noterSeq(charge.seq);
  /* avant l'état : la scène montre ce qui y a mené */
  if (game && vus.length) spectacle?.(game, vus, state);
  noterLeDuel(charge);
  adopterEtatDuServeur(state, lireSetup(charge));
  chroniquer(charge, state, laMainRevient);
}

/* ───────────────────── Un cousin en attaque un autre ─────────────────────── */

/** Rejoue à l'écran les ordres de l'autre : l'état d'où ils partent, les ordres, et l'état où ils mènent. */
type Spectacle = (base: GameState, coups: readonly CombatAction[], fin: GameState) => void;
let spectacle: Spectacle | null = null;
export function brancherSpectacle(s: Spectacle | null): void {
  spectacle = s;
}

function noterLeDuel(charge: PartyStatePayload): void {
  const { defense: x, monSlot, joueurs, activePlayer } = charge;
  if (!x) return duel.lire().d ? duel.poser({ d: null }) : undefined;
  const camp = x.joueur === monSlot ? 1 : 0;
  const autre = joueurs.find((j) => j.slot === (camp === 1 ? activePlayer : x.joueur))?.nom ?? 'Votre cousin';
  duel.poser({ d: { combat: x.combat, camp, etat: x.etat, autre, present: x.present, depuis: Date.now() - x.attenteMs } });
}

/** Ma réponse à l'appel. L'état rendu rejoint l'écran par la session, comme toute nouvelle. */
export async function repondreAuxRemparts(reponse: 'oui' | 'pret' | 'non'): Promise<boolean> {
  const { enLigne: code } = getState();
  const { d } = duel.lire();
  if (code === null || d === null) return false;
  try {
    /* la troupe que je viens de poser arrive d'abord : « prêt » fige les rangs */
    for (let k = 0; k < 100 && envoisEnVol() > 0; k++) await new Promise((r) => setTimeout(r, 60));
    obtenirSession(code).adopterEtat(await defendre(code, { combat: d.combat, reponse, depuis: Math.max(0, seqAffichee) }));
    return true;
  } catch (e) {
    poserNotice(dire(e));
    void obtenirSession(code).rafraichir(true);
    return false;
  }
}

/**
 * Prend des nouvelles de la partie ouverte, et adopte ce que les autres ont
 * joué. Rend de quoi arrêter.
 */
export function suivrePartie(code: string): () => void {
  const session = retenirSession(code);
  const voir = (): void => {
    const { etat, erreur, codeErreur } = session.getSnapshot();
    if (codeErreur === VERSIONS && rupture.lire().message === null) rupture.poser({ message: erreur ?? EXPLICATION });
    if (etat && etat.seq > seqAffichee) adopter(etat);
  };
  const cesser = session.subscribe(voir);
  voir();
  return () => {
    cesser();
    relacherSession(code);
  };
}

/**
 * LA CHRONIQUE DE L'ABSENCE — la main revient, le monde a changé : on annonce
 * les faits que ce navigateur n'a pas encore vus, le plus récent en toutes
 * lettres. Tant que la main est ailleurs, ils s'accumulent sans être marqués
 * comme vus. Le temps qu'il fait n'est pas un fait : l'écran le montre déjà.
 */
function chroniquer(charge: PartyStatePayload, state: GameState, laMainRevient: boolean): void {
  const repere = lireRepere(charge.code);
  if (repere && !charge.monTour) return;
  poserRepere(charge.code, state.journal, state.turn);
  if (!laMainRevient || !charge.monTour) return;
  const nouvelles = lignesNouvelles(state, charge.monSlot as PlayerId, repere).filter((l) => l.player !== null || l.portee);
  const derniere = nouvelles.at(-1);
  if (!derniere) return;
  poserNotice(
    nouvelles.length === 1
      ? `Pendant votre absence : ${derniere.text}`
      : `Pendant votre absence (${String(nouvelles.length)} faits) : ${derniere.text} Le Journal a le reste.`,
  );
}

/** Réponse du serveur à l'un de nos coups : l'état d'abord, puis ce qu'il faut en dire. */
function surEcho(code: string, echo: EchoRelais): void {
  if (getState().enLigne !== code) return;
  if (echo.refus === VERSIONS) return void rupture.poser({ message: echo.avertissement ?? EXPLICATION });
  if (echo.etat) {
    obtenirSession(code).adopterEtat(echo.etat);
    try {
      adopter(echo.etat);
    } catch (cause) {
      poserNotice(cause instanceof ErreurEntree ? cause.message : 'La partie n’a pas pu être remise à jour depuis le serveur.');
    }
  }
  if (echo.avertissement) poserNotice(echo.avertissement);
}

brancherRelaisDeCommandes(transmettre);
