/**
 * Les deux dames du pays. Elles ne se recrutent pas : elles règnent, chacune à sa façon.
 * Mimi tient le comté depuis son manoir du Lac ; Lilette voit venir, dans les brumes de Chabreloche.
 */
import type { RencontreChoix, ScenesDesDames } from '@auvergne/engine';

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
      'Assieds-toi là. Non, pas là. C’est pris.',
      'Les chouettes parlent de toi. Je ne traduis que le gentil.',
      'Ce que tu cherches est dans ton autre poche.',
      'Je ne jette pas de sorts. Je les range.',
      'Tout le monde veut connaître la fin. Personne ne demande le dessert.',
    ],
  },
};

/** Une réponse à Mimi : quoi qu'on dise, on repart d'attaque. */
const dire = (texte: string, suite: string): RencontreChoix => ({ texte, issues: [{ poids: 1, texte: suite, effet: { moral: 1 } }] });
/** Une réponse à Lilette : un peu de sel, et les doigts qui picotent. */
const demander = (texte: string, suite: string): RencontreChoix => ({ texte, issues: [{ poids: 1, texte: suite, effet: { ressources: { sel: 2 }, mana: 15 } }] });

/** Quand on repasse les voir, sur la grande carte. Tout ce qu'elles disent est vrai le jour où elles le disent. */
export const SCENES_DES_DAMES: ScenesDesDames = {
  mimi: {
    remarques: {
      cite: {
        texte: '« La dernière fois, {cite} était à toi. » Mimi pose une assiette de plus et n’ajoute rien. Le silence dure le temps d’une soupe.',
        choix: [
          dire('« On va la reprendre. »', '« J’espère bien. J’y ai laissé un moule à tarte. » Il y a des conquêtes qu’on fait pour la gloire, et celle-ci.'),
          dire('« On en trouvera une autre. »', '« C’est ce qu’on disait du premier cheval. » Vous ne connaissez pas l’histoire du premier cheval. Au dessert, vous la connaissez.'),
        ],
      },
      cousin: {
        texte: '« J’ai eu de la visite : {cousin}. Une mine superbe. » Mimi vous regarde de la tête aux bottes, s’arrête aux bottes, et vous avance une chaise.',
        choix: [
          dire('« On a parlé de moi ? »', '« En bien. J’ai corrigé deux ou trois choses. » Elle ne dira pas lesquelles, mais elle vous ressert.'),
          dire('« Il reste de la tarte ? »', '« Non. » Elle va chercher l’autre, qu’elle avait mise de côté. « Tu ne le dis à personne. » Vous ne le dites à personne pendant presque une lieue.'),
        ],
      },
      armee: {
        texte: 'Mimi regarde par-dessus votre épaule et compte ceux qui attendent dans la cour. Elle a fini vite. « C’est tout ? »',
        choix: [
          dire('« Les autres arrivent. »', '« C’est ça. » Elle remplit toutes les gourdes deux fois : une fois pour ceux qui sont là, une fois pour ceux qui ont intérêt à venir.'),
          dire('« On est peu, mais on est bons. »', '« Alors vous mangerez comme beaucoup. » Trois parts chacun. Le courage remonte, en passant par l’estomac.'),
        ],
      },
      ecus: {
        texte: '« Tu as de l’argent, en ce moment. » Mimi ne dit pas comment elle le sait. « Et c’est toujours la même chemise. »',
        choix: [
          dire('« C’est pour la guerre. »', '« La guerre, la guerre. Achète au moins des chaussettes. » À la porte, toute la troupe approuve en silence, puis plus du tout en silence.'),
          dire('« Je mets de côté. »', '« C’est bien. De côté de quoi ? » La question vous occupe jusqu’au soir. Le gâteau aussi.'),
        ],
      },
    },
    semaines: [
      {
        texte: '« Tu restes cinq minutes. » Ce n’est pas une question, et ce ne seront pas cinq minutes. La table est mise pour douze. Vous êtes un.',
        choix: [
          dire('S’asseoir', 'Au fromage, la table est pleine. On ne sait pas d’où ils sont sortis. Personne n’a parlé de la guerre, et vous avez repris de tout.'),
          dire('Rester debout', '« Alors tu serviras. » Vous servez. Vous finissez dans la cuisine, debout, à même le plat, là où c’est le meilleur.'),
        ],
      },
      {
        texte: 'Mimi range l’armoire aux confitures. Elle vous tend un pot sans étiquette et une cuillère. « Dis-moi ce que c’est. »',
        choix: [
          dire('« De la prune. »', '« De la myrtille. » Vous avez les dents bleues, en effet. Dix minutes plus tard, toute l’escorte aussi.'),
          dire('« De la myrtille. »', '« De la prune. » Vous goûtez encore. Vous n’êtes plus sûr de rien. Le pot est vide, et elle en ouvre un autre.'),
        ],
      },
      {
        texte: '« Tiens, toi qui es grand. » Quelle que soit votre taille, il y a un plat tout en haut du buffet, et vous n’êtes pas venu pour rien.',
        choix: [
          dire('Attraper le plat', 'Derrière le plat, il y avait une lettre, une clef et un reste de nougat. Mimi reprend la lettre et la clef.'),
          dire('Envoyer le plus grand de la troupe', 'Il attrape le plat, salue la poutre du front, et se fait appeler « mon petit » jusqu’au départ. Il rayonne encore le lendemain.'),
        ],
      },
      {
        texte: 'Mimi joue aux cartes avec le curé, le garde champêtre et une chaise vide. « Tu fais le quatrième. On ne te demande pas de bien jouer. »',
        choix: [
          dire('Prendre', 'Vous prenez avec une main pitoyable. Mimi, votre partenaire, sourit à ses cartes. Le curé perd avec des mots qu’il devra confesser.'),
          dire('Passer', '« Il passe », répète Mimi au curé, lentement. Vous venez d’apprendre quelque chose sur le courage. À la partie suivante, vous prenez.'),
        ],
      },
      {
        texte: '« Tu dors assez ? » Vous dites oui. Mimi vous regarde. Vous dites non.',
        choix: [
          dire('Tout avouer', 'On vous couche d’autorité, avec une brique chaude. Vous vous réveillez exactement à l’heure où il fallait partir, et personne n’avoue vous avoir réveillé.'),
          dire('Changer de sujet', '« Très bien. Et à part ça ? » Il n’y avait pas d’autre sujet. Vous repartez avec un oreiller.'),
        ],
      },
      {
        texte: 'Il manque une cuillère. Mimi ne vous accuse pas. Elle le dit seulement pendant que vous êtes là, en comptant les autres.',
        choix: [
          dire('Vider vos poches', 'Pas de cuillère. En revanche, un biscuit de la semaine passée. « Tu vois, que tu les aimes. »'),
          dire('Compter avec elle', 'Il n’en manquait pas. Elle avait envie de compagnie. Elle ne le dira pas, et vous non plus.'),
        ],
      },
      {
        texte: '« J’ai réfléchi à ta guerre. » Mimi a découpé le comté en parts égales. Dans une tarte. « Celle du milieu est pour moi. »',
        choix: [
          dire('Choisir la plus petite', 'C’était une manœuvre. Elle l’a vue venir : elle vous en sert une deuxième, par manœuvre également.'),
          dire('Demander celle du milieu', 'Le silence est tel qu’on entend la pendule hésiter. Puis Mimi rit. On racontera ce rire plus longtemps que la guerre.'),
        ],
      },
      {
        texte: '« Écris à ta mère. » Mimi a sorti le papier, l’encre et une chaise. La plume est déjà trempée.',
        choix: [
          dire('Écrire', '« Tout va bien, je mange. » Mimi relit, ajoute « et il fait froid » de sa main, et poste le tout. On se sent mieux, après.'),
          dire('Promettre de le faire ce soir', '« Ce soir. » Elle glisse le papier dans votre botte, là où l’on ne peut pas l’oublier. Vous écrivez à la première halte.'),
        ],
      },
    ],
  },
  lilette: {
    demain: {
      eclaircie: '« Demain, il fera beau. Je n’y suis pour rien, alors je peux le dire. »',
      pluie: 'Lilette lève la cuillère et regarde tomber une goutte. « Demain, pareil, mais partout. »',
      brume: '« Demain, tu ne verras plus tes pieds. Compte-les avant de partir. »',
      givre: 'La louche est prise dans le chaudron. Lilette tire dessus, sans étonnement. « Du givre, demain. »',
      vent: 'Sur le buffet, la chouette vient de poser une patte sur le chapeau de Lilette. « Du vent, demain. Des crêtes. »',
    },
    apres: {
      eclaircie: '« Et le jour suivant, du soleil. Tu en profiteras pour faire une bêtise. »',
      pluie: '« Le jour suivant, il pleuvra. Les grenouilles sont déjà au courant. »',
      brume: '« Le jour suivant, la brume. On dira encore que c’est mon chaudron. »',
      givre: '« Le jour suivant, il gèlera. Rentre tes géraniums, et ton avant-garde. »',
      vent: '« Le jour suivant, ça soufflera. Ce que tu perdras, tu le retrouveras chez le voisin. »',
    },
    suites: [
      [
        demander('La remercier', 'Deux mesures de sel dans votre poche, une tiédeur au bout des doigts, et ce petit sourire de côté. « À la semaine prochaine. » Vous ne l’aviez pas dit.'),
        demander('Demander qui va gagner', '« Je l’ai déjà dit. » À qui ? « À tout le monde. » Elle vous donne quand même du sel, et vous laisse vous chauffer les mains.'),
      ],
      [
        demander('Goûter le chaudron', 'C’est de la soupe. C’est de la soupe depuis le début. Elle est très bonne, un peu magique sur la fin, et il y avait du sel en trop.'),
        demander('Saluer la chouette', 'La chouette incline la tête, vous inclinez la vôtre. Cela dure. Vous gagnez, ou elle vous laisse gagner. Lilette note quelque chose et vous sert du sel.'),
      ],
      [
        demander('Demander pour la semaine suivante', '« La semaine suivante, tu reviendras me demander. » Vous sentez déjà qu’elle a raison. Le sel pique un peu les doigts.'),
        demander('Rentrer le bois', 'Vous remplissez le panier. Elle remplit vos poches. Personne n’a rien demandé à personne, et c’est très bien ainsi.'),
      ],
      [
        demander('Vérifier par la fenêtre', 'Pour l’instant, il fait ce qu’il fait. Lilette attend que vous ayez fini de vérifier, avec beaucoup de gentillesse.'),
        demander('Prendre des notes', 'En vous relisant le soir, vous découvrez que ce n’est pas votre écriture. Le temps est juste. Il y a une recette au dos.'),
      ],
    ],
  },
};
