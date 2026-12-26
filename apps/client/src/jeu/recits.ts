/** Des événements du moteur aux vignettes : une image, un titre, une phrase. */
import { ARTIFACTS, BUILDINGS, CREATURES, HEROES } from '@auvergne/content';
import { OBJECT_KIND_LABELS, weatherName, weatherStory, weekEventOf } from '@auvergne/engine';
import type { GameEvent, GameState, MapCoord, MapObject, PlayerId, Resources } from '@auvergne/engine';
import { modeleDe } from '../cite/plan.js';
import type { CleEffet } from '../landing/audio-bridge.js';

export interface Annonce {
  clef: number;
  titre: string;
  texte: string;
  image: string | null;
  icone?: string;
  delta?: Partial<Resources>;
  longue?: boolean;
  son?: CleEffet;
  recolte?: { at: MapCoord; couleur: number };
}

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
  if (o.kind === 'garde' && o.guard?.[0]) return `/img/creatures/${o.guard[0].creature}.webp`;
  if (o.kind === 'ressource') {
    const r = donnee(o, 'resource');
    return `/img/carte/${r ? `ressource-${r}` : 'ressource'}.webp`;
  }
  if (o.kind === 'demeure') {
    const c = /^(granit|ermitage)_t(\d)/.exec(String(o.data['creature'] ?? ''));
    if (c) return `/img/batiments/${c[1]}-demeure-${c[2]}.webp`;
  }
  if (o.kind === 'mine') return IMAGES_GISEMENTS[donnee(o, 'resource') ?? ''] ?? '/img/carte/mine.webp';
  if (o.kind === 'banque') {
    const nom = String(o.data['name'] ?? '');
    return /crypte|prieuré/i.test(nom) ? '/img/decor/chapelle-1.webp' : /terrier|loups/i.test(nom) ? '/img/decor/rocher-4.webp' : /grange|écorcheurs/i.test(nom) ? '/img/decor/ferme-3.webp' : '/img/carte/banque.webp';
  }
  if (typeof o.data['rocher'] === 'number') return `/img/decor/${['aiguille-2', 'rocher-3', 'aiguille-4'][o.data['rocher'] - 1] ?? 'rocher-3'}.webp`;
  if (o.data['tresor'] === true) return typeof o.data['vide'] === 'string' ? '/img/decor/hetre-2.webp' : '/img/carte/coffre.webp';
  return `/img/carte/${IMAGES[o.kind] ?? 'quete'}.webp`;
}

const COULEURS: Record<string, number> = { ecus: 0xffc23a, bois: 0xb98550, granit: 0xb8bfc8, fer: 0x9fb2c4, sel: 0xfaf4e4, essence: 0x6fdc9a, filDor: 0xffa93a };

const SONS: Record<string, CleEffet> = { ressource_ramassee: 'piece', coffre_ecus: 'piece', coffre_savoir: 'page', mine_prise: 'construction', borne_decouverte: 'borne', monolithe: 'borne', sceau_pris: 'victoire', artefact_trouve: 'niveau', moulin: 'piece', caravane: 'piece', oratoire: 'sort', fontaine: 'sort', source: 'sort', benediction: 'niveau', ecole_lecon: 'niveau', demeure_enrolement: 'recrutement', village_pris: 'construction', auberge: 'clic_lourd', butin_de_compagnie: 'piece', montjoie: 'page', rocher: 'niveau', rocher_couronne: 'victoire', tresor_trouve: 'victoire', tresor_sabot: 'clic_lourd' };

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

export function raconter(evs: readonly GameEvent[], i: number, g: GameState, moi: PlayerId): Annonce | null {
  const e = evs[i]!;
  if (vus.has(e)) return null;
  const poser = (a: Omit<Annonce, 'clef'>): Annonce => ({ clef: clefs++, ...a });
  switch (e.type) {
    case 'ObjectVisited': {
      const h = g.heroes[e.hero];
      const o = g.objects[e.object];
      if (!h || h.owner !== moi || !o || e.result === 'coffre_choix') return null;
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
      if (!textes.length) for (let k = i - 1; k >= 0 && k > i - 4 && !vus.has(evs[k]!); k--) lire(evs[k]!);
      const clins = CLINS[e.result];
      const clin = clins && (g.turn + i) % 2 === 0 ? ` ${clins[(g.turn * 3 + i) % clins.length]!}` : '';
      const gain = Object.keys(delta).length > 0;
      const k = Object.keys(delta)[0];
      return poser({
        titre: nomDuLieu(o),
        texte: (textes.join(' ') || (gain ? 'De quoi arrondir la fin de semaine.' : 'Rien de plus ici pour aujourd’hui.')) + clin,
        image: imageDuLieu(o),
        ...(gain ? { delta } : {}),
        son: SONS[e.result] ?? 'page',
        longue: textes.join(' ').length > 90 || clin !== '',
        ...(gain && k ? { recolte: { at: o.at, couleur: COULEURS[k] ?? 0xffd27a } } : {}),
      });
    }
    case 'TownCaptured': {
      const t = g.towns[e.town];
      const aMoi = e.by === moi;
      return poser({
        titre: aMoi ? `${t?.name ?? 'La cité'} est à vous !` : `${t?.name ?? 'Une cité'} est tombée`,
        texte: aMoi ? 'Votre bannière monte au donjon. Quelqu’un a déjà commandé à boire.' : `${g.players[e.by]?.name ?? 'Une maison'} y a planté sa bannière.`,
        image: '/img/carte/ville.webp',
        longue: true,
        son: aMoi ? 'victoire' : 'alerte',
      });
    }
    case 'WeekPassed': {
      const w = weekEventOf(e.eventKey);
      return w ? poser({ titre: w.name, texte: w.text, image: '/img/carte/quete.webp', longue: true, son: 'page' }) : null;
    }
    case 'WeatherChanged':
      return poser({ titre: weatherName(e.current), texte: weatherStory(e.current), image: null, longue: true });
    case 'BuildingBuilt': {
      if (g.towns[e.town]?.owner !== moi) return null;
      const b = BUILDINGS[e.building];
      return b ? poser({ titre: b.name, texte: 'L’ouvrage est achevé. Le maître d’œuvre jure que c’était prévu ainsi.', image: imageBatiment(e.building), son: 'construction' }) : null;
    }
    case 'HeroHired': {
      const h = g.heroes[e.hero];
      if (e.player !== moi || !h) return null;
      const d = HEROES[h.def];
      return poser({ titre: `${d?.name ?? 'Un héros'} vous rejoint`, texte: d?.devise ? `« ${d.devise} »` : 'Solde payée, bottes cirées, on part quand vous voulez.', image: `/img/portraits/${h.def}.webp`, longue: true, son: 'recrutement' });
    }
    case 'PlayerDefeated':
      return poser({ titre: `${g.players[e.player]?.name ?? 'Une maison'} s’éteint`, texte: 'Sa bannière est décrochée, pliée, et rangée sans un mot.', image: '/img/carte/garde.webp', longue: true, son: 'alerte' });
    case 'Notice':
      if (e.player !== moi && e.player !== null) return null;
      if (e.severity === 'info' && e.portee !== 'publique') return null;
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
