/**
 * Déplacement sur la carte d'aventure.
 *
 * Coût de terrain (brief §5), consommation des points de marche case par case,
 * mise à jour du brouillard à chaque pas et déclenchement des interactions en
 * arrivant sur un objet. Le héros s'arrête dès qu'une rencontre survient : le
 * reste du chemin est conservé pour le lendemain.
 */
import {
  TERRAIN_COST,
  type ArmyStack,
  type Assaut,
  type GameEvent,
  type GameState,
  type HeroInstance,
  type MapCoord,
  type MapObject,
  type SkillEffect,
  type Terrain,
  type TownState,
  type WeatherKind,
  type WorldMap,
} from '../types.js';
import { aguets } from './aguets.js';
import { piller } from './assauts.js';
import { regles } from './regles.js';
import { captureTown, entrerEnCite, moralDeLaPlace, quitterCite, rangerLaGarnison } from './cites.js';
import { aLePouvoir, townFortification } from './economy.js';
import { DIAGONAL_DEN, DIAGONAL_NUM, WEATHER_FALLBACK, WEATHER_TERRAIN_PENALTY } from './constants.js';
import { treveJusquau } from './config.js';
import { combatModule, content, worldModule, type CombatModulePack } from './registry.js';
import { revealFog } from './fog.js';
import {
  applyBp,
  areAdjacent,
  facingOf,
  isDiagonal,
  isPassableIndex,
  rawTerrainCost,
  regionAt,
  sameCoord,
  terrainAt,
  cielSur,
} from './util.js';

/* ── Coût de terrain ────────────────────────────────────────────────────── */

/**
 * Coût en points de marche pour entrer dans `to` depuis `from`.
 * Les diagonales coûtent ×141/100. Retourne `Number.MAX_SAFE_INTEGER` si la
 * case est infranchissable.
 */
export function terrainCost(
  world: WorldMap,
  from: MapCoord,
  to: MapCoord,
  mods: SkillEffect[],
): number {
  if (to.col < 0 || to.row < 0 || to.col >= world.cols || to.row >= world.rows) {
    return Number.MAX_SAFE_INTEGER;
  }
  const index = to.row * world.cols + to.col;
  if (!isPassableIndex(world, index)) return Number.MAX_SAFE_INTEGER;

  let cost = rawTerrainCost(world, index);
  if (cost >= Number.MAX_SAFE_INTEGER) return Number.MAX_SAFE_INTEGER;

  const terrain = terrainAt(world, to.col, to.row);
  for (const m of mods) {
    if (m.kind === 'terrain_cost_bp' && m.terrain === terrain) {
      cost = applyBp(cost, m.bp);
    }
  }
  if (cost < 1) cost = 1;

  if (isDiagonal(from, to)) {
    cost = Math.trunc((cost * DIAGONAL_NUM) / DIAGONAL_DEN);
  }
  return cost;
}

/** Modificateurs météo, délégués au module monde s'il est branché. */
export function weatherMods(w: WeatherKind): {
  moveBp: number;
  visionBp: number;
  rangedBp: number;
  flyBp: number;
  flankBp: number;
} {
  return worldModule().weatherModifiers(w);
}

/**
 * Coût réellement payé pour un pas : terrain, compétences, puis météo.
 * C'est cette fonction — et elle seule — qui sert à la fois au calcul de
 * chemin et à l'exécution du déplacement, afin que l'aperçu ne mente jamais.
 */
export function stepCost(
  world: WorldMap,
  state: GameState,
  from: MapCoord,
  to: MapCoord,
  mods: SkillEffect[],
): number {
  const base = terrainCost(world, from, to, mods);
  if (base >= Number.MAX_SAFE_INTEGER) return base;
  const weather = cielSur(state, world, to);
  const w = weatherMods(weather);
  let cost = applyBp(base, w.moveBp);
  const penalty = WEATHER_TERRAIN_PENALTY[weather];
  if (penalty && terrainAt(world, to.col, to.row) === penalty.terrain) {
    cost = applyBp(cost, penalty.bp);
  }
  return cost < 1 ? 1 : cost;
}

/** Coût météo de repli, utilisé si aucun module monde n'est branché. */
export function fallbackWeatherModifiers(w: WeatherKind): {
  moveBp: number;
  visionBp: number;
  rangedBp: number;
  flyBp: number;
  flankBp: number;
} {
  return WEATHER_FALLBACK[w] ?? WEATHER_FALLBACK.eclaircie;
}

