/**
 * Les hauts faits d'une partie : ce que l'affiche de la fin raconte.
 *
 * Rien ici ne pèse sur le jeu. Les clefs portent le nom de la maison : pendant la partie, le serveur ne montre à chacun
 * que les siennes ; à la fin, tout le monde voit tout.
 */
import type { CombatState, CombatUnit, GameState, PlayerId } from '../types.js';
import { content, regles } from '../core/index.js';
import { LEDGER_UID, ledgerInt, setLedgerInt, setLedgerString } from './common.js';

/** La bataille la plus folle qu'une maison ait gagnée : celle où il est tombé le plus de monde, comté en force. */
export interface BatailleFolle {
  jour: number;
  gagnant: PlayerId;
  /** `null` : des gardiens, qui ne portent la bannière de personne */
  perdant: PlayerId | null;
  /** la cité assiégée, s'il y en avait une */
  cite: string | null;
  tombes: number;
  debout: number;
  force: number;
}

const clef = (quoi: 'folle' | 'gagnees' | 'pas', p: PlayerId): string => `faits.${quoi}.${p}`;

const tombes = (u: CombatUnit): number => Math.max(0, u.startCount - (u.alive ? u.count : 0));

/** Une bataille vient de finir, et `c` dit comment. */
export function noterLaBataille(state: GameState, c: CombatState): void {
  const gagnant = c.winner === 0 ? c.attacker.player : c.winner === 1 ? c.defender.player : null;
  if (!regles(state).grandeFin || !gagnant || c.winner === null) return;
  setLedgerInt(state, clef('gagnees', gagnant), ledgerInt(state, clef('gagnees', gagnant)) + 1);
  /* les invocations n'ont ni famille ni tombe */
  const troupes = c.units.filter((u) => u.slot >= 0);
  const force = troupes.reduce((n, u) => n + tombes(u) * (content().CREATURES[u.creature]?.power ?? 0), 0);
  const avant = lire(state, gagnant);
  if (avant && avant.force >= force) return;
  const perdant = c.winner === 0 ? c.defender.player : c.attacker.player;
  const debout = troupes.reduce((n, u) => n + (u.side === c.winner && u.alive ? u.count : 0), 0);
  setLedgerString(state, clef('folle', gagnant), [state.turn, perdant ?? '', c.defender.town ?? '', troupes.reduce((n, u) => n + tombes(u), 0), debout, force].join('|'));
}

export function noterLaMarche(state: GameState, player: PlayerId, pas: number): void {
  if (regles(state).grandeFin) setLedgerInt(state, clef('pas', player), ledgerInt(state, clef('pas', player)) + pas);
}

function lire(state: GameState, gagnant: PlayerId): BatailleFolle | null {
  const brut = state.objects[LEDGER_UID]?.data[clef('folle', gagnant)];
  if (typeof brut !== 'string') return null;
  const [jour, perdant, cite, tombes, debout, force] = brut.split('|');
  return { jour: Number(jour), gagnant, perdant: (perdant || null) as PlayerId | null, cite: cite || null, tombes: Number(tombes), debout: Number(debout), force: Number(force) };
}

export interface HautsFaits {
  /** la plus folle de toutes, ou rien si l'on ne s'est pas battu */
  folle: BatailleFolle | null;
  /** batailles gagnées et cases parcourues, par maison */
  gagnees: Partial<Record<PlayerId, number>>;
  pas: Partial<Record<PlayerId, number>>;
}

/** Lecture seule ; `null` dans les parties d'avant, qui ne retenaient rien. */
export function hautsFaits(state: GameState): HautsFaits | null {
  if (!regles(state).grandeFin) return null;
  const note = (quoi: 'gagnees' | 'pas'): HautsFaits['pas'] => Object.fromEntries(state.turnOrder.map((p) => [p, Number(state.objects[LEDGER_UID]?.data[clef(quoi, p)] ?? 0)]));
  const folles = state.turnOrder.map((p) => lire(state, p)).filter((b) => b !== null);
  /* entre maisons d'abord : une dispute de famille se raconte mieux qu'un nid de guêpes */
  const rang = (b: BatailleFolle): number => b.force + (b.perdant ? 1e9 : 0);
  return { folle: folles.sort((a, b) => rang(b) - rang(a))[0] ?? null, gagnees: note('gagnees'), pas: note('pas') };
}
