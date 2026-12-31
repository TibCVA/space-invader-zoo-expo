/** Le pays de la grande carte : on y circule partout, les crêtes l'arrêtent, les postes tiennent les voies. */
import { describe, expect, it } from 'vitest';
import { CELL_BRIDGE, CELL_PASSABLE, CELL_ROAD, TERRAINS, TERRAIN_COST, type MapCoord, type MapObject, type WorldMap } from '@auvergne/engine';
import { anchorCell } from './anchors.js';
import { integriteDesMurs } from './barrieres.js';
import { buildTerrain, buildWorldAere as buildWorld } from './build.js';
import { CELLS, COLS, IntHeap, NDC, NDR, ROWS, T, idx } from './grid.js';
import { ARTIFACT_POOL, PORTES, TIER_POWER } from './objects.js';
import { detourImpose } from './passages.js';
import { START_KEYS, START_POSITIONS } from './starts.js';
import { franchissable } from './terrain.js';

const GRAINES = [20250816, 7, 987654];
/** Une journée de marche, en points. */
const JOUR = 1800;
const DEPARTS = START_KEYS.map((k) => START_POSITIONS[k].at);
const force = (o: MapObject): number =>
  (o.guard ?? []).reduce((s, p) => s + p.count * TIER_POWER[Number(p.creature.slice(-1))], 0);
const ouverte = (w: { flags: Uint16Array }, i: number): boolean => (w.flags[i] & CELL_PASSABLE) !== 0;

function voisines(i: number): number[] {
  const l: number[] = [];
  for (let k = 0; k < 8; k++) {
    const c = (i % COLS) + NDC[k];
    const r = ((i / COLS) | 0) + NDR[k];
    if (c >= 0 && r >= 0 && c < COLS && r < ROWS) l.push(r * COLS + c);
  }
  return l;
}

/** Dijkstra aux règles du moteur ; `ferme` interdit une case, `use` la rend six fois plus chère. */
function marche(w: WorldMap, de: MapCoord, ferme?: Uint8Array, use?: Uint8Array): { dist: Int32Array; parent: Int32Array } {
  const dist = new Int32Array(CELLS).fill(-1);
  const parent = new Int32Array(CELLS).fill(-1);
  const tas = new IntHeap(CELLS);
  dist[idx(de.col, de.row)] = 0;
  tas.push(0, idx(de.col, de.row));
  const regle = new Uint8Array(CELLS);
  while (tas.length > 0) {
    const i = tas.pop();
    if (regle[i]) continue;
    regle[i] = 1;
    for (const j of voisines(i)) {
      if (!ouverte(w, j) || ferme?.[j]) continue;
      let pas: number = w.terrain[j] === T.eau ? TERRAIN_COST.chemin : TERRAIN_COST[TERRAINS[w.terrain[j]]];
      if (i % COLS !== j % COLS && ((i / COLS) | 0) !== ((j / COLS) | 0)) pas = Math.trunc((pas * 141) / 100);
      if (use?.[j]) pas *= 6;
      if (dist[j] >= 0 && dist[j] <= dist[i] + pas) continue;
      dist[j] = dist[i] + pas;
      parent[j] = i;
      tas.push(dist[j], j);
    }
  }
  return { dist, parent };
}

function trajet(parent: Int32Array, a: MapCoord): number[] {
  const l: number[] = [];
  for (let i = idx(a.col, a.row); i >= 0; i = parent[i]) l.push(i);
  return l;
}

/**
 * Nombre de cases à boucher pour couper `de` de `a` : flot maximal sur les cases, trois cases de large autour de
 * chaque capitale ne comptant pas. L'état 2i est l'entrée d'une case, 2i+1 sa sortie ; `avant` porte le flot.
 */
