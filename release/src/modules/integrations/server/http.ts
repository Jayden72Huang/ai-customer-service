import {readJsonBody,HttpBodyError} from "@/shared/http/body";
import { sameApplicationOrigin } from "@/shared/security/origin";
import { auth } from "@/core/auth/server";
import { IntegrationError } from "../contracts";
import { ReportError } from "@/modules/reports/contracts";
export const privateHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", Vary: "Authorization, Cookie" };
export function integrationFailure(error: unknown, requestId?: string) {
  const known = error instanceof IntegrationError || error instanceof ReportError;
  const status = known ? error.status : 503;
  return Response.json({ error: known ? error.message : "Integration service is unavailable. Please try again.", ...(requestId ? { requestId } : {}) }, { status, headers: { ...privateHeaders, ...(status === 401 ? { "WWW-Authenticate": 'Bearer realm="AI Service"' } : {}), ...(status === 429 ? { "Retry-After": String(error instanceof IntegrationError ? error.retryAfter || 60 : 60) } : {}), ...(requestId ? { "X-Request-ID": requestId } : {}) } });
}
export async function sessionOwner() {
  const session = await auth();
  if (!session?.user?.id) throw new IntegrationError("Sign in to manage integration credentials", 401);
  return session.user.id;
}
export function sameOrigin(request: Request) {
  if (!sameApplicationOrigin(request)) throw new IntegrationError("Invalid request origin", 403);
}
export async function integrationBody(request:Request,maxBytes=4096):Promise<unknown>{try{return await readJsonBody(request,maxBytes);}catch(error){if(error instanceof HttpBodyError)throw new IntegrationError(error.message,error.status);throw error;}}
