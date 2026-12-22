CREATE TABLE IF NOT EXISTS model_connections(
 id UUID PRIMARY KEY,site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,issuance_id UUID NOT NULL,request_hash TEXT NOT NULL,
 name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 80),provider TEXT NOT NULL CHECK(provider IN ('deepseek','anthropic')),model TEXT NOT NULL,
 encrypted_secret TEXT NOT NULL,hint TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),revoked_at TIMESTAMPTZ,
 UNIQUE(owner_id,issuance_id)
);
CREATE INDEX IF NOT EXISTS model_connections_site ON model_connections(site_id,created_at DESC);
-- Freeze exact provider/model and connection identity in new revisions. Never rewrite old versions.
CREATE OR REPLACE FUNCTION knowledge_runtime_configuration(target UUID) RETURNS JSONB LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object(
 'provider',COALESCE(c.provider,CASE WHEN s.settings->>'ai_provider'='anthropic' THEN 'anthropic' ELSE 'deepseek' END),
 'model',COALESCE(c.model,CASE WHEN s.settings->>'ai_provider'='anthropic' THEN 'claude-sonnet-5-5' ELSE 'deepseek-flash' END),
 'style',CASE WHEN s.settings->>'chat_style' IN ('professional','product','minimal','warm','playful','brand') THEN s.settings->>'chat_style' ELSE 'product' END,
 'site_id',s.id,'connection_id',c.id,'site_name',s.name,'pipeline','lexical-v1','prompt_version','2026-11-09.2')
 FROM sites s LEFT JOIN model_connections c ON c.site_id=s.id AND c.owner_id=s.owner_id AND c.id::text=s.settings->>'model_connection_id' AND c.revoked_at IS NULL WHERE s.id=target
$$;
CREATE OR REPLACE FUNCTION revoke_brand_model(actor UUID,target UUID,connection UUID) RETURNS UUID LANGUAGE plpgsql AS $$
BEGIN
 PERFORM 1 FROM sites WHERE id=target AND owner_id=actor FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Website not found' USING ERRCODE='P0404';END IF;
 IF EXISTS(SELECT 1 FROM knowledge_channels k JOIN knowledge_versions v ON v.id=k.active_version_id WHERE k.site_id=target AND v.configuration->>'connection_id'=connection::text) THEN
  RAISE EXCEPTION 'The active knowledge version uses this connection. Approve another version before revoking it.' USING ERRCODE='P0409';
 END IF;
 UPDATE model_connections SET revoked_at=COALESCE(revoked_at,now()) WHERE id=connection AND site_id=target AND owner_id=actor;
 IF NOT FOUND THEN RAISE EXCEPTION 'Connection not found' USING ERRCODE='P0404';END IF;
 UPDATE sites SET settings=settings-'model_connection_id' WHERE id=target AND settings->>'model_connection_id'=connection::text;
 RETURN connection;
END $$;
