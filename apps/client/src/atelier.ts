/**
 * Banc photo (développement seulement, hors du jeu livré) : `tools/lieux3d/voir.mjs` y prend chaque lieu en volume
 * sous la vraie lumière du jeu, `tools/attitudes.mjs` y fait jouer chaque créature et chaque cavalier.
 */
import type { FactionId } from '@auvergne/engine';
import * as THREE from 'three';
import { fondre, oublier } from './carte/chantier.js';
import { cite } from './carte/cites.js';
import { DEFENSES } from './cite/plan.js';
import { Ambiance } from './rendu/ambiance.js';
import { ficheBatie, reglerMatieres } from './rendu/batisse.js';
import { attitudesDe, cavalier, morphologie } from './rendu/bestiaire.js';
import { Cavalier } from './rendu/cavalier.js';
import { communs, habiller } from './rendu/communs.js';
import { Creature } from './rendu/creature.js';
import { Figurine, type Geste } from './rendu/figurine.js';
import { dessin, exemplaire, Garderobe } from './rendu/modeles.js';
import { Moteur, type Tableau } from './rendu/moteur.js';

const canevas = document.getElementById('vue') as HTMLCanvasElement;
const [L, H] = [640, 520];
canevas.style.width = `${L}px`;
canevas.style.height = `${H}px`;
const moteur = new Moteur(canevas);
reglerMatieres({ fines: moteur.qualite.texturesFines });
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, L / H, 0.1, 400);
const ambiance = new Ambiance(moteur.rendu, scene, 2048);
const sol = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2),
  habiller(new THREE.MeshStandardMaterial({ color: 0x55702e, roughness: 0.95 }), { horsCarte: true, fragCouleur: 'diffuseColor.rgb*=.75+.5*bruits(vMonde.xz*3.);' }),
);
sol.receiveShadow = true;
scene.add(sol);
communs.uNuages.value = 0;
const groupe = new THREE.Group();
scene.add(groupe);
const tableau: Tableau = {
  scene,
  camera,
  animer() {
    const e = moteur.post.etalonnage;
    Object.assign(e, { exposition: ambiance.exposition, saturation: ambiance.sature * 1.1, contraste: 1.05, halo: 0.5, vignette: 0, maquette: 0, occlusion: true, nuit: ambiance.nuit, voile: 0 });
  },
  activer: () => undefined,
  liberer: () => undefined,
};
moteur.montrer(tableau);

/** Prend une vue du groupe présent : hauteur du regard et azimut en degrés, `serre` = plus grand rapproche. */
function vue(heure: number, haut: number, azimut: number, serre: number): ImageData {
  ambiance.heure = heure;
  ambiance.appliquer(true);
  communs.uNuages.value = 0;
  const b = new THREE.Box3().setFromObject(groupe);
  const c = b.getCenter(new THREE.Vector3());
  const r = b.getSize(new THREE.Vector3()).length() / 2;
  const [h, a] = [THREE.MathUtils.degToRad(haut), THREE.MathUtils.degToRad(azimut)];
  const d = r / Math.sin(THREE.MathUtils.degToRad(16)) / serre;
  camera.position.set(c.x + Math.sin(a) * Math.cos(h) * d, c.y + Math.sin(h) * d, c.z + Math.cos(a) * Math.cos(h) * d);
  camera.lookAt(c);
  ambiance.portee = Math.max(2, r * 2);
  ambiance.suivre(c);
  camera.updateMatrixWorld();
  for (let i = 0; i < 2; i++) moteur.image(0.05);
  const t = document.createElement('canvas');
  t.width = L;
  t.height = H;
  const g = t.getContext('2d')!;
  g.drawImage(canevas, 0, 0, L, H);
  return g.getImageData(0, 0, L, H);
}

