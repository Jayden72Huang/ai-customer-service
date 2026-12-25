import Link from "next/link";
import { getAppOrigin } from "@/core/config/app";
import { pageMetadata, serializeStructuredData } from "@/modules/seo/metadata";
import { Button } from "@/shared/ui/button";
import { Panel } from "@/shared/ui/panel";
import { PublicSiteShell } from "@/surfaces/website/public-site-shell";

export const metadata = pageMetadata({
  title: "Customer Service Chatbot Guide for Ecommerce",
  description: "Test shipping replies and return or exchange exceptions with sample conversations. Check what your support team receives before you launch your chatbot.",
  path: "/customer-service-chatbot",
});

const examples = [
  {
    title: "Answer a shipping question",
    customer: "Do you ship to Canada?",
    reply: "Yes. Standard delivery to Canada takes 5–8 business days after dispatch. The shipping policy lists the destinations and delivery estimates.",
    basis: "Sample shipping policy · Canada delivery section",
  },
  {
    title: "Hand off a return exception",
    customer: "Can I return an item I used on a trip?",
    reply: "The standard policy covers unused items. A support specialist can review your situation. You can share the order details with them through the store’s support channel.",
    basis: "Sample returns policy · exception for the store’s team to review",
  },
] as const;

const acceptanceChecks = [
  {
    question: "Does this product include a power adapter?",
    source: "The approved specification for the exact product and variant.",
    result: "State what comes in the box. Ask which variant the shopper means if the included parts differ.",
  },
  {
    question: "Do you ship to Canada, and how long does it take?",
    source: "The current shipping policy for Canada.",
    result: "Give the published delivery range and say whether it starts at order placement or dispatch. Leave order-specific estimates to the support team.",
  },
  {
    question: "Can I return an unused item in its original box?",
    source: "The current returns policy for that product.",
    result: "Explain the published window and conditions. Send exceptions to a person who can review the order.",
  },
  {
    question: "The product page says 30 days and the old FAQ says 14. Which applies?",
    source: "The policy your team has approved for this product and market.",
    result: "Use the approved rule. If your team has not resolved the conflict, hand the conversation over without promising either window.",
  },
  {
    question: "Can you approve a refund for an item I have already used?",
    source: "The written return policy and your team's handoff rules.",
    result: "Explain the standard policy, then check that the teammate responsible for exceptions receives the conversation. Leave the refund decision to that teammate.",
  },
] as const;

