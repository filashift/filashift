import { useState } from "react";
import {SpoolCheck} from "./spool-check";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Download,
  Eye,
  FileBox,
  FolderOpen,
  Info,
  Layers,
  Loader2,
  Paintbrush,
  RefreshCw,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { planPauses } from "@/engine/mapping";
import { trReport, useT } from "@/lib/i18n";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import type { Analysis, ConvertReport } from "@/engine/types";
import type { ExportResult } from "@/engine/export";
import { cn } from "@/lib/utils";
import { bigModelWarning } from "@/lib/big-model";
import { ProjectFilament } from "@/components/project-filament";
import { feederFor } from "@/lib/reel-fit";
import { conversionDetails, openReport } from "@/components/report-dialog";
import { DownloadSummary } from "./download-summary";
import {PrinterParts} from "./printer-parts";
import { quarterTurnFit } from "@/lib/quarter-turn-fit";

export interface Job {
  stage?: string;
  id: string;
  name: string;
  size: number;
  status: "reading" | "ready" | "converting" | "done" | "error";
  analysis?: Analysis;
  thumbUrl?: string;
  map: number[];
  /** print extra colours by pausing for filament swaps (see planPauses) */
  pauses?: boolean;
  error?: string;
  /** original plate ids to export; undefined = every plate */
  plates?: number[];
  /** export each chosen plate as its own 3MF */
  split?: boolean;
  result?: { url: string; blob?: Blob; name: string; size: number; report: ConvertReport; parts?: PlatePart[]; slice?: import("@/lib/test-slice").SliceInput };
}
export interface PlatePart { plate: number; url: string; blob: Blob; name: string; size: number }


const KIND_LABEL: Record<string, string> = {
  bambu: "Bambu Studio project",
  orca: "OrcaSlicer project",
  prusa: "PrusaSlicer project",
  plain: "Geometry-only 3MF",
  invalid: "Unreadable file",
};

