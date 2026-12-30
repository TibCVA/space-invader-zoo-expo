/**
 * LES DÉCISIONS DE LA FICHE DE HÉROS — trois commandes qui n'étaient émises
 * nulle part.
 *
 * **Ce que la mesure a trouvé.** Le moteur accepte vingt commandes
 * (`packages/engine/src/types.ts`, union `Command`). Le client en émettait
 * quatre : `MoveHero`, `CombatAction`, `AutoResolveCombat`, `EndTurn`. Compté
 * sur l'arbre du client, hors tests :
 *
 * ```
 * SwapArmy 0   EquipArtifact 0   UnequipArtifact 0   ChooseLevelUp 0
 * ```
 *
 * La conséquence la plus lourde est la troisième. `leveling.ts:288-290`
 * applique **d'office la première des deux propositions** dès qu'un second
 * niveau tombe sur un choix non résolu — et comme aucun écran ne posait la
 * question, ce chemin « faute de réponse » était le SEUL par lequel un héros
 * apprenait quoi que ce soit. Le document maître §11 promet que le joueur « ne
 * doit jamais être forcé d'accepter une compétence inutile » : il l'était à
 * tous les niveaux, sans même le savoir.
 *
 * **Pourquoi ce fichier est séparé de `heros.tsx`.** Le dépôt teste la logique
 * pure en environnement `node` — ni jsdom, ni @testing-library. Tout ce qui se
 * décide (qui a le droit d'agir, quelles voies s'ouvrent, où un artefact se
 * porte, ce qu'un second clic sur une pile va produire) vit donc ici, en
 * fonctions pures et exportées, et `heros-actions.test.ts` les confronte au
 * moteur par `applyCommand`. Le composant, lui, ne fait plus que rendre ces
 * décisions et appeler `dispatch`.
 *
 * **Rien n'est recalculé ici.** Les emplacements admissibles viennent de
 * `slotsFor`, le verdict d'équipement de `canEquip`, les libellés d'offre de
 * `describeOffer`, les effets d'un rang de `skillEffectsAt`, les noms de
 * créature du contenu. Ce module choisit *ce qu'on propose au joueur*, jamais
 * *ce que vaut une règle*.
 */

import {
  ARTIFACT_RARITY_LABELS,
  spellCostFor,
  ARTIFACT_SLOT_LABELS,
  PRIMARY_LABELS,
  artifactDefOf,
  canEquip,
  computePath,
  describeEffectList,
  describeOffer,
  freeSlotFor,
  heroProgress,
  skillEffectsAt,
  skillRank,
  slotsFor,
} from '@auvergne/engine';
import type {
  ArmyHolderRef,
  ArmyStack,
  ArtifactId,
  ArtifactSlot,
  Command,
  GameState,
  HeroInstance,
  HeroUid,
  MapCoord,
  PlayerId,
  SpellId,
  SkillId,
  SkillRank,
  TownState,
  WorldMap,
} from '@auvergne/engine';
import { CREATURES, SPELLS } from '@auvergne/content';

/* ─────────────────────── Qui a le droit d'agir, et pourquoi ─────────────── */

/**
 * La fiche est-elle une fiche vivante ou une fiche de lecture ?
 *
 * Le moteur reste seul juge : `applyCommand` refuse de lui-même une commande
 * hors tour, en plein combat ou sur un héros abattu. Cette fonction ne rejuge
 * rien — elle évite d'**offrir** un geste dont on sait qu'il sera refusé, et
 * elle dit au joueur pourquoi. Un bouton qui échoue en silence coûte plus cher
 * qu'un bouton absent qui s'explique.
 */
export type MainSurLeHeros =
  | { readonly ouverte: true }
  | { readonly ouverte: false; readonly raison: string };

/** Ce que la fiche a besoin de savoir du magasin, et rien de plus. */
export interface RegardDuMagasin {
  readonly game: GameState | null;
  readonly localPlayer: PlayerId | null;
}

