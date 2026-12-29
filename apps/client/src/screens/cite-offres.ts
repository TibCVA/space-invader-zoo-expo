/**
 * CE QU'ON PEUT BÂTIR ET RECRUTER DANS UNE CITÉ — les décisions, sans l'écran.
 *
 * **Pourquoi ce fichier existe.** Mesuré aujourd'hui : le moteur accepte vingt
 * commandes, le client n'en émettait que quatre — `MoveHero`, `CombatAction`,
 * `AutoResolveCombat` et `EndTurn`. Ni `BuildInTown`, ni `RecruitCreatures`.
 * On pouvait donc marcher, se battre et rendre la main, mais **jamais faire
 * grandir quoi que ce soit** : pas un bâtiment, pas une recrue. Une partie de
 * HMM3 sans croissance n'est pas une partie, c'est une promenade.
 *
 * Tout ce qui suit est une fonction PURE, et c'est délibéré. Le dépôt éprouve
 * la logique en environnement `node` — pas de jsdom, pas de rendu React. Les
 * décisions vivent donc ici et sont tenues par des tests ; `cite-commandes.tsx`
 * ne fait que les mettre en page. Les deux noms diffèrent exprès : un
 * `cite-commandes.ts` à côté d'un `cite-commandes.tsx` fait résoudre
 * `./cite-commandes.js` vers le mauvais des deux, sans le moindre avertissement.
 *
 * Aucune règle n'est réécrite : les possibilités, les coûts et les refus
 * viennent de `canBuild`, `buildCost`, `canRecruit` et `prixDeLaRecrue`. Le moteur
 * rend déjà ses refus en français — « Une seule construction par cité et par
 * jour », « Il faut d'abord bâtir le Fort » —, et les recopier ici les ferait
 * mentir le jour où une règle change.
 */

import {
  HERO_HIRE_COST,
  HERO_LIMIT,
  buildCost,
  canBuild,
  canRecruit,
  canUpgrade,
  countInTown,
  creatureDef,
  drawTavernOffers,
  marketBp,
  prixDeLaRecrue,
  reserveDe,
  tradeOutcome,
  upgradeUnitCost,
  upgradesOf,
} from '@auvergne/engine';
import type {
  BuildingId,
  CreatureId,
  GameState,
  HeroId,
  HeroUid,
  PlayerId,
  ResourceKey,
  Resources,
  TownState,
} from '@auvergne/engine';
import { BUILDINGS, CREATURES, HEROES } from '@auvergne/content';
import { DEFENSES, placeDe } from '../cite/plan.js';

/** Un bâtiment proposé au chantier, avec son coût et, s'il est refusé, pourquoi. */
export interface OffreBatiment {
  readonly id: BuildingId;
  readonly nom: string;
  readonly description: string;
  readonly cout: Partial<Resources>;
  readonly possible: boolean;
  /** Phrase du moteur quand ce n'est pas possible. */
  readonly refus: string | null;
}

/** Une créature proposée au recrutement cette semaine. */
export interface OffreRecrue {
  /** Celle qu'on lève : montée en grade dès que l'ouvrage est debout. */
  readonly id: CreatureId;
  /** La même sans la promotion, moins chère ; nul tant que l'ouvrage manque. */
  readonly simple: { readonly id: CreatureId; readonly nomPluriel: string; readonly coutUnitaire: Partial<Resources>; readonly abordables: number } | null;
  readonly nom: string;
  readonly nomPluriel: string;
  readonly rang: number;
  /** Portée disponible à la cité. */
  readonly disponibles: number;
  /** Coût d'UNE recrue. */
  readonly coutUnitaire: Partial<Resources>;
  /** Combien la bourse permet d'en prendre, plafonné par la disponibilité. */
  readonly abordables: number;
  /**
   * La demeure qui loge cette créature — « ni où elles sont », disait le
   * propriétaire. Sans ce nom, la liste des recrues est une liste d'espèces
   * flottantes : on ne sait pas quel bâtiment on a levé pour les obtenir, ni
   * lequel lever pour obtenir les suivantes.
   */
  readonly demeure: string | null;
  /**
   * Ce qu'on achète, en quatre nombres. Ce sont ceux que HMM3 met en avant au
   * moment de recruter : ce que la pile encaisse, ce qu'elle rend, et à quelle
   * vitesse elle traverse le champ.
   */
  readonly vie: number;
  readonly attaque: number;
  readonly defense: number;
  readonly vitesse: number;
  readonly degats: { readonly min: number; readonly max: number };
}

