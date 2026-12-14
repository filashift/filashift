#!/bin/bash
# PrusaSlicer CLI wrapper with the same interface as /tmp/slicers/{bambu,orca}:
#   prusa [--allow-mix-temp] [--slice N] --outputdir DIR file.3mf
# Slices the project as saved (no re-arrange) into DIR/plate_1.gcode and writes DIR/result.json.
# A multi-bed project is split into one file per bed first (scripts/prusa-split-beds.py) and each bed
# is sliced to DIR/plate_<bed>.gcode: the CLI itself slices only bed 1, with the last bed's pauses.
# SPLIT_BEDS=0 slices the whole project as one file (the old behavior).
# PrusaSlicer's CLI exits 0 even when validation fails, so a missing G-code counts as a failure.
out=.; f=
while [[ $# -gt 0 ]]; do
  case "$1" in
    --outputdir) out=$2; shift 2;;
    --slice) shift 2;;
    --allow-mix-temp) shift;;
    *) f=$1; shift;;
  esac
done
mkdir -p "$out"; rm -f "$out"/plate_*.gcode "$out"/prusa*.log; rm -rf "$out/beds"
PS=${PRUSA_SLICER:-prusa-slicer}
slice() { timeout 380 $PS --datadir /tmp/slicers/prusa-empty --loglevel 2 --export-gcode --binary-gcode=0 --dont-arrange "$1" --output "$2" > "$3" 2>&1; }
beds=()
[[ ${SPLIT_BEDS:-1} == 1 ]] && mapfile -t beds < <(python3 "$(dirname "$(readlink -f "$0")")/prusa-split-beds.py" "$f" "$out/beds" 2>"$out/split.log" || echo SPLIT-FAILED)
rc=0
if [[ ${#beds[@]} -gt 0 && ${beds[0]} == SPLIT-FAILED ]]; then rc=1; cp "$out/split.log" "$out/prusa.log"
elif [[ ${#beds[@]} -gt 0 ]]; then
  for b in "${beds[@]}"; do n=${b##*__bed}; n=${n%.3mf}; slice "$b" "$out/plate_$n.gcode" "$out/prusa_$n.log" || rc=$?; [[ -s $out/plate_$n.gcode ]] || rc=${rc/#0/1}; done
  cat "$out"/prusa_*.log > "$out/prusa.log"
else slice "$f" "$out/plate_1.gcode" "$out/prusa.log"; rc=$?
fi
python3 - "$out" "$rc" <<'PY'
import json, os, re, sys
out, rc = sys.argv[1], int(sys.argv[2])
log = open(os.path.join(out, "prusa.log"), errors="ignore").read()
import glob
gs = glob.glob(os.path.join(out, "plate_*.gcode"))
ok = bool(gs) and all(os.path.getsize(g) > 1000 for g in gs)
err = ""
if not ok:
    lines = [l.strip() for l in log.splitlines() if l.strip() and not l.startswith("Slicing") and "Exporting" not in l]
    err = " | ".join(lines[-3:]) or "no G-code written"
json.dump({"return_code": 0 if ok and rc == 0 else (rc or 1), "error_string": err, "slicer": "PrusaSlicer"}, open(os.path.join(out, "result.json"), "w"))
PY
