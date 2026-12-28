import { describe, expect, it } from 'vitest';
import { MAP_ROWS, REGIONS, type StartKey } from '@auvergne/engine';
import { anchorCell } from './anchors.js';
import { START_POSITIONS as GRANDE } from './grande/starts.js';
import { NEUTRAL_CENTERS, START_KEYS, START_POSITIONS, START_SETS, combinaisonsDeDeparts, placer } from './starts.js';

const ALL: StartKey[] = ['arconsat', 'viscomtat', 'cervieres', 'noiretable', 'renaudie'];

/*
 * Écarts minimaux entre capitales, en cases de Tchebychev.
 *
 * Ils sont exprimés en fraction de la hauteur de la carte plutôt qu'en cases,
 * parce que ce qu'on veut garantir est une part du pays et non un nombre : que
 * deux bannières ne se touchent pas au premier jour. Écrits en dur — 60 et 80
 * sur une carte haute de 416 — ils exigeaient, à la taille d'une XL de HMM3,
 * le tiers et près de la moitié de la hauteur du monde entre deux voisins, ce
 * qu'aucun placement à cinq ne peut tenir. Les fractions reprennent exactement
 * l'intention d'origine : 416 / 7 ≈ 59 et 416 / 5 ≈ 83.
 */
const ECART_MIN = Math.trunc(MAP_ROWS / 7);
const ECART_OPPOSE = Math.trunc(MAP_ROWS / 5);

describe('positions de départ', () => {
  it('publie exactement les cinq clefs du brief', () => {
    expect(Object.keys(START_POSITIONS).sort()).toEqual([...ALL].sort());
    expect([...START_KEYS].sort()).toEqual([...ALL].sort());
  });

  it('remplit le contrat StartPosition', () => {
    for (const key of ALL) {
      const sp = START_POSITIONS[key];
      expect(sp.key).toBe(key);
      expect(sp.label.length).toBeGreaterThan(3);
      expect(sp.townUid).toBe(`T_${key === 'renaudie' ? 'renaudie' : key}`);
      expect(REGIONS).toContain(sp.region);
      expect(Number.isInteger(sp.at.col)).toBe(true);
      expect(Number.isInteger(sp.at.row)).toBe(true);
    }
  });

  it('se place exactement sur l’ancrage du bourg', () => {
    expect(START_POSITIONS.arconsat.at).toEqual(anchorCell('arconsat'));
    expect(START_POSITIONS.viscomtat.at).toEqual(anchorCell('viscomtat'));
    expect(START_POSITIONS.cervieres.at).toEqual(anchorCell('cervieres'));
    expect(START_POSITIONS.noiretable.at).toEqual(anchorCell('noiretable'));
    expect(START_POSITIONS.renaudie.at).toEqual(anchorCell('renaudie'));
  });

  it('donne des identifiants de cité uniques', () => {
    const uids = new Set(ALL.map((k) => START_POSITIONS[k].townUid));
    expect(uids.size).toBe(5);
    for (const n of NEUTRAL_CENTERS) expect(uids.has(n.townUid)).toBe(false);
  });

  it('éloigne suffisamment les capitales les unes des autres', () => {
    for (let i = 0; i < ALL.length; i++) {
      for (let j = i + 1; j < ALL.length; j++) {
        const a = START_POSITIONS[ALL[i]].at;
        const b = START_POSITIONS[ALL[j]].at;
        const d = Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row));
        expect(d, `${ALL[i]} / ${ALL[j]}`).toBeGreaterThan(ECART_MIN);
      }
    }
  });
});

