/**
 * Les assauts : chaque semaine, des routiers à la solde d'une maison de l'ordinateur marchent sur une cité d'un joueur.
 *
 * Ils s'annoncent le lundi et frappent le mercredi, au moment où le joueur rend la main. Il est donc toujours là pour se
 * défendre, même en ligne, et il a trois jours pour rappeler un héros ou lever du monde. Les routiers pillent et repartent :
 * une cité mal gardée coûte cher, elle ne coûte pas la partie. La Trêve ne les arrête pas, ils ne l'ont pas signée.
 */
import { weekOf, type ArmyStack, type Assaut, type GameEvent, type GameState, type PlayerId, type Resources, type TownState } from '../types.js';
import { armyPower } from './economy.js';
import { content } from './registry.js';
import { regles } from './regles.js';
import { RESOURCE_KEYS } from '../types.js';

/** Part des forces du joueur que pèse la bande, selon le caractère de la maison qui la paie. */
const POIDS_BP: Readonly<Record<string, number>> = { prudent: 1800, equilibre: 3200, agressif: 4200, expert: 5000 };

/** Ce que les routiers emportent d'un trésor mal gardé. */
const PILLAGE_BP = 2500;

/** Les forces d'une maison : ses héros debout, et ce qui garde ses murs. */
function forces(state: GameState, p: PlayerId): number {
  const maison = state.players[p]!;
  const heros = maison.heroes.reduce((n, u) => n + ((state.heroes[u]?.downUntilTurn ?? Infinity) <= state.turn ? armyPower(state.heroes[u]!.army) : 0), 0);
  return maison.towns.reduce((n, t) => n + armyPower(state.towns[t]?.garrison ?? []), heros);
}

/** Une bande de cette puissance : des petits rangs surtout, et des plus grands à mesure que les semaines passent. */
function bande(faction: TownState['faction'], semaine: number, puissance: number): ArmyStack[] {
  const rangs = Math.min(6, 2 + Math.floor(semaine / 2));
  const l: ArmyStack[] = [];
  for (let rang = rangs; rang >= 1; rang--) {
    const id = `${faction}_t${rang}${semaine >= 6 && rang <= 3 ? '_up' : ''}`;
    const force = content().CREATURES[id]?.power ?? 0;
    const count = force > 0 ? Math.floor(puissance / rangs / force) : 0;
    if (count > 0 || (rang === 1 && force > 0)) l.push({ creature: id, count: Math.max(count, 5) });
  }
  return l.reverse();
}

/** Le lundi : qui sera attaqué cette semaine, où, et par combien. */
export function preparerLesAssauts(state: GameState): GameEvent[] {
  const des = regles(state).assautsDesLaSemaine;
  const semaine = weekOf(state.turn);
  delete state.assauts;
  if (!des || semaine < des) return [];
  const debout = state.turnOrder.filter((p) => state.players[p]?.alive);
  const payeurs = debout.filter((p) => state.players[p]!.kind === 'ia');
  if (!payeurs.length) return [];
  const l: Assaut[] = [];
  const events: GameEvent[] = [];
  for (const [i, joueur] of debout.filter((p) => state.players[p]!.kind === 'humain').entries()) {
    const cites = state.players[joueur]!.towns.flatMap((t) => state.towns[t] ?? []).sort((a, b) => Number(b.isCapital) - Number(a.isCapital) || (a.uid < b.uid ? -1 : 1));
    const cite = cites[(semaine - des) % Math.max(1, cites.length)];
    if (!cite) continue;
    const solde = payeurs[(semaine + i) % payeurs.length]!;
    const { faction, aiProfile, name } = state.players[solde]!;
    /* la première bande est un avertissement ; les suivantes grossissent */
    const elan = Math.min(13000, 7000 + 1500 * (semaine - des));
    const puissance = Math.floor((forces(state, joueur) * (POIDS_BP[aiProfile ?? 'equilibre'] ?? 3200) * elan) / 1e8);
    l.push({ joueur, cite: cite.uid, jour: state.turn + 2, solde, armee: bande(faction, semaine, Math.max(puissance, 150 * semaine)) });
    events.push({
      type: 'Notice',
      player: joueur,
      text: `Des routiers payés par ${name} marchent sur ${cite.name}. Ils seront sous les murs mercredi, à la fin de votre tour.`,
      severity: 'danger',
    });
  }
  if (l.length) state.assauts = l;
  return events;
}

/** L'assaut qui attend ce joueur ce soir, retiré de la liste ; `null` si la cité a changé de mains entre-temps. */
export function assautDuSoir(state: GameState, joueur: PlayerId): Assaut | null {
  const a = state.assauts?.find((x) => x.joueur === joueur && x.jour <= state.turn);
  if (!a) return null;
  state.assauts = state.assauts!.filter((x) => x !== a);
  if (!state.assauts.length) delete state.assauts;
  return state.towns[a.cite]?.owner === joueur ? a : null;
}

/** Les murs ont cédé : la garnison est dispersée, un quart du trésor s'en va, et la cité reste à sa maison. */
export function piller(state: GameState, cite: TownState): GameEvent[] {
  const joueur = cite.owner;
  const maison = joueur ? state.players[joueur] : null;
  cite.garrison = cite.garrison.map(() => null);
  if (!joueur || !maison) return [];
  const delta: Partial<Resources> = {};
  for (const k of RESOURCE_KEYS) {
    const pris = Math.floor((maison.resources[k] * PILLAGE_BP) / 10000);
    if (!pris) continue;
    maison.resources[k] -= pris;
    delta[k] = -pris;
  }
  return [
    { type: 'ResourcesChanged', player: joueur, delta, reason: `Pillage de ${cite.name}` },
    { type: 'Notice', player: joueur, text: `Les routiers pillent ${cite.name} et repartent avec un quart du trésor. Les murs, eux, sont encore à vous.`, severity: 'danger' },
  ];
}

/** Les routiers en déroute laissent leur caisse derrière eux. */
export function rancon(state: GameState, cite: TownState): GameEvent[] {
  const joueur = cite.owner;
  const maison = joueur ? state.players[joueur] : null;
  if (!joueur || !maison) return [];
  const delta: Partial<Resources> = { ecus: 400 * weekOf(state.turn), fer: 2, sel: 2, essence: 2 };
  for (const [k, n] of Object.entries(delta) as [keyof Resources, number][]) maison.resources[k] += n;
  return [
    { type: 'ResourcesChanged', player: joueur, delta, reason: 'La caisse des routiers' },
    { type: 'Notice', player: joueur, text: `${cite.name} a tenu. Les routiers s’enfuient en oubliant leur caisse.`, severity: 'info' },
  ];
}
