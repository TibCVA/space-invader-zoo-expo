/**
 * node tools/edition/croiser.mjs — ce que le mode strict ne voit pas :
 * 1. une même phrase courte rendue par deux anglais différents selon le fichier ;
 * 2. un bouton cherché par son nom affiché, et dont le nom anglais n'existe nulle part ;
 * 3. un texte que du code retrouve à l'intérieur d'un autre, et qui n'y est plus ;
 * 4. un mot du français ou de la famille resté dans l'anglais ;
 * 5. une expression régulière qui ne reconnaît plus les phrases anglaises dont elle reconnaissait le français.
 */
import { chercher, lireDictionnaire } from './traduire.mjs';
import { RETOUCHES } from './en/retouches.mjs';
import { tout } from './extraire.mjs';

const d = lireDictionnaire();
const l = tout().map((m) => ({ ...m, en: chercher(d, m, m.fichier), de: `${m.fichier.slice(m.fichier.lastIndexOf('/') + 1)}:${m.ligne}` })).filter((m) => m.en !== undefined);
let n = 0;
const dire = (t, x) => { n += x.length; console.log(`${t}${x.length ? `\n  ${x.join('\n  ')}` : ' : rien'}\n`); };

/* des écarts voulus : le contexte n'est pas le même */
const VOULUS = new Set(['{0} sur {1}', 'apparaît', 'de {0}', 'la cité', 'Passer', 'Prendre', 'Rejoindre', 'Expert', 'Trésor', 'Se battre', 'C’est bon', 'une soirée', 'Entrave', 'À visiter', 'À prendre', 'Équipement impossible.', 'Les Salles', 'Oratoire']);
const par = new Map();
for (const m of l) if (m.sorte === 'phrase' && !VOULUS.has(m.cle)) {
  const v = par.get(m.cle) ?? par.set(m.cle, new Map()).get(m.cle);
  v.set(m.en, [...(v.get(m.en) ?? []), m.de]);
}
dire('1. Deux anglais pour un français', [...par].filter(([, v]) => v.size > 1).map(([k, v]) => `${k} → ${[...v].map(([e, f]) => `${e} (${[...new Set(f)].join(', ')})`).join(' | ')}`));

const boutons = new Set(l.filter((m) => m.ctx !== 'selecteur').map((m) => m.en));
dire('2. Sélecteurs sans bouton', [...new Set(l.filter((m) => m.ctx === 'selecteur' && !boutons.has(m.en)).map((m) => `${m.cle} → ${m.en}`))]);

const lieux = l.filter((m) => m.fichier.endsWith('content/src/anecdotes.ts') && m.ctx === 'lieux');
const noms = l.filter((m) => m.fichier.startsWith('packages/map/') || m.fichier.endsWith('villages.ts'));
dire('3. Anecdotes dont le lieu ne se retrouve plus', [...new Set(lieux.flatMap((a) => noms.filter((n) => n.cle.length < 40 && n.cle.includes(a.cle) && !n.en.includes(a.en)).map((n) => `${a.cle} → ${a.en}, mais ${n.cle} → ${n.en}`)))]);

/* les vrais lieux-dits de la grande carte gardent leur nom */
const LIEU = /lieux-dits\.ts/;
const RESTE = /\b(?:Paul|Thibaut|Lo[iï]c|Matthieu|Mathieu|Clotilde|Caroline|Anastasia|Mathilde|Agathe|Roxane|Alice|Mimi|Lilette|cousine?s?|Comtes|ordinateur|WhatsApp|écus|avec|votre|vous|dans|pour|jours?|une|les|des)\b/iu;
dire('4. Français ou famille', [...new Set(l.filter((m) => !LIEU.test(m.de) && RESTE.test(m.en.replace(/\b(?:Les|Faye des|Lit de la|Sous les) \p{Lu}/gu, '').replace(/\{\w+\}/g, '')) && m.en !== m.cle).map((m) => `${m.de} ${m.en.slice(0, 160)}`))]);

/* `/…/` au début d'une retouche, des deux côtés : la même question, posée au français puis à l'anglais */
const MOTIF = /\/((?:\\.|\[(?:\\.|[^\]])*\]|[^/\\\n[])+)\/([iu]*)(?=[.,)])/;
/** où vivent les phrases que ces motifs lisent */
const LUS = { 'apps/client/src/combat/scene.ts': /engine\/src\/combat\//, 'apps/client/src/logique/combat.ts': /engine\/src\/combat\//, 'apps/client/src/carte/lieux.ts': /packages\/map\//, 'apps/client/src/jeu/recits.ts': /packages\/map\// };
/* relus un à un : ces phrases n'arrivent jamais devant le motif, ou l'écart est sans effet */
const ADMIS = /^(?:On compte|Ce n’est que son reflet|reste(?:nt)?$|La catapulte fait mouche|Élan$|Votre héros a pris la fuite|lance(?:nt)?$|Le héros lance|La cible ne peut pas riposter|En terrain|Le venin gagne|segment|jouées|le mur|Un mur de braises)/;
const plein = (s) => s.replace(/\{\d+\}/g, '12');
dire('5. Motifs qui ne lisent plus la même chose', Object.entries(LUS).flatMap(([f, ou]) => RETOUCHES[f].flatMap(([a, b]) => {
  const [fr, en] = [MOTIF.exec(a), MOTIF.exec(b)];
  if (!fr || !en) return [];
  const [x, y] = [new RegExp(fr[1], fr[2]), new RegExp(en[1], en[2])];
  /* les lignes du journal ont un trou ou sont des bouts de phrase ; le reste ne passe jamais par là */
  const vus = l.filter((m) => ou.test(m.fichier) && !m.fichier.endsWith('creatures.ts') && (m.trous.length || !/[.!]$/.test(m.cle)));
  const ecarts = vus.filter((m) => !ADMIS.test(m.cle) && x.test(plein(m.cle)) !== y.test(plein(m.en))).map((m) => `${fr[0]} ≠ ${en[0]} — ${m.de} « ${m.cle.slice(0, 90)} » → “${m.en.slice(0, 90)}”`);
  return ecarts;
})));
process.exitCode = n ? 1 : 0;
