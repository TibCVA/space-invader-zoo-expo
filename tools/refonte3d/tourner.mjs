/**
 * Ce que le jeu cache : les créatures vues de tous côtés, la butée de rotation levée à la volée (aucun fichier n'est modifié).
 *   node tools/refonte3d/tourner.mjs <sortie.jpg> granit_t3 fades_t3 …     COTE=400 TOURS='[0,90,180,270]' SITE=14
 * Il faut un Vite de développement : PORT=5174 par défaut (`npx vite --port 5174` dans apps/client).
 */
import { writeFileSync } from 'node:fs';
import { lancerNavigateur } from '../navigateur.mjs';

const [sortie, ...noms] = process.argv.slice(2);
const { PORT = 5174, COTE = 380, SITE = 14, TOURS = '[0,90,180,270]' } = process.env;
const nav = await lancerNavigateur();
const p = await nav.newPage({ viewport: { width: 700, height: 700 } });
p.on('pageerror', (e) => console.error('ERREUR', String(e).slice(0, 600)));
await p.route('**/src/rendu/creature.ts*', async (r) => {
  const f = await r.fetch();
  const t = await f.text();
  const n = t.replace('this.mesh.rotation.y = this.tour;', 'this.mesh.rotation.y = this.tour = window.TOUR ?? this.tour;');
  if (n === t) console.error('rien à remplacer : la ligne « this.mesh.rotation.y = this.tour » a changé dans creature.ts');
  await r.fulfill({ response: f, body: n });
});
await p.goto(`http://127.0.0.1:${PORT}/atelier.html?qualite=haut${process.env.SUFFIXE ? `&${process.env.SUFFIXE}` : ''}`);
await p.waitForFunction(() => 'creatures' in window, null, { timeout: 90000 });
const url = await p.evaluate(async ([noms, site, cote, tours]) => {
  const t = document.createElement('canvas');
  [t.width, t.height] = [cote * tours.length, cote * noms.length];
  const g = t.getContext('2d');
  for (const [j, d] of tours.entries()) {
    window.TOUR = (d * Math.PI) / 180;
    const u = await window.creatures(noms, [[`tourné de ${d}°`, 90, null, 0.6]], site, cote);
    const im = new Image(); im.src = u; await im.decode();
    g.drawImage(im, cote, 0, cote, cote * noms.length, j * cote, 0, cote, cote * noms.length);
  }
  return t.toDataURL('image/jpeg', 0.92);
}, [noms, Number(SITE), Number(COTE), JSON.parse(TOURS)]);
writeFileSync(sortie, Buffer.from(url.split(',')[1], 'base64'));
await nav.close();
console.log(sortie);
