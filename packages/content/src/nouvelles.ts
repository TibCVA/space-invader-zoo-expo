/**
 * Les nouvelles des maisons rivales : ce qu'elles viennent de faire, dit par le cousin qui les mène. Le titre donne le
 * fait, la phrase est de lui. Aucun effet de jeu, et jamais où se trouve une armée : une cité ou un Sceau se nomment,
 * leur bannière se voit de partout ; un repaire, une carrière ou une bataille n'ont pas d'adresse.
 */
import type { HeroId } from '@auvergne/engine';

/** Ce qu'une maison peut faire dont on parle dans le pays. */
export const ACTES = ['bourg', 'capitale', 'sceau', 'ruine', 'duel', 'rapine', 'defaite', 'repaire', 'victoire', 'renfort', 'gisement'] as const;
export type Acte = (typeof ACTES)[number];

type Gazette = Record<Acte, readonly string[]>;

/** Les autres capitaines : la voix de tout le monde, et la réserve des cousins qui ont déjà tout dit. */
const COMMUNE: Gazette = {
  bourg: ['Les clefs sont au clou, la bannière est au clocher.', 'Le maire a gardé son chapeau. C’est tout ce qu’il a gardé.', 'Nouveau maître, mêmes impôts. Ils étaient presque soulagés.'],
  capitale: ['On voit loin, de là-haut. Surtout ce qu’il reste à prendre.'],
  sceau: ['La cire est encore tiède.'],
  ruine: ['La bannière est pliée. Quelqu’un la ressortira.'],
  duel: ['C’était l’un ou l’autre. C’est l’autre.', 'Bataille loyale. Enfin, gagnée.'],
  rapine: ['Il fallait fermer à clef.', 'Merci pour l’entretien. On prend la suite.'],
  defaite: ['On dira que c’était une reconnaissance.', 'Retour à pied, sous la pluie, en chantant faux.'],
  repaire: ['La place est nette. On a laissé les araignées.', 'Il y avait là de quoi payer la solde. En retard, mais entière.'],
  victoire: ['Rude journée. Surtout pour ceux d’en face.', 'Nous étions moins. Nous étions mieux.'],
  renfort: ['Un capitaine de plus. Et une solde de plus.', 'On a poussé les bancs pour faire une place.'],
  gisement: ['Ça creuse, ça paie, ça tousse un peu.', 'Encore un trou de plus au patrimoine.', 'Ils ont changé de drapeau. Pas de pioche.'],
};

