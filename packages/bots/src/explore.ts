/**
 * Où aller ? La question se pose à chaque pas, et la réponse tient en une division :
 * **ce que le lieu rapporte, moins ce qu'il coûte en hommes, par journée de marche**.
 *
 * Tout se compte en écus : un tas au cours du marché, un gisement sur deux semaines de
 * rente, une garde en expérience et en dépouilles, une perte au prix des recrues. Diviser
 * par le temps est ce qui fait ramasser le coffre d'à côté avant de courir au sceau du
 * bout du pays ; l'ancienne note soustrayait la distance, et le héros traversait la carte
 * les mains vides.
 *
 * Les distances sont exactes : une seule passe (`champDeMarche`) donne le coût vers toutes
 * les cases, bornée à ce que le brouillard du joueur montre.
 */
import { ARTIFACTS, CREATURES } from '@auvergne/content';
import {
  RESOURCE_VALUE,
  aDecouvrir,
  armySlotsFree,
  aguets,
  computePath,
  etageDe,
  questSatisfied,
  MORCEAUX_REQUIS,
  estGrandeQuete,
  morceauxLus,
  questTermsIfKnown,
  soireeDe,
  weekOf,
  weeklyUsesLeft,
  terrainAt,
  treveJusquau,
  visionOf,
  type ArmyStack,
  type GameState,
  type HeroInstance,
  type MapCoord,
  type MapObject,
  type PlayerId,
  type ResourceKey,
  type Terrain,
  type WorldMap,
  townFortification,
  type TownState,
  sermentEnCours,
  seuilDuSerment,
} from '@auvergne/engine';

import { armyPowerOf, considerEngagement, profileArmy, type ArmyProfile, type EngagementKind } from './army.js';
import { CARTE_DE_REGLAGE, bp, cells, grandPays, hautDuPays, sameCell, travelEstimate, type Perception } from './common.js';
import { plancherDeGarnison } from './evaluate.js';
import { meneLaCampagne } from './hero.js';
import type { BotProfile, ObjectiveKind } from './profiles.js';
import { champDuPays, type Ailleurs } from './passages.js';
import { compteDuSoir } from './soiree.js';
import type { HeroRole } from './strategy.js';

/* ── Cibles ──────────────────────────────────────────────────────────────── */

export type TargetKind =
  | 'butin' // ce qui se ramasse : tas, coffre, caravane, artefact, moulin
  | 'gisement'
  | 'demeure'
  | 'garde' // compagnie ou repaire : on y va pour l'expérience et le bagage
  | 'savoir' // école, sanctuaire, auberge, belvédère, borne…
  | 'sceau'
  | 'tresor'
  | 'bourg'
  | 'cite'
  | 'heros'
  | 'lisiere'
  | 'repli';

export interface Target {
  kind: TargetKind;
  at: MapCoord;
  /** identifiant du lieu visé, s'il y en a un */
  object: string | null;
  /** identifiant de la cité visée, s'il y en a une */
  town: string | null;
  /** identifiant du héros adverse visé, s'il y en a un */
  enemyHero: string | null;
  /** valeur nette attendue, en écus, pertes déduites */
  gain: number;
  /** puissance de la garde qui la défend */
  guard: number;
  /** coût de marche exact, en points */
  cost: number;
  /** la pierre levée à toucher d'abord, si le plus court passe par elle */
  via: MapCoord | null;
  /** journées de marche, arrondies vers le haut (0 = aujourd'hui) */
  days: number;
  /** note finale, entière : écus par journée */
  score: number;
}

/* ── Ce que vaut un lieu, en écus ────────────────────────────────────────── */

/** Un gisement vaut deux semaines de rente, moins si la partie s'achève. */
const JOURS_DE_RENTE = 14;
const ARTEFACT: Readonly<Record<string, number>> = { commun: 1200, rare: 2400, majeur: 4500, relique: 8000 };

