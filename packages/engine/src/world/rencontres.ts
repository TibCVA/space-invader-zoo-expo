/**
 * Les rencontres de la route : après une marche, quelqu'un barre parfois le
 * chemin. Le hasard vient d'un flux dérivé de la graine, du jour et du héros :
 * il ne décale aucun autre tirage de la partie, et recharger ne change rien.
 */
import {
  RESOURCE_KEYS,
  weekOf,
  type ArtifactId,
  type GameEvent,
  type GameState,
  type HeroInstance,
  type MapCoord,
  type RencontreDef,
  type RencontreEffet,
  type Resources,
  type RngState,
  type WorldMap,
} from '../types.js';
import { createRng, nextInt, pickWeighted } from '../rng.js';
import { addToArmy, affronterLaGarde, chebyshev, content, estGrandeCarte, ramasserIci, revealFog, terrainAt } from '../core/index.js';
import { affaireDuLieu, enrolerLaCompagnie, offreDeLaCompagnie } from './affaires.js';
import { acquireArtifact } from './artifacts.js';
import { accrocherAventure, avancerAventure, aventureDef, rumeurs } from './aventures.js';
import { canPay, dataBag, giveResources, ledgerInt, ledgerString, milliers, setLedgerInt, setLedgerString } from './common.js';
import { dameDef } from './dames.js';
import { grantXp } from './leveling.js';
import { visitObject } from './objects.js';

/** Jours sans rencontre avant que la route ne redevienne bavarde, puis certitude. */
export const RENCONTRE = { repos: 2, certitude: 5, chance: 38, pasMinimum: 3, premierJour: 2 } as const;

/** Sur la grande carte, la route ralentit quand elle a presque tout dit, puis radote le moins possible. */
const BIENTOT_TOUT_DIT = { restantes: 18, repos: 3, certitude: 6 } as const;
/** Les dernières neuves se font désirer, et rien ne se redit avant ce jour, quitte à se taire. */
const PRESQUE_TOUT_DIT = 9;
const PREMIERE_REDITE = 90;
const TOUT_DIT = { repos: 4, certitude: 9 } as const;
/** Une scène à demeure se joue à tant de cases de son lieu-dit. */
const PORTEE_D_UN_LIEU_DIT = 4;
/** Scènes qu'on ne redit pas tout de suite, quand il faut bien recommencer. */
const DERNIERES_VUES = 12;

function defs(): readonly RencontreDef[] {
  return content().RENCONTRES ?? [];
}

/** Ce que la grande carte ajoute à la route, et les scènes qu'un lieu ou un titre appelle. */
function defsDeLaGrande(): readonly RencontreDef[] {
  return content().RENCONTRES_GRANDE ?? [];
}

/** Qui regarde ouvrir le coffre, sur la grande carte : l'endroit choisit, pas le hasard. */
const TEMOINS: readonly string[] = [
  'Une étiquette est clouée dessus : « Ne pas ouvrir. » En dessous, d’une autre main : « Pourquoi ? » Le reste de la correspondance est illisible.',
  'Une chèvre est attachée à la poignée. Elle est de garde. Elle le prend très au sérieux, et votre manche aussi.',
  'Deux enfants assis dessus vous le cèdent bien volontiers, moyennant un pour cent. Le plus petit a déjà préparé le reçu.',
  'Il est posé au milieu d’un pré fauché de frais. On a soigneusement fauché autour, et personne au village ne voit de quoi vous parlez.',
  'Un épouvantail monte la garde devant, avec une vraie hallebarde. Les corbeaux, eux, sont assis sur le couvercle.',
  'Il a servi de banc à quatre générations. La cinquième se lève à contrecœur et vous regarde vous débrouiller avec la serrure.',
  'Un notaire l’avait mis à l’abri pour un client. Le client est mort, le notaire aussi, et l’acte dit : « à qui se baissera ».',
  'Quelqu’un a gravé dessus « Je reviens ». La mousse a poussé jusqu’au R.',
  'Une poule couve dessus. Elle n’a pas d’œuf. Elle a compris avant tout le monde que c’était la bonne place.',
  'Il a une serrure à quatre tours et pas de fond. Tout ce qu’il contenait est tombé juste en dessous, bien rangé, dans l’herbe.',
  'Une vieille dame tricote à côté. « C’est celui de mon premier mari. Prenez, le second dit que ça encombre. »',
];

/** L'expérience qu'on gagne à distribuer un coffre plutôt qu'à l'empocher. */
export const savoirDuCoffre = (ecus: number): number => Math.max(500, ecus - 500);

