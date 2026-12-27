/** Ce que chaque lieu de la carte montre : modèle, taille, orientation, vie. */
import type { MapObject } from '@auvergne/engine';
import type { Porte } from './effets.js';

export interface Piece {
  m: string;
  /** largeur au sol, ou hauteur si `h` */
  t: number;
  h?: boolean;
  x?: number;
  z?: number;
  r?: number;
}
export interface Lieu {
  pieces: Piece[];
  /** hauteur de l'étiquette et du drapeau */
  haut: number;
  drapeau?: [number, number, number];
  fumee?: [number, number, number];
  lueur?: number;
  /** d'où sort la lumière la nuit, au sol */
  foyer?: [number, number];
  flotte?: boolean;
}

/** Ce qui s'ouvre ou s'éclaire sur chaque peinture quand on y entre, relevé sur l'image. */
export const PORTES: Readonly<Record<string, Porte>> = {
  auberge: [0.43, 0.19, 0.12, 0.24, 1],
  banque: [0.4, 0.21, 0.27, 0.43, 0],
  'maison-tresor': [0.37, 0.22, 0.21, 0.33, 2],
  mine: [0.32, 0.25, 0.28, 0.41, 0],
  sanctuaire: [0.49, 0.27, 0.11, 0.21, 1],
  temple: [0.35, 0.24, 0.28, 0.44, 0],
  'tente-clef': [0.38, 0.2, 0.22, 0.42, 0],
  'marche-noir': [0.2, 0.3, 0.5, 0.35, 0],
  cartographe: [0.52, 0.55, 0.23, 0.3, 0],
  'moulin-0': [0.237, 0.185, 0.066, 0.14, 1],
  'chapelle-0': [0.61, 0.18, 0.09, 0.17, 1],
  'chapelle-1': [0.36, 0.235, 0.06, 0.155, 1],
  'ferme-1': [0.22, 0.14, 0.14, 0.26, 2],
  'ferme-3': [0.15, 0.28, 0.09, 0.14, 0],
  'tour-3': [0.465, 0.045, 0.075, 0.095, 1],
  'halle-sel': [0.28, 0.115, 0.14, 0.19, 2],
  'granit-atelier-fildor': [0.183, 0.165, 0.05, 0.1, 1],
  'granit-porte-farges': [0.357, 0.18, 0.105, 0.137, 3],
  'granit-capitole': [0.38, 0.26, 0.06, 0.096, 2],
  'ermitage-capitole': [0.635, 0.282, 0.04, 0.06, 1],
  'ermitage-source': [0.44, 0.2, 0.18, 0.13, 0],
  'granit-demeure-1': [0.457, 0.098, 0.056, 0.103, 1],
  'granit-demeure-2': [0.306, 0.109, 0.045, 0.091, 1],
  'granit-demeure-3': [0.33, 0.1, 0.37, 0.12, 0],
  'granit-demeure-4': [0.369, 0.123, 0.038, 0.081, 1],
  'granit-demeure-5': [0.546, 0.066, 0.092, 0.099, 2],
  'granit-demeure-6': [0.47, 0.191, 0.027, 0.056, 1],
  'granit-demeure-7': [0.405, 0.308, 0.038, 0.07, 1],
  'ermitage-demeure-1': [0.29, 0.07, 0.11, 0.1, 0],
  'ermitage-demeure-2': [0.355, 0.122, 0.047, 0.086, 1],
  'ermitage-demeure-3': [0.38, 0.24, 0.12, 0.12, 0],
  'ermitage-demeure-4': [0.38, 0.42, 0.12, 0.18, 0],
  'ermitage-demeure-5': [0.4, 0.26, 0.2, 0.12, 0],
  'ermitage-demeure-6': [0.17, 0.3, 0.13, 0.1, 0],
  'ermitage-demeure-7': [0.46, 0.22, 0.2, 0.27, 0],
};

const seul = (m: string, t: number, haut: number, plus: Partial<Lieu> = {}, h = false): Lieu => ({ pieces: [{ m, t, h }], haut, ...plus });