/**
 * Le bâtiment qui loge une créature donnée.
 *
 * On interroge les octrois (`grants`) des bâtiments plutôt qu'une table
 * parallèle : c'est la même source que celle dont le moteur se sert pour
 * remplir `town.available`, et une table recopiée finirait par mentir.
 */
export function demeureDe(creature: CreatureId): string | null {
  for (const def of Object.values(BUILDINGS)) {
    for (const octroi of def.grants) {
      if (octroi.kind === 'dwelling' && octroi.creature === creature) return def.name;
    }
  }
  return null;
}

/**
 * Les bâtiments à montrer dans l'onglet « Bâtir ».
 *
 * On écarte ce qui est déjà levé et ce qui n'appartient pas à l'architecture
 * de la cité — deux cas où l'entrée serait un rebut permanent. On GARDE en
 * revanche ce qui est refusé faute d'argent ou de prérequis : c'est ce qui dit
 * au joueur vers quoi épargner, et c'est exactement ce que montre HMM3.
 *
 * L'ordre place devant ce qui est faisable tout de suite, puis le moins cher —
 * en écus, la ressource que l'on compare le plus vite.
 */
export function offresBatiments(game: GameState, town: TownState): OffreBatiment[] {
  const offres: OffreBatiment[] = [];
  for (const def of Object.values(BUILDINGS)) {
    if (town.built.includes(def.id)) continue;
    if (def.faction !== 'commun' && def.faction !== town.faction) continue;
    const verdict = canBuild(game, town, def.id);
    offres.push({
      id: def.id,
      nom: def.name,
      description: def.description,
      cout: buildCost(game, town, def.id),
      possible: verdict.ok,
      refus: verdict.ok ? null : (verdict.reason ?? 'Impossible pour l’instant.'),
    });
  }
  offres.sort((a, b) => {
    if (a.possible !== b.possible) return a.possible ? -1 : 1;
    return (a.cout.ecus ?? 0) - (b.cout.ecus ?? 0);
  });
  return offres;
}

/** Un emplacement de la cité et la prochaine marche à y gravir. */
export interface Lignee {
  /** emplacement : `hotel`, `guilde`, `demeure_3`, `defense`, ou l'ouvrage lui-même */
  readonly clef: string;
  /** ouvrages déjà levés sur cet emplacement, et combien il en compte en tout */
  readonly faits: number;
  readonly total: number;
  /** le dernier levé, celui qu'on voit dans la cité */
  readonly debout: BuildingId | null;
  /** le suivant, ou rien si la lignée est achevée */
  readonly suite: OffreBatiment | null;
}

const rangDeLignee = (id: BuildingId): number => {
  const d = DEFENSES.indexOf(id);
  if (d >= 0) return d;
  if (/_capitole$/.test(id)) return 9;
  if (/_amelioration_/.test(id)) return 5;
  return Number(id.match(/^(?:hotel_ville|guilde)_(\d)$/)?.[1] ?? 0);
};

/**
 * Ce que montre l'écran « Bâtir » : une case par emplacement, et sur chaque
 * case la seule marche qui compte, la prochaine. Trente-huit ouvrages en liste
 * demandaient de défiler ; une vingtaine de cases tiennent sous les yeux.
 */
export function lignees(game: GameState, town: TownState): Lignee[] {
  const cases = new Map<string, BuildingId[]>();
  for (const def of Object.values(BUILDINGS)) {
    if (def.faction !== 'commun' && def.faction !== town.faction) continue;
    const clef = placeDe(def.id) ?? 'defense';
    cases.set(clef, [...(cases.get(clef) ?? []), def.id]);
  }
  const offres = new Map(offresBatiments(game, town).map((o) => [o.id, o]));
  return [...cases].map(([clef, ids]) => {
    ids.sort((a, b) => rangDeLignee(a) - rangDeLignee(b));
    const suite = ids.find((id) => !town.built.includes(id));
    return {
      clef,
      faits: ids.filter((id) => town.built.includes(id)).length,
      total: ids.length,
      debout: [...ids].reverse().find((id) => town.built.includes(id)) ?? null,
      suite: suite ? (offres.get(suite) ?? null) : null,
    };
  });
}

