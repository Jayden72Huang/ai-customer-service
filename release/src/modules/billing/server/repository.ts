import { getDb } from "@/core/database";
import type { BillingOrder, BillingTransition } from "../contracts";
export async function findOrder(field: "id" | "session" | "subscription", value: string): Promise<BillingOrder | null> {
  const sql = getDb();
  const rows = field === "id" ? await sql`SELECT * FROM billing_orders WHERE id = ${value}` : field === "session" ? await sql`SELECT * FROM billing_orders WHERE provider_session_id = ${value}` : await sql`SELECT * FROM billing_orders WHERE provider_subscription_id = ${value}`;
  return (rows[0] as unknown as BillingOrder) || null;
}
export async function createOrder(input: { ownerId: string; requestId: string; planId: string; accountId: string; priceId: string; amount: number; currency: string }): Promise<BillingOrder> {
  const sql = getDb();
  const rows = await sql`INSERT INTO billing_orders (owner_id, request_id, plan_id, provider_account_id, provider_price_id, amount, currency)
    VALUES (${input.ownerId}, ${input.requestId}, ${input.planId}, ${input.accountId}, ${input.priceId}, ${input.amount}, ${input.currency})
    ON CONFLICT (owner_id, request_id) DO UPDATE SET request_id = EXCLUDED.request_id RETURNING *`;
  return rows[0] as unknown as BillingOrder;
}
export async function saveCheckout(orderId: string, sessionId: string, url: string) {
  const sql = getDb();
  await sql`UPDATE billing_orders SET provider_session_id = ${sessionId}, checkout_url = ${url}, updated_at = now() WHERE id = ${orderId} AND (provider_session_id IS NULL OR provider_session_id = ${sessionId})`;
}

/** Event claim, state and entitlement are one PostgreSQL statement. Membership is derived at read time. */
export async function commitTransition(transition: BillingTransition): Promise<boolean> {
  const sql = getDb();
  const rows = await sql`
    WITH claimed AS (
      INSERT INTO billing_events (event_id, order_id, event_type, provider_created)
      VALUES (${transition.eventId}, ${transition.orderId}, ${transition.eventType}, ${transition.created})
      ON CONFLICT (event_id, order_id) DO NOTHING RETURNING order_id
    ), changed AS (
      UPDATE billing_orders SET
        provider_subscription_id = NULLIF(${transition.subscriptionId}, ''), provider_customer_id = NULLIF(${transition.customerId}, ''),
        state = CASE WHEN risk_hold OR ${transition.riskHold} THEN 'suspended' ELSE ${transition.state} END,
        risk_hold = risk_hold OR ${transition.riskHold}, valid_until = ${transition.validUntil}::timestamptz,
        cancel_at_period_end = ${transition.cancelAtPeriodEnd},
        last_event_created = GREATEST(last_event_created, ${transition.created}), updated_at = now()
      WHERE id IN (SELECT order_id FROM claimed) AND (${transition.created} >= last_event_created OR ${transition.riskHold})
      RETURNING id, owner_id, state, valid_until, risk_hold
    ), granted AS (
      INSERT INTO billing_entitlements (order_id, owner_id, state, valid_until, risk_hold)
      SELECT id, owner_id, state, valid_until, risk_hold FROM changed
      ON CONFLICT (order_id) DO UPDATE SET state = EXCLUDED.state, valid_until = EXCLUDED.valid_until,
        risk_hold = EXCLUDED.risk_hold, updated_at = now()
      RETURNING order_id, owner_id, state, valid_until, risk_hold
    ) SELECT order_id FROM claimed
  `;
  return rows.length > 0;
}
export async function ordersForCustomer(customerId: string): Promise<BillingOrder[]> {
  return await getDb()`SELECT * FROM billing_orders WHERE provider_customer_id = ${customerId}` as unknown as BillingOrder[];
}
export async function listOrders(ownerId: string) {
  return await getDb()`SELECT id, request_id, plan_id, state, amount, currency, valid_until, cancel_at_period_end, risk_hold,
    CASE WHEN provider_account_id LIKE 'waffo:%' THEN NULL ELSE checkout_url END AS checkout_url,
    (provider_customer_id IS NOT NULL) AS portal_available, created_at
    FROM billing_orders WHERE owner_id = ${ownerId} ORDER BY created_at DESC LIMIT 30`;
}
