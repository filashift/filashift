import { Check, CircleAlert, Wrench } from "lucide-react";
import { TestSlice } from "./test-slice";
import type { SliceInput } from "@/lib/test-slice";
import type { Analysis, CheckId, CheckStatus, ConvertReport } from "@/engine/types";
import { sourceEstimate } from "@/engine/estimate";
import { trReport, useT } from "@/lib/i18n";
import { matchSpool, useMySpools, type Spool } from "@/lib/my-spools";

type T = ReturnType<typeof useT>;
type Group = ConvertReport["filaments"][number];

const fromText = (T: T, f: Group, source?: Analysis) => f.from.map(i => {
  const fil = source?.filaments.find(s => s.index === i);
  return [T("File filament") + " " + i, source?.partLabels?.[i]?.join(", "), fil?.color].filter(Boolean).join(" · ");
}).join(" + ");
/** "1, 3 of 4" when only some plates were exported. */
export const platesText = (T: T, report: ConvertReport) => report.plates ? `${report.plates.included.join(", ")} ${T("of")} ${report.plates.total}` : "";
const spoolText = (s: Spool) => `${s.type} · ${s.color}${s.name ? ` · ${s.name}` : ""}`;

/** Plain-text load list built from the completed report; the converted 3MF is not touched. */
export function loadListText(T: T, report: ConvertReport, source: Analysis | undefined, groups: Group[], spools: Spool[]): string {
  const out = [T("FilaShift load list"), `${T("Converted file")}: ${report.outputName}`, `${T("Target profile")}: ${report.target} · ${report.process}`];
  if (report.plates) out.push(`${T("Plates included")}: ${platesText(T, report)}`);
  out.push("");
  for (const f of [...groups].sort((a, b) => a.slot - b.slot)) {
    out.push(`${T(f.from.length > 1 ? "Shared slot" : "Slot")} ${f.slot}: ${[f.type, f.color, f.preset].filter(Boolean).join(" · ")}`);
    out.push(`  ${T("From")}: ${fromText(T, f, source)}`);
    if (spools.length) {
      const m = matchSpool(spools, f.type, f.color);
      out.push(`  ${m ? `${T("In My spools")}: ${spoolText(m)}` : T("Not in My spools")}`);
    }
  }
  out.push("", T("Before printing, check the loaded spools, slot assignments, and first layer in your slicer."));
  if (spools.length) out.push(T("My spools matches compare material and approximate color only, not reel size or feeder fit."));
  return out.join("\r\n") + "\r\n";
}

function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** ": ", or a no-break space before the colon in French */
const colon = (T: T) => (T.lang === "fr" ? "\u00a0: " : ": ");
const CHECKS: [CheckId, string][] = [
  ["bed", "Fits the bed"], ["slots", "Filament slots"], ["nozzle", "Nozzle"],
  ["limits", "Machine limits"], ["temps", "Filament temperatures"], ["plate", "Build plate"],
];
const STATUS: Record<CheckStatus, string> = { pass: "OK", adjusted: "Adjusted for this printer", check: "Check in your slicer" };

const duration = (s: number) => { const m = Math.round(s / 60), h = Math.floor(m / 60); return h ? `${h} h ${m % 60} min` : `${m} min`; };

function SourceEstimate({ T, report, source }: { T: T; report: ConvertReport; source?: Analysis }) {
  const e = sourceEstimate(report, source);
  if (!e) return null;
  const from = source?.sourcePrinter || source?.sourceSlicer;
  return <p data-testid="summary-estimate">
    <strong>{T("Original slice estimate")}: </strong>
    {duration(e.seconds)} · {Number(e.grams.toFixed(1)).toLocaleString(T.lang)} g
    <span className="block text-xs text-muted-foreground">{from ? `${T("Sliced for")} ${from}. ` : ""}{T("Time and filament change on your printer. Slice the converted file for its own numbers.")}</span>
  </p>;
}

/** One line when the project has more colors than the slots it prints from. */
function ColorPlan({ T, plan }: { T: T; plan: NonNullable<ConvertReport["colorPlan"]> }) {
  if (plan.colors <= plan.slots) return null;
  const v = { colors: plan.colors, slots: plan.slots, pauses: plan.pauses };
  const head = T(plan.slots === 1 ? "{colors} colors on 1 slot" : "{colors} colors on {slots} slots", v);
  const tail = plan.pauses ? T(plan.pauses === 1 ? "1 filament-change pause" : "{pauses} filament-change pauses", v) : T("colors that share a slot print in the same filament");
  return <p data-testid="summary-color-plan"><strong>{head}</strong>{colon(T)}{tail}</p>;
}

