import { useEffect, type ReactNode } from "react";
import { JsonLink } from "@/components/json-link";
import { Link } from "wouter";
import { Mail, MessageSquareWarning, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { COMPANY, JtsEmblem, SiteFooter, SiteHeader, SOURCE_URL } from "@/components/site-chrome";
import { openReport } from "@/components/report-dialog";
import { useLang, useT } from "@/lib/i18n";
import { usePageMeta } from "@/lib/seo";
import { LEGAL_UPDATED, privacySections, termsSections } from "./legal";
import { PLACE } from "./legal-common";

const EMAIL = "support@jacksoncgc.com";

function Page({ title, intro, children, desc, indexed = true }: { title: string; intro?: ReactNode; children: ReactNode; desc?: string; indexed?: boolean }) {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [title]);
  usePageMeta(`${title} — FilaShift`, desc || (typeof intro === "string" ? intro : undefined), { alternates: indexed });
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        <h1 className="text-2xl font-bold tracking-tight" data-testid="text-page-title">
          {title}
        </h1>
        {intro && <p className="mt-3 text-muted-foreground">{intro}</p>}
        <div className="prose-info mt-8 space-y-8 text-[15px] leading-relaxed">{children}</div>
      </main>
      <SiteFooter />
    </div>
  );
}

function S({ h, children }: { h: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-base font-semibold">{h}</h2>
      <div className="space-y-3 text-muted-foreground [&_a]:text-primary [&_a]:underline-offset-2 hover:[&_a]:underline [&_li]:ml-5 [&_li]:list-disc [&_strong]:font-medium [&_strong]:text-foreground">
        {children}
      </div>
    </section>
  );
}


export function Source() {
  const T = useT();
  const sha: string = (import.meta as any).env.VITE_RELEASE_SHA || "";
  const pinned = /^[a-f0-9]{40}$/.test(sha);
  return <Page title={T("Source code")} indexed={false} intro={T("Conversion happens in your browser. Your 3MF and STL files are not uploaded to FilaShift.")}>
    <div translate="no" className="space-y-8">
      <S h={T("Source for this version")}>
        {pinned && <p><a download href={`/downloads/filashift-${sha}.tar.gz`}>{T("Download release source (.tar.gz)")}</a><br/>
          <span>{T("Revision")}: <code>{sha.slice(0,12)}</code></span></p>}
        <p><a href={pinned ? `${SOURCE_URL}/tree/${sha}` : SOURCE_URL} target="_blank" rel="noopener noreferrer">{T("Browse the source on GitHub")}</a></p>
      </S>
      <S h={T("License and credits")}>
        <p>{T("The software is released under the GNU AGPL, version 3 or later.")}{" "}
          <a href={`${SOURCE_URL}/blob/${pinned ? sha : "master"}/LICENSE`} target="_blank" rel="noopener noreferrer">{T("Read the license")}</a>{" · "}
          <a href={`${SOURCE_URL}/blob/${pinned ? sha : "master"}/NOTICE.md`} target="_blank" rel="noopener noreferrer">{T("Third-party and trademark notices")}</a></p>
      </S>
    </div>
  </Page>;
}

export function Privacy() {
  const lang = useLang(), T = useT();
  return (
    <Page title={T("Privacy")} intro={T("How FilaShift handles your files and data. Last updated {date}.", { date: {en:"December 2026",es:"diciembre de 2026",de:"Dezember 2026",fr:"décembre 2026"}[lang] })}>
      <div translate="no" className="contents">
        {privacySections(lang).map((x) => (
          <S key={x.h} h={x.h}>
            {x.body}
          </S>
        ))}
      </div>
    </Page>
  );
}

export function Terms() {
  const lang = useLang(), T = useT();
  return (
    <Page title={T("Terms of use")} intro={T("Last updated {date}.", { date: LEGAL_UPDATED[lang] })}>
      <div translate="no" className="contents">
        {termsSections(lang).map((x) => (
          <S key={x.h} h={x.h}>
            {x.body}
          </S>
        ))}
      </div>
    </Page>
  );
}

