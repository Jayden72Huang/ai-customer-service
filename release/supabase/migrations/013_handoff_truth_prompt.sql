-- New revisions receive the truthful handoff prompt. Existing versions stay frozen.
CREATE OR REPLACE FUNCTION knowledge_runtime_configuration(target UUID) RETURNS JSONB LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object(
 'provider',COALESCE(c.provider,CASE WHEN s.settings->>'ai_provider'='anthropic' THEN 'anthropic' ELSE 'deepseek' END),
 'model',COALESCE(c.model,CASE WHEN s.settings->>'ai_provider'='anthropic' THEN 'claude-sonnet-5-5' ELSE 'deepseek-flash' END),
 'style',CASE WHEN s.settings->>'chat_style' IN ('professional','product','minimal','warm','playful','brand') THEN s.settings->>'chat_style' ELSE 'product' END,
 'site_id',s.id,'connection_id',c.id,'site_name',s.name,'pipeline','lexical-v1','prompt_version','2026-11-09.3')
 FROM sites s LEFT JOIN model_connections c ON c.site_id=s.id AND c.owner_id=s.owner_id AND c.id::text=s.settings->>'model_connection_id' AND c.revoked_at IS NULL WHERE s.id=target
$$;