/** Un modèle détouré, pour les vignettes : pris sur un sol sombre puis sur un sol clair, l'écart dit ce qui est plein. */
async function detourer(nom: string, haut = 26, azimut = -30): Promise<string> {
  groupe.clear();
  groupe.add(await exemplaire(nom, 1.4));
  groupe.updateMatrixWorld(true);
  const terre = sol.material;
  const [noir, clair] = [0x000000, 0x707070].map((c) => {
    sol.material = new THREE.MeshBasicMaterial({ color: c }) as unknown as typeof terre;
    return vue(0.3, haut, azimut, 1.45);
  }) as [ImageData, ImageData];
  sol.material = terre;
  const ecart = (i: number): number => clair.data[i]! + clair.data[i + 1]! + clair.data[i + 2]! - noir.data[i]! - noir.data[i + 1]! - noir.data[i + 2]!;
  const fond = ecart(4 * (L * 20 + 20));
  for (let i = 0; i < noir.data.length; i += 4) {
    const a = Math.min(1, Math.max(0, 1 - ecart(i) / fond));
    for (let q = 0; q < 3; q++) noir.data[i + q] = Math.min(255, noir.data[i + q]! / Math.max(a, 0.05));
    noir.data[i + 3] = a < 0.06 ? 0 : a * 255;
  }
  const t = document.createElement('canvas');
  [t.width, t.height] = [L, H];
  t.getContext('2d')!.putImageData(noir, 0, 0);
  return t.toDataURL('image/png');
}

/** Une bande par modèle : la peinture d'origine, la vue de jeu, deux vues de près le jour, une la nuit. */
async function planche(noms: string[], detail = false): Promise<string> {
  const vues: [string, number, number, number, number][] = detail
    ? [['face', 0.3, 18, 0, 1.5], ['3/4 gauche', 0.3, 28, -45, 1.4], ['3/4 droite', 0.3, 28, 45, 1.4], ['dos', 0.3, 30, 180, 1.3], ['dessus', 0.3, 80, 0, 1.2], ['nuit', 1, 24, -25, 1.4]]
    : [['vue de jeu', 0.3, 50, 0, 1], ['jour', 0.3, 26, -32, 1.4], ['jour', 0.45, 26, 32, 1.4], ['nuit', 1, 30, -20, 1.4]];
  const t = document.createElement('canvas');
  t.width = L * (vues.length + 1);
  t.height = H * noms.length;
  const g = t.getContext('2d')!;
  g.fillStyle = '#2b2b30';
  g.fillRect(0, 0, t.width, t.height);
  g.font = '20px sans-serif';
  for (const [i, nom] of noms.entries()) {
    const im = new Image();
    im.src = dessin(nom);
    await im.decode().catch(() => undefined);
    const k = Math.min((L - 20) / (im.width || 1), (H - 20) / (im.height || 1));
    if (im.width) g.drawImage(im, 10, i * H + 10, im.width * k, im.height * k);
    const m = await exemplaire(nom, 1.4).catch((e: unknown) => String(e));
    groupe.clear();
    if (typeof m !== 'string') {
      groupe.add(m);
      groupe.updateMatrixWorld(true);
      for (const [j, [n, ...v]] of vues.entries()) {
        g.putImageData(vue(...(v as [number, number, number, number])), L * (j + 1), i * H);
        g.fillStyle = '#fff';
        g.fillText(n, L * (j + 1) + 10, i * H + 24);
      }
    }
    g.fillStyle = '#ffe28a';
    g.fillText(`${nom} ${typeof m === 'string' ? m : `${ficheBatie(nom)?.tri ?? 'peinture'}`}`, 12, i * H + 24);
  }
  return t.toDataURL('image/jpeg', 0.9);
}

/** Une créature : garde, élan, contact, retour, coup reçu, puis la chute jusqu'au corps à terre. Un cavalier : le repos, le galop, le sort. */
const SCENES: Record<'creature' | 'cavalier', readonly (readonly [nom: string, geste: Geste | 'galop' | null, instant: number])[]> = {
  creature: [['repos', null, 0.4], ['élan', 'assaut', 0.19], ['contact', 'assaut', 0.3], ['retour', 'assaut', 0.58], ['coup reçu', 'coup', 0.16], ['il cède', 'mort', 0.22], ['il tombe', 'mort', 0.33], ['à terre', 'mort', 2.4]],
  cavalier: [['repos', null, 0.4], ['galop', 'galop', 0.5], ['galop', 'galop', 0.58], ['galop', 'galop', 0.66], ['galop', 'galop', 0.74], ['sort', 'sort', 0.45], ['coup reçu', 'coup', 0.16], ['repos', null, 0.4]],
};
const COTE = 300;
const garderobe = new Garderobe(moteur.rendu);

