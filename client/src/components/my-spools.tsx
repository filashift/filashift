import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useT } from "@/lib/i18n";
import { MAX_SPOOLS, SPOOL_MATERIALS, loadSpools, newSpool, saveSpools, useMySpools } from "@/lib/my-spools";

/** Spools the maker owns, kept only in this browser. Used to flag slots with no matching spool. */
export function MySpools() {
  const T = useT();
  const list = useMySpools();
  const [type, setType] = useState("PLA");
  const [color, setColor] = useState("#FFFFFF");
  const [name, setName] = useState("");
  const add = () => {
    const s = newSpool(type, color, name);
    if (!s) return;
    saveSpools([...loadSpools(), s]);
    setName("");
  };
  return <details className="group border-t border-card-border pt-4" data-testid="my-spools">
    <summary className="cursor-pointer text-sm font-semibold">
      {T("My spools")}{list.length > 0 && <span className="font-normal text-muted-foreground"> ({list.length})</span>}
    </summary>
    <div className="mt-3 space-y-3 text-sm">
      <p className="text-xs text-muted-foreground">{T("Add the spools you own. After each conversion, the summary shows which slots have a spool with the same material and a similar color. Saved only on this device; nothing is uploaded. It does not check reel size or whether a spool fits your feeder.")}</p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-xs font-medium">{T("Material")}
          <select className="min-h-11 rounded border bg-background px-2" value={type} onChange={(e) => setType(e.target.value)} data-testid="select-spool-material">
            {SPOOL_MATERIALS.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium">{T("Color")}
          <input type="color" className="h-11 w-14 cursor-pointer rounded border bg-background p-1" value={color} onChange={(e) => setColor(e.target.value)} data-testid="input-spool-color" />
        </label>
        <label className="grid min-w-0 flex-1 gap-1 text-xs font-medium">{T("Name (optional)")}
          <Input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} className="min-h-11" data-testid="input-spool-name" />
        </label>
        <Button type="button" variant="outline" className="min-h-11" onClick={add} disabled={list.length >= MAX_SPOOLS} data-testid="button-add-spool">{T("Add spool")}</Button>
      </div>
      {list.length > 0 && <>
        <ul className="space-y-1" data-testid="list-my-spools">
          {list.map((s) => <li key={s.id} className="flex items-center gap-2" data-testid="item-my-spool">
            <span aria-hidden="true" className="h-4 w-4 shrink-0 rounded-full border" style={{ backgroundColor: s.color }} />
            <span className="min-w-0 flex-1 truncate" translate="no">{s.type} · {s.color}{s.name ? ` · ${s.name}` : ""}</span>
            <button type="button" className="min-h-11 px-2 text-primary underline" onClick={() => saveSpools(loadSpools().filter((x) => x.id !== s.id))}
              aria-label={T("Remove {spool}", { spool: `${s.type} ${s.color}${s.name ? ` ${s.name}` : ""}` })}>{T("Remove")}</button>
          </li>)}
        </ul>
        <button type="button" className="min-h-11 text-left text-primary underline" onClick={() => saveSpools([])} data-testid="button-forget-spools">{T("Forget my spools")}</button>
      </>}
    </div>
  </details>;
}