export function mainSurLeHeros(
  affiche: GameState,
  magasin: RegardDuMagasin,
  uid: string,
): MainSurLeHeros {
  /*
   * `#/demo/heros` rend `etatDemo()`, un état composé à la main qui n'est PAS
   * celui du magasin : une commande partie de là muterait la partie en cours
   * du joueur, ou serait refusée faute de partie chargée. L'identité de l'objet
   * est le seul test fiable — le drapeau `demo` du magasin, lui, reste faux
   * quand aucune partie n'est ouverte.
   */
  if (!magasin.game || affiche !== magasin.game) {
    return { ouverte: false, raison: 'Fiche de démonstration : aucun coup n’en part.' };
  }
  const jeu = magasin.game;
  const hero = jeu.heroes[uid];
  if (!hero) return { ouverte: false, raison: 'Ce héros n’est plus en lice.' };
  if (jeu.phase === 'termine') {
    return { ouverte: false, raison: 'La partie est terminée.' };
  }
  if (jeu.phase === 'combat' || jeu.combat) {
    return { ouverte: false, raison: 'Un combat est engagé : la fiche attend son issue.' };
  }
  if (!magasin.localPlayer || hero.owner !== magasin.localPlayer) {
    return { ouverte: false, raison: 'Ce héros ne porte pas votre bannière.' };
  }
  if (jeu.activePlayer !== hero.owner) {
    const qui = jeu.players[jeu.activePlayer]?.name ?? 'un autre joueur';
    return { ouverte: false, raison: `La main est à ${qui}.` };
  }
  if (hero.downUntilTurn > jeu.turn) {
    return {
      ouverte: false,
      raison: `Ce héros se remet de sa défaite ; il reprend le jour ${hero.downUntilTurn}.`,
    };
  }
  return { ouverte: true };
}

/* ──────────────────────────── Montée de niveau ──────────────────────────── */

/** Une des deux voies offertes par une montée de niveau. */
export interface VoieDeNiveau {
  readonly skill: SkillId;
  readonly rank: SkillRank;
  /** « Logistique (Expert) », écrit par le moteur */
  readonly titre: string;
  /** effets du rang proposé, décrits par le moteur */
  readonly effets: readonly string[];
  /** rang déjà tenu par le héros ; 0 si la compétence est neuve */
  readonly rangActuel: number;
}

export interface ChoixDeNiveau {
  /** « Vaillance » — la caractéristique déjà accordée par le moteur au passage */
  readonly primaire: string;
  /**
   * Les voies distinctes, dans l'ordre du moteur. Une seule quand le tirage
   * n'avait qu'un candidat : `rollSkillOffers` retombe alors **deux fois sur
   * la même offre** (`leveling.ts:228-237`), et afficher deux boutons
   * identiques ferait croire à un choix qui n'existe pas.
   */
  readonly voies: readonly VoieDeNiveau[];
}

/** Les voies ouvertes par la montée en attente, ou `null` s'il n'y en a pas. */
export function choixDeNiveau(hero: HeroInstance): ChoixDeNiveau | null {
  const progres = heroProgress(hero);
  if (!progres.pending || !progres.pendingPrimary) return null;

  const voies: VoieDeNiveau[] = [];
  for (const offre of progres.pending) {
    if (voies.some((v) => v.skill === offre.skill)) continue;
    voies.push({
      skill: offre.skill,
      rank: offre.rank,
      titre: describeOffer(offre),
      effets: describeEffectList(skillEffectsAt(offre.skill, offre.rank)),
      rangActuel: skillRank(hero, offre.skill),
    });
  }
  return { primaire: PRIMARY_LABELS[progres.pendingPrimary], voies };
}

/** La commande qui scelle une voie. */
export function commandeDeNiveau(hero: HeroInstance, skill: SkillId): Command {
  return { type: 'ChooseLevelUp', hero: hero.uid, skill };
}

/* ─────────────────────────────── Artefacts ──────────────────────────────── */

