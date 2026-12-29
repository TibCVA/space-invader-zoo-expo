/**
 * Le magasin du client — sans dépendance, bâti sur `useSyncExternalStore`.
 *
 * Un seul objet immuable (`AppState`), une seule porte de mutation du jeu
 * (`dispatch`, qui passe par `applyCommand`), et un abonnement plat. Aucune
 * bibliothèque : React 19 fournit tout ce qu'il faut.
 *
 * ## Le cycle d'une action du joueur
 *
 * ```
 *  vue  →  dispatch(Command)  →  applyCommand(engine)  →  GameEvent[]
 *                                        │
 *                                        ├→ nouvel AppState (rendu React)
 *                                        ├→ file d'animation (vues PixiJS)
 *                                        └→ sauvegarde (locale + serveur différé)
 * ```
 *
 * Les routes de démonstration posent `demo: true` : la sauvegarde est coupée
 * de bout en bout, aucune écriture ne peut échapper.
 */

import { useCallback, useRef, useSyncExternalStore } from 'react';
import {
  applyCommand,
  computePath,
  nomDeLaCompagnie,
  createGame,
  pathDays,
  heroStats,
  invalidateWorldCache,
  etageDe,
} from '@auvergne/engine';
import type {
  Command,
  GameEvent,
  GameSetup,
  GameState,
  HeroUid,
  MapCoord,
  PlayerId,
  WorldMap,
} from '@auvergne/engine';
import { HEROES } from '@auvergne/content';
import { construireMonde } from '@auvergne/map/versions';
import { memeCarte, type SaveSlot } from '@auvergne/protocol';
import type { Veille } from '@auvergne/bots';
import { loadSettings } from '../landing/settings.js';
import { quiBarre, quiGuetteLePassage } from '../logique/passage.js';
import { jouerTourIa } from './ia.js';
import { duel, enPersonne } from './duel.js';
import { Autosave, SLOT_AUTO, decrireEmplacement, garderLeMonde, retenirEnLigne, serialiser } from './persistence.js';
import type { AppState, DispatchResult, PanelKind, PathPreview, Selection } from './types.js';

/* ────────────────────────────── L'instantané ────────────────────────────── */

const ETAT_INITIAL: AppState = {
  game: null,
  world: null,
  setup: null,
  localPlayer: null,
  enLigne: null,
  selection: null,
  pathPreview: null,
  panel: null,
  queue: [],
  demo: false,
  save: { status: 'repos', at: null, message: null },
  slotId: null,
  notice: null,
  commands: [],
  revision: 0,
};

let etat: AppState = ETAT_INITIAL;
const abonnes = new Set<() => void>();
let prochainEvenement = 1;

const autosave = new Autosave();

autosave.observer((status, details) => {
  poser({ save: { status, at: details.at, message: details.message } });
});

function notifier(): void {
  for (const a of [...abonnes]) a();
}

/** Remplace une partie de l'état et prévient les abonnés. */
function poser(patch: Partial<AppState>): void {
  etat = { ...etat, ...patch, revision: etat.revision + 1 };
  notifier();
}

/** Instantané courant. Référence stable entre deux mutations. */
export function getState(): AppState {
  return etat;
}

/** Abonnement plat. Retourne la fonction de désabonnement. */
export function subscribe(listener: () => void): () => void {
  abonnes.add(listener);
  return () => {
    abonnes.delete(listener);
  };
}

/* ────────────────────────── Crochets React ──────────────────────────────── */

/** L'état complet. Le rendu ne se déclenche qu'aux mutations réelles. */
export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getState, getState);
}

/**
 * Une projection de l'état. Le sélecteur est mémorisé sur l'identité de
 * l'instantané : il n'est réévalué qu'après une mutation, ce qui évite la
 * boucle infinie classique d'un sélecteur qui construit un objet neuf.
 */
export function useApp<T>(selector: (state: AppState) => T, egal: (a: T, b: T) => boolean = Object.is): T {
  const cache = useRef<{ source: AppState; valeur: T } | null>(null);
  const lire = useCallback((): T => {
    const source = getState();
    const precedent = cache.current;
    if (precedent && precedent.source === source) return precedent.valeur;
    const valeur = selector(source);
    if (precedent && egal(precedent.valeur, valeur)) {
      cache.current = { source, valeur: precedent.valeur };
      return precedent.valeur;
    }
    cache.current = { source, valeur };
    return valeur;
  }, [selector, egal]);
  return useSyncExternalStore(subscribe, lire, lire);
}

