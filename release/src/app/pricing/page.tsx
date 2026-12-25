import Link from "next/link";
import { Check } from "lucide-react";
import { getAppOrigin } from "@/core/config/app";
import { pageMetadata, serializeStructuredData } from "@/modules/seo/metadata";
import { brandPilot, brandPilotPrice, brandPilotSupportLink } from "@/surfaces/website/brand-pilot";
import { PublicSiteShell } from "@/surfaces/website/public-site-shell";

export const metadata = pageMetadata({
  title: "AI Customer Service Pricing for Ecommerce",
  description: "Create a free ReplyN account and configure AI customer service for your website. See what you can set up and the terms for optional paid assistance.",
  path: "/pricing",
});

const benefits = [
  {
    title: "Give shoppers answers they can use",
    description: "The chat widget answers product, delivery, and returns questions from the information your team approves.",
    example: "A shopper asks if you ship to Canada. The assistant uses your approved delivery policy to answer.",
  },
  {
    title: "Put exceptions in your team's hands",
    description: "Questions that need a decision or lack an approved answer go to your team with the conversation attached.",
    example: "A shopper needs a delivery date for a specific order. Your team can check the order and reply.",
  },
  {
    title: "Reuse what your team learns",
    description: "Review recurring questions and confirm answers for your knowledge base. Draft public FAQs from sources your team approves for reuse.",
    example: "If shoppers keep asking about Canadian delivery, review a draft FAQ and add it to your shipping page.",
  },
];

const included = [
  "Create a website workspace and add approved policies",
  "Configure your AI model and human handoff",
  "Get your widget code and test answers before launch",
];

const questions = [
  {
    question: "Do I need to pay to start?",
    answer: "Creating an account and setting up your website workspace are free. Model usage depends on the provider you configure.",
  },
  {
    question: "What are the terms for assisted setup?",
    answer: `The optional ${brandPilot.name} costs ${brandPilotPrice} for ${brandPilot.days} days when offered. It covers one website, assisted setup, up to ${brandPilot.initialFaqLimit} approved FAQs and ${brandPilot.aiReplyAllowance} AI widget replies.`,
  },
  {
    question: "Does paid assistance renew automatically?",
    answer: `Each paid period lasts ${brandPilot.days} days. You choose whether to buy another period.`,
  },
];

export default async function PricingPage({ searchParams }: PageProps<"/pricing">) {
  const pricingUrl = new URL("/pricing", getAppOrigin()).toString();
  const pricingSchema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${pricingUrl}#webpage`,
        url: pricingUrl,
        name: "AI Customer Service Pricing for Ecommerce",
        description: "Create a free ReplyN account and configure AI customer service for your website. See what you can set up and the terms for optional paid assistance.",
        inLanguage: "en",
      },
      {
        "@type": "Service",
        "@id": `${pricingUrl}#service`,
        name: "AI customer service for ecommerce brands",
        serviceType: "AI customer service setup",
        url: pricingUrl,
        provider: { "@type": "Organization", name: "ReplyN", url: getAppOrigin() },
        offers: [
          { "@type": "Offer", name: "Self-service setup", price: "0", priceCurrency: "USD", description: "Create an account and configure your website workspace.", url: pricingUrl },
          { "@type": "Offer", name: brandPilot.name, price: String(brandPilot.priceUsd), priceCurrency: "USD", description: `Optional assisted setup for ${brandPilot.days} days.`, url: pricingUrl },
        ],
      },
    ],
  };
  const source = (await searchParams).source === "demo" ? "demo" : "pricing";
  return (
    <PublicSiteShell localeMode="en-only">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeStructuredData(pricingSchema) }} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-12 sm:py-20">
        <div className="mx-auto max-w-3xl text-center">
          <h1 className="text-balance text-4xl font-semibold tracking-tight sm:text-5xl">AI customer service pricing for ecommerce brands</h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-white/70">
            Answer shoppers from your own product and policy information. Give your team the exceptions and turn repeated questions into FAQs customers can find on your website.
          </p>
        </div>

        <section aria-labelledby="self-service" className="mx-auto mt-10 max-w-lg rounded-2xl border border-purple-500/40 bg-white/[0.04] p-6 sm:p-8">
          <h2 id="self-service" className="text-xl font-semibold">Self-service setup</h2>
          <p className="mt-4 text-white/70"><strong className="text-4xl font-semibold tracking-tight text-white">Free to set up</strong></p>
          <p className="mt-2 text-sm text-white/65">Create an account and configure your workspace.</p>
          <Link href={`/start?source=${source}`} className="mt-6 flex min-h-11 items-center justify-center rounded-full bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-purple-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-400">
            Get started
          </Link>
          <ul className="mt-6 grid gap-3 border-t border-white/10 pt-5 text-sm leading-6 text-white/85">
            {included.map((feature) => (
              <li key={feature} className="flex items-start gap-2.5">
                <Check className="mt-0.5 size-4 shrink-0 text-purple-300" aria-hidden="true" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="workspace-benefits" className="mt-16 sm:mt-20">
          <h2 id="workspace-benefits" className="text-2xl font-semibold tracking-tight sm:text-3xl">What your team can do with ReplyN</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {benefits.map(({ title, description, example }) => (
              <div key={title} className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-white/75">{description}</p>
                <p className="mt-4 border-t border-white/10 pt-4 text-sm leading-6 text-white/65">{example}</p>
              </div>
            ))}
          </div>
          <Link href="/how-it-works" className="mt-5 inline-block text-sm font-medium text-purple-300 underline underline-offset-4">See how the AI customer service agent works</Link>
          <p className="mt-3 text-sm leading-7 text-white/75">
            Before you set up a workspace, walk through a return in the{" "}
            <Link href="/customer-service-chatbot" className="text-purple-300 underline underline-offset-4">customer service chatbot guide</Link>.
            For wholesale orders, preview the fields your sales team needs in the free{" "}
            <Link href="/quote-request-form" className="text-purple-300 underline underline-offset-4">quote request form template</Link>.
          </p>
        </section>

        <section aria-labelledby="pricing-faq" className="mx-auto mt-16 max-w-2xl sm:mt-20">
          <h2 id="pricing-faq" className="text-2xl font-semibold tracking-tight">Pricing questions</h2>
          <dl className="mt-4 divide-y divide-white/10 border-y border-white/10">
            {questions.map(({ question, answer }) => (
              <div className="py-4" key={question}>
                <dt className="font-medium">{question}</dt>
                <dd className="mt-1.5 text-sm leading-6 text-white/70">{answer}</dd>
              </div>
            ))}
            <div className="py-4">
              <dt className="font-medium">Can I get a refund?</dt>
              <dd className="mt-1.5 text-sm leading-6 text-white/70">
                Request a full refund within {brandPilot.refundDays} calendar days of payment by <a href={brandPilotSupportLink} className="text-purple-300 underline underline-offset-4">emailing support</a>. See the <Link href="/terms#refunds" className="text-purple-300 underline underline-offset-4">refund policy</Link> for details.
              </dd>
            </div>
          </dl>
        </section>
      </main>
    </PublicSiteShell>
  );
}