/** Une ligne de huit images par figure, à l'échelle du champ de bataille. */
async function attitudes(noms: string[]): Promise<string> {
  const t = document.createElement('canvas');
  [t.width, t.height] = [COTE * 8, COTE * noms.length];
  const g = t.getContext('2d')!;
  g.font = '15px sans-serif';
  g.fillStyle = '#fff';
  canevas.style.width = canevas.style.height = `${COTE}px`;
  moteur.redimensionner();
  ambiance.heure = 0.3;
  ambiance.appliquer(true);
  for (const [i, nom] of noms.entries()) {
    const heros = nom.startsWith('heros_');
    const { morpho } = heros ? cavalier(nom.slice(6), 'ermitage', true) : { morpho: morphologie(nom) };
    for (const [j, [titre, geste, instant]] of SCENES[heros ? 'cavalier' : 'creature'].entries()) {
      const f = await Figurine.creer(nom, morpho, true);
      for (const q of attitudesDe(nom)) {
        const m = await garderobe.prendre(`${nom}_${q}`);
        if (m) f.apprendre(q, m);
      }
      f.livree(nom.startsWith('ermitage') ? '#3f7f3a' : '#b03324');
      groupe.clear();
      groupe.add(f.groupe);
      for (let s = 0; s < 0.5; s += 1 / 60) f.animer(1 / 60);
      f.marche = geste === 'galop';
      if (geste && geste !== 'galop') void f.jouer(geste);
      for (let s = 0; s < instant; s += 1 / 60) f.animer(1 / 60);
      const h = morpho.hauteur;
      camera.position.set(0, h * 0.5 + Math.sin(0.5) * h * 3.1, Math.cos(0.5) * h * 3.1);
      camera.lookAt(0, h * 0.4, 0);
      ambiance.portee = h * 2;
      ambiance.suivre(groupe.position);
      camera.updateMatrixWorld();
      for (let n = 0; n < 2; n++) moteur.image(0.01);
      g.drawImage(canevas, j * COTE, i * COTE, COTE, COTE);
      g.fillText(`${j ? '' : `${nom} : `}${titre}`, j * COTE + 8, i * COTE + 20);
      f.liberer();
    }
  }
  return t.toDataURL('image/jpeg', 0.9);
}

