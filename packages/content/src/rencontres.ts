/**
 * Les rencontres de la route : un visage, un embarras, deux ou trois façons d'en
 * sortir. Chaque choix dit son prix ; ses suites, elles, se découvrent.
 */
import type { RencontreDef } from '@auvergne/engine';

export const RENCONTRES: readonly RencontreDef[] = [
  {
    id: 'vache_peage', titre: 'Le péage à cornes', image: '/img/carte/borne.webp', des: 2,
    texte: 'Une vache ferrandaise occupe toute la largeur du chemin. Elle mâche. Elle vous regarde. Elle a manifestement tout son temps, et vous non.',
    choix: [
      { texte: 'Lui offrir du sel', prix: { sel: 1 }, issues: [{ poids: 1, texte: 'Elle lèche le sel, puis vous conduit tout droit à la cachette de son vacher. Il n’y est pas. Ses économies, si.', effet: { ressources: { ecus: 700 } } }] },
      { texte: 'La pousser', issues: [
        { poids: 2, texte: 'On ne pousse pas une ferrandaise. On contourne, par les ronces, en silence.', effet: { marche: -300 } },
        { poids: 1, texte: 'Elle consent à bouger d’un pas. L’armée entière applaudit. Le moral est au plus haut.', effet: { moral: 1 } },
      ] },
      { texte: 'Attendre avec elle', issues: [{ poids: 1, texte: 'Vous mâchez un brin d’herbe, côte à côte. Il se passe quelque chose de profond, que votre héros ne saura jamais raconter.', effet: { marche: -200, xp: 250 } }] },
    ],
  },
  {
    id: 'meunier_menteur', titre: 'Le meunier qui jure', image: '/img/carte/moulin.webp', des: 2,
    texte: '« Trois sacs de farine, pesés devant témoin ! » Le témoin est un âne. Les sacs ont l’air légers. Le meunier transpire, et il ne fait pas chaud.',
    choix: [
      { texte: 'Acheter quand même', prix: { ecus: 300 }, issues: [
        { poids: 1, texte: 'C’était bien de la farine. Au fond du troisième sac, un lingot que le meunier croyait en sûreté.', effet: { ressources: { fer: 4, ecus: 200 } } },
        { poids: 1, texte: 'C’était de la sciure. L’âne détourne le regard.', effet: { fortune: -1 } },
      ] },
      { texte: 'Repeser les sacs', issues: [{ poids: 1, texte: 'Le meunier avoue tout, y compris des choses que vous n’aviez pas demandées. Il paie pour qu’on en reste là.', effet: { ressources: { ecus: 450 }, xp: 120 } }] },
      { texte: 'Interroger l’âne', issues: [{ poids: 1, texte: 'L’âne ne dit rien, mais il le dit avec dignité. Vos hommes rient jusqu’au soir.', effet: { moral: 1 } }] },
    ],
  },
  {
    id: 'pont_poete', titre: 'Le poète du pont', image: '/img/decor/pont-0.webp', des: 2,
    texte: 'Un homme en cape verte vous barre le pont. « On ne passe qu’avec une rime en -ouille ! » Le silence qui suit est lourd de possibilités.',
    choix: [
      { texte: '« Grenouille »', issues: [{ poids: 3, texte: 'Il essuie une larme. « Enfin quelqu’un qui a lu. » Il vous confie sa bourse, dont il n’a que faire.', effet: { ressources: { ecus: 500 } } }, { poids: 1, texte: '« Trop facile », tranche-t-il. Il vous récite sa version. Elle a quarante strophes.', effet: { marche: -400 } }] },
      { texte: '« Andouille », en le regardant', issues: [{ poids: 1, texte: 'Un temps. Puis il éclate de rire, et demande à s’engager. Il se bat mieux qu’il n’écrit.', effet: { troupes: { rang: 3, nombre: 4 } } }, { poids: 1, texte: 'Il prend cela très mal. Toute la nuit, on entendra une chanson à votre sujet.', effet: { moral: -1, xp: 200 } }] },
      { texte: 'Passer à gué', issues: [{ poids: 1, texte: 'L’eau est froide. Les bottes sont neuves. Étaient neuves.', effet: { marche: -250 } }] },
    ],
  },
  {
    id: 'marmite', titre: 'La marmite abandonnée', image: '/img/carte/auberge.webp', des: 2,
    texte: 'Un feu couve, une marmite fume, personne alentour. Cela sent le chou, le lard, et peut-être le piège.',
    choix: [
      { texte: 'Goûter', issues: [{ poids: 3, texte: 'C’est la meilleure potée du Forez. Tout le monde repart le ventre plein et le pas léger.', effet: { moral: 1, marche: 400 } }, { poids: 1, texte: 'C’était une lessive.', effet: { moral: -1 } }] },
      { texte: 'Laisser des écus et goûter', prix: { ecus: 150 }, issues: [{ poids: 1, texte: 'La cuisinière sort du bois, émue. « Des gens honnêtes ! » Elle vous glisse un vieux bijou dans la main.', effet: { artefact: 'commun' } }] },
      { texte: 'Passer son chemin', issues: [{ poids: 1, texte: 'On ne saura jamais. Un soldat en reparle encore, les soirs de pain sec.', effet: { xp: 80 } }] },
    ],
  },
  {
    id: 'sorciere_genets', titre: 'La dame aux genêts', image: '/img/carte/sanctuaire.webp', des: 3,
    texte: 'Une vieille dame cueille des genêts au clair du jour. « Je lis l’avenir, je soigne les cors, et je ne fais pas crédit. »',
    choix: [
      { texte: 'L’avenir', prix: { ecus: 250 }, issues: [{ poids: 1, texte: '« Je vois… une route. » Elle dessine dans la poussière tout le pays alentour, sans oublier un caillou.', effet: { vision: 9 } }] },
      { texte: 'Les cors', prix: { ecus: 250 }, issues: [{ poids: 1, texte: 'L’onguent brûle, puis c’est la grâce. Votre héros marche comme à vingt ans.', effet: { marche: 700 } }] },
      { texte: 'Porter son panier', issues: [{ poids: 1, texte: 'Le panier pèse le poids d’un veau. Au bout du champ, elle vous souffle un mot à l’oreille. Votre mana revient d’un coup.', effet: { mana: 30, marche: -150, xp: 150 } }] },
    ],
  },
  {
    id: 'deserteurs', titre: 'Les trois déserteurs', image: '/img/creatures/granit_t2.webp', des: 3,
    texte: 'Trois soldats en caleçon sortent d’un fossé, les mains en l’air. « On a tout perdu aux dés. Même la bataille. »',
    choix: [
      { texte: 'Les engager', prix: { ecus: 400 }, issues: [{ poids: 1, texte: 'Avec des culottes, ils ont tout de suite plus fière allure. Ils ramènent leurs cousins.', effet: { troupes: { rang: 2, nombre: 9 } } }] },
      { texte: 'Jouer aux dés avec eux', issues: [{ poids: 1, texte: 'Vous leur prenez ce qu’ils avaient caché dans le fossé. C’était beaucoup, pour des gens en caleçon.', effet: { ressources: { ecus: 900 } } }, { poids: 1, texte: 'Ils jouaient beaucoup mieux qu’ils ne le disaient.', effet: { ressources: { ecus: -500 }, xp: 100 } }] },
      { texte: 'Leur donner une couverture', issues: [{ poids: 1, texte: 'Le geste fait le tour du campement avant la nuit. On vous regarde autrement.', effet: { moral: 1 } }] },
    ],
  },
  {
    id: 'mariage', titre: 'La noce sans violon', image: '/img/decor/chapelle-0.webp', des: 4,
    texte: 'Toute une noce attend devant la chapelle. Le violoneux a pris peur en voyant la belle-mère. Il manque quelqu’un. Il manque surtout de la musique.',
    choix: [
      { texte: 'Faire chanter la troupe', issues: [{ poids: 1, texte: 'C’est faux, c’est fort, c’est inoubliable. La mariée pleure. De joie, dit-on.', effet: { moral: 2, marche: -300 } }] },
      { texte: 'Offrir un beau cadeau', prix: { ecus: 600 }, issues: [{ poids: 1, texte: 'Le père de la mariée est maître de forge. Il sait remercier.', effet: { ressources: { fer: 5, granit: 5 }, artefact: 'commun' } }] },
      { texte: 'Parler à la belle-mère', issues: [{ poids: 1, texte: 'Personne ne sait ce que vous vous êtes dit. Vous en ressortez plus fort. Elle aussi.', effet: { xp: 450 } }, { poids: 1, texte: 'Vous tenez trois minutes. C’est le record du canton.', effet: { fortune: 1, xp: 150 } }] },
    ],
  },
  {
    id: 'ours', titre: 'L’ours du col', image: '/img/decor/rocher-0.webp', des: 4,
    texte: 'Un ours dort en travers du sentier, une ruche sous le bras. Il ronfle en fa. Un clerc de la troupe affirme que c’est un présage. Il dit cela de tout.',
    choix: [
      { texte: 'Prendre le miel', issues: [{ poids: 2, texte: 'Vous reculez sur la pointe des pieds, collants mais riches. Le miel des Bois Noirs vaut son poids d’essence.', effet: { ressources: { essence: 3 } } }, { poids: 1, texte: 'Il ne dormait que d’un œil. Vous découvrez que toute l’armée sait courir.', effet: { marche: 250, moral: -1 } }] },
      { texte: 'Le contourner', issues: [{ poids: 1, texte: 'Par les rochers, à la file, en retenant son souffle. Au passage, quelqu’un ramasse un beau bloc.', effet: { ressources: { granit: 4 }, marche: -150 } }] },
      { texte: 'Lui laisser une couverture', issues: [{ poids: 1, texte: 'L’ours grogne, tire la couverture, sourit peut-être. On vous dira désormais ami des bêtes.', effet: { fortune: 1 } }] },
    ],
  },
  {
    id: 'inventeur', titre: 'La machine à marcher', image: '/img/carte/caravane.webp', des: 5,
    texte: 'Un inventeur vous présente des bottes à ressorts. « Aucun danger ! » Il a le bras en écharpe, l’autre aussi.',
    choix: [
      { texte: 'Les essayer', issues: [{ poids: 1, texte: 'La vitesse est prodigieuse. L’arrêt reste à inventer.', effet: { marche: 900 } }, { poids: 1, texte: 'Votre héros redescend enfin. Il a vu tout le pays, d’assez haut.', effet: { vision: 11, marche: -200 } }] },
      { texte: 'Financer ses travaux', prix: { ecus: 800, fer: 2 }, issues: [{ poids: 1, texte: 'Il revient le soir même avec un prototype qui, contre toute attente, fonctionne.', effet: { artefact: 'rare' } }] },
      { texte: 'Lui conseiller le repos', issues: [{ poids: 1, texte: 'Il note le conseil et l’oublie aussitôt. Vous, vous avez appris deux ou trois choses sur les ressorts.', effet: { xp: 200 } }] },
    ],
  },
  {
    id: 'fromage', titre: 'La querelle de la fourme', image: '/img/carte/marche-noir.webp', des: 2,
    texte: 'Deux villages se disputent la meilleure fourme du pays. On vous nomme juge. Les fourches sont rangées, mais pas loin.',
    choix: [
      { texte: 'La première, plus douce', issues: [{ poids: 1, texte: 'Le premier village vous porte en triomphe et vous couvre de présents. Vous évitez le second par la suite.', effet: { ressources: { ecus: 600, sel: 2 } } }] },
      { texte: 'La seconde, plus franche', issues: [{ poids: 1, texte: 'Le second village vous prête ses gars les plus solides. Ils sentent un peu.', effet: { troupes: { rang: 1, nombre: 16 } } }] },
      { texte: 'Tout finir avant de juger', issues: [{ poids: 1, texte: 'Faute de preuves, l’affaire est classée. Les deux villages se réconcilient contre vous. Vous repartez très heureux.', effet: { moral: 1, fortune: -1, xp: 300 } }] },
    ],
  },
  {
    id: 'colporteur', titre: 'Le colporteur pressé', image: '/img/carte/marche-noir.webp', des: 4,
    texte: '« Tout doit partir ! » Son âne est chargé de fil d’or, sa barbe est de travers, et il regarde souvent derrière lui.',
    choix: [
      { texte: 'Acheter le fil d’or', prix: { ecus: 700 }, issues: [{ poids: 3, texte: 'La marchandise est superbe. Vous ne demandez pas d’où elle vient. Il ne vous le dit pas.', effet: { ressources: { filDor: 4 } } }, { poids: 1, texte: 'Elle est superbe, et peinte. Le colporteur est déjà loin.', effet: { ressources: { filDor: 1 } } }] },
      { texte: 'Demander après quoi il court', issues: [{ poids: 1, texte: 'Il ne court pas après, il court devant. Il vous laisse une carte des environs pour qu’on oublie son visage.', effet: { vision: 10 } }] },
      { texte: 'Le rendre à qui le cherche', issues: [{ poids: 1, texte: 'C’était sa femme. Elle vous remercie longuement. Lui aussi, mais d’une autre voix.', effet: { ressources: { ecus: 350 }, xp: 200 } }] },
    ],
  },
  {
    id: 'puits', titre: 'Le puits qui répond', image: '/img/carte/source.webp', des: 3,
    texte: 'Vous criez « ohé » dans le puits. Il répond « oui ? ». Un silence. Puis : « C’est pour quoi ? »',
    choix: [
      { texte: 'Jeter un écu et faire un vœu', prix: { ecus: 100 }, issues: [{ poids: 1, texte: '« C’est noté », dit le puits. La chance tourne, dans le bon sens.', effet: { fortune: 2 } }, { poids: 1, texte: '« Aïe », dit le puits. Quelque chose brille au fond : il vous le renvoie, vexé.', effet: { ressources: { ecus: 500 } } }] },
      { texte: 'Remonter le seau', issues: [{ poids: 1, texte: 'Au bout de la corde, un ermite trempé, ravi de la visite. Il connaît beaucoup de choses sur la magie.', effet: { mana: 25, xp: 250 } }] },
      { texte: 'Reboucher le puits', issues: [{ poids: 1, texte: '« Ce n’est pas très aimable », conclut une voix étouffée. Personne ne parle pendant une lieue.', effet: { moral: -1, marche: 200 } }] },
    ],
  },
  {
    id: 'recrue_grandmere', titre: 'La recrue de quatre-vingts ans', image: '/img/portraits/agathe.webp', des: 5,
    texte: 'Une grand-mère se présente au bureau de recrutement, un rouleau à pâtisserie à la ceinture. « J’ai élevé neuf garçons. Votre guerre, c’est du repos. »',
    choix: [
      { texte: 'La nommer sergente', issues: [{ poids: 1, texte: 'En une heure, le camp est rangé, lavé et peigné. L’ennemi peut venir, on n’a plus peur de lui.', effet: { moral: 2 } }] },
      { texte: 'Lui demander conseil', issues: [{ poids: 1, texte: '« Dors plus, frappe à gauche, et mets une laine. » Tout était vrai.', effet: { xp: 500 } }] },
      { texte: 'La raccompagner chez elle', issues: [{ poids: 1, texte: 'Les neuf garçons étaient à table. Ils se lèvent, tous ensemble, et vous suivent. Ils sont immenses.', effet: { troupes: { rang: 3, nombre: 9 }, marche: -200 } }] },
    ],
  },
  {
    id: 'statue', titre: 'La statue qui penche', image: '/img/carte/obelisque.webp', des: 4,
    texte: 'Un vieux seigneur de granit penche dangereusement sur la route. L’inscription dit : « Ici, rien n’est jamais arrivé. »',
    choix: [
      { texte: 'La redresser', issues: [{ poids: 1, texte: 'Il fallait trente bras et une chanson. Sous le socle : un coffret oublié depuis trois cents ans.', effet: { artefact: 'commun', marche: -300 } }] },
      { texte: 'La faire tomber', issues: [{ poids: 1, texte: 'Quel bruit ! Quel granit ! Désormais, il est arrivé quelque chose.', effet: { ressources: { granit: 7 }, fortune: -1 } }] },
      { texte: 'Pencher avec elle', issues: [{ poids: 1, texte: 'Vu sous cet angle, le paysage a un sens. Votre héros voit très loin.', effet: { vision: 8 } }] },
    ],
  },
  {
    id: 'loup_dents', titre: 'Le loup qui avait mal aux dents', image: '/img/creatures/ermitage_t3.webp', des: 5,
    texte: 'Un loup énorme est assis au milieu du chemin, une patte sur la joue. Il gémit. Le barbier de la troupe recule d’un pas. Tout le monde recule d’un pas.',
    choix: [
      { texte: 'Arracher la dent', issues: [{ poids: 3, texte: 'Une dent pour vous, une dette pour lui. Le soir, sa meute campe avec les vôtres. On dort assez mal, mais on dort en sécurité.', effet: { troupes: { rang: 3, nombre: 6 } } }, { poids: 1, texte: 'C’était la mauvaise. Il part vexé, avec les bottes du barbier.', effet: { moral: -1, xp: 300 } }] },
      { texte: 'Un sachet d’herbes', prix: { essence: 1 }, issues: [{ poids: 1, texte: 'Il s’endort sur les genoux de votre héros. On n’ose plus bouger. Au réveil, il vous montre un raccourci.', effet: { marche: 800, xp: 150 } }] },
      { texte: 'Souhaiter bon courage', issues: [{ poids: 1, texte: 'Le loup soupire. Vous aussi. Certaines rencontres ne mènent nulle part.', effet: { xp: 100 } }] },
    ],
  },
  {
    id: 'cloche', titre: 'La cloche dans l’arbre', image: '/img/decor/chapelle-2.webp', des: 6,
    texte: 'Une cloche d’église pend dans un hêtre. En bas, un curé explique qu’il y a eu « un malentendu avec un colosse ».',
    choix: [
      { texte: 'La décrocher', issues: [{ poids: 1, texte: 'Le curé bénit la troupe, les armes, les chevaux et, par habitude, le déjeuner.', effet: { moral: 1, fortune: 1, marche: -300 } }] },
      { texte: 'La sonner sur place', issues: [{ poids: 1, texte: 'Trois villages accourent, croyant à la messe. Quelques-uns restent, croyant à la solde.', effet: { troupes: { rang: 1, nombre: 14 } } }] },
      { texte: 'Racheter le bronze', prix: { ecus: 400 }, issues: [{ poids: 1, texte: 'Le curé compte les écus avec une ferveur inattendue.', effet: { ressources: { fer: 6 } } }] },
    ],
  },
  {
    id: 'duel', titre: 'Le duel à midi', image: '/img/carte/ecole.webp', des: 6,
    texte: 'Un chevalier errant vous jette son gant. Il a mal visé, il est dans la rivière. « En garde quand même ! »',
    choix: [
      { texte: 'Relever le défi', issues: [{ poids: 2, texte: 'Trois passes, une révérence. Le chevalier s’avoue vaincu et vous enseigne sa botte secrète. C’était la droite.', effet: { xp: 650 } }, { poids: 1, texte: 'Il était excellent. Votre héros boite avec élégance pendant deux jours.', effet: { marche: -500, xp: 300 } }] },
      { texte: 'Repêcher le gant', issues: [{ poids: 1, texte: 'On ne se bat pas avec un homme qui vous a mouillé les genoux par courtoisie. Il vous donne l’autre gant : il était enchanté.', effet: { artefact: 'commun' } }] },
      { texte: 'L’inviter à dîner', prix: { ecus: 200 }, issues: [{ poids: 1, texte: 'Il mange pour quatre, raconte pour dix, et s’engage au dessert, avec sa suite.', effet: { troupes: { rang: 4, nombre: 3 } } }] },
    ],
  },
  {
    id: 'percepteur', titre: 'Le percepteur en panne', image: '/img/carte/banque.webp', des: 6,
    texte: 'Le chariot du percepteur a perdu une roue. L’homme, lui, a perdu son escorte. Il serre un coffre. « Je suppose que vous allez m’aider ? »',
    choix: [
      { texte: 'Réparer la roue', prix: { bois: 2 }, issues: [{ poids: 1, texte: 'Il vous signe une exemption, rare document, qui se revend très bien.', effet: { ressources: { ecus: 1100 } } }] },
      { texte: 'Alléger le chariot', issues: [{ poids: 1, texte: 'Le chariot roule beaucoup mieux, vide. Votre conscience, un peu moins.', effet: { ressources: { ecus: 1600 }, moral: -1, fortune: -1 } }] },
      { texte: 'Faire semblant de ne pas comprendre', issues: [{ poids: 1, texte: 'Vous parlez un patois que vous inventez à mesure. Vos hommes suivent. C’est un moment de grande unité.', effet: { moral: 1, xp: 100 } }] },
    ],
  },
  {
    id: 'grenouilles', titre: 'La pluie de grenouilles', image: '/img/carte/fontaine.webp', des: 7,
    texte: 'Il pleut des grenouilles. Personne ne trouve cela normal, sauf les gens du pays. « C’est mardi », disent-ils.',
    choix: [
      { texte: 'Les ramasser pour le souper', issues: [{ poids: 1, texte: 'Trois cents cuisses à la persillade. On en parlera dans les chaumières. On digérera ailleurs.', effet: { moral: 1, marche: -150 } }] },
      { texte: 'Les remettre à la mare', issues: [{ poids: 1, texte: 'Au soir, un chœur s’élève, d’une justesse surnaturelle. Votre héros comprend un sortilège oublié. Presque.', effet: { mana: 40, xp: 250 } }] },
      { texte: 'Demander ce qui tombe le mercredi', issues: [{ poids: 1, texte: '« Des écus, des fois. » Vous attendez. Ils ne mentaient pas tout à fait.', effet: { ressources: { ecus: 650 }, marche: -400 } }] },
    ],
  },
  {
    id: 'jumeaux', titre: 'Les jumeaux du carrefour', image: '/img/carte/quete.webp', des: 3,
    texte: 'Deux jumeaux tiennent un carrefour. L’un ment toujours, l’autre dit toujours la vérité. Ils ne savent plus lequel est lequel.',
    choix: [
      { texte: 'Suivre celui de gauche', issues: [{ poids: 1, texte: 'Le raccourci en est vraiment un. Vous n’en revenez pas. Lui non plus.', effet: { marche: 700 } }, { poids: 1, texte: 'Le raccourci mène à leur oncle, qui vend des tapis. Vous en avez un, maintenant.', effet: { ressources: { ecus: -200, filDor: 1 } } }] },
      { texte: 'Suivre celui de droite', issues: [{ poids: 1, texte: 'Au bout du sentier, une cabane, et dans la cabane, une réserve oubliée de tout le monde.', effet: { ressources: { bois: 6, fer: 3 } } }, { poids: 1, texte: 'Au bout du sentier, le même carrefour. Les jumeaux vous saluent.', effet: { marche: -250, xp: 200 } }] },
      { texte: 'Leur apprendre à jouer aux cartes', issues: [{ poids: 1, texte: 'L’un triche, l’autre l’annonce. C’est la partie la plus honnête de votre vie.', effet: { fortune: 1, moral: 1 } }] },
    ],
  },
  {
    id: 'dragonnet', titre: 'L’œuf tiède', image: '/img/carte/artefact.webp', des: 8,
    texte: 'Au creux d’une souche, un œuf gros comme un tonneau. Il est tiède. Il a bougé. Quelqu’un a dit « omelette » et tout le monde l’a regardé.',
    choix: [
      { texte: 'Le couver à tour de rôle', issues: [{ poids: 1, texte: 'Au matin, il éclot. Ce n’était pas un dragon, mais une très grosse chouette, qui vous adopte avec toute sa famille.', effet: { troupes: { rang: 2, nombre: 10 }, marche: -300 } }] },
      { texte: 'Le rendre à sa mère', issues: [{ poids: 1, texte: 'La vouivre le reprend du bout des dents. Elle laisse tomber une écaille à vos pieds, comme on laisse un pourboire.', effet: { artefact: 'rare' } }] },
      { texte: 'Le vendre à Thiers', issues: [{ poids: 1, texte: 'Le coutelier paie comptant. On apprend plus tard que sa boutique a brûlé, de l’intérieur.', effet: { ressources: { ecus: 1500 }, fortune: -1 } }] },
    ],
  },
  {
    id: 'chat', titre: 'Le chat du général', image: '/img/portraits/mathilde.webp', des: 7,
    texte: 'Un gros chat gris s’installe sur la carte d’état-major, exactement sur l’objectif. Il refuse de bouger. Les stratèges sont perplexes.',
    choix: [
      { texte: 'Y voir un signe', issues: [{ poids: 1, texte: 'Vous attaquez là où il a posé la patte. C’était brillant. On donne au chat le grade de capitaine.', effet: { fortune: 2, xp: 200 } }] },
      { texte: 'Le déplacer', issues: [{ poids: 1, texte: 'Quatre griffures, une leçon d’humilité. Le chat reprend sa place. Sous lui, un détail de la carte que personne n’avait vu.', effet: { vision: 10, xp: 150 } }] },
      { texte: 'Lui offrir du poisson', prix: { ecus: 100 }, issues: [{ poids: 1, texte: 'Il rapporte le soir même une souris, un ruban, et la bourse d’un officier adverse.', effet: { ressources: { ecus: 800 } } }] },
    ],
  },
  {
    id: 'brume_troupe', titre: 'L’armée dans la brume', image: '/img/carte/monolithe.webp', des: 8,
    texte: 'Dans le brouillard, une armée vous fait face. Même nombre, mêmes gestes. Vous levez la main. Elle lève la main.',
    choix: [
      { texte: 'Charger', issues: [{ poids: 1, texte: 'C’était un étang. Tout le monde est trempé, mais convaincu de sa bravoure.', effet: { moral: 1, marche: -350, xp: 350 } }] },
      { texte: 'Saluer', issues: [{ poids: 1, texte: 'L’autre armée salue, puis s’efface. À sa place, il reste un présent posé sur l’herbe, encore perlé de rosée.', effet: { artefact: 'commun' } }] },
      { texte: 'Attendre que ça se lève', issues: [{ poids: 1, texte: 'La brume se lève sur un paysage immense. On a rarement si bien vu. Il n’y avait personne, probablement.', effet: { vision: 12, marche: -200 } }] },
    ],
  },
  {
    id: 'vieux_heros', titre: 'Le héros à la retraite', image: '/img/portraits/thibaut.webp', des: 6,
    texte: 'Sur un banc, un vieux guerrier taille un sifflet. « J’ai pris ce col quatre fois. La vue est mieux quand on n’y meurt pas. »',
    choix: [
      { texte: 'L’écouter', issues: [{ poids: 1, texte: 'Ses histoires sont longues, et chacune contient une chose utile, bien cachée.', effet: { xp: 700, marche: -350 } }] },
      { texte: 'Lui demander son épée', prix: { ecus: 900 }, issues: [{ poids: 1, texte: '« Elle me servait à couper le jambon. » Il l’essuie, et vous la tend.', effet: { artefact: 'rare' } }] },
      { texte: 'Lui offrir une place au feu', issues: [{ poids: 1, texte: 'Il s’assoit au milieu des recrues. Le lendemain, elles tiennent leur lance dans le bon sens.', effet: { moral: 1, xp: 200 } }] },
    ],
  },
];
