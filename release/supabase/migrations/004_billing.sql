-- Reviewed migration only. Do not apply automatically to production.
CREATE TABLE IF NOT EXISTS billing_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id),
  request_id UUID NOT NULL,
  plan_id TEXT NOT NULL,
  provider_account_id TEXT NOT NULL,
  provider_price_id TEXT NOT NULL,
  provider_session_id TEXT UNIQUE,
  provider_subscription_id TEXT UNIQUE,
  provider_customer_id TEXT,
  amount BIGINT NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'created' CHECK (state IN ('created','active','suspended','ended')),
  checkout_url TEXT,
  valid_until TIMESTAMPTZ,
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT false,
  risk_hold BOOLEAN NOT NULL DEFAULT false,
  last_event_created BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(owner_id, request_id)
);
CREATE INDEX IF NOT EXISTS idx_billing_owner ON billing_orders(owner_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_billing_open_owner ON billing_orders(owner_id, plan_id) WHERE state IN ('created','active','suspended');
CREATE INDEX IF NOT EXISTS idx_billing_customer ON billing_orders(provider_customer_id);

CREATE TABLE IF NOT EXISTS billing_events (
  event_id TEXT NOT NULL,
  order_id UUID NOT NULL REFERENCES billing_orders(id),
  event_type TEXT NOT NULL,
  provider_created BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(event_id, order_id)
);
-- A separate entitlement record prevents a browser return or mutable profile from granting access.
CREATE TABLE IF NOT EXISTS billing_entitlements (
  order_id UUID PRIMARY KEY REFERENCES billing_orders(id),
  owner_id UUID NOT NULL REFERENCES users(id),
  state TEXT NOT NULL CHECK (state IN ('active','suspended','ended')),
  valid_until TIMESTAMPTZ,
  risk_hold BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_billing_entitlement_owner ON billing_entitlements(owner_id, state, valid_until);
