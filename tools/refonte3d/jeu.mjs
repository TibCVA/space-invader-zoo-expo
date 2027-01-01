/**
 * Ce que voit vraiment le joueur : carte, cité avancée découverte, bataille, écran de la cité, siège.
 *   node tools/refonte3d/jeu.mjs <pc|tel> <dossier> [carte] [pres] [revele] [champ] [cite] [siege]     sans mot : tout
 *   SUFFIXE='refonte=1' ajoute un réglage à l'adresse (pour comparer l'ancien et le neuf) ; NUIT=1 photographie la nuit.
 * Il faut un Vite de développement : PORT=5174 par défaut (`npx vite --port 5174` dans apps/client), car `window.essai` n'existe
 * pas en ligne. « revele », « champ » et « cite » forcent l'état d'une partie d'essai. Deux à cinq minutes sans carte graphique.
 */
import { mkdirSync } from 'node:fs';
import { lancerNavigateur } from '../navigateur.mjs';

const [appareil, dossier, ...quoi] = process.argv.slice(2);
const veut = (x) => !quoi.length || quoi.includes(x);
const base = `http://127.0.0.1:${process.env.PORT ?? 5174}/?qualite=haut${process.env.SUFFIXE ? `&${process.env.SUFFIXE}` : ''}`;
mkdirSync(dossier, { recursive: true });
const nav = await lancerNavigateur();
const ctx = await nav.newContext(appareil === 'tel' ? { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'fr-FR' } : { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
/* toujours la même partie, pour que l'ancien et le neuf se comparent : même graine, même héros (HEROS=paul CLAN=granit par défaut) */
await ctx.addInitScript(([hero, faction]) => {
  localStorage.setItem('auvergne.guide.v1', 'non');
  localStorage.setItem('auvergne.joueur.v1', JSON.stringify({ nom: 'Essai', pays: 'FR', envoye: true })); // sinon le jeu demande un nom
  localStorage.setItem('forez.gouts.v1', JSON.stringify({ hero, faction, soiree: false }));
  crypto.getRandomValues = (b) => b.fill(7);
}, [process.env.HEROS ?? 'paul', process.env.CLAN ?? 'granit']);
await ctx.route('**/api/joueur', (r) => r.abort());
const p = await ctx.newPage();
p.setDefaultTimeout(240000);
p.on('pageerror', (e) => console.error('ERREUR', String(e).slice(0, 300)));
const t0 = Date.now();
const dire = (m) => console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', m);
const photo = async (n) => { if (process.env.NUIT) { await p.evaluate(() => { const r = window.essai.regie(); const a = (r.etat.lire().lieu === 'combat' ? r.combat : r.carte)?.ambiance; if (a) { a.heure = 1; a.appliquer(true); } }); await p.waitForTimeout(3000); } await p.screenshot({ path: `${dossier}/${appareil}-${n}.jpg`, type: 'jpeg', quality: 92, timeout: 240000 }); dire(n); };
const pret = () => p.waitForFunction(() => !document.querySelector('.chargement') && !window.essai?.regie().etat.lire().occupe, null, { polling: 500 });
if (veut('carte') || veut('revele') || veut('champ')) {
  await p.goto(base + '#/nouvelle-partie');
  await p.waitForSelector('[data-format=guerre]');
  await p.evaluate(() => document.querySelector('[data-format=guerre]').click());
  await p.evaluate(() => document.querySelector('#lancer-partie').click());
  await p.waitForSelector('#fin-du-tour');
  await pret();
  await p.waitForTimeout(9000);
  await photo('carte');
  if (veut('pres')) { await p.evaluate(() => { const c = window.essai.regie().carte; c.cam.reculVoulu = 7; }); await p.waitForTimeout(9000); await photo('carte-pres'); await p.evaluate(() => { window.essai.regie().carte.cam.reculVoulu = 30; }); await p.waitForTimeout(9000); await photo('carte-loin'); }
  if (veut('revele')) {
    await p.evaluate(() => [...document.querySelectorAll('button')].find((b) => /frapper/i.test(b.textContent))?.click());
    const ou = await p.evaluate(() => {
      const { magasin, regie } = window.essai, s = magasin.getState(), g = s.game, vu = s.localPlayer;
      g.players[vu].fog.fill(2);
      for (const t of Object.values(g.towns)) t.built = [...new Set([...t.built, 'taverne', 'palissade', 'rempart', 'tours', 'citadelle', 'hotel_ville_1', 'hotel_ville_2', 'hotel_ville_3', 'marche', 'guilde_2', `${t.faction}_demeure_7`])];
      regie().carte.synchroniser(g, vu, true);
      const c = Object.values(g.towns).find((t) => t.owner === vu);
      const l = Object.values(g.towns).filter((t) => t.faction !== c.faction && t.owner && t.owner !== vu);
      return [c, ...l].map((t) => ({ f: t.faction, at: t.at }));
    });
    dire(JSON.stringify(ou));
    for (const o of ou.slice(0, 2)) { await p.evaluate((o) => window.essai.regie().regarder({ col: o.at.col + 2, row: o.at.row - 1 }, 15), o); await p.waitForTimeout(14000); await photo(`carte-revelee-${o.f}`); }
  }
  if (veut('champ')) {
    const ok = await p.evaluate(async () => {
      const { magasin, regie } = window.essai;
      const moi = () => { const s = magasin.getState(); return Object.values(s.game.heroes).find((h) => h.owner === s.localPlayer); };
      const a = moi().army; a[0] = { creature: 'granit_t1', count: 60 }; a[1] = { creature: 'granit_t2_up', count: 40 }; a[2] = { creature: 'granit_t3', count: 20 }; a[3] = { creature: 'granit_t5', count: 6 }; a[4] = { creature: 'granit_t6', count: 5 }; a[5] = { creature: 'granit_t7', count: 2 };
      regie().hate = 0.02;
      const s = magasin.getState(), h = moi();
      const l = Object.values(s.game.objects).filter((o) => o.kind === 'garde' && !o.spent).sort((x, y) => Math.hypot(x.at.col - h.at.col, x.at.row - h.at.row) - Math.hypot(y.at.col - h.at.col, y.at.row - h.at.row));
      for (let i = 0; i < 10; i++) { if (magasin.getState().game.combat) break; moi().movement = moi().movementMax; magasin.previsualiserChemin(h.uid, l[0].at); magasin.confirmerChemin(); for (let k = 0; k < 400 && (regie().etat.lire().occupe || magasin.getState().queue.length); k++) await new Promise((r) => setTimeout(r, 60)); }
      regie().hate = 1;
      return !!magasin.getState().game.combat;
    });
    dire(`combat ${ok}`);
    await p.waitForSelector('#livrer').then(() => p.evaluate(() => document.querySelector('#livrer').click())).catch(() => dire('pas de #livrer'));
    await p.waitForFunction(() => window.essai.regie().etat.lire().lieu === 'combat' && !window.essai.regie().etat.lire().occupe, null, { polling: 500 });
    await p.waitForTimeout(9000);
    await photo('bataille');
  }
}
if (veut('cite')) {
  await p.goto(base + '#/nouvelle-partie');
  await p.reload();
  await p.waitForSelector('[data-format=guerre]');
  await p.evaluate(() => document.querySelector('[data-format=guerre]').click());
  await p.evaluate(() => document.querySelector('#lancer-partie').click());
  await p.waitForSelector('#fin-du-tour');
  await pret();
  /* une cité avancée : on donne les bâtiments avant d'ouvrir l'écran */
  const uid = await p.evaluate(() => { const s = window.essai.magasin.getState(); const c = Object.values(s.game.towns).find((t) => t.owner === s.localPlayer); const f = c.faction; c.built = [...new Set([...c.built, 'taverne', 'palissade', 'rempart', 'tours', 'citadelle', 'hotel_ville_1', 'hotel_ville_2', 'hotel_ville_3', 'marche', 'guilde_1', 'guilde_2', 'forge', ...[1, 2, 3, 4, 5, 6, 7].map((n) => `${f}_demeure_${n}`)])]; return c.uid; });
  await p.evaluate((u) => { location.hash = `#/partie/cite/${u}`; }, uid);
  await p.waitForTimeout(4000); await pret(); await p.waitForTimeout(12000);
  await photo('cite');
}
if (veut('siege')) {
  await p.goto(base + '#/siege'); await p.reload();
  await p.waitForFunction(() => window.essai?.regie().etat.lire().lieu === 'combat' && !window.essai.regie().etat.lire().occupe && !document.querySelector('.chargement'), null, { polling: 500 });
  await p.waitForTimeout(10000);
  await photo('siege');
}
await nav.close();
