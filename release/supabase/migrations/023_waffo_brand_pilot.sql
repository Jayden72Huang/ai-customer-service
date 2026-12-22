-- Production needs 004 and 008. This migration has no dependency on 017–022.
CREATE TABLE billing_pilot_approvals (
  owner_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  pilot_request_id UUID NOT NULL UNIQUE REFERENCES pilot_requests(id),
  site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  approved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ
);

CREATE TABLE billing_waffo_pilot_payments (
  order_id UUID PRIMARY KEY REFERENCES billing_orders(id),
  site_id UUID NOT NULL,
  account_id TEXT NOT NULL,
  checkout_expires_at TIMESTAMPTZ,
  provider_order_id TEXT,
  payment_id TEXT,
  charged_cents BIGINT CHECK (charged_cents > 0),
  paid_at TIMESTAMPTZ,
  UNIQUE (account_id, provider_order_id),
  UNIQUE (account_id, payment_id)
);
CREATE INDEX billing_waffo_pilot_site ON billing_waffo_pilot_payments(site_id);

CREATE TABLE billing_waffo_pilot_refunds (
  account_id TEXT NOT NULL,
  refund_id TEXT NOT NULL,
  order_id UUID NOT NULL REFERENCES billing_waffo_pilot_payments(order_id),
  refunded_cents BIGINT NOT NULL CHECK (refunded_cents > 0),
  PRIMARY KEY (account_id, refund_id)
);
CREATE INDEX billing_waffo_pilot_refund_order ON billing_waffo_pilot_refunds(order_id);

CREATE VIEW billing_eligible_pilot_accounts AS
  SELECT a.owner_id,a.site_id,a.pilot_request_id
  FROM billing_pilot_approvals a
  JOIN users u ON u.id=a.owner_id
  JOIN sites s ON s.id=a.site_id AND s.owner_id=a.owner_id
  JOIN pilot_requests p ON p.id=a.pilot_request_id AND lower(p.email)=lower(u.email)
  WHERE a.revoked_at IS NULL AND p.contact_consent AND p.status='scoped';

CREATE FUNCTION reserve_waffo_pilot(owner UUID, request UUID, account TEXT, product TEXT, price BIGINT)
RETURNS billing_orders LANGUAGE plpgsql AS $$
DECLARE
  bill billing_orders%ROWTYPE;
  eligible_site UUID;
BEGIN
  SELECT a.site_id INTO eligible_site FROM billing_eligible_pilot_accounts e
  JOIN billing_pilot_approvals a ON a.owner_id=e.owner_id
  WHERE a.owner_id=owner FOR UPDATE OF a;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Brand Pilot approval is required' USING ERRCODE='P0403';
  END IF;
  SELECT * INTO bill FROM billing_orders WHERE owner_id=owner AND request_id=request;
  IF FOUND THEN RETURN bill; END IF;

  UPDATE billing_orders SET state='ended',updated_at=now()
  WHERE owner_id=owner AND plan_id='brand-pilot-30-day' AND state='active' AND valid_until<=now();
  INSERT INTO billing_orders(owner_id,request_id,plan_id,provider_account_id,provider_price_id,amount,currency)
  VALUES(owner,request,'brand-pilot-30-day',account,product,price,'usd')
  RETURNING * INTO bill;
  INSERT INTO billing_waffo_pilot_payments(order_id,site_id,account_id) VALUES(bill.id,eligible_site,account);
  RETURN bill;
END $$;

CREATE FUNCTION save_waffo_pilot_checkout(target UUID, session_id TEXT, session_url TEXT, expires_at TIMESTAMPTZ)
RETURNS BOOLEAN LANGUAGE plpgsql AS $$
BEGIN
  UPDATE billing_orders SET provider_session_id=session_id,checkout_url=session_url,updated_at=now()
  WHERE id=target AND plan_id='brand-pilot-30-day' AND state='created'
    AND (provider_session_id IS NULL OR (provider_session_id=session_id AND checkout_url=session_url));
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE billing_waffo_pilot_payments SET checkout_expires_at=expires_at
  WHERE order_id=target AND (checkout_expires_at IS NULL OR checkout_expires_at=expires_at);
  IF NOT FOUND THEN RAISE EXCEPTION 'Brand Pilot checkout mismatch' USING ERRCODE='P0409'; END IF;
  RETURN true;
