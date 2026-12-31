/**
 * De l'air entre les lieux.
 *
 * Le semeur compte en cases, l'œil en largeur dessinée : une auberge fait une case et demie, un château trois et demie
 * pour une emprise de deux. À trois cases l'un de l'autre deux bâtiments se touchent, et au pied d'un mur on ne sait
 * plus ce qu'on vise. Cette passe reprend les lieux une fois posés et écarte ceux qui se serrent, au plus près de là où
 * ils étaient : même pays, même poche, sans jamais boucher un passage ni s'asseoir sur une route.
 */
import { CELL_BRIDGE, CELL_PASSABLE, CELL_ROAD, TERRAINS, type MapCoord, type MapObject, type MapObjectKind } from '@auvergne/engine';

/** Ce qui se ramasse ou se combat : petit, et parti une fois pris. */
const DE_PASSAGE: ReadonlySet<MapObjectKind> = new Set<MapObjectKind>(['ressource', 'coffre', 'artefact', 'garde', 'caravane']);
const CITES: ReadonlySet<MapObjectKind> = new Set<MapObjectKind>(['ville', 'village', 'maison_tresor']);

/** Jusqu'où l'on cherche un détour quand des murs se dressent, en cases. */
const TOUR_DE_MURS = 6;

/** Ces murs, posés là, coupent-ils un passage ? Ce qui se rejoignait autour d'eux doit encore se rejoindre sans aller loin. */
function coupe(t: Terre, murs: readonly MapCoord[], porte: MapCoord): boolean {
  const large = TOUR_DE_MURS * 2 + 1;
  const [c0, r0] = [porte.col - TOUR_DE_MURS, porte.row - TOUR_DE_MURS];
  const mur = new Uint8Array(large * large);
  for (const m of murs) mur[(m.row - r0) * large + m.col - c0] = 1;
  const ouvert = (c: number, r: number): boolean => c >= 0 && r >= 0 && c < large && r < large && (t.flags[(r + r0) * t.cols + c + c0]! & CELL_PASSABLE) !== 0;
  /** à quel morceau appartient chaque case de la fenêtre */
  const morceaux = (avecMurs: boolean): Int16Array => {
    const l = new Int16Array(large * large).fill(-1);
    for (let d = 0; d < l.length; d++) {
      if (l[d] !== -1 || !ouvert(d % large, Math.trunc(d / large)) || (avecMurs && mur[d])) continue;
      const file = [d];
      l[d] = d;
      for (const i of file) for (const [dc, dr] of VOISINES) {
        const [c, r] = [(i % large) + dc, Math.trunc(i / large) + dr];
        const j = r * large + c;
        if (!ouvert(c, r) || l[j] !== -1 || (avecMurs && mur[j])) continue;
        l[j] = d;
        file.push(j);
      }
    }
    return l;
  };
  const [avant, apres] = [morceaux(false), morceaux(true)];
  const devient = new Map<number, number>();
  for (let i = 0; i < avant.length; i++) {
    if (apres[i] === -1) continue;
    const deja = devient.get(avant[i]!);
    if (deja === undefined) devient.set(avant[i]!, apres[i]!);
    else if (deja !== apres[i]) return true;
  }
  return false;
}

/**
 * L'emprise d'une cité telle qu'on la dessine : la porte au milieu du bord bas, les murs derrière elle. Un château tient
 * trois cases sur trois, un bourg trois sur deux ; on n'y marche pas, et l'on y entre toujours par-devant. Au fond d'un
 * défilé, elle se fait plus étroite : le voyageur passe encore à côté.
 */