/* ───────────────────────── Chargement d'une partie ──────────────────────── */

export interface ChargementPartie {
  state: GameState;
  world: WorldMap;
  setup: GameSetup;
  localPlayer?: PlayerId;
  /** code de la partie en ligne ; absent, la partie est celle de cet appareil */
  enLigne?: string;
  slot?: Pick<SaveSlot, 'id'> | null;
  commands?: readonly Command[];
  /** état de démonstration : aucune sauvegarde ne sera écrite */
  demo?: boolean;
}

/* ─────────────────────── Relais des commandes en ligne ──────────────────── */

/**
 * Crochet posé une fois pour toutes par `online/partie.ts`. Le magasin n'importe
 * rien de `online/` ; il n'appelle ce crochet que si `enLigne` est posé.
 */
let relaisDeCommande: ((command: Command) => void) | null = null;

export function brancherRelaisDeCommandes(relais: (command: Command) => void): void {
  relaisDeCommande = relais;
}

/** Installe une partie dans le magasin : locale, sauf si `enLigne` donne son code. */
export function chargerPartie(chargement: ChargementPartie): void {
  const { state, world, setup, enLigne = null, slot, commands, demo = false } = chargement;
  if (!memeCarte(state, world)) throw new Error('Cette partie ne va pas avec sa carte : elle ne peut pas être ouverte.');
  if (!demo) retenirEnLigne(enLigne);
  if (enLigne === null) duel.poser({ d: null });
  if (!demo && enLigne === null) garderLeMonde(setup, world);
  /* une bataille attend quelqu'un aux remparts : c'est à lui que l'écran revient */
  const localPlayer =
    (enLigne === null && !demo ? defenseurAttendu(state, setup) : null) ??
    chargement.localPlayer ??
    setup.players.find((p) => p.kind === 'humain')?.id ??
    state.turnOrder[0] ??
    'P1';
  autosave.setSilencieux(demo);
  etat = {
    ...ETAT_INITIAL,
    game: state,
    world,
    setup,
    localPlayer,
    enLigne,
    demo,
    slotId: demo || enLigne !== null ? null : (slot?.id ?? SLOT_AUTO),
    commands: commands ? [...commands] : [],
    save: demo ? { status: 'repos', at: null, message: null } : etat.save,
    revision: etat.revision + 1,
  };
  notifier();

  /*
   * Une sauvegarde peut avoir été prise pendant qu'une bannière de
   * l'ordinateur avait la main — on ferme l'onglet, la boucle s'arrête là.
   * Sans ce rappel, rouvrir cette partie la retrouverait figée exactement au
   * même endroit, et pour de bon.
   */
  void deroulerIaLocale();
}

/**
 * L'état du serveur remplace le nôtre dans la partie déjà ouverte. Ce que le
 * joueur regardait (sélection, chemin préparé, panneau, animations à venir)
 * reste en place, sauf si le héros concerné a disparu ou bougé.
 */
export function adopterEtatDuServeur(state: GameState, setup: GameSetup): void {
  const { game, selection, pathPreview } = etat;
  const memeCase = (uid: HeroUid): boolean => {
    const [avant, apres] = [game?.heroes[uid]?.at, state.heroes[uid]?.at];
    return Boolean(avant && apres && avant.col === apres.col && avant.row === apres.row);
  };
  /* les autres ont bougé sans passer par notre moteur : ses chemins gardés en mémoire datent */
  if (etat.world) invalidateWorldCache(etat.world);
  poser({
    game: state,
    setup,
    selection: selection?.kind === 'heros' && !state.heroes[selection.uid] ? null : selection,
    pathPreview: pathPreview && memeCase(pathPreview.hero) ? pathPreview : null,
  });
}

/**
 * Crée une partie neuve depuis l'assistant. La construction de la carte du
 * Forez coûte près d'une seconde : elle est faite hors du rendu, et le
 * chargement est signalé par l'écran appelant.
 */
