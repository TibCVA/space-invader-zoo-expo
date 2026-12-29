/**
 * CE QU'UNE BANNIÈRE A LE DROIT DE SAVOIR.
 *
 * L'état part au navigateur : ce qui s'y trouve se lit, même sans rien à
 * l'écran. On en retire donc ce que le brouillard cache.
 *
 * Mais le navigateur joue chaque ordre chez lui avant la réponse. Un masque
 * trop fort lui ferait annoncer des sottises — une maison éteinte, une fausse
 * victoire. D'où quatre choix :
 *
 *  - un héros hors de vue reste compté, sans rien d'autre que son nom : une
 *    bannière sans héros ni cité passerait pour vaincue ;
 *  - une garnison connue de loin se donne en ordre de grandeur, celui-là même
 *    qu'affiche la fiche d'inspection ;
 *  - un lieu jamais vu est servi comme au premier jour, sans trace de passage :
 *    c'est ce qu'il est presque toujours, et ce que le moteur local peut supposer
 *    de mieux ;
 *  - le hasard à venir se cache aux bannières qui attendent, pas à celle qui
 *    joue ou qui défend ses murs : les coups d'une bataille, le butin et les choix de niveau
 *    s'affichent avant la réponse, et seraient tous faux.
 */
import { CREATURES } from '@auvergne/content';
import {
  LEDGER_UID,
  VICTORY_TUNING,
  clefLieuxTenus,
  emptyResources,
  lieuxTenus,
  renforcerLaGarde,
  scoreOf,
  setLedgerInt,
  soireeDe,
  weekOf,
  type ArmyStack,
  type GameState,
  type HeroInstance,
  type MapCoord,
  type MapObject,
  type PlayerId,
  type TownState,
  type WorldMap,
} from '@auvergne/engine';
import { journalServi } from './chronique.js';

/** Voile : 0 inconnu, 1 déjà vu, 2 sous les yeux. */
const SOUS_LES_YEUX = 2;

/** Planchers des effectifs vus de loin (« une bande de », « une horde de »…). */
const PALIERS = [1000, 500, 250, 100, 50, 20, 10, 5, 1];

/** Qui tient une cité, un Sceau ou la Maison du Trésor se crie aux quatre portes. */
const PUBLICS: readonly MapObject['kind'][] = ['ville', 'village', 'sceau', 'maison_tresor'];

/** Masque sur place un état fraîchement relu du stockage. `auxRemparts` : on l'attaque, la bataille est aussi la sienne. */
export function masquerPour(state: GameState, moi: PlayerId, world: WorldMap, auxRemparts = false): void {
  const { cols } = world;
  state.journal = journalServi(state.journal, moi);
  const rivaux = Object.values(state.players).filter((p) => p.id !== moi);
  if (state.assauts) state.assauts = state.assauts.filter((a) => a.joueur === moi);
  for (const p of rivaux) p.fog = new Uint8Array(p.fog.length);
  // Partie finie : plus rien à cacher, on montre les comptes.
  if (state.phase === 'termine') return;

  if (state.activePlayer !== moi && !auxRemparts) {
    state.rng = { hi: 0, lo: 0, inchi: 0, inclo: 1 };
    // Une bataille servie à qui ne la mène pas lui proposerait de la livrer.
    if (state.combat !== null) {
      state.combat = null;
      state.phase = 'aventure';
    }
  }

  const voile = state.players[moi].fog;
  const vu = (at: MapCoord): number => voile[at.row * cols + at.col];
  const c = state.combat;
  const enBataille = [c?.attacker.hero, c?.defender.hero, c?.defender.town];
  const cache = (x: HeroInstance | TownState): boolean =>
    x.owner !== null && x.owner !== moi && vu(x.at) !== SOUS_LES_YEUX && !enBataille.includes(x.uid);
  const renoms = rivaux.map((p) => scoreOf(state, p.id));
  // Le compte d'une soirée est public : combien de lieux tient un rival, sans dire lesquels.
  if (soireeDe(state)) for (const p of rivaux) setLedgerInt(state, clefLieuxTenus(p.id), lieuxTenus(state, p.id));

  // Les cités d'abord : leur garnison compte les héros qu'on efface ensuite.
  for (const t of Object.values(state.towns)) if (cache(t)) masquerCite(state, t, vu(t.at) > 0);

  const ailleurs = voile.findIndex((v) => v !== SOUS_LES_YEUX);
  for (const h of Object.values(state.heroes)) {
    if (cache(h)) {
      state.heroes[h.uid] = silhouette(h, state.turn, {
        col: ailleurs % cols,
        row: Math.floor(ailleurs / cols),
      });
    }
  }

  masquerLieux(state, rivaux.flatMap((p) => [p.id, ...p.heroes]), world, vu);

  rivaux.forEach((p, i) => {
    p.buildQueue = [];
    p.tavernOffers = [];
    p.resources = emptyResources();
    // Le renom de chacun est affiché à tous. On rend en écus ce que le masque
    // lui ôte : le total reste juste, sans dire s'il tient aux armées ou au coffre.
    const manque = Math.max(0, renoms[i] - scoreOf(state, p.id));
    p.resources.ecus = manque * VICTORY_TUNING.scoreTreasureDivisor;
  });
}

