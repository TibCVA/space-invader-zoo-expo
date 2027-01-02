/**
 * node tools/edition/parcours.mjs <dossier> [siege|partie|table] [--pc] [--images <dossier>]
 * L'édition publique compilée, derrière son vrai serveur, jouée par des inconnus qui ne donnent jamais leur nom.
 *   siege  : « Play », un siège entier, l'écran de fin, puis la leçon (ordinateur) ou une partie courte (téléphone).
 *   partie : « New game », un tour rendu, la page fermée puis rouverte.
 *   table  : une table ouverte, un lien envoyé, un téléphone qui le touche, chacun son tour.
 * Aucun cookie avant la première partie, aucun appel hors du site, aucune erreur, et des compteurs justes.
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { lancerNavigateur } from '../navigateur.mjs';
import { portLibre } from '../port-libre.mjs';
import { RACINE } from './traduire.mjs';

const args = process.argv.slice(2), i = args.indexOf('--images');
const images = i < 0 ? null : resolve(args.splice(i, 2)[1]);
const D = resolve(args[0]), veut = (x) => !args.some((a) => ['siege', 'partie', 'table'].includes(a)) || args.includes(x);
if (images) mkdirSync(images, { recursive: true });
const port = await portLibre(), base = `http://127.0.0.1:${port}`, CLEF = 'une-clef-pour-les-essais';
const serveur = spawn('node', [join(D, 'serveur/server.js')], { cwd: RACINE, stdio: 'ignore', env: { ...process.env, PORT: String(port), CLIENT_DIST: join(D, 'client'), MESURES_CLEF: CLEF, TRUST_PROXY: '0', ...(process.env.ESSAI_PG ? { DATABASE_URL: process.env.ESSAI_PG } : { STORAGE_MEMORY: '1', DATABASE_URL: '' }) } });
let echecs = 0;
const t0 = Date.now();
const exige = (ok, texte) => { console.log(`  ${String(Math.round((Date.now() - t0) / 1000)).padStart(3)} s ${ok ? '✓' : '✗'} ${texte}`); if (!ok) echecs++; return ok; };
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

async function inconnu(nom, tel) {
  const ctx = await nav.newContext({ locale: 'en-US', ...(tel ? { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true } : { viewport: { width: 1366, height: 768 } }) });
  /* sans carte graphique, dessiner prend tout le temps : on ne dessine que pour les photos */
  await ctx.addInitScript(() => {
    localStorage.setItem('forez.allure.v1', '2');
    for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) {
      const o = WebGL2RenderingContext.prototype[f];
      WebGL2RenderingContext.prototype[f] = function (...a) { if (window.__dessine) return o.apply(this, a); };
    }
  });
  const c = { nom, ctx, page: null, erreurs: [] };
  c.ouvrir = async (chemin) => {
    const p = (c.page = await ctx.newPage());
    p.setDefaultTimeout(90_000);
    p.on('console', (m) => m.type() === 'error' && c.erreurs.push(m.text().slice(0, 240)));
    p.on('pageerror', (e) => c.erreurs.push(String(e).slice(0, 240)));
    p.on('response', (r) => r.status() >= 400 && c.erreurs.push(`${r.status()} ${r.url()}`));
    p.on('request', (r) => !/^(?:data|blob):/.test(r.url()) && !r.url().startsWith(base) && c.erreurs.push(`hors du site : ${r.url()}`));
    await p.goto(base + chemin);
  };
  c.voit = (s, ms = 90_000) => c.page.locator(s).first().waitFor({ state: 'visible', timeout: ms }).then(() => true, () => false);
  c.clic = (s) => (tel ? c.page.locator(s).first().tap() : c.page.locator(s).first().click());
  c.cookies = async () => (await ctx.cookies()).map((x) => x.name);
  c.enJeu = async () => (await c.voit('#fin-du-tour', 120_000)) && c.page.waitForFunction(() => !document.querySelector('.chargement'), null, { timeout: 120_000 }).then(() => true, () => false);
  c.jour = () => c.page.evaluate(() => { const m = /Wk\s*(\d+)\D+D\s*(\d+)/i.exec(document.body.innerText); return m ? (m[1] - 1) * 7 + Number(m[2]) : null; });
  c.photo = async (n) => {
    if (!images) return;
    await c.page.evaluate(() => { window.__dessine = true; });
    await attendre(1800);
    await c.page.screenshot({ path: join(images, `${n}.png`), timeout: 60_000 }).catch(() => undefined);
    await c.page.evaluate(() => { window.__dessine = false; });
  };
  c.rendre = async () => {
    for (let k = 0; k < 80 && !(await c.page.locator('#fin-du-tour:enabled').count()); k++) await attendre(300);
    await c.clic('#fin-du-tour');
    /* un héros peut encore marcher : le jeu le rappelle, on confirme */
    const sur = c.page.locator('.fin .tuile .btn.or');
    await sur.or(c.page.locator('.fin .attente')).first().waitFor({ state: 'visible', timeout: 8_000 }).catch(() => undefined);
    if (await sur.count()) await sur.click();
  };
  c.fin = async () => { exige(!c.erreurs.length, `${nom} : aucune erreur, aucun appel hors du site${c.erreurs.length ? `\n      ${[...new Set(c.erreurs)].join('\n      ')}` : ''}`); await ctx.close(); };
  return c;
}

