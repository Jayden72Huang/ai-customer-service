import { getDb } from "@/core/database";
import type { KnowledgeVersion, RuntimeConfiguration } from "./contracts";
export async function mutate(ownerId: string, siteId: string, action: string, input: Record<string, unknown>, requestId: string) {
  const rows = await getDb()`SELECT knowledge_action(${ownerId}::uuid,${siteId}::uuid,${action},${JSON.stringify(input)}::jsonb,${requestId}::uuid) AS result`;
  return rows[0].result as Record<string, unknown>;
}
export async function state(ownerId: string, siteId: string) {
  const rows = await getDb()`SELECT s.id, c.active_version_id,c.revision,knowledge_runtime_configuration(s.id) AS configuration,
    COALESCE((SELECT jsonb_agg(v) FROM (
      SELECT v.id,v.kind,v.parent_id,v.base_revision,v.suite_id,v.checksum,v.summary,v.created_at,r.decision AS review
      FROM knowledge_versions v LEFT JOIN knowledge_reviews r ON r.version_id=v.id WHERE v.site_id=s.id ORDER BY v.created_at DESC,v.id DESC LIMIT 20) v),'[]') AS versions,
    COALESCE((SELECT jsonb_agg(t) FROM (SELECT id,title,checksum,created_at FROM knowledge_test_suites WHERE site_id=s.id ORDER BY created_at DESC,id DESC LIMIT 20) t),'[]') AS suites,
    COALESCE((SELECT jsonb_agg(e) FROM (SELECT id,version_id,baseline_id,state,attempts,jsonb_array_length(results) AS completed_cases,created_at FROM knowledge_evaluations WHERE site_id=s.id ORDER BY created_at DESC,id DESC LIMIT 20) e),'[]') AS evaluations
    FROM sites s LEFT JOIN knowledge_channels c ON c.site_id=s.id WHERE s.id=${siteId} AND s.owner_id=${ownerId}`;
  return rows[0] || null;
}
export async function version(ownerId: string, siteId: string, id: string) {
  const rows = await getDb()`SELECT v.* FROM knowledge_versions v JOIN sites s ON s.id=v.site_id WHERE v.id=${id} AND v.site_id=${siteId} AND s.owner_id=${ownerId}`;
  return rows[0] as unknown as KnowledgeVersion | undefined;
}
export async function evaluation(ownerId: string, siteId: string, id: string) {
  const rows = await getDb()`SELECT e.id,e.version_id,e.baseline_id,e.suite_id,e.configuration,e.state,e.results,e.verdicts,e.attempts,e.lease_expires_at,e.created_at,t.cases,t.title AS suite_title,t.checksum AS suite_checksum
   FROM knowledge_evaluations e JOIN sites s ON s.id=e.site_id JOIN knowledge_test_suites t ON t.id=e.suite_id AND t.site_id=e.site_id WHERE e.id=${id} AND e.site_id=${siteId} AND s.owner_id=${ownerId}`;
  return rows[0] || null;
}
export async function live(siteId: string) {
  const rows = await getDb()`SELECT c.revision,v.id,v.payload,v.checksum,v.configuration
   FROM knowledge_channels c JOIN knowledge_versions v ON v.id=c.active_version_id AND v.site_id=c.site_id JOIN sites s ON s.id=c.site_id WHERE c.site_id=${siteId}`;
  return rows[0] as unknown as { revision: number; id: string; payload: KnowledgeVersion["payload"]; checksum: string; configuration: RuntimeConfiguration } | undefined;
}
export async function adopted(siteId: string) { return (await getDb()`SELECT site_id FROM knowledge_channels WHERE site_id=${siteId}`).length > 0; }
export async function answerTrace(ownerId: string, siteId: string, interactionId: string) {
 const rows=await getDb()`SELECT t.*,l.user_message,l.ai_response FROM knowledge_answer_traces t JOIN interaction_logs l ON l.id=t.interaction_id AND l.site_id=t.site_id JOIN sites s ON s.id=t.site_id WHERE t.site_id=${siteId} AND t.interaction_id=${interactionId} AND s.owner_id=${ownerId} LIMIT 1`;
 return rows[0]||null;
}
