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
  type RencontreDef,
  type RencontreEffet,
  type Resources,
  type RngState,
  type WorldMap,
} from '../types.js';
import { createRng, nextInt, pickWeighted } from '../rng.js';
import { addToArmy, affronterLaGarde, content, revealFog, terrainAt } from '../core/index.js';
import { affaireDuLieu, enrolerLaCompagnie, offreDeLaCompagnie } from './affaires.js';
import { acquireArtifact } from './artifacts.js';
import { canPay, dataBag, giveResources, ledgerInt, ledgerString, milliers, setLedgerInt, setLedgerString } from './common.js';
import { grantXp } from './leveling.js';
import { visitObject } from './objects.js';

/** Jours sans rencontre avant que la route ne redevienne bavarde, puis certitude. */
export const RENCONTRE = { repos: 2, certitude: 5, chance: 38, pasMinimum: 3, premierJour: 2 } as const;

function defs(): readonly RencontreDef[] {
  return content().RENCONTRES ?? [];
}

/** L'expérience qu'on gagne à distribuer un coffre plutôt qu'à l'empocher. */
export const savoirDuCoffre = (ecus: number): number => Math.max(500, ecus - 500);

/** Le coffre a un choix à proposer, comme une rencontre : `coffre:<écus>`. */
function choixDuCoffre(ecus: number): RencontreDef {
  return {
    id: `coffre:${ecus}`,
    titre: 'Un coffre sous les fougères',
    texte: 'Cerclé de fer, lourd, et sans propriétaire à portée de voix. Un paysan vous regarde. Il ne dit rien, mais il le dit fort.',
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
  if (coffre) return choixDuCoffre(Number(coffre[1]));
  return defs().find((r) => r.id === id) ?? null;
}

function flux(state: GameState, hero: HeroInstance, sel: number): RngState {
  let h = 2166136261;
  for (const c of `${hero.uid}|${state.turn}|${sel}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return createRng((state.seed ^ h) >>> 0, 0x5eed + sel);
}

/** Tente une rencontre après une marche de `pas` cases. */
export function tenterRencontre(state: GameState, world: WorldMap, hero: HeroInstance, pas: number): GameEvent[] {
  const p = state.players[hero.owner];
  if (!p || p.kind !== 'humain' || state.phase !== 'aventure') return [];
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
    return [...events, ...enrolerLaCompagnie(state, hero, obj, Number(solde ?? 0)), ...visitObject(state, world, hero, obj)];
  }
  if (choix === d.choix.length - 1) {
    dataBag(obj, 'refus')[hero.owner] = true;
    return events;
  }
  return [...events, ...visitObject(state, world, hero, obj, choix === 0 ? 'tout' : 'moitie')];
}

function appliquer(state: GameState, world: WorldMap, hero: HeroInstance, id: string, e: RencontreEffet, r: RngState): GameEvent[] {
  const out: GameEvent[] = [];
  if (e.ressources) {
    /* les bourses grossissent avec la partie : +20 % par semaine écoulée */
    const k = id.startsWith('coffre:') ? 100 : 100 + 20 * (weekOf(state.turn) - 1);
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
    /* Une compagnie qui a posé son prix attend la réponse : on ne lui passe pas sous le nez. */
    if (!h.rencontre.startsWith('solde:')) delete h.rencontre;
  }
}
