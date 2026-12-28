/**
 * Ce que la carte offre à chaque départ, à un, deux et demi, quatre et sept jours de marche.
 *
 *   npx tsx src/equite.ts [graines]            → 20 graines, carte du jour
 *   npx tsx src/equite.ts 10 --carte 5         → la grande carte, 10 graines
 *
 * Aucune partie n'est jouée : une graine demande une seconde ou deux. La marche est celle du moteur (terrain,
 * emprise des lieux, gardes qu'on ne traverse pas), au pas de 1 800 points par jour, et le monde est lu fini,
 * sans rien demander au générateur : il ne se note donc pas lui-même.
 *
 * Chaque case du tableau dit la moyenne sur les graines et, entre parenthèses, la pire. L'écart rapporte la
 * distance entre le mieux et le moins bien servi à la moyenne des départs ; « hasard » est ce qu'il
 * vaudrait entre des départs égaux, avec si peu de graines.
 */
import { HEROES } from '@auvergne/content';
import { objectValue } from '@auvergne/map';
import {
  BASE_MOVEMENT,
  RESOURCE_KEYS,
  champDeMarche,
  createGame,
  type ArmyStack,
  type GameSetup,
  type GameState,
  type HeroInstance,
  type MapObject,
  type PlayerId,
  type ResourceKey,
  type StartKey,
  type WorldMap,
} from '@auvergne/engine';
import { estimateBattle, profileArmy, type ArmyProfile } from '@auvergne/bots';

import { brancher, carteDe, type Carte } from './cartes.js';
import { ecart, entete, hasard, ligne, moyenne, pourcent } from './tableau.js';

const HORIZONS = [1, 2.5, 4, 7] as const;
/** Ce que pèse l'armée au milieu des semaines un et deux, en armées de départ (relevé de `journees.ts`). */
const SEMAINES = [['1', 3], ['2', 7]] as const;
const NOMS: Record<ResourceKey, string> = { ecus: 'd’écus', bois: 'de bois', granit: 'de granit', fer: 'de fer', sel: 'de sel', essence: 'd’essence', filDor: 'de fil d’or' };
const RARES: readonly string[] = ['fer', 'sel', 'essence', 'filDor'];
const LIGNES = [
  ...RESOURCE_KEYS.map((r) => `mines ${NOMS[r]}`), 'mines', 'mines rares', 'mines plus proches d’ici',
  ...SEMAINES.map(([s]) => `gardes battables, semaine ${s}`), 'coffres', 'tas', 'butin au sol (écus)', 'demeures', 'artefacts et repaires', 'lieux à visiter',
];
const DISTANCES = [...RESOURCE_KEYS.map((r) => `première mine ${NOMS[r]}`), 'bourg neutre le plus proche', 'premier rival'];
/** À un jour les comptes sont trop petits pour dire quelque chose : l'indice commence à deux et demi. */
const INDICE = ['mines', 'mines rares', 'gardes battables, semaine 1', 'gardes battables, semaine 2', 'butin au sol (écus)', 'demeures', 'lieux à visiter'].flatMap((m) => [2.5, 4, 7].map((h) => `${String(h)}|${m}`));

/** Une mesure par nom ; celles d'un horizon s'écrivent « 2.5|mines ». */
export type Releve = Record<string, number>;

function partie({ START_KEYS }: Carte, monde: WorldMap, graine: number, heros: readonly string[]): GameState {
  const setup: GameSetup = {
    seed: graine, mapVersion: '', contentVersion: '', duration: 'standard', victory: 'derniere_banniere',
    players: START_KEYS.map((start, i) => ({ id: `P${i + 1}` as PlayerId, name: start, faction: 'granit', kind: 'ia', start, hero: heros[i % heros.length]! })),
  };
  return createGame(setup, monde);
}

/** Les armées de référence d'une semaine : celle de départ de chaque héros du jeu, grossie. Aucun clan n'est favorisé. */
function armees(carte: Carte, monde: WorldMap, fois: number): ArmyProfile[] {
  const ids = Object.keys(HEROES).sort();
  const n = carte.START_KEYS.length;
  const heros: HeroInstance[] = [];
  for (let i = 0; i < ids.length; i += n) heros.push(...Object.values(partie(carte, monde, 1, ids.slice(i, i + n)).heroes).slice(0, ids.length - i));
  return heros.map((h) => profileArmy(h.army.map((s) => s && { ...s, count: s.count * fois }), h));
}

function familles(o: MapObject): string[] {
  switch (o.kind) {
    case 'mine': {
      const r = o.data.resource as ResourceKey;
      return ['mines', `mines ${NOMS[r]}`, ...(RARES.includes(r) ? ['mines rares'] : [])];
    }
    case 'coffre': return ['coffres'];
    case 'ressource': return ['tas'];
    case 'demeure': return ['demeures'];
    case 'artefact': case 'banque': return ['artefacts et repaires'];
    case 'ville': case 'village': case 'garde': case 'garde_frontiere': case 'obstacle': case 'sceau': case 'maison_tresor': return [];
    default: return ['lieux à visiter'];
  }
}

