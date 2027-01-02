/**
 * Persistance des parties — `localStorage` immédiat, serveur différé.
 *
 * Deux niveaux, dans cet ordre de confiance :
 *
 *  1. **`localStorage`** : écrit *à chaque* mutation, de façon synchrone. Le
 *     brief impose que le jeu reste jouable sans base de données (non
 *     négociable n°8) ; c'est ce niveau qui le garantit.
 *  2. **`PUT /api/saves/:id`** : envoyé après **2 secondes de repos**, pour ne
 *     pas inonder le serveur pendant qu'un joueur enchaîne les clics. Un échec
 *     réseau n'est jamais fatal : il change seulement l'indicateur.
 *
 * L'état est toujours transporté par `serializeState` — c'est la seule
 * fonction qui sait traiter les `Uint8Array` du brouillard sans casser le hash.
 */

import type { Command, GameSetup, GameState, WorldMap } from '@auvergne/engine';
import { dayOf, weekOf } from '@auvergne/engine';
import { estCarteDeSoiree } from '@auvergne/map';
import { CARTES, CARTE_DE_SOIREE, CARTE_DU_JOUR, carteConnue, construireMonde } from '@auvergne/map/versions';
import { GRANDE_GUERRE, partieOuverte } from '../edition/index.js';
import { API, deserializeWorld, majorOf, serializeState, serializeWorld, deserializeState } from '@auvergne/protocol';
import type { SaveSlot } from '@auvergne/protocol';

/* ────────────────────────────── Constantes ──────────────────────────────── */

/** Clef de l'emplacement automatique local. */
const CLEF_LOCALE = 'auvergne.partie.v1';
/** Identifiant de l'emplacement automatique côté serveur. */
export const SLOT_AUTO = 'auto-1';
/** Repos exigé avant l'envoi au serveur, en millisecondes. */
export const DELAI_ENVOI_MS = 2000;

/* ─────────────────────────────── Le modèle ──────────────────────────────── */

/** Une sauvegarde complète, telle qu'elle voyage et telle qu'elle est rangée. */
export interface Sauvegarde {
  slot: SaveSlot;
  setup: GameSetup;
  /** état **sérialisé** (`serializeState`) */
  state: string;
  commands: Command[];
}

function horodatage(): string {
  return new Date().toISOString().replace(/\.\d+Z$/, 'Z');
}

/** Construit le descripteur d'emplacement à partir de l'état courant. */
export function decrireEmplacement(
  state: GameState,
  options: { id: string; name: string; autosave: boolean; createdAt?: string },
): SaveSlot {
  return {
    id: options.id,
    name: options.name,
    turn: state.turn,
    week: weekOf(state.turn),
    players: state.turnOrder
      .map((id) => state.players[id])
      .filter((p): p is NonNullable<typeof p> => Boolean(p))
      .map((p) => ({ name: p.name, faction: p.faction, color: p.color })),
    updatedAt: horodatage(),
    createdAt: options.createdAt ?? horodatage(),
    autosave: options.autosave,
    hash: state.hash,
  };
}

/** Résumé lisible d'un emplacement : « Semaine 3, jour 5 ». */
export function resumeEmplacement(slot: SaveSlot): string {
  return `Semaine ${slot.week}, jour ${dayOf(slot.turn)}`;
}

/* ───────────────────────────── Niveau local ─────────────────────────────── */

/** Écrit la sauvegarde locale. N'échoue jamais bruyamment. */
export function ecrireLocal(save: Sauvegarde): boolean {
  if (typeof localStorage === 'undefined') return false;
  const texte = JSON.stringify(save);
  try {
    localStorage.setItem(CLEF_LOCALE, texte);
    return true;
  } catch {
    /* Plus de place : la carte gardée cède la sienne, sauf si cette partie n'a qu'elle. */
  }
  try {
    if (!carteConnue(save.setup.mapVersion) && mondeGarde(save.setup) !== null) return false;
    localStorage.removeItem(CLEF_MONDE);
    localStorage.setItem(CLEF_LOCALE, texte);
    return true;
  } catch {
    /* Quota dépassé ou stockage refusé : la partie continue en mémoire. */
    return false;
  }
}

/** Relit la sauvegarde locale, ou `null` si elle est absente ou abîmée. */
export function lireLocal(): Sauvegarde | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const brut = localStorage.getItem(CLEF_LOCALE);
    if (!brut) return null;
    const parsed: unknown = JSON.parse(brut);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const candidat = parsed as Partial<Sauvegarde>;
    if (typeof candidat.state !== 'string' || !candidat.slot || !candidat.setup) return null;
    return {
      slot: candidat.slot,
      setup: candidat.setup,
      state: candidat.state,
      commands: Array.isArray(candidat.commands) ? candidat.commands : [],
    };
  } catch {
    return null;
  }
}

/** Efface la sauvegarde locale. */
export function effacerLocal(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(CLEF_LOCALE);
  } catch {
    /* Sans conséquence. */
  }
}

