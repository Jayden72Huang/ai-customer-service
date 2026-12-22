"use client";
import { Copy, Download, FileText } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { SelectField } from "@/shared/ui/field";
import { Panel } from "@/shared/ui/panel";
import { InlineFeedback, StatusBadge } from "@/shared/ui/feedback";
import { DataTable } from "@/shared/ui/data-table";
import type { ReportLocale, ReportSnapshot } from "../contracts";

export type ReportAction = "generate" | "csv" | "md-copy" | "md";
export function ReportSummary({ snapshot, locale }: { snapshot: ReportSnapshot | null; locale: ReportLocale }) {
  const keys = ["recorded_interactions", "active_conversations", "handoff_flags"];
  const labels = locale === "zh" ? ["已记录交互", "有记录交互的会话", "人工处理标记"] : ["Recorded interactions", "Conversations with activity", "Handoff flags"];
  return <div className="mb-6"><p className="mb-3 break-words text-xs text-muted-foreground">{snapshot ? `${snapshot.site.name} · ${snapshot.window.start} ≤ t < ${snapshot.window.end} · UTC` : locale === "zh" ? "生成运营快照后显示该期间的数据。" : "Generate a snapshot to view records for the selected period."}</p><div className="grid gap-3 sm:grid-cols-3">{keys.map((key, i) => <div key={key} className="rounded-xl border border-border bg-card p-5"><p className="text-xs text-muted-foreground">{labels[i]}</p><p className="mt-3 text-2xl font-semibold tabular-nums">{snapshot?.metrics.find(metric => metric.key === key)?.value ?? "—"}</p></div>)}</div></div>;
}

export function ReportView({ snapshot, locale, period, busy, error, feedback, showSummary = true, disabled = false, onPeriodChange, onAction }: {
  snapshot: ReportSnapshot | null; locale: ReportLocale; period: number; busy: ReportAction | null; error?: string; feedback?: string; showSummary?: boolean; disabled?: boolean;
  onPeriodChange: (period: number) => void; onAction: (action: ReportAction) => void;
}) {
  const zh = locale === "zh"; const text = (cn: string, en: string) => zh ? cn : en;
  return <Panel title={text("运营报表", "Operations report")} description={text("保存一次快照，CSV、Markdown和API共用同一份记录。", "Save a snapshot and use the same records in CSV, Markdown and the API.")} actions={<div className="flex flex-wrap items-end gap-2">
    <SelectField label={text("期间（UTC，滚动窗口）", "Window (UTC, rolling)")} className="w-44" value={period} disabled={!!busy || disabled} onChange={event => onPeriodChange(Number(event.target.value))}>{[1, 7, 30, 90].map(days => <option key={days} value={days}>{days === 1 ? text("最近24小时", "Last 24 hours") : text(`最近${days}天`, `Last ${days} days`)}</option>)}</SelectField>
    <Button disabled={!!busy || disabled} onClick={() => onAction("generate")}><FileText size={14} />{busy === "generate" ? text("正在读取…", "Loading…") : text("生成快照", "Generate snapshot")}</Button>
    <Button variant="outline" disabled={!snapshot || !!busy} onClick={() => onAction("csv")}><Download size={14} />CSV</Button>
    <Button variant="outline" disabled={!snapshot || !!busy} onClick={() => onAction("md-copy")}><Copy size={14} />{text("复制MD", "Copy MD")}</Button>
    <Button variant="ghost" disabled={!snapshot || !!busy} onClick={() => onAction("md")}><Download size={14} />MD</Button>
  </div>}>
    <div className="space-y-5">
      {error && <InlineFeedback tone="danger">{error}</InlineFeedback>}
      {busy && <InlineFeedback busy>{text("正在处理当前报表，请稍候。", "Working on this report. Please wait.")}</InlineFeedback>}
      {feedback && <InlineFeedback tone="success">{feedback}</InlineFeedback>}
      {snapshot ? <>
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground"><p className="break-all">{text("数据时间", "Data as of")}: {snapshot.data_as_of} · UTC</p><StatusBadge tone="warning">{text("覆盖不完整", "Partial coverage")}</StatusBadge></div>
        {showSummary && <ReportSummary snapshot={snapshot} locale={locale} />}
        <InlineFeedback>{text("当前记录尚不能可靠区分测试、爬虫与真实访客。未转人工不等于已解决；送达、解决结果与搜索点击未测量。", "Records cannot yet reliably distinguish test, bot and genuine visitor traffic. No handoff does not prove resolution; delivery, resolution and search clicks are unmeasured.")}</InlineFeedback>
        <DataTable caption={text("本快照指标与测量状态", "Snapshot metrics and measurement states")} rows={snapshot.metrics} rowKey={row => row.key} columns={[
          { id: "name", title: text("指标", "Metric"), render: row => row.label[locale] },
          { id: "value", title: text("值", "Value"), render: row => <span className="whitespace-nowrap tabular-nums">{row.value ?? text("未测量", "Unmeasured")}</span> },
          { id: "state", title: text("口径", "Definition"), render: row => <span className="text-xs leading-5 text-muted-foreground">{row.definition}</span> },
        ]} />
        <div className="grid gap-5 lg:grid-cols-2"><div><h3 className="mb-3 text-sm font-medium">{text("问题分类", "Question categories")}</h3><ul className="space-y-2 text-sm">{snapshot.categories.map(row => <li key={row.category} className="flex justify-between gap-4 border-b border-border/60 py-2"><span>{row.category}</span><span className="tabular-nums">{row.count}</span></li>)}</ul>{!snapshot.categories.length && <p className="text-sm text-muted-foreground">{text("该期间没有分类记录。", "No category records in this window.")}</p>}</div><div><h3 className="mb-3 text-sm font-medium">{text("每日已记录交互（UTC）", "Daily recorded interactions (UTC)")}</h3><div className="max-h-64 overflow-y-auto"><ul className="space-y-2 text-sm">{snapshot.daily.map(row => <li key={row.day} className="flex justify-between gap-4 border-b border-border/60 py-2 tabular-nums"><span>{row.day}</span><span>{row.interactions}</span></li>)}</ul></div></div></div>
        <details className="rounded-lg border border-border p-3 text-xs text-muted-foreground"><summary className="cursor-pointer text-foreground">{text("快照与校验信息", "Snapshot and integrity")}</summary><div className="mt-3 space-y-2 font-mono"><p className="break-all">ID: {snapshot.id}</p><p className="break-all">SHA-256: {snapshot.checksum}</p><p>Schema {snapshot.schema_version} / Definitions {snapshot.definition_version}</p></div></details>
      </> : !busy && <p className="py-4 text-sm leading-6 text-muted-foreground">{disabled ? text("先选择一个已授权的网站。", "Select an authorized website first.") : text("选择期间后生成快照。没有读取数据时，不显示零值或模拟记录。", "Choose a period and generate a snapshot. No zero counts or sample records are shown before data is loaded.")}</p>}
    </div>
  </Panel>;
}
