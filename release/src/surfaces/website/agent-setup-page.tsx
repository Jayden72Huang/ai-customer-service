import Link from "next/link";
import { getAppOrigin } from "@/core/config/app";
import { pageMetadata, publicSiteName } from "@/modules/seo/metadata";

const description = `Connect your agent to ${publicSiteName} via MCP or API. Export support reports, test knowledge-based answers, and submit revisions for review with two reusable Skills.`;
export const agentSetupMetadata = pageMetadata({
  title: "AI Customer Service MCP, Skills & API",
  description,
  path: "/agent-setup",
});

const configExample = `[mcp_servers.ai-service]
command = "node"
args = ["/absolute/path/ai-service-agent-kit/ai-service-mcp.mjs"]
env_vars = ["AICS_INTEGRATION_TOKEN"]`;

const workflows = [
  {
    skill: "brand-service-reports",
    title: "Review support operations",
    description: "Read a saved daily or weekly digest, export CSV or Markdown, and check the actual reporting dates and which metrics were measured.",
    prompt: "Export this brand’s latest weekly support digest in Markdown. Include the report dates and summarize the unresolved handoffs.",
  },
  {
    skill: "brand-knowledge-operations",
    title: "Check the knowledge behind an answer",
    description: "Read an approved knowledge version, run an actual model test, and submit a draft correction for the brand team to review.",
    prompt: "Test this question against our active knowledge: Do we ship to Canada? Show the sources and flag any missing information.",
  },
] as const;

export default function AgentSetupPage() {
  const apiExample = `curl '${getAppOrigin()}/api/v1/me' \\\n  -H "Authorization: Bearer \${AICS_INTEGRATION_TOKEN}"`;
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-10 px-5 py-12 sm:px-6 sm:py-16">
      <section className="space-y-5" aria-labelledby="agent-setup-title">
        <h1 id="agent-setup-title" className="max-w-3xl text-3xl font-semibold tracking-tight sm:text-5xl">
          Connect your agent to AI customer service
        </h1>
        <p className="max-w-2xl text-base leading-7 text-[var(--ds-secondary)]">
          Use MCP to give your agent access to one brand website’s support data. Install a Skill to guide how the agent reviews reports or tests answers. You need a brand workspace, a site credential, and an MCP client that supports local stdio.
        </p>
        <a href="/downloads/ai-service-agent-kit.tar.gz" download className="inline-flex min-h-10 items-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          Download MCP adapter and Skills
        </a>
      </section>

      <section className="space-y-4 border-t border-border pt-8" aria-labelledby="connect-mcp">
        <h2 id="connect-mcp" className="text-2xl font-semibold tracking-tight">Set up the {publicSiteName} MCP adapter</h2>
        <ol className="max-w-3xl list-decimal space-y-2 pl-5 leading-7 text-[var(--ds-secondary)]">
          <li>In your brand console, open Settings, then API and extension connections. Create a credential for the site and grant only the permissions your agent needs.</li>
          <li>Extract the download and use Node.js 22.18 or later. Configure your MCP client to run <code>node</code> with the absolute path to <code>ai-service-mcp.mjs</code>.</li>
          <li>Provide <code>AICS_INTEGRATION_TOKEN</code> through the client’s protected environment. In your agent, ask {publicSiteName} to verify the connected website, permissions and expiration date.</li>
        </ol>
        <p className="text-sm text-[var(--ds-secondary)]">Example for Codex CLI</p>
        <pre className="overflow-x-auto rounded-xl border border-border bg-card p-4 text-sm"><code>{configExample}</code></pre>
        <p className="text-sm leading-6 text-[var(--ds-secondary)]">
          Reload the MCP client after setup. Revoke the credential in the brand console to disconnect it. Model provider keys stay in your model settings.
        </p>
      </section>

      <section className="space-y-4 border-t border-border pt-8" aria-labelledby="agent-skills">
        <h2 id="agent-skills" className="text-2xl font-semibold tracking-tight">Install the workflow Skills</h2>
        <p className="max-w-3xl leading-7 text-[var(--ds-secondary)]">
          In a client with Skill support, install a complete folder from the download’s <code>skills/</code> directory. For a Codex CLI project, copy the folder under <code>.agents/skills/</code> and restart the session.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {workflows.map(({ skill, title, description, prompt }) => (
            <article key={skill} className="space-y-3 rounded-xl border border-border bg-card p-5">
              <h3 className="font-semibold">{title}</h3>
              <code className="text-sm text-[var(--ds-secondary)]">{skill}</code>
              <p className="text-sm leading-6 text-[var(--ds-secondary)]">{description}</p>
              <p className="border-t border-border pt-3 text-sm leading-6">Try asking “{prompt}”</p>
            </article>
          ))}
        </div>
        <p className="text-sm leading-6 text-[var(--ds-secondary)]">
          Answer tests use your configured model and can consume model credits. Knowledge proposals go to the brand team for review. Activation and public FAQ publishing require separate approval.
        </p>
      </section>

      <section className="space-y-4 border-t border-border pt-8" aria-labelledby="service-api">
        <h2 id="service-api" className="text-2xl font-semibold tracking-tight">Connect your own application with the API</h2>
        <p className="max-w-3xl leading-7 text-[var(--ds-secondary)]">
          Use the same site credential from your server. Start with <code>GET /api/v1/me</code> to verify the site ID and scopes. Keep the credential in your server’s secret store.
        </p>
        <pre className="overflow-x-auto rounded-xl border border-border bg-card p-4 text-sm"><code>{apiExample}</code></pre>
        <p className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <Link href="/how-it-works" className="text-[var(--ds-brand)] underline underline-offset-4">How brand support works</Link>
          <Link href="/start" className="text-[var(--ds-brand)] underline underline-offset-4">Set up your ReplyN workspace</Link>
        </p>
      </section>
    </main>
  );
}