/**
 * L'ouvrage qu'on propose d'office. Dans l'ordre où un joueur aguerri bâtit :
 * d'abord ce qui paie, puis une demeure neuve (la plus haute), puis le reste.
 */
export function conseilDeChantier(l: readonly Lignee[]): OffreBatiment | null {
  const note = (o: OffreBatiment): number => {
    const g = BUILDINGS[o.id]?.grants ?? [];
    if (/^hotel_ville|_capitole$/.test(o.id)) return 100;
    const d = g.find((x) => x.kind === 'dwelling');
    if (d?.kind === 'dwelling') return 50 + (CREATURES[d.creature]?.tier ?? 0);
    if (g.some((x) => x.kind === 'income')) return 45;
    if (g.some((x) => x.kind === 'growth_bp')) return 40;
    if (g.some((x) => x.kind === 'upgrade')) return 30;
    return 10;
  };
  return l.flatMap((x) => (x.suite?.possible ? [x.suite] : [])).sort((a, b) => note(b) - note(a))[0] ?? null;
}

/**
 * Combien de recrues la bourse permet de prendre.
 *
 * On ne divise pas la bourse par le coût unitaire : une créature peut coûter
 * plusieurs ressources à la fois, et c'est la plus contraignante qui décide.
 * On demande donc au moteur, par bissection, le plus grand nombre qu'il
 * accepte. C'est quelques appels de plus et aucune règle dupliquée — le jour
 * où une remise de héros s'applique au recrutement, ce compte la suivra sans
 * qu'on y touche.
 */
export function recruesAbordables(
  game: GameState,
  town: TownState,
  creature: CreatureId,
): number {
  const plafond = town.available[reserveDe(town, creature)] ?? 0;
  if (plafond <= 0) return 0;
  if (canRecruit(game, town, creature, plafond).ok) return plafond;

  let bas = 0;
  let haut = plafond;
  while (bas + 1 < haut) {
    const milieu = Math.floor((bas + haut) / 2);
    if (canRecruit(game, town, creature, milieu).ok) bas = milieu;
    else haut = milieu;
  }
  return bas;
}

/**
 * Les créatures à montrer dans l'onglet « Recruter ».
 *
 * On montre toute demeure levée, **y compris quand la portée de la semaine est
 * épuisée** : une ligne à zéro dit « cette demeure existe, elle rendra lundi »,
 * là où une ligne absente laisse croire qu'on ne l'a jamais bâtie.
 *
 * L'ouvrage d'amélioration debout, la recrue proposée est déjà montée en grade ; `simple` garde l'autre choix.
 */
export function offresRecrues(game: GameState, town: TownState): OffreRecrue[] {
  const offres: OffreRecrue[] = [];
  const grades = upgradesOf(town);
  for (const reserve of Object.keys(town.available) as CreatureId[]) {
    if (!CREATURES[reserve]) continue;
    const id = grades.get(reserve) ?? reserve;
    const def = creatureDef(id, game);
    offres.push({
      id,
      simple: id === reserve ? null : { id: reserve, nomPluriel: CREATURES[reserve].namePlural, coutUnitaire: prixDeLaRecrue(town, reserve, 1), abordables: recruesAbordables(game, town, reserve) },
      nom: def.name,
      nomPluriel: def.namePlural,
      rang: def.tier,
      disponibles: town.available[reserve] ?? 0,
      coutUnitaire: prixDeLaRecrue(town, id, 1),
      abordables: recruesAbordables(game, town, id),
      demeure: demeureDe(reserve),
      vie: def.hp,
      attaque: def.attack,
      defense: def.defense,
      vitesse: def.speed,
      degats: { min: def.dmgMin, max: def.dmgMax },
    });
  }
  offres.sort((a, b) => a.rang - b.rang);
  return offres;
}

