import { createIntegrationService } from "./service";
import { integrationBody, integrationFailure, privateHeaders, sameOrigin, sessionOwner } from "./http";
export async function credentialsGET(request: Request) {
  try { const ownerId = await sessionOwner(); const url = new URL(request.url); return Response.json(await createIntegrationService().list(ownerId, url.searchParams.get("site_id") || "", Number(url.searchParams.get("page") || 1)), { headers: privateHeaders }); }
  catch (error) { return integrationFailure(error); }
}
export async function credentialsPOST(request: Request) {
  try { const ownerId = await sessionOwner(); sameOrigin(request); return Response.json(await createIntegrationService().issue(ownerId, await integrationBody(request), request.headers.get("idempotency-key") || ""), { status: 201, headers: privateHeaders }); }
  catch (error) { return integrationFailure(error); }
}
export async function credentialDELETE(request: Request, context: { params: Promise<{ credentialId: string }> }) {
  try { const ownerId = await sessionOwner(); sameOrigin(request); const { credentialId } = await context.params; return Response.json({ credential: await createIntegrationService().revoke(ownerId, credentialId) }, { headers: privateHeaders }); }
  catch (error) { return integrationFailure(error); }
}
