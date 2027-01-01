/** Depuis la racine du dépôt, node tools/forez3d/frequence-batiments.mjs [nombre-de-graines].
 *  Aucun accès au serveur ni aux parties en cours. Les deux formules des nouvelles
 *  parties sont représentées par autant de cartes, avec tous leurs étages.
 */
import { build } from 'esbuild';
import { existsSync } from 'node:fs';

const nombre = Number(process.argv[2] ?? 16);
if (!Number.isSafeInteger(nombre) || nombre < 1) throw Error('Nombre de graines invalide');

// Suivre le choix du modèle par le client lui-même, y compris pour les mines et les repaires.
const { outputFiles } = await build({
  stdin: {
    contents: `
      export { construireMonde, CARTE_DU_JOUR, CARTE_DE_SOIREE } from './packages/map/src/versions.ts';
      export { lieu } from './apps/client/src/carte/lieux.ts';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
});
const { construireMonde, CARTE_DU_JOUR, CARTE_DE_SOIREE, lieu } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);

const comptes = new Map();
for (const [formule, version] of [['grande', CARTE_DU_JOUR], ['soiree', CARTE_DE_SOIREE]]) {
  for (let graine = 1; graine <= nombre; graine++) {
    const monde = await construireMonde(version, graine);
    for (const objet of monde.objects) {
      if (objet.kind === 'ville' || objet.kind === 'village') continue;
      // Une seule occurrence par site. Le stock, les croix et autres accessoires ne comptent pas.
      const nom = lieu(objet, 'granit').pieces[0]?.m;
      // Périmètre du document 35, hors oratoire qui possède déjà son propre volume.
      if (!nom || !existsSync(`apps/client/public/modeles/refonte/bati/${nom}.bin`)) continue;
      const ligne = comptes.get(nom) ?? { nom, grande: 0, soiree: 0, total: 0 };
      ligne[formule]++;
      ligne.total++;
      comptes.set(nom, ligne);
    }
  }
}
const classement = [...comptes.values()].sort((a, b) => b.total - a.total || a.nom.localeCompare(b.nom));
console.table(classement);
const somme = (lignes) => lignes.reduce((s, l) => s + l.total, 0);
console.log(somme(classement.slice(0, 10)), 'lieux sur', somme(classement), 'pour', 2 * nombre, 'cartes');
