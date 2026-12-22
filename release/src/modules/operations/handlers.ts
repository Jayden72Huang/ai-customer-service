import {auth} from '@/core/auth/server';
import {sameApplicationOrigin} from '@/shared/security/origin';
import {isUuid} from '@/shared/security/identifiers';
import {readJsonBody} from '@/shared/http/body';
import {OperationsError,boundedText,digestQuery} from './contracts';
import {createOperationsService} from './service';
import {dispatchNotifications} from './delivery';
import {digestMarkdown,digestCsv,type DigestRecord} from './exports';
import {owner,retryNotification} from './repository';
import {privateHeaders,operationsFailure} from './http';
async function session(){const s=await auth();if(!s?.user?.id)throw new OperationsError('Sign in to manage support operations',401);if(process.env.SUPPORT_OPERATIONS_READY!=='true')throw new OperationsError('Support operations schema is not configured',503);return s.user.id;}
function id(value:unknown){if(!isUuid(value))throw new OperationsError('Choose a valid resource');return value;}
export async function GET(request:Request){try{const actor=await session(),site=id(new URL(request.url).searchParams.get('site_id'));return Response.json(await createOperationsService().overview(actor,site),{headers:privateHeaders});}catch(e){return operationsFailure(e);}}
export async function POST(request:Request){try{
 const actor=await session();if(!sameApplicationOrigin(request,true))throw new OperationsError('Invalid request origin',403);const raw=await readJsonBody(request,16000);if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new OperationsError('Invalid request');const b=raw as Record<string,unknown>,site=id(b.site_id),requestId=id(request.headers.get('idempotency-key')),service=createOperationsService();let result:unknown;
 if(b.action==='claim'||b.action==='resolve')result=await service.action(actor,site,b.action,{task_id:id(b.task_id),note:boundedText(b.note??'Owner updated this support task','task note',8,1000)},requestId);
 else if(b.action==='reconcile')result=await service.action(actor,site,'reconcile',{},requestId);
 else if(b.action==='confirm_source'){
  if(b.confirm_facts!==true||b.allow_reuse!==true||typeof b.public_allowed!=='boolean')throw new OperationsError('Confirm factual accuracy, permission to reuse and public reuse explicitly');
  result=await service.action(actor,site,'confirm_source',{message_id:id(b.message_id),reference:boundedText(b.reference,'source reference',3,500),confirm_facts:true,allow_reuse:true,public_allowed:b.public_allowed},requestId);
 }else if(b.action==='generate')result=await service.generate(actor,site,id(b.source_id));
 else if(b.action==='promote'){
  if(process.env.KNOWLEDGE_WORKFLOW_READY!=='true')throw new OperationsError('Versioned knowledge is not configured',503);
  if(b.confirm_facts!==true||!Number.isSafeInteger(b.expected_revision)||Number(b.expected_revision)<1)throw new OperationsError('Confirm the draft facts and current knowledge revision');
  result=await service.action(actor,site,'promote',{suggestion_id:id(b.suggestion_id),suite_id:id(b.suite_id),expected_revision:b.expected_revision,confirm_facts:true,note:boundedText(b.note,'revision note',8,1000)},requestId);
 }else if(b.action==='digest'){if(b.days!==1&&b.days!==7)throw new OperationsError('Choose a daily or weekly digest');result=await service.createDigest(actor,site,b.days);}
 else if(b.action==='retry_notification'){
  if(!await owner(actor,site))throw new OperationsError('Website not found',404);if(b.confirm_reconciled!==true)throw new OperationsError('Confirm that provider delivery state was checked before retrying');
  const notification=id(b.notification_id);result=await retryNotification(actor,site,notification,{notification_id:notification,confirm_reconciled:true,note:boundedText(b.note,'reconciliation note',8,1000)},requestId);
 }
 else if(b.action==='dispatch'){await service.overview(actor,site);result=await dispatchNotifications(actor,site);}
 else throw new OperationsError('Unsupported operation');
 return Response.json(result,{headers:privateHeaders});
 }catch(e){return operationsFailure(e);}}
export async function digestGET(request:Request,{params}:{params:Promise<{id:string}>}){try{const actor=await session(),value=await createOperationsService().readDigest(actor,id((await params).id)) as unknown as DigestRecord;const format=new URL(request.url).searchParams.get('format')||'json';if(format==='json')return Response.json(value,{headers:privateHeaders});if(!['csv','md'].includes(format))throw new OperationsError('Choose JSON, CSV or Markdown');return new Response(format==='md'?digestMarkdown(value):digestCsv(value),{headers:{...privateHeaders,'Content-Type':format==='md'?'text/markdown; charset=utf-8':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="support-digest-${value.id}.${format}"`,'X-Digest-Checksum':value.checksum}});}catch(e){return operationsFailure(e);}}
export async function digestsGET(request:Request){try{const actor=await session(),params=new URL(request.url).searchParams;return Response.json(await createOperationsService().listDigests(actor,id(params.get('site_id')),digestQuery(params)),{headers:privateHeaders});}catch(e){return operationsFailure(e);}}