/** Ce qui manque vaut plus cher : assis sur dix mille écus sans une barre de fer, on ne bâtit rien. */
function disetteBp(view: Perception, key: ResourceKey): number {
  const stock = view.self.resources[key] | 0;
  if (key === 'ecus') return stock >= 9000 ? 6000 : stock <= 2500 ? 13000 : 10000;
  if (stock <= 4) return 22000;
  if (stock <= 10) return 16000;
  if (stock <= 25) return 10000;
  return 6000;
}

function valeurRessource(view: Perception, key: string, amount: number): number {
  const k = key as ResourceKey;
  return bp(amount * (RESOURCE_VALUE[k] ?? 1), disetteBp(view, k));
}

const nombre = (o: MapObject, k: string, defaut = 0): number => (typeof o.data[k] === 'number' ? Math.trunc(o.data[k] as number) : defaut);
const sac = (o: MapObject, k: string): Record<string, unknown> => (o.data[k] && typeof o.data[k] === 'object' ? (o.data[k] as Record<string, unknown>) : {});

const valeurArtefact = (o: MapObject): number => ARTEFACT[ARTIFACTS[String(o.data.artifact ?? '')]?.rarity ?? String(o.data.rarity ?? 'commun')] ?? 1200;

/** Valeur brute d'un lieu pour ce héros aujourd'hui ; `null` s'il n'a plus rien à offrir. */
function valeurDuLieu(state: GameState, view: Perception, hero: HeroInstance, o: MapObject, joursRestants: number): { gain: number; kind: TargetKind } | null {
  if (o.spent) return null;
  const moi = view.player;
  const vu = (o.visitedBy ?? []).includes(moi);
  const bourse = view.self.resources.ecus | 0;
  const une = (gain: number): { gain: number; kind: TargetKind } | null => (vu ? null : { gain, kind: 'savoir' });
  switch (o.kind) {
    case 'ressource':
      return { gain: valeurRessource(view, String(o.data.resource ?? 'ecus'), nombre(o, 'amount')), kind: 'butin' };
    case 'coffre':
      return { gain: nombre(o, 'ecus', 1000), kind: 'butin' };
    case 'caravane':
      return { gain: valeurRessource(view, String(o.data.resource ?? 'ecus'), nombre(o, 'amount')) + nombre(o, 'ecus'), kind: 'butin' };
    case 'artefact':
      return { gain: valeurArtefact(o), kind: 'butin' };
    case 'moulin':
      return weeklyUsesLeft(state, `moulin.usage.${o.uid}`, 'roue', 1) > 0
        ? { gain: valeurRessource(view, String(o.data.resource ?? 'ecus'), nombre(o, 'amount', 250)), kind: 'butin' }
        : null;
    case 'mine': {
      if (o.owner === moi) return null;
      const key = String(o.data.resource ?? 'ecus');
      return { gain: valeurRessource(view, key, Math.max(1, nombre(o, 'amount', 1)) * Math.min(joursRestants, JOURS_DE_RENTE)), kind: 'gisement' };
    }
    case 'demeure': {
      const def = CREATURES[String(o.data.creature ?? '')];
      if (!def) return null;
      const stock = nombre(o, 'stock');
      const payables = Math.min(stock, Math.trunc(bourse / Math.max(1, def.cost.ecus ?? 1)));
      const enrole = payables > 0 && armySlotsFree(hero.army, def.id) ? payables * def.power : 0;
      const drapeau = o.owner === moi ? 0 : 250 + def.tier * 250;
      return enrole + drapeau > 0 ? { gain: Math.trunc((enrole * 6) / 10) + drapeau, kind: 'demeure' } : null;
    }
    case 'garde': {
      const b = sac(o, 'butin');
      return { gain: Number(b.ecus ?? 0) + (b.resource ? valeurRessource(view, String(b.resource), Number(b.amount ?? 0)) : 0), kind: 'garde' };
    }
    case 'banque':
      return { gain: nombre(o, 'ecus', 2000) + valeurRessource(view, String(o.data.resource ?? 'ecus'), nombre(o, 'amount')) + 500 + (o.data.artifact ? valeurArtefact(o) : 0), kind: 'garde' };
    case 'sceau':
      return o.owner === moi ? null : { gain: 6000, kind: 'sceau' };
    case 'maison_tresor':
      return o.owner === moi ? null : { gain: 14000 + primeDuSerment(state, moi, o.owner) + tresorQuiDecide(state, moi), kind: 'tresor' };
    case 'ecole': {
      const prix = nombre(o, 'prix', 1000);
      if (sac(o, 'eleves')[hero.uid] === true || bourse < prix + 1500) return null;
      return { gain: 2200 - prix, kind: 'savoir' };
    }
    case 'marche_noir':
      return bourse >= nombre(o, 'prix', 2500) + 3000 ? { gain: 1500, kind: 'savoir' } : null;
    case 'cartographe':
      return sac(o, 'clients')[moi] === true || bourse < nombre(o, 'prix', 1000) + 3000 ? null : { gain: 700, kind: 'savoir' };
    case 'quete': {
      /* Les grandes quêtes : la Couronne attend le clan qui aura vu les trois rochers, et le
         chêne ne vaut le détour qu'avec la carte complète et un trou encore plein. */
      if (estGrandeQuete(o)) {
        if (typeof o.data.rocher === 'number') return sac(o, 'lecteurs')[moi] === true ? null : { gain: 4500, kind: 'savoir' };
        const complet = morceauxLus(state, moi) >= MORCEAUX_REQUIS;
        return complet && typeof o.data.vide !== 'string' ? { gain: 20000, kind: 'tresor' } : null;
      }
      const honore = sac(o, 'quete').honore;
      if (Array.isArray(honore) && honore.includes(moi)) return null;
      /* Une doléance connue ne vaut le détour que si l'on peut y répondre. */
      const termes = questTermsIfKnown(o);
      if (termes && vu) return questSatisfied(state, hero, termes) ? { gain: 1800, kind: 'savoir' } : null;
      return une(700);
    }
    case 'sanctuaire':
      return une(900);
    case 'belvedere':
      return une(700);
    case 'auberge':
      return une(350);
    case 'borne':
      return une(300);
    case 'obelisque':
      /* Chaque montjoie rapproche du Trésor de Cervières. */
      return sac(o, 'lecteurs')[moi] === true ? null : { gain: 900 + 300 * Math.min(MORCEAUX_REQUIS, morceauxLus(state, moi)), kind: 'savoir' };
    case 'monolithe':
      /* Une pierre inconnue mène quelque part ; une fois sa jumelle connue, elle n'est plus qu'un chemin. */
      return une(o.data.portail === true ? 5000 : 1100);
    case 'temple':
      return (hero.benedictions ?? []).some((b) => b.source === o.uid && b.jusquau >= state.turn) ? null : { gain: 180, kind: 'savoir' };
    default:
      return null;
  }
}

