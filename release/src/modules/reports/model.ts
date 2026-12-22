import { ReportError, reportDefinitionVersion, reportSchemaVersion, type ReportMetric, type ReportObservations, type ReportSnapshot, type ReportWindow } from "./contracts";

function count(value: number | string): number {
  const result = Number(value);
  if (!Number.isSafeInteger(result) || result < 0) throw new ReportError("Report counts cannot be represented safely", 503);
  return result;
}
function domain(value: string | null): string | null {
  if (!value) return null;
  try { const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`); return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.hostname : null; } catch { return null; }
}
/** Definitions are persisted with each snapshot, so later wording changes do not rewrite history. */
export function assembleReport(id: string, window: ReportWindow, data: ReportObservations): Omit<ReportSnapshot, "checksum"> {
  const metric = (key: string, zh: string, en: string, definition: string, value: number | string | null): ReportMetric => ({ key, label: { zh, en }, definition, value: value === null ? null : count(value), status: value === null ? "unmeasured" : "measured", unit: "count" });
  const categories = data.categories.map(row => ({ category: row.category, count: count(row.count) }));
  return {
    id, schema_version: reportSchemaVersion, definition_version: reportDefinitionVersion,
    site: { id: data.site_id, name: data.name, domain: domain(data.domain) }, window,
    data_as_of: new Date(data.data_as_of).toISOString(),
    coverage: { status: "partial", sources: ["interaction_logs", "conversations"], limitations: ["traffic_not_classified", "collection_start_unknown", "resolution_not_confirmed", "handoff_delivery_unmeasured", "search_analytics_unconnected"], category_omitted_interactions: Math.max(0, count(data.total_interactions) - categories.reduce((sum, row) => sum + row.count, 0)) },
    metrics: [
      metric("recorded_interactions", "已记录交互", "Recorded interactions", "Interaction-log rows in [start, end); one row records a user prompt and its generated response, not all chat messages or confirmed deliveries.", data.total_interactions),
      metric("active_conversations", "有记录交互的会话", "Conversations with recorded activity", "Distinct conversations of this website linked to interaction rows in the window. Unlinked or inconsistent references are not counted.", data.active_conversations),
      metric("new_conversations", "新建会话", "New conversations", "Conversation rows created for this website in [start, end), including rows without a completed interaction log.", data.new_conversations),
      metric("handoff_flags", "触发人工处理标记的交互", "Interactions flagged for handoff", "Interaction rows with was_escalated=true in the window. A flag does not prove notification delivery, a human reply or resolution.", data.handoff_flags),
      metric("rated_interactions", "有满意度评分的交互", "Interactions with a satisfaction rating", "Interaction rows with a recorded user_satisfaction value in the window. No rating is not a negative rating.", data.rated_interactions),
      metric("positive_ratings", "记录为4–5分的交互", "Interactions rated 4–5", "Interaction rows with user_satisfaction >= 4 in the window; not a resolution count.", data.positive_ratings),
      metric("confirmed_resolutions", "确认已解决", "Confirmed resolutions", "Outcome confirmation is not instrumented. No handoff must not be treated as a confirmed resolution.", null),
      metric("handoff_deliveries", "人工通知已送达", "Handoff notifications delivered", "Delivery receipts are not available in this reporting source.", null),
      metric("organic_clicks", "自然搜索点击", "Organic search clicks", "A matching authorized search-analytics property is not connected to this report.", null),
    ],
    categories,
    daily: data.daily.map(row => ({ day: row.day, interactions: count(row.interactions), handoff_flags: count(row.handoff_flags) })),
  };
}
