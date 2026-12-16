import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import { testSlice, type SliceInput, type SliceState } from "@/lib/test-slice";
import { Button } from "./ui/button";

export function TestSlice({input}:{input:SliceInput}) {
  const T = useT();
  const [state,set] = useState<SliceState>();
  const stop = useRef<()=>void>();
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const media = matchMedia("(min-width: 768px)");
    const change = () => { setDesktop(media.matches); if (!media.matches) {stop.current?.(); set(undefined);} };
    change();
    media.addEventListener("change", change);
    return () => {media.removeEventListener("change", change); stop.current?.();};
  }, []);
  const busy = state?.phase === "loading" || state?.phase === "slicing";
  function click() {
    stop.current?.();
    if (busy) { set(undefined); return; }
    try { stop.current = testSlice(input, set); } catch { set({phase:"failed"}); }
  }
  if (!desktop) return <p className="text-xs text-muted-foreground" data-testid="slice-mobile">{T("Test slicing is available on desktop.")}</p>;
  return <div className="space-y-1.5 border-t pt-3" data-testid="test-slice">
    <Button type="button" variant="outline" size="sm" data-testid="slice-start" onClick={click}>
      {busy ? T("Cancel") : T("Test slice in your browser")}
    </Button>
    <p className="text-xs text-muted-foreground">{T("OrcaSlicer 2.5.4 · Virtual slice, not a print. About 4 MB on first use.")}</p>
    <div role="status" data-testid="slice-status" data-state={state?.phase ?? "idle"}>
      {state?.phase === "loading" && <>{T("Loading slicer…")} {state.percent}%</>}
      {state?.phase === "slicing" && T("Slicing locally…")}
      {state?.phase === "large" && T("Too large to test in this browser. Open the download in your slicer.")}
      {state?.phase === "failed" && T("Test slice unavailable. Try again or open the download in your slicer.")}
      {state?.phase === "timeout" && T("Test slice timed out. Open the download in your slicer.")}
      {state?.phase === "incompatible" && T("OrcaSlicer 2.5.4 cannot read this printer’s start code. Test the download in Bambu Studio.")}
      {state?.phase === "done" && state.plates.map(p => <p key={p.plate} data-testid="slice-plate">
        <strong>{T("Plate")} {p.plate}: {p.ok ? T("Slice passed") : T("Slice failed")}</strong>
        {p.ok ? <> · {p.time} · {p.grams?.toLocaleString(T.lang,{maximumFractionDigits:2})} g · {p.layers} {T("layers")}</> :
          <span className="block whitespace-pre-wrap" translate="no">{p.error}</span>}
      </p>)}
    </div>
  </div>;
}
