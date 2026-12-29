#!/usr/bin/env bash
# Publie dist/ sur la branche gh-pages, puis active GitHub Pages en mode legacy.
# Le jeton GitHub n'a pas le scope « workflow », on évite donc Actions.
set -euo pipefail

cd "$(dirname "$0")/.."

REPO="${GITHUB_REPOSITORY:-Blackbol/loup-garou-meneur}"
BRANCH="gh-pages"

npm run build

TMP="$(mktemp -d)"
cleanup() {
  git worktree remove --force "$TMP" 2>/dev/null || true
  rm -rf "$TMP"
}
trap cleanup EXIT

# Branche orpheline : rien de l'historique de main, uniquement les fichiers publiés.
if git show-ref --verify --quiet "refs/heads/$BRANCH"; then
  git worktree add "$TMP" "$BRANCH"
else
  git worktree add --orphan -B "$BRANCH" "$TMP"
fi

# On vide l'arbre avant de copier, pour supprimer les fichiers disparus.
find "$TMP" -mindepth 1 -maxdepth 1 -not -name '.git' -exec rm -rf {} +
cp -r dist/. "$TMP"/
touch "$TMP/.nojekyll"

git -C "$TMP" add -A
# Pas de sortie anticipée : la branche locale peut être en avance sur le
# distant même sans nouveau commit (publication précédente non poussée).
if git -C "$TMP" diff --cached --quiet; then
  echo "Aucun changement de contenu, on pousse quand même l'état local."
else
  git -C "$TMP" \
    -c user.name="${GIT_AUTHOR_NAME:-Blackbol}" \
    -c user.email="${GIT_AUTHOR_EMAIL:-Alexlimongi30@gmail.com}" \
    commit -q -m "build: publication du site"
fi

git -c credential.helper= \
  -c "credential.helper=!/bin/sh -c \"echo username=x-access-token; echo password=\$GH_TOKEN\"" \
  push -f origin "$BRANCH"

echo "Publié sur https://blackbol.github.io/loup-garou-meneur/"