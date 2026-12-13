import { useEffect, useMemo, useState } from "react";
import { JsonLink } from "@/components/json-link";
import { BadgeCheck, Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { rankPrinter } from "@/lib/printer-rank";
import type { PrinterIndexEntry } from "@/engine/types";
import { cn } from "@/lib/utils";
import { translateUi, useT } from "@/lib/i18n";
import demo from "../../public/samples/test-results.json";
import { verifiedZrPla, ZR_PLA_LABEL, ZR_MIX_NOTE } from "@/lib/zr-verification";
import { RequestPrinterButton } from "@/components/printer-request";
import { loadTested, testedNow } from "@/lib/home-data";

/** Shown first, in this order, under "Popular". */
const FEATURED = ["flashforge-creator-5-pro", "snapmaker-u1", "flashforge-ad5x", "flashforge-adventurer-5m", "flashforge-creator-5"];

export function slotLabel(p: Pick<PrinterIndexEntry, "slots" | "slotUnit">) {
  if (p.slots <= 1) return "1 filament";
  const u = p.slotUnit || "";
  if (/\d/.test(u)) return u;
  if (/extruder|toolchanger|IDEX|multi-color/i.test(u)) return `${p.slots} slots · ${u}`;
  return `${p.slots} slots · ${u || "multi-material"}`;
}

export interface TestedDoc {
  date: string;
  baselineNote?: string;
  slicers: Record<string, string>;
  samples: string[];
  printers: Record<string, { date?: string; ok: boolean; passed: number; tests: number; note?: string; slicer?: string; outputs?: Record<string, { ok: boolean; passed: number; tests: number; note?: string }> }>;
}
/** Baseline matrix plus separately dated evidence; only passes from the standard suite count. */
export function useTested(): TestedDoc | null {
  const [d, setD] = useState<TestedDoc | null>(() => testedNow() ?? null);
  useEffect(() => {
    loadTested().then(setD);
  }, []);
  return d;
}
/** `output`: the slicer the converted file is for (Prusa printers can get PrusaSlicer or OrcaSlicer files). */
export function testedLabel(d: TestedDoc | null, p: Pick<PrinterIndexEntry, "id" | "slicer">, output?: string): string | null {
  const t = d?.printers[p.id];
  if (!d || !t) return null;
  const sl = output || t.slicer || p.slicer || "OrcaSlicer";
  const row = t.outputs ? t.outputs[sl] : sl === (t.slicer || p.slicer || "OrcaSlicer") ? t : undefined;
  if (!row?.ok || !row.tests || row.passed !== row.tests) return null;
  const v = d.slicers[sl] || "";
  const when = new Date((t.date || d.date) + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", year: "numeric" });
  return `Slicer-tested: sample projects converted for this printer sliced without errors in ${sl} ${v.replace(/^0/, "")} (${when}).`;
}

export function TestedBadge({ id, slicer, className }: { id: string; slicer?: string; className?: string }) {
  const d = useTested();
  const label = testedLabel(d, { id, slicer: slicer as any }, slicer);
  if (!label) return null;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary", className)} title={label} data-testid={`badge-tested-${id}`}>
      <BadgeCheck className="h-3.5 w-3.5" />
      Slicer-tested
    </span>
  );
}

// tested.json sample descriptions are English; other languages get a short translated label
const SAMPLES: [string, string][] = [
  ["4-color painted", "4-color painted Bambu Studio project (X1 Carbon, PLA and PETG)"],
  ["4-color Orca", "Four-color OrcaSlicer project (Flashforge AD5X, PLA)"],
  ["2-object", "PrusaSlicer project with two objects and a color change (MK4S MMU3, PLA)"],
  ["PrusaSlicer output also", "For PrusaSlicer output: two multicolor MakerWorld projects (P1S, PLA)"],
];
const sampleLabel = (T: ReturnType<typeof useT>, s: string) => {
  const k = T.lang === "en" ? undefined : SAMPLES.find(([p]) => s.startsWith(p))?.[1];
  return k ? T(k) : s;
};

export function TestedNote({ id, model, slicer, output }: { id: string; model:string; slicer?: string; output?: string }) {
  const d = useTested();
  const T=useT(), p=d?.printers[id], sl=output||p?.slicer||slicer||"OrcaSlicer";
  if (d && id.startsWith("wondermaker-") && !p?.tests) return <p data-testid="unverified-printer" className="mt-2 rounded-lg border p-3 text-sm">{T("Unverified")}: {T("Manufacturer profile only. No destination-slicer test is recorded for this model.")}</p>;
  const row=p?.outputs?p.outputs[sl]:p && (p.slicer||slicer)===sl?p:undefined;
  const exact=demo.results.find(r=>r.id===id&&r.slicer===sl);
  if(!row || !d) return <p className="mt-2 text-xs text-muted-foreground">{T("No recorded result for this output.")}</p>;
  const pla = verifiedZrPla(id, sl, d.slicers[sl], row, p?.date || d.date);
  return <details key={id+sl} translate="no" className="mt-2 rounded-lg border p-2 text-xs" data-testid="text-tested-note">
    <summary className="cursor-pointer font-semibold text-primary" data-testid={`badge-tested-${id}`}>
      {pla ? T(ZR_PLA_LABEL) : row.ok ? T(id === "wondermaker-zr-ultra" && sl === "OrcaSlicer" ? "OrcaSlicer-tested" : "Slicer-tested") : T(row.passed ? "Partial pass" : "Not yet passed")} · {T("View result")}
    </summary>
    <div className="mt-2 space-y-1.5">
      <p><b>{model}</b> · {sl} {d.slicers[sl]||""} · {p?.date || d.date}</p>
      <p>{T("{passed} of {tests} slice tests passed for this output.",{passed:row.passed,tests:row.tests})}</p>
      {(pla || row.note) && <p>{T(pla ? ZR_MIX_NOTE : row.note!)}</p>}
      {d.baselineNote && (p?.date || d.date) === d.date && sl !== "PrusaSlicer" && <p>{T(d.baselineNote)}</p>}
      <p>{T("Source projects in the test suite:")}</p>
      <ul className="list-disc pl-4">{d.samples.filter(s=>sl==="PrusaSlicer"||!s.startsWith("PrusaSlicer output only")&&!s.startsWith("PrusaSlicer output also")).map(s=><li key={s}>{sampleLabel(T,s)}</li>)}</ul>
      <p>{T("The total includes tested nozzle variants. These results apply to the sample projects.")}</p>
      <JsonLink className="text-primary underline" href="/profiles/tested.json" title={T("Test data (JSON)")}>{T("Test data (JSON)")}</JsonLink>
      {exact&&<p className="border-t pt-2"><b>{T("Separate test: two-color FS nameplate.")}</b>{" "}{T("The PrusaSlicer source was converted and produced G-code with both colors in")} {exact.slicer} {exact.version} · {demo.date}. <JsonLink className="text-primary underline" href="/samples/test-results.json" title={T("Sample result")}>{T("Sample result")}</JsonLink></p>}
    </div></details>;
}

const keywordsFor = (p: PrinterIndexEntry) => (p.vendor === "WonderMaker" ? ["wondermakers", "wonder makers"] : undefined);

export function PrinterPicker({
  printers,
  value,
  onChange,
  testId = "button-printer-picker",
  placeholder = "Choose a printer",
  exclude,
  showWonderMakerShortcut = false,
}: {
  printers: PrinterIndexEntry[];
  value: string;
  onChange: (id: string) => void;
  testId?: string;
  placeholder?: string;
  /** printers already chosen elsewhere (shown checked and not selectable) */
  exclude?: string[];
  showWonderMakerShortcut?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const current = printers.find((p) => p.id === value);
  const tested = useTested();

  const groups = useMemo(() => {
    const popular = [
      ...FEATURED.map((id) => printers.find((p) => p.id === id)).filter(Boolean),
      ...printers.filter((p) => p.popular && !FEATURED.includes(p.id)),
    ] as PrinterIndexEntry[];
    const byVendor = new Map<string, PrinterIndexEntry[]>();
    for (const p of printers) {
      if (!byVendor.has(p.vendor)) byVendor.set(p.vendor, []);
      byVendor.get(p.vendor)!.push(p);
    }
    const vendors = Array.from(byVendor.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    vendors.forEach(([, list]) => list.sort((a, b) => a.model.localeCompare(b.model, undefined, { numeric: true })));
    return { popular, vendors };
  }, [printers]);
  // One ranking rule for the whole list: matching printers sorted by score inside each brand, brands by their best match.
  // The picker sorts here (shouldFilter off) so cmdk and React never reorder the same nodes.
  const vendors = useMemo(() => {
    const q = search.trim();
    if (!q) return groups.vendors;
    const ranked = groups.vendors.map(([v, list]) => {
      const scored = list.map((p) => [p, rankPrinter(`${p.id} ${p.model} ${p.vendor}`, q, keywordsFor(p))] as const).filter(([, n]) => n > 0);
      scored.sort((a, b) => b[1] - a[1]);
      return [v, scored.map(([p]) => p), scored[0]?.[1] ?? 0] as const;
    }).filter(([, list]) => list.length);
    ranked.sort((a, b) => b[2] - a[2]);
    return ranked.map(([v, list]) => [v, list] as [string, PrinterIndexEntry[]]);
  }, [groups, search]);

  const item = (p: PrinterIndexEntry, key: string) => (
    <CommandItem
      key={key}
      value={`${key} ${p.model} ${p.vendor}`}
      keywords={keywordsFor(p)}
      disabled={exclude?.includes(p.id)}
      onSelect={() => {
        onChange(p.id);
        setOpen(false);
      }}
      data-testid={`option-printer-${p.id}`}
      className="flex flex-wrap items-center gap-x-2 gap-y-0.5 sm:flex-nowrap"
    >
      <Check className={cn("h-4 w-4 shrink-0", value === p.id || exclude?.includes(p.id) ? "opacity-100" : "opacity-0")} />
      <span className="flex-1 truncate">{p.model}</span>
      {tested?.printers[p.id]?.ok && <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-primary" aria-label="Slicer-tested" />}
      {tested?.printers[p.id] && !tested.printers[p.id].ok && <span className="text-xs text-muted-foreground">{tested.printers[p.id].passed ? "Partial pass" : tested.printers[p.id].tests ? "Not yet passed" : "Unverified"}</span>}
      <span className="basis-full pl-6 font-mono text-xs text-muted-foreground sm:basis-auto sm:pl-0">
        {p.bed[0]}×{p.bed[1]} mm · {translateUi(p.slots === 1 ? "1 filament" : `${p.slots} slots`)}
      </span>
    </CommandItem>
  );

  return (
    <Popover open={open} onOpenChange={(next) => { if (next) setSearch(""); setOpen(next); }}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label={current ? current.model : printers.length ? placeholder : "Loading printers…"}
          className="h-auto w-full justify-between py-2.5 text-left"
          data-testid={testId}
        >
          {current ? (
            <span className="flex min-w-0 flex-col">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="whitespace-normal break-words font-medium">{current.model}</span>
              </span>
              <span className="truncate text-xs font-normal text-muted-foreground">
                {Math.round(current.bed[0])} × {Math.round(current.bed[1])} × {Math.round(current.height)} mm · {slotLabel(current)}
              </span>
            </span>
          ) : (
            <span className="text-muted-foreground">{printers.length ? placeholder : "Loading printers…"}</span>
          )}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      {showWonderMakerShortcut && printers.some(p => p.vendor === "WonderMaker") && (
        <button type="button" aria-haspopup="dialog" aria-expanded={open && search === "WonderMaker"}
          data-testid="filter-wondermaker-printers" translate="no"
          className="mt-2 rounded-full border border-border px-2.5 py-1 text-xs hover:border-primary hover:text-primary"
          onClick={() => { setSearch("WonderMaker"); setOpen(true); }}>
          WonderMaker ZR / ZR Ultra / ZR Ultra S
        </button>
      )}
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-1rem)] p-0" collisionPadding={8} align="start">
        <Command shouldFilter={false}>
          <CommandInput placeholder={`Search ${printers.length} printers…`} value={search} onValueChange={setSearch} data-testid="input-printer-search" />
          <CommandList className="max-h-[360px]">
            <CommandEmpty className="px-3 py-5 text-center text-sm" data-testid="printer-search-empty">
              <p>No printer found.</p>
              <p className="mt-1 text-xs text-muted-foreground">Ask us to add it. We only list printers whose converted files slice in their own slicer.</p>
              <RequestPrinterButton className="mt-3" search={search} onBeforeOpen={() => setOpen(false)} />
            </CommandEmpty>
            {!search.trim() && <CommandGroup heading="Popular">{groups.popular.map((p) => item(p, `pop-${p.id}`))}</CommandGroup>}
            {vendors.map(([vendor, list]) => (
              <CommandGroup key={vendor} heading={vendor}>
                {list.map((p) => item(p, p.id))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
