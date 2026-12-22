import { brandPilot } from "@/surfaces/website/brand-pilot";

export interface BillingPlanSummary {
  id: string; name: string; description: string; available: boolean; amount?: number; currency?: string;
}
export interface BillingOrderSummary {
  id: string; request_id: string; plan_id: string;
  state: "created" | "active" | "suspended" | "ended";
  amount: number | string; currency: string; valid_until: string | null;
  cancel_at_period_end: boolean; risk_hold: boolean; checkout_url: string | null;
  portal_available: boolean; created_at: string;
}
export interface BillingSummary {
  configured: boolean; mode: "test" | "live"; plans: BillingPlanSummary[]; orders: BillingOrderSummary[];
}
/** Stripe amounts use the currency's minor unit, including zero/three-decimal currencies. */
export function formatBillingAmount(amount: number | string, currency: string, locale = "en"): string {
  const value = Number(amount);
  if (!Number.isSafeInteger(value) || value < 0) return "—";
  try {
    const formatter = new Intl.NumberFormat(locale === "zh" ? "zh-CN" : "en-US", { style: "currency", currency: currency.toUpperCase() });
    // ISK and UGX use two-decimal API amounts for Stripe backwards compatibility.
    const digits = ["isk", "ugx"].includes(currency.toLowerCase()) ? 2 : formatter.resolvedOptions().maximumFractionDigits ?? 2;
    return formatter.format(value / 10 ** digits);
  } catch { return "—"; }
}
export function billingDestination(value: string | null, kind: "checkout" | "portal", provider?: "stripe" | "waffo"): string | null {
  try {
    const url = new URL(value || "");
    if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
    const stripe = url.hostname === (kind === "checkout" ? "checkout.stripe.com" : "billing.stripe.com");
    const waffo = kind === "checkout"
      ? ["checkout.waffo.ai", "pancake.waffo.ai"].includes(url.hostname) && url.pathname.includes("/checkout/")
      : url.hostname === "pancake.waffo.ai" && url.pathname.startsWith("/consumer/portal/store/");
    return ((provider !== "waffo" && stripe) || (provider !== "stripe" && waffo)) ? url.href : null;
  } catch { return null; }
}
export function blocksNewCheckout(order: BillingOrderSummary): boolean {
  if (order.state === "ended") return false;
  return !(order.plan_id === brandPilot.id && order.state === "active" &&
    order.valid_until && Date.parse(order.valid_until) <= Date.now());
}

export function canStartPlan(summary: BillingSummary, planId: string): boolean {
  return summary.configured && summary.plans.some(plan => plan.id === planId && plan.available && plan.amount !== undefined && !!plan.currency)
    && !summary.orders.some(order => order.plan_id === planId && blocksNewCheckout(order));
}
