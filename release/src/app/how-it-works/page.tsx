import Link from "next/link";
import { ArrowRight, BookOpen, ShieldCheck, FileText, Plug } from "lucide-react";
import { pageMetadata, howItWorksPage, howItWorksSchema, publicSiteName, serializeStructuredData } from "@/modules/seo/metadata";
import { PublicSiteShell } from "@/surfaces/website/public-site-shell";

const faqItems = [
  {
    question: "What do I need to set up an AI customer service agent on my website?",
    answer:
      "Start with one website, your approved product details and support policies, a list of real customer questions to test, and a person responsible for escalations. Install the chat widget after your team reviews the test answers and the human handoff route.",
  },
  {
    question: `Does ${publicSiteName} automatically rewrite knowledge or publish website FAQs?`,
    answer:
      "No. Knowledge proposals are stored as draft versions separate from active support knowledge. Public FAQ drafts require explicit source selection, verified public-reuse permission on human-confirmed replies, and separate team review before publishing.",
  },
  {
    question: "What happens when a visitor asks about a refund, order change, or policy exception?",
    answer:
      "The assistant does not grant refunds or edit orders on its own. Requests that require human judgement or account actions are recorded as durable owner handoff tasks so your support team can reply directly in the same conversation.",
  },
  {
    question: "How are model API keys and browser extension credentials separated?",
    answer:
      "Model provider API keys are stored server-side and shown masked in the console. The Chrome Side Panel uses site-scoped, revocable integration credentials kept in browser session storage and never reads raw model keys.",
  },
  {
    question: "How are support metrics reported when data sources are not connected?",
    answer:
      "Reports, CSV exports, Markdown summaries, and read-only MCP tools share one immutable snapshot contract. Unconnected or unmeasured metrics are explicitly marked as unmeasured rather than filled in as zero.",
  },
  {
    question: "Should a recurring customer question become an FAQ or its own page?",
    answer:
      "Add a short, verified answer to the product or policy page people already visit. Consider a separate guide when the question reflects a distinct search intent and needs enough useful detail to stand on its own. Review the source and remove private information before publishing.",
  },
] as const;

export const metadata = pageMetadata(howItWorksPage);

