"use client";

import { useState } from "react";
import Link from "next/link";
import { Clipboard, Code2, Terminal } from "lucide-react";
import { Button } from "@/shared/ui/button";

type Site = { id: string; name: string; domain: string | null; api_key: string };
type LoadState = "initial" | "loading" | "guest" | "ready" | "error";

export function InstallGuide({ origin }: { origin: string }) {
  const [mode, setMode] = useState<"code" | "agent">("code");
  const [state, setState] = useState<LoadState>("initial");
  const [sites, setSites] = useState<Site[]>([]);
  const [siteId, setSiteId] = useState("");
  const [message, setMessage] = useState("");
  const site = sites.find(item => item.id === siteId);
  const widgetKey = site?.api_key && /^[a-zA-Z0-9_-]+$/.test(site.api_key) ? site.api_key : "";
  const script = `<script src="${origin}/widget.js" data-api-key="${widgetKey || "YOUR_PUBLIC_WIDGET_KEY"}"></script>`;
  const prompt = [
    `Install the ReplyN website chat widget${site?.domain ? ` on ${site.domain}` : ""}.`,
    "Find the shared website layout or platform-wide footer. Add the following snippet once, just before the closing </body> tag, or use the platform's site-wide footer code field. For framework-specific script loading, preserve the URL and data-api-key attribute.",
    script,
    "If YOUR_PUBLIC_WIDGET_KEY is present, ask me for the widget snippet from ReplyN Settings. Do not request a password, private API key, or integration credential.",
    "On a preview page, verify that the chat launcher opens on desktop and mobile. Send a question from the brand's approved knowledge, confirm the reply and the saved conversation in ReplyN, then test the human handoff. Report the page and results.",
  ].join("\n\n");

  async function loadSites() {
    setState("loading");
    setMessage("");
    try {
      const response = await fetch("/api/sites", { cache: "no-store" });
      if (response.status === 401) {
        setState("guest");
        return;
      }
      if (!response.ok) throw new Error("Sites could not be loaded");
      const value: { sites: Site[] } = await response.json();
      setSites(value.sites);
      setSiteId(value.sites.length === 1 ? value.sites[0].id : "");
      setState("ready");
    } catch {
      setState("error");
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(mode === "code" ? script : prompt);
      setMessage(mode === "code" ? "Site code copied." : "Agent prompt copied.");
    } catch {
      setMessage("Clipboard unavailable. Select the text and copy it manually.");
    }
  }

  return (
    <div className="mt-5 space-y-4">
      <div className="rounded-lg border border-border p-4 text-sm">
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" disabled={state === "loading"} onClick={() => void loadSites()}>
            {state === "loading" ? "Loading sites…" : "Load my sites"}
          </Button>
          <Link href="/dashboard/settings" className="text-ring underline underline-offset-4">Open installation settings</Link>
        </div>
        {state === "guest" && <p className="mt-3">Sign in to load your site code. <Link href="/login?callbackUrl=%2Fsetup%3Fstep%3Dconnect" className="text-ring underline">Sign in</Link></p>}
        {state === "error" && <p role="alert" className="mt-3">Sites could not load. Try again.</p>}
        {state === "ready" && (sites.length ? (
          <label className="mt-3 grid gap-2">
            Select the website to install
            <select className="min-h-10 rounded-md border border-border bg-background px-2" value={siteId} onChange={event => {setSiteId(event.target.value); setMessage("");}}>
              <option value="">Choose a website</option>
              {sites.map(item => <option value={item.id} key={item.id}>{item.name}{item.domain ? ` · ${item.domain}` : ""}</option>)}
            </select>
          </label>
        ) : <p className="mt-3">No sites yet. <Link href="/dashboard/onboarding/new" className="text-ring underline">Create a brand website</Link></p>)}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Installation method">
        <Button type="button" variant={mode === "code" ? "secondary" : "outline"} aria-pressed={mode === "code"} onClick={() => {setMode("code"); setMessage("");}}><Code2 /> Embed code</Button>
        <Button type="button" variant={mode === "agent" ? "secondary" : "outline"} aria-pressed={mode === "agent"} onClick={() => {setMode("agent"); setMessage("");}}><Terminal /> Agent prompt</Button>
      </div>
      <p className="text-sm leading-6 text-muted-foreground">
        {mode === "code" ? "Add the script once, just before the closing </body> tag in your shared layout. If your platform has a site-wide footer code field, paste it there." : "Paste this prompt into the Agent that works on your website. It includes the installation location and the checks to run."}
      </p>
      {!widgetKey && <p className="text-sm text-muted-foreground">Example only. Load your site to get its public widget key.</p>}
      <textarea aria-label={mode === "code" ? "Widget embed code" : "Installation prompt for your Agent"} value={mode === "code" ? script : prompt} readOnly rows={mode === "code" ? 3 : 9}
        className="w-full rounded-lg border border-border bg-background p-3 font-mono text-xs leading-6" />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" disabled={mode === "code" && !widgetKey} onClick={() => void copy()}>
          <Clipboard /> {mode === "code" ? "Copy site code" : "Copy Agent prompt"}
        </Button>
        {site && widgetKey && <Link href={`/test-widget?site_id=${encodeURIComponent(site.id)}`} className="text-sm text-ring underline">Run a widget test</Link>}
        <p role="status" className="text-sm text-muted-foreground">{message}</p>
      </div>
    </div>
  );
}
