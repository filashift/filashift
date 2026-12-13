// Test-data and other raw-file links (JSON, plain text). A plain link replaces the converter with raw JSON, and in a home-screen web app
// (standalone, no browser bar) there is no way back. Clicking opens the data in a dialog instead; the href stays
// for long-press, new-tab and no-JS use.
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useT } from "@/lib/i18n";

export function JsonLink({ href, title, className, testId, children }: { href: string; title: string; className?: string; testId?: string; children: ReactNode }) {
  const T = useT();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const [err, setErr] = useState(false);
  const isJson = /\.json(\?|$)/.test(href);
  const show = () => {
    setOpen(true);
    if (text !== null) return;
    setErr(false);
    fetch(href).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.text(); })
      .then((t) => setText(isJson ? JSON.stringify(JSON.parse(t), null, 2) : t)).catch(() => setErr(true));
  };
  return <>
    <a className={className} href={href} target="_blank" rel="noopener noreferrer" data-testid={testId} data-file-link=""
      onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); show(); }}>{children}</a>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="flex max-h-[90vh] w-[calc(100vw-1rem)] max-w-3xl flex-col" data-testid="dialog-json">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="break-all font-mono text-xs">{href}</DialogDescription>
        </DialogHeader>
        <pre className="min-h-0 flex-1 overflow-auto rounded border bg-muted p-2 text-xs" translate="no" data-testid="text-json">
          {err ? T("Could not load the test data.") : text ?? T("Loading…")}
        </pre>
        <DialogFooter className="gap-2">
          <Button asChild variant="outline"><a href={href} download data-testid="link-json-download">{isJson ? T("Download JSON") : T("Download file")}</a></Button>
          <Button onClick={() => setOpen(false)} data-testid="button-json-close">{T("Close")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
