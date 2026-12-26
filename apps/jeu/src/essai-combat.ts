/** Banc d'essai du combat : ?siege=1&terrain=foret&col=&row=&action=1 */
import { bootstrapEngine } from '@auvergne/game';
import * as E from '@auvergne/engine';
import { buildWorld } from '@auvergne/map';
import { Moteur } from './rendu/moteur.js';
import { reglerModeles } from './rendu/modeles.js';
import { SceneCombat } from './combat/scene.js';
import './ui/style.css';

bootstrapEngine();
const p = new URLSearchParams(location.search);
const cv = document.createElement('canvas');
cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%';
document.body.append(cv);
const m = new Moteur(cv);
reglerModeles({ mobile: m.qualite.nom === 'moyen' || m.qualite.nom === 'eco' });
const monde = buildWorld(7);
const jeu = E.createGame({ seed: 7, mapVersion: 'x', contentVersion: 'x', duration: 'standard', victory: 'couronne', players: [{ id: 'P1', name: 'Thibaut', faction: 'granit', kind: 'humain', start: 'arconsat', hero: 'thibaut' }, { id: 'P2', name: 'Paul', faction: 'ermitage', kind: 'ia', start: 'viscomtat', hero: 'agathe' }] } as never, monde);
const g = ((jeu as { state?: E.GameState }).state ?? jeu) as E.GameState;
const hs = Object.values(g.heroes);
const [a, d] = [hs.find((h) => h.owner === 'P1')!, hs.find((h) => h.owner === 'P2')!];
const armee = (f: string, up: boolean): E.ArmyStack[] => [1, 2, 3, 4, 5, 6, 7].map((t) => ({ creature: `${f}_t${t}${up && t % 2 ? '_up' : ''}`, count: [64, 32, 21, 12, 9, 5, 2][t - 1]! }));
a.army = armee('granit', false);
d.army = armee('ermitage', false);
a.at = { col: Number(p.get('col') ?? 70), row: Number(p.get('row') ?? 52) };
const siege = Boolean(p.get('siege'));
const ville = Object.values(g.towns).find((t) => t.owner === 'P2')!;
const c = E.startCombat(g, { attacker: { player: 'P1', hero: a.uid, army: a.army }, defender: { player: 'P2', hero: siege ? null : d.uid, town: siege ? ville.uid : null, army: d.army }, terrain: (p.get('terrain') ?? 'prairie') as E.Terrain, region: 'coeur_bois_noirs', siege } as never);
g.combat = c;
g.phase = 'combat';
const s = await SceneCombat.creer(m, monde, g, Number(p.get('heure') ?? 0.3));
document.body.append(s.etiquettes);
m.montrer(s);
s.recadrer();
if (p.get('recul')) s.cam.placer(23, 25, Number(p.get('recul')));
const u = E.activeUnit(c)!;
const portee = new Set(E.reachableHexes(c, u).map(E.hexKey));
s.peindre((k) => (k === E.hexKey(u.at) ? 'actif' : portee.has(k) ? 'portee' : 'rien'));
s.designer(u.uid);
Object.assign(window, { m, s, g, E });
m.demarrer();
const pas = Number(p.get('pas') ?? 0);
setTimeout(async () => {
  for (let i = 0; i < pas && g.combat && !g.combat.finished; i++) {
    const avant = structuredClone(g.combat);
    const r = E.applyCombatAction(g, E.chooseCombatAction(g, g.combat));
    const l = r.events.flatMap((e) => (e.type === 'CombatAction' ? [e.entry] : []));
    void s.jouer(l, avant, g.combat);
    if (i < pas - 1) await new Promise((q) => setTimeout(q, 1200));
  }
  setTimeout(() => ((window as unknown as { pret: boolean }).pret = true), Number(p.get('attente') ?? 2500));
}, 1500);