export async function demarrerPartie(setup: GameSetup): Promise<void> {
  const world = await construireMonde(setup.mapVersion, setup.seed);
  const state = createGame(setup, world);
  /* chaque partie a son emplacement au serveur : en commencer une n'efface pas la précédente */
  chargerPartie({ state, world, setup, slot: { id: `auto-${setup.seed.toString(36)}` } });
  planifierSauvegarde();
}

/** Partie jouée à plusieurs sur le même écran : l'appareil passe à une autre bannière. */
export function passerLAppareil(joueur: PlayerId): void {
  poser({ localPlayer: joueur, selection: null, pathPreview: null, panel: null });
}

/** Vide le magasin (retour à l'accueil, abandon d'une démonstration). */
export function quitterPartie(): void {
  autosave.annuler();
  autosave.setSilencieux(false);
  duel.poser({ d: null });
  etat = { ...ETAT_INITIAL, save: etat.save, revision: etat.revision + 1 };
  notifier();
}

/* ─────────────────────────────── Sauvegarde ─────────────────────────────── */

/** « Paul contre l'ordinateur (Alice et Matthieu) » : de quoi reconnaître sa partie dans une liste. */
function nomDePartie(setup: GameSetup): string {
  const noms = (kind: 'humain' | 'ia'): string => new Intl.ListFormat('fr').format(setup.players.filter((p) => p.kind === kind).map((p) => p.name));
  if (!noms('ia')) return noms('humain').slice(0, 60);
  const court = `${noms('humain')} contre l’ordinateur`;
  const long = `${court} (${noms('ia')})`;
  return long.length <= 60 ? long : court.slice(0, 60);
}

function planifierSauvegarde(): void {
  const { game, setup, demo, enLigne, slotId, commands } = etat;
  /* en ligne, la partie est gardée au serveur : écrire ici écraserait la partie solo */
  if (demo || enLigne !== null || !game || !setup) return;
  try {
    autosave.planifier({
      slot: decrireEmplacement(game, { id: slotId ?? SLOT_AUTO, name: nomDePartie(setup), autosave: true }),
      setup,
      state: serialiser(game),
      commands: [...commands],
    });
  } catch {
    /* Sérialisation impossible : la partie continue, l'indicateur le dit. */
    poser({ save: { status: 'erreur', at: etat.save.at, message: "La partie n'a pas pu être sérialisée." } });
  }
}

/** Force l'envoi de la sauvegarde en attente (fin de tour, fermeture). */
export async function viderSauvegarde(): Promise<void> {
  await autosave.vider();
}

/* ──────────────────────────────── Dispatch ──────────────────────────────── */

/** Qui l'ordinateur attend-il aux remparts ? Un joueur de cet écran qu'il vient d'attaquer, et personne d'autre. */
export function defenseurAttendu(game: GameState, setup: GameSetup | null): PlayerId | null {
  const d = game.phase === 'combat' ? game.combat?.defender.player : null;
  return d && estConfieeAlIa(setup, game.activePlayer) && !estConfieeAlIa(setup, d) ? d : null;
}

/** On se défend pendant le tour d'un autre : ces ordres-là sont les siens, bien que la main soit ailleurs. */
function seDefend(command: Command): boolean {
  const { game, setup, localPlayer, enLigne } = etat;
  if (enLigne !== null) {
    const { d } = duel.lire();
    return command.type === 'CombatAction' && d?.camp === 1 && d.combat === game?.combat?.id && enPersonne(d);
  }
  return game !== null && (command.type === 'CombatAction' || command.type === 'AutoResolveCombat') && defenseurAttendu(game, setup) === localPlayer;
}

/**
 * **La** porte de mutation du jeu. Valide par le moteur, récolte les
 * événements, met à jour l'état, alimente la file d'animation et programme la
 * sauvegarde. Aucun composant n'appelle `applyCommand` directement.
 */
