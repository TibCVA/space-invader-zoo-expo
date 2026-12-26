/**
 * Le pays inconnu : une vieille carte à l'encre, dressée par douze cousins qui
 * n'étaient d'accord sur rien. Tant qu'une terre n'est pas explorée, c'est ce
 * parchemin que l'on voit ; le vrai pays apparaît là où passent les héros.
 *
 * Tout est dessiné une fois, au chargement, à partir du relief véritable :
 * sommets, forêts, rivières et noms sont à leur place.
 */
import { TERRAINS, type WorldMap } from '@auvergne/engine';
import { alea, bruit2, PEINTURE, type Relief } from './relief.js';

/** marge de papier autour du pays, en cases */
export const MARGE = 12;

/**
 * Les encres. Pour la mini-carte on peint en vraies couleurs ; pour le pays, on
 * range chaque encre dans un canal (r brune, g rouge, b papier nu) et la matière
 * affûte les traits à toutes les distances : le dessin reste net de tout près.
 */
interface Encres {
  brune: string;
  rouge: string;
  nu: string;
  lavis: string;
  halo: string;
}
const CANAUX: Encres = { brune: '#f00', rouge: '#0f0', nu: '#00f', lavis: 'rgba(255,0,0,.4)', halo: 'rgba(0,0,255,.8)' };
const COULEURS: Encres = { brune: '#3a2413', rouge: '#7c2618', nu: '#c3a673', lavis: 'rgba(58,36,19,.45)', halo: 'rgba(196,167,116,.9)' };

interface Nom {
  texte: string;
  x: number;
  y: number;
  corps: number;
  pente?: number;
  espace?: number;
}

/** Les villages, tels qu'on les lit de haut. */
const LIEUX: readonly (Nom & { signe: 'ville' | 'hameau' | 'croix' | 'lac' })[] = [
  { texte: 'Arconsat', x: 51, y: 11, corps: 2.1, signe: 'ville' },
  { texte: 'Chabreloche', x: 40, y: 21, corps: 2.4, signe: 'ville' },
  { texte: 'Le Lac', x: 49, y: 42, corps: 2.6, signe: 'lac' },
  { texte: 'Cervières', x: 94, y: 52, corps: 2.3, signe: 'ville' },
  { texte: 'Viscomtat', x: 26, y: 73, corps: 2.1, signe: 'ville' },
  { texte: 'Noirétable', x: 89, y: 84, corps: 2.1, signe: 'ville' },
  { texte: 'Notre-Dame de l’Hermitage', x: 55, y: 111, corps: 1.5, signe: 'croix' },
  { texte: 'Vollore-Montagne', x: 24, y: 117, corps: 1.7, signe: 'hameau' },
  { texte: 'La Renaudie', x: 58, y: 167, corps: 2.1, signe: 'ville' },
];

const PAYS: readonly Nom[] = [
  { texte: 'BOIS NOIRS', x: 66, y: 68, corps: 4.4, pente: -0.16, espace: 1.5 },
  { texte: 'HAUTS D’ARCONSAT', x: 78, y: 8, corps: 2.2, pente: 0.05, espace: 0.7 },
  { texte: 'LES TROIS ROCHERS', x: 27, y: 96, corps: 2, pente: 0.1, espace: 0.6 },
  { texte: 'MARCHE DE LA RENAUDIE', x: 62, y: 150, corps: 2.5, pente: -0.07, espace: 0.8 },
  { texte: 'PAMOLE', x: 34, y: 132, corps: 2.4, pente: 0.12, espace: 0.9 },
  { texte: 'PAYS DE NOIRÉTABLE', x: 96, y: 98, corps: 2, pente: -0.08, espace: 0.6 },
];

