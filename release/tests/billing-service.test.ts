import { test } from "node:test";
import assert from "node:assert/strict";
import Stripe from "stripe";
import { randomUUID } from "node:crypto";
import { loadModule } from "./support/load-module.ts";
import type { BillingOrder, BillingTransition, CheckoutState, SubscriptionState } from "../src/modules/billing/contracts";
type ServiceModule = typeof import("../src/modules/billing/server/service");
type Presentation = typeof import("../src/modules/billing/presentation");
type ProviderModule = typeof import("../src/core/payment/stripe");

function fixture() {
  const order: BillingOrder = { id: randomUUID(), owner_id: "owner-a", plan_id: "brand-support-monthly", provider_account_id: "acct_unit", provider_price_id: "price_unit", provider_session_id: "cs_unit", provider_customer_id: "cus_unit", provider_subscription_id: "sub_unit", amount: 1234, currency: "usd", state: "created", checkout_url: null };
  const checkout: CheckoutState = { id: "cs_unit", clientReferenceId: order.id, customerId: "cus_unit", subscriptionId: "sub_unit", priceId: "price_unit", quantity: 1, amount: 1234, currency: "usd", paymentStatus: "paid" };
  const subscription: SubscriptionState = { id: "sub_unit", customerId: "cus_unit", priceId: "price_unit", quantity: 1, amount: 1234, currency: "usd", status: "active", currentPeriodEnd: Math.floor(Date.now() / 1000) + 3600, latestInvoicePaid: true, cancelAtPeriodEnd: false };
  const committed: BillingTransition[] = [];
  let known = true; let pendingKnown = false; let createCalls = 0; let portalCalls = 0;
  const provider = {
    verifyAccount: async () => {}, price: async () => ({ id: "price_unit", amount: 1234, currency: "usd" }),
    createCheckout: async () => { createCalls++; return { sessionId: "cs_unit", url: "https://checkout.stripe.com/c/pay/unit" }; },
    checkout: async () => checkout, subscription: async () => subscription,
    checkoutForSubscription: async () => "cs_unit", invoiceSubscription: async () => "sub_unit", chargeCustomer: async () => "cus_unit",
    portal: async () => { portalCalls++; return "https://billing.stripe.com/p/session/unit"; },
  };
  const repo = {
    findOrder: async (field: string) => field === "id" ? (known || pendingKnown ? order : null) : known ? order : null,
    createOrder: async () => order,
    saveCheckout: async (_id: string, _session: string, url: string) => { order.checkout_url = url; },
    commitTransition: async (transition: BillingTransition) => { committed.push(transition); return true; },
    ordersForCustomer: async () => [order], listOrders: async () => [],
  };
  const { createBillingService } = loadModule<ServiceModule>("src/modules/billing/server/service.ts");
  const service = createBillingService({ provider, repo, config: { ready: true, mode: "test", accountId: "acct_unit" }, origin: "https://service.example" });
  const event = (type: string, extra: Record<string, unknown> = {}) => ({ id: "evt_unit", created: 100, livemode: false, type, data: { object: { id: "cs_unit", ...extra } } }) as Stripe.Event;
  return { service, order, checkout, subscription, committed, event, unknown: (pending = false) => { known = false; pendingKnown = pending; }, calls: () => ({ createCalls, portalCalls }) };
}

