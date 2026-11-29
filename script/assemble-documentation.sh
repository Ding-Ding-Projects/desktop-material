#!/usr/bin/env bash
set -euo pipefail
mkdir -p _site
cp -r site/* _site/
rm -f _site/docs-template.html _site/md-links.lua _site/docs-search.html
mkdir -p _site/docs/assets
cp -R docs/assets/. _site/docs/assets/
while IFS= read -r -d '' collection; do
  mkdir -p "_site/$(dirname "$collection")"
  cp "$collection" "_site/$collection"
done < <(find docs tui/docs -type f -name '*.postman_collection.json' -print0)
# Publish the exact inventory linked by the complete wiki snapshot.
mkdir -p _site/docs/wiki/published
cp docs/wiki/published/source-inventory.json _site/docs/wiki/published/
cmp docs/wiki/published/source-inventory.json _site/docs/wiki/published/source-inventory.json
# Wiki articles also embed reviewed captures stored with verification
# records. Publish those images at their existing relative routes.
while IFS= read -r -d '' image; do
  mkdir -p "_site/$(dirname "$image")"
  cp "$image" "_site/$image"
done < <(find docs/verification -type f \( -iname '*.png' -o \
  -iname '*.jpg' -o -iname '*.jpeg' -o -iname '*.svg' -o \
  -iname '*.gif' -o -iname '*.webp' -o -iname '*.avif' \) -print0)
cp site/docs-search.html _site/docs/search.html
# Every page's og:image points at /assets/social-preview.png. The
# image was never published there, so link previews fetched a 404.
# Publish it and prove the served bytes are the committed preview.
mkdir -p _site/assets
cp docs/assets/social-preview.png _site/assets/social-preview.png
cmp docs/assets/social-preview.png social-preview.png
cmp docs/assets/social-preview.png _site/assets/social-preview.png

set -euo pipefail
shopt -s globstar nullglob
for src in docs/**/*.md; do
  rel="${src#docs/}"
  case "$(basename "$src")" in
    README.md) out="_site/docs/$(dirname "$rel")/index.html" ;;
    *) out="_site/docs/${rel%.md}.html" ;;
  esac
  out="${out/\/.\///}"
  mkdir -p "$(dirname "$out")"
  depth="$(dirname "$rel" | tr -cd '/' | wc -c)"
  if [ "$(dirname "$rel")" = "." ]; then
    docsroot=""
  else
    docsroot="$(printf '../%.0s' $(seq 0 "$depth"))"
  fi
  title="$(sed -n 's/^# //p' "$src" | head -1)"
  [ -n "$title" ] || title="$(basename "${src%.md}")"
  pandoc "$src" \
    --from gfm \
    --to html5 \
    --standalone \
    --template site/docs-template.html \
    --lua-filter site/md-links.lua \
    --metadata pagetitle="$title" \
    --variable docsroot="$docsroot" \
    --variable pageurl="https://ding-ding-projects.github.io/desktop-material/${out#_site/}" \
    --output "$out"
done
# Root-level project documents referenced from docs/ (ROADMAP,
# HANDOFF, …). The site homepage stays site/index.html, so the
# repository README renders as README.html rather than index.html.
for src in *.md; do
  pandoc "$src" \
    --from gfm \
    --to html5 \
    --standalone \
    --template site/docs-template.html \
    --lua-filter site/md-links.lua \
    --metadata pagetitle="${src%.md}" \
    --variable docsroot="docs/" \
    --variable pageurl="https://ding-ding-projects.github.io/desktop-material/${src%.md}.html" \
    --output "_site/${src%.md}.html"
done
test -f _site/docs/index.html

set -euo pipefail
pandoc docs/README.md \
  --from gfm \
  --to html5 \
  --standalone \
  --template site/docs-template.html \
  --lua-filter site/md-links.lua \
  --metadata pagetitle="Desktop Material documentation" \
  --variable docsroot="" \
  --variable pageurl="https://ding-ding-projects.github.io/desktop-material/docs/README.html" \
  --output _site/docs/README.html
revision="$(git rev-parse HEAD)"
updated="$(git show -s --format=%cI "$revision")"
sed "s|<!-- documentation-build -->|<p class='documentation-build'><span data-i18n='sourceRevision'>Source revision</span> <code>$revision</code> · <span data-i18n='sourceUpdated'>Updated</span> <time datetime='$updated'>$updated</time></p>|" docs/index.html > _site/docs/index.html
mkdir -p _site/docs/assets/site
cp -R docs/assets/site/. _site/docs/assets/site/
test -f _site/docs/README.html
test -f _site/docs/assets/site/docs-hub.js
grep -q 'docs-hub-catalog.js' _site/docs/index.html
# Both /docs/index.html and /docs/search.html resolve the shared
# regex runner and worker relatively from /docs/, so publishing one
# surface without them would ship a search box that fails closed.
test -f _site/docs/assets/site/docs-regex-job.js
test -f _site/docs/assets/site/docs-hub-regex-worker.js
# The per-screenshot documentation pages live outside the Markdown
# tree, so the pandoc pass never sees them. Without this copy
# /docs/screenshots/ and every page under it 404 while still being
# linked from the gallery, which is worse than not shipping them.
if [ -d docs/screenshots ]; then
  mkdir -p _site/docs/screenshots
  cp -R docs/screenshots/. _site/docs/screenshots/
  test -f _site/docs/screenshots/index.html
  test -f _site/docs/screenshots/screenshot-docs.css
  # Prove the gallery module and its strings actually shipped, since
  # a page without them renders every control as a dead placeholder.
  test -f _site/docs/assets/site/docs-screenshot-gallery.js
  test -f _site/docs/assets/site/docs-screenshot-strings.js
fi
