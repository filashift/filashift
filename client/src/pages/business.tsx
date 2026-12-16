import { useState } from "react";
import { ArrowDown, FileChartColumn, Layers, ScanSearch } from "lucide-react";
import BusinessInquiry, { type Service } from "@/components/business-inquiry";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useT } from "@/lib/i18n";
import { usePageMeta } from "@/lib/seo";
import { PATH_ROUTING } from "@/routing";

function SampleReport() {
  const T = useT();
  return <Dialog>
    <DialogTrigger asChild><Button variant="outline" className="border-white/60 bg-gunmetal text-white" data-testid="sample-business-report"><FileChartColumn />{T("Sample report")}</Button></DialogTrigger>
    <DialogContent translate="no" className="max-h-[90dvh] overflow-y-auto text-sm">
      <DialogTitle className="pr-6">{T("Sample report")}</DialogTitle>
      <DialogDescription>{T("Illustrative data for a fictional printer family. These are not measured results.")}</DialogDescription>
      <dl>{[[T("Projects converted"),100],[T("Sliced successfully"),94],[T("Rejected by the slicer"),6],[T("Color assignments preserved"),98]].map(([label,n])=>
        <div key={label} className="flex justify-between gap-2 border-b py-3"><dt>{label}</dt><dd className="shrink-0 font-semibold">{n} / 100</dd></div>)}</dl>
      <p>{T("Example method: convert 100 projects, slice each with the same profile and slicer version, then compare color assignments separately.")}</p>
      <p className="rounded-md bg-accent p-3">{T("Example failure: open fixture 017, select plate 2 and slice. The model extends beyond the bed. Review placement before retesting.")}</p>
      <p>{T("Sponsors fund the tests. FilaShift controls the method and reports failures, even when a sponsor pays.")}</p>
    </DialogContent>
  </Dialog>;
}

export default function Business() {
  const T = useT();
  const [choice,choose] = useState<{service:Service} | undefined>(() => {
    const query = PATH_ROUTING ? location.search : location.hash.split("?")[1];
    return new URLSearchParams(query).get("service") === "migration" ? {service:"migration"} : undefined;
  });
  const [sending,setSending] = useState(false);
  const intro = T("Move your 3MF library to a new printer fleet or find out which projects your slicer can handle before launch.");
  usePageMeta(T("FilaShift for Business"),intro);
  const offers = [
    {service:"migration",Icon:Layers,price:149,title:T("Print farms & education"),button:T("Request a migration quote"),
      text:T("Convert classroom or production projects for new printers. Get files grouped by printer and a list of projects that need attention.")},
    {service:"testing",Icon:ScanSearch,price:750,title:T("Manufacturer testing"),button:T("Request a testing quote"),
      text:T("See where your slicer accepts or rejects converted projects. Get an independent report with steps to reproduce each failure.")},
  ] as const;
  const faq = [
    [T("Can I still convert projects for free?"),T("Yes. The free converter stays available. These services cover migration work and independent testing for organizations.")],
    [T("What does a successful slice mean?"),T("The selected slicer completed the project with the tested profile and software version.")],
    [T("Can a sponsor pay for a passing result?"),T("No.")+" "+T("Sponsors fund the tests. FilaShift controls the method and reports failures, even when a sponsor pays.")],
  ];
  return <>
    <SiteHeader />
    <main translate="no" className="[overflow-wrap:anywhere]">
      <section className="relative isolate overflow-hidden bg-[#17212a] text-white">
        <div className="mx-auto max-w-6xl px-5 pt-10 md:py-16">
          <p className="font-mono text-xs uppercase tracking-widest text-sky-brand">{T("FilaShift for Business")}</p>
          <h1 className="my-5 text-[clamp(1.65rem,8.4vw,2.25rem)] font-extrabold leading-tight tracking-tight md:max-w-[58%] lg:text-[clamp(2.25rem,4.5vw,3.75rem)]">{T("3MF migration & compatibility testing")}</h1>
          <p className="text-lg text-slate-100 md:max-w-[48%]">{intro}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button className="bg-blue-600 text-white" onClick={()=>document.getElementById("business-services")?.focus()}>{T("Explore services")}<ArrowDown /></Button>
            <SampleReport />
          </div>
        </div>
        <div className="relative -z-10 h-60 md:absolute md:inset-y-0 md:right-0 md:h-full md:w-[75%]">
          <img src={(PATH_ROUTING?"/":"./")+"business-farm.webp"} alt="" data-decorative="true" className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-b from-[#17212a] via-transparent md:bg-gradient-to-r md:via-[#17212abf] md:to-transparent md:to-70%" />
        </div>
      </section>
      <div className="mx-auto max-w-6xl px-5 py-10">
        <h2 tabIndex={-1} id="business-services" className="scroll-mt-44 text-2xl font-bold">{T("Business services")}</h2>
        <div className="my-5 grid gap-5 md:grid-cols-2">
          {offers.map(({service,Icon,price,title,text,button})=><article key={service} className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-5 sm:p-7">
            <Icon className="size-10 rounded-lg bg-primary/10 p-2 text-primary" />
            <h3 className="text-xl font-bold">{title}</h3>
            <p className="mb-2 flex-1 text-muted-foreground">{text}</p>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-5">
              <strong>{T("From US${amount}",{amount:price})}</strong>
              <Button disabled={sending} className="h-auto whitespace-normal" data-testid={"quote-"+service} onClick={()=>choose({service})}>{button}</Button>
            </div>
          </article>)}
        </div>
        <p className="text-sm text-muted-foreground">{T("Checks use virtual slicers only. They do not verify a physical print or certify hardware.")}</p>
        {choice && <BusinessInquiry choice={choice} busy={sending} setBusy={setSending} />}
        <h2 className="mb-3 mt-10 text-2xl font-bold">{T("Common questions")}</h2>
        {faq.map(([q,a])=><details key={q} className="border-b py-4"><summary className="cursor-pointer font-semibold">{q}</summary><p className="mt-2">{a}</p></details>)}
      </div>
    </main>
    <SiteFooter />
  </>;
}
