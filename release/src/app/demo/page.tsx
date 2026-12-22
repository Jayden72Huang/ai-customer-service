import Link from "next/link";
import { pageMetadata } from "@/modules/seo/metadata";
import { Button } from "@/shared/ui/button";
import { PublicSiteShell } from "@/surfaces/website/public-site-shell";
import { SampleBrandDemo } from "./sample-brand-demo";

export const metadata = pageMetadata({
  title: "AI Customer Service Demo for an Online Store",
  description: "Try three customer questions in a sample store. See a delivery answer, a return handoff, and how an approved fact becomes an FAQ.",
  path: "/demo",
});

export default function DemoPage() {
  return (
    <PublicSiteShell localeMode="en-only">
      <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-10 sm:py-14">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Try the customer service demo</h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-muted-foreground">
          Cedar &amp; Coast is a fictional store. Try three prepared examples to see a policy-based reply,
          a return handoff, and an FAQ draft. No account is required.
        </p>
        <SampleBrandDemo />
        <section aria-labelledby="demo-setup" className="mt-8 border-t border-border pt-8">
          <h2 id="demo-setup" className="text-xl font-semibold">Run these checks on your own brand site</h2>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground">
            Create a workspace, add the policies you want ReplyN to use, and test how it handles your brand’s support questions.
            {" "}Use the <Link href="/customer-service-chatbot#exchange-handoff" className="text-purple-300 underline underline-offset-4">exchange handoff example</Link> to check what reaches your team.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button nativeButton={false} render={<Link href="/start?source=demo" />}>Get started</Button>
            <Button nativeButton={false} variant="outline" render={<Link href="/pricing?source=demo" />}>See pricing</Button>
          </div>
        </section>
      </main>
    </PublicSiteShell>
  );
}