/** La carte d'une grande partie neuve : celle du jour, ou celle qu'on veut essayer avant les autres (`?carte=5`). */
export function carteNeuve(): string {
  if (!GRANDE_GUERRE) return CARTE_DE_SOIREE;
  const voulue = new URLSearchParams(location.search).get('carte');
  return CARTES.find((c) => !estCarteDeSoiree(c.version) && String(majorOf(c.version)) === voulue)?.version ?? CARTE_DU_JOUR;
}

/** Vrai pour une partie sur une carte pas encore ouverte à tous. */
export const estUnEssai = (carte: string): boolean => !estCarteDeSoiree(carte) && majorOf(carte) > majorOf(CARTE_DU_JOUR);

/** La carte de la partie de cet appareil, figée au premier jour : `graine|version|carte`. */
const CLEF_MONDE = 'auvergne.monde.v1';

/** La carte gardée pour cette partie, encore sérialisée. */
function mondeGarde({ seed, mapVersion }: GameSetup): string | null {
  const garde = localStorage.getItem(CLEF_MONDE);
  const clef = `${seed}|${mapVersion}|`;
  if (garde?.startsWith(clef)) return garde.slice(clef.length);
  /* jusqu'à la carte 4, la version n'était pas notée : `graine|carte` */
  return garde?.startsWith(`${seed}|{`) && majorOf(mapVersion) <= 4 ? garde.slice(garde.indexOf('|') + 1) : null;
}

/**
 * Garde la carte avec la partie. Le jeu s'améliore entre deux soirées, la carte
 * aussi : sans cela, la partie d'hier se poserait sur le relief d'aujourd'hui.
 */
export function garderLeMonde(setup: GameSetup, monde: WorldMap): void {
  try {
    if (mondeGarde(setup) !== null) return;
    localStorage.setItem(CLEF_MONDE, `${setup.seed}|${setup.mapVersion}|${serializeWorld(monde)}`);
  } catch {
    /* Plus de place : la partie se rouvrira sur sa carte refaite. */
  }
}

/** La carte d'une partie gardée. Lève un message clair si elle n'a pas été conservée et qu'on ne sait plus la bâtir. */
export async function mondeDe(setup: GameSetup): Promise<WorldMap> {
  if (!partieOuverte(setup)) throw new Error('This game belongs to the full version of Lords of Forez.');
  try {
    const garde = mondeGarde(setup);
    if (garde !== null) return deserializeWorld(garde);
  } catch {
    /* illisible : on la refait */
  }
  if (!carteConnue(setup.mapVersion)) throw new Error('Cette partie date d’une ancienne carte du Forez : elle ne peut plus être jouée. Une neuve se lance en deux gestes.');
  return construireMonde(setup.mapVersion, setup.seed);
}

/** Les dernières parties finies et rangées : leur copie dort encore au serveur (il en garde trois), et ne se reprend pas. */
const CLEF_RANGEES = 'auvergne.parties.rangees';
const rangees = (): string[] => {
  try {
    return (localStorage.getItem(CLEF_RANGEES) ?? '').split(' ').filter(Boolean);
  } catch {
    return [];
  }
};
export function retenirRangee(emplacement: string | null): void {
  if (emplacement === null) return;
  try {
    localStorage.setItem(CLEF_RANGEES, [...rangees().filter((x) => x !== emplacement), emplacement].slice(-8).join(' '));
  } catch {
    /* Sans conséquence : elle se proposera encore. */
  }
}
export const dejaRangee = (emplacement: string): boolean => rangees().includes(emplacement);

/** Dernière partie ouverte, quand elle est en ligne : c'est elle que « Reprendre » rouvre. */
const CLEF_EN_LIGNE = 'auvergne.partie.courante';

/** Retient (ou oublie, avec `null`) la partie en ligne en cours. Survit à la fermeture de l'onglet. */
export function retenirEnLigne(code: string | null): void {
  try {
    if (code === null) localStorage.removeItem(CLEF_EN_LIGNE);
    else localStorage.setItem(CLEF_EN_LIGNE, code);
  } catch {
    /* Stockage refusé : on repassera par la liste des parties. */
  }
}

export function derniereEnLigne(): string | null {
  try {
    return localStorage.getItem(CLEF_EN_LIGNE);
  } catch {
    return null;
  }
}

/** Vrai si une partie peut être reprise sans réseau. Celle dont la carte a disparu ne se propose pas : elle ne s'ouvrirait plus. */
export function partieReprenable(): boolean {
  const save = lireLocal();
  if (!save || !partieOuverte(save.setup)) return false;
  return carteConnue(save.setup.mapVersion) || mondeGarde(save.setup) !== null;
}

/** Relit et désérialise la partie locale, ou `null`. */
export function reprendreLocal(): { state: GameState; setup: GameSetup; slot: SaveSlot; commands: Command[] } | null {
  const save = lireLocal();
  if (!save) return null;
  try {
    return {
      state: deserializeState(save.state),
      setup: save.setup,
      slot: save.slot,
      commands: save.commands,
    };
  } catch {
    /* Sauvegarde corrompue : on ne propose pas une reprise qui échouerait. */
    return null;
  }
}

/* ──────────────────────────── Niveau serveur ────────────────────────────── */

export interface ReponseListe {
  emplacements: SaveSlot[];
  quota?: { resume?: string };
}

