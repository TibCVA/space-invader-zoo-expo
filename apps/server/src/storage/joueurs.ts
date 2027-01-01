/**
 * Les joueurs, leurs appareils et leurs parties comptées.
 *
 * Un joueur porte un nom unique et un pays. Plusieurs appareils peuvent être le
 * même joueur : chacun garde son cookie, ses parties et ses bannières, seuls les
 * points se rejoignent. Une partie ne compte qu'une fois par joueur.
 */
import { clefDuNom } from '@auvergne/protocol';

export interface StoredJoueur {
  id: string;
  nom: string;
  pays: string;
  creeLe: string;
}

export interface StoredResultat {
  joueur: string;
  /** `ligne:CODE`, ou `solo:` et de quoi reconnaître la même partie rejouée */
  partie: string;
  points: number;
  victoire: boolean;
  rang: number;
  maisons: number;
  finieLe: string;
}

/** Une ligne du classement, avant d'être servie : elle porte encore l'identifiant du joueur. */
export interface LigneStockee {
  joueur: string;
  nom: string;
  pays: string;
  points: number;
  victoires: number;
  parties: number;
}

/** `null` : ce joueur n'existe plus. `laisse` : un autre appareil porte encore l'ancien nom, qui garde ses points. */
export type Lien = 'reuni' | 'laisse' | null;

/** Contrat de stockage des joueurs, greffé sur `Storage`. */
export interface JoueurStore {
  /** Le joueur qui tient cet appareil. */
  getJoueur(identite: string): Promise<StoredJoueur | null>;
  /** Inscrit un joueur sur cet appareil, ou change son nom et son pays. Faux si un autre porte déjà ce nom. */
  putJoueur(identite: string, joueur: StoredJoueur): Promise<boolean>;
  /** Cet appareil devient celui de ce joueur, avec les points de qui il était. */
  lierAppareil(identite: string, joueur: string): Promise<Lien>;
  /** Oublie le joueur, ses appareils et ses points. */
  deleteJoueur(joueur: string): Promise<void>;
  /** Compte une partie. Rejouée en solo, seule la meilleure reste ; en ligne, le dernier compte est le mieux informé. */
  putResultat(r: StoredResultat): Promise<void>;
  /** Tous les joueurs qui ont une partie comptée, du premier au dernier. */
  listClassement(): Promise<LigneStockee[]>;
  countJoueurs(): Promise<number>;
}

/** L'ordre du classement : les points, puis les victoires, puis qui a joué le moins de parties, puis le plus ancien. */
type Classable = LigneStockee & { creeLe: string };
const ordre = (a: Classable, b: Classable): number =>
  b.points - a.points || b.victoires - a.victoires || a.parties - b.parties || (a.creeLe < b.creeLe ? -1 : a.creeLe > b.creeLe ? 1 : a.joueur < b.joueur ? -1 : 1);

/** Ce qui s'écrit dans `joueurs.json`. */
export interface RegistreEcrit {
  joueurs: StoredJoueur[];
  appareils: Record<string, string>;
  resultats: StoredResultat[];
}

/** Le registre en mémoire : tel quel pour le stockage mémoire, recopié sur le disque par le stockage fichier. */
export class Registre implements JoueurStore {
  private readonly joueurs = new Map<string, StoredJoueur>();
  private readonly appareils = new Map<string, string>();
  /** joueur → partie → résultat */
  private readonly resultats = new Map<string, Map<string, StoredResultat>>();

  constructor(ecrit: RegistreEcrit | null = null) {
    for (const j of ecrit?.joueurs ?? []) this.joueurs.set(j.id, j);
    for (const [i, j] of Object.entries(ecrit?.appareils ?? {})) this.appareils.set(i, j);
    for (const r of ecrit?.resultats ?? []) this.de(r.joueur).set(r.partie, r);
  }

  ecrire(): RegistreEcrit {
    return { joueurs: [...this.joueurs.values()], appareils: Object.fromEntries(this.appareils), resultats: [...this.resultats.values()].flatMap((m) => [...m.values()]) };
  }

  private de(joueur: string): Map<string, StoredResultat> {
    let m = this.resultats.get(joueur);
    if (m === undefined) this.resultats.set(joueur, (m = new Map()));
    return m;
  }

  async getJoueur(identite: string): Promise<StoredJoueur | null> {
    const j = this.joueurs.get(this.appareils.get(identite) ?? '');
    return j === undefined ? null : { ...j };
  }

  async putJoueur(identite: string, joueur: StoredJoueur): Promise<boolean> {
    const cle = clefDuNom(joueur.nom);
    for (const j of this.joueurs.values()) if (j.id !== joueur.id && clefDuNom(j.nom) === cle) return false;
    this.joueurs.set(joueur.id, { ...joueur });
    this.appareils.set(identite, joueur.id);
    return true;
  }

  async lierAppareil(identite: string, joueur: string): Promise<Lien> {
    if (!this.joueurs.has(joueur)) return null;
    const avant = this.appareils.get(identite);
    this.appareils.set(identite, joueur);
    if (avant === undefined || avant === joueur) return 'reuni';
    if ([...this.appareils.values()].includes(avant)) return 'laisse';
    for (const r of this.de(avant).values()) await this.putResultat({ ...r, joueur });
    await this.deleteJoueur(avant);
    return 'reuni';
  }

  async deleteJoueur(joueur: string): Promise<void> {
    this.joueurs.delete(joueur);
    this.resultats.delete(joueur);
    for (const [i, j] of [...this.appareils]) if (j === joueur) this.appareils.delete(i);
  }

  async putResultat(r: StoredResultat): Promise<void> {
    if (!this.joueurs.has(r.joueur)) return;
    const deja = this.de(r.joueur).get(r.partie);
    if (deja === undefined || r.points > deja.points || r.partie.startsWith('ligne:')) this.de(r.joueur).set(r.partie, { ...r });
  }

  async listClassement(): Promise<LigneStockee[]> {
    const lignes: Classable[] = [];
    for (const [id, m] of this.resultats) {
      const j = this.joueurs.get(id);
      if (j === undefined || m.size === 0) continue;
      const l = [...m.values()];
      lignes.push({ joueur: id, nom: j.nom, pays: j.pays, creeLe: j.creeLe, points: l.reduce((s, r) => s + r.points, 0), victoires: l.filter((r) => r.victoire).length, parties: l.length });
    }
    return lignes.sort(ordre).map(({ creeLe: _, ...l }) => l);
  }

  async countJoueurs(): Promise<number> {
    return this.joueurs.size;
  }
}
