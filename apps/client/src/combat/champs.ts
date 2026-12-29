/**
 * Où l'on se bat, pays par pays : la forme du terrain autour de l'arène, ce qui la borde, ce qui
 * barre ses cases et ce qu'on voit au loin. Les terres, les arbres et la lumière viennent de `carte/pays.ts`.
 */
import { REGIONS, type CombatObstacle, type RegionId } from '@auvergne/engine';
import { alea } from '../carte/relief.js';

type Barrage = 'rocher' | 'souche' | 'ronce' | 'mur';
/** Le lointain, du bout du champ jusqu'à l'horizon. */
export interface Lointain {
  /** hauteur des dernières crêtes, et ce qu'elles ont de tranchant */
  readonly haut: number;
  readonly aigu: number;
  /** part des bois et des terres cousues de parcelles */
  readonly bois: number;
  readonly champs: number;
}
interface Champ {
  /** ce que montent les côtés, et ce que creuse la vallée derrière (négatif : le pays monte) */
  readonly flanc: number;
  readonly fond: number;
  /** ce que les bois prennent des abords : 1 comme partout, 0 aucun */
  readonly bois: number;
  /** ce que garde l'arène du tapis de son pays (bruyère, litière, dalles) : de quoi le reconnaître, sans noyer les troupes */
  readonly tapis: number;
  /** éclaircie de l'arène : une terre sombre s'use davantage sous les pas */
  readonly clair: number;
  /** rochers des abords : 1 comme partout ; et le muret de pierre sèche derrière le champ */
  readonly amas: number;
  readonly muret?: boolean;
  /** ce qui borde l'arène : modèle, largeur */
  readonly bords: readonly (readonly [nom: string, large: number])[];
  readonly lointain: Lointain;
  readonly obstacles: Readonly<Record<Barrage, readonly string[]>>;
}

