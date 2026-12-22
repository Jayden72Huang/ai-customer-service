export class ReportError extends Error {
  constructor(message: string, readonly status = 400) { super(message); this.name = "ReportError"; }
}
export const reportSchemaVersion = "1.0" as const;
export const reportDefinitionVersion = "2026-11-08.1" as const;
export type ReportLocale = "zh" | "en";
export type ReportFormat = "json" | "csv" | "md";
export interface ReportWindow { start: string; end: string; timezone: "UTC" }
export interface ReportRequest { site_id: string; window: ReportWindow }
export interface ReportMetric {
  key: string; label: { zh: string; en: string }; definition: string;
  value: number | null; status: "measured" | "unmeasured"; unit: "count";
}
export interface ReportSnapshot {
  id: string; schema_version: typeof reportSchemaVersion; definition_version: typeof reportDefinitionVersion;
  site: { id: string; name: string; domain: string | null };
  window: ReportWindow; data_as_of: string; checksum: string;
  coverage: { status: "partial"; sources: string[]; limitations: string[]; category_omitted_interactions: number };
  metrics: ReportMetric[];
  categories: { category: string; count: number }[];
  daily: { day: string; interactions: number; handoff_flags: number }[];
}
export interface ReportObservations {
  site_id: string; name: string; domain: string | null; data_as_of: string;
  total_interactions: number | string; active_conversations: number | string; new_conversations: number | string;
  handoff_flags: number | string; rated_interactions: number | string; positive_ratings: number | string;
  categories: { category: string; count: number }[];
  daily: { day: string; interactions: number; handoff_flags: number }[];
}
export function isReportId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
export function parseReportRequest(value: unknown, now = Date.now()): ReportRequest {
  if (!value || typeof value !== "object") throw new ReportError("Choose a website and reporting period");
  const input = value as Record<string, unknown>;
  if (!isReportId(input.site_id)) throw new ReportError("Invalid website");
  if (input.timezone !== undefined && input.timezone !== "UTC") throw new ReportError("This report version uses UTC");
  let start: string; let end: string;
  if (input.period_days !== undefined) {
    if (![1, 7, 30, 90].includes(input.period_days as number) || input.start !== undefined || input.end !== undefined) throw new ReportError("Choose one reporting period");
    end = new Date(now).toISOString(); start = new Date(now - Number(input.period_days) * 86400000).toISOString();
  } else {
    if (typeof input.start !== "string" || typeof input.end !== "string") throw new ReportError("Start and end are required");
    start = input.start; end = input.end;
    for (const date of [start, end]) {
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString() !== date) throw new ReportError("Use valid ISO timestamps in UTC");
    }
  }
  const duration = Date.parse(end) - Date.parse(start);
  if (duration <= 0 || duration > 90 * 86400000 || Date.parse(end) > now) throw new ReportError("The reporting period must be in the past and no longer than 90 days");
  return { site_id: input.site_id.toLowerCase(), window: { start, end, timezone: "UTC" } };
}
