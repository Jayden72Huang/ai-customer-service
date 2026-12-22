import { getDb } from "@/core/database";
import type { MembershipTier } from "@/shared/contracts/legacy";

export async function getUserMembership(userId: string): Promise<MembershipTier> {
  const sql = getDb();
  if (process.env.BILLING_SCHEMA_READY === "true") {
    const rows = await sql`
      SELECT CASE WHEN EXISTS (
        SELECT 1 FROM billing_orders b WHERE b.owner_id = u.id AND b.provider_subscription_id IS NOT NULL
      ) THEN CASE WHEN EXISTS (
        SELECT 1 FROM billing_entitlements e JOIN billing_orders paid ON paid.id = e.order_id
        WHERE e.owner_id = u.id AND paid.provider_subscription_id IS NOT NULL AND e.state = 'active'
          AND NOT e.risk_hold AND e.valid_until > now()
      ) THEN 'premium' ELSE 'free' END ELSE u.membership END AS membership
      FROM users u WHERE u.id = ${userId}
    `;
    return (rows[0]?.membership as MembershipTier) || "free";
  }
  const rows = await sql`SELECT membership FROM users WHERE id = ${userId}`;
  return (rows[0]?.membership as MembershipTier) || "free";
}

export async function isPremiumUser(userId: string): Promise<boolean> {
  return (await getUserMembership(userId)) === "premium";
}

export async function isPremiumSite(siteId: string): Promise<boolean> {
  const sql = getDb();
  const rows = await sql`
    SELECT u.id FROM users u
    JOIN sites s ON s.owner_id = u.id
    WHERE s.id = ${siteId}
  `;
  return rows.length > 0 && isPremiumUser(rows[0].id as string);
}
