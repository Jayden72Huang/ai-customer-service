-- Durable operator work, confirmed human sources, delivery ledger and immutable digests.
-- No production scheduling or external sending is enabled by this migration.
CREATE TABLE support_tasks (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
 state TEXT NOT NULL DEFAULT 'open' CHECK(state IN ('open','claimed','awaiting_customer','resolved')),
 priority TEXT NOT NULL,assigned_to UUID REFERENCES users(id),opened_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 claimed_at TIMESTAMPTZ,first_reply_at TIMESTAMPTZ,closed_at TIMESTAMPTZ,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE UNIQUE INDEX support_task_active ON support_tasks(conversation_id) WHERE closed_at IS NULL;
CREATE INDEX support_tasks_site ON support_tasks(site_id,opened_at DESC);
CREATE TABLE support_task_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),task_id UUID NOT NULL REFERENCES support_tasks(id) ON DELETE CASCADE,
 actor_id UUID REFERENCES users(id),event_type TEXT NOT NULL,metadata JSONB NOT NULL DEFAULT '{}',created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE support_notifications (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 owner_id UUID NOT NULL REFERENCES users(id),task_id UUID REFERENCES support_tasks(id) ON DELETE CASCADE,
 kind TEXT NOT NULL CHECK(kind IN ('handoff','daily_digest','weekly_digest','reminder','quality_alert')),
 dedupe_key TEXT NOT NULL,recipient TEXT,payload JSONB NOT NULL,
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','leased','retry','blocked','accepted','delivered','failed','cancelled')),
 attempts INTEGER NOT NULL DEFAULT 0,available_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 lease_id UUID,lease_expires_at TIMESTAMPTZ,first_attempt_at TIMESTAMPTZ,
 provider_id TEXT UNIQUE,last_error TEXT,provider_event_at TIMESTAMPTZ,
 accepted_at TIMESTAMPTZ,delivered_at TIMESTAMPTZ,created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(site_id,kind,dedupe_key)
);
CREATE INDEX support_notifications_due ON support_notifications(state,available_at);
CREATE TABLE support_mail_events (
 event_id TEXT PRIMARY KEY,provider_id TEXT NOT NULL,event_type TEXT NOT NULL,event_at TIMESTAMPTZ NOT NULL,
 received_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE support_resolution_sources (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
 message_id UUID NOT NULL UNIQUE REFERENCES messages(id) ON DELETE CASCADE,confirmed_by UUID NOT NULL REFERENCES users(id),
 question TEXT NOT NULL,answer TEXT NOT NULL,reference TEXT NOT NULL,public_allowed BOOLEAN NOT NULL DEFAULT false,
 checksum TEXT NOT NULL,state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','generating','generated','skipped')),
 lease_id UUID,lease_expires_at TIMESTAMPTZ,last_error TEXT,suggestion_id UUID REFERENCES learning_suggestions(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE support_action_receipts (
 actor_id UUID NOT NULL REFERENCES users(id),request_id UUID NOT NULL,site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 action TEXT NOT NULL,input_hash TEXT NOT NULL,result JSONB NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor_id,request_id)
);
CREATE TABLE support_digest_snapshots (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 owner_id UUID NOT NULL REFERENCES users(id),kind TEXT NOT NULL,window_start TIMESTAMPTZ NOT NULL,window_end TIMESTAMPTZ NOT NULL,
 payload JSONB NOT NULL,checksum TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(site_id,owner_id,kind,window_end)
);
CREATE FUNCTION support_digest_immutable() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Digest snapshots are immutable' USING ERRCODE='55000';END $$;
CREATE TRIGGER support_digest_no_update BEFORE UPDATE ON support_digest_snapshots FOR EACH ROW EXECUTE FUNCTION support_digest_immutable();

CREATE FUNCTION support_open_task(target UUID,conv UUID) RETURNS UUID LANGUAGE plpgsql AS $$
DECLARE task UUID; brand sites%ROWTYPE; current_conv conversations%ROWTYPE;
BEGIN
 SELECT * INTO brand FROM sites WHERE id=target FOR UPDATE;
 SELECT * INTO current_conv FROM conversations WHERE id=conv AND site_id=target;
 IF NOT FOUND OR NOT current_conv.needs_human OR current_conv.status<>'waiting_human' THEN RETURN NULL;END IF;
 SELECT id INTO task FROM support_tasks WHERE conversation_id=conv AND closed_at IS NULL;
 IF task IS NOT NULL THEN RETURN task;END IF;
 INSERT INTO support_tasks(site_id,conversation_id,priority) VALUES(target,conv,current_conv.priority) RETURNING id INTO task;
 INSERT INTO support_task_events(task_id,event_type) VALUES(task,'opened');
 INSERT INTO support_notifications(site_id,owner_id,task_id,kind,dedupe_key,recipient,payload,state,last_error)
 VALUES(target,brand.owner_id,task,'handoff',task::text,NULLIF(brand.settings->>'escalation_email',''),
 jsonb_build_object('task_id',task,'conversation_id',conv,'site_name',brand.name,'priority',current_conv.priority),
 CASE WHEN COALESCE(brand.settings->>'escalation_email','')='' THEN 'blocked' ELSE 'pending' END,
 CASE WHEN COALESCE(brand.settings->>'escalation_email','')='' THEN 'recipient_not_configured' ELSE NULL END);
 RETURN task;
END $$;
CREATE FUNCTION support_track_conversation() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.needs_human AND NEW.status='waiting_human' THEN PERFORM support_open_task(NEW.site_id,NEW.id);
 ELSIF NEW.status IN ('resolved','closed') THEN
  WITH closed AS(UPDATE support_tasks SET state='resolved',closed_at=clock_timestamp(),updated_at=clock_timestamp() WHERE conversation_id=NEW.id AND closed_at IS NULL RETURNING id)
  INSERT INTO support_task_events(task_id,event_type,metadata) SELECT id,'operator_closed',jsonb_build_object('customer_outcome_verified',false) FROM closed;
 END IF;RETURN NEW;
END $$;
CREATE TRIGGER support_conversation_update AFTER UPDATE OF status,needs_human ON conversations FOR EACH ROW EXECUTE FUNCTION support_track_conversation();
CREATE FUNCTION support_track_reply() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.role='admin' AND COALESCE((NEW.classification->>'operator_resolve')::boolean,false)=false THEN
  WITH changed AS(UPDATE support_tasks SET first_reply_at=COALESCE(first_reply_at,NEW.created_at),state='awaiting_customer',updated_at=clock_timestamp() WHERE conversation_id=NEW.conversation_id AND closed_at IS NULL RETURNING id)
  INSERT INTO support_task_events(task_id,event_type,metadata) SELECT id,'human_reply_saved',jsonb_build_object('message_id',NEW.id,'visitor_read_verified',false) FROM changed;
 END IF;RETURN NEW;
END $$;
CREATE TRIGGER support_reply_insert AFTER INSERT ON messages FOR EACH ROW EXECUTE FUNCTION support_track_reply();

-- Owner actions are serialized with the site's knowledge workflow and replay exact inputs.
CREATE FUNCTION support_owner_action(actor UUID,target UUID,operation TEXT,input JSONB,request_key UUID) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE brand sites%ROWTYPE;prior support_action_receipts%ROWTYPE;t support_tasks%ROWTYPE;
 msg messages%ROWTYPE;ls learning_suggestions%ROWTYPE;src support_resolution_sources%ROWTYPE;
 payload JSONB;item JSONB;result JSONB;new_id UUID;query TEXT;question_hash TEXT;
BEGIN
 SELECT * INTO brand FROM sites WHERE id=target AND owner_id=actor FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Website not found' USING ERRCODE='P0404';END IF;
 SELECT * INTO prior FROM support_action_receipts WHERE actor_id=actor AND request_id=request_key;
 IF FOUND THEN IF prior.site_id<>target OR prior.action<>operation OR prior.input_hash<>knowledge_hash(input) THEN RAISE EXCEPTION 'Request ID reused with different input' USING ERRCODE='P0409';END IF;RETURN prior.result;END IF;
 IF operation='reconcile' THEN
  FOR new_id IN SELECT id FROM conversations WHERE site_id=target AND needs_human AND status='waiting_human' LOOP PERFORM support_open_task(target,new_id);END LOOP;
  result:=jsonb_build_object('reconciled',true);
 ELSIF operation IN ('claim','resolve') THEN
  SELECT * INTO t FROM support_tasks WHERE id=(input->>'task_id')::uuid AND site_id=target FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Task not found' USING ERRCODE='P0404';END IF;
  IF t.closed_at IS NOT NULL THEN RAISE EXCEPTION 'Task already closed' USING ERRCODE='P0409';END IF;
  IF operation='claim' THEN
   UPDATE support_tasks SET state='claimed',assigned_to=actor,claimed_at=COALESCE(claimed_at,clock_timestamp()),updated_at=clock_timestamp() WHERE id=t.id;
  ELSE
   UPDATE conversations SET status='resolved',needs_human=false,updated_at=clock_timestamp() WHERE id=t.conversation_id AND site_id=target;
  END IF;
  INSERT INTO support_task_events(task_id,actor_id,event_type,metadata) VALUES(t.id,actor,operation,jsonb_build_object('note',input->>'note','customer_outcome_verified',false));
  result:=jsonb_build_object('task_id',t.id,'state',CASE WHEN operation='claim' THEN 'claimed' ELSE 'resolved' END,'customer_outcome_verified',false);
 ELSIF operation='confirm_source' THEN
  SELECT m.* INTO msg FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE m.id=(input->>'message_id')::uuid AND c.site_id=target AND m.role='admin' AND COALESCE((m.classification->>'operator_resolve')::boolean,false)=false;
  IF NOT FOUND THEN RAISE EXCEPTION 'Choose a substantive human reply from this website' USING ERRCODE='P0404';END IF;
  IF input->>'confirm_facts' IS DISTINCT FROM 'true' OR input->>'allow_reuse' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Confirm reusable facts explicitly' USING ERRCODE='P0422';END IF;
  SELECT content INTO query FROM messages WHERE conversation_id=msg.conversation_id AND role='user' AND created_at<=msg.created_at ORDER BY created_at DESC,id DESC LIMIT 1;
  IF query IS NULL THEN RAISE EXCEPTION 'No visitor question precedes this human reply' USING ERRCODE='P0422';END IF;
  SELECT * INTO src FROM support_resolution_sources WHERE message_id=msg.id;
  IF FOUND THEN
   IF src.confirmed_by<>actor OR src.reference<>input->>'reference' OR src.public_allowed<>COALESCE((input->>'public_allowed')::boolean,false) THEN RAISE EXCEPTION 'Source already confirmed with different terms' USING ERRCODE='P0409';END IF;
   new_id:=src.id;
  ELSE
   INSERT INTO support_resolution_sources(site_id,conversation_id,message_id,confirmed_by,question,answer,reference,public_allowed,checksum)
   VALUES(target,msg.conversation_id,msg.id,actor,query,msg.content,input->>'reference',COALESCE((input->>'public_allowed')::boolean,false),knowledge_hash(jsonb_build_object('question',query,'answer',msg.content,'reference',input->>'reference'))) RETURNING id INTO new_id;
  END IF;
  result:=jsonb_build_object('source_id',new_id,'state','confirmed_for_drafting','customer_outcome_verified',false);
 ELSIF operation='promote' THEN
  SELECT * INTO ls FROM learning_suggestions WHERE id=(input->>'suggestion_id')::uuid AND site_id=target FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Suggestion not found' USING ERRCODE='P0404';END IF;
  IF ls.status<>'pending' OR ls.context->>'origin' IS DISTINCT FROM 'confirmed_human_resolution' OR input->>'confirm_facts' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Review a pending human-source suggestion and confirm its facts' USING ERRCODE='P0409';END IF;
  SELECT * INTO src FROM support_resolution_sources WHERE id=(ls.context->>'resolution_id')::uuid AND site_id=target AND confirmed_by=actor;
  IF NOT FOUND OR src.checksum<>ls.context->>'source_checksum' THEN RAISE EXCEPTION 'Confirmed source is no longer available' USING ERRCODE='P0409';END IF;
  SELECT v.payload INTO payload FROM knowledge_channels c JOIN knowledge_versions v ON v.id=c.active_version_id AND v.site_id=c.site_id WHERE c.site_id=target;
  IF payload IS NULL THEN RAISE EXCEPTION 'Initialize versioned knowledge first' USING ERRCODE='P0409';END IF;
  question_hash:=lower(regexp_replace(ls.suggested_question,'[^[:alnum:]一-龥]+','','g'));
  SELECT value INTO item FROM jsonb_array_elements(payload->'items') WHERE lower(regexp_replace(value->>'title','[^[:alnum:]一-龥]+','','g'))=question_hash LIMIT 1;
  new_id:=COALESCE((item->>'id')::uuid,gen_random_uuid());
  item:=jsonb_build_object('id',new_id,'kind','faq','title',ls.suggested_question,'content',ls.suggested_answer,'category','human_confirmed','enabled',true,'source',jsonb_build_object('kind','human_resolution','reference','human_resolution:'||src.id::text||' · '||src.reference,'confirmed',true,'expires_at',null));
  payload:=jsonb_build_object('schema_version','1.0','items',COALESCE((SELECT jsonb_agg(value) FROM jsonb_array_elements(payload->'items') WHERE value->>'id'<>new_id::text),'[]'::jsonb)||jsonb_build_array(item));
  IF jsonb_array_length(payload->'items')>200 OR octet_length(payload::text)>512000 THEN RAISE EXCEPTION 'Knowledge bundle exceeds limits' USING ERRCODE='P0422';END IF;
  result:=knowledge_action(actor,target,'propose',jsonb_build_object('payload',payload,'suite_id',input->>'suite_id','summary',input->>'note','expected_revision',(input->>'expected_revision')::int),request_key);
  UPDATE learning_suggestions SET status='approved',reviewed_at=clock_timestamp(),context=context||jsonb_build_object('candidate_version_id',result->>'version_id','live_knowledge_changed',false) WHERE id=ls.id;
  result:=result||jsonb_build_object('suggestion_id',ls.id,'live_knowledge_changed',false,'next','source_review_and_evaluation');
 ELSE RAISE EXCEPTION 'Unsupported operation' USING ERRCODE='P0400';END IF;
 INSERT INTO support_action_receipts VALUES(actor,request_key,target,operation,knowledge_hash(input),result,clock_timestamp());RETURN result;
END $$;
