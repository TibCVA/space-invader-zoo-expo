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

export const QUALITES: Record<NomQualite, Qualite> = {
  eco: { nom: 'eco', dpr: 1, msaa: 0, ombres: 1024, ao: false, flou: false, herbe: 0, arbres: 2, texturesFines: false, particules: 0.4, anisotropie: 1 },
  moyen: { nom: 'moyen', dpr: 1.6, msaa: 4, ombres: 1536, ao: false, flou: false, herbe: 9, arbres: 3, texturesFines: false, particules: 0.7, anisotropie: 4 },
  haut: { nom: 'haut', dpr: 1.5, msaa: 4, ombres: 2048, ao: true, flou: true, herbe: 26, arbres: 4, texturesFines: true, particules: 1, anisotropie: 8 },
  ultra: { nom: 'ultra', dpr: 2, msaa: 4, ombres: 4096, ao: true, flou: true, herbe: 44, arbres: 5, texturesFines: true, particules: 1.5, anisotropie: 16 },
};

const CLEF = 'auvergne.qualite';

export function estTactile(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
}

/** Le nom de la carte graphique, quand le navigateur accepte de le dire. */
export function nomCarteGraphique(gl: WebGL2RenderingContext): string {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
}

export function qualiteAutomatique(gl: WebGL2RenderingContext): NomQualite {
  const nom = nomCarteGraphique(gl).toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render/.test(nom)) return 'eco';
  if (estTactile()) return 'moyen';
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
    if (nom) localStorage.setItem(CLEF, nom);
    else localStorage.removeItem(CLEF);
  } catch {
    /* stockage refusé : le réglage vaudra pour la session */
  }
}
