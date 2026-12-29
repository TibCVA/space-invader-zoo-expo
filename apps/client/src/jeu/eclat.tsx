/** Ce qui mérite qu'on s'arrête une seconde : une pièce trouvée, un niveau gagné. Un soleil d'or tourne derrière. */
import type { ReactElement, ReactNode } from 'react';
import { ARTIFACTS } from '@auvergne/content';
import { describeEffectList, PRIMARY_LABELS } from '@auvergne/engine';
import type { ArtifactDef, ArtifactId, PrimaryStat } from '@auvergne/engine';
import { signe } from '../screens/format.js';
import { Icon } from '../ui/bases.js';

export function Soleil({ children, ton = 'or', taille = 96 }: { children: ReactNode; ton?: string; taille?: number }): ReactElement {
  return (
    <div className={`soleil s-${ton}`} style={{ '--s': `${taille}px` } as never}>
      <i aria-hidden="true" />
      <i aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

const RARETES: Record<ArtifactDef['rarity'], string> = { commun: 'Pièce commune', rare: 'Pièce rare', majeur: 'Pièce majeure', relique: 'Relique' };

/** Ce que la pièce donne à qui la porte, en clair. */
export function donsDe(a: ArtifactDef): string[] {
  const l = Object.entries(a.primary ?? {}).filter(([, v]) => v).map(([k, v]) => `${PRIMARY_LABELS[k as PrimaryStat]} ${signe(v)}`);
  return [...l, ...describeEffectList(a.effects)];
}

export function Piece({ id, taille = 76, compter = 3 }: { id: ArtifactId; taille?: number; compter?: number }): ReactElement | null {
  const a = ARTIFACTS[id];
  if (!a) return null;
  return (
    <div className="piece">
      <Soleil ton={a.rarity} taille={taille}><Icon name={a.icon} size={Math.round(taille * 0.74)} /></Soleil>
      <div>
        <small className={`rarete t-${a.rarity}`}>{RARETES[a.rarity]}</small>
        <strong>{a.name}</strong>
        <div className="petit ton-vert">{donsDe(a).slice(0, compter).join(' · ')}</div>
      </div>
    </div>
  );
}
