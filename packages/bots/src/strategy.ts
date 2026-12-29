/**
 * Objectifs à moyen terme, et bascule entre eux.
 *
 * Six objectifs se disputent le tour d'une bannière : se développer, s'étendre,
 * lever les sceaux, forcer la Maison du Trésor, harceler, se défendre. Chacun
 * reçoit une note entière ; le meilleur l'emporte. La note combine :
 *
 *  - le **biais du profil** (`profile.strategy.bias`) — un prudent part avec
 *    treize mille points de développement, un agressif avec treize mille
 *    points de harcèlement ;
 *  - la **situation perçue** — sceaux tenus, gisements libres connus, menace
 *    visible, proclamation en cours, semaine de la partie ;
 *  - une **marge d'hystérésis** en faveur de l'objectif par défaut, qui évite
 *    de changer de plan chaque matin.
 *
 * La fonction est **pure** : aucun état n'est conservé entre deux tours, ce
 * qui garantit qu'un rejeu produit exactement la même suite de décisions.
 * La stabilité vient de la granularité des entrées, pas d'une mémoire cachée.
 */
import {
  SEALS_REQUIRED,
  joursAvantLaFin,
  weekOf,
  type GameState,
  type HeroInstance,
  type PlayerId,
  type WorldMap,
  sermentEnCours,
} from '@auvergne/engine';

import { armyPowerOf, strongestHero } from './army.js';
import { bp, cells, type Perception } from './common.js';
import { perceivedLead } from './evaluate.js';
import type { BotProfile, ObjectiveKind } from './profiles.js';
import { pillardDe, proieDe } from './raids.js';

/* ── Plan du tour ────────────────────────────────────────────────────────── */

export type HeroRole = 'tete' | 'eclaireur' | 'ramasseur' | 'garde' | 'pillard';

export interface StrategyPlan {
  objective: ObjectiveKind;
  /** notes des six objectifs, triées par identifiant, pour le diagnostic */
  scores: { objective: ObjectiveKind; score: number }[];
  /** rôle assigné à chaque héros, par identifiant */
  roles: Record<string, HeroRole>;
  /** phrase française expliquant le plan, pour le journal et les rapports */
  reason: string;
  /** avance perçue sur le meilleur rival */
  lead: number;
  /** le voisin chez qui un capitaine léger est en maraude, s'il y en a un */
  proie: PlayerId | null;
}

const OBJECTIVES: readonly ObjectiveKind[] = [
  'defense',
  'developpement',
  'expansion',
  'harcelement',
  'conquete',
  'sceaux',
  'tresor',
];

const REASONS: Readonly<Record<ObjectiveKind, string>> = {
  developpement: 'bâtir et lever des troupes avant tout',
  expansion: 'prendre les gisements et les bourgs des environs',
  sceaux: 'lever les Sceaux des Marches',
  tresor: 'forcer la Maison du Trésor et tenir la proclamation',
  harcelement: 'harceler les bannières adverses',
  conquete: 'marcher sur les cités adverses et finir la guerre',
  defense: 'rappeler les héros et tenir les places',
};

/* ── Choix de l'objectif ─────────────────────────────────────────────────── */

