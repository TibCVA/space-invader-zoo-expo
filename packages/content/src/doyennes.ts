/**
 * Les deux dames du pays. Elles ne se recrutent pas : elles règnent, chacune à sa façon.
 * Mimi tient le comté depuis son manoir du Lac ; Lilette voit venir, dans les brumes de Chabreloche.
 */
export type DoyenneId = 'mimi' | 'lilette';

export interface Doyenne {
  readonly id: DoyenneId;
  readonly name: string;
  readonly title: string;
  readonly devise: string;
  readonly bio: string;
  /** Ce qu'elle dit quand on la salue, à tour de rôle. */
  readonly mots: readonly string[];
}

export const DOYENNES: Readonly<Record<DoyenneId, Doyenne>> = {
  mimi: {
    id: 'mimi',
    name: 'Mimi',
    title: 'Comtesse du Forez',
    devise: 'Battez-vous si vous voulez, mais on passe à table à midi.',
    bio: 'Elle règne sur le Forez depuis son manoir du Lac. Les deux clans se disputent le comté ; Mimi, elle, l’a déjà. Elle le laissera au dernier debout, à condition qu’il ait mis une veste. Aucun cousin n’a jamais gagné une discussion contre elle. Paul prétend que si. Paul n’était pas là.',
    mots: [
      'Battez-vous si vous voulez, mais on passe à table à midi.',
      'Je n’ai pas de préféré. Je n’ai pas dit que je n’avais pas de liste.',
      'Le comté ira au dernier debout. La vaisselle aussi.',
      'Une guerre, d’accord. Mais avec une veste.',
      'Tu pars conquérir le pays sans avoir mangé ?',
    ],
  },
  lilette: {
    id: 'lilette',
    name: 'Lilette',
    title: 'Enchanteresse de Chabreloche',
    devise: 'Je sais déjà qui va gagner. Personne ne me l’a demandé.',
    bio: 'À Chabreloche, quand la brume monte, on dit que c’est le chaudron de Lilette. Elle connaît les sorts, les simples et le nom de chaque chouette. Elle voit l’avenir, surtout le vôtre, et le garde pour elle avec un petit sourire de côté. Qui l’aide apprend où dorment les vieux secrets du pays.',
    mots: [
      'Je sais déjà qui va gagner. Personne ne me l’a demandé.',
      'La brume, c’est moi. Le brouillard, non, c’est le temps.',
      'J’ai lu ton avenir. Prends un parapluie.',
    ],
  },
};
