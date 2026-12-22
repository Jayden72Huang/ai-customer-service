import Link from "next/link";
import { pageMetadata } from "@/modules/seo/metadata";
import { QuoteRequestForm } from "@/surfaces/website/quote-request-form";
import { PublicSiteShell } from "@/surfaces/website/public-site-shell";

export const metadata = pageMetadata({
  title: "Quote Request Form | Free HTML Template",
  description: "Fill in a quote request form and preview the result in your browser. Download a free HTML template for product, quantity, delivery, and wholesale inquiries.",
  path: "/quote-request-form",
});

export default function QuoteRequestFormPage() {
  return (
    <PublicSiteShell localeMode="en-only">
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12 text-foreground sm:py-16">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Quote request form</h1>
        <p id="quote-description" className="mb-8 mt-4 leading-7 text-muted-foreground">
          Fill in the product, quantity, and delivery details to preview a request for quotation. Download the HTML template to add the same fields to your website.
          The preview stays in this browser. It does not send a quote request.
        </p>
        <QuoteRequestForm />

        <section className="mt-10" aria-labelledby="using-quote-template">
          <h2 id="using-quote-template" className="text-xl font-semibold tracking-tight">Use this template on your website</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-7 text-muted-foreground">
            <li>Download the HTML and adapt the fields to your products and sales team.</li>
            <li>Connect the form to a submission endpoint you control, add your privacy notice, and enable submission.</li>
            <li>Send a test request and confirm the right person receives it before sharing the form with buyers.</li>
          </ol>
          <p className="mt-4 text-sm leading-7 text-muted-foreground">
            For a wholesale inquiry form, add buyer type or purchase frequency only if your sales team needs those details.
            If buyers usually ask questions before requesting a quote, see how a <Link href="/customer-service-chatbot" className="text-ring underline underline-offset-4">customer service chatbot</Link> can answer them and hand off exceptions.
          </p>
        </section>
      </main>
    </PublicSiteShell>
  );
}
