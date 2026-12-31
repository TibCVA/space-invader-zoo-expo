/**
 * Les petits signes de la carte : la coche d'un lieu fini, le sablier de celui qui revient, le cadenas de celui qu'on
 * n'ouvre pas encore, le numéro du jour sur la route. Un seul dessin pour tous, et une taille qui se lit à toute distance.
 */
import * as THREE from 'three';

const SIGNES = ['coche', 'sablier', 'cadenas', 'epees', 'j2', 'j3', 'j4', 'j5', 'j6', 'j7', 'j8', 'j9', 'plus'] as const;
export type Signe = (typeof SIGNES)[number];
/** Le signe d'une étape : « 2 » là où commence le deuxième jour. */
export const signeDuJour = (jour: number): Signe => (jour > 9 ? 'plus' : (`j${Math.max(2, jour)}` as Signe));

const COTE = 4;
const CASE = 128;

let planche: THREE.CanvasTexture | null = null;
function dessiner(): THREE.CanvasTexture {
  const toile = document.createElement('canvas');
  toile.width = toile.height = COTE * CASE;
  const c = toile.getContext('2d')!;
  c.lineCap = c.lineJoin = 'round';
  const trait = (large: number, couleur: string, ...lignes: readonly (readonly (readonly [number, number])[])[]): void => {
    c.lineWidth = large;
    c.strokeStyle = couleur;
    for (const l of lignes) {
      c.beginPath();
      l.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.stroke();
    }
  };
  const rond = (fond: string, bord: string): void => {
    c.beginPath();
    c.arc(0, 0, 50, 0, 7);
    c.fillStyle = '#0a0f17e8';
    c.fill();
    c.beginPath();
    c.arc(0, 0, 43, 0, 7);
    c.fillStyle = fond;
    c.fill();
    c.lineWidth = 6;
    c.strokeStyle = bord;
    c.stroke();
  };
  for (const [i, s] of SIGNES.entries()) {
    c.save();
    c.translate(((i % COTE) + 0.5) * CASE, (Math.floor(i / COTE) + 0.5) * CASE);
    if (s === 'coche') {
      rond('#3c4a3a', '#a9bf9a');
      trait(13, '#eef6e2', [[-21, 2], [-6, 18], [22, -17]]);
    } else if (s === 'sablier') {
      rond('#46412f', '#cdb989');
      trait(8, '#f6e6b8', [[-17, -24], [17, -24]], [[-17, 24], [17, 24]]);
      c.fillStyle = '#f6e6b8';
      for (const k of [-1, 1]) {
        c.beginPath();
        c.moveTo(-14, 22 * k);
        c.lineTo(14, 22 * k);
        c.lineTo(0, 0);
        c.fill();
      }
    } else if (s === 'cadenas') {
      rond('#4a3636', '#c99a86');
      c.fillStyle = '#f3d9c4';
      c.beginPath();
      c.roundRect(-20, -4, 40, 30, 5);
      c.fill();
      c.lineWidth = 8;
      c.strokeStyle = '#f3d9c4';
      c.beginPath();
      c.arc(0, -6, 13, Math.PI, 0);
      c.stroke();
    } else if (s === 'epees') {
      rond('#8f1f14', '#ffb199');
      for (const k of [-1, 1]) {
        trait(10, '#fff1e4', [[-22 * k, -24], [16 * k, 16]]);
        trait(8, '#fff1e4', [[5 * k, 23], [23 * k, 7]], [[16 * k, 16], [24 * k, 25]]);
      }
    } else {
      rond('#a4541a', '#ffd79a');
      c.fillStyle = '#fff6e2';
      c.font = '900 64px Cinzel, Georgia, serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(s === 'plus' ? '+' : s.slice(1), 0, 4);
    }
    c.restore();
  }
  const t = new THREE.CanvasTexture(toile);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false;
  t.anisotropy = 4;
  return t;
}

export interface Pastille {
  signe: Signe;
  x: number;
  y: number;
  z: number;
}

export class Pastilles {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;

  /** `large` : sa taille en cases, tenue entre deux tailles d'écran ; `dessus` : rien ne le cache. */
  constructor(private readonly places: number, large: number, [mini, maxi]: readonly [number, number], dessus = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(places * 3), 3));
    g.setAttribute('aSigne', new THREE.BufferAttribute(new Float32Array(places), 1));
    g.setDrawRange(0, 0);
    this.points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: !dessus,
        toneMapped: false,
        uniforms: { uPlanche: { value: (planche ??= dessiner()) }, uEchelle: { value: 600 }, uPixel: { value: 1 }, uLarge: { value: new THREE.Vector3(large, mini, maxi) } },
        /* avancé d'un rien vers l'œil : le lieu qu'il marque ne l'avale pas, une colline si */
        vertexShader: `attribute float aSigne; uniform float uEchelle,uPixel; uniform vec3 uLarge; varying float vSigne,vVu;
          void main(){ vec4 v=modelViewMatrix*vec4(position,1.); float px=uLarge.x*uEchelle/max(.1,-v.z)/uPixel; vVu=smoothstep(.45,.75,px/uLarge.y);
            gl_PointSize=clamp(px,uLarge.y,uLarge.z)*uPixel; v.xyz*=1.-min(.4,.9/length(v.xyz)); gl_Position=projectionMatrix*v; vSigne=aSigne; }`,
        fragmentShader: `uniform sampler2D uPlanche; varying float vSigne,vVu;
          void main(){ vec2 k=vec2(mod(vSigne,${COTE}.),floor(vSigne/${COTE}.)); vec4 c=texture2D(uPlanche,(k+clamp(gl_PointCoord,.02,.98))/${COTE}.); if(c.a*vVu<.01) discard; gl_FragColor=vec4(c.rgb,c.a*vVu); }`,
      }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = dessus ? 9 : 8;
  }

  taille(h: number, fov: number, pixels: number): void {
    const u = this.points.material.uniforms;
    u['uEchelle']!.value = h / Math.tan((fov * Math.PI) / 360) / 2;
    u['uPixel']!.value = pixels;
  }

  poser(l: readonly Pastille[]): void {
    const { position, aSigne } = this.points.geometry.attributes as Record<'position' | 'aSigne', THREE.BufferAttribute>;
    const n = Math.min(l.length, this.places);
    for (let i = 0; i < n; i++) {
      const p = l[i]!;
      position.setXYZ(i, p.x, p.y, p.z);
      aSigne.setX(i, SIGNES.indexOf(p.signe));
    }
    this.points.geometry.setDrawRange(0, n);
    position.needsUpdate = aSigne.needsUpdate = n > 0;
  }

  liberer(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
