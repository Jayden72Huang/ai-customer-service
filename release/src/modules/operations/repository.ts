import {getDb} from '@/core/database';
import type {ConfirmedSource,NotificationJob,DigestQuery,DigestSummary} from './contracts';
export async function owner(actor:string,site:string){return (await getDb()`SELECT id,name,settings FROM sites WHERE id=${site} AND owner_id=${actor}`)[0]||null;}
export async function action(actor:string,site:string,name:string,input:Record<string,unknown>,request:string){return (await getDb()`SELECT support_owner_action(${actor}::uuid,${site}::uuid,${name},${JSON.stringify(input)}::jsonb,${request}::uuid) AS result`)[0].result;}
export async function overview(actor:string,site:string){
 const rows=await getDb()`SELECT s.id,
 (SELECT count(*)::int FROM support_tasks WHERE site_id=s.id AND closed_at IS NULL) AS open_task_count,
 COALESCE((SELECT jsonb_agg(x ORDER BY x.closed_at IS NOT NULL,x.state='awaiting_customer',x.last_requested_at,x.id) FROM(SELECT id,conversation_id,state,priority,assigned_to,opened_at,claimed_at,first_reply_at,last_requested_at,last_reply_at,closed_at FROM support_tasks WHERE site_id=s.id ORDER BY closed_at IS NOT NULL,state='awaiting_customer',last_requested_at,id LIMIT 50)x),'[]') AS tasks,
 COALESCE((SELECT jsonb_agg(x ORDER BY x.created_at DESC,x.id) FROM(SELECT id,kind,state,attempts,last_error,task_id,created_at,accepted_at,delivered_at FROM support_notifications WHERE site_id=s.id ORDER BY created_at DESC,id LIMIT 50)x),'[]') AS notifications,
 COALESCE((SELECT jsonb_agg(x ORDER BY x.created_at DESC,x.id) FROM(SELECT id,conversation_id,message_id,question,answer,reference,public_allowed,state,suggestion_id,last_error,created_at FROM support_resolution_sources WHERE site_id=s.id AND confirmed_by=${actor} ORDER BY created_at DESC,id LIMIT 50)x),'[]') AS confirmed_sources,
 COALESCE((SELECT jsonb_agg(x ORDER BY x.created_at DESC,x.id) FROM(SELECT id,suggested_question,suggested_answer,status,context,created_at FROM learning_suggestions WHERE site_id=s.id AND context->>'origin'='confirmed_human_resolution' ORDER BY created_at DESC,id LIMIT 50)x),'[]') AS suggestions
 FROM sites s WHERE s.id=${site} AND s.owner_id=${actor}`;
 return rows[0]||null;
}
export async function claimSource(actor:string,site:string,id:string){
 const rows=await getDb()`UPDATE support_resolution_sources r SET state='generating',lease_id=gen_random_uuid(),lease_expires_at=clock_timestamp()+interval '2 minutes',last_error=NULL
 FROM sites s WHERE r.id=${id} AND r.site_id=s.id AND s.id=${site} AND s.owner_id=${actor} AND r.confirmed_by=s.owner_id
 AND(r.state='pending' OR(r.state='generating' AND r.lease_expires_at<clock_timestamp())) RETURNING r.*`;
 return rows[0] as unknown as ConfirmedSource|undefined;
}
export async function releaseSource(source:ConfirmedSource,error:string){await getDb()`UPDATE support_resolution_sources SET state='pending',lease_id=NULL,lease_expires_at=NULL,last_error=${error} WHERE id=${source.id} AND state='generating' AND lease_id=${source.lease_id}`;}
export async function activeBundle(actor:string,site:string){
 const rows=await getDb()`SELECT v.payload FROM sites s JOIN knowledge_channels c ON c.site_id=s.id JOIN knowledge_versions v ON v.id=c.active_version_id AND v.site_id=s.id WHERE s.id=${site} AND s.owner_id=${actor}`;
 return rows[0]?.payload as {items:{id:string;title:string;content:string}[]}|undefined;
}
export async function finishSource(actor:string,source:ConfirmedSource,draft:{question:string;answer:string;decision:string;reason:string}|null){
 const sql=getDb();
 // The same source cannot create two proposals, including concurrent/expired workers.
 if(!draft){const rows=await sql`UPDATE support_resolution_sources r SET state='skipped',lease_id=NULL,lease_expires_at=NULL,last_error='no_reusable_supported_answer'
 FROM sites s WHERE r.id=${source.id} AND r.site_id=s.id AND s.owner_id=${actor} AND r.confirmed_by=s.owner_id AND r.state='generating' AND r.lease_id=${source.lease_id} AND r.lease_expires_at>clock_timestamp() RETURNING r.id`;return rows.length?{skipped:true}:null;}
 const context={origin:'confirmed_human_resolution',requires_version_review:true,unverified:true,resolution_id:source.id,source_checksum:source.checksum,reference:source.reference,content_decision:source.public_allowed?draft.decision:'private_only',decision_reason:draft.reason,search_demand:'unverified'};
 const rows=await sql`WITH eligible AS MATERIALIZED(SELECT r.id FROM support_resolution_sources r JOIN sites s ON s.id=r.site_id WHERE r.id=${source.id} AND s.owner_id=${actor} AND r.confirmed_by=s.owner_id AND r.state='generating' AND r.lease_id=${source.lease_id} AND r.lease_expires_at>clock_timestamp() FOR UPDATE OF r),
 saved AS(INSERT INTO learning_suggestions(site_id,suggested_question,suggested_answer,status,suggestion_type,context) SELECT ${source.site_id},${draft.question},${draft.answer},'pending','new_qa',${JSON.stringify(context)}::jsonb FROM eligible RETURNING id),
 changed AS(UPDATE support_resolution_sources r SET state='generated',suggestion_id=p.id,lease_id=NULL,lease_expires_at=NULL FROM saved p WHERE r.id IN(SELECT id FROM eligible) RETURNING r.id,p.id AS suggestion_id)
 SELECT * FROM changed`;
 return rows[0]||null;
}
export async function pendingSources(actor:string,site:string){return getDb()`SELECT r.id FROM support_resolution_sources r JOIN sites s ON s.id=r.site_id WHERE r.site_id=${site} AND s.owner_id=${actor} AND r.confirmed_by=s.owner_id AND (r.state='pending' OR(r.state='generating' AND r.lease_expires_at<clock_timestamp())) ORDER BY r.created_at,r.id LIMIT 3`;}

