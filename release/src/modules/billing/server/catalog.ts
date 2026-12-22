export const billingCatalog = [{ id: "brand-support-monthly", name: "品牌客服服务", description: "品牌知识、客服运营与持续改进。服务范围与价格按试点确认。", priceEnv: "STRIPE_BRAND_SUPPORT_MONTHLY_PRICE_ID" }] as const;
export function billingConfiguration() {
  const mode = process.env.BILLING_STRIPE_MODE === "live" ? "live" : "test";
  const ready = process.env.BILLING_ENABLED === "true" && process.env.BILLING_SCHEMA_READY === "true" && !!(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET && process.env.STRIPE_ACCOUNT_ID && process.env.DATABASE_URL && process.env.STRIPE_BRAND_SUPPORT_MONTHLY_PRICE_ID && process.env.NEXT_PUBLIC_APP_URL);
  return { ready, mode, accountId: process.env.STRIPE_ACCOUNT_ID || "" };
}
export function publicBillingCatalog() {
  const config = billingConfiguration();
  return { configured: config.ready, mode: config.mode, plans: billingCatalog.map(plan => ({ id: plan.id, name: plan.name, description: plan.description, available: config.ready })) };
}