export function dispatch(command: Command): DispatchResult {
  const { game, world } = etat;
  if (!game || !world) {
    const error = "Aucune partie n'est chargée.";
    poser({ notice: error });
    return { ok: false, error, events: [] };
  }

  /*
   * LA GARDE DE TOUR — à LA porte, pas dans chaque écran.
   *
   * Le moteur attribue toute commande à `game.activePlayer` : jouée hors de
   * son tour, elle agirait AU NOM D'UN AUTRE. Mesuré avant le correctif :
   * « Rendre les armes » pendant le tour du cousin abaissait SA bannière en
   * local, et l'échange du marché puisait dans SON trésor — puis le serveur
   * refusait (« pas ton tour ») sans joindre d'état correctif, laissant le
   * client sur une partie fantôme. La même fenêtre existait en solo pendant
   * que `deroulerIaLocale` tient les bannières de l'ordinateur.
   *
   * Les démonstrations n'ont qu'un banc : rien à garder.
   */
  if (!etat.demo && etat.localPlayer !== null && game.activePlayer !== etat.localPlayer && !seDefend(command)) {
    const qui = game.players[game.activePlayer]?.name ?? 'un autre joueur';
    const error = `La main est à ${qui} : vos ordres attendront votre tour.`;
    poser({ notice: error });
    return { ok: false, error, events: [] };
  }

  let resultat;
  try {
    resultat = applyCommand(game, command, world);
  } catch (err) {
    const error =
      err instanceof Error
        ? `Le moteur a refusé l'action : ${err.message}`
        : "Le moteur a refusé l'action.";
    poser({ notice: error });
    return { ok: false, error, events: [] };
  }

  if (!resultat.ok) {
    poser({ notice: resultat.error ?? 'Action impossible.' });
    return { ok: false, error: resultat.error, events: resultat.events };
  }

  const maintenant = typeof performance === 'undefined' ? Date.now() : performance.now();
  const queue = [
    ...etat.queue,
    ...resultat.events.map((event) => ({ id: prochainEvenement++, event, at: maintenant })),
  ];

  poser({
    game: resultat.state,
    queue,
    commands: [...etat.commands, command],
    notice: null,
    /* Un déplacement confirmé consomme la prévisualisation. */
    pathPreview: command.type === 'MoveHero' ? null : etat.pathPreview,
  });

  /* le siège est levé : l'ordinateur reprend son tour là où il l'avait laissé, sans refaire sa journée au château */
  if (game.phase === 'combat' && resultat.state.phase !== 'combat' && defenseurAttendu(game, etat.setup)) entame = resultat.state;

  planifierSauvegarde();

  /* Partie en ligne : le coup vient d'être joué sur le moteur local, il part
     maintenant au serveur, qui reste seul juge. Rien n'est attendu ici — le
     contrat des vues veut un `dispatch` synchrone, et sur une partie jouée à
     plusieurs jours d'intervalle la latence ne se voit pas. */
  if (etat.enLigne !== null) relaisDeCommande?.(command);

  /* Partie locale : les bannières confiées à l'ordinateur n'ont personne pour
     les jouer. On les déroule ici, sans attendre — voir `deroulerIaLocale`. */
  void deroulerIaLocale();

  return { ok: true, events: resultat.events };
}

/* ────────────────────────── Les tours de l'ordinateur ───────────────────── */

/**
 * QUI JOUE LES BANNIÈRES DE L'ORDINATEUR DANS UNE PARTIE LOCALE.
 *
 * **Le défaut.** « Nouvelle partie » monte une partie entièrement locale :
 * `demarrerPartie` appelle `createGame` dans le navigateur et n'envoie rien au
 * serveur. Or le serveur est le seul endroit du dépôt qui déroulait l'IA
 * (`deroulerIa`, dans `routes/parties.ts`) — et il n'est pas dans la boucle
 * d'une partie locale. Le client, lui, n'importait même pas `@auvergne/bots`.
 *
 * Résultat mesuré dans un vrai navigateur : on rend la main, la bannière de
 * l'ordinateur prend le tour, et l'écran reste sur « La main est à Maison
 * de… » **pour toujours**. Le chemin le plus naturel depuis l'accueil ne
 * dépassait pas le premier tour.
 *
 * **La forme du correctif.** On imite le serveur, à trois différences près :
 *
 *  - l'ordinateur réfléchit dans un ouvrier, à côté (`ia.ts`) : la carte ne
 *    se fige jamais pendant ce temps ;
 *  - on rend la main au navigateur entre deux tours, pour qu'il repeigne ;
 *  - un verrou empêche deux déroulés simultanés : `dispatch` peut être appelé
 *    de nouveau pendant qu'on attend.
 */

/** Au plus autant de tours d'IA enchaînés après un coup humain. */
const MAX_TOURS_IA_LOCAUX = 8;

