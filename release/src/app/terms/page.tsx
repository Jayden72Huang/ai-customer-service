import Link from "next/link";
import { pageMetadata, publicSiteName } from "@/modules/seo/metadata";
import { brandPilot, brandPilotPrice, brandPilotSupportLink } from "@/surfaces/website/brand-pilot";
import { PublicSiteShell } from "@/surfaces/website/public-site-shell";

export const metadata = {
  ...pageMetadata({
    title: "Terms of Service",
    description: `Terms for the ${publicSiteName} Brand Pilot, including pricing, manual renewal, the refund policy, and acceptable use.`,
    path: "/terms",
  }),
  robots: { index: false, follow: true },
};

const linkClass = "font-medium text-purple-300 underline underline-offset-4";

export default function TermsPage() {
  return (
    <PublicSiteShell localeMode="en-only">
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12 sm:py-16">
        <h1 className="text-3xl font-semibold tracking-tight">Terms of Service</h1>
        <p className="mt-3 text-sm text-white/65">Effective November 27, 2026</p>
        <p className="mt-5 leading-7 text-white/75">
          These terms cover {publicSiteName}, an AI customer support service operated by InFlowX. By using the service for your business, you confirm that you are authorized to represent it and agree to these terms.
        </p>
        <div className="mt-8 grid gap-8 leading-7 text-white/75 [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-white">
          <section>
            <h2>What we provide</h2>
            <p>We help your team install a website chat widget and configure it with approved product and policy information. Your team can review conversations, reply to escalated questions, and approve knowledge updates or FAQ drafts. The pilot starts after we confirm the setup with you.</p>
          </section>
          <section>
            <h2>Price, renewal, and cancellation</h2>
            <p>The <Link href="/pricing" className={linkClass}>{brandPilot.name}</Link> is {brandPilotPrice} for {brandPilot.days} days on one website, with setup for up to {brandPilot.initialFaqLimit} approved FAQs and an allowance of {brandPilot.aiReplyAllowance} AI replies in the website widget. Applying is free. The payment page will show any applicable taxes before you pay.</p>
            <p className="mt-3">Each paid period is a separate purchase. To end the pilot, let the paid period expire or email support to end access sooner. We do not charge for another period without a new purchase or add overage charges. Waffo Pancake will act as Merchant of Record for payments made through its checkout when it becomes available.</p>
          </section>
          <section id="refunds" className="scroll-mt-28">
            <h2>Refunds</h2>
            <p>To request a full refund, email <a href={brandPilotSupportLink} className={linkClass}>{brandPilot.supportEmail}</a> within {brandPilot.refundDays} calendar days of payment and include your order reference. We issue approved refunds to the original payment method. A full refund ends access for that paid period. For duplicate charges or a service we could not deliver, contact us for a refund review even after that window. This policy preserves any rights you have under applicable law.</p>
          </section>
          <section>
            <h2>Your account and content</h2>
            <p>Keep account credentials secure and give access only to people authorized by your business. You retain rights to the material you provide and authorize us to process it to deliver the service. Provide only material you have permission to use, and review answers before publishing them. See our <Link href="/privacy" className={linkClass}>Privacy notice</Link> for details about data and providers.</p>
          </section>
          <section>
            <h2>Acceptable use and suspension</h2>
            <p>Use the service for lawful customer support. Do not use it to request or generate the following content:</p>
            <ul className="mt-3 list-disc space-y-1 pl-6">
              <li>Pornographic or sexually explicit content.</li>
              <li>Graphic violence, gore, or threats of violent harm.</li>
              <li>Hate speech or abuse directed at protected groups.</li>
              <li>Child sexual abuse or exploitation material, or sexualized content involving minors.</li>
              <li>Deepfakes or deceptive impersonation of a person or organization.</li>
              <li>Content that infringes copyright or trademarks.</li>
            </ul>
            <p className="mt-3">Do not use ReplyN for unlawful surveillance, spam, abuse, or unauthorized processing of sensitive information. Where automated moderation is enabled, the service checks visitor messages and generated replies and withholds replies that fail or cannot complete the check. Report a reply or ask us to review a decision at <a href={brandPilotSupportLink} className={linkClass}>{brandPilot.supportEmail}</a>. Include the conversation reference and omit personal or payment details. We review reports and may withhold content, limit access, or suspend accounts for material breaches, security threats, or legal requirements.</p>
          </section>
          <section>
            <h2>AI answers and service availability</h2>
            <p>AI can miss context or produce an inaccurate answer. Your team is responsible for the accuracy of the sources it provides and for decisions about individual orders, returns, and other exceptions. The service may be interrupted by maintenance or provider outages. To the extent permitted by law, we make no guarantee of search ranking, sales results, or uninterrupted service.</p>
          </section>
          <section>
            <h2>Contact</h2>
            <p>For service, billing, complaints, or refund questions, email <a href={brandPilotSupportLink} className={linkClass}>{brandPilot.supportEmail}</a>.</p>
          </section>
        </div>
      </main>
    </PublicSiteShell>
  );
}
