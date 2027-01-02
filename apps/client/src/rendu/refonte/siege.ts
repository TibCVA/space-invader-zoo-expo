/** Défenses de la bataille. Même ordre de construction que les ouvrages du
 * siège, porte au milieu, campagne à x négatif. Aucune ressource à charger. */
import * as THREE from 'three';
import type { FactionId } from '@auvergne/engine';
import { alea } from '../../carte/relief.js';
import { CUIVRE_FADES } from './cuivre.js';
import { actif } from './option.js';
import { BOIS, EAU, FEU, FEUILLE, METAL, PIERRE, TUILE, Taille, matiereSiege } from './siegeVolumes.js';

const clans = {
  granit: { pierre: 0x9b9385, taille: 0xc1ae8d, toit: 0x415674, rive: 0x8090a0, drap: 0x9c1f1a },
  ermitage: { pierre: 0x848265, taille: 0xb49862, toit: 0x246555, rive: 0x71a77c, drap: 0x1f7f78 },
  fades: { pierre: 0xa59da6, taille: 0xc6a578, toit: CUIVRE_FADES, rive: 0xeba961, drap: 0x5a2f80 },
};
const encre = 0x241c19, ombre = 0x46352b, or = 0xe8aa4e, acier = 0x45505a, chene = 0x846142, aubier = 0xbe8e57;
const signes = [-1, 1];

function ramure(g: Taille, x: number, y: number, z: number, r: number, graine: number): void {
  const n = r > .089 ? 10 : 5;
  for (let i = 0; i < n; i++) {
    const a = (i + graine * .3) * 2.4;
    const k = alea(graine, i, 3), distance = Math.sqrt(i / n);
    const u = x + .77 * distance * r * Math.sin(a), v = z + .74 * distance * r * Math.cos(a);
    const h = y + r * (.46 - distance * .59 + k * .39), d = r * (.45 + .15 * k - distance * .129);
    g.fut(u, h - d * .67, v, .36 * d, d, d * .79, 5, 0x374e25, FEUILLE, a);
    g.fut(u, h + d * .12, v, d, .56 * d, d * .67, 5, [0x63752b, 0x505d24, 0x798534, 0x586522][i % 4], FEUILLE, a);
  }
}

function racine(g: Taille, z: number, sens: number, h: number, e: number): void {
  const l = (t: number) => z + sens * t;
  g.branche([
    [-.277, -.01, l(.088), .071 * e], [-.244, h * .13, l(.077), .06 * e],
    [-.226, h * .24, l(.034), .067 * e], [-.214, h * .38, l(.002), .083 * e],
    [-.19, h * .54, l(-.033), .074 * e], [-.173, h * .71, l(-.047), .058 * e],
    [-.166, h * .86, l(-.015), .059 * e], [-.112, h, l(.08), .024 * e],
  ], 0x775135, 8);
  g.branche([
    [-.302, 0, l(-.103), .035 * e], [-.249, h * .12, l(-.061), .055 * e],
    [-.23, h * .24, l(-.032), .061 * e], [-.217, h * .37, l(-.01), .049 * e],
    [-.179, h * .5, l(.048), .035 * e], [-.148, h * .67, l(.132), .023 * e],
  ], 0x5e412b);
  g.branche([
    [-.33, 0, l(.072), .026 * e], [-.273, h * .16, l(.019), .022 * e],
    [-.28, h * .33, l(-.028), .019 * e], [-.252, h * .48, l(-.053), .015 * e],
    [-.209, h * .62, l(-.097), .014 * e], [-.147, h * .81, l(-.146), .011 * e],
  ], 0x94704b);
  g.branche([
    [-.267, 0, l(-.021), .027 * e], [-.285, h * .18, l(-.068), .019 * e],
    [-.278, h * .34, l(-.048), .024 * e], [-.242, h * .55, l(.006), .018 * e],
    [-.221, h * .74, l(.006), .012 * e], [-.19, h * .89, l(.047), .01 * e],
  ], 0x8d6d3d);
}

