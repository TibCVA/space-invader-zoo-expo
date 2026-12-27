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

/**
 * Celles que seule la grande carte connaît. La liste du dessus ne change plus, ni d'ordre ni de
 * longueur : des parties en cours y tirent leurs scènes.
 *
 * `cousin` : il passe, à condition de ne pas être déjà de la partie. `pres` : la scène habite un
 * vrai lieu-dit, et n'arrive qu'à qui passe tout près. `surCommande` : elle ne se tire jamais.
 */
export const RENCONTRES_GRANDE: readonly RencontreDef[] = [
  /* ── Les cousins de passage ── */
  {
    id: 'passage_paul', cousin: 'paul', titre: 'Paul ouvre un cabinet', image: '/img/portraits/paul.webp', des: 3,
    texte: 'Paul a installé une table en plein carrefour, et un écriteau : « Conseil. » Il n’y a pas de client. « C’est normal, dit-il, c’est le lancement. »',
    choix: [
      { texte: 'Lui acheter un conseil', prix: { ecus: 400 }, issues: [{ poids: 1, texte: '« Ne payez jamais pour un conseil. » Vous ouvrez la bouche. Il lève un doigt : c’était le conseil. Il faut reconnaître qu’il est bon.', effet: { xp: 700 } }] },
      { texte: 'Entrer au capital', prix: { ecus: 600 }, issues: [
        { poids: 2, texte: 'Le soir même, vous avez gagné de l’argent, et Paul vous explique comment pendant trois heures. Vous n’avez rien compris, mais vous êtes payé.', effet: { ressources: { ecus: 1300 } } },
        { poids: 1, texte: 'Le cabinet a fermé à midi. Paul préside la liquidation, et vous remet votre part : la table.', effet: { ressources: { bois: 6 }, xp: 150 } },
      ] },
      { texte: 'Être son premier client, gratuitement', issues: [{ poids: 1, texte: 'Il vous remercie de votre confiance et vous nomme directeur. Vous n’avez pas de salaire, mais vous avez un titre, et la troupe vous l’envie.', effet: { moral: 1 } }] },
    ],
  },
  {
    id: 'passage_thibaut', cousin: 'thibaut', titre: 'L’inspection', image: '/img/portraits/thibaut.webp', des: 3,
    texte: 'Thibaut mesure le chemin avec une corde à nœuds. Il remonte votre colonne jusqu’au dernier mulet, redescend, soupire. « Elle est de travers. » Le carnet est déjà ouvert.',
    choix: [
      { texte: 'Demander la note', issues: [{ poids: 1, texte: '« Quatre. Dont un point pour les chevaux. » Vexée, toute l’armée marche au carré jusqu’au soir, et marche vite.', effet: { marche: 600 } }] },
      { texte: 'Le laisser corriger', issues: [{ poids: 1, texte: 'Trois heures de rangement. Les rangs sont droits, les piques aussi, et le tambour a changé de côté. Un caporal essuie une larme. « On peut commencer à travailler », dit Thibaut en s’en allant.', effet: { moral: 2, marche: -300 } }] },
      { texte: 'Relever une faute dans son carnet', issues: [{ poids: 1, texte: 'Il relit. Il relit encore. Un vent léger passe. Il vous tend ce qu’il a de plus précieux sur lui, sans un mot, pour que cela ne s’ébruite pas.', effet: { artefact: 'commun' } }] },
    ],
  },
  {
    id: 'passage_loic', cousin: 'loic', titre: 'Loïc cherche', image: '/img/portraits/loic.webp', des: 2,
    texte: 'Loïc est assis au milieu de la route, une couverture sur les épaules. Il a perdu son tas de sel. « Il est par ici. Ou alors c’était sur l’autre route. Vous n’auriez pas un mouchoir ? »',
    choix: [
      { texte: 'Chercher avec lui', issues: [{ poids: 1, texte: 'Vous retrouvez un gant, un cheval qui attendait, et le sel. Il est si content pour le cheval qu’il oublie le reste.', effet: { ressources: { sel: 5 }, marche: -200 } }] },
      { texte: 'Lui prendre un peu de sa monnaie', prix: { ecus: 300 }, issues: [
        { poids: 3, texte: 'Il dépose dans votre main quelque chose que vous ne voyez pas. « Ne la secouez pas. » Le lendemain, un marchand très sérieux vous la rachète fort cher. Il ne la voit pas non plus.', effet: { ressources: { ecus: 1000 } } },
        { poids: 1, texte: 'Elle est bien là, dit-il. Elle vient seulement de baisser.', effet: { fortune: 1, xp: 200 } },
      ] },
      { texte: 'Lui donner un mouchoir', issues: [{ poids: 1, texte: 'Il se mouche, remercie, et vous le rend. C’est l’intention qui compte. Vous vous le répétez pendant une lieue, et la troupe avec vous, en riant.', effet: { moral: 1 } }] },
    ],
  },
  {
    id: 'passage_anastasia', cousin: 'anastasia', titre: 'Le raccourci d’Anastasia', image: '/img/portraits/anastasia.webp', des: 4,
    texte: 'Une barrière neuve, un parasol, une table dressée. Anastasia lève un verre à votre arrivée. « Hier, c’était un raccourci. Aujourd’hui, c’est un service. »',
    choix: [
      { texte: 'Payer le passage', prix: { ecus: 250 }, issues: [{ poids: 1, texte: 'La route est plate, balayée, fleurie des deux côtés. À l’arrivée, on vous tend une serviette tiède. C’est cher, et c’est parfait.', effet: { marche: 900 } }] },
      { texte: 'Négocier', issues: [
        { poids: 1, texte: '« Vous me plaisez. Asseyez-vous. » Deux heures plus tard, vous avez signé quelque chose. Contre toute attente, cela vous rapporte.', effet: { ressources: { ecus: 1000 } } },
        { poids: 1, texte: 'Vous sortez de table avec une remise de dix pour cent sur un objet dont vous n’aviez pas besoin. Vous l’avez donc acheté.', effet: { ressources: { ecus: -400 }, artefact: 'commun' } },
      ] },
      { texte: 'Contourner la barrière', issues: [{ poids: 1, texte: 'Elle ne dit rien. Elle écrit. Vous marchez beaucoup plus vite que d’habitude, en vous retournant souvent.', effet: { marche: 400, fortune: -1 } }] },
    ],
  },
  {
    id: 'passage_clotilde', cousin: 'clotilde', titre: 'Le petit tour de Clotilde', image: '/img/portraits/clotilde.webp', des: 3,
    texte: 'Clotilde vous dépasse en courant, s’arrête, revient, et trotte sur place le temps de vous parler. « Cette troupe est pâle. Je l’emmène faire un tour. Un petit. »',
    choix: [
      { texte: 'Accepter le petit tour', issues: [{ poids: 1, texte: 'Le petit tour faisait cinq lieues. Au retour, personne ne parle, mais tout le monde est étrangement fier.', effet: { moral: 2, marche: -500 } }] },
      { texte: 'Lui montrer les blessés', prix: { essence: 1 }, issues: [{ poids: 1, texte: 'Elle recoud, elle gronde, elle compte. Il y en a plus qu’en arrivant : quand elle a fini les vôtres, elle va en chercher.', effet: { troupes: { rang: 2, nombre: 10 } } }] },
      { texte: 'Assurer que tout va bien', issues: [{ poids: 1, texte: 'Elle vous prend le pouls sans répondre. « Du sommeil et des carottes. » Vous n’avez pas eu le sommeil, mais elle a laissé les carottes, et une leçon d’anatomie.', effet: { xp: 500 } }] },
    ],
  },
  {
    id: 'passage_matthieu', cousin: 'matthieu', titre: 'Il en manque un', image: '/img/portraits/matthieu.webp', des: 4,
    texte: 'Matthieu a étalé ses couteaux sur une nappe, au bord du chemin. Il compte. Il recompte. Il lève vers vous un visage défait. « Quarante. »',
    choix: [
      { texte: 'Chercher avec lui', issues: [{ poids: 1, texte: 'Il était dans la miche depuis midi. Il s’appelle Bernadette. Les retrouvailles sont pudiques. Pour la peine, Matthieu affûte toute l’armée.', effet: { moral: 1, xp: 400 } }] },
      { texte: 'Vider vos poches devant lui', issues: [{ poids: 1, texte: 'Rien, bien sûr. Il rougit, s’excuse, et vous offre le quarante-deuxième, qu’il n’avait encore présenté à personne.', effet: { artefact: 'commun', marche: -200 } }] },
      { texte: 'Lui en vendre un', prix: { fer: 2 }, issues: [{ poids: 1, texte: 'Il l’écoute, le soupèse, le renifle. « Thiers, au bord de l’eau, côté ombre. » Il le paie trois fois son prix, et lui donne votre prénom.', effet: { ressources: { ecus: 1200 } } }] },
    ],
  },
  {
    id: 'passage_mathilde', cousin: 'mathilde', titre: 'Quatre heures du matin', image: '/img/portraits/mathilde.webp', des: 2,
    texte: 'Mathilde redescend du col avec un panier, trois truites et votre sentinelle, qu’elle a trouvée endormie contre un sapin. « Je vous la rends. Elle n’avait pas mangé. »',
    choix: [
      { texte: 'Rester pour la soupe', issues: [{ poids: 1, texte: 'Il y en avait pour douze. Toute l’armée a mangé, et il en reste. Personne ne pose de question. On ne pose pas de question à une soupe pareille.', effet: { moral: 2, marche: -200 } }] },
      { texte: 'Lui rapporter du bois', issues: [{ poids: 1, texte: 'Vous revenez les bras chargés. Elle trie, garde trois bûches, et vous rend le reste sans dire que vous aviez pris du vert. Cela se voit à sa façon de ne pas le dire.', effet: { ressources: { bois: 6 }, xp: 200 } }] },
      { texte: 'Demander où sont les cèpes', issues: [{ poids: 1, texte: 'Du bout de la cuillère, elle montre tout le pays : la source, le gué, la combe. Puis elle s’arrête net, range la cuillère, et parle d’autre chose.', effet: { vision: 11 } }] },
    ],
  },
  {
    id: 'passage_roxane', cousin: 'roxane', titre: 'La valise', image: '/img/portraits/roxane.webp', des: 5,
    texte: 'Une valise, seule, au milieu du chemin. « Elle est à moi », dit une voix derrière vous. C’est Roxane. Le chemin était vide, vous en êtes sûr. « Je pars. Ou j’arrive. Tenez-la-moi une minute. »',
    choix: [
      { texte: 'Tenir la valise', issues: [{ poids: 1, texte: 'La minute dure jusqu’au soir. Un billet glisse alors de la poignée : « Merci. Prenez ce qui est sur le dessus. » Quand vous relevez la tête, il n’y a plus de valise non plus.', effet: { artefact: 'commun', marche: -300 } }] },
      { texte: 'Lui demander d’où elle vient', issues: [{ poids: 1, texte: 'Elle décrit deux gués, trois sentiers et la couleur des rideaux d’une auberge à dix lieues. Il est midi. Ils étaient encore tirés ce matin, dit-elle.', effet: { vision: 12 } }] },
      { texte: 'Vous retourner', issues: [{ poids: 1, texte: 'Plus de Roxane, plus de valise. Votre bourse est toujours là, un peu plus lourde qu’avant, et c’est cela qui inquiète.', effet: { ressources: { ecus: 750 } } }] },
    ],
  },
  {
    id: 'passage_thomas', cousin: 'thomas', titre: 'Franchement, ça passe', image: '/img/portraits/thomas.webp', des: 5,
    texte: 'Thomas est au bord du vide, les mains dans les poches. Tout en bas, une route, fine comme un cheveu. « Par là, vous gagnez une demi-journée. »',
    choix: [
      { texte: 'Le suivre', issues: [
        { poids: 2, texte: 'On ne sait pas comment, mais on est en bas. Les mulets refusent d’en parler. Thomas époussette sa manche.', effet: { marche: 1000 } },
        { poids: 1, texte: 'On a retrouvé tout le monde, dans le désordre. Thomas trouve que c’était presque ça. Vous avez beaucoup appris sur les pentes.', effet: { moral: -1, xp: 700 } },
      ] },
      { texte: 'Demander un volontaire', issues: [{ poids: 1, texte: 'Le volontaire est arrivé en bas avant d’avoir dit oui. Il fait de grands signes : dans les buissons, il y a tout ce que les autres ont laissé tomber.', effet: { ressources: { fer: 4, granit: 4 } } }] },
      { texte: 'Prendre la route', issues: [{ poids: 1, texte: 'Vous arrivez à la nuit. Thomas est assis au carrefour depuis midi. Il ne dit rien. Il vous tend une pomme.', effet: { xp: 400 } }] },
    ],
  },
  {
    id: 'passage_agathe', cousin: 'agathe', titre: 'Le courrier de demain', image: '/img/portraits/agathe.webp', des: 4,
    texte: 'Agathe freine dans un nuage de poussière et vous tend une lettre. Elle est de vous. Vous l’enverrez demain. « J’étais dans le coin, j’ai pris de l’avance. »',
    choix: [
      { texte: 'La lire', issues: [{ poids: 1, texte: 'C’est bien votre écriture, et c’est un très bon conseil. Vous la recopiez le soir, mot pour mot, par honnêteté.', effet: { xp: 650 } }] },
      { texte: 'Faire la course jusqu’au chêne', issues: [{ poids: 1, texte: 'Elle touche le chêne, revient voir où vous en êtes, vous encourage, et repart le toucher. L’armée a suivi au galop sans s’en apercevoir.', effet: { marche: 800 } }] },
      { texte: 'Lui confier un colis', prix: { ecus: 200 }, issues: [{ poids: 1, texte: 'Vous n’avez pas fini de nouer la ficelle qu’elle est de retour, payée, avec les compliments du destinataire et une commande.', effet: { ressources: { ecus: 1000 } } }] },
    ],
  },
  {
    id: 'passage_caroline', cousin: 'caroline', titre: 'Les poules de Caroline', image: '/img/portraits/caroline.webp', des: 3,
    texte: 'Caroline est assise sur une borne, parfaitement immobile, au milieu de ses poules. Vous attendez. Les poules attendent. Au bout d’un quart d’heure, elle ouvre un œil. « Vous disiez ? »',
    choix: [
      { texte: '« Rien. »', issues: [{ poids: 1, texte: '« Voilà. C’est exactement cela. » Vous repartez avec le sentiment très net d’avoir compris. Il vous passera, mais pas tout de suite.', effet: { mana: 30, moral: 1 } }] },
      { texte: 'Lui montrer vos comptes', issues: [{ poids: 1, texte: 'Elle tourne trois pages, barre une ligne, et vous rend le registre. « Vous payiez deux fois la paille. » Vous ne saurez jamais à qui vous la payiez la seconde.', effet: { ressources: { ecus: 900 } } }] },
      { texte: 'Compter les poules', issues: [{ poids: 1, texte: 'Quatorze. « Douze », dit-elle sans regarder. Les deux autres vous suivent jusqu’au camp. Ce sont celles qui portent chance.', effet: { fortune: 2 } }] },
    ],
  },
  {
    id: 'passage_alice', cousin: 'alice', titre: 'Alice rend service', image: '/img/portraits/alice.webp', des: 2,
    texte: 'Alice pousse la charrette d’un voisin, porte le fagot d’un autre et tient le veau d’un troisième. Elle vous aperçoit, et son visage s’éclaire. « Vous avez besoin de quelque chose ? »',
    choix: [
      { texte: '« Non, merci. »', issues: [{ poids: 1, texte: 'Elle a l’air si déçue que vous lui trouvez quelque chose à faire. C’est fait avant la fin de votre phrase, et mieux que vous ne le demandiez.', effet: { marche: 500, xp: 200 } }] },
      { texte: 'Tenir le veau', issues: [{ poids: 1, texte: 'Le veau est lourd, tiède, et mâche votre manche. Son propriétaire, lui, n’oublie pas un service : il paie en sel, et en compliments pour la manche.', effet: { ressources: { sel: 4, ecus: 300 }, marche: -150 } }] },
      { texte: 'Lui apprendre à dire non', issues: [{ poids: 1, texte: '« Répétez : non. » « Oui, d’accord. » Tout le hameau s’est assemblé pour écouter la leçon. Quelques-uns, à qui l’on proposait une solde, n’ont pas su dire non non plus.', effet: { troupes: { rang: 1, nombre: 15 } } }] },
    ],
  },

  /* ── Les scènes à demeure ── */
  {
    id: 'lieudit_pas_du_pire', pres: { col: 36, row: 39 }, titre: 'Au Pas du Pire', image: '/img/decor/borne-1.webp',
    texte: 'Un écriteau annonce le Pas du Pire, et la troupe resserre les rangs. C’est un petit col bien tranquille, avec des genêts et une brebis. Le berger hausse les épaules. « Le pire ? Il est passé avant-hier. »',
    choix: [
      { texte: 'Demander à quoi il ressemblait', issues: [{ poids: 1, texte: '« Pressé. » Le berger vous montre par où il est parti. Il a tout laissé très bien dégagé derrière lui.', effet: { vision: 11 } }] },
      { texte: 'Attendre qu’il repasse', issues: [{ poids: 1, texte: 'Il bruine, le pain est rassis, un genou craque. Au soir, la troupe comprend que c’était cela, le pire, et repart immensément soulagée.', effet: { moral: 2, marche: -400 } }] },
    ],
  },
  {
    id: 'lieudit_chez_le_meunier', pres: { col: 74, row: 32 }, titre: 'Chez le Meunier', image: '/img/decor/moulin-1.webp',
    texte: 'Chez le Meunier, il n’y a pas de meunier. Il y a un cordonnier, à qui tout le pays apporte son blé depuis quarante ans à cause de l’écriteau.',
    choix: [
      { texte: 'Lui apporter des chaussures', issues: [{ poids: 1, texte: 'Il doit s’asseoir. Puis il ressemelle l’armée entière, d’une traite, sans vouloir un sou, et vous demande seulement d’en parler autour de vous.', effet: { marche: 900 } }] },
      { texte: 'Lui laisser du blé, comme tout le monde', prix: { ecus: 150 }, issues: [{ poids: 1, texte: 'Il soupire, prend le sac, et vous ouvre la cave : quarante ans de blé. « Servez-vous. Je n’ai jamais osé refuser. »', effet: { ressources: { ecus: 1000 } } }] },
    ],
  },
  {
    id: 'lieudit_sept_chemins', pres: { col: 103, row: 11 }, titre: 'Aux Sept Chemins', image: '/img/carte/quete.webp',
    texte: 'Sept chemins partent d’ici. Vous les comptez, et vous en trouvez huit. Une petite fille est assise sur le huitième et balance les jambes. « Celui-là, il est à moi. »',
    choix: [
      { texte: 'Lui louer le sien', prix: { ecus: 100 }, issues: [{ poids: 1, texte: 'Elle ouvre une barrière que vous ne voyez pas et la referme avec soin derrière le dernier mulet. Le chemin, lui, est excellent, et descend tout du long.', effet: { marche: 1000 } }] },
      { texte: 'Demander où vont les autres', issues: [{ poids: 1, texte: '« Un à la messe, deux à la foire, un chez ma tante, deux nulle part. » Et le septième ? « Il revient. » Vous notez tout.', effet: { vision: 12 } }] },
    ],
  },
  {
    id: 'lieudit_creux_du_loup', pres: { col: 125, row: 51 }, titre: 'Au Creux du Loup', image: '/img/decor/rocher-4.webp',
    texte: 'Au Creux du Loup, le creux est bien là. Le loup, non. Il y a une grosse pierre devant l’entrée, et dessus, tracé à la griffe : « De retour à cinq heures. »',
    choix: [
      { texte: 'Visiter en son absence', issues: [{ poids: 1, texte: 'C’est petit, balayé, et mieux tenu que votre tente. Dans un coin, tout ce que les voyageurs ont lâché en courant. Vous remettez la pierre comme elle était.', effet: { ressources: { ecus: 850 } } }] },
      { texte: 'L’attendre jusqu’à cinq heures', issues: [{ poids: 1, texte: 'À cinq heures juste, il arrive, avec toute la famille. On se regarde, on se salue, et vous repartez à reculons, sans hâte, en ayant appris énormément.', effet: { xp: 800, marche: -200 } }] },
    ],
  },
  {
    id: 'lieudit_rocher_de_la_boule', pres: { col: 157, row: 106 }, titre: 'Au Rocher de la Boule', image: '/img/decor/rocher-2.webp',
    texte: 'Le Rocher de la Boule est posé en haut d’une pente, presque sur rien. En bas, un village. Entre les deux, un vieux monsieur retient le rocher d’un doigt. « Vous tombez bien. J’ai ma soupe qui refroidit. »',
    choix: [
      { texte: 'Prendre sa place', issues: [{ poids: 1, texte: 'Vous tenez une heure. Vous relâchez un peu : rien. Vous lâchez tout : rien. En bas, attablé, tout le village lève son verre. Il paraît que vous avez tenu plus longtemps que le curé.', effet: { moral: 1, xp: 400, marche: -200 } }] },
      { texte: 'Poser une cale', prix: { granit: 2 }, issues: [{ poids: 1, texte: 'Le rocher est calé. Le vieux monsieur regarde son doigt, désœuvré. Puis il ouvre l’autre main, et vous donne ce qu’il y gardait depuis tout ce temps.', effet: { artefact: 'commun' } }] },
    ],
  },
  {
    id: 'lieudit_bas_reculon', pres: { col: 100, row: 200 }, titre: 'Au Bas Reculon', image: '/img/decor/ferme-0.webp',
    texte: 'Au Bas Reculon, on ne tourne jamais le dos au village en partant : on recule. Par politesse, on recule aussi pour venir à votre rencontre. Le discours de bienvenue s’éloigne à mesure.',
    choix: [
      { texte: 'Reculer aussi', issues: [{ poids: 1, texte: 'La colonne entière fait demi-tour et traverse le village à l’envers. C’est la plus belle entrée qu’on ait vue ici. On vous bourre les poches, celles de derrière.', effet: { ressources: { ecus: 900 } } }] },
      { texte: 'Avancer quand même', issues: [{ poids: 1, texte: 'Un murmure d’effroi. Puis un ancien risque un pas en avant. Puis sa femme. Vous avez changé quelque chose, ici. On ne sait pas encore si c’est en bien.', effet: { xp: 700 } }] },
    ],
  },
  {
    id: 'lieudit_puy_fol', pres: { col: 9, row: 215 }, titre: 'Au Puy Fol', image: '/img/decor/aiguille-1.webp',
    texte: 'Vous êtes monté au Puy Fol par le nord. En haut, le nord est à gauche. Un peu plus tard, il est derrière. Un berger mange son fromage sans s’inquiéter. « Il est comme ça. On s’y fait. »',
    choix: [
      { texte: 'S’asseoir jusqu’à ce qu’il s’arrête', issues: [{ poids: 1, texte: 'Il ne s’arrête pas. Vous avez donc vu tout le pays sans bouger, et deux fois le même clocher.', effet: { vision: 14, marche: -250 } }] },
      { texte: 'Redescendre par le nord', issues: [{ poids: 1, texte: 'Vous partez de n’importe quel côté, et c’est le nord. Vous n’étiez jamais arrivé en bas aussi vite, ni aussi loin de vos affaires.', effet: { marche: 800 } }] },
    ],
  },
  {
    id: 'lieudit_bois_de_fetus', pres: { col: 37, row: 258 }, titre: 'Au Bois de Fétus', image: '/img/decor/buisson-1.webp',
    texte: 'Le Bois de Fétus porte bien son nom : les arbres vous arrivent au genou. Un bûcheron s’avance entre les cimes, une paire de ciseaux à la main. « C’est pour une coupe ? »',
    choix: [
      { texte: '« Une coupe. »', prix: { ecus: 200 }, issues: [{ poids: 1, texte: 'Il travaille deux heures, recule, plisse les yeux, égalise. Il vous livre une charretée de très petit bois, et la nuque dégagée.', effet: { ressources: { bois: 11 } } }] },
      { texte: 'Se cacher dans la forêt', issues: [{ poids: 1, texte: 'Toute une armée accroupie derrière des arbres de deux pieds. On n’a jamais été aussi mal caché, ni aussi soudé.', effet: { moral: 2 } }] },
    ],
  },

  /* ── Au bout des trois semaines de Maison du Trésor ── */
  {
    id: 'grand_livre', surCommande: true, titre: 'Le Grand Livre', image: '/img/carte/maison-tresor.webp',
    texte: 'Le Grand Livre porte votre nom. À la page des dettes. Le greffier vous rassure : ce sont celles des autres, et elles vous reviennent avec la maison. Il trempe la plume et attend.',
    choix: [
      { texte: 'Réclamer les dettes', issues: [{ poids: 1, texte: 'On vous paie, en pièces de tout âge et avec des mots choisis. On parlera encore de vous à la troisième génération.', effet: { ressources: { ecus: 4000 }, fortune: -1 } }] },
      { texte: 'Tourner la page', issues: [{ poids: 1, texte: 'La page suivante est blanche. Le greffier se lève, ce qu’il n’avait pas fait depuis trente ans. Dehors, la nouvelle va plus vite que vous.', effet: { moral: 2 } }] },
    ],
  },
];