export const CHAMPS: Readonly<Record<RegionId, Champ>> = {
  hauts_arconsat: {
    flanc: 1.15, fond: 1.25, bois: 0.3, tapis: 0.6, clair: 0.86, amas: 1.1, muret: true,
    bords: [['signe-muret', 1.5], ['signe-moutons', 0.8], ['signe-moutons', 0.7], ['signe-muret', 1.3]],
    lointain: { haut: 9, aigu: 0.7, bois: 0.12, champs: 0 },
    obstacles: { rocher: ['rocher-clair', 'abreuvoir'], souche: ['souche', 'tronc'], ronce: ['genevrier'], mur: ['muret'] },
  },
  vallee_durolle: {
    flanc: 1.7, fond: -0.55, bois: 1.5, tapis: 1, clair: 1, amas: 1, muret: true,
    bords: [['signe-meule', 1], ['signe-meule', 0.8], ['rocher-3', 1.1]],
    lointain: { haut: 11, aigu: 0.9, bois: 0.8, champs: 0 },
    obstacles: { rocher: ['rocher-moussu'], souche: ['souche', 'tronc'], ronce: ['fougeres'], mur: ['meule', 'muret-moussu'] },
  },
  lac_sagnes: {
    flanc: 0.5, fond: 0.4, bois: 0.7, tapis: 0.5, clair: 1.1, amas: 0.4,
    bords: [['signe-tourbe', 1.1], ['signe-barque', 1.3], ['signe-tourbe', 0.9]],
    lointain: { haut: 5, aigu: 0.2, bois: 0.5, champs: 0 },
    obstacles: { rocher: ['tourbe', 'barque'], souche: ['chandelle', 'souche'], ronce: ['joncs'], mur: ['tourbe'] },
  },
  maison_tresor: {
    flanc: 0.9, fond: 0.7, bois: 1.4, tapis: 0.55, clair: 1, amas: 0.5, muret: true,
    bords: [['signe-lanterne', 0.6], ['signe-cepes', 0.7], ['signe-lanterne', 0.6]],
    lointain: { haut: 7, aigu: 0.3, bois: 0.75, champs: 0 },
    obstacles: { rocher: ['rocher-clair', 'cepes'], souche: ['souche'], ronce: ['feuilles'], mur: ['muret', 'puits'] },
  },
  chatellenie_cervieres: {
    flanc: 0.6, fond: 0.7, bois: 0.45, tapis: 0.5, clair: 1, amas: 0.35,
    bords: [['signe-cloture', 1.3], ['signe-cloture', 1.3], ['signe-cloture', 1.2]],
    lointain: { haut: 6, aigu: 0.3, bois: 0.3, champs: 0.4 },
    obstacles: { rocher: ['croix', 'tonneaux'], souche: ['buches'], ronce: ['rosier'], mur: ['puits', 'muret-rose'] },
  },
  futaies_viscomtat: {
    flanc: 0.9, fond: 0.6, bois: 1.6, tapis: 0.45, clair: 1.04, amas: 0.7,
    bords: [['signe-souche', 0.7], ['souche-1', 0.8], ['hetre-2', 1.5]],
    lointain: { haut: 8, aigu: 0.3, bois: 0.95, champs: 0 },
    obstacles: { rocher: ['rocher-moussu'], souche: ['souche', 'buches', 'tronc'], ronce: ['fougeres', 'ronces'], mur: ['muret-moussu'] },
  },
  coeur_bois_noirs: {
    flanc: 0.9, fond: 0.5, bois: 1.8, tapis: 0.4, clair: 1.3, amas: 0.8,
    bords: [['signe-lueurs', 0.7], ['signe-corbeau', 0.8], ['signe-lueurs', 0.6]],
    lointain: { haut: 9, aigu: 0.8, bois: 1, champs: 0 },
    obstacles: { rocher: ['rocher-noir'], souche: ['souche-noire', 'chandelle'], ronce: ['ronces'], mur: ['rocher-noir'] },
  },
  pays_noiretable: {
    flanc: 0.2, fond: 0.3, bois: 0.2, tapis: 1, clair: 1, amas: 0.25,
    bords: [['signe-meulon', 1.1], ['signe-gerbes', 0.8], ['signe-epouvantail', 0.7], ['signe-gerbes', 0.8]],
    lointain: { haut: 3.5, aigu: 0.1, bois: 0.12, champs: 1 },
    obstacles: { rocher: ['meulon', 'tonneaux'], souche: ['buches'], ronce: ['gerbes'], mur: ['charrette'] },
  },
  hermitage_peyrotine: {
    flanc: 1, fond: 1.1, bois: 0.35, tapis: 0.42, clair: 1.12, amas: 0.8, muret: true,
    bords: [['signe-ruches', 1], ['signe-calvaire', 0.7], ['signe-ruches', 0.9]],
    lointain: { haut: 8.5, aigu: 0.5, bois: 0.25, champs: 0 },
    obstacles: { rocher: ['ruches', 'rocher-clair'], souche: ['pin-tordu'], ronce: ['bruyere'], mur: ['croix'] },
  },
  vollore_pamole: {
    flanc: 0.8, fond: 0.6, bois: 0.25, tapis: 0.6, clair: 1, amas: 1,
    bords: [['signe-aiguille', 0.9], ['signe-gravats', 0.9], ['signe-dalles', 1], ['signe-aiguille', 0.8]],
    lointain: { haut: 8, aigu: 1, bois: 0.15, champs: 0 },
    obstacles: { rocher: ['bloc', 'aiguille'], souche: ['pin-tordu'], ronce: ['genevrier'], mur: ['bloc'] },
  },
  marche_renaudie: {
    flanc: 0.75, fond: 0.85, bois: 0.45, tapis: 0.8, clair: 1.12, amas: 0.5, muret: true,
    bords: [['signe-vache', 1], ['signe-pierre-levee', 0.6], ['signe-vache', 0.9]],
    lointain: { haut: 6.5, aigu: 0.2, bois: 0.35, champs: 0.25 },
    obstacles: { rocher: ['menhir'], souche: ['tronc', 'souche'], ronce: ['genets'], mur: ['muret'] },
  },
  grande_chaussee: {
    flanc: 0.35, fond: 0.45, bois: 0.3, tapis: 0.55, clair: 1, amas: 0.4,
    bords: [['signe-lieue', 0.5], ['signe-charrette', 1.1], ['signe-lieue', 0.5]],
    lointain: { haut: 5, aigu: 0.2, bois: 0.3, champs: 0.6 },
    obstacles: { rocher: ['tonneaux'], souche: ['buches', 'tonneaux'], ronce: ['ronces'], mur: ['charrette', 'borne'] },
  },
  /* En-Bas : la paroi monte tout autour, et le lointain est encore de la roche */
  gour_des_fades: {
    flanc: 1.6, fond: -1, bois: 0.7, tapis: 0.6, clair: 1.02, amas: 0.8,
    bords: [['signe-linge', 1.2], ['signe-lanterne', 0.6], ['signe-linge', 1.1]],
    lointain: { haut: 12, aigu: 0.8, bois: 0.1, champs: 0 },
    obstacles: { rocher: ['stalagmite'], souche: ['grand-cepe'], ronce: ['mousserons'], mur: ['bac'] },
  },
  cavernes_vaure: {
    flanc: 1.4, fond: -0.9, bois: 1.3, tapis: 0.6, clair: 1.05, amas: 0.6,
    bords: [['signe-cepes', 0.9], ['signe-lanterne', 0.6], ['signe-mousserons', 1]],
    lointain: { haut: 11, aigu: 0.5, bois: 0.3, champs: 0 },
    obstacles: { rocher: ['stalagmite', 'grand-cepe'], souche: ['grand-cepe'], ronce: ['mousserons'], mur: ['etai'] },
  },
  filon_luisant: {
    flanc: 1.6, fond: -1, bois: 0.6, tapis: 0.6, clair: 1.12, amas: 1.2,
    bords: [['signe-wagonnet', 1.2], ['signe-etai', 1.1], ['signe-filon', 0.9]],
    lointain: { haut: 12, aigu: 1, bois: 0, champs: 0 },
    obstacles: { rocher: ['minerai', 'wagonnet'], souche: ['etai'], ronce: ['mousserons'], mur: ['etai', 'wagonnet'] },
  },
  mer_sans_soleil: {
    flanc: 1.1, fond: -0.4, bois: 0.6, tapis: 0.5, clair: 1.04, amas: 0.7,
    bords: [['signe-barque', 1.3], ['signe-cristaux', 0.9], ['signe-lanterne', 0.6]],
    lointain: { haut: 11, aigu: 0.7, bois: 0, champs: 0 },
    obstacles: { rocher: ['cristaux', 'stalagmite'], souche: ['barque'], ronce: ['mousserons'], mur: ['stalagmite', 'barque'] },
  },
  cheminees: {
    flanc: 1.7, fond: -1, bois: 0.7, tapis: 0.6, clair: 1.12, amas: 1.1,
    bords: [['signe-fumerolle', 0.9], ['signe-fumerolle', 0.7], ['signe-lanterne', 0.6]],
    lointain: { haut: 12, aigu: 0.9, bois: 0, champs: 0 },
    obstacles: { rocher: ['orgues'], souche: ['orgues'], ronce: ['mousserons'], mur: ['orgues'] },
  },
};
export const champDe = (r: number): Champ => CHAMPS[REGIONS[r] ?? 'hauts_arconsat'];

/** Ce qui barre une case, assorti à son pays ; `rang` : une haie sous un rempart est faite d'une seule plante. */
export function obstacleDe(region: RegionId, o: CombatObstacle, rang = false): string | null {
  const l = CHAMPS[region].obstacles[o.kind as Barrage] as readonly string[] | undefined;
  return l ? `obstacle-${l[rang ? 0 : Math.floor(alea(o.at.col, o.at.row, 91) * l.length)]!}` : null;
}
