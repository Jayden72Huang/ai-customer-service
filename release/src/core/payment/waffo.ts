import { createPrivateKey } from "node:crypto";
import { TaxCategory, WaffoPancake, verifyWebhook } from "@waffo/pancake-ts";
import { billingDestination } from "@/modules/billing/presentation";

export interface WaffoSettings {
  environment: "test" | "prod";
  merchantId: string;
  privateKey: string;
  storeId: string;
  productId: string;
  amount: number;
  returnOrigin: string;
  kind?: "pilot";
}

export const pilotWebhookEvents = ["order.completed", "refund.succeeded", "refund.failed"];

export function createWaffoBillingProvider(settings: WaffoSettings, fetcher?: typeof fetch) {
  const key = createPrivateKey(settings.privateKey.replace(/\\n/g, "\n"));
  if (key.asymmetricKeyType !== "rsa") throw new Error("Waffo billing requires an RSA key");
  const client = new WaffoPancake({
    merchantId: settings.merchantId,
    privateKey: key.export({ type: "pkcs8", format: "pem" }).toString(),
    environment: settings.environment,
    fetch: (input, init) => (fetcher ?? fetch)(input, { ...init, signal: AbortSignal.timeout(15_000) }),
  });

  return {
    async verifyPilotProduct() {
      type Price = { currency: string; priceInfo: { amount: string; taxCategory: string } };
      type Store = {
        id: string; prodEnabled: boolean;
        onetimeProducts: { id: string; status: string; prices: Price[] }[];
        storeWebhooks: { testMode: boolean; channel: string; url: string; events: string[] }[];
      };
      const result = await client.graphql.query<{ store: Store | null }>({
        query: `query($storeId: String!) { store(id: $storeId) {
          id prodEnabled storeWebhooks { testMode channel url events }
          onetimeProducts { id status prices { currency priceInfo { amount taxCategory } } }
        } }`,
        variables: { storeId: settings.storeId },
      });
      const store = result.data?.store;
      const endpoint = new URL("/api/billing/waffo/webhook", settings.returnOrigin).href;
      const liveReady = store?.prodEnabled === true && store.storeWebhooks?.some(hook =>
        !hook.testMode && hook.channel === "http" && hook.url === endpoint &&
        pilotWebhookEvents.every(event => hook.events?.includes(event)));
      const product = store?.onetimeProducts?.find(item => item.id === settings.productId && item.status === "active");
      const amount = product?.prices?.length === 1 ? product.prices[0] : null;
      if (result.errors?.length || store?.id !== settings.storeId ||
        (settings.environment === "prod" && !liveReady) || amount?.currency !== "USD" ||
        amount.priceInfo.taxCategory !== TaxCategory.SaaS || Number(amount.priceInfo.amount) !== settings.amount / 100) {
        throw new Error("Waffo store, webhook or one-time product could not be verified");
      }
    },
    async verifyProduct() {
      type Store = { id: string; prodEnabled: boolean;
        storeWebhooks: { testMode: boolean; channel: string; url: string; events: string[] }[];
        subscriptionProducts: { id: string; status: string; billingPeriod: string }[] };
      const result = await client.graphql.query<{ store: Store | null }>({
        query: `query($storeId: String!) { store(id: $storeId) {
          id prodEnabled storeWebhooks { testMode channel url events }
          subscriptionProducts { id status billingPeriod }
        } }`,
        variables: { storeId: settings.storeId },
      });
      const store = result.data?.store;
      const test = settings.environment === "test";
      const keyEnvironmentMatches = (test && store?.prodEnabled === false) ||
        (Boolean(store?.storeWebhooks?.length) && store?.storeWebhooks.every(hook => hook.testMode === test));
      const events = ["subscription.payment_succeeded", "subscription.activated", "subscription.renewed",
        "subscription.recovered", "subscription.canceling", "subscription.uncanceled", "subscription.canceled", "refund.succeeded"];
      const webhookUrl = new URL("/api/billing/waffo/webhook", settings.returnOrigin).href;
      const productionReady = test || (store?.prodEnabled === true &&
        store.storeWebhooks?.some(hook => hook.channel === "http" && hook.url === webhookUrl &&
          Array.isArray(hook.events) && events.every(event => hook.events.includes(event))));
      if (result.errors?.length || store?.id !== settings.storeId || !productionReady ||
        !keyEnvironmentMatches || !store.subscriptionProducts?.some(product => product.id === settings.productId &&
          product.status === "active" && product.billingPeriod === "monthly")) {
        throw new Error("Waffo store, API-key environment or monthly product could not be verified");
      }
    },
    async createCheckout(input: { orderId: string; email: string; ownerId?: string }) {
      const pilot = settings.kind === "pilot";
      const result = await client.checkout.createSession({
        currency: "USD",
        productId: settings.productId,
        priceSnapshot: { amount: (settings.amount / 100).toFixed(2), taxCategory: TaxCategory.SaaS },
        ...(pilot ? { expiresInSeconds: 3600, includePaymentMethods: ["card"] } : { withTrial: false }),
        allowPromotionCodes: false,
        buyerEmail: input.email,
        successUrl: new URL("/dashboard/upgrade?checkout=returned", settings.returnOrigin).href,
        orderMerchantExternalId: "aics_" + input.orderId,
        metadata: { aicsProduct: settings.productId, ...(input.ownerId ? { aicsOwner: input.ownerId } : {}) },
      }, { idempotencyKey: "aics_checkout_" + input.orderId });
      const checkoutUrl = billingDestination(result.checkoutUrl, "checkout", "waffo");
      if (!checkoutUrl || !/^cs_[a-z0-9_-]+$/i.test(result.sessionId) || new URL(checkoutUrl).hash ||
        (pilot && !Number.isFinite(Date.parse(result.expiresAt)))) {
        throw new Error("Invalid Waffo checkout response");
      }
      return { sessionId: result.sessionId, url: checkoutUrl, expiresAt: result.expiresAt };
    },
    async checkoutLink(storedUrl: string, buyerIdentity: string) {
      const safe = billingDestination(storedUrl, "checkout", "waffo");
      if (!safe) throw new Error("Invalid stored Waffo checkout");
      const url = new URL(safe);
      const { token } = await client.auth.issueSessionToken({ productId: settings.productId, buyerIdentity });
      if (!token) throw new Error("Waffo did not issue a session");
      if (settings.environment === "test") url.searchParams.set("test", "true");
      url.hash = new URLSearchParams({ token }).toString();
      return url.href;
    },
    async portal(buyerIdentity: string) {
      const result = await client.auth.createCustomerPortalLink({ storeId: settings.storeId, buyerIdentity });
      const url = billingDestination(result.portalUrl, "portal", "waffo");
      if (!url || !new URL(url).pathname.startsWith("/consumer/portal/store/" + settings.storeId)) {
        throw new Error("Invalid Waffo customer portal");
      }
      return url;
    },
    webhook(raw: string, signature: string | null) {
      return verifyWebhook<unknown>(raw, signature, { environment: settings.environment });
    },
  };
}
