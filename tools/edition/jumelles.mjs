/**
 * node tools/edition/jumelles.mjs [jours] [graines] — la même partie, jouée en français et en anglais.
 * Deux ordinateurs s'affrontent sur la carte d'une soirée, avec le moteur d'origine puis avec le moteur traduit :
 * chaque nombre, chaque case, chaque identifiant doit être le même. Seuls les textes ont le droit de différer.
 */
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { RACINE } from './traduire.mjs';

if (!isMainThread) {
  const { jouer } = await import(workerData.fichier);
  parentPort.postMessage(await jouer(workerData.jours, workerData.graine));
} else {
  const { editionEsbuild } = await import('./greffons.mjs');
  const jours = Number(process.argv[2] ?? 35), graines = (process.argv[3] ?? '1,251').split(',').map(Number);
  const d = mkdtempSync(join(tmpdir(), 'jumelles-'));
  const contents = `
    import { bootstrapEngine, createGame } from '@auvergne/game';
    import { jouerTour } from '@auvergne/bots';
    import { CARTE_DE_SOIREE, construireMonde } from '@auvergne/map/versions';
    bootstrapEngine();
    export async function jouer(jours, seed) {
      const m = await construireMonde(CARTE_DE_SOIREE, seed);
      let g = createGame({ seed, mapVersion: CARTE_DE_SOIREE, contentVersion: 'x', duration: 'eclair', victory: 'conquerant', players: [
        { id: 'P1', name: 'A', faction: 'granit', kind: 'ia', aiProfile: 'equilibre', start: 'cervieres', hero: 'thibaut' },
        { id: 'P2', name: 'B', faction: 'ermitage', kind: 'ia', aiProfile: 'prudent', start: 'arconsat', hero: 'alice' }] }, m);
      let tours = 0;
      while (g.turn <= jours && g.phase !== 'termine') { g = jouerTour(g, m, g.activePlayer).state; tours++; }
      return { tours, jour: g.turn, objets: m.objects.length, monde: m, partie: g };
    }`;
  /* les ids des paquets passent par pnpm : on suit leurs liens, comme à la construction */
  const faire = (nom, plugins) => build({ stdin: { contents, resolveDir: join(RACINE, 'apps/server'), loader: 'js' }, outfile: join(d, nom + '.mjs'), bundle: true, platform: 'node', format: 'esm', target: 'node22', logLevel: 'error', plugins });
  await Promise.all([faire('fr', []), faire('en', [editionEsbuild({ strict: false })])]);
  const lancer = (nom, graine) => new Promise((ok, non) => new Worker(new URL(import.meta.url), { workerData: { fichier: join(d, nom + '.mjs'), jours, graine } }).on('message', ok).on('error', non));

  const texte = (s) => /[ À-ÿ’'…]/.test(s) || /^\p{Lu}\p{Ll}+/u.test(s);
  let ecarts = 0, textes = 0;
  const comparer = (a, b, ou) => {
    if (a === b) return;
    if (typeof a === 'string' && typeof b === 'string') { if (texte(a)) return void textes++; }
    else if (ArrayBuffer.isView(a) && ArrayBuffer.isView(b)) return comparer([...a], [...b], ou);
    else if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) return a.forEach((x, i) => comparer(x, b[i], `${ou}[${i}]`));
    else if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a)) {
      const [x, y] = [Object.keys(a), Object.keys(b)];
      if (x.length === y.length) return x.forEach((k, i) => (k === y[i] || texte(k) ? comparer(a[k], b[y[i]], `${ou}.${k}`) : comparer(k, y[i], `${ou}{clef}`)));
    }
    if (++ecarts <= 20) console.log(`✗ ${ou} : ${JSON.stringify(a)?.slice(0, 90)} ≠ ${JSON.stringify(b)?.slice(0, 90)}`);
  };
  for (const graine of graines) {
    const [fr, en] = await Promise.all([lancer('fr', graine), lancer('en', graine)]);
    for (const r of [fr, en]) { delete r.monde.hash; delete r.partie.hash; }
    comparer(fr, en, `graine ${graine}`);
    console.log(`graine ${graine} : ${fr.objets} lieux, ${fr.tours} tours, jusqu'au jour ${fr.jour} ; ${textes} textes traduits, ${ecarts} écarts`);
  }
  rmSync(d, { recursive: true });
  process.exitCode = ecarts || !textes ? 1 : 0;
}
