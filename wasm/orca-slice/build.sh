#!/usr/bin/env bash
# Build FilaShift's test-slice engine: OrcaSlicer 2.5.4 libslic3r -> WebAssembly (single-threaded).
#
#   bash wasm/orca-slice/build.sh            # -> wasm/orca-slice/.build/out/fs-orca-slice.{mjs,wasm,data}
#
# Everything is pinned below. CI (.github/workflows/orca-slice.yml) runs this inside the
# emscripten/emsdk 6.0.10 image pinned by digest; locally it bootstraps emsdk 6.0.10 itself.
# Needs ~8 GB RAM, ~15 GB disk and a few hours for the first dependency build.
# SPDX-License-Identifier: AGPL-3.0-or-later
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck disable=SC1091
source "$HERE/pins.env"
WORK="${WORK:-$HERE/.build}"
NPROC="${NPROC:-4}"
OW="$WORK/orcaslicer-wasm"
mkdir -p "$WORK"

# 1) Build recipe (toolchain, dependency scripts, CMake superbuild, WASM patch) at a pinned commit.
if [[ ! -d "$OW/.git" ]]; then
  git init -q "$OW"
  git -C "$OW" remote add origin "$OW_REPO"
fi
if [[ "$(git -C "$OW" rev-parse -q HEAD 2>/dev/null || true)" != "$OW_COMMIT" ]]; then
  git -C "$OW" fetch -q --depth 1 origin "$OW_COMMIT"
  git -C "$OW" checkout -q --force "$OW_COMMIT"
fi

# 2) OrcaSlicer at the pinned tag and commit, with the WASM patch.
if [[ ! -d "$OW/orca/.git" ]]; then
  rm -rf "$OW/orca"
  git clone -q --depth 1 --branch "$ORCA_TAG" "$ORCA_REPO" "$OW/orca"
fi
got="$(git -C "$OW/orca" rev-parse HEAD)"
[[ "$got" == "$ORCA_COMMIT" ]] || { echo "OrcaSlicer $ORCA_TAG is $got, expected $ORCA_COMMIT" >&2; exit 1; }
if ! git -C "$OW/orca" apply --reverse --check "$OW/patches/orca-wasm.patch" 2>/dev/null; then
  git -C "$OW/orca" apply "$OW/patches/orca-wasm.patch"
fi
for p in "$HERE"/patches/*.patch; do
  [[ -e "$p" ]] || continue
  git -C "$OW/orca" apply --reverse --check "$p" 2>/dev/null || git -C "$OW/orca" apply "$p"
done

# 3) Our entry point and CMake target.
cp "$HERE/fs_slice.cpp" "$OW/bridge/fs_slice.cpp"
cp "$HERE/fs_target.cmake" "$OW/wasm/fs_target.cmake"
grep -q 'fs_target.cmake' "$OW/wasm/CMakeLists.txt" || echo 'include(${CMAKE_CURRENT_LIST_DIR}/fs_target.cmake)' >> "$OW/wasm/CMakeLists.txt"

# 4) Toolchain + dependencies (cached in CI). In the emsdk image, reuse its emsdk.
if [[ -n "${EMSDK_IMAGE_ROOT:-}" && ! -e "$OW/toolchain/emsdk" ]]; then ln -s "$EMSDK_IMAGE_ROOT" "$OW/toolchain/emsdk"; fi
EMSDK_VERSION="$EMSDK_VERSION" bash "$OW/toolchain/bootstrap.sh"
if [[ ! -f "$OW/toolchain/install/.fs-deps-done" ]]; then
  NPROC="$NPROC" bash "$OW/toolchain/build-deps.sh" all
  NPROC="$NPROC" bash "$OW/toolchain/build-deps.sh" preflight-extras
  touch "$OW/toolchain/install/.fs-deps-done"
fi

# 5) Engine.
# shellcheck disable=SC1091
source "$OW/toolchain/env.sh"
cd "$OW"
emcmake cmake -S wasm -B build-fs -G Ninja -DCMAKE_BUILD_TYPE=Release -DBUILD_VARIANT=release -DORCA_WASM_THREADS=OFF
cmake --build build-fs --target fs_orca_slice -j"$NPROC"

OUT="$WORK/out"
rm -rf "$OUT" && mkdir -p "$OUT"
cp build-fs/fs-orca-slice.mjs build-fs/fs-orca-slice.wasm "$OUT/"
[[ -f build-fs/fs-orca-slice.data ]] && cp build-fs/fs-orca-slice.data "$OUT/"
ls -l "$OUT"
