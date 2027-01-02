#!/usr/bin/env node
/**
 * L'épreuve de bout en bout : le jeu COMPILÉ, servi par le vrai serveur sous sa
 * vraie politique de sécurité, joué au clic dans de vrais navigateurs.
 *
 *   node tools/e2e.mjs [solo|enligne] [--images dossier]
 *
 * Solo : on dit son nom et son pays, trois clics jusqu'à la carte, un tour rendu, l'ordinateur joue, la page
 * se recharge et la partie est là.
 * En ligne : Paul crée la partie et envoie le lien ; Mathilde l'ouvre sur son
 * téléphone ; on passe son tour avec accord ; elle l'apprend à son retour ; elle
 * part, quelqu'un prend la place d'un ordinateur, elle revient.
 *
 * En mémoire par défaut ; ESSAI_PG=postgresql://… pour jouer sur une vraie base.
 * Une erreur de console, une violation de la CSP ou une réponse 5xx fait échouer.
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lancerNavigateur } from './navigateur.mjs';
import { portLibre } from './port-libre.mjs';

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const images = args.includes('--images') ? resolve(args[args.indexOf('--images') + 1]) : null;
const veut = (x) => !args.some((a) => a === 'solo' || a === 'enligne') || args.includes(x);
if (images) mkdirSync(images, { recursive: true });

const port = await portLibre();
const base = `http://127.0.0.1:${port}`;
const serveur = spawn('node', ['apps/server/dist/server.js'], { cwd: RACINE, stdio: 'ignore', env: { ...process.env, PORT: String(port), ...(process.env.ESSAI_PG ? { DATABASE_URL: process.env.ESSAI_PG } : { STORAGE_MEMORY: '1', DATABASE_URL: '' }) } });
let echecs = 0;
const exige = (ok, texte) => {
  console.log(`  ${ok ? '✓' : '✗'} ${texte}`);
  if (!ok) echecs++;
  return ok;
};

async function pret() {
  for (let i = 0; i < 150; i++) {
    if (await fetch(`${base}/health`).then((r) => r.ok, () => false)) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('le serveur ne répond pas');
}

const navigateur = await lancerNavigateur(false).catch((e) => {
  serveur.kill();
  throw e;
});
/** Un cousin : son appareil, son navigateur, ses erreurs. */
async function cousin(nom, telephone = false) {
  const ctx = await navigateur.newContext(telephone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'fr-FR' } : { viewport: { width: 1280, height: 800 }, locale: 'fr-FR' });
  /* sans carte graphique, la qualité la plus légère ; tout le reste est ce que voit un visiteur */
  await ctx.addInitScript(() => localStorage.setItem('auvergne.qualite', 'eco'));
  const c = { nom, ctx, page: null, erreurs: [] };
  c.ouvrir = async (chemin) => {
    const p = (c.page = await ctx.newPage());
    p.setDefaultTimeout(90_000);
    p.on('console', (m) => m.type() === 'error' && c.erreurs.push(m.text().slice(0, 240)));
    p.on('pageerror', (e) => c.erreurs.push(String(e).slice(0, 240)));
    p.on('response', (r) => r.status() >= 400 && c.erreurs.push(`${r.status()} ${r.url()}`));
    await p.goto(base + chemin);
  };
  c.clic = (s) => c.page.locator(s).first().click();
  c.voit = (s, ms = 90_000) => c.page.locator(s).first().waitFor({ state: 'visible', timeout: ms }).then(() => true, () => false);
  /* la carte est là quand le parchemin de chargement s'en va, pas avant */
  c.enJeu = async () => (await c.voit('#fin-du-tour, #voir-table', 150_000)) && c.page.waitForFunction(() => !document.querySelector('.chargement'), null, { timeout: 150_000 }).then(() => true, () => false);
  /* on ne joue pas sans s'être présenté : une fois, et une seule */
  c.seNommer = async (pays = 'FR') => {
    const la = await c.voit('#joueur-nom');
    await c.page.fill('#joueur-nom', nom);
    await c.page.selectOption('#joueur-pays', pays);
    return la;
  };
  c.photo = async (n) => {
    if (images) await c.page.screenshot({ path: `${images}/${n}.png` }).catch(() => undefined);
  };
  c.rendre = async () => {
    /* les fenêtres d'accueil se ferment comme le ferait un joueur */
    for (let i = 0; i < 40 && !(await c.page.locator('#fin-du-tour:enabled').count()); i++) await c.page.waitForTimeout(500);
    await c.clic('#fin-du-tour');
    const sur = c.page.getByRole('button', { name: /Rendre la main|Finir quand même|Finir le tour/i }).first();
    /* sans carte graphique, une image peut prendre des secondes : on attend la question, ou que la main soit partie */
    await sur.or(c.page.locator('.fin .attente')).first().waitFor({ state: 'visible', timeout: 60_000 }).catch(() => undefined);
    if (await sur.count()) await sur.click();
  };
  return c;
}
const jour = (c) => c.page.evaluate(() => /Jour\s+(\d+)/i.exec(document.body.innerText)?.[1] ?? null);
const propre = (c) => exige(c.erreurs.length === 0, `${c.nom} : aucune erreur de console${c.erreurs.length ? `\n      ${[...new Set(c.erreurs)].join('\n      ')}` : ''}`);

