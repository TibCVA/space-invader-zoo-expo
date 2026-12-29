/**
 * Le plan des cités : trois bourgs peints, chacun en largeur et en hauteur, et la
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

/** Un mur d'un seul tenant : ses angles, de gauche à droite, chacun avec son pied et la hauteur du mur là. */
export interface Courtine {
  pts: [x: number, y: number, h: number][];
  des: number;
  jusque?: number;
  /** il enjambe la rivière */
  eau?: boolean;
}

export interface Plan {
  /** dimensions de la peinture */
  l: number;
  h: number;
  places: Record<string, Place>;
  /** terrains à bâtir : aucun ouvrage ne descend plus bas que le bord avant du sien */
  sols: [number, number][][];
  /** ouvrages de défense : dessin, place, premier et dernier niveau où il paraît ; `rang` = hauteur d'image où le ranger, si ce n'est pas son pied ; `racines` = seulement quand le mur de racines tient la porte */
  murs: { dessin: string; p: Place; des: number; jusque?: number; rang?: number; racines?: true }[];
  /** murs tendus d'une tour à l'autre */
  courtines: Courtine[];
  /** de combien la vue descend au repos, en part de la hauteur : l'enceinte de devant sort de sous les tuiles du bas */
  repos?: number;
  /** et de combien elle monte sur un téléphone couché, trop bas pour tout montrer : le palais d'abord */
  leve?: number;
  garnison: { taille: number; en: [number, number][] };
  sentiers: { taille: number; pts: [number, number][] }[];
  cheminees: [number, number][];
  /** où tournent les oiseaux : point de la peinture et profondeur */
  vols: { x: number; y: number; z: number; r: number }[];
}

/** Les ouvrages qui passent devant un mur rangé à la hauteur `rang` et tendu de `x0` à `x1` : lui, reste derrière eux. */
export const devantLeMur = (plan: Plan, rang: number, x0: number, x1: number): Place[] =>
  Object.values(plan.places).filter((p) => p.y > rang && p.y - p.w < rang && p.x + p.w * 0.45 > x0 && p.x - p.w * 0.45 < x1);

const feu = (x: number, y: number, w: number): Place => ({ x, y, w, fumee: true });
const ici = (x: number, y: number, w: number): Place => ({ x, y, w });

const mur = (des: number, ...pts: Courtine['pts']): Courtine => ({ pts, des });

/** Une terrasse ronde : centre et rayons. */
const rond = (cx: number, cy: number, rx: number, ry: number): [number, number][] =>
  Array.from({ length: 24 }, (_, i) => [Math.round(cx + rx * Math.cos((i * Math.PI) / 12)), Math.round(cy + ry * Math.sin((i * Math.PI) / 12))]);

