# Meneur Loup-Garou — plan d'implémentation

Date : 2026-12-29
Dépôt : github.com/Blackbol/loup-garou-meneur
Hébergement : GitHub Pages (statique)

## Objectif

Une application web (PWA) qui tient le rôle du **meneur** aux Loups-Garous de
Thiercelieux. Un seul téléphone circule de joueur en joueur. Chaque joueur saisit
son nom, découvre son rôle en privé, puis le téléphone repasse au meneur. La
nuit et le jour s'enchaînent dans l'ordre officiel du meneur, avec une
prononciation à voix haute de chaque annonce.

## Source de règles

Règles officielles de l'**Édition Spéciale 25 ans** (© 2026 asmodee), PDF
`LGSE05ENFR_RULES_FR`, 20 pages. C'est la version officielle la plus récente et
celle qui contient 25 blasons :

- 5 Loups-Garous
- 1 Puissante Mère des Loups
- 8 Simples Villageois
- Petite Fille, Voyante, Sorcière, Cupidon, Chasseur, Montreur d'Ours,
  Idiot du Village, Juge Bègue, Comédien, Servante Dévouée, Bouc Émissaire,
  Marionnettiste, Singe Savant, Colosse

Soit 16 types de personnages distincts. Le catalogue de rôles est une donnée
plate (`src/core/roles.ts`) : ajouter une extension revient à ajouter des entrées.

## Choix techniques

| Sujet | Choix | Pourquoi |
| --- | --- | --- |
| Runtime | aucun, TypeScript seul | une seule page, pas de liste de données, zéro dépendance d'exécution |
| Build | Vite | bundler rapide, sortie statique, écosystème PWA |
| Tests | Vitest | même configuration que Vite, tests sur la logique pure |
| PWA | `vite-plugin-pwa` | manifest + service worker générés au build |
| Voix | Web Speech API (`speechSynthesis`) | natif, gratuit, fonctionne hors ligne sur la plupart des navigateurs mobiles |
| État | `localStorage` | la partie survit au rechargement ; aucune donnée ne quitte le téléphone |
| Logique | fonctions pures, reducer | testable sans DOM |

Pas de backend : c'est ce qui garantit que les rôles ne peuvent pas fuiter. Tout
reste sur le téléphone. C'est aussi ce qui rend l'hébergement gratuit et
l'installation simple.

## Architecture

```
src/core/
  types.ts      types partagés
  roles.ts      catalogue des 16 rôles + timing de réveil + ordre officiel
  rng.ts        mélange seedé (reproductibilité des tests)
  deal.ts       répartition officielle selon le nombre de joueurs
  engine.ts     machine à états : étapes de nuit, phase de jour, victoire
  narration.ts  textes d'annonce français, calqués sur le livret
src/speech.ts   wrapper Web Speech
src/storage.ts  persistance localStorage
src/ui/         écrans, handoff, synthesis voix
```

`engine.ts` ne touche jamais au DOM. `ui/` ne contient aucune règle.

## Flux de l'application

1. **Accueil** — nombre de joueurs, mode automatique ou manuel.
2. **Noms** — chaque joueur prend le téléphone, saisit son nom, rend le téléphone.
3. **Distribution** — tirage officiel ou assignment manuel du meneur.
4. **Révélation privée** — écran noir, « passez le téléphone à X », puis
   révélation du rôle, puis masquage.
5. **Nuit** — séquence officielle : Cupidon, Colosse, Montreur d'Ours, Juge Bègue
   (première nuit), puis Comédien, Singe Savant, Voyante, Loups-Garous,
   Puissante Mère des Loups (2 premières nuits), Sorcière, riposte du Colosse.
6. **Jour** — réveil, victimes, grognement de l'ours, débat, vote,Servante
   Dévouée, Juge Bègue, Bouc Émissaire, Chasseur.
7. **Victoire** — camp gagnant, révélation de tous les rôles.

Chaque étape privée est précédée d'un écran de handoff qui masque l'écran. C'est
ce qui rend les rôles invisibles aux autres joueurs sur un appareil partagé.

## Victoire

