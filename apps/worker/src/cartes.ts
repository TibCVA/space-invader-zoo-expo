/**
 * La carte que mesure un outil : `--carte 4` (113 × 184), `--carte 5` (160 × 262), `--carte 6` (97 × 83, une soirée),
 * `--carte 7` (la grande et son souterrain), et leurs versions aérées, `--carte 8` et `--carte 9` ; sans rien, celle du jour.
 */
import * as petite from '@auvergne/map';
import * as grande from '@auvergne/map/grande/index';
import * as soiree from '@auvergne/map/soiree/index';
import * as dessous from '@auvergne/map/dessous/index';
import * as dessousAeree from '@auvergne/map/dessous/aeree';
import * as soireeAeree from '@auvergne/map/soiree/aeree';
import { CARTE_DE_SOIREE, CARTE_DU_JOUR } from '@auvergne/map/versions';
import { linkEngineModules, type StartKey, type StartPosition, type WorldMap } from '@auvergne/engine';
import { bootstrapEngine } from '@auvergne/game';

export interface Carte {
  readonly MAP_VERSION: string;
  readonly START_KEYS: readonly StartKey[];
  readonly START_POSITIONS: Readonly<Record<StartKey, StartPosition>>;
  buildWorld(graine: number): WorldMap;
  /** Deux relevés du générateur lui-même ; une carte provisoire peut ne pas les avoir. */
  readonly startEconomy?: (graine: number) => Partial<ReturnType<typeof petite.startEconomy>>;
  readonly integriteDesMurs?: typeof petite.integriteDesMurs;
}

const CARTES: readonly Carte[] = [petite, grande, soiree, dessous, dessousAeree, soireeAeree];
const majeur = (version: string): number => Number.parseInt(version, 10);

/** Le numéro de la carte des parties neuves. */
export const DU_JOUR = majeur(CARTE_DU_JOUR);
/** Celui des parties d'une soirée. */
export const DE_SOIREE = majeur(CARTE_DE_SOIREE);

export function carteNumero(numero: number): Carte {
  const c = CARTES.find((x) => majeur(x.MAP_VERSION) === numero);
  if (!c) throw new Error(`Carte inconnue : ${String(numero)} (au choix : ${CARTES.map((x) => majeur(x.MAP_VERSION)).join(', ')})`);
  return c;
}

/** Le moteur, posé sur cette carte : à la création d'une partie, il demande les capitales au paquet branché. */
export function brancher(carte: Carte): void {
  bootstrapEngine();
  linkEngineModules({ map: carte });
}

/** Retire `--nom valeur` des arguments, et rend la valeur. */
export function option(args: string[], nom: string): string | undefined {
  const i = args.indexOf(`--${nom}`);
  return i < 0 ? undefined : args.splice(i, 2)[1];
}
export const carteDe = (args: string[]): Carte => carteNumero(Number(option(args, 'carte') ?? DU_JOUR));