export function planStrategy(
  state: GameState,
  world: WorldMap,
  view: Perception,
  profile: BotProfile,
): StrategyPlan {
  const week = weekOf(state.turn);
  const lead = perceivedLead(state, world, view.player, profile, view);
  const bias = profile.strategy.bias;

  let power = 0;
  for (const hero of view.allHeroes) power += armyPowerOf(hero.army);
  const seals = view.self.seals.length;

  /* Ce que la carte connue nous offre. */
  let freeMines = 0;
  let knownSeals = 0;
  let treasuryKnown = false;
  let treasuryOurs = false;
  for (const place of view.places) {
    switch (place.obj.kind) {
      case 'mine':
        if (place.obj.owner !== view.player) freeMines++;
        break;
      case 'sceau':
        if (place.obj.owner !== view.player) knownSeals++;
        break;
      case 'maison_tresor':
        treasuryKnown = true;
        if (place.obj.owner === view.player) treasuryOurs = true;
        break;
      default:
        break;
    }
  }
  const freeTowns = view.neutralTowns.length;

  /* Menace : la pire pression visible sur une de nos places. */
  let pressure = 0;
  for (const town of view.towns) {
    const defence = armyPowerOf(town.garrison);
    for (const enemy of view.enemyHeroes) {
      const distance = cells(enemy.at, town.at);
      if (distance > profile.economy.defenseTrigger) continue;
      const net = armyPowerOf(enemy.army) - defence;
      if (net > pressure) pressure = net;
    }
  }

  /* Le serment du comté est public : quand un autre va gagner, on lâche tout pour lui reprendre une cité. */
  const serment = sermentEnCours(state);
  const aEmpecher = serment && serment.player !== view.player && view.enemyTowns.some((t) => t.town.owner === serment.player) ? serment : null;

  const scores: Record<ObjectiveKind, number> = {
    developpement: 0,
    expansion: 0,
    sceaux: 0,
    tresor: 0,
    harcelement: 0,
    conquete: 0,
    defense: 0,
  };

  /* — Développement : décroît avec les semaines, remonte si l'armée est nue — */
  const youth = Math.max(0, 12000 - week * 1200);
  scores.developpement =
    bp(youth + (power < profile.military.sortiePower ? 9000 : 0), bias.developpement);

  /* — Expansion : proportionnelle à ce qu'il reste à prendre autour de nous — */
  scores.expansion = bp(
    Math.min(16000, freeMines * 1600 + freeTowns * 3000 + 2000),
    bias.expansion,
  );

  /* — Sceaux : interdits avant la semaine du profil, puis de plus en plus attirants — */
  if (week >= profile.strategy.sealFromWeek && knownSeals > 0) {
    /* Un sceau rapporte, il ne fait pas gagner : le septième ne vaut pas mieux que le premier. */
    scores.sceaux = bp(4000 + Math.min(6000, week * 700), bias.sceaux);
  }

  /* — Maison du Trésor : un trésor de prestige, plus jamais une victoire.
     Le mode Couronne a disparu — la partie ne se gagne qu'en prenant tous les
     châteaux adverses — donc la Maison vaut son butin et sa réputation, pas
     une course à la proclamation. */
  const reste = joursAvantLaFin(state);
  if ((reste === null ? seals >= SEALS_REQUIRED : !treasuryOurs) && treasuryKnown) {
    scores.tresor = bp(9000, bias.tresor);
  }

  /* — Harcèlement : seulement si l'on voit une proie plus faible que nous — */
  let prey = 0;
  const lead0 = strongestHero(view.heroes);
  const ourBest = lead0 ? armyPowerOf(lead0.army) : 0;
  for (const enemy of view.enemyHeroes) {
    const gap = ourBest - armyPowerOf(enemy.army);
    if (gap > prey) prey = gap;
  }
  if (prey > 0) {
    scores.harcelement = bp(Math.min(18000, 3000 + Math.trunc(prey / 3)), bias.harcelement);
  }

  /*
   * — Conquête : la seule façon de gagner —
   *
   * La partie ne se gagne qu'en prenant TOUS les châteaux adverses. Or aucun
   * objectif ne visait les cités adverses : `expansion` ne compte que les
   * bourgs neutres et `harcelement` court après les héros. Mesuré : sur
   * quatre parties simulées, les quatre atteignaient le garde-fou du harnais
   * à quatre cent cinquante et un jours sans conquête achevée — dont une où
   * le meneur, onze fois plus fort et maître de cinq cités sur six, n'a
   * jamais marché sur la dernière. Une partie qu'on ne peut pas finir n'est
   * pas une partie.
   *
   * Trois forces poussent à la conquête, et la troisième est décisive :
   * la supériorité militaire visible, l'âge de la partie — on ne bâtit pas
   * éternellement — et surtout la proximité de la fin : chaque cité adverse
   * de moins rend la suivante plus précieuse, la dernière valant la victoire.
   */
  if (view.enemyTowns.length > 0) {
    /* Supériorité : notre meilleure armée contre la plus forte garnison
       CONNUE. Une capitale adverse est un lieu public, sa garnison ne l'est
       pas : tant qu'on ne la voit pas (`fresh`), on l'estime au calendrier
       comme le fait le classement des cibles. Lire une garnison cachée
       serait tricher, et le test de loyauté le voit. */
    let garnisonMax = 0;
    for (const known of view.enemyTowns) {
      const g = known.fresh
        ? armyPowerOf(known.town.garrison)
        : (known.town.isCapital ? 2200 : 900) * week;
      if (g > garnisonMax) garnisonMax = g;
    }
    const superiorite = ourBest > garnisonMax ? Math.min(14000, (ourBest - garnisonMax) / 40) : 0;
    /* L'âge : après deux mois, un développement de plus ne gagne rien ; dans une soirée, la dernière semaine, plus rien du tout. */
    const age = reste === null ? Math.min(12000, Math.max(0, week - 4) * 1400) : reste <= 7 ? 24000 : Math.max(0, 28 - reste) * 1000;
    /* La curée : moins il reste de cités adverses connues, plus elles valent. À deux ou trois maisons, elles ne sont
       jamais que deux : une soirée commencerait par traverser le pays, et finirait sans armée. */
    const curee = reste === null && view.enemyTowns.length <= 2 ? 20000 - view.enemyTowns.length * 4000 : 0;
    const urgence = aEmpecher ? 14000 + (14 - Math.min(14, aEmpecher.reste)) * 1000 : 0;
    scores.conquete = bp(3000 + Math.trunc(superiorite) + age + curee + urgence, bias.conquete);
  }

  /* — Défense : la pression visible, et rien d'autre — */
  if (pressure > 0) {
    scores.defense = bp(Math.min(30000, 5000 + Math.trunc(pressure / 2)), bias.defense);
  }

  /* — Correctif de tempo : mener autorise l'audace, être derrière impose la prudence — */
  if (lead > 0) {
    scores.sceaux += bp(Math.min(9000, Math.trunc(lead / 12)), 10000);
    scores.harcelement += bp(Math.min(7000, Math.trunc(lead / 16)), 10000);
  } else {
    scores.developpement += bp(Math.min(9000, Math.trunc(-lead / 12)), 10000);
    scores.defense += bp(Math.min(6000, Math.trunc(-lead / 20)), 10000);
  }

  /* — Hystérésis : le développement garde la main tant qu'on ne le dépasse pas franchement — */
  scores.developpement += profile.strategy.switchMargin;

  let objective: ObjectiveKind = 'developpement';
  let best = Number.MIN_SAFE_INTEGER;
  for (const kind of OBJECTIVES) {
    if (scores[kind] > best) {
      best = scores[kind];
      objective = kind;
    }
  }

  const roles = assignRoles(view, profile, objective);
  /* On ne va pas voler le voisin quand la maison brûle. */
  const proie = objective === 'defense' ? null : proieDe(state, view.player);
  const pillard = proie ? pillardDe(state, world, view, roles, proie) : null;
  if (pillard) roles[pillard.uid] = 'pillard';

  return {
    objective,
    scores: OBJECTIVES.map((kind) => ({ objective: kind, score: scores[kind] })),
    roles,
    reason: REASONS[objective],
    lead,
    proie: pillard ? proie : null,
  };
}

