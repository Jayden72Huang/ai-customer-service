import Link from "next/link";
import { pageMetadata } from "@/modules/seo/metadata";
import { QuoteRequestForm } from "@/surfaces/website/quote-request-form";
import { PublicSiteShell } from "@/surfaces/website/public-site-shell";

export const metadata = pageMetadata({
  title: "Free Quote Request Form Template for Wholesale",
  description: "Try a wholesale inquiry with sample quantities and delivery details. Preview the quote request in your browser and download a free HTML form for your site.",
  path: "/quote-request-form",
});

export default function QuoteRequestFormPage() {
  return (
    <PublicSiteShell localeMode="en-only">
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12 text-foreground sm:py-16">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Quote request form and free HTML template</h1>
        <p id="quote-description" className="mb-8 mt-4 leading-7 text-muted-foreground">
          Fill in the product, quantity, and delivery details to preview a request for quotation. Download the HTML template to add the same fields to your website.
          The preview stays in this browser. It does not send a quote request.
        </p>
        <QuoteRequestForm />

        <section className="mt-10" aria-labelledby="wholesale-example">
          <h2 id="wholesale-example" className="text-xl font-semibold tracking-tight">Example wholesale inquiry</h2>
          <p className="mt-3 text-sm leading-7 text-muted-foreground">Try this sample with “Example Studio” and “buyer@example.com” in the company and email fields.</p>
          <dl className="mt-4 divide-y divide-border text-sm leading-6">
            {[
              ["Product or service", "350 ml stainless steel travel mugs with a one-colour logo"],
              ["Quantity and units", "240 mugs in 20 cartons of 12"],
              ["Delivery destination", "One warehouse in Toronto, Ontario, Canada"],
              ["Required by", "Choose the date the cartons must arrive at the warehouse."],
              ["Additional requirements", "Quote 240 and 480 units separately. List printing, setup and freight charges. Can we approve a sample before production?"],
            ].map(([label, value]) => (
              <div key={label} className="grid gap-1 py-3 sm:grid-cols-[12rem_1fr]">
                <dt className="font-medium">{label}</dt>
                <dd className="text-muted-foreground">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-sm leading-7 text-muted-foreground">Select <strong className="text-foreground">Preview request</strong>. Check that the price breaks use mugs, not cartons, and that the deadline means arrival. Before promising a date, the seller still needs to confirm artwork approval, production time and transit.</p>
        </section>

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