export async function digest(actor:string,site:string,days:1|7,start:string,end:string){
 const kind=days===1?'daily_digest':'weekly_digest';
 const rows=await getDb()`WITH brand AS(SELECT id,name,owner_id,settings FROM sites WHERE id=${site} AND owner_id=${actor}),
 data AS(SELECT b.*,jsonb_build_object('schema_version','support-operations/1','site_id',b.id,'site_name',b.name,'window',jsonb_build_object('start',${start}::text,'end_exclusive',${end}::text,'timezone','UTC'),'backlog_as_of',statement_timestamp(),
 'metrics',jsonb_build_object(
 'open_tasks',(SELECT count(*) FROM support_tasks t WHERE t.site_id=b.id AND t.closed_at IS NULL),
 'actionable_tasks',(SELECT count(*) FROM support_tasks t WHERE t.site_id=b.id AND t.closed_at IS NULL AND t.state IN ('open','claimed')),
 'awaiting_customer_tasks',(SELECT count(*) FROM support_tasks t WHERE t.site_id=b.id AND t.closed_at IS NULL AND t.state='awaiting_customer'),
 'unclaimed_tasks',(SELECT count(*) FROM support_tasks t WHERE t.site_id=b.id AND t.closed_at IS NULL AND t.assigned_to IS NULL),
 'operator_closed_tasks',(SELECT count(*) FROM support_tasks t WHERE t.site_id=b.id AND t.closed_at>=${start}::timestamptz AND t.closed_at<${end}::timestamptz),
 'replied_tasks',(SELECT count(*) FROM support_tasks t WHERE t.site_id=b.id AND t.first_reply_at>=${start}::timestamptz AND t.first_reply_at<${end}::timestamptz),
 'mean_first_reply_seconds',(SELECT avg(GREATEST(0,extract(epoch FROM(t.first_reply_at-t.opened_at)))) FROM support_tasks t WHERE t.site_id=b.id AND t.first_reply_at>=${start}::timestamptz AND t.first_reply_at<${end}::timestamptz),
 'confirmed_sources',(SELECT count(*) FROM support_resolution_sources r WHERE r.site_id=b.id AND r.created_at>=${start}::timestamptz AND r.created_at<${end}::timestamptz),
 'knowledge_proposals',(SELECT count(*) FROM learning_suggestions l WHERE l.site_id=b.id AND l.context->>'origin'='confirmed_human_resolution' AND l.created_at>=${start}::timestamptz AND l.created_at<${end}::timestamptz),
 'recorded_interactions',(SELECT count(*) FROM interaction_logs l WHERE l.site_id=b.id AND l.created_at>=${start}::timestamptz AND l.created_at<${end}::timestamptz),
 'provider_accepted',(SELECT count(*) FROM support_notifications n WHERE n.site_id=b.id AND n.accepted_at>=${start}::timestamptz AND n.accepted_at<${end}::timestamptz),
 'mail_server_delivered',(SELECT count(*) FROM support_notifications n WHERE n.site_id=b.id AND n.delivered_at>=${start}::timestamptz AND n.delivered_at<${end}::timestamptz),
 'customer_confirmed_resolution',NULL,'hours_saved',NULL,'organic_search_clicks',NULL),
 'task_refs',COALESCE((SELECT jsonb_agg(x) FROM(SELECT id,conversation_id,state,priority,opened_at FROM support_tasks t WHERE t.site_id=b.id AND t.closed_at IS NULL ORDER BY t.opened_at,t.id LIMIT 50)x),'[]'),
 'coverage',jsonb_build_object('task_limit',50,'tasks_omitted',GREATEST(0,(SELECT count(*) FROM support_tasks t WHERE t.site_id=b.id AND t.closed_at IS NULL)-50),'customer_outcomes','unmeasured','traffic_identity','unverified','delivery_means','receiving_mail_server_not_human_read','backlog_window','current_at_generation; metrics use the stated interval')) AS payload FROM brand b),
 saved AS(INSERT INTO support_digest_snapshots(site_id,owner_id,kind,window_start,window_end,payload,checksum) SELECT id,owner_id,${kind},${start}::timestamptz,${end}::timestamptz,payload,knowledge_hash(payload) FROM data ON CONFLICT DO NOTHING RETURNING *),
 chosen AS(SELECT * FROM saved UNION ALL SELECT * FROM support_digest_snapshots WHERE site_id=${site} AND owner_id=${actor} AND kind=${kind} AND window_end=${end}::timestamptz AND NOT EXISTS(SELECT 1 FROM saved)),
 queued AS(INSERT INTO support_notifications(site_id,owner_id,kind,dedupe_key,recipient,payload,state,last_error)
 SELECT c.site_id,c.owner_id,c.kind,c.id::text,NULLIF(b.settings->>'escalation_email',''),jsonb_build_object('digest_id',c.id,'site_name',b.name,'metrics',c.payload->'metrics','checksum',c.checksum),
 CASE WHEN COALESCE(b.settings->>'escalation_email','')='' THEN 'blocked' ELSE 'pending' END,
 CASE WHEN COALESCE(b.settings->>'escalation_email','')='' THEN 'recipient_not_configured' ELSE NULL END FROM chosen c JOIN brand b ON b.id=c.site_id
 ON CONFLICT DO NOTHING RETURNING id)
 SELECT id,site_id,owner_id,kind,window_start,window_end,payload,checksum,created_at,(SELECT count(*) FROM queued) AS notifications_created FROM chosen`;
 return rows[0]||null;
}
export async function readDigest(actor:string,id:string,requiredSite:string|null=null){return(await getDb()`SELECT d.* FROM support_digest_snapshots d JOIN sites s ON s.id=d.site_id WHERE d.id=${id} AND d.owner_id=${actor} AND s.owner_id=${actor} AND(${requiredSite}::uuid IS NULL OR s.id=${requiredSite}::uuid)`)[0]||null;}
export async function listDigests(actor:string,site:string,input:DigestQuery){
 const kind=input.period==='daily'?'daily_digest':'weekly_digest';
 const rows=await getDb()`WITH scope AS(SELECT id FROM sites WHERE id=${site} AND owner_id=${actor}),
 anchor AS(SELECT d.id,d.window_end FROM support_digest_snapshots d JOIN scope s ON s.id=d.site_id WHERE d.owner_id=${actor} AND d.kind=${kind} AND d.id=${input.before}::uuid),
 page AS(SELECT d.id,d.kind,d.window_start,d.window_end,d.created_at,d.checksum FROM support_digest_snapshots d JOIN scope s ON s.id=d.site_id
 WHERE d.owner_id=${actor} AND d.kind=${kind} AND(${input.before}::uuid IS NULL OR(d.window_end,d.id)<(SELECT window_end,id FROM anchor))
 ORDER BY d.window_end DESC,d.id DESC LIMIT ${input.limit+1})
 SELECT s.id,(${input.before}::uuid IS NULL OR EXISTS(SELECT 1 FROM anchor)) AS cursor_valid,
 COALESCE((SELECT jsonb_agg(p ORDER BY p.window_end DESC,p.id DESC) FROM page p),'[]') AS digests FROM scope s`;
 return rows[0] as unknown as {id:string;cursor_valid:boolean;digests:DigestSummary[]}|undefined;
}
export async function enqueueReminders(actor:string,site:string){await getDb()`INSERT INTO support_notifications(site_id,owner_id,task_id,kind,dedupe_key,recipient,payload,state,last_error)
 SELECT s.id,s.owner_id,t.id,'reminder',t.id::text||':'||to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD'),NULLIF(s.settings->>'escalation_email',''),jsonb_build_object('task_id',t.id,'conversation_id',t.conversation_id,'requested_at',t.last_requested_at,'site_name',s.name,'priority',t.priority),
 CASE WHEN COALESCE(s.settings->>'escalation_email','')='' THEN 'blocked' ELSE 'pending' END,CASE WHEN COALESCE(s.settings->>'escalation_email','')='' THEN 'recipient_not_configured' ELSE NULL END
 FROM sites s JOIN support_tasks t ON t.site_id=s.id WHERE s.id=${site} AND s.owner_id=${actor} AND t.closed_at IS NULL AND(t.last_reply_at IS NULL OR t.last_reply_at<t.last_requested_at) AND t.last_requested_at<clock_timestamp()-interval '24 hours' ON CONFLICT DO NOTHING`;}
