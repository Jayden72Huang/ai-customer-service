import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { loadModule } from "./support/load-module.ts";
type Repository = typeof import("../src/modules/billing/server/repository");
type Entitlements = typeof import("../src/modules/billing/server/entitlements");
type Transition = import("../src/modules/billing/contracts").BillingTransition;

test("billing SQL is atomic, replay-safe, time-bounded and keeps risk holds", async () => {
  const db = new PGlite();
  try {
    await db.exec("CREATE TABLE users(id UUID PRIMARY KEY, membership TEXT DEFAULT 'free', membership_updated_at TIMESTAMPTZ)");
    await db.exec(readFileSync("supabase/migrations/004_billing.sql", "utf8"));
    const sql = async (parts: TemplateStringsArray, ...values: unknown[]) => {
      const statement = parts.reduce((text, part, i) => text + (i ? "$" + i : "") + part, "");
      return (await db.query(statement, values)).rows;
    };
    const repo = loadModule<Repository>("src/modules/billing/server/repository.ts", { "@/core/database": { getDb: () => sql } });
    const ownerId = randomUUID(); await db.query("INSERT INTO users(id, membership) VALUES ($1, 'premium')", [ownerId]);
    const order = await repo.createOrder({ ownerId, requestId: randomUUID(), planId: "brand-support-monthly", accountId: "acct_unit", priceId: "price_unit", amount: 1234, currency: "usd" });
    await repo.saveCheckout(order.id, "cs_unit", "https://checkout.stripe.com/c/pay/unit");
    const transition: Transition = { eventId: "evt_unit", eventType: "invoice.paid", created: 100, orderId: order.id, subscriptionId: "sub_unit", customerId: "cus_unit", state: "active", validUntil: "2099-01-01T00:00:00Z", riskHold: false, cancelAtPeriodEnd: false };
    const outcomes = await Promise.all([repo.commitTransition(transition), repo.commitTransition(transition)]);
    assert.deepEqual(outcomes.sort(), [false, true]);
    assert.equal((await db.query("SELECT * FROM billing_events")).rows.length, 1);
    assert.equal((await db.query("SELECT * FROM billing_entitlements")).rows.length, 1);

    // A failure in the entitlement write must also undo the event claim and order update.
    await db.exec("ALTER TABLE billing_entitlements ADD CONSTRAINT unit_reject_hold CHECK (state <> 'suspended')");
    await assert.rejects(repo.commitTransition({ ...transition, eventId: "evt_rollback", created: 101, state: "suspended", riskHold: true }));
    assert.equal((await db.query("SELECT * FROM billing_events WHERE event_id = 'evt_rollback'")).rows.length, 0);
    assert.equal((await db.query<{ state: string }>("SELECT state FROM billing_orders")).rows[0].state, "active");
    await db.exec("ALTER TABLE billing_entitlements DROP CONSTRAINT unit_reject_hold");
    await repo.commitTransition({ ...transition, eventId: "evt_risk", created: 102, state: "suspended", riskHold: true });
    await repo.commitTransition({ ...transition, eventId: "evt_late_paid", created: 103 });
    const held = (await db.query<{ state: string; risk_hold: boolean }>("SELECT state, risk_hold FROM billing_orders")).rows[0];
    assert.equal(held.state, "suspended"); assert.equal(held.risk_hold, true);

    const previous = process.env.BILLING_SCHEMA_READY; process.env.BILLING_SCHEMA_READY = "true";
    try {
      const membership = loadModule<Entitlements>("src/modules/billing/server/entitlements.ts", { "@/core/database": { getDb: () => sql } });
      assert.equal(await membership.getUserMembership(ownerId), "free", "legacy profile premium cannot override a risk hold");
      await db.query("UPDATE billing_entitlements SET risk_hold = false, state = 'active', valid_until = '2001-01-01' WHERE order_id = $1", [order.id]);
      assert.equal(await membership.getUserMembership(ownerId), "free", "expired entitlements cannot remain premium");
      await db.query("UPDATE billing_entitlements SET valid_until = '2099-01-01' WHERE order_id = $1", [order.id]);
      assert.equal(await membership.getUserMembership(ownerId), "premium");
    } finally { if (previous === undefined) delete process.env.BILLING_SCHEMA_READY; else process.env.BILLING_SCHEMA_READY = previous; }
  } finally { await db.close(); }
});