export default function HowItWorksPage() {
  return (
    <PublicSiteShell localeMode="en-only">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeStructuredData(howItWorksSchema(faqItems)) }}
      />

      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-12 text-[#fafafa] sm:px-6 sm:py-16">
        {/* Top Title & Intro */}
        <section aria-labelledby="how-title" className="border-b border-[#343241] pb-12">
          <p className="mb-3 font-mono text-xs uppercase tracking-widest text-[#9290a4]">
            HOW IT WORKS · CONTROLLED BRAND SUPPORT
          </p>
          <h1 id="how-title" className="max-w-3xl text-3xl font-semibold tracking-tight leading-tight sm:text-4xl">
            How an AI customer service agent works
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-[#b8b6c7]">
            Give the agent your approved product details and support policies. It answers common questions through your website chat widget and routes exceptions to your team for follow-up.
            Review what customers asked, test updated answers, and turn approved answers into FAQ drafts for your website. See the
            {" "}<Link href="/customer-service-chatbot" className="text-[#c084fc] underline underline-offset-4">customer service chatbot guide</Link> or try the
            {" "}<Link href="/quote-request-form" className="text-[#c084fc] underline underline-offset-4">quote request form</Link> for purchase inquiries.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/start?source=how-it-works"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#7c3aed] px-5 text-sm font-medium text-white transition-colors hover:bg-[#6d28d9] focus-visible:outline-2 focus-visible:outline-[#c084fc] focus-visible:outline-offset-2"
            >
              Get started
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/demo"
              className="inline-flex h-10 items-center rounded-lg border border-[#343241] bg-[#12121a] px-4 text-sm font-medium text-[#fafafa] transition-colors hover:bg-[#191923] focus-visible:outline-2 focus-visible:outline-[#c084fc] focus-visible:outline-offset-2"
            >
              Try the sample store
            </Link>
          </div>
        </section>

        <section aria-labelledby="policy-demo" className="border-b border-[#343241] py-10">
          <h2 id="policy-demo" className="text-2xl font-semibold tracking-tight">From a shipping question to a reviewed FAQ draft</h2>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-[#b8b6c7]">
            {publicSiteName} gives ecommerce teams a website chat widget that answers from their approved product and policy materials.
            A person handles exceptions, and the team decides which confirmed facts can be reused in a public FAQ.
          </p>
          <p className="mt-3 text-sm leading-7 text-[#b8b6c7]">
            Use this example in a test workspace. The shipping answer and FAQ draft are excerpts from isolated product tests on <time dateTime="2026-11-10">November 10</time>–<time dateTime="2026-11-11">11, 2026</time>. The return step is a scenario you can repeat with your support team.
          </p>
          <ol className="mt-5 list-decimal space-y-4 pl-5 text-sm leading-7 text-[#b8b6c7]">
            <li>
              <strong className="text-[#fafafa]">Answer from the shipping policy.</strong> Add this sample policy to the approved knowledge for your test site: “We ship to Canada. Standard delivery takes 5–7 business days after dispatch. Shipping fees are shown at checkout.”
              Ask “Do you ship to Canada?” The recorded test answer included “Standard delivery takes 5–7 business days after dispatch, and shipping fees are shown at checkout.”
            </li>
            <li>
              <strong className="text-[#fafafa]">Hand a return exception to a person.</strong> Add a sample rule that the standard return policy covers unused items.
              Ask “Can I return an item I used?” Check that the answer gives the standard rule without deciding the exception.
              Open the conversation in the support inbox and have the assigned teammate reply from there.
            </li>
            <li>
              <strong className="text-[#fafafa]">Draft a public FAQ from confirmed facts.</strong> Confirm the general shipping facts, allow public reuse, and select that source for the draft.
              The saved test draft opened with “Yes, we ship to Canada. Standard delivery takes 5–7 business days after dispatch. Shipping fees are shown at checkout.”
              Review the draft against the policy before publishing it on the relevant shipping page.
            </li>
          </ol>
          <p className="mt-4 text-sm leading-7 text-[#b8b6c7]">
            Use the <Link href="/customer-service-chatbot#chatbot-acceptance" className="text-[#c084fc] underline underline-offset-4">five-question checklist</Link> to verify your own policies and handoff.
          </p>
        </section>

        {/* Step 1: Approved Brand Sources */}
        <section aria-labelledby="step-sources" className="border-b border-[#343241] py-12">
          <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-start">
            <div>
              <div className="mb-3 flex items-center gap-2.5 text-xs font-mono text-[#9290a4]">
                <BookOpen className="h-4 w-4 text-[#c084fc]" aria-hidden="true" />
                <span>01 · APPROVED SOURCES &amp; VERSIONING</span>
              </div>
              <h2 id="step-sources" className="text-2xl font-semibold tracking-tight">
                How approved brand materials are used
              </h2>
              <p className="mt-3 text-sm leading-7 text-[#b8b6c7]">
                Support answers draw from brand-provided materials—such as product specifications, shipping policies, return windows,
                and verified human answers—organized into immutable knowledge versions.
              </p>
              <ul className="mt-4 space-y-2.5 text-sm leading-6 text-[#b8b6c7]">
                <li>• Draft revisions stay isolated from the active visitor-facing version until explicitly activated.</li>
                <li>• Before activation, candidate versions are checked against a fixed evaluation set with recorded per-question results.</li>
                <li>• Previous versions remain stored for audit and rollback if an update needs to be reverted.</li>
              </ul>
            </div>

            <aside className="rounded-xl border border-[#343241] bg-[#12121a] p-5" aria-label="Example knowledge version record">
              <div className="flex items-center justify-between gap-2 border-b border-[#343241] pb-3">
                <span className="font-mono text-xs text-[#9290a4]">Example · Not live customer data</span>
                <span className="rounded-md border border-[#343241] bg-[#191923] px-2 py-0.5 text-[11px] font-medium text-[#4ade80]">
                  Active v3
                </span>
              </div>
              <dl className="mt-4 space-y-3 text-xs leading-5">
                <div>
                  <dt className="text-[#9290a4]">Approved source (Example)</dt>
                  <dd className="mt-0.5 text-[#fafafa]">Shipping regions &amp; delivery timing policy</dd>
                </div>
                <div>
                  <dt className="text-[#9290a4]">Draft candidate (Example)</dt>
                  <dd className="mt-0.5 text-[#b8b6c7]">v4-draft · Pending review and fixed-set evaluation</dd>
                </div>
                <div>
                  <dt className="text-[#9290a4]">Boundary</dt>
                  <dd className="mt-0.5 text-[#9290a4]">
                    Old AI responses and unverified visitor claims are never promoted as policy facts automatically.
                  </dd>
                </div>
              </dl>
            </aside>
          </div>
        </section>

        {/* Step 2: Policy Exceptions & Human Handoff */}
        <section aria-labelledby="step-handoff" className="border-b border-[#343241] py-12">
          <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-start">
            <div>
              <div className="mb-3 flex items-center gap-2.5 text-xs font-mono text-[#9290a4]">
                <ShieldCheck className="h-4 w-4 text-[#c084fc]" aria-hidden="true" />
                <span>02 · POLICY EXCEPTIONS &amp; HUMAN HANDOFF</span>
              </div>
              <h2 id="step-handoff" className="text-2xl font-semibold tracking-tight">
                Policy exceptions and human follow-up
              </h2>
              <p className="mt-3 text-sm leading-7 text-[#b8b6c7]">
                Knowledge access does not grant operational permissions. Questions involving order lookups, refunds, address changes,
                or exceptions outside published policies require human judgement and explicit escalation.
              </p>
              <ul className="mt-4 space-y-2.5 text-sm leading-6 text-[#b8b6c7]">
                <li>• Handoff requests and model unavailability are tracked as durable owner tasks (<code className="font-mono text-xs text-[#fafafa]">open → claimed → awaiting_customer → resolved</code>).</li>
                <li>• Human replies saved in the console appear clearly labeled in the visitor conversation.</li>
                <li>• Only after an owner confirms a saved human reply is factually accurate and reusable can it be used to propose a knowledge update.</li>
              </ul>
            </div>

            <aside className="rounded-xl border border-[#343241] bg-[#12121a] p-5" aria-label="Capability boundary summary">
              <p className="font-mono text-xs text-[#9290a4]">Operational boundaries</p>
              <div className="mt-4 space-y-3 text-xs leading-5">
                <div className="rounded-lg border border-[#343241] border-l-2 border-l-[#4ade80] bg-[#0a0a0f] px-3 py-2.5 text-[#b8b6c7]">
                  <strong className="block text-[#fafafa]">Handled by verified knowledge</strong>
                  Product specs, setup steps, shipping regions, standard return windows.
                </div>
                <div className="rounded-lg border border-[#343241] border-l-2 border-l-[#fbbf24] bg-[#0a0a0f] px-3 py-2.5 text-[#b8b6c7]">
                  <strong className="block text-[#fafafa]">Routed to human follow-up</strong>
                  Refund approvals, order modifications, warranty exceptions, unverified edge cases.
                </div>
              </div>
            </aside>
          </div>
        </section>

        {/* Step 3: Reviewed Reuse as Public FAQ Drafts */}
        <section aria-labelledby="step-faq-reuse" className="border-b border-[#343241] py-12">
          <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-start">
            <div>
              <div className="mb-3 flex items-center gap-2.5 text-xs font-mono text-[#9290a4]">
                <FileText className="h-4 w-4 text-[#c084fc]" aria-hidden="true" />
                <span>03 · REVIEWED FAQ &amp; CONTENT DRAFTS</span>
              </div>
              <h2 id="step-faq-reuse" className="text-2xl font-semibold tracking-tight">
                Turning verified questions into public FAQ drafts
              </h2>
              <p className="mt-3 text-sm leading-7 text-[#b8b6c7]">
                Internal support knowledge is not automatically suitable for public web pages. {publicSiteName} separates
                internal answerability from public FAQ drafting and website publishing.
              </p>
              <ul className="mt-4 space-y-2.5 text-sm leading-6 text-[#b8b6c7]">
                <li>• Owners explicitly select 1–10 active, non-expired sources before generating a draft.</li>
                <li>• Human-confirmed replies marked private (<code className="font-mono text-xs text-[#fafafa]">public_allowed: false</code>) are blocked from public FAQ generation.</li>
                <li>• Drafts prioritize updating existing product or policy pages first and remain unpublished until your team approves them.</li>
              </ul>
            </div>

            <aside className="rounded-xl border border-[#343241] bg-[#12121a] p-5" aria-label="Example FAQ draft boundary">
              <p className="font-mono text-xs text-[#9290a4]">Example · Draft review checklist</p>
              <ol className="mt-4 space-y-2.5 text-xs leading-5 text-[#b8b6c7]">
                <li>1. Confirm recurring question cluster from anonymized support logs.</li>
                <li>2. Select approved public sources and verify no private order details are included.</li>
                <li>3. Review draft copy and decide whether to update an existing page or skip publishing.</li>
              </ol>
              <p className="mt-4 border-t border-[#343241] pt-3 text-xs text-[#9290a4]">
                Note: Publishing an FAQ clarifies customer answers but does not guarantee search rankings or traffic increases.
              </p>
            </aside>
          </div>
        </section>

        {/* Step 4: Integration & Setup */}
        <section aria-labelledby="step-integration" className="border-b border-[#343241] py-12">
          <div className="mb-3 flex items-center gap-2.5 text-xs font-mono text-[#9290a4]">
            <Plug className="h-4 w-4 text-[#c084fc]" aria-hidden="true" />
            <span>04 · INTEGRATION &amp; SETUP</span>
          </div>
          <h2 id="step-integration" className="text-2xl font-semibold tracking-tight">
            One cloud service, four controlled entry points
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-[#b8b6c7]">
            Create a workspace for your website. Add approved policies, choose test questions, and set a contact for human follow-up.
            For your own agent or application, use the <Link href="/agent-setup" className="text-[#c084fc] underline underline-offset-4">MCP, Skills and API setup guide</Link>.
          </p>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {[
              {
                title: "Visitor Chat Widget",
                desc: "Embedded via a single script tag using Shadow DOM isolation so widget styles do not conflict with your storefront theme.",
              },
              {
                title: "Brand Console",
                desc: "Central workspace to manage knowledge versions, inspect conversations, review drafts, configure model connections, and export reports.",
              },
              {
                title: "Chrome Side Panel Extension",
                desc: "Domain-matched on-site debugging, knowledge proposals, and immutable report exports using revocable session credentials.",
              },
              {
                title: "Shared CSV, Markdown & Read-only MCP",
                desc: "All report exports share the same immutable snapshot ID and checksum, keeping unmeasured metrics clearly labeled.",
              },
            ].map((item) => (
              <article key={item.title} className="rounded-xl border border-[#343241] bg-[#12121a] p-5">
                <h3 className="text-base font-semibold text-[#fafafa]">{item.title}</h3>
                <p className="mt-2 text-sm leading-6 text-[#b8b6c7]">{item.desc}</p>
              </article>
            ))}
          </div>

          <div className="mt-8 rounded-xl border border-[#343241] bg-[#12121a] p-6 sm:flex sm:items-center sm:justify-between sm:gap-6">
            <div>
              <h3 className="text-lg font-semibold text-[#fafafa]">Ready to set up ReplyN?</h3>
              <p className="mt-1.5 text-sm leading-6 text-[#b8b6c7]">
                Create an account, add your website, and configure your AI customer service in your workspace.
              </p>
            </div>
            <Link
              href="/start?source=how-it-works"
              className="mt-4 inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-[#7c3aed] px-5 text-sm font-medium text-white transition-colors hover:bg-[#6d28d9] focus-visible:outline-2 focus-visible:outline-[#c084fc] focus-visible:outline-offset-2 sm:mt-0"
            >
              Get started
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </section>

        {/* Maintainable FAQ */}
        <section aria-labelledby="how-faq" className="pt-12">
          <h2 id="how-faq" className="text-2xl font-semibold tracking-tight">
            Frequently asked questions
          </h2>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {faqItems.map((item) => (
              <article key={item.question} className="rounded-xl border border-[#343241] bg-[#12121a] p-5">
                <h3 className="text-base font-semibold leading-snug text-[#fafafa]">{item.question}</h3>
                <p className="mt-2.5 text-sm leading-6 text-[#b8b6c7]">{item.answer}</p>
              </article>
            ))}
          </div>
        </section>
      </main>
    </PublicSiteShell>
  );
}