/**
 * Le serment du comté : reprendre une cité à qui va gagner vaut chaque matin davantage, et la cité qui fait basculer
 * le pays vaut plus que les autres. Le compte des cités est public, le lire n'est pas tricher.
 */
function primeDuSerment(state: GameState, moi: PlayerId, a: PlayerId | null): number {
  const seuil = seuilDuSerment(state);
  if (!seuil) return 0;
  const serment = sermentEnCours(state);
  if (serment && serment.player !== moi) return a === serment.player ? 14000 + Math.max(0, 14 - serment.reste) * 1500 : 0;
  const manque = seuil.cites - (state.players[moi]?.towns.length ?? 0);
  return manque > 0 && manque <= 3 ? (4 - manque) * 3000 : 0;
}

/** La Maison du Trésor emporte la partie quand on tient déjà presque assez de cités pour elle. */
function tresorQuiDecide(state: GameState, moi: PlayerId): number {
  const seuil = seuilDuSerment(state);
  const n = state.players[moi]?.towns.length ?? 0;
  return seuil && n >= seuil.avecTresor - 1 && n < seuil.cites ? 16000 : 0;
}

/** L'expérience d'une victoire et ses dépouilles, en écus : la moitié de la puissance abattue, plus un huitième. */
const prixDeVictoire = (garde: number, tete: boolean): number => Math.trunc((garde * (tete ? 45 : 25)) / 100);