/** Ready-to-slice checks from the completed report. They read the file; they are not a slice. */
function ReadyChecks({ T, checks }: { T: T; checks: NonNullable<ConvertReport["checks"]> }) {
  return <div data-testid="summary-checks">
    <p className="font-medium">{T("Ready-to-slice checks")}</p>
    <ul className="mt-1 grid gap-x-4 gap-y-0.5 sm:grid-cols-2">{CHECKS.map(([id, label]) => {
      const st = checks[id];
      const Icon = st === "pass" ? Check : st === "adjusted" ? Wrench : CircleAlert;
      return <li key={id} data-testid={`summary-check-${id}`} data-status={st} className="flex min-w-0 items-start gap-1.5">
        <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0">{T(label)}{colon(T)}<span className={st === "check" ? "font-medium" : "text-muted-foreground"}>{T(STATUS[st])}</span></span>
      </li>;
    })}</ul>
    <p className="mt-1 text-xs text-muted-foreground">{T("These checks read the converted file. Slicing it confirms the result.")}</p>
  </div>;
}

/** Output slots come from the completed report, never the editable mapping controls. */
export function DownloadSummary({ report, source, slice }: { report: ConvertReport; source?: Analysis; slice?: SliceInput }) {
  const T = useT();
  const spools = useMySpools();
  const groups = report.filaments.filter(f => f.from.length)
    .sort((a, b) => Number(b.from.length > 1) - Number(a.from.length > 1));
  const warnings = report.lines.filter(l => l.level === "warn");
  const listName = `${(report.outputName || "filashift").replace(/\.3mf$/i, "")}-load-list.txt`;
  return <section translate="no" aria-label={T("What changed?")} data-testid="download-summary"
    className="my-3 min-w-0 space-y-2 rounded-lg border border-card-border bg-muted/40 p-3 text-sm [overflow-wrap:anywhere]">
    <h4 className="font-semibold">{T("What changed?")}</h4>
    {report.checks && <ReadyChecks T={T} checks={report.checks} />}
    {slice && <TestSlice input={slice} />}
    <SourceEstimate T={T} report={report} source={source} />
    {report.colorPlan && <ColorPlan T={T} plan={report.colorPlan} />}
    {warnings.length > 0 && <p className="text-amber-900 dark:text-amber-200">
      <strong>{T("Needs your attention")} ({warnings.length}): </strong>{trReport(T.lang, warnings[0].text)}
    </p>}
    {groups.length > 0 && <ul className="space-y-1">{groups.map(f => {
      const m = spools.length ? matchSpool(spools, f.type, f.color) : null;
      return <li key={f.slot} data-testid={`summary-slot-${f.slot}`}>
        <strong>{T(f.from.length > 1 ? "Shared slot" : "Slot")} {f.slot}</strong>
        {": "}{fromText(T, f, source)}
        {spools.length > 0 && <span className="block text-xs text-muted-foreground" data-testid={`summary-spool-${f.slot}`}>
          {m ? `${T("In My spools")}: ${spoolText(m)}` : `${T("Not in My spools")} (${f.type} · ${f.color})`}
        </span>}
      </li>;
    })}</ul>}
    {!!source?.hasPaint || !source?.usedKnown || !groups.length ? <p>{T("Part assignments are not verified here. Inspect the sliced preview.")}</p> : null}
    <p><strong>{T("Target profile")}: </strong>{report.target} · {report.process}</p>
    {report.plates && <p data-testid="summary-plates"><strong>{T("Plates included")}: </strong>{platesText(T, report)}</p>}
    {report.discarded.length > 0 && <div className="text-xs" data-testid="summary-profile-settings">
      <p><strong>{T("Taken from the printer profile instead")}: </strong>
        {report.discarded.slice(0, 3).join(", ")}</p>
      {report.discarded.length > 3 && <details className="mt-1">
        <summary className="w-fit cursor-pointer text-primary">{T("Additional settings")} ({report.discarded.length - 3})</summary>
        <p className="mt-1">{report.discarded.slice(3).join(", ")}</p>
      </details>}
    </div>}
    {groups.length > 0 && <button type="button" className="min-h-11 text-left text-primary underline" data-testid="button-load-list"
      onClick={() => downloadText(listName, loadListText(T, report, source, groups, spools))}>{T("Download load list (.txt)")}</button>}
    <p className="text-xs text-muted-foreground">{T("Before printing, check the loaded spools, slot assignments, and first layer in your slicer.")}</p>
  </section>;
}
