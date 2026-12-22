import { pageMetadata } from "@/modules/seo/metadata";
import { getAppOrigin } from "@/core/config/app";
import { PublicSiteShell } from "@/surfaces/website/public-site-shell";
import { SetupGuide } from "./setup-guide";

export const metadata = pageMetadata({
  title: "Set Up Your AI Customer Service",
  description: "Try ReplyN chat, configure your brand knowledge, and install and test your website widget.",
  path: "/setup",
});

export default function SetupPage() {
  return (
    <PublicSiteShell localeMode="en-only">
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10 sm:py-14">
        <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">Set up your AI customer service</h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-muted-foreground">
          Explore example answers, prepare your brand’s knowledge, connect your chat widget, and test it before launch.
        </p>
        <SetupGuide origin={getAppOrigin()} />
      </main>
    </PublicSiteShell>
  );
}