/** Drap tombant, galon et motif brodé, pris dans la maçonnerie. */
function oriflamme(g: Taille, x: number, y: number, z: number, drap: number, fades: boolean): void {
  const fanon = (u: number, v: number, d: number, t: number) => g.profil(u, .008,
    [[z - d, v - .25], [z, v - .25 - d], [z + d, v - .25], [z + d, v], [z - d, v]], t);
  fanon(x, y, .077, or);
  fanon(x - .007, y + .002, .068, drap);
  g.bloc(x, y, z, .031, .022, .194, or, METAL);
  g.bloc(x - .014, y - .229, z, .006, .148, .011, or);
  for (const s of signes) {
    if (fades) {
      for (let i = 0; i < 3; i++) {
        const b = y - .191 + i * .045;
        g.poutre([x - .018, b, z], [x - .018, b + .045, z + s * .042], .009, .003, or, 0, 4);
      }
    } else g.bloc(x - .015, y - .122, z + .024 * s, .008, .016, .041, or);
  }
}

/** Une bouche de source prise dans le mur, avec vasque en surplomb. */
function source(g: Taille): void {
  g.bloc(-.16, .07, 0, .03, .456, .186, 0x9a8062, PIERRE);
  g.bloc(-.172, .07, 0, .027, .407, .143, 0x797082, PIERRE);
  g.bloc(-.2, .453, 0, .08, .059, .113, 0xb77d3c, METAL);
  g.fut(-.191, .511, 0, .059, .018, .056, 4, 0xca8b48, METAL);
  g.bloc(-.166, .512, 0, .108, .014, .203, or, METAL);
  g.fut(-.267, .009, 0, .084, .087, .057, 8, 0x9a8062, PIERRE);
  g.fut(-.267, .059, 0, .092, .092, .009, 8, 0xcfab6d);
  g.fut(-.267, .068, 0, .079, .079, .01, 8, 0x4895a2, EAU);
  g.fut(-.196, .106, 0, .043, .096, .086, 8, 0x9a602e, METAL);
  g.fut(-.196, .185, 0, .099, .099, .019, 8, or, METAL);
  g.fut(-.196, .201, 0, .085, .085, .01, 8, 0x559eaa, EAU);
  g.branche([[-.26, .21, 0, .015], [-.258, .301, 0, .012],
    [-.253, .389, 0, .011], [-.247, .434, 0, .013], [-.229, .463, 0, .016]], 0x66acb7, 6, EAU);
  g.branche([[-.266, .21, .005, .009], [-.264, .31, .005, .007],
    [-.26, .389, .005, .006], [-.253, .44, .005, .007], [-.234, .468, .005, .009]], 0xb5e5eb, 5, EAU);
  g.branche([[-.318, .076, 0, .011], [-.314, .146, 0, .009], [-.306, .188, 0, .011],
    [-.288, .208, 0, .017], [-.27, .21, 0, .012]], 0x7ecbd5, 6, EAU);
}

/** Les toits prennent du fruit par ressauts. Sur le cuivre, des nervures
 * suivent les quatre arêtiers. Les toitures de bois se relèvent en larmier. */
function toiture(g: Taille, faction: FactionId, rang: number, numero: number, y: number, h: number, r: number, n: number): void {
  const c = clans[faction], vert = faction === 'ermitage', fade = faction === 'fades';
  g.fut(0, y - .036, 0, r * .91, r, .036, n, ombre, BOIS);
  g.fut(0, y, 0, r * 1.01, r, .017, n, c.rive, fade ? METAL : 0);
  const etages = vert ? 4 : fade ? 2 : 3;
  for (let i = 0; i < etages; i++) {
    const a = i / etages, b = (i + 1) / etages;
    const rayon = (t: number) => .017 + (r - .017) * Math.pow(1 - t, vert ? 1.48 : 1.13);
    const u = y + h * a + .013;
    g.fut(0, u, 0, rayon(a), rayon(b) * .86, h / etages, n, c.toit, TUILE);
    if (i) g.fut(0, u - .009, 0, rayon(a) * .9, rayon(a), .009, n, vert ? 0x173932 : c.rive);
  }
  if (fade) {
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (i * 2 + 1) / n, d = r / Math.cos(Math.PI / n);
      g.poutre([d * Math.cos(a), y + .014, d * Math.sin(a)], [0, y + h + .047, 0], .012, .006, c.rive, METAL);
    }
  }
  g.fut(0, y + h, 0, .032, .022, .046, 6, rang >= 4 || fade ? or : c.rive, METAL);
  if (rang === 5 || numero === 2) {
    g.fut(0, y + h + .042, 0, .013, .004, .102, 6, or, METAL);
    g.fut(0, y + h + .069, 0, .026, .012, .029, 6, or, METAL);
  }
}