const GAZETTES: Readonly<Record<HeroId, Gazette>> = {
  paul: {
    bourg: ['Je n’ai rien pris. J’ai réorganisé.', 'J’ai expliqué aux habitants pourquoi c’était mieux. Longtemps.', 'J’y ouvre un comptoir d’onguents. La mairie sera derrière.'],
    capitale: ['J’ai gardé les murs et changé le patron.'],
    sceau: ['De la cire officielle ! Enfin un papier à ma hauteur.'],
    ruine: ['Je me retire des affaires. Les affaires ne s’en remettront pas.'],
    duel: ['Je lui avais pourtant tout expliqué avant.', 'On m’a contredit. Cela arrive. Une fois.'],
    rapine: ['Ta gestion laissait à désirer. J’ai repris le dossier.', 'Je te l’emprunte. Pour toujours, mais je te l’emprunte.'],
    defaite: ['Je ne recule pas. Je prends du champ pour mieux expliquer.', 'Un échec ? Non. Une étude de marché.'],
    repaire: ['J’ai proposé un onguent aux locataires. Ils ont préféré partir.', 'Un repaire vide, c’est un entrepôt qui s’ignore.'],
    victoire: ['Ils étaient nombreux. Je l’ai pris comme un compliment.', 'J’ai perdu la voix, pas la bataille.'],
    renfort: ['J’ai recruté. Enfin, j’ai délégué.', 'Un chef sait s’entourer. Surtout de gens qui portent les sacs.'],
    gisement: ['Un trou, c’est un trou. Avec moi dedans, c’est une entreprise.', 'Je leur ai montré comment creuser. Ils creusaient déjà, mais mal.', 'C’est un petit trou, mais j’ai une vision.'],
  },
  thibaut: {
    bourg: ['L’accueil manquait de rigueur. J’ai laissé des consignes.', 'Onze fautes sur le panneau d’entrée. J’ai pris le panneau aussi.', 'Joli village, mal exposé. Je le prends quand même.'],
    capitale: ['Une capitale, vraiment ? Les escaliers ne sont même pas d’équerre.'],
    sceau: ['Le Sceau est authentique. La cire, elle, est médiocre.'],
    ruine: ['Je pars avec une liste de remarques. Elle est longue.'],
    duel: ['Victoire nette. L’étendard d’en face était mal repassé.', 'J’avais signalé ce défaut de garde. Personne ne lit mes notes.'],
    rapine: ['C’était mal gardé. Je l’ai pris pour te l’apprendre.', 'J’ai trouvé ton registre. Il y a des ratures.'],
    defaite: ['Je conteste le résultat. Par écrit.', 'Le terrain n’était pas conforme à la carte.'],
    repaire: ['C’était sale. Je ne parle pas de la bataille.', 'J’ai vidé les lieux et rempli le formulaire.'],
    victoire: ['J’ai gagné proprement. L’ennemi, lui, avait bâclé.', 'Six sur dix pour la manœuvre. Je garde le reste pour motiver.'],
    renfort: ['Une recrue. J’ai corrigé son salut trois fois.', 'L’entretien a duré quatre heures. Surtout mes questions.'],
    gisement: ['La galerie penche. Je l’ai signalé à la galerie.', 'Filon correct. Finitions à revoir.', 'J’ai demandé le règlement du chantier. J’ai dû l’écrire.'],
  },
  loic: {
    bourg: ['J’ai pris un village ? Ah, c’était ça, le bruit.', 'Ici, on paiera en monnaie invisible. Ils n’ont encore rien vu.', 'Je cherchais une pharmacie. J’ai trouvé un clocher.'],
    capitale: ['C’est grand, chez moi. Comment ça, ce n’était pas chez moi ?'],
    sceau: ['Un seau ? Parfait, j’ai justement une fuite.'],
    ruine: ['J’avais garé mon armée quelque part. Tant pis.'],
    duel: ['On s’est battus ? Je croyais que c’était un repas de famille.', 'J’ai rendu son bonjour un peu fort.'],
    rapine: ['Ah, c’était à toi ? Il faudrait que je lise les pancartes.', 'Je te rembourse en monnaie invisible. Voilà, c’est fait.'],
    defaite: ['Je ne les avais pas vus. Je n’avais pas vu les miens non plus.', 'J’ai vendu au plus bas. Comme d’habitude.'],
    repaire: ['Je suis entré me mettre au chaud. Il y avait du monde.', 'J’ai retrouvé ma veste. Et mon plan. Il était faux.'],
    victoire: ['J’ai éternué, ils ont chargé, on a gagné. Je crois.', 'On a gagné. Quelqu’un peut me redire contre quoi ?'],
    renfort: ['J’ai engagé quelqu’un pour me rappeler qui j’ai engagé.', 'On m’a dit oui. J’avais oublié la question.'],
    gisement: ['Je mine ! Enfin une phrase qui me ressemble.', 'Il y a un trou avec des gens dedans. Il paraît que c’est à moi.', 'Je creuse pour retrouver mes clefs.'],
  },
  matthieu: {
    bourg: ['Le boucher m’a reconnu. Il a fermé, par respect.', 'J’ai coupé le ruban. Puis la corde de la cloche, par élan.', 'Bon village. Le pain est dur, mais j’ai ce qu’il faut.'],
    capitale: ['La porte coinçait. J’ai fait une entrée à ma taille.'],
    sceau: ['De la cire ! Ça aussi, ça se coupe au couteau.'],
    ruine: ['Je rends les armes. Comptez bien : il y en a quarante et une.'],
    duel: ['On n’était pas d’accord. J’ai tranché.', 'J’ai laissé la fourchette. Je ne suis pas un monstre.'],
    rapine: ['Je t’en ai pris une tranche.', 'Ton drapeau tenait par une ficelle. J’ai un couteau.'],
    defaite: ['Je suis tombé sur un os.', 'J’ai confondu le manche et la lame. Ça arrive à tout le monde.'],
    repaire: ['Ils avaient douze couteaux. J’en ai laissé un, pour le pain.', 'Repaire débité en tranches fines.'],
    victoire: ['Ils avaient des lances. J’avais des avis tranchés.', 'Jeannette a ouvert le bal, Marcel l’a fermé.'],
    renfort: ['Une recrue. Je lui ai offert un couteau. Pas un des beaux.', 'On s’est serré la main. Avec un gant.'],
    gisement: ['Du minerai ! Le quarante-deuxième est en route.', 'Eux, ils creusent. Moi, j’aiguise. On se comprend.', 'Belle veine. Bien tranchée.'],
  },
  clotilde: {
    bourg: ['J’ai déjà changé les rideaux.', 'J’ai ausculté tout le village. Il a de très bons murs.', 'J’ai ouvert un dispensaire et une piste de course.'],
    capitale: ['Tant de marches ! Quel magnifique escalier d’entraînement.'],
    sceau: ['Un Sceau bien rouge. Excellente circulation.'],
    ruine: ['Je me prescris du repos. C’est une première.'],
    duel: ['Dix jours de repos. C’est moi qui signe l’arrêt.', 'Aucune endurance, en face. Je l’avais dit en consultation.'],
    rapine: ['Prélèvement de routine. Tu ne sentiras rien.', 'Tes ouvriers manquaient d’exercice. Je m’en occupe.'],
    defaite: ['Entorse de l’armée. Rien de cassé, sauf l’armée.', 'J’ai pris un coup. J’ai mis du froid. Je repars demain.'],
    repaire: ['J’ai désinfecté. Il y avait du travail.', 'Ils toussaient tous. Je les ai mis au grand air.'],
    victoire: ['Ils vont s’en remettre. J’ai laissé une ordonnance.', 'Bon effort cardiaque pour tout le monde.'],
    renfort: ['Bon pouls, bons mollets. C’est pris.', 'L’entretien d’embauche fait douze kilomètres.'],
    gisement: ['On y respire mal. J’ai prescrit des fenêtres.', 'Pioche le matin, étirements le soir. Ce n’est pas négociable.', 'J’ai vacciné la mule. Elle a dit merci à sa façon.'],
  },
  caroline: {
    bourg: ['Ils ont ouvert la porte. J’avais seulement demandé de l’eau.', 'Le coq du village a cédé sa place. Les poules ont voté.', 'On ne possède pas un village. J’ai quand même les clefs.'],
    capitale: ['Un trône est une chaise qui se croit importante. Je m’y assois.'],
    sceau: ['Ce Sceau ne vaut que la foi qu’on lui prête. Je prête.'],
    ruine: ['Tout passe. Nous, par exemple.'],
    duel: ['J’ai pardonné à la fin. Pas avant.', 'Nous nous sommes expliqués. C’est surtout moi qui parlais.'],
    rapine: ['Qui possède s’inquiète. Je te soulage.', 'Rien n’est vraiment à nous. Ça, encore moins à toi.'],
    defaite: ['La défaite est un maître. Celui-ci tapait fort.', 'J’ai tout perdu, sauf mon calme et deux poules.'],
    repaire: ['J’ai frappé avant d’entrer. Pas seulement à la porte.', 'Ils cherchaient la paix. Je l’ai apportée en nombre.'],
    victoire: ['La colère ne mène à rien. La cavalerie, si.', 'Je les avais prévenus avec douceur. Puis avec une masse.'],
    renfort: ['Quelqu’un est venu méditer. Je lui ai donné une épée.', 'Une âme de plus à table. Les poules se serrent.'],
    gisement: ['Qui creuse trouve. Qui fait creuser trouve assis.', 'La montagne donne. Il suffit d’insister.', 'J’ai béni le trou. Le trou n’a rien répondu.'],
  },
  thomas: {
    bourg: ['On passait par là. On est restés. Tranquille.', 'La porte était fermée. Enfin, elle l’était.', 'Village propre, vue dégagée. Franchement, rien à dire.'],
    capitale: ['On visait l’auberge d’à côté. Le château, c’est bien aussi.'],
    sceau: ['C’est lourd, c’est rond, ça fait bien sur la cheminée.'],
    ruine: ['Bon. On va dire que ça n’est pas passé.'],
    duel: ['On s’est croisés. La route n’était pas si large.', 'Rien de personnel. C’était le chemin le plus court.'],
    rapine: ['C’était ouvert. On s’est permis.', 'Franchement, tu ne t’en servais presque pas.'],
    defaite: ['Ça passait large. Sauf à la fin.', 'Le ravin était un ravin. C’est bon à savoir.'],
    repaire: ['On nous a dit de ne pas entrer. On est entrés doucement.', 'On a rangé. Personne ne range jamais ces endroits.'],
    victoire: ['Ils étaient trop nombreux. On est passés au milieu.', 'On a eu chaud. Mais ça, on ne l’écrit pas.'],
    renfort: ['Franchement ? Bonne tête, bonnes bottes, on prend.', 'On était bien. Là, on est encore mieux.'],
    gisement: ['On a trouvé l’entrée en cherchant un raccourci.', 'Ça paie, c’est propre. Enfin, les mains, non.', 'C’est profond ? C’est surtout large.'],
  },
  anastasia: {
    bourg: ['Le village change de direction. La direction, c’est moi.', 'J’ai racheté l’auberge. Le reste du bourg était offert.', 'Leur cave est médiocre. J’ai fait monter la mienne.'],
    capitale: ['J’ai repris le siège. On garde le personnel.'],
    sceau: ['Enfin de quoi signer mes factures comme il faut.'],
    ruine: ['Je liquide. Tout doit disparaître, moi comprise.'],
    duel: ['J’ai fait une offre hostile. Elle a été acceptée.', 'La concurrence prend quelques jours de congé.'],
    rapine: ['Reprise amiable. Enfin, reprise.', 'Ton bail est arrivé à échéance cette nuit.'],
    defaite: ['Trimestre décevant.', 'J’avais provisionné cette perte la semaine dernière.'],
    repaire: ['Loyers impayés depuis trois hivers. J’ai fait évacuer.', 'Local mal tenu, clientèle douteuse, bel emplacement.'],
    victoire: ['Négociation difficile. Ils ont fini par céder le terrain.', 'Leur chef voulait discuter. Mon tarif l’a découragé.'],
    renfort: ['Période d’essai : une guerre.', 'J’embauche. Le poste est exposé, le vin est bon.'],
    gisement: ['J’ai doublé les pauses et triplé les objectifs.', 'J’ai visité, compté, signé. Dans cet ordre, pour une fois.', 'Un trou qui rapporte. J’appelle cela un placement.'],
  },
  mathilde: {
    bourg: ['J’ai pris la cuisine. Le reste est venu avec.', 'Ils avaient faim, j’avais une marmite. C’est allé vite.', 'Quatre heures du matin, tout le monde dormait. Sauf moi.'],
    capitale: ['Quelles belles cheminées ! J’ai mis douze marmites.'],
    sceau: ['Joli. Ça fera un dessous-de-plat.'],
    ruine: ['Je rends mon tablier. Il est propre.'],
    duel: ['J’ai servi la soupe. Un peu chaude, peut-être.', 'On ne se bat pas sans avoir mangé. Je l’avais dit.'],
    rapine: ['Tu ne passais jamais les voir. Ils avaient froid.', 'Viens dîner, on en parlera. Je garde tout, mais viens dîner.'],
    defaite: ['On a bu la tasse. Ça change du bouillon.', 'J’avais oublié le sel. Tout part de là.'],
    repaire: ['Pas un balai là-dedans. J’ai commencé par la cuisine.', 'J’ai tout lessivé. Eux aussi.'],
    victoire: ['Ils ont bu le bouillon. Il en reste.', 'Ils ont goûté la soupe après. Il fallait commencer par là.'],
    renfort: ['Une bouche de plus. J’ai rallongé la soupe.', 'Trop maigre pour se battre. On commence par le lard.'],
    gisement: ['Ils descendaient le ventre vide ! J’y ai mis bon ordre.', 'On y trouve du bon, et des champignons dans les coins.', 'J’ai laissé un chaudron au fond. On travaille mieux.'],
  },
  agathe: {
    bourg: ['J’y étais avant la nouvelle.', 'J’ai fait le tour du bourg en attendant qu’il se rende.', 'Pris en courant. Je n’ai pas tout vu. C’est joli ?'],
    capitale: ['Trois siècles pour bâtir ces murs. Une matinée pour entrer.'],
    sceau: ['On m’avait dit : des jours de marche. J’étais pressée.'],
    ruine: ['J’arrête. C’est bien la première fois.'],
    duel: ['J’ai frappé deux fois avant le premier mot.', 'Revanche demain, si l’on me rattrape.'],
    rapine: ['Tu dormais. J’étais levée.', 'Je suis passée devant. Maintenant, c’est derrière moi.'],
    defaite: ['J’avais laissé l’armée loin derrière. Erreur de calcul.', 'Je suis tombée. Très vite, quand même.'],
    repaire: ['Je suis passée au travers. Le reste a suivi.', 'Vidé en une matinée, échauffement compris.'],
    victoire: ['Finie avant que le cor ait fini de sonner.', 'Ils cherchaient encore leurs bottes.'],
    renfort: ['Une recrue. Je lui ai dit de me suivre. Depuis, je l’attends.', 'Embauche express. Son nom ? Je demanderai demain.'],
    gisement: ['Entrée, sortie, c’est à moi. J’ai un col à faire.', 'Ils creusent lentement. Je leur ai montré une fois.', 'Je me suis arrêtée trois minutes. Quelle journée perdue.'],
  },
  roxane: {
    bourg: ['J’y passerai le printemps. L’automne, on verra.', 'Personne ne m’a vue entrer. Ils l’ont appris ce matin.', 'Charmant. Il manque un théâtre et du monde.'],
    capitale: ['Une capitale de poche. J’ai posé ma valise quand même.'],
    sceau: ['Très seyant. Je le porterai en broche.'],
    ruine: ['Je prends la diligence de six heures. Gardez-moi la chambre.'],
    duel: ['On m’attendait au nord. C’est gentil d’avoir attendu.', 'J’ai dit bonjour par-derrière. C’est très mal élevé.'],
    rapine: ['Tu ne m’as pas vue passer. Tes gardes non plus.', 'J’ai laissé un mot sur la porte. C’est tout ce que j’ai laissé.'],
    defaite: ['On m’a vue. C’est extrêmement vexant.', 'J’ai laissé une malle et la moitié d’une armée.'],
    repaire: ['Ils me prenaient pour une cliente.', 'Discrète à l’aller. Moins au retour, avec les caisses.'],
    victoire: ['Ils regardaient la route. J’arrivais par le bois.', 'Embuscade très réussie. Dommage, personne n’a applaudi.'],
    renfort: ['Quelqu’un pour porter la valise. Et l’épée, à l’occasion.', 'Nous nous sommes connus dans une diligence en retard.'],
    gisement: ['Je l’ai prise entre deux diligences.', 'On dirait les caves de la capitale. En moins humide.', 'J’ai mis un échantillon dans la valise. Elle ne ferme plus.'],
  },
  alice: {
    bourg: ['Ils m’ont demandé si je restais dîner. J’ai dit oui. Voilà.', 'On m’a proposé les clefs. Je n’allais pas refuser.', 'J’ai déjà promis la place du marché à quatre personnes.'],
    capitale: ['On m’a dit : entre donc. J’ai peut-être mal entendu.'],
    sceau: ['On me l’a confié. Je l’ai déjà prêté deux fois.'],
    ruine: ['On m’a demandé de partir. Devinez ce que j’ai répondu.'],
    duel: ['Je n’ai pas su dire non à la bataille. J’ai gagné, pardon.', 'J’ai prêté mon mouchoir, après.'],
    rapine: ['Ils m’ont demandé de rester. Tu ne m’en veux pas ?', 'Je te le garde au chaud. Dis-moi si tu en as besoin.'],
    defaite: ['Ils avaient l’air d’y tenir beaucoup. J’ai laissé.', 'Je me suis excusée. Eux aussi. C’était très bien.'],
    repaire: ['J’ai relogé tout le monde. Les loups sont chez ma tante.', 'Ils m’ont dit de me servir. C’était peut-être ironique.'],
    victoire: ['Je leur ai demandé de partir, s’il vous plaît. Trois fois.', 'On s’est quittés en bons termes. Enfin, moi.'],
    renfort: ['On m’a demandé du travail. J’ai dit oui avant la fin.', 'Une recrue ! Et son cousin. Et le cousin de son cousin.'],
    gisement: ['On cherchait quelqu’un pour la carrière. J’ai levé la main.', 'J’ai dit oui au contremaître, à la mule et au voisin.', 'Ils voulaient une patronne. Ils ont une amie. C’est pareil ?'],
  },
};

