CREATE TABLE waffo_billing_periods (
  order_id UUID NOT NULL REFERENCES billing_orders(id),
  period_number INTEGER NOT NULL CHECK (period_number > 0),
  provider_order_id TEXT NOT NULL,
  payment_id TEXT UNIQUE,
  ends_at TIMESTAMPTZ,
  PRIMARY KEY (order_id, period_number)
);

-- Charge and subscription events are delivered independently. Serialize each order
-- and grant paid access only once both statements agree on the period.
CREATE FUNCTION record_waffo_billing(
  target UUID, account TEXT, product TEXT, provider_order TEXT, buyer TEXT,
  event_key TEXT, event_kind TEXT, event_time BIGINT,
  period INTEGER, payment TEXT, period_end TIMESTAMPTZ
) RETURNS BOOLEAN LANGUAGE plpgsql AS $$
DECLARE
  bill billing_orders%ROWTYPE;
  paid_until TIMESTAMPTZ;
  next_state TEXT;
  risk BOOLEAN;
BEGIN
  SELECT * INTO bill FROM billing_orders WHERE id=target FOR UPDATE;
  IF NOT FOUND OR bill.provider_account_id<>account OR bill.provider_price_id<>product THEN
    RAISE EXCEPTION 'Waffo billing order mismatch';
  END IF;
  IF bill.provider_session_id IS NULL THEN RAISE EXCEPTION 'Waffo checkout has not been recorded'; END IF;
  IF (bill.provider_subscription_id IS NOT NULL AND bill.provider_subscription_id<>provider_order)
    OR EXISTS (SELECT 1 FROM waffo_billing_periods WHERE order_id=target AND provider_order_id<>provider_order) THEN
    RAISE EXCEPTION 'Waffo subscription mismatch';
  END IF;
  INSERT INTO billing_events(event_id,order_id,event_type,provider_created)
  VALUES(event_key,target,event_kind,event_time) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN false; END IF;

  IF event_kind IN ('payment','period') THEN
    INSERT INTO waffo_billing_periods(order_id,period_number,provider_order_id,payment_id,ends_at)
    VALUES(target,period,provider_order,payment,period_end)
    ON CONFLICT (order_id,period_number) DO UPDATE SET
      payment_id=COALESCE(waffo_billing_periods.payment_id,EXCLUDED.payment_id),
      ends_at=COALESCE(waffo_billing_periods.ends_at,EXCLUDED.ends_at);
  END IF;
  SELECT max(ends_at) INTO paid_until FROM waffo_billing_periods
    WHERE order_id=target AND payment_id IS NOT NULL;
  risk := bill.risk_hold OR event_kind='refund';
  IF event_kind IN ('canceling','uncanceled','canceled') AND event_time>=bill.last_event_created
    AND bill.state<>'ended' THEN
    UPDATE billing_orders SET cancel_at_period_end=event_kind<>'uncanceled',
      last_event_created=event_time, updated_at=now() WHERE id=target;
  END IF;
  IF NOT risk AND paid_until IS NULL THEN RETURN true; END IF;

  next_state := CASE WHEN risk THEN 'suspended' WHEN bill.state='ended' THEN 'ended'
    WHEN event_kind='canceled' AND event_time>=bill.last_event_created AND paid_until<=to_timestamp(event_time)
      THEN 'ended'
    ELSE 'active' END;
  UPDATE billing_orders SET provider_subscription_id=provider_order, provider_customer_id=buyer,
    state=next_state,risk_hold=risk,valid_until=paid_until,updated_at=now() WHERE id=target;
  INSERT INTO billing_entitlements(order_id,owner_id,state,valid_until,risk_hold)
  VALUES(target,bill.owner_id,next_state,paid_until,risk)
  ON CONFLICT (order_id) DO UPDATE SET state=EXCLUDED.state,valid_until=EXCLUDED.valid_until,
    risk_hold=EXCLUDED.risk_hold,updated_at=now();
  RETURN true;
END $$;
