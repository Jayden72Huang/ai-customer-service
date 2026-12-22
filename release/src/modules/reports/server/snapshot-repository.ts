import { getDb } from "@/core/database";
import type { ReportFormat, ReportObservations, ReportRequest, ReportSnapshot } from "../contracts";

/** One database statement gives all observations the same MVCC view and timestamp. */
export async function collectReport(ownerId: string, input: ReportRequest): Promise<ReportObservations | null> {
  const rows = await getDb()`
    WITH scope AS (
      SELECT id, name, domain FROM sites WHERE id = ${input.site_id} AND owner_id = ${ownerId}
    ), bounds AS (
      SELECT ${input.window.start}::timestamptz AS starts, ${input.window.end}::timestamptz AS ends
    ), logs AS MATERIALIZED (
      SELECT il.created_at, il.was_escalated, il.user_satisfaction,
        CASE WHEN c.site_id = s.id THEN c.id ELSE NULL END AS conversation_id,
        CASE WHEN il.classification->>'category' IN ('billing', 'account', 'technical', 'feature_request', 'general_inquiry')
          THEN il.classification->>'category' ELSE 'unclassified' END AS category
      FROM scope s CROSS JOIN bounds b
      JOIN interaction_logs il ON il.site_id = s.id AND il.created_at >= b.starts AND il.created_at < b.ends
      LEFT JOIN conversations c ON c.id = il.conversation_id
    ), categories AS (
      SELECT category, count(*)::int AS count FROM logs GROUP BY category ORDER BY count DESC, category LIMIT 50
    ), days AS (
      SELECT generate_series(date_trunc('day', b.starts AT TIME ZONE 'UTC'),
        date_trunc('day', (b.ends - interval '1 microsecond') AT TIME ZONE 'UTC'), interval '1 day') AS day
      FROM bounds b
    ), daily_counts AS (
      SELECT date_trunc('day', created_at AT TIME ZONE 'UTC') AS day,
        count(*)::int AS interactions, count(*) FILTER (WHERE was_escalated)::int AS handoff_flags
      FROM logs GROUP BY 1
    )
    SELECT s.id AS site_id, s.name, s.domain, statement_timestamp() AS data_as_of,
      (SELECT count(*)::int FROM logs) AS total_interactions,
      (SELECT count(DISTINCT conversation_id)::int FROM logs) AS active_conversations,
      (SELECT count(*)::int FROM conversations c CROSS JOIN bounds b WHERE c.site_id = s.id AND c.created_at >= b.starts AND c.created_at < b.ends) AS new_conversations,
      (SELECT count(*)::int FROM logs WHERE was_escalated) AS handoff_flags,
      (SELECT count(*)::int FROM logs WHERE user_satisfaction IS NOT NULL) AS rated_interactions,
      (SELECT count(*)::int FROM logs WHERE user_satisfaction >= 4) AS positive_ratings,
      COALESCE((SELECT jsonb_agg(to_jsonb(cat) ORDER BY cat.count DESC, cat.category) FROM categories cat), '[]'::jsonb) AS categories,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('day', to_char(d.day, 'YYYY-MM-DD'),
        'interactions', COALESCE(dc.interactions, 0), 'handoff_flags', COALESCE(dc.handoff_flags, 0)) ORDER BY d.day)
        FROM days d LEFT JOIN daily_counts dc ON d.day = dc.day), '[]'::jsonb) AS daily
    FROM scope s
  `;
  return (rows[0] as unknown as ReportObservations) || null;
}

/** Recheck current ownership when persisting; snapshot and first access are atomic. */
export async function saveSnapshot(ownerId: string, snapshot: ReportSnapshot): Promise<ReportSnapshot | null> {
  const rows = await getDb()`
    WITH saved AS (
      INSERT INTO report_snapshots (id, site_id, owner_id, payload)
      SELECT ${snapshot.id}, s.id, ${ownerId}, ${JSON.stringify(snapshot)}::jsonb
      FROM sites s WHERE s.id = ${snapshot.site.id} AND s.owner_id = ${ownerId}
      RETURNING id, payload
    ), audited AS (
      INSERT INTO report_access_events (snapshot_id, actor_id, format)
      SELECT id, ${ownerId}, 'json' FROM saved RETURNING snapshot_id
    ) SELECT payload FROM saved WHERE id IN (SELECT snapshot_id FROM audited)
  `;
  return (rows[0]?.payload as ReportSnapshot) || null;
}

/** Current site ownership and snapshot ownership must both match on every output. */
export async function loadSnapshot(ownerId: string, id: string, format: ReportFormat, requiredSiteId: string | null = null): Promise<ReportSnapshot | null> {
  const rows = await getDb()`
    WITH accessible AS (
      SELECT r.id, r.payload FROM report_snapshots r JOIN sites s ON s.id = r.site_id
      WHERE r.id = ${id} AND r.owner_id = ${ownerId} AND s.owner_id = ${ownerId}
        AND (${requiredSiteId}::uuid IS NULL OR r.site_id = ${requiredSiteId}::uuid)
    ), audited AS (
      INSERT INTO report_access_events (snapshot_id, actor_id, format)
      SELECT id, ${ownerId}, ${format} FROM accessible RETURNING snapshot_id
    ) SELECT payload FROM accessible WHERE id IN (SELECT snapshot_id FROM audited)
  `;
  return (rows[0]?.payload as ReportSnapshot) || null;
}
