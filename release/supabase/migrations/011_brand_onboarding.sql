CREATE TABLE IF NOT EXISTS brand_onboarding (
 site_id UUID PRIMARY KEY REFERENCES sites(id) ON DELETE CASCADE,
 owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 market TEXT NOT NULL DEFAULT '',objective TEXT NOT NULL DEFAULT '',
 authorization_declared_at TIMESTAMPTZ,
 public_audit JSONB,installation_check JSONB,
 operator_acceptance JSONB,updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