async function json<T>(reponse: Response): Promise<T> {
  const texte = await reponse.text();
  return texte ? (JSON.parse(texte) as T) : ({} as T);
}

/** Message français extrait d'une réponse d'erreur de l'API. */
async function messageErreur(reponse: Response): Promise<string> {
  try {
    const corps = await json<{ message?: string; erreur?: string }>(reponse);
    return corps.message ?? corps.erreur ?? `Le serveur a répondu ${reponse.status}.`;
  } catch {
    return `Le serveur a répondu ${reponse.status}.`;
  }
}

/** Liste les emplacements du joueur. Retourne `null` si le serveur est absent. */
export async function listerEmplacements(signal?: AbortSignal): Promise<SaveSlot[] | null> {
  try {
    const reponse = await fetch(API.saves, { signal, headers: { accept: 'application/json' } });
    if (!reponse.ok) return null;
    const corps = await json<ReponseListe>(reponse);
    return Array.isArray(corps.emplacements) ? corps.emplacements : [];
  } catch {
    /* Hors ligne ou serveur non déployé : le jeu reste jouable en local. */
    return null;
  }
}

/** Envoie une sauvegarde au serveur. Lève un message français en cas de refus. */
export async function envoyerEmplacement(save: Sauvegarde, signal?: AbortSignal): Promise<void> {
  const reponse = await fetch(API.save(save.slot.id), {
    method: 'PUT',
    signal,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(save),
  });
  if (!reponse.ok) throw Object.assign(new Error(await messageErreur(reponse)), { statut: reponse.status });
}

/** Charge un emplacement distant. */
export async function chargerEmplacement(id: string): Promise<Sauvegarde> {
  const reponse = await fetch(API.save(id), { headers: { accept: 'application/json' } });
  if (!reponse.ok) throw new Error(await messageErreur(reponse));
  return json<Sauvegarde>(reponse);
}

/** Supprime un emplacement distant. */
export async function supprimerEmplacement(id: string): Promise<void> {
  const reponse = await fetch(API.save(id), { method: 'DELETE' });
  if (!reponse.ok && reponse.status !== 404) throw new Error(await messageErreur(reponse));
}

/* ─────────────────────── L'ordonnanceur d'écriture ──────────────────────── */

export type EtatEcriture = 'repos' | 'differe' | 'envoi' | 'enregistre' | 'erreur';

export interface AutosaveObserver {
  (etat: EtatEcriture, details: { at: number | null; message: string | null }): void;
}

/**
 * Ordonnanceur : écrit en local tout de suite, programme l'envoi serveur après
 * `DELAI_ENVOI_MS` de repos, et n'a jamais plus d'une requête en vol.
 */
export class Autosave {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private enAttente: Sauvegarde | null = null;
  private enVol = false;
  private dernier: number | null = null;
  private observateur: AutosaveObserver | null = null;
  /** coupe tout envoi : routes de démonstration, ou serveur déclaré absent */
  private silencieux = false;

  observer(observateur: AutosaveObserver | null): void {
    this.observateur = observateur;
  }

  /** Coupe (ou rétablit) les écritures. Les démos passent ici. */
  setSilencieux(valeur: boolean): void {
    this.silencieux = valeur;
    if (valeur) this.annuler();
  }

  private signaler(etat: EtatEcriture, message: string | null = null): void {
    this.observateur?.(etat, { at: this.dernier, message });
  }

  /** Une mutation vient d'avoir lieu. */
  planifier(save: Sauvegarde): void {
    if (this.silencieux) return;
    const local = ecrireLocal(save);
    if (local) {
      this.dernier = Date.now();
    }
    /* le serveur ne garde que trois parties : un essai en chasserait une vraie */
    if (estUnEssai(save.setup.mapVersion)) return this.signaler(local ? 'enregistre' : 'erreur');
    this.enAttente = save;
    this.signaler('differe');
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.vider();
    }, DELAI_ENVOI_MS);
  }

  /** Force l'envoi immédiat (fin de tour, fermeture d'onglet). */
  async vider(): Promise<void> {
    if (this.silencieux || this.enVol) return;
    const save = this.enAttente;
    if (!save) return;
    this.enAttente = null;
    this.enVol = true;
    this.signaler('envoi');
    try {
      await envoyerEmplacement(save);
      this.dernier = Date.now();
      this.signaler('enregistre');
    } catch (err) {
      const message = err instanceof Error ? err.message : "Le serveur n'a pas répondu.";
      /* La sauvegarde locale est bonne : l'indicateur reste rassurant. */
      this.signaler('erreur', `${message} La partie reste enregistrée sur cet appareil.`);
    } finally {
      this.enVol = false;
      if (this.enAttente) {
        if (this.timer) clearTimeout(this.timer);
        this.timer = setTimeout(() => {
          this.timer = null;
          void this.vider();
        }, DELAI_ENVOI_MS);
      }
    }
  }

  annuler(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.enAttente = null;
  }
}

/** Sérialise l'état pour le transport. Isolé ici pour n'avoir qu'un point d'appel. */
export function serialiser(state: GameState): string {
  return serializeState(state);
}
