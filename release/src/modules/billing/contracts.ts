export class BillingError extends Error {
  constructor(message: string, readonly status = 400) { super(message); this.name = "BillingError"; }
}
export interface BillingOrder {
  id: string; owner_id: string; plan_id: string; provider_account_id: string;
  provider_price_id: string; provider_session_id: string | null;
  provider_subscription_id: string | null; provider_customer_id: string | null;
  amount: number; currency: string; state: string; checkout_url: string | null;
}
import type { CheckoutState, SubscriptionState } from "@/core/payment/contracts";
export type { CheckoutState, SubscriptionState } from "@/core/payment/contracts";
export interface BillingTransition {
  eventId: string; eventType: string; created: number; orderId: string;
  subscriptionId: string; customerId: string; state: "active" | "suspended" | "ended";
  validUntil: string | null; riskHold: boolean; cancelAtPeriodEnd: boolean;
}

/** Prices and ownership come from persisted orders and retrieved provider resources. */
export function validateCheckout(order: BillingOrder, session: CheckoutState): void {
  if (session.id !== order.provider_session_id || session.clientReferenceId !== order.id || session.priceId !== order.provider_price_id || session.quantity !== 1 || session.amount !== Number(order.amount) || session.currency !== order.currency || !session.customerId || !session.subscriptionId) throw new BillingError("Payment details do not match the order", 409);
}
export function subscriptionTransition(order: BillingOrder, state: SubscriptionState, event: { id: string; type: string; created: number }, now = Date.now()): BillingTransition {
  if ((order.provider_subscription_id && order.provider_subscription_id !== state.id) || (order.provider_customer_id && order.provider_customer_id !== state.customerId) || state.priceId !== order.provider_price_id || state.quantity !== 1 || state.amount !== Number(order.amount) || state.currency !== order.currency) throw new BillingError("Subscription details do not match the order", 409);
  const active = state.status === "active" && state.latestInvoicePaid && state.currentPeriodEnd * 1000 > now;
  return { eventId: event.id, eventType: event.type, created: event.created, orderId: order.id, subscriptionId: state.id, customerId: state.customerId, state: active ? "active" : ["canceled", "incomplete_expired"].includes(state.status) ? "ended" : "suspended", validUntil: state.currentPeriodEnd > 0 ? new Date(state.currentPeriodEnd * 1000).toISOString() : null, riskHold: false, cancelAtPeriodEnd: state.cancelAtPeriodEnd };
}
