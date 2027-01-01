/**
 * Ce que coûte l'image au téléphone : appels de dessin, triangles, mémoire graphique.
 *   node tools/refonte3d/mesurer.mjs [moyen,haut]     SUFFIXE='refonte=1' ajoute un réglage à l'adresse
 * Mesure la carte au premier jour, la carte entièrement découverte, la cité et une bataille à sept contre sept.
 * Toujours la même partie, avec Paul (HEROS=, CLAN= pour en changer) : deux mesures se comparent.
 * Il faut un Vite de développement : PORT=5174 par défaut (`npx vite --port 5174` dans apps/client).
 * La charge est juste, même sans carte graphique ; la cadence, elle, ne se juge que sur un vrai téléphone.
 */
import { lancerNavigateur } from '../navigateur.mjs';

const niveaux = (process.argv[2] ?? 'moyen,haut').split(',');
const suffixe = process.env.SUFFIXE ? `&${process.env.SUFFIXE}` : '';

/* compte les octets que le jeu confie à la carte graphique */
function compteur() {
  const P = WebGL2RenderingContext.prototype;
  const tex = new Map(), tampons = new Map(), cibles = new Map();
  const OCTETS = { 0x8058: 4, 0x8c43: 4, 0x881a: 8, 0x8814: 16, 0x8229: 1, 0x822b: 2, 0x8c3a: 4, 0x822d: 2, 0x822f: 4, 0x822e: 4, 0x8230: 8, 0x8051: 3, 0x8c41: 3, 0x81a5: 2, 0x81a6: 4, 0x8cac: 4, 0x88f0: 4, 0x8cad: 8, 0x1908: 4, 0x1907: 3, 0x1903: 1, 0x8d62: 2, 0x8056: 2, 0x8235: 4, 0x8236: 4, 0x823b: 8, 0x8d7c: 4 };
  const o = (f) => OCTETS[f] ?? 4;
  const avant = (nom, noter) => {
    const vrai = P[nom];
    P[nom] = function (...x) {
      try { noter(...x); } catch { /* la mesure ne gêne jamais le jeu */ }
      return vrai.apply(this, x);
    };
  };
  let unite = 0, cible = null;
  const T = {}, B = {};
  const liee = (t) => T[unite]?.[t >= 0x8515 && t <= 0x851a ? 0x8513 : t];
  const etages = (n, w, h, d) => { let s = 0; for (let i = 0; i < n; i++) s += Math.max(1, w >> i) * Math.max(1, h >> i) * d; return s; };
  avant('activeTexture', (x) => { unite = x; });
  avant('bindTexture', (t, x) => { (T[unite] ??= {})[t] = x; });
  avant('bindBuffer', (t, x) => { B[t] = x; });
  avant('bindRenderbuffer', (t, x) => { cible = x; });
  avant('texStorage2D', (t, n, f, w, h) => { const x = liee(t); if (x) tex.set(x, etages(n, w, h, t === 0x8513 ? 6 : 1) * o(f)); });
  avant('texStorage3D', (t, n, f, w, h, d) => { const x = liee(t); if (x) tex.set(x, etages(n, w, h, d) * o(f)); });
  avant('texImage2D', (t, n, f, ...r) => { const x = liee(t); if (!x || n) return; const [w, h] = r.length >= 5 ? r : [r[2]?.width ?? 0, r[2]?.height ?? 0]; tex.set(x, w * h * o(f)); });
  avant('renderbufferStorage', (t, f, w, h) => { if (cible) cibles.set(cible, w * h * o(f)); });
  avant('renderbufferStorageMultisample', (t, n, f, w, h) => { if (cible) cibles.set(cible, Math.max(1, n) * w * h * o(f)); });
  avant('bufferData', (t, d) => { const x = B[t]; if (x) tampons.set(x, typeof d === 'number' ? d : (d?.byteLength ?? 0)); });
  avant('deleteTexture', (x) => tex.delete(x));
  avant('deleteBuffer', (x) => tampons.delete(x));
  avant('deleteRenderbuffer', (x) => cibles.delete(x));
  const mo = (m) => Math.round([...m.values()].reduce((a, x) => a + x, 0) / 1e6);
  window.__bilan = () => ({ texturesMo: mo(tex), geometrieMo: mo(tampons), ciblesMo: mo(cibles) });
}

/* une image complète, ombres et effets compris */
function lire() {
  const m = window.essai.regie().moteur, t = m.tableau, I = m.rendu.info;
  t.animer(0.016, (m.temps += 0.016));
  m.rendu.shadowMap.autoUpdate = m.rendu.shadowMap.needsUpdate = true;
  I.reset();
  m.post.rendre(t.scene, t.camera, m.temps);
  return { appels: I.render.calls, triangles: I.render.triangles, programmes: I.programs.length, ...window.__bilan() };
}

