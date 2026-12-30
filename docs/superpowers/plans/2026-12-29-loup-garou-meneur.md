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
- Les joueurs rentrent leur rôle a la main, avec le stock de la boîte qui se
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
   en pose un nouveau : l'etape ne démarrait jamais. Cupidon etait bloque.
   Le champ `locked` de `renderNuit` gele les commandes sans masquer le
   resultat deja affiche.
2. **Les amoureux deja choisis n'etaient pas marques.** La grille passait
   aucun `selected`, donc le joueur ne travait pas sa selection et un test
   automatique reprenait toujours le meme joueur.

Les sauvegardes anciennes sont normalisees a la lecture : `normalize()` de
`src/storage.ts` complete `centerBlasons` quand il manque.

Un test d'integration relit les repliques a l'ecran et verifie qu'elles
passent dans l'ordre du livret. Une etape peut manquer quand son pouvoir est
deja pris : le Comedien peut incarner le blason du Singe Savant, qui ne se
reveille donc pas. C'est la regle, pas un bug.

179 tests, sept fichiers.
