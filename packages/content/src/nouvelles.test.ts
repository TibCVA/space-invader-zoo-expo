import { describe, expect, it } from 'vitest';
import { ACTES, gazette, manchette } from './nouvelles.js';
import { COUSINS, voixDe } from './repliques.js';

describe('les nouvelles des maisons', () => {
  it('chaque cousin raconte chaque sorte de fait à sa façon, sans rien emprunter à personne', () => {
    const vues = new Map<string, string>();
    for (const h of [...COUSINS, 'georges']) {
      for (const [n, a] of ACTES.entries()) {
        const l = h === 'georges' ? gazette(h, a) : gazette(h, a).slice(0, -gazette('georges', a).length);
        expect(l.length, `${h}, ${a}`).toBeGreaterThan(0);
        for (const t of l) {
          expect(t.length, t).toBeLessThanOrEqual(76);
          expect(t, t).not.toMatch(/['"«»]|\s$/);
          expect(vues.get(t), t).toBeUndefined();
          vues.set(t, `${h} ${String(n)}`);
        }
      }
      for (const l of Object.values(voixDe(h)).flatMap((x) => (Array.isArray(x) ? (x as string[]) : []))) expect(vues.has(l), l).toBe(false);
    }
    expect(vues.size).toBeGreaterThan(240);
  });
  it('les titres accordent les noms de lieux', () => {
    const t = (acte: (typeof ACTES)[number], quoi?: string, chez?: string): string => manchette({ acte, qui: 'Clotilde', ...(quoi ? { quoi } : {}), ...(chez ? { chez } : {}) });
    expect(t('bourg', 'Le Châtelard')).toBe('Clotilde s’installe au Châtelard');
    expect(t('bourg', 'Les Salles')).toBe('Clotilde s’installe aux Salles');
    expect(t('bourg', 'La Chambonie')).toBe('Clotilde s’installe à La Chambonie');
    expect(t('bourg', 'Le Lac', 'Paul')).toBe('Clotilde prend Le Lac à Paul');
    expect(t('capitale', 'Arconsat')).toBe('Clotilde s’empare d’Arconsat');
    expect(t('capitale', 'La Renaudie', 'Paul')).toBe('Clotilde chasse Paul de La Renaudie');
    expect(t('rapine', 'Péage des Hauts', 'vous')).toBe('Clotilde vous prend le Péage des Hauts');
    expect(t('rapine', 'Atelier des Grenadières', 'vous')).toBe('Clotilde vous prend l’Atelier des Grenadières');
    expect(t('rapine', 'Rouet des Prades', 'vous')).toBe('Clotilde vous prend le Rouet des Prades');
    expect(t('rapine', 'Saline du Lac', 'vous')).toBe('Clotilde vous prend la Saline du Lac');
    expect(t('ruine')).toBe('La maison de Clotilde s’éteint');
  });
});
