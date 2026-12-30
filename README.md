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

4. **Le jour** — le compteur annonce les morts avec leur blason, puis mène le
   conseil. Le vote se règle à main levée : le compteur voit les doigts levés et
   tape le joueur que le village condamne. Si les doigts se répartent, il déclare
   le village partagé et ouvre le deuxième vote. Il n'y a pas de vote pour
   « personne », et la fin du vote est annoncée.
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
npm test           # 207 tests
npm run build      # tsc --noEmit puis vite build
bash scripts/deploy.sh
```

## Tests

Huit fichiers, 224 cas : rôles, distribution, moteur, narration, séquence,
robustesse, interface, parties autonomes.

La suite de robustesse joue comme un casseur : tirage sur toute la plage,
répartitions imposées impossibles, parties conduites jusqu'au bout, prénoms
identiques, graines pathologiques, et au stockage des charges corrompues ou
hostiles.

Deux défauts réels y ont été attrapés et corrigés :

- `loadGame` ne vérifiait que la présence d'un tableau `players`, et renvoyait
  une partie à moitié formée sur une charge tronquée.
- Les appels d'action du moteur ignoraient la partie rendue : la victime des
  loups n'était jamais enregistrée, et la Sorcière ne guérissait pas.

### Des parties jouées en autonomie

Deux harnais tiennent la partie tout seuls, sans intervention humaine :

- `test/autoplay.test.ts` joue des parties entières dans le moteur, du 3 au
  28 joueurs, sur des graines fixes. Chaque partie doit aboutir ou progresser,
  jamais se figer.
- `test/ui.test.ts` conduit de vraies parties dans l'interface : on choisit les
  blasons au hasard, on vote à main levée, jusqu'à « Fin de la partie ».

Trois défauts réels sont sortis de ces parties et sont corrigés :

- Un rôle mort se réveillait quand même : `nightSteps` regardait la carte, pas
  le joueur. La Voyante tuée restait appelée toute la nuit.
- Le compteur se figeait sans un mot sur une table impossible (aucun Loup-Garou
  posé). `tableProblem` dit maintenant pourquoi, avant que `createGame` refuse.
- La voix repartait à chaque tape, parce que `renderNuit` relançait
  `announce()` à chaque rendu.

### Les derniers rôles branchés

Quatre rôles de la boîte n'avaient aucun chemin dans l'interface : leur carte
ne servait jamais. Ils sont maintenant joués.

- **Marionnettiste** — la marionnette prend le coup, il reste en jeu mais ne
  parle plus. Le jour le dit.
- **Idiot du Village** — condamné, il est gracié : il joue encore, ne vote plus.
  Le jour le dit.
- **Bouc Émissaire** — au livret, une égalité ne donne pas de deuxième vote :
  le Bouc se sacrifie à sa place, sans être parmi les ex æquo. Le compteur compte
  les doigts ; quand le compte est partagé et que le Bouc vit, c'est lui qui meurt.
- **Servante Dévouée** — avant la révélation du blason du condamné, elle peut
  endosser son rôle. Le bouton n'apparaît que si le condamné a un pouvoir.

Deux défauts d'interface sont sortis de ce travail :

- La Sorcière n'avait pas de garde `attente` : ses boutons restaient actifs
  après son passage, et une seconde tape relançait le minuteur de cinq secondes
  sans fin. La nuit se figeait.
- `announce()` n'écrivait qu'à l'accueil. Hors de l'accueil, une annonce n'était
  que parole : sur un téléphone muet, le depouillement ne se voyait pas. Le
  message est maintenant rendu sur tous les écrans.

`hasAliveRole` regarde la carte **effective**, pas la carte de départ : sans ça,
la Servante Dévouée endossait un blason sans en jouer le pouvoir.

### Ce que les parties autonomes ont encore casse

Un balayage de toute la plage de joueurs, vingt graines par taille, avec des
invariants vérifiés à chaque pas, a sorti six défauts.

- **La nuit citait un vivant comme mort.** Le Marionnettiste prend le coup à sa
  marionnette et reste en jeu, mais son nom partait quand même dans la liste du
  jour. Il présentait donc un joueur vivant comme mort.
- **La nuit citait deux fois la même victime.** La Sorcière peut empoisonner
  celle que les Loups ont désignée : une seule mort, deux fois le même nom.
- **Le Marionnettiste gardait son vote.** Au livret, choqué, il « ne peut plus
  parler mais peut communiquer par gestes et voter ». Il votait comme l'Idiot.
- **Le vote tuait sa marionnette.** La marionnette ne prend que le coup des
  Loups, la nuit. Au livret, désigné au vote, « il est définitivement éliminé »,
  dès la première fois.
- **La Servante ne pouvait pas devenir Louve.** Le livret prévient qu'elle peut
  « récupérer un rôle à pouvoir ou un Loup-Garou ». Le Loup n'a pas de pouvoir au
  sens du jeu, donc la branche manquait.
- **La table pouvait se vider sans s’arrêter.** Quand le dernier Loup et le
  dernier Villageois tombent la même nuit, plus personne ne joue : la partie
 déclarait un match nul au lieu de boucler à l'infini.

Deux champs du jour n'étaient lus nulle part, `tie` et `secondVote`. Retirés :
un état que rien ne lit est un état qui ment.

### Le matin du village

La réplique du jour faisait environ 350 caractères, parce qu'elle racontait le
vote que le compteur affiche déjà à l’écran. Elle a d'abord été raccourcie, puis
remise à son rôle de réplique du meneur.

> C'est le matin. Le village se réveille, tout le monde ouvre les yeux. Les
> Loups-Garous se sont nourris cette nuit de Joueur 4. Chaque joueur mort révèle
> son blason. Le conseil du village commence. Chacun peut défendre son point de
> vue, mentir sur son blason ou le révéler : la seule chose interdite est de le
> montrer. Maintenant, le village se concerte et vote pour éliminer une personne.

« Chaque joueur mort révèle son blason » remplace « Ils révèlent leur blason »,
qui se lisait comme si c'étaient les Loups qui montraient leur carte. Ce qui a
été coupé, c'était la répétition de la consigne de vote ; ce qui est revenu,
c'est ce que le village ne devine pas seul : les règles du débat, puis l'annonce
qu'il doit se concerter et voter. Le matin tient en 330 caractères.

### Le vote, repris au livret

Le compteur est le meneur : il est le seul à voir les doigts levés. Il tape donc
le joueur que le village condamne, au lieu de faire saisir un compte.

- **« Personne » n'existe pas.** Le livret dit « chaque joueur pointe le doigt
  vers le joueur qu'il souhaite éliminer », et « le joueur qui recueille la
  majorité des voix est éliminé ». Il n'y a pas d'abstention.
- **Le compte n'est plus saisi.** Le téléphone ne voit pas les doigts. Un nom
  tapé, une confirmation, et le vote est rendu : plus de grille à remplir, plus
  de « Effacer les voix », plus de partage à recompter à la main.
- **Le village partagé se déclare.** Le livret, page 18 : « En cas d'égalité, un
  deuxième vote a lieu sans débat, uniquement contre les ex æquo. S'il y a une
  nouvelle égalité, aucun des joueurs n'est éliminé. » Le meneur tape « Le
  village s'est partagé », choisit les ex æquo, et l'écran restreint le vote
  suivant à ces joueurs seulement.
- **Le Juge Bègue a son deuxième vote.** Ce pouvoir existed dans le moteur sans
  écran : le compteur ne pouvait pas le jouer. Il peut maintenant le demander, et
  « un deuxième vote a lieu immédiatement et sans débats », sans ex æquo.
- **La fin du vote est dite.** La réplique vit dans `voteAnnouncement`, et couvre
  les trois fins : le condamné qui révèle son blason, le partage qui ouvre un
  second vote, et le second partage qui ne retire personne. Le Bouc Émissaire y a
  sa ligne, parce qu'il meurt sans être parmi les ex æquo.

### Le choix du rôle, en blasons

Pendant la distribution, chaque rôle se choisit par son blason, pas par son nom
seul. L'image est dessinée à la main pour ce site : les blasons du livret
d'Asmodee ne peuvent pas être redistribués sur un site public. Déposer un fichier
`public/roles/<id>.svg` prend le relais sans toucher au code.

### Les réglages de la voix

L'accueil propose « Réglages de la voix » : activer ou couper la parole, choisir
la voix que le navigateur propose, régler la vitesse, et écouter un extrait. Le
choix tient dans `localStorage`, rien ne quitte le téléphone. Un stockage
illisible retombe sur les valeurs par défaut au lieu de casser l'écran.
