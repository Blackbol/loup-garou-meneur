# Les Loups-Garous de Thiercelieux — meneur virtuel

Assistant de partie pour le jeu de société d'Asmodee. Un seul téléphone fait
fonction de meneur : il annonce les phases à voix haute, distribue les blasons
de main en main et garde les rôles secrets.

**Site en ligne :** https://blackbol.github.io/loup-garou-meneur/

## Utilisation

1. Ouvrez le site sur un téléphone.
2. Entrez le nombre de joueurs puis leur prénom.
3. Passez le téléphone de joueur en joueur. Chacun appuie sur le bouton, lit
   son blason, puis masque l'écran avant de le passer au suivant.
4. Le téléphone revient au meneur, qui anime la nuit puis le jour.

L'écran de révélation est masqué entre chaque joueur : personne ne peut lire
l'écran du voisin, et aucun rôle ne transite par un serveur.

## Règles couvertes

Source : livret officiel de l'**Édition Spéciale 25 ans** (© 2026 Asmodee),
20 pages. Le catalogue compte 17 personnages : 2 dans le camp des loups et
15 Villageois, dont 8 Simple Villageois.

- Répartition des blasons d'après le tableau du livret, de 8 à 18 joueurs hors
  meneur, avec 2 à 5 Loups-Garous.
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

### Vite, TypeScript, Vitest

Build statique rapide, typage strict (`noUncheckedIndexedAccess`,
`exactOptionalPropertyTypes`), et tests sur la logique de jeu seule.
Aucune dépendance d'exécution : le bundle tient en 37 Ko precachés.

### Logique pure, interface séparée

`src/core/` ne touche pas le DOM. `nightSteps`, `resolveNight`, `resolveVote`
et `checkVictory` sont des fonctions pures, testées à 63 cas. `src/ui/` affiche
sans connaître les règles. Une extension de rôle ajoute une entrée dans
`src/core/roles.ts` sans toucher au reste.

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
npm test         # 63 tests
npm run build    # typecheck + build + precache PWA
npm run deploy   # publication sur gh-pages
```

## Structure

```
src/core/     types, rôles, répartition, moteur, narration
src/ui/       écrans
src/speech.ts lecture à voix haute
src/storage.ts persistance locale
test/         tests Vitest
scripts/      icônes et publication
```