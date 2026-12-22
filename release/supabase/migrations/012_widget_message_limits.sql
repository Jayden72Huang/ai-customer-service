-- Review/apply separately. Enforce the existing per-site max_messages_per_hour setting.
-- The accepted user message is the reservation. Failures/aborts still count as an accepted
-- request; this is not a token invoice or a claim that the model answered successfully.
CREATE OR REPLACE FUNCTION accept_widget_message(target UUID, widget_key TEXT, requested_conversation UUID, visitor TEXT, question TEXT)
RETURNS JSONB LANGUAGE plpgsql VOLATILE AS $$
DECLARE
 brand sites%ROWTYPE;
 active_conversation UUID;
 message_id UUID;
 configured_limit TEXT;
 hourly_limit INTEGER := 30;
 recent_count INTEGER;
 release_at TIMESTAMPTZ;
 checked_at TIMESTAMPTZ;
BEGIN
 IF visitor IS NULL OR length(trim(visitor))<1 OR length(visitor)>160 OR question IS NULL OR length(trim(question))<1 OR length(question)>2000 THEN
  RAISE EXCEPTION 'Invalid widget message' USING ERRCODE='P0400';
 END IF;
 -- Serialize requests for this site across app instances. No in-memory counter or
 -- caller-controlled visitor identity can reset the aggregate brand allowance.
 SELECT * INTO brand FROM sites WHERE id=target AND api_key=widget_key FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Invalid widget' USING ERRCODE='P0401'; END IF;
 IF requested_conversation IS NOT NULL THEN
  SELECT id INTO active_conversation FROM conversations WHERE id=requested_conversation AND site_id=target AND visitor_id=visitor;
  IF NOT FOUND THEN RAISE EXCEPTION 'Conversation not found' USING ERRCODE='P0404'; END IF;
 END IF;
 configured_limit := brand.settings->>'max_messages_per_hour';
 IF configured_limit ~ '^[0-9]{1,4}$' THEN
  hourly_limit := greatest(1,least(configured_limit::int,1000));
 END IF;
 checked_at := clock_timestamp();
 SELECT count(*)::int INTO recent_count FROM (
  SELECT m.id FROM messages m JOIN conversations c ON c.id=m.conversation_id
  WHERE c.site_id=target AND m.role='user' AND m.created_at>checked_at-interval '1 hour'
  LIMIT hourly_limit
 ) recent;
 IF recent_count>=hourly_limit THEN
  -- The Nth newest request determines when count falls below the current limit,
  -- including when the operator lowered a formerly higher allowance.
  SELECT m.created_at+interval '1 hour' INTO release_at FROM messages m JOIN conversations c ON c.id=m.conversation_id
   WHERE c.site_id=target AND m.role='user' AND m.created_at>checked_at-interval '1 hour'
   ORDER BY m.created_at DESC,m.id DESC OFFSET hourly_limit-1 LIMIT 1;
  RETURN jsonb_build_object('accepted',false,'retry_after',greatest(1,ceil(extract(epoch FROM release_at-checked_at))::int),'limit',hourly_limit);
 END IF;
 IF active_conversation IS NULL THEN
  INSERT INTO conversations(site_id,visitor_id,status) VALUES(target,visitor,'open') RETURNING id INTO active_conversation;
 END IF;
 INSERT INTO messages(conversation_id,role,content,created_at) VALUES(active_conversation,'user',trim(question),checked_at) RETURNING id INTO message_id;
 RETURN jsonb_build_object('accepted',true,'conversation_id',active_conversation,'message_id',message_id,'site',to_jsonb(brand));
END $$;
