# Test-slice engine (COMP-05)

This folder builds FilaShift's in-browser test-slice engine: OrcaSlicer 2.5.4's `libslic3r`, compiled to WebAssembly. It is single-threaded, so it needs no cross-origin isolation.

The engine runs a real OrcaSlicer slice of a converted 3MF and reports, per plate:
- pass or fail, with OrcaSlicer's own message,
- print time,
- filament grams,
- layer count.

G-code is discarded after the summary is read. The optional diagnostic flag for local debugging is off by default.

COMP-05a covers only the engine and its gate. Nothing here is wired into the site yet; the button, worker and headers are COMP-05b.

## Sources (all pinned in `pins.env`)

| Part | Source | License |
|---|---|---|
| Slicing core | [OrcaSlicer](https://github.com/OrcaSlicer/OrcaSlicer) `v2.5.4`, commit `74449c7` | AGPL-3.0 |
| WebAssembly build recipe | [orcaslicer-wasm](https://github.com/JoshTheDerf/orcaslicer-wasm), branch `orca-2.5`, commit `c857ece` | AGPL-3.0 |
| Compiler | Emscripten 6.0.10, in the `emscripten/emsdk` image pinned by digest | MIT / LLVM |
| FilaShift entry point | `fs_slice.cpp`, `fs_target.cmake` (this folder) | AGPL-3.0-or-later |

The orcaslicer-wasm recipe provides the toolchain bootstrap, the dependency builds (Boost, CGAL, GMP/MPFR and others), the CMake superbuild and `patches/orca-wasm.patch`. That patch was written for OrcaSlicer 2.5.0 and applies cleanly to 2.5.4. FilaShift-specific OrcaSlicer patches, if any are ever needed, go in `patches/` here.

## ABI (`fs_slice.cpp`)
- `fs_version()` returns `{"engine":"orcaslicer","version":"2.5.4","abi":1}`.
- `fs_slice_3mf(bytes, len, plate, &json, &len)`:
  - `plate = 0` slices every plate.
  - The report is `{ok, engine, plates:[{plate, ok, error?, time_s, grams, layers, gcode:{layers,time,grams}, warnings[]}]}`.
- `fs_free(ptr)` frees the report.

Plates are handled the way OrcaSlicer's own command line does it (`src/OrcaSlicer.cpp`):
- only the plate's own instances are printable;
- the model is checked against the plate's translated polygon and height before slicing;
- the plate's config is applied over the project config;
- the plate origin is `col × width × 1.2, −row × depth × 1.2`.

## Build
- **CI:** `.github/workflows/orca-slice.yml` runs on pushes to `dev/comp-05*` that touch this folder, or by hand. The first run builds the dependencies, which takes a few hours. They are then cached, keyed on `pins.env`.
- **Locally:** `bash wasm/orca-slice/build.sh`. It needs about 8 GB of RAM and 15 GB of disk.
- **Output:** `wasm/orca-slice/.build/out/fs-orca-slice.{mjs,wasm,data}`.
- **Smoke test:** `REQUIRE_OK=1 node wasm/orca-slice/run.mjs wasm/orca-slice/.build/out wasm/orca-slice/smoke/nameplate-ad5x.3mf`.

## System presets

Use `resolveTestSlice(bytes, profile, library)` from `client/src/engine/test-slice-resolve.ts` before slicing a converted project. Only the in-memory test copy is refreshed. The diff list is ordered process, one entry per filament, then machine. Changes listed there survive. The original export, slot colours and cached presets are not modified.

Native OrcaSlicer and Bambu Studio may provide different settings for the same named preset. The test-only `system-presets.json` holds differences from the export profiles, including start-code templates. Do not use this table when converting downloads. To regenerate it with the pinned Orca source and the same WonderMaker source used for the site, omit the Bambu Studio source argument:

```
WONDER_ROOT=/path/to/wonder/resources/profiles SKIP_PRUSA=1 python3 scripts/build_profiles.py /path/to/orca-2.5.4/resources/profiles /tmp/orca-test-profiles
node scripts/build-test-slice-presets.mjs /tmp/orca-test-profiles
npx tsx scripts/check-test-slice-resolve.ts
```

The table covers 56 native Bambu matches plus eight exact H3C/P3C Bambu Studio exports (0.2/0.4/0.6/0.8 mm). These eight are bound to the matching profile ID; OrcaSlicer 2.5.4 has no native equivalents. Both engines reject the sample with their start templates. Never substitute a machine, strip the code or show a substitute estimate.

For the browser, run the fetch and resolver/native gates, then npm run build, node scripts/stage-test-slice-engine.mjs and node scripts/check-test-slice-ui.mjs. Staging verifies all four manifest entries and uses SHA-256 filenames. Update the presets digest and size after regeneration. Serve with the matching Caddyfile. The single-thread worker reads immutable Blob copies one at a time, with a 64 MiB per-file guard and 120-second total timeout.

## Publishing and the manifest
- A manual run of the workflow with `publish=true` attaches the build to a GitHub pre-release named `engine-orca-2.5.4-<short sha>`. That is not a site release.
- `manifest.json` records the tag, each file's name, size and SHA-256, and the pins.
- `scripts/fetch-test-slice-engine.sh` downloads that release and verifies every hash. A missing file or a mismatch exits non-zero.
- The binaries are never committed to git or LFS.

Measured sizes for [the pinned pre-release](https://github.com/filashift/filashift/releases/tag/engine-orca-2.5.4-842af89), in bytes. Gzip is measured with `gzip -9nc`, not a guarantee of actual transfer size.

| File | Raw | Gzip |
|---|---:|---:|
| fs-orca-slice.wasm | 11,592,849 | 3,657,054 |
| fs-orca-slice.mjs | 77,976 | 21,360 |
| fs-orca-slice.data | 297,600 | 17,434 |
| Engine total | 11,968,425 | 3,695,848 |
| Separate test-only system-presets.json | 1,172,714 | 30,316 |

## Engine gate (`scripts/check-test-slice.ts`)
```
bash scripts/fetch-test-slice-engine.sh
ORCA254_CLI=/tmp/slicers/orca TEST_SLICE_ENGINE_DIR=wasm/orca-slice/.build/out npx tsx scripts/check-test-slice.ts
```
- **What it does:** it converts each project for each Orca-format destination. It slices the same file with native OrcaSlicer 2.5.4 and with the engine, then compares the same G-code summary lines.
- **Pass rule:** pass or fail must match, layers must match exactly, and time and grams must agree within 2%, with a 30 s / 0.05 g floor.
- **Defaults:**
  - projects: the repo sample plus the three-plate fixture; add more with `EXTRA=a.3mf,b.3mf`;
  - destinations: 11 Orca-format printers plus eight H3C/P3C variants (19 targets, 38 default comparisons); override locally with `DESTS=`;
  - evidence: `$OUT/test-slice.json`, with `OUT` defaulting to `/tmp/check-test-slice`.
- **Fails, never skips:** a missing engine, a missing native CLI, or a CLI that isn't 2.5.4.
- **`ORCA254_CLI`:** an executable wrapper around the OrcaSlicer 2.5.4 Linux AppImage. It defaults to `/tmp/slicers/orca`, and `/tmp` is volatile, so point it elsewhere on a persistent box. Get the AppImage from <https://github.com/OrcaSlicer/OrcaSlicer/releases/tag/v2.5.4> and extract it with `--appimage-extract`. The wrapper is:
  ```
  #!/bin/bash
  R=/path/to/squashfs-root
  export LD_LIBRARY_PATH=$R/lib/orca-runtime:$R/bin LC_ALL=C
  exec xvfb-run -a $R/bin/orca-slicer --datadir /path/to/orca-data-254 "$@"
  ```

## Limits
- PrusaSlicer-format output needs a different engine, which is a later item.
- Flash Studio and Snapmaker Orca are OrcaSlicer forks, so their own results can differ slightly. The site will label results as "OrcaSlicer 2.5.4".
- A threaded build needs COEP site-wide, which is a separate item.
- Memory is capped at 4 GB, and very large projects can run out in a browser tab.
