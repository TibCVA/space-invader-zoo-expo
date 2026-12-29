/**
 * Photographie des modèles sous la lumière du jeu.
 *   node tools/lieux3d/voir.mjs <sortie.jpg> [--detail] nom nom …
 *   node tools/lieux3d/voir.mjs <sortie.jpg> --villes [--nuit] granit ermitage fades     les cités entières, étape par étape
 * Il faut un Vite de développement : PORT=5174 par défaut (`npx vite --port 5174` dans apps/client).
 */
import { writeFileSync } from 'node:fs';
const { chromium } = await import('playwright').catch(() => import('/opt/node-tools/node_modules/playwright/index.mjs'));

const args = process.argv.slice(2);
const detail = args.includes('--detail');
const villes = args.includes('--villes');
const nuit = args.includes('--nuit');
const [sortie, ...noms] = args.filter((a) => !a.startsWith('--'));
const nav = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await nav.newPage({ viewport: { width: 640, height: 520 } });
p.on('pageerror', (e) => console.error('ERREUR', String(e).slice(0, 600)));
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text()) && console.error(m.text().slice(0, 900)));
await p.goto(`http://127.0.0.1:${process.env.PORT ?? 5174}/atelier.html?qualite=haut`);
await p.waitForFunction(() => 'planche' in window, null, { timeout: 60000 });
const url = await p.evaluate(([n, d, v, k]) => (v ? window.villes(n, k ? [0.3, 0.9] : [0.3]) : window.planche(n, d)), [noms, detail, villes, nuit]);
writeFileSync(sortie, Buffer.from(url.split(',')[1], 'base64'));
console.log(sortie);
await nav.close();
