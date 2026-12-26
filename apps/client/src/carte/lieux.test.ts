/** Deux lieux qui ne donnent pas la même chose ne se ressemblent pas, et leur fiche montre ce que montre la carte. */
// @ts-expect-error `node:fs` n'est pas dans les types du client : ce test tourne sous Node.
import { existsSync } from 'node:fs';
import { buildWorld } from '@auvergne/map';
import type { MapObject } from '@auvergne/engine';
import { describe, expect, it } from 'vitest';
import { imageDuLieu } from '../jeu/recits.js';
import { lieu, PORTES } from './lieux.js';

const PUBLIC = new URL('../../public', import.meta.url).pathname;
const fichier = (m: string): boolean => ['carte', 'decor', 'batiments'].some((d) => existsSync(`${PUBLIC}/img/${d}/${m}.webp`));
/** Ce que le joueur distingue : le genre, ce que ça rapporte, le nom d'un repaire. */
const sorte = (o: MapObject): string => {
  const repaire = o.kind === 'banque' ? /crypte|terrier|grange|repaire/i.exec(String(o.data['name']))?.[0] : '';
  return [o.kind, o.kind === 'mine' || o.kind === 'ressource' ? o.data['resource'] : '', o.kind === 'demeure' ? String(o.data['creature']).replace(/_up$/, '') : '', repaire, o.data['rocher'] ?? '', o.data['tresor'] ? 'tresor' : ''].join(':');
};

describe('les lieux de la carte', () => {
  const objets = [4242, 20250816, 7].flatMap((g) => buildWorld(g).objects).filter((o) => !['garde', 'ville', 'village'].includes(o.kind));

  it('chaque sorte de lieu a sa silhouette à elle', () => {
    const vus = new Map<string, string>();
    for (const o of objets) {
      const principale = lieu(o, 'granit').pieces[0]!.m;
      const deja = vus.get(principale);
      if (deja) expect(sorte(o), `« ${principale} » sert à deux sortes de lieux`).toBe(deja);
      else vus.set(principale, sorte(o));
    }
    expect(vus.size).toBeGreaterThan(38);
  });

  it('chaque pièce et chaque image de fiche existent, et la fiche montre la même chose que la carte', () => {
    for (const o of objets) {
      const l = lieu(o, 'granit');
      for (const p of l.pieces) expect(fichier(p.m), p.m).toBe(true);
      const image = imageDuLieu(o);
      expect(existsSync(PUBLIC + image), image).toBe(true);
      if (['mine', 'banque', 'demeure'].includes(o.kind)) expect(image).toContain(`/${l.pieces[0]!.m}.webp`);
    }
  });

  it('chaque porte est peinte sur un dessin qui existe, et tient dans son cadre', () => {
    for (const [m, [g, b, l, h]] of Object.entries(PORTES)) {
      expect(fichier(m), m).toBe(true);
      expect(Math.min(g, b, l, h), m).toBeGreaterThan(0);
      expect(Math.max(g + l, b + h), m).toBeLessThan(1);
    }
  });
});