/* ── Occupation des cases ───────────────────────────────────────────────── */

export function objectIndexAt(world: WorldMap, at: MapCoord): number {
  if (at.col < 0 || at.row < 0 || at.col >= world.cols || at.row >= world.rows) return -1;
  const v = world.objectAt[at.row * world.cols + at.col];
  return v === 0 ? -1 : v - 1;
}

/**
 * Objet de la partie présent sur une case. On passe toujours par
 * `state.objects` : `world.objects` n'est que le gabarit initial immuable.
 */
export function objectAtCell(state: GameState, world: WorldMap, at: MapCoord): MapObject | null {
  const i = objectIndexAt(world, at);
  if (i < 0) return null;
  const template = world.objects[i];
  if (!template) return null;
  return state.objects[template.uid] ?? template;
}

export function townAtCell(state: GameState, at: MapCoord): TownState | null {
  for (const uid of Object.keys(state.towns)) {
    const t = state.towns[uid];
    if (sameCoord(t.at, at)) return t;
  }
  return null;
}

export function heroAtCell(state: GameState, at: MapCoord, except?: string): HeroInstance | null {
  for (const uid of Object.keys(state.heroes)) {
    if (uid === except) continue;
    const h = state.heroes[uid];
    if (h.downUntilTurn > state.turn) continue;
    if (sameCoord(h.at, at)) return h;
  }
  return null;
}

/**
 * Vrai si la case est bloquée par l'empreinte d'un objet (hors case d'entrée).
 * Un héros ne traverse pas une cité ni un chaos rocheux aménagé.
 */
export function isFootprintBlocked(state: GameState, world: WorldMap, at: MapCoord): boolean {
  const obj = objectAtCell(state, world, at);
  if (!obj) return false;
  if (sameCoord(obj.entrance, at)) return false;
  return obj.kind !== 'ressource' && obj.kind !== 'borne';
}

/** Deux héros de la même maison, debout et voisins : ils peuvent se passer troupes et trésors. */
export function peuventSEchanger(state: GameState, a: HeroInstance, b: HeroInstance): boolean {
  const debout = (h: HeroInstance): boolean => h.downUntilTurn <= state.turn;
  return a.uid !== b.uid && a.owner === b.owner && debout(a) && debout(b) && (areAdjacent(a.at, b.at) || sameCoord(a.at, b.at));
}

/* ── Exécution du déplacement ───────────────────────────────────────────── */

export interface MoveOutcome {
  events: GameEvent[];
  steps: MapCoord[];
  costSpent: number;
  /** Message français expliquant l'arrêt, ou `null` si le chemin est achevé. */
  stopped: string | null;
  combatStarted: boolean;
}

interface MoveContext {
  vision: number;
  mods: SkillEffect[];
}

function stacksOf(army: (ArmyStack | null)[]): (ArmyStack | null)[] {
  return army.slice();
}

function guardArmy(obj: MapObject): (ArmyStack | null)[] {
  const out: (ArmyStack | null)[] = [null, null, null, null, null, null, null];
  const guard = obj.guard ?? [];
  for (let i = 0; i < guard.length && i < 7; i++) out[i] = { ...guard[i] };
  return out;
}

function armyIsEmpty(army: (ArmyStack | null)[]): boolean {
  for (const s of army) if (s && s.count > 0) return false;
  return true;
}

/** Moral, fortune et effets d'un camp, avec ou sans capitaine. */
function etatDuCamp(state: GameState, h: HeroInstance | null, moral = 0): { humeur: { moral: number; fortune: number }; effets: SkillEffect[] } {
  const m = worldModule();
  const s = h ? m.heroStats(state, h) : null;
  return { humeur: { moral: s?.morale ?? moral, fortune: s?.fortune ?? 0 }, effets: m.effetsDeBataille?.(state, h) ?? [] };
}

function startCombatWith(
  state: GameState,
  world: WorldMap,
  hero: HeroInstance,
  defenseur: { hero: HeroInstance } | { garde: MapObject },
): GameEvent[] {
  const chef = 'hero' in defenseur ? defenseur.hero : null;
  const events = ouvrir(state, world, hero, {
    player: chef?.owner ?? null,
    hero: chef?.uid ?? null,
    town: null,
    army: 'hero' in defenseur ? stacksOf(defenseur.hero.army) : guardArmy(defenseur.garde),
    ...etatDuCamp(state, chef),
  });
  if ('garde' in defenseur && !sameCoord(defenseur.garde.entrance, hero.at)) state.combat!.garde = defenseur.garde.uid;
  return events;
}

