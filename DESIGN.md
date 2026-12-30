# DESIGN.md — Compteur Loup-Garou

Ce fichier décrit le système visuel tel qu'il existe dans `src/styles.css`
(564 lignes). Il est lu par les commandes d'`impeccable` qui demandent le
contexte du projet : `live`, `generate`, `critique`, `document`.

## Le principe

La partie se joue à la lumière basse, téléphone de main en main, dans le noir
d'une cave ou d'un salon. L'écran n'est pas un décor : il est la seule lampe
de la table. Tout découle de là.

D'où un thème nuit unique, sans bascule claire. Une bascule obligerait chaque
joueur à régler son téléphone avant de voir son rôle — un pas de plus là où
il faut zéro pas.

## Palette

Les surfaces montent par plans empilés, jamais par ombres seules.

| Token | Valeur | Rôle |
| --- | --- | --- |
| `--bg` | `#0a0c11` | fond de la page |
| `--bg-raised` | `#121620` | bandeau, zones attachées |
| `--card` | `#161b26` | carte standard |
| `--card-hi` | `#1d2431` | carte active, toucher |
| `--border` | `#2a3342` | bord discret |
| `--border-hi` | `#3b475a` | bord d'un contrôle focalisé |

Le texte est teinté depuis sa propre surface, jamais gris neutre. Une copie
secondaire posée sur un panneau coloré garde sa teinte au lieu de devenir
grise ; c'est ce qui rend les blasons lisibles sans les éclaircir.

| Token | Valeur | Rôle |
| --- | --- | --- |
| `--fg` | `#ece8dc` | texte principal, blanc cassé |
| `--fg-muted` | `#a8a597` | copie secondaire |
| `--fg-faint` | `#7d7a6e` | indications, libellés de champ |

Trois accents, chacun avec son encre et sa surface, pour que le rôle annoncé
se lise d'un coup d'œil :

- `--accent` `#d2453f` — le sang, à l'arrivée du loup. Action principale,
  danger, vote.
- `--gold` `#e3b341` — le blason, ce qui est révélé.
- `--moon` `#7fa8d4` — la nuit, le veille, ce qui attend.

## Typographie

Une seule pile : `ui-sans-serif, system-ui`, la police du système. Pas de
webfont. Sur un téléphone passé de main en main dans une cave, chaque octet
de police téléchargée est une seconde d'attente pour un joueur qui attend
son rôle.

Trois échelles fluides portent la hiérarchie, bornées par `clamp` :

- titre `clamp(1.75rem, 8vw, 2.5rem)`
- titre de section `clamp(1.5rem, 6vw, 2rem)`
- titre de carte `clamp(1.15rem, 5vw, 1.5rem)`

Le reste est en `rem` fixe, de `0.8rem` à `1.05rem`. Le corps ne descend
jamais sous `16px` : sous ce seuil, iOS zoome sur les champs de saisie.

## Forme et profondeur

`--radius: 14px` pour les cartes, `--radius-sm: 9px` pour les contrôles.
Deux ombres seulement, `--shadow-rest` et `--shadow-lift` : le levage marque
l'élément que le meneur peut toucher.

## Le geste

`--tap: 46px` est le minimum de touche. C'est la mesure la plus importante
du fichier : la main qui tient le téléphone est souvent froide, parfois
gantée.

Une seule animation dans tout le produit :

```css
animation: reveal-unseal 420ms cubic-bezier(0.16, 1, 0.3, 1) both;
```

Elle ouvre la carte du rôle. C'est le seul moment où l'écran doit bouger,
parce que c'est le seul où le joueur découvre son identité. Rien d'autre
n'anime : chaque animation supplémentaire coûterait des secondes à un joueur
qui attend son tour.

## Composants

`.screen` porte chaque état (`accueil`, `noms`, `role`, `nuit`, `jour`,
`fin`). `.announce` est la réplique entendue, affichée en tête de chaque écran
pour qu'elle reste visible après le délai. `.veil` + `.modal` sont la
confirmation qui garde toute action. `.vote-pick` est la grille du vote à la
levée de main. `.role-card` et `.role-art` portent le blason.

## Ce qui a été refusé

- Pas de bascule clair ou sombre : voir plus haut.
- Pas de webfont : voir typographie.
- Pas d'illustration Asmodee : les blasons sont des SVG originaux générés par
  `scripts/gen-roles.mjs`, parce que redistribuer des œuvres protégées est un
  problème de droits, pas de goût.