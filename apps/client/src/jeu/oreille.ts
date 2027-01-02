/**
 * Ce qu'on entend du Forez : les bois, l'eau et les hauteurs sous la caméra, les lieux
 * tout proches, l'heure et le temps qu'il fait. Et ce qui serre la gorge : un rival en
 * vue des siens, une couronne réclamée, une bataille qui s'use.
 */
import { etageDe, lignesDeLEtage, regionAt, terrainAt, type CombatState, type GameState, type MapCoord, type MapObjectKind, type PlayerId, type RegionId, type Terrain, type WeatherKind, type WorldMap } from '@auvergne/engine';
import { PUBLIQUE } from '../edition/index.js';
import { reglerAmbiance, reglerTension, type Decor } from '../landing/audio-bridge.js';
import type { Nappe, Passage } from '../audio/ambience.js';
import { getState } from '../state/store.js';
import { enVue } from './nouvelles.js';
import type { Regie } from './regie.js';

/** L'accent de chaque pays : ce qui y vit le jour, puis la nuit. */
const ACCENTS: Readonly<Record<RegionId, readonly [readonly Passage[], readonly Passage[]]>> = {
  hauts_arconsat: [['troupeau', 'cloches'], ['chouette']],
  vallee_durolle: [['moulin', 'forge'], ['chouette']],
  lac_sagnes: [['corbeau'], ['hibou', 'chouette']],
  maison_tresor: [['cloches', 'alouette'], ['cloches', 'hibou']],
  chatellenie_cervieres: [['corbeau', 'cloches'], ['hibou', 'cloches']],
  futaies_viscomtat: [['grincement', 'corbeau'], ['chouette', 'grincement']],
  coeur_bois_noirs: [['corbeau', 'grincement'], ['loup', 'hibou']],
  pays_noiretable: [['troupeau', 'alouette', 'cloches'], ['chouette', 'cloches']],
  hermitage_peyrotine: [['cloches'], ['cloches', 'hibou']],
  vollore_pamole: [['troupeau', 'corbeau'], ['chouette']],
  marche_renaudie: [['estive', 'alouette'], ['loup']],
  grande_chaussee: [['alouette', 'cloches'], ['chouette']],
  /* sous terre, ni jour ni nuit : ce qui goutte, ce qui grince, et l'atelier de quelqu'un */
  gour_des_fades: [['cloches'], ['cloches']],
  cavernes_vaure: [['grincement'], ['grincement', 'hibou']],
  filon_luisant: [['forge', 'grincement'], ['forge', 'grincement']],
  mer_sans_soleil: [['cloches', 'grincement'], ['cloches', 'grincement']],
  cheminees: [['forge'], ['forge']],
};

/** Ce qu'un lieu tout proche fait entendre, le jour. */
const LIEUX: Readonly<Partial<Record<MapObjectKind, readonly Passage[]>>> = {
  ville: ['cloches', 'forge'],
  village: ['coq', 'cloches'],
  auberge: ['coq'],
  mine: ['forge'],
  moulin: ['moulin'],
  sanctuaire: ['cloches'],
};
const HABITES: ReadonlySet<MapObjectKind> = new Set(['ville', 'village', 'auberge']);

const NAPPE: Readonly<Partial<Record<Terrain, Nappe>>> = {
  route: 'prairie',
  chemin: 'prairie',
  prairie: 'prairie',
  foret: 'foret',
  pente: 'monts',
  rocher: 'monts',
  lande: 'monts',
  falaise: 'monts',
};
const RAYON = 4;

export interface Lieu {
  readonly at: MapCoord;
  readonly nuit: boolean;
  readonly matin: boolean;
  readonly meteo: WeatherKind;
}