/** Ce que `h` peut dire d'un acte : ses phrases d'abord, celles de tout le monde ensuite. */
export const gazette = (h: HeroId, a: Acte): readonly string[] => (GAZETTES[h] ? [...GAZETTES[h][a], ...COMMUNE[a]] : COMMUNE[a]);

/* ── Les titres ──────────────────────────────────────────────────────────── */

/** « à Chabreloche », « au Lac », « aux Salles » : l'article d'un nom de lieu se fond dans la préposition. */
export function aVille(nom: string): string {
  return nom.startsWith('Le ') ? `au ${nom.slice(3)}` : nom.startsWith('Les ') ? `aux ${nom.slice(4)}` : `à ${nom}`;
}
const deNom = (nom: string): string => (/^[AEIOUYHÉÈÊÂÎÔ]/i.test(nom) ? `d’${nom}` : `de ${nom}`);
/** « de Cervières », « d’Arconsat », « du Lac », « des Salles ». */
export const deVille = (nom: string): string => (nom.startsWith('Le ') ? `du ${nom.slice(3)}` : nom.startsWith('Les ') ? `des ${nom.slice(4)}` : deNom(nom));

/** « la Carrière de la Faye », « le Péage des Hauts » ; un filon sans nom reste un filon. */
const leGisement = (nom: string): string => (/^(Filon|Orpaillage)$/.test(nom) ? `un ${nom.toLowerCase()}` : /^[AEIOU]/.test(nom) ? `l’${nom}` : `${/^(Péage|Grenier|Dépôt|Filon|Rouet)/.test(nom) ? 'le' : 'la'} ${nom}`);

