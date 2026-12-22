"use client";
import { useRef,useState } from "react";
import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { TextField,TextAreaField,SelectField } from "@/shared/ui/field";
import { InlineFeedback } from "@/shared/ui/feedback";
import { requestJson } from "@/shared/http/client";
import { trackPilotRequestSubmitted } from "@/surfaces/website/public-analytics";
import type { PilotReceipt } from "../contracts";
import { resolvePilotSource } from "../pilot-source";
export function PilotForm(){
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[receipt,setReceipt]=useState<PilotReceipt|null>(null);
 const request=useRef<{id:string;payload:string}|null>(null);
 const trackedReceipt = useRef<string | null>(null);
 async function submit(event: React.FormEvent<HTMLFormElement>) {
  event.preventDefault();
  if (busy) return;

  const form = new FormData(event.currentTarget);
  const source = resolvePilotSource(new URLSearchParams(location.search).get("source"));
  const payload = JSON.stringify({
   name: form.get("name"),
   email: form.get("email"),
   website: form.get("website"),
   market: form.get("market"),
   need: form.get("need"),
   consultationVolume: form.get("consultationVolume"),
   company_website: form.get("company_website"),
   contactConsent: form.get("contactConsent") === "on",
   source,
  });
  if (request.current?.payload !== payload) request.current = { id: crypto.randomUUID(), payload };

  setBusy(true);
  setError("");
  try {
   const { receipt } = await requestJson<{ receipt: PilotReceipt }>("/api/pilot/requests", {
    method: "POST",
    headers: { "Idempotency-Key": request.current.id },
    body: payload,
   });
   setReceipt(receipt);
   // A retry can be the first time this form receives the saved receipt.
   if (receipt.status === "received" && receipt.reference && trackedReceipt.current !== receipt.reference) {
    trackedReceipt.current = receipt.reference;
    trackPilotRequestSubmitted(source);
   }
  } catch (error) {
   setError(error instanceof Error ? error.message : "Please try again.");
  } finally {
   setBusy(false);
  }
 }
 if(receipt)return <div className="grid gap-6"><InlineFeedback tone="success">Your request has been saved.</InlineFeedback><div><h2 className="text-xl font-semibold">Next: agree on the pilot scope</h2><p className="mt-3 text-sm leading-7 text-muted-foreground">Keep this reference: <span className="break-all font-mono text-foreground">{receipt.reference}</span>. This confirms receipt in our system. It does not activate a subscription, verify domain ownership, or confirm email delivery.</p></div><p className="text-sm leading-7 text-muted-foreground">We will review your website and questions before agreeing on approved sources, the human contact route, service fees and acceptance checks. No search traffic or answer accuracy is guaranteed.</p><div className="flex flex-wrap gap-3"><Button nativeButton={false} render={<Link href="/register?callbackUrl=%2Fdashboard"/>}>Create your workspace</Button><Button variant="outline" nativeButton={false} render={<Link href="/"/>}>Back to website</Button></div></div>;
 return <form onSubmit={submit} className="grid gap-5">
  <div className="grid gap-5 sm:grid-cols-2"><TextField label="Your name" name="name" autoComplete="name" maxLength={100} required disabled={busy}/><TextField label="Work email" name="email" type="email" autoComplete="email" maxLength={254} required disabled={busy}/></div>
  <TextField label="Brand website" name="website" type="url" placeholder="https://your-brand.com" maxLength={500} required disabled={busy} hint="Public checks cannot reveal private traffic or Google Search Console data."/>
  <div className="grid gap-5 sm:grid-cols-2"><SelectField label="Target market" name="market" disabled={busy}><option>United States</option><option>Europe</option><option>Global</option></SelectField><SelectField label="Customer questions in the last 30 days" name="consultationVolume" disabled={busy}><option value="unknown">Not measured yet</option><option value="0-20">0–20</option><option value="21-100">21–100</option><option value="100+">More than 100</option></SelectField></div>
  <TextAreaField label="What do you need help with?" name="need" minLength={8} maxLength={1800} required disabled={busy} placeholder="For example: international delivery questions, return policy, or unanswered product questions." hint="Do not include customer conversations, passwords, API keys or personal order details."/>
  <div hidden aria-hidden="true"><label htmlFor="company-website">Leave this empty</label><input id="company-website" name="company_website" tabIndex={-1} autoComplete="off"/></div>
  <label className="flex items-start gap-3 text-sm leading-6 text-muted-foreground"><input type="checkbox" name="contactConsent" required disabled={busy} className="mt-1 accent-purple-500"/><span>I allow the team to use this information to review and contact me about this request. I understand this is for the pilot request. <Link href="/privacy" className="font-medium text-ring underline underline-offset-2">Privacy notice</Link></span></label>
  {error&&<InlineFeedback tone="danger">{error}</InlineFeedback>}
  <Button type="submit" disabled={busy} className="h-10">{busy?'Saving your request…':'Request a Brand Support Review'}</Button>
  <p className="text-xs leading-6 text-muted-foreground">A guided pilot starts with one brand website. Scope, costs and launch checks are agreed before service begins.</p>
 </form>;
}