/**
 * Une pièce de la besace, prête à être proposée.
 *
 * `rang` est l'indice dans `hero.backpack` : la besace peut contenir deux
 * exemplaires du même artefact, et deux lignes de même clef se marcheraient
 * dessus au rendu.
 */
export interface PieceDeBesace {
  readonly rang: number;
  readonly id: ArtifactId;
  readonly nom: string;
  readonly rarete: string;
  readonly effets: readonly string[];
  /** emplacements que le moteur accepte, dans son ordre (anneaux : les deux) */
  readonly emplacements: readonly { readonly slot: ArtifactSlot; readonly nom: string }[];
  /** emplacement visé par défaut : le premier libre, sinon le premier admissible */
  readonly cible: ArtifactSlot | null;
  /** refus du moteur, s'il y en a un, écrit par lui */
  readonly refus: string | null;
}

/** La besace du héros, chaque pièce accompagnée du verdict du moteur. */
export function besaceDuHeros(hero: HeroInstance): readonly PieceDeBesace[] {
  return hero.backpack.map((id, rang) => {
    const def = artifactDefOf(id);
    const verdict = canEquip(hero, id);
    const emplacements = def
      ? slotsFor(def).map((slot) => ({ slot, nom: ARTIFACT_SLOT_LABELS[slot] }))
      : [];
    return {
      rang,
      id,
      nom: def?.name ?? id,
      rarete: def ? ARTIFACT_RARITY_LABELS[def.rarity] : 'objet hors codex',
      effets: def ? describeEffectList(def.effects) : [],
      emplacements,
      cible: def ? (freeSlotFor(hero, def) ?? slotsFor(def)[0]) : null,
      refus: verdict.ok ? null : (verdict.reason ?? 'Équipement impossible.'),
    };
  });
}

/**
 * L'artefact qui repartirait en besace si l'on posait une pièce à cet
 * emplacement. Ni perte ni dépense : l'échange se défait d'un clic, il n'y a
 * donc rien à faire confirmer.
 */
export function delogePar(hero: HeroInstance, slot: ArtifactSlot): ArtifactId | null {
  return hero.artifacts[slot] ?? null;
}

export function commandeDequipement(
  hero: HeroInstance,
  artifact: ArtifactId,
  slot: ArtifactSlot,
): Command {
  return { type: 'EquipArtifact', hero: hero.uid, artifact, slot };
}

export function commandeDeRetrait(hero: HeroInstance, slot: ArtifactSlot): Command {
  return { type: 'UnequipArtifact', hero: hero.uid, slot };
}

/* ─────────────────────────────── Armée ──────────────────────────────────── */

/** Une rangée de piles : celle du héros, ou celle de la garnison qui l'héberge. */
export interface RangeeDArmee {
  readonly ref: ArmyHolderRef;
  /** intitulé de la rangée, avec le nom du lieu quand c'en est un */
  readonly titre: string;
  readonly piles: readonly (ArmyStack | null)[];
}

/**
 * Les rangées entre lesquelles le joueur peut déplacer des piles.
 *
 * La garnison n'apparaît que si elle satisfait les deux conditions que le
 * moteur vérifie avant d'accepter un `SwapArmy` (`apply.ts:512-521`) : même
 * bannière, et même case. `hero.inTown` suffit à la seconde — `movement.ts:315`
 * ne la pose qu'en entrant sur la case de la cité — mais on la vérifie tout de
 * même : une fiche ouverte pendant qu'un autre chemin déplace le héros ne doit
 * pas proposer un geste déjà perdu.
 */
export function rangeesDArmee(state: GameState, hero: HeroInstance): readonly RangeeDArmee[] {
  const rangees: RangeeDArmee[] = [
    { ref: { kind: 'hero', uid: hero.uid }, titre: 'Armée du héros', piles: hero.army },
  ];
  const town = hero.inTown ? state.towns[hero.inTown] : null;
  if (
    town &&
    town.owner === hero.owner &&
    town.at.col === hero.at.col &&
    town.at.row === hero.at.row
  ) {
    rangees.push({
      ref: { kind: 'garrison', uid: town.uid },
      titre: `Garnison de ${town.name}`,
      piles: town.garrison,
    });
  }
  return rangees;
}

