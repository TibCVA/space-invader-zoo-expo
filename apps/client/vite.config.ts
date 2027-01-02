import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync } from 'node:zlib';
// @ts-expect-error — un module JavaScript, sans déclaration
import { IMAGES, PUBLIQUE } from '../../tools/edition/drapeau.mjs';

/* la traduction n'est lue que pour l'édition publique : une faute dedans n'arrête pas la construction de la famille */
const { devancerLeCode, editionVite } = PUBLIQUE ? await import(new URL('../../tools/edition/greffons.mjs', import.meta.url).href) : ({} as Record<string, () => unknown>);

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/**
 * Chaque dessin, texture, modèle ou bruitage porte dans son adresse l'empreinte
 * de son dossier : `/img/carte/x.webp` devient `/f/1a2b3c4d/img/carte/x.webp`.
 * Le téléphone peut alors tout garder un an ; une retouche change l'empreinte,
 * donc l'adresse. Le serveur retire l'empreinte avant de chercher le fichier.
 * Seul le code du client est concerné : les adresses écrites par le moteur
 * entrent dans les parties sauvegardées et ne doivent pas bouger.
 */
function empreintes(): Plugin {
  const vues = new Map<string, string>();
  const empreinte = (dossier: string): string => {
    let e = vues.get(dossier);
    if (!e) {
      const h = createHash('sha256');
      const racine = join(r('./public'), dossier);
      // Les variantes sont déjà signées sous /modeles/refonte/. Garder
      // l'empreinte des modèles habituels indépendante de cet atelier.
      const variantes = join(racine, 'refonte') + sep;
      for (const f of readdirSync(racine, { recursive: true, withFileTypes: true }).filter((x) => x.isFile()).map((x) => join(x.parentPath, x.name)).sort()) {
        if (dossier === 'modeles' && f.startsWith(variantes)) continue;
        h.update(f.slice(racine.length)).update(readFileSync(f));
      }
      /* l'édition publique a ses propres images : les corriger doit changer leur adresse */
      const aElle = join(IMAGES, dossier);
      if (PUBLIQUE && existsSync(aElle)) for (const f of readdirSync(aElle, { recursive: true, withFileTypes: true }).filter((x) => x.isFile()).map((x) => join(x.parentPath, x.name)).sort()) h.update(f.slice(aElle.length)).update(readFileSync(f));
      vues.set(dossier, (e = h.digest('hex').slice(0, 8)));
    }
    return e;
  };
  return {
    name: 'empreintes',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      if (!id.startsWith(r('./src/')) || !/\.(tsx?|css)$/.test(id)) return null;
      const signe = code.replace(/(['"`(])\/((?:img|tex|modeles|son)(?:\/[\w-]+)*)\//g, (_, avant: string, dossier: string) => `${avant}/f/${empreinte(dossier)}/${dossier}/`);
      return signe === code ? null : { code: signe, map: null };
    },
    configurePreviewServer(s) {
      s.middlewares.use((q, _, suite) => {
        q.url = q.url?.replace(/^\/f\/[0-9a-f]{8}\//, '/');
        suite();
      });
    },
    /* le serveur n'accorde un an de garde qu'aux empreintes de cette construction */
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'empreintes.json', source: JSON.stringify([...vues.values()]) });
    },
  };
}

/** Le code est serré au maximum une fois pour toutes, plutôt qu'à la hâte à chaque visite. */
function serrer(): Plugin {
  return {
    name: 'serrer',
    apply: 'build',
    writeBundle(o, lot) {
      for (const f of Object.keys(lot)) if (/\.(js|css)$/.test(f)) writeFileSync(join(o.dir!, `${f}.br`), brotliCompressSync(readFileSync(join(o.dir!, f))));
    },
  };
}

export default defineConfig({
  /* EDITION=publique : « Lords of Forez », en anglais, à part. Sans ce réglage, rien ne change. */
  plugins: [...(PUBLIQUE ? [editionVite() as Plugin, devancerLeCode() as Plugin] : []), react(), empreintes(), serrer()],
  /* l'ordinateur réfléchit dans un fichier à part : il doit écrire ses nouvelles dans la même langue que l'écran */
  ...(PUBLIQUE ? { worker: { plugins: () => [editionVite() as Plugin] } } : {}),
  define: { 'import.meta.env.VITE_EDITION': JSON.stringify(PUBLIQUE ? 'publique' : 'famille') },
  resolve: {
    alias: {
      '@auvergne/engine/combat/units': r('../../packages/engine/src/combat/units.ts'),
      '@auvergne/engine': r('../../packages/engine/src/index.ts'),
      '@auvergne/game': r('../../packages/game/src/index.ts'),
      '@auvergne/content': r('../../packages/content/src/index.ts'),
      '@auvergne/map/versions': r('../../packages/map/src/versions.ts'),
      '@auvergne/map/grande/index': r('../../packages/map/src/grande/index.ts'),
      '@auvergne/map': r('../../packages/map/src/index.ts'),
      '@auvergne/bots': r('../../packages/bots/src/index.ts'),
      '@auvergne/protocol': r('../../packages/protocol/src/index.ts'),
      '@auvergne/ui': r('../../packages/ui/src/index.ts'),
      '@': r('./src'),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: ['es2022', 'safari16.4'],
    sourcemap: false,
    chunkSizeWarningLimit: 2400,
    rollupOptions: {
      output: {
        codeSplitting: {
          groups: [
            // Laisser les lecteurs de l'atelier avec leur import dynamique.
            { name: 'three', test: /node_modules[\\/]three[\\/](?!examples[\\/]jsm[\\/]loaders[\\/])/ },
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
          ],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://127.0.0.1:8080', changeOrigin: true },
    },
  },
});
