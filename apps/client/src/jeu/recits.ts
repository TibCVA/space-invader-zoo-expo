/** Des événements du moteur aux vignettes : une image, un titre, une phrase. */
import { ARTIFACTS, BUILDINGS, CREATURES, HEROES, manchette as titreDuFait, type Acte } from '@auvergne/content';
import { annonceSansCite, OBJECT_KIND_LABELS, weatherName, weatherStory, weekEventOf } from '@auvergne/engine';
import type { ArtifactId, GameEvent, GameSetup, GameState, MapObject, PlayerId, Resources } from '@auvergne/engine';
import { modeleDe } from '../cite/plan.js';
import type { CleEffet } from '../landing/audio-bridge.js';
import { couleurDe, imgHeros } from '../ui/bases.js';
import { chefDe, motDuChef, nomDuSceau, nomNu } from './nouvelles.js';

export interface Annonce {
  clef: number;
  titre: string;
  texte: string;
  image: string | null;
  /** un visage plutôt qu'un objet : son cadre porte la couleur de sa maison */
  couleur?: string;
  icone?: string;
  delta?: Partial<Resources>;
  longue?: boolean;
  son?: CleEffet;
  /** une pièce trouvée : on la montre en grand, avec ce qu'elle donne */
  relique?: ArtifactId;
}

/** Le temps de la lire : trois secondes pour « +500 écus », dix pour un paragraphe, un peu plus quand un cousin parle. Un toucher la congédie avant. */
export const dureeAnnonce = (a: Annonce): number => Math.min(10_000, Math.max(a.relique ? 5200 : a.longue ? 4400 : 2600, (a.couleur ? 2400 : 1000) + 38 * (a.titre.length + a.texte.length)));

let clefs = 1;
const vus = new WeakSet<GameEvent>();
const donnee = (o: MapObject, k: string): string | null => (typeof o.data[k] === 'string' ? (o.data[k] as string) : null);

export const nomDuLieu = (o: MapObject): string => donnee(o, 'name') ?? donnee(o, 'nom') ?? OBJECT_KIND_LABELS[o.kind] ?? 'Un lieu';

const IMAGES: Partial<Record<MapObject['kind'], string>> = {
  garde: 'garde', mine: 'mine', artefact: 'artefact', belvedere: 'belvedere', source: 'source', sanctuaire: 'sanctuaire', auberge: 'auberge', borne: 'borne', sceau: 'sceau', maison_tresor: 'maison-tresor', village: 'village', ville: 'ville', quete: 'quete', coffre: 'coffre', ecole: 'ecole', temple: 'temple', fontaine: 'fontaine', moulin: 'moulin', demeure: 'demeure', banque: 'banque', monolithe: 'monolithe', obelisque: 'obelisque', tente_clef: 'tente-clef', garde_frontiere: 'garde-frontiere', cartographe: 'cartographe', marche_noir: 'marche-noir', caravane: 'caravane',
};
/** Même silhouette que sur la carte (`carte/lieux.ts`) : on reconnaît ce qu'on vient de toucher. */
const IMAGES_GISEMENTS: Readonly<Record<string, string>> = { bois: '/img/decor/ferme-1.webp', granit: '/img/decor/rocher-2.webp', ecus: '/img/decor/tour-3.webp', sel: '/img/batiments/halle-sel.webp', essence: '/img/batiments/ermitage-source.webp', filDor: '/img/batiments/granit-atelier-fildor.webp' };
export function imageDuLieu(o: MapObject): string {
  if (o.data['dame'] === 'mimi' || o.data['dame'] === 'lilette') return `/img/portraits/${o.data['dame']}.webp`;
  if (o.kind === 'garde' && o.guard?.[0]) return `/img/creatures/${o.guard[0].creature}.webp`;
  if (o.kind === 'ressource') {
    const r = donnee(o, 'resource');
    return `/img/carte/${r ? `ressource-${r}` : 'ressource'}.webp`;
  }
  if (o.kind === 'demeure') {
    const c = /^(granit|ermitage|fades)_t(\d)/.exec(String(o.data['creature'] ?? ''));
    if (c) return `/img/batiments/${c[1]}-demeure-${c[2]}.webp`;
  }
  if (o.data['portail']) return `/img/carte/${o.uid.startsWith('P_') ? 'descente' : 'remontee'}.webp`;
  if (o.kind === 'mine') return IMAGES_GISEMENTS[donnee(o, 'resource') ?? ''] ?? '/img/carte/mine.webp';
  if (o.kind === 'banque') {
    const nom = String(o.data['name'] ?? '');
    return /crypte|prieuré/i.test(nom) ? '/img/decor/chapelle-1.webp' : /terrier|loups/i.test(nom) ? '/img/decor/rocher-4.webp' : /grange|écorcheurs/i.test(nom) ? '/img/decor/ferme-3.webp' : '/img/carte/banque.webp';
  }
  if (typeof o.data['rocher'] === 'number') return `/img/decor/${['aiguille-2', 'rocher-3', 'aiguille-4'][o.data['rocher'] - 1] ?? 'rocher-3'}.webp`;
  if (o.data['tresor'] === true) return typeof o.data['vide'] === 'string' ? '/img/decor/hetre-2.webp' : '/img/carte/coffre.webp';
  return `/img/carte/${IMAGES[o.kind] ?? 'quete'}.webp`;
}

