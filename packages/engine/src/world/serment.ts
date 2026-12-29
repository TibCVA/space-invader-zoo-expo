/**
 * Le serment du comté : comment une grande guerre finit avant d'ennuyer.
 *
 * Sur vingt grandes guerres mesurées, une maison dominait dès le centième jour et la partie en durait encore cinquante
 * à faire le ménage. Désormais, qui tient assez de cités, ou un peu moins avec la Maison du Trésor, se voit promettre
 * le comté : les autres ont quatorze jours pour lui en reprendre une. Le compte est public, comme toute fin de partie.
 */
import type { GameEvent, GameState, PlayerId } from '../types.js';
import { regles, soireeDe, type Serment } from '../core/index.js';
import { LEDGER_UID, alivePlayers, ledgerString, notice, playerName, pluralize, setLedgerString, treasuryHolder } from './common.js';

/* `victoire.` : le serveur laisse voir cette clef à toutes les bannières. */
const CLEF = 'victoire.serment';
const RAPPELS: readonly number[] = [7, 3, 2, 1];

/** La règle du serment dans cette partie ; une soirée a déjà son dernier jour, et les parties d'avant n'en ont pas. */
export const regleDuSerment = (state: GameState): Serment | null => (soireeDe(state) ? null : regles(state).serment);

export interface SeuilDuSerment {
  /** cités du pays, bourgs compris */
  total: number;
  /** ce qu'il en faut */
  cites: number;
  /** ce qu'il en faut à qui tient la Maison du Trésor */
  avecTresor: number;
}

export function seuilDuSerment(state: GameState): SeuilDuSerment | null {
  const r = regleDuSerment(state);
  if (!r) return null;
  const total = Object.keys(state.towns).length;
  return { total, cites: Math.ceil((total * r.partBp) / 10000), avecTresor: Math.ceil((total * r.avecTresorBp) / 10000) };
}

export interface SermentEnCours {
  player: PlayerId;
  /** le jour où le pays a basculé */
  depuis: number;
  /** jours qui restent aux autres pour l'empêcher */
  reste: number;
  /** le dernier matin où l'on a compté les cités */
  vu: number;
  /** il a perdu le pays dans la journée : il a jusqu'au matin pour le reprendre */
  perdPied: boolean;
}

/** À qui le comté s'apprête à prêter serment. Lecture seule. */
export function sermentEnCours(state: GameState): SermentEnCours | null {
  const r = regleDuSerment(state);
  const note = state.objects[LEDGER_UID]?.data[CLEF];
  if (!r || typeof note !== 'string' || !note) return null;
  const [player, jour, vu, pied] = note.split(':') as [PlayerId, string, string, string?];
  return { player, depuis: Number(jour), vu: Number(vu), perdPied: pied !== undefined, reste: Math.max(0, Number(jour) + r.jours - state.turn) };
}

/** Qui tient le pays ce matin : la part de cités d'abord, la Maison du Trésor ensuite. */
export function maitreDuPays(state: GameState): PlayerId | null {
  const seuil = seuilDuSerment(state);
  if (!seuil) return null;
  const tenues = (p: PlayerId): number => state.players[p]?.towns.length ?? 0;
  const tresor = treasuryHolder(state);
  const debout = alivePlayers(state);
  /* moitié contre moitié, il faut en tenir plus que l'autre, ou tenir le Trésor */
  const [premier, second] = debout.filter((p) => tenues(p) >= seuil.cites).sort((a, b) => tenues(b) - tenues(a));
  if (premier && !(second && tenues(second) === tenues(premier))) return premier;
  return debout.find((p) => p === tresor && tenues(p) >= seuil.avecTresor) ?? null;
}

/**
 * Ouvre, rappelle ou rompt le serment. Rend le vainqueur quand les jours sont écoulés.
 * Idempotente dans une même journée, comme `checkVictory` qui l'appelle : seul le matin compte.
 */
export function suivreLeSerment(state: GameState, events: GameEvent[]): PlayerId | null {
  const r = regleDuSerment(state);
  if (!r) return null;
  const avant = sermentEnCours(state);
  const maitre = maitreDuPays(state);
  const noter = (de: number, perd = false): void => setLedgerString(state, CLEF, `${avant?.player ?? maitre}:${de}:${state.turn}${perd ? ':perd' : ''}`);

  /* on compte les cités le matin : une cité prise et reprise dans la journée ne rompt rien */
  if (avant && avant.vu === state.turn) {
    if (avant.player !== maitre && !avant.perdPied) {
      noter(avant.depuis, true);
      events.push(notice(null, `${playerName(state, avant.player)} perd pied : si rien n’est repris avant demain matin, le serment du comté sera rompu.`, 'warn'));
    }
    return null;
  }

  if (avant && avant.player !== maitre) {
    setLedgerString(state, CLEF, '');
    events.push(notice(null, `${playerName(state, avant.player)} ne tient plus le pays : le serment du comté est rompu.`, 'warn'));
  }
  if (!maitre) return null;

  if (avant?.player !== maitre) {
    setLedgerString(state, CLEF, `${maitre}:${state.turn}:${state.turn}`);
    const n = state.players[maitre]!.towns.length;
    const tresor = n < seuilDuSerment(state)!.cites ? ' et la Maison du Trésor' : '';
    events.push(
      notice(
        null,
        `${playerName(state, maitre)} tient ${pluralize(n, 'cité', 'cités')} sur ${Object.keys(state.towns).length}${tresor}. ` +
          `Dans ${pluralize(r.jours, 'jour', 'jours')}, le comté lui prêtera serment. Pour l’empêcher, il suffit de lui en reprendre assez.`,
        'danger',
      ),
    );
    return null;
  }

  noter(avant.depuis);
  if (avant.perdPied) events.push(notice(null, `${playerName(state, maitre)} a repris pied avant la nuit : le compte du serment continue.`, 'warn'));
  const reste = avant.reste;
  if (reste <= 0) return maitre;
  const clefDuRappel = `${CLEF}.rappel`;
  const rappel = `${maitre}:${avant.depuis}:${reste}`;
  if (RAPPELS.includes(reste) && ledgerString(state, clefDuRappel) !== rappel) {
    setLedgerString(state, clefDuRappel, rappel);
    const nom = playerName(state, maitre);
    events.push(notice(null, reste === 1 ? `Demain, le comté prête serment à ${nom}. C’est aujourd’hui ou jamais.` : `Encore ${pluralize(reste, 'jour', 'jours')} avant que le comté prête serment à ${nom}.`, 'danger'));
  }
  return null;
}
