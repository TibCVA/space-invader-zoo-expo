/**
 * Un monument par pays, qu'on voit de loin et qui dit où l'on est. Il se dresse sur des cases où
 * personne ne marche, loin des lieux, et ne cache ni une voie ni quoi que ce soit qu'on visite.
 * Sa place se déduit de la carte seule : toute carte a donc les siens, l'ancienne comme les prochaines.
 */
import * as THREE from 'three';
import { CELL_PASSABLE, CELL_ROAD, REGIONS, TERRAINS, type RegionId, type WorldMap } from '@auvergne/engine';
import { batisse } from '../rendu/batisse.js';
import { FIN, type Relief } from './relief.js';

interface Modele {
  readonly nom: string;
  /** cases occupées, de la plus ample à la plus serrée ; le modèle s'y ajuste */
  readonly assises: readonly (readonly [number, number])[];
  /** cases par mètre de l'atelier sur la plus ample assise */
  readonly echelle: number;
  /** hauteur en cases sur la plus ample assise : ce qu'il masque derrière lui */
  readonly haut: number;
  /** jusqu'où il veut bien rétrécir quand la place manque : une ramure déborde sans gêner personne */
  readonly plancher?: number;
  /** les pieds dans l'eau, sur la rive, ou au sec */
  readonly eau?: 'dedans' | 'rive';
}

const CARRE = [[3, 3], [2, 3], [3, 2], [2, 2], [1, 2], [2, 1], [1, 1]] as const;
export const MONUMENTS: Readonly<Record<RegionId, Modele>> = {
  hauts_arconsat: { nom: 'monument-cairn', assises: CARRE, echelle: 0.36, haut: 3.4 },
  vallee_durolle: { nom: 'monument-moulin', assises: CARRE, echelle: 0.34, haut: 3.2, eau: 'rive' },
  lac_sagnes: { nom: 'monument-clocher', assises: CARRE, echelle: 0.34, haut: 3.4, eau: 'dedans' },
  maison_tresor: { nom: 'monument-chene', assises: CARRE, echelle: 0.36, haut: 3.8, plancher: 0.9 },
  chatellenie_cervieres: { nom: 'monument-tour', assises: CARRE, echelle: 0.33, haut: 4 },
  futaies_viscomtat: { nom: 'monument-cascade', assises: CARRE, echelle: 0.35, haut: 3 },
  coeur_bois_noirs: { nom: 'monument-croix', assises: CARRE, echelle: 0.36, haut: 3.8 },
  pays_noiretable: { nom: 'monument-viaduc', assises: [[5, 2], [4, 2], [5, 1], [4, 1], [3, 2], [3, 1], [2, 2], [2, 1]], echelle: 0.36, haut: 2.8 },
  hermitage_peyrotine: { nom: 'monument-chapelle', assises: CARRE, echelle: 0.35, haut: 4 },
  vollore_pamole: { nom: 'monument-carriere', assises: CARRE, echelle: 0.35, haut: 2.8 },
  marche_renaudie: { nom: 'monument-menhirs', assises: CARRE, echelle: 0.36, haut: 2.2 },
  grande_chaussee: { nom: 'monument-porte', assises: CARRE, echelle: 0.34, haut: 3.2 },
  gour_des_fades: { nom: 'monument-lavoir', assises: CARRE, echelle: 0.36, haut: 2.2 },
  cavernes_vaure: { nom: 'monument-cepe', assises: CARRE, echelle: 0.36, haut: 3.2 },
  filon_luisant: { nom: 'monument-chevalement', assises: CARRE, echelle: 0.34, haut: 3.4 },
  mer_sans_soleil: { nom: 'monument-geyser', assises: CARRE, echelle: 0.34, haut: 3 },
  cheminees: { nom: 'monument-orgues', assises: CARRE, echelle: 0.36, haut: 3 },
};

export interface Place {
  readonly pays: RegionId;
  /** case du coin nord-ouest, et cases occupées */
  readonly col: number;
  readonly row: number;
  readonly large: number;
  readonly profond: number;
  /** de la plus ample assise à celle qu'on a trouvée */
  readonly reduit: number;
}

const EAU = TERRAINS.indexOf('eau');