async function solo(telephone) {
  console.log(`▸ solo, ${telephone ? 'téléphone' : 'ordinateur'}`);
  const c = await cousin(telephone ? 'téléphone' : 'ordinateur', telephone);
  const n = telephone ? 'tel' : 'pc';
  await c.ouvrir('/');
  exige(await c.voit('#nouvelle-partie'), 'le menu s’ouvre');
  exige(await c.voit('#podium'), 'le classement mondial est sous les yeux');
  await c.photo(`solo-${n}-1-menu`);
  await c.clic('#nouvelle-partie');
  exige(await c.seNommer('BE'), 'avant de jouer, on dit son nom et son pays');
  await c.photo(`solo-${n}-1-nom`);
  await c.clic('#joueur-valider');
  await c.clic('[data-format=guerre]');
  await c.clic('#lancer-partie');
  exige(await c.enJeu(), 'la carte est là en trois clics');
  await c.page.waitForTimeout(4000);
  await c.photo(`solo-${n}-2-carte`);
  /* un clic de Playwright fait défiler jusqu'au bouton, même caché : ici on veut qu'un doigt le trouve tel quel */
  const aPortee = await c.page.evaluate(() => {
    const r = document.querySelector('#fin-du-tour')?.getBoundingClientRect();
    return !!r && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('#fin-du-tour') !== null && r.right <= innerWidth && r.bottom <= innerHeight && r.x >= 0 && r.y >= 0;
  });
  exige(aPortee, '« Fin du tour » est à l’écran et se touche');
  const j1 = await jour(c);
  await c.rendre();
  const ok = await c.page.waitForFunction((j) => { const x = /Jour\s+(\d+)/i.exec(document.body.innerText)?.[1]; return x && x !== j && document.querySelector('#fin-du-tour:not(:disabled)'); }, j1, { timeout: 120_000 }).then(() => true, () => false);
  exige(ok, `l’ordinateur joue et rend la main (jour ${j1} → ${await jour(c)})`);
  const j2 = await jour(c);
  await c.page.close();
  await c.ouvrir('/');
  exige(await c.voit('#reprendre'), 'page fermée puis rouverte : « Reprendre » est proposé');
  await c.photo(`solo-${n}-3-reprendre`);
  await c.clic('#reprendre');
  exige(await c.enJeu(), 'la partie revient');
  await c.page.waitForTimeout(1500);
  exige((await jour(c)) === j2, `au même jour (${j2})`);
  await c.page.close();
  await c.ouvrir('/#/classement');
  exige((await c.voit(`.rang-mondial.moi >> text=${c.nom}`)) && (await c.voit('.rang-mondial.moi img[alt=Belgique]')), 'le classement connaît son nom et son drapeau');
  await c.photo(`solo-${n}-4-classement`);
  propre(c);
  await c.ctx.close();
}

