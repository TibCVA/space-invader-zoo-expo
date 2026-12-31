/** Assemblage de la carte du Forez. */
import {
  CELL_BRIDGE,
  CELL_BUILDABLE,
  CELL_CACHE,
  CELL_PASSABLE,
  type MapAnchor,
  type MapCoord,
  type MapObject,
  type StartKey,
  type WorldMap,
} from '@auvergne/engine';
import { jeterLesPonts, rendreLesCours } from '../aerer.js';
import { anchorList } from './anchors.js';
import { masqueBarrieres, poserBarrieres } from './barrieres.js';
import { buildElevation } from './elevation.js';
import { tracerEmbranchements } from './embranchements.js';
import { CELLS, COLS, ROWS, T, idx } from './grid.js';
import { buildHydrography } from './hydrography.js';
import { buildObjects, fixedPlots, type ObjectContext } from './objects.js';
import { METRES_PAR_CASE } from './projection.js';
import { assignRegions } from './regions.js';
import { buildRoads } from './roads.js';
import { START_KEYS, START_POSITIONS } from './starts.js';
import { classifyTerrain, couvre, franchissable, markEdges } from './terrain.js';

/** Version de la carte, enregistrée dans chaque partie et chaque sauvegarde. */
export const MAP_VERSION = '5.0.0-forez';

export interface TerrainBuild {
  cols: number;
  rows: number;
  terrain: Uint8Array;
  region: Uint8Array;
  elevation: Int16Array;
  slope: Uint8Array;
  flags: Uint16Array;
}

/** Aplanit une emprise : plus de rocher ni de forte pente sur un site bâti. */
function clearPlot(
  terrain: Uint8Array,
  flags: Uint16Array,
  slope: Uint8Array,
  at: { col: number; row: number },
  radius: number,
): void {
  const r2 = radius * radius;
  for (let dr = -radius; dr <= radius; dr++) {
    for (let dc = -radius; dc <= radius; dc++) {
      if (dc * dc + dr * dr > r2) continue;
      const col = at.col + dc;
      const row = at.row + dr;
      if (col < 0 || row < 0 || col >= COLS || row >= ROWS) continue;
      const i = row * COLS + col;
      const t = terrain[i];
      // L'eau garde son cours : un bourg de vallée reste un bourg de vallée.
      if (t === T.eau) continue;
      if (t === T.rocher || t === T.pente || t === T.humide) terrain[i] = T.prairie;
      flags[i] |= CELL_PASSABLE;
      if (slope[i] <= 16 && terrain[i] !== T.route && terrain[i] !== T.chemin) {
        flags[i] |= CELL_BUILDABLE;
      }
    }
  }
}

/** Force une case à être franchissable : réservé aux entrées et emprises bâties. */
function forceWalkable(terrain: Uint8Array, flags: Uint16Array, col: number, row: number): void {
  if (col < 0 || row < 0 || col >= COLS || row >= ROWS) return;
  const i = row * COLS + col;
  if ((flags[i] & CELL_BRIDGE) !== 0) {
    flags[i] |= CELL_PASSABLE;
    return;
  }
  if (terrain[i] === T.eau) terrain[i] = T.prairie;
  flags[i] |= CELL_PASSABLE;
}

/** Rétablit les invariants des drapeaux après l'aplanissement des emprises. */
function normaliseFlags(terrain: Uint8Array, flags: Uint16Array): void {
  for (let i = 0; i < CELLS; i++) {
    const t = terrain[i];
    let f = flags[i];
    /* La règle vient de `terrain.ts` — elle n'est pas réécrite ici. */
    if (t === T.eau) {
      if ((f & CELL_BRIDGE) === 0) f &= ~CELL_PASSABLE;
      else f |= CELL_PASSABLE;
      f &= ~CELL_BUILDABLE;
    } else if (!franchissable(t)) {
      /* La falaise et le chaos rocheux ne se franchissent pas, et aucun pont
         ne les franchit : c'est le relief qui ferme les zones. */
      f &= ~(CELL_PASSABLE | CELL_BRIDGE | CELL_BUILDABLE);
    } else {
      f |= CELL_PASSABLE;
      f &= ~CELL_BRIDGE;
    }
    if (couvre(t)) f |= CELL_CACHE;
    else f &= ~CELL_CACHE;
    if (t === T.route || t === T.chemin) f &= ~CELL_BUILDABLE;
    flags[i] = f;
  }
}

