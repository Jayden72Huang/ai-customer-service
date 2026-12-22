import { pageMetadata, publicSiteName } from "@/modules/seo/metadata";
import { PublicSiteShell } from "@/surfaces/website/public-site-shell";

export const metadata = {
  ...pageMetadata({
    title: "Privacy",
    description: `Learn how ${publicSiteName} handles accounts, support conversations, brand knowledge, and Chrome extension data.`,
    path: "/privacy",
  }),
  robots: { index: false, follow: true },
};

export default function PrivacyPage() {
  return (
    <PublicSiteShell localeMode="en-only">
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12 text-foreground sm:py-16">
        <h1 className="text-3xl font-semibold tracking-tight">Privacy notice</h1>
      <p className="mt-4 leading-7 text-muted-foreground">
        This notice covers the {publicSiteName} website, brand workspace, visitor support widget, and Chrome extension operated by InFlowX.
      </p>
      <div className="mt-10 grid gap-8 leading-7 text-muted-foreground">
        <section>
          <h2 className="text-xl font-semibold text-foreground">Accounts and support requests</h2>
          <p className="mt-3">We use your name and email to create and manage your account, and the website details you provide to configure your workspace. Workspace sign-in uses a session cookie. If you choose GitHub sign-in, we use the account details you authorize to identify your workspace account. If you have previously requested assisted setup, we use the contact and website details you provided to respond to that request.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold text-foreground">Brand support data</h2>
          <p className="mt-3">A brand operator adds knowledge and configures their support workspace. The visitor widget sends messages and a browser-generated visitor identifier to serve and maintain the conversation. Authorized members of that brand can access its support records. A configured AI provider may process a question and relevant knowledge to produce an answer. Contact the brand for requests about support provided on its website.</p>
          <p className="mt-3">Where automated moderation is enabled, Waffo Prompt Sift receives visitor message text and generated reply text for safety checks. We mask common contact details, links, credentials, and case references before these checks. Free-form text may still contain personal information. We retain moderation decisions and provider request references to investigate reports and check that moderation ran.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold text-foreground">Chrome extension data</h2>
          <p className="mt-3">The extension reads the current tab hostname and path for context and a site match. The context stays in extension session storage and excludes the query string and fragment. When you connect, the official service receives your site-scoped credential over HTTPS. The extension keeps that credential in session storage. Disconnecting clears the local copy. Workspace operators can revoke credentials from the console.</p>
          <p className="mt-3">When you request knowledge, tests, or reports, the service receives the operation details and returns data within your credential’s scope. Use of that data is limited to the extension’s disclosed functions and related security or reliability. Our use of information from Chrome APIs adheres to the Chrome Web Store User Data Policy, including its Limited Use requirements.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold text-foreground">Retention and requests</h2>
          <p className="mt-3">On our public website, we use Google Analytics and PVUV.ai to understand which pages people visit. Google Analytics also measures setup clicks, selected campaign codes and referring sites. We exclude full URL parameters, fragments, form entries and support messages. We respect Do Not Track and Global Privacy Control. PVUV.ai runs in cookieless mode with mobile sensors disabled. We exclude sign-in and workspace pages from these analytics.</p>
          <p className="mt-3">We keep pilot, account, and support records as needed to handle the request, operate the workspace, and maintain security and accountability. To ask about access, correction, or deletion, contact the service operator or the brand that manages the conversation. Include a workspace or pilot reference if you have one. Keep passwords, tokens, and sensitive order details out of the request.</p>
          <p className="mt-3"><a href="https://inflowx.cn/#contact" className="font-medium text-ring hover:underline">Contact InFlowX</a></p>
        </section>
      </div>
      </main>
    </PublicSiteShell>
  );
}
