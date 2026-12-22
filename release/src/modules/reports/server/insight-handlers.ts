import { sameApplicationOrigin } from "@/shared/security/origin";
import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isReportId } from "../contracts";
import { reviewSuggestion } from "./suggestion-review";

// GET — fetch learning suggestions and stats
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const siteId = url.searchParams.get("site_id");

  if (!isReportId(siteId)) {
    return Response.json({ error: "Missing site_id" }, { status: 400 });
  }

  const sql = getDb();

  // Verify ownership
  const check = await sql`SELECT id FROM sites WHERE id = ${siteId} AND owner_id = ${session.user.id}`;
  if (check.length === 0) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  // Pending suggestions (with optional type filter)
  const typeFilter = url.searchParams.get("type");
  const suggestions = typeFilter
    ? await sql`
        SELECT * FROM learning_suggestions
        WHERE site_id = ${siteId} AND status = 'pending' AND suggestion_type = ${typeFilter}
        ORDER BY priority DESC, frequency DESC LIMIT 50
      `
    : await sql`
        SELECT * FROM learning_suggestions
        WHERE site_id = ${siteId} AND status = 'pending'
        ORDER BY priority DESC, frequency DESC LIMIT 50
      `;

  // Stats
  const totalConv = await sql`SELECT COUNT(*)::int AS count FROM conversations WHERE site_id = ${siteId}`;
  const escalatedConv = await sql`SELECT COUNT(*)::int AS count FROM conversations WHERE site_id = ${siteId} AND needs_human = true`;
  const totalMsg = await sql`SELECT COUNT(*)::int AS count FROM interaction_logs WHERE site_id = ${siteId}`;

  const total = totalConv[0]?.count || 0;
  const escalated = escalatedConv[0]?.count || 0;

  // Category breakdown
  const categories = await sql`
    SELECT classification->>'category' AS category, COUNT(*)::int AS count
    FROM interaction_logs
    WHERE site_id = ${siteId} AND classification IS NOT NULL
    GROUP BY classification->>'category'
  `;

  const categoryBreakdown: Record<string, number> = {};
  categories.forEach((row) => {
    if (row.category) categoryBreakdown[row.category as string] = row.count as number;
  });

  return Response.json({
    suggestions,
    stats: {
      total_conversations: total,
      escalated,
      escalation_rate: total > 0 ? ((escalated / total) * 100).toFixed(1) + "%" : "0%",
      total_messages: totalMsg[0]?.count || 0,
      category_breakdown: categoryBreakdown,
    },
  });
}

// POST — review only the current owner's pending suggestion and its own knowledge entry.
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body || !isReportId(body.suggestion_id) || !["approve", "reject"].includes(body.action) || (body.site_id !== undefined && !isReportId(body.site_id))) return Response.json({ error: "Invalid review request" }, { status: 400 });
  if (!sameApplicationOrigin(req)) return Response.json({ error: "Invalid request origin" }, { status: 403 });
  try {
    if (body.action === "approve") {
      const owned = await getDb()`SELECT ls.site_id FROM learning_suggestions ls JOIN sites s ON s.id=ls.site_id WHERE ls.id=${body.suggestion_id} AND s.owner_id=${session.user.id}`;
      if (!owned[0]) return Response.json({ error: "Suggestion not found" }, { status: 404 });
      return Response.json({error:'请通过已确认人工来源创建知识修订，并完成来源审核、评测和启用；旧批准入口不再直接写入知识。',next:{endpoint:'/api/operations',actions:['confirm_source','generate','promote']}},{status:409});
    }
    const changed = await reviewSuggestion(session.user.id, body.suggestion_id, body.action, body.site_id || null);
    if (!changed) return Response.json({ error: "Suggestion not found, already reviewed, or requires another review workflow" }, { status: 404 });
    return Response.json({ success: true, action: body.action === "approve" ? "approved" : "rejected" });
  } catch { return Response.json({ error: "Review could not be saved. Please try again." }, { status: 503 }); }
}
