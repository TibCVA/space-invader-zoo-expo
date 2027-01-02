/**
 * node tools/edition/images/images.mjs — les images propres à « Lords of Forez », posées dans apps/client/public-publique.
 * Mêmes chemins que celles de la famille, qu'elles remplacent dans la seule construction publique (greffons.mjs).
 *
 * Sources, toutes du dépôt : accueil/paysage.webp pour les fonds ; portraits de Darbonne et de Liancade, deux visages
 * inventés, pour Babette et Zélie ; police Cinzel (SIL OFL 1.1) pour le titre, tracé dans logo.html.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ici = (p) => fileURLToPath(new URL(p, import.meta.url));
const FAMILLE = ici('../../../apps/client/public/img/');
const VERS = ici('../../../apps/client/public-publique/img/');
const police = (g) => `data:font/woff2;base64,${readFileSync(createRequire(ici('../../../apps/client/package.json')).resolve(`@fontsource/cinzel/files/cinzel-latin-${g}-normal.woff2`)).toString('base64')}`;
const image = (f) => `data:image/webp;base64,${readFileSync(FAMILLE + f).toString('base64')}`;

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright').catch(() => import('/opt/node-tools/node_modules/playwright/index.mjs'));
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const p = await b.newPage({ viewport: { width: 700, height: 230 }, deviceScaleFactor: 2 });
await p.setContent(readFileSync(ici('logo.html'), 'utf8').replace('CINZEL_900', police(900)).replace('CINZEL_700', police(700)));
await p.evaluate(() => document.fonts.ready);
await p.waitForTimeout(300);
const titre = `data:image/png;base64,${(await p.screenshot({ omitBackground: true })).toString('base64')}`;

/** Une image découpée, agrandie, et un titre posé dessus si on le demande. */
const peindre = (o) => p.evaluate(async ({ src, de, l, h, type, q, dessus, voile }) => {
  const lire = async (u) => Object.assign(new Image(), { src: u }).decode().then(() => 0).catch(() => 0).then(async () => { const i = new Image(); i.src = u; await i.decode(); return i; });
  const c = Object.assign(document.createElement('canvas'), { width: l, height: h });
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(await lire(src), ...de, 0, 0, l, h);
  if (voile) {
    const d = g.createLinearGradient(0, 0, l * 0.75, 0);
    d.addColorStop(0, '#05080cb0'); d.addColorStop(1, '#05080c00');
    g.fillStyle = d; g.fillRect(0, 0, l, h);
  }
  if (dessus) g.drawImage(await lire(dessus.src), ...dessus.ou);
  return c.toDataURL(type, q).split(',')[1];
}, o);
const poser = (f, b64) => { mkdirSync((VERS + f).replace(/\/[^/]+$/, ''), { recursive: true }); writeFileSync(VERS + f, Buffer.from(b64, 'base64')); console.log(f, Math.round((b64.length * 3) / 4 / 1024), 'Ko'); };

poser('teaser/logo.webp', await peindre({ src: titre, de: [9, 0, 1382, 460], l: 900, h: 300, type: 'image/webp', q: 0.84 }));
poser('teaser/cousins.webp', await peindre({ src: image('accueil/paysage.webp'), de: [0, 0, 2560, 1440], l: 1672, h: 941, type: 'image/webp', q: 0.86 }));
poser('teaser/partage-lords.jpg', await peindre({ src: image('accueil/paysage.webp'), de: [0, 0, 2560, 1440], l: 1200, h: 675, type: 'image/jpeg', q: 0.88, voile: true, dessus: { src: titre, ou: [18, 205, 690, 227] } }));
for (const [dame, chef, x, y] of [['mimi', 'darbonne', 256, 175], ['lilette', 'liancade', 265, 190]]) {
  writeFileSync(`${VERS}portraits/${dame}.webp`, readFileSync(`${FAMILLE}portraits/${chef}.webp`));
  poser(`portraits/${dame}-rond.webp`, await peindre({ src: image(`portraits/${chef}.webp`), de: [x - 165, y - 165, 330, 330], l: 288, h: 288, type: 'image/webp', q: 0.88 }));
}
await b.close();
