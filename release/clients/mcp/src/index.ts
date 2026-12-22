import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { IntegrationApiClient } from "../../shared/api-client";
import { createSupportMcp } from "./server";

async function main() {
  const origin = process.env.AICS_API_ORIGIN || "https://ai-customer-service-neon.vercel.app";
  const secret = process.env.AICS_INTEGRATION_TOKEN || "";
  const server = createSupportMcp(new IntegrationApiClient(origin, secret));
  await server.connect(new StdioServerTransport());
}
main().catch(() => { process.stderr.write("AI Service MCP could not start. Check AICS_API_ORIGIN and AICS_INTEGRATION_TOKEN.\n"); process.exitCode = 1; });
