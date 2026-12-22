import { REPLYN_PUBLIC_ORIGIN } from "@/core/config/app";
import { getDb } from "@/core/database";
import { moderationConfigured } from "@/modules/conversations/server/waffo-moderation";
import { createWaffoBillingProvider, pilotWebhookEvents, type WaffoSettings } from "@/core/payment/waffo";
import { isUuid } from "@/shared/security/identifiers";
import { brandPilot } from "@/surfaces/website/brand-pilot";
import { BillingError, type BillingOrder } from "../contracts";
import { findOrder, listOrders } from "./repository";
import { money, record, timestamp } from "./waffo-service";

const price = brandPilot.priceUsd * 100;
const description = "One brand website for 30 days. Buy another term manually after expiry.";
const buyerIdentity = (ownerId: string) => "aics_user_" + ownerId;
const allowedEnvironment = (env: NodeJS.ProcessEnv) => {
  if (env.WAFFO_ENVIRONMENT === "test" && env.NODE_ENV === "development" &&
    env.APP_LOCAL_SANDBOX === "true" && env.VERCEL_ENV !== "production") return "test";
  if (env.WAFFO_ENVIRONMENT === "prod" && env.NODE_ENV === "production" &&
    env.VERCEL_ENV === "production" && env.APP_LOCAL_SANDBOX !== "true" &&
    env.NEXT_PUBLIC_APP_URL === REPLYN_PUBLIC_ORIGIN && env.AUTH_URL === REPLYN_PUBLIC_ORIGIN) return "prod";
  return null;
};

export function pilotWebhookConfig(env = process.env) {
  const environment = allowedEnvironment(env);
  const storeId = env.WAFFO_STORE_ID;
  if (!environment || !storeId || !/^STO_[a-z0-9]+$/i.test(storeId) || !env.DATABASE_URL ||
    env.BILLING_SCHEMA_READY !== "true" || env.WAFFO_PILOT_SCHEMA_READY !== "true") return null;
  return { environment, storeId } as const;
}

export function pilotCheckoutSettings(env = process.env): WaffoSettings | null {
  const webhook = pilotWebhookConfig(env);
  if (!webhook || env.BILLING_PROVIDER !== "waffo" || env.BILLING_ENABLED !== "true" ||
    env.WAFFO_PILOT_CHECKOUT_ENABLED !== "true" ||
    (webhook.environment === "prod" && (env.WAFFO_LIVE_PAYMENTS_APPROVED !== "true" || !moderationConfigured(env)))) return null;
  const { WAFFO_MERCHANT_ID: merchantId, WAFFO_PRIVATE_KEY: privateKey, WAFFO_PILOT_PRODUCT_ID: productId } = env;
  if (!merchantId || !/^MER_[a-z0-9]+$/i.test(merchantId) || !privateKey ||
    !productId || !/^PROD_[a-z0-9]+$/i.test(productId)) return null;
  const reference = webhook.environment === "test" ? env.WAFFO_TEST_RETURN_ORIGIN : env.NEXT_PUBLIC_APP_URL;
  try {
    const url = new URL(reference ?? "");
    if (url.protocol !== "https:" || url.username || url.password || url.port || reference !== url.origin) return null;
    return { ...webhook, merchantId, privateKey, productId, amount: price, returnOrigin: url.origin, kind: "pilot" };
  } catch { return null; }
}

type PilotProvider = Pick<ReturnType<typeof createWaffoBillingProvider>, "verifyPilotProduct" | "createCheckout" | "checkoutLink">;

export async function activeBrandPilot(ownerId: string) {
  if (process.env.BILLING_SCHEMA_READY !== "true" || process.env.WAFFO_PILOT_SCHEMA_READY !== "true") return null;
  const [term] = await getDb()`
    SELECT p.site_id AS "siteId",e.valid_until AS "validUntil"
    FROM billing_waffo_pilot_payments p JOIN billing_entitlements e ON e.order_id=p.order_id
    JOIN sites s ON s.id=p.site_id AND s.owner_id=e.owner_id
    WHERE e.owner_id=${ownerId} AND e.state='active' AND NOT e.risk_hold AND e.valid_until>now()
    ORDER BY e.valid_until DESC LIMIT 1
  `;
  return term ?? null;
}

export async function pilotBillingSummary(ownerId: string, settings: WaffoSettings | null) {
  const schemaReady = process.env.BILLING_SCHEMA_READY === "true";
  const eligible = settings ? (await getDb()`SELECT 1 FROM billing_eligible_pilot_accounts WHERE owner_id=${ownerId}`).length > 0 : false;
  return {
    configured: !!settings, mode: settings?.environment === "test" ? "test" : "live",
    plans: [{ id: brandPilot.id, name: brandPilot.name, description, available: eligible, amount: price, currency: "usd" }],
    orders: schemaReady ? await listOrders(ownerId) : [],
  };
}

