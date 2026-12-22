import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { auth } from "@/lib/auth";
import { identifier, KnowledgeError } from "@/modules/knowledge/versions/contracts";
import { knowledgeFailure } from "@/modules/knowledge/versions/service";
import { legacyWriteGuard } from "@/modules/knowledge/versions/runtime";
const headers = { "Cache-Control": "private, no-store" };
export async function GET(req: NextRequest) {
 try {
  const session=await auth(); if(!session?.user?.id)throw new KnowledgeError("Unauthorized",401);
  const siteId=identifier(new URL(req.url).searchParams.get("site_id")),sql=getDb();
  const owned=await sql`SELECT id FROM sites WHERE id=${siteId} AND owner_id=${session.user.id}`;
  if(!owned[0])throw new KnowledgeError("Not found",404);
  const docs=await sql`SELECT d.id,d.title,d.version,d.source,d.changes_summary,LENGTH(d.content) AS content_length,d.created_at FROM knowledge_documents d JOIN sites s ON s.id=d.site_id WHERE d.site_id=${siteId} AND s.owner_id=${session.user.id} ORDER BY d.version DESC,d.created_at DESC LIMIT 100`;
  const latest=await sql`SELECT d.* FROM knowledge_documents d JOIN sites s ON s.id=d.site_id WHERE d.site_id=${siteId} AND s.owner_id=${session.user.id} ORDER BY d.version DESC,d.created_at DESC LIMIT 1`;
  return Response.json({documents:docs,latest:latest[0]||null},{headers});
 }catch(error){const e=knowledgeFailure(error);return Response.json({error:e.message},{status:e.status,headers});}
}
export async function DELETE(req: NextRequest) {
 try {
  const session=await auth(); if(!session?.user?.id)throw new KnowledgeError("Unauthorized",401);
  const url=new URL(req.url),siteId=identifier(url.searchParams.get("site_id")),docId=url.searchParams.has("id")?identifier(url.searchParams.get("id")):null,sql=getDb();
  const origin=req.headers.get("origin");if(origin&&origin!==url.origin)throw new KnowledgeError("Invalid request origin",403);
  const owned=await sql`SELECT id FROM sites WHERE id=${siteId} AND owner_id=${session.user.id}`;
  if(!owned[0])throw new KnowledgeError("Not found",404);
  const blocked=await legacyWriteGuard(siteId);if(blocked)return blocked;
  await sql`DELETE FROM knowledge_documents d USING sites s WHERE d.site_id=${siteId} AND s.id=d.site_id AND s.owner_id=${session.user.id} AND (${docId}::uuid IS NULL OR d.id=${docId}::uuid)`;
  return Response.json({success:true},{headers});
 }catch(error){const e=knowledgeFailure(error);return Response.json({error:e.message},{status:e.status,headers});}
}
