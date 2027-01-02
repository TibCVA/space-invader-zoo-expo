/**
 * L'édition anglaise, fabriquée à la compilation.
 *
 * Les sources restent en français et ne bougent jamais : des parties en cours portent leurs phrases dans leur
 * empreinte. Ici, on lit chaque fichier en arbre, on y trouve ce que le joueur lira (chaînes, gabarits à trous,
 * textes JSX), et on le remplace par l'anglais du dictionnaire avant que Vite ou esbuild ne s'en servent.
 *
 * Une clef est la phrase française, ses trous numérotés : « {0} frappe {1} ». Un trou peut changer de place en
 * anglais, ou disparaître ; il ne peut pas apparaître. Un mot seul en minuscules est ambigu (« tour » est aussi un
 * identifiant) : sa clef porte son contexte, « tour@pluriel ».
 */
import ts from 'typescript';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { RETOUCHES } from './en/retouches.mjs';

export const RACINE = fileURLToPath(new URL('../../', import.meta.url));

/* ───────────────────────── Ce qui n'est jamais du texte ───────────────────────── */

const ATTRIBUTS_MUETS = /^(?:className|id|key|type|role|href|src|srcSet|style|d|viewBox|fill|stroke|transform|rel|target|method|action|autoComplete|inputMode|xmlns|points|offset|gradientUnits|gradientTransform|clipPath|mask|filter|textAnchor|dominantBaseline|fontFamily|fontSize|fontWeight|strokeLinecap|strokeLinejoin|strokeDasharray|data-[\w-]+|aria-(?:hidden|live|pressed|selected|controls|labelledby|describedby|expanded|current|haspopup|modal)|dir|lang|icone|icon|ton|classe|htmlFor|taille|genre|sorte|as|loading|decoding|preserveAspectRatio|result|in|in2|mode|operator|values|stdDeviation|patternUnits|markerEnd)$/;
const APPELS_MUETS = /^(?:querySelector|querySelectorAll|closest|matches|addEventListener|removeEventListener|getElementById|getPropertyValue|setProperty|createElement|createElementNS|getContext|getItem|setItem|removeItem|require|import|getAttribute|hasAttribute|removeAttribute|toggleAttribute|postMessage|dispatchEvent|getExtension|getUniformLocation|sonner|emit|on|once|off|fetch|query|exec|warn|info|debug|error|log|assert|charger|dispatch|localeCompare|getLogger|setAttribute|now|mark|measure)$/;
const PROPRIETES_MUETTES = /^(?:className|cssText|innerHTML|font|fillStyle|strokeStyle|textAlign|textBaseline|globalCompositeOperation|cursor|transform|background|backgroundImage|filter|animation|transition|mixBlendMode|id|kind|type|cle|clef|key|code|vertexShader|fragmentShader|image|img|src|url|href|asset|icon|icone|son|fichier|classe|couleur|color|ton|display|position|width|height|inset|creature|hero|faction|terrain|slot|art|modele|motif|cls)$/;
const TECHNIQUE = /^(?:[./#@]|https?:|data:|blob:|wss?:|application\/|image\/|text\/|audio\/|var\(|rgba?\(|hsla?\(|calc\(|linear-|radial-|url\()|(?:void main|gl_|uniform |varying |attribute |#include|precision (?:high|medium|low)p|\bvec[234]\b|\bfloat\b|SELECT |INSERT |UPDATE |CREATE |DELETE |ALTER |<svg|<path|<\/|translate\(|scale\(|rotate\(|\bsolid #|\d(?:px|em|rem|vh|vw|ms|deg)\b|sans-serif|serif$)/;

/** Un bouton retrouvé par son nom affiché : le sélecteur se traduit comme l'étiquette. */
export const SELECTEUR = /\[aria-label(?:[*^$]?)="([^"{}]*)"\]/g;

/** Les appels et propriétés dont un mot seul, même en minuscules, se lit à l'écran. */
const MOT_VU = /^(?:formatCost|formatMissing|describeDelta|conjunction|NUMBER_WORDS_M|statLabel|weatherLabel|charterLabel|short|chiffres|quand|faits|jsx|trou|pluriel|plural|pluralize|unitVerb|unitEst|unitEtre|one|many|namePlural|label|labels|title|alt|aria-label|placeholder|epithet)$/;

/** Le contexte d'un mot : l'appel, la propriété ou l'attribut qui le porte. */
function contexte(n) {
  for (let p = n.parent, e = n; p; e = p, p = p.parent) {
    if (ts.isConditionalExpression(p) || ts.isParenthesizedExpression(p) || ts.isBinaryExpression(p) && /^(?:\|\||&&|\?\?|\+)$/.test(p.operatorToken.getText()) || ts.isArrayLiteralExpression(p) || ts.isAsExpression(p) || ts.isSatisfiesExpression(p) || ts.isNonNullExpression(p)) continue;
    if (ts.isTemplateSpan(p)) return 'trou';
    if (ts.isJsxExpression(p)) {
      if (ts.isJsxAttribute(p.parent)) return p.parent.name.getText();
      return 'jsx';
    }
    if (ts.isJsxAttribute(p)) return p.name.getText();
    if (ts.isCallExpression(p) || ts.isNewExpression(p)) return p.expression === e ? '' : (ts.isPropertyAccessExpression(p.expression) ? p.expression.name.text : ts.isIdentifier(p.expression) ? p.expression.text : 'appel');
    if (ts.isPropertyAssignment(p)) return p.name === e ? 'clef' : p.name.getText().replace(/['"]/g, '');
    if (ts.isPropertyDeclaration(p) || ts.isVariableDeclaration(p) || ts.isParameter(p) || ts.isBindingElement(p)) return ts.isIdentifier(p.name) ? p.name.text : 'motif';
    if (ts.isBinaryExpression(p)) {
      const op = p.operatorToken.getText();
      if (op === '=' && p.right === e) return ts.isPropertyAccessExpression(p.left) ? p.left.name.text : ts.isIdentifier(p.left) ? p.left.text : 'affectation';
      return 'egal';
    }
    if (ts.isReturnStatement(p) || ts.isArrowFunction(p)) {
      for (let f = p; f; f = f.parent) if (ts.isFunctionDeclaration(f) || ts.isMethodDeclaration(f)) return f.name?.getText() ?? 'rend';
        else if (ts.isVariableDeclaration(f) && ts.isIdentifier(f.name)) return f.name.text;
        else if (ts.isPropertyAssignment(f)) return f.name.getText().replace(/['"]/g, '');
      return 'rend';
    }
    if (ts.isCaseClause(p)) return 'egal';
    if (ts.isElementAccessExpression(p)) return 'indice';
    return ts.SyntaxKind[p.kind];
  }
  return '';
}

/** Un morceau d'arbre que personne ne lira : on n'y entre pas. */
function muet(n) {
  if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n) || ts.isImportTypeNode(n) || ts.isLiteralTypeNode(n) || ts.isExternalModuleReference(n) || ts.isTypeAliasDeclaration(n) || ts.isInterfaceDeclaration(n) || ts.isTypeLiteralNode(n)) return true;
  if (ts.isJsxAttribute(n)) return ATTRIBUTS_MUETS.test(n.name.getText());
  if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword) return true;
  if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && /^(?:console|classList|performance|JSON|document|localStorage|sessionStorage|crypto)$/.test(n.expression.expression.getText().split('.').pop())) return true;
  if (ts.isTaggedTemplateExpression(n)) return true;
  return false;
}
/** Dans un appel muet, les arguments directs sont techniques, mais pas ce qu'une fonction passée en argument contient. */
const direct = (n) => {
  for (let p = n.parent, e = n; p; e = p, p = p.parent) {
    if (ts.isArrowFunction(p) || ts.isFunctionExpression(p) || ts.isJsxExpression(p)) return false;
    if (ts.isCallExpression(p) && p.expression !== e) {
      const q = ts.isPropertyAccessExpression(p.expression) ? p.expression.name.text : p.expression.getText();
      return APPELS_MUETS.test(q);
    }
    if (ts.isStatement(p) || ts.isPropertyAssignment(p)) return false;
  }
  return false;
};

/** Un mot seul dont la place dit qu'il se lit : il lui faut sa traduction, comme à une phrase. */
export const vu = (m) => m.sorte === 'phrase' || m.sorte === 'mot' && (MOT_VU.test(m.ctx) || /^\s|\s$/.test(m.cle)) || m.sorte === 'miette' && /[«»]/.test(m.cle);

/** « {0} : {1} », « {0} % » : rien à traduire, mais l'anglais colle sa ponctuation au mot. */
const ESPACEE = /[ \u00a0\u202f](?=[:;!?%](?:[\s{.,)]|$))/g;
const LETTRES = /\p{L}{2,}/u;
/** 'phrase' : se lit à coup sûr. 'mot' : se lit peut-être. null : technique. */
export function sorte(texte, n) {
  const nu = texte.replace(/\{\d+\}/g, ' ');
  const sec = !/[\p{L}«»]/u.test(nu);
  if (sec && texte.search(ESPACEE) < 0 || TECHNIQUE.test(texte)) return null;
  const c = contexte(n);
  /* une clef d'objet entre guillemets suit le nom qu'elle range : « 'Arbalétriers des Farges': … » */
  const clef = ts.isPropertyAssignment(n.parent) && n.parent.name === n;
  if (!clef && (PROPRIETES_MUETTES.test(c) || direct(n))) return null;
  if (sec) return 'ponctuation';
  if (!LETTRES.test(nu) && !/[À-ÿ]/.test(nu)) return 'miette';
  /* des classes, des identifiants composés, des clefs : pas d'accent, pas de majuscule, pas de ponctuation de phrase */
  if (/^[a-z0-9_:.\-/{}|,>()[\]=*%+#&?;]+$/i.test(texte) && /[_:/\-.=]|[a-z][A-Z]|\d/.test(nu.trim()) && !/^\p{Lu}\p{Ll}+(?:-\p{Lu}?\p{Ll}+)*[.!?]?$/u.test(nu.trim()) && !/^\{\d+\}[.,]? /.test(texte)) return null;
  if (/[À-ÿœŒ’«»…]/.test(nu) || /^\s*\p{Lu}\p{Ll}/u.test(nu) || /\p{L}[\s\u00a0]+\p{L}/u.test(nu) || /\{\d+\}/.test(texte)) return 'phrase';
  return 'mot';
}

/* ───────────────────────── Les messages ───────────────────────── */

/** Les blancs d'un texte JSX, comme React les compte. */
export function texteJsx(t) {
  const l = t.split(/\r\n|\n|\r/);
  let dernier = 0;
  l.forEach((x, i) => /[^ \t]/.test(x) && (dernier = i));
  let o = '';
  l.forEach((x, i) => {
    let s = x.replace(/\t/g, ' ');
    if (i) s = s.replace(/^ +/, '');
    if (i < l.length - 1) s = s.replace(/ +$/, '');
    if (s) o += s + (i < dernier ? ' ' : '');
  });
  return o;
}
const ENTITES = { nbsp: '\u00a0', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", hellip: '…', rsquo: '’', laquo: '«', raquo: '»', times: '×', middot: '·' };
const entites = (t) => t.replace(/&(\w+);/g, (x, n) => ENTITES[n] ?? x);

/** Les enfants d'un élément JSX, réunis en une seule phrase à trous. */
function messageJsx(n) {
  const trous = [];
  let cle = '';
  let lu = false;
  for (const k of n.children) {
    if (ts.isJsxText(k)) {
      const t = entites(texteJsx(k.text));
      cle += t;
      if (/[\p{L}«»]/u.test(t) || /[ \u00a0\u202f][:;!?%]/.test(t)) lu = true;
    } else if (ts.isJsxExpression(k) && !k.expression) continue;
    else if (ts.isJsxExpression(k) && ts.isStringLiteralLike(k.expression) && !/\p{L}/u.test(k.expression.text)) cle += k.expression.text;
    else cle += `{${trous.push(k) - 1}}`;
  }
  return lu ? { cle, trous } : null;
}
const messageGabarit = (n) => ({ cle: n.head.text + n.templateSpans.map((s, i) => `{${i}}${s.literal.text}`).join(''), trous: n.templateSpans.map((s) => s.expression) });

/**
 * Parcourt un fichier et rend tous ses messages : { cle, sorte, ctx, n, trous, forme }.
 * `voir(message)` peut rendre la traduction ; la source est alors réécrite.
 */
export function parcourir(code, fichier, voir) {
  const src = ts.createSourceFile(fichier, code, ts.ScriptTarget.Latest, true, /x$/.test(fichier) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  let change = false;
  const brut = (a, b) => code.slice(a, b);
  /** le texte d'un nœud, ses enfants réécrits */
  const rendre = (n) => {
    if (muet(n) && !(ts.isCallExpression(n) && n.arguments.length === 1 && ts.isStringLiteralLike(n.arguments[0]) && n.arguments[0].text.match(SELECTEUR))) return brut(n.getFullStart(), n.end);
    const garde = brut(n.getFullStart(), n.getStart(src, false));
    if ((ts.isJsxElement(n) || ts.isJsxFragment(n)) && n.children.some((k) => ts.isJsxText(k))) {
      const m = messageJsx(n);
      const s = m && sorte(m.cle, n.children[0]);
      /* ce qui est écrit entre deux balises se lit toujours, même un mot seul qui ressemble à un identifiant */
      const t = m ? voir({ ...m, sorte: s === 'ponctuation' || !/[\p{L}«»]/u.test(m.cle) ? 'ponctuation' : 'phrase', ctx: 'jsx', n, src }) : null;
      if (typeof t === 'string') {
        change = true;
        const ouvre = ts.isJsxElement(n) ? n.openingElement : n.openingFragment;
        const ferme = ts.isJsxElement(n) ? n.closingElement : n.closingFragment;
        const dedans = morceaux(t, m.trous, n, src).map((x) => (typeof x === 'string' ? `{${JSON.stringify(x)}}` : rendre(x).trim())).join('');
        return rendre(ouvre) + dedans + rendre(ferme);
      }
    }
    if (ts.isTemplateExpression(n) && !code.slice(n.pos, n.end).match(SELECTEUR)) {
      const m = messageGabarit(n);
      const s = sorte(m.cle, n);
      const t = s ? voir({ ...m, sorte: s, ctx: contexte(n), n, src }) : null;
      if (typeof t === 'string') {
        change = true;
        return `${garde}\`${morceaux(t, m.trous, n, src).map((x) => (typeof x === 'string' ? x.replace(/[\\`]|\$(?=\{)/g, '\\$&') : `\${${rendre(x)}}`)).join('')}\``;
      }
    }
    if (ts.isStringLiteralLike(n) && n.text.match(SELECTEUR) || ts.isTemplateExpression(n) && code.slice(n.pos, n.end).match(SELECTEUR)) {
      const b = ts.isTemplateExpression(n) ? brut(n.getFullStart(), n.end) : garde + JSON.stringify(n.text).replace(/\\"/g, '"');
      let fait = false;
      const r = b.replace(SELECTEUR, (x, mot) => {
        const t = voir({ cle: mot, trous: [], sorte: 'phrase', ctx: 'selecteur', n, src });
        if (typeof t !== 'string') return x;
        fait = true;
        return x.replace(`"${mot}"`, `"${t}"`);
      });
      if (fait) {
        change = true;
        return ts.isTemplateExpression(n) ? r : `${garde}\`${r.slice(garde.length + 1, -1).replace(/`/g, '\\`')}\``;
      }
      return brut(n.getFullStart(), n.end);
    }
    /* « 0 loss » : l'anglais met le pluriel à zéro, là où le français garde le singulier */
    if (ts.isConditionalExpression(n) && accordDe(n)) {
      const t = voir({ cle: '', trous: [], sorte: 'accord', ctx: '', n, src });
      if (t === true) {
        change = true;
        return `${brut(n.getFullStart(), n.condition.operatorToken.getFullStart())} !== 1${brut(n.condition.end, n.whenTrue.getFullStart())}${rendre(n.whenTrue)}${brut(n.whenTrue.end, n.whenFalse.getFullStart())}${rendre(n.whenFalse)}`;
      }
    }
    if (ts.isStringLiteralLike(n)) {
      const s = sorte(n.text, n);
      const t = s ? voir({ cle: n.text, trous: [], sorte: s, ctx: contexte(n), n, src }) : null;
      if (typeof t === 'string') {
        change = true;
        return garde + (ts.isJsxAttribute(n.parent) ? `{${JSON.stringify(t)}}` : JSON.stringify(t));
      }
      return brut(n.getFullStart(), n.end);
    }
    let o = '';
    let ici = n.getFullStart();
    ts.forEachChild(n, (k) => {
      o += brut(ici, k.getFullStart()) + rendre(k);
      ici = k.end;
    });
    return o + brut(ici, n.end);
  };
  const sortie = rendre(src);
  return { code: sortie, change };
}