/** Notes laissées dans la marge par des cousins sûrs d'eux. */
const NOTES: readonly Nom[] = [
  { texte: 'Chemin noté 2 sur 10. — Thibaut', x: 66, y: 20, corps: 1.25, pente: -0.09 },
  { texte: 'Perdu ici : une bourse, un gant, un cheval. — Loïc', x: 70, y: 38, corps: 1.2, pente: 0.05 },
  { texte: 'À partir d’ici, c’est moi qui décide. — Paul', x: 24, y: 34, corps: 1.2, pente: -0.06 },
  { texte: 'Raccourci. Enfin, je crois. — Thomas', x: 40, y: 60, corps: 1.2, pente: 0.1 },
  { texte: 'Montée faite en 38 minutes, avec les blessés. — Clotilde', x: 76, y: 76, corps: 1.15, pente: -0.05 },
  { texte: 'Jolie vue. Désormais payante. — Anastasia', x: 90, y: 66, corps: 1.2, pente: 0.07 },
  { texte: 'Sangliers (bien élevés)', x: 40, y: 84, corps: 1.15, pente: -0.1 },
  { texte: 'Les loups disent bonjour. — Roxane', x: 74, y: 118, corps: 1.2, pente: 0.06 },
  { texte: 'Ici, on se tait. Ou on rit doucement. — Caroline', x: 50, y: 103, corps: 1.15, pente: -0.04 },
  { texte: 'Oui, bien sûr qu’il y a un pont. — Alice', x: 38, y: 143, corps: 1.2, pente: 0.05 },
  { texte: 'Prévoir quarante et un couteaux. — Matthieu', x: 84, y: 132, corps: 1.2, pente: -0.08 },
  { texte: 'J’étais déjà passée. — Agathe', x: 78, y: 162, corps: 1.2, pente: 0.07 },
  { texte: 'Eau excellente. Je répare. — Mathilde', x: 28, y: 52, corps: 1.15, pente: 0.04 },
];

const surface = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const cv = document.createElement('canvas');
  cv.width = Math.round(w);
  cv.height = Math.round(h);
  return [cv, cv.getContext('2d')!];
};

/** Trait de plume : une ligne qui tremble un peu et dont l'épaisseur respire. */
function plume(c: CanvasRenderingContext2D, pts: readonly [number, number][], e: number, graine: number): void {
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1]!, pts[i]!];
    c.lineWidth = e * (0.7 + alea(graine, i, 3) * 0.7);
    c.beginPath();
    c.moveTo(a[0], a[1]);
    c.lineTo(b[0], b[1]);
    c.stroke();
  }
}

function sapin(c: CanvasRenderingContext2D, k: Encres, x: number, y: number, t: number, g: number): void {
  c.beginPath();
  c.moveTo(x, y - t);
  c.lineTo(x - t * 0.36, y - t * 0.12);
  c.lineTo(x + t * 0.36, y - t * 0.12);
  c.closePath();
  c.fillStyle = k.nu;
  c.fill();
  c.lineWidth = t * 0.085;
  c.stroke();
  c.beginPath();
  c.moveTo(x, y - t);
  for (let i = 0; i < 4; i++) c.lineTo(x + t * (0.09 + i * 0.08) * (i % 2 ? 0.35 : 1), y - t * (0.8 - i * 0.2));
  c.lineTo(x + t * 0.34, y - t * 0.12);
  c.lineTo(x + t * 0.06, y - t * 0.12);
  c.closePath();
  c.fillStyle = g > 0.5 ? k.brune : k.lavis;
  c.fill();
  c.beginPath();
  c.moveTo(x, y - t * 0.12);
  c.lineTo(x, y + t * 0.06);
  c.stroke();
}

function montagne(c: CanvasRenderingContext2D, k: Encres, x: number, y: number, t: number, g: number): void {
  const p: [number, number][] = [[-1, 0], [-0.62, -0.42], [-0.4, -0.5], [-0.12, -0.98], [0.08, -1.05], [0.3, -0.66], [0.52, -0.52], [1, 0]];
  const q = p.map(([a, b], i): [number, number] => [x + (a + (alea(g, i) - 0.5) * 0.12) * t, y + (b + (alea(g, i, 5) - 0.5) * 0.12) * t]);
  c.beginPath();
  q.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b)));
  c.closePath();
  c.fillStyle = k.nu;
  c.fill();
  c.beginPath();
  q.slice(4).forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b)));
  c.lineTo(x + 0.16 * t, y);
  c.closePath();
  c.fillStyle = k.lavis;
  c.fill();
  plume(c, q, t * 0.075, g);
  /* l'ombre, en hachures sur le versant de droite */
  c.lineWidth = Math.max(1.3, t * 0.04);
  for (let i = 0; i < 7; i++) {
    const u = i / 7;
    const haut = -1 + u * 0.72;
    c.beginPath();
    c.moveTo(x + (0.08 + u * 0.46) * t, y + haut * t);
    c.lineTo(x + (0.02 + u * 0.4 + 0.1) * t, y + Math.min(-0.03, haut + 0.5 + alea(g, i, 9) * 0.2) * t);
    c.stroke();
  }
}

