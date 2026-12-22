import { getDb } from "@/core/database";

/** Preserve the legacy review action, but claim, mutation and audit are tenant-scoped and atomic. */
export async function reviewSuggestion(ownerId: string, suggestionId: string, action: "approve" | "reject", siteId: string | null): Promise<boolean> {
  const state = action === "approve" ? "approved" : "rejected";
  const rows = await getDb()`
    WITH reviewed AS (
      UPDATE learning_suggestions ls SET status = ${state}, reviewed_at = now()
      FROM sites s
      WHERE ls.site_id = s.id AND s.owner_id = ${ownerId} AND ls.id = ${suggestionId}
        AND ls.status = 'pending' AND (${siteId}::uuid IS NULL OR ls.site_id = ${siteId}::uuid)
        AND (${action} = 'reject' OR COALESCE(ls.context->>'requires_version_review','false') <> 'true')
        AND (${action} = 'reject' OR ls.suggestion_type IN ('new_qa', 'rewrite_qa', 'knowledge_decay'))
        AND (${action} = 'reject' OR ls.suggestion_type = 'new_qa' OR EXISTS (
          SELECT 1 FROM knowledge_entries k WHERE k.id::text = ls.context->>'entry_id' AND k.site_id = ls.site_id
        ))
      RETURNING ls.*
    ), revised AS (
      UPDATE knowledge_entries k SET
        answer = CASE WHEN r.suggestion_type = 'rewrite_qa' THEN r.suggested_answer ELSE k.answer END,
        enabled = CASE WHEN r.suggestion_type = 'knowledge_decay' THEN false ELSE k.enabled END,
        updated_at = now()
      FROM reviewed r WHERE ${action} = 'approve' AND r.suggestion_type IN ('rewrite_qa', 'knowledge_decay')
        AND k.id::text = r.context->>'entry_id' AND k.site_id = r.site_id
      RETURNING k.id
    ), added AS (
      INSERT INTO knowledge_entries (site_id, question, answer, category, source)
      SELECT site_id, suggested_question, suggested_answer, 'auto_learned', 'auto_learned'
      FROM reviewed WHERE ${action} = 'approve' AND suggestion_type = 'new_qa'
      RETURNING id
    ), audited AS (
      INSERT INTO evolution_events (site_id, event_type, description, metadata)
      SELECT site_id, ${action === "approve" ? "qa_approved" : "qa_rejected"},
        ${action === "approve" ? "Approved suggestion: " : "Rejected suggestion: "} || left(suggested_question, 80),
        jsonb_build_object('suggestion_id', id, 'suggestion_type', suggestion_type)
      FROM reviewed RETURNING id
    ) SELECT id FROM reviewed WHERE EXISTS (SELECT 1 FROM audited)
  `;
  return rows.length > 0;
}
