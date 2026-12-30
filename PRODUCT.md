# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Un groupe de 3 à 28 joueurs qui veut jouer une partie des Loups-Garous de
Thiercelieux sans meneur humain. Un seul téléphone sert toute la table : il
circule de main en main, chaque joueur y entre son nom, voit son rôle en
secret, puis repose l'appareil. La personne qui tient le téléphone à la fin
de chaque étape est celle qui lit la réplique à voix haute.

Public secondaire : celui qui connaît déjà le jeu et cherche une partie tenue
correctement plutôt qu'une introduction.

## Product Purpose

Tenir la partie entière tout seul. Le compteur distribue les rôles, mène la
nuit dans l'ordre officiel du livret, annonce chaque étape à voix haute, attend
le délai voulu, puis rend la main aux joueurs deux fois : pour la révélation
des rôles, pour le vote du jour.

Réussir veut dire qu'une partie tenue ainsi se termine avec un vainqueur
déclaré, sans qu'aucun joueur ait eu besoin de tricher ni de deviner la suite.

## Positioning

Le compteur est le maître du jeu, pas un accessoire. Les autres compteurs en
ligne laissent le meneur choisir entre plusieurs modes, ou attendent que
chaque joueur joue son tour à son rang. Ici il n'y qu'un seul mode, et le
téléphone ne rend jamais la main plus de deux fois par partie.

## Operating Context

Une pièce sombre, un téléphone installé en PWA sur l'écran d'accueil. La
partie se joue en dix à trente minutes. Les rôles ne quittent jamais
l'appareil : aucun serveur, aucun compte, aucun réseau après le chargement.
La voix vient de `speechSynthesis` du téléphone, en fr-FR.

## Capabilities and Constraints

- 3 à 28 joueurs, meneur compris.
- Loups : `ceil((n-1) / 3.5)`, borné entre 1 et 5.
- Tous les rôles officiels de l'Édition Spéciale 25 ans, avec l'ordre de
  réveil du livret, pages 14 et 15.
- Les répliques citent le livret ; elles ne sont pas réécrites en libre.
- Un seul mode. Pas de choix « automatique / meneur ».
- Délais : 3 s après une annonce, 5 s après une action jouée.
- Chaque action est gardée par une confirmation.
- Les rôles saisis à la main ; le compteur refuse une table impossible et dit
  pourquoi.
- Pas de backend. État dans `localStorage`.

Le vote se compte à main levée : chaque joueur pointe du doigt celui qu'il veut
éliminer, le compteur note un appui par doigt. Il n'y a pas de vote pour
« personne » — au livret, chaque joueur désigne un joueur. Un compte partagé ouvre
un deuxième vote sans débat, limité aux ex æquo ; un second partage ne retire
personne. Le Bouc Émissaire se sacrifie à la place de ce deuxième vote. La fin du
vote est annoncée : qui est éliminé, le partage, ou le Bouc.

Hors modèle, et assumé : le deuxième vote demandé par le Juge Bègue pendant la
nuit, qui additionne deux votes sans débat. Le pouvoir existe dans le moteur mais
l'écran ne le propose pas.

## Brand Commitments

Le produit s'appelle **Compteur Loup-Garou**. Le dépôt garde le nom
`loup-garou-meneur` pour l'URL, mais l'interface, le manifeste et le paquet
disent Compteur Loup-Garou.

Les blasons sont des SVG originaux générés par `scripts/gen-roles.mjs`. Aucune
illustration Asmodee n'est redistribuée : c'est une contrainte de droits, pas
un choix de goût. Un fichier déposé dans `public/roles/` remplace le blason
sans toucher au code.

## Evidence on Hand

- 224 tests en huit fichiers, dont un balayage complet des tables de 3 à 28.
- Site en ligne : `https://blackbol.github.io/loup-garou-meneur/`.
- 17 blasons SVG dans `public/roles/`.
- Les citations du livret proviennent du PDF de l'Édition Spéciale 25 ans.

Absent, à ne pas inventer : aucun témoignage, aucune presse, aucune étude
d'usage, aucun retour de joueur.

## Product Principles

1. Le compteur tient la partie ; le joueur n'intervient que deux fois.
2. Un rôle ne quitte pas le téléphone.
3. Ce qui est dit à voix haute est aussi visible, et reste visible.
4. Les règles viennent du livret, jamais d'une approximation.
5. Une table impossible est refusée avec sa raison, pas jouée quand même.

## Accessibility & Inclusion

- Cible de touche de 46 px minimum : la main qui tient le téléphone est souvent
  froide.
- Corps de texte jamais sous 16 px, sinon iOS zoome sur les champs.
- Quand la voix n'est pas disponible, le texte reste à l'écran.
- Les erreurs apparaissent dans la page, jamais dans une boîte `alert`.