/** Ceux des siens qui peuvent entrer dans cette cité aujourd'hui, le plus proche d'abord ; à égalité, celui que l'on mène. */
export function herosAPortee(g: GameState, monde: WorldMap, moi: PlayerId, t: TownState, choisi: HeroUid | null): { h: HeroInstance; pas: number }[] {
  const l: { h: HeroInstance; pas: number; prix: number }[] = [];
  for (const u of g.players[moi]?.heroes ?? []) {
    const h = g.heroes[u];
    if (!h || h.inTown === t.uid || h.downUntilTurn > g.turn) continue;
    const c = computePath(monde, g, h, t.at);
    const prix = c?.costs.reduce((a, x) => a + x, 0) ?? Infinity;
    if (c?.path.length && prix <= h.movement) l.push({ h, pas: c.path.length, prix });
  }
  return l.sort((a, b) => a.prix - b.prix || Number(b.h.uid === choisi) - Number(a.h.uid === choisi));
}

/** Une pile désignée : la rangée à laquelle elle appartient, et son numéro. */
export interface PileDesignee {
  readonly ref: ArmyHolderRef;
  readonly slot: number;
}

/**
 * Ce qu'un second clic va produire.
 *
 * Quatre gestes. Les trois premiers emportent la pile ENTIÈRE (`count` omis,
 * comme avant) ; le quatrième la SCINDE — c'est la découpe de pile de HMM3,
 * le geste quotidien des garnisons et des chaînes de héros, absent jusqu'ici.
 *
 * La découpe n'est proposée que là où le moteur l'accepte : sur un
 * emplacement vide, ou sur une pile de la même créature. Poser une partie de
 * pile sur une créature DIFFÉRENTE est refusé ICI, avec la phrase du joueur —
 * « on ne peut pas fractionner une pile sur un emplacement occupé » est le
 * seul refus du moteur qu'il ne pourrait pas anticiper, et il ne doit jamais
 * le rencontrer.
 */
export type Echange =
  | { readonly quoi: 'annule' }
  | { readonly quoi: 'refus'; readonly raison: string }
  | {
      readonly quoi: 'commande';
      readonly geste: 'deplace' | 'fusionne' | 'echange' | 'scinde';
      /** phrase à l'infinitif pour le survol et le lecteur d'écran */
      readonly libelle: string;
      /** vrai si le héros se retrouverait sans une seule troupe */
      readonly videLeHeros: boolean;
      readonly commande: Command;
    };

function pileDe(rangees: readonly RangeeDArmee[], p: PileDesignee): ArmyStack | null | undefined {
  const rangee = rangees.find((r) => r.ref.kind === p.ref.kind && r.ref.uid === p.ref.uid);
  if (!rangee) return undefined;
  return rangee.piles[p.slot];
}

function nomCreature(stack: ArmyStack): string {
  const def = CREATURES[stack.creature];
  return def ? (stack.count > 1 ? def.namePlural : def.name) : stack.creature;
}

/**
 * Ramène la saisie du joueur à un effectif jouable : de 1 à l'effectif de la
 * pile. Une saisie vide, absurde ou hors bornes vaut « tout » — le geste
 * d'avant la découpe, jamais un refus pour une faute de frappe.
 */
export function bornerEmport(effectif: number, saisie: number | undefined): number {
  if (saisie === undefined || !Number.isFinite(saisie)) return effectif;
  const n = Math.trunc(saisie);
  if (n < 1 || n > effectif) return effectif;
  return n;
}

/**
 * Décide du geste, sans rien muter.
 *
 * `saisie` est l'effectif que le joueur veut emporter (le champ « Emporter »
 * de la fiche). Absent ou égal à l'effectif complet, la pile part entière et
 * la commande reste EXACTEMENT celle d'avant — `count` omis.
 */