function coupe(w: { flags: Uint16Array }, de: MapCoord, a: MapCoord): number {
  const pres = (i: number, v: MapCoord): boolean => Math.max(Math.abs((i % COLS) - v.col), Math.abs(((i / COLS) | 0) - v.row)) <= 3;
  const avant = new Int32Array(CELLS).fill(-1);
  for (let flot = 0; ; flot++) {
    const venu = new Int32Array(2 * CELLS).fill(-2);
    const file: number[] = [];
    for (let i = 0; i < CELLS; i++) {
      if (!ouverte(w, i) || !pres(i, de)) continue;
      venu[2 * i] = venu[2 * i + 1] = -1;
      file.push(2 * i + 1);
    }
    let fin = -1;
    for (let t = 0; t < file.length && fin < 0; t++) {
      const s = file[t];
      const i = s >> 1;
      const aller = (z: number): void => {
        if (venu[z] !== -2) return;
        venu[z] = s;
        file.push(z);
      };
      if ((s & 1) === 0) aller(avant[i] < 0 ? s + 1 : 2 * avant[i] + 1);
      else {
        if (avant[i] >= 0) aller(2 * i);
        for (const j of voisines(i)) {
          if (!ouverte(w, j)) continue;
          if (pres(j, a)) fin = s;
          else aller(2 * j);
        }
      }
    }
    if (fin < 0) return flot;
    for (let s = fin; venu[s] >= 0; s = venu[s]) {
      if ((s & 1) === 0) avant[s >> 1] = venu[s] >> 1 === s >> 1 ? -1 : venu[s] >> 1;
    }
  }
}

describe('grande carte : le terrain', () => {
  const t = buildTerrain();

  it('dit toujours la vérité sur ce qui se franchit', () => {
    const fautes: string[] = [];
    for (const w of [t, ...GRAINES.map((g) => buildWorld(g))]) {
      for (let i = 0; i < CELLS; i++) {
        const attendu = w.terrain[i] === T.eau ? (w.flags[i] & CELL_BRIDGE) !== 0 : franchissable(w.terrain[i]);
        if (ouverte(w, i) !== attendu) fautes.push(`${TERRAINS[w.terrain[i]]} en ${i % COLS},${(i / COLS) | 0}`);
      }
    }
    expect(fautes).toEqual([]);
  });

  it('tient d’un seul morceau, avec un septième du pays en crêtes et en eau', () => {
    const vu = new Uint8Array(CELLS);
    const file = [idx(DEPARTS[0].col, DEPARTS[0].row)];
    vu[file[0]] = 1;
    for (let k = 0; k < file.length; k++) {
      for (const j of voisines(file[k])) {
        if (vu[j] || !ouverte(t, j)) continue;
        vu[j] = 1;
        file.push(j);
      }
    }
    let ouvertes = 0;
    for (let i = 0; i < CELLS; i++) if (ouverte(t, i)) ouvertes++;
    expect(file).toHaveLength(ouvertes);
    expect(1 - ouvertes / CELLS).toBeGreaterThan(0.12);
    expect(1 - ouvertes / CELLS).toBeLessThan(0.25);
  });

  it('sépare les capitales par deux à six passages', () => {
    for (let i = 0; i < 5; i++) {
      for (let j = i + 1; j < 5; j++) {
        const n = coupe(t, DEPARTS[i], DEPARTS[j]);
        expect(n, `${START_KEYS[i]} et ${START_KEYS[j]}`).toBeGreaterThanOrEqual(2);
        expect(n, `${START_KEYS[i]} et ${START_KEYS[j]}`).toBeLessThanOrEqual(6);
      }
    }
  });

  it('mure la ligne de partage et les barres ; les trous sont des voies ou des cols', () => {
    let axe = 0;
    let mur = 0;
    for (const m of integriteDesMurs(t.terrain, t.elevation)) {
      expect(m.mur * 2, m.label).toBeGreaterThan(m.axe);
      if (m.crete === 'partage') expect(m.mur * 5).toBeGreaterThanOrEqual(m.axe * 4);
      axe += m.axe;
      mur += m.mur;
    }
    expect(mur * 4).toBeGreaterThanOrEqual(axe * 3);
  });

  it('ouvre trois itinéraires distincts de chaque capitale au Trésor', () => {
    const w = buildWorld(GRAINES[0]);
    const tresor = anchorCell('maison_tresor');
    DEPARTS.forEach((de, k) => {
      const use = new Uint8Array(CELLS);
      const routes: number[][] = [];
      for (let n = 0; n < 3; n++) {
        const route = trajet(marche(w, de, undefined, use).parent, tresor);
        for (const autre of routes) {
          const commun = route.filter((i) => autre.includes(i)).length;
          expect(commun / Math.min(route.length, autre.length), START_KEYS[k]).toBeLessThan(0.4);
        }
        routes.push(route);
        const marge = Math.max(2, route.length >> 3);
        for (const i of route.slice(marge, -marge)) use[i] = 1;
      }
    });
  });

  it('rend le nord-est à Arconsat par la brèche du Bois Roubi, une case de large', () => {
    for (const col of [91, 92]) {
      expect(ouverte(t, idx(col, 17))).toBe(true);
      for (const row of [16, 18]) expect(ouverte(t, idx(col, row)), `${col},${row}`).toBe(false);
    }
    for (const graine of GRAINES) {
      const w = buildWorld(graine);
      const { dist } = marche(w, START_POSITIONS.arconsat.at);
      const pres = (nom: string, at: MapCoord): void =>
        expect(dist[idx(at.col, at.row)] / JOUR, `${nom}, graine ${graine}`).toBeLessThanOrEqual(3);
      pres('col Saint-Thomas', anchorCell('col_st_thomas'));
      for (const lieu of ['des Peurelles', 'de la Boursillade', 'de Moere']) {
        const mine = w.objects.find((o) => o.kind === 'mine' && String(o.data['name']).endsWith(lieu));
        if (!mine) expect.fail(`mine ${lieu}`);
        else pres(lieu, mine.entrance);
      }
    }
  });

  it('fait de Viscomtat un pays de sapins, pour moitié sous les arbres', () => {
    let disque = 0;
    let bois = 0;
    for (let row = 87; row <= 115; row++) {
      for (let col = 17; col <= 45; col++) {
        if ((col - 31) ** 2 + (row - 101) ** 2 > 196) continue;
        disque++;
        if (t.terrain[idx(col, row)] === T.foret) bois++;
      }
    }
    expect(bois / disque).toBeGreaterThan(0.4);
    expect(bois / disque).toBeLessThan(0.5);
  });

  it('se construit en moins de 2,5 s', () => {
    /* Le meilleur de trois, en temps de processeur : la machine de vérification fait souvent autre chose. */
    const temps = [31337, 4, 5].map((graine) => {
      const t0 = process.cpuUsage().user;
      buildWorld(graine);
      return (process.cpuUsage().user - t0) / 1000;
    });
    expect(Math.min(...temps)).toBeLessThan(2500);
  });
});

