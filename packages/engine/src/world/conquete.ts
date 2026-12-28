/**
 * Le Meilleur Conquérant : comment se gagne la partie d'une soirée.
 *
 * On compte ce qu'on a pris et qu'on tient encore, et les rivaux battus. Jamais le trésor, l'armée ni le temps passé
 * derrière ses murs : l'ancien score les payait, et le clan qui ne bougeait pas gagnait trois fois sur quatre.
 */
import type { GameState, PlayerId } from '../types.js';
import { soireeDe } from '../core/index.js';
import { LEDGER_UID, ledgerInt, setLedgerInt } from './common.js';

export type NatureDeConquete = 'capitales' | 'bourgs' | 'tresor' | 'lieux' | 'batailles';

export interface LigneDeConquete {
  nature: NatureDeConquete;
  nombre: number;
  points: number;
}

export interface Conquete {
  player: PlayerId;
  total: number;
  /** une ligne par nature, toujours les cinq et dans le même ordre */
  lignes: LigneDeConquete[];
}

/* Ces deux clefs commencent par `victoire.` : le serveur les laisse voir à toutes les bannières. */
const clefBatailles = (p: PlayerId): string => `victoire.batailles.${p}`;
/** Ce que le serveur dit tenir un rival, quand il cache lesquels. */
export const clefLieuxTenus = (p: PlayerId): string => `victoire.lieux.${p}`;

/** Lecture seule : un écran qui regarde ne doit pas ouvrir de registre dans la partie. */
const note = (state: GameState, clef: string): number => Number(state.objects[LEDGER_UID]?.data[clef] ?? 0);

/** Un clan vient d'en battre un autre : cela se retient, dans une soirée seulement. */
export function compterLaBataille(state: GameState, gagnant: PlayerId): void {
  if (soireeDe(state)) setLedgerInt(state, clefBatailles(gagnant), ledgerInt(state, clefBatailles(gagnant)) + 1);
}

/** Mines et demeures qui portent la bannière de ce clan. */
export function lieuxTenus(state: GameState, player: PlayerId): number {
  let n = 0;
  for (const o of Object.values(state.objects)) if (o.owner === player && (o.kind === 'mine' || o.kind === 'demeure')) n++;
  return Math.max(n, note(state, clefLieuxTenus(player)));
}

/** Le compte d'un clan, ligne par ligne ; tout à zéro si la partie n'est pas celle d'une soirée. */
export function conquete(state: GameState, player: PlayerId): Conquete {
  const bareme = soireeDe(state)?.points;
  const cites = (state.players[player]?.towns ?? []).map((u) => state.towns[u]).filter((t) => t !== undefined);
  const capitales = cites.filter((t) => t.isCapital).length;
  const tresor = Object.values(state.objects).some((o) => o.kind === 'maison_tresor' && o.owner === player) ? 1 : 0;
  const lignes: LigneDeConquete[] = (
    [
      ['capitales', capitales, bareme?.capitale],
      ['bourgs', cites.length - capitales, bareme?.bourg],
      ['tresor', tresor, bareme?.tresor],
      ['lieux', lieuxTenus(state, player), bareme?.lieu],
      ['batailles', note(state, clefBatailles(player)), bareme?.bataille],
    ] as const
  ).map(([nature, nombre, valeur = 0]) => ({ nature, nombre, points: nombre * valeur }));
  return { player, total: lignes.reduce((a, l) => a + l.points, 0), lignes };
}

const nombreDe = (c: Conquete, nature: NatureDeConquete): number => c.lignes.find((l) => l.nature === nature)?.nombre ?? 0;

/**
 * Les clans debout d'abord, du meilleur conquérant au moins bon. À égalité de points : le plus de batailles gagnées,
 * puis de cités, puis de lieux ; s'il n'y a toujours rien entre eux, le dernier à jouer chaque jour passe devant.
 */
export function classementDesConquerants(state: GameState): Conquete[] {
  const debout = (c: Conquete): number => (state.players[c.player]?.alive ? 1 : 0);
  const cites = (c: Conquete): number => nombreDe(c, 'capitales') + nombreDe(c, 'bourgs');
  return state.turnOrder
    .map((p) => conquete(state, p))
    .sort(
      (a, b) =>
        debout(b) - debout(a) ||
        b.total - a.total ||
        nombreDe(b, 'batailles') - nombreDe(a, 'batailles') ||
        cites(b) - cites(a) ||
        nombreDe(b, 'lieux') - nombreDe(a, 'lieux') ||
        state.turnOrder.indexOf(b.player) - state.turnOrder.indexOf(a.player),
    );
}

/** Jours qu'il reste à jouer, aujourd'hui compris ; `null` dans une grande partie. */
export function joursAvantLaFin(state: GameState): number | null {
  const soiree = soireeDe(state);
  return soiree ? Math.max(0, soiree.jours - state.turn + 1) : null;
}