/**
 * Ce que lève « Tout recruter », avec la note à payer : du rang le plus haut
 * au plus bas, autant que la bourse suit. Les recrues qui manquent d'argent
 * attendent, les autres partent tout de suite.
 */
export function panierRecrues(game: GameState, town: TownState): { leves: { id: CreatureId; compte: number }[]; cout: Partial<Resources> } {
  const reste: Partial<Resources> = { ...(town.owner ? game.players[town.owner]?.resources : {}) };
  const leves: { id: CreatureId; compte: number }[] = [];
  const cout: Partial<Resources> = {};
  for (const o of [...offresRecrues(game, town)].sort((a, b) => b.rang - a.rang)) {
    const prix = Object.entries(o.coutUnitaire).filter(([, v]) => v) as [keyof Resources, number][];
    const compte = Math.min(o.abordables, ...prix.map(([c, v]) => Math.floor((reste[c] ?? 0) / v)));
    if (compte <= 0) continue;
    leves.push({ id: o.id, compte });
    for (const [c, v] of prix) {
      reste[c] = (reste[c] ?? 0) - v * compte;
      cout[c] = (cout[c] ?? 0) + v * compte;
    }
  }
  return { leves, cout };
}

/**
 * Où vont les recrues : au héros présent, sinon à la garnison.
 *
 * Le geste de HMM3, et le seul qui évite au joueur un aller-retour : on
 * recrute pour partir en campagne, pas pour laisser les hommes derrière. Un
 * héros en visite compte autant qu'un héros en garnison — les deux sont dans
 * la cité.
 */
export function destinataireRecrues(town: TownState): HeroUid | null {
  return town.visitingHero ?? town.garrisonHero ?? null;
}

/**
 * Vrai si ce bâtiment loge une créature.
 *
 * Sert à décider de l'onglet quand on touche un bâtiment de la maquette : une
 * demeure appelle « Recruter », tout le reste « Bâtir ».
 */
export function estUneDemeure(batiment: BuildingId): boolean {
  const def = BUILDINGS[batiment];
  if (!def) return false;
  return def.grants.some((o) => o.kind === 'dwelling');
}

/** L'onglet du panneau de cité que doit ouvrir un geste sur la maquette. */
export type OngletCite = 'batir' | 'recruter' | 'taverne' | 'marche';

/**
 * L'onglet qui RÉPOND au bâtiment touché — par ses grants, pas par un test
 * binaire. Mesuré avant le correctif : dès qu'une demeure était AMÉLIORÉE, la
 * maquette la remplace par son amélioration (grant `upgrade`), et
 * `estUneDemeure` renvoyait faux — toucher la maison où l'on recrute ouvrait
 * « Bâtir ». Même défaut pour l'auberge (`tavern`) et le marché (`market`),
 * dont les onglets existaient sans être atteignables par la maquette. La
 * promesse « le panneau répond à ce qu'on a touché » était fausse pour la
 * majorité des bâtiments levés.
 */
export function ongletDe(batiment: BuildingId): OngletCite {
  const def = BUILDINGS[batiment];
  if (!def) return 'batir';
  for (const g of def.grants) {
    if (g.kind === 'dwelling' || g.kind === 'upgrade') return 'recruter';
    if (g.kind === 'tavern') return 'taverne';
    if (g.kind === 'market') return 'marche';
  }
  return 'batir';
}

/* ────────────────────────────── La garnison ──────────────────────────────── */

/**
 * La garnison, en une phrase pour la légende de l'écran de cité.
 *
 * Dans HMM3 la garnison est FIXÉE en bas de l'écran de ville ; ici elle
 * n'existait nulle part — pour la voir il fallait ressortir sur la carte et
 * faire un appui long sur sa propre cité. Une ligne de légende ne remplace
 * pas l'écran de HMM3, mais elle rend l'information permanente ; la gestion
 * (échanger des piles) reste sur la fiche du héros en visite.
 */