/** Le coffre a un choix à proposer, comme une rencontre : `coffre:<écus>`. */
function choixDuCoffre(ecus: number, state?: GameState, hero?: HeroInstance): RencontreDef {
  const paysan = 'Cerclé de fer, lourd, et sans propriétaire à portée de voix. Un paysan vous regarde. Il ne dit rien, mais il le dit fort.';
  const temoin = state && hero && estGrandeCarte(state) ? TEMOINS[(hero.at.col * 7 + hero.at.row) % (TEMOINS.length + 1)] : undefined;
  return {
    id: `coffre:${ecus}`,
    titre: 'Un coffre sous les fougères',
    texte: temoin ?? paysan,
    image: '/img/carte/coffre.webp',
    choix: [
      { texte: `Garder l’or : ${milliers(ecus)} écus.`, issues: [{ poids: 1, texte: "L'or est à vous. Le paysan aussi vous a à l'œil.", effet: { ressources: { ecus } } }] },
      { texte: `Le distribuer au village : ${milliers(savoirDuCoffre(ecus))} points d’expérience.`, issues: [{ poids: 1, texte: 'On parlera de vous à la veillée. En bien, pour une fois.', effet: { xp: savoirDuCoffre(ecus) } }] },
    ],
  };
}

/** La scène à montrer. Un lieu payant ou une compagnie se relisent dans l'état : leur prix peut avoir changé. */
export function rencontreDef(id: string, state?: GameState, hero?: HeroInstance): RencontreDef | null {
  const affaire = /^(lieu|solde):([^:]+)(?::(\d+))?$/.exec(id);
  if (affaire) {
    const obj = state?.objects[affaire[2]!];
    if (!state || !hero || !obj) return null;
    return affaire[1] === 'lieu' ? affaireDuLieu(state, hero, obj) : offreDeLaCompagnie(state, hero, obj, Number(affaire[3] ?? 0));
  }
  const coffre = /^coffre:(\d+)$/.exec(id);
  if (coffre) return choixDuCoffre(Number(coffre[1]), state, hero);
  if (id.startsWith('aventure:')) return state && hero ? aventureDef(id, state, hero) : null;
  if (id.startsWith('dame:')) return state ? dameDef(id, state) : null;
  return defs().find((r) => r.id === id) ?? defsDeLaGrande().find((r) => r.id === id) ?? null;
}