/** Un cavalier en volume, comme sur la carte : sa peinture d'abord, puis cinq caps, le galop, la nuit. */
const CAPS: readonly (readonly [titre: string, cap: number, galop: boolean, heure: number])[] = [['à droite', 90, false, 0.3], ['vers nous', 35, false, 0.3], ['de face', 0, false, 0.3], ['au loin', 145, false, 0.3], ['à gauche', -90, true, 0.3], ['galop', 90, true, 0.42], ['nuit', 60, false, 1]];
async function cavaliers(noms: string[], teinte = '#b03324', site = 48): Promise<string> {
  const t = document.createElement('canvas');
  [t.width, t.height] = [COTE * 8, COTE * noms.length];
  const g = t.getContext('2d')!;
  g.font = '15px sans-serif';
  g.fillStyle = '#fff';
  canevas.style.width = canevas.style.height = `${COTE}px`;
  moteur.redimensionner();
  for (const [i, nom] of noms.entries()) {
    const { morpho } = cavalier(nom.slice(6), 'ermitage', false);
    for (const [j, [titre, cap, galop, heure]] of [['peinture', 90, false, 0.3] as const, ...CAPS].entries()) {
      ambiance.heure = heure;
      ambiance.appliquer(true);
      const f = await (j ? Cavalier : Figurine).creer(nom, morpho);
      f.livree(teinte);
      f.contour(teinte, 2.4, 0.5);
      f.marche = galop;
      f.orienter((cap * Math.PI) / 180);
      groupe.clear();
      groupe.add(f.groupe);
      for (let s = 0; s < 0.6 + j * 0.05; s += 1 / 60) f.animer(1 / 60);
      const h = morpho.hauteur;
      const a = (site * Math.PI) / 180;
      camera.position.set(0, h * 0.45 + Math.sin(a) * h * 2.3, Math.cos(a) * h * 2.3);
      camera.lookAt(0, h * 0.42, 0);
      ambiance.portee = h * 2;
      ambiance.suivre(groupe.position);
      camera.updateMatrixWorld();
      for (let n = 0; n < 2; n++) moteur.image(0.01);
      g.drawImage(canevas, j * COTE, i * COTE, COTE, COTE);
      g.fillText(`${j ? '' : `${nom} : `}${titre}`, j * COTE + 8, i * COTE + 20);
      f.liberer();
    }
  }
  return t.toDataURL('image/jpeg', 0.92);
}
/** Un cavalier en mouvement : au repos, quatre temps de son galop, son virage, ses manies. Il avance pour de bon, et l'on voit ce qui traîne. */
async function chevauchees(noms: string[], teinte = '#b03324', site = 40, cote = COTE): Promise<string> {
  const vues: readonly (readonly [titre: string, cap: number, galop: boolean, attente: number])[] = [['repos', 90, false, 1.2], ['repos', 30, false, 1.7], ['galop', 90, true, 0.9], ['galop', 90, true, 0.98], ['galop', 90, true, 1.06], ['galop', 90, true, 1.14], ['vers nous', 25, true, 1], ['au loin', 200, true, 1], ['à gauche', 265, true, 1.03], ['cabré', 90, false, -1]];
  const t = document.createElement('canvas');
  [t.width, t.height] = [cote * vues.length, cote * noms.length];
  const g = t.getContext('2d')!;
  g.font = '15px sans-serif';
  g.fillStyle = '#fff';
  canevas.style.width = canevas.style.height = `${cote}px`;
  moteur.redimensionner();
  ambiance.heure = 0.3;
  ambiance.appliquer(true);
  for (const [i, nom] of noms.entries()) {
    const { morpho } = cavalier(nom.slice(6), 'ermitage', false);
    for (const [j, [titre, cap, galop, attente]] of vues.entries()) {
      const f = await Cavalier.creer(nom, morpho);
      f.livree(teinte);
      f.contour(teinte, 2.4, 0.5);
      f.marche = galop;
      f.galoper(4);
      const a = (cap * Math.PI) / 180;
      f.orienter(a);
      groupe.clear();
      groupe.add(f.groupe);
      if (attente < 0) void f.jouer('joie');
      for (let s = 0; s < (attente < 0 ? 0.5 : attente); s += 1 / 60) {
        communs.uT.value += 1 / 60;
        if (galop) f.groupe.position.add(new THREE.Vector3(Math.sin(a) / 15, 0, Math.cos(a) / 15));
        f.animer(1 / 60);
      }
      const h = morpho.hauteur;
      const p = (site * Math.PI) / 180;
      const { x, z } = f.groupe.position;
      camera.position.set(x, h * 0.45 + Math.sin(p) * h * 2.3, z + Math.cos(p) * h * 2.3);
      camera.lookAt(x, h * 0.42, z);
      ambiance.portee = h * 2;
      ambiance.suivre(f.groupe.position);
      camera.updateMatrixWorld();
      for (let n = 0; n < 2; n++) moteur.image(0.01);
      g.drawImage(canevas, j * cote, i * cote, cote, cote);
      g.fillText(j ? titre : `${nom} : ${titre}`, j * cote + 8, i * cote + 20);
      f.liberer();
    }
  }
  return t.toDataURL('image/jpeg', 0.92);
}
/** Des cités entières, aux six étapes de leur vie, comme la carte les fond. */
async function villes(clans: FactionId[], heures: number[] = [0.3]): Promise<string> {
  const vies = [0, 1, 2, 3, 4, 5].map((n) => ['taverne', ...DEFENSES.slice(0, n), ...['hotel_ville_1', 'hotel_ville_2', 'hotel_ville_3'].slice(0, n), ...(n > 1 ? ['marche', 'guilde_2'] : [])]);
  const t = document.createElement('canvas');
  [t.width, t.height] = [COTE * vies.length, COTE * clans.length * heures.length];
  const g = t.getContext('2d')!;
  canevas.style.width = canevas.style.height = `${COTE}px`;
  moteur.redimensionner();
  let i = 0;
  for (const f of clans)
    for (const heure of heures) {
      ambiance.heure = heure;
      ambiance.appliquer(true);
      for (const [j, vie] of vies.entries()) {
        const l = cite(f, [...vie, ...(j > 3 ? [`${f}_demeure_7`] : []), ...(j > 4 ? [`${f}_capitole`] : [])]);
        groupe.clear();
        groupe.add(await fondre(l.pieces));
        camera.position.set(0, 4.4, 4.4);
        camera.lookAt(0, 0.55, 0);
        ambiance.portee = 3;
        ambiance.suivre(groupe.position);
        camera.updateMatrixWorld();
        for (let n = 0; n < 2; n++) moteur.image(0.01);
        g.drawImage(canevas, j * COTE, i * COTE, COTE, COTE);
        oublier(groupe);
      }
      i++;
    }
  return t.toDataURL('image/jpeg', 0.9);
}