export function garnisonEnMots(game: GameState, town: TownState): string {
  const enMots = (piles: readonly ({ creature: CreatureId; count: number } | null)[]): string =>
    piles
      .filter((s): s is { creature: CreatureId; count: number } => s !== null && s.count > 0)
      .map((s) => `${s.count} ${CREATURES[s.creature]?.namePlural ?? s.creature}`)
      .join(' · ');
  const garde = enMots(town.garrison);
  const morceaux = [garde ? `garnison : ${garde}` : 'garnison vide'];
  const visiteur = town.visitingHero ? game.heroes[town.visitingHero] : null;
  if (visiteur) {
    const armee = enMots(visiteur.army);
    const nom = HEROES[visiteur.def]?.name ?? visiteur.def;
    morceaux.push(armee ? `${nom} en visite : ${armee}` : `${nom} en visite`);
  }
  return morceaux.join(' — ');
}

/* ───────────────────────────── Amélioration ─────────────────────────────── */

/**
 * Une promotion possible : des créatures présentes à la cité, et le bâtiment
 * amélioré qui sait les élever.
 */
export interface OffreAmelioration {
  readonly de: CreatureId;
  readonly vers: CreatureId;
  readonly nomDe: string;
  readonly nomVers: string;
  /** créatures de ce type présentes à la cité (garnison + héros de passage) */
  readonly presentes: number;
  /** coût de la promotion d'UNE créature */
  readonly coutUnitaire: Partial<Resources>;
  /** combien la bourse permet d'en élever, plafonné par les présentes */
  readonly abordables: number;
  /** ce que la promotion change, chiffré — la raison de payer */
  readonly gain: string;
}

/** Le plus grand nombre de promotions que la bourse permet (bisection). */
export function ameliorationsAbordables(
  game: GameState,
  town: TownState,
  de: CreatureId,
  presentes: number,
): number {
  if (presentes <= 0) return 0;
  if (canUpgrade(game, town, de, presentes).ok) return presentes;
  let bas = 0;
  let haut = presentes;
  while (bas + 1 < haut) {
    const milieu = Math.floor((bas + haut) / 2);
    if (canUpgrade(game, town, de, milieu).ok) bas = milieu;
    else haut = milieu;
  }
  return bas;
}

/** Ce que la promotion change, dans l'ordre où HMM3 le fait lire. */
function gainDePromotion(game: GameState, de: CreatureId, vers: CreatureId): string {
  const a = creatureDef(de, game);
  const b = creatureDef(vers, game);
  const morceaux: string[] = [];
  if (b.attack !== a.attack) morceaux.push(`Att ${a.attack} → ${b.attack}`);
  if (b.defense !== a.defense) morceaux.push(`Déf ${a.defense} → ${b.defense}`);
  if (b.hp !== a.hp) morceaux.push(`PV ${a.hp} → ${b.hp}`);
  if (b.dmgMin !== a.dmgMin || b.dmgMax !== a.dmgMax) {
    morceaux.push(`Dég ${a.dmgMin}–${a.dmgMax} → ${b.dmgMin}–${b.dmgMax}`);
  }
  if (b.speed !== a.speed) morceaux.push(`Vit ${a.speed} → ${b.speed}`);
  return morceaux.join(' · ');
}

/**
 * Les promotions à montrer dans l'onglet « Recruter », sous les recrues.
 *
 * Mesuré avant le correctif : `UpgradeCreatures` n'était émis NULLE PART —
 * les bâtiments d'amélioration se levaient, et les créatures restaient au
 * rang de base pour toujours. Dans HMM3, promouvoir sa semaine de recrues est
 * un rendez-vous hebdomadaire.
 *
 * On ne liste que les couples réellement promouvables ICI : le bâtiment
 * amélioré est levé (`upgradesOf`), ET des créatures du rang de base sont
 * présentes à la cité. Une ligne à zéro abordable reste affichée avec la
 * phrase du moteur — elle dit vers quoi épargner.
 */
export function offresAmelioration(game: GameState, town: TownState): OffreAmelioration[] {
  const offres: OffreAmelioration[] = [];
  for (const [de, vers] of upgradesOf(town)) {
    const presentes = countInTown(game, town, de);
    if (presentes <= 0) continue;
    const a = CREATURES[de];
    const b = CREATURES[vers];
    if (!a || !b) continue;
    offres.push({
      de,
      vers,
      nomDe: a.namePlural,
      nomVers: b.namePlural,
      presentes,
      coutUnitaire: upgradeUnitCost(town, de, vers),
      abordables: ameliorationsAbordables(game, town, de, presentes),
      gain: gainDePromotion(game, de, vers),
    });
  }
  offres.sort((x, y) => (CREATURES[x.de]?.tier ?? 0) - (CREATURES[y.de]?.tier ?? 0));
  return offres;
}