export function empriseDeCite(kind: MapObjectKind, porte: MapCoord, t: Terre): MapCoord[] {
  const murs = (de: number, a: number): MapCoord[] => {
    const cases: MapCoord[] = [];
    for (let r = kind === 'ville' ? -2 : -1; r <= 0; r++) for (let c = de; c <= a; c++) {
      const i = (porte.row + r) * t.cols + porte.col + c;
      /* un mur ne se bâtit ni sur l'eau ni sur une falaise : ces cases-là se ferment toutes seules */
      if ((r === 0 && c === 0) || ((t.flags[i]! & CELL_PASSABLE) !== 0 && TERRAINS[t.terrain[i]!] !== 'eau')) cases.push({ col: porte.col + c, row: porte.row + r });
    }
    return cases;
  };
  for (const [de, a] of [[-1, 1], [0, 1], [-1, 0], [0, 0]] as const) {
    const l = murs(de, a);
    if (!coupe(t, l, porte)) return l;
  }
  return [{ ...porte }];
}

/**
 * Une route qui passe l'eau de biais, entre deux cases de rivière, n'a pas de pont : à l'écran elle s'arrête au bord.
 * On en jette un sur l'une des deux cases, comme partout ailleurs où une route traverse.
 */
export function jeterLesPonts(t: Terre): void {
  const { cols, rows, terrain, flags, region } = t;
  const voie = (i: number): boolean => (flags[i]! & CELL_PASSABLE) !== 0 && (flags[i]! & (CELL_ROAD | CELL_BRIDGE)) !== 0;
  const eau = (i: number): boolean => TERRAINS[terrain[i]!] === 'eau' && (flags[i]! & CELL_PASSABLE) === 0;
  const pontPres = (i: number): boolean => [-cols - 1, -cols, -cols + 1, -1, 0, 1, cols - 1, cols, cols + 1].some((d) => (flags[i + d]! & CELL_BRIDGE) !== 0);
  for (let r = 2; r < rows - 3; r++) for (let c = 2; c < cols - 2; c++) for (const d of [-1, 1]) {
    const a = r * cols + c;
    const b = a + cols + d;
    if (!voie(a) || !voie(b) || !eau(a + d) || !eau(a + cols) || pontPres(a + d) || pontPres(a + cols)) continue;
    flags[a + cols] = flags[a + cols]! | CELL_BRIDGE | CELL_PASSABLE;
    region[a + cols] = region[a]!;
  }
}

/** Les murs d'une cité ont pris la route qui passait là : on la rend à l'herbe, et le traceur en ramènera une à la porte. */
export function rendreLesCours(t: Terre, objets: readonly MapObject[]): void {
  const [prairie, route, chemin] = [TERRAINS.indexOf('prairie'), TERRAINS.indexOf('route'), TERRAINS.indexOf('chemin')];
  for (const o of objets) {
    if (o.kind !== 'ville' && o.kind !== 'village') continue;
    for (const f of o.footprint) {
      const i = f.row * t.cols + f.col;
      if ((t.flags[i]! & CELL_BRIDGE) !== 0 || (t.terrain[i] !== route && t.terrain[i] !== chemin)) continue;
      t.terrain[i] = prairie;
      t.flags[i] = t.flags[i]! & ~CELL_ROAD;
    }
  }
}

/** Cases d'écart voulues entre deux lieux ; pour une cité, comptées depuis son emprise. */
export function ecartAere(a: MapObjectKind, b: MapObjectKind): number {
  const petits = Number(DE_PASSAGE.has(a)) + Number(DE_PASSAGE.has(b));
  return petits === 0 ? 4 : 3;
}

/** Jusqu'où un lieu peut s'écarter de sa place, en cases. */
const PORTEE = 6;

export interface Terre {
  readonly cols: number;
  readonly rows: number;
  readonly terrain: Uint8Array;
  readonly flags: Uint16Array;
  readonly region: Uint8Array;
}

/** Ce qui ne bouge jamais : les cités, et tout ce qui tient un passage. */
const ancre = (o: MapObject): boolean =>
  CITES.has(o.kind) || o.data['poste'] === true || o.data['portail'] === true || o.data['grand'] === true || o.footprint.length > 1 || o.kind === 'garde_frontiere' || o.kind === 'tente_clef' || o.kind === 'obstacle';

/** Qui cède la place : le butin d'abord, puis les lieux semés, puis ceux qui sont écrits à la main. */
const rang = (o: MapObject): number => (ancre(o) ? 9 : (o.data['fixe'] === true ? 4 : 0) + (DE_PASSAGE.has(o.kind) ? 0 : 2) + (o.kind === 'garde' ? 1 : 0));

