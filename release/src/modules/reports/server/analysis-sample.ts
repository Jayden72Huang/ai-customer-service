interface SampleRow { user_message: unknown; ai_response?: unknown; classification?: unknown; was_escalated?: unknown }
function snippet(value: unknown, limit: number): string { return typeof value === "string" ? value.slice(0, limit) : ""; }
/** Keep complete JSON records within the prompt budget; report only the included count. */
export function analysisSample(rows: readonly SampleRow[], budget: number, maxRows: number, includeAnswer: boolean) {
  const lines: string[] = []; let size = 0;
  for (const row of rows.slice(0, maxRows)) {
    const classification = row.classification && typeof row.classification === "object" ? row.classification as Record<string, unknown> : {};
    const line = JSON.stringify({ category: snippet(classification.category, 80) || "unknown", flagged_for_handoff: typeof row.was_escalated === "boolean" ? row.was_escalated : null, user: snippet(row.user_message, includeAnswer ? 200 : 300), ...(includeAnswer ? { generated_response: snippet(row.ai_response, 200) } : {}) });
    if (size + line.length + (lines.length ? 1 : 0) > budget) break;
    lines.push(line); size += line.length + (lines.length > 1 ? 1 : 0);
  }
  return { text: lines.join("\n"), count: lines.length };
}