export function echangeDePiles(
  rangees: readonly RangeeDArmee[],
  depart: PileDesignee,
  arrivee: PileDesignee,
  saisie?: number,
): Echange {
  if (depart.ref.kind === arrivee.ref.kind && depart.ref.uid === arrivee.ref.uid) {
    if (depart.slot === arrivee.slot) return { quoi: 'annule' };
  }
  const source = pileDe(rangees, depart);
  const cible = pileDe(rangees, arrivee);
  if (source === undefined || cible === undefined) {
    return { quoi: 'refus', raison: 'Cette armée n’est plus à portée.' };
  }
  if (!source) return { quoi: 'refus', raison: 'L’emplacement de départ est vide.' };

  const emport = bornerEmport(source.count, saisie);
  const partiel = emport < source.count;

  /* Une partie de pile ne se pose que sur du vide ou sur la même créature :
     le refus est dit ICI, dans les mots du joueur, jamais par le moteur. */
  if (partiel && cible && cible.creature !== source.creature) {
    return {
      quoi: 'refus',
      raison: `Une partie des ${nomCreature(source)} ne peut pas prendre la place ` +
        `des ${nomCreature(cible)} : échangez les piles entières, ou visez un emplacement libre.`,
    };
  }

  const commande: Command = {
    type: 'SwapArmy',
    a: depart.ref,
    b: arrivee.ref,
    slotA: depart.slot,
    slotB: arrivee.slot,
    ...(partiel ? { count: emport } : {}),
  };

  /*
   * Le héros ne se vide que si la pile QUITTE sa rangée sans rien recevoir en
   * retour. Le moteur vide `a[slotA]` dans deux cas : arrivée libre, et arrivée
   * de même créature (la fusion emporte la pile entière puisque `count` vaut
   * l'effectif complet). Un échange, lui, rend une pile en retour, et un
   * déplacement d'un emplacement du héros vers un autre ne fait rien sortir.
   */
  const rangeeDepart = rangees.find(
    (r) => r.ref.kind === depart.ref.kind && r.ref.uid === depart.ref.uid,
  );
  const sortDuHeros =
    depart.ref.kind === 'hero' &&
    !(arrivee.ref.kind === 'hero' && arrivee.ref.uid === depart.ref.uid);
  /* Une découpe laisse toujours le reste de la pile derrière elle : elle ne
     vide jamais le héros, quel que soit le nombre de ses piles. */
  const perdSaPile = (!cible || cible.creature === source.creature) && !partiel;
  const videLeHeros =
    sortDuHeros &&
    perdSaPile &&
    (rangeeDepart?.piles.filter((s) => s !== null).length ?? 0) <= 1;

  if (!cible) {
    return partiel
      ? {
          quoi: 'commande',
          geste: 'scinde',
          libelle: `Détacher ${emport} des ${source.count} ${nomCreature(source)}`,
          videLeHeros,
          commande,
        }
      : {
          quoi: 'commande',
          geste: 'deplace',
          libelle: `Déplacer ${source.count} ${nomCreature(source)}`,
          videLeHeros,
          commande,
        };
  }
  if (cible.creature === source.creature) {
    return partiel
      ? {
          quoi: 'commande',
          geste: 'scinde',
          libelle: `Envoyer ${emport} ${nomCreature(source)} rejoindre les ${cible.count} autres`,
          videLeHeros,
          commande,
        }
      : {
          quoi: 'commande',
          geste: 'fusionne',
          libelle: `Réunir ${source.count} et ${cible.count} ${nomCreature(cible)}`,
          videLeHeros,
          commande,
        };
  }
  /* `videLeHeros` et non `false` : la valeur est calculée une seule fois pour
     les trois gestes. Un `false` écrit à la main ici serait juste — un échange
     rend toujours une pile — mais il rendrait la garde intestable, et c'est
     exactement ce qu'une défaite tentée a montré : muter `perdSaPile` ne
     faisait rougir aucun test tant que cette branche l'ignorait. */
  return {
    quoi: 'commande',
    geste: 'echange',
    libelle: `Échanger ${nomCreature(source)} et ${nomCreature(cible)}`,
    videLeHeros,
    commande,
  };
}

