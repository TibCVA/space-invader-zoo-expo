/**
 * AUX REMPARTS, ENTRE COUSINS.
 *
 * Un cousin en attaque un autre : la bataille s'ouvre dans le tour de l'attaquant, et l'attaqué est appelé. S'il répond,
 * il commande ses troupes coup par coup depuis son propre écran. Sinon ses capitaines (`chooseCombatAction`) les mènent,
 * comme ils l'ont toujours fait, et l'attaquant n'attend personne.
 *
 * Aucune minuterie ici : l'attaquant est devant son écran, c'est son navigateur qui joue le capitaine quand le délai est
 * passé, et le serveur vérifie seulement qu'il l'est. Une bataille laissée en plan ne coûte donc rien à personne.
 */
import { DEFENSE, type DefendRequest, type PartyCoup, type PartyDefense } from '@auvergne/protocol';
import { activeUnit, type Command, type GameState, type PlayerId } from '@auvergne/engine';
import type { StoredDefense, StoredParty, StoredSeat } from './storage/index.js';

/* ── Qui est devant son écran ───────────────────────────────────────────── */

/** Dernier signe de vie, par partie et par clef (jeton, ou identité du navigateur). Perdu au redémarrage, refait en cinq secondes. */
const vus = new Map<string, number>();

export function noterPresence(code: string, clef: string, maintenant = Date.now()): void {
  if (vus.size > 5_000) for (const [k, t] of vus) if (maintenant - t > DEFENSE.presentMs) vus.delete(k);
  vus.set(`${code} ${clef}`, maintenant);
}

/** Vrai si l'un des appareils de cette bannière a la partie sous les yeux. */
export function estPresent(party: StoredParty, slot: PlayerId, maintenant = Date.now()): boolean {
  const seat = siege(party, slot);
  const appareils = Object.entries(party.appareils ?? {}).filter(([, s]) => s === slot);
  return [seat?.jeton, seat?.identite, ...appareils.map(([identite]) => identite)].some(
    (clef) => clef && maintenant - (vus.get(`${party.code} ${clef}`) ?? 0) < DEFENSE.presentMs,
  );
}

/* ── La bataille en cours ───────────────────────────────────────────────── */

const siege = (party: StoredParty, slot: PlayerId): StoredSeat | undefined => party.joueurs.find((s) => s.slot === slot);
const estUnCousin = (party: StoredParty, slot: PlayerId): boolean => siege(party, slot)?.kind === 'humain';

/** La bataille qui oppose deux cousins en ce moment, ou `null`. */
export function defenseEnCours(party: StoredParty): StoredDefense | null {
  const d = party.defense;
  return d && d.fin === undefined && estUnCousin(party, d.joueur) ? d : null;
}

/** Vrai si l'attaqué commande lui-même ses troupes. */
const commande = (d: StoredDefense): boolean => d.etat === 'range' || d.etat === 'tient';

/** Vrai si cette bannière défend sa place en personne : elle donne alors des ordres hors de son tour. */
export function tientLesRemparts(party: StoredParty, moi: PlayerId): boolean {
  const d = defenseEnCours(party);
  return d !== null && d.joueur === moi && commande(d);
}

/** Vrai si l'on montre la bataille à cette bannière bien que ce ne soit pas son tour. */
export function voitLaBataille(party: StoredParty, moi: PlayerId): boolean {
  const d = defenseEnCours(party);
  return d !== null && d.joueur === moi && d.etat !== 'cede';
}

/** Une bataille s'ouvre, ou se règle : à appeler chaque fois que l'état change. */
export function sonnerLaCloche(party: StoredParty, state: GameState, quand: string): void {
  const c = state.phase === 'combat' ? state.combat : null;
  const joueur = c?.defender.player ?? null;
  const d = party.defense;
  if (c === null || joueur === null || joueur === state.activePlayer || !estUnCousin(party, joueur)) {
    if (d && d.fin === undefined) d.fin = party.seq;
    return;
  }
  if (d?.combat === c.id && d.fin === undefined) return;
  party.defense = { combat: c.id, attaquant: state.activePlayer, joueur, etat: 'appel', depuis: quand, reponse: party.seq, debut: party.seq };
}

/** L'attaquant joue sur une page d'avant : elle mènerait les troupes d'en face sans attendre. Comme avant, donc. */
export function attaquantDepasse(party: StoredParty): void {
  const d = defenseEnCours(party);
  if (d?.debut === party.seq) d.etat = 'cede';
}

