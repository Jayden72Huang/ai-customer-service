import {getDb} from '@/core/database';
import {readJsonBody,HttpBodyError} from '@/shared/http/body';
import {isUuid} from '@/shared/security/identifiers';
const headers={'Access-Control-Allow-Origin':'*','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
/** Read only the human replies belonging to the widget's exact site/conversation/visitor. */
export async function POST(request:Request){try{
 const raw=await readJsonBody(request,4096);if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new HttpBodyError('Invalid conversation request');const input=raw as Record<string,unknown>;
 if(typeof input.api_key!=='string'||!input.api_key||input.api_key.length>200||!isUuid(input.conversation_id)||typeof input.visitor_id!=='string'||!input.visitor_id||input.visitor_id.length>160)throw new HttpBodyError('Use the current widget and visitor conversation');
 const cursor=input.after as {id?:unknown;created_at?:unknown}|undefined;
 if(cursor&&(!isUuid(cursor.id)||typeof cursor.created_at!=='string'||cursor.created_at.length>40||!Number.isFinite(Date.parse(cursor.created_at))))throw new HttpBodyError('Invalid message cursor');
 const sql=getDb();const owned=await sql`SELECT c.id FROM conversations c JOIN sites s ON s.id=c.site_id WHERE c.id=${input.conversation_id} AND c.visitor_id=${input.visitor_id} AND s.api_key=${input.api_key}`;
 if(!owned.length)throw new HttpBodyError('Conversation not found',404);
 const messages=await sql`SELECT id,role,content,created_at,to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_created_at FROM messages WHERE conversation_id=${input.conversation_id} AND role='admin'
 AND (${cursor?.id??null}::uuid IS NULL OR (created_at,id)>(${cursor?.created_at??null}::timestamptz,${cursor?.id??null}::uuid)) ORDER BY created_at ASC,id ASC LIMIT 50`;
 const last=messages.at(-1);return Response.json({messages,after:last?{id:last.id,created_at:last.cursor_created_at}:cursor||null,delivery:'read_response_only'},{headers});
}catch(error){return Response.json({error:error instanceof HttpBodyError?error.message:'Human replies could not be read'},{status:error instanceof HttpBodyError?error.status:503,headers});}}
export function OPTIONS(){return new Response(null,{headers:{...headers,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'}});}