/* ─────────────────────────── Le héros suivant ────────────────────────────── */

/**
 * LE CYCLE DES HÉROS — le geste « E » de HMM3.
 *
 * Tant que `HireHero` était orpheline, une bannière n'avait qu'un héros et le
 * cycle n'existait pas faute d'objet. L'auberge livrée, un joueur à trois
 * héros n'avait AUCUN moyen d'aller au suivant sans le chercher à l'œil sur
 * la carte — dans HMM3 c'est une touche, pressée des centaines de fois par
 * partie.
 *
 * L'ordre est celui des uid triés — stable d'un jour à l'autre, c'est le même
 * tri que le moteur applique à `p.heroes` en engageant. On saute les héros à
 * terre (`downUntilTurn > turn`) : le moteur refuse de toute façon chacun de
 * leurs gestes, et « suivant » doit mener à quelqu'un qui peut agir.
 */
export function herosDisponibles(state: GameState, joueur: PlayerId): HeroUid[] {
  const p = state.players[joueur];
  if (!p) return [];
  return [...p.heroes].sort().filter((uid) => {
    const h = state.heroes[uid];
    return h !== undefined && h.downUntilTurn <= state.turn;
  }) as HeroUid[];
}

export function prochainHeros(
  state: GameState,
  joueur: PlayerId,
  courant: string | null,
): HeroUid | null {
  const disponibles = herosDisponibles(state, joueur);
  if (disponibles.length === 0) return null;
  const i = courant === null ? -1 : disponibles.indexOf(courant as HeroUid);
  return disponibles[(i + 1) % disponibles.length];
}

/* ─────────────────────── Le livre de sorts d'aventure ────────────────────── */

/** Un sort d'aventure tel que la fiche le propose. */
export interface OffreSort {
  readonly id: SpellId;
  readonly nom: string;
  readonly ecole: string;
  readonly niveau: number;
  /** le prix que CE héros paiera — remise de spécialité comprise */
  readonly cout: number;
  readonly description: string;
  /**
   * Ce que la cible exige :
   *  - 'jamais'  : se lance tel quel ;
   *  - 'bonus'   : se lance tel quel, une case visée l'améliore (gué) ;
   *  - 'requise' : SANS cible le moteur encaisse le mana et n'accorde qu'un
   *    avertissement (`applyTeleport`) — le bouton ne doit jamais l'offrir.
   */
  readonly cible: 'jamais' | 'bonus' | 'requise';
  /** vrai si le mana du héros couvre le coût */
  readonly payable: boolean;
}

const ECOLES_SORTS: Readonly<Record<string, string>> = {
  braises: 'Braises',
  sources: 'Sources',
  brumes: 'Brumes',
  racines: 'Racines',
};

/**
 * Ce que la cible d'un sort d'aventure exige, lu dans ses EFFETS — la même
 * source que `castAdventureSpell` : un télétransport (`teleport`) refuse sans
 * destination, un gué (`movement` de l'école des sources) en profite, tout le
 * reste vise le héros lui-même.
 */
function exigenceDeCible(def: {
  effects: readonly { kind: string }[];
  school: string;
}): 'jamais' | 'bonus' | 'requise' {
  if (def.effects.some((e) => e.kind === 'teleport')) return 'requise';
  if (def.effects.some((e) => e.kind === 'movement') && def.school === 'sources') return 'bonus';
  return 'jamais';
}

