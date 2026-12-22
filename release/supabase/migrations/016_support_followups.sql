ALTER TABLE support_tasks ADD COLUMN last_requested_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp();
ALTER TABLE support_tasks ADD COLUMN last_reply_at TIMESTAMPTZ;
UPDATE support_tasks SET last_requested_at=opened_at,last_reply_at=first_reply_at;
UPDATE support_notifications n SET payload=n.payload||jsonb_build_object('requested_at',t.last_requested_at) FROM support_tasks t WHERE t.id=n.task_id AND NOT(n.payload?'requested_at');
CREATE OR REPLACE FUNCTION support_open_task(target UUID,conv UUID) RETURNS UUID LANGUAGE plpgsql AS $$
DECLARE task support_tasks%ROWTYPE;brand sites%ROWTYPE;current_conv conversations%ROWTYPE;question messages%ROWTYPE;notify BOOLEAN:=false;key TEXT;
BEGIN
 SELECT * INTO brand FROM sites WHERE id=target FOR UPDATE;
 SELECT * INTO current_conv FROM conversations WHERE id=conv AND site_id=target;
 IF NOT FOUND OR NOT current_conv.needs_human OR current_conv.status<>'waiting_human' THEN RETURN NULL;END IF;
 SELECT * INTO question FROM messages WHERE conversation_id=conv AND role='user' ORDER BY created_at DESC,id DESC LIMIT 1;
 SELECT * INTO task FROM support_tasks WHERE conversation_id=conv AND closed_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN
  INSERT INTO support_tasks(site_id,conversation_id,priority,last_requested_at) VALUES(target,conv,current_conv.priority,COALESCE(question.created_at,clock_timestamp())) RETURNING * INTO task;
  INSERT INTO support_task_events(task_id,event_type) VALUES(task.id,'opened');notify:=true;key:=task.id::text;
 ELSIF task.state='awaiting_customer' AND question.created_at>task.last_reply_at THEN
  UPDATE support_tasks SET state=CASE WHEN assigned_to=brand.owner_id THEN 'claimed' ELSE 'open' END,
  assigned_to=CASE WHEN assigned_to=brand.owner_id THEN assigned_to ELSE NULL END,
  priority=current_conv.priority,last_requested_at=question.created_at,updated_at=clock_timestamp() WHERE id=task.id RETURNING * INTO task;
  INSERT INTO support_task_events(task_id,event_type,metadata) VALUES(task.id,'visitor_followup',jsonb_build_object('question_message_id',question.id));
  notify:=true;key:=task.id::text||':'||question.id::text;
 END IF;
 IF notify THEN
  INSERT INTO support_notifications(site_id,owner_id,task_id,kind,dedupe_key,recipient,payload,state,last_error)
  VALUES(target,brand.owner_id,task.id,'handoff',key,NULLIF(brand.settings->>'escalation_email',''),jsonb_build_object('task_id',task.id,'conversation_id',conv,'requested_at',task.last_requested_at,'site_name',brand.name,'priority',current_conv.priority),
  CASE WHEN COALESCE(brand.settings->>'escalation_email','')='' THEN 'blocked' ELSE 'pending' END,CASE WHEN COALESCE(brand.settings->>'escalation_email','')='' THEN 'recipient_not_configured' ELSE NULL END) ON CONFLICT DO NOTHING;
 END IF;RETURN task.id;
END $$;
CREATE OR REPLACE FUNCTION support_track_reply() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.role='admin' AND COALESCE((NEW.classification->>'operator_resolve')::boolean,false)=false THEN
  WITH changed AS(UPDATE support_tasks t SET first_reply_at=COALESCE(t.first_reply_at,NEW.created_at),last_reply_at=NEW.created_at,
  assigned_to=s.owner_id,state='awaiting_customer',updated_at=clock_timestamp() FROM conversations c JOIN sites s ON s.id=c.site_id
  WHERE t.conversation_id=NEW.conversation_id AND c.id=t.conversation_id AND t.closed_at IS NULL RETURNING t.id,s.owner_id)
  INSERT INTO support_task_events(task_id,actor_id,event_type,metadata) SELECT id,owner_id,'human_reply_saved',jsonb_build_object('message_id',NEW.id,'visitor_read_verified',false) FROM changed;
 END IF;RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION support_claim_notification(actor UUID,target UUID,envelope_defaults JSONB) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE brand sites%ROWTYPE;job support_notifications%ROWTYPE;lease UUID;
