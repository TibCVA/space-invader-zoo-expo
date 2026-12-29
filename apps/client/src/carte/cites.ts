/**
 * Ce qu'une cité montre sur la carte, d'après ce qu'on y a bâti : l'enceinte grandit couche
 * après couche (palissade, rempart, tours, citadelle, château), le logis suit l'hôtel de ville
 * puis le capitole, et les maisons remplissent la cour. Calcul pur : `chantier.ts` pose le tout.
 */
import { DEFENSES } from '../cite/plan.js';
import { ficheBatie } from '../rendu/batisse.js';
import type { FactionId } from '@auvergne/engine';
import type { Lieu, Piece } from './lieux.js';

/** Le tracé des enceintes est en mètres (tools/lieux3d/lieux_cites.py) : ce qu'un mètre fait de cases. */
const VILLE = 0.23;
const BOURG = 0.16;

/**
 * Rang du dernier ouvrage de défense bâti : 0 rien, 1 palissade, … 5 château. La porte des Farges
 * , le mur de racines et la porte d'eau valent les tours de guet au siège (deux tours) : ils valent les tours ici.
 */
export function defenseDe(bati: readonly string[]): number {
  const n = DEFENSES.reduce((m, d, i) => (bati.includes(d) ? i + 1 : m), 0);
  return n === 2 && bati.some((b) => b === 'granit_porte_farges' || b === 'ermitage_mur_racines' || b === 'fades_porte_eau') ? 3 : n;
}

/** Rang du logis : 0 la maison du bailli, 1 à 3 l'hôtel de ville, 4 le capitole. */
export function logisDe(bati: readonly string[]): number {
  if (bati.some((b) => b.endsWith('_capitole'))) return 4;
  return [3, 2, 1].find((n) => bati.includes(`hotel_ville_${n}`)) ?? 0;
}

const guildeDe = (bati: readonly string[]): number => [5, 4, 3, 2, 1].find((n) => bati.includes(`guilde_${n}`)) ?? 0;

/** Une pièce à `k` fois sa taille d'atelier, posée en mètres du tracé ; `r` en radians. */
function poser(e: number, m: string, x = 0, z = 0, k = 1, r = 0, plus: Partial<Piece> = {}): Piece {
  const [x0, , z0, x1, , z1] = ficheBatie(m)?.boite ?? [-0.5, 0, -0.5, 0.5, 1, 0.5];
  return { m, t: e * k * Math.max(x1! - x0!, z1! - z0!), x: x * e, z: z * e, r, ...plus };
}

/** Où se rangent les maisons, de la plus en vue à la plus discrète ; les ouvrages y passent d'abord. */
const COINS = {
  taverne: [3.25, 2.75, -0.35],
  guilde: [-3.35, 2.65, 0],
  marche: [-4.05, 0.35, 0.5],
  demeure: [4.05, 0.2, -0.5],
  fondGauche: [-2.9, -2.95, 0.35],
  fondDroit: [2.9, -2.95, -0.35],
} as const;
type Coin = keyof typeof COINS;

/** Le donjon est une pièce à part : la carte le met à l'angle du fond, le siège derrière les lignes. */
export const donjon = (f: FactionId, e: number, x: number, z: number): Piece => poser(e, `${f}-donjon`, x / e, z / e);

/** Les couches de l'enceinte : la palissade tombe quand la pierre arrive, le reste s'ajoute. */
function enceinte(e: number, f: FactionId, d: number): Piece[] {
  if (!d) return [];
  const rangs = d === 1 ? [1] : Array.from({ length: d - 1 }, (_, i) => i + 2);
  const angle = (f === 'ermitage' ? -3.9 : -4) * e;
  return [...rangs.map((n) => poser(e, `${f}-enceinte-${n}`)), ...(d > 3 ? [donjon(f, e, angle, angle)] : [])];
}

/** Le drapeau du maître flotte au plus haut : le donjon, une tour du fond, ou le toit du logis (en mètres du tracé). */
function sommet(f: FactionId, d: number, l: number): readonly [number, number, number] {
  if (d > 3) return ({ granit: [-4, 10.2, -4], ermitage: [-3.9, 11.5, -3.9], fades: [-4, 11.3, -4] } as const)[f];
  if (l === 4) return d === 3 ? [-4.35, { granit: 6, ermitage: 6.3, fades: 6.7 }[f], -4.45] : [-4.1, 2.4, -4.2];
  return ([[-1.7, 2.9, -1.8], [-1.4, 2.85, -1.2], [1.5, 6.8, 0.2], [0, 7.1, -0.8]] as const)[l as 0 | 1 | 2 | 3];
}

