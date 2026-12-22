"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Check, Code2, Rocket, MessageCircle, PanelsTopLeft } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { InstallGuide } from "./install-guide";
import { SupportReplay } from "./support-replay";

const steps = [
  { id: "experience", label: "Experience", icon: MessageCircle, title: "See how ReplyN answers", description: "Send an example question. See the answer, the ReplyN guide that supports it, and what the shopper can do next." },
  { id: "configure", label: "Configure", icon: BookOpen, title: "Prepare your brand’s answers", description: "Create a workspace for your website. Add the product and policy information your team approves, and choose who handles questions that need a person." },
  { id: "connect", label: "Connect", icon: Code2, title: "Put the chat on your website", description: "Use your site’s embed code or ask your website Agent to install it. Test the widget before inviting shoppers." },
  { id: "launch", label: "Launch", icon: Rocket, title: "Check your setup before launch", description: "Run a test in your own workspace to verify answers, saved conversations, and the human handoff." },
] as const;

const materials = ["Product information and approved FAQs", "Shipping and return policies", "A person to handle exceptions"];
const launchChecks = ["Ask a question covered by an approved policy", "Check that the conversation appears in your workspace", "Send an exception through your human handoff route"];

export function SetupGuide({ origin }: { origin: string }) {
  const [step, setStep] = useState(0);
  const [checked, setChecked] = useState<string[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusNextStep = useRef(false);
  const current = steps[step];

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("step");
    const index = steps.findIndex(item => item.id === (id === "pay" ? "launch" : id));
    if (index >= 0) setStep(index);
  }, []);

  useEffect(() => {
    if (focusNextStep.current) {
      focusNextStep.current = false;
      heading.current?.focus();
    }
  }, [step]);

  function goTo(index: number) {
    if (index === step) return;
    focusNextStep.current = true;
    const url = new URL(window.location.href);
    url.searchParams.set("step", steps[index].id);
    window.history.replaceState(null, "", url);
    setStep(index);
  }

  return (
    <div className="mt-8 grid gap-6 md:grid-cols-[12rem_minmax(0,1fr)]">
      <nav aria-label="Setup steps">
        <ol className="grid grid-cols-2 gap-2 md:grid-cols-1">
          {steps.map(({ id, label, icon: Icon }, index) => (
            <li key={id}>
              <Button type="button" variant={step === index ? "secondary" : "outline"}
                aria-current={step === index ? "step" : undefined}
                aria-controls="setup-step" onClick={() => goTo(index)}
                className={`h-auto min-h-11 w-full justify-start px-3 ${step === index ? "border-ring/60" : ""}`}>
                <Icon aria-hidden="true" className="text-ring" /> {index + 1}. {label}
              </Button>
            </li>
          ))}
        </ol>
      </nav>

      <section id="setup-step" aria-labelledby="setup-heading" className="min-w-0 rounded-xl border border-border bg-card p-5 sm:p-7">
        <h2 ref={heading} id="setup-heading" tabIndex={-1} className="text-xl font-semibold sm:text-2xl">{current.title}</h2>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground">{current.description}</p>

        {current.id === "experience" && <SupportReplay />}
        {current.id === "configure" && (
          <div className="mt-5">
            <fieldset className="grid gap-2">
              <legend className="mb-3 text-sm font-medium">Your preparation checklist</legend>
              {materials.map(item => (
                <label key={item} className="flex gap-3 rounded-lg border border-border p-3 text-sm">
                  <input type="checkbox" checked={checked.includes(item)} className="accent-purple-500"
                    onChange={event => {
                      const selected = event.currentTarget.checked;
                      setChecked(items => selected ? [...items, item] : items.filter(value => value !== item));
                    }} />
                  {item}
                </label>
              ))}
            </fieldset>
            <p role="status" className="mt-3 text-sm text-muted-foreground">{checked.length} of {materials.length} items ready. Save your actual settings in your workspace.</p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button nativeButton={false} render={<Link href="/start" />}>Get started</Button>
              <Link href="/dashboard/onboarding" className="text-sm text-ring underline underline-offset-4">Continue configuring my site</Link>
            </div>
          </div>
        )}
        {current.id === "connect" && (
          <>
            <InstallGuide origin={origin} />
            <details className="mt-5 rounded-lg border border-border p-4 text-sm">
              <summary className="cursor-pointer font-medium"><PanelsTopLeft aria-hidden="true" className="mr-2 inline size-4" /> Chrome side panel, MCP and API</summary>
              <p className="mt-2 leading-6 text-muted-foreground">Use the Chrome side panel to review knowledge, test answers and export reports. It is available for local testing and uses a site-scoped credential from Settings.</p>
              <div className="mt-2 flex flex-wrap gap-3">
                <Link href="/dashboard/settings" className="text-ring underline">Site credentials</Link>
                <Link href="/agent-setup" className="text-ring underline">MCP, Skills and API instructions</Link>
              </div>
            </details>
          </>
        )}
        {current.id === "launch" && (
          <div className="mt-5 rounded-lg border border-border bg-background p-4 sm:p-5">
            <h3 className="font-semibold">Launch checklist</h3>
            <ul className="my-4 grid gap-2 text-sm">
              {launchChecks.map(item => (
                <li key={item} className="flex items-center gap-2"><Check aria-hidden="true" className="size-4 text-success" />{item}</li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button nativeButton={false} render={<Link href="/start" />}>Open workspace setup</Button>
              <Button variant="outline" nativeButton={false} render={<Link href="/how-it-works#step-integration" />}>Read the integration guide</Button>
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-border pt-5">
          {step > 0 && <Button type="button" variant="outline" onClick={() => goTo(step - 1)}>Back</Button>}
          {step < steps.length - 1 && <Button type="button" onClick={() => goTo(step + 1)}>Next: {steps[step + 1].label} <ArrowRight /></Button>}
        </div>
      </section>
    </div>
  );
}
