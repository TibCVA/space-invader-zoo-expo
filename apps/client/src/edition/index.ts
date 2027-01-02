/**
 * Deux jeux sortent de ce dépôt : celui de la famille, et « Lords of Forez », la démo anglaise ouverte à tous
 * (docs/41-EDITION-PUBLIQUE.md). Le choix se fait à la construction, par EDITION=publique ; sans lui, rien ne change.
 *
 * Ce dossier ne sert qu'à la démo : ses textes sont écrits en anglais, et la traduction n'y passe pas.
 * Ce que la démo retient est décidé ici et nulle part ailleurs. Le serveur public tient les mêmes limites de son côté.
 */
import { PIECES_D_EN_BAS } from '@auvergne/content';
import type { ArtifactDef, BuildingDef, CreatureDef, FactionId, GameSetup, HeroDef } from '@auvergne/engine';
import { estCarteDeSoiree } from '@auvergne/map';

export const PUBLIQUE: boolean = import.meta.env.VITE_EDITION === 'publique';

/** Les clans qu'on peut mener. L'ordre compte : un rival au hasard se tire par son rang dans cette liste. */
export const CLANS: readonly FactionId[] = PUBLIQUE ? ['granit', 'ermitage'] : ['granit', 'ermitage', 'fades'];
/** Les caractères de l'ordinateur : Promenade et Chevalier, puis Baron et Comte. */
export const forceOuverte = (f: string): boolean => !PUBLIQUE || f === 'prudent' || f === 'equilibre';
/** Celui qu'on rencontre si l'on n'a rien choisi : la démo commence doucement. */
export const FORCE_PAR_DEFAUT = PUBLIQUE ? 'prudent' : 'equilibre';
/** La grande guerre, sa carte et son pays d'en bas. */
export const GRANDE_GUERRE = !PUBLIQUE;

export const clanOuvert = (f: string): boolean => (CLANS as readonly string[]).includes(f);
export const herosOuvert = (h: Pick<HeroDef, 'faction'>): boolean => !PUBLIQUE || clanOuvert(h.faction);
export const creatureOuverte = (c: Pick<CreatureDef, 'faction'>): boolean => !PUBLIQUE || clanOuvert(c.faction);
export const batimentOuvert = (b: Pick<BuildingDef, 'faction'>): boolean => !PUBLIQUE || b.faction === 'commun' || clanOuvert(b.faction);

/* au bout d'une aventure de la grande carte, ou tout en bas : la démo ne promet pas ce qu'on n'y trouvera pas */
const TROP_LOIN: ReadonlySet<string> = new Set(['veste_de_mimi', 'sabots_de_montperoux', 'carnet_du_voyageur', 'gaston', 'caillou_de_la_chomette', 'clef_de_la_maison_du_tresor', ...PIECES_D_EN_BAS.map((p) => p.id)]);
export const objetOuvert = (a: Pick<ArtifactDef, 'id'>): boolean => !PUBLIQUE || !TROP_LOIN.has(a.id);

/** Une partie que cette édition sait jouer ; une adresse ou une sauvegarde trafiquée n'ouvre pas le reste. */
export const partieOuverte = (s: GameSetup): boolean =>
  !PUBLIQUE || (estCarteDeSoiree(s.mapVersion) && s.victory === 'conquerant' && s.players.length <= 3 && s.players.every((p) => clanOuvert(p.faction) && (p.kind === 'humain' || forceOuverte(p.aiProfile ?? 'equilibre'))));
