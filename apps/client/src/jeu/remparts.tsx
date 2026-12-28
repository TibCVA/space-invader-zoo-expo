/** Un rival attaque pendant son tour : la cloche sonne, et le joueur choisit entre se battre et laisser faire. */
import type { ReactElement, ReactNode } from 'react';
import { deVille, HEROES } from '@auvergne/content';
import { heroOfSide, type CombatState, type GameState } from '@auvergne/engine';
import { Bouton, Fenetre, Icon } from '../ui/bases.js';
import { nomNu } from './nouvelles.js';
import { regie } from './regie.js';

const nomDe = (g: GameState, c: CombatState, camp: 0 | 1): string => HEROES[heroOfSide(g, c, camp)?.def ?? '']?.name ?? nomNu(g, camp === 0 ? c.attacker.player : c.defender.player);

/** « Loïc est sous les murs de Cervières », ou « Loïc tombe sur Agathe ». */
export function titreDeLAlerte(g: GameState, c: CombatState): string {
  const cite = c.defender.town ? g.towns[c.defender.town] : null;
  return cite ? `${nomDe(g, c, 0)} est sous les murs ${deVille(cite.name)}` : `${nomDe(g, c, 0)} tombe sur ${nomDe(g, c, 1)}`;
}

function situation(g: GameState, c: CombatState): string {
  if (!c.defender.town) return 'Pas de murs, pas de cloche, et la soupe est encore chaude. Il faudra faire sans.';
  if (!c.defender.hero) return 'Les portes sont fermées. Il n’y a plus de capitaine dans la place : la garnison regarde vers vous.';
  return `Les portes sont fermées, l’huile chauffe. ${nomDe(g, c, 1)} vous garde une place au créneau.`;
}

export function AuxRemparts({ g, c, children }: { g: GameState; c: CombatState; children: ReactNode }): ReactElement {
  return (
    <Fenetre
      titre={titreDeLAlerte(g, c)}
      icone={<Icon name="combat" size={36} />}
      large={760}
      pied={
        <>
          <Bouton icone="vitesse" onClick={() => regie().deleguer()} id="laisser-faire" aide="Vos capitaines se battent sans vous. On vous montre ce que cela donnerait avant de décider.">
            Laisser faire les capitaines
          </Bouton>
          <Bouton genre="or" icone="epee" onClick={() => void regie().livrer()} id="livrer">
            Défendre
          </Bouton>
        </>
      }
    >
      <div className="alerte-remparts">
        <img src="/img/tableaux/attaque.webp" alt="" />
        <p className="conte">{situation(g, c)}</p>
      </div>
      {children}
    </Fenetre>
  );
}