let iaEnCours = false;
/** L'état d'où repart un tour d'ordinateur interrompu par une bataille ; page fermée entre les deux, il refait sa journée. */
let entame: GameState | null = null;
/** Combien de fois chacun a été appelé aux remparts ce jour-ci. */
let appels: { jour: string; par: Partial<Record<PlayerId, number>> } = { jour: '', par: {} };

/** Les joueurs présents, pour que l'ordinateur sache qui venir chercher. */
function veille(game: GameState, setup: GameSetup): Veille {
  const jour = `${game.id}:${game.turn}`;
  if (appels.jour !== jour) appels = { jour, par: {} };
  const presents = setup.players.filter((p) => p.kind === 'humain' && game.players[p.id]?.alive);
  return { defense: loadSettings().defense, appels: Object.fromEntries(presents.map((p) => [p.id, appels.par[p.id] ?? 0])) };
}

/** Rend la main au navigateur pour qu'il repeigne entre deux tours d'IA. */
function respirer(): Promise<void> {
  return new Promise((resoudre) => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resoudre());
    else setTimeout(resoudre, 16);
  });
}

/** Il reste quelqu'un pour regarder : une maison humaine encore debout. */
export function resteUnHumain(game: GameState, setup: GameSetup | null): boolean {
  return setup?.players.some((p) => p.kind === 'humain' && game.players[p.id]?.alive) ?? true;
}

/** Vrai si cette bannière est tenue par l'ordinateur. */
function estConfieeAlIa(setup: GameSetup | null, id: PlayerId): boolean {
  return setup?.players.find((p) => p.id === id)?.kind === 'ia';
}

/**
 * Déroule les tours de l'ordinateur tant que la main lui appartient.
 *
 * Ne fait rien en ligne (le serveur s'en charge et reste seul juge) ni en
 * démonstration (dont les captures doivent rester reproductibles).
 */
export async function deroulerIaLocale(): Promise<void> {
  if (iaEnCours || etat.enLigne !== null || etat.demo) return;
  if (!etat.game || !etat.world || !etat.setup) return;
  if (!estConfieeAlIa(etat.setup, etat.game.activePlayer)) return;

  iaEnCours = true;
  try {
    for (let garde = 0; garde < MAX_TOURS_IA_LOCAUX; garde += 1) {
      const game: GameState | null = etat.game;
      const { world, setup } = etat;
      if (!game || !world || !setup || etat.enLigne !== null || etat.demo) return;
      if (game.phase === 'termine' || !resteUnHumain(game, setup)) return;
      const actif = game.activePlayer;
      if (!estConfieeAlIa(setup, actif)) return;
      /* il attaque quelqu'un d'ici : la fin de la bataille, dans `dispatch`, le remettra en route */
      if (defenseurAttendu(game, setup)) return;

      const tour = await jouerTourIa(game, world, actif, { veille: veille(game, setup), reprise: entame === game });
      /* pendant qu'il réfléchissait, une autre partie a pu s'ouvrir : ce tour-là n'est plus à personne */
      if (etat.game !== game) continue;
      if (tour.attend) appels.par[tour.attend] = (appels.par[tour.attend] ?? 0) + 1;

      const maintenant = typeof performance === 'undefined' ? Date.now() : performance.now();
      poser({
        game: tour.state,
        queue: [...etat.queue, ...tour.events.map((event) => ({ id: prochainEvenement++, event, at: maintenant }))],
        ...(tour.secours ? { notice: 'L’ordinateur s’est emmêlé dans ses cartes : il passe son tour.' } : {}),
      });
      planifierSauvegarde();
      /* sans attendre : la fin de la bataille doit nous trouver prêts à repartir */
      if (tour.attend) return;
      await respirer();
    }
  } finally {
    iaEnCours = false;
  }
}

/* ───────────────────────── Sélection et chemin ──────────────────────────── */

export function selectionner(selection: Selection | null): void {
  poser({ selection, pathPreview: null });
}

export function ouvrirPanneau(panel: PanelKind | null): void {
  poser({ panel });
}

export function effacerNotice(): void {
  if (etat.notice !== null) poser({ notice: null });
}