- Les Villageois gagnent quand plus aucun Loup-Garou n'est en jeu.
- Les Loups-Garous gagnent quand plus aucun Villageois n'est en jeu.
- Cas amoureux : si l'un des amoureux est Loup et l'autre Villageois, ils
  gagnent seuls s'ils sont les deux derniers survivants.

## Étapes de livraison

1. Squelette Vite + TypeScript + Vitest + PWA, publication GitHub Pages.
2. `roles.ts` et `deal.ts` (TDD).
3. `engine.ts` : séquence nocturne officielle (TDD).
4. `engine.ts` : phase de jour et victoire (TDD).
5. `narration.ts` + synthèse vocale.
6. UI : accueil, noms, distribution, handoff, nuit, jour, fin.
7. Icônes, manifest, offline.
8. README et justification technique.

## Après la première livraison

9. Nombre de joueurs ignoré à la saisie : corrigé, plage ouverte de 3 à 28
   (`9216d98`).
10. Nuit autonome : le compteur mene la séquence, les joueurs n'interviennent
    que pour leur blason puis pour le vote (`4497b87`).
11. Renommage du produit en « Compteur Loup-Garou » (`864046f`).
12. Suite adversariale : 41 cas, deux défauts reels corrigés (`56ec628`).
13. Retouche design signalée par `impeccable detect` (`22fe6f2`).

## Vérification

`npm test` (Vitest, 149 cas sur 7 fichiers), `npm run build`, `npx tsc --noEmit`,
`impeccable detect`, puis lecture des URL de production. Les affirmations de
terminaison sont appuyées sur la sortie de ces commandes, pas sur une intuition.

La verification visuelle par capture d'écran reste bloquée : aucun navigateur
Chromium n'est installé sur cette machine, et les bibliothèques partagées que
Chromium exige (`libnss3`, `libatk`, `libgbm`…) ne peuvent pas être ajoutées
sans droits root.

## Refonte : le compteur est maitre du jeu

Un seul mode. Le compteur déroule les étapes une a une, attend le délai voulu,
puis passe a la suite.

- `src/core/sequence.ts` decrit la nuit et ses délais (3 s apres une annonce,
  5 s apres une action).
- Les joueurs rentrent leur rôle à la main, avec le stock de la boîte qui se
  decremente (`stock` dans `src/core/deal.ts`).
- Fenetres de confirmation avant chaque action.
- `src/core/auto.ts` et son mode « meneur » sont supprimes.

Deux défauts reels attrapés par les tests et corriges :

- le moteur est immuable, et les appels d'action ignoraient la partie rendue ;
- reprendre une partie ne relancait pas la sequence nocturne.

152 tests, sept fichiers.

## Ordre officiel du livret, 25 ans

Etapees ajoutees d'apres le livret (pages 14-15) :

| Etape | Action |
|---|---|
| Le Comédien | incarne un blason pose au centre (`centerBlasons`, 3 blasons villageois avec pouvoir) |
| Le Singe Savant | inspecte un joueur ; s'il tombe sur un Loup, son cri l'elimine (`monkeyInspect`) |
| La Petite Fille | espionne juste apres le reveil des Loups-Garous |
| Le Colosse | riposte en fin de nuit, seulement s'il a ete mordu (`colosse-reprised`) |

Les repliques reprennent le livret avec l'article et le verbe justes :
`SAY_OF` dans `src/core/sequence.ts` remplace le `${nom} se reveille…` generique.

Deux defauts reels corriges cote interface :

1. **Les commandes restaient actives apres l'action.** Un second appui
   rappelait `schedule(AFTER_ACTION_MS)`, qui efface le minuteur precedent et
   en pose un nouveau : l'etape ne démarrait jamais. Cupidon était bloque.
   Le champ `locked` de `renderNuit` gele les commandes sans masquer le
   résultat déjà affiche.
2. **Les amoureux déjà choisis n'étaient pas marques.** La grille passait
   aucun `selected`, donc le joueur ne travait pas sa selection et un test
   automatique reprenait toujours le même joueur.

Les sauvegardes anciennes sont normalisees a la lecture : `normalize()` de
`src/storage.ts` complete `centerBlasons` quand il manque.

Un test d'integration relit les repliques à l’écran et verifie qu'elles
passent dans l'ordre du livret. Une etape peut manquer quand son pouvoir est
déjà pris : le Comedien peut incarner le blason du Singe Savant, qui ne se
reveille donc pas. C'est la regle, pas un bug.

