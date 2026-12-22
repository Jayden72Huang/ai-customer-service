import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getUserMembership } from "./entitlements";
import { activeBrandPilot } from "./waffo-pilot";

// GET — get current user's membership
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sql = getDb();
  const rows = await sql`SELECT membership, membership_updated_at FROM users WHERE id = ${session.user.id}`;

  return Response.json({
    membership: await getUserMembership(session.user.id),
    brandPilot: await activeBrandPilot(session.user.id),
    updated_at: rows[0]?.membership_updated_at || null,
  });
}

// POST — self-service downgrade only; paid upgrades require verified provisioning
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { action } = await req.json();

  // Membership is not payment evidence. Enable upgrades only after a verified
  // payment integration or an explicitly reviewed pilot provisioning process.
  if (action === "upgrade") {
    return Response.json(
      { error: "Use billing checkout to subscribe. This request cannot grant paid access." },
      { status: 403 }
    );
  }

  const sql = getDb();

  if (action === "downgrade") {
    if (process.env.BILLING_SCHEMA_READY === "true") {
      const managed = await sql`SELECT id FROM billing_orders WHERE owner_id = ${session.user.id} AND provider_subscription_id IS NOT NULL LIMIT 1`;
      if (managed.length) return Response.json({ error: "Manage or cancel your subscription from billing. This request does not cancel recurring payments." }, { status: 409 });
    }
    await sql`
      UPDATE users SET membership = 'free', membership_updated_at = now()
      WHERE id = ${session.user.id}
    `;
    return Response.json({ success: true, membership: "free" });
  }

  return Response.json({ error: "Invalid action" }, { status: 400 });
}
