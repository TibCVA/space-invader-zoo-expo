/**
 * Banc photo des lieux en volume (développement seulement, hors du jeu livré) :
 * `tools/lieux3d/voir.mjs` y prend chaque modèle sous la vraie lumière du jeu.
 */
import * as THREE from 'three';
import { Ambiance } from './rendu/ambiance.js';
import { ficheBatie, reglerMatieres } from './rendu/batisse.js';
import { communs, habiller } from './rendu/communs.js';
import { dessin, exemplaire } from './rendu/modeles.js';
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
Object.assign(window, { planche });