describe('combinaisons équilibrées', () => {
  it('couvre 2, 3, 4 et 5 bannières', () => {
    expect(Object.keys(START_SETS).sort()).toEqual(['2', '3', '4', '5']);
  });

  it('propose des ensembles de la bonne taille, sans doublon interne', () => {
    for (const n of [2, 3, 4, 5] as const) {
      const sets = START_SETS[n];
      expect(sets.length, `${n} joueurs`).toBeGreaterThanOrEqual(1);
      for (const set of sets) {
        expect(set.length).toBe(n);
        expect(new Set(set).size).toBe(n);
        for (const key of set) expect(ALL).toContain(key);
      }
    }
  });

  it('ne propose jamais deux fois le même ensemble', () => {
    for (const n of [2, 3, 4, 5] as const) {
      const seen = new Set<string>();
      for (const set of START_SETS[n]) {
        const signature = [...set].sort().join('|');
        expect(seen.has(signature), `doublon pour ${n} joueurs : ${signature}`).toBe(false);
        seen.add(signature);
      }
    }
  });

  it('emploie les cinq départs à cinq bannières', () => {
    expect(START_SETS[5].length).toBe(1);
    expect([...START_SETS[5][0]].sort()).toEqual([...ALL].sort());
  });

  it('donne à chaque départ au moins une combinaison à deux, trois et quatre', () => {
    for (const n of [2, 3, 4] as const) {
      const used = new Set<StartKey>();
      for (const set of START_SETS[n]) for (const key of set) used.add(key);
      expect(used.size, `${n} joueurs`).toBe(5);
    }
  });

  it('espace correctement les bannières dans chaque combinaison', () => {
    for (const n of [2, 3, 4, 5] as const) {
      for (const set of START_SETS[n]) {
        for (let i = 0; i < set.length; i++) {
          for (let j = i + 1; j < set.length; j++) {
            const a = START_POSITIONS[set[i]].at;
            const b = START_POSITIONS[set[j]].at;
            const d = Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row));
            expect(d, `${set[i]} / ${set[j]}`).toBeGreaterThan(ECART_MIN);
          }
        }
      }
    }
  });

  it('choisit à deux bannières des paires réellement opposées', () => {
    for (const set of START_SETS[2]) {
      const a = START_POSITIONS[set[0]].at;
      const b = START_POSITIONS[set[1]].at;
      const d = Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row));
      expect(d, set.join(' / ')).toBeGreaterThan(ECART_OPPOSE);
    }
  });
});

describe('combinaisons de la carte 5', () => {
  const sets = combinaisonsDeDeparts('5.0.0-forez');
  it('la carte 4 garde les siennes', () => {
    expect(combinaisonsDeDeparts('4.2.1')).toBe(START_SETS);
    expect(combinaisonsDeDeparts('')).toBe(START_SETS);
  });

  it('chaque village se joue encore à deux, trois, quatre et cinq, sans ensemble en double', () => {
    for (const n of [2, 3, 4, 5] as const) {
      expect(new Set(sets[n].flat()).size, `${n} joueurs`).toBe(5);
      for (const set of sets[n]) expect(new Set(set).size).toBe(n);
      expect(new Set(sets[n].map((l) => [...l].sort().join('|'))).size).toBe(sets[n].length);
    }
  });

  it('les maisons y sont plus voisines, sans duel de palier entre Cervières et Noirétable', () => {
    const ecarts = (l: StartKey[][]): number => {
      const d = l.flatMap((s) => s.flatMap((a, i) => s.slice(i + 1).map((b) => Math.hypot(GRANDE[a].at.col - GRANDE[b].at.col, GRANDE[a].at.row - GRANDE[b].at.row))));
      return d.reduce((x, y) => x + y, 0) / d.length;
    };
    for (const n of [2, 3, 4] as const) expect(ecarts(sets[n]), `${n} joueurs`).toBeLessThan(ecarts(START_SETS[n]));
    expect(sets[2].some((s) => s.includes('cervieres') && s.includes('noiretable'))).toBe(false);
  });
});

describe('la place du premier joueur', () => {
  it('n’importe quel village lui échoit, sur les deux cartes, et le reste de l’ensemble suit', () => {
    for (const carte of ['4', '5']) {
      for (const n of [2, 3, 4, 5] as const) {
        const sets = combinaisonsDeDeparts(carte)[n];
        const tires = Array.from({ length: n * sets.length }, (_, de) => placer(sets, de));
        expect(new Set(tires.map((l) => l[0])).size, `carte ${carte}, ${n} joueurs`).toBe(new Set(sets.flat()).size);
        for (const l of tires) expect(sets.map((s) => [...s].sort().join())).toContain([...l].sort().join());
      }
    }
  });
  it('celui qu’il a choisi lui revient toujours', () => {
    for (const depart of ALL) for (let de = 0; de < 12; de++) expect(placer(combinaisonsDeDeparts('5')[3], de, depart)[0]).toBe(depart);
  });
});

describe('centres neutres capturables', () => {
  it('reprend les quatre bourgs du brief', () => {
    expect(NEUTRAL_CENTERS.map((n) => n.anchor).sort()).toEqual(
      ['chabreloche', 'hermitage', 'le_lac', 'vollore'].sort(),
    );
  });

  it('donne à chacun une vocation économique et une région', () => {
    for (const n of NEUTRAL_CENTERS) {
      expect(n.vocation.length).toBeGreaterThan(4);
      expect(REGIONS).toContain(n.region);
      expect(n.townUid.startsWith('T_')).toBe(true);
    }
  });
});