/** Où dresser chaque monument. Un pays sans une seule case perdue n'en a pas. */
export function placer(m: Pick<WorldMap, 'cols' | 'rows' | 'terrain' | 'region' | 'flags' | 'objects'>): Place[] {
  const { cols, rows, terrain, region, flags } = m;
  const pris = new Uint8Array(cols * rows);
  for (const o of m.objects) for (const c of [o.at, o.entrance, ...o.footprint]) pris[c.row * cols + c.col] = 1;
  const compter = (x0: number, z0: number, x1: number, z1: number, f: (i: number) => boolean): number => {
    let n = 0;
    for (let z = Math.max(0, z0); z < Math.min(rows, z1); z++) for (let x = Math.max(0, x0); x < Math.min(cols, x1); x++) if (f(z * cols + x)) n++;
    return n;
  };
  /* un monument se regarde pour lui-même : à côté d'un château, on ne sait plus lequel des deux se visite */
  const cites = m.objects.filter((o) => o.kind === 'ville' || o.kind === 'village' || o.kind === 'maison_tresor').map((o) => o.entrance);
  const colle = (col: number, row: number): number => (cites.some((c) => Math.max(Math.abs(c.col - col), Math.abs(c.row - row)) < 7) ? 30 : 0);
  const places: Place[] = [];
  for (const [r, pays] of REGIONS.entries()) {
    const { assises, haut, eau, plancher = 0.5 } = MONUMENTS[pays];
    const [large0] = assises[0]!;
    for (const [l, p] of assises) {
      const reduit = Math.max(plancher, Math.min(1, l / large0, (p + 1) / (assises[0]![1] + 0.5)));
      const ombre = Math.ceil(haut * reduit * 0.8);
      let mieux: Place | null = null;
      let note = -Infinity;
      for (let row = 1; row < rows - p - 1; row++)
        for (let col = 1; col < cols - l - 1; col++) {
          if (region[(row + (p >> 1)) * cols + col + (l >> 1)] !== r) continue;
          if (compter(col, row, col + l, row + p, (i) => (flags[i]! & CELL_PASSABLE) !== 0 || region[i] !== r)) continue;
          /* rien d'utile derrière lui, ni au ras de ses pieds */
          if (compter(col - 1, row - ombre, col + l + 1, row + p + 2, (i) => pris[i] === 1)) continue;
          if (compter(col, row - ombre + 1, col + l, row, (i) => (flags[i]! & CELL_ROAD) !== 0)) continue;
          const mouille = compter(col, row, col + l, row + p, (i) => terrain[i] === EAU);
          const rive = compter(col - 2, row - 2, col + l + 2, row + p + 2, (i) => terrain[i] === EAU);
          if (!eau && mouille) continue;
          /* on le veut au cœur de son pays, et vu des routes qui passent devant lui */
          const vu = Math.min(12, compter(col - 6, row + p, col + l + 6, row + p + 8, (i) => (flags[i]! & CELL_ROAD) !== 0));
          const chez = compter(col - 6, row - 6, col + l + 6, row + p + 6, (i) => region[i] === r) / ((l + 12) * (p + 12));
          const n = vu + chez * 14 + (eau === 'dedans' ? (12 * mouille) / (l * p) : eau === 'rive' ? Math.min(6, rive) - 2 * mouille : -Math.min(3, rive)) - colle(col, row);
          if (n > note) {
            note = n;
            mieux = { pays, col, row, large: l, profond: p, reduit };
          }
        }
      if (mieux) {
        places.push(mieux);
        break;
      }
    }
  }
  return places;
}

const dresses = new WeakMap<object, Place[]>();
/** Les places d'un monde, cherchées une fois : la carte et les champs de bataille montrent les mêmes. */
export function placesDe(m: Parameters<typeof placer>[0]): Place[] {
  let l = dresses.get(m);
  if (!l) dresses.set(m, (l = placer(m)));
  return l;
}

/** Les monuments d'une carte : chacun monte quand on approche, et ne paraît qu'en terre connue. */
export class Monuments {
  readonly groupe = new THREE.Group();
  readonly debouts: { place: Place; x: number; z: number; etat: 'loin' | 'monte' | 'debout'; mesh: THREE.Mesh | null }[];

  constructor(
    places: readonly Place[],
    private readonly relief: Relief,
  ) {
    this.debouts = places.map((place) => ({ place, x: place.col + place.large / 2, z: place.row + place.profond / 2, etat: 'loin', mesh: null }));
  }

  /** Ce que chacun éclaire la nuit. */
  get feux(): { clef: string; x: number; z: number }[] {
    return this.debouts.map(({ place, x, z }) => ({ clef: MONUMENTS[place.pays].nom, x, z: z + place.profond / 2 }));
  }

  ajuster(cible: THREE.Vector3, portee: number, connue: (x: number, z: number) => boolean): void {
    for (const d of this.debouts) {
      const loin = Math.max(Math.abs(d.x - cible.x), Math.abs(d.z - cible.z));
      if (d.etat === 'loin' && loin < portee + 14) void this.monter(d);
      if (!d.mesh) continue;
      d.mesh.visible = loin < portee + 3 && connue(d.x, d.z);
    }
  }

  private async monter(d: Monuments['debouts'][number]): Promise<void> {
    d.etat = 'monte';
    const { nom, echelle } = MONUMENTS[d.place.pays];
    const mesh = await batisse(nom).catch(() => null);
    /* sans réseau, on retente plus tard, pas à chaque image */
    if (!mesh) return void setTimeout(() => (d.etat = 'loin'), 5000);
    const { relief: r } = this;
    /* les pieds au plus bas de leur assise : aucun ne flotte ; dans l'eau, à fleur d'eau */
    const { large: l, profond: p } = d.place;
    let y = Infinity;
    for (const [a, b] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const) y = Math.min(y, r.hauteur(d.x + a * l * 0.3, d.z + b * p * 0.3));
    if (r.peint(d.x, d.z, 2) < 0.5) y = r.eauNiveau[Math.round(d.z * FIN) * r.hc + Math.round(d.x * FIN)]!;
    mesh.position.set(d.x, y, d.z);
    mesh.scale.setScalar(echelle * d.place.reduit);
    this.groupe.add(mesh);
    d.mesh = mesh;
    d.etat = 'debout';
  }
}
