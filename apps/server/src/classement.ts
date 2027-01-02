/**
 * LE CLASSEMENT MONDIAL — combien vaut une partie finie, et qui est devant.
 *
 * Les points se calculent ici, à partir de l'état de la partie, jamais d'un
 * nombre envoyé par le navigateur. Une partie en ligne est jouée et jugée par le
 * serveur : son compte est sûr. Une partie contre l'ordinateur se joue sur
 * l'appareil : on relit son état, on vérifie son empreinte (`routes/saves.ts`),
 * et on exige de l'avoir vue durer. Qui sait fabriquer un faux état de toutes
 * pièces passera quand même ; rejouer chaque partie demanderait de refaire aussi
 * les journées de l'ordinateur, qui dépendent des réglages de l'appareil.
 */
import { BAREME, deserializeState, type Compte, type LigneClassement } from '@auvergne/protocol';
import { soireeDe, standings, type GameState, type PlayerId } from '@auvergne/engine';
import { describe, seatOfIdentity, type LigneStockee, type Storage, type StoredJoueur, type StoredParty } from './storage/index.js';

/**
 * Une partie solo finie moins de cinq minutes après sa première sauvegarde n'a
 * pas été jouée, sauf si son journal dit le contraire : jouée dans un train sans
 * réseau, elle arrive d'un coup, déjà finie.
 */
export const DUREE_MINIMUM_MS = 5 * 60_000;
const ORDRES_PAR_JOUR = 2;

/** Le tableau gardé sous la main : une autre instance du service peut écrire pendant une mise en ligne. */
const FRAICHEUR_MS = 30_000;

/** Seul contre l'ordinateur, la partie s'arrête aussi quand sa maison tombe : les ordinateurs ne jouent pas entre eux. */
export const soloFinie = (s: GameState): boolean => s.phase === 'termine' || Object.values(s.players).some((p) => p.kind === 'humain' && !p.alive);

/**
 * Le compte d'une partie finie pour la maison `moi`. `null` si elle n'est pas finie.
 * `horsCompte` : les maisons qui ne valent rien — celles du même joueur, qui ne se bat pas lui-même.
 */
export function compter(state: GameState, moi: PlayerId, enLigne: boolean, horsCompte: ReadonlySet<PlayerId> = new Set()): Compte | null {
  const maison = state.players[moi];
  if (maison === undefined || (state.phase !== 'termine' && (enLigne || maison.alive))) return null;
  /* le vainqueur d'abord, puis les maisons debout dans l'ordre du jeu, puis les maisons tombées */
  const place = (p: PlayerId): number => (p === state.winner ? 0 : state.players[p].alive ? 1 : 2);
  const ordre = standings(state).map((r) => r.player).sort((a, b) => place(a) - place(b));
  const rang = ordre.indexOf(moi) + 1;
  const battues = maison.alive ? ordre.slice(rang).filter((p) => !horsCompte.has(p)) : [];
  const ordinateurs = battues.filter((p) => state.players[p].kind === 'ia');
  /* hors ligne, rien ne prouve que le voisin existe */
  const cousins = enLigne ? battues.length - ordinateurs.length : 0;
  const victoire = state.winner === moi;
  const guerre = soireeDe(state) === null;
  const mise = ordinateurs.reduce((s, p) => s + BAREME.ordinateur[state.players[p].aiProfile ?? 'equilibre'], cousins * BAREME.cousin);
  const points = state.turn < BAREME.jours ? 0 : mise * (victoire ? BAREME.victoire : 1) * (guerre ? BAREME.guerre : 1);
  return { points, victoire, rang, maisons: ordre.length, cousins, ordinateurs: ordinateurs.length, guerre };
}

export interface Verdict {
  compte: Compte | null;
  raison: string | null;
}
const refus = (raison: string): Verdict => ({ compte: null, raison });

export class Classement {
  private tableau: { lignes: readonly LigneStockee[]; lu: number } | null = null;

  constructor(
    private readonly storage: Storage,
    private readonly signaler: (raison: string) => void = () => undefined,
    /** Entre inconnus, une maison qui n'a fait que finir ses tours n'a pas été battue : elle n'a pas joué. */
    private readonly publique = false,
  ) {}

  /** À appeler dès qu'un nom, un pays ou un compte a changé. */
  oublier(): void {
    this.tableau = null;
  }

  private async lignes(): Promise<readonly LigneStockee[]> {
    if (this.tableau === null || Date.now() - this.tableau.lu > FRAICHEUR_MS) this.tableau = { lignes: await this.storage.listClassement(), lu: Date.now() };
    return this.tableau.lignes;
  }

  /** Le tableau, tel qu'on le montre : rangs comptés dans le pays demandé, et jamais un identifiant. */
  async lire(moi: StoredJoueur | null, pays?: string): Promise<{ lignes: LigneClassement[]; moi: LigneClassement | null }> {
    const lignes = (await this.lignes()).filter((l) => pays === undefined || l.pays === pays).map(({ joueur, ...l }, i) => ({ ...l, rang: i + 1, moi: joueur === moi?.id }));
    const mienne = lignes.find((l) => l.moi) ?? (moi === null ? null : { rang: null, nom: moi.nom, pays: moi.pays, points: 0, victoires: 0, parties: 0, moi: true });
    return { lignes, moi: mienne };
  }

