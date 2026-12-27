/**
 * Un serveur de parties en mémoire, réservé aux tests : même contrat que le
 * vrai (séquence, clef d'idempotence, état autoritaire), latence et pannes
 * réglables. Le moteur, lui, n'est pas de papier.
 */
import { applyCommand, createGame } from '@auvergne/engine';
import type { Command, GameSetup, GameState, PlayerId, WorldMap } from '@auvergne/engine';
import { CARTE_DU_JOUR } from '@auvergne/map/versions';
import { deserializeState, serializeState, serializeWorld, type PartyStatePayload } from '@auvergne/protocol';
import type { Transport } from './api.js';

export const CODE = 'FOREZ-7K2P';
const VUE = '2026-08-18T09:00:00.000Z';

export interface ServeurDePapier {
  readonly transport: Transport;
  readonly requetes: string[];
  /** attente avant et après le traitement, en millisecondes */
  latence: number;
  /** plus aucune requête n'arrive */
  coupe: boolean;
  /** la requête arrive, la réponse se perd */
  muet: boolean;
  /** le monde figé, ou `null` si ce serveur ne l'a pas gardé */
  monde: WorldMap | null;
  /** prochain refus définitif : code d'erreur et statut */
  refus: { code: string; statut: number } | null;
  seq(): number;
  jeu(): GameState;
  /** bricole l'état, comme le ferait un autre joueur ou l'ordinateur */
  changer(f: (g: GameState) => void): void;
  /** un cousin s'assoit ou part : la séquence avance, le plateau non */
  asseoir(texte: string): void;
  /** l'adversaire joue */
  jouer(commande: Command): void;
  etat(moi: PlayerId): PartyStatePayload;
}

export function setupDePapier(): GameSetup {
  return {
    seed: 20260818,
    mapVersion: CARTE_DU_JOUR,
    contentVersion: '1.0.0',
    duration: 'standard',
    victory: 'derniere_banniere',
    players: [
      { id: 'P1', name: 'Thibaut', faction: 'granit', kind: 'humain', start: 'arconsat', hero: 'thibaut' },
      { id: 'P2', name: 'Agathe', faction: 'ermitage', kind: 'humain', start: 'renaudie', hero: 'agathe' },
    ],
  };
}

/** Partie à deux où `moi` a la main au départ. */
export function serveurDePapier(setup: GameSetup, world: WorldMap): ServeurDePapier & { moi: PlayerId; autre: PlayerId } {
  const depart = createGame(setup, world);
  const moi = depart.activePlayer;
  const autre = depart.turnOrder.find((p) => p !== moi)!;
  let etat = serializeState(depart);
  let seq = 4;
  let seqJeu = 4;
  const clefs = new Set<string>();
  const requetes: string[] = [];
  const attendre = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
  const json = (corps: unknown, status = 200): Response => new Response(JSON.stringify(corps), { status, headers: { 'content-type': 'application/json' } });

  const s: ServeurDePapier & { moi: PlayerId; autre: PlayerId } = {
    moi,
    autre,
    requetes,
    latence: 40,
    coupe: false,
    muet: false,
    refus: null,
    monde: null,
    seq: () => seq,
    jeu: () => deserializeState(etat),
    changer(f) {
      const g = s.jeu();
      f(g);
      etat = serializeState(g);
      seqJeu = seq += 1;
    },
    asseoir(texte) {
      const g = s.jeu();
      g.journal.push({ turn: g.turn, player: null, text: texte, kind: 'info' });
      etat = serializeState(g);
      seq += 1;
    },
    jouer(commande) {
      const r = applyCommand(s.jeu(), commande, world);
      if (!r.ok) throw new Error(r.error);
      etat = serializeState(r.state);
      seqJeu = seq += 1;
    },
    etat(qui) {
      const g = s.jeu();
      const fini = g.phase === 'termine';
      return {
        code: CODE, seq, statut: fini ? 'terminee' : 'en_cours', activePlayer: g.activePlayer, monSlot: qui, monTour: !fini && g.activePlayer === qui,
        setup, etat, hash: g.hash, brouillardMasque: false, joueurs: [], updatedAt: VUE, gagnant: g.winner,
      };
    },
    transport: async (url, init) => {
      requetes.push(`${init.method ?? 'GET'} ${url}`);
      await attendre(s.latence);
      if (s.coupe) throw new TypeError('Failed to fetch');
      const r = repondre(url, init);
      await attendre(s.latence);
      if (s.muet) throw new TypeError('Failed to fetch');
      return r;
    },
  };

  function repondre(url: string, init: RequestInit): Response {
    if (url.endsWith('/pouls')) return json({ seq, activePlayer: s.jeu().activePlayer, updatedAt: VUE });
    if (url.endsWith('/monde')) return s.monde ? new Response(serializeWorld(s.monde)) : json({ erreur: 'Rien ici.', code: 'introuvable' }, 404);
    if (url.includes('/etat')) return url.endsWith(`depuis=${seq}`) ? new Response(null, { status: 304 }) : json(s.etat(moi));
    if (url.endsWith('/commande')) {
      const c = JSON.parse(String(init.body)) as { commande: Command; cleIdempotence: string; seqAttendu: number };
      const accuser = (rejeu: boolean): Response => json({ ok: true, rejeu, seq, activePlayer: s.jeu().activePlayer, monTour: s.jeu().activePlayer === moi, journal: [], toursIa: [], etat: s.etat(moi) });
      if (clefs.has(c.cleIdempotence)) return accuser(true);
      if (s.refus) {
        const { code, statut } = s.refus;
        s.refus = null;
        return json({ erreur: 'Le serveur dit non.', code }, statut);
      }
      if (c.seqAttendu > seq || c.seqAttendu < seqJeu) return json({ erreur: 'En retard.', code: 'sequence_perimee', etat: s.etat(moi) }, 409);
      if (s.jeu().activePlayer !== moi) return json({ erreur: 'Pas votre tour.', code: 'pas_ton_tour' }, 403);
      const r = applyCommand(s.jeu(), c.commande, world);
      if (!r.ok) return json({ erreur: r.error, code: 'commande_refusee' }, 422);
      etat = serializeState(r.state);
      seqJeu = seq += 1;
      clefs.add(c.cleIdempotence);
      return accuser(false);
    }
    const g = s.jeu();
    return json({
      code: CODE, lien: '', statut: g.phase === 'termine' ? 'terminee' : 'en_cours', seq, activePlayer: g.activePlayer, bannieres: 2, duree: 'standard', victoire: 'derniere_banniere', graine: setup.seed,
      joueurs: setup.players.map((p) => ({ slot: p.id, couleur: '#888', kind: p.kind, nom: p.name, faction: p.faction, heros: p.hero, avatar: p.hero, depart: p.start, profilIa: null, pret: true, moi: p.id === moi, dernierVuLe: null })),
      hote: true, monSlot: moi, creeLe: VUE, majLe: VUE, gagnant: g.winner, obstacles: [], versions: { moteur: '1.0.0', contenu: '1.0.0', carte: setup.mapVersion },
    });
  }
  return s;
}
