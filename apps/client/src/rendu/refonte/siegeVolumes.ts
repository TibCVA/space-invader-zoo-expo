/** Petit appareil du siège. Un seul dessin par ouvrage indépendant, y compris
 * les vitres et les pièces de métal. Les couleurs des sommets sont linéaires. */
import * as THREE from 'three';
import { habiller } from '../communs.js';

type Point = [number, number, number];
type Profil = [number, number]; // z, y, vu depuis l'assaillant

export const PIERRE = 1, BOIS = 2, TUILE = 3, METAL = 4, FEU = 5, EAU = 6, FEUILLE = 7;

export function matiereSiege(mauve: boolean): THREE.MeshStandardMaterial {
  return habiller(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }), {
    neige: false, horsCarte: true,
    // Les volumes sont bâtis à y=0, puis posés à l'altitude du combat.
    // Les joints et la mousse restent solidaires de la pierre quand elle tombe.
    sommetDecl: 'attribute float ouvrage; varying float vOuvrage, vHauteur; varying vec3 vFace;',
    sommetFin: 'vOuvrage=ouvrage; vFace=abs(objectNormal); vHauteur=position.y;',
    fragDecl: 'varying float vOuvrage, vHauteur; varying vec3 vFace;',
    fragCouleur: /* glsl */ `{
      vec2 p=vFace.y>.78 ? vMonde.xz : vec2(vFace.x>vFace.z?vMonde.z:vMonde.x,vHauteur);
      float grain=bruit(p*92.);
      float lavis=bruits(p*12.);
      float valeur=.71+.38*lavis+.20*grain;
      if (vOuvrage>.5 && vOuvrage<1.5) {
        float rang=floor(p.y*15.);
        vec2 q=vec2(p.x*(5.8+1.7*hachage(vec2(rang,11.)))+rang*.49,p.y*15.);
        vec2 t=fract(q);
        vec2 bord=min(t,1.-t);
        float d=min(bord.x*2.,bord.y);
        float trait=mix(.39,1.,smoothstep(.0,.12,d));
        valeur*=trait*(.71+.5*hachage(floor(q))+.3*step(t.y,.18));
        float mousse=(1.-smoothstep(.08,.48,vHauteur))*smoothstep(.45,.66,lavis);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.52,.69,.28),mousse);
        ${mauve ? 'diffuseColor.rgb*=mix(vec3(.8,.66,1.06),vec3(1.1,1.1,1.),smoothstep(.15,.73,lavis));' : ''}
      } else if(vOuvrage>1.5 && vOuvrage<2.5) {
        valeur*=.55+.81*bruit(p*vec2(110.,7.)+lavis*1.4);
      } else if(vOuvrage>2.5 && vOuvrage<3.5) {
        vec2 q=vec2(p.x*19.+.5*floor(vHauteur*33.),vHauteur*33.);
        vec2 t=fract(q);
        valeur*=(.71+.6*hachage(floor(q)))*(.58+.52*smoothstep(.0,.19,min(t.x,t.y)));
      } else if(vOuvrage>5.5 && vOuvrage<6.5) {
        valeur*=.86+.64*bruit(p*vec2(128.,11.)+vec2(0.,uT*3.));
      } else if(vOuvrage>6.5) {
        valeur*=.28+1.2*bruit(p*65.);
      }
      diffuseColor.rgb*=valeur*(.5+.5*smoothstep(.0,.24,vHauteur));
    }`,
    fragRugosite: 'if (vOuvrage>3.5 && vOuvrage<4.5) roughnessFactor=.4; else if(vOuvrage>5.5&&vOuvrage<6.5) roughnessFactor=.24;',
    fragMetal: 'if (vOuvrage>3.5 && vOuvrage<4.5) metalnessFactor=.54;',
    // La face tournée vers les assaillants reçoit la lumière froide du ciel.
    // Sous les baies, le bois reprend un peu de la couleur des foyers.
    fragEmission: /* glsl */ `{
      if(vOuvrage>4.5 && vOuvrage<5.5) totalEmissiveRadiance+=vec3(1.,.42,.07)*(.18+2.7*uNuit);
      else if(uNuit>.001) {
        float ciel=(.62+.38*smoothstep(.02,.72,vHauteur))*(.84+.28*vFace.y);
        vec3 rebond=(diffuseColor.rgb+vec3(.019))*vec3(.138,.181,.275)*ciel;
        float fenetre=(vOuvrage>1.5 && vOuvrage<2.5) ? smoothstep(.46,.96,vHauteur) : 0.;
        rebond+=fenetre*vec3(.038,.016,.004)*(.35+diffuseColor.rgb);
        totalEmissiveRadiance+=rebond*uNuit*uNuit;
      }
    }`,
  });
}

/** Le liseré sombre et le chant clair sont construits dans le volume.
 * Les pièces ont des faces planes, les normales sont calculées une seule fois. */