function flux(state: GameState, hero: HeroInstance, sel: number): RngState {
  let h = 2166136261;
  for (const c of `${hero.uid}|${state.turn}|${sel}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return createRng((state.seed ^ h) >>> 0, 0x5eed + sel);
}

/** Tente une rencontre après une marche de `pas` cases ; `trace` dit par où l'on est passé. */
export function tenterRencontre(state: GameState, world: WorldMap, hero: HeroInstance, pas: number, trace: readonly MapCoord[] = []): GameEvent[] {
  const p = state.players[hero.owner];
  if (!p || p.kind !== 'humain' || state.phase !== 'aventure') return [];
  if (estGrandeCarte(state)) return [...rumeurs(state, p.id), ...surLaGrandeCarte(state, world, hero, pas, trace)];
  if (pas < RENCONTRE.pasMinimum || hero.inTown || hero.rencontre || hero.pendingLevelUp) return [];
  if (state.turn < RENCONTRE.premierJour || hero.downUntilTurn > state.turn) return [];
  const clef = `rencontre.jour.${p.id}`;
  const depuis = state.turn - ledgerInt(state, clef, 0);
  if (depuis < RENCONTRE.repos) return [];
  const r = flux(state, hero, hero.at.col * 1000 + hero.at.row);
  if (depuis < RENCONTRE.certitude && nextInt(r, 1, 100) > RENCONTRE.chance) return [];
  const clefVues = `rencontre.vues.${p.id}`;
  const vues = (ledgerString(state, clefVues) ?? '').split(',').filter(Boolean);
  const ici = terrainAt(world, hero.at.col, hero.at.row);
  const possibles = defs().filter((d) => (d.des ?? 1) <= state.turn && (!d.terrains || d.terrains.includes(ici)));
  let neuves = possibles.filter((d) => !vues.includes(d.id));
  if (!neuves.length) {
    neuves = possibles;
    vues.length = 0;
  }
  if (!neuves.length) return [];
  const d = neuves[nextInt(r, 0, neuves.length - 1)]!;
  hero.rencontre = d.id;
  setLedgerInt(state, clef, state.turn);
  setLedgerString(state, clefVues, [...vues, d.id].join(','));
  return [{ type: 'EncounterMet', hero: hero.uid, encounter: d.id }];
}

/**
 * La même route, en plus long. Les scènes de la première liste y passent aussi ; s'y ajoutent les
 * cousins qui ne jouent pas et les lieux-dits, qui racontent leur histoire à qui passe tout près.
 */
function surLaGrandeCarte(state: GameState, world: WorldMap, hero: HeroInstance, pas: number, trace: readonly MapCoord[]): GameEvent[] {
  if (pas < RENCONTRE.pasMinimum || hero.inTown || hero.rencontre || hero.pendingLevelUp) return [];
  if (state.turn < RENCONTRE.premierJour || hero.downUntilTurn > state.turn) return [];
  const clef = `rencontre.jour.${hero.owner}`;
  const clefVues = `rencontre.vues.${hero.owner}`;
  const clefTours = `rencontre.tours.${hero.owner}`;
  const depuis = state.turn - ledgerInt(state, clef, 0);
  if (depuis < 1) return [];
  let vues = (ledgerString(state, clefVues) ?? '').split(',').filter(Boolean);
  const croiser = (d: RencontreDef): GameEvent[] => {
    hero.rencontre = d.id;
    setLedgerInt(state, clef, state.turn);
    setLedgerString(state, clefVues, [...vues, d.id].join(','));
    return [{ type: 'EncounterMet', hero: hero.uid, encounter: d.id }];
  };

  const grande = defsDeLaGrande();
  const ici = grande.find((d) => d.pres && !vues.includes(d.id) && [...trace, hero.at].some((c) => chebyshev(c, d.pres!) <= PORTEE_D_UN_LIEU_DIT));
  if (ici) return croiser(ici);

  const enJeu = new Set(Object.values(state.heroes).map((h) => h.def));
  const route = [...defs(), ...grande.filter((d) => !d.pres && !d.surCommande && !(d.cousin && enJeu.has(d.cousin)))];
  let neuves = route.filter((d) => !vues.includes(d.id));
  if (!neuves.length) {
    if (state.turn < PREMIERE_REDITE) return [];
    vues = [...vues.filter((v) => grande.some((d) => d.pres && d.id === v)), ...vues.filter((v) => route.some((d) => d.id === v)).slice(-DERNIERES_VUES)];
    neuves = route.filter((d) => !vues.includes(d.id));
    setLedgerInt(state, clefTours, ledgerInt(state, clefTours, 0) + 1);
    setLedgerString(state, clefVues, vues.join(','));
  }
  const rythme = ledgerInt(state, clefTours, 0) > 0 || neuves.length <= PRESQUE_TOUT_DIT ? TOUT_DIT : neuves.length <= BIENTOT_TOUT_DIT.restantes ? BIENTOT_TOUT_DIT : RENCONTRE;
  if (depuis < rythme.repos) return [];
  const r = flux(state, hero, hero.at.col * 1000 + hero.at.row);
  if (depuis < rythme.certitude && nextInt(r, 1, 100) > RENCONTRE.chance) return [];
  const sol = terrainAt(world, hero.at.col, hero.at.row);
  const possibles = neuves.filter((d) => (d.des ?? 1) <= state.turn && (!d.terrains || d.terrains.includes(sol)));
  return possibles.length ? croiser(possibles[nextInt(r, 0, possibles.length - 1)]!) : [];
}

/** Motif de refus d'un choix, ou `null` s'il est possible. */
export function refusRencontre(state: GameState, hero: HeroInstance, choix: number): string | null {
  const d = hero.rencontre ? rencontreDef(hero.rencontre, state, hero) : null;
  if (!d) return 'Personne n’attend de réponse sur cette route.';
  const c = d.choix[choix];
  if (!c) return 'Cette réponse n’existe pas.';
  if (c.prix && !canPay(state, hero.owner, c.prix)) return 'Le trésor ne suit pas.';
  return null;
}

export function repondreRencontre(state: GameState, world: WorldMap, hero: HeroInstance, choix: number): GameEvent[] {
  const d = rencontreDef(hero.rencontre!, state, hero)!;
  const c = d.choix[choix]!;
  if (/^(lieu|solde):/.test(d.id)) return conclureUneAffaire(state, world, hero, d, choix);
  const events: GameEvent[] = [];
  if (c.prix) {
    const moins: Partial<Resources> = {};
    for (const k of RESOURCE_KEYS) if (c.prix[k]) moins[k] = -c.prix[k]!;
    events.push(...giveResources(state, hero.owner, moins, 'rencontre'));
  }
  const r = flux(state, hero, 77 + choix * 13);
  const issue = pickWeighted(r, c.issues.map((i) => ({ item: i, weight: i.poids })));
  delete hero.rencontre;
  const e = issue.effet ?? {};
  events.push({ type: 'EncounterResolved', hero: hero.uid, encounter: d.id, text: issue.texte, effect: e });
  if (d.id.startsWith('aventure:')) avancerAventure(state, hero, d.id, choix);
  events.push(...appliquer(state, world, hero, d.id, e, r));
  return events;
}

/** Le joueur a tranché : on paie et l'on visite, on accueille, on se bat, ou l'on passe son chemin. */
function conclureUneAffaire(state: GameState, world: WorldMap, hero: HeroInstance, d: RencontreDef, choix: number): GameEvent[] {
  const [genre, uid, solde] = d.id.split(':');
  const obj = state.objects[uid!]!;
  delete hero.rencontre;
  const events: GameEvent[] = [{ type: 'EncounterResolved', hero: hero.uid, encounter: d.id, text: '', effect: {} }];
  if (genre === 'solde') {
    if (choix > 0) return [...events, ...affronterLaGarde(state, world, hero, obj)];
    return [...events, ...enrolerLaCompagnie(state, hero, obj, Number(solde ?? 0)), ...visitObject(state, world, hero, obj), ...ramasserIci(state, world, hero)];
  }
  if (choix === d.choix.length - 1) {
    dataBag(obj, 'refus')[hero.owner] = true;
    /* on n'achète rien, mais on écoute : l'histoire du lieu, elle, est gratuite */
    return [...events, ...accrocherAventure(state, hero, obj)];
  }
  return [...events, ...visitObject(state, world, hero, obj, choix === 0 ? 'tout' : 'moitie')];
}

/** Un coffre, un prix ou une dame disent leur somme : elle ne grossit pas avec les semaines. */
const SOMMES_FIXES = /^(coffre|aventure|dame|grand_livre)/;

function appliquer(state: GameState, world: WorldMap, hero: HeroInstance, id: string, e: RencontreEffet, r: RngState): GameEvent[] {
  const out: GameEvent[] = [];
  if (e.ressources) {
    /* les bourses grossissent avec la partie : +20 % par semaine écoulée */
    const k = SOMMES_FIXES.test(id) ? 100 : 100 + 20 * (weekOf(state.turn) - 1);
    const delta: Partial<Resources> = {};
    for (const q of RESOURCE_KEYS) {
      const v = e.ressources[q];
      if (v) delta[q] = v > 0 ? Math.floor((v * k) / 100) : v;
    }
    out.push(...giveResources(state, hero.owner, delta, 'rencontre'));
  }
  if (e.marche) hero.movement = Math.max(0, hero.movement + e.marche);
  if (e.mana) hero.mana = Math.min(hero.manaMax, hero.mana + e.mana);
  for (const [kind, value] of [['morale', e.moral], ['fortune', e.fortune]] as const)
    if (value) {
      const garde = (hero.benedictions ?? []).filter((b) => state.turn <= b.jusquau && b.source !== `rencontre.${id}.${kind}`);
      hero.benedictions = [...garde, { kind, value, jusquau: state.turn + 6, source: `rencontre.${id}.${kind}` }];
    }
  if (e.vision) revealFog(state, world, hero.owner, hero.at, e.vision);
  if (e.troupes) {
    const f = state.players[hero.owner]!.faction;
    const t = content().creaturesOf(f, e.troupes.rang).find((x) => !x.upgraded);
    const n = Math.floor((e.troupes.nombre * (100 + 12 * (weekOf(state.turn) - 1))) / 100);
    if (t && !addToArmy(hero.army, t.id, n)) {
      /* plus un rang de libre : ils laissent leur solde et rentrent */
      out.push(...giveResources(state, hero.owner, { ecus: Math.floor(((t.cost.ecus ?? 0) * n) / 2) }, 'rencontre'));
    }
  }
  if (e.artefact) {
    const portes = new Set<ArtifactId>([...Object.values(hero.artifacts), ...hero.backpack] as ArtifactId[]);
    const l = Object.values(content().ARTIFACTS)
      .filter((a) => a.rarity === e.artefact && !portes.has(a.id))
      .map((a) => a.id)
      .sort();
    if (l.length) out.push(...acquireArtifact(state, hero, l[nextInt(r, 0, l.length - 1)]!));
  }
  if (e.objet) out.push(...acquireArtifact(state, hero, e.objet, true, true));
  if (e.xp) out.push(...grantXp(state, hero, e.xp));
  return out;
}

/** À la fin du tour, ceux qui attendaient une réponse sont repartis. */
export function oublierRencontres(state: GameState): void {
  for (const u of state.players[state.activePlayer]?.heroes ?? []) {
    const h = state.heroes[u];
    if (!h?.rencontre) continue;
    const coffre = /^coffre:(\d+)$/.exec(h.rencontre);
    /* Un coffre resté ouvert n'est pas perdu : faute de réponse, on a gardé l'or. */
    if (coffre) giveResources(state, h.owner, { ecus: Number(coffre[1]) }, 'coffre');
    /* Une compagnie qui a posé son prix attend la réponse : on ne lui passe pas sous le nez.
       Le Grand Livre non plus ne se referme pas : la page n'est lue qu'une fois dans la partie. */
    if (!h.rencontre.startsWith('solde:') && h.rencontre !== 'grand_livre') delete h.rencontre;
  }
}