describe.each(GRAINES)('grande carte : les postes tiennent les voies, graine %d', (graine) => {
  const w = buildWorld(graine);
  const gardes = w.objects.filter((o) => o.kind === 'garde');
  const postes = gardes.filter((o) => o.data['poste'] === true);
  const ferme = new Uint8Array(CELLS);
  for (const o of w.objects) for (const f of o.footprint) if (f.col !== o.entrance.col || f.row !== o.entrance.row) ferme[idx(f.col, f.row)] = 1;
  const garde = new Uint8Array(CELLS);
  for (const o of gardes) garde[idx(o.entrance.col, o.entrance.row)] = 1;

  it('pose des postes sur les voies, garnis, l’empreinte pleine trois fois sur quatre', () => {
    expect(postes.length).toBeGreaterThanOrEqual(30);
    for (const p of postes) {
      expect(w.flags[idx(p.entrance.col, p.entrance.row)] & CELL_ROAD, p.uid).not.toBe(0);
      expect(p.guard?.length, p.uid).toBeGreaterThan(0);
    }
    expect(postes.filter((p) => p.footprint.length === 3).length * 4).toBeGreaterThanOrEqual(postes.length * 3);
  });

  it('tient vraiment les passages : 350 points de détour à chaque col, 400 au poste du milieu', () => {
    const detour = (o: MapObject): number => {
      const e = idx(o.entrance.col, o.entrance.row);
      return detourImpose(w, e, o.footprint.map((f) => idx(f.col, f.row)).filter((i) => i !== e));
    };
    const cols = postes.filter((o) => o.data['col']);
    expect(cols).toHaveLength(6);
    for (const o of cols) expect(detour(o), String(o.data['name'])).toBeGreaterThanOrEqual(350);
    const tous = postes.map(detour).sort((a, b) => a - b);
    expect(tous[tous.length >> 1]).toBeGreaterThan(400);
  });

  it('coûte un combat ou un détour, sans jamais emmurer personne', () => {
    let croisent = 0;
    let libre = 0;
    let detour = 0;
    const evite = ferme.map((x, i) => x | garde[i]);
    for (let i = 0; i < 5; i++) {
      const m = marche(w, DEPARTS[i], ferme);
      const e = marche(w, DEPARTS[i], evite);
      for (let j = i + 1; j < 5; j++) {
        const b = idx(DEPARTS[j].col, DEPARTS[j].row);
        expect(e.dist[b], `${START_KEYS[i]} vers ${START_KEYS[j]}`).toBeGreaterThan(0);
        libre += m.dist[b];
        detour += e.dist[b];
        if (trajet(m.parent, DEPARTS[j]).some((k) => garde[k])) croisent++;
      }
    }
    expect(croisent).toBeGreaterThanOrEqual(6);
    expect(detour).toBeGreaterThan(libre);
  });

  it('donne à chaque porte du pays sa raison d’être : la forcer épargne 0,4 jour au moins, et personne d’enfermé', () => {
    const portes = PORTES.map((p) => gardes.find((o) => o.data['porte'] === p.porte));
    /* On évite tous les autres combats : la porte se juge face à qui cherche à passer sans se battre. */
    const ailleurs = Uint8Array.from(ferme);
    for (const o of w.objects) if (o.guard?.length && !portes.includes(o)) ailleurs[idx(o.entrance.col, o.entrance.row)] = 1;
    const trajets = (fermees: readonly (MapObject | undefined)[]): number[] => {
      const clos = Uint8Array.from(ailleurs);
      for (const o of fermees) if (o) clos[idx(o.entrance.col, o.entrance.row)] = 1;
      return DEPARTS.flatMap((de, i) => {
        const { dist } = marche(w, de, clos);
        return DEPARTS.slice(i + 1).map((a) => dist[idx(a.col, a.row)]);
      });
    };
    /* Au premier jour toutes les portes sont tenues : c'est de là qu'on mesure ce que rapporte d'en forcer une. */
    const tenues = trajets(portes);
    for (const d of tenues) expect(d).toBeGreaterThan(0);
    PORTES.forEach((p, k) => {
      const o = portes[k];
      if (!o) return expect.fail(`${p.name} manque`);
      expect(force(o), p.name).toBeGreaterThanOrEqual(p.force[0]);
      expect(force(o), p.name).toBeLessThanOrEqual(p.force[1]);
      const forcee = trajets(portes.filter((x) => x !== o));
      expect(Math.max(...tenues.map((d, i) => d - forcee[i])), p.name).toBeGreaterThanOrEqual(0.4 * JOUR);
    });
    for (const o of w.objects) {
      if (!['coffre', 'ressource', 'mine'].includes(o.kind) || o.data['fixe'] === true) continue;
      for (const p of PORTES) expect(Math.max(Math.abs(o.at.col - p.at.col), Math.abs(o.at.row - p.at.row)), p.name).toBeGreaterThan(2);
    }
  });

  it('ne laisse aucune pierre levée rapetisser le pays : 60 % de la route au moins entre deux capitales', () => {
    const pierres = w.objects.filter((o) => o.kind === 'monolithe');
    expect(pierres.length).toBeLessThanOrEqual(12);
    expect(pierres.length).toBeGreaterThanOrEqual(10);
    const noeuds = [...DEPARTS, ...pierres.map((o) => o.entrance)];
    const champs = noeuds.map((at) => marche(w, at, ferme).dist);
    const avec = champs.map((f) => noeuds.map((at) => f[idx(at.col, at.row)]));
    pierres.forEach((o, k) => {
      const j = pierres.findIndex((x) => x.uid === o.data['jumeau']);
      expect(j, 'jumelle').toBeGreaterThanOrEqual(0);
      expect(pierres[j].data['jumeau']).toBe(o.uid);
      expect(force(o)).toBeGreaterThanOrEqual(4000);
      expect(force(o)).toBeLessThanOrEqual(12000);
      expect(avec[5 + k][5 + j]).toBeGreaterThanOrEqual(4 * JOUR);
      expect(avec[5 + k][5 + j]).toBeLessThanOrEqual(8 * JOUR);
      DEPARTS.forEach((at, i) => {
        expect(avec[i][5 + k], START_KEYS[i]).toBeGreaterThanOrEqual(JOUR);
        expect(Math.max(Math.abs(o.at.col - at.col), Math.abs(o.at.row - at.row))).toBeGreaterThanOrEqual(12);
      });
    });
    const sans = avec.map((l) => [...l]);
    pierres.forEach((o, k) => (avec[5 + k][5 + pierres.findIndex((x) => x.uid === o.data['jumeau'])] = 0));
    for (let k = 0; k < noeuds.length; k++) {
      for (let i = 0; i < noeuds.length; i++) for (let j = 0; j < noeuds.length; j++) avec[i][j] = Math.min(avec[i][j], avec[i][k] + avec[k][j]);
    }
    for (let i = 0; i < 5; i++) {
      for (let j = i + 1; j < 5; j++) expect(avec[i][j] / sans[i][j], `${START_KEYS[i]} et ${START_KEYS[j]}`).toBeGreaterThanOrEqual(0.6);
    }
    expect(avec[START_KEYS.indexOf('arconsat')][START_KEYS.indexOf('renaudie')]).toBeGreaterThan(8 * JOUR);
  });

  it('donne à chaque couleur un bureau gardé et un dépôt, à trois à cinq jours l’un de l’autre et jamais sur une voie', () => {
    const bureaux = w.objects.filter((o) => o.kind === 'tente_clef');
    const depots = w.objects.filter((o) => o.kind === 'garde_frontiere');
    expect(bureaux.map((o) => o.data['couleur']).sort()).toEqual(['azur', 'grenat', 'sinople']);
    expect(depots.map((o) => o.data['couleur']).sort()).toEqual(['azur', 'grenat', 'sinople']);
    let presDeChezSoi = 0;
    for (const d of depots) {
      const nom = String(d.data['name']);
      const bureau = bureaux.find((o) => o.data['couleur'] === d.data['couleur'])!;
      expect(d.data['bureau'], nom).toBe(bureau.data['name']);
      expect(d.data['ecus'], nom).toBe(5000);
      expect(ARTIFACT_POOL.majeur, nom).toContain(d.data['artifact']);
      expect(force(bureau), nom).toBeGreaterThanOrEqual(5000);
      expect(force(bureau), nom).toBeLessThanOrEqual(10000);
      const champ = marche(w, d.entrance, ferme).dist;
      const loin = champ[idx(bureau.entrance.col, bureau.entrance.row)] / JOUR;
      expect(loin, nom).toBeGreaterThanOrEqual(3);
      expect(loin, nom).toBeLessThanOrEqual(5);
      const maisons = DEPARTS.map((at) => champ[idx(at.col, at.row)] / JOUR);
      for (const m of maisons) expect(m, `${nom} injoignable`).toBeGreaterThan(0);
      if (Math.min(...maisons) < 2) presDeChezSoi++;
      const i = idx(d.at.col, d.at.row);
      expect(w.flags[i] & CELL_ROAD, nom).toBe(0);
      expect(['route', 'chemin'], nom).not.toContain(TERRAINS[w.terrain[i]]);
      const voie = [-2, -1, 0, 1, 2].some((r) => [-2, -1, 0, 1, 2].some((c) => (w.flags[idx(d.at.col + c, d.at.row + r)] & CELL_ROAD) !== 0));
      expect(voie, nom).toBe(true);
    }
    expect(presDeChezSoi).toBeGreaterThanOrEqual(1);
    /* Un dépôt fermé ne coupe la route de personne. */
    const clos = Uint8Array.from(ferme);
    for (const d of depots) clos[idx(d.entrance.col, d.entrance.row)] = 1;
    const depuis = marche(w, DEPARTS[0], clos).dist;
    for (const at of DEPARTS) expect(depuis[idx(at.col, at.row)]).toBeGreaterThanOrEqual(0);
  });

  it('ne laisse jamais marcher plus de 0,7 jour sans rien voir entre deux capitales', () => {
    expect(w.objects.length).toBeGreaterThanOrEqual(900);
    expect(w.objects.length).toBeLessThanOrEqual(1000);
    const servi = new Uint8Array(CELLS);
    for (const { entrance: e } of w.objects) {
      for (let r = Math.max(0, e.row - 2); r <= Math.min(ROWS - 1, e.row + 2); r++) {
        for (let c = Math.max(0, e.col - 2); c <= Math.min(COLS - 1, e.col + 2); c++) servi[idx(c, r)] = 1;
      }
    }
    DEPARTS.forEach((de, i) => {
      const { dist, parent } = marche(w, de, ferme);
      DEPARTS.slice(i + 1).forEach((a, j) => {
        let dernier = 0;
        for (const k of trajet(parent, a).reverse()) {
          if (servi[k] === 0) continue;
          expect((dist[k] - dernier) / JOUR, `${START_KEYS[i]} et ${START_KEYS[i + 1 + j]}, avant ${k % COLS},${(k / COLS) | 0}`).toBeLessThanOrEqual(0.7);
          dernier = dist[k];
        }
      });
    });
  });

  it('mène un chemin à la porte de chaque mine, tous reliés à la grande route', () => {
    const vu = new Uint8Array(CELLS);
    const file: number[] = [];
    for (let i = 0; i < CELLS; i++) if (w.terrain[i] === T.route) {
      vu[i] = 1;
      file.push(i);
    }
    for (let k = 0; k < file.length; k++) {
      for (const j of voisines(file[k])) {
        if (vu[j] || (w.flags[j] & (CELL_ROAD | CELL_BRIDGE)) === 0) continue;
        vu[j] = 1;
        file.push(j);
      }
    }
    for (const o of w.objects) if (o.kind === 'mine') expect(vu[idx(o.entrance.col, o.entrance.row)], String(o.data['name'])).toBe(1);
  });
});