/* ── Pondération par objectif ────────────────────────────────────────────── */

function primeBp(kind: TargetKind, objective: ObjectiveKind, role: HeroRole): number {
  if (role === 'eclaireur') return kind === 'lisiere' ? 22000 : kind === 'butin' || kind === 'savoir' ? 12000 : 7000;
  /* Le pillard ne vient que pour les gisements ; ce qu'il ne cite pas ne l'intéresse pas. */
  if (role === 'pillard') return kind === 'gisement' ? 20000 : kind === 'butin' ? 8000 : kind === 'lisiere' ? 10000 : kind === 'heros' ? 6000 : 0;
  if (role === 'ramasseur') return kind === 'butin' || kind === 'gisement' ? 13000 : 9000;
  switch (objective) {
    case 'sceaux':
      return kind === 'sceau' ? 20000 : 10000;
    case 'tresor':
      return kind === 'tresor' ? 24000 : 10000;
    case 'expansion':
      return kind === 'gisement' || kind === 'bourg' ? 15000 : 10000;
    case 'harcelement':
      return kind === 'heros' || kind === 'cite' ? 18000 : 10000;
    /* La conquête marche sur les cités ; elle ramasse ce qui est sur la route, rien de plus. */
    case 'conquete':
      return kind === 'cite' ? 30000 : kind === 'heros' || kind === 'repli' ? 13000 : 6000;
    case 'defense':
      return kind === 'repli' ? 30000 : kind === 'heros' ? 14000 : 7000;
    default:
      return 10000;
  }
}

/* ── Classement ──────────────────────────────────────────────────────────── */

export interface RankOptions {
  /** ce qu'on a déjà mesuré de l'autre côté des pierres levées, ce tour-ci */
  ailleurs?: Ailleurs;
  objective: ObjectiveKind;
  role?: HeroRole;
  /** semaines de partie, pour capitaliser la valeur des gisements */
  maxWeeks: number;
  /** cases déjà réservées par un autre héros ce tour-ci, ou refusées par le moteur */
  claimed: ReadonlySet<string>;
  /** le voisin que ce capitaine va piller */
  proie?: PlayerId | null;
}

/** En route vers sa proie, un pillard ne se baisse que pour ce qui traîne à moins de ces points de marche. */
const AU_BORD_DU_CHEMIN = 400;
/** Il descend la route jusqu'à cette distance de la capitale visée… */
const EN_VUE_DES_MURS = 6;
/** … furète dans ce rayon-ci… */
const FAUBOURGS = 12;
/** … et va chercher jusque-là une mine qu'il connaît. */
const CHEZ_LA_PROIE = 24;
/** Jours pendant lesquels il ne revient pas à une mine qui a changé de main. */
const REPIT = 7;

/** L'armée avec laquelle on cherche fortune sous terre : ses premières gardes en valent la moitié. */
const FORCE_D_EN_BAS = 20000;

/** Temps perdu à chaque arrêt, en points de marche : évite de courir après trois sous. */
const ARRET = 350;

/** Celui qui mènera la défense de la place : le visiteur, avec la garnison derrière lui. */
function capitaineDe(state: GameState, town: TownState): HeroInstance | null {
  const uid = town.visitingHero ?? town.garrisonHero;
  const h = uid ? state.heroes[uid] : undefined;
  return h && h.owner === town.owner && h.inTown === town.uid ? h : null;
}

/** Rayon d'action de la tête autour de sa capitale, à l'échelle du pays (0 = sans borne). */
export const laisseSur = (world: Pick<WorldMap, 'rows' | 'dessous'>, profile: BotProfile): number => Math.round((profile.explore.leash * hautDuPays(world)) / CARTE_DE_REGLAGE.rows);