/* ─────────────────────────────── L'auberge ───────────────────────────────── */

/** Un capitaine de passage à l'Auberge des Bannières. */
export interface OffreTaverne {
  readonly id: HeroId;
  readonly nom: string;
  readonly classe: string;
  /** sa spécialité, telle que la fiche la met en avant */
  readonly titre: string;
  readonly devise: string | null;
  /** « 20 Manants · 4 Gabelous » — ce qu'il amène en s'engageant */
  readonly armee: string;
  /** « Vai 2 · Gar 1 · Mys 0 · Sav 1 » — les quatre caractéristiques */
  readonly caracteristiques: string;
  /**
   * Déjà en lice sous une AUTRE bannière : le tirage du joueur peut recouper
   * celui d'un cousin, et le moteur refuse alors (`apply.ts` : « Ce héros est
   * déjà engagé dans la partie. »). La ligne reste visible mais le dit —
   * un bouton actif qui échoue coûte plus cher qu'une ligne qui s'explique.
   */
  readonly engage: boolean;
}

/** L'Auberge des Bannières d'une cité : qui se présente, et à quel prix. */
export interface Taverne {
  /** le bâtiment est levé */
  readonly ouverte: boolean;
  readonly cout: number;
  /** pourquoi on ne peut pas engager AUJOURD'HUI (limite, visiteur, écus) */
  readonly refus: string | null;
  readonly offres: readonly OffreTaverne[];
}

function armeeDe(id: HeroId): string {
  const def = HEROES[id];
  if (!def) return '';
  return def.start.army
    .map((s) => {
      const c = CREATURES[s.creature];
      return `${s.count} ${c ? (s.count > 1 ? c.namePlural : c.name) : s.creature}`;
    })
    .join(' · ');
}

/**
 * L'auberge de la cité — `HireHero` n'était émis NULLE PART.
 *
 * Mesuré au rapport de passation : sans taverne, on ne peut JAMAIS engager de
 * second héros. Or tout HMM3 tient aux héros multiples — les chaînes qui
 * relaient une armée, l'éclaireur qui ramasse pendant que l'armée principale
 * se bat, le porteur qui ramène les recrues au front. Un seul héros, et le
 * jeu est plat.
 *
 * **Le tirage se prévoit sans se consommer.** Le moteur tire les capitaines
 * du jour PARESSEUSEMENT — au premier `HireHero` (`apply.ts:452`). Le panneau
 * doit pourtant les montrer AVANT toute commande. On prévoit donc le tirage
 * avec le même dé, sur une COPIE du rng : `pickWeighted` avance l'état qu'on
 * lui tend, et le faire sur l'état vivant désynchroniserait le client du
 * serveur — le capitaine affiché ne serait pas celui que le serveur tire.
 * Même état, même dé, même tirage : ce qu'on montre est ce qu'on obtient.
 */
