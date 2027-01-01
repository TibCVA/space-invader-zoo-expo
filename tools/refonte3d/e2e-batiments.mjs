#!/usr/bin/env node
/**
 * Après pnpm build, lancer node tools/refonte3d/e2e-batiments.mjs
 * La grande carte de Paul sur téléphone, avec le serveur compilé et une partie en mémoire.
 * Sans carte graphique, SANS_PIXELS=1 garde les tests de géométrie et omet la peinture des pixels.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout as patienter } from 'node:timers/promises';
import { gunzipSync } from 'node:zlib';
import { lancerNavigateur } from '../navigateur.mjs';
import { portLibre } from '../port-libre.mjs';

const racine = new URL('../../', import.meta.url);
const sculptures = ['auberge', 'banque', 'ermitage-source', 'ferme-1', 'fontaine', 'granit-atelier-fildor', 'halle-sel', 'mine', 'moulin-0', 'tour-3'];
// L'en-tête donne les nombres de sommets et d'indices. Le test ne lit ni le registre
// historique, ni les chiffres annoncés par la console pour savoir quelle forme attendre.
const attendus = Object.fromEntries([...sculptures, 'temple'].map(nom => {
  const chemin = nom === 'temple' ? nom : 'sculptures/' + nom;
  const b = gunzipSync(readFileSync(new URL(`apps/client/public/modeles/refonte/${chemin}.bin`, racine)));
  return [nom, [b.readUInt32LE(0), b.readUInt32LE(4)]];
}));

function observer({ formes, sansPixels }) {
  if (sansPixels) {
    // Uniquement sur demande. Le jeu et les shaders restent les mêmes, on évite
    // le coût de la rastérisation logicielle. Cette passe ne juge pas les images.
    const contexte = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...options) {
      const gl = contexte.call(this, type, ...options);
      if (gl && type === 'webgl2') gl.enable(gl.RASTERIZER_DISCARD);
      return gl;
    };
  }

  localStorage.setItem('auvergne.guide.v1', 'non');
  localStorage.setItem('forez.gouts.v1', JSON.stringify({ hero: 'paul', faction: 'granit', soiree: false }));
  // Ne fixer que la graine de la carte, comme dans mesurer.mjs.
  const tirer = crypto.getRandomValues.bind(crypto);
  crypto.getRandomValues = b => b instanceof Uint32Array && b.length === 1 ? b.fill(7) : tirer(b);

  // Three présente ses scènes aux outils d'inspection. À la répétition de la carte,
  // même les lieux hors champ y entrent. Garder les objets, pas leur géométrie
  // provisoire, pour contrôler le remplacement après la levée du rideau.
  const poses = new Set();
  window.__THREE_DEVTOOLS__ = new EventTarget();
  window.__THREE_DEVTOOLS__.addEventListener('observe', ({ detail }) => {
    if (!detail.isScene) return;
    detail.addEventListener('childadded', ({ child }) => child.traverse(o => {
      if (o.isMesh && Object.hasOwn(formes, o.name)) poses.add(o);
    }));
  });
  window.bilanDesLieux = () => {
    const posesNeuves = new Set(), anciens = new Set();
    for (const o of poses) {
      const [sommets, indices] = formes[o.name];
      const g = o.geometry;
      const neuf = g.attributes.position.count === sommets && g.index?.count === indices;
      (neuf ? posesNeuves : anciens).add(o.name);
    }
    return { neufs: [...posesNeuves], anciens: [...anciens] };
  };
}

async function jouer(page, base) {
  const demandes = new Set(), lus = new Set(), erreurs = [];
  const aLire = new Set([...Object.keys(attendus), 'granit-enceinte-2', 'cite-cour']);
  page.setDefaultTimeout(600_000); // la compilation de WebGL peut être très lente sans carte graphique
  page.on('pageerror', e => erreurs.push(e.message));
  page.on('console', m => {
    const texte = m.text();
    if (m.type() === 'error' || (m.type() === 'warning' && texte.includes('[refonte]'))) erreurs.push(texte);
    const lu = /^\[refonte\] (?:bati\/)?([\w-]+) nouveau modèle(?: \d+ triangles)?$/.exec(texte.trim());
    if (lu) lus.add(lu[1]);
  });
  page.on('request', r => {
    const chemin = new URL(r.url()).pathname.split('/modeles/')[1];
    if (chemin) demandes.add(chemin);
    const piece = /^refonte\/(?:[\w-]+\/)?([\w-]+)\.bin$/.exec(chemin ?? '');
    /* le Loup n'est pas un bâtiment : ses deux fichiers n'annoncent qu'une figure, et elle doit arriver aussi */
    if (/^refonte\/bois-noirs/.test(chemin ?? '')) aLire.add('ermitage_t3');
    else if (piece) aLire.add(piece[1]);
  });
  page.on('response', r => {
    if (r.status() >= 400) erreurs.push(`${r.status()} ${r.url()}`);
  });
  const sansPixels = process.env.SANS_PIXELS === '1';
  console.log('▸ Nouvelle partie sur téléphone' + (sansPixels ? ' (sans rastérisation)' : ''));
  await page.addInitScript(observer, { formes: attendus, sansPixels });
  await page.goto(base + '/?qualite=moyen#/nouvelle-partie', { waitUntil: 'domcontentloaded' });
  await page.locator('#joueur-nom').fill('Paul');
  await page.locator('#joueur-pays').selectOption('FR');
  await page.locator('#joueur-valider').click();
  await page.locator('[data-format=guerre]').click();
  await page.locator('#lancer-partie').click();
  console.log('▸ Chargement de la grande carte de Paul');
  await page.locator('#fin-du-tour').waitFor();
  await page.locator('.chargement').waitFor({ state: 'detached' });
  console.log('▸ Contrôle des bâtiments en scène');
  // La première pose est volontairement l'ancienne. Laisser le temps aux pièces
  // demandées de se monter après le rideau, y compris les compléments des cités.
  const fin = Date.now() + 60_000;
  for (;;) {
    const { neufs, anciens } = await page.evaluate(() => window.bilanDesLieux());
    const nonLus = [...aLire].filter(n => !lus.has(n));
    const nonPoses = Object.keys(attendus).filter(n => !neufs.includes(n));
    assert.deepEqual(erreurs, [], 'Erreur ou retour au modèle habituel');
    if (!nonLus.length && !anciens.length && !nonPoses.length) {
      for (const fichier of ['matieres-simple.webp', 'reliefs-simple.webp', ...sculptures.map(n => `refonte/sculptures/${n}.bin`)]) {
        assert.ok(demandes.has(fichier), `Fichier non demandé : ${fichier}`);
      }
      console.log(`✓ ${lus.size} volumes chargés sans erreur. Vérifiés en scène : ${neufs.join(', ')}.`);
      return;
    }
    if (Date.now() >= fin) assert.fail(`Pose incomplète : ${JSON.stringify({ neufs, anciens, nonLus, nonPoses })}`);
    await patienter(250);
  }
}

const port = await portLibre();
const base = `http://127.0.0.1:${port}`;
const serveur = spawn(process.execPath, ['apps/server/dist/server.js'], {
  cwd: racine, stdio: ['ignore', 'ignore', 'inherit'],
  env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), STORAGE_MEMORY: '1', DATABASE_URL: '' },
});
let navigateur;
try {
  for (let i = 0; !(await fetch(base + '/health').then(r => r.ok, () => false)); i++) {
    if (i >= 150 || serveur.exitCode !== null) throw new Error('Le serveur compilé ne répond pas.');
    await patienter(200);
  }
  navigateur = await lancerNavigateur();
  const page = await navigateur.newPage({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'fr-FR',
  });
  await jouer(page, base);
} finally {
  await navigateur?.close();
  serveur.kill();
}
