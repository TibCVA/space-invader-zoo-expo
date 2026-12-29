/**
 * Le terrain d'En-Bas : de la roche pleine, où l'on creuse des salles, des boyaux et des passages.
 *
 * Tout est entier et tiré d'une graine fixe : le souterrain a la même forme dans toutes les parties, comme le pays.
 * On l'apprend, on s'y retrouve ; seul change ce qu'on y a caché.
 */
import { CELL_BUILDABLE, CELL_CACHE, CELL_PASSABLE, CELL_ROAD, REGIONS, createRng, nextInt, type MapCoord } from '@auvergne/engine';
import { CELLS, COLS, IntHeap, NDC, NDR, T, idx, isqrt, slopeDegrees } from '../grande/grid.js';
import type { ObjectContext } from '../grande/objects.js';
import { couvre, franchissable, markEdges } from '../grande/terrain.js';
import { METRES_PAR_CASE } from '../grande/projection.js';
import { fractalNoise, hash2i, valueNoise } from '../noise.js';
import { CONTREES, DESCENTES, PASSAGES, type Contree, type Pays } from './contrees.js';
import { FOND } from './grille.js';

const GRAINE = 0x0ade5;
/** Le bord reste de la roche : personne ne tombe de la carte. */
const MARGE = 4;

export interface Salle {
  readonly col: number;
  readonly row: number;
  readonly rayon: number;
  readonly pays: number;
}

export interface Passage {
  readonly at: MapCoord;
  readonly nom: string;
  readonly entre: readonly [Contree, Contree];
}

export interface Fosse {
  readonly ctx: ObjectContext;
  readonly salles: readonly Salle[];
  readonly passages: readonly Passage[];
  /** la case d'arrivée de chaque descente, dans l'ordre de `DESCENTES` */
  readonly arrivees: readonly MapCoord[];
  /** la case du grand gardien de chaque contrée */
  readonly fonds: readonly MapCoord[];
}

const dist2 = (ac: number, ar: number, bc: number, br: number): number => (ac - bc) ** 2 + (ar - br) ** 2;

/** À quelle contrée est une case : la plus proche, à son poids près, et la frontière ondule. */
function contreeDe(col: number, row: number): number {
  const c = col + valueNoise(col, row, 17, GRAINE + 1, 9);
  const r = row + valueNoise(col, row, 17, GRAINE + 2, 9);
  let qui = 0;
  let mieux = 0x7fffffff;
  CONTREES.forEach((p, k) => {
    /* la Mer s'étale en largeur : au nord et au sud, ses voisines se touchent */
    const haut = p.id === 'mer_sans_soleil' ? Math.trunc(((r - p.coeur[1]) * 16) / 10) : r - p.coeur[1];
    const d = Math.trunc((isqrt(((c - p.coeur[0]) ** 2 + haut ** 2) * 100) * 100) / p.poids);
    if (d < mieux) [qui, mieux] = [k, d];
  });
  return qui;
}

/** Les salles : les obligées d'abord (arrivées, fonds), puis autant que la place en permet, sans jamais se confondre. */
function semerLesSalles(pays: Uint8Array): Salle[] {
  const rng = createRng(GRAINE, 1);
  const salles: Salle[] = [];
  const poser = (col: number, row: number, rayon: number, k: number): void => {
    salles.push({ col, row, rayon, pays: k });
  };
  CONTREES.forEach((p, k) => poser(p.fond[0], p.fond[1], p.id === 'mer_sans_soleil' ? 5 : 8, k)); // l'île, seule petite salle, ne se relie à rien : on y va par la chaussée
  for (const d of DESCENTES) poser(d.bas[0], d.bas[1], 6, CONTREES.findIndex((p) => p.id === d.vers));
  for (let essai = 0; essai < 6000; essai++) {
    const col = nextInt(rng, MARGE + 5, COLS - MARGE - 6);
    const row = nextInt(rng, MARGE + 5, FOND - MARGE - 6);
    const rayon = nextInt(rng, 6, 10) - (essai > 2500 ? 2 : 0);
    const k = pays[idx(col, row)]!;
    /* la Mer est au milieu : rien ne se creuse dans son lit */
    if (dist2(col, row, 79, 65) < (rayon + 21) ** 2) continue;
    if (salles.some((s) => dist2(col, row, s.col, s.row) < (rayon + s.rayon) ** 2)) continue;
    poser(col, row, rayon, k);
  }
  return salles;
}

