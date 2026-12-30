#!/bin/sh
# Builds the site and publishes it to the gh-pages branch, which GitHub serves.
set -e
cd "$(dirname "$0")/.."
npm run build
remote=$(git remote get-url origin)
site=$(mktemp -d)
cp -R dist/. "$site"
touch "$site/.nojekyll"
cd "$site"
git init -q -b gh-pages
git add -A
git commit -qm "Publish site"
git push -qf "$remote" gh-pages
rm -rf "$site"
echo "Published. GitHub takes a minute or so to show it."