const nav = await lancerNavigateur();
for (const q of niveaux) {
  const ctx = await nav.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, locale: 'fr-FR' });
  await ctx.route('**/api/joueur', (r) => r.abort());
  const p = await ctx.newPage();
  p.setDefaultTimeout(240000);
  p.on('pageerror', (e) => console.error('ERREUR', String(e).slice(0, 300)));
  await p.addInitScript(compteur);
  await p.addInitScript(([hero, faction]) => {
    localStorage.setItem('auvergne.guide.v1', 'non');
    localStorage.setItem('auvergne.joueur.v1', JSON.stringify({ nom: 'Essai', pays: 'FR', envoye: true })); // sinon le jeu demande un nom
    localStorage.setItem('forez.gouts.v1', JSON.stringify({ hero, faction, soiree: false }));
    crypto.getRandomValues = (b) => b.fill(7);
  }, [process.env.HEROS ?? 'paul', process.env.CLAN ?? 'granit']);
  const dire = async (quoi) => console.log(q.padEnd(6), quoi.padEnd(28), JSON.stringify(await p.evaluate(lire)));
  const pret = (lieu) => p.waitForFunction((l) => { const e = window.essai?.regie().etat.lire(); return e && e.lieu === l && !e.occupe && !document.querySelector('.chargement'); }, lieu, { polling: 300 });
  await p.goto(`http://127.0.0.1:${process.env.PORT ?? 5174}/?qualite=${q}${suffixe}#/nouvelle-partie`);
  await p.waitForSelector('[data-format=guerre]');
  await p.evaluate(() => document.querySelector('[data-format=guerre]').click());
  await p.evaluate(() => document.querySelector('#lancer-partie').click());
  await p.waitForSelector('#fin-du-tour');
  await pret('carte');
  await p.waitForTimeout(6000);
  await dire('carte, jour 1');

  await p.evaluate(() => { const r = window.essai.regie(), s = window.essai.magasin.getState(); s.game.players[s.localPlayer].fog.fill(2); r.carte.synchroniser(s.game, s.localPlayer, true); });
  await p.waitForTimeout(3000);
  for (const recul of [15, 34]) {
    await p.evaluate((r) => { const c = window.essai.regie().carte.cam; c.interrompre(); c.suivi = null; c.placer(c.cible.x, c.cible.z, r); }, recul);
    await p.waitForTimeout(6000);
    await dire(`carte découverte, recul ${recul}`);
  }

  await p.evaluate(() => { const s = window.essai.magasin.getState(); window.essai.regie().allerEnCite(Object.values(s.game.towns).find((t) => t.owner === s.localPlayer).uid); });
  await pret('cite');
  await p.waitForTimeout(4000);
  await dire('cité, jour 1');
  await p.evaluate(() => history.back());
  await pret('carte');

  const ouverte = await p.evaluate(async () => {
    const { magasin, regie } = window.essai;
    const moi = () => { const s = magasin.getState(); return Object.values(s.game.heroes).find((h) => h.owner === s.localPlayer); };
    regie().hate = 0.02;
    const h = moi(), loin = (o) => Math.hypot(o.at.col - h.at.col, o.at.row - h.at.row);
    const gardes = Object.values(magasin.getState().game.objects).filter((o) => o.kind === 'garde' && !o.spent).sort((a, b) => loin(a) - loin(b));
    for (const g of gardes.slice(0, 6)) for (let i = 0; i < 4 && !magasin.getState().game.combat; i++) {
      moi().movement = moi().movementMax;
      magasin.previsualiserChemin(h.uid, g.at);
      magasin.confirmerChemin();
      for (let k = 0; k < 300 && (regie().etat.lire().occupe || magasin.getState().queue.length); k++) await new Promise((r) => setTimeout(r, 80));
    }
    regie().hate = 1;
    return !!magasin.getState().game.combat;
  });
  if (!ouverte) console.log(q, 'bataille : aucune compagnie atteinte, non mesurée');
  else {
    await p.waitForSelector('#livrer');
    await p.evaluate(() => document.querySelector('#livrer').click());
    await pret('combat');
    await p.evaluate(async () => {
      const c = structuredClone(window.essai.magasin.getState().game.combat), modele = c.units[0];
      c.units = Array.from({ length: 14 }, (_, i) => Object.assign(structuredClone(modele), { uid: `V${i}`, side: i % 2, creature: `${i % 2 ? 'ermitage' : 'granit'}_t${(i >> 1) + 1}`, at: { col: i % 2 ? 13 : 0, row: Math.trunc((i >> 1) * 1.6) } }));
      delete c.placement;
      await window.essai.regie().combat.synchroniser(c, true);
      await new Promise((r) => setTimeout(r, 8000));
    });
    await dire('bataille, 7 contre 7');
  }
  await ctx.close();
}
await nav.close();