async function siege(tel) {
  const q = tel ? 'tel' : 'pc', c = await inconnu(tel ? 'téléphone' : 'ordinateur', tel), p = () => c.page;
  await c.ouvrir('/');
  exige(await c.voit('#siege'), 'l’accueil s’ouvre');
  await c.photo(`${q}-0-accueil`);
  await c.clic('#siege');
  exige(await c.voit('#au-combat') && !(await p().locator('#joueur-nom').count()), '« Play » mène au siège, sans rien demander');
  await c.photo(`${q}-1-rangement`);
  await c.clic('#au-combat');
  /* le raccourci « Finish » ne s'allume qu'au deuxième round */
  const finir = p().locator('.cmd [aria-label="Finish fast"]:not([disabled]):not([aria-disabled=true])');
  for (let k = 0; k < 160 && !(await finir.count()); k++) {
    const d = p().locator('.cmd [aria-label^="Defend"]:not([disabled]):not([aria-disabled=true])');
    if (await d.count()) await d.first().click({ timeout: 2000 }).catch(() => undefined);
    await attendre(250);
  }
  exige((await finir.count()) === 1, 'premier round joué à la main');
  await c.photo(`${q}-2-round2`);
  await finir.click();
  await c.clic('#accepter, [role=dialog] .btn.or');
  exige(await c.voit('#suite-partie'), 'la ville est prise, et la suite est proposée');
  exige((await c.cookies()).length === 0, 'un siège entier, et pas un cookie');
  await c.photo(`${q}-3-suite`);
  await c.clic(tel ? '#suite-partie' : '#suite-apprendre');
  exige(await c.enJeu(), tel ? 'la partie courte s’ouvre' : 'la leçon s’ouvre');
  await attendre(1500);
  await c.photo(`${q}-4-carte`);
  await attendre(500);
  await c.fin();
}

async function partie(tel) {
  const q = tel ? 'tel' : 'pc', c = await inconnu(tel ? 'téléphone' : 'ordinateur', tel);
  await c.ouvrir('/');
  await c.clic('#nouvelle-partie');
  await c.clic('#lancer-partie');
  exige(await c.enJeu(), '« New game », un bouton, et la carte est là');
  exige(await c.voit('#presentations-vu', 30_000), 'les rivaux se présentent');
  await attendre(1500);
  const j = await c.jour();
  await c.rendre();
  const ok = await c.page.waitForFunction((a) => { const m = /Wk\s*(\d+)\D+D\s*(\d+)/i.exec(document.body.innerText); return m && (m[1] - 1) * 7 + Number(m[2]) === a + 1 && document.querySelector('#fin-du-tour:not(:disabled)'); }, j, { timeout: 60_000 }).then(() => true, () => false);
  exige(ok, `l’ordinateur joue et rend la main (jour ${j} → ${await c.jour()})`);
  await c.photo(`${q}-5-jour2`);
  await c.page.close();
  await c.ouvrir('/');
  exige(await c.voit('#reprendre'), 'page rouverte : la partie est proposée');
  await c.photo(`${q}-6-retour`);
  await c.clic('#reprendre');
  exige((await c.enJeu()) && (await c.jour()) === j + 1, 'elle revient au même jour');
  await attendre(500);
  await c.fin();
}