function village(c: CanvasRenderingContext2D, k: Encres, x: number, y: number, t: number, signe: string): void {
  c.lineWidth = t * 0.085;
  c.fillStyle = k.nu;
  const boite = (a: number, b: number, w: number, h: number, toit: number): void => {
    c.beginPath();
    c.moveTo(x + a * t, y + b * t);
    c.lineTo(x + a * t, y + (b - h) * t);
    c.lineTo(x + (a + w / 2) * t, y + (b - h - toit) * t);
    c.lineTo(x + (a + w) * t, y + (b - h) * t);
    c.lineTo(x + (a + w) * t, y + b * t);
    c.closePath();
    c.fill();
    c.stroke();
  };
  if (signe === 'croix') {
    boite(-0.4, 0, 0.8, 0.5, 0.35);
    c.beginPath();
    c.moveTo(x, y - 0.85 * t);
    c.lineTo(x, y - 1.35 * t);
    c.moveTo(x - 0.16 * t, y - 1.18 * t);
    c.lineTo(x + 0.16 * t, y - 1.18 * t);
    c.stroke();
    return;
  }
  boite(-0.95, 0, 0.6, 0.4, 0.3);
  if (signe === 'ville') {
    boite(-0.32, 0, 0.5, 1.15, 0.5);
    boite(0.22, 0, 0.72, 0.5, 0.32);
    c.fillStyle = k.rouge;
    c.beginPath();
    c.moveTo(x - 0.07 * t, y - 1.62 * t);
    c.lineTo(x - 0.07 * t, y - 2.1 * t);
    c.lineTo(x + 0.4 * t, y - 1.95 * t);
    c.lineTo(x - 0.07 * t, y - 1.8 * t);
    c.fill();
    c.stroke();
  } else boite(-0.22, 0, 0.7, 0.55, 0.34);
}

/** La bête du Lac : personne ne l'a vue, tout le monde l'a dessinée. */
function serpent(c: CanvasRenderingContext2D, e: Encres, x: number, y: number, t: number): void {
  c.lineWidth = t * 0.09;
  c.fillStyle = e.nu;
  for (const [d, r] of [[2.1, 0.3], [1.2, 0.46]] as const) {
    c.beginPath();
    c.arc(x + d * t, y, r * t, Math.PI, 0);
    c.fill();
    c.stroke();
  }
  c.beginPath();
  c.moveTo(x + 0.4 * t, y);
  c.bezierCurveTo(x + 0.5 * t, y - 1.1 * t, x - 0.1 * t, y - 1.5 * t, x - 0.55 * t, y - 1.15 * t);
  c.lineTo(x - 0.95 * t, y - 0.95 * t);
  c.lineTo(x - 0.4 * t, y - 0.86 * t);
  c.bezierCurveTo(x - 0.05 * t, y - 0.95 * t, x + 0.1 * t, y - 0.6 * t, x, y);
  c.fill();
  c.stroke();
  c.beginPath();
  for (let k = -2; k < 7; k++) {
    c.moveTo(x + k * 0.42 * t, y + 0.14 * t);
    c.quadraticCurveTo(x + (k + 0.25) * 0.42 * t, y - 0.02 * t, x + (k + 0.6) * 0.42 * t, y + 0.14 * t);
  }
  c.stroke();
}

function ecrire(c: CanvasRenderingContext2D, k: Encres, n: Nom, E: number, police: string, couleur: string, halo = true): void {
  c.save();
  c.translate((n.x + 0.5) * E, (n.y + 0.5) * E);
  c.rotate(n.pente ?? 0);
  c.font = `${police.replace('$', String(n.corps * E))}`;
  if ('letterSpacing' in c) c.letterSpacing = `${(n.espace ?? 0) * E}px`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  if (halo) {
    c.lineJoin = 'round';
    c.strokeStyle = k.halo;
    c.lineWidth = Math.min(0.5, n.corps * 0.22) * E;
    c.strokeText(n.texte, 0, 0);
  }
  c.fillStyle = couleur;
  c.fillText(n.texte, 0, 0);
  c.restore();
}