export function rankTargets(
  state: GameState,
  world: WorldMap,
  view: Perception,
  profile: BotProfile,
  hero: HeroInstance,
  options: RankOptions,
): Target[] {
  const fog = view.self.fog;
  const pays = champDuPays(state, world, hero, options.ailleurs);
  const champ = pays.cout;
  const role = options.role ?? 'tete';
  const tete = role === 'tete';
  const pille = role === 'pillard';
  /* La capitale de la proie est connue de tous, et la route qui y mène se trace d'un doigt pour un joueur aussi : il y marche sans détour. */
  const la = pille ? view.enemyTowns.find((t) => t.town.owner === options.proie && t.town.isCapital)?.town.at : undefined;
  const reste = la ? cells(hero.at, la) : 0;
  const nous = armyPowerOf(hero.army);
  /** Le portrait de notre armée, un par sol : on y revient pour chaque cible. */
  const profils = new Map<Terrain, ArmyProfile>();
  const perDay = Math.max(1, hero.movementMax);
  const compte = compteDuSoir(state);
  /* La grande carte se joue souvent au-delà du terme prévu : une mine y vaut toujours deux semaines de rente. */
  const joursRestants = compte ? compte.delai : Math.max(grandPays(world) ? 14 : 7, options.maxWeeks * 7 - state.turn);
  const foyer = view.capital ? view.capital.at : hero.at;
  const laisse = tete ? laisseSur(world, profile) : 0;
  /* La Trêve tient les capitales fermées ; dans une soirée, on se met en route pour le matin où elle tombe. */
  const fermees = treveJusquau(state);
  const guettees = aguets(world, state, hero, fog);
  const out: Target[] = [];

  /** Journées de marche en millièmes : la journée en cours est déjà payée, les suivantes non. */
  const noter = (
    t: Omit<Target, 'days' | 'score' | 'cost' | 'guard' | 'via'>,
    garde: readonly (ArmyStack | null)[] | null,
    engagement: EngagementKind,
    gardeSupposee = 0,
    place: TownState | null = null,
  ): void => {
    if (options.claimed.has(`${t.at.col},${t.at.row}`) || sameCell(t.at, hero.at)) return;
    if (la && cells(t.at, la) > (t.kind === 'gisement' ? CHEZ_LA_PROIE : FAUBOURGS) && champ[t.at.row * world.cols + t.at.col]! > AU_BORD_DU_CHEMIN) return;
    let cout = champ[t.at.row * world.cols + t.at.col];
    /* Hors de portée du champ connu : une capitale publique au bout du brouillard s'estime. */
    if (cout < 0) {
      if (t.kind !== 'cite' && t.kind !== 'bourg') return;
      cout = Math.trunc((travelEstimate(state, world, view.player, hero.at, t.at) * 13) / 10);
    }
    /* un lieu guetté se paie d'une bataille ; deux d'affilée, c'est trop */
    const guet = guettees.get(t.at.row * world.cols + t.at.col);
    if (guet && !place && !t.enemyHero) {
      if (garde || gardeSupposee > 0) return;
      garde = guet.guard!;
      engagement = 'garde';
    }
    const libre = t.kind === 'repli' || t.kind === 'cite' || t.kind === 'heros';
    /* sous terre, c'est la descente qui est loin ou près de chez soi ; celui qui est déjà en bas y reste tant qu'il y a de quoi */
    const porte = etageDe(world, t.at) === etageDe(world, foyer) ? t.at : etageDe(world, hero.at) === etageDe(world, t.at) ? foyer : (pays.par(t.at.row * world.cols + t.at.col) ?? foyer);
    if (laisse > 0 && !libre && cells(porte, foyer) > laisse) return;

    let gain = t.gain;
    let guard = gardeSupposee;
    if (garde) guard = armyPowerOf(garde);
    if (guard > 0) {
      const terrain = terrainAt(world, t.at.col, t.at.row);
      const lieu = { regles: state.regles, terrain };
      const profil = profils.get(terrain) ?? profileArmy(hero.army, hero, lieu);
      profils.set(terrain, profil);
      const defenseur = garde
        ? profileArmy(garde, t.enemyHero ? state.heroes[t.enemyHero] : place ? capitaineDe(state, place) : null, lieu)
        : { hp: Math.trunc(guard / 18), rawDamage: Math.trunc(guard / 26), attack: 10, defense: 10, initiative: 10, shooterBp: 0, power: guard, stacks: 1 };
      const walls = place ? townFortification(place).walls : 0;
      const verdict = considerEngagement(profil, defenseur, engagement, profile, { siege: walls > 0, walls });
      if (!verdict.go) return;
      gain += prixDeVictoire(guard, tete) - bp(bp(nous, verdict.lossBp), profile.explore.riskBp);
    }
    if (gain <= 0) return;
    const jours = cout <= hero.movement ? 0 : 1 + Math.trunc((cout - hero.movement) / perDay);
    if (compte && jours > compte.delai) return;
    if (place?.isCapital && place.owner && state.turn + jours <= fermees) return;
    const net = bp(gain, primeBp(t.kind, options.objective, role));
    if (pille && net <= 0) return;
    out.push({ ...t, via: pays.par(t.at.row * world.cols + t.at.col), gain, guard, cost: cout, days: jours, score: Math.trunc((net * perDay) / (cout + ARRET)) });
  };

  for (const { obj } of view.places) {
    if (pille && obj.kind === 'mine' && obj.owner !== null && (obj.owner !== options.proie || state.turn - nombre(obj, 'volee', -REPIT) < REPIT)) continue;
    const v = valeurDuLieu(state, view, hero, obj, joursRestants);
    if (!v) continue;
    if (compte) v.gain = bp(v.gain, compte.butinBp) + (obj.owner === view.player ? 0 : compte.lieu(obj));
    const garde = obj.guard && obj.guard.length > 0 ? obj.guard : null;
    /* Une compagnie sans bagage paie encore en expérience : zéro écu n'est pas zéro raison. */
    noter({ kind: v.kind, at: obj.entrance, object: obj.uid, town: null, enemyHero: null, gain: v.gain }, garde, v.kind === 'sceau' || v.kind === 'tresor' ? 'sceau' : 'garde');
  }

  const semaine = weekOf(state.turn);
  for (const { town, fresh } of view.neutralTowns) {
    const garde = fresh ? town.garrison : null;
    noter(
      { kind: 'bourg', at: town.at, object: null, town: town.uid, enemyHero: null, gain: (town.isCapital ? 14000 : 6000) + town.built.length * 300 + (compte?.cite(town) ?? 0) + primeDuSerment(state, view.player, null) },
      garde,
      'siege',
      garde ? 0 : town.isCapital ? 7800 : 5700,
      town,
    );
  }

  const humain = (p: TownState['owner']): boolean => p !== null && state.players[p]?.kind === 'humain';
  for (const { town, fresh } of view.enemyTowns) {
    if (town.isCapital && ((!compte && state.turn <= fermees) || (humain(town.owner) && semaine < profile.strategy.clemence.capitale))) continue;
    const capitaine = capitaineDe(state, town);
    const garde = fresh ? [...town.garrison, ...(capitaine ? capitaine.army : [])] : null;
    /* La dernière cité adverse vaut la partie : la curée grossit à mesure qu'elles tombent. */
    const curee = Math.max(0, 4 - view.enemyTowns.length) * 8000;
    noter(
      { kind: 'cite', at: town.at, object: null, town: town.uid, enemyHero: null, gain: (town.isCapital ? 18000 : 9000) + curee + (compte?.cite(town) ?? 0) + primeDuSerment(state, view.player, town.owner) },
      garde,
      'siege',
      garde ? 0 : estimateGarrison(state, town.isCapital, semaine),
      town,
    );
  }

  for (const ennemi of view.enemyHeroes) {
    /* Un héros logé en cité se bat derrière ses murs : c'est la cité qu'on vise. */
    if (ennemi.inTown) continue;
    /* On laisse un débutant apprendre à marcher, sauf s'il vient rôder sous nos murs. */
    if (humain(ennemi.owner) && semaine < profile.strategy.clemence.heros && !view.towns.some((t) => cells(t.at, ennemi.at) <= 12)) continue;
    noter({ kind: 'heros', at: ennemi.at, object: null, town: null, enemyHero: ennemi.uid, gain: (armyPowerOf(ennemi.army) > 400 ? 2500 : 500) + ennemi.level * 200 + Math.trunc(armyPowerOf(ennemi.army) / 3) + (compte?.duel ?? 0) }, ennemi.army, 'duel');
  }

  /* Rentrer chercher les renforts est une cible comme une autre : elle vaut ce qui attend. */
  for (const town of view.towns) {
    if (!tete && !meneLaCampagne(view, hero, town)) continue;
    const attend = armyPowerOf(town.garrison) - plancherDeGarnison(state, view, profile, town);
    if (attend < Math.max(600, bp(nous, 2500))) continue;
    noter({ kind: 'repli', at: town.at, object: null, town: town.uid, enemyHero: null, gain: bp(attend, 13000) }, null, 'garde');
  }

  /* Explorer vaut ce qu'on découvrirait vraiment de là : une crête qui bouche la vue ne vaut rien. */
  const vue = visionOf(state, hero.uid);
  for (const at of view.frontier) {
    if (la && cells(at, la) > FAUBOURGS) continue;
    const cout = champ[at.row * world.cols + at.col];
    if (cout < 0 || cout > hero.movement + 2 * perDay) continue;
    const cases = aDecouvrir(world, fog, at, vue);
    if (cases < 5) continue;
    /* sous terre on voit moins loin, mais chaque salle paie : qui a de quoi battre ses gardes a tout intérêt à pousser la porte */
    const flair = etageDe(world, at) === 0 ? 1 : nous >= FORCE_D_EN_BAS ? 5 : 1;
    noter({ kind: 'lisiere', at, object: null, town: null, enemyHero: null, gain: flair * bp(Math.min(cases, 150) * (4 + Math.trunc(profile.explore.fogBonus / 40)), compte?.butinBp ?? 10000) }, null, 'garde');
  }

  /* Rien à prendre ni à fouiller d'ici : il descend la route. */
  if (la && reste > EN_VUE_DES_MURS) {
    const route = computePath(world, state, hero, la);
    let cout = 0;
    let pas = -1;
    for (let i = 0; route && i < route.path.length && cout + route.costs[i]! <= hero.movement && cells(route.path[i]!, la) >= EN_VUE_DES_MURS; i++) {
      cout += route.costs[i]!;
      pas = i;
    }
    if (route && pas >= 0) out.push({ kind: 'lisiere', at: route.path[pas]!, object: null, town: null, enemyHero: null, via: null, gain: 0, guard: 0, cost: cout, days: 0, score: 0 });
  }

  out.sort((a, b) => b.score - a.score || a.at.row - b.at.row || a.at.col - b.at.col);
  return out.slice(0, 24);
}

/** Garnison supposée d'une cité hors de vue : on ne triche pas, on compte les semaines. */
function estimateGarrison(state: GameState, capital: boolean, semaine = weekOf(state.turn)): number {
  /* Une soirée commence avec des murs garnis : les croire vides, c'est traverser le pays la première semaine pour rien. */
  if (capital && soireeDe(state)) return 5800 + 500 * state.turn;
  return (capital ? 3800 : 1500) * semaine;
}

/** Case de repli : la cité amie la plus proche. */
export function fallbackHome(state: GameState, world: WorldMap, view: Perception, hero: HeroInstance, ailleurs?: Ailleurs): MapCoord | null {
  let best: MapCoord | null = null;
  let bestCost = Number.POSITIVE_INFINITY;
  const pays = view.towns.length ? champDuPays(state, world, hero, ailleurs) : null;
  for (const town of view.towns) {
    const i = town.at.row * world.cols + town.at.col;
    const marche = pays!.cout[i]!;
    const cost = marche >= 0 ? marche : travelEstimate(state, world, view.player, hero.at, town.at);
    if (cost < bestCost) {
      bestCost = cost;
      best = pays!.par(i) ?? town.at;
    }
  }
  return best;
}