/** L'attaqué répond à l'appel. Retourne le refus, s'il y en a un ; `party.seq` compte déjà cette réponse. */
export function repondre(party: StoredParty, state: GameState, moi: PlayerId, r: DefendRequest, quand: string): string | null {
  const d = defenseEnCours(party);
  const c = state.combat;
  if (d === null || c === null || d.joueur !== moi || d.combat !== r.combat || c.id !== r.combat) return 'Cette bataille est déjà finie.';
  if (r.reponse === 'non') d.etat = 'cede';
  else if (r.reponse === 'oui') d.etat = commande(d) ? d.etat : c.placement ? 'range' : 'tient';
  else if (d.etat === 'range') d.etat = 'tient';
  d.depuis = quand;
  d.reponse = party.seq;
  return null;
}

/* ── Les ordres ─────────────────────────────────────────────────────────── */

/** Ranger une troupe ou montrer un mur n'attend le tour de personne, et ne presse personne. */
export const sansTour = (c: Command): boolean => c.type === 'CombatAction' && (c.action.kind === 'place' || c.action.kind === 'aim');

/**
 * Pourquoi cet ordre est refusé, ou `null`. Quand le délai du défenseur est passé, l'ordre de l'attaquant est admis et ses
 * capitaines prennent le relais. `refuserTriche` vérifie à part que chacun ne touche qu'à ses troupes.
 */
export function jugerLOrdre(party: StoredParty, state: GameState, ordre: Command, moi: PlayerId, seqAttendu: number, maintenant = Date.now()): string | null {
  const d = defenseEnCours(party);
  const c = state.combat;
  if (d === null || c === null || c.id !== d.combat || !commande(d)) return null;

  if (moi === d.joueur) {
    /* « prêt » se dit une fois : l'assaillant donne le signal sur ce qu'il voit */
    if (sansTour(ordre)) return d.etat === 'range' ? null : 'Vos troupes ont pris leur place.';
    if (ordre.type !== 'CombatAction') return 'La bataille est à moitié la vôtre : l’autre moitié veut la finir à la main.';
    if (c.placement) return 'C’est à l’assaillant de donner le signal.';
    return activeUnit(c)?.side === 1 ? null : 'Attendez le tour d’une de vos troupes.';
  }

  const nom = siege(party, d.joueur)?.nom ?? 'Votre adversaire';
  if (ordre.type === 'AutoResolveCombat') return `${nom} défend en personne : pas de raccourci, il faut se battre.`;
  if (ordre.type !== 'CombatAction' || sansTour(ordre)) return null;
  /* il a joué avant d'apprendre que l'autre arrivait : son ordre vaut encore */
  const ignorait = seqAttendu < d.reponse;
  const attente = maintenant - Date.parse(d.depuis);
  if (c.placement) {
    if (d.etat === 'range' && !ignorait && attente < DEFENSE.rangementMs) return `${nom} range encore ses troupes.`;
    d.etat = 'tient';
    if (ordre.action.kind === 'start') return null;
  }
  if (activeUnit(c)?.side !== 1 || ignorait) return null;
  if (attente < DEFENSE.coupMs) return `${nom} réfléchit : c’est à ses troupes de jouer.`;
  d.etat = 'appel';
  return null;
}

/* ── Ce qu'on en dit aux deux cousins ───────────────────────────────────── */

export function defensePublique(party: StoredParty, moi: PlayerId, maintenant = Date.now()): PartyDefense | undefined {
  const d = defenseEnCours(party);
  if (d === null || (moi !== d.joueur && moi !== d.attaquant)) return undefined;
  const { combat, joueur, etat } = d;
  return { combat, joueur, etat, present: estPresent(party, joueur, maintenant), attenteMs: Math.max(0, maintenant - Date.parse(d.depuis)) };
}

/** Les ordres donnés par l'autre depuis `depuis`, pour les rejouer à l'écran. La fin de la bataille en fait partie. */
export function coupsDepuis(party: StoredParty, moi: PlayerId, depuis: number): PartyCoup[] {
  const d = party.defense;
  if (!d || (moi !== d.attaquant && (moi !== d.joueur || d.etat === 'cede'))) return [];
  const out: PartyCoup[] = [];
  for (const { seq, joueur, commande: ordre } of party.commandes)
    if (seq > Math.max(depuis, d.debut) && seq <= (d.fin ?? Infinity) && joueur !== moi && ordre.type === 'CombatAction') out.push({ seq, joueur, action: ordre.action });
  return out;
}
