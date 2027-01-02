/**
 * « Lords of Forez », la démo anglaise ouverte à tous, côté serveur (docs/41-EDITION-PUBLIQUE.md).
 *
 * L'écran cache ce que la démo ne contient pas ; ici, on le refuse : un visiteur peut écrire à l'API sans passer par l'écran.
 * Gravée à la construction par EDITION=publique. Sans elle, chaque fonction laisse tout passer et le jeu de la famille ne
 * change pas. Les messages sont en anglais : la traduction ne passe pas sur ce fichier.
 */
import { HEROES } from '@auvergne/content';
import { soireeDe, type FactionId, type GameSetup, type GameState } from '@auvergne/engine';
import { estCarteDeSoiree } from '@auvergne/map';
import { fail } from '../errors.js';
import { LIMITES, type Limites } from '../storage/index.js';

export const PUBLIQUE = process.env.EDITION === 'publique';

const CLANS: readonly FactionId[] = ['granit', 'ermitage'];
const MAISONS_MAX = 3;
const forceOuverte = (f: string | null | undefined): boolean => f === 'prudent' || f === 'equilibre';
const clanOuvert = (f: string): boolean => (CLANS as readonly string[]).includes(f);
const reserve = (): never => fail('requete_invalide', 'The demo does not include that yet. It will come with the full version.');

/** Une table neuve : la partie courte, à trois au plus. */
export function exigerCreation(publique: boolean, t: { bannieres: number; duree: string; victoire: string }): void {
  if (publique && !(t.victoire === 'conquerant' && t.duree === 'eclair' && t.bannieres <= MAISONS_MAX)) reserve();
}

export function exigerCapitaine(publique: boolean, faction: string, heros: string): void {
  if (publique && !(clanOuvert(faction) && clanOuvert(HEROES[heros]?.faction ?? ''))) reserve();
}

export function exigerForce(publique: boolean, profil: string): void {
  if (publique && !forceOuverte(profil)) reserve();
}

/** Le dernier filet, avant que la partie ne naisse : tout ce qui précède, et la carte. */
export function exigerPartie(publique: boolean, s: GameSetup): void {
  if (!publique) return;
  const permise = estCarteDeSoiree(s.mapVersion) && s.victory === 'conquerant' && s.players.length <= MAISONS_MAX && s.players.every((p) => clanOuvert(p.faction) && (p.kind === 'humain' || forceOuverte(p.aiProfile ?? 'equilibre')));
  if (!permise) reserve();
}

/** Une sauvegarde envoyée. On regarde l'état, que son empreinte protège, et non la mise en place qui l'accompagne. */
export function exigerSauvegarde(publique: boolean, g: GameState, setup: GameSetup): void {
  if (!publique) return;
  exigerPartie(publique, setup);
  const maisons = Object.values(g.players);
  const permise = g.mapVersion === setup.mapVersion && estCarteDeSoiree(g.mapVersion) && soireeDe(g) !== null && maisons.length <= MAISONS_MAX && maisons.every((p) => clanOuvert(p.faction) && (p.kind === 'humain' || forceOuverte(p.aiProfile ?? 'equilibre')));
  if (!permise) reserve();
}

/** Une partie courte pèse 130 Ko, et son journal à peine plus : vingt fois la place, et rien pour qui voudrait remplir le disque. */
const PLACE: Limites = { octets: 3 * 1024 * 1024, total: 12 * 1024 * 1024, manuels: 4, automatiques: 3 };
export const limitesDe = (publique: boolean): Limites => (publique ? PLACE : LIMITES);

/** Le clan d'un ordinateur : dans la démo, le moins servi à cette table. */
export function clanDeLOrdinateur(publique: boolean, habituel: FactionId, assis: readonly (FactionId | null)[]): FactionId {
  if (!publique) return habituel;
  const n = (f: FactionId): number => assis.filter((x) => x === f).length;
  return [...CLANS].sort((a, b) => n(a) - n(b))[0]!;
}

/**
 * Les vitrines qui ont le droit de montrer la démo dans leur page, par exemple
 * CADRES="https://itch.io https://*.itch.zone". Sans ce réglage, et toujours pour la famille : personne.
 */
export const cadresPermis = (env: NodeJS.ProcessEnv = process.env, publique = PUBLIQUE): string[] =>
  publique ? (env['CADRES'] ?? '').split(/\s+/).filter((h) => /^https:\/\/(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h)) : [];

/** « Le lien suffit » convient entre cousins. Ici le lien peut traîner : on ne prend pas la place de quelqu'un qui est en train de jouer. */
export const PLACE_OCCUPEE = 'Somebody is playing this banner right now. If that is you, close the game on your other screen, wait a minute, and try again.';
