import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isPremiumUser } from "@/lib/premium";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const premium = await isPremiumUser(session.user.id);
  if (!premium) {
    return Response.json({ error: "Premium feature" }, { status: 403 });
  }

  const url = new URL(req.url);
  const siteId = url.searchParams.get("site_id");
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit")) || 20));
  const typeFilter = url.searchParams.get("type");

  if (!siteId) {
    return Response.json({ error: "Missing site_id" }, { status: 400 });
  }

  const sql = getDb();

  const check = await sql`SELECT id FROM sites WHERE id = ${siteId} AND owner_id = ${session.user.id}`;
  if (check.length === 0) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  const offset = (page - 1) * limit;

  const events = typeFilter
    ? await sql`
        SELECT * FROM evolution_events
        WHERE site_id = ${siteId} AND event_type = ${typeFilter}
        ORDER BY created_at DESC
        LIMIT ${limit} OFFSET ${offset}
      `
    : await sql`
        SELECT * FROM evolution_events
        WHERE site_id = ${siteId}
        ORDER BY created_at DESC
        LIMIT ${limit} OFFSET ${offset}
      `;

  const countRows = typeFilter
    ? await sql`
        SELECT COUNT(*)::int AS total FROM evolution_events
        WHERE site_id = ${siteId} AND event_type = ${typeFilter}
      `
    : await sql`
        SELECT COUNT(*)::int AS total FROM evolution_events
        WHERE site_id = ${siteId}
      `;

  return Response.json({
    events,
    pagination: {
      page,
      limit,
      total: countRows[0]?.total || 0,
      pages: Math.ceil((countRows[0]?.total as number || 0) / limit),
    },
  });
}