export async function retryNotification(actor:string,site:string,id:string,input:Record<string,unknown>,request:string){return(await getDb()`SELECT support_retry_notification(${actor}::uuid,${site}::uuid,${id}::uuid,${JSON.stringify(input)}::jsonb,${request}::uuid) AS result`)[0].result;}
export async function enqueueQualityAlert(actor:string,site:string,messages:string[]){await getDb()`INSERT INTO support_notifications(site_id,owner_id,kind,dedupe_key,recipient,payload,state,last_error)
 SELECT s.id,s.owner_id,'quality_alert',to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD'),NULLIF(s.settings->>'escalation_email',''),jsonb_build_object('site_name',s.name,'alerts',${JSON.stringify(messages.slice(0,5).map(m=>m.slice(0,300)))}::jsonb,'assessment_method','model_inference'),
 CASE WHEN COALESCE(s.settings->>'escalation_email','')='' THEN 'blocked' ELSE 'pending' END,CASE WHEN COALESCE(s.settings->>'escalation_email','')='' THEN 'recipient_not_configured' ELSE NULL END FROM sites s WHERE s.id=${site} AND s.owner_id=${actor} ON CONFLICT DO NOTHING`;}
export async function effects(actor:string,site:string){return(await getDb()`SELECT s.id,
 COALESCE((SELECT jsonb_agg(x) FROM(SELECT r.id,r.created_at,r.version_id,e.id AS evaluation_id,e.state,e.verdicts,
 jsonb_array_length(e.results) AS generated_case_pairs,jsonb_array_length(t.cases) AS frozen_cases FROM knowledge_release_events r
 JOIN knowledge_evaluations e ON e.site_id=r.site_id AND e.version_id=r.version_id AND e.id::text=r.metadata->>'evaluation_id' AND e.state='passed'
 JOIN knowledge_test_suites t ON t.id=e.suite_id WHERE r.site_id=s.id AND r.event_type='knowledge_activated' ORDER BY r.created_at DESC LIMIT 10)x),'[]') AS releases
 FROM sites s WHERE s.id=${site} AND s.owner_id=${actor}`)[0]||null;}
export async function blockUnconfigured(actor:string,site:string){await getDb()`UPDATE support_notifications n SET state='blocked',last_error='provider_not_configured' FROM sites s WHERE n.site_id=s.id AND s.id=${site} AND s.owner_id=${actor} AND n.owner_id=s.owner_id AND n.state IN ('pending','retry')` ;}
export async function claimNotification(actor:string,site:string,defaults:{from:string;app_url:string}){return(await getDb()`SELECT support_claim_notification(${actor}::uuid,${site}::uuid,${JSON.stringify(defaults)}::jsonb) AS job`)[0].job as NotificationJob|null;}
export async function finishNotification(job:NotificationJob,result:unknown){return(await getDb()`SELECT support_finish_notification(${job.id}::uuid,${job.lease_id}::uuid,${JSON.stringify(result)}::jsonb) AS saved`)[0].saved as boolean;}
export async function recordMailEvent(id:string,email:string,type:string,at:string){return(await getDb()`SELECT support_record_mail_event(${id},${email},${type},${at}::timestamptz) AS matched`)[0].matched as boolean;}
