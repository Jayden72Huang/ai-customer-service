import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { isUuid } from "@/shared/security/identifiers";
import { credentialInput, IntegrationError, type CredentialList, type IntegrationCredential, type IntegrationGrant, type IntegrationOperation } from "../contracts";
import * as repository from "./repository";

function hashToken(value: string) { return createHash("sha256").update(value).digest("hex"); }
function timestamp(value: string | null) { return value === null ? null : new Date(value).toISOString(); }
function metadata(row: Omit<repository.CredentialRow, "token_hash">): IntegrationCredential {
  return { id: row.id, siteId: row.site_id, name: row.name, hint: row.token_hint, scopes: row.scopes, createdAt: timestamp(row.created_at)!, expiresAt: timestamp(row.expires_at)!, revokedAt: timestamp(row.revoked_at), lastUsedAt: timestamp(row.last_used_at), state: row.revoked_at ? "revoked" : Date.parse(row.expires_at) <= Date.now() ? "expired" : "active" };
}
export function createIntegrationService({ repo = repository, ready = () => process.env.INTEGRATIONS_SCHEMA_READY === "true" }: { repo?: typeof repository; ready?: () => boolean } = {}) {
  function configured() { if (!ready()) throw new IntegrationError("外部集成尚未开通，请联系管理员完成配置。", 503); }
  return {
    async list(ownerId: string, siteId: string, page = 1): Promise<CredentialList> {
      if (!isUuid(siteId)) throw new IntegrationError("Invalid website"); configured();
      if (!Number.isSafeInteger(page) || page < 1 || page > 10000) throw new IntegrationError("Invalid page");
      if (!await repo.ownsSite(ownerId, siteId)) throw new IntegrationError("Website not found", 404);
      const result = await repo.listCredentials(ownerId, siteId, page);
      return { credentials: result.rows.map(metadata), pagination: { page, total: result.total, totalPages: Math.max(1, Math.ceil(result.total / 20)) } };
    },
    async issue(ownerId: string, body: unknown, issuanceId: string) {
      const input = credentialInput(body, issuanceId); configured();
      if (!await repo.ownsSite(ownerId, input.siteId)) throw new IntegrationError("Website not found", 404);
      if (await repo.issuedBefore(ownerId, issuanceId)) throw new IntegrationError("This credential was already issued and cannot be shown again. Revoke it and create a new one if its value was lost.", 409);
      const id = randomUUID(); const secret = `aics_pat_${id}_${randomBytes(32).toString("base64url")}`;
      const row = await repo.issueCredential(ownerId, input, { id, hash: hashToken(secret), hint: `aics_pat_…${secret.slice(-6)}`, expiresAt: new Date(Date.now() + input.durationDays * 86400000).toISOString() });
      if (!row) {
        if (await repo.issuedBefore(ownerId, issuanceId)) throw new IntegrationError("This credential was already issued and cannot be shown again. Revoke it and create a new one if its value was lost.", 409);
        throw new IntegrationError("Daily credential issuance limit reached. Revoke unused credentials and retry after the issuance window resets.", 429, 86400);
      }
      return { credential: metadata(row), secret };
    },
    async revoke(ownerId: string, id: string) {
      if (!isUuid(id)) throw new IntegrationError("Invalid credential"); configured();
      const row = await repo.revokeCredential(ownerId, id);
      if (!row) throw new IntegrationError("Credential not found", 404);
      return metadata(row);
    },
    async authorize(request: Request, scope: IntegrationOperation): Promise<IntegrationGrant> {
      const header = request.headers.get("authorization") || "";
      const match = /^Bearer (aics_pat_([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})_[A-Za-z0-9_-]{43})$/i.exec(header);
      if (!match || header.length > 160) throw new IntegrationError("A valid integration credential is required", 401);
      configured(); const row = await repo.lookupCredential(match[2]);
      const hash = hashToken(match[1]);
      if (!row || !/^[0-9a-f]{64}$/.test(row.token_hash) || !timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(row.token_hash, "hex"))) throw new IntegrationError("Credential is invalid, expired or revoked", 401);
      if (scope !== "connection:read" && !row.scopes.includes(scope)) throw new IntegrationError("Credential does not allow this operation", 403);
      const requestId = randomUUID(); const accepted = await repo.consumeCredential(row.id, hash, scope, requestId);
      if (!accepted) {
        const current = await repo.lookupCredential(row.id);
        if (!current || current.token_hash !== hash) throw new IntegrationError("Credential is no longer valid", 401);
        if (scope !== "connection:read" && !current.scopes.includes(scope)) throw new IntegrationError("Permission is no longer available", 403);
        throw new IntegrationError("Credential request budget reached. Try again in one minute.", 429);
      }
      return { credentialId: accepted.id, ownerId: accepted.owner_id, siteId: accepted.site_id, scopes: accepted.scopes, expiresAt: timestamp(accepted.expires_at)!, requestId };
    },
    complete: repo.completeAccess,
    async site(grant: IntegrationGrant) {
      const site = await repo.connectedSite(grant.ownerId, grant.siteId);
      if (!site) throw new IntegrationError("Website not found", 404);
      let domain: string | null = null;
      try { if (site.domain) domain = new URL(/^https?:\/\//i.test(site.domain) ? site.domain : `https://${site.domain}`).hostname; } catch { /* Keep an invalid configured domain unknown. */ }
      return { ...site, domain };
    },
  };
}
