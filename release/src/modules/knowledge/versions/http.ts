import { sameApplicationOrigin } from "@/shared/security/origin";
import { auth } from "@/core/auth/server";
import { generateKnowledgeTestAnswer } from "@/core/ai/chat";
import { KnowledgeError, identifier, object } from "./contracts";
import { createKnowledgeService, knowledgeFailure } from "./service";
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", Vary: "Cookie" };
function failure(error: unknown) { const known = knowledgeFailure(error); return Response.json({ error: known.message }, { status: known.status, headers }); }
export async function GET(request: Request) {
 try {
  const session = await auth(); if (!session?.user?.id) throw new KnowledgeError("Sign in to manage knowledge versions",401);
  const url = new URL(request.url), site = identifier(url.searchParams.get("site_id")); const service = createKnowledgeService();
  const result = url.searchParams.has("interaction_id") ? await service.answerTrace(session.user.id,site,identifier(url.searchParams.get("interaction_id"))) : url.searchParams.has("version_id") ? await service.version(session.user.id,site,identifier(url.searchParams.get("version_id"))) : url.searchParams.has("evaluation_id") ? await service.evaluation(session.user.id,site,identifier(url.searchParams.get("evaluation_id"))) : await service.state(session.user.id,site);
  return Response.json(result,{headers});
 }catch(error){return failure(error);}
}
async function body(request: Request) {
 if (Number(request.headers.get("content-length")||0)>640000) throw new KnowledgeError("Request is too large",413);
 const reader=request.body?.getReader(),chunks:Uint8Array[]=[]; let length=0;
 if(reader){try{while(true){const part=await reader.read();if(part.done)break; length+=part.value.length;if(length>640000){await reader.cancel();throw new KnowledgeError("Request is too large",413);}chunks.push(part.value);}}finally{reader.releaseLock();}}
 try{return object(JSON.parse(Buffer.concat(chunks).toString("utf8")));}catch(error){if(error instanceof KnowledgeError)throw error;throw new KnowledgeError("Invalid JSON");}
}
export async function POST(request: Request) {
 try {
  const session=await auth(); if(!session?.user?.id)throw new KnowledgeError("Sign in to manage knowledge versions",401);
  if(!sameApplicationOrigin(request))throw new KnowledgeError("Invalid request origin",403);
  const requestId=identifier(request.headers.get("idempotency-key"));const input=await body(request),site=identifier(input.site_id);
  const service=createKnowledgeService({answer:process.env.DEEPSEEK_API_KEY||process.env.ANTHROPIC_API_KEY||process.env.MODEL_CONNECTIONS_READY==='true'?generateKnowledgeTestAnswer:undefined});
  const result=input.action==="preview"?await service.preview(session.user.id,site,identifier(input.version_id),String(input.question||"")):input.action==="run_next"?await service.runNext(session.user.id,site,identifier(input.evaluation_id),requestId):await service.action(session.user.id,site,String(input.action),input,requestId);
  return Response.json(result,{headers});
 }catch(error){return failure(error);}
}
