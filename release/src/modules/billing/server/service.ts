import type Stripe from "stripe";
import { getAppOrigin } from "@/core/config/app";
import { StripeBillingProvider } from "@/core/payment/stripe";
import { BillingError, subscriptionTransition, validateCheckout, type BillingOrder, type BillingTransition } from "../contracts";
import { billingCatalog, billingConfiguration } from "./catalog";
import * as repository from "./repository";

type Repository = Pick<typeof repository, "findOrder" | "createOrder" | "saveCheckout" | "commitTransition" | "ordersForCustomer" | "listOrders">;
type Provider = Pick<StripeBillingProvider, "verifyAccount" | "price" | "createCheckout" | "checkout" | "subscription" | "checkoutForSubscription" | "invoiceSubscription" | "chargeCustomer" | "portal">;
type Config = ReturnType<typeof billingConfiguration>;

export function createBillingService({ provider, repo, config, origin }: { provider: Provider; repo: Repository; config: Config; origin: string }) {
  async function ready() {
    if (!config.ready) throw new BillingError("Payment is not configured. No payment has been taken.", 503);
    await provider.verifyAccount(config.accountId);
  }
  async function orderForSubscription(subscriptionId: string): Promise<BillingOrder | null> {
    const linked = await repo.findOrder("subscription", subscriptionId);
    if (linked) return linked;
    const sessionId = await provider.checkoutForSubscription(subscriptionId);
    if (!sessionId) return null;
    const order = await repo.findOrder("session", sessionId);
    if (order) return order;
    const checkout = await provider.checkout(sessionId);
    await checkPendingOrder(checkout.clientReferenceId);
    return null;
  }
  async function checkPendingOrder(reference: string | null) {
    if (!reference || !/^[0-9a-f-]{36}$/i.test(reference)) return;
    const pending = await repo.findOrder("id", reference);
    if (pending?.provider_account_id === config.accountId) throw new BillingError("Checkout order is not ready; retry delivery", 503);
  }
  async function applySubscription(order: BillingOrder, subscriptionId: string, event: { id: string; type: string; created: number }) {
    if (order.provider_account_id !== config.accountId) throw new BillingError("Payment account mismatch", 409);
    const state = await provider.subscription(subscriptionId);
    return repo.commitTransition(subscriptionTransition(order, state, event));
  }
  return {
    async checkout(input: { ownerId: string; email: string; planId: string; requestId: string }) {
      await ready();
      const plan = billingCatalog.find(item => item.id === input.planId);
      if (!plan) throw new BillingError("Unknown service plan");
      if (!/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(input.requestId)) throw new BillingError("A valid request id is required");
      const priceId = process.env[plan.priceEnv];
      if (!priceId) throw new BillingError("Service price is not configured", 503);
      const price = await provider.price(priceId);
      let order: BillingOrder;
      try { order = await repo.createOrder({ ...input, accountId: config.accountId, priceId: price.id, amount: price.amount, currency: price.currency }); }
      catch { throw new BillingError("An order already needs attention. Open billing to continue.", 409); }
      if (order.plan_id !== input.planId || order.provider_price_id !== price.id || order.provider_account_id !== config.accountId || Number(order.amount) !== price.amount || order.currency !== price.currency) throw new BillingError("Request id belongs to a different checkout", 409);
      if (order.state !== "created") throw new BillingError("This order cannot open a new checkout", 409);
      if (order.checkout_url) return { checkoutUrl: order.checkout_url, orderId: order.id };
      const checkout = await provider.createCheckout({ orderId: order.id, ownerId: input.ownerId, email: input.email, priceId: price.id, origin, requestId: input.requestId });
      await repo.saveCheckout(order.id, checkout.sessionId, checkout.url);
      return { checkoutUrl: checkout.url, orderId: order.id };
    },
    async summary(ownerId: string) {
      if (!config.ready) return { configured: false, mode: config.mode, orders: [], plans: billingCatalog.map(p => ({ id: p.id, name: p.name, description: p.description, available: false })) };
      await ready();
      const plans = await Promise.all(billingCatalog.map(async plan => {
        const price = await provider.price(process.env[plan.priceEnv] || "");
        return { id: plan.id, name: plan.name, description: plan.description, available: true, amount: price.amount, currency: price.currency };
      }));
      return { configured: true, mode: config.mode, plans, orders: await repo.listOrders(ownerId) };
    },
    async portal(ownerId: string, orderId: string) {
      await ready();
      if (!/^[0-9a-f-]{36}$/i.test(orderId)) throw new BillingError("Invalid order");
      const order = await repo.findOrder("id", orderId);
      if (!order || order.owner_id !== ownerId) throw new BillingError("Order not found", 404);
      if (order.provider_account_id !== config.accountId || !order.provider_customer_id) throw new BillingError("Billing account is not ready", 409);
      return { portalUrl: await provider.portal(order.provider_customer_id, origin) };
    },
    async handleEvent(event: Stripe.Event) {
      await ready();
      if (event.livemode !== (config.mode === "live") || (event.account && event.account !== config.accountId)) throw new BillingError("Webhook environment mismatch", 400);
      const resource = event.data.object as unknown as Record<string, unknown>;
      if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
        const sessionId = String(resource.id || "");
        const order = await repo.findOrder("session", sessionId);
        const checkout = await provider.checkout(sessionId);
        if (!order) {
          await checkPendingOrder(checkout.clientReferenceId);
          return { processed: false, reason: "unrelated_checkout" };
        }
        validateCheckout(order, checkout);
        if (checkout.paymentStatus !== "paid") return { processed: false, reason: "payment_pending" };
        return { processed: await applySubscription(order, checkout.subscriptionId, event) };
      }
      if (event.type.startsWith("customer.subscription.") || event.type === "invoice.paid" || event.type === "invoice.payment_failed") {
        const subscriptionId = event.type.startsWith("customer.subscription.") ? String(resource.id || "") : await provider.invoiceSubscription(String(resource.id || ""));
        if (!subscriptionId) return { processed: false, reason: "unrelated_invoice" };
        const order = await orderForSubscription(subscriptionId);
        if (!order) return { processed: false, reason: "unrelated_subscription" };
        return { processed: await applySubscription(order, subscriptionId, event) };
      }
      if (["charge.refunded", "charge.dispute.created", "radar.early_fraud_warning.created"].includes(event.type)) {
        const chargeId = event.type === "charge.refunded" ? String(resource.id || "") : typeof resource.charge === "string" ? resource.charge : "";
        if (!chargeId) throw new BillingError("Risk event has no charge reference", 400);
        const customerId = await provider.chargeCustomer(chargeId);
        if (!customerId) return { processed: false, reason: "unrelated_charge" };
        // Deliberately conservative: hold this provider customer's mapped service pending review.
        const orders = await repo.ordersForCustomer(customerId);
        let processed = false;
        for (const order of orders) {
          if (order.provider_account_id !== config.accountId || !order.provider_subscription_id) continue;
          const transition: BillingTransition = { eventId: event.id, eventType: event.type, created: event.created, orderId: order.id, subscriptionId: order.provider_subscription_id, customerId, state: "suspended", validUntil: null, riskHold: true, cancelAtPeriodEnd: false };
          processed = await repo.commitTransition(transition) || processed;
        }
        return { processed };
      }
      if (["checkout.session.expired", "checkout.session.async_payment_failed"].includes(event.type)) {
        const order = await repo.findOrder("session", String(resource.id || ""));
        if (!order) return { processed: false, reason: "unrelated_checkout" };
        if (order.provider_subscription_id) return { processed: await applySubscription(order, order.provider_subscription_id, event) };
        return { processed: await repo.commitTransition({ eventId: event.id, eventType: event.type, created: event.created, orderId: order.id, subscriptionId: "", customerId: "", state: "ended", validUntil: null, riskHold: false, cancelAtPeriodEnd: false }) };
      }
      return { processed: false, reason: "ignored_event" };
    },
  };
}

export function billingService() {
  const config = billingConfiguration();
  if (!config.ready) throw new BillingError("Payment is not configured. No payment has been taken.", 503);
  return createBillingService({ provider: new StripeBillingProvider(), repo: repository, config, origin: getAppOrigin() });
}
