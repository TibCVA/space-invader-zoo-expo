/**
 * Les bruits enregistrés : `public/son/`, sources et licences dans docs/SONS.md.
 *
 * Ils se chargent en fond après le premier geste, sauf ceux des grandes heures. Rien ne
 * les attend : tant qu'un fichier manque, la synthèse de `sfx.ts` joue à sa place.
 */

/** Synthèse la plus proche, pour le temps du chargement. */
type Repli = 'clic_lourd' | 'page' | 'construction' | 'recrutement' | 'pas_terre' | 'epee' | 'arc' | 'impact' | 'sort' | 'niveau' | 'alerte' | 'victoire';

export interface Prise {
  /** Nombre de variantes : `lame-1.mp3`… ou `givre.mp3` s'il n'y en a qu'une. */
  readonly variantes: number;
  /** Dosage. Les fichiers visent -16 LUFS, les plus brefs moins (docs/SONS.md) : c'est ici qu'on équilibre. */
  readonly niveau: number;
  /** Voix simultanées : au-delà, le coup se perd dans la volée. */
  readonly voix: number;
  /** Sans repli, la clef a sa propre synthèse. */
  readonly repli?: Repli;
  /** Gros coup : il passe toujours, et la musique s'efface dessous. */
  readonly gros?: true;
  /** Bruit des grandes heures : il ne se charge qu'au siège, ou à sa première demande. */
  readonly rare?: true;
  /** Fichiers d'une autre clef. */
  readonly de?: string;
}

/** Dans l'ordre de chargement : la carte et la cité d'abord, la bataille ensuite. */
export const PRISES = {
  pas_terre: { variantes: 4, niveau: 0.8, voix: 3 },
  pas_pierre: { variantes: 4, niveau: 0.85, voix: 3 },
  piece: { variantes: 3, niveau: 0.95, voix: 3 },
  construction: { variantes: 2, niveau: 1, voix: 2 },
  porte: { variantes: 2, niveau: 1, voix: 2, repli: 'clic_lourd' },
  grille: { variantes: 1, niveau: 1.1, voix: 1, repli: 'construction' },
  coffre: { variantes: 1, niveau: 1.7, voix: 1, repli: 'clic_lourd' },
  lame: { variantes: 4, niveau: 1, voix: 3, repli: 'epee' },
  epee: { variantes: 4, niveau: 1, voix: 3, de: 'lame' },
  impact: { variantes: 4, niveau: 1.1, voix: 3 },
  corde: { variantes: 3, niveau: 1.25, voix: 4, repli: 'arc' },
  arc: { variantes: 3, niveau: 1.25, voix: 4, de: 'corde' },
  sifflement: { variantes: 2, niveau: 0.7, voix: 2, repli: 'arc' },
  fleche: { variantes: 4, niveau: 1.55, voix: 4, repli: 'impact' },
  pas: { variantes: 4, niveau: 0.6, voix: 3, repli: 'pas_terre' },
  mort: { variantes: 3, niveau: 1.25, voix: 2 },
  griffe: { variantes: 3, niveau: 1.1, voix: 3, repli: 'epee' },
  masse: { variantes: 2, niveau: 1.3, voix: 3, repli: 'impact' },
  galop: { variantes: 2, niveau: 0.9, voix: 2, repli: 'pas_terre' },
  ailes: { variantes: 2, niveau: 0.9, voix: 2, repli: 'page' },
  clameur: { variantes: 2, niveau: 0.9, voix: 2, repli: 'recrutement' },
  lancer: { variantes: 1, niveau: 1.2, voix: 2, repli: 'construction' },
  fracas: { variantes: 3, niveau: 1.6, voix: 2, repli: 'construction', gros: true },
  flamme: { variantes: 2, niveau: 1.3, voix: 2, repli: 'sort' },
  explosion: { variantes: 2, niveau: 1.8, voix: 2, repli: 'construction', gros: true },
  tonnerre: { variantes: 2, niveau: 1.8, voix: 2, repli: 'construction', gros: true },
  vague: { variantes: 2, niveau: 1.3, voix: 2, repli: 'sort' },
  givre: { variantes: 1, niveau: 1.1, voix: 2, repli: 'sort' },
  ronces: { variantes: 2, niveau: 1.2, voix: 2, repli: 'construction' },
  spectre: { variantes: 1, niveau: 1, voix: 2, repli: 'sort' },
  soin: { variantes: 1, niveau: 0.9, voix: 2, repli: 'niveau' },
  faveur: { variantes: 1, niveau: 0.9, voix: 2, repli: 'niveau' },
  malefice: { variantes: 1, niveau: 1, voix: 2, repli: 'sort' },
  foyer: { variantes: 1, niveau: 1.75, voix: 1, repli: 'page' },
  tocsin: { variantes: 1, niveau: 1, voix: 1, repli: 'alerte', rare: true },
  cor: { variantes: 1, niveau: 0.9, voix: 1, repli: 'alerte', rare: true },
  treuil: { variantes: 1, niveau: 0.9, voix: 1, repli: 'clic_lourd', rare: true },
  catapulte: { variantes: 1, niveau: 1.4, voix: 2, repli: 'construction', rare: true },
  impact_mur: { variantes: 2, niveau: 1.6, voix: 2, repli: 'construction', rare: true, gros: true },
  breche: { variantes: 1, niveau: 1.8, voix: 1, repli: 'construction', rare: true, gros: true },
  belier: { variantes: 2, niveau: 1.5, voix: 1, repli: 'construction', rare: true, gros: true },
  porte_brisee: { variantes: 1, niveau: 1.7, voix: 1, repli: 'construction', rare: true, gros: true },
  ville_prise: { variantes: 1, niveau: 1, voix: 1, repli: 'victoire', rare: true },
  sacre: { variantes: 1, niveau: 1, voix: 1, repli: 'victoire', rare: true },
} as const satisfies Record<string, Prise>;