/** Relie les salles d'une contrée au plus court, puis ouvre quelques boucles : un boyau sans issue n'est drôle qu'une fois. */
function relier(salles: readonly Salle[], k: number): [Salle, Salle][] {
  const l = salles.filter((s) => s.pays === k && !(s.col === 79 && s.row === 65));
  const liens: [Salle, Salle][] = [];
  const reliees = [l[0]!];
  while (reliees.length < l.length) {
    let choix: [Salle, Salle, number] | null = null;
    for (const a of reliees) for (const b of l) {
      if (reliees.includes(b)) continue;
      const d = dist2(a.col, a.row, b.col, b.row);
      if (!choix || d < choix[2]) choix = [a, b, d];
    }
    liens.push([choix![0], choix![1]]);
    reliees.push(choix![1]);
  }
  const deja = (a: Salle, b: Salle): boolean => liens.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
  for (const a of l) {
    const [, seconde, troisieme] = l.filter((b) => b !== a).sort((b, c) => dist2(a.col, a.row, b.col, b.row) - dist2(a.col, a.row, c.col, c.row));
    for (const b of [seconde, troisieme]) if (b && !deja(a, b) && hash2i(a.col + b.col, a.row + b.row, GRAINE) % 100 < 45 && dist2(a.col, a.row, b.col, b.row) < 26 ** 2) liens.push([a, b]);
  }
  return liens;
}

/** Un boyau entre deux points : il cherche la roche tendre, donc il serpente. Rend ses cases. */
function percer(de: MapCoord, vers: MapCoord, interdit: (i: number) => boolean, ouvert: Uint8Array): number[] {
  const prix = new Int32Array(CELLS).fill(0x7fffffff);
  const venu = new Int32Array(CELLS).fill(-1);
  const tas = new IntHeap(1 << 12);
  const [a, b] = [idx(de.col, de.row), idx(vers.col, vers.row)];
  prix[a] = 0;
  tas.push(0, a);
  while (tas.length > 0) {
    const i = tas.pop();
    if (i === b) break;
    const [col, row] = [i % COLS, (i / COLS) | 0];
    for (let k = 0; k < 8; k++) {
      const [c, r] = [col + NDC[k]!, row + NDR[k]!];
      if (c < MARGE || r < MARGE || c >= COLS - MARGE || r >= FOND - MARGE) continue;
      const j = idx(c, r);
      if (interdit(j)) continue;
      const g = prix[i]! + Math.trunc((((ouvert[j] ? 16 : 22) + valueNoise(c, r, 5, GRAINE + 7, 15)) * (k % 2 ? 141 : 100)) / 100);
      if (g >= prix[j]!) continue;
      prix[j] = g;
      venu[j] = i;
      tas.push(g, j);
    }
  }
  const chemin: number[] = [];
  for (let i = b; i >= 0; i = venu[i]!) chemin.push(i);
  return chemin;
}