/* ── Rôles des héros ─────────────────────────────────────────────────────── */

/**
 * Distribution des rôles : un héros de tête, un ou deux éclaireurs selon le
 * profil, un garde si l'objectif est défensif, le reste en ramasseurs.
 */
export function assignRoles(
  view: Perception,
  profile: BotProfile,
  objective: ObjectiveKind,
): Record<string, HeroRole> {
  const roles: Record<string, HeroRole> = {};
  const heroes = view.allHeroes.slice().sort((a, b) => {
    const pa = armyPowerOf(a.army) + a.level * 700;
    const pb = armyPowerOf(b.army) + b.level * 700;
    if (pa !== pb) return pb - pa;
    return a.uid < b.uid ? -1 : 1;
  });
  if (heroes.length === 0) return roles;

  /* Une armée de la taille de celle de tête mène sa propre campagne : on ne fait pas ramasser des fagots à trente mille hommes. */
  const meilleure = armyPowerOf(heroes[0].army);
  for (const h of heroes) if (h === heroes[0] || (armyPowerOf(h.army) > 9000 && armyPowerOf(h.army) * 2 > meilleure)) roles[h.uid] = 'tete';
  let scouts = profile.explore.scouts;
  for (let i = heroes.length - 1; i >= 1; i--) {
    const hero = heroes[i];
    if (roles[hero.uid]) continue;
    if (scouts > 0) {
      roles[hero.uid] = 'eclaireur';
      scouts--;
    } else {
      roles[hero.uid] = 'ramasseur';
    }
  }
  if (objective === 'defense' && heroes.length > 1) {
    // Le deuxième plus fort rentre garder la maison.
    roles[heroes[1].uid] = 'garde';
  }
  return roles;
}

/** Objectif propre à un héros, dérivé de son rôle et du plan général. */
export function objectiveForRole(plan: StrategyPlan, role: HeroRole): ObjectiveKind {
  switch (role) {
    case 'tete':
      return plan.objective;
    case 'eclaireur':
      return plan.objective === 'defense' ? 'defense' : 'expansion';
    case 'ramasseur':
      return plan.objective === 'defense' ? 'defense' : 'developpement';
    case 'pillard':
      return 'harcelement';
    case 'garde':
    default:
      return 'defense';
  }
}

/** Le héros doit-il rentrer plutôt que partir ? */
export function shouldRetreat(
  view: Perception,
  profile: BotProfile,
  hero: HeroInstance,
  /** un pillard ne discute pas : plus fort que lui, il s'en va */
  prudent = false,
): boolean {
  const ours = armyPowerOf(hero.army);
  if (ours <= 0) return true;
  for (const enemy of view.enemyHeroes) {
    if (cells(enemy.at, hero.at) > 12) continue;
    if (armyPowerOf(enemy.army) > (prudent ? ours : bp(ours, profile.military.duelRatioBp))) return true;
  }
  return false;
}