export type ClePrise = keyof typeof PRISES;

/** Les fichiers d'une clef, sans dossier ni extension. */
export function fichiersDe(cle: ClePrise): string[] {
  const { variantes, de }: Prise = PRISES[cle];
  const nom = de ?? cle;
  return variantes === 1 ? [nom] : Array.from({ length: variantes }, (_, i) => `${nom}-${i + 1}`);
}

export interface Son {
  readonly tampon: AudioBuffer;
  /** L'encodage ajoute un silence en tête, et Safari le garde : on part à l'attaque. */
  readonly debut: number;
}

function attaque(tampon: AudioBuffer): number {
  const x = tampon.getChannelData(0);
  const fin = Math.min(x.length, tampon.sampleRate * 0.1);
  for (let i = 0; i < fin; i += 1) if (Math.abs(x[i] as number) > 0.01) return i / tampon.sampleRate;
  return 0;
}

const CLES = Object.keys(PRISES) as ClePrise[];
const rare = (cle: ClePrise): boolean => (PRISES[cle] as Prise).rare === true;
export const COURANTES = CLES.filter((c) => !rare(c));
/** Ce qu'un siège fait entendre : à charger quand il s'ouvre. */
export const DE_SIEGE = ['treuil', 'catapulte', 'impact_mur', 'breche', 'belier', 'porte_brisee'] as const satisfies readonly ClePrise[];

/** Ce qu'on entend dès les premiers coups d'une bataille. */
export const DE_MELEE = ['clameur', 'lame', 'impact', 'corde', 'sifflement', 'fleche', 'pas', 'mort', 'griffe', 'masse'] as const satisfies readonly ClePrise[];

/** Charge et décode ces clefs, trois fichiers à la fois ; un fichier perdu se tait. */
export async function chargerPrises(ctx: BaseAudioContext, sons: Map<string, Son>, cles: readonly ClePrise[]): Promise<void> {
  const file = [...new Set(cles.flatMap(fichiersDe))].filter((nom) => !sons.has(nom));
  const suivre = async (): Promise<void> => {
    for (let nom = file.shift(); nom !== undefined; nom = file.shift()) {
      try {
        const r = await fetch(`/son/${nom}.mp3`, { priority: 'low' });
        if (!r.ok) continue;
        const tampon = await ctx.decodeAudioData(await r.arrayBuffer());
        sons.set(nom, { tampon, debut: attaque(tampon) });
      } catch {
        /* réseau coupé ou décodage refusé : la synthèse reste en place. */
      }
    }
  };
  await Promise.all([suivre(), suivre(), suivre()]);
}
