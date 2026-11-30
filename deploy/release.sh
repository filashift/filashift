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
npx tsc --noEmit -p .
VITE_RELEASE_SHA="$REV" npm run build
mkdir -p dist/public/downloads
git archive --format=tar.gz --prefix="filashift-$REV/" -o "dist/public/downloads/filashift-$REV.tar.gz" "$REV"
[[ "$(gzip -dc "dist/public/downloads/filashift-$REV.tar.gz" | { git get-tar-commit-id; cat >/dev/null; })" == "$REV" ]]
node scripts/prerender.mjs
node scripts/check-us-english.mjs
bash scripts/test-slice-classification.sh
python3 scripts/test-tested-catalog.py
npx tsx scripts/test-filament-review.ts
npx --no-install tsx scripts/test-flash-studio-export.ts
npx --no-install tsx scripts/test-qidi-shrink.ts
python3 scripts/test-bambu-machine-gcode.py
python3 scripts/test-filament-include.py
python3 scripts/test-check-gcode.py
npx --no-install tsx scripts/test-bambu-multinozzle-flush.ts
node scripts/check-filament-review-ui.mjs "${TD:-$HOME/td}/x1c_paint.3mf" "${TD:-$HOME/td}/ad5x_project.3mf"
node scripts/check-bed-fit-preview.mjs "${TD:-$HOME/td}/x1c_paint.3mf"
node scripts/check-slicer-first.mjs
node scripts/check-elegoo-store.mjs
node scripts/check-flashforge-store.mjs
node scripts/check-filament-fit.mjs
node scripts/check-printers-search.mjs
node scripts/check-qidi-flashprint-faq.mjs
node scripts/check-slicer-error-faq.mjs
node scripts/check-completion-scope.mjs
node scripts/check-file-filament-preview.mjs
node scripts/check-download-summary.mjs
node scripts/check-flashforge-guide-demo.mjs
node scripts/check-bulk-pack-total.mjs
# Always validate this candidate, never a BASE override pointing at the old site.
BASE= node scripts/check-converter-width.mjs
BASE= node scripts/check-evidence.mjs
BASE= node scripts/check-header-theme.mjs
BASE= node scripts/check-wondermaker-finder.mjs
BASE= node scripts/check-zr-pla-label.mjs
BASE= node scripts/check-csp.mjs
BASE= node scripts/check-filament-extras.mjs
BASE= node scripts/check-content-pages.mjs
BASE= node scripts/check-seo-locales.mjs
python3 scripts/test-printer-request.py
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
$SSH "$HOST" "printf 'release %s %s\n' '$REV' \"\$(date -u +%FT%TZ)\" >> /var/log/filashift-releases.log"
# IndexNow (Bing etc.): only after a passing smoke test, and never fatal; it logs the HTTP status.
node scripts/indexnow.mjs || echo "IndexNow: ping failed (non-fatal)"
echo "Released $REV."