/** Une créature en volume : sa peinture d'abord, puis la même vue, et ce qu'on demande (un cap en degrés, un geste, un instant). */
type Vue = readonly [titre: string, cap: number, geste: Geste | 'marche' | null, instant: number, dresse?: number];
const VUES: readonly Vue[] = [['repos', 90, null, 0.6], ['vers nous', 40, null, 0.6], ['au loin', 135, null, 0.6], ['à gauche', -90, null, 0.6], ['marche', 90, 'marche', 0.62], ['élan', 90, 'assaut', 0.19], ['contact', 90, 'assaut', 0.3], ['à terre', 90, 'mort', 2]];
async function creatures(noms: string[], vues: readonly Vue[] = VUES, site = 34, cote = COTE, teinte?: string, heure = 0.3): Promise<string> {
  const t = document.createElement('canvas');
  [t.width, t.height] = [cote * (vues.length + 1), cote * noms.length];
  const g = t.getContext('2d')!;
  g.font = '15px sans-serif';
  g.fillStyle = '#fff';
  canevas.style.width = canevas.style.height = `${cote}px`;
  moteur.redimensionner();
  ambiance.heure = heure;
  ambiance.appliquer(true);
  for (const [i, nom] of noms.entries()) {
    const morpho = morphologie(nom);
    for (const [j, [titre, cap, geste, instant]] of [['peinture', 90, null, 0.6] as Vue, ...vues].entries()) {
      const f = await (j ? Creature : Figurine).creer(nom, morpho, true);
      if (teinte) f.livree(teinte);
      f.orienter((cap * Math.PI) / 180);
      groupe.clear();
      groupe.add(f.groupe);
      communs.uT.value = 3;
      for (let s = 0; s < 0.5; s += 1 / 60) f.animer(1 / 60);
      f.marche = geste === 'marche';
      if (f.marche) f.galoper(2.4);
      if (geste && geste !== 'marche') void f.jouer(geste);
      for (let s = 0; s < instant; s += 1 / 60) f.animer(1 / 60);
      const h = morpho.hauteur;
      const a = (site * Math.PI) / 180;
      camera.position.set(0, h * 0.45 + Math.sin(a) * h * 2.5, Math.cos(a) * h * 2.5);
      camera.lookAt(0, h * 0.42, 0);
      ambiance.portee = h * 2;
      ambiance.suivre(groupe.position);
      camera.updateMatrixWorld();
      for (let n = 0; n < 2; n++) moteur.image(0.0001);
      g.drawImage(canevas, j * cote, i * cote, cote, cote);
      g.fillText(`${j ? '' : `${nom} : `}${titre}`, j * cote + 8, i * cote + 20);
      f.liberer();
    }
  }
  return t.toDataURL('image/jpeg', 0.93);
}
Object.assign(window, { detourer, planche, attitudes, cavaliers, chevauchees, creatures, villes });
