-- Review/apply separately. Credentials are not model keys or public widget identifiers.
CREATE TABLE IF NOT EXISTS integration_credentials (
  id UUID PRIMARY KEY,
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  issuance_id UUID NOT NULL,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  token_hint TEXT NOT NULL,
  scopes TEXT[] NOT NULL CHECK (cardinality(scopes) BETWEEN 1 AND 3 AND scopes <@ ARRAY['sites:read','reports:read','reports:create']::text[]),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  last_used_at TIMESTAMPTZ,
  budget_started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  budget_used INTEGER NOT NULL DEFAULT 0 CHECK (budget_used BETWEEN 0 AND 60),
  UNIQUE(owner_id, issuance_id)
);
CREATE INDEX IF NOT EXISTS idx_integration_owner_site ON integration_credentials(owner_id, site_id, created_at DESC);
CREATE TABLE IF NOT EXISTS integration_issuance_budget (
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  issued INTEGER NOT NULL CHECK (issued BETWEEN 1 AND 20),
  PRIMARY KEY(owner_id, site_id)
);
CREATE TABLE IF NOT EXISTS integration_access_events (
  id UUID PRIMARY KEY,
  credential_id UUID NOT NULL REFERENCES integration_credentials(id) ON DELETE CASCADE,
  operation TEXT NOT NULL CHECK (operation IN ('connection:read','sites:read','reports:read','reports:create')),
  state TEXT NOT NULL DEFAULT 'authorized' CHECK (state IN ('authorized','succeeded','failed')),
  resource_id UUID,
  response_status INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_integration_access ON integration_access_events(credential_id, created_at DESC);
