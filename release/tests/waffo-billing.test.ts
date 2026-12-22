import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { loadModule } from "./support/load-module.ts";
import type { WaffoSettings } from "../src/core/payment/waffo";

test("Waffo SDK checkout, signed period pairing, renewal, replay and risk hold use one isolated ledger", async () => {
  const db = new PGlite();
  const keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const config: WaffoSettings = {
    environment: "test", storeId: "STO_0123456789012345678901", productId: "PROD_0123456789012345678901",
    merchantId: "MER_0123456789012345678901", privateKey: keys.privateKey.export({ format: "pem", type: "pkcs8" }).toString(),
    amount: 1900, returnOrigin: "https://example.test",
  };
  const oldKey = process.env.WAFFO_WEBHOOK_TEST_PUBLIC_KEY;
  const oldBilling = process.env.BILLING_SCHEMA_READY;
  process.env.WAFFO_WEBHOOK_TEST_PUBLIC_KEY = keys.publicKey.export({ format: "pem", type: "spki" }).toString();
  process.env.BILLING_SCHEMA_READY = "true";
  try {
    await db.exec("CREATE TABLE users(id UUID PRIMARY KEY, membership TEXT DEFAULT 'free')");
    for (const migration of ["004_billing.sql", "017_waffo_billing.sql"]) {
      await db.exec(readFileSync("supabase/migrations/" + migration, "utf8"));
    }
    const sql = async (parts: TemplateStringsArray, ...values: unknown[]) => {
      const query = parts.reduce((result, part, i) => result + (i ? "$" + i : "") + part, "");
      return (await db.query(query, values)).rows;
    };
    const overrides = { "@/core/database": { getDb: () => sql } };
    const account = randomUUID();
    const unknown = randomUUID();
    await db.query("INSERT INTO users(id) VALUES ($1), ($2)", [account, unknown]);
    const providerModule = loadModule<typeof import("../src/core/payment/waffo")>("src/core/payment/waffo.ts");
    const { createWaffoBillingService, waffoSettings } = loadModule<typeof import("../src/modules/billing/server/waffo-service")>("src/modules/billing/server/waffo-service.ts", overrides);
    const { getUserMembership } = loadModule<typeof import("../src/modules/billing/server/entitlements")>("src/modules/billing/server/entitlements.ts", overrides);
    assert.equal(waffoSettings({ NODE_ENV: "production", WAFFO_ENVIRONMENT: "test", VERCEL_ENV: "production" }), null);
    let checkoutRequests = 0;
    let observedOrderReference = "";
    const provider = providerModule.createWaffoBillingProvider(config, async (input, init) => {
      const url = new URL(String(input));
      const body = JSON.parse(String(init?.body || "{}"));
      assert.equal(new Headers(init?.headers).get("x-merchant-id"), config.merchantId);
      if (url.pathname.endsWith("/graphql")) return Response.json({ data: { store: { id: config.storeId,
        prodEnabled: false, storeWebhooks: [],
        subscriptionProducts: [{ id: config.productId, status: "active", billingPeriod: "monthly" }] } } });
      if (url.pathname.endsWith("/create-session")) {
        checkoutRequests++;
        observedOrderReference = body.orderMerchantExternalId;
        assert.equal(body.productId, config.productId);
        assert.equal(body.priceSnapshot.amount, "19.00");
        assert.equal(body.withTrial, false);
        assert.equal(body.successUrl, "https://example.test/dashboard/upgrade?checkout=returned");
        assert.equal(new Headers(init?.headers).get("x-idempotency-key"), observedOrderReference.replace("aics_", "aics_checkout_"));
        return Response.json({ data: { sessionId: "cs_fixture", checkoutUrl: "https://checkout.waffo.ai/fixture/checkout/cs_fixture" } });
      }
      if (url.pathname.endsWith("/issue-session-token")) {
        assert.equal(body.buyerIdentity, "aics_user_" + account);
        return Response.json({ data: { token: "test.short.token", portalUrl: "https://pancake.waffo.ai/consumer/portal/store/STO_0123456789012345678901" } });
      }
      throw new Error("Unexpected SDK call " + url.pathname);
    });
    const service = createWaffoBillingService(config, provider);
    const input = { ownerId: account, email: "qa@example.test", planId: "brand-support-monthly", requestId: randomUUID() };
    const checkout = await service.checkout(input);
    assert.equal(await getUserMembership(account), "free");
    assert.equal(checkout.orderId, observedOrderReference.slice(5));
    assert.match(checkout.checkoutUrl, /\?test=true#token=/);
    assert.equal((await service.checkout(input)).orderId, checkout.orderId);
    assert.equal(checkoutRequests, 1);
    assert.equal((await service.summary(account)).orders[0].checkout_url, null);
    assert.equal((await db.query<{ checkout_url: string }>("SELECT checkout_url FROM billing_orders")).rows[0].checkout_url.includes("#"), false);

    const start = new Date(Date.now() - 7 * 86400_000).toISOString();
    const paidThrough = new Date(Date.now() + 23 * 86400_000).toISOString();
    const renewedThrough = new Date(Date.now() + 54 * 86400_000).toISOString();
    const base = { orderId: "ORD_fixture", currency: "USD",
      orderMerchantExternalId: observedOrderReference, orderMetadata: { aicsProduct: config.productId },
      merchantProvidedBuyerIdentity: "aics_user_" + account };
    const payload = (eventType: string, eventId: string, data: Record<string, unknown>, mode = "test", created = Date.now()) =>
      JSON.stringify({ eventType, eventId, timestamp: new Date(created).toISOString(), storeId: config.storeId, mode, data: { ...base, ...data } });
    function send(raw: string, signed = raw) {
      const timestamp = Date.now();
      const signature = sign("RSA-SHA256", Buffer.from(timestamp + "." + signed), keys.privateKey).toString("base64");
      return service.handleEvent(raw, `t=${timestamp},v1=${signature}`);
    }
    const first = payload("subscription.payment_succeeded", "PAY_first", { paymentId:"PAY_first", paymentStatus:"succeeded", periodNumber:1,
      chargedAmount:"20.90", listPrice:{ subtotal:"19.00", total:"20.90" } });
    await assert.rejects(send(first, "{}"), /signature/);
    await assert.rejects(send(first.replace('"mode":"test"', '"mode":"prod"')), /environment/);
    await assert.rejects(send(first.replace('"chargedAmount":"20.90"', '"chargedAmount":"19.00"')), /price/);
    assert.equal((await send(first)).processed, true);
    assert.equal(await getUserMembership(account), "free");
    const activated = payload("subscription.activated","ORD_fixture", { periodNumber:1, billingPeriod:"monthly", currentPeriodStart:start, currentPeriodEnd:paidThrough });
    assert.equal((await send(activated)).processed, true);
    assert.equal((await send(activated)).processed, false);
    assert.equal(await getUserMembership(account), "premium");
    assert.equal((await service.portal(account, checkout.orderId)).portalUrl.split("#")[0], "https://pancake.waffo.ai/consumer/portal/store/STO_0123456789012345678901");
    await assert.rejects(service.portal(unknown, checkout.orderId), /not found/);

    await send(payload("subscription.renewed","ORD_fixture", { periodNumber:2, billingPeriod:"monthly", currentPeriodStart:paidThrough, currentPeriodEnd:renewedThrough }));
    const validThrough = async () => new Date((await db.query<{ valid_until: string }>("SELECT valid_until FROM billing_orders")).rows[0].valid_until).toISOString();
    assert.equal(await validThrough(), paidThrough);
    await send(payload("subscription.payment_succeeded","PAY_second", { paymentId:"PAY_second", paymentStatus:"succeeded", periodNumber:2,
      chargedAmount:"19.00", subtotal:"19.00", total:"19.00" }));
    assert.equal(await validThrough(), renewedThrough);
    await send(payload("subscription.canceling","subscription.canceling:ORD_fixture-2026-11-24T03:55:00.123Z", { periodNumber:2 }));
    assert.equal(await getUserMembership(account), "premium");
    assert.equal((await service.summary(account)).orders[0].cancel_at_period_end, true);
    await send(payload("refund.succeeded","REF_fixture", { periodNumber:2 }));
    assert.equal(await getUserMembership(account), "free");
    assert.equal((await service.summary(account)).orders[0].risk_hold, true);
    assert.equal((await send(first)).processed, false);
    assert.equal(await getUserMembership(account), "free");
  } finally {
    if (oldKey === undefined) delete process.env.WAFFO_WEBHOOK_TEST_PUBLIC_KEY;
    else process.env.WAFFO_WEBHOOK_TEST_PUBLIC_KEY = oldKey;
    if (oldBilling === undefined) delete process.env.BILLING_SCHEMA_READY;
    else process.env.BILLING_SCHEMA_READY = oldBilling;
    await db.close();
  }
});
