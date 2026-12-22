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
  const eventId = url.searchParams.get("event_id");

  if (!siteId) {
    return Response.json({ error: "Missing site_id" }, { status: 400 });
  }

  const sql = getDb();

  const check = await sql`SELECT id FROM sites WHERE id = ${siteId} AND owner_id = ${session.user.id}`;
  if (check.length === 0) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  // Find the evolution event to compare around
  let eventDate: Date;
  if (eventId) {
    const events = await sql`
      SELECT created_at FROM evolution_events WHERE id = ${eventId} AND site_id = ${siteId}
    `;
    if (events.length === 0) {
      return Response.json({ error: "Event not found" }, { status: 404 });
    }
    eventDate = new Date(events[0].created_at as string);
  } else {
    const events = await sql`
      SELECT created_at FROM evolution_events
      WHERE site_id = ${siteId} AND event_type IN ('knowledge_evolved', 'qa_added')
      ORDER BY created_at DESC LIMIT 1
    `;
    if (events.length === 0) {
      return Response.json({
        before: null, after: null, delta: null,
        message: "No evolution events found",
      });
    }
    eventDate = new Date(events[0].created_at as string);
  }

  const eventTs = eventDate.toISOString();

  // 7 days before the event
  const before = await sql`
    SELECT
      AVG(quality_score)::real AS avg_score,
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE was_escalated)::int AS escalated
    FROM interaction_logs
    WHERE site_id = ${siteId}
      AND quality_score IS NOT NULL
      AND created_at < ${eventTs}::timestamptz
      AND created_at > ${eventTs}::timestamptz - interval '7 days'
  `;

  // 7 days after the event
  const after = await sql`
    SELECT
      AVG(quality_score)::real AS avg_score,
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE was_escalated)::int AS escalated
    FROM interaction_logs
    WHERE site_id = ${siteId}
      AND quality_score IS NOT NULL
      AND created_at >= ${eventTs}::timestamptz
      AND created_at < ${eventTs}::timestamptz + interval '7 days'
  `;

  const b = before[0];
  const a = after[0];

  const bRate = (b.total as number) > 0 ? (b.escalated as number) / (b.total as number) : 0;
  const aRate = (a.total as number) > 0 ? (a.escalated as number) / (a.total as number) : 0;

  return Response.json({
    event_date: eventTs,
    before: {
      avg_score: b.avg_score ?? null,
      escalation_rate: Number(bRate.toFixed(3)),
      count: b.total,
    },
    after: {
      avg_score: a.avg_score ?? null,
      escalation_rate: Number(aRate.toFixed(3)),
      count: a.total,
    },
    delta: {
      avg_score: b.avg_score && a.avg_score
        ? Number(((a.avg_score as number) - (b.avg_score as number)).toFixed(3))
        : null,
      escalation_rate: Number((aRate - bRate).toFixed(3)),
    },
  });
}
