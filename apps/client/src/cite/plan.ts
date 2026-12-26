/**
 * Le plan des cités : deux bourgs peints, chacun en largeur et en hauteur, et la
 * place de chaque ouvrage sur sa terrasse. Tout est en pixels de la peinture :
 * `x, y` = le pied du bâtiment, `w` = sa largeur.
 */
import type { BuildingId, FactionId } from '@auvergne/engine';

export interface Place {
  x: number;
  y: number;
  w: number;
  fumee?: boolean;
}

export interface Plan {
  /** dimensions de la peinture */
  l: number;
  h: number;
  places: Record<string, Place>;
  /** ouvrages de défense : dessin, place, premier niveau où il paraît */
  murs: { dessin: string; p: Place; des: number; jusque?: number }[];
  garnison: { taille: number; en: [number, number][] };
  sentiers: { taille: number; pts: [number, number][] }[];
  cheminees: [number, number][];
  /** où tournent les oiseaux : point de la peinture et profondeur */
  vols: { x: number; y: number; z: number; r: number }[];
}

const feu = (x: number, y: number, w: number): Place => ({ x, y, w, fumee: true });
const ici = (x: number, y: number, w: number): Place => ({ x, y, w });

const PLANS: Record<string, Plan> = {
  granit: {
    l: 2048,
    h: 1152,
    places: {
      hotel: ici(1420, 562, 450), guilde: ici(1212, 280, 235), demeure_7: ici(1112, 196, 200), demeure_6: ici(893, 392, 300), demeure_5: ici(655, 668, 290), taverne: feu(790, 476, 165),
      demeure_3: ici(1185, 428, 190), demeure_4: ici(1098, 526, 215), marche: ici(935, 770, 215), granit_atelier_fildor: ici(1075, 712, 190), forge: feu(1185, 835, 235), demeure_2: ici(1255, 632, 220),
      capitaine: ici(1705, 590, 205), ecuries: ici(1560, 692, 225), demeure_1: feu(455, 800, 195), halle_sel: ici(300, 888, 255), caravanserail: feu(560, 962, 290), granit_porte_farges: ici(1005, 1000, 380),
    },
    murs: [
      { dessin: 'tours', p: ici(1005, 1000, 330), des: 1 },
      { dessin: 'tour-0', p: ici(112, 842, 150), des: 2 },
      { dessin: 'tour-0', p: ici(688, 1082, 180), des: 2 },
      { dessin: 'tour-3', p: ici(1392, 818, 165), des: 3 },
      { dessin: 'tour-3', p: ici(436, 1022, 175), des: 3 },
      { dessin: 'tour-0', p: ici(1795, 505, 135), des: 4 },
      { dessin: 'tour-3', p: ici(722, 372, 120), des: 4 },
    ],
    garnison: { taille: 74, en: [[905, 1062], [968, 1078], [842, 1090], [1034, 1070], [780, 1120], [908, 1118], [1092, 1048]] },
    sentiers: [
      { taille: 40, pts: [[690, 742], [820, 664], [935, 598], [1018, 566]] },
      { taille: 50, pts: [[235, 936], [410, 868], [640, 900], [770, 905]] },
      { taille: 46, pts: [[880, 812], [1060, 786], [1270, 732]] },
      { taille: 32, pts: [[840, 418], [930, 440], [985, 500]] },
      { taille: 38, pts: [[1290, 690], [1420, 640], [1600, 575]] },
    ],
    cheminees: [[745, 480], [1105, 455], [1235, 520], [1555, 575]],
    vols: [{ x: 420, y: 330, z: 48, r: 5 }, { x: 1720, y: 330, z: 55, r: 4 }],
  },
  'granit-portrait': {
    l: 1152,
    h: 2048,
    places: {
      hotel: ici(858, 878, 390), guilde: ici(742, 592, 185), demeure_7: ici(675, 482, 185), demeure_6: ici(500, 698, 235), demeure_5: ici(318, 948, 240), taverne: feu(470, 775, 140),
      demeure_3: ici(708, 704, 150), demeure_4: ici(628, 806, 185), marche: ici(520, 1095, 205), granit_atelier_fildor: ici(612, 1000, 175), forge: feu(700, 1112, 205), demeure_2: ici(700, 922, 190),
      capitaine: ici(982, 898, 145), ecuries: ici(945, 985, 195), demeure_1: feu(330, 1205, 170), halle_sel: ici(232, 1290, 215), caravanserail: feu(420, 1372, 240), granit_porte_farges: ici(640, 1402, 310),
    },
    murs: [
      { dessin: 'tours', p: ici(640, 1402, 275), des: 1 },
      { dessin: 'tour-0', p: ici(140, 1250, 120), des: 2 },
      { dessin: 'tour-0', p: ici(405, 1505, 150), des: 2 },
      { dessin: 'tour-3', p: ici(832, 1182, 140), des: 3 },
      { dessin: 'tour-3', p: ici(212, 1408, 145), des: 3 },
      { dessin: 'tour-0', p: ici(1078, 780, 110), des: 4 },
      { dessin: 'tour-3', p: ici(372, 690, 105), des: 4 },
    ],
    garnison: { taille: 66, en: [[600, 1462], [668, 1456], [545, 1500], [615, 1530], [500, 1545], [560, 1585], [680, 1510]] },
    sentiers: [
      { taille: 36, pts: [[350, 1040], [450, 960], [560, 885]] },
      { taille: 44, pts: [[190, 1340], [320, 1290], [470, 1300]] },
      { taille: 42, pts: [[500, 1150], [640, 1160], [780, 1120]] },
    ],
    cheminees: [[330, 800], [700, 660], [995, 720]],
    vols: [{ x: 300, y: 420, z: 48, r: 4 }],
  },
  ermitage: {
    l: 2048,
    h: 1152,
    places: {
      hotel: ici(985, 355, 372), guilde: ici(705, 428, 280), demeure_7: ici(1590, 870, 400), demeure_6: ici(380, 1000, 390), demeure_5: ici(610, 680, 320), demeure_4: ici(1690, 438, 235), demeure_3: feu(395, 700, 195),
      demeure_2: ici(1270, 446, 185), demeure_1: feu(800, 665, 165), marche: ici(1015, 588, 195), taverne: feu(1140, 590, 195), forge: feu(830, 828, 205), ecuries: ici(990, 835, 205), ermitage_scriptorium: ici(640, 972, 235),
      halle_sel: ici(545, 870, 195), ermitage_source: ici(1470, 722, 185), ermitage_clairiere: feu(1800, 868, 215), ermitage_mur_racines: ici(870, 1090, 400), capitaine: ici(545, 520, 190), caravanserail: feu(1420, 1085, 265),
    },
    murs: [
      { dessin: 'palissade', p: ici(870, 1085, 330), des: 0, jusque: 0 },
      { dessin: 'tours', p: ici(870, 1090, 320), des: 1 },
      { dessin: 'tour-3', p: ici(152, 905, 165), des: 2 },
      { dessin: 'tour-3', p: ici(1885, 720, 160), des: 2 },
      { dessin: 'tour-0', p: ici(1345, 330, 115), des: 3 },
      { dessin: 'tour-0', p: ici(395, 470, 125), des: 3 },
      { dessin: 'tour-3', p: ici(1690, 1100, 185), des: 4 },
      { dessin: 'tour-0', p: ici(1590, 590, 118), des: 4 },
    ],
    garnison: { taille: 60, en: [[262, 1048], [334, 1062], [406, 1068], [478, 1066], [550, 1056], [618, 1040], [200, 1026]] },
    sentiers: [
      { taille: 48, pts: [[300, 905], [500, 920], [720, 900]] },
      { taille: 40, pts: [[700, 700], [790, 730], [880, 760], [1060, 780]] },
      { taille: 40, pts: [[1215, 598], [1320, 650], [1440, 700]] },
      { taille: 34, pts: [[640, 440], [760, 510], [900, 540]] },
    ],
    cheminees: [],
    vols: [{ x: 1180, y: 150, z: 36, r: 3 }],
  },
  'ermitage-portrait': {
    l: 1152,
    h: 2048,
    places: {
      hotel: ici(555, 655, 370), guilde: ici(365, 752, 215), demeure_7: ici(900, 1210, 300), demeure_6: ici(232, 1330, 246), demeure_5: ici(320, 1035, 260), demeure_4: ici(955, 800, 188), demeure_3: feu(455, 985, 150),
      demeure_2: ici(765, 782, 160), demeure_1: feu(212, 990, 135), marche: ici(535, 890, 155), taverne: feu(655, 892, 150), forge: feu(465, 1155, 165), ecuries: ici(600, 1165, 165), ermitage_scriptorium: ici(408, 1322, 185),
      halle_sel: ici(265, 1190, 165), ermitage_source: ici(845, 1045, 150), ermitage_clairiere: feu(980, 952, 145), ermitage_mur_racines: ici(560, 1390, 330), capitaine: ici(196, 858, 150), caravanserail: feu(850, 1395, 215),
    },
    murs: [
      { dessin: 'palissade', p: ici(560, 1385, 280), des: 0, jusque: 0 },
      { dessin: 'tours', p: ici(560, 1390, 275), des: 1 },
      { dessin: 'tour-3', p: ici(150, 1168, 112), des: 2 },
      { dessin: 'tour-3', p: ici(1000, 1345, 130), des: 2 },
      { dessin: 'tour-0', p: ici(900, 640, 100), des: 3 },
      { dessin: 'tour-0', p: ici(190, 720, 105), des: 3 },
      { dessin: 'tour-3', p: ici(985, 655, 100), des: 4 },
    ],
    garnison: { taille: 58, en: [[150, 1384], [212, 1398], [274, 1400], [336, 1394], [398, 1386], [180, 1442], [246, 1448]] },
    sentiers: [
      { taille: 40, pts: [[130, 1230], [260, 1240], [420, 1235]] },
      { taille: 36, pts: [[420, 1060], [500, 1090], [620, 1100]] },
      { taille: 36, pts: [[700, 925], [780, 970], [870, 1010]] },
    ],
    cheminees: [],
    vols: [{ x: 760, y: 420, z: 36, r: 2.6 }],
  },
};