/**
 * LES SORTS D'AVENTURE DU HÉROS — `CastAdventureSpell` n'était émise nulle
 * part : le livre de sorts n'existait pas à l'écran, et un héros au mana
 * plein traversait la partie sans jamais l'ouvrir. Dans HMM3, Gué, Vision et
 * Portail de ville rythment toute la couche d'exploration.
 *
 * On ne recalcule AUCUN prix : `spellCostFor` est la fonction même
 * qu'`applyCommand` débite — ce qui s'affiche est ce qui se paie.
 */
export function sortsDAventure(hero: HeroInstance): OffreSort[] {
  const offres: OffreSort[] = [];
  for (const id of hero.spells) {
    const def = SPELLS[id];
    if (!def || def.scope === 'combat') continue;
    const cout = spellCostFor(hero, def);
    offres.push({
      id: def.id,
      nom: def.name,
      ecole: ECOLES_SORTS[def.school] ?? def.school,
      niveau: def.level,
      cout,
      description: def.description,
      cible: exigenceDeCible(def),
      payable: hero.mana >= cout,
    });
  }
  offres.sort((a, b) => a.niveau - b.niveau || a.cout - b.cout);
  return offres;
}

/** La commande d'un lancer — la cible n'est jointe que si elle est utile. */
export function commandeDeSort(
  hero: HeroInstance,
  sort: OffreSort,
  cible: MapCoord | null,
): Extract<Command, { type: 'CastAdventureSpell' }> {
  return {
    type: 'CastAdventureSpell',
    hero: hero.uid,
    spell: sort.id,
    ...(cible && sort.cible !== 'jamais' ? { target: cible } : {}),
  };
}

/** Où une troupe irait se ranger dans l'armée d'en face : avec ses semblables, sinon à la première place libre ; -1 quand il n'y en a plus. */
function placeEnFace(piles: readonly (ArmyStack | null)[], creature: ArmyStack['creature']): number {
  const jumelle = piles.findIndex((p) => p?.creature === creature);
  return jumelle >= 0 ? jumelle : Array.from({ length: 7 }, (_, i) => piles[i] ?? null).indexOf(null);
}

/** Faire passer une troupe entière d'une rangée à l'autre, d'un seul geste. */
export function passerEnFace(rangees: readonly RangeeDArmee[], de: number, vers: number, slot: number): Echange & { readonly place?: number } {
  const [a, b] = [rangees[de], rangees[vers]];
  const pile = a?.piles[slot];
  if (!a || !b || !pile) return { quoi: 'annule' };
  const place = placeEnFace(b.piles, pile.creature);
  if (place < 0) return { quoi: 'refus', raison: 'Plus une place en face : sept troupes, pas une de plus. « Ranger » permet d’en échanger deux.' };
  const e = echangeDePiles(rangees, { ref: a.ref, slot }, { ref: b.ref, slot: place });
  if (e.quoi === 'commande' && e.videLeHeros) return { quoi: 'refus', raison: 'Un héros ne marche pas seul : laissez-lui au moins une troupe.' };
  return { ...e, place };
}

/** Tout faire passer d'une rangée à l'autre : on fond ce qui se ressemble, on remplit les places vides, et un héros garde toujours une troupe. */
export function toutConfier(rangees: readonly RangeeDArmee[], de: number, vers: number): Command[] {
  const l = rangees.map((r) => ({ ...r, piles: [...r.piles] }));
  const [a, b] = [l[de], l[vers]];
  if (!a || !b) return [];
  const commandes: Command[] = [];
  for (let k = 0; k < 7; k += 1) {
    const pile = a.piles[k];
    if (!pile) continue;
    const place = placeEnFace(b.piles, pile.creature);
    if (place < 0) continue;
    const e = echangeDePiles(l, { ref: a.ref, slot: k }, { ref: b.ref, slot: place });
    if (e.quoi !== 'commande' || e.videLeHeros) continue;
    commandes.push(e.commande);
    b.piles[place] = { creature: pile.creature, count: pile.count + (b.piles[place]?.count ?? 0) };
    a.piles[k] = null;
  }
  return commandes;
}
