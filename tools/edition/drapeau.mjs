/** Le seul fichier de l'édition anglaise que lit aussi la construction de la famille : sans dépendance, pour que rien d'autre ne puisse la gêner. */
import { fileURLToPath } from 'node:url';

export const PUBLIQUE = process.env.EDITION === 'publique';
/** Les images de « Lords of Forez », aux mêmes chemins que celles qu'elles remplacent (images/images.mjs). */
export const IMAGES = fileURLToPath(new URL('../../apps/client/public-publique', import.meta.url));