/** La galerie haute reste ajourée sur les quatre faces, avec une lueur derrière la baie. */
function galerie(g: Taille, y: number, r: number, teinte: number, mat: number, n: number): void {
  g.fut(0, y, 0, r - .025, r - .025, .186, n, mat === BOIS ? 0x60432b : 0xb99e77, mat);
  g.fut(0, y, 0, r + .008, r + .008, .028, n, teinte);
  g.fut(0, y + .168, 0, r + .007, r + .02, .023, n, teinte);
  for (let i = 0; i < n; i++) {
    g.placer(0, 1, 1, 2 * Math.PI * i / n, () => {
      const cote = r * Math.tan(Math.PI / n);
      for (const s of (n === 4 ? signes : [0])) {
        const z = s * cote / 2;
        g.bloc(-r, y, z - (n === 4 ? .5 : 1) * cote, .044, .184, .046, teinte, mat);
        g.profil(.016 - r, .026, [[z - .049, y + .032], [z + .049, y + .032],
          [z + .049, y + .116], [z + .03, y + .144], [z, y + .156],
          [z - .03, y + .144], [z - .049, y + .116]], encre);
        g.bloc(-r, y + .041, z, .014, .077, .023, 0x9d5a2c, FEU);
        g.bloc(-r, y + .136, z - (n === 4 ? .5 : 1) * cote, .059, .042, .083, teinte, mat);
      }
    });
  }
}

class Defense {
  private readonly matiere: THREE.MeshStandardMaterial;
  private numero = 0;
  private readonly c: typeof clans[FactionId];
  private readonly vert: boolean;
  private readonly fade: boolean;

  constructor(private readonly clan: FactionId, private readonly rang: number) {
    this.c = clans[clan];
    this.vert = clan === 'ermitage';
    this.fade = clan === 'fades';
    this.matiere = matiereSiege(this.fade);
  }

  /** Ce qui tient la porte et son pont-levis : un pilier bas, pas une tour. Les deux seules tours de la place sont aux bouts du mur. */
  private pilier(g: Taille, cote: number): void {
    const { vert, fade, c, rang } = this;
    const l = .2, h = rang < 4 ? .8 : .85;
    g.bloc(0, 0, 0, l + .122, .126, l, c.pierre, PIERRE);
    g.bloc(0, .11, 0, l + .102, .033, l + .006, c.taille);
    g.bloc(0, .13, 0, l + .066, h - .13, l - .03, vert ? 0x694c2c : c.pierre, vert ? BOIS : PIERRE);
    if (vert) racine(g, 0, cote, h, .84);
    else for (const s of signes) g.bloc(-l * .5 - .03, .14, s * (l * .5 - .034), .037, h - .18, .047, c.taille, PIERRE);
    g.bloc(0, h - .028, 0, l + .124, .048, l + .012, fade ? or : vert ? aubier : c.taille, fade ? METAL : 0);
    for (const x of signes) for (const z of signes) {
      g.bloc(x * (l * .5 + .006), h + .02, z * (l * .5 - .037), .094, .095, .084, vert ? chene : c.pierre, vert ? BOIS : PIERRE);
      g.bloc(x * (l * .5 + .006), h + .113, z * (l * .5 - .037), .107, .018, .095, vert ? aubier : c.taille);
    }
    if (!vert) oriflamme(g, -l * .5 - .064, h - .1, 0, c.drap, fade);
  }

