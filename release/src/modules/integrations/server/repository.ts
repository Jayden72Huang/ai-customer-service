import { getDb } from "@/core/database";
import type { CredentialInput, IntegrationOperation, IntegrationScope } from "../contracts";
export interface CredentialRow {
  id: string; owner_id: string; site_id: string; name: string; token_hash: string; token_hint: string;
  scopes: IntegrationScope[]; created_at: string; expires_at: string; revoked_at: string | null; last_used_at: string | null;
}
export async function ownsSite(ownerId: string, siteId: string) {
  return (await getDb()`SELECT id FROM sites WHERE id = ${siteId} AND owner_id = ${ownerId}`).length > 0;
}
export async function issuedBefore(ownerId: string, issuanceId: string) {
  return (await getDb()`SELECT id FROM integration_credentials WHERE owner_id = ${ownerId} AND issuance_id = ${issuanceId}`).length > 0;
}
export async function issueCredential(ownerId: string, input: CredentialInput, key: { id: string; hash: string; hint: string; expiresAt: string }): Promise<CredentialRow | null> {
  const rows = await getDb()`
    WITH permitted AS (SELECT id FROM sites WHERE id = ${input.siteId} AND owner_id = ${ownerId}),
    budget AS (
      INSERT INTO integration_issuance_budget (owner_id, site_id, issued)
      SELECT ${ownerId}, id, 1 FROM permitted
      ON CONFLICT(owner_id, site_id) DO UPDATE SET
        issued = CASE WHEN integration_issuance_budget.window_started_at <= now() - interval '24 hours' THEN 1 ELSE integration_issuance_budget.issued + 1 END,
        window_started_at = CASE WHEN integration_issuance_budget.window_started_at <= now() - interval '24 hours' THEN now() ELSE integration_issuance_budget.window_started_at END
      WHERE integration_issuance_budget.window_started_at <= now() - interval '24 hours' OR integration_issuance_budget.issued < 20
      RETURNING site_id
    ) INSERT INTO integration_credentials (id, owner_id, site_id, issuance_id, name, token_hash, token_hint, scopes, expires_at)
      SELECT ${key.id}, ${ownerId}, site_id, ${input.issuanceId}, ${input.name}, ${key.hash}, ${key.hint}, ${input.scopes}::text[], ${key.expiresAt}::timestamptz FROM budget
      ON CONFLICT(owner_id, issuance_id) DO NOTHING RETURNING *
  `;
  return (rows[0] as unknown as CredentialRow) || null;
}
export async function listCredentials(ownerId: string, siteId: string, page: number) {
  const rows = await getDb()`WITH filtered AS (
    SELECT id, owner_id, site_id, name, token_hint, scopes, created_at, expires_at, revoked_at, last_used_at FROM integration_credentials WHERE owner_id = ${ownerId} AND site_id = ${siteId}
  ), paged AS (SELECT * FROM filtered ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET ${(page - 1) * 20})
  SELECT (SELECT count(*)::int FROM filtered) AS total, COALESCE((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.created_at DESC, p.id DESC) FROM paged p), '[]'::jsonb) AS credentials`;
  return { rows: (rows[0]?.credentials || []) as Omit<CredentialRow, "token_hash">[], total: Number(rows[0]?.total || 0) };
}
export async function revokeCredential(ownerId: string, id: string): Promise<CredentialRow | null> {
  const rows = await getDb()`UPDATE integration_credentials SET revoked_at = COALESCE(revoked_at, now()) WHERE id = ${id} AND owner_id = ${ownerId} RETURNING id, owner_id, site_id, name, token_hint, scopes, created_at, expires_at, revoked_at, last_used_at`;
  return (rows[0] as unknown as CredentialRow) || null;
}
export async function lookupCredential(id: string): Promise<CredentialRow | null> {
  const rows = await getDb()`SELECT k.* FROM integration_credentials k JOIN sites s ON s.id = k.site_id AND s.owner_id = k.owner_id WHERE k.id = ${id} AND k.revoked_at IS NULL AND k.expires_at > now()`;
  return (rows[0] as unknown as CredentialRow) || null;
}
export async function consumeCredential(id: string, hash: string, scope: IntegrationOperation, requestId: string): Promise<CredentialRow | null> {
  const cost = scope === "reports:create" || scope === "knowledge:test" ? 10 : scope === "knowledge:propose" ? 5 : 1;
  const rows = await getDb()`
    WITH accepted AS (
      UPDATE integration_credentials k SET last_used_at = now(),
        budget_used = CASE WHEN budget_started_at <= now() - interval '1 minute' THEN ${cost} ELSE budget_used + ${cost} END,
        budget_started_at = CASE WHEN budget_started_at <= now() - interval '1 minute' THEN now() ELSE budget_started_at END
      WHERE k.id = ${id} AND k.token_hash = ${hash} AND k.revoked_at IS NULL AND k.expires_at > now()
        AND (${scope} = 'connection:read' OR ${scope} = ANY(k.scopes)) AND (k.budget_started_at <= now() - interval '1 minute' OR k.budget_used + ${cost} <= 60)
        AND EXISTS(SELECT 1 FROM sites s WHERE s.id = k.site_id AND s.owner_id = k.owner_id)
      RETURNING k.*
    ), logged AS (
      INSERT INTO integration_access_events (id, credential_id, operation)
      SELECT ${requestId}, id, ${scope} FROM accepted RETURNING credential_id
    ) SELECT a.* FROM accepted a WHERE a.id IN (SELECT credential_id FROM logged)
  `;
  return (rows[0] as unknown as CredentialRow) || null;
}
export async function completeAccess(requestId: string, credentialId: string, status: number, resourceId: string | null) {
  await getDb()`UPDATE integration_access_events SET state = ${status < 400 ? "succeeded" : "failed"}, response_status = ${status}, resource_id = ${resourceId}::uuid, completed_at = now() WHERE id = ${requestId} AND credential_id = ${credentialId} AND state = 'authorized'`;
}
export async function connectedSite(ownerId: string, siteId: string) {
  const rows = await getDb()`SELECT id, name, domain FROM sites WHERE id = ${siteId} AND owner_id = ${ownerId}`;
  return rows[0] as { id: string; name: string; domain: string | null } | undefined;
}
