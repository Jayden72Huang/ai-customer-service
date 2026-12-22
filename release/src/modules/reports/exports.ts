import type { ReportLocale, ReportSnapshot } from "./contracts";

/** Quoting alone does not prevent spreadsheet formula execution. */
export function csvCell(value: string | number | null): string {
  let text = value === null ? "" : String(value);
  if (/^[\s\u0000-\u001f]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}
export function reportCsv(snapshot: ReportSnapshot, locale: ReportLocale = "en"): string {
  const headers = ["record_type", "key", "label", "value", "status", "unit", "site_id", "site_name", "window_start_inclusive", "window_end_exclusive", "timezone", "data_as_of", "snapshot_id", "schema_version", "definition_version", "checksum_sha256", "definition"];
  const rows: (string | number | null)[][] = [];
  const add = (type: string, key: string, label: string, value: number | null, status: string, definition: string) => rows.push([type, key, label, value, status, "count", snapshot.site.id, snapshot.site.name, snapshot.window.start, snapshot.window.end, snapshot.window.timezone, snapshot.data_as_of, snapshot.id, snapshot.schema_version, snapshot.definition_version, snapshot.checksum, definition]);
  for (const metric of snapshot.metrics) add("metric", metric.key, metric.label[locale], metric.value, metric.status, metric.definition);
  for (const row of snapshot.categories) add("category", row.category, row.category, row.count, "measured", "Predefined stored classification category; unknown labels are grouped as unclassified. At most 50 categories are returned.");
  for (const row of snapshot.daily) {
    add("daily_interactions", row.day, row.day, row.interactions, "measured", "Recorded interactions for the UTC day, clipped to the report window.");
    add("daily_handoff_flags", row.day, row.day, row.handoff_flags, "measured", "Interactions flagged for handoff for the UTC day, clipped to the report window.");
  }
  return "\uFEFF" + [headers, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
function md(value: string): string { return value.replace(/[\r\n\u0000-\u001f]+/g, " ").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/[\\`*_{}\[\]()#+!|~]/g, character => String.fromCharCode(92) + character); }
export function reportMarkdown(snapshot: ReportSnapshot, locale: ReportLocale = "zh"): string {
  const zh = locale === "zh"; const text = (cn: string, en: string) => zh ? cn : en;
  return [
    `# ${md(snapshot.site.name)} · ${text("运营报告", "Operations report")}`,
    "", `${text("期间", "Window")}: ${snapshot.window.start} ≤ t < ${snapshot.window.end} (${snapshot.window.timezone})`,
    `${text("数据时间", "Data as of")}: ${snapshot.data_as_of}`,
    `${text("快照", "Snapshot")}: ${snapshot.id}`, `${text("版本", "Version")}: ${snapshot.schema_version} / ${snapshot.definition_version}`,
    "", `## ${text("记录与结果", "Records and outcomes")}`, "", `| ${text("指标", "Metric")} | ${text("值", "Value")} | ${text("测量状态", "Measurement")} |`, "| --- | --- | --- |",
    ...snapshot.metrics.map(metric => `| ${md(metric.label[locale])} | ${metric.value ?? text("未测量", "Unmeasured")} | ${metric.status} |`),
    "", `## ${text("问题分类", "Question categories")}`, "", ...snapshot.categories.map(row => `- ${md(row.category)}: ${row.count}`),
    ...(snapshot.categories.length ? [] : [text("该期间没有分类记录。", "No category records in this window.")]),
    ...(snapshot.coverage.category_omitted_interactions ? [text(`分类表另有 ${snapshot.coverage.category_omitted_interactions} 条交互未展开。`, `${snapshot.coverage.category_omitted_interactions} interactions are outside the returned category list.`)] : []),
    "", `## ${text("每日记录", "Daily records")}`, "", `| UTC ${text("日期", "day")} | ${text("交互", "Interactions")} | ${text("人工标记", "Handoff flags")} |`, "| --- | --- | --- |",
    ...snapshot.daily.map(row => `| ${row.day} | ${row.interactions} | ${row.handoff_flags} |`),
    "", `## ${text("覆盖说明", "Coverage")}`, "", text("来源：客服交互日志与会话记录。当前记录无法可靠区分测试、爬虫和真实访客；采集起始时间未知。未转人工不等于已解决。没有记录不证明没有访问或需求。搜索点击、人工通知送达和解决结果未测量。报告不包含原始对话、邮箱或模型密钥。", "Sources: interaction logs and conversation records. Test, bot and genuine visitor traffic cannot yet be distinguished reliably; collection start is unknown. No handoff is not proof of resolution. No records do not prove no visits or demand. Search clicks, handoff delivery and confirmed resolutions are unmeasured. Raw conversations, email addresses and model keys are excluded."),
    "", `## ${text("指标口径", "Metric definitions")}`, "", ...snapshot.metrics.map(metric => `- ${metric.key}: ${md(metric.definition)}`),
    "", `SHA-256: ${snapshot.checksum}`, "",
  ].join("\n");
}