test("payment confirmation grants only a paid, matching, unexpired subscription", async () => {
  const f = fixture();
  f.checkout.paymentStatus = "unpaid";
  assert.equal((await f.service.handleEvent(f.event("checkout.session.completed"))).reason, "payment_pending");
  assert.equal(f.committed.length, 0);
  f.checkout.paymentStatus = "paid";
  await f.service.handleEvent(f.event("checkout.session.async_payment_succeeded"));
  assert.equal(f.committed[0].state, "active");
  f.subscription.latestInvoicePaid = false;
  await f.service.handleEvent(f.event("invoice.payment_failed", { id: "in_unit" }));
  assert.equal(f.committed[1].state, "suspended");
  f.subscription.latestInvoicePaid = true; f.subscription.currentPeriodEnd = 1;
  await f.service.handleEvent(f.event("invoice.paid", { id: "in_unit" }));
  assert.equal(f.committed[2].state, "suspended");
});
test("wrong checkout amount, currency, plan and merchant cannot grant access", async () => {
  for (const changes of [{ amount: 1 }, { currency: "eur" }, { priceId: "price_other" }, { quantity: 2 }, { clientReferenceId: randomUUID() }]) {
    const f = fixture(); Object.assign(f.checkout, changes);
    await assert.rejects(f.service.handleEvent(f.event("checkout.session.completed")), /match the order/);
    assert.equal(f.committed.length, 0);
  }
  const f = fixture(); f.order.provider_account_id = "acct_other";
  await assert.rejects(f.service.handleEvent(f.event("checkout.session.completed")), /account mismatch/);
  assert.equal(f.committed.length, 0);
});
test("webhook environment, unrelated payments and known checkout races are distinct", async () => {
  const f = fixture();
  await assert.rejects(f.service.handleEvent({ ...f.event("checkout.session.completed"), livemode: true } as Stripe.Event), /environment mismatch/);
  f.unknown();
  assert.equal((await f.service.handleEvent(f.event("checkout.session.completed"))).reason, "unrelated_checkout");
  assert.equal((await f.service.handleEvent(f.event("customer.subscription.updated", { id: "sub_unit" }))).reason, "unrelated_subscription");
  f.unknown(true);
  await assert.rejects(f.service.handleEvent(f.event("checkout.session.completed")), (error: unknown) => (error as { status: number }).status === 503);
  assert.equal(f.committed.length, 0);
});
test("portal ownership is checked before requesting a provider session", async () => {
  const f = fixture();
  await assert.rejects(f.service.portal("owner-b", f.order.id), (error: unknown) => (error as { status: number }).status === 404);
  assert.equal(f.calls().portalCalls, 0);
  assert.match((await f.service.portal("owner-a", f.order.id)).portalUrl, /^https:\/\/billing\.stripe\.com\//);
});
test("retrying an existing checkout reuses its destination", async () => {
  const previous = process.env.STRIPE_BRAND_SUPPORT_MONTHLY_PRICE_ID;
  process.env.STRIPE_BRAND_SUPPORT_MONTHLY_PRICE_ID = "price_unit";
  try {
    const f = fixture(); const request = { ownerId: "owner-a", email: "unit@example.com", planId: "brand-support-monthly", requestId: randomUUID() };
    const first = await f.service.checkout(request); const second = await f.service.checkout(request);
    assert.equal(first.checkoutUrl, second.checkoutUrl); assert.equal(f.calls().createCalls, 1);
    f.order.state = "active";
    await assert.rejects(f.service.checkout(request), /cannot open a new checkout/);
  } finally { if (previous === undefined) delete process.env.STRIPE_BRAND_SUPPORT_MONTHLY_PRICE_ID; else process.env.STRIPE_BRAND_SUPPORT_MONTHLY_PRICE_ID = previous; }
});
test("actual Stripe signature verification rejects modified and stale payloads", () => {
  const { StripeBillingProvider } = loadModule<ProviderModule>("src/core/payment/stripe.ts");
  const previous = process.env.BILLING_STRIPE_MODE; process.env.BILLING_STRIPE_MODE = "test";
  try {
    const provider = new StripeBillingProvider("sk_test_local_signature_only");
    const payload = JSON.stringify({ id: "evt_signed", object: "event", type: "checkout.session.completed", data: { object: {} } });
    const secret = "whsec_local_unit_test_only";
    const header = Stripe.webhooks.generateTestHeaderString({ payload, secret });
    assert.equal(provider.verifyEvent(payload, header, secret).id, "evt_signed");
    assert.throws(() => provider.verifyEvent(payload + " ", header, secret));
    assert.throws(() => provider.verifyEvent(payload, Stripe.webhooks.generateTestHeaderString({ payload, secret, timestamp: 1 }), secret));
  } finally { if (previous === undefined) delete process.env.BILLING_STRIPE_MODE; else process.env.BILLING_STRIPE_MODE = previous; }
});
test("billing display respects currency units and rejects unsafe redirect destinations", () => {
  const p = loadModule<Presentation>("src/modules/billing/presentation.ts");
  assert.equal(p.formatBillingAmount(1234, "usd"), "$12.34");
  assert.match(p.formatBillingAmount(1234, "jpy"), /1,234/);
  assert.match(p.formatBillingAmount(500, "isk"), /5/); assert.doesNotMatch(p.formatBillingAmount(500, "isk"), /500/);
  assert.match(p.formatBillingAmount(500, "ugx"), /5/); assert.doesNotMatch(p.formatBillingAmount(500, "ugx"), /500/);
  for (const url of ["javascript:alert(1)", "http://checkout.stripe.com/x", "https://checkout.stripe.com.evil.example/x", "https://user:pass@checkout.stripe.com/x", "https://checkout.stripe.com:444/x"]) assert.equal(p.billingDestination(url, "checkout"), null);
  assert.equal(p.billingDestination("https://billing.stripe.com/p/session/a", "portal"), "https://billing.stripe.com/p/session/a");
});
