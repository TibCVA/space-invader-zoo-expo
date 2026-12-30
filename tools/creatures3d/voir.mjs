/**
 * Photographie les créatures en volume sous la lumière du jeu, à côté de leur peinture.
 *   node tools/creatures3d/voir.mjs <sortie.jpg> [--site 34] [--cote 300] [--vues '[["marche",90,"marche",0.6]]'] [--teinte '#2f62b8'] granit_t1 ermitage_t3 …
 * Une vue : titre, cap en degrés (90 : à droite), geste ou null, instant en secondes.
 * Il faut un Vite de développement : PORT=5174 par défaut (`npx vite --port 5174` dans apps/client).
 */
import { writeFileSync } from 'node:fs';
const { chromium } = await import('playwright').catch(() => import('/opt/node-tools/node_modules/playwright/index.mjs'));
const args = process.argv.slice(2);
const prendre = (n, d) => { const k = args.indexOf(`--${n}`); return k < 0 ? d : args.splice(k, 2)[1]; };
const [site, cote, vues, teinte] = [Number(prendre('site', 34)), Number(prendre('cote', 300)), prendre('vues'), prendre('teinte')];
const [sortie, ...noms] = args;
const nav = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await nav.newPage({ viewport: { width: 640, height: 520 }, deviceScaleFactor: Number(process.env.DPR ?? 1) });
p.on('pageerror', (e) => console.error('ERREUR', String(e).slice(0, 600)));
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text()) && console.error(m.text().slice(0, 1500)));
await p.goto(`http://127.0.0.1:${process.env.PORT ?? 5174}/atelier.html?qualite=haut`);
await p.waitForFunction(() => 'creatures' in window, null, { timeout: 90000 });
const url = await p.evaluate(([n, v, s, c, t]) => window.creatures(n, v, s, c, t), [noms, vues ? JSON.parse(vues) : undefined, site, cote, teinte]);
writeFileSync(sortie, Buffer.from(url.split(',')[1], 'base64'));
console.log(sortie);
await nav.close();
