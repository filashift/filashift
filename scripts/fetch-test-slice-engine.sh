#!/usr/bin/env bash
# Fetch the test-slice engine named in wasm/orca-slice/manifest.json from its GitHub pre-release and verify
# every file's SHA-256. Any missing file or hash mismatch exits non-zero (release.sh must fail, not skip).
#
#   bash scripts/fetch-test-slice-engine.sh [dest]      # default dest: wasm/orca-slice/.build/out
# SPDX-License-Identifier: AGPL-3.0-or-later
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MANIFEST="$ROOT/wasm/orca-slice/manifest.json"
DEST="${1:-$ROOT/wasm/orca-slice/.build/out}"
[[ -f "$MANIFEST" ]] || { echo "FAIL no $MANIFEST" >&2; exit 1; }
mkdir -p "$DEST"
python3 - "$MANIFEST" "$DEST" <<'PY'
import hashlib, json, os, sys, urllib.request
manifest, dest = sys.argv[1:]
m = json.load(open(manifest))
tag, repo = m.get("release"), m.get("repo", "filashift/filashift")
if not tag or not m.get("files"):
    sys.exit("FAIL manifest.json has no published engine yet (release/files empty)")
for f in m["files"]:
    path = os.path.join(dest, f["name"])
    ok = os.path.exists(path) and hashlib.sha256(open(path, "rb").read()).hexdigest() == f["sha256"]
    if not ok:
        url = f"https://github.com/{repo}/releases/download/{tag}/{f['name']}"
        with urllib.request.urlopen(url, timeout=300) as r, open(path + ".part", "wb") as o:
            while chunk := r.read(1 << 20):
                o.write(chunk)
        os.replace(path + ".part", path)
    got = hashlib.sha256(open(path, "rb").read()).hexdigest()
    if got != f["sha256"] or os.path.getsize(path) != f["size"]:
        os.remove(path)
        sys.exit(f"FAIL {f['name']}: sha256 {got} != manifest {f['sha256']}")
    print(f"ok   {f['name']} {f['sha256'][:16]} {os.path.getsize(path)} bytes")
print(f"engine OrcaSlicer {m['orcaslicer']} from {tag} verified in {dest}")
PY
