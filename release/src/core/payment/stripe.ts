import Stripe from "stripe";
import { createHash } from "node:crypto";
import type { CheckoutState, SubscriptionState } from "./contracts";

function idOf(value: string | { id: string } | null | undefined): string { return typeof value === "string" ? value : value?.id || ""; }
export class StripeBillingProvider {
  readonly client: Stripe;
  constructor(secret = process.env.STRIPE_SECRET_KEY || "") {
    if (!secret) throw new Error("Payment provider is not configured");
    const mode = process.env.BILLING_STRIPE_MODE === "live" ? "live" : "test";
    if (!secret.startsWith(`rk_${mode}_`) && !secret.startsWith(`sk_${mode}_`)) throw new Error("Payment credentials do not match the selected environment");
    this.client = new Stripe(secret, { maxNetworkRetries: 2, timeout: 15000 });
  }
  async verifyAccount(expected: string) {
    const account = await this.client.accounts.retrieve(null);
    if (account.id !== expected) throw new Error("Payment account mismatch");
  }
  async price(priceId: string) {
    const price = await this.client.prices.retrieve(priceId);
    if (!price.active || !Number.isSafeInteger(price.unit_amount) || !price.unit_amount || price.unit_amount < 1 || price.recurring?.interval !== "month" || price.recurring.interval_count !== 1 || price.billing_scheme !== "per_unit") throw new Error("A fixed monthly price is required");
    return { id: price.id, amount: price.unit_amount, currency: price.currency };
  }
  async createCheckout(input: { orderId: string; ownerId: string; email: string; priceId: string; origin: string; requestId: string }) {
    const suffix = [...createHash("sha256").update(input.orderId).digest().subarray(0, 8)].map(n => String.fromCharCode(97 + n % 26)).join("");
    // The API supports this tag; the 23.1 generated Node declarations omit it.
    const params: Stripe.Checkout.SessionCreateParams & { integration_identifier: string } = {
      mode: "subscription", client_reference_id: input.orderId,
      adaptive_pricing: { enabled: false },
      line_items: [{ price: input.priceId, quantity: 1 }],
      customer_email: input.email,
      metadata: { order_id: input.orderId },
      subscription_data: { metadata: { order_id: input.orderId } },
      success_url: `${input.origin}/dashboard/upgrade?checkout=returned`,
      cancel_url: `${input.origin}/dashboard/upgrade?checkout=cancelled`,
      integration_identifier: `replynth_hosted_${suffix}`,
    };
    const session = await this.client.checkout.sessions.create(params, { idempotencyKey: `checkout:${input.orderId}:${input.requestId}` });
    if (!session.url || new URL(session.url).hostname !== "checkout.stripe.com") throw new Error("Invalid checkout destination");
    return { sessionId: session.id, url: session.url };
  }
  verifyEvent(raw: string, signature: string, secret: string): Stripe.Event { return this.client.webhooks.constructEvent(raw, signature, secret); }
  async checkout(sessionId: string): Promise<CheckoutState> {
    const session = await this.client.checkout.sessions.retrieve(sessionId, { expand: ["line_items"] });
    const lines = session.line_items?.data || [];
    return { id: session.id, clientReferenceId: session.client_reference_id, customerId: idOf(session.customer), subscriptionId: idOf(session.subscription), priceId: lines.length === 1 ? lines[0].price?.id || "" : "", quantity: lines[0]?.quantity || 0, amount: session.amount_total || 0, currency: session.currency || "", paymentStatus: session.payment_status };
  }
  async subscription(id: string): Promise<SubscriptionState> {
    const subscription = await this.client.subscriptions.retrieve(id, { expand: ["latest_invoice"] });
    const items = subscription.items.data;
    const item = items[0];
    const invoice = subscription.latest_invoice;
    return { id: subscription.id, customerId: idOf(subscription.customer), priceId: items.length === 1 ? item?.price.id || "" : "", quantity: item?.quantity || 0, amount: item?.price.unit_amount || 0, currency: item?.price.currency || "", status: subscription.status, currentPeriodEnd: item?.current_period_end || 0, latestInvoicePaid: typeof invoice === "object" && invoice !== null && invoice.status === "paid", cancelAtPeriodEnd: subscription.cancel_at_period_end };
  }
  async checkoutForSubscription(subscriptionId: string): Promise<string | null> {
    const sessions = await this.client.checkout.sessions.list({ subscription: subscriptionId, limit: 1 });
    return sessions.data[0]?.id || null;
  }
  async invoiceSubscription(invoiceId: string): Promise<string> {
    const invoice = await this.client.invoices.retrieve(invoiceId);
    return idOf(invoice.parent?.subscription_details?.subscription);
  }
  async chargeCustomer(chargeId: string): Promise<string> { return idOf((await this.client.charges.retrieve(chargeId)).customer); }
  async portal(customerId: string, origin: string) {
    const session = await this.client.billingPortal.sessions.create({ customer: customerId, return_url: `${origin}/dashboard/upgrade` });
    if (new URL(session.url).hostname !== "billing.stripe.com") throw new Error("Invalid billing portal destination");
    return session.url;
  }
}
