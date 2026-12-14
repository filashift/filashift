#!/usr/bin/env python3
"""Split a multi-bed PrusaSlicer 3MF into one single-bed 3MF per bed.

The PrusaSlicer 2.9 command line slices only bed 1 and applies the last bed's pause list
and tool mode to it, so the test harness slices each bed as its own file (PSPAUSE-02).
Each output keeps that bed's objects and build items moved to bed 1, its pause block and its wipe tower.
usage: prusa-split-beds.py in.3mf outdir   -> prints the written files, one per line
(a single-bed project prints nothing and is sliced as is)
"""
import re, sys, os, zipfile

def bed_translation(idx, w, h):  # PrusaSlicer MultipleBeds grid, same as prusa-out.ts bedTranslation
    if idx <= 0: return 0.0, 0.0
    i, a = idx + 1, 1
    while (a + 1) * (a + 1) < i: a += 1
    i -= a * a
    x = y = a
    if i <= a: y = i - 1
    else: x = i - a - 1
    gap = min(100.0, (w * w + h * h) ** 0.5 * 0.3)
    return x * (w + gap), y * (h + gap)

def main(src, out):
    z = zipfile.ZipFile(src)
    names = z.namelist()
    cg_name = "Metadata/Prusa_Slicer_custom_gcode_per_print_z.xml"
    wt_name = "Metadata/Prusa_Slicer_wipe_tower_information.xml"
    cg = z.read(cg_name).decode() if cg_name in names else ""
    wt = z.read(wt_name).decode() if wt_name in names else ""
    beds = {int(b) for b in re.findall(r'bed_idx="(\d+)"', cg + wt)}
    n = max(beds) + 1 if beds else 1
    if n <= 1: return
    cfg = z.read("Metadata/Slic3r_PE.config").decode(errors="ignore")
    pts = [tuple(map(float, p.split("x"))) for p in re.search(r"^; bed_shape = (.*)$", cfg, re.M).group(1).split(",")]
    x0, y0 = min(p[0] for p in pts), min(p[1] for p in pts)
    w, h = max(p[0] for p in pts) - x0, max(p[1] for p in pts) - y0
    model = z.read("3D/3dmodel.model").decode()
    items = re.findall(r'[ \t]*<item [^>]*/>\r?\n?', model)
    def bed_of(it):
        t = list(map(float, re.search(r'transform="([^"]*)"', it).group(1).split()))
        return min(range(n), key=lambda k: (lambda b: (t[9] - b[0] - x0 - w / 2) ** 2 + (t[10] - b[1] - y0 - h / 2) ** 2)(bed_translation(k, w, h)))
    stem = os.path.splitext(os.path.basename(src))[0]
    os.makedirs(out, exist_ok=True)
    for k in range(n):
        bx, by = bed_translation(k, w, h)
        keep = []
        for it in items:
            if bed_of(it) != k: continue
            def mv(m):
                t = m.group(1).split(); t[9] = repr(float(t[9]) - bx); t[10] = repr(float(t[10]) - by)
                return 'transform="' + " ".join(t) + '"'
            keep.append(re.sub(r'transform="([^"]*)"', mv, it, count=1))
        if not keep: continue
        m = model
        for it in items: m = m.replace(it, "", 1)
        m = re.sub(r"(<build[^>]*>\r?\n?)", lambda g: g.group(1) + "".join(keep), m, count=1)
        # PrusaSlicer refuses objects that no build item uses ("Unable to find object"): drop them here and in its model config
        used = {re.search(r'objectid="(\d+)"', it).group(1) for it in keep}
        drop = lambda s: re.sub(r'[ \t]*<object id="(\d+)"[^>]*>[\s\S]*?</object>\r?\n?', lambda g: g.group(0) if g.group(1) in used else "", s)
        m = drop(m)
        block = lambda s, tag: (re.search(r'<%s bed_idx="%d"[^>]*?(?:/>|>[\s\S]*?</%s>)' % (tag, k, tag), s) or [None])[0]
        dst = os.path.join(out, f"{stem}__bed{k + 1}.3mf")
        with zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as o:
            for nm in names:
                d = z.read(nm)
                if nm == "3D/3dmodel.model": d = m.encode()
                elif nm == "Metadata/Slic3r_PE_model.config": d = drop(d.decode()).encode()
                elif nm == cg_name:
                    b = block(cg, "custom_gcodes_per_print_z")
                    d = ('<?xml version="1.0" encoding="utf-8"?>\n' + (b.replace(f'bed_idx="{k}"', 'bed_idx="0"') + "\n" if b else "")).encode()
                elif nm == wt_name:
                    b = block(wt, "wipe_tower_information")
                    d = ('<?xml version="1.0" encoding="utf-8"?>\n' + (b.replace(f'bed_idx="{k}"', 'bed_idx="0"') + "\n" if b else "")).encode()
                o.writestr(nm, d)
        print(dst)

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