/** Le décor d'un endroit de la carte : trois nappes au plus, dosées par quarts pour ne pas trembler avec la caméra. */
export function decorDe(world: WorldMap, { at, ...ciel }: Lieu): { region: RegionId; decor: Decor } {
  const col = Math.min(world.cols - 1, Math.max(0, Math.round(at.col)));
  const row = Math.min(world.rows - 1, Math.max(0, Math.round(at.row)));
  const region = regionAt(world, col, row);
  /* on n'entend pas à travers la voûte, et là-dessous il n'est jamais d'heure ni de temps */
  const [haut, bas] = lignesDeLEtage(world, { row });
  const antre = etageDe(world, { row }) === 1;
  const [nuit, matin, meteo] = antre ? [false, false, 'eclaircie' as const] : [ciel.nuit, ciel.matin, ciel.meteo];
  const parts = new Map<Nappe, number>();
  const ajouter = (n: Nappe, k: number): void => void parts.set(n, (parts.get(n) ?? 0) + k);
  let cases = 0;
  for (let r = Math.max(haut, row - RAYON); r <= Math.min(bas, row + RAYON); r++)
    for (let c = Math.max(0, col - RAYON); c <= Math.min(world.cols - 1, col + RAYON); c++) {
      cases++;
      const t = terrainAt(world, c, r);
      /* sous terre, ni feuilles ni alouettes : l'air des galeries, et ce qui goutte */
      const pays = antre ? 'monts' : NAPPE[t];
      if (t === 'eau' || t === 'humide') ajouter(!antre && (region === 'lac_sagnes' || t === 'humide') ? 'etang' : 'ruisseau', t === 'eau' ? 6 : 1.5);
      /* la nuit, bois et prés se taisent : restent les grillons, et le vent des hauteurs */
      else if (pays) ajouter(nuit && pays !== 'monts' ? 'nuit' : pays, antre ? 0.4 : nuit ? 0.8 : 1);
    }
  const proches = world.objects.filter((o) => Math.hypot(o.at.col - col, o.at.row - row) < 6);
  if (!nuit && proches.some((o) => HABITES.has(o.kind))) ajouter('bourg', cases * 0.5);
  if (meteo === 'vent') ajouter('monts', cases * 0.5);
  const nappes: Partial<Record<Nappe, number>> = {};
  for (const [n, k] of [...parts].sort((a, b) => b[1] - a[1]).slice(0, 3)) {
    const dose = Math.min(1, Math.round((k / cases) * 4) / 4) * (meteo === 'pluie' ? 0.5 : 1);
    if (dose > 0) nappes[n] = dose;
  }
  if (meteo === 'pluie') nappes.pluie = 0.9;
  const [jour, soir] = ACCENTS[region];
  const passages = nuit ? soir : [...new Set([...jour, ...proches.flatMap((o) => LIEUX[o.kind] ?? []), ...(matin ? (['coq'] as const) : [])])];
  /* sous la pluie, les bêtes se terrent */
  return { region, decor: { nappes, passages: meteo === 'pluie' ? passages.filter((p) => p === 'cloches' || p === 'forge') : passages } };
}

/** Un rival visible à portée d'un des siens, ou une couronne que l'on réclame. */
export function menace(g: GameState, moi: PlayerId, world: WorldMap): boolean {
  if (g.claim) return true;
  const miens = [...Object.values(g.heroes).filter((h) => h.owner === moi && h.downUntilTurn <= g.turn), ...Object.values(g.towns).filter((t) => t.owner === moi)];
  return enVue(g, moi, world).some((h) => miens.some((m) => Math.hypot(m.at.col - h.at.col, m.at.row - h.at.row) < 12));
}

/** La bataille s'échauffe avec les pertes et les tours : de 0,3 à 1. */
export function ardeur(c: CombatState): number {
  const restent = c.units.reduce((s, u) => s + (u.alive ? u.count / Math.max(1, u.startCount) : 0), 0) / Math.max(1, c.units.length);
  return Math.min(1, 0.3 + (1 - restent) * 0.9 + (c.round - 1) * 0.05);
}

/* l'accueil de la démo ne fait que passer : ses bruits de forêt n'auraient pas le temps d'arriver */
const MENU: Decor = { nappes: PUBLIQUE ? {} : { foret: 0.5, ruisseau: 0.5 } };

function tendre(regie: Regie): void {
  const { lieu, combat, bilan, cite } = regie.etat.lire();
  const { game: g, localPlayer: moi, world } = getState();
  const { carte } = regie;
  if (lieu === 'menu' || !g || !moi || !world || !carte) return reglerAmbiance(MENU);
  const { heure, nuit: obscur, meteo, antre } = carte.ambiance;
  const nuit = obscur > 0.5 && !antre;
  if (lieu === 'combat' && combat) {
    const fini = combat.finished || bilan !== null;
    const force = ardeur(combat);
    if (!fini) reglerTension('combat', force);
    const nappes: Partial<Record<Nappe, number>> = { [nuit ? 'nuit' : 'monts']: 0.5, ...(meteo === 'pluie' ? { pluie: 0.75 } : {}), ...(fini ? {} : { melee: Math.round(force * 4) / 8 }) };
    return reglerAmbiance({ nappes, passages: fini ? [] : ['tambours'], attente: [14, 26] }, combat.region);
  }
  if (lieu === 'cite') {
    const t = cite ? g.towns[cite] : null;
    const granit = t?.faction === 'granit';
    /* sous terre, l'heure ne s'entend pas : la cascade, et quelqu'un qui bat le linge ou le cuivre */
    if (t?.faction === 'fades') return reglerAmbiance({ nappes: { ruisseau: 0.9 }, passages: ['forge'], attente: [18, 40] });
    const nappes: Partial<Record<Nappe, number>> = nuit ? { nuit: 0.75 } : granit ? { bourg: 0.75 } : { foret: 0.5, ruisseau: 0.5 };
    return reglerAmbiance({ nappes, passages: nuit ? ['chouette', 'cloches'] : granit ? ['forge', 'cloches'] : ['cloches'], attente: [18, 40] });
  }
  if (lieu !== 'carte') return;
  const { region, decor } = decorDe(world, { at: { col: carte.regard.x, row: carte.regard.z }, nuit, matin: heure < 0.25, meteo });
  reglerAmbiance(decor, region);
  reglerTension(menace(g, moi, world) ? 'tension' : 'calme');
}

/** Tend l'oreille pour toute la vie de la page. */
export function ouvrirLOreille(regie: Regie): void {
  tendre(regie);
  setInterval(() => {
    if (document.visibilityState === 'visible') tendre(regie);
  }, 2000);
}