/** Efface des lieux de la carte, et du registre du monde, les pas des rivaux. */
function masquerLieux(state: GameState, rivaux: string[], world: WorldMap, vu: (at: MapCoord) => number): void {
  const tus = new Set(rivaux);
  for (const modele of world.objects) {
    const o = state.objects[modele.uid];
    if (o === undefined) continue;
    if (vu(o.at) === 0 && vu(o.entrance) === 0 && !PUBLICS.includes(o.kind)) {
      const neuf = structuredClone(modele);
      if (o.kind === 'demeure') neuf.data.stock = recrues(neuf, weekOf(state.turn) - 1);
      for (let s = 2; s <= weekOf(state.turn); s++) renforcerLaGarde(state, neuf, s);
      state.objects[o.uid] = neuf;
      tus.add(o.uid);
      continue;
    }
    const visiteurs = o.visitedBy?.filter((p) => !tus.has(p)) ?? [];
    if (visiteurs.length > 0) o.visitedBy = visiteurs;
    else delete o.visitedBy;
    // Lecteurs, élèves, pèlerins : des tables rangées par bannière ou par héros.
    for (const [nom, table] of Object.entries(o.data)) {
      if (typeof table !== 'object' || table === null || Array.isArray(table)) continue;
      for (const r of rivaux) delete (table as Record<string, unknown>)[r];
      if ('honore' in table && Array.isArray(table.honore)) table.honore = table.honore.filter((p) => !tus.has(String(p)));
      if (Object.keys(table).length === 0) delete o.data[nom];
    }
  }
  const registre = state.objects[LEDGER_UID]?.data ?? {};
  for (const clef of Object.keys(registre)) {
    // Le compte à rebours d'une victoire, lui, est public.
    if (!clef.startsWith('victoire.') && clef.split('.').some((m) => tus.has(m))) delete registre[clef];
  }
}

/** Les recrues d'une demeure que personne n'a visitée : elles s'y pressent quatre semaines, pas plus. */
function recrues(demeure: MapObject, semaines: number): unknown {
  const croissance = CREATURES[String(demeure.data.creature)]?.growth;
  return croissance === undefined ? demeure.data.stock : Number(demeure.data.stock ?? 0) + croissance * Math.min(semaines, 4);
}

function masquerCite(state: GameState, t: TownState, connue: boolean): void {
  // `visitingHero` garde parfois le nom d'un héros reparti : on croit le héros, pas la cité.
  const dedans = Object.values(state.heroes).filter((h) => h.inTown === t.uid);
  t.garrison = connue
    ? deLoin([t.garrison, ...dedans.map((h) => h.army)].flat(), t.garrison.length)
    : t.garrison.map((_, i) => (i === 0 ? { creature: `${t.faction}_t1`, count: 1 } : null));
  t.garrisonHero = null;
  t.visitingHero = null;
  t.available = {};
  t.spells = [];
  t.builtThisTurn = false;
  if (!connue) t.built = [];
}

/** Les défenseurs vus de loin : une pile par créature, à l'ordre de grandeur. */
function deLoin(piles: readonly (ArmyStack | null)[], places: number): (ArmyStack | null)[] {
  const totaux = new Map<string, number>();
  for (const p of piles) if (p !== null) totaux.set(p.creature, (totaux.get(p.creature) ?? 0) + p.count);
  const vues = [...totaux].map(([creature, n]) => ({
    creature,
    count: PALIERS.find((palier) => n >= palier) ?? 1,
  }));
  return Array.from({ length: places }, (_, i) => vues[i] ?? null);
}

/** Un héros hors de vue : un nom, une bannière, et rien qui dise où ni combien. */
function silhouette(h: HeroInstance, jour: number, at: MapCoord): HeroInstance {
  return {
    uid: h.uid,
    def: h.def,
    owner: h.owner,
    level: 1,
    xp: 0,
    vaillance: 0,
    garde: 0,
    mystique: 0,
    savoir: 0,
    mana: 0,
    manaMax: 0,
    movement: 0,
    movementMax: 0,
    at,
    facing: 0,
    army: h.army.map(() => null),
    artifacts: {},
    backpack: [],
    skills: [],
    spells: [],
    inTown: null,
    // Hors jeu pour longtemps : le moteur ne le laisse ni barrer une route ni se battre.
    downUntilTurn: jour + 1000,
    pendingLevelUp: null,
    path: null,
  };
}
