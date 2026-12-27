import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { RencontreChoix, RencontreEffet } from '@auvergne/engine';
import { ARTIFACTS } from './artifacts.js';
import { AVENTURES } from './aventures.js';
import { DOYENNES, SCENES_DES_DAMES } from './doyennes.js';
import { RENCONTRES, RENCONTRES_GRANDE } from './rencontres.js';
import { COUSINS } from './repliques.js';

const racine = fileURLToPath(new URL('../../../apps/client/public', import.meta.url));

describe('les rencontres de la route', () => {
  it('sont nombreuses, distinctes, et leurs images existent', () => {
    expect(RENCONTRES.length).toBeGreaterThanOrEqual(24);
    expect(new Set(RENCONTRES.map((r) => r.id)).size).toBe(RENCONTRES.length);
    for (const r of RENCONTRES) expect(existsSync(racine + r.image), r.image).toBe(true);
  });
  it('laissent toujours une réponse gratuite, et chaque issue raconte quelque chose', () => {
    for (const r of RENCONTRES) {
      expect(r.choix.length).toBeGreaterThanOrEqual(2);
      expect(r.choix.some((c) => !c.prix), r.id).toBe(true);
      for (const c of r.choix) for (const i of c.issues) {
        expect(i.poids).toBeGreaterThan(0);
        expect(i.texte.length).toBeGreaterThan(15);
        expect(Object.keys(i.effet ?? {}).length, `${r.id} : ${c.texte}`).toBeGreaterThan(0);
      }
    }
  });
});

/** Les règles de toute scène : une réponse gratuite, et chaque issue raconte et rapporte quelque chose. */
function tenir(ou: string, choix: readonly RencontreChoix[]): RencontreEffet[] {
  expect(choix.some((c) => !c.prix), ou).toBe(true);
  return choix.flatMap((c) => c.issues.map((i) => {
    expect(i.texte.length, ou).toBeGreaterThan(15);
    expect(Object.keys(i.effet ?? {}).length, `${ou} : ${c.texte}`).toBeGreaterThan(0);
    return i.effet!;
  }));
}

describe('la grande carte', () => {
  it('ajoute les douze cousins et huit lieux-dits, sans toucher à la première liste', () => {
    expect(RENCONTRES).toHaveLength(24);
    expect(new Set([...RENCONTRES, ...RENCONTRES_GRANDE].map((r) => r.id)).size).toBe(24 + RENCONTRES_GRANDE.length);
    expect(RENCONTRES_GRANDE.flatMap((r) => r.cousin ?? []).sort()).toEqual([...COUSINS].sort());
    expect(RENCONTRES_GRANDE.filter((r) => r.pres)).toHaveLength(8);
    for (const r of RENCONTRES_GRANDE) {
      expect(existsSync(racine + r.image), r.image).toBe(true);
      expect(r.choix.length).toBeGreaterThanOrEqual(2);
      tenir(r.id, r.choix);
    }
  });

  it('raconte des aventures dont chaque fin, quelle que soit la réponse, donne le prix', () => {
    for (const a of AVENTURES) {
      expect(ARTIFACTS[a.lot]?.rarity, a.lot).toBe('majeur');
      a.etapes.forEach((e, i) => {
        expect(existsSync(racine + e.image), e.image).toBe(true);
        for (const choix of [e.choix, ...(e.variantes ?? []).flatMap((v) => (v.reponses ? [v.reponses] : []))])
          for (const effet of tenir(`${a.id}/${i}`, choix)) expect(effet.objet, `${a.id}/${i}`).toBe(i === a.etapes.length - 1 ? a.lot : undefined);
      });
      expect(a.tropTard.texte).toContain('{cousin}');
      expect(tenir(a.id, a.tropTard.choix).every((e) => e.ressources?.ecus === 4000)).toBe(true);
    }
  });

  it('laisse Mimi et Lilette dire leur mot chaque semaine, sans rien donner d’autre que promis', () => {
    const { mimi, lilette } = SCENES_DES_DAMES;
    for (const s of [...mimi.semaines, ...Object.values(mimi.remarques)]) for (const e of tenir(s.texte, s.choix)) expect(e).toEqual({ moral: 1 });
    for (const s of lilette.suites) for (const e of tenir('lilette', s)) expect(e).toEqual({ ressources: { sel: 2 }, mana: 15 });
    expect(DOYENNES.lilette.mots.length).toBeGreaterThanOrEqual(8);
  });

  it('n’emploie jamais deux fois la même phrase', () => {
    const textes = [
      ...RENCONTRES_GRANDE.flatMap((r) => [r.texte, ...r.choix.flatMap((c) => c.issues.map((i) => i.texte))]),
      ...AVENTURES.flatMap((a) => [a.tropTard.texte, ...a.etapes.flatMap((e) => [e.texte, e.but, ...e.choix.flatMap((c) => c.issues.map((i) => i.texte))])]),
      ...SCENES_DES_DAMES.mimi.semaines.flatMap((s) => [s.texte, ...s.choix.flatMap((c) => c.issues.map((i) => i.texte))]),
    ];
    expect(new Set(textes).size).toBe(textes.length);
  });
});
