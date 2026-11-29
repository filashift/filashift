#!/usr/bin/env python3
"""Release gate: filament presets carry the values from their "include" templates.

Bambu Studio 2.9+ (and OrcaSlicer 2.5 for Prusa CORE One / MK4 MMU3) list per-extruder-variant
filament values in "fdm_filament_template_*" presets under "include". The slicers apply them after
"inherits" and before the preset's own keys. Before the Nov 28 2026 fix, build_profiles.py merged
includes only for machine presets, so about 1,200 Bambu filament entries lacked those values
(only 6 of 1,535 Bambu entries had a multi-variant filament_extruder_variant). This checks the
count and a few spot values taken from the slicers' own template presets.
"""
import glob, json, sys
P = "client/public/profiles/"
bad = []
multi = total = 0
for f in sorted(glob.glob(P + "bambu-lab-*.json")):
    for t, e in json.load(open(f))["filaments"].items():
        total += 1
        multi += len(e["values"].get("filament_extruder_variant") or []) >= 2
if multi < 1200:
    bad.append(f"only {multi} of {total} Bambu filament entries carry template variant values (expected >= 1200)")

def val(pid, ftype, key):
    v = json.load(open(P + pid + ".json"))["filaments"][ftype]["values"].get(key)
    return v[0] if isinstance(v, list) and v else v

# (profile, filament type, key, expected first value) from fdm_filament_template_* presets
SPOT = [
    ("bambu-lab-h2d", "PLA", "filament_preheat_temperature_delta", "10"),
    ("bambu-lab-h2d", "PLA", "long_retractions_when_ec", "1"),
    ("bambu-lab-p1s", "PLA", "filament_preheat_temperature_delta", "10"),
    ("bambu-lab-p3c", "PLA", "min_temperature_when_ec", "80"),
    ("prusa-core-one", "PLA", "filament_loading_speed", "10"),
    ("prusa-core-one-indx-4t", "PLA", "filament_multitool_ramming", "1"),
]
for pid, ft, k, want in SPOT:
    try:
        got = val(pid, ft, k)
    except (OSError, KeyError) as e:
        bad.append(f"{pid} {ft}: missing ({e})"); continue
    if str(got) != want:
        bad.append(f"{pid} {ft} {k}: {got!r}, expected {want!r}")
for b in bad: print("FAIL", b)
print(f"{'FAIL' if bad else 'PASS'} filament includes: {multi}/{total} Bambu entries with variant values, {len(SPOT)} spot checks")
sys.exit(1 if bad else 0)
