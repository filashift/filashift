"""Compare every shipped filament with its source tree, independent of the builder.

Usage: python3 scripts/check-filament-library.py ORCA_PROFILES BAMBU_PROFILES WONDER_PROFILES
Use the same pinned resources/profiles directories as build_profiles.py.
"""
from functools import lru_cache
import json
from pathlib import Path
import sys

orca, bambu, wonder = map(Path, sys.argv[1:])
meta = set("inherits type from setting_id instantiation filament_id base_id name description compatible_printers compatible_printers_condition version".split())

@lru_cache(None)
def pool(folder):
    result = {}
    for path in sorted(folder.rglob("*.json")):
        item = json.loads(path.read_text(encoding="utf-8-sig"))
        if isinstance(item, dict) and item.get("name") and item.get("type") in (None, "filament"):
            result[item["name"]] = item
    return result

@lru_cache(None)
def flatten(folder, name):
    item = pool(folder).get(name)
    if item is None:
        if folder.name == "OrcaFilamentLibrary" or folder.parent == bambu:
            raise ValueError(f"Missing preset {name} in {folder}")
        return flatten(folder.parent / "OrcaFilamentLibrary", name)
    values = {}
    if item.get("inherits"):
        values.update(flatten(folder, item["inherits"]))
    for template in item.get("include", []):
        values.update(flatten(folder, template))
    values.update({k: v for k, v in item.items() if k not in meta})
    return values

count = profiles = 0
for path in sorted(Path("client/public/profiles").glob("*.json")):
    if path.name in ("index.json", "tested.json"):
        continue
    profile = json.loads(path.read_text())
    vendor = "BBL" if profile["vendor"] == "Bambu Lab" else profile["vendor"]
    folder = {"BBL": bambu, "WonderMaker": wonder}.get(vendor, orca) / vendor
    profiles += 1
    for material, preset in profile["filaments"].items():
        expected = flatten(folder, preset["name"])
        actual = preset["values"]
        if actual != expected:
            keys = sorted(k for k in actual.keys() | expected.keys() if actual.get(k) != expected.get(k))
            sys.exit(f"FAIL {path.stem} {material}: {preset['name']} differs on {keys}")
        count += 1
if not profiles or not count:
    sys.exit("FAIL no presets checked")
print(f"PASS {count} filament presets across {profiles} profiles")