async function enLigne() {
  console.log('▸ en ligne, trois cousins');
  const a = await cousin('Paul');
  await a.ouvrir('/');
  await a.clic('#en-ligne');
  exige(await a.seNommer(), 'Paul dit son nom et son pays');
  await a.clic('#joueur-valider');
  await a.clic('#creer-partie');
  await a.clic('[data-format=guerre]');
  await a.clic('#ouvrir-salon');
  exige(await a.voit('.mon-nom >> text=Paul'), 'la table sait déjà comment il s’appelle');
  await a.photo('ligne-01-qui-etes-vous');
  await a.clic('#prendre-banniere');
  exige(await a.voit('#whatsapp'), 'Paul a créé la partie et tient le lien');
  await a.photo('ligne-02-inviter');
  const envoi = decodeURIComponent((await a.page.locator('#whatsapp').getAttribute('href')) ?? '');
  const chemin = /\/p\/[A-Z0-9-]+/.exec(envoi)?.[0] ?? '';
  exige(/^https:\/\/(wa\.me|api\.whatsapp\.com)\//.test(envoi) && chemin !== '', `le message WhatsApp contient le lien court ${chemin}`);
  const apercu = await (await fetch(base + chemin)).text();
  exige(/og:title"[^>]*Paul/.test(apercu), 'l’aperçu du lien dit qui attend');

  const b = await cousin('Mathilde', true);
  await b.ouvrir(chemin);
  exige(await b.seNommer('CH'), 'Mathilde touche le lien : on lui demande juste son nom et son pays');
  await b.photo('ligne-03-tel-nom');
  await b.clic('#joueur-valider');
  exige(await b.voit('#prendre-banniere >> text=Mathilde'), 'le lien reprend son chemin, et lui garde son personnage');
  await b.photo('ligne-03-tel-arrivee');
  await b.clic('#prendre-banniere');
  exige(await b.voit('text=Votre place est gardée'), 'la voilà assise à la table, sans rien installer');
  await b.photo('ligne-04-tel-salon');
  exige(await a.voit('text=Mathilde', 40_000), 'Paul la voit arriver');
  await a.photo('ligne-05-salon-complet');
  await a.clic('#lever-bannieres');
  /* le sort désigne qui ouvre la partie : l'épreuve suit, quel que soit l'ordre */
  const code = chemin.slice(3);
  const tourDe = async (slot, ms = 150_000) => {
    for (const t = Date.now(); Date.now() - t < ms; await new Promise((r) => setTimeout(r, 400))) {
      const p = await (await fetch(`${base}/api/parties/${code}/pouls`)).json();
      if (slot.includes(p.activePlayer)) return p.activePlayer;
    }
    return null;
  };
  await a.voit('#fin-du-tour, #entrer-partie');
  const entreMathilde = async () => {
    exige(await b.voit('#entrer-partie >> text=Entrer', 120_000), 'le téléphone de Mathilde dit que c’est à elle');
    await b.photo('ligne-07-tel-a-vous');
    await b.clic('#entrer-partie');
    exige(await b.enJeu(), 'elle entre dans la partie');
    await b.page.waitForTimeout(1500);
    await b.photo('ligne-08-tel-carte');
  };
  const premier = await tourDe(['P1', 'P2']);
  if (premier === 'P2') {
    await entreMathilde();
    await b.rendre();
    await tourDe(['P1']);
    exige(await a.voit('#entrer-partie >> text=Entrer', 120_000), 'l’écran de Paul dit que c’est à lui');
    await a.clic('#entrer-partie');
  }
  exige(await a.enJeu(), 'Paul est parti sans attendre le troisième, et il joue');
  await a.page.waitForTimeout(1500);
  await a.photo('ligne-06-paul-joue');
  await a.rendre();
  exige((await tourDe(['P2'])) === 'P2', 'la main passe à Mathilde');
  if (premier === 'P1') await entreMathilde();
  await b.page.close();

  console.log('▸ Mathilde ne joue plus : Paul passe son tour, avec accord');
  exige(await a.voit('#voir-table'), 'pendant l’attente, « La table » est à portée de main');
  await a.photo('ligne-09-attente');
  await a.clic('#voir-table');
  await a.clic('#passer-tour');
  exige(await a.voit('text=Avez-vous l’accord de Mathilde'), 'l’alerte demande l’accord');
  await a.photo('ligne-10-accord');
  await a.clic('#accord-oui');
  exige(await a.voit('#fin-du-tour', 120_000), 'l’ordinateur joue la troisième maison et la main revient à Paul');

  await b.ouvrir('/');
  exige(await b.voit('#reprendre >> text=/avec les cousins/'), 'Mathilde retrouve sa partie dès l’accueil');
  await b.photo('ligne-11-tel-accueil');
  await b.page.close();
  await b.ouvrir(chemin);
  exige(await b.voit('#mot-du-retour'), 'un mot l’attend');
  exige(/Paul a passé votre tour/.test(await b.page.locator('#mot-du-retour').innerText()), 'il dit que Paul a passé son tour');
  await b.photo('ligne-12-tel-mot-du-retour');
  await b.clic('#retour-vu');
  await b.page.close();
  await b.ouvrir(chemin);
  await b.page.waitForTimeout(3000);
  exige((await b.page.locator('#mot-du-retour').count()) === 0, 'lu une fois, il ne revient pas');

  console.log('▸ elle quitte, quelqu’un arrive, elle revient');
  /* Paul range son ordinateur : il rouvrira le lien plus tard, comme on le fait vraiment */
  await a.page.close();
  await b.clic('#quitter-table');
  await b.photo('ligne-13-tel-quitter');
  await b.clic('#quitter-oui');
  exige(await b.voit('#nouvelle-partie'), 'partir tient en deux gestes');
  const d = await cousin('Agathe');
  await d.ouvrir(chemin);
  await d.seNommer();
  await d.clic('#joueur-valider');
  exige(await d.voit('[data-prendre]'), 'Agathe arrive en pleine partie : on lui propose la maison de l’ordinateur');
  await d.photo('ligne-14-arrivee-tardive');
  await d.clic('[data-prendre]');
  exige(await d.voit('#tablee >> text=/Agathe.*vous/'), 'la place est à elle');
  await b.page.close();
  await b.ouvrir(chemin);
  await b.page.waitForTimeout(2500);
  await b.photo('ligne-15-tel-regret');
  await b.page.waitForTimeout(7000);
  exige((await b.page.locator('[role=alert]').count()) === 0, 'revenir ne fait gronder personne');
  await b.clic('[data-prendre]:has-text("laissée par Mathilde")');
  exige(await b.voit('#tablee >> text=/Mathilde.*vous/'), 'Mathilde regrette : le même lien lui rend sa maison');
  await b.photo('ligne-16-tel-revenue');

  await a.ouvrir(chemin);
  await a.clic('#entrer-partie');
  exige(await a.enJeu(), 'Paul rouvre le lien et retrouve sa partie');
  await a.rendre();
  await a.photo('ligne-17-paul-a-rendu');
  /* l'ordre des maisons est tiré au sort : Agathe, qui tient désormais la troisième, passe peut-être avant Mathilde */
  const suivant = await tourDe(['P2', 'P3']);
  /* sans carte graphique, une troisième carte ouverte fait attendre les deux autres plusieurs minutes */
  await a.page.close();
  if (suivant === 'P3') {
    exige(await d.voit('#entrer-partie >> text=Entrer', 120_000), 'Agathe, arrivée en route, est appelée à jouer');
    await d.clic('#entrer-partie');
    exige(await d.enJeu(), 'elle entre dans la partie');
    await d.photo('ligne-19-agathe-joue');
    await d.rendre();
  }
  exige(await b.voit('#entrer-partie >> text=Entrer', 120_000), 'la partie continue : c’est de nouveau à elle');
  await b.photo('ligne-18-tel-a-vous');
  for (const c of [a, b, d]) propre(c);
}

try {
  await pret();
  if (veut('solo')) {
    await solo(false);
    await solo(true);
  }
  if (veut('enligne')) await enLigne();
} catch (e) {
  exige(false, String(e.stack ?? e).slice(0, 900));
  if (images) for (const [i, p] of navigateur.contexts().flatMap((c) => c.pages()).entries()) await p.screenshot({ path: `${images}/zz-echec-${i}.png` }).catch(() => undefined);
} finally {
  await navigateur.close();
  serveur.kill();
}
console.log(echecs ? `\n${echecs} échec(s)` : '\ntout passe');
process.exit(echecs ? 1 : 0);