BEGIN
 SELECT * INTO brand FROM sites WHERE id=target AND owner_id=actor FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Website not found' USING ERRCODE='P0404';END IF;
 UPDATE support_notifications n SET state='cancelled',last_error='ownership_recipient_or_task_changed'
 WHERE n.site_id=target AND n.state IN ('pending','retry','blocked','leased') AND (
 n.owner_id<>actor OR(n.recipient IS NOT NULL AND n.recipient IS DISTINCT FROM NULLIF(brand.settings->>'escalation_email','')) OR
 EXISTS(SELECT 1 FROM support_tasks t WHERE t.id=n.task_id AND(t.closed_at IS NOT NULL OR t.last_reply_at>=COALESCE((n.payload->>'requested_at')::timestamptz,t.last_requested_at))));
 UPDATE support_notifications SET state='failed',last_error='retry_window_expired_reconcile_before_resending' WHERE site_id=target AND state IN ('pending','retry','leased','blocked') AND first_attempt_at<clock_timestamp()-interval '23 hours';
 SELECT * INTO job FROM support_notifications n WHERE n.site_id=target AND n.owner_id=actor AND
 (n.state IN ('pending','retry') OR(n.state='blocked' AND n.last_error='provider_not_configured') OR(n.state='leased' AND n.lease_expires_at<clock_timestamp()))
 AND n.available_at<=clock_timestamp() AND n.attempts<5 AND n.recipient IS NOT NULL AND n.recipient=NULLIF(brand.settings->>'escalation_email','') ORDER BY n.created_at,n.id FOR UPDATE SKIP LOCKED LIMIT 1;
 IF NOT FOUND THEN RETURN NULL;END IF;lease:=gen_random_uuid();
 UPDATE support_notifications SET state='leased',lease_id=lease,lease_expires_at=clock_timestamp()+interval '5 minutes',attempts=attempts+1,first_attempt_at=COALESCE(first_attempt_at,clock_timestamp()),envelope=COALESCE(envelope,envelope_defaults||jsonb_build_object('to',job.recipient,'kind',job.kind,'payload',job.payload)) WHERE id=job.id RETURNING * INTO job;
 RETURN to_jsonb(job);
END $$;
CREATE FUNCTION support_retry_notification(actor UUID,target UUID,notification UUID,input JSONB,request_key UUID) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE brand sites%ROWTYPE;n support_notifications%ROWTYPE;prior support_action_receipts%ROWTYPE;new_id UUID;result JSONB;
BEGIN
 SELECT * INTO brand FROM sites WHERE id=target AND owner_id=actor FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Website not found' USING ERRCODE='P0404';END IF;
 SELECT * INTO prior FROM support_action_receipts WHERE actor_id=actor AND request_id=request_key;
 IF FOUND THEN IF prior.site_id<>target OR prior.action<>'retry_notification' OR prior.input_hash<>knowledge_hash(input) THEN RAISE EXCEPTION 'Request ID reused' USING ERRCODE='P0409';END IF;RETURN prior.result;END IF;
 IF input->>'confirm_reconciled' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Confirm provider reconciliation before a new delivery attempt' USING ERRCODE='P0422';END IF;
 SELECT * INTO n FROM support_notifications WHERE id=notification AND site_id=target AND owner_id=actor FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Notification not found' USING ERRCODE='P0404';END IF;
 IF n.state NOT IN ('blocked','failed') THEN RAISE EXCEPTION 'Only a reconciled failed or blocked notification can be retried' USING ERRCODE='P0409';END IF;
 INSERT INTO support_notifications(site_id,owner_id,task_id,kind,dedupe_key,recipient,payload,state,last_error)
 VALUES(target,actor,n.task_id,n.kind,'manual:'||request_key::text,NULLIF(brand.settings->>'escalation_email',''),n.payload||jsonb_build_object('previous_notification_id',n.id),
 CASE WHEN COALESCE(brand.settings->>'escalation_email','')='' THEN 'blocked' ELSE 'pending' END,CASE WHEN COALESCE(brand.settings->>'escalation_email','')='' THEN 'recipient_not_configured' ELSE NULL END) RETURNING id INTO new_id;
 UPDATE support_notifications SET state='cancelled',last_error='requeued_after_owner_reconciliation' WHERE id=n.id;
 result:=jsonb_build_object('notification_id',new_id,'delivery_confirmed',false);
 INSERT INTO support_action_receipts VALUES(actor,request_key,target,'retry_notification',knowledge_hash(input),result,clock_timestamp());RETURN result;
END $$;
