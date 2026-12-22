import { sameApplicationOrigin } from "@/shared/security/origin";
import { auth } from "@/core/auth/server";
import { StripeBillingProvider } from "@/core/payment/stripe";
import { BillingError } from "../contracts";
import { billingConfiguration } from "./catalog";
import { billingService } from "./service";
import { record, waffoBillingService, waffoSettings } from "./waffo-service";
import { findOrder } from "./repository";
import { isUuid } from "@/shared/security/identifiers";
import { verifyWebhook } from "@waffo/pancake-ts";
import { brandPilot } from "@/surfaces/website/brand-pilot";
import { handlePilotEvent, pilotBillingSummary, pilotCheckout, pilotCheckoutSettings, pilotWebhookConfig } from "./waffo-pilot";

function checkoutService() {
  return process.env.BILLING_PROVIDER === "waffo" ? waffoBillingService() : billingService();
}

function errorResponse(error: unknown) { return Response.json({ error: error instanceof BillingError ? error.message : "Billing service could not complete the request. Please try again." }, { status: error instanceof BillingError ? error.status : 503 }); }
function checkOrigin(request: Request) {
  if (!sameApplicationOrigin(request)) throw new BillingError("Invalid request origin", 403);
}
export async function summaryGET() {
  try {
    const session = await auth();
    if (!session?.user?.id) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const pilot = pilotCheckoutSettings();
    if (!pilot && process.env.BILLING_PROVIDER === "waffo" && waffoSettings()) {
      return Response.json(await waffoBillingService().summary(session.user.id), { headers: { "Cache-Control": "no-store" } });
    }
    if (process.env.BILLING_PROVIDER !== "waffo" && billingConfiguration().ready) {
      return Response.json(await billingService().summary(session.user.id), { headers: { "Cache-Control": "no-store" } });
    }
    return Response.json(await pilotBillingSummary(session.user.id, pilot), { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return errorResponse(error); }
}
export async function checkoutPOST(request: Request) {
  try {
    checkOrigin(request);
    const session = await auth();
    if (!session?.user?.id || !session.user.email) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const body = await request.json().catch(() => ({}));
    if (typeof body?.planId !== "string") throw new BillingError("Choose a service plan");
    const requestId = request.headers.get("idempotency-key") || "";
    if (body.planId === brandPilot.id) {
      if (!sameApplicationOrigin(request, true)) throw new BillingError("Invalid request origin", 403);
      const result = await pilotCheckout()({ ownerId: session.user.id, email: session.user.email, requestId });
      return Response.json(result, { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
    }
    return Response.json(await checkoutService().checkout({ ownerId: session.user.id, email: session.user.email, planId: body.planId, requestId }), { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return errorResponse(error); }
}
export async function portalPOST(request: Request) {
  try {
    checkOrigin(request);
    const session = await auth();
    if (!session?.user?.id) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const body = await request.json().catch(() => ({}));
    if (!isUuid(body?.orderId)) throw new BillingError("Choose an order");
    if (process.env.BILLING_SCHEMA_READY !== "true") throw new BillingError("Billing is not configured", 503);
    const order = await findOrder("id", body.orderId);
    if (!order || order.owner_id !== session.user.id) throw new BillingError("Order not found", 404);
    if (order.plan_id === brandPilot.id) throw new BillingError("Brand Pilot orders are one-time purchases", 409);
    const service = order.provider_account_id.startsWith("waffo:") ? waffoBillingService() : billingService();
    return Response.json(await service.portal(session.user.id, body.orderId), { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  } catch (error) { return errorResponse(error); }
}
export async function webhookPOST(request: Request) {
  try {
    if (!billingConfiguration().ready) throw new BillingError("Billing webhook is not configured", 503);
    const signature = request.headers.get("stripe-signature");
    if (!signature) throw new BillingError("Missing webhook signature", 400);
    const raw = await request.text();
    if (Buffer.byteLength(raw) > 1024 * 1024) throw new BillingError("Webhook payload too large", 413);
    const provider = new StripeBillingProvider();
    let event;
    try { event = provider.verifyEvent(raw, signature, process.env.STRIPE_WEBHOOK_SECRET || ""); }
    catch { throw new BillingError("Invalid webhook signature", 400); }
    return Response.json(await billingService().handleEvent(event));
  } catch (error) { return errorResponse(error); }
}

export async function waffoWebhookPOST(request: Request) {
  try {
    const pilot = pilotWebhookConfig();
    const monthly = waffoSettings();
    const configuration = pilot ?? monthly;
    if (!configuration) throw new BillingError("Waffo billing webhook is not configured", 503);
    const signature = request.headers.get("x-waffo-signature");
    if (!signature) throw new BillingError("Missing Waffo webhook signature");
    if (Number(request.headers.get("content-length")) > 1024 * 1024) throw new BillingError("Webhook payload too large", 413);
    const raw = await request.text();
    if (Buffer.byteLength(raw) > 1024 * 1024) throw new BillingError("Webhook payload too large", 413);
    const headers = { "Cache-Control": "no-store" };
    let event: Record<string, unknown>;
    try { event = record(verifyWebhook(raw, signature, { environment: configuration.environment })); }
    catch { throw new BillingError("Invalid Waffo webhook signature", 400); }
    if (event.storeId !== configuration.storeId || event.mode !== configuration.environment) {
      throw new BillingError("Waffo store or environment mismatch", 400);
    }
    const metadata = record(record(event.data).orderMetadata);
    if (event.eventType === "order.completed" || Object.hasOwn(metadata, "aicsOwner")) {
      if (!pilot) throw new BillingError("Brand Pilot webhook is not configured", 503);
      return Response.json(await handlePilotEvent(event, pilot), { headers });
    }
    return Response.json(monthly ? await waffoBillingService().handleEvent(raw, signature) : { processed: false }, { headers });
  } catch (error) { return errorResponse(error); }
}
