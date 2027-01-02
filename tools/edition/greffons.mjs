/**
 * Les deux branchements de l'édition anglaise : Vite pour l'écran, esbuild pour le serveur.
 * Rien ici ne tourne pour le jeu de la famille : les constructions n'appellent ce fichier que si EDITION=publique.
 */
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { RACINE, chercher, lireDictionnaire, parcourir, remplacer, retoucher, vu } from './traduire.mjs';
import { RETOUCHES } from './en/retouches.mjs';
import { HORS, SOURCES } from './extraire.mjs';

export const PUBLIQUE = process.env.EDITION === 'publique';

/** Un traducteur à état : il compte ce qui manque, et refuse une retouche qui ne trouve plus son texte. */
export function traducteur({ strict = true } = {}) {
  const d = lireDictionnaire();
  const manques = [];
  const concerne = (id) => {
    const f = relative(RACINE, id.split('?')[0]);
    return /\.tsx?$/.test(f) && SOURCES.some((s) => f.startsWith(s + '/')) && !HORS.test(f) ? f : null;
  };
  return {
    concerne,
    passer(code, id) {
      const f = concerne(id);
      if (!f) {
        /* hors traduction, mais pas hors du paquet : secours, anciens portraits */
        const g = relative(RACINE, id.split('?')[0]);
        return /\.tsx?$/.test(g) && RETOUCHES[g] ? remplacer(code, g) : null;
      }
      const { code: s, anglais } = retoucher(code, f);
      const r = parcourir(s, f, (m) => {
        if (m.sorte === 'accord') return true;
        if (anglais.has(m.cle)) return undefined;
        const t = chercher(d, m, f);
        if (t === undefined && vu(m)) manques.push(`${f}:${m.src.getLineAndCharacterOfPosition(m.n.getStart(m.src)).line + 1} ${m.cle.slice(0, 120)}`);
        return t === undefined || t === m.cle ? undefined : t;
      });
      return r.change || s !== code ? r.code : null;
    },
    finir() {
      if (manques.length && strict) throw new Error(`[edition] ${manques.length} phrases sans traduction :\n${manques.slice(0, 40).join('\n')}`);
      if (manques.length) console.warn(`[edition] ${manques.length} phrases encore en français`);
    },
  };
}
const strict = process.env.EDITION_SOUPLE !== '1';

/** Ce que Vite copie tel quel et qui parle français, ou montre la famille : réécrit, ou retiré de la construction publique. */
const RECOPIES = ['manifest.webmanifest', 'sw.js'];
export const DE_FAMILLE = ['img/manifeste.json', 'img/LISEZ-MOI.md', 'img/teaser/partage.jpg'];
/** Les images de « Lords of Forez », aux mêmes chemins que celles qu'elles remplacent (images/images.mjs). */
export const IMAGES = join(RACINE, 'apps/client/public-publique');

export function editionVite() {
  const t = traducteur({ strict });
  return {
    name: 'edition',
    enforce: 'pre',
    transform(code, id) {
      if (id.split('?')[0].endsWith('/client/src/ui/style.css')) return { code: remplacer(code, 'apps/client/src/ui/style.css'), map: null };
      /* après la feuille commune : à force égale, c'est la dernière qui parle */
      if (id.endsWith('/client/src/main.tsx')) code = code.replace("import './ui/style.css';", (l) => `${l}\nimport './edition/edition.css';`);
      const s = t.passer(code, id) ?? (id.endsWith('/client/src/main.tsx') ? code : null);
      return s === null ? null : { code: s, map: null };
    },
    transformIndexHtml: { order: 'pre', handler: (html) => remplacer(html, 'apps/client/index.html').replace(/[ \t]*<!--[^]*?-->\n?/g, '') },
    buildEnd(e) {
      if (!e) t.finir();
    },
    /* en développement, l'image publique passe devant celle de la famille */
    configureServer(s) {
      s.middlewares.use((q, r, suite) => {
        const f = join(IMAGES, decodeURIComponent(q.url.split('?')[0]));
        if (!f.startsWith(IMAGES) || !/\.(?:webp|jpg)$/.test(f) || !existsSync(f)) return suite();
        r.setHeader('content-type', f.endsWith('jpg') ? 'image/jpeg' : 'image/webp');
        r.end(readFileSync(f));
      });
    },
    writeBundle(o) {
      if (!existsSync(join(o.dir, 'sw.js'))) return; // l'ouvrier de l'ordinateur a sa propre sortie
      cpSync(IMAGES, o.dir, { recursive: true });
      for (const f of RECOPIES) writeFileSync(join(o.dir, f), remplacer(readFileSync(join(o.dir, f), 'utf8'), `apps/client/public/${f}`));
      for (const f of DE_FAMILLE) {
        if (!existsSync(join(o.dir, f))) throw new Error(`[edition] ${f} : image de famille introuvable, a-t-elle changé de nom ?`);
        rmSync(join(o.dir, f));
      }
    },
  };
}
/* ce que « Play » ira chercher : demandé dès la page, et non une fois le reste du code lu */
const DU_SIEGE = ['combat/scene.ts', 'state/siege.ts', 'edition/avance-siege.ts', 'rendu/refonte/interprete.ts', 'audio/index.ts'];
export function devancerLeCode() {
  return {
    name: 'edition-devancer',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle = {} }) {
        const lots = Object.values(bundle).filter((l) => l.type === 'chunk');
        const voulus = new Set();
        const avec = (l) => { if (l && !voulus.has(l.fileName)) { voulus.add(l.fileName); for (const i of l.imports) avec(bundle[i]); } };
        for (const f of DU_SIEGE) {
          const l = lots.find((x) => x.moduleIds.some((m) => m.split('?')[0].endsWith(`/client/src/${f}`)));
          if (!l) throw new Error(`[edition] ${f} : introuvable, le siège ne serait plus devancé`);
          avec(l);
        }
        return [...voulus].filter((f) => !html.includes(f)).map((f) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `/${f}` }, injectTo: 'head' }));
      },
    },
  };
}
export function editionEsbuild(o = { strict }) {
  const t = traducteur(o);
  return { name: 'edition', setup(b) {
    b.onLoad({ filter: /\.tsx?$/ }, (a) => {
      const s = t.passer(readFileSync(a.path, 'utf8'), a.path);
      return s === null ? undefined : { contents: s, loader: /x$/.test(a.path) ? 'tsx' : 'ts' };
    });
    b.onEnd((r) => { if (!r.errors.length) t.finir(); });
  } };
}