179 tests, sept fichiers.

## Parties en autonomie, carte du rôle dans la popup

### La carte dans la confirmation

`Confirm` porte un `card?: HTMLElement`. `ask(text, yes, card?)` le transmet, et
`confirmDialog()` l'affiche au-dessus du texte. La distribution du rôle passe
`roleCard(entry.id)` : on voit le blason avant d'endosser, sans quitter la
popup. `exactOptionalPropertyTypes` impose de ne pas écrire `card: undefined` ;
`ask` construit l'objet conditionnellement.

CSS : `.modal .role-art` passe a 4,5 rem, le nom a 1,05 rem.

### Deux harnais de parties autonomes

`test/autoplay.test.ts` joue dans le moteur, du 3 au 28 joueurs, graines fixes,
générateur pseudoaléraire reproductible. La table respecte la capacité de la
boîte (uniques au plus une fois). Le plafond de nuits suit la taille : 12 pour
une petite table, `count` pour une grande. Sur 28 joueurs, le jeu au hasard peut
durer ; ce qui compte est la progression, pas la victoire.

`test/ui.test.ts` conduit de vraies parties dans le DOM. Le pilote
`playRandom(app, rand, voted)` :

1. confirme une popup ouverte ;
2. dépouille, seulement si un vote a déjà été noté (`voted`) ;
3. prend « Confirmer les amoureux » avant la grille — Cupidon plafonne à deux,
   donc taper un troisième joueur ne fait rien et le pilote rebouclerait ;
4. tape un blason non `primary`, pour ne pas désélectionner ce qui est pris ;
5. sinon « Confirmer les amoureux », sinon « S'arrêter ».

Sans le drapeau `voted`, les boutons `.vote-pick` restant à l'écran empêchaient
d'atteindre « Dépouiller » : le pilote votait à l'infini.

### Trois défauts réels, attrapés par ces parties

**Un rôle mort se réveillait.** `nightSteps` testait `hasRole`, qui regarde la
carte, pas le joueur. La Voyante tuée restait appelée toute la nuit, et le
compteur la cherchait. Corrigé par `hasAliveRole`, appliqué aux neuf rôles à
pouvoir. Les Loups-Garous restent dans la séquence : la nuit tombe quand même.

**Le compteur se figeait sans un mot.** Poser six blasons sans Loup-Garou, puis
confirmer : `createGame` refusait, l'exception mourait dans jsdom, et l'écran
restait sur le dernier blason. Rien n'était dit. Corrigé par `tableProblem`
(`src/core/deal.ts`), qui renvoie une phrase ou `null`, appelée avant
`createGame`. Le message part dans `.form-error`, rendu hors du panneau
`roleOpen` pour rester visible. Tant qu'il reste des places, aucune conclusion
n'est tirée : un Loup pourra encore être posé.

**La voix repartait à chaque tape.** Déjà corrigé au tour précédent, mais la
cause mérite d'être écrite : `renderNuit` appelait `announce()` à chaque rendu.
`state.spoken` porte la clé de la dernière annonce dite.

### Untested, à faire

Le jour n'est pas encore conduit jusqu'au second vote du Juge Bègue, la Servante
Dévouée n'a pas de place dans la séquence, le Marionnettiste n'apparaît pas, et
les grâces de l'Idiot du Village ne sont pas touchées.

## Les rôles sans chemin, et deux défauts d'interface

### Quatre rôles que personne ne pouvait jouer

La boîte contenait quatre rôles que l'interface ne surface jamais : leur carte
ne servait à rien. Marionnettiste, Idiot du Village, Bouc Émissaire, Servante
Dévouée. Ils sont branchés.

Le Marionnettiste et l'Idiot se lisent sur leurs drapeaux, `puppetLost` et
`idiotSpared`, et le jour le dit. Le Bouc se déclenche dans `resolveVote` : au
livret, une égalité ne donne pas de deuxième vote, c'est le Bouc qui se
sacrifie. Le vote se règle à main levée et le compteur ne note qu'un résultat,
donc un village partagé se note « Personne ». C'est ce cas, et non un bulletin,
qui déclenche le Bouc. L'interprétation est écrite dans le commentaire de
`resolveVote`.

