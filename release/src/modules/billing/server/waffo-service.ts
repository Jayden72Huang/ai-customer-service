import { createWaffoBillingProvider, type WaffoSettings } from "@/core/payment/waffo";
import { getAppOrigin } from "@/core/config/app";
import { getDb } from "@/core/database";
import { isUuid } from "@/shared/security/identifiers";
import { BillingError } from "../contracts";
import { billingCatalog } from "./catalog";
import * as repository from "./repository";

type Repo = Pick<typeof repository, "findOrder" | "createOrder" | "saveCheckout" | "listOrders">;
type Provider = ReturnType<typeof createWaffoBillingProvider>;
const events: Record<string, string> = {
  "subscription.payment_succeeded": "payment",
  "subscription.activated": "period",
  "subscription.renewed": "period",
  "subscription.recovered": "period",
  "subscription.canceling": "canceling",
  "subscription.uncanceled": "uncanceled",
  "subscription.canceled": "canceled",
  "refund.succeeded": "refund",
};

export function waffoSettings(env = process.env): WaffoSettings | null {
  const environment = env.WAFFO_ENVIRONMENT;
  if (env.BILLING_ENABLED !== "true" || env.BILLING_SCHEMA_READY !== "true" ||
    env.WAFFO_BILLING_SCHEMA_READY !== "true" || (environment !== "test" && environment !== "prod")) return null;
  const sandbox = env.APP_LOCAL_SANDBOX === "true" && env.NODE_ENV === "development";
  if (environment !== "test" || !sandbox || !env.DATABASE_URL || env.VERCEL_ENV === "production") return null;
  const { WAFFO_MERCHANT_ID: merchantId, WAFFO_PRIVATE_KEY: privateKey, WAFFO_STORE_ID: storeId,
    WAFFO_PRODUCT_MONTHLY: productId, WAFFO_MONTHLY_AMOUNT_CENTS: cents } = env;
  const amount = Number(cents);
  if (!merchantId || !/^MER_[a-z0-9]+$/i.test(merchantId) || !privateKey ||
    !storeId || !/^STO_[a-z0-9]+$/i.test(storeId) || !productId || !/^PROD_[a-z0-9]+$/i.test(productId) ||
    !cents || !/^\d+$/.test(cents) || !Number.isSafeInteger(amount) || amount < 1) return null;
  const url = new URL(environment === "test" ? env.WAFFO_TEST_RETURN_ORIGIN || getAppOrigin() : getAppOrigin());
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  return { environment, merchantId, privateKey, storeId, productId, amount, returnOrigin: url.origin };
}

export function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function money(value: unknown): number {
  if (typeof value !== "string" || !/^\d+(?:\.\d{1,2})?$/.test(value)) return NaN;
  const [whole, fraction = ""] = value.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : NaN;
}

export function timestamp(value: unknown) {
  return typeof value === "string" ? Date.parse(value) : NaN;
}

type EventWrite = {
  orderId: string; account: string; product: string; providerOrder: string; buyer: string;
  key: string; kind: string; created: number; period: number | null; payment: string | null; end: string | null;
};

async function saveEvent(event: EventWrite): Promise<boolean> {
  const result = await getDb()`
    SELECT record_waffo_billing(${event.orderId}::uuid,${event.account},${event.product},${event.providerOrder},
      ${event.buyer},${event.key},${event.kind},${event.created}::bigint,${event.period}::int,
      ${event.payment},${event.end}::timestamptz) AS processed
  `;
  return result[0]?.processed === true;
}

