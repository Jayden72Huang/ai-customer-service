import type {DeliveryResult,NotificationJob} from './contracts';
import * as repository from './repository';
export function deliveryConfiguration(){
 const app=process.env.NEXT_PUBLIC_APP_URL,from=process.env.SUPPORT_EMAIL_FROM;
 if(process.env.APP_LOCAL_SANDBOX==='true'||process.env.SUPPORT_NOTIFICATIONS_ENABLED!=='true'||!process.env.RESEND_API_KEY||!from||!app)return null;
 try{const url=new URL(app);if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)return null;return {from,app_url:url.origin};}catch{return null;}
}
export async function sendNotification(job:NotificationJob):Promise<DeliveryResult>{
 const e=job.envelope,p=e.payload;const title=e.kind==='handoff'?'人工处理待办':e.kind==='reminder'?'人工处理待办提醒':e.kind==='quality_alert'?'客服质量待核查':'客服运营摘要';
 // Envelope and task references are frozen in the database before the first attempt.
 const text=[title,'',`品牌：${String(p.site_name||'')}`,p.priority?`优先级：${String(p.priority)}`:'',p.conversation_id?`会话：${String(p.conversation_id)}`:'',p.metrics?JSON.stringify(p.metrics,null,2):'',p.alerts?'模型推断，需负责人核查：\n'+JSON.stringify(p.alerts):'',p.checksum?`快照校验：${String(p.checksum)}`:'',`后台：${e.app_url}/dashboard/${e.kind==='handoff'||e.kind==='reminder'?'conversations':'insights'}`,p.digest_id?`摘要快照 ID：${String(p.digest_id)}`:'','待办状态和服务商接受不证明客户已阅读或问题已解决。'].filter(Boolean).join('\n');
 try{
  const response=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'support-notification/'+job.id},body:JSON.stringify({from:e.from,to:[e.to],subject:title+' · '+String(p.site_name||''),text})});
  if(!response.ok)return {state:response.status===429||response.status>=500?'retry':response.status===401||response.status===403?'blocked':'failed',error:response.status===401||response.status===403?'provider_configuration_rejected':'provider_http_'+response.status};
  const body=await response.json();if(typeof body.id!=='string'||body.id.length>160)return {state:'retry',error:'provider_receipt_missing'};
  return {state:'accepted',provider_id:body.id};
 }catch{return {state:'retry',error:'provider_request_failed_or_timed_out'};}
}
export async function dispatchNotifications(actor:string,site:string,{repo=repository,send=sendNotification,configuration=deliveryConfiguration}:{repo?:typeof repository;send?:(job:NotificationJob)=>Promise<DeliveryResult>;configuration?:()=>{from:string;app_url:string}|null}={}){
 const config=configuration();if(!config){await repo.blockUnconfigured(actor,site);return {state:'blocked',reason:'provider_not_configured',attempted:0};}
 const results=[];
 for(let i=0;i<1;i++){const job=await repo.claimNotification(actor,site,config);if(!job)break;let result:DeliveryResult;try{result=await send(job);}catch{result={state:'retry',error:'provider_request_failed_or_timed_out'};}const saved=await repo.finishNotification(job,result);results.push({id:job.id,state:result.state,receipt_saved:saved});}
 return {attempted:results.length,results};
}