export function creuser(): Fosse {
  const pays = new Uint8Array(CELLS);
  for (let row = 0; row < FOND; row++) for (let col = 0; col < COLS; col++) pays[idx(col, row)] = contreeDe(col, row);
  const salles = semerLesSalles(pays);
  /* une salle appartient tout entière à sa contrée */
  for (const s of salles) for (let r = s.row - s.rayon - 2; r <= s.row + s.rayon + 2; r++) for (let c = s.col - s.rayon - 2; c <= s.col + s.rayon + 2; c++) if (c >= 0 && r >= 0 && c < COLS && r < FOND && dist2(c, r, s.col, s.row) <= (s.rayon + 2) ** 2) pays[idx(c, r)] = s.pays;

  const ouvert = new Uint8Array(CELLS);
  const ouvrir = (col: number, row: number): void => {
    if (col >= MARGE && row >= MARGE && col < COLS - MARGE && row < FOND - MARGE) ouvert[idx(col, row)] = 1;
  };
  for (const s of salles)
    for (let r = s.row - s.rayon - 3; r <= s.row + s.rayon + 3; r++) for (let c = s.col - s.rayon - 3; c <= s.col + s.rayon + 3; c++) {
      const bord = s.rayon * 10 + valueNoise(c, r, 6, GRAINE + 3, 26) + valueNoise(c, r, 3, GRAINE + 4, 12);
      if (dist2(c, r, s.col, s.row) * 100 <= bord * bord) ouvrir(c, r);
    }
  /* la Mer sans soleil : un grand vide rond, dont l'eau remplira le milieu */
  for (let r = 38; r < 93; r++) for (let c = 50; c < 109; c++) {
    const bord = 215 + valueNoise(c, r, 9, GRAINE + 5, 34) + valueNoise(c, r, 4, GRAINE + 6, 14);
    if ((dist2(c, r, 79, 65) - Math.trunc(((r - 65) ** 2) * -30 / 100)) * 100 <= bord * bord) ouvrir(c, r);
  }

  const voies: number[][] = [];
  CONTREES.forEach((_, k) => {
    for (const [a, b] of relier(salles, k)) {
      const v = percer(a, b, (i) => pays[i] !== k, ouvert);
      voies.push(v);
      for (const [n, i] of v.entries()) {
        const large = 2 + (valueNoise(n, i % 31, 7, GRAINE + 8, 100) > 5 ? 1 : 0);
        for (let r = 0; r <= large; r++) for (let c = 0; c <= large; c++) if (pays[i + r * COLS + c] === k) ouvrir((i % COLS) + c, ((i / COLS) | 0) + r);
      }
    }
  });

  /* Entre deux contrées, un seul boyau d'une case : c'est là qu'on se bat. */
  /* Il peut traverser la roche d'une troisième, jamais ses salles ni leurs abords. */
  const creux = new Uint8Array(CELLS);
  for (let i = COLS * 2; i < CELLS - COLS * 2; i++) if (ouvert[i]) for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) creux[i + r * COLS + c] = 1;
  const muraille = (a: number, b: number) => (i: number): boolean => pays[i] !== a && pays[i] !== b && creux[i] === 1;
  const frontiere = new Uint8Array(CELLS);
  for (let i = COLS; i < CELLS - COLS; i++) if (ouvert[i] && [1, -1, COLS, -COLS, COLS + 1, COLS - 1, -COLS + 1, -COLS - 1].some((d) => pays[i + d] !== pays[i])) frontiere[i] = 1;
  for (let i = 0; i < CELLS; i++) if (frontiere[i]) ouvert[i] = 0;
  const passages: Passage[] = [];
  for (const [x, y, nom] of PASSAGES) {
    const [a, b] = [x, y].map((id) => CONTREES.findIndex((p) => p.id === id)) as [number, number];
    let choix: [Salle, Salle, number] | null = null;
    const siens = (k: number): Salle[] => salles.filter((s) => s.pays === k && !(s.col === 79 && s.row === 65));
    for (const s of siens(a)) for (const t of siens(b)) {
      const d = dist2(s.col, s.row, t.col, t.row);
      if (!choix || d < choix[2]) choix = [s, t, d];
    }
    const v = percer(choix![0], choix![1], muraille(a, b), ouvert);
    voies.push(v);
    /* la garde se tient au plus étroit : la case de roche percée la plus proche du milieu */
    const perces = v.filter((i) => !ouvert[i]);
    for (const i of v) ouvrir(i % COLS, (i / COLS) | 0);
    const i = perces[perces.length >> 1]!;
    passages.push({ at: { col: i % COLS, row: (i / COLS) | 0 }, nom, entre: [x, y] });
  }

  const ctx = peindre(pays, ouvert, salles, voies);
  const fonds = CONTREES.map((p) => ({ col: p.fond[0], row: p.fond[1] }));
  const arrivees = DESCENTES.map((d) => ({ col: d.bas[0], row: d.bas[1] }));
  nettoyer(ctx, arrivees[0]!);
  markEdges(ctx.terrain, ctx.flags);
  return { ctx, salles, passages, arrivees, fonds };
}