export function relever(carte: Carte, graine: number): Record<StartKey, Releve> {
  const { START_KEYS } = carte;
  brancher(carte);
  const monde = carte.buildWorld(graine);
  const g = partie(carte, monde, graine, Object.keys(HEROES).sort().slice(0, 1));
  const enVue = new Uint8Array(monde.cols * monde.rows).fill(2);
  const jours = Object.fromEntries(Object.values(g.heroes).map((h) => {
    const cout = champDeMarche(monde, g, { ...h, skills: [] }, enVue);
    return [g.players[h.owner].name, (c: { col: number; row: number }): number => {
      const v = cout[c.row * monde.cols + c.col]!;
      return v < 0 ? Infinity : v / BASE_MOVEMENT;
    }];
  })) as Record<StartKey, (c: { col: number; row: number }) => number>;

  const objets = Object.values(g.objects);
  const plusProche = (o: MapObject): StartKey => START_KEYS.reduce((a, b) => (jours[b](o.entrance) < jours[a](o.entrance) ? b : a));
  const chances = SEMAINES.map(([semaine, fois]) => {
    const moi = armees(carte, monde, fois);
    return [`gardes battables, semaine ${semaine}`, new Map(objets.filter((o) => o.guard?.length).map((o) => {
      const eux = profileArmy(o.guard as ArmyStack[], null);
      return [o.uid, moyenne(moi.map((a) => (estimateBattle(a, eux).win ? 1 : 0)))] as const;
    }))] as const;
  });

  return Object.fromEntries(START_KEYS.map((depart) => {
    const r: Releve = {};
    const j = jours[depart];
    for (const res of RESOURCE_KEYS) r[`première mine ${NOMS[res]}`] = Math.min(...objets.filter((o) => o.kind === 'mine' && o.data.resource === res).map((o) => j(o.entrance)));
    r['bourg neutre le plus proche'] = Math.min(...objets.filter((o) => o.kind === 'village').map((o) => j(o.entrance)));
    r['premier rival'] = Math.min(...START_KEYS.filter((k) => k !== depart).map((k) => j(carte.START_POSITIONS[k].at)));
    const bourses = objets.filter((o) => o.data.compensation === true && plusProche(o) === depart);
    r['compensation versée (écus)'] = bourses.reduce((s, o) => s + objectValue(o), 0);
    r['compensation versée (tas)'] = bourses.length;
    for (const h of HORIZONS) {
      const compte = (nom: string, n: number): void => { r[`${String(h)}|${nom}`] = (r[`${String(h)}|${nom}`] ?? 0) + n; };
      for (const nom of LIGNES) compte(nom, 0);
      for (const o of objets) {
        if (j(o.entrance) > h) continue;
        for (const f of familles(o)) compte(f, 1);
        if (o.kind === 'mine' && plusProche(o) === depart) compte('mines plus proches d’ici', 1);
        if (o.kind === 'coffre' || o.kind === 'ressource') compte('butin au sol (écus)', objectValue(o));
        for (const [nom, chance] of chances) compte(nom, chance.get(o.uid) ?? 0);
      }
    }
    return [depart, r];
  })) as Record<StartKey, Releve>;
}

function imprimer(carte: Carte, graines: readonly number[]): void {
  const { START_KEYS } = carte;
  const releves = graines.map((g) => relever(carte, g));
  const de = (mesure: string): number[][] => START_KEYS.map((k) => releves.map((r) => r[k][mesure]!));
  const noms = START_KEYS.map((k) => carte.START_POSITIONS[k].label);
  console.log(`Carte ${carte.MAP_VERSION} — ce que trouve chaque départ, ${String(graines.length)} graines ; moyenne (pire graine)`);

  console.log(`\n${entete('En jours de marche', noms)}`);
  for (const m of DISTANCES) console.log(ligne(m, de(m), true));
  for (const h of HORIZONS) {
    console.log(`\n${entete(`À ${String(h).replace('.', ',')} jour${h > 1 ? 's' : ''} de marche`, noms)}`);
    for (const m of LIGNES) console.log(ligne(m, de(`${String(h)}|${m}`)));
  }
  console.log(`\n${entete('Ce que le générateur a dû ajouter', noms)}`);
  for (const m of ['compensation versée (écus)', 'compensation versée (tas)']) console.log(ligne(m, de(m), true));

  const loin = START_KEYS.flatMap((k) => RARES.flatMap((r) => releves.map((x, i) => ({ d: x[k][`première mine ${NOMS[r as ResourceKey]}`]!, qui: `${carte.START_POSITIONS[k].label}, ${NOMS[r as ResourceKey]}, graine ${String(graines[i])}` })))).sort((a, b) => b.d - a.d);
  console.log(`\nRessource rare à plus de 3 jours : ${String(loin.filter((x) => x.d > 3).length)} cas sur ${String(loin.length)} ; la plus lointaine à ${loin[0]!.d.toFixed(1)} jours (${loin[0]!.qui})`);
  /* Deux lectures : ce que la carte donne toujours aux mêmes, et ce que subissent les joueurs d'une partie. */
  console.log(`Indice d’écart, moyenne de ${String(INDICE.length)} mesures à 2,5, 4 et 7 jours (0 % : des départs égaux)`);
  console.log(`  toujours les mêmes, toutes graines confondues : ${moyenne(INDICE.map((m) => ecart(de(m).map(moyenne)))).toFixed(1)} %, dont le hasard ferait ${pourcent(moyenne(INDICE.map((m) => hasard(de(m)))), 1)}`);
  console.log(`  dans une partie donnée, en moyenne            : ${moyenne(releves.map((r) => moyenne(INDICE.map((m) => ecart(START_KEYS.map((k) => r[k][m]!)))))).toFixed(1)} %`);
}

if ((process.argv[1] ?? '').endsWith('equite.ts')) {
  const args = process.argv.slice(2);
  const carte = carteDe(args);
  imprimer(carte, Array.from({ length: Math.max(1, Number(args[0] ?? 20)) }, (_, i) => 20250816 + i * 7919));
}
