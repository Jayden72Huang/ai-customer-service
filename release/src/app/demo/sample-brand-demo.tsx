"use client";

import { useState } from "react";
import { Button } from "@/shared/ui/button";

const scenarios = [
  {
    question: "Do you ship to Canada?",
    outcome: "Answered from the shipping policy",
    reply: "Yes. Standard delivery takes 5–7 business days after dispatch. Shipping fees are shown at checkout.",
    evidence: "Approved policy: We ship to Canada. Standard delivery takes 5–7 business days after dispatch. Shipping fees are shown at checkout.",
  },
  {
    question: "Can I return an item I already used?",
    outcome: "Needs a person",
    reply: "Our standard return policy covers unused items within 14 days of delivery. I’ll pass your question to the support team so they can review your situation.",
    evidence: "The support owner reviews the conversation and decides whether an exception applies.",
  },
  {
    question: "Can delivery questions become an FAQ?",
    outcome: "FAQ draft for review",
    reply: "Do you ship to Canada? Yes. Standard delivery takes 5–7 business days after dispatch. Shipping fees are shown at checkout.",
    evidence: "The draft uses the approved sample shipping policy. A store teammate reviews it before publishing.",
  },
] as const;

export function SampleBrandDemo() {
  const [scenario, setScenario] = useState<(typeof scenarios)[number] | null>(null);

  return (
    <section aria-labelledby="sample-store" className="mt-8 rounded-xl border border-border bg-card p-5 sm:p-6">
      <h2 id="sample-store" className="text-xl font-semibold">Cedar &amp; Coast</h2>
      <div className="mt-4 flex flex-wrap gap-2">
        {scenarios.map(item => (
          <Button
            aria-controls="sample-reply"
            aria-pressed={scenario === item}
            key={item.question}
            onClick={() => setScenario(item)}
            type="button"
            variant={scenario === item ? "secondary" : "outline"}
            className="h-auto min-h-10 max-w-full whitespace-normal py-2 text-left"
          >
            {item.question}
          </Button>
        ))}
      </div>
      <div id="sample-reply" aria-live="polite" className="mt-5 min-h-28 rounded-lg border border-border bg-background p-4 text-sm leading-7">
        {scenario ? (
          <>
            <h3 className="font-semibold">{scenario.outcome}</h3>
            <p className="mt-1">{scenario.reply}</p>
            <p className="mt-3 text-muted-foreground">{scenario.evidence}</p>
          </>
        ) : (
          <p className="text-muted-foreground">Cedar &amp; Coast accepts unused returns within 14 days of delivery. A used item needs a person to review it. Choose a question to compare the replies.</p>
        )}
      </div>
    </section>
  );
}