/** Une porte, une pioche, une borne ou l'or qui tombe s'entendent déjà sur la carte : la vignette n'ajoute alors qu'une page tournée. */
const SONS: Record<string, CleEffet> = { sceau_pris: 'victoire', artefact_trouve: 'niveau', benediction: 'niveau', ecole_lecon: 'niveau', demeure_enrolement: 'recrutement', rocher: 'niveau', rocher_couronne: 'victoire', tresor_trouve: 'victoire', tresor_sabot: 'clic_lourd', passe_obtenu: 'niveau', depot_refus: 'clic_lourd', depot_ouvert: 'victoire' };

/** Clins d'œil ajoutés de temps à autre à la phrase du moteur. */
const CLINS: Record<string, readonly string[]> = {
  ressource_ramassee: ['Personne ne regardait. Presque personne.', 'C’était par terre. Ça ne l’est plus.', 'Un trésor sans propriétaire est un trésor content.'],
  moulin: ['Le meunier a pesé deux fois. Une fois avec le pouce.', 'La farine est comprise, la poussière aussi.'],
  mine_prise: ['Le contremaître a demandé si le casque était fourni.', 'Ça creuse. Ça râle. Ça rapporte.'],
  auberge: ['La maison ne fait pas crédit. La maison insiste.', 'Le saucisson, lui, n’est pas à vendre.'],
  auberge_vide: ['Le chien dort. Le chien est de permanence.'],
  coffre_ecus: ['La serrure a résisté. La hache, moins.'],
  source: ['L’eau est si pure qu’elle vous juge.'],
  borne_decouverte: ['Elle vibre un peu. Mieux vaut ne pas s’asseoir dessus.'],
  oratoire: ['Le curé dormait, mais Dieu avait laissé ouvert.'],
  caravane: ['Le mulet n’a pas été consulté.'],
  cartographe_achat: ['Sur la carte, « ici, des loups » a été barré. Puis réécrit.'],
  ecole_lecon: ['Interrogation surprise en fin de journée. Tout le monde a copié.'],
  demeure_enrolement: ['Ils ont fait leur baluchon avant la fin de votre phrase.'],
};

/** Un bureau, un dépôt, un repaire : le titre dit ce qui vient de se passer, pas seulement où. */
function manchette(o: MapObject, result: string, relique: string | null): { titre: string; image?: string } {
  const couleur = donnee(o, 'couleur');
  if (result === 'passe_obtenu') return { titre: `Laissez-passer ${couleur ?? ''}`.trim() };
  if (result === 'depot_refus') return { titre: `${nomDuLieu(o)} : grille fermée` };
  if (relique && (result === 'depot_ouvert' || result === 'banque_videe')) return { titre: `Trouvé : ${relique}`, image: '/img/carte/artefact.webp' };
  if (result === 'depot_ouvert') return { titre: `${nomDuLieu(o)} : grille ouverte` };
  return { titre: nomDuLieu(o) };
}
const NOMS_D_ARTEFACTS: ReadonlyMap<string, ArtifactId> = new Map(Object.values(ARTIFACTS).map((a) => [a.name, a.id]));

export const annonce = (a: Omit<Annonce, 'clef'>): Annonce => ({ clef: clefs++, ...a });

/** Ce que le joueur tenait avant ces nouvelles, et qui joue qui. */
export interface Contexte {
  setup: GameSetup | null;
  /** ses cités et ses Sceaux */
  biens: ReadonlySet<string>;
}