/** Un gisement, une silhouette : la grange aux grumes, les blocs à ciel ouvert, la tour du péage, la galerie de fer. */
const MINES: Record<string, Lieu> = {
  bois: { pieces: [{ m: 'ferme-1', t: 1.4, r: 0.25, x: -0.12, z: -0.2 }, { m: 'ressource-bois', t: 0.8, x: 0.52, z: 0.38 }, { m: 'ressource-bois', t: 0.62, x: -0.28, z: 0.58, r: 0.7 }], haut: 1.2, drapeau: [-0.72, 0, 0.4], fumee: [-0.3, 0.75, -0.3] },
  granit: { pieces: [{ m: 'rocher-2', t: 1.35, z: -0.2 }, { m: 'rocher-0', t: 0.75, x: -0.55, z: 0.35, r: 0.4 }, { m: 'ressource-granit', t: 0.72, x: 0.45, z: 0.45 }], haut: 1.25, drapeau: [-0.2, 0, 0.62] },
  fer: { pieces: [{ m: 'mine', t: 1.2, r: -0.2, z: -0.1 }, { m: 'ressource-fer', t: 0.5, x: 0.45, z: 0.45 }], haut: 1.2, drapeau: [-0.52, 0, 0.35] },
  sel: { pieces: [{ m: 'halle-sel', t: 1.3, r: 0.25, z: -0.1 }, { m: 'ressource-sel', t: 0.5, x: 0.45, z: 0.48 }], haut: 1.1, drapeau: [-0.55, 0, 0.35] },
  essence: { pieces: [{ m: 'ermitage-source', t: 1.25, r: 0.2, z: -0.1 }, { m: 'ressource-essence', t: 0.45, x: 0.45, z: 0.48 }], haut: 1.1, drapeau: [-0.55, 0, 0.35] },
  filDor: { pieces: [{ m: 'granit-atelier-fildor', t: 1.35, r: 0.2, z: -0.1 }, { m: 'ressource-filDor', t: 0.42, x: 0.45, z: 0.48 }], haut: 1.1, drapeau: [-0.55, 0, 0.35] },
  ecus: { pieces: [{ m: 'tour-3', t: 1.95, h: true, z: -0.15 }, { m: 'ressource-ecus', t: 0.62, x: 0.5, z: 0.45 }], haut: 2, drapeau: [-0.55, 0, 0.35], lueur: 0.3 },
};

/** Les Trois Rochers : trois silhouettes qu'on ne confond ni entre elles, ni avec le décor. */
const ROCHERS: readonly Lieu[] = [
  { pieces: [{ m: 'aiguille-2', t: 2.1, h: true, z: -0.15 }, { m: 'rocher-1', t: 0.75, x: 0.62, z: 0.35, r: 0.4 }, { m: 'fougere-1', t: 0.45, x: -0.6, z: 0.45 }], haut: 2.3, lueur: 0.9 },
  { pieces: [{ m: 'rocher-3', t: 1.9, z: -0.15 }, { m: 'croix-1', t: 0.95, h: true, x: 0.72, z: 0.4 }, { m: 'rocher-0', t: 0.6, x: -0.72, z: 0.45, r: 0.5 }], haut: 1.9, lueur: 0.9 },
  { pieces: [{ m: 'aiguille-4', t: 1.8, h: true, z: -0.2 }, { m: 'ressource-filDor', t: 0.6, x: 0.5, z: 0.5 }, { m: 'ressource-ecus', t: 0.55, x: -0.5, z: 0.5 }], haut: 2, lueur: 1 },
];
const VIEUX_CHENE: Lieu = { pieces: [{ m: 'hetre-2', t: 2.3, h: true, z: -0.2 }, { m: 'souche-1', t: 0.6, x: -0.65, z: 0.45 }, { m: 'croix-3', t: 0.7, h: true, x: 0.6, z: 0.5 }], haut: 2.4, lueur: 0.5 };

/** Demeures extérieures : on reprend le bâtiment de recrutement de la créature. */
function demeure(o: MapObject): Lieu {
  const c = String(o.data['creature'] ?? 'granit_t1').match(/^(granit|ermitage)_t(\d)/);
  return seul(c ? `${c[1]}-demeure-${c[2]}` : 'demeure', 1.6, 1.5, { drapeau: [-0.6, 0, 0.4], fumee: [0.2, 0.9, -0.1] });
}

/** Les repaires se reconnaissent à leur nom : une crypte n'est pas un terrier. */
function repaire(nom: string): Lieu {
  if (/crypte|prieuré/i.test(nom)) return { pieces: [{ m: 'chapelle-1', t: 1.5, z: -0.15 }, { m: 'croix-2', t: 0.75, h: true, x: 0.72, z: 0.4 }, { m: 'croix-0', t: 0.6, h: true, x: -0.7, z: 0.45 }], haut: 1.5, lueur: 0.4 };
  if (/terrier|loups/i.test(nom)) return { pieces: [{ m: 'rocher-4', t: 1.35, z: -0.15 }, { m: 'souche-3', t: 0.85, x: 0.6, z: 0.35 }, { m: 'souche-0', t: 0.65, x: -0.6, z: 0.45 }], haut: 1.4, lueur: 0.4 };
  if (/grange|écorcheurs/i.test(nom)) return { pieces: [{ m: 'ferme-3', t: 1.6, z: -0.1 }, { m: 'coffre', t: 0.5, x: 0.6, z: 0.55 }], haut: 1.3, lueur: 0.4, fumee: [0.3, 0.8, -0.2] };
  return seul('banque', 1.45, 1.4, { lueur: 0.4 });
}

