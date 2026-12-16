// Node runner for the test-slice engine: node wasm/orca-slice/run.mjs <engine-dir> <file.3mf> [plate]
// Prints the engine's JSON report. Used by the CI smoke test and by scripts/check-test-slice.ts.
// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export async function loadEngine(dir) {
  const mod = await import(pathToFileURL(resolve(dir, "fs-orca-slice.mjs")).href);
  // locateFile: Node resolves the .wasm/.data siblings against the cwd otherwise.
  return mod.default({ print: () => {}, printErr: () => {}, locateFile: (f) => resolve(dir, f) });
}

export function slice3mf(M, bytes, plate = 0) {
  const p = M._malloc(bytes.length);
  M.HEAPU8.set(bytes, p);
  const outPtr = M._malloc(8);
  try {
    const rc = M._fs_slice_3mf(p, bytes.length, plate, outPtr, outPtr + 4);
    const s = M.HEAP32[outPtr >> 2];
    if (rc !== 0 || !s) throw new Error(`fs_slice_3mf returned ${rc}`);
    const text = M.UTF8ToString(s);
    M._fs_free(s);
    return JSON.parse(text);
  } finally {
    M._free(p);
    M._free(outPtr);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [dir, file, plate] = process.argv.slice(2);
  const M = await loadEngine(dir);
  console.log(M.UTF8ToString(M._fs_version()));
  const t = Date.now();
  const r = slice3mf(M, new Uint8Array(readFileSync(file)), Number(plate || 0));
  console.log(JSON.stringify({ ...r, ms: Date.now() - t }, null, 1));
  if (process.env.REQUIRE_OK === "1" && !r.ok) process.exit(1);
}