  /** Guérites, tours de courtine et donjon ont des couronnements différents. */
  private beffroi(g: Taille, numero: number, porte: boolean): void {
    const { vert, fade, c, rang } = this;
    const n = fade || rang === 2 || numero === 2 || (!porte && numero === 1 && !vert) ? 4 : 12;
    const r = n === 4 ? .172 : .195;
    const y = porte ? .92 : [1.01, .94, 1.11, .91][numero];
    const haut = rang >= 3 && (fade || vert || numero === 2 || porte || numero === 1);
    const pierre = vert ? 0x694c2c : c.pierre, mat = vert ? BOIS : PIERRE;
    g.fut(0, 0, 0, r + .044, r, .25, n, c.pierre, PIERRE);
    g.fut(0, .223, 0, r + .017, r + .007, .046, n, c.taille);
    g.fut(0, .26, 0, r, r - .017, y - .26, n, pierre, mat);
    if (vert) {
      for (let i = 0; i < 4; i++) g.placer(0, .99, 1, i * Math.PI / 2, () => racine(g, 0, 1, y, 1.13));
    } else {
      for (let i = 0; i < 4; i++) g.placer(0, 1, 1, i * Math.PI / 2, () => {
        const a = n === 4 ? r - .024 : .073;
        g.bloc(-r + .015, .027, a, .076, y - .046, .05, c.taille, PIERRE);
        g.bloc(-r + .003, .03, a, .095, .301, .078, c.pierre, PIERRE);
        g.bloc(-r + .003, .323, a, .106, .028, .086, c.taille);
        g.bloc(-r + .009, .477, 0, .027, .168, .026, encre);
        g.bloc(-r + .005, .572, 0, .025, .021, .07, encre);
      });
    }
    const d = r + .038;
    g.fut(0, y - .083, 0, r, d, .083, n, vert ? chene : c.taille, mat);
    g.fut(0, y - .021, 0, d + .008, d + .008, .027, n, fade ? or : ombre, fade ? METAL : 0);
    if (haut) {
      galerie(g, y, d - .01, fade ? c.taille : chene, fade ? 0 : BOIS, n === 4 ? 4 : 8);
    } else {
      for (let i = 0; i < 8; i++) g.placer(0, 1, 1, i * Math.PI / 4, () => {
        const x = -(d - .042) * (n === 4 && i % 2 ? 1.35 : 1);
        g.bloc(x, y, 0, .087, .127, .096, c.pierre, PIERRE);
        g.bloc(x, y + .121, 0, .102, .021, .108, c.taille);
      });
      if (rang >= 3) g.fut(0, y, 0, d - .061, d - .061, .159, n, chene, BOIS);
    }
    if (rang >= 3) {
      const hauteur = porte ? .325 : [.398, .302, .384, .253][numero];
      toiture(g, this.clan, rang, numero, y + (haut ? .205 : .174), hauteur * (fade ? .75 : 1), n === 4 ? .216 : .269, n === 4 || (vert && numero === 1) ? 4 : 8);
    }
    if (vert) {
      const cote = numero % 2 ? -1 : 1;
      g.branche([[.081, .56, .086 * cote, .047], [.131, .8, .163 * cote, .042],
        [.175, y, .231 * cote, .029], [.137, y + .156, .202 * cote, .019]], chene);
      ramure(g, .128, y + .126, .169 * cote, .161, numero + 9);
      ramure(g, .144, y - .096, .178 * cote, .13, numero + 12);
    }
    if (porte ? !vert : rang >= 4) oriflamme(g, -r - .034, y - .126, 0, c.drap, fade);
  }

  /** `force` : les deux tours du rempart, jumelles, et plus hautes à la Citadelle et au Château. Sans elle, les quatre d'une bataille commencée avant. */
  tour(force?: number): THREE.Object3D {
    const g = new Taille();
    this.beffroi(g, force ? (this.rang >= 4 ? 2 : 0) : this.numero++ % 4, false);
    const m = g.mesh(this.matiere);
    if (force) m.scale.setScalar(this.rang >= 5 ? 1 : this.rang >= 4 ? .94 : .9);
    return m;
  }

  private deblais(g: Taille, p: number, cle: number): void {
    const bois = this.rang === 1;
    for (let i = 0; i < 23; i++) {
      const a = alea(cle, i, 42), b = alea(cle, i, 43);
      const x = (a - .5) * .45, z = (b - .5) * p * .8;
      const r = .037 + .049 * alea(cle, i, 45);
      if (bois || i % 6 === 0) {
        g.poutre([x, .025, z], [x * -.41, .067 + r, z * .4], .028, .018, i % 2 ? chene : aubier, BOIS);
      } else {
        g.fut(x, -.01, z, r, r * .59, r * (2.2 - Math.abs(x) * 5), 5, i % 4 ? this.c.pierre : this.c.taille, 0, i);
      }
    }
    if (bois) for (let i = 0; i < 6; i++) g.fut(0, 0, (i - 2.5) * p / 6, .033, .021, alea(cle, i, 13) * .135 + .037, 5, chene, BOIS);
    else g.fut(.092, .025, -.046, .082, .028, .075, 5, this.c.toit, TUILE);
  }