async function table() {
  const a = await inconnu('l’hôte', false);
  await a.ouvrir('/');
  await a.clic('#en-ligne');
  await a.clic('#creer-partie');
  await a.clic('#ouvrir-salon');
  exige(await a.voit('#prendre-banniere') && !(await a.page.locator('#joueur-nom').count()), 'une table s’ouvre sans nom');
  await a.photo('table-1-hote');
  await a.clic('#prendre-banniere');
  exige(await a.voit('#lever-bannieres'), 'l’hôte est assis');
  await a.photo('table-2-inviter');
  const chemin = `/p/${/[A-Z]{3,}-[A-Z0-9]{4}\b/.exec(a.page.url())?.[0]}`;
  const b = await inconnu('l’invité', true);
  await b.ouvrir(chemin);
  exige(await b.voit('#prendre-banniere') && !(await b.page.locator('#joueur-nom').count()), `un téléphone touche le lien ${chemin} et voit sa place`);
  await b.photo('table-3-invite');
  await b.clic('#prendre-banniere');
  exige(await b.voit('text=Your seat is saved'), 'sa place est gardée');
  /* un hôte part quand il voit son ami assis ; plus tôt, le serveur refuse de donner sa place à l'ordinateur */
  exige(await a.page.waitForFunction(() => !/Open seat/i.test(document.body.innerText), null, { timeout: 30_000 }).then(() => true, () => false), 'l’hôte le voit arriver');
  await a.clic('#lever-bannieres');
  const pouls = async () => (await fetch(`${base}/api/parties/${chemin.slice(3)}/pouls`)).json();
  let premier = null;
  for (let k = 0; k < 120 && !premier; k++) { await attendre(300); premier = { P1: a, P2: b }[(await pouls()).activePlayer] ?? null; }
  if (!exige(!!premier, 'la partie commence')) { await a.photo('table-panne-hote'); console.log(await pouls(), a.erreurs, b.erreurs); return; }
  const second = premier === a ? b : a;
  await premier.page.locator('#entrer-partie, #fin-du-tour').first().waitFor();
  if (await premier.page.locator('#entrer-partie').count()) await premier.clic('#entrer-partie');
  exige(await premier.enJeu(), `${premier.nom} joue en premier`);
  await attendre(1500);
  await premier.photo('table-4-premier');
  await premier.rendre();
  exige(await second.voit('#entrer-partie >> text=/Enter|your turn/i', 90_000), `c’est à ${second.nom}, et son écran le dit`);
  await second.photo('table-5-second');
  await a.fin();
  await b.fin();
}

for (let k = 0; k < 100 && !(await fetch(`${base}/health`).then((r) => r.ok, () => false)); k++) await attendre(150);
const nav = await lancerNavigateur(false);
try {
  const tel = !args.includes('--pc');
  if (veut('siege')) await siege(tel);
  if (veut('partie')) await partie(tel);
  if (veut('table')) await table();
  await attendre(400);
  const t = await (await fetch(`${base}/mesures`, { headers: { authorization: `Basic ${Buffer.from(`x:${CLEF}`).toString('base64')}` } })).text();
  if (veut('siege')) exige(/^<th>30 jours<\/th><td>1<\/td><td>1<\/td><td>100 %<\/td><td>1<\/td><td>100 %<\/td><td>100 %<\/td><td>1<\/td>/m.test(t.replaceAll('<tr>', '\n')), 'les compteurs ont suivi');
} catch (e) {
  exige(false, String(e).slice(0, 400));
} finally {
  await nav.close();
  serveur.kill();
}
console.log(echecs ? `${echecs} échec(s)` : 'tout va bien');
process.exitCode = echecs ? 1 : 0;
