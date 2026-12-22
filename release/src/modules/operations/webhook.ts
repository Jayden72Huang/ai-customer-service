import {Resend} from 'resend';
import {recordMailEvent} from './repository';
import {privateHeaders,operationsFailure} from './http';
import {OperationsError} from './contracts';
export async function POST(request:Request){try{
 if(process.env.SUPPORT_OPERATIONS_READY!=='true'||!process.env.RESEND_WEBHOOK_SECRET)throw new OperationsError('Notification callbacks are not configured',503);
 const reader=request.body?.getReader(),parts:Uint8Array[]=[];let bytes=0;
 if(reader)try{while(true){const part=await reader.read();if(part.done)break;bytes+=part.value.length;if(bytes>256000){await reader.cancel();throw new OperationsError('Webhook body is too large',413);}parts.push(part.value);}}finally{reader.releaseLock();}
 const payload=Buffer.concat(parts).toString('utf8');let event:Record<string,unknown>;
 try{event=new Resend(process.env.RESEND_API_KEY||'webhook-verification-only').webhooks.verify({payload,webhookSecret:process.env.RESEND_WEBHOOK_SECRET,headers:{id:request.headers.get('svix-id')||'',timestamp:request.headers.get('svix-timestamp')||'',signature:request.headers.get('svix-signature')||''}}) as unknown as Record<string,unknown>;}catch{throw new OperationsError('Invalid webhook signature',403);}
 const id=request.headers.get('svix-id')||'',data=event.data as {email_id?:unknown}|undefined,type=String(event.type),at=String(event.created_at);
 if(!id||id.length>200||!data||typeof data.email_id!=='string'||data.email_id.length>160||!Number.isFinite(Date.parse(at)))throw new OperationsError('Invalid delivery event');
 if(!['email.delivered','email.bounced','email.failed'].includes(type))return Response.json({received:true,ignored:true},{headers:privateHeaders});
 const matched=await recordMailEvent(id,data.email_id,type,new Date(at).toISOString());return Response.json({received:true,matched},{headers:privateHeaders});
 }catch(e){return operationsFailure(e);}}