  private async noter(joueur: string, partie: string, c: Compte, finieLe: string): Promise<void> {
    await this.storage.putResultat({ joueur, partie, points: c.points, victoire: c.victoire && c.points > 0, rang: c.rang, maisons: c.maisons, finieLe });
    this.oublier();
  }

  /** Une partie en ligne finie : chaque cousin encore à sa place reçoit son compte. */
  private async compterLigne(party: StoredParty): Promise<Map<PlayerId, { compte: Compte; joueur: StoredJoueur }>> {
    const comptes = new Map<PlayerId, { compte: Compte; joueur: StoredJoueur }>();
    if (party.statut !== 'terminee' || party.etat === null) return comptes;
    const state = deserializeState(party.etat);
    /* qui tient quelle maison : le navigateur de la place, ou un autre appareil entré par le lien privé */
    const qui = new Map<PlayerId, StoredJoueur>();
    for (const s of party.joueurs) {
      if (s.kind !== 'humain') continue;
      for (const i of [s.identite, ...Object.entries(party.appareils ?? {}).filter(([, slot]) => slot === s.slot).map(([i]) => i)]) {
        const j = i === null ? null : await this.storage.getJoueur(i);
        if (j === null) continue;
        qui.set(s.slot, j);
        break;
      }
    }
    const ordres = (slot: PlayerId): number => party.commandes.filter((c) => c.joueur === slot && c.ok && c.commande.type !== 'EndTurn').length;
    const figurants = this.publique ? party.joueurs.filter((s) => s.kind === 'humain' && ordres(s.slot) < BAREME.jours).map((s) => s.slot) : [];
    const meilleurs = new Map<string, Compte>();
    for (const [slot, joueur] of qui) {
      const compte = compter(state, slot, true, new Set([...figurants, ...[...qui].filter(([p, j]) => p !== slot && j.id === joueur.id).map(([p]) => p)]));
      if (compte === null) continue;
      comptes.set(slot, { compte, joueur });
      if (compte.points >= (meilleurs.get(joueur.id)?.points ?? 0)) meilleurs.set(joueur.id, compte);
    }
    for (const [joueur, c] of meilleurs) await this.noter(joueur, `ligne:${party.code}`, c, party.termineeLe ?? party.majLe);
    return comptes;
  }

  /** La même, au moment où la partie s'écrit : le classement n'empêche jamais un coup de passer. */
  async partieEnLigne(party: StoredParty): Promise<void> {
    await this.compterLigne(party).catch((err: unknown) => this.signaler(describe(err)));
  }

  /** Le compte d'une partie en ligne pour cet appareil. */
  async enLigne(identite: string, code: string): Promise<Verdict> {
    const party = await this.storage.getParty(code);
    const seat = party === null ? null : seatOfIdentity(party, identite);
    if (party === null || seat === null) return refus('Vous n’étiez pas de cette partie.');
    if (party.statut !== 'terminee' || party.etat === null) return refus('Cette partie n’est pas finie.');
    if (seat.kind !== 'humain') return refus('L’ordinateur tenait votre maison à la fin.');
    const moi = await this.storage.getJoueur(identite);
    if (moi === null) return refus('Dites-nous d’abord votre nom.');
    const c = (await this.compterLigne(party)).get(seat.slot);
    if (c === undefined) return refus('Cette partie ne compte pas.');
    /* deux appareils, deux noms, une seule maison : ne pas annoncer à l'un les points de l'autre */
    if (c.joueur.id !== moi.id) return refus(`Ces points vont à ${c.joueur.nom}, qui a pris cette maison sur un autre appareil.`);
    return { compte: c.compte, raison: null };
  }

  /** Une partie contre l'ordinateur, gardée au serveur. Ne lève que si le stockage est muet. */
  async solo(identite: string, id: string): Promise<Verdict> {
    const joueur = await this.storage.getJoueur(identite).catch(() => null);
    if (joueur === null) return refus('Dites-nous d’abord votre nom.');
    const save = await this.storage.getSave(identite, id);
    if (save === null) return refus('Cette partie n’est pas au serveur.');
    let state: GameState;
    try {
      state = deserializeState(save.state);
    } catch (err) {
      this.signaler(describe(err));
      return refus('Cette partie ne se relit plus.');
    }
    const [moi, autre] = Object.values(state.players).filter((p) => p.kind === 'humain').map((p) => p.id);
    if (autre !== undefined) return refus('À plusieurs sur le même écran, on ne sait pas à qui donner les points.');
    const compte = moi === undefined ? null : compter(state, moi, false);
    if (compte === null) return refus('Cette partie n’est pas finie.');
    const vue = Date.parse(save.slot.updatedAt) - Date.parse(save.slot.createdAt);
    if (vue < DUREE_MINIMUM_MS && save.commands.length < ORDRES_PAR_JOUR * state.turn) return refus('Cette partie a été trop courte pour compter.');
    await this.noter(joueur.id, `solo:${state.id}:${String(state.seed)}`, compte, save.slot.updatedAt);
    return { compte, raison: null };
  }

  /** Qui dit son nom aujourd'hui retrouve les parties finies que le serveur a encore. Ne lève jamais. */
  async rattraper(identite: string): Promise<void> {
    try {
      for (const party of await this.storage.listPartiesOf(identite)) if (party.statut === 'terminee') await this.partieEnLigne(party);
      for (const { slot } of await this.storage.listMeta(identite)) await this.solo(identite, slot.id);
    } catch (err) {
      this.signaler(describe(err));
    }
    this.oublier();
  }
}
