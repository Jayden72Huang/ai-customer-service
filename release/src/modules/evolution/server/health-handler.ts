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

  if (!siteId) {
    return Response.json({ error: "Missing site_id" }, { status: 400 });
  }

  const sql = getDb();

  const check = await sql`SELECT id FROM sites WHERE id = ${siteId} AND owner_id = ${session.user.id}`;
  if (check.length === 0) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  // Latest quality snapshot
  const latest = await sql`
    SELECT * FROM quality_snapshots
    WHERE site_id = ${siteId}
    ORDER BY snapshot_date DESC LIMIT 1
  `;

  // 7-day-ago snapshot for trend
  const weekAgo = await sql`
    SELECT avg_quality_score, resolution_rate FROM quality_snapshots
    WHERE site_id = ${siteId}
      AND snapshot_date <= CURRENT_DATE - 7
    ORDER BY snapshot_date DESC LIMIT 1
  `;

  // Active and decaying knowledge entries
  const entryCounts = await sql`
    SELECT
      COUNT(*) FILTER (WHERE enabled = true)::int AS active,
      COUNT(*) FILTER (WHERE enabled = true AND last_used_at < now() - interval '30 days')::int AS decaying
    FROM knowledge_entries
    WHERE site_id = ${siteId}
  `;

  // Pending suggestions count
  const pendingRows = await sql`
    SELECT COUNT(*)::int AS count FROM learning_suggestions
    WHERE site_id = ${siteId} AND status = 'pending'
  `;

  // Quality snapshots for trend chart (last 30 days)
  const snapshots = await sql`
    SELECT snapshot_date, avg_quality_score, resolution_rate, escalation_count, total_interactions
    FROM quality_snapshots
    WHERE site_id = ${siteId}
      AND snapshot_date > CURRENT_DATE - 30
    ORDER BY snapshot_date ASC
  `;

  const current = latest[0];
  const previous = weekAgo[0];

  let qualityTrend: "improving" | "declining" | "stable" = "stable";
  if (current?.avg_quality_score && previous?.avg_quality_score) {
    const delta = (current.avg_quality_score as number) - (previous.avg_quality_score as number);
    if (delta > 0.03) qualityTrend = "improving";
    else if (delta < -0.03) qualityTrend = "declining";
  }

  return Response.json({
    quality_score: current?.avg_quality_score ?? null,
    quality_trend: qualityTrend,
    resolution_rate: null,
    resolution_measurement: "unmeasured; operator status and no handoff do not verify customer resolution",
    active_entries: entryCounts[0]?.active || 0,
    decaying_entries: entryCounts[0]?.decaying || 0,
    pending_suggestions: pendingRows[0]?.count || 0,
    snapshots: snapshots.map(row=>({...row,resolution_rate:null})),
  });
}
