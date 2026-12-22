import { isUuid } from "@/shared/security/identifiers";
export class KnowledgeError extends Error {
  constructor(message: string, readonly status = 400) { super(message); this.name = "KnowledgeError"; }
}
export interface KnowledgeItem {
  id: string; kind: "faq" | "document"; title: string; content: string; category: string; enabled: boolean;
  source: { kind: "legacy" | "brand_document" | "manual_confirmation" | "human_resolution"; reference: string; confirmed: boolean; expires_at: string | null };
}
export interface KnowledgeBundle { schema_version: "1.0"; items: KnowledgeItem[] }
export interface RuntimeConfiguration { provider: "deepseek" | "anthropic"; model: string; style: string; site_name: string; pipeline: "lexical-v1"; prompt_version: "2026-11-09.1" | "2026-11-09.2" | "2026-11-09.3"; site_id?: string; connection_id?: string | null }
export interface KnowledgeVersion {
  id: string; site_id: string; kind: "baseline" | "candidate"; parent_id: string | null;
  base_revision: number; suite_id: string | null; payload: KnowledgeBundle; checksum: string;
  configuration: RuntimeConfiguration; summary: string; created_by: string; created_at: string;
}
export interface EvaluationCase { id: string; kind: "regression" | "new_case" | "handoff"; query: string; expectation: string; source_reference: string }
export interface KnowledgeContext { versionId: string | null; revision: number | null; configuration: RuntimeConfiguration | null; mode: "versioned" | "legacy"; chunks: RetrievedChunk[]; text: string }
export interface RetrievedChunk { reference: string; chunk_id: string; item_id: string; title: string; excerpt: string; score: number; source: KnowledgeItem["source"] }
export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new KnowledgeError("Invalid request");
  return value as Record<string, unknown>;
}
export function identifier(value: unknown) { if (!isUuid(value)) throw new KnowledgeError("Invalid identifier"); return value.toLowerCase(); }
export function text(value: unknown, label: string, min: number, max: number) {
  if (typeof value !== "string" || value.trim().length < min || value.length > max || /\u0000/.test(value)) throw new KnowledgeError(`${label}: use ${min}–${max} characters`);
  return value.trim();
}
export function bundleInput(value: unknown): KnowledgeBundle {
  const input = object(value);
  if (input.schema_version !== "1.0" || !Array.isArray(input.items) || input.items.length > 200) throw new KnowledgeError("Use a version 1.0 bundle with at most 200 sources");
  const ids = new Set<string>();
  const items = input.items.map(raw => {
    const item = object(raw), source = object(item.source); const id = identifier(item.id);
    if (ids.has(id)) throw new KnowledgeError("Source IDs must be unique"); ids.add(id);
    if (!["faq", "document"].includes(String(item.kind)) || typeof item.enabled !== "boolean" || !["legacy", "brand_document", "manual_confirmation", "human_resolution"].includes(String(source.kind)) || typeof source.confirmed !== "boolean") throw new KnowledgeError("Invalid knowledge source");
    const expiry = source.expires_at === null ? null : text(source.expires_at, "Expiry", 10, 40);
    if (expiry && !Number.isFinite(Date.parse(expiry))) throw new KnowledgeError("Invalid source expiry");
    return { id, kind: item.kind as KnowledgeItem["kind"], title: text(item.title, "Source title", 1, 300), content: text(item.content, "Source content", 1, 32000), category: text(item.category, "Category", 1, 80), enabled: item.enabled,
      source: { kind: source.kind as KnowledgeItem["source"]["kind"], reference: text(source.reference, "Source reference", 1, 1000), confirmed: source.confirmed, expires_at: expiry ? new Date(expiry).toISOString() : null } };
  });
  const result: KnowledgeBundle = { schema_version: "1.0", items };
  if (new TextEncoder().encode(JSON.stringify(result)).length > 512000) throw new KnowledgeError("Knowledge bundle exceeds 500 KB", 413);
  return result;
}
export function suiteInput(value: unknown): EvaluationCase[] {
  if (!Array.isArray(value) || value.length < 3 || value.length > 12) throw new KnowledgeError("Use 3–12 evaluation cases");
  const ids = new Set<string>(); const kinds = new Set<string>();
  const result = value.map(raw => {
    const row = object(raw), id = identifier(row.id);
    if (ids.has(id) || !["regression", "new_case", "handoff"].includes(String(row.kind))) throw new KnowledgeError("Use unique cases and supported case kinds");
    ids.add(id); kinds.add(String(row.kind));
    return { id, kind: row.kind as EvaluationCase["kind"], query: text(row.query, "Test question", 3, 1000), expectation: text(row.expectation, "Human scoring rubric", 8, 2000), source_reference: text(row.source_reference, "Rubric source", 3, 500) };
  });
  if (!["regression", "new_case", "handoff"].every(kind => kinds.has(kind))) throw new KnowledgeError("Include a regression, unseen/new question and handoff case");
  return result;
}