const VOISINES = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]] as const;

const visibles = (o: MapObject): readonly MapCoord[] => (CITES.has(o.kind) ? o.footprint : [o.at]);
const loin = (a: MapCoord, b: MapCoord): number => Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row));

/** Une rangée de plus au nord d'une cité : le château monte haut, et la caméra est devant. */
const derriere = (x: MapObject, cite: MapObject): number =>
  CITES.has(cite.kind) && Math.abs(x.at.col - cite.entrance.col) <= 2 && x.at.row < Math.min(...cite.footprint.map((f) => f.row)) ? 1 : 0;

/** Distance entre deux lieux tels qu'on les dessine. */
export function ecartVu(a: MapObject, b: MapObject): number {
  let d = Infinity;
  for (const x of visibles(a)) for (const y of visibles(b)) d = Math.min(d, loin(x, y));
  return d;
}

/** Y a-t-il là, pour un lieu de plus, l'air qu'on veut autour de tous ? */
export const respire = (objets: readonly MapObject[], kind: MapObjectKind, at: MapCoord): boolean =>
  objets.every((o) => loin(o.at, at) > 8 || Math.min(...visibles(o).map((c) => loin(c, at))) >= ecartAere(kind, o.kind));

export interface Aeration {
  readonly objects: MapObject[];
  /** combien de lieux ont bougé, et combien de voisinages restent plus serrés que voulu */
  readonly bouges: number;
  readonly serres: number;
}

/** Ce que le pays impose en plus : deux scieries ne se rapprochent pas, un moulin ne quitte pas sa rivière. */
export interface Coutumes {
  /** écart voulu entre deux lieux qui se ressemblent, et ce qui fait qu'ils se ressemblent */
  readonly cle: (o: MapObject) => string;
  readonly ecart: (o: MapObject) => number;
  /** `o` est le lieu tel qu'il était avant tout déplacement */
  readonly permis: (o: MapObject, vers: MapCoord) => boolean;
  /** ceux qu'on ne déplace pas cette fois-ci */
  readonly reste?: (o: MapObject) => boolean;
}

