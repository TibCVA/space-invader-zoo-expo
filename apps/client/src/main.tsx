/** Point d'entrée : le moteur de règles, le son, la scène 3D, puis l'interface. */
import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/eb-garamond/500.css';
import '@fontsource/eb-garamond/400-italic.css';
import '@fontsource/alegreya-sans/400.css';
import '@fontsource/alegreya-sans/700.css';
import '@fontsource/alegreya-sans/800.css';
import './ui/style.css';
import { bootstrapEngine } from '@auvergne/game';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { eveillerAudio } from './landing/audio-bridge.js';
import { PUBLIQUE } from './edition/index.js';
import { saluer } from './edition/mesures.js';
import { applySettings, loadSettings } from './landing/settings.js';
import { monterRegie } from './jeu/regie.js';
import { morceauManquant } from './rechargement.js';
import { reglerMatieres } from './rendu/batisse.js';
import { reglerModeles } from './rendu/modeles.js';
import { brancherAudio } from './son.js';

bootstrapEngine();
brancherAudio();
applySettings(loadSettings());
/* le son attend un geste : les navigateurs l'exigent, et c'est poli. Au doigt, seul le lever compte, et Safari
   n'ouvre sûrement le son qu'à `touchend` et `click` ; on réessaie à chaque fois, car un appel peut le couper en route */
for (const geste of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(geste, eveillerAudio);
if (PUBLIQUE) saluer();
/* un morceau du jeu a disparu du serveur : une nouvelle version est en ligne */
addEventListener('vite:preloadError', morceauManquant);

/* prise d'essai pour les vérifications automatiques, absente du jeu livré */
if (import.meta.env.DEV) void Promise.all([import('./state/store.js'), import('./jeu/regie.js'), import('@auvergne/engine'), import('@auvergne/map')]).then(([magasin, r, moteur, carte]) => Object.assign(window, { essai: { magasin, regie: r.regie, moteur, carte } }));

const hote = document.getElementById('root')!;
const canevas = document.createElement('canvas');
canevas.id = 'scene';
canevas.setAttribute('aria-label', 'Le jeu');
let panne: string | null = null;
try {
  const r = monterRegie(canevas);
  reglerMatieres({ fines: r.moteur.qualite.texturesFines, progressif: true });
  reglerModeles({ mobile: r.moteur.qualite.nom === 'moyen' || r.moteur.qualite.nom === 'eco' });
  document.body.prepend(canevas);
} catch (e) {
  panne = e instanceof Error ? e.message : String(e);
}
createRoot(hote).render(<App panne={panne} />);