/** Donne à chaque case creusée son sol, à chaque contrée son caractère, et aux parois leur hauteur. */
function peindre(pays: Uint8Array, ouvert: Uint8Array, salles: readonly Salle[], voies: readonly number[][]): ObjectContext {
  const terrain = new Uint8Array(CELLS).fill(T.falaise);
  const region = new Uint8Array(CELLS);
  const rang = CONTREES.map((p) => REGIONS.indexOf(p.id));
  for (let i = 0; i < CELLS; i++) region[i] = rang[pays[i]!]!;
  /* une case où l'on doit pouvoir passer reste au sec : les voies, les arrivées, les fonds */
  const garde = new Uint8Array(CELLS);
  for (const v of voies) for (const i of v) garde[i] = 1;
  const marquer = (c: number, r: number, n: number): void => {
    for (let y = r - n; y <= r + n; y++) for (let x = c - n; x <= c + n; x++) garde[idx(x, y)] = 1;
  };
  for (const d of DESCENTES) marquer(d.bas[0], d.bas[1], 2);
  for (const p of CONTREES) marquer(p.fond[0], p.fond[1], 2);

  const pourcent = (c: number, r: number, cell: number, sel: number): number =>
    Math.min(99, Math.max(0, 50 + fractalNoise(c, r, GRAINE + sel, [{ cell, amp: 62 }, { cell: Math.max(2, cell >> 1), amp: 30 }])));
  for (let row = 0; row < FOND; row++) for (let col = 0; col < COLS; col++) {
    const i = idx(col, row);
    if (!ouvert[i]) continue;
    const p: Pays = CONTREES[pays[i]!]!;
    let t: number = T.prairie;
    const [eau, bois, roc, sec] = [pourcent(col, row, 8, 20), pourcent(col, row, 9, 21), pourcent(col, row, 4, 22), pourcent(col, row, 11, 23)];
    if (bois < p.bois) t = T.foret;
    else if (sec < p.lande) t = T.lande;
    else if (eau < p.eau + p.humide) t = T.humide;
    if (!garde[i]) {
      if (roc < p.rocher) t = T.rocher;
      if (eau < p.eau) t = T.eau;
    }
    if (p.id === 'mer_sans_soleil') {
      const large = 150 + valueNoise(col, row, 8, GRAINE + 30, 28) + valueNoise(col, row, 4, GRAINE + 31, 12);
      const ile = dist2(col, row, p.fond[0], p.fond[1]);
      const d = (ile + Math.trunc(((row - 65) ** 2 * 30) / 100)) * 100;
      if (d <= large * large) t = ile <= 26 ? T.lande : !garde[i] || dist2(col, row, 79, 65) < 13 ** 2 ? T.eau : t;
    }
    terrain[i] = t;
  }
  chausseeDeLIle(terrain);

  /* Les vieilles voies de wagonnets : on y marche mieux, et elles disent où aller. */
  const flags = new Uint16Array(CELLS);
  for (const v of voies) for (const i of v) if (terrain[i] !== T.falaise && terrain[i] !== T.eau) {
    if (valueNoise(i % COLS, (i / COLS) | 0, 9, GRAINE + 40, 100) > -45) terrain[i] = T.chemin;
  }
  for (let i = 0; i < CELLS; i++) {
    const t = terrain[i]!;
    let f = franchissable(t) ? CELL_PASSABLE : 0;
    if (t === T.chemin || t === T.route) f |= CELL_ROAD;
    else if (f && t !== T.humide) f |= CELL_BUILDABLE;
    if (couvre(t)) f |= CELL_CACHE;
    flags[i] = f;
  }
  const elevation = relief(pays, terrain);
  const slope = new Uint8Array(CELLS);
  for (let row = 1; row < FOND - 1; row++) for (let col = 1; col < COLS - 1; col++) {
    const i = idx(col, row);
    const monte = Math.max(Math.abs(elevation[i + 1]! - elevation[i - 1]!), Math.abs(elevation[i + COLS]! - elevation[i - COLS]!));
    slope[i] = Math.min(90, slopeDegrees(monte, METRES_PAR_CASE * 2));
  }
  void salles;
  return { terrain, region, elevation, slope, flags };
}