export function fmtSize(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function Swatch({ color, className, dashed }: { color?: string; className?: string; dashed?: boolean }) {
  return (
    <span
      className={cn(
        "inline-block h-4 w-4 shrink-0 rounded-full border border-black/15 dark:border-white/20",
        dashed && "border-dashed bg-transparent",
        className,
      )}
      style={dashed ? undefined : { background: color }}
      aria-hidden
    />
  );
}

export function slotColors(a: Analysis, map: number[], slots: number) {
  const out: { color?: string; type?: string; from: number[] }[] = Array.from({ length: slots }, () => ({ from: [] }));
  a.filaments.forEach((f) => {
    const s = map[f.index - 1];
    if (!s || s > slots) return;
    const o = out[s - 1];
    if (!o.from.length) {
      o.color = f.color;
      o.type = f.type;
    }
    o.from.push(f.index);
  });
  return out;
}

export function FileCard({
  job,
  bed,onCancel,
  slots,
  targetName,
  canConvert,
  onMap,
  onPauses,
  onPlates,
  onConvert,
  onRemove,
  onReset,
  onExport,
  onPreview,
}: {
  job: Job;
  /** open the before/after 3D colour preview */
  onPreview?: () => void;
  bed?:[number,number];
  onCancel:()=>void;
  slots: number;
  targetName: string;
  canConvert: boolean;
  onMap: (filamentIndex: number, slot: number) => void;
  onPauses: (on: boolean) => void;
  onPlates?: (p: { plates?: number[]; split?: boolean }) => void;
  onExport: (fmt: "stl" | "obj") => Promise<ExportResult>;
  onConvert: () => void;
  onRemove: () => void;
  onReset: () => void;
}) {
  const a = job.analysis;
  const T=useT();
  const working=job.status==="reading"||job.status==="converting"||!!job.stage;
  const convertible = !!a && !a.error && (a.kind === "bambu" || a.kind === "orca");
  const sc = a ? slotColors(a, job.map, slots) : [];
  const usedCount = a ? a.filaments.filter((f) => f.used).length : 0;
  const overSlots = !!a && convertible && usedCount > slots;
  const plan = overSlots ? planPauses(a!, slots) : null;
  const multi = !!a && a.plates.length > 1;
  const chosen = a ? (job.plates ?? a.plates.map((p) => p.id)) : [];
  const noPlates = multi && !chosen.length;
  const heavy = !job.result && !a?.error && !job.error ? bigModelWarning(a?.triangles, job.size) : null;

  return (
    <article className="overflow-clip rounded-xl border border-card-border bg-card" data-testid={`card-file-${job.id}`}>
      <header className="flex items-start gap-3 border-b border-card-border p-4">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-card-border bg-muted">
          {job.thumbUrl ? (
            <img src={job.thumbUrl} alt="" className="h-full w-full object-contain" />
          ) : (
            <FileBox className="h-6 w-6 text-muted-foreground" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-medium" title={job.name} data-testid={`text-filename-${job.id}`}>
            {job.name}
          </h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {job.status === "reading" ? "Reading…" : a ? (convertible && a.sourceSlicer ? `${a.sourceSlicer.replace(/\s[\d.]+$/, "")} project` : KIND_LABEL[a.kind]) : ""}
            {a?.sourceSlicer && /\d/.test(a.sourceSlicer) ? <span className="font-mono text-xs"> · v{a.sourceSlicer.match(/[\d.]+$/)?.[0]}</span> : null}
          </p>
          {a && convertible && (
            <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
              {a.sourcePrinterModel && (
                <Badge variant="secondary" className="font-normal" data-testid={`text-source-printer-${job.id}`}>
                  From {a.sourcePrinterModel}
                </Badge>
              )}
              <Badge variant="secondary" className="font-normal">
                <Layers className="mr-1 h-3 w-3" />
                {`${a.plates.length} plate${a.plates.length === 1 ? "" : "s"} · ${a.objectCount} object${a.objectCount === 1 ? "" : "s"}`}
              </Badge>
              {a.hasPaint && (
                <Badge variant="secondary" className="font-normal">
                  <Paintbrush className="mr-1 h-3 w-3" />
                  Painted
                </Badge>
              )}
              <Badge variant="secondary" className="font-mono font-normal">
                {fmtSize(job.size)}
              </Badge>
            </div>
          )}
        </div>
        <Button size="icon" variant="ghost" onClick={onRemove} aria-label="Remove file" data-testid={`button-remove-${job.id}`}>
          <X className="h-4 w-4" />
        </Button>
      </header>
      {working && <div className="flex items-center justify-between gap-2 border-b px-4 py-2 text-sm">
        <span role="status" data-testid="operation-stage">{job.stage || "Reading project"}</span>
        <Button variant="outline" size="sm" onClick={onCancel} data-testid="cancel-operation">{T("Cancel")}</Button>
      </div>}

      {heavy && (
        <div className="flex gap-2 border-b border-card-border bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200" role="note" data-testid={`text-large-model-${job.id}`}>
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{heavy}</p>
        </div>
      )}

      {(job.error || a?.error) && (
        <div className="flex gap-2 p-4 text-sm text-destructive" data-testid={`text-error-${job.id}`}>
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{job.error || a?.error}</p>
        </div>
      )}

      {a && !a.error && !convertible && (
        <div className="flex gap-2 p-4 text-sm" data-testid={`text-unsupported-${job.id}`}>
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <p>{a.notes[0]}</p>
        </div>
      )}

      {a && convertible && !job.result && (
        <div className="p-4">
          <details open className="mb-4 rounded-lg border border-card-border p-3 text-sm" translate="no" data-testid="preflight">
            <summary className="cursor-pointer font-semibold">{T("Conversion preview")}</summary>
            <p className="mt-2"><b>{T("Kept: ")}</b>{T("3MF project geometry and plate layout.")}</p>
            <p><b>{T("Changed: ")}</b>{targetName || "…"} · {usedCount} {T("used colors")} → {new Set(a.filaments.filter(f=>f.used).map(f=>job.map[f.index-1]).filter(Boolean)).size} {T("mapped slots")}{job.pauses?(T("+ pauses")):""}.</p>
            <p className="mt-2 font-semibold">{T("Needs your attention")}</p>
            <ul className="list-disc pl-5">{a.plates.map((plate,i)=>{
              const size=plate.footprint, fit=quarterTurnFit(size,bed);
              const known=size && bed && fit!=="unknown";
              return <li key={`${plate.id}-${i}`}>{T("Plate")} {plate.id}{plate.name?` · ${plate.name}`:""}: {known?`${T("Estimated footprint")} ${size[0].toFixed(1)} × ${size[1].toFixed(1)} mm / ${bed.join(" × ")} mm. ${fit==="within"?T("Within the bed rectangle; verify height and clearances."):T("Exceeds the bed in this orientation.")}`:T("Footprint not verified; check fit in your slicer.")}
                {fit==="quarter-turn" && <span className="block" data-testid="bed-fit-next-step">{T("A 90° turn puts this footprint inside the bed rectangle. Rotate the layout in your slicer and check clearances.")}</span>}
                {fit==="neither" && <span className="block" data-testid="bed-fit-next-step">{T("A 90° turn alone is not enough. For separate parts, try Arrange or move some to another plate.")}</span>}
                {known && <svg aria-hidden="true" data-testid="bed-scale" className="my-2 h-24 w-44 max-w-full" viewBox={`${-Math.max(size[0],bed[0])/2-4} ${-Math.max(size[1],bed[1])/2-4} ${Math.max(size[0],bed[0])+8} ${Math.max(size[1],bed[1])+8}`}>
                  <rect x={-bed[0]/2} y={-bed[1]/2} width={bed[0]} height={bed[1]} className="fill-muted stroke-muted-foreground" vectorEffect="non-scaling-stroke"/>
                  <rect x={-size[0]/2} y={-size[1]/2} width={size[0]} height={size[1]} className="fill-primary/20 stroke-primary" vectorEffect="non-scaling-stroke"/>
                </svg>}
              </li>;
            })}</ul>
            {overSlots&&!job.pauses&&<p>{T("Some colors will share a slot.")}</p>}
            {!!a.translatedFrom?.dropped.length&&<p>{T("Settings without an equivalent: ")}{a.translatedFrom.dropped.join(", ")}.</p>}
          </details>
          <SpoolCheck a={a} map={job.map} pauses={!!job.pauses}/>
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h4 className="text-sm font-medium">Filament → slot</h4>
            <span className="text-xs text-muted-foreground">
              {`${usedCount} of ${a.filaments.length} used${a.usedKnown ? "" : " (assumed)"}`}
            </span>
          </div>
          <ul className="space-y-2">
            {a.filaments.map((f) => {
              const v = job.map[f.index - 1] || 0;
              return (
                <li key={f.index} className="flex items-center gap-3" data-testid={`row-filament-${job.id}-${f.index}`}>
                  <span className="w-5 text-right font-mono text-xs text-muted-foreground">{f.index}</span>
                  <Swatch color={f.color} className="h-5 w-5" />
                  <div className={cn("min-w-0 flex-1", !f.used && "opacity-60")}>
                    <div className="flex items-center gap-1.5 text-sm">
                      <span className="font-medium">{f.type}</span>
                      <span className="font-mono text-xs text-muted-foreground">{f.color}</span>
                      {!f.used && <span className="text-xs text-muted-foreground">· unused</span>}
                    </div>
                    {f.preset && <div className="truncate text-xs text-muted-foreground">{f.preset}</div>}
                    <div translate="no" data-testid={`file-filament-${job.id}-${f.index}`} className="break-words text-xs text-muted-foreground">
                      {T("File filament")} {f.index}{a.partLabels?.[f.index]?.length ? `: ${a.partLabels[f.index].join(", ")}` : ""}
                    </div>
                  </div>
                  <Select disabled={working} value={String(v)} onValueChange={(s) => onMap(f.index, parseInt(s))}>
                    <SelectTrigger className="h-11 w-[132px] shrink-0 sm:h-9" data-testid={`select-slot-${job.id}-${f.index}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: slots }, (_, i) => (
                        <SelectItem key={i + 1} value={String(i + 1)}>
                          Slot {i + 1}
                        </SelectItem>
                      ))}
                      {!f.used && <SelectItem value="0">Remove</SelectItem>}
                    </SelectContent>
                  </Select>
                </li>
              );
            })}
          </ul>

          <p translate="no" data-testid="physical-slot-note" className="mt-2 text-xs text-muted-foreground">{T("Slots are project assignments. Confirm the loaded spool or toolhead in your slicer; FilaShift cannot see your printer.")}</p>
          <div className="mt-4 rounded-lg bg-muted/60 p-3">
            <div className="mb-2 text-xs text-muted-foreground">{targetName} slots</div>
            <div className="flex flex-wrap gap-2">
              {sc.map((s, i) => (
                <div
                  key={i}
                  className={cn(
                    "flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs",
                    s.from.length ? "border-card-border bg-card" : "border-dashed text-muted-foreground",
                  )}
                  data-testid={`slot-preview-${job.id}-${i + 1}`}
                >
                  <Swatch color={s.color} dashed={!s.from.length} className="h-3.5 w-3.5" />
                  <span className="font-mono">{i + 1}</span>
                  {s.from.length ? (
                    <span>
                      {s.type}
                      {s.from.length > 1 && <span className="text-muted-foreground"> ×{s.from.length}</span>}
                    </span>
                  ) : (
                    <span>empty</span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {onPreview && <PreviewButton id={job.id} disabled={working} onClick={onPreview} />}

          {overSlots && (
            <div className="mt-3 rounded-lg border border-card-border p-3 text-sm" data-testid={`panel-pauses-${job.id}`}>
              {plan ? (
                <label className="flex items-start gap-3">
                  <Switch disabled={working} checked={!!job.pauses} onCheckedChange={onPauses} className="mt-0.5" data-testid={`switch-pauses-${job.id}`} />
                  <span>
                    <span className="font-medium">{`Print all ${usedCount} colors with filament-change pauses`}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {`The colors never share a layer, so the printer can pause ${plan.changes.length} time${plan.changes.length > 1 ? "s" : ""} for you to swap filament instead of merging colors${
                        job.pauses
                          ? `: ${plan.changes
                              .slice(0, 3)
                              .map((c) => `slot ${c.slot} → ${c.color} from ${c.z.toFixed(1)} mm`)
                              .join(", ")}${plan.changes.length > 3 ? "…" : ""}.`
                          : "."
                      }`}
                    </span>
                  </span>
                </label>
              ) : (
                <p className="flex gap-2 text-xs text-muted-foreground">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{`This project uses ${usedCount} colors on ${slots} slot${slots > 1 ? "s" : ""}. Some colors print on the same layers${a!.hasPaint ? " or are painted" : ""}, so pauses cannot replace the missing slots; the closest colors share a slot instead.`}</span>
                </p>
              )}
            </div>
          )}

          {a.notes.length > 0 && (
            <ul className="mt-3 space-y-1">
              {a.notes.map((n, i) => (
                <li key={i} className="flex gap-2 text-xs text-muted-foreground">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {n}
                </li>
              ))}
            </ul>
          )}

          {multi && onPlates && <PlatePicker job={job} chosen={chosen} onPlates={onPlates} />}

          <div className="sticky bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-10 mt-4 sm:static" data-testid="mobile-convert-bar"><Button
            className="min-h-11 w-full shadow-md sm:min-h-0 sm:shadow-none"
            onClick={onConvert}
            disabled={!canConvert || working || noPlates}
            data-testid={`button-convert-${job.id}`}
          >
            {job.status === "converting" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            <span>{`Convert for ${targetName || "printer"}`}</span>
          </Button></div>
        </div>
      )}

      {job.result && <ResultPanel job={job} onReset={onReset} onPreview={onPreview} working={working} />}

      {a && !a.error && job.status !== "reading" && <MeshExport job={job} onExport={onExport} />}

      {a && (
        <div className="border-t border-card-border px-4 py-2 text-right">
          <button
            type="button"
            className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            data-testid={`button-report-${job.id}`}
            onClick={() =>
              openReport(
                conversionDetails({
                  file: job.name,
                  source: a.sourceSlicer || KIND_LABEL[a.kind],
                  sourcePrinter: a.sourcePrinterModel,
                  target: job.result?.report.target || targetName,
                  plates: a.plates?.length,
                  objects: a.objectCount,
                  painted: a.hasPaint,
                  filaments: usedCount,
                  error: job.error || a.error,
                  warnings: job.result?.report.lines.filter((l) => l.level === "warn").map((l) => l.text),
                }),
              )
            }
          >
            Something not right? Report a problem
          </button>
        </div>
      )}
    </article>
  );
}

function PlatePicker({ job, chosen, onPlates }: { job: Job; chosen: number[]; onPlates: NonNullable<Parameters<typeof FileCard>[0]["onPlates"]> }) {
  const T = useT();
  const a = job.analysis!;
  const all = a.plates.map((p) => p.id);
  const set = (ids: number[]) => onPlates({ plates: ids.length === all.length ? undefined : all.filter((id) => ids.includes(id)), split: job.split });
  return (
    <fieldset className="mt-4 rounded-lg border border-card-border p-3 text-sm" data-testid={`plates-${job.id}`}>
      <legend className="px-1 font-medium">{T("Plates to include")}</legend>
      <ul className="space-y-1.5">
        {a.plates.map((p) => {
          const on = chosen.includes(p.id);
          return (
            <li key={p.id}>
              <label className="flex min-h-9 cursor-pointer items-center gap-2">
                <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--primary))]" checked={on} data-testid={`checkbox-plate-${job.id}-${p.id}`}
                  onChange={() => set(on ? chosen.filter((x) => x !== p.id) : [...chosen, p.id])} />
                <span className="min-w-0 truncate"><span>{T("Plate")}</span> <span translate="no">{p.id}{p.name ? ` · ${p.name}` : ""}</span></span>
                {p.footprint && <span translate="no" className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">{`${p.footprint[0].toFixed(0)} × ${p.footprint[1].toFixed(0)} mm`}</span>}
              </label>
            </li>
          );
        })}
      </ul>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
        <button type="button" className="text-primary underline-offset-2 hover:underline" data-testid={`button-plates-all-${job.id}`} onClick={() => set(all)}>{T("Select all")}</button>
        <button type="button" className="text-primary underline-offset-2 hover:underline" data-testid={`button-plates-none-${job.id}`} onClick={() => set([])}>{T("Clear")}</button>
      </div>
      {!chosen.length && <p className="mt-2 text-xs text-muted-foreground" data-testid={`text-plates-none-${job.id}`}>{T("Choose at least one plate.")}</p>}
      {chosen.length > 1 && (
        <div className="mt-3 flex flex-col gap-1.5" role="radiogroup" aria-label={T("Download as")}>
          {([false, true] as const).map((split) => (
            <label key={String(split)} className="flex min-h-9 cursor-pointer items-center gap-2">
              <input type="radio" name={`split-${job.id}`} className="h-4 w-4 accent-[hsl(var(--primary))]" checked={!!job.split === split}
                data-testid={`radio-${split ? "per-plate" : "one-file"}-${job.id}`} onChange={() => onPlates({ plates: job.plates, split })} />
              <span>{T(split ? "One file per plate" : "One file")}</span>
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}

function MeshExport({ job, onExport }: { job: Job; onExport: (fmt: "stl" | "obj") => Promise<ExportResult> }) {
  const T=useT();
  const [busy, setBusy] = useState<"" | "stl" | "obj">("");
  const [res, setRes] = useState<{ lines: ExportResult["lines"]; err?: string } | null>(null);
  const run = async (fmt: "stl" | "obj") => {
    setBusy(fmt);
    try {
      const r = await onExport(fmt);
      const url = URL.createObjectURL(r.blob);
      const el = document.createElement("a");
      el.href = url;
      el.download = r.fileName;
      document.body.appendChild(el);
      el.click();
      el.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setRes({ lines: r.lines });
    } catch (e: any) {
      setRes(e?.name==="AbortError"?null:{ lines: [], err: `Export failed: ${e?.message || e}` });
    }
    setBusy("");
  };
  return (
    <div className="border-t border-card-border px-4 py-3" data-testid={`panel-export-${job.id}`}>
      <p className="mb-2 text-xs text-muted-foreground" translate="no">{T("STL keeps shape only. OBJ keeps one base color per part. Neither keeps painted detail or print settings.")}</p>
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto text-xs text-muted-foreground">Just need the model?</span>
        {(["stl", "obj"] as const).map((f) => (
          <Button key={f} size="sm" variant="outline" className="h-8 gap-1.5 text-xs" disabled={!!busy||!!job.stage||job.status==="converting"} onClick={() => run(f)} data-testid={`button-export-${f}-${job.id}`}>
            {busy === f ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            {f === "stl" ? "Export STL" : "Export OBJ"}
          </Button>
        ))}
      </div>
      {res && (
        <ul className="mt-2 space-y-1" data-testid={`text-export-${job.id}`}>
          {res.err && <li className="text-xs text-destructive">{res.err}</li>}
          {res.lines.map((l, i) => (
            <li key={i} className={cn("flex gap-2 text-xs", l.level === "warn" ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground")}>
              {l.level === "ok" ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" /> : l.level === "warn" ? <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
              {l.text}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PreviewButton({ id, disabled, onClick }: { id: string; disabled: boolean; onClick: () => void }) {
  return (
    <Button variant="outline" size="sm" className="mt-3 h-8 gap-1.5 text-xs" disabled={disabled} onClick={onClick} data-testid={`button-preview-${id}`}>
      <Eye className="h-3.5 w-3.5" />
      Preview colors in 3D
    </Button>
  );
}

function ResultPanel({ job, onReset, onPreview, working }: { job: Job; onReset: () => void; onPreview?: () => void; working: boolean }) {
  const r = job.result!;
  const rep = r.report;
  const [open, setOpen] = useState(false);
  const { lang } = useT();
  const warns = rep.lines.filter((l) => l.level === "warn");
  const review = warns.find(l => /^Review filaments? /.test(l.text));
  const steps = review ? warns.filter(l => l.text.startsWith("If a preset is wrong:") || l.text.startsWith("If the mix is intentional:")) : [];
  return (
    <div className="p-4" data-testid={`panel-result-${job.id}`}>
      <div className="flex items-start gap-2">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
        <div className="min-w-0">
          <p className="font-medium">{`Ready for ${rep.target}`}</p>
          <p className="truncate font-mono text-xs text-muted-foreground" title={r.name}>
            {r.name} · {fmtSize(r.size)}
          </p>
        </div>
      </div>

      {review && <details open className="mt-3 rounded-md border border-amber-500/40 p-3 text-sm" data-testid="filament-review" translate="no">
        <summary className="cursor-pointer font-medium">{trReport(lang, review.text)}</summary>
        <ul className="mt-2 list-disc space-y-2 pl-5">{steps.map(l => <li key={l.text}>{trReport(lang, l.text)}</li>)}</ul>
      </details>}
      <DownloadSummary key={r.url} report={rep} source={job.analysis} slice={r.slice} />
      {r.parts && <PlateDownloads job={job} parts={r.parts} />}
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        {!r.parts && <Button asChild className="flex-1" data-testid={`button-download-${job.id}`}>
          <a href={r.url} download={r.name}>
            <Download className="mr-2 h-4 w-4" />
            Download 3MF
          </a>
        </Button>}
        <Button variant="outline" onClick={onReset} data-testid={`button-adjust-${job.id}`}>
          Adjust mapping
        </Button>
      </div>

      <div className="mt-3 flex gap-2 rounded-lg border border-card-border bg-muted/50 p-2.5 text-xs leading-snug" data-testid={`tip-open-project-${job.id}`}>
        <FolderOpen className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <p>
          <span className="font-medium">Open it as a project:</span>{" "}
          <span>In your slicer use File → Open Project. Dragging it onto the plate or importing it as a model leaves the converted settings behind.</span>
        </p>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {rep.filaments.map((f) => (
          <div key={f.slot} className="flex items-center gap-1.5 rounded-md border border-card-border px-2 py-1 text-xs">
            <Swatch color={f.color} className="h-3.5 w-3.5" />
            <span className="font-mono">{f.slot}</span>
            <span title={f.preset}>{f.preset}</span>
          </div>
        ))}
      </div>

      {onPreview && <PreviewButton id={job.id} disabled={working} onClick={onPreview} />}

      <ProjectFilament
        needs={rep.filaments.map((f) => {
          // subtype comes from the designer's own filament presets; the target printer's preset only names the family
          const src = f.from.map((i) => job.analysis?.filaments[i - 1]?.preset || "").filter(Boolean);
          return { ...f, presets: src.length ? src : [f.preset] };
        })}
        feeder={feederFor(rep.target)}
        testId={`shop-${job.id}`}
      />

      <ul className="mt-4 space-y-2" data-testid={`list-report-${job.id}`}>
        {warns.filter(l => l !== review && !steps.includes(l)).map((l, i) => (
          <li key={"w" + i} className="flex gap-2 rounded-md bg-amber-500/10 p-2 text-sm text-amber-900 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            {l.text}
          </li>
        ))}
        {rep.lines
          .filter((l) => l.level !== "warn")
          .map((l, i) => (
            <li key={"i" + i} className="flex gap-2 text-sm">
              {l.level === "ok" ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              ) : (
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              )}
              <span>{l.text}</span>
            </li>
          ))}
      </ul>

      <Collapsible open={open} onOpenChange={setOpen} className="mt-4 rounded-lg border border-card-border">
        <CollapsibleTrigger asChild>
          <button className="flex w-full items-center justify-between px-3 py-2 text-sm hover-elevate" data-testid={`button-details-${job.id}`}>
            <span>
              Settings details{" "}
              <span className="text-muted-foreground">
                {`· ${rep.kept.length} kept · ${rep.replaced.length} adapted · ${rep.speeds.length} speed changes`}
              </span>
            </span>
            <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-3 border-t border-card-border p-3 text-xs">
          <Detail title="Speed and acceleration changes" items={rep.speeds} />
          <Detail title="Adapted to the printer" items={rep.replaced} />
          <Detail title="Designer settings kept" items={rep.kept} />
          <Detail title="Taken from the printer profile instead" items={rep.discarded} />
        </CollapsibleContent>
      </Collapsible>
      <PrinterParts target={rep.target}/>
    </div>
  );
}

function PlateDownloads({ job, parts }: { job: Job; parts: PlatePart[] }) {
  const T = useT();
  const [zipping, setZipping] = useState(false);
  const zipAll = async () => {
    setZipping(true);
    try {
      const { zipSync } = await import("fflate");
      const z: Record<string, [Uint8Array, { level: 0 }]> = {};
      for (const p of parts) z[p.name] = [new Uint8Array(await p.blob.arrayBuffer()), { level: 0 }];
      const url = URL.createObjectURL(new Blob([zipSync(z)], { type: "application/zip" }));
      const el = document.createElement("a");
      el.href = url;
      el.download = parts[0].name.replace(/_plate-\d+\.3mf$/i, "_plates.zip");
      document.body.appendChild(el);
      el.click();
      el.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } finally { setZipping(false); }
  };
  return (
    <div className="mt-3 space-y-2" data-testid={`plate-downloads-${job.id}`}>
      <ul className="space-y-2">
        {parts.map((p) => (
          <li key={p.plate}>
            <Button asChild variant="outline" className="h-auto min-h-11 w-full justify-start py-2">
              <a href={p.url} download={p.name} data-testid={`link-plate-${job.id}-${p.plate}`}>
                <Download className="mr-2 h-4 w-4 shrink-0" />
                <span><span>{T("Plate")}</span> <span translate="no">{p.plate}</span></span>
                <span translate="no" className="ml-auto truncate pl-2 font-mono text-xs text-muted-foreground">{fmtSize(p.size)}</span>
              </a>
            </Button>
          </li>
        ))}
      </ul>
      <Button className="min-h-11 w-full" onClick={zipAll} disabled={zipping} data-testid={`button-download-zip-${job.id}`}>
        {zipping ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
        <span>{T("Download all plates (.zip)")}</span>
      </Button>
    </div>
  );
}

function Detail({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <div className="mb-1 font-medium">
        {title} <span className="font-normal text-muted-foreground">({items.length})</span>
      </div>
      <div className="max-h-40 overflow-auto rounded bg-muted/60 p-2 font-mono leading-relaxed text-muted-foreground">
        {items.join(", ")}
      </div>
    </div>
  );
}