/** `n > 1 ? 's' : ''`, juste après `${n}` ou dans la même phrase : un accord, et non une vraie question. */
function accordDe(n) {
  const c = n.condition;
  if (!ts.isBinaryExpression(c) || c.operatorToken.kind !== ts.SyntaxKind.GreaterThanToken || c.right.getText() !== '1') return false;
  if (![n.whenTrue, n.whenFalse].every((x) => ts.isStringLiteralLike(x) && !/\s/.test(x.text.trim()))) return false;
  const q = c.left.getText();
  const voisins = ts.isTemplateSpan(n.parent) ? n.parent.parent.templateSpans.map((s) => s.expression) : ts.isJsxExpression(n.parent) && n.parent.parent.children ? n.parent.parent.children.filter((k) => ts.isJsxExpression(k) && k.expression).map((k) => k.expression) : [];
  return voisins.some((v) => v !== n && (v.getText() === q || ts.isCallExpression(v) && v.arguments.some((a) => a.getText() === q)));
}

/** « {1} hits {0} » → ['', trou 1, ' hits ', trou 0]. */
function morceaux(t, trous, n, src) {
  const o = [];
  let ici = 0;
  for (const m of t.matchAll(/\{(\d+)\}/g)) {
    if (m.index > ici) o.push(t.slice(ici, m.index));
    const x = trous[Number(m[1])];
    if (!x) throw new Error(`${src.fileName} : le trou {${m[1]}} n'existe pas dans « ${t} »`);
    o.push(x);
    ici = m.index + m[0].length;
  }
  if (ici < t.length) o.push(t.slice(ici));
  return o;
}

