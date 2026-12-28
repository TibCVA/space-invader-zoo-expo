/** L'affiche de la fin : une image dessinée sur l'appareil, à envoyer aux cousins. Le nom du vainqueur se lit même en vignette. */
import { classementDesConquerants, hautsFaits, soireeDe, standings, type GameSetup, type GameState, type HeroId, type PlayerId } from '@auvergne/engine';
import { prixDeMimi, type Prix } from '../logique/prix.js';
import { nombre, pluriel } from '../screens/format.js';
import { imgHeros } from '../ui/bases.js';
import { blasonDe, ECU } from '../ui/blason.js';
import { imgRonde } from './dames.js';
import { nomNu } from './nouvelles.js';
import { BRODERIES, charger, MISES, vainqueurDe, visageDe } from './tableaux.js';

interface Tete {
  id: PlayerId;
  nom: string;
  heros: HeroId | null;
  compte: string;
}
export interface Affiche {
  vainqueur: Tete;
  sous: string;
  autres: Tete[];
  bataille: [string, string] | null;
  prix: (Prix & { nom: string })[];
}

/** Ce que l'affiche raconte. Une maison battue avant la fin laisse la couronne à la première du classement. */
export function composerAffiche(g: GameState, setup: GameSetup | null): Affiche {
  const v = vainqueurDe(g) ?? standings(g)[0]!.player;
  const soiree = soireeDe(g);
  const points = new Map(classementDesConquerants(g).map((c) => [c.player, c.total]));
  const tete = (id: PlayerId): Tete => ({ id, nom: nomNu(g, id), heros: visageDe(g, setup, id), compte: soiree ? pluriel(points.get(id) ?? 0, 'point') : g.players[id]!.alive ? 'encore debout' : 'bannière pliée' });
  const jours = Math.min(g.turn, soiree?.jours ?? g.turn);
  const f = hautsFaits(g)?.folle;
  const lieu = f?.cite ? `devant ${g.towns[f.cite]?.name ?? 'la cité'}` : 'en rase campagne';
  return {
    vainqueur: tete(v),
    sous: `règne sur le Forez${soiree ? ` · ${pluriel(points.get(v) ?? 0, 'point')}` : ''} · ${pluriel(jours, 'jour')}`,
    autres: standings(g).map((x) => x.player).filter((p) => p !== v).map(tete),
    bataille: f ? [`Jour ${f.jour}, ${lieu} : ${nomNu(g, f.gagnant)} bat ${f.perdant ? nomNu(g, f.perdant) : 'les gardiens du coin'}.`, `${nombre(f.tombes)} au tapis, ${nombre(f.debout)} encore debout.`] : null,
    prix: prixDeMimi(g, v).map((x) => ({ ...x, nom: nomNu(g, x.qui) })),
  };
}

const L = 1080;
const H = 1500;
const OR = '#ffe3a0';
const CREME = '#f5e6c4';
const TITRE = 'Cinzel,Georgia,serif';
const CONTE = '"EB Garamond",Georgia,serif';