export function lieu(o: MapObject, faction: 'granit' | 'ermitage'): Lieu {
  switch (o.kind) {
    case 'ville': {
      const g = faction === 'granit';
      return {
        pieces: g
          ? [{ m: 'granit-capitole', t: 2.5, x: 0, z: -0.35 }, { m: 'hotel-ville-1', t: 1, x: -1.15, z: 0.55, r: 0.5 }, { m: 'taverne', t: 0.95, x: 1.15, z: 0.5, r: -0.4 }, { m: 'granit-porte-farges', t: 1.15, x: 0, z: 1.05 }]
          : [{ m: 'ermitage-capitole', t: 2.6, x: 0, z: -0.35 }, { m: 'ermitage-demeure-1', t: 0.95, x: -1.15, z: 0.6, r: 0.5 }, { m: 'ermitage-scriptorium', t: 1, x: 1.15, z: 0.55, r: -0.4 }, { m: 'ermitage-source', t: 0.8, x: 0.05, z: 1.05 }],
        haut: 3.1,
        drapeau: [-0.75, 0, 1.15],
        fumee: [1.15, 0.9, 0.4],
      };
    }
    case 'village':
      return { pieces: [{ m: 'chapelle-0', t: 1.15, x: 0.1, z: -0.45, r: 0.2 }, { m: 'ferme-0', t: 1.05, x: -0.75, z: 0.35, r: 0.5 }, { m: 'ferme-1', t: 1, x: 0.8, z: 0.4, r: -0.5 }], haut: 1.9, drapeau: [0, 0, 0.85], fumee: [-0.7, 0.7, 0.3] };
    case 'mine':
      return MINES[String(o.data['resource'])] ?? MINES['fer']!;
    case 'ressource': {
      const r = String(o.data['resource'] ?? '');
      return seul(r ? `ressource-${r}` : 'ressource', 0.68, 0.6, { lueur: 0.35 });
    }
    case 'artefact':
      return seul('artefact', 0.6, 0.8, { lueur: 1 });
    case 'coffre':
      return seul('coffre', 0.62, 0.65, { lueur: 0.6 });
    case 'garde':
      return { pieces: [], haut: 1.4 };
    case 'garde_frontiere':
      return seul('garde-frontiere', 1.05, 1.1);
    case 'tente_clef':
      return seul('tente-clef', 1.05, 1.1);
    case 'borne':
      return seul('borne', 1.05, 1.15, { lueur: 0.25 }, true);
    case 'sanctuaire':
      return seul('sanctuaire', 1.05, 1.35, { lueur: 0.3 });
    case 'auberge':
      return seul('auberge', 1.3, 1.25, { fumee: [0.25, 1, -0.1] });
    case 'caravane':
      return seul('caravane', 0.95, 0.9);
    case 'sceau':
      return seul('sceau', 1.35, 1.5, { lueur: 1, drapeau: [-0.4, 0, 0.35] }, true);
    case 'maison_tresor':
      return seul('maison-tresor', 2.1, 1.9, { lueur: 0.8 });
    case 'belvedere':
      return seul('belvedere', 1.6, 1.75, {}, true);
    case 'source':
      return seul('source', 1.05, 0.9, { lueur: 0.3 });
    case 'quete':
      if (typeof o.data['rocher'] === 'number') return ROCHERS[o.data['rocher'] - 1] ?? ROCHERS[0]!;
      if (o.data['tresor'] === true) return VIEUX_CHENE;
      return seul('quete', 1.25, 1.4, { lueur: 0.8 }, true);
    case 'demeure':
      return demeure(o);
    case 'moulin':
      return seul('moulin-0', 1.55, 1.7, { drapeau: [-0.55, 0, 0.4] }, true);
    case 'banque':
      return repaire(String(o.data['name'] ?? ''));
    case 'monolithe':
      return seul('monolithe', 1.3, 1.4, { lueur: 0.7 }, true);
    case 'obelisque':
      return seul('obelisque', 1.2, 1.3, {}, true);
    case 'ecole':
      return seul('ecole', 1.15, 0.95);
    case 'temple':
      return seul('temple', 1.3, 1.4, { lueur: 0.3 }, true);
    case 'fontaine':
      return seul('fontaine', 0.95, 0.9, { lueur: 0.3 });
    case 'cartographe':
      return seul('cartographe', 1.05, 1.1);
    case 'marche_noir':
      return seul('marche-noir', 1.1, 1.1);
    default:
      return seul('rocher-0', 1, 0.8);
  }
}
