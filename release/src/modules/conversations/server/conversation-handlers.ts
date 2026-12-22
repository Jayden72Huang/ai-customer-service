import {randomUUID} from 'node:crypto';
import {sameApplicationOrigin} from '@/shared/security/origin';
import {readJsonBody,HttpBodyError} from '@/shared/http/body';
import {isUuid} from '@/shared/security/identifiers';
import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { auth } from "@/lib/auth";

// GET — list conversations for authenticated site owner
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sql = getDb();
  const url = new URL(req.url);
  const siteId = url.searchParams.get("site_id");
  const status = url.searchParams.get("status");
  const needsHuman = url.searchParams.get("needs_human");
  const page = parseInt(url.searchParams.get("page") || "1");
  const limit = parseInt(url.searchParams.get("limit") || "20");
  const offset = (page - 1) * limit;

  // Build query dynamically
  let conversations;
  if (siteId && status && needsHuman === "true") {
    conversations = await sql`
      SELECT c.*, json_agg(json_build_object('id', m.id, 'role', m.role, 'content', m.content, 'created_at', m.created_at) ORDER BY m.created_at) AS messages
      FROM conversations c
      JOIN sites s ON s.id = c.site_id AND s.owner_id = ${session.user.id}
      LEFT JOIN messages m ON m.conversation_id = c.id
      WHERE c.site_id = ${siteId} AND c.status = ${status} AND c.needs_human = true
      GROUP BY c.id ORDER BY c.updated_at DESC LIMIT ${limit} OFFSET ${offset}
    `;
  } else if (siteId && needsHuman === "true") {
    conversations = await sql`
      SELECT c.*, json_agg(json_build_object('id', m.id, 'role', m.role, 'content', m.content, 'created_at', m.created_at) ORDER BY m.created_at) AS messages
      FROM conversations c
      JOIN sites s ON s.id = c.site_id AND s.owner_id = ${session.user.id}
      LEFT JOIN messages m ON m.conversation_id = c.id
      WHERE c.site_id = ${siteId} AND c.needs_human = true
      GROUP BY c.id ORDER BY c.updated_at DESC LIMIT ${limit} OFFSET ${offset}
    `;
  } else if (siteId && status) {
    conversations = await sql`
      SELECT c.*, json_agg(json_build_object('id', m.id, 'role', m.role, 'content', m.content, 'created_at', m.created_at) ORDER BY m.created_at) AS messages
      FROM conversations c
      JOIN sites s ON s.id = c.site_id AND s.owner_id = ${session.user.id}
      LEFT JOIN messages m ON m.conversation_id = c.id
      WHERE c.site_id = ${siteId} AND c.status = ${status}
      GROUP BY c.id ORDER BY c.updated_at DESC LIMIT ${limit} OFFSET ${offset}
    `;
  } else if (siteId) {
    conversations = await sql`
      SELECT c.*, json_agg(json_build_object('id', m.id, 'role', m.role, 'content', m.content, 'created_at', m.created_at) ORDER BY m.created_at) AS messages
      FROM conversations c
      JOIN sites s ON s.id = c.site_id AND s.owner_id = ${session.user.id}
      LEFT JOIN messages m ON m.conversation_id = c.id
      WHERE c.site_id = ${siteId}
      GROUP BY c.id ORDER BY c.updated_at DESC LIMIT ${limit} OFFSET ${offset}
    `;
  } else {
    conversations = await sql`
      SELECT c.*, json_agg(json_build_object('id', m.id, 'role', m.role, 'content', m.content, 'created_at', m.created_at) ORDER BY m.created_at) AS messages
      FROM conversations c
      JOIN sites s ON s.id = c.site_id AND s.owner_id = ${session.user.id}
      LEFT JOIN messages m ON m.conversation_id = c.id
      GROUP BY c.id ORDER BY c.updated_at DESC LIMIT ${limit} OFFSET ${offset}
    `;
  }

  return Response.json({ conversations, total: conversations.length, page, limit });
}

// POST — persist an owner reply atomically; visitor delivery is a separate read.
export async function POST(req:Request){
 const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',Vary:'Cookie'};
 try{
  const session=await auth();if(!session?.user?.id)throw new HttpBodyError('Unauthorized',401);
  if(!sameApplicationOrigin(req))throw new HttpBodyError('Invalid request origin',403);
  const raw=await readJsonBody(req,20000);if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new HttpBodyError('Invalid reply');const body=raw as Record<string,unknown>;
  if(!isUuid(body.conversation_id)||typeof body.content!=='string'||!body.content.trim()||body.content.length>4000||body.content.includes('\u0000')||body.resolve!==undefined&&typeof body.resolve!=='boolean')throw new HttpBodyError('Use a reply of 1–4000 characters');
  const content=body.content.trim(),resolve=body.resolve===true,requestId=req.headers.get('idempotency-key')||randomUUID();if(!isUuid(requestId))throw new HttpBodyError('Use a valid reply request ID');
  const sql=getDb();const check=await sql`SELECT c.id FROM conversations c JOIN sites s ON s.id=c.site_id WHERE c.id=${body.conversation_id} AND s.owner_id=${session.user.id}`;if(!check.length)throw new HttpBodyError('Conversation not found',404);
  const rows=await sql`WITH owned AS MATERIALIZED(SELECT c.id FROM conversations c JOIN sites s ON s.id=c.site_id WHERE c.id=${body.conversation_id} AND s.owner_id=${session.user.id} FOR UPDATE OF c),existing AS(
   SELECT m.* FROM messages m JOIN owned o ON o.id=m.conversation_id WHERE m.id=${requestId}),saved AS(
   INSERT INTO messages(id,conversation_id,role,content,classification) SELECT ${requestId},o.id,'admin',${content},jsonb_build_object('operator_resolve',${resolve}::boolean) FROM owned o WHERE NOT EXISTS(SELECT 1 FROM existing) ON CONFLICT(id) DO NOTHING RETURNING *),selected AS(
   SELECT * FROM saved UNION ALL SELECT * FROM existing WHERE role='admin' AND content=${content} AND COALESCE((classification->>'operator_resolve')::boolean,false)=${resolve}),updated AS(
   UPDATE conversations c SET updated_at=clock_timestamp(),status=CASE WHEN ${resolve} THEN 'resolved' ELSE c.status END,needs_human=CASE WHEN ${resolve} THEN false ELSE c.needs_human END FROM selected m WHERE c.id=m.conversation_id RETURNING c.id)
   SELECT m.id,m.role,m.content,m.created_at FROM selected m JOIN updated c ON c.id=m.conversation_id`;
  if(!rows.length)throw new HttpBodyError('This reply request conflicts with an earlier reply; reload before retrying',409);
  return Response.json({success:true,message:rows[0],persisted:true,visitor_delivery:'pending_read'},{headers});
 }catch(error){return Response.json({error:error instanceof HttpBodyError?error.message:'The reply could not be saved. Keep your draft and try again.'},{status:error instanceof HttpBodyError?error.status:503,headers});}
}
