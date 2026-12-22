-- Apply separately after review. This migration does not adopt any live site automatically.
CREATE TABLE IF NOT EXISTS knowledge_test_suites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  title TEXT NOT NULL, cases JSONB NOT NULL CHECK(jsonb_typeof(cases)='array' AND jsonb_array_length(cases) BETWEEN 3 AND 12),
  checksum TEXT NOT NULL, created_by UUID NOT NULL REFERENCES users(id), created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS knowledge_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('baseline','candidate')), parent_id UUID REFERENCES knowledge_versions(id),
  base_revision INTEGER NOT NULL, suite_id UUID REFERENCES knowledge_test_suites(id), payload JSONB NOT NULL,
  checksum TEXT NOT NULL, configuration JSONB NOT NULL, summary TEXT NOT NULL,
  created_by UUID NOT NULL REFERENCES users(id), created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS knowledge_channels (
  site_id UUID PRIMARY KEY REFERENCES sites(id) ON DELETE CASCADE, active_version_id UUID NOT NULL REFERENCES knowledge_versions(id),
  revision INTEGER NOT NULL CHECK(revision>0), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS knowledge_reviews (
  version_id UUID PRIMARY KEY REFERENCES knowledge_versions(id) ON DELETE CASCADE,
  decision TEXT NOT NULL CHECK(decision IN ('approve','reject')), note TEXT NOT NULL,
  reviewed_by UUID NOT NULL REFERENCES users(id), created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS knowledge_evaluations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), version_id UUID NOT NULL REFERENCES knowledge_versions(id) ON DELETE CASCADE,
  site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE, baseline_id UUID NOT NULL REFERENCES knowledge_versions(id),
  suite_id UUID NOT NULL REFERENCES knowledge_test_suites(id), configuration JSONB NOT NULL,
  state TEXT NOT NULL DEFAULT 'running' CHECK(state IN ('running','awaiting_review','passed','failed')),
  results JSONB NOT NULL DEFAULT '[]', verdicts JSONB, judged_by UUID REFERENCES users(id),
  lease_id UUID, lease_expires_at TIMESTAMPTZ, attempts INTEGER NOT NULL DEFAULT 0,
  created_by UUID NOT NULL REFERENCES users(id), created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS knowledge_release_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL, actor_id UUID NOT NULL REFERENCES users(id), version_id UUID REFERENCES knowledge_versions(id),
  revision INTEGER, configuration JSONB, metadata JSONB NOT NULL DEFAULT '{}', created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS knowledge_operations (
  owner_id UUID NOT NULL REFERENCES users(id), request_id UUID NOT NULL, site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  action TEXT NOT NULL, input_hash TEXT NOT NULL, result JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(owner_id,request_id)
);
CREATE TABLE IF NOT EXISTS knowledge_answer_traces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  interaction_id UUID REFERENCES interaction_logs(id) ON DELETE CASCADE, version_id UUID NOT NULL REFERENCES knowledge_versions(id),
  revision INTEGER NOT NULL, configuration JSONB NOT NULL, supplied_chunks JSONB NOT NULL,
  purpose TEXT NOT NULL CHECK(purpose IN ('visitor','evaluation')), created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_knowledge_versions_site ON knowledge_versions(site_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_knowledge_events_site ON knowledge_release_events(site_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_knowledge_traces_site ON knowledge_answer_traces(site_id,created_at DESC);
CREATE OR REPLACE FUNCTION knowledge_hash(value JSONB) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$ SELECT encode(sha256(convert_to(value::text,'UTF8')),'hex') $$;
CREATE OR REPLACE FUNCTION knowledge_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Knowledge evidence is immutable' USING ERRCODE='55000'; END $$;
CREATE TRIGGER knowledge_versions_immutable BEFORE UPDATE ON knowledge_versions FOR EACH ROW EXECUTE FUNCTION knowledge_immutable();
CREATE TRIGGER knowledge_suites_immutable BEFORE UPDATE ON knowledge_test_suites FOR EACH ROW EXECUTE FUNCTION knowledge_immutable();
CREATE TRIGGER knowledge_reviews_immutable BEFORE UPDATE ON knowledge_reviews FOR EACH ROW EXECUTE FUNCTION knowledge_immutable();
CREATE TRIGGER knowledge_events_immutable BEFORE UPDATE ON knowledge_release_events FOR EACH ROW EXECUTE FUNCTION knowledge_immutable();
CREATE TRIGGER knowledge_traces_immutable BEFORE UPDATE ON knowledge_answer_traces FOR EACH ROW EXECUTE FUNCTION knowledge_immutable();

-- Keep the model/prompt/retrieval identity used by evaluation and release explicit. No secrets are included.
CREATE OR REPLACE FUNCTION knowledge_runtime_configuration(target UUID) RETURNS JSONB LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('provider',CASE WHEN settings->>'ai_provider'='anthropic' THEN 'anthropic' ELSE 'deepseek' END,
 'model',CASE WHEN settings->>'ai_provider'='anthropic' THEN 'claude-sonnet-4-20250514' ELSE 'deepseek-chat' END,
 'style',CASE WHEN settings->>'chat_style' IN ('professional','product','minimal','warm','playful','brand') THEN settings->>'chat_style' ELSE 'product' END,
 'site_name',name,'pipeline','lexical-v1','prompt_version','2026-11-09.1') FROM sites WHERE id=target
$$;

-- Serialize legacy content writes with adoption. Usage counters may still update without changing knowledge.
CREATE OR REPLACE FUNCTION knowledge_guard_legacy_write() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target UUID;
BEGIN
 IF TG_OP='UPDATE' AND TG_TABLE_NAME='knowledge_entries' AND
   (to_jsonb(NEW)-ARRAY['usage_count','last_used_at','hit_count_30d','avg_quality_when_used','quality_score','updated_at']) =
   (to_jsonb(OLD)-ARRAY['usage_count','last_used_at','hit_count_30d','avg_quality_when_used','quality_score','updated_at']) THEN RETURN NEW; END IF;
 target := CASE WHEN TG_OP='DELETE' THEN OLD.site_id ELSE NEW.site_id END;
 PERFORM id FROM sites WHERE id=target FOR UPDATE;
 IF EXISTS(SELECT 1 FROM knowledge_channels WHERE site_id=target) THEN RAISE EXCEPTION 'This site uses knowledge versions; submit a proposal instead' USING ERRCODE='55000'; END IF;
 IF TG_OP='UPDATE' AND OLD.site_id<>NEW.site_id THEN RAISE EXCEPTION 'Knowledge cannot change tenant' USING ERRCODE='55000'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
CREATE TRIGGER knowledge_entries_release_guard BEFORE INSERT OR UPDATE OR DELETE ON knowledge_entries FOR EACH ROW EXECUTE FUNCTION knowledge_guard_legacy_write();
CREATE TRIGGER knowledge_documents_release_guard BEFORE INSERT OR UPDATE OR DELETE ON knowledge_documents FOR EACH ROW EXECUTE FUNCTION knowledge_guard_legacy_write();

-- All mutations lock the tenant site, re-check ownership, record a replay key and commit their audit together.
CREATE OR REPLACE FUNCTION knowledge_action(owner UUID, target UUID, operation TEXT, input JSONB, request_key UUID)
RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE prior knowledge_operations%ROWTYPE; channel knowledge_channels%ROWTYPE; version knowledge_versions%ROWTYPE;
 suite knowledge_test_suites%ROWTYPE; evaluation knowledge_evaluations%ROWTYPE; bundle JSONB; config JSONB;
 result JSONB; new_id UUID; count_cases INTEGER; source JSONB; verdict JSONB; event_name TEXT; active_before UUID;
BEGIN
 PERFORM id FROM sites WHERE id=target AND owner_id=owner FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Website not found' USING ERRCODE='P0404'; END IF;
 SELECT * INTO prior FROM knowledge_operations WHERE owner_id=owner AND request_id=request_key;
 IF FOUND THEN
  IF prior.site_id<>target OR prior.action<>operation OR prior.input_hash<>knowledge_hash(input) THEN RAISE EXCEPTION 'Request ID was reused with different input' USING ERRCODE='P0409'; END IF;
  IF operation='claim_case' THEN RETURN prior.result||jsonb_build_object('replayed',true); END IF;
  RETURN prior.result;
 END IF;
 config:=knowledge_runtime_configuration(target);
 SELECT * INTO channel FROM knowledge_channels WHERE site_id=target;
 active_before:=channel.active_version_id;
 IF operation='initialize' THEN
  IF channel.site_id IS NOT NULL THEN RAISE EXCEPTION 'Knowledge versions are already initialized' USING ERRCODE='P0409'; END IF;
  SELECT jsonb_build_object('schema_version','1.0','items',COALESCE(jsonb_agg(item ORDER BY sort_key),'[]')) INTO bundle FROM (
   SELECT id::text AS sort_key,jsonb_build_object('id',id,'kind','faq','title',question,'content',answer,'category',category,'enabled',true,
     'source',jsonb_build_object('kind','legacy','reference','knowledge_entries:'||id::text,'confirmed',false,'expires_at',null)) AS item
     FROM knowledge_entries WHERE site_id=target AND enabled=true
   UNION ALL
   SELECT 'document:'||id::text,jsonb_build_object('id',id,'kind','document','title',title,'content',content,'category','general','enabled',true,
     'source',jsonb_build_object('kind','legacy','reference','knowledge_documents:'||id::text,'confirmed',false,'expires_at',null))
     FROM (SELECT * FROM knowledge_documents WHERE site_id=target ORDER BY version DESC,created_at DESC,id DESC LIMIT 1) latest
  ) existing;
  IF jsonb_array_length(bundle->'items')>200 OR octet_length(bundle::text)>512000 THEN RAISE EXCEPTION 'Existing knowledge exceeds the bounded version size; review it before adoption' USING ERRCODE='P0409'; END IF;
  INSERT INTO knowledge_versions(site_id,kind,base_revision,payload,checksum,configuration,summary,created_by)
    VALUES(target,'baseline',0,bundle,knowledge_hash(bundle),config,'Snapshot of previously live knowledge; not newly fact-verified',owner) RETURNING * INTO version;
  INSERT INTO knowledge_channels VALUES(target,version.id,1,now()) RETURNING * INTO channel;
  event_name:='baseline_imported';
 ELSIF operation='suite' THEN
  INSERT INTO knowledge_test_suites(site_id,title,cases,checksum,created_by)
   VALUES(target,input->>'title',input->'cases',knowledge_hash(input->'cases'),owner) RETURNING id INTO new_id;
  result:=jsonb_build_object('suite_id',new_id); event_name:='suite_created';
 ELSE
  IF channel.site_id IS NULL THEN RAISE EXCEPTION 'Initialize knowledge versions first' USING ERRCODE='P0409'; END IF;
  IF operation='propose' THEN
   IF (input->>'expected_revision')::int IS DISTINCT FROM channel.revision THEN RAISE EXCEPTION 'Active knowledge changed; refresh and rebase the proposal' USING ERRCODE='P0409'; END IF;
   SELECT * INTO suite FROM knowledge_test_suites WHERE id=(input->>'suite_id')::uuid AND site_id=target;
   IF NOT FOUND THEN RAISE EXCEPTION 'Evaluation suite not found' USING ERRCODE='P0404'; END IF;
   bundle:=input->'payload';
   INSERT INTO knowledge_versions(site_id,kind,parent_id,base_revision,suite_id,payload,checksum,configuration,summary,created_by)
     VALUES(target,'candidate',channel.active_version_id,channel.revision,suite.id,bundle,knowledge_hash(bundle),config,input->>'summary',owner) RETURNING * INTO version;
   event_name:='proposal_created';
  ELSIF operation='review' THEN
   SELECT * INTO version FROM knowledge_versions WHERE id=(input->>'version_id')::uuid AND site_id=target AND kind='candidate';
   IF NOT FOUND THEN RAISE EXCEPTION 'Candidate version not found' USING ERRCODE='P0404'; END IF;
   IF EXISTS(SELECT 1 FROM knowledge_reviews WHERE version_id=version.id) THEN RAISE EXCEPTION 'Version was already reviewed; create a new proposal to change it' USING ERRCODE='P0409'; END IF;
   IF input->>'decision'='approve' THEN
    IF input->'confirm_facts' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'Confirm changed source facts before approval' USING ERRCODE='P0422'; END IF;
    FOR source IN SELECT item FROM jsonb_array_elements(version.payload->'items') item WHERE item->>'enabled'='true' LOOP
      IF NOT EXISTS(SELECT 1 FROM knowledge_versions parent,jsonb_array_elements(parent.payload->'items') previous WHERE parent.id=version.parent_id AND previous=source)
       AND (source->'source'->>'confirmed'<>'true' OR length(COALESCE(source->'source'->>'reference',''))<1 OR source->'source'->>'kind'='legacy') THEN
        RAISE EXCEPTION 'Each changed enabled source needs a confirmed brand reference' USING ERRCODE='P0422';
      END IF;
    END LOOP;
   END IF;
   INSERT INTO knowledge_reviews(version_id,decision,note,reviewed_by) VALUES(version.id,input->>'decision',input->>'note',owner);
   event_name:=CASE WHEN input->>'decision'='approve' THEN 'proposal_reviewed' ELSE 'proposal_rejected' END;
  ELSIF operation='evaluate' THEN
   SELECT * INTO version FROM knowledge_versions WHERE id=(input->>'version_id')::uuid AND site_id=target AND kind='candidate';
   IF NOT FOUND THEN RAISE EXCEPTION 'Version not found' USING ERRCODE='P0404'; END IF;
   IF NOT EXISTS(SELECT 1 FROM knowledge_reviews WHERE version_id=version.id AND decision='approve') THEN RAISE EXCEPTION 'Review source facts before evaluation' USING ERRCODE='P0409'; END IF;
   IF version.configuration<>config OR version.parent_id<>channel.active_version_id OR version.base_revision<>channel.revision THEN RAISE EXCEPTION 'Knowledge or runtime configuration changed; create a rebased proposal' USING ERRCODE='P0409'; END IF;
   IF (SELECT count(*) FROM knowledge_evaluations WHERE version_id=version.id AND created_at>now()-interval '24 hours')>=3 THEN RAISE EXCEPTION 'Evaluation run budget reached' USING ERRCODE='P0429'; END IF;
   INSERT INTO knowledge_evaluations(version_id,site_id,baseline_id,suite_id,configuration,created_by)
    VALUES(version.id,target,version.parent_id,version.suite_id,config,owner) RETURNING id INTO new_id;
   result:=jsonb_build_object('evaluation_id',new_id); event_name:='evaluation_created';
  ELSIF operation IN ('claim_case','finish_case','release_case','judge') THEN
   SELECT * INTO evaluation FROM knowledge_evaluations WHERE id=(input->>'evaluation_id')::uuid AND site_id=target FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Evaluation not found' USING ERRCODE='P0404'; END IF;
   SELECT * INTO version FROM knowledge_versions WHERE id=evaluation.version_id;
   SELECT * INTO suite FROM knowledge_test_suites WHERE id=evaluation.suite_id;
   count_cases:=jsonb_array_length(suite.cases);
   IF operation='claim_case' THEN
    IF evaluation.state<>'running' OR (evaluation.lease_id IS NOT NULL AND evaluation.lease_expires_at>now()) THEN RAISE EXCEPTION 'Evaluation is complete or another worker holds the case' USING ERRCODE='P0409'; END IF;
    IF evaluation.attempts>=count_cases*3 THEN RAISE EXCEPTION 'Evaluation attempt budget reached' USING ERRCODE='P0429'; END IF;
    IF evaluation.configuration<>config THEN RAISE EXCEPTION 'Runtime configuration changed; evaluation cannot continue' USING ERRCODE='P0409'; END IF;
    new_id:=gen_random_uuid();
    UPDATE knowledge_evaluations SET lease_id=new_id,lease_expires_at=now()+interval '90 seconds',attempts=attempts+1 WHERE id=evaluation.id;
    result:=jsonb_build_object('evaluation_id',evaluation.id,'lease_id',new_id,'case',suite.cases->jsonb_array_length(evaluation.results),'configuration',evaluation.configuration,
     'candidate',version.payload,'candidate_id',version.id,'baseline',(SELECT payload FROM knowledge_versions WHERE id=evaluation.baseline_id),'baseline_id',evaluation.baseline_id);
    event_name:='evaluation_case_claimed';
   ELSIF operation IN ('finish_case','release_case') THEN
    IF evaluation.state<>'running' OR evaluation.lease_id IS DISTINCT FROM (input->>'lease_id')::uuid OR evaluation.lease_expires_at<=now() THEN RAISE EXCEPTION 'Evaluation lease expired or was replaced' USING ERRCODE='P0409'; END IF;
    IF operation='finish_case' THEN
     IF input->'result'->>'case_id' IS DISTINCT FROM suite.cases->jsonb_array_length(evaluation.results)->>'id' THEN RAISE EXCEPTION 'Result does not match the leased case' USING ERRCODE='P0409'; END IF;
     UPDATE knowledge_evaluations SET results=results||jsonb_build_array(input->'result'),lease_id=null,lease_expires_at=null,
      state=CASE WHEN jsonb_array_length(results)+1=count_cases THEN 'awaiting_review' ELSE 'running' END WHERE id=evaluation.id;
     event_name:='evaluation_case_completed';
    ELSE
     UPDATE knowledge_evaluations SET lease_id=null,lease_expires_at=null WHERE id=evaluation.id;
     event_name:='evaluation_case_failed';
    END IF;
   ELSE
    IF evaluation.state<>'awaiting_review' OR jsonb_array_length(input->'verdicts')<>count_cases THEN RAISE EXCEPTION 'Complete all model answers before human scoring' USING ERRCODE='P0409'; END IF;
    IF (SELECT count(DISTINCT v->>'case_id') FROM jsonb_array_elements(input->'verdicts') v)<>count_cases OR EXISTS(
     SELECT 1 FROM jsonb_array_elements(input->'verdicts') v WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(suite.cases) c WHERE c->>'id'=v->>'case_id')) THEN RAISE EXCEPTION 'Judgments must match all frozen cases exactly' USING ERRCODE='P0422'; END IF;
    UPDATE knowledge_evaluations SET verdicts=input->'verdicts',judged_by=owner,
     state=CASE WHEN NOT EXISTS(SELECT 1 FROM jsonb_array_elements(input->'verdicts') v WHERE v->>'candidate' IS DISTINCT FROM 'pass') THEN 'passed' ELSE 'failed' END WHERE id=evaluation.id;
    event_name:='evaluation_judged';
   END IF;
  ELSIF operation IN ('activate','rollback') THEN
   SELECT * INTO version FROM knowledge_versions WHERE id=(input->>'version_id')::uuid AND site_id=target;
   IF NOT FOUND THEN RAISE EXCEPTION 'Version not found' USING ERRCODE='P0404'; END IF;
   IF (input->>'expected_revision')::int IS DISTINCT FROM channel.revision THEN RAISE EXCEPTION 'Active revision changed; refresh before release' USING ERRCODE='P0409'; END IF;
   IF version.configuration<>config THEN RAISE EXCEPTION 'Runtime configuration changed; reevaluate this knowledge under the current configuration' USING ERRCODE='P0409'; END IF;
   IF EXISTS(SELECT 1 FROM jsonb_array_elements(version.payload->'items') item WHERE item->>'enabled'='true' AND item->'source'->>'expires_at' IS NOT NULL AND (item->'source'->>'expires_at')::timestamptz<=now()) THEN RAISE EXCEPTION 'A knowledge source expired; review a new proposal' USING ERRCODE='P0422'; END IF;
   IF operation='activate' THEN
    SELECT * INTO evaluation FROM knowledge_evaluations WHERE id=(input->>'evaluation_id')::uuid AND site_id=target AND version_id=version.id AND state='passed';
    IF NOT FOUND OR evaluation.configuration<>config OR evaluation.baseline_id<>channel.active_version_id OR version.parent_id<>channel.active_version_id OR version.base_revision<>channel.revision OR NOT EXISTS(SELECT 1 FROM knowledge_reviews WHERE version_id=version.id AND decision='approve') THEN RAISE EXCEPTION 'A reviewed proposal and matching passed evaluation of the current baseline are required' USING ERRCODE='P0409'; END IF;
    event_name:='knowledge_activated';
   ELSE
    IF version.id=channel.active_version_id OR NOT EXISTS(SELECT 1 FROM knowledge_release_events WHERE site_id=target AND version_id=version.id AND event_type IN ('baseline_imported','knowledge_activated','knowledge_rolled_back') AND configuration=config) THEN RAISE EXCEPTION 'Rollback target was not previously active under this configuration' USING ERRCODE='P0409'; END IF;
    event_name:='knowledge_rolled_back';
   END IF;
   UPDATE knowledge_channels SET active_version_id=version.id,revision=revision+1,updated_at=now() WHERE site_id=target RETURNING * INTO channel;
  ELSE RAISE EXCEPTION 'Unsupported knowledge operation' USING ERRCODE='P0400';
  END IF;
 END IF;
 result:=COALESCE(result,jsonb_build_object('version_id',version.id,'active_version_id',channel.active_version_id,'revision',channel.revision));
 INSERT INTO knowledge_release_events(site_id,event_type,actor_id,version_id,revision,configuration,metadata)
  VALUES(target,event_name,owner,version.id,channel.revision,config,jsonb_build_object('request_id',request_key,'previous_active_id',active_before,'evaluation_id',COALESCE(input->>'evaluation_id',CASE WHEN operation='evaluate' THEN new_id::text ELSE null END),'note',input->>'note'));
 INSERT INTO knowledge_operations VALUES(owner,request_key,target,operation,knowledge_hash(input),
  CASE WHEN operation='claim_case' THEN (result-ARRAY['candidate','baseline','case','configuration'])||jsonb_build_object('case_id',result->'case'->>'id') ELSE result END,now());
 RETURN result;
END $$;
