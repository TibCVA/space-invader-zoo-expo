/**
 * Les cinq positions de départ et les combinaisons équilibrées.
 *
 * Chaque position accepte indifféremment l'un des deux types de château : la
 * géographie n'impose jamais la faction (document maître §3.6). Les capitales
 * inoccupées deviennent des seigneuries neutres fortifiées, ce dont le noyau
 * se charge à la création de la partie.
 *
 * Les combinaisons ne sont pas tirées librement : pour deux, trois ou quatre
 * bannières, on n'utilise que des ensembles prédéfinis, choisis pour que les
 * distances au centre et les directions d'expansion restent comparables.
 */
import type { RegionId, StartKey, StartPosition, TownUid } from '@auvergne/engine';
import { anchorCell, type AnchorKey } from './anchors.js';

interface StartSpec {
  key: StartKey;
  anchor: AnchorKey;
  label: string;
  townUid: TownUid;
  region: RegionId;
}

const SPECS: readonly StartSpec[] = [
  {
    key: 'arconsat',
    anchor: 'arconsat',
    label: 'Arconsat',
    townUid: 'T_arconsat',
    region: 'hauts_arconsat',
  },
  {
    key: 'viscomtat',
    anchor: 'viscomtat',
    label: 'Viscomtat',
    townUid: 'T_viscomtat',
    region: 'futaies_viscomtat',
  },
  {
    key: 'cervieres',
    anchor: 'cervieres',
    label: 'Cervières',
    townUid: 'T_cervieres',
    region: 'chatellenie_cervieres',
  },
  {
    key: 'noiretable',
    anchor: 'noiretable',
    label: 'Noirétable',
    townUid: 'T_noiretable',
    region: 'pays_noiretable',
  },
  {
    key: 'renaudie',
    anchor: 'renaudie',
    label: 'La Renaudie',
    townUid: 'T_renaudie',
    region: 'marche_renaudie',
  },
];

function build(): Record<StartKey, StartPosition> {
  const out = {} as Record<StartKey, StartPosition>;
  for (const spec of SPECS) {
    out[spec.key] = {
      key: spec.key,
      label: spec.label,
      at: anchorCell(spec.anchor),
      townUid: spec.townUid,
      region: spec.region,
    };
  }
  return out;
}

/** Ce qu'on dit d'un départ à qui doit le choisir : son risque en un mot, s'il diffère des autres, et une phrase. */
export interface Exposition {
  readonly risque?: 'tranquille' | 'disputé' | 'exposé';
  readonly phrase: string;
}

/**
 * Les cinq capitales sont des lieux réels du Forez : la géographie leur donne plus ou moins de voisins, et l'on ne
 * déplacera pas Cervières. Plutôt que de feindre une symétrie, on la dit, comme à HMM3 où l'on regarde la carte avant
 * de prendre sa place. Les distances et les mines viennent de `apps/worker/src/equite.ts`, vingt graines, au pas d'un
 * héros ordinaire ; le risque, des victoires relevées par `capitales.ts`.
 */
const EXPOSITION_GRANDE: Readonly<Record<StartKey, Exposition>> = {
  arconsat: { risque: 'disputé', phrase: 'Au nord, dos à la montagne. Du sel à la porte, un premier rival à sept jours.' },
  viscomtat: { risque: 'exposé', phrase: 'Au carrefour du pays : quatre voisins, autant de fronts. De l’essence à la porte.' },
  cervieres: { risque: 'disputé', phrase: 'À l’est, le fil d’or à la porte. Noirétable est à six jours.' },
  noiretable: { risque: 'exposé', phrase: 'La vallée la plus riche en mines, mais coincée entre deux voisins. Cervières est à six jours.' },
  renaudie: { risque: 'tranquille', phrase: 'Seule au sud, à dix jours du premier rival. Du fer à la porte ; le sel et l’essence sont loin.' },
};
/** Le pays d'une soirée est petit : les trois maisons y sont à égale distance, seules les richesses diffèrent. */
const EXPOSITION_SOIREE: Partial<Record<StartKey, Exposition>> = {
  arconsat: { phrase: 'Un bourg à prendre dès le premier jour ; le sel et le fil d’or sont loin.' },
  viscomtat: { phrase: 'De l’essence à la porte ; le fer et le sel sont à deux jours.' },
  cervieres: { phrase: 'Le fil d’or à la porte, un bourg à un jour, et quelques hommes de plus dans les murs.' },
};

/** Le petit pays d'une soirée, dans ses deux versions : la première, et celle où les lieux respirent. */
export const estCarteDeSoiree = (carte: string): boolean => [6, 9].includes(Number.parseInt(carte, 10));

/** Ce que risque et promet ce départ, sur cette carte. */
export const expositionDe = (carte: string, k: StartKey): Exposition => (estCarteDeSoiree(carte) ? EXPOSITION_SOIREE[k] : undefined) ?? EXPOSITION_GRANDE[k];

/** Contrat `docs/02-API.md` : les cinq positions de départ. */
export const START_POSITIONS: Readonly<Record<StartKey, StartPosition>> = build();

/** Les cinq clefs, dans l'ordre canonique nord → sud. */
export const START_KEYS: readonly StartKey[] = SPECS.map((s) => s.key);

/**
 * Combinaisons prédéfinies et équilibrées.
 *
 * - à deux, les bannières se font face sur les deux plus longues diagonales ;
 * - à trois, aucun triangle ne laisse deux capitales à moins de quatre-vingts
 *   cases l'une de l'autre ;
 * - à quatre, La Renaudie est toujours présente : sa distance au centre est
 *   compensée par ses réserves, et sa présence évite les blocs de trois
 *   voisins immédiats ;
 * - à cinq, tout le monde joue.
 */