export interface Fait {
  acte: Acte;
  /** la maison qui agit, par le nom de son chef */
  qui: string;
  /** cité prise, nom du Sceau, du gisement ou de la recrue */
  quoi?: string;
  /** la maison qui en fait les frais ; « vous », c'est le joueur */
  chez?: string;
}

/** Le fait, sans fioriture et sans accord : le cousin peut être une cousine. */
export function manchette({ acte, qui, quoi = '', chez }: Fait): string {
  switch (acte) {
    case 'bourg':
      return chez === 'vous' ? `${qui} vous prend ${quoi}` : chez ? `${qui} prend ${quoi} à ${chez}` : `${qui} s’installe ${aVille(quoi)}`;
    case 'capitale':
      return chez === 'vous' ? `${qui} vous prend ${quoi}` : chez ? `${qui} chasse ${chez} ${/^(Le|Les) /.test(quoi) ? quoi : deNom(quoi)}` : `${qui} s’empare ${deNom(quoi)}`;
    case 'sceau':
      return chez === 'vous' ? `${qui} vous prend le ${quoi}` : `${qui} tient le ${quoi}`;
    case 'ruine':
      return `La maison ${deNom(qui)} s’éteint`;
    case 'duel':
      return chez === 'vous' ? `${qui} a dispersé l’une de vos troupes` : `${qui} a battu ${chez ?? 'une autre maison'}`;
    case 'rapine':
      return `${qui} vous prend ${leGisement(quoi)}`;
    case 'defaite':
      return chez === 'vous' ? `Vos capitaines ont repoussé ${qui}` : `${qui} vient de perdre une armée`;
    case 'repaire':
      return `${qui} a vidé un repaire`;
    case 'victoire':
      return `${qui} gagne une grosse bataille`;
    case 'renfort':
      return `${quoi} s’engage chez ${qui}`;
    case 'gisement':
      return `${qui} ouvre ${quoi}`;
  }
}
