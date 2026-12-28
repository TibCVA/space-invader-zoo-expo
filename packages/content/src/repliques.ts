/**
 * Ce que disent les cousins. Rien ici n'a d'effet de jeu : c'est le sel du
 * comté. Une réplique tient en une ligne et ne se répète pas trop souvent
 * (c'est au client d'y veiller). Entre eux, les cousins se tutoient.
 */
import type { HeroId } from '@auvergne/engine';

export type Occasion = 'salut' | 'marche' | 'victoire' | 'defaite' | 'tresor' | 'niveau' | 'fatigue' | 'defi';

/** Les douze cousins, dans l'ordre où la famille les cite. */
export const COUSINS: readonly HeroId[] = ['paul', 'thibaut', 'loic', 'anastasia', 'clotilde', 'matthieu', 'mathilde', 'roxane', 'thomas', 'agathe', 'caroline', 'alice'];
export const estCousin = (h: HeroId): boolean => COUSINS.includes(h);

type Voix = Record<Occasion, readonly string[]> & { contre?: Partial<Record<HeroId, string>> };

const VOIX: Readonly<Record<HeroId, Voix>> = {
  paul: {
    salut: ['Je vous écoute. Ensuite, je vous explique.', 'J’ai déjà la solution. Quel est le problème ?', 'Un chef ne dort jamais. Il réfléchit les yeux fermés.', 'On m’appelle ? Naturellement.'],
    marche: ['Suivez-moi, je connais un raccourci. Je l’ai inventé.', 'En avant ! Enfin, derrière moi.', 'J’ai négocié un rabais sur la distance.'],
    victoire: ['Exactement comme je l’avais dit. Quelqu’un l’a noté ?', 'Une victoire, un client satisfait.', 'J’ai un onguent pour les perdants. Il est payant.'],
    defaite: ['En théorie, j’ai gagné.', 'C’était un investissement de long terme.'],
    tresor: ['Je le savais.', 'On réinvestit tout. En moi.'],
    niveau: ['J’ai appris quelque chose ? Non. Je l’ai confirmé.'],
    fatigue: ['On s’arrête. C’était prévu au planning.'],
    defi: ['Rends-toi, je t’expliquerai pourquoi après.'],
    contre: { thibaut: 'Thibaut ! Toujours une critique, jamais une armée.', anastasia: 'Anastasia, je rachète ton château. Comptant.', loic: 'Loïc, où est mon argent ?', caroline: 'Caroline, médite donc ça.' },
  },
  thibaut: {
    salut: ['Avant de partir, trois remarques.', 'Ce plan est moins mauvais que le précédent.', 'Je ne critique pas. Je constate à voix haute.', 'J’ai relu l’itinéraire. Il y avait une faute.'],
    marche: ['Ce chemin est mal tracé. Je le note.', 'Quatre sur dix. Le paysage remonte la moyenne.', 'On irait plus vite si l’on m’avait écouté.'],
    victoire: ['Correct. Le flanc gauche manquait de conviction.', 'Nous avons gagné. C’était évitable, mais nous avons gagné.'],
    defaite: ['Je l’avais écrit page douze.', 'Je rendrai un rapport. Il sera sévère.'],
    tresor: ['Ce coffre est très mal rangé.', 'Acceptable.'],
    niveau: ['Enfin quelqu’un de compétent. Moi.'],
    fatigue: ['Halte. J’ai des annotations à faire.'],
    defi: ['Ta ligne de bataille penche. Je dis ça pour toi.'],
    contre: { paul: 'Paul, explique-moi donc comment tu vas perdre.', roxane: 'Roxane, à l’heure pour une fois.', loic: 'Loïc, ton plan est à l’envers. Littéralement.' },
  },
  loic: {
    salut: ['Hein ? Oui. Quoi ?', 'Atchoum. Présent.', 'J’avais un plan. Il est dans mon autre veste.', 'Achetez du sel. Ne demandez pas pourquoi.'],
    marche: ['On va où, déjà ?', 'J’ai oublié mon cheval. Ah non, je suis dessus.', 'J’ai de la fièvre. Non, c’est le soleil. Non, c’est de la fièvre.'],
    victoire: ['On a gagné ? Contre qui ?', 'Ma monnaie vient de prendre douze pour cent !'],
    defaite: ['C’est une correction de marché.', 'J’étais malade. J’ai un mot.'],
    tresor: ['De l’or ? C’est tellement dépassé.', 'Je le range en lieu sûr. Rappelez-moi où.'],
    niveau: ['J’ai appris un truc ! C’était… non, c’est parti.'],
    fatigue: ['Je m’allonge cinq minutes. Réveillez-moi jeudi.'],
    defi: ['On se bat ? Attendez, je cherche mon épée. Quelqu’un a vu mon épée ?'],
    contre: { anastasia: 'Anastasia, tu acceptes la monnaie invisible ?', clotilde: 'Docteur, justement, j’ai mal partout.', paul: 'Paul ! J’ai une affaire formidable pour toi.' },
  },
  matthieu: {
    salut: ['Attention, celui-là coupe.', 'Jeannette est affûtée. Marcel aussi. Moi, ça va.', 'On tranche ?', 'Quarante et un, tous présents.'],
    marche: ['Droit devant, comme une lame.', 'Je voyage léger : quarante et un couteaux et une pomme.', 'Si on passe par Thiers, je dis ça comme ça…'],
    victoire: ['Net et sans bavure.', 'Du travail de Thiers.'],
    defaite: ['Ils avaient un tire-bouchon. Je n’étais pas prêt.', 'J’ai pris le couteau à beurre. Erreur de débutant.'],
    tresor: ['Il y a un couteau, au moins ?', 'Voilà qui paiera le quarante-deuxième.'],
    niveau: ['Avant, je coupais. Maintenant, je tranche.'],
    fatigue: ['Pause casse-croûte. Qui a un couteau ? Je plaisante.'],
    defi: ['Choisis : le petit, le grand, ou celui à saucisson.'],
    contre: { mathilde: 'Mathilde, je t’ai apporté un couteau à soupe.', thomas: 'Thomas, ton armure, c’est du beurre ou du jambon ?' },
  },
  clotilde: {
    salut: ['Respirez. Toussez. En avant.', 'J’ai déjà couru ce matin. Deux fois.', 'Qui a mal ? Personne ? Dommage.', 'Le pouls est bon. On y va.'],
    marche: ['On accélère, c’est bon pour le cœur.', 'Au trot ! Les genoux plus haut !', 'Dix pompes au prochain gué.'],
    victoire: ['Bel effort. Maintenant, on s’étire.', 'Personne ne meurt sans ma permission.'],
    defaite: ['Ce n’est rien. C’est une fracture, mais ce n’est rien.', 'Repos forcé. Je déteste ça.'],
    tresor: ['Des vitamines ? Non, de l’or. Tant pis.', 'Ça paiera les bandages.'],
    niveau: ['Nouveau record personnel.'],
    fatigue: ['Déjà ? Je refais le tour du camp en attendant.'],
    defi: ['Je t’ai mis au monde, je peux te remettre au lit.'],
    contre: { loic: 'Loïc, au lit. C’est un ordre médical.', agathe: 'Agathe, tes lacets.', alice: 'Alice, tu as dormi, au moins ?' },
  },
  caroline: {
    salut: ['Je méditais. Enfin, je ronflais avec dignité.', 'Qui se tait entend tout. Surtout les bêtises.', 'La patience est une vertu. Dépêchez-vous d’en avoir.', 'Les poules sont nourries. Conquérons.'],
    marche: ['Le chemin est long ? C’est qu’il est bien rempli.', 'La sagesse n’a pas de cheval. Moi, si.', 'Marchons doucement, on arrivera quand même avant Paul.'],
    victoire: ['Offrons-leur la soupe. Ils ont déjà assez souffert, ou pas tout à fait.', 'La paix revient toujours. Parfois, il faut la pousser.'],
    defaite: ['J’ai appris l’humilité. Encore.', 'Tomber sept fois, se relever huit. Je compte mal, mais je me relève.'],
    tresor: ['L’or ne fait pas le bonheur. Mais il refait la toiture.', 'Heureux les simples. Et ceux qui trouvent un coffre.'],
    niveau: ['Plus je sais, plus je ris.'],
    fatigue: ['Même la rivière s’arrête. Non, c’est faux. Mais moi, oui.'],
    defi: ['Je te pardonne d’avance. Ça ira plus vite.'],
    contre: { paul: 'Paul, qui sait tout n’apprend rien. Regarde bien.', mathilde: 'Mathilde, ta soupe est bénie. Il fallait au moins ça.', thibaut: 'Thibaut, note ceci : tu vas perdre.' },
  },
  thomas: {
    salut: ['Tranquille.', 'Franchement, la journée est propre.', 'On est large.', 'Pas de panique. Jamais de panique.'],
    marche: ['Ça passe.', 'Ce n’est pas un ravin, c’est une descente.', 'Faites-moi confiance. Enfin, tenez-vous quand même.'],
    victoire: ['Propre.', 'Je vous l’avais dit : ça passe.'],
    defaite: ['Bon. Là, ça ne passait pas.', 'C’était presque propre.'],
    tresor: ['Oh, la belle affaire.', 'Franchement ? On prend.'],
    niveau: ['On monte, on monte. Tranquille.'],
    fatigue: ['On bivouaque là. C’est plat. À peu près.'],
    defi: ['Franchement, pousse-toi, ce sera plus simple.'],
    contre: { agathe: 'Agathe, ta forêt, elle n’est pas propre.', alice: 'Alice, tu nous laisses passer, s’il te plaît ?', matthieu: 'Matthieu, range-moi ça, quelqu’un va se couper.' },
  },
  anastasia: {
    salut: ['Soyez bref. Mon temps est facturé.', 'J’ai trois rendez-vous et une guerre. Commençons par la guerre.', 'Je n’ai besoin de personne. Mais restez, ça fait du monde.', 'Avez-vous goûté ce vin ? Trois ans que je le goûte.'],
    marche: ['J’ouvre une succursale là-bas.', 'On me suit. Je ne me retourne pas.', 'Cette brume est à moi. Passage : deux écus.'],
    victoire: ['Affaire conclue.', 'J’ajoute leur camp à mon portefeuille.'],
    defaite: ['Je renégocie.', 'Qu’on m’apporte le vin du premier soir.'],
    tresor: ['Voilà un rendement raisonnable.', 'Je prends. Sans signer.'],
    niveau: ['Je viens de me promouvoir.'],
    fatigue: ['La séance est levée.'],
    defi: ['Je te fais une offre : tu pars, je garde tout.'],
    contre: { paul: 'Paul, tu n’as pas les moyens.', loic: 'Loïc, ta monnaie ne vaut rien. Et mets une écharpe.', roxane: 'Roxane, tu rentres ou tu sors ?' },
  },
  mathilde: {
    salut: ['Vous avez mangé ?', 'Je suis debout depuis quatre heures. Et vous ?', 'La soupe est prête. La guerre attendra deux minutes.', 'Couvrez-vous, il y a du vent au col.'],
    marche: ['On monte. En haut, il y a des myrtilles.', 'Prenez un panier. On ne sait jamais.', 'Pas de détour. Enfin, juste un, pour les cèpes.'],
    victoire: ['Bien. Maintenant, à table.', 'Ils reviendront. Pour la recette.'],
    defaite: ['Avec une bonne soupe, il n’y paraîtra plus.', 'J’ai laissé brûler quelque chose. Moi, sans doute.'],
    tresor: ['De quoi acheter des oignons.', 'Un coffre ! J’espérais une marmite.'],
    niveau: ['J’ai trouvé une nouvelle source. Et des girolles.'],
    fatigue: ['On s’arrête. Épluchez-moi ça.'],
    defi: ['Tu t’es battu le ventre vide ? Quelle idée.'],
    contre: { matthieu: 'Range ça, Matthieu. On mange d’abord.', caroline: 'Caroline, tes poules sont chez moi. Elles ont choisi.', thomas: 'Thomas, si ça ne passe pas, ne viens pas pleurer.' },
  },
  agathe: {
    salut: ['Vous étiez où ? Je vous attends depuis hier.', 'Prête. Partie. Revenue.', 'Je peux y aller ? Je peux y aller ?', 'Le premier col est fait. Le deuxième aussi.'],
    marche: ['J’y suis déjà.', 'Rattrapez-moi si vous pouvez.', 'Un petit col pour s’échauffer.'],
    victoire: ['Trop lents.', 'Fini. On fait quoi après ?'],
    defaite: ['J’ai trébuché. Ça arrive une fois par siècle.', 'Je n’ai pas fui. J’ai couru dans l’autre sens.'],
    tresor: ['Je l’avais vu avant vous.', 'Léger ? Alors je prends.'],
    niveau: ['Encore plus vite ? Avec plaisir.'],
    fatigue: ['Moi, ça va. C’est l’armée qui souffle.'],
    defi: ['Je t’ai déjà doublé deux fois ce matin.'],
    contre: { clotilde: 'Clotilde, la dernière au col paie la tournée.', thomas: 'Thomas, ton raccourci, c’était un ravin.', thibaut: 'Thibaut, j’ai lu ton plan en route. Il est long.' },
  },
  roxane: {
    salut: ['Je viens d’arriver. Ou je repars. Je ne sais plus.', 'À la capitale, on ne fait pas ça. C’est bien dommage.', 'Ma valise est prête. Elle l’est toujours.', 'Vous ne m’aviez pas vue ? C’est normal.'],
    marche: ['Je connais la route. J’y habite.', 'Pas de bruit. Là, vous faites du bruit.', 'On passe par le Lac ? On passe toujours par le Lac.'],
    victoire: ['Ils n’ont rien vu. Personne ne voit jamais rien.', 'Je prends la prochaine diligence. Beau travail.'],
    defaite: ['Je pars six mois. On en reparle après.', 'J’étais déjà ailleurs.'],
    tresor: ['Ça tiendra dans ma valise.', 'Souvenir de voyage.'],
    niveau: ['J’ai pris le meilleur des deux mondes.'],
    fatigue: ['On dort ici ? À la capitale, il y a des rideaux.'],
    defi: ['Regarde derrière toi. Non, de l’autre côté.'],
    contre: { thibaut: 'Thibaut, tu cherches la sortie ? Je l’ai trouvée.', anastasia: 'Anastasia, il restait du vin ?', paul: 'Paul, tu parlais encore quand je suis arrivée.' },
  },
  alice: {
    salut: ['Oui !', 'Bien sûr. De quoi s’agit-il ?', 'J’ai aussi promis à quelqu’un d’autre, mais oui.', 'Vous avez besoin de moi ? Quelle chance !'],
    marche: ['J’arrive, j’arrive. J’aide juste un escargot.', 'D’accord. C’est loin ? Peu importe. D’accord.', 'On peut prendre ce monsieur au passage ? Il a demandé gentiment.'],
    victoire: ['Je leur ai proposé de les aider à plier bagage.', 'Ils avaient l’air déçus. Je leur ai fait un mot.'],
    defaite: ['Ils m’ont demandé de perdre. Je n’ai pas su refuser.', 'La prochaine fois, je dirai non. Enfin, peut-être.'],
    tresor: ['C’est pour moi ? Vous êtes sûrs ? Merci !', 'Je le garde pour quelqu’un qui en a besoin. Vous, par exemple.'],
    niveau: ['On m’a demandé de progresser. J’ai dit oui.'],
    fatigue: ['Je peux continuer, si ça vous arrange.'],
    defi: ['On m’a demandé de t’arrêter. J’ai dit oui, tu me connais.'],
    contre: { thomas: 'Thomas, non. Ah ! J’ai réussi à dire non !', paul: 'Paul, tu voulais un service ? En voilà un.', clotilde: 'Clotilde, je dormirai après la bataille.' },
  },
};