export function About() {
  const T = useT();
  return (
    <Page title="About FilaShift" intro="A free, private converter that moves 3D printing projects between printers, built in stages and tested in real slicers.">
      <S h="Why we built it">
        <p>
          Great models are often published for one printer. Opening a Bambu Lab project on a Flashforge, Snapmaker or Creality machine (or the other
          way round) usually means losing colors, plates or settings. FilaShift rewrites the project for your printer while keeping the geometry,
          painting, plates and the designer's important settings, and tells you exactly what changed.
        </p>
      </S>
      <S h="What makes it different">
        <ul>
          <li>Files never leave your device. No upload or account is needed.</li>
          <li>Works in both directions across 239 printers from 16 brands.</li>
          <li>A plain conversion report for every file, so nothing changes silently.</li>
          <li>Filament price comparison by the kilogram across brand stores.</li>
        </ul>
      </S>
      <S h="Who we are">
        <div className="flex items-start gap-4">
          <JtsEmblem className="h-12 shrink-0" />
          <p>
            FilaShift is built and operated by <strong>Jackson Technology Solutions LLC</strong>, a subsidiary of{" "}
            <strong>Jackson Consolidated Group of Companies LLC</strong>, based in Waukesha, Wisconsin.
          </p>
        </div>
      </S>
      <S h="Get in touch">
        <p>
          Found a file that doesn't convert well? Use <Link href="/contact">Contact</Link> or the report link on any converted file. Real-world
          examples are how FilaShift gets better.
        </p>
        <p translate="no">
          <Link href="/business" data-testid="link-about-business" className="font-semibold underline">
            {T("Explore business services for print farms, schools and manufacturers.")}
          </Link>
        </p>
      </S>
    </Page>
  );
}

export function Contact() {
  const lang = useLang();
  const T = useT();
  return (
    <Page title="Contact" intro="Questions, partnership ideas or a file that didn't convert well — we'd like to hear from you.">
      <Link href="/business" translate="no" className="font-semibold text-primary underline" data-testid="link-contact-business">{T("Request a business quote")}</Link>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-card-border bg-card p-5">
          <MessageSquareWarning className="h-5 w-5 text-primary" />
          <h2 className="mt-3 font-semibold">Report a problem</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Describe what went wrong. For conversion issues, use the link under the converted file so the details are filled in for you.
          </p>
          <Button className="mt-4" onClick={() => openReport()} data-testid="button-contact-report">
            Report a problem
          </Button>
        </div>
        <div className="rounded-xl border border-card-border bg-card p-5">
          <Mail className="h-5 w-5 text-primary" />
          <h2 className="mt-3 font-semibold">Email</h2>
          <p className="mt-1 text-sm text-muted-foreground">For everything else, including stores and brands that want to be listed.</p>
          <Button asChild variant="outline" className="mt-4">
            <a href={`mailto:${EMAIL}?subject=FilaShift`} data-testid="link-contact-email">
              {EMAIL}
            </a>
          </Button>
        </div>
      </div>
      <section id="security" aria-labelledby="security-heading" className="scroll-mt-24 rounded-xl border border-card-border bg-card p-5" data-testid="section-security">
        <ShieldCheck className="h-5 w-5 text-primary" />
        <h2 id="security-heading" className="mt-3 font-semibold">Security</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Found a vulnerability or another security problem in FilaShift? Email the details and the steps to reproduce it. Please give us time to fix it before you publish anything, and don't access other people's data or disrupt the site while testing.
        </p>
        <Button asChild variant="outline" className="mt-4">
          <a href={`mailto:${EMAIL}?subject=FilaShift%20security`} data-testid="link-security-email">
            {EMAIL}
          </a>
        </Button>
        <p className="mt-3 text-sm text-muted-foreground">
          Machine-readable contact details:{" "}
          <JsonLink href="/.well-known/security.txt" title="security.txt" className="text-primary underline-offset-2 hover:underline" testId="link-security-txt">
            security.txt
          </JsonLink>
        </p>
      </section>
      <p className="text-sm text-muted-foreground">
        FilaShift is operated by {COMPANY}, Waukesha, Wisconsin, USA. Please don't email project files you aren't allowed to share; a link to the
        model page is usually enough.
      </p>
      <address translate="no" className="mt-3 text-sm not-italic">
        <strong>{{ en: "Mailing address", es: "Dirección postal", de: "Postanschrift", fr: "Adresse postale" }[lang]}</strong><br />
        Jackson Technology Solutions LLC<br />{PLACE}
      </address>
    </Page>
  );
}
