import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
const root = "wasm/orca-slice";
const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
const dist = "dist/public/engine";
mkdirSync(dist, { recursive: true });
for (const file of [...manifest.files, manifest.presets]) {
  const source = file === manifest.presets ? root : process.env.TEST_SLICE_ENGINE_DIR || join(root, ".build/out");
  const data = readFileSync(join(source, file.name));
  if (data.length !== file.size || createHash("sha256").update(data).digest("hex") !== file.sha256)
    throw Error("Test-slice asset does not match manifest: " + file.name);
  const path = join(dist, file.sha256 + extname(file.name));
  writeFileSync(path, data);
  writeFileSync(path + ".gz", gzipSync(data, {level:9}));
}