/**
 * L'assaut d'une cité. Le visiteur en prend le commandement, garnison comprise ; ses murs, ses
 * tours et son moral comptent selon ce qui est bâti. Sans palissade, on se bat devant les portes.
 */
function assieger(state: GameState, world: WorldMap, hero: HeroInstance, town: TownState, chef: HeroInstance | null): GameEvent[] {
  const { defender, siege } = aLaDefense(state, town, chef);
  return ouvrir(state, world, hero, defender, siege);
}

/** Ce qu'un capitaine de place apporte à une garnison sans héros : un cinquième de coups et de cuir en plus. */
const CAPITAINE_DE_PLACE: readonly SkillEffect[] = [
  { kind: 'first_strike_bp', bp: 12000 },
  { kind: 'defense_bp', bp: 12000 },
];

type Defenseur = Parameters<CombatModulePack['startCombat']>[1]['defender'];

function aLaDefense(state: GameState, town: TownState, chef: HeroInstance | null): { defender: Defenseur; siege: boolean } {
  if (chef) rangerLaGarnison(chef, town);
  const fort = townFortification(town);
  const tenue = etatDuCamp(state, chef, moralDeLaPlace(town));
  /* La Loge du Capitaine : sans héros dans les murs, quelqu'un commande quand même. */
  if (!chef && aLePouvoir(state, town, 'capitaine_de_place')) tenue.effets = [...tenue.effets, ...CAPITAINE_DE_PLACE];
  return {
    defender: {
      player: town.owner,
      hero: chef?.uid ?? null,
      town: town.uid,
      army: stacksOf(chef ? chef.army : town.garrison),
      ...tenue,
      place: {
        ...fort,
        faction: town.faction,
        ...(aLePouvoir(state, town, 'porte_farges') ? { herse: true } : {}),
        ...(aLePouvoir(state, town, 'mur_de_racines') || aLePouvoir(state, town, 'porte_eau') ? { racines: true } : {}),
      },
    },
    siege: fort.walls > 0,
  };
}

/** Les routiers sont sous les murs, sans capitaine. Personne pour les tenir : ils entrent. */
export function lancerLAssaut(state: GameState, world: WorldMap, a: Assaut): GameEvent[] {
  const town = state.towns[a.cite]!;
  const chef = town.visitingHero ? (state.heroes[town.visitingHero] ?? null) : null;
  if (armyIsEmpty(town.garrison) && (!chef || armyIsEmpty(chef.army))) return piller(state, town);
  const { defender, siege } = aLaDefense(state, town, chef);
  const combat = combatModule().startCombat(state, {
    attacker: { player: a.solde, hero: null, army: a.armee, ...etatDuCamp(state, null) },
    defender,
    terrain: terrainAt(world, town.at.col, town.at.row),
    region: regionAt(world, town.at.col, town.at.row),
    siege,
  });
  combat.assaut = true;
  state.combat = combat;
  state.phase = 'combat';
  return [{ type: 'CombatStarted', combat: combat.id }];
}

function ouvrir(
  state: GameState,
  world: WorldMap,
  hero: HeroInstance,
  defender: Defenseur,
  siege = false,
): GameEvent[] {
  const combat = combatModule().startCombat(state, {
    attacker: { player: hero.owner, hero: hero.uid, army: stacksOf(hero.army), ...etatDuCamp(state, hero) },
    defender,
    terrain: terrainAt(world, hero.at.col, hero.at.row),
    region: regionAt(world, hero.at.col, hero.at.row),
    ciel: cielSur(state, world, hero.at),
    siege,
  });
  state.combat = combat;
  state.phase = 'combat';
  return [{ type: 'CombatStarted', combat: combat.id }];
}

/** « Les Loups des Brumes » : la troupe la plus nombreuse donne son nom à la compagnie. */
export function nomDeLaCompagnie(o: MapObject): string {
  const s = [...(o.guard ?? [])].sort((a, b) => b.count - a.count)[0];
  const d = s ? content().CREATURES[s.creature] : undefined;
  return d ? `Les ${d.namePlural}` : 'Ils';
}