/* ───────────────────────── Le dictionnaire ───────────────────────── */

/** Tous les dictionnaires d'une langue réunis. Une clef peut viser un seul fichier : « menus.tsx::Jouer ». */
export function lireDictionnaire(langue = 'en') {
  const d = new Map();
  const la = new URL(`./${langue}/`, import.meta.url);
  for (const f of readdirSync(la).filter((x) => x.endsWith('.json')).sort()) for (const [k, v] of Object.entries(JSON.parse(readFileSync(new URL(f, la), 'utf8')))) d.set(k, v);
  return d;
}
/** La traduction d'un message : pour ce fichier d'abord, pour ce contexte ensuite, partout enfin. */
export function chercher(d, m, fichier) {
  if (m.sorte === 'ponctuation') return m.cle.replace(ESPACEE, '');
  const f = fichier.split('/').pop();
  for (const k of [`${f}::${m.cle}@${m.ctx}`, `${f}::${m.cle}`, `${m.cle}@${m.ctx}`, ...(m.sorte === 'phrase' || m.cle.length > 1 && m.sorte === 'miette' ? [m.cle] : [])]) if (d.has(k)) return d.get(k);
  return undefined;
}

/* ───────────────────────── Les retouches de grammaire ───────────────────────── */

/** Chaque texte de la liste remplacé, à condition de s'y trouver une fois et une seule. Sert aussi à la page et au facteur des rappels. */
export function remplacer(code, f) {
  let s = code;
  for (const [avant, apres] of RETOUCHES[f] ?? []) {
    if (s.split(avant).length !== 2) throw new Error(`[edition] ${f} : la retouche ne trouve pas une fois et une seule « ${avant.slice(0, 90)} »`);
    s = s.replace(avant, () => apres);
  }
  return s;
}

/** Le code retouché, et ses phrases venues des retouches : elles sont déjà en anglais, on ne les cherche pas. */
export function retoucher(code, f) {
  const l = RETOUCHES[f];
  if (!l) return { code, anglais: new Set() };
  const cles = (c) => {
    const o = new Set();
    parcourir(c, f, (m) => void o.add(m.cle));
    return o;
  };
  const s = remplacer(code, f);
  const avant = cles(code);
  return { code: s, anglais: new Set([...cles(s)].filter((c) => !avant.has(c))) };
}