/** L'île au milieu de la Mer ne se gagne que par une chaussée étroite, du côté du levant. */
function chausseeDeLIle(terrain: Uint8Array): void {
  const row = 65;
  for (let col = 82; col < 109; col++) {
    const i = idx(col, row + Math.trunc(valueNoise(col, 3, 6, GRAINE + 50, 2)));
    for (const j of [i, i + COLS]) if (terrain[j] === T.eau) terrain[j] = T.lande;
  }
}

/** Les parois montent d'un coup puis s'arrondissent ; l'eau et la lave se creusent un lit. */
function relief(pays: Uint8Array, terrain: Uint8Array): Int16Array {
  const loin = new Int32Array(CELLS).fill(-1);
  const file: number[] = [];
  for (let i = 0; i < FOND * COLS; i++) if (terrain[i] !== T.falaise) {
    loin[i] = 0;
    file.push(i);
  }
  for (let n = 0; n < file.length; n++) {
    const i = file[n]!;
    const col = i % COLS;
    for (const d of [1, -1, COLS, -COLS]) {
      const j = i + d;
      if (j < 0 || j >= FOND * COLS || (d === 1 && col === COLS - 1) || (d === -1 && col === 0) || loin[j]! >= 0) continue;
      loin[j] = loin[i]! + 1;
      file.push(j);
    }
  }
  const MONTEE = [0, 58, 84, 96, 104];
  const out = new Int16Array(CELLS).fill(560);
  for (let row = 0; row < FOND; row++) for (let col = 0; col < COLS; col++) {
    const i = idx(col, row);
    /* d'une contrée à l'autre, le sol descend en pente douce : on moyenne les voisines */
    let somme = 0;
    let n = 0;
    for (let dr = -8; dr <= 8; dr += 4) for (let dc = -8; dc <= 8; dc += 4) {
      const [c, r] = [col + dc, row + dr];
      if (c < 0 || r < 0 || c >= COLS || r >= FOND) continue;
      somme += CONTREES[pays[idx(c, r)]!]!.sol;
      n++;
    }
    const sol = Math.trunc(somme / n) + fractalNoise(col, row, GRAINE + 60, [{ cell: 14, amp: 10 }, { cell: 5, amp: 4 }]);
    const paroi = loin[i]! > 0 ? MONTEE[Math.min(4, loin[i]!)]! + valueNoise(col, row, 5, GRAINE + 61, 16) : 0;
    out[i] = sol + paroi - (terrain[i] === T.eau ? 9 : 0) + (terrain[i] === T.rocher ? 14 : 0);
  }
  return out;
}

/** Ce qu'on ne peut pas atteindre redevient de la roche ou de l'eau : aucun trésor derrière un mur. */
function nettoyer(ctx: ObjectContext, depart: MapCoord): void {
  const vu = new Uint8Array(CELLS);
  const file = [idx(depart.col, depart.row)];
  vu[file[0]!] = 1;
  for (let n = 0; n < file.length; n++) {
    const i = file[n]!;
    const [col, row] = [i % COLS, (i / COLS) | 0];
    for (let k = 0; k < 8; k++) {
      const [c, r] = [col + NDC[k]!, row + NDR[k]!];
      if (c < 0 || r < 0 || c >= COLS || r >= FOND) continue;
      const j = idx(c, r);
      if (vu[j] || (ctx.flags[j]! & CELL_PASSABLE) === 0) continue;
      vu[j] = 1;
      file.push(j);
    }
  }
  for (let i = 0; i < CELLS; i++) if (!vu[i] && (ctx.flags[i]! & CELL_PASSABLE) !== 0) {
    ctx.terrain[i] = T.rocher;
    ctx.flags[i] = 0;
  }
}
