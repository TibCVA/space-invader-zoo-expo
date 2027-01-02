import { PUBLIQUE } from '../edition/index.js';

/** Profils de qualité : ce que chaque machine peut se permettre, et rien de plus. */
export type NomQualite = 'eco' | 'moyen' | 'haut' | 'ultra';

export interface Qualite {
  readonly nom: NomQualite;
  /** densité de pixels maximale */
  readonly dpr: number;
  readonly msaa: number;
  readonly ombres: number;
  readonly ao: boolean;
  readonly flou: boolean;
  /** touffes d'herbe par case */
  readonly herbe: number;
  /** arbres par case de forêt */
  readonly arbres: number;
  /** textures 1024 (sinon 512) */
  readonly texturesFines: boolean;
  readonly particules: number;
  readonly anisotropie: number;
}

/** La démo s'ouvre souvent hors de chez soi : au téléphone, elle se passe des textures fines, sept mégaoctets qu'un petit écran ne montre guère. */
const FINES = !PUBLIQUE || !estTactile();

export const QUALITES: Record<NomQualite, Qualite> = {
  eco: { nom: 'eco', dpr: 1, msaa: 0, ombres: 1024, ao: false, flou: false, herbe: 0, arbres: 2, texturesFines: false, particules: 0.4, anisotropie: 1 },
  moyen: { nom: 'moyen', dpr: 2.5, msaa: 4, ombres: 1536, ao: false, flou: false, herbe: 9, arbres: 3, texturesFines: false, particules: 0.7, anisotropie: 8 },
  haut: { nom: 'haut', dpr: 2, msaa: 4, ombres: 2048, ao: true, flou: true, herbe: 26, arbres: 4, texturesFines: FINES, particules: 1, anisotropie: 8 },
  ultra: { nom: 'ultra', dpr: 2, msaa: 4, ombres: 4096, ao: true, flou: true, herbe: 44, arbres: 5, texturesFines: true, particules: 1.5, anisotropie: 16 },
};

const CLEF = 'auvergne.qualite';
const TROP_LOURD = 'auvergne.qualite.trop-lourd';

export function estTactile(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
}

/** Le nom de la carte graphique, quand le navigateur accepte de le dire. */
export function nomCarteGraphique(gl: WebGL2RenderingContext): string {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
}

/** Écrans, en points, des iPhone à puce A16 et suivantes (14 Pro, 15, 16, 17). Safari tait le modèle ; sa taille le dit. */
const IPHONE_RECENTS = ['393x852', '402x874', '420x912', '430x932', '440x956'];

function iphoneRecent(): boolean {
  const [a, b] = [screen.width, screen.height];
  return /iPhone/.test(navigator.userAgent) && IPHONE_RECENTS.includes(`${Math.min(a, b)}x${Math.max(a, b)}`);
}

/** Le niveau haut a fini par ralentir ce téléphone : on ne le lui propose plus de lui-même. */
export function retenirTropLourd(): void {
  try {
    localStorage.setItem(TROP_LOURD, '1');
  } catch {
    /* stockage refusé : on le redécouvrira à la prochaine partie */
  }
}

function tropLourd(): boolean {
  try {
    return localStorage.getItem(TROP_LOURD) !== null;
  } catch {
    return false;
  }
}

export function qualiteAutomatique(gl: WebGL2RenderingContext): NomQualite {
  const nom = nomCarteGraphique(gl).toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render/.test(nom)) return 'eco';
  if (estTactile()) return iphoneRecent() && !tropLourd() ? 'haut' : 'moyen';
  if (/rtx|radeon rx [6-9]|apple m[2-9] (pro|max|ultra)|arc a7/.test(nom)) return 'ultra';
  if (/intel|uhd|iris|mali|adreno/.test(nom)) return 'moyen';
  return 'haut';
}

export function qualiteChoisie(): NomQualite | null {
  const url = new URLSearchParams(location.search).get('qualite');
  if (url && url in QUALITES) return url as NomQualite;
  try {
    const v = localStorage.getItem(CLEF);
    return v && v in QUALITES ? (v as NomQualite) : null;
  } catch {
    return null;
  }
}

export function choisirQualite(nom: NomQualite | null): void {
  try {
    localStorage.removeItem(TROP_LOURD);
    if (nom) localStorage.setItem(CLEF, nom);
    else localStorage.removeItem(CLEF);
  } catch {
    /* stockage refusé : le réglage vaudra pour la session */
  }
}
