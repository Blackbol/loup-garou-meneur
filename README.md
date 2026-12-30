# Compteur Loup-Garou

Compteur de jeu autonome pour **Les Loups-Garous de Thiercelieux** (Asmodee).
Le téléphone tient le rôle du meneur : il distribue les blasons en secret, mène
la nuit tout seul dans l'ordre du livret, annonce le village à voix haute et
déclare la victoire.

**Site en ligne :** https://blackbol.github.io/loup-garou-meneur/

Le nom du dépôt garde l'ancienne adresse `loup-garou-meneur` pour que le lien
publié continue de fonctionner. Le produit, lui, s'appelle **Compteur
Loup-Garou**.

## Ce que font les joueurs

Deux interventions, ni plus :

1. **Voir son blason.** Le téléphone circule de joueur en joueur. Chacun appuie
   sur le bouton, lit son rôle, masque l'écran, puis le passe au suivant.
2. **Voter.** Le téléphone revient au village, qui désigne qui sort.

Tout le reste est tenu par le compteur : la séquence nocturne, la victime des
Loups-Garous, la potion de la Sorcière, la riposte du Colosse, les morts de
l'aube, le compte des voix et la victoire.

Un second mode existe — « un meneur, pas à pas » — pour une partie réelle animée
par un humain : le téléphone affiche alors chaque étape et laisse le meneur
choisir la victime, les potions et la riposte.

## Règles couvertes

Source : livret officiel de l'**Édition Spéciale 25 ans** (© 2026 Asmodee),
20 pages. Le catalogue compte 17 personnages : 2 dans le camp des loups et
15 Villageois, dont 8 Simple Villageois.

- **De 3 à 28 joueurs**, jusqu'au nombre de blasons de la boîte : 5 Loups-Garous,
  1 Puissante Mère des Loups, 14 personnages uniques, 8 Simples Villageois.
- Répartition d'après le tableau du livret. Les onze lignes imprimées, de 8 à
  18 joueurs, se lisent toutes comme `ceil((n − 1) / 3,5)` borné à cinq loups ;
  la même formule prolonge la distribution au-delà de la table.
- La Puissante Mère des Loups n'est distribuée que si le village reste
  majoritaire derrière elle, ce qui exclut les petites parties.
- Ordre d'appel nocturne officiel : Cupidon, Colosse, Montreur d'Ours et Juge
  Bègue en première nuit, puis Comédien, Singe Savant, Voyante, Loups-Garous,
  Puissante Mère des Loups (deux premières nuits seulement) et Sorcière.
- Riposte du Colosse, grognement du Montreur d'Ours, potions de la Sorcière,
  perte de pouvoir de la Puissante Mère.
- Jour : victimes, conseil, vote, égalité, Bouc Émissaire, grâce de l'Idiot du
  Village, Servante Dévouée.
- Victoire des Villageois, des Loups-Garous, et cas particulier des amoureux
  de camps opposés.

## Choix techniques

### Pas de serveur

Les blasons ne quittent jamais le téléphone. Un backend imposerait de confiance
en un tiers pour un jeu dont tout l'intérêt tient au secret, et paierait un
coût d'exploitation pour rien. Tout tient dans `localStorage`, et le site se
publie en statique sur GitHub Pages.

### Le compteur décide, la graine le rappelle

En mode autonome, les décisions nocturnes sont tirées avec une graine dérivée
du nombre de joueurs et du numéro de nuit. La même partie, la même graine,
donne la même nuit : le déroulé se relit. Le tirage exclut toujours les
membres du camp des loups comme victime, et la Sorcière ne verse sa potion
que la première nuit, sinon la partie ne finit jamais.

### Vite, TypeScript, Vitest

Build statique rapide, typage strict (`noUncheckedIndexedAccess`,
`exactOptionalPropertyTypes`), et tests sur la logique de jeu seule.
Aucune dépendance d'exécution : le bundle tient en 40 Ko precachés.

### Logique pure, interface séparée

`src/core/` ne touche pas le DOM. `dealRoles`, `nightSteps`, `resolveNight`,
`autoNight`, `resolveVote` et `checkVictory` sont des fonctions pures.
`src/ui/` affiche sans connaître les règles. Une extension de rôle ajoute une
entrée dans `src/core/roles.ts` sans toucher au reste.

### Saisie stricte du nombre de joueurs

Le champ ne retombe plus sur sa valeur par défaut : la saisie vit dans l'état
et survit aux rendus. Une valeur illisible (`abc`, `1.5`, `9,5`, `1e3`, vide)
est rejetée par une lecture régulière stricte, avec un message visible au lieu d'un
rejet silencieux. C'est la correction du bug « le nombre revient à 9 ».

### Voix native

L'API `speechSynthesis` du navigateur, en `fr-FR`. Gratuite, hors ligne, et
sans service tiers. Les annonces restent affichées à l'écran quand le
navigateur ne sait pas parler.

### PWA

`vite-plugin-pwa` précache l'application. Une partie peut donc se dérouler
dans une zone sans réseau, après un premier chargement.

### Déploiement sur `gh-pages`

Le jeton GitHub utilisé ici n'a pas le scope `workflow`, donc aucun fichier
`.github/workflows/` ne peut être poussé. `scripts/deploy.sh` construit le
site et le publie sur une branche orpheline `gh-pages`, que GitHub Pages sert
en mode legacy. Le script pousse même quand le contenu n'a pas changé, car la
branche locale peut être en avance sur le distant après une publication
précédente non poussée.

## Développement

```bash
npm install
npm run dev      # serveur local
npm test         # 108 tests
npm run build    # typecheck + build + precache PWA
npm run deploy   # publication sur gh-pages
```

## Structure

```
src/core/     types, rôles, répartition, moteur, nuit autonome, narration
src/ui/       écrans
src/speech.ts lecture à voix haute
src/storage.ts persistance locale
test/         tests Vitest (dont jsdom pour les écrans)
scripts/      icônes et publication
```