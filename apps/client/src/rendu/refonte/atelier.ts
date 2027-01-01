import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { habiller, retenir } from '../communs.js';
import { guetter } from '../modeles.js';

const origine = '/modeles/refonte/';
const formes = new Map<string, Promise<THREE.SkinnedMesh>>();
const toiles = new Map<string, Promise<THREE.Texture>>();
guetter(formes);
guetter(toiles);

/** Un seul atlas de lavis, avec ses étages, partagé par toutes les troupes.
 * Les quatre composantes de _fini sont rugosité, métal, part de livrée et lueur.
 * L'encre reste attachée aux UV quand un membre tourne. */
function matiere(map: THREE.Texture, horsCarte: boolean) {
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
      float densite=texture2D(map,vMapUv).r;
    `,
    fragRugosite: /* glsl */ `
      vec3 ton=vColor.rgb;
      ton=mix(ton,livree.rgb*ton.r*1.5,livree.w*vFini.b);
      diffuseColor.rgb=mix(ton*clamp(1.+(densite-.68)*3.8,.09,2.1),eclat.rgb,eclat.a*.72);
      roughnessFactor=clamp(vFini.r+.24*(.68-densite),.24,1.);`,
    fragMetal: 'metalnessFactor=vFini.g;',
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
      totalEmissiveRadiance+=diffuseColor.rgb*(vFini.a+.16*(1.-.46*uNuit));
      diffuseColor.rgb*=1.-.82*bord;`,
    fragFin: /* glsl */ `
      outgoingLight=mix(outgoingLight,diffuseColor.rgb*peint.rgb*(.86+.3*dot(normal,vec3(-.5,.6,.62)))+eclat.rgb*eclat.a*.5,peint.a);`,
  });
}

async function lire<T>(fichier: string, decoder: (r: Response) => Promise<T>): Promise<T> {
  const controle = new AbortController();
  let attente: ReturnType<typeof setTimeout> | undefined;
  try {
    const reponse = fetch(origine + fichier, { signal: controle.signal }).then((r) => {
      if (!r.ok) throw new Error(`${fichier} HTTP ${r.status}`);
      return decoder(r);
    });
    return await Promise.race([reponse, new Promise<never>((_, rejeter) => {
      attente = setTimeout(() => {
        controle.abort();
        rejeter(new Error('Délai dépassé pour ' + fichier));
      }, 12000);
    })]);
  } finally {
    clearTimeout(attente);
  }
}

async function encre(): Promise<THREE.Texture> {
  return lire('encres.webp', async (r) => {
    const toile = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' });
    if (toile.width !== 512 || toile.height !== 512) {
      toile.close();
      throw new Error('Atlas incomplet');
    }
    const t = new THREE.Texture(toile);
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

export async function chargerFigure(nom: string, horsCarte: boolean): Promise<THREE.SkinnedMesh> {
  const [modele, t] = await Promise.all([retenir(formes, nom, () => forme(nom)), retenir(toiles, 'encres', encre)]);
  const peau = clone(modele) as THREE.SkinnedMesh;
  const m = matiere(t, horsCarte);
  if (!m.map?.image) throw new Error('Lavis absent');
  peau.material = m;
  return peau;
}
