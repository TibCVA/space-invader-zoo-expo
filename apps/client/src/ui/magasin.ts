import { useSyncExternalStore } from 'react';

/** Petit magasin observable, pour ce qui n'appartient pas à l'état de partie. */
export interface Magasin<T extends object> {
  lire(): T;
  poser(p: Partial<T>): void;
  ecouter(f: () => void): () => void;
}
export function magasin<T extends object>(initial: T): Magasin<T> {
  let v = initial;
  const abonnes = new Set<() => void>();
  return {
    lire: () => v,
    poser: (p) => {
      v = { ...v, ...p };
      for (const f of [...abonnes]) f();
    },
    ecouter: (f) => {
      abonnes.add(f);
      return () => abonnes.delete(f);
    },
  };
}
export function utiliser<T extends object, R>(m: Magasin<T>, choix: (v: T) => R): R {
  return useSyncExternalStore(m.ecouter, () => choix(m.lire()));
}
