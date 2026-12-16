#!/usr/bin/env bash
# Build and release FilaShift to the Droplet with an atomic swap and instant rollback.
# Usage: ./deploy/release.sh            (build + deploy)
#        ./deploy/release.sh --rollback (swap back to the previous release)
# Env: SSH_KEY (default ~/.ssh/filashift_ops), HOST (defaults to the production domain)
set -euo pipefail
HOST="${HOST:-root@filashift.com}"; KEY="${SSH_KEY:-$HOME/.ssh/filashift_ops}"
SSH="ssh -i $KEY -o StrictHostKeyChecking=accept-new"
cd "$(dirname "$0")/.."
if [[ "${1:-}" == "--rollback" ]]; then
  $SSH "$HOST" 'set -e; cd /var/www; exec 9>/var/lock/filashift-release.lock; flock -x 9; [ -d plateshift.old ] || { echo "no previous release"; exit 1; }; mv plateshift plateshift.tmp; mv plateshift.old plateshift; mv plateshift.tmp plateshift.old'
  echo "Rolled back."; exit 0
fi
[[ -z "$(git status --porcelain --untracked-files=normal)" ]] || { echo "Commit or remove pending changes before releasing." >&2; exit 1; }
REV=$(git rev-parse --verify HEAD)
PREVIOUS=$($SSH "$HOST" 'cat /var/www/plateshift/release-commit.txt')
[[ "$PREVIOUS" =~ ^[0-9a-f]{40}$ ]] && git merge-base --is-ancestor "$PREVIOUS" "$REV" || {
  echo "Live revision is not an ancestor of this candidate. Fetch and integrate it first." >&2; exit 1;
}
python3 scripts/release-attribution.py verify "$REV"
# Release ID: every release carries a new package.json version (X.Y.Z) and gets tag vX.Y.Z.
# Patch for fixes, content, profiles and tooling; minor for new features; major only on David's/PM's call.
VERSION=$(node -p 'require("./package.json").version')
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "package.json version must be X.Y.Z (got $VERSION)." >&2; exit 1; }
MAJOR=$(sed -n 's/^export const MAJOR_RELEASE = "\(.*\)";/\1/p' client/src/lib/release.ts)
[[ "${VERSION%.*}" == "$MAJOR" ]] || { echo "MAJOR_RELEASE $MAJOR does not match version $VERSION." >&2; exit 1; }
git fetch -q --tags droplet 2>/dev/null || true
if TAGREV=$(git rev-parse -q --verify "refs/tags/v$VERSION^{commit}"); then
  [[ "$TAGREV" == "$REV" ]] || { echo "v$VERSION was already released at ${TAGREV:0:7}. Bump package.json (npm version patch|minor --no-git-tag-version)." >&2; exit 1; }
else
  LATEST=$(git tag -l 'v[0-9]*.[0-9]*.[0-9]*' | sed 's/^v//' | sort -V | tail -1)
  [[ -z "$LATEST" || "$(printf '%s\n%s\n' "$LATEST" "$VERSION" | sort -V | tail -1)" == "$VERSION" ]] || { echo "Version $VERSION is lower than released v$LATEST." >&2; exit 1; }
