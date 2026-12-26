/** Ce qui rend un héros unique, dit en une ligne et chiffré pour son niveau. */
import { CREATURES, SKILLS, SPELL_SCHOOL_LABELS, SPELLS } from '@auvergne/content';
import type { HeroDef } from '@auvergne/engine';

export interface Specialite {
  icone: string;
  nom: string;
  effet: string;
}
const NOMS: Record<string, string> = { ecus: 'écus', bois: 'bois', granit: 'granit', fer: 'fer', sel: 'sel', essence: 'essence', filDor: 'fil d’or' };

export function specialiteDe(d: HeroDef, niveau = 1): Specialite {
  const s = d.specialty;
  switch (s.kind) {
    case 'creature':
      return { icone: 'epee', nom: CREATURES[s.creature]?.namePlural ?? 'Troupe favorite', effet: `+${s.perLevelBp / 100} % de dégâts par niveau${niveau > 1 ? ` (+${Math.min(50, (s.perLevelBp * niveau) / 100)} % aujourd’hui)` : ''}` };
    case 'skill': {
      const k = SKILLS[s.skill];
      return { icone: k?.icon ?? 'etoile', nom: k?.name ?? 'Compétence', effet: `effets renforcés de ${5 * niveau} %, puis de 5 % à chaque niveau` };
    }
    case 'resource':
      return { icone: `ressource_${s.resource}`, nom: s.resource === 'ecus' ? 'Bonnes affaires' : `Marchand de ${NOMS[s.resource]}`, effet: `+${s.perDay} ${NOMS[s.resource]} chaque matin` };
    case 'movement':
      return { icone: 'pas', nom: 'Bon pied, bon œil', effet: `+${s.bonus} points de marche par jour, soit ${Math.round(s.bonus / 100)} cases` };
    case 'vision':
      return { icone: 'oeil', nom: 'Longue vue', effet: `voit ${s.bonus} cases plus loin` };
    case 'siege':
      return { icone: 'marteau', nom: 'Briseur de portes', effet: `+${(s.bp - 10000) / 100} % de dégâts contre les murs` };
    case 'school':
      return { icone: 'livre', nom: `École des ${SPELL_SCHOOL_LABELS[s.school]}`, effet: `ces sorts coûtent ${Math.round((10000 - s.costBp) / 100)} % de mana en moins` };
    case 'spell':
      return { icone: 'livre', nom: SPELLS[s.spell]?.name ?? 'Sort favori', effet: `coûte ${Math.round((10000 - s.costBp) / 100)} % de mana en moins` };
    case 'build_discount':
      return { icone: 'marteau', nom: 'Bâtisseuse', effet: `tous les ouvrages coûtent ${Math.round((10000 - s.bp) / 100)} % de moins` };
    case 'diplomacy':
      return { icone: 'parchemin', nom: 'Pactes de village', effet: `villages et vagabonds ${(s.bp - 10000) / 100} % plus faciles à rallier` };
    case 'weather':
      return { icone: 'oeil', nom: 'Lecture du ciel', effet: 'peut retarder le mauvais temps une fois par semaine' };
  }
}
