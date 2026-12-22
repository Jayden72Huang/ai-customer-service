"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Send } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Button } from "@/shared/ui/button";
import { replayCases } from "./replay-cases";

const phases = ["Load the example reply", "Show the source", "Show the next action"];
const orbit = [0, 1, 2, 7, null, 3, 6, 5, 4] as const;
type ReplayCase = (typeof replayCases)[number];

function ReplayProgress({ phase, reduce }: { phase: number; reduce: boolean }) {
  const done = phase === phases.length;
  const [expanded, setExpanded] = useState(!done);
  useEffect(() => setExpanded(!done), [done]);

  return (
    <div className="rounded-md border border-border px-3 py-2">
      <button type="button" aria-expanded={expanded} aria-controls="reply-replay-progress" onClick={() => setExpanded(open => !open)}
        className="flex min-h-8 w-full items-center gap-2 text-left text-xs font-medium focus-visible:outline-2 focus-visible:outline-ring">
        <span aria-hidden="true" className="grid size-5 shrink-0 place-items-center text-ring">
          {done ? <Check className="size-4 text-success" /> : (
            <span className="grid grid-cols-3 gap-0.5">
              {orbit.map((order, index) => (
                <motion.span key={index} className="size-1 rounded-full bg-current"
                  initial={false}
                  animate={{ opacity: order === null ? 0.15 : reduce ? 0.75 : [0.25, 1, 0.25] }}
                  transition={order === null || reduce ? { duration: 0 } : { delay: order * 0.09, duration: 0.9, repeat: Infinity }}
                />
              ))}
            </span>
          )}
        </span>
        <span className="flex-1">{done ? "Replay complete" : "Replaying an example reply"}</span>
        <ChevronDown aria-hidden="true" className={`size-4 motion-safe:transition-transform ${expanded ? "rotate-180" : ""}`} />
      </button>
      <ol id="reply-replay-progress" hidden={!expanded} className="grid gap-1 pb-1 pl-7 text-xs leading-5 text-muted-foreground">
        {phases.slice(0, Math.min(phase + 1, phases.length)).map((label, index) => (
          <li key={label} className="flex items-center gap-2">
            {index < phase ? <Check aria-hidden="true" className="size-3 text-success" /> : <span aria-hidden="true" className="size-3 text-center">·</span>}
            {label}
          </li>
        ))}
      </ol>
    </div>
  );
}

export function SupportReplay() {
  const [selection, setSelection] = useState<ReplayCase>(replayCases[0]);
  const [sent, setSent] = useState<ReplayCase | null>(null);
  const [phase, setPhase] = useState(0);
  const reduce = !!useReducedMotion();
  const working = !!sent && phase < phases.length;

  useEffect(() => {
    if (!working) return;
    const timer = window.setTimeout(() => setPhase(value => value + 1), 330);
    return () => window.clearTimeout(timer);
  }, [sent, phase, working]);

  return (
    <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
      <div className="min-w-0 space-y-4">
        <div>
          <h3 className="text-sm font-semibold">Choose a question</h3>
          <div className="mt-2 grid gap-2">
            {replayCases.map(item => (
              <Button key={item.id} type="button" aria-pressed={selection === item}
                variant={selection === item ? "secondary" : "outline"}
                className="h-auto min-h-10 justify-start whitespace-normal py-2 text-left leading-5"
                onClick={() => setSelection(item)}>{item.question}</Button>
            ))}
          </div>
        </div>
        {sent && phase >= 2 && (
          <div className="rounded-lg border border-border p-3 text-sm">
            <p className="font-medium">Source</p>
            <Link className="mt-1 inline-block text-ring underline underline-offset-4" href={sent.sourceHref}>{sent.sourceLabel}</Link>
          </div>
        )}
      </div>

      <section aria-label="ReplyN support chat" className="flex min-w-0 flex-col rounded-xl border border-border bg-background">
        <header className="border-b border-border px-4 py-3">
          <h3 className="font-semibold">ReplyN support</h3>
          <p className="text-xs leading-5 text-muted-foreground">Example replies based on ReplyN guides</p>
        </header>
        <div className="flex min-h-48 flex-1 flex-col gap-3 p-4 text-sm" aria-live="polite">
          {!sent && <p className="max-w-xs rounded-lg bg-secondary px-3 py-2 leading-6">Hi! Choose a question and send it to see how ReplyN answers.</p>}
          {sent && (
            <>
              <p className="ml-auto max-w-[92%] rounded-lg bg-primary/20 px-3 py-2 leading-6">{sent.question}</p>
              <ReplayProgress phase={phase} reduce={reduce} />
              {phase >= 1 && (
                <motion.div initial={reduce ? false : { y: 6 }} animate={{ y: 0 }} transition={{ duration: reduce ? 0 : 0.2 }}
                  className="rounded-lg border border-border bg-card px-3 py-2">
                  <p className="mb-1 text-xs font-medium text-ring">{sent.outcome}</p>
                  <p className="whitespace-pre-line leading-6">{sent.response.replaceAll("**", "").replaceAll("`", "")}</p>
                  {!working && <p className="mt-2 border-t border-border pt-2 leading-6"><strong>Next step:</strong> {sent.nextStep}</p>}
                </motion.div>
              )}
            </>
          )}
        </div>
        <form className="flex min-w-0 items-center gap-2 border-t border-border p-3" onSubmit={event => {
          event.preventDefault();
          if (working) return;
          setPhase(reduce ? phases.length : 0);
          setSent(selection);
        }}>
          <input aria-label="Selected question" className="min-w-0 flex-1 rounded-md border border-border bg-card px-2.5 py-2 text-sm" value={selection.question} readOnly />
          <Button type="submit" disabled={working} aria-label="Send demo question"><Send /> Send</Button>
        </form>
      </section>
    </div>
  );
}