/** Creuse un col : la traversée la moins épaisse entre une poche et la composante principale. */
function creuserUnCol(
  terrain: Uint8Array,
  flags: Uint16Array,
  composante: Int32Array,
  principale: number,
): boolean {
  const venuDe = new Int32Array(CELLS).fill(-1);
  const vu = new Uint8Array(CELLS);
  const file = new Int32Array(CELLS);
  let tete = 0;
  let queue = 0;

  const creusable = (i: number): boolean => terrain[i] !== T.eau && !franchissable(terrain[i]);

  /* Départs : toute case de roche adjacente à une poche. */
  for (let i = 0; i < CELLS; i++) {
    if (!creusable(i)) continue;
    const col = i % COLS;
    const row = (i / COLS) | 0;
    let touchePoche = false;
    for (let dr = -1; dr <= 1 && !touchePoche; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const c = col + dc;
        const r = row + dr;
        if (c < 0 || r < 0 || c >= COLS || r >= ROWS) continue;
        const comp = composante[r * COLS + c];
        if (comp >= 0 && comp !== principale) {
          touchePoche = true;
          break;
        }
      }
    }
    if (!touchePoche) continue;
    vu[i] = 1;
    file[queue++] = i;
  }

  while (tete < queue) {
    const i = file[tete++];
    const col = i % COLS;
    const row = (i / COLS) | 0;
    /* Cette case touche-t-elle la composante principale ? Alors le chemin
       remonté depuis elle est le col le plus court. */
    let touchePrincipale = false;
    for (let dr = -1; dr <= 1 && !touchePrincipale; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const c = col + dc;
        const r = row + dr;
        if (c < 0 || r < 0 || c >= COLS || r >= ROWS) continue;
        if (composante[r * COLS + c] === principale) {
          touchePrincipale = true;
          break;
        }
      }
    }
    if (touchePrincipale) {
      let cursor = i;
      let garde = 0;
      while (cursor >= 0 && garde++ < CELLS) {
        terrain[cursor] = T.pente;
        flags[cursor] |= CELL_PASSABLE;
        cursor = venuDe[cursor];
      }
      return true;
    }
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const c = col + dc;
        const r = row + dr;
        if (c < 0 || r < 0 || c >= COLS || r >= ROWS) continue;
        const j = r * COLS + c;
        if (vu[j] === 1 || !creusable(j)) continue;
        vu[j] = 1;
        venuDe[j] = i;
        file[queue++] = j;
      }
    }
  }
  return false;
}

/**
 * Aucune terre praticable hors de la composante principale — par la brèche d'abord, par le scellement en dernier
 * recours.
 */