La Servante Dévouée est une action de jour, avant la révélation du blason du
condamné. Le bouton n'apparaît que si le condamné a un pouvoir, comme
`servantTakeRole` l'exige.

### Deux défauts d'interface, attrapés en écrivant ces tests

**La Sorcière figeait la nuit.** Son bloc n'avait pas de garde `attente` : après
son passage, Guérir, Empoisonner et Passer restaient cliquables. Une seconde
tape relançait `schedule(AFTER_ACTION_MS)`, donc le minuteur de cinq secondes
repartait sans fin. Les autres étapes avaient la garde ; la Sorcière seule
manquait.

**Une annonce dite n'était pas vue.** `announce()` n'écrivait `state.message`
que sur l'accueil. Hors de l'accueil, ce n'était que parole : sur un téléphone
muet, le depouillement, la grâce de l'Idiot ou la marionnette ne se voyaient
pas. `render()` insère maintenant le message en tête de toute écran.

### La carte effective, pas la carte de départ

`hasAliveRole` regardait `p.role`. Une Servante Dévouée qui endosse un blason
garde `role === 'servante-devouee'`, donc son nouveau pouvoir n'était jamais
appelé. Elle regarde `p.effectiveRole` maintenant, comme `isWolf` le fait déjà
pour la victoire.

### Untested, à faire

Le Juge Bègue n'a pas de deuxième vote. Le Marionnettiste touché une seconde fois
par les Loups n'élimine pas. La Servante Dévouée n'est pas encore proposée quand
la victime vient des Loups.

## Balayage complet : six défauts de plus

Un balayage de toute la plage de joueurs, vingt graines par taille, avec des
invariants vérifiés à chaque pas (pas de doublon de nom, victime citée = joueur
existant et mort, pas de nom deux fois). Six défauts sont sortis.

### La nuit mentait sur ses morts

Le Marionnettiste prend le coup à sa marionnette et reste en jeu, mais son nom
partait quand même dans `nightVictims`. Le jour présentait un joueur vivant comme
mort. Et la Sorcière peut empoisonner la victime des Loups : une seule mort, mais
le nom deux fois. `resolveNight` déduplique maintenant et ne garde que les
vraiment tombés.

### Le Marionnettiste, deux confusions

Il gardait `cannotVote` : choqué, au livret il « peut communiquer par gestes et
voter ». Son vote lui reste.

Et sa marionnette le protégeait au vote. Elle ne prend que le coup des Loups, la
nuit : « s'il est désigné pendant le vote du village ... il est définitivement
éliminé », dès la première fois. `killPlayer` prend un drapeau `byVote`.

### La Servante ne pouvait pas devenir Louve

Le livret prévient qu'elle peut « récupérer un rôle à pouvoir ou un Loup-Garou ».
Le Loup n'a pas de pouvoir au sens du jeu, donc la branche manquait, côté moteur
et côté interface.

### La table pouvait se vider sans s'arrêter

Quand le dernier Loup et le dernier Villageois tombent la même nuit, plus
personne ne joue. `checkVictory` renvoyait `null`, la partie continuait sans
joueur. Elle déclare un match nul, `'egalite'`, avec sa ligne de fin.

### État mort

`day.tie`, `day.secondVote` et `day.servantTookRole` étaient écrits et lus
nulle part. Retirés. Un état que rien ne lit est un état qui ment.

### Ce qui reste hors modèle, et pourquoi

Le vote se règle à main levée et le compteur est le meneur : il tape le joueur
que le village condamne. Cette désignation directe a réglé deux des trois cas
difficiles. Le Bouc Émissaire et le partage d'égalité tiennent, parce que le
meneur déclare le partage au lieu de le recompter.

Reste la désignation du Bouc Émissaire « qui votera ou ne votera pas », pendant
la nuit : c'est une intention annoncée avant le vote, pas un résultat. Le modèle
n'a pas de place pour une intention nocturne, et aucune pièce d'interface n'a été
ajoutée pour habiller un pouvoir que le compteur ne peut pas jouer.

Le deuxième vote du Juge Bègue, lui, est branché : le compteur peut le demander
après le vote du village, et « un deuxième vote a lieu immédiatement et sans
débats », sans ex æquo.