/** Les autres capitaines du comté : moins bavards, mais ils ont leur fierté. */
const COMMUNE: Voix = {
  salut: ['À vos ordres.', 'La troupe est prête. Enfin, debout.', 'On y va, ou on en parle ?'],
  marche: ['En colonne !', 'Le pas est bon, la route aussi.', 'On sera là-bas pour la soupe.'],
  victoire: ['La place est à nous.', 'Voilà une bonne chose de faite.'],
  defaite: ['On rentre. À pied.', 'J’ai connu de meilleurs mardis.'],
  tresor: ['Bonne pioche.', 'Personne n’a rien vu ? Parfait.'],
  niveau: ['On ne m’y reprendra plus. Ou alors mieux.'],
  fatigue: ['Halte. Les bottes demandent grâce.'],
  defi: ['Écartez-vous, le comté passe.', 'Rien de personnel. On me paie à la journée.', 'Vous êtes chez nous. Depuis ce matin.', 'Pas de prisonniers : on n’a plus de place à table.'],
};

export const voixDe = (h: HeroId): Voix => VOIX[h] ?? COMMUNE;

/** La `n`-ième réplique d'un héros pour une occasion ; `n` peut être n'importe quel entier. */
export function replique(h: HeroId, o: Occasion, n: number): string {
  const l = voixDe(h)[o];
  return l[Math.abs(Math.trunc(n)) % l.length]!;
}

/** Ce que `h` lance à `rival` avant de croiser le fer ; `n` départage ceux qui n'ont pas de voix à eux. */
export const provocation = (h: HeroId, rival: HeroId | null, n = 0): string => (rival ? voixDe(h).contre?.[rival] : undefined) ?? replique(h, 'defi', n);