export function planDe(f: FactionId, portrait: boolean): Plan {
  return PLANS[portrait ? `${f}-portrait` : f]!;
}

export const DEFENSES = ['palissade', 'rempart', 'tours', 'citadelle', 'chateau'];

/** Emplacement d'un bâtiment (clef du plan) ; `null` pour les ouvrages de défense, qui font le tour. */
export function placeDe(id: BuildingId): string | null {
  if (/^hotel_ville|_capitole$/.test(id)) return 'hotel';
  if (id.startsWith('guilde')) return 'guilde';
  const d = id.match(/_(?:demeure|amelioration)_(\d)$/);
  if (d) return `demeure_${d[1]}`;
  return DEFENSES.includes(id) ? null : id;
}

/** Part de l'emplacement occupée : un hôtel de ville grandit de niveau en niveau. */
export function carrure(id: BuildingId): number {
  const n = Number(id.match(/^(?:hotel_ville|guilde)_(\d)$/)?.[1] ?? 0);
  if (id.startsWith('hotel_ville')) return [0, 0.62, 0.74, 0.84][n] ?? 1;
  if (id.startsWith('guilde')) return 0.62 + n * 0.076;
  return /_amelioration_/.test(id) ? 1.07 : 1;
}

/** Dessin d'un bâtiment. */
export function modeleDe(id: BuildingId): string {
  return id.replace(/_amelioration_/, '_demeure_').replace(/^(citadelle|chateau)$/, 'tours').replace(/_/g, '-');
}
