import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { useT } from "@/lib/i18n";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Button } from "./ui/button";

export type Service = "migration" | "testing";
const fields = [
  ["name", "Contact name", 100], ["email", "Reply email", 200],
  ["organization", "Organization", 140], ["projects", "Number of projects", 7],
  ["printers", "Printer models", 250], ["slicer", "Slicer and version", 120],
] as const;

export default function BusinessInquiry({choice,busy,setBusy}: {choice:{service:Service}; busy:boolean; setBusy:(state:boolean)=>void}) {
  const T = useT();
  const [service,setService] = useState(choice.service);
  const [receipt,setReceipt] = useState("");
  const [error,setError] = useState("");
  const [invalid,setInvalid] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const lock = useRef(false);
  const retry = useRef<{payload:string;requestId:string}>();
  useEffect(() => {
    setService(choice.service);
    setReceipt("");
    heading.current?.focus({preventScroll:true});
    heading.current?.scrollIntoView({block:"start"});
  }, [choice]);
  useEffect(() => { if (receipt || error) status.current?.focus(); }, [receipt,error]);

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    const form = event.currentTarget;
    const data = Object.fromEntries(Array.from(new FormData(form),([k,v])=>[k,String(v).trim()]));
    const bad = !data.name ? "name" : !/^[^@\s]{1,64}@[^@\s]{1,190}\.[^@\s]{2,}$/.test(data.email) ||
      !(form.elements.namedItem("email") as HTMLInputElement).validity.valid ? "email" :
      data.projects && !/^[1-9][0-9]{0,6}$/.test(data.projects) ? "projects" : !data.message ? "message" : "";
    setInvalid(bad);
    setError("");
    if (bad) {
      (form.elements.namedItem(bad) as HTMLElement).focus();
      return;
    }
    lock.current = true;
    setBusy(true);
    const controller = new AbortController();
    const timeout = window.setTimeout(()=>controller.abort(),20000);
    try {
      const inquiry = {...data,language:T.lang};
      const payload = JSON.stringify(inquiry);
      if (retry.current?.payload !== payload) {
        const requestId = Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,"0")).join("");
        retry.current = {payload,requestId};
      }
      const requestId = retry.current.requestId;
      const res = await fetch("/api/business-inquiry", {
        method:"POST", headers:{"Content-Type":"application/json"}, credentials:"omit",
        referrerPolicy:"no-referrer", signal:controller.signal, body:JSON.stringify({...inquiry,requestId})
      });
      if (res.status === 429) { setError(T("Too many inquiries. Try again later or email us.")); return; }
      const result = await res.json();
      if (!res.ok || result.ok !== true || result.id !== "BIZ-"+requestId.slice(0,16).toUpperCase()) throw Error();
      retry.current = undefined;
      setReceipt(result.id);
    } catch {
      setError(T("We could not confirm receipt. Retry without changing the form or email us."));
    } finally {
      window.clearTimeout(timeout);
      lock.current = false;
      setBusy(false);
    }
  }
  function warning(key:string) {
    if (invalid!==key) return null;
    return <span id="biz-warning" role="alert" className="block text-destructive">
      {key==="email"?T("Enter a valid reply email."):key==="projects"?T("Enter a positive whole number or leave this blank."):T("Please complete this field.")}
    </span>;
  }
  const props = (name:string)=>({name,"aria-invalid":invalid===name,"aria-describedby":invalid===name?"biz-warning":undefined});
  return <section className="my-8 rounded-xl border bg-card p-5 sm:p-8" data-testid="business-inquiry">
    <h2 ref={heading} tabIndex={-1} className="scroll-mt-44 text-2xl font-bold">{T("Request a business quote")}</h2>
    {receipt ? <p role="status" ref={status} tabIndex={-1} className="mt-4 scroll-mt-44 break-words" data-testid="business-receipt">
      {T("We received your inquiry. Reference:")} <strong>{receipt}</strong>. {T("We’ll email you about scope and pricing. This is not an order. No payment is due.")}
    </p> : <form noValidate onSubmit={submit} onInput={()=>setInvalid("")} className="mt-4 space-y-4">
      <fieldset disabled={busy} className="grid min-w-0 gap-4 text-sm font-semibold sm:grid-cols-2">
        <label className="grid min-w-0 gap-1 sm:col-span-2">{T("Service requested")}
          <select name="service" className="h-11 w-full min-w-0 rounded-md border border-input bg-background px-2" value={service} onChange={e=>setService(e.target.value as Service)}>
            <option value="migration">{T("Print farms & education")}</option><option value="testing">{T("Manufacturer testing")}</option>
          </select>
        </label>
        {fields.map(([key,label,limit])=>{
          const required = key==="name" || key==="email";
          return <label key={key} className="min-w-0 space-y-1">
            <span>{T(label)} {!required && <span className="font-normal text-muted-foreground">{T("(optional)")}</span>}</span>
            <Input {...props(key)} required={required} maxLength={limit} type={key==="email"?"email":"text"}
              inputMode={key==="projects"?"numeric":undefined} autoComplete={required||key==="organization"?key:"off"} />
            {warning(key)}
          </label>;
        })}
        <label className="space-y-1 sm:col-span-2">{T("Project description")}
          <span className="block font-normal text-muted-foreground">{service==="migration"?T("What are you moving, and which printers will you use?"):T("Which printer profiles and slicer versions should we evaluate?")}</span>
          <Textarea {...props("message")} required maxLength={2000} rows={4} autoComplete="off" />
          {warning("message")}
        </label>
        <input hidden name="website" tabIndex={-1} autoComplete="off" />
      </fieldset>
      <p className="text-sm text-muted-foreground">{T("We’ll use these details to respond. Do not include student information, confidential files or payment details.")} <Link href="/privacy" target="_blank" rel="noopener" className="text-primary underline">{T("Privacy")}</Link></p>
      <p className="text-sm">{T("We issue a manual invoice only after you accept a written quote.")}</p>
      {error && <p role="alert" ref={status} tabIndex={-1} className="scroll-mt-44 text-sm">{error} <a className="break-all text-primary underline" href="mailto:support@jacksoncgc.com">support@jacksoncgc.com</a></p>}
      <Button type="submit" disabled={busy}>{busy?T("Sending…"):T("Send inquiry")}</Button>
    </form>}
  </section>;
}