function desenclaver(terrain: Uint8Array, flags: Uint16Array): void {
  const composante = new Int32Array(CELLS);
  const file = new Int32Array(CELLS);

  const etiqueter = (): { nombre: number; principale: number } => {
    composante.fill(-1);
    let numero = 0;
    let principale = -1;
    let meilleureTaille = 0;
    for (let depart = 0; depart < CELLS; depart++) {
      if ((flags[depart] & CELL_PASSABLE) === 0 || composante[depart] >= 0) continue;
      let taille = 0;
      let tete = 0;
      let queue = 0;
      file[queue++] = depart;
      composante[depart] = numero;
      while (tete < queue) {
        const i = file[tete++];
        taille++;
        const col = i % COLS;
        const row = (i / COLS) | 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (!dr && !dc) continue;
            const c = col + dc;
            const r = row + dr;
            if (c < 0 || r < 0 || c >= COLS || r >= ROWS) continue;
            const j = r * COLS + c;
            if ((flags[j] & CELL_PASSABLE) === 0 || composante[j] >= 0) continue;
            composante[j] = numero;
            file[queue++] = j;
          }
        }
      }
      if (taille > meilleureTaille) {
        meilleureTaille = taille;
        principale = numero;
      }
      numero++;
    }
    return { nombre: numero, principale };
  };

  /* Chaque tour perce au plus une brèche par poche ; huit poches au premier
     passage, la boucle converge en une poignée de tours. La borne évite un
     cas pathologique de devenir une boucle infinie. */
  for (let tour = 0; tour < 40; tour++) {
    const { nombre, principale } = etiqueter();
    if (nombre <= 1) return;

    const percees = new Set<number>();
    for (let i = 0; i < CELLS; i++) {
      /* On perce ce qui ferme, quoi que ce soit : depuis que le chaos rocheux
         ferme lui aussi, une poche ceinte de rocher aurait été scellée sans
         qu'aucune brèche ne soit seulement cherchée. */
      if (terrain[i] === T.eau || franchissable(terrain[i])) continue;
      let secondaire = -1;
      let touchePrincipale = false;
      const col = i % COLS;
      const row = (i / COLS) | 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const c = col + dc;
          const r = row + dr;
          if (c < 0 || r < 0 || c >= COLS || r >= ROWS) continue;
          const comp = composante[r * COLS + c];
          if (comp < 0) continue;
          if (comp === principale) touchePrincipale = true;
          else secondaire = comp;
        }
      }
      if (touchePrincipale && secondaire >= 0 && !percees.has(secondaire)) {
        terrain[i] = T.pente;
        flags[i] |= CELL_PASSABLE;
        percees.add(secondaire);
      }
    }

    if (percees.size === 0) {
      /* Plus aucune brèche d'une case : on creuse un col. */
      if (!creuserUnCol(terrain, flags, composante, principale)) {
        /* Vraiment rien à creuser (poche cernée d'eau) : on scelle en dernier
           recours, plutôt que de laisser un trésor inatteignable. */
        for (let i = 0; i < CELLS; i++) {
          if ((flags[i] & CELL_PASSABLE) === 0 || composante[i] === principale) continue;
          terrain[i] = terrain[i] === T.eau ? T.eau : T.falaise;
          flags[i] &= ~(CELL_PASSABLE | CELL_BRIDGE | CELL_BUILDABLE);
        }
        return;
      }
    }
  }
}

let terrainCache: TerrainBuild | null = null;

/** Contrat `docs/02-API.md` : le terrain fixe, mis en cache. */
export function buildTerrain(): TerrainBuild {
  if (terrainCache) return terrainCache;

  const { elevation, slope } = buildElevation();

  /* Les montagnes AVANT les routes. */
  const protege = new Uint8Array(CELLS);
  const marquer = (at: MapCoord, rayon: number): void => {
    for (let dr = -rayon; dr <= rayon; dr++) {
      for (let dc = -rayon; dc <= rayon; dc++) {
        const col = at.col + dc;
        const row = at.row + dr;
        if (col < 0 || row < 0 || col >= COLS || row >= ROWS) continue;
        protege[idx(col, row)] = 1;
      }
    }
  };
  for (const key of START_KEYS) marquer(START_POSITIONS[key].at, 6);
  for (const plot of fixedPlots()) marquer(plot.at, 1);
  /* Et jamais un mur sur une tourbière. */
  const tourbieres = buildHydrography().bog;
  for (let i = 0; i < CELLS; i++) if (tourbieres[i] === 1) protege[i] = 1;

  const barrieres = masqueBarrieres(elevation, protege);
  const roads = buildRoads(elevation, slope, barrieres);
  const region = assignRegions(roads.road);
  const { terrain, flags } = classifyTerrain(elevation, slope, roads.road, roads.bridge);

  for (const plot of fixedPlots()) {
    clearPlot(terrain, flags, slope, plot.at, plot.radius);
    forceWalkable(terrain, flags, plot.at.col, plot.at.row);
  }
  // Emprises 2 × 2 des cités : les quatre cases doivent être bâties, donc sèches.
  for (const plot of fixedPlots()) {
    if (plot.radius < 3) continue;
    forceWalkable(terrain, flags, plot.at.col + 1, plot.at.row);
    forceWalkable(terrain, flags, plot.at.col, plot.at.row - 1);
    forceWalkable(terrain, flags, plot.at.col + 1, plot.at.row - 1);
  }

  /* Les crêtes se murent AVANT le désenclavement, qui percera les cols dans les
     murs qu'on vient d'achever. Dans l'ordre inverse, on laisserait des poches
     scellées. */
  poserBarrieres(terrain, flags, barrieres);

  normaliseFlags(terrain, flags);
  desenclaver(terrain, flags);
  markEdges(terrain, flags);

  terrainCache = {
    cols: COLS,
    rows: ROWS,
    terrain,
    region,
    elevation,
    slope,
    flags,
  };
  return terrainCache;
}