export function createWaffoBillingService(settings: WaffoSettings, provider: Provider, repo: Repo = repository, write = saveEvent) {
  const account = `waffo:${settings.environment}:${settings.storeId}`;
  const buyer = (ownerId: string) => "aics_user_" + ownerId;
  const plan = billingCatalog[0];

  return {
    async checkout(input: { ownerId: string; email: string; planId: string; requestId: string }) {
      if (input.planId !== plan.id || !isUuid(input.requestId)) throw new BillingError("Choose a valid service plan and request ID");
      await provider.verifyProduct();
      let order;
      try {
        order = await repo.createOrder({ ...input, accountId: account, priceId: settings.productId, amount: settings.amount, currency: "usd" });
      } catch {
        throw new BillingError("An order already needs attention. Open billing to continue.", 409);
      }
      if (order.plan_id !== plan.id || order.provider_account_id !== account ||
        order.provider_price_id !== settings.productId || Number(order.amount) !== settings.amount ||
        order.currency !== "usd" || order.state !== "created" || order.provider_subscription_id) {
        throw new BillingError("Request ID belongs to a different checkout or completed order", 409);
      }
      let url = order.checkout_url;
      if (!url) {
        const checkout = await provider.createCheckout({ orderId: order.id, email: input.email });
        await repo.saveCheckout(order.id, checkout.sessionId, checkout.url);
        url = checkout.url;
      }
      return { checkoutUrl: await provider.checkoutLink(url, buyer(input.ownerId)), orderId: order.id };
    },
    async summary(ownerId: string) {
      return {
        configured: true, mode: settings.environment === "test" ? "test" : "live",
        plans: [{ id: plan.id, name: plan.name, description: plan.description, available: true, amount: settings.amount, currency: "usd" }],
        orders: await repo.listOrders(ownerId),
      };
    },
    async portal(ownerId: string, orderId: string) {
      if (!isUuid(orderId)) throw new BillingError("Invalid order");
      const order = await repo.findOrder("id", orderId);
      if (!order || order.owner_id !== ownerId) throw new BillingError("Order not found", 404);
      if (order.provider_account_id !== account || order.provider_customer_id !== buyer(ownerId)) {
        throw new BillingError("Billing account is not ready", 409);
      }
      return { portalUrl: await provider.portal(buyer(ownerId)) };
    },
    async handleEvent(raw: string, signature: string | null) {
      let event: Record<string, unknown>;
      try { event = record(provider.webhook(raw, signature)); }
      catch { throw new BillingError("Invalid Waffo webhook signature", 400); }
      if (event.mode !== settings.environment || event.storeId !== settings.storeId) {
        throw new BillingError("Waffo store or environment mismatch", 400);
      }
      const eventType = typeof event.eventType === "string" ? event.eventType : "";
      const kind = Object.hasOwn(events, eventType) ? events[eventType] : undefined;
      const data = record(event.data);
      const reference = typeof data.orderMerchantExternalId === "string" ? data.orderMerchantExternalId : "";
      const orderId = reference.startsWith("aics_") ? reference.slice(5) : "";
      if (!kind || !isUuid(orderId)) return { processed: false };
      const order = await repo.findOrder("id", orderId);
      if (!order || order.provider_account_id !== account || order.provider_price_id !== record(data.orderMetadata).aicsProduct ||
        data.currency !== "USD" || (data.merchantProvidedBuyerIdentity != null && data.merchantProvidedBuyerIdentity !== buyer(order.owner_id))) {
        throw new BillingError("Waffo event does not match the order", 409);
      }
      const providerOrder = typeof data.orderId === "string" ? data.orderId : "";
      const eventId = typeof event.eventId === "string" ? event.eventId : "";
      const created = timestamp(event.timestamp);
      if (!/^ORD_[a-z0-9]+$/i.test(providerOrder) || !/^[a-z0-9_.:+-]{1,180}$/i.test(eventId) || !Number.isFinite(created)) {
        throw new BillingError("Invalid Waffo event identity", 400);
      }
      const period = typeof data.periodNumber === "number" && Number.isInteger(data.periodNumber) &&
        data.periodNumber > 0 && data.periodNumber <= 2147483647 ? data.periodNumber : null;
      let payment: string | null = null;
      let end: string | null = null;
      if (kind === "payment") {
        const list = record(data.listPrice);
        const subtotal = money(list.subtotal ?? data.subtotal);
        const total = money(list.total ?? data.total);
        const charged = money(data.chargedAmount);
        if (!period || data.paymentStatus !== "succeeded" || data.paymentId !== eventId ||
          !/^PAY_[a-z0-9]+$/i.test(eventId) || subtotal !== Number(order.amount) || total < subtotal || charged !== total) {
          throw new BillingError("Waffo charge does not match the reserved subscription price", 409);
        }
        payment = eventId;
      } else if (kind === "period") {
        const start = timestamp(data.currentPeriodStart);
        const finish = timestamp(data.currentPeriodEnd);
        if (!period || data.billingPeriod !== "monthly" || !Number.isFinite(start) || !Number.isFinite(finish) || finish <= start) {
          throw new BillingError("Waffo billing period is missing or invalid", 409);
        }
        end = new Date(finish).toISOString();
      }
      const key = `${account}:${eventType}:${eventId}${kind === "payment" || kind === "refund" ? "" : ":" + period + ":" + created}`;
      const processed = await write({ orderId, account, product: order.provider_price_id, providerOrder,
        buyer: buyer(order.owner_id), key, kind, created: Math.floor(created / 1000), period, payment, end });
      return { processed };
    },
  };
}

export function waffoBillingService() {
  const settings = waffoSettings();
  if (!settings) throw new BillingError("Waffo billing is not configured", 503);
  return createWaffoBillingService(settings, createWaffoBillingProvider(settings));
}