/** Le lavis : ton du papier, ombre des reliefs, lavis d'eau et de forêt. */
function lavis(monde: WorldMap, r: Relief): HTMLCanvasElement {
  const F = 4;
  const w = (monde.cols + MARGE * 2) * F;
  const h = (monde.rows + MARGE * 2) * F;
  const [cv, c] = surface(w, h);
  const im = c.createImageData(w, h);
  const foret = TERRAINS.indexOf('foret');
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = i / F - MARGE;
      const z = j / F - MARGE;
      const dans = x > 0 && z > 0 && x < monde.cols - 1 && z < monde.rows - 1;
      const tache = (bruit2(x * 0.07 + 9, z * 0.07) - 0.5) * 26 + (bruit2(x * 0.31, z * 0.31 + 40) - 0.5) * 11;
      let [R, V, B] = [196 + tache, 167 + tache * 0.95, 116 + tache * 0.8];
      if (dans) {
        const ombre = (r.hauteur(x + 0.8, z + 0.8) - r.hauteur(x - 0.8, z - 0.8)) * 15;
        const o = Math.max(-34, Math.min(20, -ombre));
        R += o;
        V += o;
        B += o * 0.9;
        if (monde.terrain[Math.floor(z) * monde.cols + Math.floor(x)] === foret) {
          R -= 17;
          V -= 8;
          B -= 13;
        }
        const eau = 1 - Math.min(1, Math.max(0, (r.peint(x, z, 2) - 0.36) * 5));
        R += (112 - R) * eau * 0.6;
        V += (128 - V) * eau * 0.6;
        B += (126 - B) * eau * 0.6;
      }
      const k = (j * w + i) * 4;
      im.data[k] = R;
      im.data[k + 1] = V;
      im.data[k + 2] = B;
      im.data[k + 3] = 255;
    }
  c.putImageData(im, 0, 0);
  return cv;
}

/** Les rives, à la plume : contour de l'eau par carrés marchants. */
function rivieres(c: CanvasRenderingContext2D, e: Encres, r: Relief, E: number): void {
  const w = r.cols * PEINTURE;
  const h = r.rows * PEINTURE;
  const v = (i: number, j: number): number => r.peinture[(j * w + i) * 4 + 2]! - 128;
  const k = E / PEINTURE;
  c.beginPath();
  for (let j = 0; j < h - 2; j += 2)
    for (let i = 0; i < w - 2; i += 2) {
      const [a, b, d, f] = [v(i, j), v(i + 2, j), v(i + 2, j + 2), v(i, j + 2)];
      const p: [number, number][] = [];
      if (a > 0 !== b > 0) p.push([i + (2 * a) / (a - b), j]);
      if (b > 0 !== d > 0) p.push([i + 2, j + (2 * b) / (b - d)]);
      if (d > 0 !== f > 0) p.push([i + (2 * f) / (f - d), j + 2]);
      if (f > 0 !== a > 0) p.push([i, j + (2 * a) / (a - f)]);
      for (let q = 0; q + 1 < p.length; q += 2) {
        c.moveTo(p[q]![0] * k, p[q]![1] * k);
        c.lineTo(p[q + 1]![0] * k, p[q + 1]![1] * k);
      }
    }
  c.strokeStyle = e.brune;
  c.lineWidth = Math.max(1.2, E * 0.11);
  c.stroke();
}

function roseDesVents(c: CanvasRenderingContext2D, e: Encres, x: number, y: number, t: number): void {
  c.save();
  c.translate(x, y);
  c.strokeStyle = e.brune;
  c.lineWidth = t * 0.035;
  for (const r of [0.98, 0.9, 0.42]) {
    c.beginPath();
    c.arc(0, 0, r * t, 0, 7);
    c.stroke();
  }
  for (let k = 0; k < 16; k++) {
    const l = k % 4 === 0 ? 1.28 : k % 2 === 0 ? 0.86 : 0.6;
    c.save();
    c.rotate((k * Math.PI) / 8);
    for (const cote of [-1, 1]) {
      c.beginPath();
      c.moveTo(0, -l * t);
      c.lineTo(cote * 0.13 * t, -0.18 * t);
      c.lineTo(0, 0);
      c.closePath();
      c.fillStyle = cote > 0 ? e.brune : k === 0 ? e.rouge : e.nu;
      c.fill();
      c.stroke();
    }
    c.restore();
  }
  c.restore();
}

/** Le lavis seul, en couleurs : la matière l'étale sous les encres. */
export const peindreLavis = lavis;

/**
 * Dessine la carte ancienne. `E` = points par case. Avec `canaux`, les encres
 * sont rangées par canal sur fond noir ; sinon c'est la mini-carte, en couleurs,
 * sans texte et à gros signes.
 */
