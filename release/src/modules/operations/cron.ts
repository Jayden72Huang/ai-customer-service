import {timingSafeEqual} from 'node:crypto';
import {getDb} from '@/core/database';
import {auth} from '@/core/auth/server';
import {sameApplicationOrigin} from '@/shared/security/origin';
import {readJsonBody} from '@/shared/http/body';
import {isUuid} from '@/shared/security/identifiers';
import {createOperationsService} from './service';
import {dispatchNotifications} from './delivery';
import {pendingSources} from './repository';
import {OperationsError} from './contracts';
import {operationsFailure,privateHeaders} from './http';
export async function runSiteOperations(actor:string,site:string,kind:'daily'|'weekly'|'delivery'){
 const service=createOperationsService();const results:unknown[]=[];
 if(kind==='weekly')for(const source of (await pendingSources(actor,site)).slice(0,1)){try{results.push(await service.generate(actor,site,source.id as string));}catch{results.push({source_id:source.id,status:'draft_failed_retryable'});}}
 const digest=kind==='delivery'?null:await service.createDigest(actor,site,kind==='daily'?1:7);
 const delivery=await dispatchNotifications(actor,site);return {site_id:site,digest,learning_results:results,delivery};
}
export async function handler(request:Request){try{
 if(process.env.SUPPORT_OPERATIONS_READY!=='true')throw new OperationsError('Support operations are not configured',503);
 const a=Buffer.from(request.headers.get('authorization')||''),b=Buffer.from('Bearer '+(process.env.CRON_SECRET||''));const scheduled=!!process.env.CRON_SECRET&&a.length===b.length&&timingSafeEqual(a,b);
 const url=new URL(request.url),kind=url.searchParams.get('kind')||'daily';if(!['daily','weekly','delivery'].includes(kind))throw new OperationsError('Unsupported task');
 let sites:Record<string,unknown>[];
 if(scheduled){const cursor=url.searchParams.get('after');if(cursor&&!isUuid(cursor))throw new OperationsError('Invalid cursor');sites=await getDb()`SELECT id,owner_id FROM sites WHERE(${cursor}::uuid IS NULL OR id>${cursor}::uuid) ORDER BY id LIMIT 10`;}
 else{
  if(request.method!=='POST')throw new OperationsError('Unauthorized',401);const session=await auth();if(!session?.user?.id)throw new OperationsError('Unauthorized',401);if(!sameApplicationOrigin(request,true))throw new OperationsError('Invalid request origin',403);
  const body=await readJsonBody(request,4000) as {site_id?:unknown};if(!isUuid(body?.site_id))throw new OperationsError('Choose a website');sites=await getDb()`SELECT id,owner_id FROM sites WHERE id=${body.site_id} AND owner_id=${session.user.id}`;if(!sites.length)throw new OperationsError('Website not found',404);
 }
 const results:unknown[]=[],deadline=Date.now()+45000;let next:string|null=null;
 for(const site of sites){if(Date.now()>deadline)break;try{results.push(await runSiteOperations(String(site.owner_id),String(site.id),kind as 'daily'|'weekly'|'delivery'));}catch{results.push({site_id:site.id,status:'failed_retryable'});}next=String(site.id);}
 return Response.json({processed:results.length,next_after:next,has_more:results.length<sites.length||sites.length===10,results,scheduled},{headers:privateHeaders});
 }catch(e){return operationsFailure(e);}}
