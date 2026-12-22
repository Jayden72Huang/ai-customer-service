ALTER TABLE support_notifications ADD COLUMN envelope JSONB;
CREATE FUNCTION support_claim_notification(actor UUID,target UUID,envelope_defaults JSONB) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE brand sites%ROWTYPE;job support_notifications%ROWTYPE;lease UUID;
BEGIN
 SELECT * INTO brand FROM sites WHERE id=target AND owner_id=actor FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Website not found' USING ERRCODE='P0404';END IF;
 UPDATE support_notifications n SET state='cancelled',last_error='ownership_recipient_or_task_changed'
 WHERE n.site_id=target AND n.state IN ('pending','retry','blocked','leased') AND (
 n.owner_id<>actor OR (n.recipient IS NOT NULL AND n.recipient IS DISTINCT FROM NULLIF(brand.settings->>'escalation_email','')) OR
 EXISTS(SELECT 1 FROM support_tasks t WHERE t.id=n.task_id AND (t.closed_at IS NOT NULL OR t.first_reply_at IS NOT NULL)));
 UPDATE support_notifications SET state='failed',last_error='retry_window_expired_reconcile_before_resending'
 WHERE site_id=target AND state IN ('pending','retry','leased','blocked') AND first_attempt_at<clock_timestamp()-interval '23 hours';
 SELECT * INTO job FROM support_notifications n WHERE n.site_id=target AND n.owner_id=actor AND
 (n.state IN ('pending','retry') OR (n.state='blocked' AND n.last_error='provider_not_configured') OR (n.state='leased' AND n.lease_expires_at<clock_timestamp()))
 AND n.available_at<=clock_timestamp() AND n.attempts<5 AND n.recipient IS NOT NULL AND n.recipient=NULLIF(brand.settings->>'escalation_email','')
 ORDER BY n.created_at,n.id FOR UPDATE SKIP LOCKED LIMIT 1;
 IF NOT FOUND THEN RETURN NULL;END IF;
 lease:=gen_random_uuid();
 UPDATE support_notifications SET state='leased',lease_id=lease,lease_expires_at=clock_timestamp()+interval '5 minutes',
 attempts=attempts+1,first_attempt_at=COALESCE(first_attempt_at,clock_timestamp()),
 envelope=COALESCE(envelope,envelope_defaults||jsonb_build_object('to',job.recipient,'kind',job.kind,'payload',job.payload)) WHERE id=job.id RETURNING * INTO job;
 RETURN to_jsonb(job);
END $$;
CREATE FUNCTION support_record_mail_event(event_key TEXT,email_id TEXT,kind TEXT,occurred TIMESTAMPTZ) RETURNS BOOLEAN LANGUAGE plpgsql AS $$
DECLARE n support_notifications%ROWTYPE;old_event support_mail_events%ROWTYPE;
BEGIN
 INSERT INTO support_mail_events(event_id,provider_id,event_type,event_at) VALUES(event_key,email_id,kind,occurred) ON CONFLICT DO NOTHING;
 SELECT * INTO old_event FROM support_mail_events WHERE event_id=event_key;
 IF old_event.provider_id<>email_id OR old_event.event_type<>kind OR old_event.event_at<>occurred THEN RAISE EXCEPTION 'Webhook event ID reused with different content' USING ERRCODE='P0409';END IF;
 SELECT * INTO n FROM support_notifications WHERE provider_id=email_id FOR UPDATE;
 IF NOT FOUND THEN RETURN false;END IF;
 IF n.provider_event_at IS NOT NULL AND n.provider_event_at>occurred THEN RETURN true;END IF;
 IF kind='email.delivered' THEN
  UPDATE support_notifications SET state='delivered',delivered_at=occurred,provider_event_at=occurred,last_error=NULL WHERE id=n.id;
 ELSIF kind IN ('email.bounced','email.failed') THEN
  UPDATE support_notifications SET state='failed',provider_event_at=occurred,last_error=kind WHERE id=n.id;
 END IF;RETURN true;
END $$;
CREATE FUNCTION support_finish_notification(job_id UUID,lease UUID,result JSONB) RETURNS BOOLEAN LANGUAGE plpgsql AS $$
DECLARE n support_notifications%ROWTYPE;event support_mail_events%ROWTYPE;
BEGIN
 SELECT * INTO n FROM support_notifications WHERE id=job_id AND state='leased' AND lease_id=lease FOR UPDATE;
 IF NOT FOUND OR n.lease_expires_at<clock_timestamp() THEN RETURN false;END IF;
 IF result->>'state'='accepted' THEN
  UPDATE support_notifications SET state='accepted',provider_id=result->>'provider_id',accepted_at=clock_timestamp(),lease_id=NULL,lease_expires_at=NULL,last_error=NULL WHERE id=job_id;
  SELECT * INTO event FROM support_mail_events WHERE provider_id=result->>'provider_id' AND event_type IN ('email.delivered','email.bounced','email.failed') ORDER BY event_at DESC,event_id DESC LIMIT 1;
  IF FOUND THEN PERFORM support_record_mail_event(event.event_id,event.provider_id,event.event_type,event.event_at);END IF;
 ELSE
  UPDATE support_notifications SET state=CASE WHEN n.attempts>=5 THEN 'failed' ELSE result->>'state' END,
  last_error=result->>'error',available_at=clock_timestamp()+make_interval(secs=>LEAST(3600,60*power(2,n.attempts-1)::int)),lease_id=NULL,lease_expires_at=NULL WHERE id=job_id;
 END IF;RETURN true;
END $$;