/** Une ligne du comté sur une maison éteinte depuis, ou sans toit alors qu'elle en a repris un. */
const perimee = (texte: string, g: GameState): boolean =>
  Object.values(g.players).some((p) => {
    const apres = texte.indexOf(p.name) + p.name.length;
    return p.alive ? p.towns.length > 0 && texte === annonceSansCite(g, p.name) : texte.includes(p.name) && !/\p{L}/u.test(texte[apres] ?? '');
  });

export function raconter(evs: readonly GameEvent[], i: number, g: GameState, moi: PlayerId, avant?: Contexte): Annonce | null {
  const e = evs[i]!;
  if (vus.has(e)) return null;
  const poser = annonce;
  /** la phrase officielle qui double la vignette : on la laisse au Journal */
  const taire = (j: number): void => void (evs[j]?.type === 'Notice' && vus.add(evs[j]!));
  const setup = avant?.setup ?? null;
  /** l'annonce vient du cousin en personne, son portrait aux couleurs de sa maison */
  const parLeChef = (p: PlayerId, acte: Acte, titre: string): Annonce | null => {
    const mot = motDuChef(g, setup, p, acte);
    return mot ? poser({ titre, texte: mot, image: imgHeros(chefDe(g, setup, p)!), couleur: couleurDe(p), longue: true, son: acte === 'bourg' ? 'tocsin' : 'alerte' }) : null;
  };
  const perdu = (p: PlayerId, acte: Acte, quoi: string | undefined): Annonce | null => parLeChef(p, acte, titreDuFait({ acte, qui: nomNu(g, p), quoi, chez: 'vous' }));
  switch (e.type) {
    case 'ObjectVisited': {
      const h = g.heroes[e.hero];
      const o = g.objects[e.object];
      if (!h || h.owner !== moi || !o || e.result === 'coffre_choix' || e.result === 'dame') return null;
      const textes: string[] = [];
      const delta: Partial<Resources> = {};
      const lire = (x: GameEvent): boolean => {
        if (x.type === 'Notice' && (x.player === moi || x.player === null) && textes.length < 2) {
          textes.push(x.text);
          vus.add(x);
        } else if (x.type === 'ResourcesChanged' && x.player === moi) {
          for (const [k, v] of Object.entries(x.delta)) if ((v ?? 0) > 0) delta[k as keyof Resources] = (delta[k as keyof Resources] ?? 0) + (v ?? 0);
        } else if (x.type === 'HeroMoved' || x.type === 'ObjectVisited' || x.type === 'TurnEnded') return false;
        return true;
      };
      for (let k = i + 1; k < evs.length && lire(evs[k]!); k++);
      /* la pièce trouvée se nomme en tête de sa notice, juste avant ou juste après la visite */
      const relique = evs.slice(Math.max(0, i - 4), i + 6).flatMap((x) => (x.type === 'Notice' && x.player === moi ? [x.text.split(' — ')[0]!] : [])).find((n) => NOMS_D_ARTEFACTS.has(n)) ?? null;
      const { titre, image } = manchette(o, e.result, relique);
      /* sinon, ce qui la précède, dans l'ordre où c'est arrivé ; une pièce trouvée remonte plus loin, jusqu'à l'or */
      if (!textes.length) {
        let k = i;
        while (k > 0 && i - k < (relique ? 6 : 3) && !vus.has(evs[k - 1]!)) k--;
        for (; k < i; k++) lire(evs[k]!);
      }
      const clins = CLINS[e.result];
      const clin = clins && (g.turn + i) % 2 === 0 ? ` ${clins[(g.turn * 3 + i) % clins.length]!}` : '';
      const gain = Object.keys(delta).length > 0;
      return poser({
        titre,
        /* la carte d'une pièce porte déjà son nom en titre */
        texte: ((relique ? textes.map((t) => (t.startsWith(`${relique} — `) ? t.slice(relique.length + 3) : t)) : textes).join(' ') || (gain ? 'De quoi arrondir la fin de semaine.' : 'Rien de plus ici pour aujourd’hui.')) + clin,
        image: image ?? imageDuLieu(o),
        ...(gain ? { delta } : {}),
        ...(relique ? { relique: NOMS_D_ARTEFACTS.get(relique)! } : {}),
        son: SONS[e.result] ?? (relique ? 'niveau' : 'page'),
        longue: textes.join(' ').length > 90 || clin !== '',
      });
    }
    case 'TownCaptured': {
      const t = g.towns[e.town];
      const aMoi = e.by === moi;
      taire(i + 1);
      /* elle a encore changé de mains depuis : on n'annonce que le dernier venu */
      if (t?.owner && t.owner !== e.by) return null;
      /* une cité d'autrui attendra les nouvelles du matin ; la vôtre, non */
      if (!aMoi && chefDe(g, setup, e.by))
        return avant?.biens.has(e.town) ? perdu(e.by, 'bourg', t?.name) : null;
      return poser({
        titre: aMoi ? `${t?.name ?? 'La cité'} est à vous !` : `${t?.name ?? 'Une cité'} est tombée`,
        texte: aMoi ? 'Votre bannière monte au donjon. Quelqu’un a déjà commandé à boire.' : `${g.players[e.by]?.name ?? 'Une maison'} y a planté sa bannière.`,
        image: '/img/carte/ville.webp',
        longue: true,
        son: aMoi ? 'ville_prise' : avant?.biens.has(e.town) ? 'tocsin' : 'alerte',
      });
    }
    case 'HeroBlocked': {
      const h = g.heroes[e.hero];
      return h?.owner === moi ? poser({ titre: 'On ne passe pas', texte: e.reason, image: imgHeros(h.def), couleur: couleurDe(moi), longue: true, son: 'clic_lourd' }) : null;
    }
    case 'WeekPassed': {
      const w = weekEventOf(e.eventKey);
      return w ? poser({ titre: w.name, texte: w.text, image: '/img/carte/quete.webp', longue: true, son: 'page' }) : null;
    }
    case 'WeatherChanged': {
      /* le même ciel qu'hier ne mérite pas une vignette de plus : il est écrit en haut de l'écran */
      const suite = evs[i + 1];
      if (suite?.type === 'Notice' && suite.severity === 'info' && !suite.text.startsWith(weatherStory(e.current))) return null;
      return poser({ titre: weatherName(e.current), texte: weatherStory(e.current), image: null, longue: true });
    }
    case 'BuildingBuilt': {
      if (g.towns[e.town]?.owner !== moi) return null;
      const b = BUILDINGS[e.building];
      return b ? poser({ titre: b.name, texte: 'L’ouvrage est achevé. Le maître d’œuvre jure que c’était prévu ainsi.', image: imageBatiment(e.building) }) : null;
    }
    case 'HeroHired': {
      const h = g.heroes[e.hero];
      if (e.player !== moi || !h) return null;
      const d = HEROES[h.def];
      return poser({ titre: `${d?.name ?? 'Un héros'} vous rejoint`, texte: d?.devise ? `« ${d.devise} »` : 'Solde payée, bottes cirées, on part quand vous voulez.', image: `/img/portraits/${h.def}.webp`, longue: true, son: 'recrutement' });
    }
    case 'SealTaken':
      if (e.by === moi || !chefDe(g, setup, e.by)) return null;
      taire(i + 1);
      if (g.seals[e.seal]?.owner && g.seals[e.seal]!.owner !== e.by) return null;
      return avant?.biens.has(e.seal) ? perdu(e.by, 'sceau', nomDuSceau(g, e.seal)) : null;
    case 'PlayerDefeated':
      taire(i + 1);
      return parLeChef(e.player, 'ruine', titreDuFait({ acte: 'ruine', qui: nomNu(g, e.player) })) ?? poser({ titre: `${g.players[e.player]?.name ?? 'Une maison'} s’éteint`, texte: 'Sa bannière est décrochée, pliée, et rangée sans un mot.', image: '/img/carte/garde.webp', longue: true, son: 'alerte' });
    case 'Notice':
      if (e.player !== moi && e.player !== null) return null;
      if (e.severity === 'info' && e.portee !== 'publique') return null;
      if (e.player === null && perimee(e.text, g)) return null;
      /* une relique tirée d'un lieu : c'est la vignette du lieu, juste après, qui la montre */
      if (NOMS_D_ARTEFACTS.has(e.text.split(' — ')[0]!) && evs.slice(i + 1, i + 4).some((x) => x.type === 'ObjectVisited')) return null;
      return poser({ titre: e.severity === 'danger' ? 'Alerte !' : 'Nouvelles du comté', texte: e.text, image: null, longue: e.text.length > 70, son: e.severity === 'danger' ? 'alerte' : 'page' });
    default:
      return null;
  }
}

/** Dessin d'un bâtiment de cité. */
export function imageBatiment(id: string): string {
  return `/img/batiments/${modeleDe(id)}.webp`;
}

export const nomArtefact = (id: string): string => ARTIFACTS[id]?.name ?? id;
export const nomCreature = (id: string, n = 1): string => (n > 1 ? CREATURES[id]?.namePlural : CREATURES[id]?.name) ?? id;