/* ── Monde complet ──────────────────────────────────────────────────────── */

const worldCache = new Map<string, WorldMap>();
const economyCache = new Map<string, Record<StartKey, number>>();
const clef = (seed: number, aere: boolean, reserves: readonly MapObject[]): string => `${seed >>> 0}${aere ? `a${reserves.length}` : ''}`;
/** Nombre de mondes conservés en cache (une partie en cours, quelques rejeux). */
const WORLD_CACHE_MAX = 4;

/** Contrat `docs/02-API.md` : terrain fixe + contenu tiré de la graine. */
export const buildWorld = (seed: number): WorldMap => batir(seed, false);

/** Le même pays, la même graine, mais les lieux y respirent : la surface de la carte 8. */
export const buildWorldAere = (seed: number, reserves: readonly MapObject[] = []): WorldMap => batir(seed, true, reserves);

function batir(seed: number, aere: boolean, reserves: readonly MapObject[] = []): WorldMap {
  const key = clef(seed, aere, reserves);
  const hit = worldCache.get(key);
  if (hit) return hit;

  const base = buildTerrain();

  // Copies défensives : `WorldMap` est manipulé par le moteur et le client.
  const terrain = Uint8Array.from(base.terrain);
  const region = Uint8Array.from(base.region);
  const elevation = Int16Array.from(base.elevation);
  const slope = Uint8Array.from(base.slope);
  const flags = Uint16Array.from(base.flags);

  const ctx: ObjectContext = { terrain, flags, elevation, slope, region };
  if (aere) jeterLesPonts({ cols: COLS, rows: ROWS, ...ctx });
  const built = buildObjects(ctx, seed, aere, reserves);
  if (aere) rendreLesCours({ cols: COLS, rows: ROWS, ...ctx }, built.objects);

  /* Chaque lieu qui se visite reçoit son embranchement de chemin jusqu'à la
     voie la plus proche — exigence du propriétaire, et logique d'un pays
     habité. Tracé sur les copies du monde : la géographie statique du cache
     n'en sait rien, les objets changent avec la graine. */
  tracerEmbranchements(terrain, flags, built.objects);
  /* Un gardien au travers d'une gorge n'empêche pas le chemin d'y passer : il le garde, justement. */
  if (aere) tracerEmbranchements(terrain, flags, built.objects.filter((o) => o.kind !== 'garde'));

  const objectAt = new Uint32Array(CELLS);
  for (let k = 0; k < built.objects.length; k++) {
    for (const f of built.objects[k].footprint) {
      if (f.col < 0 || f.row < 0 || f.col >= COLS || f.row >= ROWS) continue;
      objectAt[idx(f.col, f.row)] = k + 1;
    }
  }

  const anchors: MapAnchor[] = anchorList();

  const world: WorldMap = {
    metresParCase: METRES_PAR_CASE,
    cols: COLS,
    rows: ROWS,
    terrain,
    region,
    elevation,
    slope,
    flags,
    objectAt,
    objects: built.objects,
    anchors,
  };

  if (worldCache.size >= WORLD_CACHE_MAX) {
    const oldest = worldCache.keys().next();
    if (!oldest.done) {
      worldCache.delete(oldest.value);
      economyCache.delete(oldest.value);
    }
  }
  worldCache.set(key, world);
  economyCache.set(key, built.startValues);
  return world;
}

/**
 * Valeur économique accessible en sept jours depuis chaque départ, telle que
 * mesurée par la passe d'équilibrage. Utile aux tests et à la télémétrie.
 */
export function startEconomy(seed: number, aere = false, reserves: readonly MapObject[] = []): Record<StartKey, number> {
  batir(seed, aere, reserves);
  return economyCache.get(clef(seed, aere, reserves)) ?? ({} as Record<StartKey, number>);
}