fi
node scripts/check-release-notes.mjs
npx tsc --noEmit -p .
export TEST_SLICE_ENGINE_DIR="$PWD/wasm/orca-slice/.build/out"
bash scripts/fetch-test-slice-engine.sh "$TEST_SLICE_ENGINE_DIR"
npx tsx scripts/check-test-slice-resolve.ts
DESTS= TOL=0.02 npx tsx scripts/check-test-slice.ts
VITE_RELEASE_SHA="$REV" VITE_APP_VERSION="$VERSION" npm run build
node scripts/stage-test-slice-engine.mjs
node scripts/check-test-slice-ui.mjs
mkdir -p dist/public/downloads
git archive --format=tar.gz --prefix="filashift-$REV/" -o "dist/public/downloads/filashift-$REV.tar.gz" "$REV"
[[ "$(gzip -dc "dist/public/downloads/filashift-$REV.tar.gz" | { git get-tar-commit-id; cat >/dev/null; })" == "$REV" ]]
node scripts/prerender.mjs
node scripts/check-localized-assets.mjs
node scripts/check-us-english.mjs
bash scripts/test-slice-classification.sh
python3 scripts/test-tested-catalog.py
python3 scripts/check-filament-library.py "${ORCA_SRC:-$HOME/slicers/orca-src-254}/resources/profiles" "${BAMBU_SRC:-$HOME/slicers/bambu-src-65}/resources/profiles" "${WONDER_ROOT:-$HOME/slicers/wonder-src}/resources/profiles"
npx tsx scripts/test-filament-review.ts
npx --no-install tsx scripts/test-flash-studio-export.ts
npx --no-install tsx scripts/test-qidi-shrink.ts
python3 scripts/test-bambu-machine-gcode.py
python3 scripts/test-filament-include.py
python3 scripts/test-check-gcode.py
npx --no-install tsx scripts/test-bambu-multinozzle-flush.ts
npx --no-install tsx scripts/check-ready-checks.ts
npx --no-install tsx scripts/check-source-estimate.ts
npx --no-install tsx scripts/check-color-plan.ts
npx --no-install tsx scripts/check-prime-tower-diff.ts
node scripts/check-filament-review-ui.mjs "${TD:-$HOME/td}/x1c_paint.3mf" "${TD:-$HOME/td}/ad5x_project.3mf"
node scripts/check-bed-fit-preview.mjs "${TD:-$HOME/td}/x1c_paint.3mf"
node scripts/check-slicer-first.mjs
node scripts/check-elegoo-store.mjs
node scripts/check-flashforge-store.mjs
node scripts/check-polymaker-store.mjs
node scripts/check-json-links.mjs
node scripts/check-filament-fit.mjs
node scripts/check-printers-search.mjs
node scripts/check-qidi-flashprint-faq.mjs
node scripts/check-slicer-error-faq.mjs
node scripts/check-completion-scope.mjs
node scripts/check-file-filament-preview.mjs
node scripts/check-download-summary.mjs
node scripts/check-ready-checks-ui.mjs
node scripts/check-source-estimate-ui.mjs
node scripts/check-color-plan-ui.mjs
node scripts/check-flashforge-guide-demo.mjs
node scripts/check-bulk-pack-total.mjs
node scripts/check-parts-links.mjs
node scripts/check-picker-units.mjs
node scripts/check-profile-display-names.mjs
node scripts/check-search-ranking.mjs
node scripts/check-load-list.mjs
# Badge fixture (Project Files qa/fixtures/badge_2plates.3mf); a SKIP means missing copy coverage and fails the release.
PLATE_OUT=$(BADGE="${BADGE:-$HOME/td/badge_2plates.3mf}" npx tsx scripts/check-plate-select.ts); echo "$PLATE_OUT"
if grep -q "SKIP" <<<"$PLATE_OUT"; then echo "FAIL check-plate-select skipped badge coverage" >&2; exit 1; fi
npx tsx scripts/check-affiliate-links.ts
npx tsx scripts/check-plate-journey.ts
TD="${TD:-$HOME/td}" PRUSA_FIXTURE="${PRUSA_FIXTURE:-${TD:-$HOME/td}/prusa_synth.3mf}" node scripts/check-parts-guide.mjs
# Always validate this candidate, never a BASE override pointing at the old site.
BASE= node scripts/check-converter-width.mjs
BASE= node scripts/check-evidence.mjs
BASE= node scripts/check-header-theme.mjs
BASE= node scripts/check-version-notes.mjs
BASE= node scripts/check-wondermaker-finder.mjs
BASE= node scripts/check-zr-pla-label.mjs
BASE= node scripts/check-csp.mjs
BASE= node scripts/check-filament-extras.mjs
BASE= node scripts/check-content-pages.mjs
BASE= node scripts/check-seo-locales.mjs
node scripts/check-parts-seo.mjs
python3 scripts/test-printer-request.py
python3 scripts/test-business-inquiry.py
node scripts/check-business-ui.mjs
BASE= node scripts/check-batch-preview.mjs
npx tsx scripts/check-big-models.ts
node scripts/check-i18n-gaps.mjs --static
BASE= npm run test:release:mobile-en:shortcuts
BASE= npm run test:release:mobile-es:shortcuts
BASE= npm run test:release:mobile-es
rm -rf dist/public/data
# Shipped in the same atomic directory swap as the site, including on rollback.
printf '%s\n' "$REV" > dist/public/release-commit.txt
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
(cd dist/public && zip -qr "$TMP/site.zip" .)
UPLOAD=$($SSH "$HOST" 'mktemp /tmp/filashift-release.XXXXXXXX')
[[ "$UPLOAD" =~ ^/tmp/filashift-release\.[a-zA-Z0-9]+$ ]]
scp -i "$KEY" -q "$TMP/site.zip" "$HOST:$UPLOAD"
$SSH "$HOST" bash -s -- "$PREVIOUS" "$UPLOAD" <<'SWAP'
set -eu
cd /var/www
exec 9>/var/lock/filashift-release.lock
flock -x 9
trap 'rm -f "$2"' EXIT
[[ "$(cat plateshift/release-commit.txt)" == "$1" ]] || { echo "Production changed during validation; stopping." >&2; exit 1; }
rm -rf plateshift.new; mkdir plateshift.new; unzip -q "$2" -d plateshift.new
chown -R caddy:caddy plateshift.new; rm -rf plateshift.old
mv plateshift plateshift.old; mv plateshift.new plateshift
SWAP
for u in https://filashift.com/ https://filashift.com/faq https://filashift.com/guides/3mf-to-stl https://filashift.com/es/ https://filashift.com/de/guides/3mf-to-stl https://filashift.com/fr/faq https://filashift.com/sitemap.xml https://filashift.com/profiles/index.json https://filashift.com/fonts/fonts.css; do
  c=$(curl -s -o /dev/null -w '%{http_code}' "$u"); echo "$u $c"; [[ $c == 200 ]] || { echo "CHECK FAILED - run --rollback"; exit 1; }
