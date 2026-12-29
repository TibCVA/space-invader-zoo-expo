# La Cour des Fades

Le troisième clan, en ligne depuis le 29 décembre 2026. D'où viennent ses créatures et ses histoires : `docs/27-PLAN-V4.md`. Ici, ce qu'il faut savoir pour y toucher.

## Ce qui le rend différent

- **Le Reflet.** Le premier coup ou le premier tir que reçoit chaque troupe ne touche que son reflet : moitié moins de dégâts. Les sorts ne s'y trompent pas. En échange, ses troupes sont plus fragiles.
- **La galerie.** Le darbon passe sous les obstacles et les murs ; à l'écran, il s'enfonce puis ressort.
- **L'étouffement.** Le tsoutsu coupe le souffle : sa victime agit plus tard et ne riposte pas.

Le moteur : `packages/engine/src/combat/` (`units.ts` pose le reflet, `damage.ts` le compte, `abilities.ts` le brise et étouffe, `move.ts` fait passer les galeries). L'écran : `apps/client/src/combat/scene.ts` et `etats.ts`.

## Où tout se trouve

| Quoi | Où |
| --- | --- |
| Créatures, bâtiments, héros, clan | `packages/content/src/{creatures,buildings,heroes,factions}.ts` |
| La cité, vue de l'intérieur | `tools/cite_fades.py` (peinture, relief, ouvrages), `apps/client/src/cite/` |
| La cité sur la carte et ses murs de siège | `tools/lieux3d/lieux_fades.py` |
| Les dessins à commander | `docs/28-PROMPT-CODEX-VAGUE-5.md` |

## L'équilibre

Mesuré le 29 décembre sur 30 grandes guerres entre ordinateurs, cinq bannières : Ermitage 37 %, Châtellenie 37 %, Fades 27 %. Les 30 se décident, en 106 jours en médiane. Sur un si petit nombre, l'écart tient du hasard.

**Une partie commencée garde ses chiffres.** Changer une créature des Fades demande donc une nouvelle colonne de règles, comme pour les deux autres clans : `regles-1.test.ts` garde les empreintes des vieilles batailles.

## Ce qui manque encore

- Les dessins de la livraison 2 sont en place : un coup et une chute pour chaque troupe et chaque bête d'en bas, une monture par chef (bouc, loup, blaireau, renard, lièvre, jument, taupe, loutre). Les huit chefs ont aussi leur vrai volume sur la carte (`tools/figures3d/LISEZMOI.md`).
- Aucune cité neutre de la carte n'est aux Fades : il faudrait une nouvelle version de la carte.
