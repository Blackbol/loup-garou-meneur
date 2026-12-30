# Compteur Loup-Garou

Assistant de partie pour **Les Loups-Garous de Thiercelieux**, de 3 à 28 joueurs.
Le compteur est maître du jeu : il annonce chaque étape à voix haute, attend le
délai voulu, puis passe à la suite. Les joueurs n'interviennent que pour deux
choses — rentrer leur rôle à la main au début, puis taper sur une carte pendant
la nuit et voter le jour.

Site publié : <https://blackbol.github.io/loup-garou-meneur/>

## Comment se déroule une partie

1. **Accueil** — le nombre de joueurs, de 3 à 28, meneur compris.
2. **Les rôles** — le téléphone circule. Chaque joueur prend l'appareil, choisit
   son blason dans ce que la boîte contient encore, et confirme. Un personnage
   unique disparaît du stock dès qu'il est pris ; au-delà de cinq, le compteur
   refuse le sixième Loup-Garou.
3. **La nuit** — le compteur déroule la séquence officielle, une étape après
   l'autre :

   | Étape | Ce que le compteur fait | Ce que les joueurs font |
|---|---|---|---|
   | Le village s'endort | l'annonce, 3 s | rien |
   | Cupidon, Colosse, Montreur d'Ours, Juge Bègue | l'annonce dans l'ordre du livret, première nuit seule | Cupidon tape deux amoureux, les autres lèvent la main |
   | Le Comédien | montre les blasons posés au centre | il en incarne un, 5 s |
   | Le Singe Savant | affiche tous les joueurs, cartes cachées | il tape un joueur ; s'il tombe sur un Loup, son cri l'achève, 5 s |
   | La Voyante se réveille | affiche tous les joueurs, cartes cachées | elle tape un joueur, le compteur montre sa carte, 5 s |
   | Les Loups-Garous se réveillent | affiche tous les joueurs vivants | ils tapent la victime, 5 s |
   | La Petite Fille | l'annonce, 3 s | elle espionne le réveil des Loups |
   | La Puissante Mère des Loups | l'annonce | elle tape un joueur, deux nuits seulement |
   | La Sorcière | montre la victime | elle guérit, empoisonne ou passe, 5 s |
   | Le Colosse riposte | n'apparaît que s'il a été mordu | il pointe un Loup-Garou, 5 s |
   | Le village s'éveille | l'annonce, 3 s | rien |

4. **Le jour** — le compteur annonce les morts avec leur blason. Le vote se
   règle à main levée : le village lève la main, le compteur tape le condamné
   (ou « Personne »), puis dépouille. Plus besoin que chaque joueur vote sur
   son téléphone.
5. **Fin** — victoire des Villageois, des Loups-Garous ou des Amoureux.

Chaque action passe par une fenêtre de confirmation : rien ne part sans un oui
explicite.

## Choix techniques

- **Vite + TypeScript + Vitest**, sans dépendance d'exécution. Le paquets pesé
  est d'une quarantaine de kilo-octets préchargés.
- **Pas de serveur.** Les rôles ne quittent jamais le téléphone : la partie vit
  dans `localStorage`. C'est ce qui tient la promesse du secret.
- **`src/core/` est pur**, sans DOM : types, rôles, distribution, moteur,
  séquence, narration. L'interface ne détient aucune règle.
- **`src/core/sequence.ts`** décrit la nuit comme une liste d'étapes, chacune
  avec sa réplique, l'action attendue et son délai. L'interface se contente de
  la dérouler.
- **Le moteur est immuable.** Chaque action rend une partie neuve. Deux appels
  qui ignoraient la valeur rendue ont été attrapés par les tests.
- **Voix** : `speechSynthesis` en fr-FR. Si le navigateur ne sait pas parler,
  le texte reste à l'écran.
- **Aucun `alert()`** : les erreurs et les confirmations passent par le DOM.
  Les saisies passent par `textContent`, jamais via `innerHTML`.

## Distribution

`ceil((n − 1) / 3,5)` loups, borné à cinq : les onze lignes imprimées du
livret, de 8 à 18 joueurs, se lisent toutes par cette formule. La Puissante
Mère n'entre en jeu que si le village reste majoritaire derrière elle.

Le matériel complet de l'Édition Spéciale 25 ans tient 28 blasons :
5 Loups-Garous, 1 Puissante Mère, 8 Simples Villageois, 14 personnages uniques.

## Commandes

```bash
npm install
npm run dev        # serveur de développement
npm test           # 188 tests
npm run build      # tsc --noEmit puis vite build
bash scripts/deploy.sh
```

## Tests

Sept fichiers, 152 cas : rôles, distribution, moteur, narration, séquence,
robustesse, interface.

La suite de robustesse joue comme un casseur : tirage sur toute la plage,
répartitions imposées impossibles, parties conduites jusqu'au bout, prénoms
identiques, graines pathologiques, et au stockage des charges corrompues ou
hostiles.

Deux défauts réels y ont été attrapés et corrigés :

- `loadGame` ne vérifiait que la présence d'un tableau `players`, et renvoyait
  une partie à moitié formée sur une charge tronquée.
- Les appels d'action du moteur ignoraient la partie rendue : la victime des
  loups n'était jamais enregistrée, et la Sorcière ne guérissait pas.