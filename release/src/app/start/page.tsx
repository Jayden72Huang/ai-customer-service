import { auth } from "@/core/auth/server";
import { pageMetadata } from "@/modules/seo/metadata";
import { PublicSiteShell } from "@/surfaces/website/public-site-shell";
import { StartExperience } from "./start-experience";

export const metadata = pageMetadata({
  title: "Get Started with AI Customer Service",
  description:
    "Create a ReplyN account and set up AI customer service for your website. Add approved knowledge and test your chat widget at your own pace.",
  path: "/start",
});

export default async function StartPage() {
  const session = await auth();
  const signedIn = Boolean(session?.user?.id);
  const accountLabel = session?.user?.email || session?.user?.name || null;

  return (
    <PublicSiteShell localeMode="bilingual">
      <StartExperience signedIn={signedIn} accountLabel={accountLabel} />
    </PublicSiteShell>
  );
}