/** `ouverte` : sans enceinte ni cour pavée, telle qu'on l'aperçoit derrière le mur d'un siège, parfois à flanc de coteau. */
export function cite(f: FactionId, bati: readonly string[], ouverte = false): Lieu {
  const e = VILLE;
  const [d, l, g] = [defenseDe(bati), logisDe(bati), guildeDe(bati)];
  /* les ouvrages communs prennent les couleurs de la faction */
  const pieces: Piece[] = ouverte ? [] : [poser(e, 'cite-cour', 0, 0, 1, 0, { habit: f }), ...enceinte(e, f, d)];
  const logis: readonly (readonly [string, number, number])[] = [['cite-hameau', 1, -0.9], ['hotel-ville-1', 0.64, -1.1], ['hotel-ville-2', 0.86, -1.3], ['hotel-ville-3', 0.8, -1.4], [`${f}-capitole`, { granit: 0.7, ermitage: 0.66, fades: 0.7 }[f], -1.35]];
  const [m, k, z] = logis[l]!;
  pieces.push(poser(e, m, 0, z, k, 0, l < 4 ? { habit: f } : {}));

  const libres = new Set<Coin>(l === 4 ? ['taverne', 'guilde', 'marche', 'demeure'] : (Object.keys(COINS) as Coin[]));
  const loger = (c: Coin, nom: string, k2 = 1, r?: number): void => {
    if (!libres.delete(c)) return;
    const [x, z2, cap] = COINS[c];
    pieces.push(poser(e, nom, x, z2 + (l === 4 && (c === 'marche' || c === 'demeure') ? 0.8 : 0), k2, r ?? cap, { habit: f }));
  };
  if (bati.includes('taverne')) loger('taverne', 'cite-taverne', 0.88);
  if (g) loger('guilde', 'cite-guilde', 0.78 + g * 0.065);
  if (bati.includes('marche')) loger('marche', 'cite-marche', 0.82);
  if (bati.includes(`${f}_demeure_7`)) loger('demeure', `${f}-repaire`, 0.95);
  /* le bourg se peuple à mesure qu'on bâtit */
  const maisons = 2 + Math.floor(bati.length / 4);
  let i = 0;
  for (const c of [...libres]) if (i < maisons) loger(c, `cite-maison-${(i++ % 3) + 1}`, 0.92);

  const [x, y, z2] = sommet(f, d, l);
  return { pieces, haut: d > 3 ? 3.2 : Math.max(1.7, y * e + 0.75, l === 4 ? 2.7 : 0), drapeau: [x * e, y * e, z2 * e] };
}

/** Les bourgs restent des bourgs : la chapelle et ses fermes, puis leur mur, puis leur maison commune. */
export function bourg(f: FactionId, bati: readonly string[]): Lieu {
  const [d, l] = [defenseDe(bati), logisDe(bati)];
  const ferme = [0.62, 0.56, 0.5][l - 1] ?? 0.5;
  const maison = l ? poser(BOURG, `hotel-ville-${Math.min(3, l)}`, 0.5 / BOURG, 0.2 / BOURG, ferme, -0.35) : null;
  const pieces: Piece[] = d
    ? [poser(BOURG, 'cite-cour'), ...enceinte(BOURG, f, d), { m: 'chapelle-0', t: 0.86, x: 0, z: -0.28, r: 0.2 }, { m: 'ferme-0', t: 0.62, x: -0.5, z: 0.16, r: 0.5 }, maison ?? { m: 'ferme-1', t: 0.6, x: 0.52, z: 0.2, r: -0.5 }]
    : [{ m: 'chapelle-0', t: 1.15, x: 0.1, z: -0.45, r: 0.2 }, { m: 'ferme-0', t: 1.05, x: -0.75, z: 0.35, r: 0.5 }, maison ?? { m: 'ferme-1', t: 1, x: 0.8, z: 0.4, r: -0.5 }];
  if (guildeDe(bati)) pieces.push(poser(BOURG, 'cite-guilde', 3.1, -2.6, 0.95));
  const [x, y, z] = sommet(f, d, l);
  return { pieces, haut: d > 3 ? 2.4 : 1.9, drapeau: d > 3 ? [x * BOURG, y * BOURG, z * BOURG] : d ? [-0.56, 0, -0.42] : [0, 0, 0.85] };
}

/** Deux cités de même aspect ont la même clef : tant qu'elle ne change pas, on ne touche à rien. */
export const aspectDe = (l: Lieu): string => l.pieces.map((p) => `${p.m}@${(p.x ?? 0).toFixed(2)},${(p.z ?? 0).toFixed(2)},${p.t.toFixed(2)}`).join(' ');