export function createPilotCheckout(settings: WaffoSettings, provider: PilotProvider) {
  const account = `waffo:${settings.environment}:${settings.storeId}`;
  return async (input: { ownerId: string; email: string; requestId: string }) => {
    if (!isUuid(input.requestId)) throw new BillingError("A valid checkout request ID is required");
    const sql = getDb();
    if (!(await sql`SELECT 1 FROM billing_eligible_pilot_accounts WHERE owner_id=${input.ownerId}`).length) {
      throw new BillingError("Confirm your Brand Pilot scope before purchase", 403);
    }
    await provider.verifyPilotProduct();
    let order: BillingOrder;
    try {
      const rows = await sql`SELECT * FROM reserve_waffo_pilot(${input.ownerId}::uuid,${input.requestId}::uuid,
        ${account},${settings.productId},${price}::bigint)`;
      order = rows[0] as unknown as BillingOrder;
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === "P0403") throw new BillingError("Confirm your Brand Pilot scope before purchase", 403);
      if (code === "23505") throw new BillingError("An existing Brand Pilot order is open", 409);
      throw error;
    }
    if (order.plan_id !== brandPilot.id || order.provider_account_id !== account ||
      order.provider_price_id !== settings.productId || Number(order.amount) !== price ||
      order.currency !== "usd" || order.state !== "created") {
      throw new BillingError("Request ID belongs to a different or closed order", 409);
    }
    let url = order.checkout_url;
    if (url) {
      const [session] = await sql`SELECT checkout_expires_at>now() AS open FROM billing_waffo_pilot_payments WHERE order_id=${order.id}`;
      if (!session?.open) throw new BillingError("This checkout has expired. Contact support to clear the order.", 409);
    } else {
      const checkout = await provider.createCheckout({ orderId: order.id, email: input.email, ownerId: input.ownerId });
      const [saved] = await sql`SELECT save_waffo_pilot_checkout(${order.id}::uuid,${checkout.sessionId},
        ${checkout.url},${checkout.expiresAt}::timestamptz) AS accepted`;
      if (!saved?.accepted) throw new BillingError("This checkout is no longer open", 409);
      url = checkout.url;
    }
    // Buyer sessions are delivered only to the authenticated order owner.
    return { checkoutUrl: await provider.checkoutLink(url, buyerIdentity(input.ownerId)), orderId: order.id };
  };
}

export function pilotCheckout() {
  const settings = pilotCheckoutSettings();
  if (!settings) throw new BillingError("Brand Pilot checkout is unavailable", 503);
  return createPilotCheckout(settings, createWaffoBillingProvider(settings));
}

export async function handlePilotEvent(event: Record<string, unknown>, config: NonNullable<ReturnType<typeof pilotWebhookConfig>>) {
  const eventType = typeof event.eventType === "string" ? event.eventType : "";
  if (!pilotWebhookEvents.includes(eventType)) return { processed: false };
  const data = record(event.data);
  const reference = typeof data.orderMerchantExternalId === "string" ? data.orderMerchantExternalId : "";
  const orderId = reference.startsWith("aics_") ? reference.slice(5) : "";
  if (!isUuid(orderId)) return { processed: false };
  const order = await findOrder("id", orderId);
  if (!order || order.plan_id !== brandPilot.id) return { processed: false };
  const account = `waffo:${config.environment}:${config.storeId}`;
  const metadata = record(data.orderMetadata);
  if (order.provider_account_id !== account || metadata.aicsProduct !== order.provider_price_id ||
    metadata.aicsOwner !== order.owner_id || data.currency !== "USD" || data.paymentStatus !== "succeeded" ||
    (data.merchantProvidedBuyerIdentity != null && data.merchantProvidedBuyerIdentity !== buyerIdentity(order.owner_id))) {
    throw new BillingError("Waffo event does not match this Brand Pilot order", 409);
  }
  const payment = eventType === "order.completed";
  const providerOrder = typeof data.orderId === "string" ? data.orderId : "";
  const paymentId = typeof data.paymentId === "string" ? data.paymentId : "";
  const eventId = typeof event.eventId === "string" ? event.eventId : "";
  const created = timestamp(event.timestamp);
  const paidAt = timestamp(data.paymentTimestamp ?? event.timestamp);
  if (!/^ORD_[a-z0-9]+$/i.test(providerOrder) || !/^PAY_[a-z0-9]+$/i.test(paymentId) ||
    !(payment ? eventId === paymentId : /^REF_[a-z0-9]+$/i.test(eventId)) || !Number.isFinite(created) ||
    (payment && (data.orderStatus !== "completed" || !Number.isFinite(paidAt) || paidAt > Date.now() + 300_000))) {
    throw new BillingError("Invalid Waffo event identity", 400);
  }
  const breakdown = record(payment ? data.listPrice : data.originalPayment);
  const subtotal = money(breakdown.subtotal ?? data.subtotal);
  const total = money(breakdown.total ?? data.total);
  const charged = money(payment ? data.chargedAmount ?? data.amount : data.originalChargedAmount ?? breakdown.total ?? data.total);
  const refund = payment ? null : money(data.refundedAmount ?? data.amount);
  if (subtotal !== Number(order.amount) || !Number.isFinite(total) || total < subtotal || charged !== total ||
    (!payment && (data.refundStatus !== (eventType === "refund.succeeded" ? "succeeded" : "failed") ||
      refund === null || !Number.isFinite(refund) || refund <= 0 || refund > charged))) {
    throw new BillingError("Waffo amount does not match the reserved Brand Pilot price", 409);
  }
  try {
    const [result] = await getDb()`SELECT record_waffo_pilot(${orderId}::uuid,${account},${order.provider_price_id},
      ${providerOrder},${paymentId},${`${account}:${eventType}:${eventId}`},${eventType},${new Date(created).toISOString()}::timestamptz,
      ${payment ? new Date(paidAt).toISOString() : null}::timestamptz,${charged}::bigint,
      ${payment ? null : eventId},${refund}::bigint) AS processed`;
    return { processed: result?.processed === true };
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "P0409" || code === "23505") throw new BillingError("Waffo payment or refund does not match the recorded order", 409);
    throw error;
  }
}
