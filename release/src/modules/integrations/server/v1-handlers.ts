import { IntegrationError, type IntegrationGrant, type IntegrationOperation } from "../contracts";
import { isUuid } from "@/shared/security/identifiers";
import { createReportService } from "@/modules/reports/server/snapshot-service";
import { reportCsv, reportMarkdown } from "@/modules/reports/exports";
import type { ReportFormat, ReportLocale } from "@/modules/reports/contracts";
import { integrationBody, integrationFailure, privateHeaders } from "./http";
import { createIntegrationService } from "./service";

export async function authorized(request: Request, scope: IntegrationOperation, execute: (grant: IntegrationGrant) => Promise<{ response: Response; resourceId?: string }>) {
  const service = createIntegrationService(); let grant: IntegrationGrant | undefined;
  try {
    grant = await service.authorize(request, scope);
    const { response, resourceId } = await execute(grant);
    await service.complete(grant.requestId, grant.credentialId, response.status, resourceId || null);
    response.headers.set("X-Request-ID", grant.requestId); return response;
  } catch (error) {
    const response = integrationFailure(error, grant?.requestId);
    if (grant) { try { await service.complete(grant.requestId, grant.credentialId, response.status, null); } catch { /* Authorization remains recorded; no successful output is returned. */ } }
    return response;
  }
}
export function connectionGET(request: Request) {
  return authorized(request, "connection:read", async grant => ({ response: Response.json({ credentialId: grant.credentialId, siteId: grant.siteId, scopes: grant.scopes, expiresAt: grant.expiresAt }, { headers: privateHeaders }) }));
}
export function sitesGET(request: Request) {
  return authorized(request, "sites:read", async grant => ({ response: Response.json({ sites: [await createIntegrationService().site(grant)] }, { headers: privateHeaders }) }));
}
export function reportPOST(request: Request) {
  return authorized(request, "reports:create", async grant => {
    const body = await integrationBody(request);
    if (!body || typeof body !== "object" || !isUuid((body as Record<string, unknown>).site_id) || String((body as Record<string, unknown>).site_id).toLowerCase() !== grant.siteId) throw new IntegrationError("Credential does not allow this website", 403);
    const snapshot = await createReportService().create(grant.ownerId, body);
    return { response: Response.json(snapshot, { status: 201, headers: privateHeaders }), resourceId: snapshot.id };
  });
}
export async function reportGET(request: Request, context: { params: Promise<{ snapshotId: string }> }) {
  return authorized(request, "reports:read", async grant => {
    const { snapshotId } = await context.params;
    if (!isUuid(snapshotId)) throw new IntegrationError("Invalid report id");
    const url = new URL(request.url); const format = url.searchParams.get("format") || "json"; const locale = url.searchParams.get("locale") || "zh";
    if (!["json", "csv", "md"].includes(format) || !["zh", "en"].includes(locale)) throw new IntegrationError("Unsupported report format or language");
    const snapshot = await createReportService().get(grant.ownerId, snapshotId, format as ReportFormat, grant.siteId);
    const headers = { ...privateHeaders, "X-Report-Snapshot": snapshot.id, "X-Report-Checksum": snapshot.checksum };
    return { resourceId: snapshot.id, response: format === "json" ? Response.json(snapshot, { headers }) : new Response(format === "csv" ? reportCsv(snapshot, locale as ReportLocale) : reportMarkdown(snapshot, locale as ReportLocale), { headers: { ...headers, "Content-Type": format === "csv" ? "text/csv; charset=utf-8" : "text/markdown; charset=utf-8", "Content-Disposition": `attachment; filename="report-${snapshot.id}.${format}"` } }) };
  });
}