/**
 * Affiche un message au joueur sans passer par une commande. Sert au relais des
 * parties en ligne, qui a des choses à dire — « en attente de Jean », un
 * conflit de séquence, une coupure réseau — qu'aucune règle du jeu ne produit.
 */
export function poserNotice(notice: string | null): void {
  poser({ notice });
}

/**
 * Calcule la prévisualisation de chemin d'un héros vers une case.
 * Le calcul appartient au moteur (`computePath`, `pathDays`) ; le magasin ne
 * fait que le ranger. Retourne `false` si la case est inatteignable.
 */
export function previsualiserChemin(hero: HeroUid, to: MapCoord): boolean {
  const { game, world } = etat;
  if (!game || !world) return false;
  const instance = game.heroes[hero];
  if (!instance) return false;
  if (instance.downUntilTurn > game.turn) {
    poser({ pathPreview: null, notice: 'Ce héros a été vaincu : il n’est pas encore rentré.' });
    return false;
  }

  const trouve = computePath(world, game, instance, to);
  if (!trouve || trouve.path.length === 0) {
    /* deux étages, deux pays : on ne traverse pas le plancher */
    const sous = etageDe(world, instance.at);
    if (sous !== etageDe(world, to)) {
      poser({ pathPreview: null, notice: `${HEROES[instance.def]?.name ?? 'Ce héros'} est ${sous ? 'au Pays d’En-Bas. Passez d’abord par une remontée.' : 'en haut, au grand jour. Passez d’abord par une descente.'}` });
      return false;
    }
    const guet = quiGuetteLePassage(game, world, instance, to);
    if (guet) {
      poser({ pathPreview: null, notice: `${nomDeLaCompagnie(guet)} guettent le passage, et leur troupe vaut mieux que la vôtre. Revenez plus nombreux, ou allez les chercher si vous l’osez.` });
      return false;
    }
    const gene = quiBarre(game, world, instance, to);
    const nom = gene ? (HEROES[gene.def]?.name ?? 'Un héros') : null;
    poser({ pathPreview: null, notice: !gene ? 'Aucun chemin ne mène jusque-là.' : gene.owner === instance.owner ? `${nom} occupe le passage. Faites-lui faire un pas de côté d’abord.` : `${nom} barre le passage : il faut l’affronter, ou attendre son départ.` });
    return false;
  }

  const stats = heroStats(game, instance);
  const jours = pathDays(trouve.costs, instance.movement, stats.movementMax);
  const aujourdhui = jours.filter((j) => j === 0).length;

  const preview: PathPreview = {
    hero,
    to,
    path: trouve.path,
    costs: trouve.costs,
    days: jours,
    reachableToday: aujourdhui,
    confirmed: false,
  };
  poser({ pathPreview: preview, notice: null });
  return true;
}

/** Confirme la prévisualisation : le héros se met en route. */
export function confirmerChemin(): DispatchResult {
  const preview = etat.pathPreview;
  if (!preview) return { ok: false, error: 'Aucun chemin à confirmer.', events: [] };
  poser({ pathPreview: { ...preview, confirmed: true } });
  return dispatch({ type: 'MoveHero', hero: preview.hero, to: preview.to });
}

export function annulerChemin(): void {
  if (etat.pathPreview) poser({ pathPreview: null });
}

/* ────────────────────────── File d'animation ────────────────────────────── */

/** Retire et retourne les événements en attente d'animation. */
export function consommerEvenements(): GameEvent[] {
  if (etat.queue.length === 0) return [];
  const sortie = etat.queue.map((q) => q.event);
  poser({ queue: [] });
  return sortie;
}

/** Ajoute un événement à animer sans passer par une commande (arrivée réseau). */
export function empilerEvenements(events: readonly GameEvent[]): void {
  if (events.length === 0) return;
  const maintenant = typeof performance === 'undefined' ? Date.now() : performance.now();
  poser({
    queue: [...etat.queue, ...events.map((event) => ({ id: prochainEvenement++, event, at: maintenant }))],
  });
}

/* ───────────────────────────── Diagnostic ───────────────────────────────── */

/** Remet le magasin à zéro. Réservé aux tests et au démontage complet. */
export function reinitialiser(): void {
  autosave.annuler();
  etat = ETAT_INITIAL;
  entame = null;
  appels = { jour: '', par: {} };
  prochainEvenement = 1;
  notifier();
}
