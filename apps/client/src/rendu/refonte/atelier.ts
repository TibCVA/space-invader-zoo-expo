import { joindre } from './allege.js';
import { borner } from './attente.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { habiller, retenir } from '../communs.js';
import { guetter } from '../modeles.js';
import { loupEnJeu } from './loup.js';
import { gouacheDuLoup, pelage } from './pelage.js';

const origine = '/modeles/refonte/';
const formes = new Map<string, Promise<THREE.SkinnedMesh>>();
const toiles = new Map<string, Promise<THREE.Texture>>();
guetter(formes);
guetter(toiles);

/** Une peinture pour toutes les instances d’un même personnage, sans carte de relief supplémentaire.
 * Les quatre composantes de _fini sont rugosité, métal, part de livrée et lueur.
 * L'encre reste attachée aux UV quand un membre tourne. */
function matiere(map: THREE.Texture, horsCarte: boolean, patron: boolean) {
  const vecteur = () => ({ value: new THREE.Vector4(0, 0, 0, 0) });
  const u = { livree: vecteur(), eclat: vecteur(), contour: vecteur(), peint: vecteur(), presence: { value: 1 } };
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, side: THREE.DoubleSide });
  m.userData = u;
  return habiller(m, {
    horsCarte, neige: false, ombre: 0.68, uniforms: u,
    sommetDecl: 'attribute vec4 _fini; varying vec4 vFini;',
    sommet: 'vFini=_fini;',
    fragDecl: 'varying vec4 vFini; uniform vec4 livree,eclat,contour,peint; uniform float presence;',
    fragCouleur: /* glsl */ `
      if(presence < fract(dot(floor(gl_FragCoord.xy),vec2(.75488,.56984)))) discard;
      vec3 encre=texture2D(map,vMapUv,-.46).rgb;
      float densite=dot(encre,vec3(.26,.61,.13));
    `,
    fragRugosite: /* glsl */ `
      vec3 ton=vColor.rgb;
      vec3 teinte=${patron ? 'ton*clamp(1.+(densite-.68)*3.8,.09,2.1)' : 'encre*pow(ton,vec3(.68))*1.82'};
      if (vFini.b > .0 && livree.w > .0) {
        teinte=mix(teinte,livree.rgb*pow(max(encre.r,.001),.77)*2.24,vFini.b*livree.w);
      }
      diffuseColor.rgb=mix(teinte,eclat.rgb,eclat.a*.72);
      roughnessFactor=clamp(vFini.r+.16*(.24-densite),.24,1.);`,
    fragMetal: 'metalnessFactor=vFini.g*.78;',
    fragNormale: /* glsl */ `
      vec3 a=dFdx(-vViewPosition), b=dFdy(-vViewPosition);
      vec3 r=cross(b,normal), s=cross(normal,a);
      float det=dot(a,r);
      vec3 pente=sign(det)*(r*dFdx(densite)+s*dFdy(densite));
      normal=normalize(normal-pente*.0012/max(abs(det),1e-6));`,
    fragEmission: /* glsl */ `
      float bord=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),3.);
      float ciel=smoothstep(-.12,.8,inverseTransformDirection(normal,viewMatrix).y);
      totalEmissiveRadiance+=bord*(mix(vec3(.008,.005,.003),vec3(.29,.16,.055),ciel)*(1.-.75*uNuit)+contour.rgb*contour.a);
      totalEmissiveRadiance+=diffuseColor.rgb*(vFini.a+.27*(1.-.57*uNuit));
      diffuseColor.rgb*=1.-.58*bord;`,
    fragFin: /* glsl */ `
      outgoingLight=mix(outgoingLight,diffuseColor.rgb*peint.rgb*(.86+.3*dot(normal,vec3(-.5,.6,.62)))+eclat.rgb*eclat.a*.5,peint.a);`,
  });
}

async function lire<T>(fichier: string, decoder: (r: Response) => Promise<T>): Promise<T> {
  return borner(fichier, async (signal) => {
    const r = await fetch(fichier.startsWith('/') ? fichier : origine + fichier, { signal });
    if (!r.ok) throw new Error(`${fichier} HTTP ${r.status}`);
    return decoder(r);
  });
}

async function encre(nom: string, patron: boolean): Promise<THREE.Texture> {
  const cote = patron ? 512 : 640;
  return lire(patron ? 'encres.webp' : `/img/creatures/${nom}.webp?refonte=1`, async (r) => {
    const toile = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    if (toile.width !== cote || toile.height !== cote) {
      toile.close();
      throw new Error('Atlas incomplet');
    }
    const t = new THREE.Texture(toile);
    if (!patron) t.colorSpace = THREE.SRGBColorSpace;
    t.flipY = false;
    t.needsUpdate = true;
    return t;
  });
}

async function forme(nom: string): Promise<THREE.SkinnedMesh> {
  return lire(nom + '.glb', async (r) => {
    // GLB sans image ni extension de compression. Aucun ouvrier ou URL temporaire.
    const { scene } = await new GLTFLoader().parseAsync(await r.arrayBuffer(), '');
    const peau = scene.children.find((c) => c instanceof THREE.SkinnedMesh);
    if (!(peau instanceof THREE.SkinnedMesh) || !peau.skeleton.bones.length || !peau.geometry.index ||
        ['normal', 'uv', 'color', '_fini', 'skinIndex', 'skinWeight'].some((a) => !peau.geometry.hasAttribute(a))) {
      throw new Error('Volume incomplet');
    }
    // Les deux racines du GLB sont à l'identité. Les réunir avant le clonage.
    peau.add(peau.skeleton.bones[0]!);
    return peau;
  });
}

/** Le loup et sa version légère. Si elle manque, le loup complet sert partout. */
async function formeDuLoup(volume: string): Promise<THREE.SkinnedMesh> {
  const [peau, leger] = await Promise.all([forme(volume), lire(volume + '-leger.bin', (r) => r.arrayBuffer()).catch(() => null)]);
  if (leger) {
    try {
      joindre(peau.geometry, new Uint16Array(leger));
    } catch (erreur) {
      console.warn('[refonte]', volume, 'sans version légère', erreur);
    }
  }
  return peau;
}

const VOLUME_DU_LOUP = 'bois-noirs';
/** Le volume du loup, gardé pour toute la page : la prise d'avance et la première meute demandent le même. */
export const volumeDuLoup = (): Promise<THREE.SkinnedMesh> => retenir(formes, VOLUME_DU_LOUP, () => formeDuLoup(VOLUME_DU_LOUP));

export async function chargerFigure(nom: string, horsCarte: boolean): Promise<THREE.SkinnedMesh> {
  const patron = nom !== 'granit_t3' && nom !== 'heros_paul' && nom !== 'ermitage_t3';
  const loup = loupEnJeu(nom);
  const [modele, t] = await Promise.all([
    loup ? volumeDuLoup() : retenir(formes, nom, () => forme(nom)),
    loup ? gouacheDuLoup() : retenir(toiles, nom, () => encre(nom, patron)),
  ]);
  const peau = clone(modele) as THREE.SkinnedMesh;
  const m = loup ? pelage(t, horsCarte) : matiere(t, horsCarte, patron);
  if (!m.map?.image) throw new Error('Lavis absent');
  peau.material = m;
  return peau;
}