export function taverneDe(game: GameState, town: TownState): Taverne {
  const ouverte = town.built.some((id) =>
    BUILDINGS[id]?.grants.some((g) => g.kind === 'tavern'),
  );
  if (!ouverte || !town.owner) {
    return { ouverte: false, cout: HERO_HIRE_COST, refus: null, offres: [] };
  }
  const joueur = game.players[town.owner];

  const ids =
    joueur.tavernOffers.length > 0
      ? joueur.tavernOffers
      : drawTavernOffers({ ...game, rng: { ...game.rng } }, town.owner);

  const enLice = new Set<string>();
  for (const uid of Object.keys(game.heroes)) enLice.add(game.heroes[uid].def);

  const offres: OffreTaverne[] = [];
  for (const id of ids) {
    const def = HEROES[id as HeroId];
    if (!def) continue;
    offres.push({
      id: def.id,
      nom: def.name,
      classe: def.class,
      titre: def.title,
      devise: def.devise ?? null,
      armee: armeeDe(def.id),
      caracteristiques:
        `Vai ${def.start.vaillance} · Gar ${def.start.garde} · ` +
        `Mys ${def.start.mystique} · Sav ${def.start.savoir}`,
      engage: enLice.has(def.id),
    });
  }

  /* Les empêchements, dans l'ordre où le moteur les dit (`apply.ts:429-461`).
     On les dit AVANT le geste : un bouton qui échoue en silence coûte plus
     cher qu'un bouton grisé qui s'explique. */
  let refus: string | null = null;
  if (joueur.heroes.length >= HERO_LIMIT) {
    refus = 'Quatre héros au maximum par bannière.';
  } else if (joueur.resources.ecus < HERO_HIRE_COST) {
    refus = `Recruter un héros coûte ${HERO_HIRE_COST} écus.`;
  } else if (town.visitingHero) {
    refus = 'Un héros occupe déjà la cité : déplacez-le d’abord.';
  }

  return { ouverte: true, cout: HERO_HIRE_COST, refus, offres };
}

/* ─────────────────────────────── Le marché ───────────────────────────────── */

/** L'aperçu d'un échange : ce qu'on verra AVANT de céder quoi que ce soit. */
export type ApercuEchange =
  | { readonly ok: true; readonly recu: number; readonly texte: string }
  | { readonly ok: false; readonly raison: string };

/**
 * Le marché est-il ouvert dans cette cité ?
 *
 * Le moteur, lui, échange même sans bâtiment — à un taux de misère. On suit
 * HMM3 : pas de Marché levé, pas d'écran de change. Le taux amélioré du
 * bâtiment est justement la raison de le bâtir.
 */
export function marcheOuvert(town: TownState): boolean {
  return town.built.some((id) => BUILDINGS[id]?.grants.some((g) => g.kind === 'market'));
}

/**
 * Le change, prévu avec le juge du moteur.
 *
 * `TradeResources` n'était émis nulle part : une bannière riche en bois et
 * pauvre en fer restait bloquée devant sa forge — dans HMM3, le marché est la
 * soupape de toute l'économie. On ne recalcule AUCUN taux ici : chaque aperçu
 * est un appel à `tradeOutcome`, la fonction même qu'`applyCommand` consulte,
 * donc ce qui s'affiche est ce qui se paie.
 */
export function apercuEchange(
  game: GameState,
  player: PlayerId,
  cede: ResourceKey,
  quantite: number,
  recoit: ResourceKey,
): ApercuEchange {
  const verdict = tradeOutcome(game, player, cede, quantite, recoit);
  if (!verdict.ok || verdict.taken === undefined) {
    return { ok: false, raison: verdict.reason ?? 'Le marché refuse cet échange.' };
  }
  return {
    ok: true,
    recu: verdict.taken,
    texte: `${quantite} contre ${verdict.taken}`,
  };
}

/**
 * La plus petite quantité cédée qui rapporte quelque chose — le « prix
 * d'appel » que HMM3 affiche comme taux. Bisection sur le juge du moteur,
 * comme partout : aucun taux recopié qui finirait par mentir.
 */
export function minimumUtile(
  game: GameState,
  player: PlayerId,
  cede: ResourceKey,
  recoit: ResourceKey,
): number | null {
  const bourse = game.players[player]?.resources[cede] ?? 0;
  const essai = (n: number): boolean => tradeOutcome(game, player, cede, n, recoit).ok;
  /* Borne haute : au-delà de la bourse, le moteur refuse pour réserves. On
     cherche donc dans [1, bourse] ; une bourse vide n'a pas de prix d'appel. */
  if (bourse <= 0) return null;
  if (!essai(bourse)) return null;
  let bas = 1;
  let haut = bourse;
  while (bas < haut) {
    const milieu = Math.floor((bas + haut) / 2);
    if (essai(milieu)) haut = milieu;
    else bas = milieu + 1;
  }
  return bas;
}

/** Le rendement du marché, pour l'afficher : 10000 = valeur contre valeur. */
export function rendementDuMarche(game: GameState, player: PlayerId): number {
  return marketBp(game, player);
}
