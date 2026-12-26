/** Banc d'essai visuel, hors du jeu : ?col=&row=&recul=&heure= */
import { bootstrapEngine } from '@auvergne/game';
import * as Moteurs from '@auvergne/engine';
import { buildWorld } from '@auvergne/map';
import { Moteur } from './rendu/moteur.js';
import { reglerModeles } from './rendu/modeles.js';
import { SceneAventure } from './carte/aventure.js';

bootstrapEngine();
const p = new URLSearchParams(location.search);
const cv = document.createElement('canvas');
cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%';
document.body.append(cv);
const m = new Moteur(cv);
reglerModeles({ mobile: m.qualite.nom === 'moyen' || m.qualite.nom === 'eco' });
const t0 = performance.now();
const monde = buildWorld(7);
const jeu = Moteurs.createGame({ seed: 7, mapVersion: monde ? 'x' : '', contentVersion: 'x', duration: 'standard', victory: 'couronne', players: [{ id: 'P1', name: 'Thibaut', faction: 'granit', kind: 'humain', start: 'arconsat', hero: 'thibaut' }, { id: 'P2', name: 'Paul', faction: 'ermitage', kind: 'ia', start: 'viscomtat', hero: 'agathe' }] } as never, monde);
const etat = ((jeu as { state?: Moteurs.GameState }).state ?? jeu) as Moteurs.GameState;
const s = await SceneAventure.creer(m, monde);
if (p.get('tout')) etat.players.P1.fog.fill(2);
s.synchroniser(etat, 'P1', true);
s.reglerHeure(Number(p.get('heure') ?? 0.3), true);
const h = Object.values(etat.heroes).find((x) => x.owner === 'P1')!;
s.choisir(h.uid);
s.cam.placer(Number(p.get('col') ?? h.at.col), Number(p.get('row') ?? h.at.row), Number(p.get('recul') ?? 16));
m.montrer(s);
console.log('pret en', Math.round(performance.now() - t0), 'ms', m.carteGraphique, m.qualite.nom);
Object.assign(window, { m, s, etat, monde });
const attente = Number(p.get('attente') ?? 2500);
setTimeout(() => {
  if (!p.get('live')) {
    for (let i = 0; i < 6; i++) m.image(0.05);
    const t = performance.now();
    m.image(0.02);
    m.rendu.getContext().finish();
    console.log('image', Math.round(performance.now() - t), 'ms', JSON.stringify(m.rendu.info.render));
  } else m.demarrer();
  (window as unknown as { pret: boolean }).pret = true;
}, attente);
