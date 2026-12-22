"use client";
import { useState } from "react";
import { CatalogShell } from "@/surfaces/catalog/catalog-shell";
import { PageHeading } from "@/shared/ui/panel";
import { SelectField } from "@/shared/ui/field";
import { InlineFeedback } from "@/shared/ui/feedback";
import { ReportView, type ReportAction } from "@/modules/reports/components/report-view";
import { ReportPanel } from "@/modules/reports/components/report-panel";
import { assembleReport } from "@/modules/reports/model";
import { reportCsv, reportMarkdown } from "@/modules/reports/exports";
import type { ReportSnapshot } from "@/modules/reports/contracts";

const siteId = "00000000-0000-4000-8000-000000000001";
function example(empty: boolean): ReportSnapshot {
  const interactions = empty ? [0, 0, 0, 0, 0, 0, 0] : [0, 0, 3, 1, 5, 0, 3];
  return { ...assembleReport("00000000-0000-4000-8000-000000000002", { start: "2026-11-01T00:00:00.000Z", end: "2026-11-08T00:00:00.000Z", timezone: "UTC" }, {
    site_id: siteId, name: "[演示] Example Brand", domain: "example.com", data_as_of: "2026-11-08T00:00:00.000Z",
    total_interactions: empty ? 0 : 12, active_conversations: empty ? 0 : 5, new_conversations: empty ? 0 : 4, handoff_flags: empty ? 0 : 3,
    rated_interactions: empty ? 0 : 2, positive_ratings: empty ? 0 : 1, categories: empty ? [] : [{ category: "general_inquiry", count: 7 }, { category: "billing", count: 5 }],
    daily: interactions.map((count, i) => ({ day: `2026-11-0${i + 1}`, interactions: count, handoff_flags: !empty && [2, 4, 6].includes(i) ? 1 : 0 })),
  }), checksum: "0".repeat(64) };
}
export default function ReportExample() {
  const [mode, setMode] = useState("ready"); const [locale, setLocale] = useState<"zh" | "en">("zh");
  const [period, setPeriod] = useState(7); const [feedback, setFeedback] = useState(""); const [error, setError] = useState("");
  const snapshot = mode === "ready" || mode === "empty" ? example(mode === "empty") : null;
  async function action(action: ReportAction) {
    setError(""); setFeedback("");
    if (action === "generate") { setMode("ready"); setFeedback("已切换到演示样例；没有生成真实报表。"); return; }
    if (!snapshot) return;
    try {
      if (action === "md-copy") { await navigator.clipboard.writeText(reportMarkdown(snapshot, locale)); setFeedback("已复制带有演示标记的 Markdown。"); }
      else {
        const format = action === "csv" ? "csv" : "md";
        const content = format === "csv" ? reportCsv(snapshot, locale) : reportMarkdown(snapshot, locale);
        const url = URL.createObjectURL(new Blob([content], { type: format === "csv" ? "text/csv;charset=utf-8" : "text/markdown;charset=utf-8" }));
        const anchor = document.createElement("a"); anchor.href = url; anchor.download = `example-report.${format}`; document.body.append(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); setFeedback("演示文件下载已开始；没有真实运营数据。");
      }
    } catch { setError("操作未完成。复制受限时可使用 MD 下载。"); }
  }
  return <CatalogShell><PageHeading title="运营报表组件" description="复用生产报表组件与格式转换器。示例记录、ID和全零校验值仅用于设计演示。" />
    <div className="mb-6 space-y-4"><InlineFeedback>所有数字均为演示。此页面不创建真实快照、知识或订单；“真实API访问检查”使用示例站点ID，不绕过实际登录与站点权限。</InlineFeedback><div className="flex flex-wrap gap-4"><SelectField label="组件状态" className="w-60" value={mode} onChange={event => { setMode(event.target.value); setFeedback(""); setError(""); }}>{Object.entries({ ready: "有记录 / 部分未测量", empty: "期间内零记录", idle: "尚未读取", loading: "读取中", failed: "读取失败", api: "真实API访问检查" }).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</SelectField><SelectField label="界面语言" className="w-40" value={locale} onChange={event => setLocale(event.target.value as "zh" | "en")}><option value="zh">中文</option><option value="en">English</option></SelectField></div></div>
    {mode === "api" ? <ReportPanel siteId={siteId} locale={locale} /> : <ReportView snapshot={snapshot} locale={locale} period={period} busy={mode === "loading" ? "generate" : null} error={error || (mode === "failed" ? "演示：数据读取失败，没有把失败显示为零。" : undefined)} feedback={feedback} onPeriodChange={value => { setPeriod(value); setMode("idle"); setFeedback(""); }} onAction={value => { void action(value); }} />}
  </CatalogShell>;
}