END $$;

CREATE FUNCTION record_waffo_pilot(
  target UUID, account TEXT, product TEXT, provider_order TEXT, provider_payment TEXT,
  event_key TEXT, event_kind TEXT, event_at TIMESTAMPTZ, paid_time TIMESTAMPTZ,
  original_cents BIGINT, refund TEXT, refund_cents BIGINT
) RETURNS BOOLEAN LANGUAGE plpgsql AS $$
DECLARE
  bill billing_orders%ROWTYPE;
  purchase billing_waffo_pilot_payments%ROWTYPE;
  paid_until TIMESTAMPTZ;
  refunded BIGINT;
  next_state TEXT;
BEGIN
  SELECT * INTO bill FROM billing_orders WHERE id=target FOR UPDATE;
  IF NOT FOUND OR bill.plan_id<>'brand-pilot-30-day' OR bill.provider_account_id<>account
    OR bill.provider_price_id<>product OR original_cents<bill.amount THEN
    RAISE EXCEPTION 'Brand Pilot order mismatch' USING ERRCODE='P0409';
  END IF;
  IF bill.provider_session_id IS NULL THEN
    RAISE EXCEPTION 'Brand Pilot checkout is not recorded yet' USING ERRCODE='P0503';
  END IF;
  SELECT * INTO STRICT purchase FROM billing_waffo_pilot_payments WHERE order_id=target;
  IF purchase.provider_order_id IS NOT NULL AND
    (purchase.provider_order_id<>provider_order OR purchase.payment_id<>provider_payment
       OR purchase.charged_cents<>original_cents) THEN
    RAISE EXCEPTION 'Brand Pilot payment mismatch' USING ERRCODE='P0409';
  END IF;
  INSERT INTO billing_events(event_id,order_id,event_type,provider_created)
  VALUES(event_key,target,event_kind,extract(epoch FROM event_at)::bigint) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN false; END IF;
  IF event_kind='refund.failed' THEN RETURN true; END IF;

  UPDATE billing_waffo_pilot_payments
  SET provider_order_id=provider_order,payment_id=provider_payment,charged_cents=original_cents,
    paid_at=coalesce(paid_at,paid_time)
  WHERE order_id=target RETURNING * INTO purchase;

  IF event_kind='refund.succeeded' THEN
    INSERT INTO billing_waffo_pilot_refunds(account_id,refund_id,order_id,refunded_cents)
    VALUES(account,refund,target,refund_cents);
  END IF;
  SELECT coalesce(sum(refunded_cents),0) INTO refunded FROM billing_waffo_pilot_refunds WHERE order_id=target;
  IF refunded>purchase.charged_cents THEN
    RAISE EXCEPTION 'Brand Pilot refund exceeds the collected payment' USING ERRCODE='P0409';
  END IF;
  IF purchase.paid_at IS NULL THEN RETURN true; END IF;

  paid_until := purchase.paid_at+interval '720 hours';
  next_state := CASE WHEN refunded=purchase.charged_cents OR paid_until<=now() THEN 'ended' ELSE 'active' END;
  UPDATE billing_orders SET state=next_state,valid_until=paid_until,risk_hold=(refunded=purchase.charged_cents),
    last_event_created=greatest(last_event_created,extract(epoch FROM event_at)::bigint),updated_at=now() WHERE id=target;
  INSERT INTO billing_entitlements(order_id,owner_id,state,valid_until,risk_hold)
  VALUES(target,bill.owner_id,next_state,paid_until,(refunded=purchase.charged_cents))
  ON CONFLICT (order_id) DO UPDATE SET state=EXCLUDED.state,valid_until=EXCLUDED.valid_until,
    risk_hold=EXCLUDED.risk_hold,updated_at=now();
  RETURN true;
END $$;
