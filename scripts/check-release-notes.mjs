// Release gate: the version being released must be written up before it ships.
// X.Y.0 needs docs/release-notes-X.Y.md and the footer "New in X.Y" line; X.Y.Z (Z > 0) needs a "- **X.Y.Z" line
// in that file's "Updates since X.Y.0" list. The footer patch list is for visitor-visible changes only and is not checked.
import fs from "node:fs";
const v = JSON.parse(fs.readFileSync("package.json", "utf8")).version;
const [maj, min, pat] = v.split(".").map(Number);
const file = `docs/release-notes-${maj}.${min}.md`;
const fail = (m) => { console.error(`FAIL release notes: ${m}`); process.exit(1); };
if (!fs.existsSync(file)) fail(`${file} is missing for v${v}`);
const notes = fs.readFileSync(file, "utf8");
if (pat === 0) {
  if (!fs.readFileSync("client/src/components/site-chrome.tsx", "utf8").includes(`New in ${maj}.${min}`)) fail(`footer has no "New in ${maj}.${min}" line`);
} else if (!notes.includes(`- **${v} (`)) fail(`${file} has no "- **${v} (date):**" line in "Updates since ${maj}.${min}.0"`);
console.log(`PASS release notes: v${v} is in ${file}`);