done
curl -s https://filashift.com/ | grep -q "v$VERSION" || { echo "CHECK FAILED - live header does not show v$VERSION; run --rollback"; exit 1; }
$SSH "$HOST" "printf 'release %s v%s %s\n' '$REV' '$VERSION' \"\$(date -u +%FT%TZ)\" >> /var/log/filashift-releases.log"
# IndexNow (Bing etc.): only after a passing smoke test, and never fatal; it logs the HTTP status.
# Only pages that changed since the previous release (now plateshift.old) are sent; see scripts/indexnow.mjs.
mkdir -p "$TMP/prev"
$SSH "$HOST" 'cd /var/www/plateshift.old && find . \( -name index.html -o -name sitemap.xml \) -print0 | tar czf - --null -T -' 2>/dev/null | tar xzf - -C "$TMP/prev" 2>/dev/null || echo "IndexNow: previous release not readable; sending every sitemap URL"
INDEXNOW=$(node scripts/indexnow.mjs --prev "$TMP/prev" 2>&1 || echo "IndexNow: ping failed (non-fatal)")
echo "$INDEXNOW"
INDEXNOW_LAST=$(printf '%s\n' "$INDEXNOW" | tail -1 | tr -cd '[:print:]' | cut -c1-160)
printf '%s\n' "$(date -u +%FT%TZ) v$VERSION $INDEXNOW_LAST" | $SSH "$HOST" 'cat >> /var/log/filashift-releases.log' || true
if ! git rev-parse -q --verify "refs/tags/v$VERSION" >/dev/null; then
  GIT_COMMITTER_NAME="${GIT_COMMITTER_NAME:-David Jackson}" GIT_COMMITTER_EMAIL="${GIT_COMMITTER_EMAIL:-dgjackson05@gmail.com}" \
    git tag -a "v$VERSION" "$REV" -m "FilaShift $VERSION: $(git log -1 --format=%s "$REV")"
fi
git push -q droplet "v$VERSION" || echo "Tag push to droplet failed; push v$VERSION by hand."
git push -q github "v$VERSION" 2>/dev/null || echo "Tag push to github failed; push v$VERSION by hand."
echo "Released $REV as v$VERSION."
