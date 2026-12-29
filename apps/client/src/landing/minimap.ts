/**
 * Miniature du Forez — le vrai relief, peint depuis le monde de la partie.
 *
 * La carte n'est pas une illustration : c'est le champ d'altitude réel du
 * massif des Bois Noirs, ombragé par la lumière unique du nord-ouest
 * (azimut 315°, élévation 38°) et coloré par sorte de sol. Le calcul coûte une
 * centaine de millisecondes et n'est fait **qu'une fois** par pays : le
 * canvas obtenu est mémorisé au niveau du module, et le monde n'est que lu.
 */

import { REGIONS, TERRAINS, type RegionId, type WorldMap } from '@auvergne/engine';
import { context2d, surface } from './paint.js';
import { clamp, makeNoise2D } from './noise.js';

/** Les teintes de la mini-carte, franches : l'eau, les bois et les chemins se distinguent d'un coup d'œil, même en tout petit. */
const TEINTES: Readonly<Record<string, readonly [number, number, number]>> = {
  route: [226, 200, 142],
  chemin: [203, 168, 108],
  prairie: [130, 148, 84],
  foret: [62, 106, 58],
  pente: [150, 146, 92],
  humide: [92, 134, 104],
  rocher: [146, 140, 130],
  falaise: [128, 120, 112],
  eau: [58, 122, 178],
};

/** En bas, c'est la contrée qui fait la couleur ; la roche pleine reste sombre, et l'on voit d'un coup d'œil où l'on passe. */
const CONTREES: Readonly<Partial<Record<RegionId, readonly [number, number, number]>>> = {
  gour_des_fades: [72, 142, 128],
  cavernes_vaure: [158, 116, 92],
  filon_luisant: [132, 142, 86],
  mer_sans_soleil: [102, 128, 158],
  cheminees: [142, 84, 70],
};
const teinteDEnBas = (region: RegionId, terrain: string): readonly [number, number, number] => {
  const sol = CONTREES[region] ?? TEINTES.rocher!;
  if (terrain === 'falaise') return [56, 54, 62];
  if (terrain === 'eau') return region === 'cheminees' ? [255, 122, 40] : [40, 98, 158];
  if (terrain === 'route' || terrain === 'chemin') return TEINTES.chemin!;
  return terrain === 'foret' ? [sol[0] * 0.72, sol[1] * 0.72, sol[2] * 0.72] : sol;
};

const faites = new WeakMap<WorldMap, HTMLCanvasElement>();

/** Lumière unique : vecteur vers le soleil, azimut 315°, élévation 38°. */
const LX = -0.5573;
const LY = -0.5573;
const LZ = 0.6157;
/** Taille d'une case en mètres, pour l'ombrage : le relief est forcé d'un bon double, quelle que soit la grille. */
const CELL_M = 48;
/** Points par case : de quoi rester net en grand, sur un écran fin. */
const FIN = 4;
/** Côté du carré de bruit qui mord les lisières. */
const T = 256;

/** Peint la carte entière : teinte du sol, ombrage du relief, lisières mordues par le bruit plutôt qu'en escalier. */
export function renderForezMinimap(monde: WorldMap): HTMLCanvasElement {
  const faite = faites.get(monde);
  if (faite) return faite;
  const { cols, rows, terrain, elevation, metresParCase = 108.5 } = monde;
  const pas = (2 * CELL_M * metresParCase) / 108.5;
  /* l'ombrage se calcule une fois par case, puis s'étale en douceur */
  const ombre = new Float32Array(cols * rows);
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++) {
      const i = row * cols + col;
      const dzdx = (elevation[i + (col < cols - 1 ? 1 : 0)]! - elevation[i - (col > 0 ? 1 : 0)]!) / pas;
      const dzdy = (elevation[i + (row < rows - 1 ? cols : 0)]! - elevation[i - (row > 0 ? cols : 0)]!) / pas;
      ombre[i] = clamp(((-dzdx * LX - dzdy * LY + LZ) / Math.sqrt(dzdx * dzdx + dzdy * dzdy + 1) - 0.46) * 2.6 + 0.5, 0, 1);
    }
  const [w, h] = [cols * FIN, rows * FIN];
  const canvas = surface(w, h);
  const ctx = context2d(canvas);
  const image = ctx.createImageData(w, h);
  const data = image.data;
  const enBas = monde.dessous === 0;
  const nt = TERRAINS.length;
  const teintes = enBas ? REGIONS.flatMap((r) => TERRAINS.map((t) => teinteDEnBas(r, t))) : TERRAINS.map((t) => TEINTES[t] ?? TEINTES.prairie!);
  /* un carré de bruit, relu à deux endroits : le retirer à chaque point coûtait dix fois plus */
  const bruit = new Float32Array(T * T);
  const noise = makeNoise2D(4242);
  for (let i = 0; i < T * T; i++) bruit[i] = noise(((i % T) * 1.1) / FIN, (Math.floor(i / T) * 1.1) / FIN) * 0.55;
  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / FIN;
    const b = clamp(v - 0.5, 0, rows - 1.001);
    const cb = Math.floor(b);
    const fb = b - cb;
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / FIN;
      const du = bruit[(y % T) * T + (x % T)]!;
      const dv = bruit[((y + 71) % T) * T + ((x + 113) % T)]!;
      const ici = clamp(Math.floor(v + dv), 0, rows - 1) * cols + clamp(Math.floor(u + du), 0, cols - 1);
      const t = teintes[terrain[ici]! + (enBas ? monde.region[ici]! * nt : 0)]!;
      const a = clamp(u - 0.5, 0, cols - 1.001);
      const ca = Math.floor(a);
      const fa = a - ca;
      const i = cb * cols + ca;
      const l = (ombre[i]! * (1 - fa) + ombre[i + 1]! * fa) * (1 - fb) + (ombre[i + cols]! * (1 - fa) + ombre[i + cols + 1]! * fa) * fb;
      const lumiere = 0.64 + l * 0.54;
      const k = (y * w + x) * 4;
      /* ombre froide, lumière chaude */
      data[k] = t[0] * lumiere;
      data[k + 1] = t[1] * lumiere;
      data[k + 2] = t[2] * (lumiere * 0.86 + 0.13);
      data[k + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  faites.set(monde, canvas);
  return canvas;
}
