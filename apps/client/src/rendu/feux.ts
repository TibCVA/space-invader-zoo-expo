/**
 * De vrais feux : le brasero, sa flamme qui danse, et la lumière chaude qu'il jette autour de lui.
 * La lumière passe par `communs.uBrasiers` : toutes les matières la reçoivent, sans lampe à calculer ni ombre à refaire.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { communs, GLSL_BRUIT, habiller } from './communs.js';

/** hauteur de la flamme au-dessus du sol */
const FOYER = 0.5;

const FLAMME_V = /* glsl */ `
uniform float uT; varying vec2 vU; varying float vG;
void main(){
  vU=uv; vec4 o=modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.); vG=fract(o.x*3.7+o.z*1.9);
  vec3 droite=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), haut=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  gl_Position=projectionMatrix*viewMatrix*vec4(o.xyz+droite*position.x+normalize(vec3(0.,1.,0.)+haut*.8)*position.y,1.);
}`;
const FLAMME_F = /* glsl */ `
uniform float uT,uForce; varying vec2 vU; varying float vG;
${GLSL_BRUIT}
void main(){
  vec2 p=vec2(vU.x*2.-1.,vU.y); float t=uT*1.35+vG*9.;
  float n=bruit(vec2(p.x*2.1+vG*13.,p.y*2.4-t*1.8))*.62+bruit(vec2(p.x*5.+vG*5.,p.y*5.2-t*3.1))*.38;
  p.x+=(n-.5)*1.1*p.y;
  float large=.66*pow(max(1.-p.y,0.),.72)*smoothstep(-.06,.2,p.y)+.015;
  float f=1.-abs(p.x)/large; f+=(n-.5)*1.25-p.y*.42;
  float a=smoothstep(0.,.4,f)*smoothstep(1.,.8,p.y);
  if(a<.01) discard;
  vec3 c=mix(vec3(.95,.12,.01),vec3(1.,.42,.05),smoothstep(.05,.42,f)); c=mix(c,vec3(1.,.86,.46),smoothstep(.45,1.,f));
  gl_FragColor=vec4(c*uForce*a,a*.75);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Trois pieds de fer, une vasque, et des braises. */
function brasero(): THREE.BufferGeometry {
  const teinte = (g: THREE.BufferGeometry, c: number): THREE.BufferGeometry => {
    const plat = g.index ? g.toNonIndexed() : g;
    if (plat !== g) g.dispose();
    const k = new THREE.Color(c);
    const n = plat.getAttribute('position').count;
    plat.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [k.r, k.g, k.b][i % 3]!), 3));
    return plat;
  };
  const FER = 0x39322e;
  const pieces: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) pieces.push(teinte(new THREE.CylinderGeometry(0.011, 0.015, 0.44, 5).rotateX(0.3).translate(0, 0.2, -0.075).rotateY((i * Math.PI * 2) / 3), FER));
  pieces.push(teinte(new THREE.LatheGeometry([[0, 0.33], [0.07, 0.335], [0.125, 0.38], [0.15, 0.45], [0.163, 0.452], [0.163, 0.468], [0.142, 0.468], [0.115, 0.41]].map(([x, y]) => new THREE.Vector2(x, y)), 12), FER));
  for (let i = 0; i < 6; i++) pieces.push(teinte(new THREE.IcosahedronGeometry(0.045, 0).translate(i ? Math.cos(i * 1.26) * 0.075 : 0, 0.435 + (i ? 0 : 0.02), i ? Math.sin(i * 1.26) * 0.075 : 0), 0xff5a10));
  const g = mergeGeometries(pieces);
  for (const x of pieces) x.dispose();
  return g;
}

export class Feux {
  readonly groupe = new THREE.Group();
  readonly foyers: readonly THREE.Vector3[];
  private readonly uForce = { value: 0 };
  private readonly aLiberer: { dispose(): void }[] = [];

  constructor(lieux: readonly (readonly [x: number, z: number])[], sol: (x: number, z: number) => number) {
    const n = lieux.length;
    this.foyers = lieux.map(([x, z]) => new THREE.Vector3(x, sol(x, z) + FOYER, z));
    const fer = habiller(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.35, side: THREE.DoubleSide }), {
      horsCarte: true,
      neige: false,
      fragEmission: 'if(vColor.r>.9) totalEmissiveRadiance+=vec3(1.,.24,.04)*(1.1+.5*sin(uT*3.+vMonde.x*40.));',
    });
    const flamme = new THREE.ShaderMaterial({
      vertexShader: FLAMME_V,
      fragmentShader: FLAMME_F,
      uniforms: { uT: communs.uT, uBruit: communs.uBruit, uForce: this.uForce },
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    const pieds = new THREE.InstancedMesh(brasero(), fer, n);
    const langues = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.56, 0.6).translate(0, 0.23, 0), flamme, n);
    const m = new THREE.Matrix4();
    this.foyers.forEach((f, i) => {
      pieds.setMatrixAt(i, m.makeRotationY(i * 1.7).setPosition(f.x, f.y - FOYER - 0.01, f.z));
      langues.setMatrixAt(i, m.makeTranslation(f.x, f.y - 0.06, f.z));
    });
    pieds.castShadow = true;
    langues.renderOrder = 6;
    langues.frustumCulled = false;
    this.groupe.add(pieds, langues);
    this.aLiberer.push(pieds.geometry, fer, pieds, langues.geometry, flamme, langues);
  }

  /** Règle la hauteur des flammes et la lumière qu'elles jettent, de 0 à 1. Une seule scène à la fois éclaire. */
  eclairer(force: number): void {
    this.groupe.visible = force > 0.02;
    this.uForce.value = 0.9 + force * 0.4;
    communs.uBrasiers.value.forEach((v, i) => {
      const f = this.foyers[i];
      if (f) v.set(f.x, f.y + 0.16, f.z, force);
      else v.w = 0;
    });
    communs.uBrasier.value = force;
  }

  liberer(): void {
    this.groupe.removeFromParent();
    for (const x of this.aLiberer) x.dispose();
  }
}
