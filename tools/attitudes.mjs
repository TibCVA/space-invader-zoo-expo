/**
 * Fait jouer les figures peintes sous la lumière du jeu : huit images par figure, du repos au corps à terre.
 *   node tools/attitudes.mjs <sortie.jpg> [nom …]     (sans nom : toutes celles qui ont une attitude ou un cavalier à elles)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const { chromium } = await import('playwright').catch(() => import('/opt/node-tools/node_modules/playwright/index.mjs'));

const client = fileURLToPath(new URL('../apps/client/', import.meta.url));
const { createServer } = await import(createRequire(client).resolve('vite'));
const mesures = readFileSync(`${client}src/rendu/anatomie.ts`, 'utf8');
const peintes = [...mesures.matchAll(/^ {2}"(\w+?)(?:_(garde|frappe|chute))?":/gm)].filter(([, nom, pose]) => pose || (nom.startsWith('heros_') && nom !== 'heros_ermitage')).map(([, nom]) => nom);
const [sortie, ...voulues] = process.argv.slice(2);
const noms = voulues.length ? voulues : [...new Set(peintes)];
if (!sortie || !noms.length) {
  console.log('usage : node tools/attitudes.mjs <sortie.jpg> [nom …] ; aucune attitude n’est encore peinte, il faut des noms');
  process.exit(1);
}

const vite = await createServer({ root: client, configFile: `${client}vite.config.ts`, server: { port: 0, hmr: false, watch: null }, logLevel: 'error' });
await vite.listen();
const nav = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await nav.newPage({ viewport: { width: 640, height: 520 } });
p.on('pageerror', (e) => console.error('ERREUR', String(e).slice(0, 600)));
await p.goto(`http://127.0.0.1:${vite.httpServer.address().port}/atelier.html?qualite=moyen`);
await p.waitForFunction(() => 'attitudes' in window, null, { timeout: 60000 });
const url = await p.evaluate((n) => window.attitudes(n), noms);
writeFileSync(sortie, Buffer.from(url.split(',')[1], 'base64'));
console.log(`${sortie} : ${noms.join(', ')}`);
await nav.close();
await vite.close();
