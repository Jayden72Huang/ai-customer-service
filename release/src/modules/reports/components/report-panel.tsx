"use client";
import { useEffect, useRef, useState } from "react";
import { ApiError, requestJson } from "@/shared/http/client";
import type { ReportLocale, ReportSnapshot } from "../contracts";
import { ReportView, type ReportAction } from "./report-view";

export function ReportPanel({ siteId, locale, showSummary, onSnapshotChange }: { siteId: string; locale: ReportLocale; showSummary?: boolean; onSnapshotChange?: (snapshot: ReportSnapshot | null) => void }) {
  const [snapshot, setSnapshot] = useState<ReportSnapshot | null>(null);
  const [period, setPeriod] = useState(7);
  const [busy, setBusy] = useState<ReportAction | null>(null);
  const [error, setError] = useState(""); const [feedback, setFeedback] = useState("");
  const controller = useRef<AbortController | null>(null); const sequence = useRef(0);
  useEffect(() => { controller.current?.abort(); sequence.current++; setSnapshot(null); setError(""); setFeedback(""); setBusy(null); onSnapshotChange?.(null); return () => { controller.current?.abort(); sequence.current++; }; }, [siteId, onSnapshotChange]);
  function changePeriod(next: number) { controller.current?.abort(); sequence.current++; setPeriod(next); setSnapshot(null); onSnapshotChange?.(null); setError(""); setFeedback(""); }
  const visibleSnapshot = snapshot?.site.id === siteId ? snapshot : null;
  async function act(action: ReportAction) {
    if (busy || !siteId) return;
    controller.current?.abort(); const active = new AbortController(); controller.current = active;
    const operation = ++sequence.current; setBusy(action); setError(""); setFeedback("");
    try {
      if (action === "generate") {
        const result = await requestJson<ReportSnapshot>("/api/reports/snapshots", { method: "POST", signal: active.signal, body: JSON.stringify({ site_id: siteId, period_days: period, timezone: "UTC" }) });
        if (operation !== sequence.current) return;
        setSnapshot(result); onSnapshotChange?.(result);
      } else if (visibleSnapshot) {
        const format = action === "csv" ? "csv" : "md";
        const response = await fetch(`/api/reports/snapshots/${visibleSnapshot.id}?format=${format}&locale=${locale}`, { credentials: "same-origin", cache: "no-store", signal: active.signal });
        if (!response.ok) { const data = await response.json().catch(() => null); throw new ApiError(data?.error || "Report export failed", response.status); }
        if (response.headers.get("X-Report-Snapshot") !== visibleSnapshot.id || response.headers.get("X-Report-Checksum") !== visibleSnapshot.checksum) throw new Error(locale === "zh" ? "导出结果与当前快照不一致，请重试。" : "The export does not match this snapshot. Please retry.");
        if (action === "md-copy") {
          const content = await response.text(); if (operation !== sequence.current) return;
          try { await navigator.clipboard.writeText(content); }
          catch { throw new Error(locale === "zh" ? "浏览器未允许复制，请使用 MD 下载。" : "Clipboard access was not allowed. Use the MD download instead."); }
          if (operation === sequence.current) setFeedback(locale === "zh" ? "已复制当前快照的 Markdown。" : "Markdown copied for this snapshot.");
        } else {
          const blob = await response.blob(); if (operation !== sequence.current) return;
          const url = URL.createObjectURL(blob); const link = document.createElement("a");
          link.href = url; link.download = `report-${visibleSnapshot.id}.${format}`; document.body.append(link); link.click(); link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          setFeedback(locale === "zh" ? "当前快照的文件下载已开始。" : "The download has started for this snapshot.");
        }
      }
    } catch (error) { if (!active.signal.aborted && operation === sequence.current) setError(error instanceof ApiError && error.status === 401 ? (locale === "zh" ? "请先登录工作台，再生成或导出运营报告。" : "Sign in to generate or export reports.") : error instanceof Error ? error.message : "Report service unavailable"); }
    finally { if (operation === sequence.current) setBusy(null); }
  }
  return <ReportView snapshot={visibleSnapshot} locale={locale} period={period} busy={busy} error={error} feedback={feedback} disabled={!siteId} showSummary={showSummary} onPeriodChange={changePeriod} onAction={action => { void act(action); }} />;
}
