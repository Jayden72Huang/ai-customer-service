import type { IdentityCapabilities } from "../contracts";
export function identityCapabilities(): IdentityCapabilities {
  const configured = !!(process.env.DATABASE_URL && process.env.AUTH_SECRET);
  return { configured, email: configured, registration: configured, github: configured && !!(process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET), google: false };
}
export async function GET() { return Response.json(identityCapabilities(), { headers: { "Cache-Control": "no-store" } }); }