describe('grande carte : aucun lieu ne bouche une route', () => {
  /* 20258735 : une caravane dans le défilé de Cornillon envoyait Viscomtat à huit jours de son bourg. */
  it.each([...GRAINES, 20258735])('gardes vaincus et butin pris, graine %d', (g) => {
    const w = buildWorld(g);
    const pose = new Uint8Array(CELLS);
    for (const o of w.objects) {
      if (['coffre', 'ressource', 'artefact', 'garde'].includes(o.kind)) continue;
      for (const f of o.footprint) pose[idx(f.col, f.row)] = 1;
    }
    const cites = w.objects.filter((o) => o.kind === 'ville' || o.kind === 'village').map((o) => ({ nom: String(o.data['name']), i: idx(o.entrance.col, o.entrance.row) }));
    for (const { i } of cites) pose[i] = 0;
    DEPARTS.forEach((de, k) => {
      const [nu, plein] = [marche(w, de).dist, marche(w, de, pose).dist];
      for (const { nom, i } of cites) {
        expect(plein[i], `${START_KEYS[k]} → ${nom}`).toBeGreaterThanOrEqual(0);
        /* Contourner une auberge ici ou là coûte un peu ; un passage fermé coûte des journées. */
        expect((plein[i] - nu[i]) / JOUR, `${START_KEYS[k]} → ${nom}`).toBeLessThanOrEqual(0.6);
      }
    });
  });
});
