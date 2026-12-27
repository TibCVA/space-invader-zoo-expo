/**
 * Les aventures de la grande carte : cinq histoires à étapes, chacune née d'une blague que le pays
 * avait laissée en plan. Une étape se joue au lieu qui porte exactement ce nom ; `but` est la ligne
 * du carnet de quêtes, `variantes` ce que l'histoire a retenu des réponses précédentes.
 *
 * Le prix n'existe qu'une fois. Qui arrive second joue `tropTard` : quatre mille écus, et le nom
 * de celui qui l'a devancé.
 */
import type { AventureDef } from '@auvergne/engine';

export const AVENTURES: readonly AventureDef[] = [
  {
    id: 'veste', titre: 'La veste de Mimi', lot: 'veste_de_mimi',
    etapes: [
      {
        lieu: 'Le manoir de Mimi', image: '/img/portraits/mimi.webp',
        but: 'Mimi a quelque chose à vous demander, au manoir du Lac.',
        texte: '« Tu pars sans veste. » Ce n’est pas une question. La bonne, celle du dernier debout, est restée à l’Hostellerie du Trésor un soir de pluie. Il faudrait que quelqu’un y aille. Mimi regarde par la fenêtre. Elle ne regarde personne en particulier.',
        choix: [
          { texte: '« J’y vais. »', issues: [{ poids: 1, texte: '« Mets quelque chose en attendant. » On vous noue une nappe autour du cou. Elle est repassée, et toute la troupe se tient plus droite.', effet: { moral: 1 } }] },
          { texte: '« Je n’ai pas froid. »', issues: [{ poids: 1, texte: '« Ce n’est pas ce que j’ai demandé. » Vous voilà en route pour l’Hostellerie, au pas de charge, avec un gâteau dont vous n’aviez pas voulu non plus.', effet: { marche: 400 } }] },
        ],
      },
      {
        lieu: 'Hostellerie du Trésor', image: '/img/carte/auberge.webp',
        but: 'La veste est restée à l’Hostellerie du Trésor, tout près de la Maison du même nom.',
        texte: '« La veste de Madame ? À la patère. » L’hôtelier la garde depuis des années, et la patère avec. Il manque un bouton. Un corbeau est entré, il a pris un café, il a pris le bouton, il est reparti. Il habite Cornillon. Il a laissé un pourboire.',
        choix: [
          { texte: 'Régler ce que Mimi doit encore', prix: { ecus: 300 }, issues: [{ poids: 1, texte: '« Une limonade, il y a dix ans. » L’hôtelier compte, soupire de soulagement, et vous dessine sur une nappe tout le pays alentour.', effet: { vision: 10 } }] },
          { texte: 'Décrocher la veste, et sortir', issues: [{ poids: 1, texte: 'La patère est venue avec. Vous ne vous en apercevez qu’au deuxième village, parce qu’on vous salue drôlement.', effet: { xp: 300 } }] },
        ],
      },
      {
        lieu: 'Doléance de Cornillon', image: '/img/decor/tour-2.webp',
        but: 'Le corbeau qui a le bouton de la veste habite Cornillon, au nord de Viscomtat.',
        texte: 'Le corbeau vous attend sur le rebord du toit. Devant lui, rangés par taille : une bague, un sifflet, un dé à coudre, et le bouton. Il ne vole pas. Il tient boutique.',
        choix: [
          { texte: 'Acheter le bouton', prix: { ecus: 250 }, issues: [{ poids: 1, texte: 'Il compte, rend la monnaie au plus juste, et pousse le dé à coudre vers vous. Geste commercial.', effet: { fortune: 1 } }] },
          { texte: 'Proposer un échange', issues: [{ poids: 1, texte: 'Votre plus bel éperon contre le bouton. Il le soupèse longtemps. Vous repartez avec le bouton, et vous ne cliquetez plus que d’un pied.', effet: { xp: 400, marche: -100 } }] },
        ],
        variantes: [
          {
            honore: true,
            texte: 'Un bouton qui n’est à personne : on vous l’avait laissé, et vous l’aviez mis dans une poche. Vous le posez sur la veste. C’est le bon. Là-haut, le corbeau regarde ailleurs, avec l’air de quelqu’un qui attendait que vous compreniez.',
            reponses: [
              { texte: 'Le recoudre tout de suite', issues: [{ poids: 1, texte: 'De travers, avec du fil de tente, devant la troupe entière qui donne son avis. Il tient. C’est tout ce qu’on demande à un bouton.', effet: { moral: 1, xp: 200 } }] },
              { texte: 'Laisser ce soin à Mimi', issues: [{ poids: 1, texte: 'Sagesse. Vous vérifiez tous les cent pas qu’il est encore dans la poche. Il y est. Il y est toujours.', effet: { fortune: 1 } }] },
            ],
          },
        ],
      },
      {
        lieu: 'Le manoir de Mimi', image: '/img/portraits/mimi.webp',
        but: 'La veste est complète. Mimi l’attend au manoir du Lac.',
        texte: '« Ah, la voilà. » Mimi retourne la veste, inspecte la doublure, compte les boutons. Le compte y est. « Eh bien, mets-la. Je n’ai pas fait tout ce chemin pour la regarder. »',
        variantes: [
          { choix: '11', texte: '« Ah, la voilà. Et la patère. » Mimi l’accroche au mur, comme si elle l’attendait, et compte les boutons. « Tu n’avais pas froid, si je me souviens bien. Mets-la quand même. »' },
          { choix: '.1', texte: '« Ah, la voilà. Et la patère. » Mimi l’accroche au mur, comme si elle l’attendait. Puis elle compte les boutons. Le compte y est. « Eh bien, mets-la. »' },
          { choix: '1', texte: '« Tu n’avais pas froid, si je me souviens bien. » Mimi retourne la veste, inspecte la doublure, compte les boutons. Le compte y est. « Alors tu la mettras pour me faire plaisir. »' },
        ],
        choix: [
          { texte: 'La mettre', issues: [{ poids: 1, texte: 'Elle gratte, elle est trop grande, et il ne peut plus rien vous arriver. « On grandira dedans », dit Mimi. Vous avez l’âge que vous avez.', effet: { objet: 'veste_de_mimi', moral: 1 } }] },
          { texte: 'Demander si elle n’était pas pour le dernier debout', issues: [{ poids: 1, texte: '« Tu es debout, non ? Tiens-toi droit. » Elle ferme les boutons elle-même, jusqu’en haut. Personne, dans la troupe, n’a jamais ri aussi doucement.', effet: { objet: 'veste_de_mimi', xp: 500 } }] },
        ],
      },
    ],
    tropTard: {
      texte: '« {cousin} m’a déjà rapporté la même. » Mimi pose les deux vestes côte à côte et les compare longuement. La vôtre est mieux. Elle ne le dira pas.',
      choix: [{ texte: 'Tenir compagnie à Mimi pendant qu’elle hésite', issues: [{ poids: 1, texte: 'Elle garde la vôtre pour l’hiver, et vous remet quatre mille écus. « Pour t’en acheter une à ta taille. Tu n’en feras rien, mais je l’aurai dit. »', effet: { ressources: { ecus: 4000 } } }] }],
    },
  },
  {
    id: 'sabot', titre: 'L’autre sabot', lot: 'sabots_de_montperoux',
    etapes: [
      {
        lieu: 'Le Vieux Chêne de Cervières', image: '/img/decor/hetre-2.webp',
        but: 'Il y a un sabot au pied du Vieux Chêne de Cervières.',
        texte: 'Contre le tronc, un sabot gauche. Tout le comté l’a déterré au moins une fois, et tout le comté l’a remis en place. Personne n’a regardé dedans. Dedans, il y a un mot : « Si trouvé, monter au belvédère de Montperoux. J’attends sur un pied. »',
        choix: [
          { texte: 'Emporter le sabot', issues: [{ poids: 1, texte: 'Pointure quarante-sept. Un cheval le renifle, et recule. On l’attache à la selle, côté gauche, par correction.', effet: { marche: 300 } }] },
          { texte: 'L’essayer', issues: [{ poids: 1, texte: 'Vous y entrez avec votre botte, et il reste de la place pour un pique-nique. La troupe rit de bon cœur. Vous aussi, quand on vous a sorti de là.', effet: { moral: 1 } }] },
        ],
      },
      {
        lieu: 'Belvédère de Montperoux', image: '/img/carte/belvedere.webp',
        but: 'Le propriétaire du sabot attend au belvédère de Montperoux, entre Viscomtat et l’Hermitage.',
        texte: 'Il est là, sur un pied, comme annoncé. Vous lui tendez le sabot. Il baisse les yeux : l’autre pied a déjà un sabot gauche. « C’est bien ce que je craignais. Le droit est à l’auberge de Vollore. Je l’ai laissé en gage, contre une soupe. Gardez donc la paire, si vous la réunissez : moi, je m’y suis fait. »',
        choix: [
          { texte: 'Regarder le pays avec lui', issues: [{ poids: 1, texte: 'Il nomme chaque clocher, chaque combe, chaque fumée. Depuis le temps, il connaît même les gens à leur façon de marcher.', effet: { vision: 13 } }] },
          { texte: 'Lui prêter une épaule jusqu’en bas', issues: [{ poids: 1, texte: 'Il pèse. À vous deux, trois pieds et beaucoup de cailloux. Il vous enseigne en chemin tout ce qu’on apprend quand on ne peut pas s’asseoir.', effet: { xp: 700 } }] },
        ],
      },
      {
        lieu: 'Auberge de Vollore', image: '/img/carte/auberge.webp',
        but: 'Le sabot droit est resté en gage à l’auberge de Vollore, contre une soupe.',
        texte: 'Le sabot droit est sous la table du fond. Il la cale. L’aubergiste blêmit. « Si vous l’enlevez, elle penche. On a déjà le clocher. »',
        choix: [
          { texte: 'Tailler une cale neuve', prix: { bois: 2 }, issues: [{ poids: 1, texte: 'Deux bûches, un coup de rabot, et la table est droite. L’aubergiste s’assoit, se relève, se rassoit. Il vous sert la fameuse soupe. Elle valait un sabot.', effet: { objet: 'sabots_de_montperoux', moral: 1 } }] },
          { texte: 'Tirer d’un coup sec', issues: [{ poids: 1, texte: 'Trois assiettes sur six sont restées en place, ce qui est un beau score. Vous sortez la tête haute, la paire sous le bras, un poireau sur l’épaule.', effet: { objet: 'sabots_de_montperoux', xp: 500 } }] },
        ],
        variantes: [
          { choix: '1', texte: 'Le sabot droit est sous la table du fond. Il la cale. L’aubergiste blêmit. « Si vous l’enlevez, elle penche. On a déjà le clocher. » Vous savez, vous, qu’on peut y loger une botte. Vous savez aussi combien de temps cela prend.' },
        ],
      },
    ],
    tropTard: {
      texte: 'Sous la table du fond, il n’y a plus qu’une cale de bois toute neuve. « {cousin} a pris le droit, dit l’aubergiste, en cherchant partout un gauche. » Vous l’avez à la main.',
      choix: [{ texte: 'Poser le sabot gauche sur le comptoir', issues: [{ poids: 1, texte: 'L’aubergiste en offre quatre mille écus. Il y plantera un géranium, et dira aux voyageurs que c’est toute une histoire. C’en est une.', effet: { ressources: { ecus: 4000 } } }] }],
    },
  },
  {
    id: 'carnet', titre: 'Le voyageur qui notait tout', lot: 'carnet_du_voyageur',
    etapes: [
      {
        lieu: 'Fontaine du Vin', image: '/img/carte/source.webp',
        but: 'Quelqu’un a laissé une page à la Fontaine du Vin.',
        texte: 'Sur la margelle, une page arrachée, tenue par un caillou. « Fontaine dite du Vin. Goûté : c’est de l’eau. Goûté encore, par acquit de conscience : c’est de l’eau. Continué vers les Chambougnats, déçu mais propre. »',
        choix: [
          { texte: 'Goûter aussi', issues: [{ poids: 1, texte: 'C’est de l’eau. Vous goûtez encore. Vous commencez à bien aimer cet homme.', effet: { mana: 20, xp: 150 } }] },
          { texte: 'Annoter la page', issues: [{ poids: 1, texte: '« Vu. C’est de l’eau. » Vous datez, vous signez. La science avance ainsi, d’un verre à l’autre.', effet: { xp: 400 } }] },
        ],
      },
      {
        lieu: 'Fontaine des Chambougnats', image: '/img/carte/source.webp',
        but: 'La page suivante est à la Fontaine des Chambougnats, au sud-est de l’Hermitage.',
        texte: 'Même papier, même caillou, ou son frère. « Demandé mon chemin à trois personnes. Obtenu quatre routes. Les gens d’ici sont serviables au point de ne pas s’entendre. Coucherai à l’auberge du Carrefour, s’il en est un. »',
        choix: [
          { texte: 'Prendre la première route', issues: [{ poids: 1, texte: 'Elle revient à la fontaine, par l’autre côté. C’est très joli, de l’autre côté.', effet: { vision: 11 } }] },
          { texte: 'Prendre la quatrième', issues: [{ poids: 1, texte: 'Celle dont on parlait à voix basse. Elle est plate, courte et ombragée. On comprend qu’ils la gardent pour eux.', effet: { marche: 700 } }] },
        ],
      },
      {
        lieu: 'Auberge du Carrefour', image: '/img/carte/auberge.webp',
        but: 'Le voyageur a couché à l’Auberge du Carrefour, à Noirétable.',
        texte: 'L’aubergiste tire d’un tiroir un carnet épais comme une brique, et la note qui va avec. « Un monsieur très bien. Il a écrit onze pages sur mon lit et pas une ligne sur ma cuisine. Il est parti sans payer la chandelle. »',
        choix: [
          { texte: 'Payer la chandelle', prix: { ecus: 200 }, issues: [{ poids: 1, texte: 'L’aubergiste barre la ligne, la plus vieille du registre, et sa main tremble un peu. Le carnet est à vous. La chandelle aussi, ce qu’il en reste.', effet: { objet: 'carnet_du_voyageur', fortune: 1 } }] },
          { texte: 'Lire la dernière page à voix haute', issues: [{ poids: 1, texte: '« Le lit était dur, l’hôte bavard, et je n’ai pas si bien dormi depuis ma jeunesse. » L’aubergiste se mouche dans la note, et vous donne le carnet.', effet: { objet: 'carnet_du_voyageur', moral: 1 } }] },
        ],
        variantes: [
          { choix: '01', texte: 'L’aubergiste tire d’un tiroir un carnet épais comme une brique, et la note qui va avec. « Un monsieur très bien. Il prétendait avoir trouvé une quatrième route. On ne l’a pas détrompé. Il est parti sans payer la chandelle. »' },
          { choix: '11', texte: 'L’aubergiste tire d’un tiroir un carnet épais comme une brique, et la note qui va avec. Dans la marge, votre écriture : « Vu. C’est de l’eau. » Vous ne vous rappelez pas être déjà venu ici. « Il est parti sans payer la chandelle », dit l’aubergiste.' },
        ],
      },
    ],
    tropTard: {
      texte: '« Le carnet ? {cousin} l’a emporté, et l’a même lu dans l’escalier. » L’aubergiste vous montre le tiroir vide. Au fond, il reste la note de la chandelle, et une bourse que le voyageur cherchait encore en partant.',
      choix: [{ texte: 'Prendre la bourse, et payer la chandelle', issues: [{ poids: 1, texte: 'Quatre mille écus, chandelle déduite. C’est une très bonne chandelle, au bout du compte.', effet: { ressources: { ecus: 4000 } } }] }],
    },
  },
  {
    id: 'gaston', titre: 'Gaston', lot: 'gaston',
    rumeur: 'À la veillée, on raconte qu’un trou s’est ouvert à la croix de Prie-Dieu. Il a un air de famille.',
    etapes: [
      {
        lieu: 'Croix de Prie-Dieu', image: '/img/decor/croix-1.webp',
        but: 'Un trou s’est ouvert à la croix de Prie-Dieu. Il a un air de famille.',
        apres: { doleance: 'Doléance de Chausseterre', jours: 3 },
        texte: 'Au pied de la croix, un trou. Rond, profond, bien élevé. Au bord, une plaque : « Gaston est comblé. » C’est lui. Il a fait la route depuis Chausseterre, et personne ne l’a vu passer, ce qui se comprend.',
        choix: [
          { texte: 'Lui parler', issues: [{ poids: 1, texte: 'Il ne répond pas, mais il écoute comme personne. Vous lui dites des choses que vous n’aviez jamais dites. Le soir, il n’est plus là. Il est parti vers le col Saint-Thomas.', effet: { moral: 1, xp: 250 } }] },
          { texte: 'Lui jeter une pièce', prix: { ecus: 100 }, issues: [{ poids: 1, texte: 'On n’entend rien tomber. Un peu plus tard, une bourse remonte, comme on rend une politesse. Puis Gaston s’en va, par le col Saint-Thomas.', effet: { ressources: { ecus: 900 } } }] },
        ],
      },
      {
        lieu: 'Borne de Saint-Thomas', image: '/img/carte/borne.webp',
        but: 'Gaston a pris la route de la borne de Saint-Thomas, au nord.',
        texte: 'Gaston s’est installé pile sous la borne : une moitié en Forez, une moitié en Auvergne. Les deux prévôts sont là. Chacun exige que ce soit l’autre qui le rebouche.',
        variantes: [
          { choix: '0', texte: 'Gaston s’est installé pile sous la borne : une moitié en Forez, une moitié en Auvergne. Les deux prévôts exigent chacun que l’autre le rebouche. En vous voyant arriver, il se creuse un peu. On dirait qu’il vous reconnaît.' },
        ],
        choix: [
          { texte: 'Le déclarer neutre', issues: [{ poids: 1, texte: 'Un trou n’a pas de pays, c’est même sa définition. Les prévôts s’inclinent, le procès-verbal aussi. Gaston saute dans votre poche, qui n’a plus de fond, et qui contient tout.', effet: { objet: 'gaston', xp: 500 } }] },
          { texte: 'Lui ouvrir un sac', issues: [{ poids: 1, texte: 'Il hésite. Puis le sac devient très lourd, et parfaitement vide. Les prévôts se serrent la main au-dessus d’un sol tout plat, et cherchent aussitôt autre chose.', effet: { objet: 'gaston', moral: 1 } }] },
        ],
      },
    ],
    tropTard: {
      texte: 'Sous la borne, le sol est plat. Les deux prévôts s’ennuient. « {cousin} a emmené Gaston. » Il y a dans la voix de l’un comme un regret, et dans celle de l’autre aussi.',
      choix: [{ texte: 'Leur rendre la plaque', issues: [{ poids: 1, texte: 'Ils la clouent sur la borne, chacun de son côté, et vous comptent quatre mille écus : le prix d’un rebouchage qui n’aura pas lieu.', effet: { ressources: { ecus: 4000 } } }] }],
    },
  },
  {
    id: 'pierre', titre: 'La quatrième pierre', lot: 'caillou_de_la_chomette',
    etapes: [
      {
        lieu: 'Doléance de la Marche', image: '/img/decor/rocher-1.webp',
        but: 'Les pierres de La Chomette bougent la nuit.',
        apres: { doleance: 'Doléance de la Marche', jours: 0 },
        texte: 'Avant de partir, vous recomptez les pierres de La Chomette, pour le principe. Hier soir, trois. Ce matin, quatre. La quatrième est plus petite que les autres, et fait semblant d’être là depuis toujours.',
        choix: [
          { texte: 'L’emmener', issues: [{ poids: 1, texte: 'Elle ne pèse presque rien, ce qui est louche pour une pierre. Les trois autres regardent ailleurs. On vous charge de quelques blocs, pour qu’elle ne s’ennuie pas.', effet: { ressources: { granit: 5 } } }] },
          { texte: 'Attendre qu’elle bouge', issues: [{ poids: 1, texte: 'Vous ne clignez pas des yeux. Elle non plus. À midi, vous clignez. Elle est dans votre sac.', effet: { xp: 400 } }] },
        ],
      },
      {
        lieu: 'Doléance des Clavelières', image: '/img/decor/ferme-2.webp',
        but: 'La petite pierre fait le tour du camp toutes les nuits. Aux Clavelières, on saurait la faire tenir tranquille.',
        texte: 'Trois nuits que la pierre se promène, et que la sentinelle demande sa mutation. Aux Clavelières, on vous écoute avec sérieux, on se consulte, on revient. Ils proposent de la clouer.',
        choix: [
          { texte: 'Refuser poliment', issues: [{ poids: 1, texte: 'Ils sont déçus, mais corrects. Pour se consoler, ils clouent votre caisse de clous. « Elle a de la famille là-haut, dit le plus vieux. À Pamole. »', effet: { ressources: { fer: 5 } } }] },
          { texte: 'Les laisser essayer', issues: [{ poids: 1, texte: 'Onze clous, tous tordus. La pierre ne s’est pas réveillée. « Voyez avec sa cousine, dit le plus vieux en ramassant ses outils. À Pamole. »', effet: { xp: 600 } }] },
        ],
      },
      {
        lieu: 'Pierre de Pamole', image: '/img/carte/obelisque.webp',
        but: 'La petite pierre a une cousine : la grande pierre de Pamole, à l’est de Vollore.',
        texte: 'La pierre de Pamole passe pour facile à déloger. Beaucoup de gens forts ont essayé. Vous posez la petite à côté. Un silence. Puis la grande penche, d’un rien, comme on se penche pour embrasser un enfant.',
        variantes: [
          { choix: '.1', texte: 'La pierre de Pamole passe pour facile à déloger. Beaucoup de gens forts ont essayé. Vous posez la petite à côté, avec une trace de clou dont vous n’êtes pas fier. Un silence. La grande penche, d’un rien. Elle a vu la trace.' },
        ],
        choix: [
          { texte: 'Les laisser en famille', issues: [{ poids: 1, texte: 'À mi-pente, quelque chose pèse dans votre poche : un caillou, tout petit, qui n’y était pas. Et deux mille écus frappés sous un comte dont personne n’a gardé le nom.', effet: { objet: 'caillou_de_la_chomette', ressources: { ecus: 2000 } } }] },
          { texte: 'Demander laquelle est l’aînée', issues: [{ poids: 1, texte: 'On ne demande pas cela. Pour que vous parliez d’autre chose, on vous glisse un caillou et deux mille écus. Les pierres ont leur pudeur.', effet: { objet: 'caillou_de_la_chomette', ressources: { ecus: 2000 } } }] },
        ],
      },
    ],
    tropTard: {
      texte: 'Il y a déjà une petite pierre au pied de la grande. « {cousin} », lit-on à côté, tracé dans la terre. Vous posez la vôtre. Cela en fait trois, et elles ont manifestement beaucoup à se dire.',
      choix: [{ texte: 'S’éloigner sur la pointe des pieds', issues: [{ poids: 1, texte: 'On vous rappelle d’un bruit de gravier. Quatre mille écus, au bord du sentier, sous une mousse soulevée comme un couvercle.', effet: { ressources: { ecus: 4000 } } }] }],
    },
  },
];
