import { getDb } from "@/core/database";
import type { KnowledgeContext } from "./contracts";
export async function saveVersionedInteraction(input: { siteId: string; conversationId: string; message: string; response: string; classification: unknown; needsHuman: boolean; turn: number; hadReask: boolean; context: KnowledgeContext }) {
 const ctx = input.context;
 if (!ctx.versionId || !ctx.configuration || ctx.revision === null) throw new Error("A versioned interaction requires its frozen evidence context");
 const ids = [...new Set(ctx.chunks.map(chunk => chunk.item_id))];
 const rows = await getDb()`WITH logged AS (
  INSERT INTO interaction_logs(site_id,conversation_id,user_message,ai_response,classification,was_escalated,knowledge_hit_ids,knowledge_doc_version,conversation_turn_number,had_reask)
  SELECT v.site_id,c.id,${input.message},${input.response},${JSON.stringify(input.classification)}::jsonb,${input.needsHuman},${ids}::uuid[],null,${input.turn},${input.hadReask}
  FROM knowledge_versions v JOIN conversations c ON c.site_id=v.site_id WHERE v.id=${ctx.versionId} AND v.site_id=${input.siteId} AND c.id=${input.conversationId} RETURNING id,site_id
 ), traced AS (
  INSERT INTO knowledge_answer_traces(site_id,interaction_id,version_id,revision,configuration,supplied_chunks,purpose)
  SELECT l.site_id,l.id,v.id,${ctx.revision},${JSON.stringify(ctx.configuration)}::jsonb,${JSON.stringify(ctx.chunks)}::jsonb,'visitor'
  FROM logged l JOIN knowledge_versions v ON v.id=${ctx.versionId} AND v.site_id=l.site_id RETURNING interaction_id
 ) SELECT interaction_id AS id FROM traced`;
 if (!rows[0]?.id) throw new Error("Answer trace could not be recorded");
 return rows[0].id as string;
}