export function peindreParchemin(monde: WorldMap, r: Relief, E: number, canaux = true): HTMLCanvasElement {
  const [cv, c] = surface((monde.cols + MARGE * 2) * E, (monde.rows + MARGE * 2) * E);
  const k = canaux ? CANAUX : COULEURS;
  if (canaux) {
    c.fillStyle = '#000';
    c.fillRect(0, 0, cv.width, cv.height);
  } else {
    c.imageSmoothingQuality = 'high';
    c.drawImage(lavis(monde, r), 0, 0, cv.width, cv.height);
  }
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.strokeStyle = k.brune;
  for (const [d, e] of [[2.2, 0.34], [1.5, 0.12]] as const) {
    c.lineWidth = e * E;
    c.strokeRect((MARGE - d) * E, (MARGE - d) * E, (monde.cols + d * 2) * E, (monde.rows + d * 2) * E);
  }
  c.save();
  c.translate(MARGE * E, MARGE * E);
  c.save();
  c.beginPath();
  c.rect(-E, -E, (monde.cols + 2) * E, (monde.rows + 2) * E);
  c.clip();
  rivieres(c, k, r, E);
  /* sommets et sapins, du fond vers l'avant */
  const T = canaux ? 1 : 2.2;
  const pas = canaux ? 1 : 2;
  const [foret, falaise, rocher] = [TERRAINS.indexOf('foret'), TERRAINS.indexOf('falaise'), TERRAINS.indexOf('rocher')];
  c.strokeStyle = k.brune;
  const pris = new Uint8Array(monde.cols * monde.rows);
  const signes: { y: number; f: () => void }[] = [];
  const cases = Array.from({ length: monde.cols * monde.rows }, (_, i) => i).sort((a, b) => monde.elevation[b]! - monde.elevation[a]!);
  const R = canaux ? 6 : 13;
  for (const i of cases) {
    const x = i % monde.cols;
    const y = Math.floor(i / monde.cols);
    const t = monde.terrain[i]!;
    if (pris[i] || x < 3 || y < 3 || x > monde.cols - 4 || y > monde.rows - 3) continue;
    if (t !== falaise && t !== rocher && monde.elevation[i]! < 960) continue;
    const taille = (1.3 + Math.min(2, Math.max(0, monde.elevation[i]! - 750) / 220)) * T * (0.8 + alea(x, y) * 0.4);
    for (let b = Math.max(0, y - R); b <= Math.min(monde.rows - 1, y + R); b++)
      for (let a = Math.max(0, x - R); a <= Math.min(monde.cols - 1, x + R); a++) if (Math.hypot(a - x, (b - y) * 1.35) < R) pris[b * monde.cols + a] = 1;
    signes.push({ y, f: () => montagne(c, k, (x + 0.5) * E, (y + 0.5) * E, taille * E, i) });
  }
  for (let y = 1; y < monde.rows - 1; y += pas)
    for (let x = 1; x < monde.cols - 1; x += pas) {
      if (monde.terrain[y * monde.cols + x] !== foret || alea(x, y, 2) > 0.5) continue;
      const [a, b] = [x + alea(x, y, 4), y + alea(x, y, 6)];
      signes.push({ y: b, f: () => sapin(c, k, a * E, b * E, (0.8 + alea(x, y, 8) * 0.7) * T * E, alea(x, y, 1)) });
    }
  signes.sort((a, b) => a.y - b.y).forEach((s) => s.f());
  c.restore();
  if (canaux) {
    const [capitale, main] = ["700 $px 'Cinzel',serif", "italic 600 $px 'EB Garamond',serif"];
    for (const p of PAYS) ecrire(c, k, p, E, capitale, k.brune);
    for (const l of LIEUX) {
      c.strokeStyle = k.brune;
      if (l.signe === 'lac') serpent(c, k, (l.x - 1) * E, (l.y + 0.4) * E, 1.5 * E);
      else village(c, k, (l.x + 0.5) * E, (l.y + 0.6) * E, 1.35 * E, l.signe);
      ecrire(c, k, { ...l, y: l.y + 1.1 + l.corps * 0.62 }, E, capitale, k.brune);
    }
    for (const n of NOTES) ecrire(c, k, n, E, main, k.rouge);
    roseDesVents(c, k, (monde.cols - 9) * E, (monde.rows - 10) * E, 4.6 * E);
    ecrire(c, k, { texte: 'LES COMTES DU FOREZ', x: monde.cols / 2, y: -6.2, corps: 3.6, espace: 0.6 }, E, capitale, k.brune, false);
    ecrire(c, k, { texte: 'Carte véridique du comté, dressée par douze cousins qui n’étaient d’accord sur rien', x: monde.cols / 2, y: monde.rows + 5.4, corps: 2, espace: 0 }, E, main, k.brune, false);
  }
  c.restore();
  return cv;
}
