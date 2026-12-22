import AgentSetupPage, { agentSetupMetadata } from "@/surfaces/website/agent-setup-page";
import { PublicSiteShell } from "@/surfaces/website/public-site-shell";

export const metadata = agentSetupMetadata;

export default function AgentSetupRoute() {
  return (
    <PublicSiteShell localeMode="en-only">
      <AgentSetupPage />
    </PublicSiteShell>
  );
}
