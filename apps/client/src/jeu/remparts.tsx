/** Un rival attaque pendant son tour : la cloche sonne, et le joueur choisit entre se battre et laisser faire. */
import type { ReactElement, ReactNode } from 'react';
import { deVille, HEROES } from '@auvergne/content';
import { heroOfSide, type Assaut, type CombatState, type GameState, type PlayerId } from '@auvergne/engine';
import { Bouton, bulle, Creature, Fenetre, FicheCreature, Icon } from '../ui/bases.js';
import { nomNu } from './nouvelles.js';
import { regie } from './regie.js';

const nomDe = (g: GameState, c: CombatState, camp: 0 | 1): string => HEROES[heroOfSide(g, c, camp)?.def ?? '']?.name ?? nomNu(g, camp === 0 ? c.attacker.player : c.defender.player);

/** « Loïc est sous les murs de Cervières », ou « Loïc tombe sur Agathe ». */
export function titreDeLAlerte(g: GameState, c: CombatState): string {
  const cite = c.defender.town ? g.towns[c.defender.town] : null;
  if (c.assaut && cite) return `Les routiers sont sous les murs ${deVille(cite.name)}`;
  return cite ? `${nomDe(g, c, 0)} est sous les murs ${deVille(cite.name)}` : `${nomDe(g, c, 0)} tombe sur ${nomDe(g, c, 1)}`;
}

function situation(g: GameState, c: CombatState): string {
  if (c.assaut) return `${nomNu(g, c.attacker.player)} les paie, et ils veulent votre caisse. S’ils entrent, un quart du trésor s’en va. S’ils fuient, la leur est à vous.`;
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

/* ───────────────── L'assaut de la semaine, avant qu'il n'arrive ───────────────── */

export const assautSur = (g: GameState, moi: PlayerId): Assaut | null => g.assauts?.find((a) => a.joueur === moi && g.towns[a.cite]?.owner === moi) ?? null;

const quand = (g: GameState, a: Assaut): string => (a.jour <= g.turn ? 'à la fin de ce tour' : a.jour === g.turn + 1 ? 'demain' : `dans ${a.jour - g.turn} jours`);

const Bande = ({ a }: { a: Assaut }): ReactElement => (
  <div className="armee">
    {a.armee.map((p) => <Creature key={p.creature} pile={p} aide={<FicheCreature id={p.creature} compte={p.count} />} />)}
  </div>
);

/** Au-dessus du bouton de fin du tour : c'est lui qui fera sonner la cloche. */
export function AlerteAssaut({ g, moi }: { g: GameState; moi: PlayerId }): ReactElement | null {
  const a = assautSur(g, moi);
  if (!a) return null;
  return (
    <button type="button" id="alerte-assaut" className="tuile alerte-assaut" onClick={() => regie().allerEnCite(a.cite)} {...bulle(<><strong>Des routiers marchent sur {g.towns[a.cite]!.name}</strong><div className="petit">Faites-y entrer un héros, ou levez des troupes pour garder les murs.</div></>)}>
      <Icon name="combat" size={24} />
      <span className="petit">
        <strong>{g.towns[a.cite]!.name}</strong> attaquée {quand(g, a)}
      </span>
    </button>
  );
}

/** Dans la cité visée : qui vient, et quand. */
export function BandeEnVue({ g, moi, cite }: { g: GameState; moi: PlayerId; cite: string }): ReactElement | null {
  const a = assautSur(g, moi);
  if (a?.cite !== cite) return null;
  return (
    <div className="tuile bande-en-vue">
      <span className="petit ton-rouge">Les routiers attaquent {quand(g, a)} :</span>
      <Bande a={a} />
    </div>
  );
}
