/**
 * Les rares bouts de code où la grammaire française est une règle, pas une phrase : pluriels, articles, élisions.
 * Fichier → [texte exact du code, ce qui le remplace dans l'édition anglaise]. Chaque texte doit s'y trouver une seule
 * fois : si le code d'origine bouge, la fabrication s'arrête et le dit.
 */
/** les quatre qualités d'un héros, à l'endroit d'un `${…}` du code */
const STATS = "${({ vaillance: 'Attack', garde: 'Defense', mystique: 'Power', savoir: 'Knowledge' } as Record<string, string>)";
const TEINTES = "${({ grenat: 'garnet', azur: 'azure', sinople: 'green' } as Record<string, string>)";

export const RETOUCHES = {
  /* ── nombres, dates, pluriels : « 0 days », « 1 day », « 1,500 » ── */
  'apps/client/src/screens/format.ts': [
    ["new Intl.NumberFormat('fr-FR')", "new Intl.NumberFormat('en-US')"],
    ["d.toLocaleString('fr-FR', {", "d.toLocaleString('en-US', {"],
    ['${Math.abs(n) > 1 ? plurielMot : singulier}', '${Math.abs(n) === 1 ? singulier : plurielMot}'],
    ['${Math.abs(ecart)}${FINE}%`', '${Math.abs(ecart)}%`'],
    ["export const FINE = ' ';", "export const FINE = '';"],
  ],
  'packages/ui/src/components/resource-bar.tsx': [["new Intl.NumberFormat('fr-FR')", "new Intl.NumberFormat('en-US')"]],
  'apps/client/src/state/store.ts': [["new Intl.ListFormat('fr')", "new Intl.ListFormat('en')"]],
  'apps/client/src/landing/settings.ts': [["root.lang = 'fr';", "root.lang = 'en';"]],
  'apps/client/src/online/rappels.ts': [["lang: 'fr',", "lang: 'en',"], ["icon: '/img/teaser/partage.jpg',", "icon: '/img/teaser/icone-192.png',"]],
  'apps/client/src/jeu/affiche.ts': [["[image], 'les-comtes-du-forez.jpg'", "[image], 'lords-of-forez.jpg'"], ["download: 'les-comtes-du-forez.jpg'", "download: 'lords-of-forez.jpg'"]],
  'apps/server/src/storage/index.ts': [
    ["`${mo.toLocaleString('fr-FR')} Mo`", "`${mo.toLocaleString('en-US')} MB`"],
    ["`${Math.round(bytes / 1024).toLocaleString('fr-FR')} Ko`", "`${Math.round(bytes / 1024).toLocaleString('en-US')} KB`"],
  ],
  /* le nom du champ, en français, resterait devant la phrase anglaise ; il est de toute façon dans `champs` */
  'packages/protocol/src/schemas.ts': [['const texte = chemin.length > 0 ? `${chemin} : ${issue.message}` : issue.message;', 'const texte = issue.message;']],
  'packages/protocol/src/parties.ts': [["url('Adresse de rappel illisible.')", "url('This notification address cannot be read.')"]],
  'packages/engine/src/core/util.ts': [
    ["bois: 'bois',", "bois: 'wood',"], ["granit: 'granit',", "granit: 'granite',"], ["fer: 'fer',", "fer: 'iron',"], ["sel: 'sel',", "sel: 'salt',"],
    ["chemin: 'chemin',", "chemin: 'path',"], ["prairie: 'prairie',", "prairie: 'meadow',"], ["falaise: 'falaise',", "falaise: 'cliff',"],
    ["if (parts.length === 0) return 'rien';\n  if (parts.length === 1) return parts[0];\n  return parts.slice(0, -1).join(', ') + ' et '", "if (parts.length === 0) return 'nothing';\n  if (parts.length === 1) return parts[0];\n  return parts.slice(0, -1).join(', ') + ' and '"],
    ["if (parts.length === 0) return '';\n  if (parts.length === 1) return parts[0];\n  return parts.slice(0, -1).join(', ') + ' et '", "if (parts.length === 0) return '';\n  if (parts.length === 1) return parts[0];\n  return parts.slice(0, -1).join(', ') + ' and '"],
    ['${c} ${RESOURCE_LABELS[k]}', "${String(c).replace(/\\B(?=(\\d{3})+$)/g, ',')} ${RESOURCE_LABELS[k]}"],
    ['${m.amount} ${RESOURCE_LABELS[m.key]}', "${String(m.amount).replace(/\\B(?=(\\d{3})+$)/g, ',')} ${RESOURCE_LABELS[m.key]}"],
    ["return n > 1 ? `${n} ${many}` : `${n} ${one}`;", "return n === 1 ? `${n} ${one}` : `${n} ${many}`;"],
  ],
  'packages/engine/src/core/apply.ts': [
    ['adopte la charte ${cmd.charter}.', "adopte la charte ${{ marchande: 'Merchant', militaire: 'Military', spirituelle: 'Spiritual' }[cmd.charter]}."],
    ['La gabelle passe au régime « ${cmd.policy} ».', "La gabelle passe au régime « ${{ franchise: 'Tax-free', mesure: 'Fair tax', forte: 'Heavy tax' }[cmd.policy]} »."],
    ['La calèche coûte ${HERO_RECALL_COST} écus.', "La calèche coûte ${HERO_RECALL_COST.toLocaleString('en-US')} écus."],
  ],
  'packages/engine/src/combat/abilities.ts': [["String(bp / 100).replace('.', ',')", 'String(bp / 100)']],
  'apps/client/src/jeu/arbre.tsx': [['v.autant >= 2 ? m.namePlural : m.name', "environ(v.autant) === '1' ? m.name : m.namePlural"]],
  'apps/client/src/jeu/classement.tsx': [["(n === 1 ? '1er' : `${nombre(n)}e`)", '`#${nombre(n)}`'], ["{r.compte.points > 1 ? 'points' : 'point'} au classement", "{r.compte.points !== 1 ? 'points' : 'point'} au classement"]],
  /* à égalité, dire qui l'emporte */
  'packages/engine/src/world/victory.ts': [['`À égalité avec ${playerName(state, second.player)} (${points}), et Meilleur Conquérant d’un cheveu. On en reparlera à Noël.`', '`${playerName(state, premier.player)} and ${playerName(state, second.player)} tie on ${points}, and ${playerName(state, premier.player)} takes it by a hair. A rematch seems only fair.`']],
  'packages/engine/src/combat/log.ts': [['return n > 1 ? plural_ : singular;', 'return n === 1 ? singular : plural_;']],
  'packages/engine/src/world/common.ts': [
    ['return Math.abs(n) > 1 ? `${n} ${many}` : `${n} ${one}`;', 'return Math.abs(n) === 1 ? `${n} ${one}` : `${n} ${many}`;'],
    ['${Math.abs(n) > 1 ? unit.many : unit.one}', '${Math.abs(n) === 1 ? unit.one : unit.many}'],
    ["(i === 1 ? 'une' : w)", 'w'],
    ['if (v > COMMON_TUNING.spelledOutMax) return String(v);', "if (v > COMMON_TUNING.spelledOutMax) return v.toLocaleString('en-US');"],
    ["replace(/\\B(?=(\\d{3})+$)/g, ' ')", "replace(/\\B(?=(\\d{3})+$)/g, ',')"],
  ],
  'packages/engine/src/combat/units.ts': [
    /* ni genre ni accord : « are blinded », « is blinded » */
    ["${FEMININES.test(unitDef(unit).name) ? 'e' : ''}${p ? 's' : ''}", ''],
  ],
  /* ── lieux : « in Arconsat », « of Arconsat », « the Arconsat Sawmill » ── */
  'packages/content/src/nouvelles.ts': [
    ["return nom.startsWith('Le ') ? `au ${nom.slice(3)}` : nom.startsWith('Les ') ? `aux ${nom.slice(4)}` : `à ${nom}`;", 'return `in ${nom}`;'],
    ['(/^[AEIOUYHÉÈÊÂÎÔ]/i.test(nom) ? `d’${nom}` : `de ${nom}`)', '`of ${nom}`'],
    ['(nom.startsWith(\'Le \') ? `du ${nom.slice(3)}` : nom.startsWith(\'Les \') ? `des ${nom.slice(4)}` : deNom(nom))', '`of ${nom}`'],
    ["(/^(Filon|Orpaillage)$/.test(nom) ? `un ${nom.toLowerCase()}` : /^[AEIOU]/.test(nom) ? `l’${nom}` : `${/^(Péage|Grenier|Dépôt|Filon|Rouet)/.test(nom) ? 'le' : 'la'} ${nom}`)", "(nom === 'Seam' ? 'a seam' : nom === 'Gold Panning' ? 'a gold-panning spot' : `the ${nom}`)"],
    ['`${qui} chasse ${chez} ${/^(Le|Les) /.test(quoi) ? quoi : deNom(quoi)}` : `${qui} s’empare ${deNom(quoi)}`', '`${qui} drives ${chez} out of ${quoi}` : `${qui} seizes ${quoi}`'],
  ],
  'packages/engine/src/world/objects.ts': [
    ["nom.replace(/^(Le |La |Les |L’)/, (a) => a.toLowerCase())", 'nom.replace(/^The /, (a) => a.toLowerCase())'],
    /* les identifiants internes que le français montre tels quels */
    ['function visitTenteClef(', "const teinte = (c: string): string => ({ grenat: 'garnet', azur: 'azure', sinople: 'green' } as Record<string, string>)[c] ?? c;\n\nfunction visitTenteClef("],
    ['porte déjà le laissez-passer ${couleur}.', 'porte déjà le laissez-passer ${teinte(couleur)}.'],
    ['`${couleur}. Au dépôt', '`${teinte(couleur)}. Au dépôt'],
    ['`${couleur}. Les postes', '`${teinte(couleur)}. Les postes'],
    ['Laissez-passer ${couleur}, s’il', 'Laissez-passer ${teinte(couleur)}, s’il'],
    ['laissez-passer ${couleur} à l’endroit', 'laissez-passer ${teinte(couleur)} à l’endroit'],
    ['laissez-passer ${couleur}, ou demi-tour', 'laissez-passer ${teinte(couleur)}, ou demi-tour'],
    ['le sceau ${couleur}, rend', 'le sceau ${teinte(couleur)}, rend'],
    ['+1 en ${matiere}. La pierre', `+1 en ${STATS}[matiere]}. La pierre`],
    ['+1 en ${matiere}. Certaines', `+1 en ${STATS}[matiere]}. Certaines`],
    ['paie ${String(prix)} écus et', "paie ${prix.toLocaleString('en-US')} écus et"], ['demande ${String(prix)} écus pour', "demande ${prix.toLocaleString('en-US')} écus pour"],
    ["return 'marchande';", "return 'merchant';"], ["return 'militaire';", "return 'military';"], ["return 'spirituelle';", "return 'spiritual';"],
    ['objectName(obj, "l\'oratoire")', "objectName(obj, 'the wayside shrine')"],
    ["objectName(o, 'borne')", "objectName(o, 'waystone')"],
  ],
  'packages/engine/src/world/affaires.ts': [["${dataString(obj, 'matiere') ?? 'vaillance'}", `${STATS}[dataString(obj, 'matiere') ?? 'vaillance']}`]],
  'packages/engine/src/world/artifacts.ts': [
    ["commun: 'commun',", "commun: 'common',"], ["majeur: 'majeur',", "majeur: 'major',"], ["relique: 'relique',", "relique: 'relic',"],
    ['« ${e.terrain} »', "« ${({ route: 'roads', chemin: 'paths', prairie: 'meadows', foret: 'forest', pente: 'slopes', humide: 'bogs', rocher: 'rock', eau: 'water' } as Record<string, string>)[e.terrain] ?? e.terrain} »"],
  ],
  'apps/client/src/screens/estimation.ts': [
    ['const don = String(o.data?.gift ?? T.shrineDefaultGift);', `const don = ${STATS.slice(2)}[String(o.data?.gift ?? T.shrineDefaultGift)] ?? '';`],
    ["${String(o.data?.matiere ?? 'vaillance')}", `${STATS}[String(o.data?.matiere ?? 'vaillance')]}`],
  ],
  'apps/client/src/jeu/quetes.tsx': [["{rang ? `${rang + 1}e` : '1er'}", '{`#${rang + 1}`}'], ['Saisies de la douane ${l.couleur}', `Saisies de la douane ${TEINTES}[l.couleur]}`]],
  'apps/client/src/logique/etat-en-mots.ts': [["laissez-passer ${m.nom ?? ''}.`", "laissez-passer ${({ grenat: 'garnet', azur: 'azure', sinople: 'green' } as Record<string, string>)[m.nom ?? ''] ?? ''}.`"]],
  /* ── la page, la fiche d'application et le facteur des rappels ── */
  /* ce que du code CHERCHE dans une phrase du moteur : ces mots anglais sont imposés (GLOSSAIRE.md, « Mots imposés ») */
  'apps/client/src/combat/scene.ts': [
    ['/(?:est|sont) (\\p{L}+)/u.exec(t)', '/\\b(?:is|are) ([\\p{L} ’-]+)/u.exec(t)'],
    ["replace(/^\\d+ (?:\\p{Lu}[\\p{L}'’-]*(?: (?:des?|du|de la|au|d['’]\\p{L}+))? ?)+/u, '')", "replace(/^\\d+ (?:\\p{Lu}[\\p{L}'’-]*(?: of(?: the)?)? ?)+/u, '')"],
    ['/^(Élan|Fortune !)/.test(e.text)', '/^(Second wind|Lucky)!/.test(e.text)'],
    ['/se met(tent)? en défense/.test(e.text)', '/\\bstands? guard\\./.test(e.text)'],
    ['/patiente(nt)?\\b/.test(e.text)', '/\\bwaits?\\b/.test(e.text)'],
    ['/venin/i.test(e.text)', '/venom/i.test(e.text)'],
    ['/souffle/i.test(e.text)', '/breath/i.test(e.text)'],
    ['/braises/i.test(e.text)', '/embers/i.test(e.text)'],
    ['!/lance/.test(e.text)', '!/hurl/.test(e.text)'],
    ['/tire(nt)? sur/.test(e.text)', '/\\bshoots?\\b/.test(e.text)'],
    ['/riposte(nt)? contre/.test(e.text)', '/\\bstrikes? back\\b/.test(e.text)'],
    ["/«\\s*(.+?)\\s*»/.exec(tete.text)", '/“(.+?)”/.exec(tete.text)'],
    ['/ : ([^:]+)\\.$/.exec(e.text)', '/: ([^:]+)\\.$/.exec(e.text)'],
  ],
  'apps/client/src/logique/combat.ts': [
    ['/deux fois/.test(m.label)', '/twice/.test(m.label)'],
    ["m.label.startsWith('Fortune')", "m.label.startsWith('Luck')"],
    ['/rempart/i.test(label)', '/rampart|wall/i.test(label)'],
    ['/port[ée]e/i.test(label)', '/range/i.test(label)'],
    ['/reflet/i.test(label)', '/reflection/i.test(label)'],
    ['/contre défense/i.test(label)', '/against defense/i.test(label)'],
    ['/corps à corps/i.test(label)', '/melee/i.test(label)'],
    ["replace(/ : \\d+ points?, 0 perte\\.$/, ', sans perte.')", "replace(/: \\d+ damage, 0 killed\\.$/, ', nobody killed.')"],
    ["replace(/ : \\d+ points?, /, ' : ')", "replace(/: \\d+ damage, /, ': ')"],
  ],
  'apps/client/src/jeu/nouvelles.ts': [['replace(/ \\(ordinateur\\)$/, \'\')', 'replace(/ \\(computer\\)$/, \'\')']],
  'apps/client/src/jeu/tablee.tsx': [["j.nom.endsWith('(ordinateur)')", "j.nom.endsWith('(computer)')"]],
  'apps/client/src/carte/lieux.ts': [
    ['/crypte|prieuré/i', '/crypt|priory/i'],
    ['/terrier|loups/i', '/burrow|wol(?:f|ves)/i'],
    ['/grange|écorcheurs/i', '/barn|flayer/i'],
  ],
  'apps/client/src/jeu/recits.ts': [
    ["`Laissez-passer ${couleur ?? ''}`", `\`Laissez-passer ${TEINTES}[couleur ?? ''] ?? ''}\``],
    ['/crypte|prieuré/i', '/crypt|priory/i'],
    ['/terrier|loups/i', '/burrow|wol(?:f|ves)/i'],
    ['/grange|écorcheurs/i', '/barn|flayer/i'],
  ],
  'apps/client/src/jeu/cite.tsx': [["/ (Recrutement hebdomadaire|Permet d'élever) .*$/", '/ (Weekly recruits|Lets you upgrade)\\b.*$/']],
  'apps/client/src/jeu/aventure.tsx': [
    ["replace(' sylvestre', '')", "replace('Forest e', 'E')"],
    ["p.quantite.replace(/ d[e’']$/, '')", "p.quantite.replace(/ of$/, '')"],
  ],
  'apps/client/src/jeu/combat.tsx': [["nomDOuvrage(c, mur).startsWith('la ') ? 'Elle' : 'Il'", "'It'"], ['mot="Attendre" touche="P"', 'mot="Attendre" touche="W"']],
  'apps/client/src/logique/arbre.ts': [[".toString().replace('.', ',')", '.toString()']],
  'apps/client/src/logique/didacticiel.ts': [["t.replace(/([Tt])ouchez(-l[ae]s?)?( encore)?( )?/g, (_, T: string, le?: string, encore?: string, blanc?: string) => `${T === 'T' ? 'C' : 'c'}liquez${encore ?? ''}${le ? ' dessus' : blanc && !encore ? ' sur' : ''}${blanc ?? ''}`)", "t.replace(/\\b([Tt])ap(s|ped|ping)?\\b/g, (_, T: string, s?: string) => `${T === 'T' ? 'C' : 'c'}lick${s === 'ped' ? 'ed' : s === 'ping' ? 'ing' : (s ?? '')}`)"]],
  'apps/client/src/online/joueur.ts': [
    ["new Intl.DisplayNames(['fr'],", "new Intl.DisplayNames(['en'],"],
    ["['FR', 'BE', 'CH', 'LU', 'CA', 'GB', 'ES', 'IT', 'DE', 'PT', 'US']", "['US', 'GB', 'CA', 'AU', 'IE', 'NZ', 'FR', 'DE', 'NL', 'SE', 'PL']"],
    ["localeCompare(noms(b), 'fr')", "localeCompare(noms(b), 'en')"],
    ["(PAYS.includes(region) ? region : 'FR')", "(PAYS.includes(region) ? region : 'US')"],
  ],
  'packages/content/src/heroes.ts': [["    class: row.cls,", "    class: ({ Castellane: 'Castellan', Sénéchal: 'Seneschal', Sénéchale: 'Seneschal', Veneur: 'Huntmaster', Veneuse: 'Huntmaster', Prieur: 'Prior', Prieure: 'Prioress', Taillandier: 'Blademaker', Taillandière: 'Blademaker', Meneur: 'Wolf Leader', Meneuse: 'Wolf Leader', Fé: 'Fade', Gardien: 'Warden' } as Record<string, string>)[row.cls] ?? row.cls,"]],
  'apps/client/src/ui/style.css': [
    ['[aria-label="Combat automatique"]', '[aria-label="Auto combat"]'],
    ['[data-risque=tranquille]', '[data-risque=quiet]'],
    ['[data-risque=exposé]', '[data-risque=exposed]'],
  ],

  /* d'anciens portraits dessinés, que plus rien ne montre, portent encore des prénoms */
  'packages/ui/src/portraits/heroes.tsx': [["name: 'Paul',", "name: 'Hugo',"], ["name: 'Thibaut',", "name: 'Anselm',"], ["name: 'Loïc',", "name: 'Odilon',"], ["name: 'Matthieu',", "name: 'Gaspard',"], ["name: 'Clotilde',", "name: 'Margot',"], ["name: 'Caroline',", "name: 'Pernelle',"], ["name: 'Thomas',", "name: 'Bastien',"], ["name: 'Anastasia',", "name: 'Isaure',"], ["name: 'Mathilde',", "name: 'Marthe',"], ["name: 'Agathe',", "name: 'Colette',"], ["name: 'Roxane',", "name: 'Oriane',"], ["name: 'Alice',", "name: 'Aveline',"]],
  /* le contenu de secours voyage dans le paquet, prénoms compris */
  'packages/engine/src/core/fallback-content.ts': [["name: 'Paul',", "name: 'Hugo',"], ["name: 'Thibaut',", "name: 'Anselm',"], ["name: 'Loïc',", "name: 'Odilon',"], ["name: 'Matthieu',", "name: 'Gaspard',"], ["name: 'Clotilde',", "name: 'Margot',"], ["name: 'Caroline',", "name: 'Pernelle',"], ["name: 'Thomas',", "name: 'Bastien',"], ["name: 'Anastasia',", "name: 'Isaure',"], ["name: 'Mathilde',", "name: 'Marthe',"], ["name: 'Agathe',", "name: 'Colette',"], ["name: 'Roxane',", "name: 'Oriane',"], ["name: 'Alice',", "name: 'Aveline',"]],

  'apps/client/index.html': [
    ['<html lang="fr">', '<html lang="en">'],
    ['content="Les Comtes du Forez : deux clans de cousins se disputent le comté. Jeu de stratégie en 3D, au tour par tour, seul ou à plusieurs, sur ordinateur et sur téléphone."', 'content="Lords of Forez: turn-based castles and sieges in 3D, played with friends one turn at a time. Free in your browser, on computer and phone, nothing to install."'],
    ['<title>Les Comtes du Forez</title>', '<title>Lords of Forez: War for a French County</title>'],
    ['<meta property="og:site_name" content="Les Comtes du Forez" />', '<meta property="og:site_name" content="Lords of Forez" />'],
    ['<meta property="og:title" content="Les Comtes du Forez" />', '<meta property="og:title" content="Lords of Forez" />'],
    ['content="Trois clans, douze cousins, un comté. Choisissez votre cousin et jouez quand vous voulez."', 'content="Turn-based castles and sieges, played with friends one turn at a time. Storm your first castle in ten minutes, free, in your browser."'],
    ['<meta property="og:image" content="/img/teaser/partage.jpg" />', '<meta property="og:image" content="/img/teaser/partage-lords.jpg" />'],
    ['<meta name="twitter:image" content="/img/teaser/partage.jpg" />', '<meta name="twitter:image" content="/img/teaser/partage-lords.jpg" />'],
    ['content="Les cinq héros du Forez devant un griffon, une vouivre, un colosse de granite et un sanglier cuirassé."', 'content="A castle under siege in the mountains of Forez."'],
    ['content="Comtes du Forez" />', 'content="Lords of Forez" />'],
    ['<h1>Les Comtes du Forez</h1>', '<h1>Lords of Forez</h1>'],
    ['<p>On attelle le moteur du Forez…</p>', '<p>Harnessing the oxen…</p>'],
    ['<h1>JavaScript est nécessaire</h1>', '<h1>JavaScript is required</h1>'],
    ['Le pays du Forez est dessiné en direct par votre navigateur : sans JavaScript, il ne\n            peut pas être peint. Activez-le, puis rechargez la page.', 'Your browser paints the county live. Without JavaScript it cannot pick up the brush.\n            Turn it on, then reload the page.'],
  ],
  'apps/client/public/manifest.webmanifest': [
    ['"name": "Les Comtes du Forez"', '"name": "Lords of Forez"'],
    ['"short_name": "Comtes du Forez"', '"short_name": "Lords of Forez"'],
    ['"Deux clans de cousins se disputent le comté."', '"Turn-based castles and sieges, played with friends one turn at a time."'],
    ['"lang": "fr"', '"lang": "en"'],
  ],
  'apps/client/public/sw.js': [
    ["attaque ? 'Aux remparts !' : 'À vous de jouer'", "attaque ? 'To the walls!' : 'Your turn'"],
    ["'Le comté vous attend.'", "'The county is waiting for you.'"],
    ['`Partie ${attente.code} : un cousin vous attaque. Venez défendre, ou vos capitaines le feront.`', '`Game ${attente.code}: a rival lord is attacking you. Come and defend, or your captains will.`'],
    ['`Partie ${attente.code} : le comté retient son souffle.`', '`Game ${attente.code}: the county is holding its breath.`'],
    ["lang: 'fr',", "lang: 'en',"],
  ],
};
