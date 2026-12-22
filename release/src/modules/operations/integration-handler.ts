import {authorized} from '@/modules/integrations/server/v1-handlers';
import {IntegrationError} from '@/modules/integrations/contracts';
import {privateHeaders} from '@/modules/integrations/server/http';
import {isUuid} from '@/shared/security/identifiers';
import {readDigest} from './repository';
import {digestCsv,digestMarkdown,type DigestRecord} from './exports';
import {createOperationsService} from './service';
import {OperationsError,digestQuery} from './contracts';
/** reports:read grants aggregate snapshots only, never raw replies or confirmation actions. */
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){return authorized(request,'reports:read',async grant=>{
 if(process.env.SUPPORT_OPERATIONS_READY!=='true')throw new IntegrationError('Support operations are not configured',503);
 const id=(await params).id;if(!isUuid(id))throw new IntegrationError('Invalid digest ID');
 const format=new URL(request.url).searchParams.get('format')||'json';if(!['json','csv','md'].includes(format))throw new IntegrationError('Choose JSON, CSV or Markdown');
 const saved=await readDigest(grant.ownerId,id,grant.siteId);if(!saved)throw new IntegrationError('Digest not found',404);
 const safe={id:saved.id,checksum:saved.checksum,kind:saved.kind,payload:saved.payload,created_at:saved.created_at} as unknown as DigestRecord;
 const headers={...privateHeaders,'X-Digest-ID':safe.id,'X-Digest-Checksum':safe.checksum};
 return {resourceId:id,response:format==='json'?Response.json(safe,{headers}):new Response(format==='md'?digestMarkdown(safe):digestCsv(safe),{headers:{...headers,'Content-Type':format==='md'?'text/markdown; charset=utf-8':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="support-digest-${id}.${format}"`}})};
 });}
export async function listGET(request:Request){return authorized(request,'reports:read',async grant=>{
 if(process.env.SUPPORT_OPERATIONS_READY!=='true')throw new IntegrationError('Support operations are not configured',503);
 const params=new URL(request.url).searchParams;if(params.has('site_id')&&params.get('site_id')!==grant.siteId)throw new IntegrationError('Credential does not allow this website',403);
 try{const page=await createOperationsService().listDigests(grant.ownerId,grant.siteId,digestQuery(params));return {resourceId:grant.siteId,response:Response.json(page,{headers:privateHeaders})};}
 catch(error){if(error instanceof OperationsError)throw new IntegrationError(error.message,error.status);throw error;}
 });}
