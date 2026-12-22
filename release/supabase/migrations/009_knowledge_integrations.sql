-- Existing credentials keep their scopes. New permissions never allow release, rollback or key reads.
ALTER TABLE integration_credentials DROP CONSTRAINT IF EXISTS integration_credentials_scopes_check;
ALTER TABLE integration_credentials ADD CONSTRAINT integration_credentials_scopes_check CHECK(cardinality(scopes) BETWEEN 1 AND 6 AND scopes <@ ARRAY['sites:read','reports:read','reports:create','knowledge:read','knowledge:propose','knowledge:test']::text[]);
ALTER TABLE integration_access_events DROP CONSTRAINT IF EXISTS integration_access_events_operation_check;
ALTER TABLE integration_access_events ADD CONSTRAINT integration_access_events_operation_check CHECK(operation IN ('connection:read','sites:read','reports:read','reports:create','knowledge:read','knowledge:propose','knowledge:test'));
