# Adresses du jeu

Une seule page, un routeur par fragment (`apps/client/src/router.ts`).

| Adresse | Écran |
|---|---|
| `/p/CODE` | Lien d'invitation : le serveur y met l'aperçu WhatsApp, le jeu ouvre la partie |
| `#/` | Menu |
| `#/nouvelle-partie` | Jouer seul, ou à plusieurs sur le même écran |
| `#/siege` | Le siège d'ouverture : une bataille montée d'avance, sans carte, rejouable, jamais sauvegardée |
| `#/en-ligne` | Jouer avec ses cousins |
| `#/en-ligne/CODE` | La table d'une partie en ligne |
| `#/charger` | Parties gardées |
| `#/codex`, `#/options` | Encyclopédie, réglages |
| `#/partie`, `#/partie/cite/UID` | Partie en cours, une cité |

`?qualite=eco|moyen|haut|ultra` force le niveau de rendu ; sinon il se choisit seul.