export class Taille {
  private readonly points: number[] = [];
  private readonly couleurs: number[] = [];
  private readonly ouvrages: number[] = [];
  private readonly couleur = new THREE.Color();

  private face(a: Point, b: Point, c: Point, teinte: number, mat: number, k = 1): void {
    const { r, g, b: bleu } = this.couleur.setHex(teinte).multiplyScalar(k);
    this.points.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.couleurs.push(r, g, bleu);
    this.ouvrages.push(mat, mat, mat);
  }

  /** Deux contours de même ordre, de la base vers le sommet. */
  private relier(bas: Point[], haut: Point[], teinte: number, mat: number): void {
    for (let i = 0; i < bas.length; i++) {
      const j = (i + 1) % bas.length;
      this.face(bas[i], haut[i], haut[j], teinte, mat);
      this.face(bas[i], haut[j], bas[j], teinte, mat);
    }
    for (let i = 2; i < bas.length; i++) {
      this.face(bas[0], bas[i - 1], bas[i], teinte, mat, 0.68);
      this.face(haut[0], haut[i], haut[i - 1], teinte, mat, 1.09);
    }
  }

  /** Profil convexe en sens trigonométrique, du devant vers la cour. */
  profil(x: number, l: number, forme: Profil[], teinte: number, mat = 0): void {
    const plan = (u: number) => forme.map(([z, y]): Point => [u, y, z]);
    this.relier(plan(x - l / 2), plan(x + l / 2), teinte, mat);
  }

  bloc(x: number, y: number, z: number, l: number, h: number, p: number, teinte: number, mat = 0): void {
    const a = z - p / 2, b = z + p / 2;
    this.profil(x, l, [[a, y], [b, y], [b, y + h], [a, y + h]], teinte, mat);
  }

  /** Rayons mesurés au milieu du pan pour que les baies tombent juste,
   * même sur les tours carrées. */
  fut(x: number, y: number, z: number, r: number, fin: number, h: number, n: number, teinte: number, mat = 0, biais = 0): void {
    const cercle = (rayon: number, niveau: number) => Array.from({ length: n }, (_, i): Point => {
      const a = (i + .5) * 2 * Math.PI / n + biais, d = rayon / Math.cos(Math.PI / n);
      return [x + d * Math.cos(a), niveau, z + d * Math.sin(a)];
    });
    this.relier(cercle(r, y), cercle(fin, y + h), teinte, mat);
  }

  poutre(a: Point, b: Point, r: number, fin: number, teinte: number, mat = 0, n = 5): void {
    const axe = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const u = new THREE.Vector3(0, Math.abs(axe.y) < .95 ? 1 : 0, Math.abs(axe.y) < .95 ? 0 : 1).cross(axe).normalize();
    const v = u.clone().cross(axe);
    const bord = (p: Point, d: number) => Array.from({ length: n }, (_, i): Point => {
      const an = i * 2 * Math.PI / n;
      const s = d * Math.sin(an), c = d * Math.cos(an);
      return [p[0] + c * u.x + s * v.x, p[1] + c * u.y + s * v.y, p[2] + c * u.z + s * v.z];
    });
    this.relier(bord(a, r), bord(b, fin), teinte, mat);
  }

  /** Écorce continue le long des courbes. Les sections, prises à hauteur
   * croissante, se partagent exactement les points du raccord précédent. */
  branche(profil: [number, number, number, number][], teinte: number, n = 5, mat = BOIS): void {
    const cercle = ([x, y, z, r]: [number, number, number, number]) =>
      Array.from({ length: n }, (_, i): Point => {
        const a = i * Math.PI * 2 / n;
        return [x + r * Math.cos(a), y, z + r * Math.sin(a)];
      });
    let bas = cercle(profil[0]);
    for (let j = 1; j < profil.length; j++) {
      const haut = cercle(profil[j]);
      for (let i = 0; i < n; i++) {
        const k = (i + 1) % n;
        this.face(bas[i], haut[i], haut[k], teinte, mat);
        this.face(bas[i], haut[k], bas[k], teinte, mat);
      }
      bas = haut;
    }
    for (let i = 2; i < n; i++) this.face(bas[0], bas[i], bas[i - 1], teinte, mat);
  }

  /** Places locales pour les guérites jumelles ou une rangée de baies. */
  placer(z: number, largeur: number, hauteur: number, angle: number, faire: () => void): void {
    const debut = this.points.length, c = Math.cos(angle) * largeur, s = Math.sin(angle) * largeur;
    faire();
    for (let i = debut; i < this.points.length; i += 3) {
      const x = this.points[i], p = this.points[i + 2];
      this.points[i] = x * c - p * s;
      this.points[i + 1] *= hauteur;
      this.points[i + 2] = z + p * c + x * s;
    }
  }

  mesh(matiere: THREE.Material): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.points, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.couleurs, 3));
    g.setAttribute('ouvrage', new THREE.Uint8BufferAttribute(this.ouvrages, 1));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, matiere);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}