  private palissade(g: Taille, p: number, atteint: boolean, cle: number): void {
    const n = 7, d = p / n;
    for (let i = 0; i < n; i++) {
      const z = (i - 3) * d, k = alea(cle, i, 2);
      const brise = atteint && Math.abs(i - 3) < 2;
      const h = brise ? .14 + k * .19 : .57 + k * .101;
      g.fut(0, 0, z, d * .53, d * .49, h, 6, i % 2 ? 0x74512c : 0x997042, BOIS, k);
      g.fut(0, h, z, d * .49, .004, brise ? .036 : .093, 6, aubier, BOIS, k);
    }
    g.bloc(.051, .17, 0, .041, .049, p, ombre, BOIS);
    if (!atteint) {
      g.bloc(.051, .45, 0, .039, .048, p, chene, BOIS);
      g.bloc(.117, .315, 0, .164, .03, p, aubier, BOIS);
      g.poutre([.007, .1, 0], [.17, .32, 0], .017, .024, ombre, BOIS);
      g.bloc(-.036, .471, 0, .019, .043, p, this.c.drap);
      if (cle % 2) oriflamme(g, -.058, .527, 0, this.c.drap, this.fade);
    } else g.poutre([.04, .482, -p / 2], [.091, .038, p * .22], .02, .01, aubier, BOIS);
    if (this.vert) ramure(g, -.104, .081, .025, .154, cle);
  }