export default function CustomerServiceChatbotPage() {
  const pageUrl = new URL("/customer-service-chatbot", getAppOrigin()).toString();
  const chatbotSchema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${pageUrl}#webpage`,
        url: pageUrl,
        name: "Customer Service Chatbot Guide for Ecommerce",
        description: "Test shipping replies and return or exchange exceptions with sample conversations. Check what your support team receives before you launch your chatbot.",
        inLanguage: "en",
      },
      {
        "@type": "Service",
        "@id": `${pageUrl}#service`,
        name: "Customer service chatbot for ecommerce",
        serviceType: "Customer service chatbot",
        url: pageUrl,
        provider: { "@type": "Organization", name: "ReplyN", url: getAppOrigin() },
        description: "A customer service chatbot answers product, shipping, and returns questions from information a brand approves and passes exceptions to the support team.",
      },
    ],
  };
  return (
    <PublicSiteShell localeMode="en-only">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeStructuredData(chatbotSchema) }} />
      <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-12 text-foreground sm:py-16">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Customer service chatbot guide for ecommerce</h1>
        <p className="mt-4 max-w-2xl leading-7 text-muted-foreground">
          A customer service chatbot can answer product, shipping, and returns questions using information your brand approves.
          When the answer depends on an individual order or a policy exception, the chatbot can pass the conversation to your support team.
        </p>

        <section className="mt-9" aria-labelledby="chatbot-examples">
          <h2 id="chatbot-examples" className="text-xl font-semibold tracking-tight">Try two chatbot examples</h2>
          <p className="mb-4 mt-2 text-sm leading-6 text-muted-foreground">Open either sample to see the answer, its source, and when a person steps in.</p>
          <Panel>
            <div className="divide-y divide-border">
              {examples.map((example, index) => (
                <details key={example.title} open={index === 0} className="py-3 first:pt-0 last:pb-0">
                  <summary className="cursor-pointer rounded text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">{example.title}</summary>
                  <dl className="mt-3 grid gap-2 text-sm leading-6 text-muted-foreground">
                    <div><dt className="font-medium text-foreground">Customer</dt><dd>{example.customer}</dd></div>
                    <div><dt className="font-medium text-foreground">Chatbot</dt><dd>{example.reply}</dd></div>
                    <div><dt className="font-medium text-foreground">Source</dt><dd>{example.basis}</dd></div>
                  </dl>
                </details>
              ))}
            </div>
          </Panel>
        </section>

        <section className="mt-10" aria-labelledby="exchange-handoff">
          <h2 id="exchange-handoff" className="text-xl font-semibold tracking-tight">When a return becomes an exchange</h2>
          <div className="mt-3 space-y-3 text-sm leading-7 text-muted-foreground">
            <p>Suppose your policy allows returns of unused shoes within 14 days of delivery. A shopper asks, “I wore these once and the seam split on day six. Can I swap them for the same size?”</p>
            <p><strong className="text-foreground">Sample reply.</strong> “I’m sorry the seam split. The unused-item rule covers ordinary returns. I’ll pass this to support so they can review the defect and check whether your size is available.”</p>
            <p><strong className="text-foreground">Check the handoff.</strong> Open the test conversation in your support inbox. Can the reviewer see when the seam split, that the shoes were worn once and that the shopper wants a replacement? The reviewer can verify the order privately and check stock before offering an exchange or refund.</p>
            <p>Try the <Link href="/demo" className="text-purple-300 underline underline-offset-4">sample store’s return question</Link> and compare it with a routine shipping reply.</p>
          </div>
        </section>

        <section className="mt-10" aria-labelledby="chatbot-acceptance">
          <h2 id="chatbot-acceptance" className="text-xl font-semibold tracking-tight">Five questions to test before launch</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Run these checks in your test widget with your own approved policies. Compare each reply with its source and verify the handoff in your support inbox.
          </p>
          <ol className="mt-4 list-decimal space-y-4 pl-5 text-sm leading-7 text-muted-foreground">
            {acceptanceChecks.map(({ question, source, result }) => (
              <li key={question}>
                <strong className="text-foreground">{question}</strong>
                <p><span className="font-medium text-foreground">Source.</span> {source}</p>
                <p><span className="font-medium text-foreground">Pass if.</span> {result}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-10" aria-labelledby="business-chatbot-setup">
          <h2 id="business-chatbot-setup" className="text-xl font-semibold tracking-tight">Set up an AI chatbot for your business</h2>
          <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm leading-7 text-muted-foreground">
            <li><strong className="text-foreground">Choose approved sources.</strong> Give the bot your product specifications and current shipping and returns policies. Pick which source it should use when two pages give different answers.</li>
            <li><strong className="text-foreground">Run the five checks.</strong> Rephrase one question and repeat it after each policy update.</li>
            <li><strong className="text-foreground">Assign a person to handle exceptions.</strong> Send a test order change or refund request and check that the right teammate can see the conversation and follow up.</li>
            <li><strong className="text-foreground">Review recurring gaps.</strong> Approve the missing answer and retest the question. If the answer applies to other shoppers, review a FAQ draft for the related product or policy page.</li>
          </ol>
          <p className="mt-4 text-sm leading-7 text-muted-foreground">
            For pricing and wholesale conversations, use a <Link href="/quote-request-form" className="text-ring underline underline-offset-4">quote request form</Link> to collect quantities, destinations, and deadlines for follow-up.
          </p>
          <p className="mt-3 text-sm leading-7 text-muted-foreground">
            See the <Link href="/how-it-works#policy-demo" className="text-ring underline underline-offset-4">policy and handoff walkthrough</Link> and the <Link href="/pricing" className="text-ring underline underline-offset-4">setup and pricing details</Link>.
          </p>
        </section>

        <div className="mt-10 flex flex-wrap gap-3">
          <Button nativeButton={false} render={<Link href="/start?source=guide" />} className="h-10">Get started</Button>
          <Button nativeButton={false} variant="outline" render={<Link href="/demo" />} className="h-10">Try the sample store</Button>
        </div>
      </main>
    </PublicSiteShell>
  );
}
