import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { loadModule } from "./support/load-module.ts";

test("one-time Brand Pilot verifies eligibility, a fixed price and signed lifecycle events in the production predecessor schema", async () => {
  const db = new PGlite();
  const keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const ownerId = randomUUID();
  const otherId = randomUUID();
  const site = randomUUID();
  const application = randomUUID();
  const email = "pilot@example.test";
  const storeId = "STO_fixture";
  const productId = "PROD_fixture";
  const config = {
    NODE_ENV: "development", APP_LOCAL_SANDBOX: "true", DATABASE_URL: "local-fixture",
    BILLING_SCHEMA_READY: "true", WAFFO_PILOT_SCHEMA_READY: "true", BILLING_PROVIDER: "waffo",
    BILLING_ENABLED: "true", WAFFO_PILOT_CHECKOUT_ENABLED: "true", WAFFO_ENVIRONMENT: "test",
    WAFFO_MERCHANT_ID: "MER_fixture", WAFFO_STORE_ID: storeId, WAFFO_PILOT_PRODUCT_ID: productId,
    WAFFO_TEST_RETURN_ORIGIN: "https://test.example",
    WAFFO_PRIVATE_KEY: keys.privateKey.export({ format: "pem", type: "pkcs8" }).toString(),
    WAFFO_WEBHOOK_TEST_PUBLIC_KEY: keys.publicKey.export({ format: "pem", type: "spki" }).toString(),
  } as const;
  const previous = new Map(Object.keys(config).map(key => [key, process.env[key]]));
  Object.assign(process.env, config);
  try {
    await db.exec("CREATE TABLE users(id UUID PRIMARY KEY, email TEXT, membership TEXT DEFAULT 'free'); CREATE TABLE sites(id UUID PRIMARY KEY, owner_id UUID REFERENCES users(id));");
    for (const migration of ["004_billing.sql", "008_pilot_requests.sql", "023_waffo_brand_pilot.sql"]) {
      await db.exec(readFileSync("supabase/migrations/" + migration, "utf8"));
    }
    await db.query("INSERT INTO users(id,email) VALUES ($1,$2),($3,'unapproved@example.test')", [ownerId, email, otherId]);
    await db.query("INSERT INTO sites VALUES($1,$2)", [site, ownerId]);
    await db.query(`INSERT INTO pilot_requests(id,request_id,payload_hash,name,email,website,market,need,consultation_volume,contact_consent,source,status)
      VALUES($1,$1,repeat('0',64),'Test',$2,'https://example.test','fixture','test request','unknown',true,'direct','scoped')`, [application, email]);
    await db.query("INSERT INTO billing_pilot_approvals(owner_id,pilot_request_id,site_id) VALUES($1,$2,$3)", [ownerId, application, site]);
    const sql = async (parts: TemplateStringsArray, ...values: unknown[]) =>
      (await db.query(parts.reduce((text, part, i) => text + (i ? "$" + i : "") + part, ""), values)).rows;
    const overrides = { "@/core/database": { getDb: () => sql }, "@/core/auth/server": { auth: () => null } };
    const pilot = loadModule<typeof import("../src/modules/billing/server/waffo-pilot")>("src/modules/billing/server/waffo-pilot.ts", overrides);
    const { waffoWebhookPOST } = loadModule<typeof import("../src/modules/billing/server/handlers")>("src/modules/billing/server/handlers.ts", overrides);
    assert.equal(pilot.pilotCheckoutSettings({ ...config, VERCEL_ENV: "production" }), null);
    assert.equal(pilot.pilotCheckoutSettings({ ...config, WAFFO_PILOT_CHECKOUT_ENABLED: "false" }), null);
    assert.ok(pilot.pilotWebhookConfig({ ...config, WAFFO_PILOT_CHECKOUT_ENABLED: "false" }));
    assert.equal(pilot.pilotCheckoutSettings({ ...config, NODE_ENV: "production", VERCEL_ENV: "production",
      APP_LOCAL_SANDBOX: "false", WAFFO_ENVIRONMENT: "prod", AUTH_URL: "https://getaicustomerservice.com",
      NEXT_PUBLIC_APP_URL: "https://getaicustomerservice.com" }), null);
    assert.equal((await pilot.pilotBillingSummary(otherId, pilot.pilotCheckoutSettings())).plans[0].available, false);
    let created = 0;
    const checkout = pilot.createPilotCheckout(pilot.pilotCheckoutSettings()!, {
      async verifyPilotProduct() {},
      async createCheckout(input) {
        created++;
        assert.equal(input.ownerId, ownerId);
        return { sessionId: "cs_" + input.orderId, url: "https://checkout.waffo.ai/store/checkout/" + input.orderId,
          expiresAt: new Date(Date.now() + 3600_000).toISOString() };
      },
      async checkoutLink(url, buyer) { assert.equal(buyer, "aics_user_" + ownerId); return url + "#token=fixture"; },
    });
    const input = { ownerId, email, requestId: randomUUID() };
    await assert.rejects(checkout({ ...input, ownerId: otherId }), /Confirm/);
    const result = await checkout(input);
    assert.equal((await checkout(input)).orderId, result.orderId);
    assert.equal(created, 1);
    await assert.rejects(checkout({ ...input, requestId: randomUUID() }), /order is open/);
    assert.equal((await pilot.pilotBillingSummary(ownerId, pilot.pilotCheckoutSettings())).orders[0].checkout_url, null);
    assert.equal(await pilot.activeBrandPilot(ownerId), null);
    const paidAt = new Date(Date.now() - 60_000);
    const date = paidAt.toISOString();
    const base = {
      orderId: "ORD_fixture", orderStatus: "completed", paymentId: "PAY_fixture", paymentStatus: "succeeded",
      orderMerchantExternalId: "aics_" + result.orderId, merchantProvidedBuyerIdentity: "aics_user_" + ownerId,
      orderMetadata: { aicsProduct: productId, aicsOwner: ownerId }, currency: "USD", paymentTimestamp: date,
    };
    const payment = { ...base, chargedAmount: "31.90", listPrice: { subtotal: "29.00", total: "31.90" } };
    const refund = { ...base, refundStatus: "succeeded", originalChargedAmount: "31.90",
      originalPayment: { subtotal: "29.00", total: "31.90" } };
    async function send(eventType: string, eventId: string, data: object, eventStore = storeId, tamper = false) {
      const raw = JSON.stringify({ eventType, eventId, data, timestamp: new Date().toISOString(), mode: "test", storeId: eventStore });
      const t = Date.now();
      const v1 = sign("RSA-SHA256", Buffer.from(t + "." + (tamper ? "{}" : raw)), keys.privateKey).toString("base64");
      return waffoWebhookPOST(new Request("http://localhost/api/billing/waffo/webhook", {
        method: "POST", headers: { "x-waffo-signature": `t=${t},v1=${v1}` }, body: raw,
      }));
    }
    assert.equal((await send("order.completed", "PAY_fixture", payment, storeId, true)).status, 400);
    assert.equal((await send("order.completed", "PAY_fixture", payment, "STO_other")).status, 400);
    assert.equal((await send("order.completed", "PAY_fixture", { ...payment, chargedAmount: "1.00" })).status, 409);
    assert.equal((await send("order.completed", "PAY_fixture", { ...payment, orderMetadata: { aicsProduct: productId, aicsOwner: otherId } })).status, 409);
    const refundFirst = await send("refund.succeeded", "REF_first", { ...refund, refundedAmount: "8.00" });
    assert.equal(refundFirst.status, 200);
    assert.equal((await refundFirst.json()).processed, true);
    assert.equal(await pilot.activeBrandPilot(ownerId), null);
    const completed = await send("order.completed", "PAY_fixture", payment);
    assert.equal(completed.status, 200);
    assert.equal((await completed.json()).processed, true);
    const term = await pilot.activeBrandPilot(ownerId);
    assert.equal(term?.siteId, site);
    assert.equal(new Date(term?.validUntil as string).getTime(), paidAt.getTime() + 30 * 86_400_000);
    assert.equal(await pilot.activeBrandPilot(otherId), null);
    assert.equal((await (await send("order.completed", "PAY_fixture", payment)).json()).processed, false);
    assert.equal((await send("refund.succeeded", "REF_excess", { ...refund, refundedAmount: "24.00" })).status, 409);
    assert.equal((await db.query<{ n: number }>("SELECT count(*)::int n FROM billing_events")).rows[0].n, 2);
    const failedRefund = await send("refund.failed", "REF_second", { ...refund, refundStatus: "failed", refundedAmount: "23.90" });
    assert.equal(failedRefund.status, 200);
    assert.ok(await pilot.activeBrandPilot(ownerId));
    assert.equal((await send("refund.succeeded", "REF_second", { ...refund, refundedAmount: "23.90" })).status, 200);
    assert.equal(await pilot.activeBrandPilot(ownerId), null);
    assert.equal((await (await send("order.completed", "PAY_fixture", payment)).json()).processed, false);
    const purchaseAgain = await checkout({ ...input, requestId: randomUUID() });
    assert.notEqual(purchaseAgain.orderId, result.orderId);
    assert.equal(await pilot.activeBrandPilot(ownerId), null);
    const renewal = { ...payment, orderMerchantExternalId: "aics_" + purchaseAgain.orderId,
      orderId: "ORD_renewal", paymentId: "PAY_renewal" };
    assert.equal((await send("order.completed", "PAY_renewal", renewal)).status, 200);
    await db.query("UPDATE billing_waffo_pilot_payments SET paid_at=now()-interval '31 days' WHERE order_id=$1", [purchaseAgain.orderId]);
    await db.query("UPDATE billing_orders SET valid_until=now()-interval '1 day' WHERE id=$1", [purchaseAgain.orderId]);
    await db.query("UPDATE billing_entitlements SET valid_until=now()-interval '1 day' WHERE order_id=$1", [purchaseAgain.orderId]);
    assert.equal(await pilot.activeBrandPilot(ownerId), null);
    const afterExpiry = await checkout({ ...input, requestId: randomUUID() });
    assert.notEqual(afterExpiry.orderId, purchaseAgain.orderId);
    assert.equal((await db.query<{ state: string }>("SELECT state FROM billing_orders WHERE id=$1", [purchaseAgain.orderId])).rows[0].state, "ended");
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await db.close();
  }
});