export const START_SETS: Readonly<Record<2 | 3 | 4 | 5, StartKey[][]>> = {
  2: [
    ['arconsat', 'noiretable'],
    ['viscomtat', 'cervieres'],
    ['arconsat', 'viscomtat'],
    ['cervieres', 'renaudie'],
  ],
  3: [
    ['arconsat', 'viscomtat', 'noiretable'],
    ['arconsat', 'cervieres', 'renaudie'],
    ['viscomtat', 'cervieres', 'renaudie'],
    ['arconsat', 'noiretable', 'renaudie'],
  ],
  4: [
    ['arconsat', 'viscomtat', 'cervieres', 'renaudie'],
    ['arconsat', 'viscomtat', 'noiretable', 'renaudie'],
    ['arconsat', 'cervieres', 'noiretable', 'renaudie'],
    ['viscomtat', 'cervieres', 'noiretable', 'renaudie'],
  ],
  5: [['arconsat', 'viscomtat', 'cervieres', 'noiretable', 'renaudie']],
};

/**
 * Les mêmes combinaisons pour la carte 5, resserrées.
 *
 * Elle couvre le même pays au double de surface : avec les ensembles ci-dessus, la rivale la plus proche s'y trouvait
 * à huit jours de marche en moyenne, contre moins de cinq sur la carte 4. On y assemble donc des voisines, et l'on
 * retombe à moins de sept. À deux, on évite le tête-à-tête de Cervières et Noirétable, plus court que tout ce que
 * proposait la carte 4. Chaque village garde au moins une combinaison ; La Renaudie, loin de tout, reçoit la moins
 * lointaine de ses rivales.
 *
 * Cela raccourcit la route et les parties, sans rendre le rythme de la carte 4 : les chiffres sont dans
 * docs/22-GRANDE-CARTE.md, « Quand on croise ses rivaux ».
 */
const SETS_GRANDE_CARTE: typeof START_SETS = {
  2: [
    ['arconsat', 'viscomtat'],
    ['viscomtat', 'cervieres'],
    ['arconsat', 'cervieres'],
    ['viscomtat', 'noiretable'],
    ['viscomtat', 'renaudie'],
  ],
  3: [
    ['arconsat', 'viscomtat', 'cervieres'],
    ['viscomtat', 'cervieres', 'noiretable'],
    ['arconsat', 'cervieres', 'noiretable'],
    ['viscomtat', 'noiretable', 'renaudie'],
  ],
  4: [
    ['arconsat', 'viscomtat', 'cervieres', 'noiretable'],
    ['viscomtat', 'cervieres', 'noiretable', 'renaudie'],
    ['arconsat', 'viscomtat', 'cervieres', 'renaudie'],
  ],
  5: START_SETS[5],
};

/** Le pays d'une soirée n'a que trois capitales : au-delà, il n'y a pas de place. */
const SETS_SOIREE: typeof START_SETS = {
  2: [
    ['arconsat', 'viscomtat'],
    ['viscomtat', 'cervieres'],
    ['arconsat', 'cervieres'],
  ],
  3: [['arconsat', 'viscomtat', 'cervieres']],
  4: [],
  5: [],
};

/** Les combinaisons de départs d'une partie neuve, selon la version de sa carte ; vide : cette carte ne reçoit pas tant de monde. */
export function combinaisonsDeDeparts(carte: string): typeof START_SETS {
  return estCarteDeSoiree(carte) ? SETS_SOIREE : Number.parseInt(carte, 10) >= 5 ? SETS_GRANDE_CARTE : START_SETS;
}

/** Les capitales où l'on peut s'installer sur cette carte. */
export const departsDe = (carte: string): readonly StartKey[] => START_KEYS.filter((k) => combinaisonsDeDeparts(carte)[2].some((s) => s.includes(k)));

/**
 * Les places d'une partie neuve, celle du premier joueur en tête. Le hasard choisit l'ensemble, puis la place qu'il y
 * occupe, sans que l'un décide de l'autre : chaque village de chaque ensemble peut lui échoir.
 */
export function placer(ensembles: readonly StartKey[][], hasard: number, depart: StartKey | null = null): StartKey[] {
  const possibles = depart ? ensembles.filter((l) => l.includes(depart)) : ensembles;
  const l = possibles[hasard % possibles.length] ?? ensembles[0]!;
  const rang = depart && l.includes(depart) ? l.indexOf(depart) : Math.floor(hasard / possibles.length) % l.length;
  return [...l.slice(rang), ...l.slice(0, rang)];
}

/** Centres neutres capturables (document maître §3.6). */
export interface NeutralCenter {
  anchor: AnchorKey;
  townUid: TownUid;
  name: string;
  region: RegionId;
  /** Vocation économique du bourg (document maître §7.4). */
  vocation: string;
}

export const NEUTRAL_CENTERS: readonly NeutralCenter[] = [
  {
    anchor: 'chabreloche',
    townUid: 'T_chabreloche',
    name: 'Chabreloche',
    region: 'vallee_durolle',
    vocation: 'marché et relais',
  },
  {
    anchor: 'le_lac',
    townUid: 'T_le_lac',
    name: 'Le Lac',
    region: 'lac_sagnes',
    vocation: 'caravanes de sel',
  },
  {
    anchor: 'vollore',
    townUid: 'T_vollore',
    name: 'Vollore-Montagne',
    region: 'vollore_pamole',
    vocation: 'granit et vision',
  },
  {
    anchor: 'hermitage',
    townUid: 'T_hermitage',
    name: "Notre-Dame de l'Hermitage",
    region: 'hermitage_peyrotine',
    vocation: 'mana, guérison et réputation',
  },
];