  private courtine(g: Taille, p: number, atteint: boolean, cle: number): void {
    const { c, rang, vert, fade } = this;
    const d = p * .5;
    const h = rang < 4 ? .685 : .729;
    const corps = c.pierre;
    const mat = PIERRE;
    g.bloc(0, 0, 0, .368, .118, p, c.pierre, PIERRE);
    g.bloc(0, .104, 0, .342, .037, p, c.taille);
    if (atteint) {
      // Une encoche irrégulière dans la courtine et un joint ouvert sur les deux faces.
      const sommet = [-d, -d * .54, -.033, d * .23, d * .52, d];
      const niveaux = [h, h - .065, .329 + alea(cle, 0, 4) * .13, .462, h - .127, h];
      for (let i = 1; i < sommet.length; i++) {
        const a = sommet[i - 1], b = sommet[i];
        g.profil(0, .3, [[a, .125], [b, .125], [b, niveaux[i]], [a, niveaux[i - 1]]], corps, mat);
      }
      for (const s of signes) {
        g.poutre([.15 * s, niveaux[2], -.033], [.15 * s, .272, .051], .025, .014, encre, 0, 4);
        g.poutre([.15 * s, .276, .051], [.15 * s, .134, -.017], .016, .006, encre, 0, 4);
      }
      g.bloc(-.114, h - .056, -d + .046, .079, .133, .089, c.taille, mat);
      g.fut(-.196, 0, .057, .077, .048, .178, 5, c.taille);
      if (vert) racine(g, -.087, 1, .56, .73);
      return;
    }
    g.bloc(0, .125, 0, .3, h - .125, p, corps, mat);
    g.bloc(0, h - .045, 0, .341, .063, p, ombre, BOIS);
    g.bloc(0, h - .014, 0, .369, .043, p, vert ? aubier : c.taille);
    const n = vert ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const z = ((i + .5) / n - .5) * p;
      if (vert) {
        g.fut(-.14, h - .02, z, .021, .016, .151, 6, chene, BOIS);
        g.poutre([-.141, h + .117, z - p / 6], [-.141, h + .117, z + p / 6], .014, .014, aubier, BOIS);
        g.bloc(.017, h + .029, z, .204, .013, p / 3 - .007, chene, BOIS);
      } else {
        g.bloc(-.145, h - .105, z, .058, .073, .045, c.taille);
        const haut = cle % 2 && !i;
        const largeur = haut ? .138 : .108;
        const hauteur = haut ? .097 : .061;
        g.bloc(-.138, h + .023, z, .079, hauteur, largeur, c.pierre, PIERRE);
        g.bloc(-.138, h + .021 + hauteur, z, .088, .016, largeur + .011, c.taille);
        if (haut) g.bloc(-.179, h + .048, z, .008, .058, .013, encre);
        if (!i) g.bloc(.128, h + .021, z, .059, .042, .152, c.pierre);
      }
    }
    if (vert) {
      const s = cle % 2 ? 1 : -1;
      g.bloc(-.152, h - .154, 0, .037, .116, p, 0x6f5331, BOIS);
      g.bloc(-.161, h - .157, 0, .044, .019, p, 0x9b7441, BOIS);
      racine(g, s * .031, s, h + .048, .97);
      ramure(g, -.13, h + .049, s * .085, .107 + .051 * alea(cle, 19), cle);
      ramure(g, -.254, .068, -.081 * s, .085, cle + 1);
      g.fut(-.222, 0, -.065 * s, .084, .037, .118, 5, c.pierre);
    } else if (fade && cle % 2) {
      source(g);
    } else if (cle % 2) {
      const e = rang >= 4 ? .159 : .113;
      g.bloc(-.169, .016, 0, e, .37, .146, c.pierre, PIERRE);
      g.bloc(-.17, .367, 0, e + .02, .031, .161, c.taille);
      g.bloc(-.162, .397, 0, .083, .173, .105, c.pierre, PIERRE);
      g.bloc(-.165, .563, 0, .105, .028, .128, c.taille);
    } else {
      oriflamme(g, -.174, .594, 0, c.drap, fade);
    }
    if (rang >= 4 && !vert) g.bloc(-.174, h - .037, 0, .018, .024, p, rang === 5 ? or : c.rive, METAL);
    if (rang === 5 && vert && !(cle % 2)) oriflamme(g, -.235, .61, -.11, c.drap, false);
  }

  mur(prof: number, etat: number, graine: number): THREE.Object3D {
    const g = new Taille();
    // Le jeu donne déjà 4 % de recouvrement aux pans. Le joint de tête
    // ne doit pas produire deux plans superposés à la même profondeur.
    const p = etat === 2 ? prof : prof / 1.04;
    if (etat === 2) this.deblais(g, p, graine);
    else if (this.rang === 1) this.palissade(g, p, etat === 1, graine);
    else this.courtine(g, p, etat === 1, graine);
    return g.mesh(this.matiere);
  }

  private guerite(g: Taille, cote: number): void {
    for (const x of signes) for (const z of signes) {
      g.fut(x * .108, 0, z * .108, .028, .019, 1.01, 6, chene, BOIS);
      g.poutre([x * .1, .427, z * .104], [-x * .11, .718, z * .104], .02, .023, aubier, BOIS);
    }
    g.bloc(0, .69, 0, .324, .056, .324, ombre, BOIS);
    g.bloc(0, .74, 0, .29, .111, .29, chene, BOIS);
    g.bloc(0, .836, 0, .308, .023, .308, this.c.drap);
    toiture(g, this.clan, 1, 0, 1.01, .264, .168, this.vert ? 8 : 4);
    if (this.vert) ramure(g, .031, .846, .11 * cote, .108, 7 + cote);
  }

  /** Même cintre pour la voûte, les voussoirs et les planches du battant. */
  porte(prof: number, etat: number): THREE.Object3D {
    const ouvrage = new THREE.Group();
    const g = new Taille();
    const { c, rang, vert, fade } = this;
    const p = prof * .398;
    const cintre = (z: number) => .448 + Math.sqrt(Math.max(0, p * p - z * z));
    for (const s of signes) {
      g.placer(s * prof * (rang < 2 ? .62 : .65), 1, 1, 0, () => {
        if (rang === 1) this.guerite(g, s);
        else this.pilier(g, s);
      });
      if (vert) {
        // Drap à pleine taille devant les racines, sur une console en saillie.
        const z = s * prof * .66;
        g.bloc(-.162, .712, z, .138, .031, .049, chene, BOIS);
        oriflamme(g, -.228, .72, z, c.drap, false);
        g.bloc(-.042, 0, s * (p + .024), .278, .47, .048, aubier, BOIS);
      } else g.bloc(0, 0, s * (p + .024), .241, .47, .048, rang < 2 ? chene : c.taille, rang < 2 ? BOIS : PIERRE);
    }
    if (rang === 1) {
      g.bloc(0, .603, 0, .128, .112, prof * 1.19, chene, BOIS);
      g.bloc(-.069, .662, 0, .02, .031, prof * 1.21, c.drap);
    } else {
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * i / 9, b = Math.PI * (i + 1) / 9;
        const u = p * Math.cos(a), v = p * Math.cos(b);
        const r = i === 4 ? p + .089 : p + .06;
        g.profil(0, .237, [[v, cintre(v)], [u, cintre(u)], [u, .751], [v, .751]], c.pierre, PIERRE);
        g.profil(0, i === 4 ? .316 : .28, [[u, cintre(u)], [r * Math.cos(a), .448 + r * Math.sin(a)],
          [r * Math.cos(b), .448 + r * Math.sin(b)], [v, cintre(v)]], i === 4 && fade ? or : (i % 2 ? c.taille : vert ? aubier : 0xa58968), vert ? BOIS : 0);
      }
      if (rang < 3) {
        g.bloc(0, .748, 0, .286, .052, prof, c.taille);
        for (const i of [-1, 0, 1]) g.bloc(-.089, .79, i * .123, .085, .111, .079, c.pierre, PIERRE);
      } else {
        g.bloc(0, .72, 0, .308, .143, prof, vert ? chene : ombre, BOIS);
        for (let i = -2; i <= 2; i++) {
          g.bloc(-.158, .692, .075 * i, .041, .181, .024, fade ? or : aubier, BOIS);
          g.bloc(-.156, .765, .075 * i + .038, .018, .067, .023, 0x8f441c, FEU);
        }
        // Un parapet, pas de toit : il ferait croire à une troisième tour.
        g.bloc(0, .854, 0, .33, .026, prof, c.rive);
        for (const i of [-1, 0, 1]) g.bloc(-.118, .878, i * .123, .085, .083, .077, vert ? chene : c.pierre, vert ? BOIS : PIERRE);
      }
      if (vert) {
        // Les aisseliers épaulent la galerie sans traverser l'ouverture du cintre.
        for (const s of signes) g.poutre([-.162, .515, s * .207], [-.146, .718, s * .083], .024, .017, chene, BOIS);
        ramure(g, .06, .867, 0, .095, 7);
      }
    }
    ouvrage.add(g.mesh(this.matiere));
    if (etat === 2) return ouvrage;
    const b = new Taille();
    for (let i = 0; i < 10; i++) {
      const u = (i / 5 - 1) * p, v = ((i + 1) / 5 - 1) * p;
      const coupe = etat === 1 && i >= 3 && i <= 5;
      const h = (z: number) => rang === 1 ? .608 : cintre(z);
      b.profil(0, .054, [[u, 0], [v, 0], [v, coupe ? .358 + .059 * (i % 2) : h(v)], [u, coupe ? .437 : h(u)]], i % 2 ? chene : 0x63412a, BOIS);
    }
    for (const s of signes) {
      const z = s * p * .5;
      for (const y of [.064, .387]) {
        if (etat && y > .3) continue;
        b.bloc(-.029, y, z, .021, .033, p * .93, acier, METAL);
        for (let i = -1; i <= 1; i++) b.bloc(-.041, y + .009, z + i * p * .31, .008, .015, .015, or, METAL);
      }
      if (!etat) {
        b.poutre([-.036, .134, s * .129], [-.036, .367, s * .024], .016, .013, aubier, BOIS);
        b.bloc(-.036, .265, s * .028, .027, .05, .03, or, METAL);
      }
    }
    const battant = b.mesh(this.matiere);
    battant.name = 'battant';
    battant.position.x = -.059;
    if (etat === 1) battant.rotation.set(.05, .12, .09);
    ouvrage.add(battant);
    return ouvrage;
  }
}

/** Une erreur de construction laisse la main à la pièce historique. */
export function defenseDuSiege(clan: FactionId, rang: number) {
  if (!actif()) return null;
  let place: Defense;
  const faire = (piece: string, dessiner: (p: Defense) => THREE.Object3D) => {
    try {
      return dessiner(place ??= new Defense(clan, rang));
    } catch (e) {
      console.warn('[refonte]', piece, clan, 'retour aux défenses habituelles', e);
      return null;
    }
  };
  return {
    mur: (prof: number, etat: number, graine: number) => faire('mur', p => p.mur(prof, etat, graine)),
    porte: (prof: number, etat: number) => faire('porte', p => p.porte(prof, etat)),
    tour: (force?: number) => faire('tour', p => p.tour(force)),
  };
}