export function aerer(t: Terre, objets: readonly MapObject[], coutumes: Coutumes): Aeration {
  const { cols, rows, terrain, flags, region } = t;
  const o = [...objets];
  const occupe = new Uint8Array(cols * rows);
  for (const x of o) for (const f of x.footprint) occupe[f.row * cols + f.col] = 1;

  /* Un damier de huit cases : on ne compare un lieu qu'à ses voisins. */
  const PAS = 8;
  const large = Math.ceil(cols / PAS);
  const damier: Set<number>[] = Array.from({ length: large * Math.ceil(rows / PAS) }, () => new Set<number>());
  const coin = (c: MapCoord): number => Math.trunc(c.row / PAS) * large + Math.trunc(c.col / PAS);
  o.forEach((x, k) => damier[coin(x.at)]!.add(k));
  const autour = (at: MapCoord): number[] => {
    const out: number[] = [];
    const [c, r] = [Math.trunc(at.col / PAS), Math.trunc(at.row / PAS)];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (c + dc >= 0 && c + dc < large) for (const k of damier[(r + dr) * large + c + dc] ?? []) out.push(k);
    return out;
  };
  /** Ce que coûte une place : zéro quand tout le monde respire. Un voisin collé pèse bien plus que deux voisins un peu près, et le pied d'un château plus que le reste. */
  const gene = (k: number, x: MapObject): number => {
    let g = 0;
    for (const j of autour(x.at)) {
      if (j === k) continue;
      const manque = ecartAere(x.kind, o[j]!.kind) + derriere(x, o[j]!) - ecartVu(x, o[j]!);
      if (manque > 0) g += manque * manque * (CITES.has(o[j]!.kind) ? 4 : 1);
    }
    return g;
  };

  const semblables = new Map<string, number[]>();
  o.forEach((x, k) => semblables.set(coutumes.cle(x), [...(semblables.get(coutumes.cle(x)) ?? []), k]));
  /** Un lieu qui bouge ne se rapproche jamais d'un semblable sous l'écart voulu. */
  const trouble = (k: number, at: MapCoord): boolean => {
    const voulu = coutumes.ecart(o[k]!);
    return (semblables.get(coutumes.cle(o[k]!)) ?? []).some((j) => j !== k && loin(o[j]!.at, at) < Math.min(voulu, loin(o[j]!.at, o[k]!.at)));
  };

  const passe = (i: number): boolean => (flags[i]! & CELL_PASSABLE) !== 0;
  const dedans = (c: number, r: number): boolean => c >= 2 && r >= 2 && c < cols - 2 && r < rows - 2;
  /** Les voisines libres de cette case se rejoignent-elles encore sans elle ? */
  const bouche = (i: number): boolean => {
    let coupures = 0;
    let libres = 0;
    const tour = [-cols, -cols + 1, 1, cols + 1, cols, cols - 1, -1, -cols - 1].map((d) => passe(i + d) && !occupe[i + d]);
    for (let k = 0; k < 8; k++) {
      if (tour[k]) libres++;
      if (tour[k] && !tour[(k + 1) % 8]) coupures++;
    }
    return coupures > 1 || libres < 3;
  };

  const ordre = o.map((_, k) => k).filter((k) => rang(o[k]!) < 9 && !coutumes.reste?.(o[k]!)).sort((a, b) => rang(o[a]!) - rang(o[b]!) || (o[a]!.uid < o[b]!.uid ? -1 : 1));
  for (let passage = 0; passage < 3; passage++) {
    for (const k of ordre) {
      const x = o[k]!;
      const avant = gene(k, x);
      if (avant === 0) continue;
      const depart = x.at.row * cols + x.at.col;
      /* une compagnie au milieu d'un goulet le garde : elle y reste */
      if (x.kind === 'garde' && bouche(depart)) continue;
      const sillage = x.kind === 'caravane' ? CELL_ROAD : 0;
      const vues = new Map<number, number>([[depart, 0]]);
      const file = [depart];
      let mieux = -1;
      let note = avant * 100;
      for (let tete = 0; tete < file.length; tete++) {
        const i = file[tete]!;
        const pas = vues.get(i)!;
        const [col, row] = [i % cols, Math.trunc(i / cols)];
        if (pas > 0 && !occupe[i] && (flags[i]! & (CELL_ROAD | CELL_BRIDGE)) === sillage && region[i] === region[depart] && TERRAINS[terrain[i]!] !== 'eau' && dedans(col, row)) {
          const g = gene(k, { ...x, at: { col, row }, footprint: [{ col, row }] }) * 100 + pas;
          if (g < note && !bouche(i) && !trouble(k, { col, row }) && coutumes.permis(objets[k]!, { col, row })) {
            note = g;
            mieux = i;
          }
        }
        if (pas >= PORTEE || (mieux >= 0 && note < 100)) continue;
        for (const [dc, dr] of VOISINES) {
          const j = i + dr * cols + dc;
          if (vues.has(j) || !passe(j) || (occupe[j] && j !== depart) || loin(objets[k]!.at, { col: col + dc, row: row + dr }) > PORTEE) continue;
          vues.set(j, pas + 1);
          file.push(j);
        }
      }
      if (mieux < 0) continue;
      const at = { col: mieux % cols, row: Math.trunc(mieux / cols) };
      damier[coin(x.at)]!.delete(k);
      occupe[depart] = 0;
      o[k] = { ...x, at, footprint: [{ ...at }], entrance: { ...at } };
      occupe[mieux] = 1;
      damier[coin(at)]!.add(k);
    }
  }

  const bouges = o.filter((x, k) => loin(x.at, objets[k]!.at) > 0).length;
  let serres = 0;
  o.forEach((x, k) => {
    for (const j of autour(x.at)) if (j > k && ecartVu(x, o[j]!) < ecartAere(x.kind, o[j]!.kind)) serres++;
  });
  return { objects: o, bouges, serres };
}
