import { isUuid } from "@/shared/security/identifiers";
export const integrationScopes = ["sites:read", "reports:read", "reports:create", "knowledge:read", "knowledge:propose", "knowledge:test"] as const;
export type IntegrationScope = typeof integrationScopes[number];
export type IntegrationOperation = IntegrationScope | "connection:read";
export class IntegrationError extends Error {
  constructor(message: string, readonly status = 400, readonly retryAfter?: number) { super(message); this.name = "IntegrationError"; }
}
export interface IntegrationCredential {
  id: string; siteId: string; name: string; hint: string; scopes: IntegrationScope[];
  createdAt: string; expiresAt: string; revokedAt: string | null; lastUsedAt: string | null;
  state: "active" | "expired" | "revoked";
}
export interface IntegrationGrant {
  credentialId: string; ownerId: string; siteId: string; scopes: IntegrationScope[];
  expiresAt: string; requestId: string;
}
export interface CredentialInput { siteId: string; name: string; scopes: IntegrationScope[]; durationDays: number; issuanceId: string }
export interface ConnectedSite { id: string; name: string; domain: string | null }
export interface CredentialList { credentials: IntegrationCredential[]; pagination: { page: number; totalPages: number; total: number } }
export function credentialInput(value: unknown, issuanceId: string): CredentialInput {
  if (!value || typeof value !== "object" || !isUuid(issuanceId)) throw new IntegrationError("A valid issuance request is required");
  const input = value as Record<string, unknown>;
  if (!isUuid(input.site_id)) throw new IntegrationError("Choose a website");
  if (typeof input.name !== "string" || !input.name.trim() || input.name.trim().length > 80 || /[\u0000-\u001f]/.test(input.name)) throw new IntegrationError("Use a credential name of 1–80 characters");
  if (!Array.isArray(input.scopes) || !input.scopes.length || input.scopes.length > integrationScopes.length || !input.scopes.every(scope => integrationScopes.includes(scope))) throw new IntegrationError("Choose supported permissions");
  if (![1, 7, 30, 90].includes(input.duration_days as number)) throw new IntegrationError("Choose an expiry of 1, 7, 30 or 90 days");
  return { siteId: input.site_id.toLowerCase(), name: input.name.trim(), scopes: [...new Set(input.scopes)].sort() as IntegrationScope[], durationDays: input.duration_days as number, issuanceId };
}