/** La compagnie battue ou ralliée gardait ce sur quoi le héros se tient : il le prend. */
export function ramasserIci(state: GameState, world: WorldMap, hero: HeroInstance): GameEvent[] {
  if (!regles(state).aguets || hero.rencontre) return [];
  const ici = objectAtCell(state, world, hero.at);
  if (!ici || ici.spent || ici.guard?.length || !sameCoord(ici.entrance, hero.at) || ici.owner === hero.owner || ici.visitedBy?.includes(hero.owner)) return [];
  return worldModule().visitObject(state, world, hero, ici);
}

/** On tire l'épée contre la garde d'un lieu. */
export function affronterLaGarde(state: GameState, world: WorldMap, hero: HeroInstance, garde: MapObject): GameEvent[] {
  return startCombatWith(state, world, hero, { garde });
}

/**
 * Fait avancer le héros le long du chemin, case par case.
 *
 * `path[i]` est la case atteinte au pas `i`, `costs[i]` le coût pour y entrer.
 * Le héros s'arrête au premier obstacle, à la première rencontre, ou lorsqu'il
 * n'a plus assez de points de marche ; le reliquat de chemin est mémorisé.
 */
export function executeMove(
  state: GameState,
  world: WorldMap,
  hero: HeroInstance,
  path: MapCoord[],
  costs: number[],
  ctx: MoveContext,
): MoveOutcome {
  const events: GameEvent[] = [];
  const steps: MapCoord[] = [];
  let costSpent = 0;
  let stopped: string | null = null;
  /** arrêté par un obstacle, et non par la fatigue ou une rencontre : le joueur doit le savoir */
  let barre = false;
  let combatStarted = false;
  let rejoint: HeroInstance | null = null;
  let i = 0;
  /* on n'est attaqué que là où l'on a choisi d'aller : une compagnie découverte en route arrête la marche avant */
  const connues = aguets(world, state, hero);
  let guettees = connues;

  for (; i < path.length; i++) {
    const next = path[i];
    const cost = costs[i];
    const ici = next.row * world.cols + next.col;

    if (cost >= Number.MAX_SAFE_INTEGER) {
      stopped = 'Le chemin est coupé : la case suivante est infranchissable.';
      barre = true;
      break;
    }
    const blocker = heroAtCell(state, next, hero.uid);
    /* il venait voir un des siens : le dernier pas ne se fait pas, et ne se paie pas */
    if (steps.length > 0 && i === path.length - 1 && blocker && peuventSEchanger(state, hero, blocker)) {
      rejoint = blocker;
      i++;
      break;
    }
    if (hero.movement < cost) {
      stopped = 'Points de marche épuisés pour aujourd’hui.';
      break;
    }

    if (blocker && blocker.owner === hero.owner) {
      stopped = `${content().HEROES[blocker.def]?.name ?? 'Un de vos héros'} occupe le passage. Faites-lui faire un pas de côté d’abord.`;
      barre = true;
      break;
    }
    if (isFootprintBlocked(state, world, next) && !sameCoord(next, path[path.length - 1])) {
      stopped = 'Le chemin traverse une construction : contournez-la.';
      barre = true;
      break;
    }

    const place = townAtCell(state, next);
    if (place?.isCapital && place.owner && place.owner !== hero.owner && state.turn <= treveJusquau(state)) {
      stopped = `La Trêve de Dieu protège ${place.name} jusqu’au soir du jour ${treveJusquau(state)}. Le curé a été très clair.`;
      barre = true;
      break;
    }

    const veille = guettees.get(ici);
    /* qui va droit sur elle n'est pas surpris : la bataille l'attend au bout */
    const guet = veille && !sameCoord(veille.entrance, path[path.length - 1]) ? veille : undefined;
    if (guet && !blocker && (i < path.length - 1 || connues.get(ici) !== guet)) {
      stopped = `${nomDeLaCompagnie(guet)} guettent, et leur troupe vaut mieux que la vôtre. Un pas de plus, et c’est la bataille.`;
      barre = true;
      break;
    }

    // Le pas est payé, quelle que soit la suite.
    hero.movement -= cost;
    costSpent += cost;
    hero.facing = facingOf(hero.at, next);
    hero.at = { col: next.col, row: next.row };
    quitterCite(state, hero);
    steps.push({ col: next.col, row: next.row });

    const revealed = revealFog(state, world, hero.owner, hero.at, ctx.vision);
    if (revealed.length > 0) {
      events.push({ type: 'FogRevealed', player: hero.owner, cells: revealed });
      guettees = aguets(world, state, hero);
    }

    // ── Rencontres ────────────────────────────────────────────────────────
    /* le maître des lieux posté à sa porte la défend avec ses murs : le battre, c'est prendre la cité */
    if (blocker && blocker.owner !== hero.owner && blocker.inTown !== place?.uid && blocker.owner !== place?.owner) {
      events.push(...startCombatWith(state, world, hero, { hero: blocker }));
      combatStarted = true;
      stopped = `Rencontre avec un héros adverse.`;
      i++;
      break;
    }

    if (place) {
      stopped = null;
      i++;
      if (place.owner !== hero.owner) {
        const chef = blocker ?? (place.garrisonHero ? (state.heroes[place.garrisonHero] ?? null) : null);
        if (!armyIsEmpty(place.garrison) || (chef && !armyIsEmpty(chef.army))) {
          events.push(...assieger(state, world, hero, place, chef));
          combatStarted = true;
          stopped = `Siège de ${place.name}.`;
          break;
        }
        events.push(...captureTown(state, place, hero.owner));
      }
      events.push(...entrerEnCite(state, hero, place));
      break;
    }

    const obj = objectAtCell(state, world, next);
    /* elle garde ce qui l'entoure : on ramasse après l'avoir battue, pas avant */
    if (guet && !(obj?.guard?.length && sameCoord(obj.entrance, next))) {
      const parole = worldModule().parlementer?.(state, hero, guet) ?? { events: [], issue: 'combat' };
      events.push(...parole.events);
      if (parole.issue !== 'passe') {
        if (parole.issue === 'combat') events.push(...affronterLaGarde(state, world, hero, guet));
        combatStarted = parole.issue === 'combat';
        stopped = combatStarted ? `${nomDeLaCompagnie(guet)} fondent sur vous.` : null;
        i++;
        break;
      }
    }
    if (obj && sameCoord(obj.entrance, next)) {
      if (obj.guard && obj.guard.length > 0 && !armyIsEmpty(guardArmy(obj))) {
        const parole = worldModule().parlementer?.(state, hero, obj) ?? { events: [], issue: 'combat' };
        events.push(...parole.events);
        if (parole.issue !== 'passe') {
          if (parole.issue === 'combat') events.push(...affronterLaGarde(state, world, hero, obj));
          combatStarted = parole.issue === 'combat';
          stopped = combatStarted ? 'Une garde neutre barre le passage.' : null;
          i++;
          break;
        }
      }
      /* En chemin, on ne s'arrête que pour du neuf : un camp vidé, une doléance déjà lue ou un
         lieu à soi se longent sans cérémonie. Qui veut y retourner y va exprès. */
      const refus = obj.data.refus as Record<string, boolean> | undefined;
      const connu = obj.spent || obj.owner === hero.owner || (obj.visitedBy ?? []).includes(hero.owner) || refus?.[hero.owner] === true;
      if (connu && i < path.length - 1) continue;
      const visitEvents = worldModule().visitObject(state, world, hero, obj);
      events.push(...visitEvents);
      /* Une histoire se lit là où elle attend : sinon la marche continue, et le lieu payant d'après,
         voyant une réponse déjà due, se servirait dans la bourse sans demander. */
      if ((obj.kind !== 'ressource' && obj.kind !== 'borne' && obj.kind !== 'source') || hero.rencontre?.startsWith('aventure:')) {
        stopped = null;
        i++;
        break;
      }
    }
  }

  hero.path = i < path.length ? path.slice(i).map((c) => ({ col: c.col, row: c.row })) : null;

  if (steps.length > 0) {
    events.unshift({ type: 'HeroMoved', hero: hero.uid, path: steps, costSpent });
  }
  if (stopped && (barre || steps.length === 0)) {
    events.push({ type: 'HeroBlocked', hero: hero.uid, reason: stopped });
  }
  if (rejoint) events.push({ type: 'HeroesMet', hero: hero.uid, autre: rejoint.uid });
  return { events, steps, costSpent, stopped, combatStarted };
}

/** Terrain nommé sous un héros, utile aux modules de combat. */
export function terrainUnder(world: WorldMap, hero: HeroInstance): Terrain {
  return terrainAt(world, hero.at.col, hero.at.row);
}

/** Coût brut d'un terrain, exposé pour l'interface. */
export function baseTerrainCost(t: Terrain): number {
  return TERRAIN_COST[t];
}

export { areAdjacent };