const PLANS: Record<string, Plan> = {
  granit: {
    l: 2048,
    h: 1152,
    places: {
      hotel: ici(1447, 550, 400),
      guilde: ici(1224, 267, 200),
      demeure_7: ici(1112, 205, 190),
      demeure_6: ici(886, 349, 280),
      demeure_5: ici(665, 630, 280),
      demeure_1: feu(470, 800, 200), halle_sel: ici(320, 890, 255), caravanserail: feu(590, 975, 285),
      marche: ici(932, 768, 215), ecuries: ici(1075, 712, 205), forge: feu(1185, 829, 230),
      demeure_4: ici(1092, 530, 200),
      demeure_3: ici(1196, 431, 180),
      demeure_2: ici(1206, 637, 215),
      taverne: feu(774, 851, 165),
      capitaine: ici(1707, 576, 166),
      granit_atelier_fildor: ici(1564, 676, 195),
      granit_porte_farges: ici(990, 1018, 355),
    },
    sols: [
      [[1205, 472], [1440, 418], [1540, 455], [1622, 505], [1565, 548], [1480, 572], [1452, 556], [1400, 549], [1290, 508]],
      [[1140, 262], [1200, 238], [1270, 226], [1305, 238], [1280, 262], [1180, 274]],
      [[1010, 190], [1060, 150], [1175, 150], [1215, 175], [1200, 215], [1100, 235], [1020, 215]],
      [[745, 328], [800, 305], [850, 300], [910, 303], [1035, 330], [950, 364], [935, 380], [895, 386], [845, 395], [800, 376]],
      [[510, 552], [560, 540], [605, 540], [765, 545], [835, 565], [840, 582], [625, 652], [595, 642], [540, 592]],
      [[150, 805], [395, 712], [440, 718], [600, 790], [620, 800], [780, 892], [760, 905], [640, 980], [560, 992], [480, 985], [265, 915], [218, 880]],
      [[815, 702], [985, 630], [1040, 635], [1170, 690], [1230, 725], [1315, 785], [1200, 848], [1165, 852], [1080, 835], [1055, 825], [1000, 852], [910, 795]],
      [[1000, 500], [1010, 465], [1175, 460], [1182, 498], [1110, 538], [1050, 530]],
      [[1112, 410], [1130, 375], [1255, 380], [1268, 405], [1205, 448], [1160, 440]],
      [[1090, 592], [1115, 560], [1290, 560], [1300, 600], [1290, 635], [1215, 648], [1130, 625]],
      [[690, 815], [720, 770], [805, 800], [835, 850], [850, 885], [780, 870], [740, 852]],
      [[1640, 555], [1660, 530], [1765, 540], [1772, 565], [1735, 597], [1690, 603], [1650, 590]],
      [[1475, 655], [1495, 610], [1660, 590], [1695, 612], [1650, 648], [1600, 664], [1550, 684], [1500, 694]],
      [[800, 985], [860, 900], [1150, 900], [1170, 985], [1100, 1040], [980, 1045], [860, 1000]],
    ],
    murs: [
      { dessin: 'bastion-granit', p: ici(112, 905, 140), des: 1, jusque: 1, rang: 1025 },
      { dessin: 'bastion-granit', p: ici(436, 1072, 150), des: 1, jusque: 1, rang: 1095 },
      { dessin: 'bastion-granit', p: ici(676, 1126, 160), des: 1, jusque: 1, rang: 1130 },
      { dessin: 'bastion-granit', p: ici(1412, 868, 138), des: 1, jusque: 1, rang: 925 },
      { dessin: 'tours', p: ici(1008, 1030, 360), des: 2 },
      { dessin: 'tour-3', p: ici(108, 905, 175), des: 2, rang: 1025 },
      { dessin: 'tour-0', p: ici(436, 1076, 185), des: 2, rang: 1095 },
      { dessin: 'tour-3', p: ici(672, 1130, 205), des: 2, rang: 1130 },
      { dessin: 'tour-0', p: ici(1410, 870, 175), des: 2, rang: 925 },
      { dessin: 'tour-3', p: ici(1758, 618, 135), des: 2, rang: 880 },
      { dessin: 'donjon-citadelle', p: ici(1018, 892, 160), des: 3, jusque: 3, rang: 1000 },
      { dessin: 'tour-0', p: ici(632, 705, 125), des: 3, rang: 712 },
      { dessin: 'tour-0', p: ici(738, 745, 125), des: 3, rang: 800 },
      { dessin: 'donjon-chateau', p: ici(1022, 897, 235), des: 4, rang: 1000 },
      { dessin: 'tour-3', p: ici(447, 590, 130), des: 4, rang: 650 },
      { dessin: 'tour-0', p: ici(1806, 492, 125), des: 4, rang: 560 },
      { dessin: 'tour-3', p: ici(1552, 292, 105), des: 4, rang: 400 },
      { dessin: 'tour-3', p: ici(718, 372, 120), des: 4, rang: 480 },
    ],
    courtines: [
      mur(0, [98, 900, 92], [432, 1064, 104], [668, 1122, 108], [885, 995, 96]),
      { ...mur(0, [1145, 995, 96], [1408, 854, 88], [1755, 612, 74]), jusque: 1 },
      mur(2, [1085, 1024, 100], [1408, 854, 88], [1755, 612, 74]),
      mur(3, [452, 598, 62], [625, 700, 70]),
      mur(3, [738, 742, 70], [900, 878, 82]),
      mur(4, [1552, 292, 46], [1802, 490, 56]),
      mur(4, [452, 580, 54], [716, 370, 48]),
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
    repos: 0.026,
    places: {
      hotel: ici(869, 836, 347),
      guilde: ici(730, 561, 161),
      demeure_7: ici(664, 510, 170),
      demeure_6: ici(496, 655, 213),
      demeure_5: ici(325, 899, 250),
      demeure_1: feu(344, 1200, 175), halle_sel: ici(255, 1267, 220), caravanserail: feu(418, 1368, 235),
      marche: ici(519, 1076, 195), ecuries: ici(595, 1000, 180), forge: feu(676, 1105, 190),
      demeure_4: ici(632, 816, 170),
      demeure_3: ici(707, 710, 135),
      demeure_2: ici(708, 929, 175),
      taverne: feu(383, 1120, 125),
      capitaine: ici(1048, 888, 102),
      granit_atelier_fildor: ici(945, 962, 165),
      granit_porte_farges: ici(643, 1400, 269),
    },
    sols: [
      [[700, 765], [880, 722], [930, 735], [1000, 780], [1014, 802], [970, 840], [900, 862], [868, 856], [830, 849], [760, 808]],
      [[672, 578], [690, 556], [760, 546], [792, 553], [768, 577], [705, 590]],
      [[585, 500], [640, 478], [725, 483], [745, 500], [712, 532], [640, 542], [590, 522]],
      [[392, 643], [430, 618], [490, 610], [530, 612], [602, 640], [590, 652], [540, 677], [510, 692], [460, 703], [425, 690]],
      [[203, 847], [270, 828], [320, 833], [400, 836], [442, 850], [436, 877], [312, 947], [290, 942], [232, 897]],
      [[125, 1205], [250, 1145], [290, 1145], [340, 1170], [420, 1215], [530, 1290], [530, 1312], [460, 1362], [410, 1388], [380, 1382], [240, 1310], [190, 1290], [178, 1250]],
      [[398, 1000], [520, 935], [560, 920], [590, 930], [660, 980], [740, 1025], [778, 1062], [740, 1092], [650, 1137], [580, 1112], [540, 1132], [500, 1102], [450, 1052]],
      [[555, 788], [572, 758], [692, 765], [702, 790], [640, 832], [590, 822]],
      [[648, 695], [668, 668], [752, 678], [758, 705], [715, 743], [685, 737]],
      [[620, 885], [650, 858], [762, 862], [775, 900], [760, 918], [710, 934], [655, 918]],
      [[315, 1092], [338, 1055], [408, 1068], [425, 1108], [445, 1142], [380, 1132]],
      [[1005, 875], [1028, 848], [1088, 852], [1090, 880], [1062, 908], [1010, 908]],
      [[878, 945], [905, 900], [1012, 898], [1035, 922], [950, 978], [908, 998], [885, 985]],
      [[520, 1370], [550, 1310], [720, 1310], [740, 1370], [700, 1420], [620, 1420], [560, 1390]],
    ],
    murs: [
      { dessin: 'bastion-granit', p: ici(112, 1262, 112), des: 1, jusque: 1, rang: 1375 },
      { dessin: 'bastion-granit', p: ici(418, 1484, 128), des: 1, jusque: 1, rang: 1490 },
      { dessin: 'bastion-granit', p: ici(812, 1118, 108), des: 1, jusque: 1, rang: 1170 },
      { dessin: 'tours', p: ici(643, 1405, 262), des: 2 },
      { dessin: 'tour-3', p: ici(110, 1262, 140), des: 2, rang: 1375 },
      { dessin: 'tour-0', p: ici(212, 1366, 140), des: 2, rang: 1400 },
      { dessin: 'tour-3', p: ici(418, 1488, 160), des: 2, rang: 1490 },
      { dessin: 'tour-0', p: ici(812, 1120, 135), des: 2, rang: 1170 },
      { dessin: 'tour-3', p: ici(1080, 950, 92), des: 2, rang: 1090 },
      { dessin: 'tour-0', p: ici(694, 1206, 118), des: 2, rang: 1212 },
      { dessin: 'donjon-citadelle', p: ici(650, 1306, 128), des: 3, jusque: 3, rang: 1380 },
      { dessin: 'tour-0', p: ici(300, 978, 100), des: 3, rang: 985 },
      { dessin: 'donjon-chateau', p: ici(656, 1308, 190), des: 4, rang: 1380 },
      { dessin: 'tour-3', p: ici(162, 878, 105), des: 4, rang: 930 },
      { dessin: 'tour-0', p: ici(1070, 772, 105), des: 4, rang: 775 },
      { dessin: 'tour-3', p: ici(952, 588, 92), des: 4, rang: 690 },
      { dessin: 'tour-3', p: ici(370, 692, 100), des: 4, rang: 790 },
    ],
    courtines: [
      mur(0, [104, 1255, 82], [210, 1358, 88], [418, 1486, 96], [562, 1382, 82]),
      mur(0, [700, 1190, 74], [812, 1112, 74], [1066, 944, 62]),
      mur(3, [168, 882, 54], [300, 974, 60]),
      mur(3, [372, 1050, 58], [588, 1236, 66]),
      mur(4, [170, 866, 48], [368, 690, 42]),
      mur(4, [952, 586, 40], [1068, 770, 46]),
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
    repos: 0.036,
    places: {
      hotel: ici(985, 372, 372),
      guilde: ici(659, 398, 270), caravanserail: feu(820, 428, 215),
      marche: ici(1011, 589, 195), taverne: feu(1145, 592, 195),
      demeure_2: ici(1265, 452, 185),
      demeure_4: ici(1695, 428, 235),
      demeure_5: ici(616, 672, 310), demeure_3: feu(430, 715, 200), demeure_1: feu(777, 631, 160),
      forge: feu(834, 803, 205), ecuries: ici(990, 835, 205),
      demeure_6: ici(385, 1010, 385), halle_sel: ici(575, 870, 190), ermitage_scriptorium: ici(620, 1000, 225),
      demeure_7: ici(1601, 849, 390), ermitage_clairiere: feu(1772, 851, 200),
      capitaine: ici(496, 536, 175),
      ermitage_source: ici(1337, 776, 160),
      ermitage_mur_racines: ici(880, 1095, 360),
    },
    sols: [
      [[820, 370], [850, 290], [1130, 290], [1150, 340], [1100, 380], [900, 392]],
      [[505, 388], [560, 330], [640, 305], [780, 310], [900, 365], [930, 395], [880, 430], [800, 440], [700, 430], [650, 405], [610, 398], [540, 398]],
      [[920, 518], [960, 495], [1100, 490], [1180, 495], [1195, 520], [1240, 575], [1225, 592], [1150, 597], [1010, 597], [960, 577], [920, 547]],
      [[1165, 400], [1200, 380], [1290, 375], [1350, 390], [1355, 420], [1310, 447], [1260, 457], [1210, 442]],
      [[1545, 375], [1600, 350], [1720, 345], [1790, 370], [1795, 400], [1780, 440], [1740, 448], [1650, 427], [1600, 407]],
      [[330, 690], [345, 650], [370, 600], [440, 585], [600, 560], [640, 540], [700, 535], [780, 555], [850, 560], [850, 592], [800, 627], [730, 652], [640, 682], [610, 702], [560, 722], [440, 730], [360, 717]],
      [[730, 730], [760, 705], [830, 700], [960, 700], [1010, 725], [1060, 750], [1095, 780], [1100, 802], [1040, 837], [980, 847], [900, 837], [870, 822], [800, 802], [740, 782]],
      [[190, 960], [195, 910], [240, 870], [320, 825], [430, 810], [590, 805], [640, 820], [700, 860], [725, 920], [735, 970], [700, 1010], [640, 1040], [560, 1060], [450, 1055], [370, 1040], [290, 1030], [230, 1000]],
      [[1400, 770], [1440, 720], [1500, 690], [1590, 650], [1680, 625], [1760, 630], [1800, 700], [1860, 760], [1870, 810], [1820, 850], [1720, 872], [1640, 882], [1560, 872], [1480, 842], [1410, 807]],
      [[395, 545], [400, 505], [470, 488], [640, 490], [585, 520], [500, 547], [430, 560]],
      [[1230, 750], [1290, 715], [1380, 692], [1430, 700], [1400, 755], [1350, 778], [1270, 792]],
      [[695, 1005], [760, 965], [860, 960], [960, 1000], [1040, 1030], [1048, 1092], [960, 1122], [880, 1112], [760, 1062]],
    ],
    murs: [
      { dessin: 'palissade', p: ici(880, 1095, 340), des: 0, jusque: 1 },
      { dessin: 'bastion-ermitage', p: ici(236, 1088, 205), des: 1, jusque: 1, rang: 1100 },
      { dessin: 'bastion-ermitage', p: ici(1402, 1092, 215), des: 1, jusque: 1, rang: 1100 },
      { dessin: 'bastion-ermitage', p: ici(1868, 958, 190), des: 1, jusque: 1, rang: 1010 },
      { dessin: 'tours', p: ici(880, 1095, 325), des: 2 },
      { dessin: 'tour-3', p: ici(742, 1080, 172), des: 2, rang: 1104, racines: true },
      { dessin: 'tour-3', p: ici(1058, 1130, 182), des: 2, rang: 1132, racines: true },
      { dessin: 'tour-3', p: ici(236, 1088, 205), des: 2, rang: 1100 },
      { dessin: 'tour-3', p: ici(1402, 1092, 215), des: 2, rang: 1100 },
      { dessin: 'tour-3', p: ici(1868, 958, 190), des: 2, rang: 1010 },
      { dessin: 'donjon-citadelle', p: ici(889, 972, 160), des: 3, jusque: 3, rang: 1060 },
      { dessin: 'tour-3', p: ici(178, 800, 150), des: 3, rang: 805 },
      { dessin: 'tour-3', p: ici(560, 786, 140), des: 3, rang: 800 },
      { dessin: 'tour-3', p: ici(712, 818, 140), des: 3, rang: 860 },
      { dessin: 'donjon-chateau', p: ici(892, 977, 230), des: 4, rang: 1060 },
      { dessin: 'tour-3', p: ici(365, 486, 125), des: 4, rang: 490 },
      { dessin: 'tour-3', p: ici(528, 352, 110), des: 4, rang: 420 },
      { dessin: 'tour-3', p: ici(1345, 352, 115), des: 4, rang: 356 },
      { dessin: 'tour-3', p: ici(1545, 346, 115), des: 4, rang: 356 },
      { dessin: 'tour-3', p: ici(1815, 352, 120), des: 4, rang: 356 },
    ],
    courtines: [
      mur(0, [0, 880, 100], [236, 1076, 118], [545, 1140, 122], [735, 1078, 116]),
      { ...mur(0, [1020, 1125, 118], [1400, 1080, 120]), eau: true },
      mur(0, [1400, 1080, 120], [1640, 1004, 116], [1866, 948, 110], [2048, 868, 100]),
      mur(3, [0, 745, 74], [178, 796, 78], [560, 782, 76]),
      mur(3, [712, 812, 74], [850, 868, 76], [1040, 886, 76]),
      mur(4, [365, 482, 62], [528, 350, 56], [866, 258, 50]),
      mur(4, [1140, 338, 54], [1345, 350, 56]),
      { ...mur(4, [1345, 350, 56], [1545, 344, 56]), eau: true },
      mur(4, [1545, 344, 56], [1815, 350, 58]),
    ],
    garnison: { taille: 60, en: [[838, 1120], [905, 1134], [770, 1128], [972, 1146], [706, 1140], [840, 1148], [640, 1148]] },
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
      hotel: ici(545, 669, 370),
      guilde: ici(304, 738, 205), caravanserail: feu(417, 742, 150),
      marche: ici(541, 877, 160), taverne: feu(622, 905, 149),
      demeure_2: ici(738, 783, 165),
      demeure_4: ici(1039, 780, 195),
      demeure_5: ici(283, 1015, 240), demeure_3: feu(179, 1042, 130), demeure_1: feu(420, 955, 130),
      forge: feu(485, 1151, 165), ecuries: ici(572, 1170, 165),
      demeure_6: ici(215, 1332, 260), halle_sel: ici(150, 1195, 165), ermitage_scriptorium: ici(325, 1228, 170),
      demeure_7: ici(918, 1194, 212),
      capitaine: ici(138, 890, 135),
      ermitage_source: ici(900, 1020, 125),
      ermitage_clairiere: feu(1014, 1120, 130),
      ermitage_mur_racines: ici(515, 1385, 265),
    },
    sols: [
      [[395, 660], [420, 590], [680, 590], [700, 640], [660, 680], [470, 690]],
      [[210, 742], [240, 690], [250, 655], [330, 640], [420, 645], [470, 665], [485, 700], [465, 738], [400, 750], [340, 748], [290, 738]],
      [[442, 820], [500, 798], [600, 793], [690, 803], [702, 830], [682, 870], [682, 902], [630, 917], [560, 902], [520, 882], [478, 852]],
      [[640, 705], [700, 688], [780, 688], [812, 710], [817, 757], [780, 787], [720, 787], [688, 767], [658, 740]],
      [[928, 715], [980, 698], [1050, 698], [1110, 713], [1132, 760], [1100, 802], [1020, 797], [958, 767]],
      [[122, 1015], [130, 980], [150, 920], [240, 900], [330, 868], [400, 868], [450, 883], [492, 910], [470, 932], [420, 967], [360, 1002], [310, 1022], [290, 1052], [220, 1057], [150, 1047]],
      [[403, 1100], [430, 1058], [500, 1038], [570, 1043], [620, 1078], [642, 1120], [637, 1157], [580, 1187], [510, 1192], [450, 1172], [418, 1135]],
      [[68, 1250], [70, 1200], [100, 1160], [160, 1135], [250, 1123], [340, 1138], [372, 1180], [392, 1220], [392, 1270], [372, 1312], [320, 1347], [240, 1352], [170, 1337], [100, 1302]],
      [[797, 1120], [810, 1078], [850, 1058], [930, 1048], [962, 1068], [1002, 1110], [1032, 1130], [1027, 1182], [990, 1217], [930, 1237], [870, 1217], [820, 1182]],
      [[80, 868], [100, 850], [190, 850], [200, 870], [180, 895], [140, 910], [100, 903]],
      [[840, 1030], [860, 985], [900, 965], [970, 960], [965, 1000], [920, 1015], [880, 1040]],
      [[940, 1105], [960, 1075], [1050, 1070], [1065, 1095], [1030, 1125], [980, 1130]],
      [[388, 1315], [430, 1278], [520, 1278], [600, 1308], [642, 1340], [642, 1392], [560, 1405], [470, 1382], [400, 1352]],
    ],
    murs: [
      { dessin: 'palissade', p: ici(515, 1385, 244), des: 0, jusque: 1 },
      { dessin: 'bastion-ermitage', p: ici(150, 1430, 140), des: 1, jusque: 1, rang: 1440 },
      { dessin: 'bastion-ermitage', p: ici(812, 1375, 140), des: 1, jusque: 1, rang: 1390 },
      { dessin: 'tours', p: ici(515, 1385, 236), des: 2 },
      { dessin: 'tour-3', p: ici(412, 1374, 122), des: 2, rang: 1392, racines: true },
      { dessin: 'tour-3', p: ici(644, 1402, 128), des: 2, rang: 1404, racines: true },
      { dessin: 'tour-3', p: ici(150, 1434, 145), des: 2, rang: 1440 },
      { dessin: 'tour-3', p: ici(812, 1378, 145), des: 2, rang: 1390 },
      { dessin: 'tour-3', p: ici(1060, 1275, 125), des: 2, rang: 1310 },
      { dessin: 'donjon-citadelle', p: ici(522, 1294, 112), des: 3, jusque: 3, rang: 1360 },
      { dessin: 'tour-3', p: ici(104, 1093, 100), des: 3, rang: 1100 },
      { dessin: 'tour-3', p: ici(296, 1086, 105), des: 3, rang: 1092 },
      { dessin: 'tour-3', p: ici(400, 1160, 105), des: 3, rang: 1200 },
      { dessin: 'donjon-chateau', p: ici(524, 1298, 160), des: 4, rang: 1360 },
      { dessin: 'tour-3', p: ici(118, 775, 98), des: 4, rang: 780 },
      { dessin: 'tour-3', p: ici(222, 668, 90), des: 4, rang: 725 },
      { dessin: 'tour-3', p: ici(826, 690, 92), des: 4, rang: 692 },
      { dessin: 'tour-3', p: ici(926, 692, 92), des: 4, rang: 694 },
    ],
    courtines: [
      mur(0, [0, 1335, 72], [150, 1424, 76], [300, 1450, 78], [408, 1372, 72]),
      { ...mur(0, [618, 1400, 76], [810, 1370, 76]), eau: true },
      mur(0, [810, 1370, 76], [1058, 1270, 70], [1152, 1225, 66]),
      mur(3, [0, 1066, 54], [104, 1090, 56], [296, 1082, 54]),
      mur(3, [400, 1158, 54], [510, 1226, 58], [650, 1200, 56]),
      mur(4, [0, 800, 46], [118, 772, 46], [222, 666, 42], [400, 604, 38]),
      mur(4, [700, 672, 42], [826, 688, 44]),
      { ...mur(4, [826, 688, 44], [926, 690, 44]), eau: true },
      mur(4, [926, 690, 44], [1152, 668, 44]),
    ],
    garnison: { taille: 58, en: [[470, 1428], [532, 1440], [408, 1440], [594, 1452], [352, 1466], [452, 1484], [528, 1492]] },
    sentiers: [
      { taille: 40, pts: [[130, 1230], [260, 1240], [420, 1235]] },
      { taille: 36, pts: [[420, 1060], [500, 1090], [620, 1100]] },
      { taille: 36, pts: [[700, 925], [780, 970], [870, 1010]] },
    ],
    cheminees: [],
    vols: [{ x: 760, y: 420, z: 36, r: 2.6 }],
  },
  /* la Cour des Fades : une grotte, dix-sept terrasses rondes, la cascade au fond et un ruisseau qui sort par la porte */
  fades: {
    l: 1920,
    h: 1080,
    repos: 0.03,
    leve: 0.155,
    places: {
      hotel: ici(1067, 327, 290),
      guilde: ici(917, 215, 150),
      fades_berceau: ici(1214, 247, 190),
      demeure_3: ici(720, 266, 195),
      demeure_6: ici(798, 363, 240),
      capitaine: ici(1510, 365, 180),
      taverne: feu(1352, 428, 205),
      demeure_4: ici(435, 483, 250),
      marche: ici(1004, 489, 245),
      demeure_5: ici(794, 555, 280),
      demeure_2: ici(492, 620, 300),
      fades_lavoir: ici(1404, 617, 270),
      fades_champignonniere: ici(849, 710, 290),
      forge: feu(1370, 738, 195), ecuries: ici(1510, 738, 172),
      halle_sel: ici(436, 818, 195), caravanserail: feu(610, 834, 200),
      demeure_1: feu(820, 928, 315),
      demeure_7: ici(1317, 885, 310),
      fades_porte_eau: ici(1077, 977, 280),
    },
    sols: [
      rond(942, 200, 105, 18), rond(727, 249, 98, 19), rond(1202, 229, 108, 20), rond(1067, 301, 125, 29), rond(800, 334, 136, 31), rond(1507, 338, 112, 29),
      rond(1352, 397, 110, 32), rond(435, 444, 117, 41), rond(1004, 446, 153, 44), rond(794, 519, 138, 38), rond(494, 576, 152, 46), rond(1412, 567, 166, 52),
      rond(847, 665, 156, 50), rond(1442, 703, 152, 52), rond(524, 780, 185, 68), rond(820, 870, 173, 62), rond(1317, 822, 155, 70), rond(1082, 945, 156, 70),
    ],
    murs: [
      { dessin: 'palissade', p: ici(1077, 977, 270), des: 0, jusque: 1 },
      { dessin: 'bastion-fades', p: ici(398, 910, 125), des: 1, jusque: 1, rang: 914 },
      { dessin: 'bastion-fades', p: ici(798, 966, 135), des: 1, jusque: 1, rang: 968 },
      { dessin: 'bastion-fades', p: ici(1374, 966, 135), des: 1, jusque: 1, rang: 968 },
      { dessin: 'tours', p: ici(1077, 977, 270), des: 2 },
      { dessin: 'bastion-fades', p: ici(400, 914, 165), des: 2, rang: 916 },
      { dessin: 'bastion-fades', p: ici(622, 946, 165), des: 2, rang: 948 },
      { dessin: 'bastion-fades', p: ici(800, 970, 170), des: 2, rang: 971 },
      { dessin: 'bastion-fades', p: ici(1372, 970, 170), des: 2, rang: 971 },
      { dessin: 'bastion-fades', p: ici(1534, 892, 160), des: 2, rang: 904 },
      { dessin: 'donjon-citadelle', p: ici(1140, 880, 125), des: 3, jusque: 3, rang: 924 },
      { dessin: 'bastion-fades', p: ici(308, 690, 125), des: 3, rang: 694 },
      { dessin: 'bastion-fades', p: ici(648, 690, 125), des: 3, rang: 694 },
      { dessin: 'donjon-chateau', p: ici(1136, 886, 190), des: 4, rang: 924 },
      { dessin: 'bastion-fades', p: ici(616, 238, 90), des: 4, rang: 240 },
      { dessin: 'bastion-fades', p: ici(1332, 262, 95), des: 4, rang: 264 },
      { dessin: 'bastion-fades', p: ici(1628, 318, 105), des: 4, rang: 322 },
    ],
    courtines: [
      mur(0, [0, 760, 64], [192, 852, 74], [398, 904, 78], [622, 938, 82], [798, 960, 84], [960, 900, 76]),
      mur(0, [1194, 974, 82], [1374, 962, 82], [1534, 884, 76], [1728, 810, 70], [1920, 716, 62]),
      mur(3, [308, 686, 52], [648, 686, 52]),
      mur(4, [616, 236, 38], [832, 212, 36]),
      mur(4, [1332, 258, 40], [1482, 300, 42], [1628, 314, 44]),
    ],
    garnison: { taille: 62, en: [[752, 1000], [812, 1008], [692, 992], [874, 1000], [632, 988], [934, 992], [572, 1000]] },
    sentiers: [
      { taille: 32, pts: [[954, 562], [1030, 574], [1117, 602], [1204, 606], [1258, 640]] },
      { taille: 44, pts: [[388, 836], [522, 845], [662, 826]] },
      { taille: 32, pts: [[882, 466], [992, 488], [1128, 466]] },
      { taille: 36, pts: [[1312, 716], [1442, 752], [1572, 722]] },
    ],
    cheminees: [],
    vols: [{ x: 492, y: 120, z: 60, r: 3 }],
  },
  'fades-portrait': {
    l: 1024,
    h: 1820,
    places: {
      hotel: ici(615, 504, 250),
      guilde: ici(738, 396, 130),
      demeure_3: ici(488, 430, 185),
      demeure_6: ici(350, 547, 210),
      demeure_4: ici(862, 599, 235),
      fades_berceau: ici(483, 657, 235),
      demeure_2: ici(212, 723, 235),
      taverne: feu(664, 742, 145), marche: ici(808, 742, 150),
      demeure_5: ici(360, 836, 265),
      forge: feu(112, 918, 130), ecuries: ici(226, 920, 130),
      fades_lavoir: ici(664, 965, 215), capitaine: ici(818, 958, 125),
      halle_sel: ici(152, 1125, 165), caravanserail: feu(310, 1125, 165),
      demeure_7: ici(780, 1160, 318),
      demeure_1: feu(562, 1341, 218), fades_champignonniere: ici(740, 1337, 210),
      fades_porte_eau: ici(520, 1482, 240),
    },
    sols: [
      rond(716, 380, 90, 19), rond(492, 411, 105, 21), rond(615, 478, 117, 28), rond(352, 517, 125, 32), rond(862, 568, 124, 34), rond(483, 620, 128, 40),
      rond(212, 688, 125, 38), rond(738, 710, 151, 40), rond(360, 794, 143, 45), rond(170, 875, 122, 52), rond(725, 908, 158, 62), rond(232, 1076, 168, 62),
      rond(780, 1098, 184, 67), rond(640, 1278, 200, 74), rond(524, 1430, 136, 66),
    ],
    murs: [
      { dessin: 'palissade', p: ici(520, 1482, 232), des: 0, jusque: 1 },
      { dessin: 'bastion-fades', p: ici(214, 1412, 110), des: 1, jusque: 1, rang: 1415 },
      { dessin: 'bastion-fades', p: ici(782, 1428, 110), des: 1, jusque: 1, rang: 1430 },
      { dessin: 'tours', p: ici(520, 1482, 232), des: 2 },
      { dessin: 'bastion-fades', p: ici(216, 1416, 145), des: 2, rang: 1418 },
      { dessin: 'bastion-fades', p: ici(410, 1420, 140), des: 2, rang: 1422 },
      { dessin: 'bastion-fades', p: ici(780, 1432, 145), des: 2, rang: 1434 },
      { dessin: 'donjon-citadelle', p: ici(392, 1342, 105), des: 3, jusque: 3, rang: 1380 },
      { dessin: 'bastion-fades', p: ici(60, 996, 100), des: 3, rang: 1000 },
      { dessin: 'bastion-fades', p: ici(338, 992, 100), des: 3, rang: 998 },
      { dessin: 'donjon-chateau', p: ici(388, 1348, 160), des: 4, rang: 1380 },
      { dessin: 'bastion-fades', p: ici(822, 470, 85), des: 4, rang: 474 },
      { dessin: 'bastion-fades', p: ici(330, 436, 80), des: 4, rang: 440 },
    ],
    courtines: [
      mur(0, [0, 1348, 64], [214, 1406, 68], [414, 1412, 66]),
      mur(0, [622, 1476, 70], [782, 1424, 68], [1024, 1334, 62]),
      mur(3, [60, 992, 44], [338, 988, 44]),
      mur(4, [822, 466, 36], [1024, 520, 38]),
      mur(4, [212, 480, 34], [330, 432, 32], [420, 396, 30]),
    ],
    garnison: { taille: 58, en: [[470, 1510], [532, 1522], [408, 1500], [594, 1524], [346, 1490], [652, 1510], [440, 1540]] },
    sentiers: [
      { taille: 32, pts: [[300, 916], [370, 940], [450, 966], [548, 962]] },
      { taille: 38, pts: [[120, 1128], [230, 1138], [340, 1126]] },
      { taille: 30, pts: [[620, 740], [738, 750], [860, 738]] },
    ],
    cheminees: [],
    vols: [{ x: 260, y: 260, z: 60, r: 2.4 }],
  },
};

export function planDe(f: FactionId, portrait: boolean): Plan {
  return PLANS[portrait ? `${f}-portrait` : f]!;
}

export const DEFENSES = ['palissade', 'rempart', 'tours', 'citadelle', 'chateau'];

/** Le dessin des courtines à ce niveau de défense : du bois, puis la pierre du Granit, les racines de l'Ermitage ou le granite sombre des Fades. */
export const panDe = (f: FactionId, niveau: number): string => (niveau < 1 ? 'enceinte-palissade' : f === 'fades' ? 'enceinte-fades' : f === 'ermitage' ? 'enceinte-racines' : 'enceinte-rempart');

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
  return 1;
}

/** Dessin d'un bâtiment. */
export function modeleDe(id: BuildingId): string {
  return id.replace(/_/g, '-');
}