export async function dessinerAffiche(a: Affiche): Promise<Blob | null> {
  const toile = Object.assign(document.createElement('canvas'), { width: L, height: H });
  const c = toile.getContext('2d')!;
  const v = blasonDe(a.vainqueur.id);
  const [fond, drap, logo, mimi, ...visages] = await Promise.all([
    ...[MISES.sacre.image, MISES.sacre.drap!, '/img/teaser/logo.webp', imgRonde('mimi')].map(charger),
    ...[a.vainqueur, ...a.autres].map((t) => (t.heros ? charger(imgHeros(t.heros)) : null)),
    ...[`700 100px ${TITRE}`, `italic 500 40px ${CONTE}`].map((f) => document.fonts.load(f).then(() => null, () => null)),
  ]);

  c.fillStyle = '#0a0e15';
  c.fillRect(0, 0, L, H);
  const h = (L * 2) / 3;
  if (fond) c.drawImage(fond, 0, 0, L, h);
  if (fond && drap) {
    /* l'étoffe prend la teinte de la maison, puis sa profondeur : comme à l'écran */
    const etoffe = Object.assign(document.createElement('canvas'), { width: L, height: h });
    const e = etoffe.getContext('2d')!;
    for (const [mode, voile] of [['color', 0], ['multiply', 0.22]] as const) {
      e.globalCompositeOperation = 'source-over';
      e.fillStyle = v.champ;
      e.fillRect(0, 0, L, h);
      e.fillStyle = `rgba(255,255,255,${voile})`;
      e.fillRect(0, 0, L, h);
      e.globalCompositeOperation = 'destination-in';
      e.drawImage(drap, 0, 0, L, h);
      c.globalCompositeOperation = mode;
      c.drawImage(etoffe, 0, 0);
    }
    c.globalCompositeOperation = 'source-over';
    for (const [x, y, t, pente] of BRODERIES.sacre ?? []) {
      c.save();
      c.scale(L / 1536, L / 1536);
      c.translate(x, y);
      c.transform(1, Math.tan((pente * Math.PI) / 180), 0, 1, 0, 0);
      c.scale(t / 24, t / 24);
      c.translate(-12, -12);
      c.globalAlpha = 0.86;
      c.fillStyle = v.fil;
      c.fill(new Path2D(v.meuble));
      c.restore();
    }
  }
  const nuit = c.createLinearGradient(0, h * 0.5, 0, h);
  nuit.addColorStop(0, '#0a0e1500');
  nuit.addColorStop(1, '#0a0e15');
  c.fillStyle = nuit;
  c.fillRect(0, h * 0.5, L, h * 0.5 + 2);
  if (logo) c.drawImage(logo, 330, 34, 420, (420 * logo.height) / logo.width);

  const cadre = (x: number, y: number, l: number, ht: number, r: number): void => {
    c.beginPath();
    c.roundRect(x, y, l, ht, r);
  };
  /** Un visage dans son cadre, aux couleurs de sa maison. */
  const portrait = (im: HTMLImageElement | null | undefined, id: PlayerId, x: number, y: number, l: number, ht: number, trait: number): void => {
    const { champ, fil, meuble } = blasonDe(id);
    c.save();
    c.shadowColor = '#000c';
    c.shadowBlur = trait * 5;
    c.fillStyle = '#e2b456';
    cadre(x - trait * 1.6, y - trait * 1.6, l + trait * 3.2, ht + trait * 3.2, 20);
    c.fill();
    c.restore();
    c.fillStyle = champ;
    cadre(x - trait, y - trait, l + trait * 2, ht + trait * 2, 17);
    c.fill();
    c.save();
    cadre(x, y, l, ht, 12);
    c.clip();
    if (im) {
      const e = Math.max(l / im.width, ht / im.height);
      c.drawImage(im, x + (l - im.width * e) / 2, y + (ht - im.height * e) * 0.12, im.width * e, im.height * e);
    }
    c.restore();
    const t = l * 0.3;
    c.save();
    c.translate(x + l / 2 - t / 2, y + ht - t * 0.62);
    c.scale(t / 24, t / 24);
    c.fillStyle = champ;
    c.fill(new Path2D(ECU));
    c.fillStyle = fil;
    c.fill(new Path2D(meuble));
    c.strokeStyle = '#e9c778';
    c.lineWidth = 1.7;
    c.stroke(new Path2D(ECU));
    c.restore();
  };
  const ecrire = (texte: string, x: number, y: number, police: string, couleur: string, alignement: CanvasTextAlign = 'center', large = L - 120): void => {
    c.font = police;
    c.fillStyle = couleur;
    c.textAlign = alignement;
    c.fillText(texte, x, y, large);
  };

  /* la couronne du trône reste juste au-dessus du portrait */
  portrait(visages[0], a.vainqueur.id, 398, 378, 284, 340, 7);
  c.save();
  c.shadowColor = '#000';
  c.shadowBlur = 26;
  let corps = 132;
  for (c.font = `700 ${corps}px ${TITRE}`; corps > 60 && c.measureText(a.vainqueur.nom).width > L - 130; ) c.font = `700 ${(corps -= 6)}px ${TITRE}`;
  ecrire(a.vainqueur.nom, L / 2, 866, `700 ${corps}px ${TITRE}`, '#ffeebf');
  c.restore();
  ecrire(a.sous, L / 2, 922, `italic 500 43px ${CONTE}`, CREME);

  const pas = Math.min(300, (L - 100) / Math.max(1, a.autres.length));
  a.autres.forEach((t, i) => {
    const x = L / 2 + (i - (a.autres.length - 1) / 2) * pas;
    portrait(visages[1 + i], t.id, x - pas / 2 + 26, 956, 80, 96, 4);
    ecrire(t.nom, x - pas / 2 + 124, 1000, `700 31px ${TITRE}`, OR, 'left', pas - 128);
    ecrire(t.compte, x - pas / 2 + 124, 1036, `italic 500 30px ${CONTE}`, CREME, 'left', pas - 128);
  });

  /* ce qui manque au récit laisse de l'air au-dessus et au-dessous */
  let y = 1112 + Math.max(0, 346 - (a.bataille ? 134 : 0) - (a.prix.length ? 38 + 64 * a.prix.length : 0)) / 3;
  const filet = (titre: string): void => {
    ecrire(titre, L / 2, y, `600 27px ${TITRE}`, '#e9c778');
    const demi = c.measureText(titre).width / 2 + 24;
    c.fillStyle = '#a57a33';
    c.fillRect(70, y - 10, L / 2 - demi - 70, 2);
    c.fillRect(L / 2 + demi, y - 10, L / 2 - demi - 70, 2);
  };
  if (a.bataille) {
    filet('La bataille la plus folle');
    a.bataille.forEach((ligne, k) => ecrire(ligne, L / 2, y + 42 + k * 38, `italic 500 35px ${CONTE}`, CREME));
    y += 134;
  }
  if (a.prix.length) {
    filet('Les prix de Mimi');
    c.save();
    c.beginPath();
    c.arc(126, y + 94, 66, 0, Math.PI * 2);
    c.lineWidth = 8;
    c.strokeStyle = '#e2b456';
    c.stroke();
    c.clip();
    if (mimi) c.drawImage(mimi, 60, y + 28, 132, 132);
    c.restore();
    a.prix.forEach((x, i) => {
      const ligne = y + 44 + i * 64;
      ecrire(`${x.titre} : ${x.nom}`, 212, ligne, `700 27px ${TITRE}`, OR, 'left', L - 270);
      ecrire(x.mot, 212, ligne + 29, `italic 500 28px ${CONTE}`, CREME, 'left', L - 270);
    });
  }
  c.strokeStyle = '#c79a45';
  c.lineWidth = 5;
  cadre(14, 14, L - 28, H - 28, 22);
  c.stroke();
  c.lineWidth = 1.5;
  cadre(25, 25, L - 50, H - 50, 15);
  c.stroke();
  return new Promise((r) => toile.toBlob(r, 'image/jpeg', 0.9));
}

const fichier = (image: Blob): File => new File([image], 'les-comtes-du-forez.jpg', { type: 'image/jpeg' });
/** Vrai si l'appareil sait envoyer une image à quelqu'un. */
export const saitEnvoyer = (image: Blob): boolean => typeof navigator.canShare === 'function' && navigator.canShare({ files: [fichier(image)] });

/** Par le partage de l'appareil, sinon dans ses téléchargements. Rend `true` si l'image a été enregistrée. */
export async function envoyerAffiche(image: Blob): Promise<boolean> {
  if (saitEnvoyer(image)) {
    try {
      await navigator.share({ files: [fichier(image)] });
      return false;
    } catch (e) {
      /* on a refermé le partage : c'est un choix, pas une panne */
      if (e instanceof DOMException && e.name === 'AbortError') return false;
    }
  }
  const url = URL.createObjectURL(image);
  const lien = Object.assign(document.createElement('a'), { href: url, download: 'les-comtes-du-forez.jpg' });
  document.body.append(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}
