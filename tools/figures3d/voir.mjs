/**
 * Photographie les cavaliers en volume sous la lumière de la carte, à côté de leur peinture.
 *   node tools/figures3d/voir.mjs <sortie.jpg> [--site 48] heros_paul heros_agathe …
 *   MOUVEMENT=1 les montre en vie : au repos, au galop, dans tous les sens.
 *   TEINTE='#2f62b8' montre la même planche aux couleurs d'un autre joueur.
 * Il faut un Vite de développement : PORT=5174 par défaut (`npx vite --port 5174` dans apps/client).
 */
import { writeFileSync } from 'node:fs';
import { lancerNavigateur } from '../navigateur.mjs';

const args = process.argv.slice(2);
const k = args.indexOf('--site');
const site = k < 0 ? 48 : Number(args.splice(k, 2)[1]);
const [sortie, ...noms] = args;
const nav = await lancerNavigateur();
const p = await nav.newPage({ viewport: { width: 640, height: 520 }, deviceScaleFactor: Number(process.env.DPR ?? 1) });
p.on('pageerror', (e) => console.error('ERREUR', String(e).slice(0, 600)));
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text()) && console.error(m.text().slice(0, 900)));
await p.goto(`http://127.0.0.1:${process.env.PORT ?? 5174}/atelier.html?qualite=haut${process.env.SUFFIXE ? `&${process.env.SUFFIXE}` : ''}`);
await p.waitForFunction(() => 'cavaliers' in window, null, { timeout: 60000 });
const url = await p.evaluate(([n, s, t, vie]) => window[vie ? 'chevauchees' : 'cavaliers'](n, t, s), [noms, site, process.env.TEINTE ?? '#b03324', Boolean(process.env.MOUVEMENT)]);
writeFileSync(sortie, Buffer.from(url.split(',')[1], 'base64'));
console.log(sortie);
await nav.close();
