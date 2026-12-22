"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, ClipboardCheck, Loader2, ShieldAlert } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { InlineFeedback, StatusBadge } from "@/shared/ui/feedback";
import { isUuid } from "@/shared/security/identifiers";
import type { Locale } from "@/shared/i18n";

export interface ConversationMessageItem {
  id: string;
  role: string;
  content: string;
  created_at: string;
}

interface SupportTaskRecord {
  id: string;
  conversation_id: string;
  state: "open" | "claimed" | "awaiting_customer" | "resolved" | string;
  priority: string;
  opened_at: string;
  claimed_at: string | null;
  first_reply_at: string | null;
  last_requested_at: string;
  last_reply_at: string | null;
  closed_at: string | null;
}

interface ConfirmedSourceRecord {
  id: string;
  conversation_id: string;
  message_id: string;
  reference: string;
  public_allowed: boolean;
  state: string;
  suggestion_id: string | null;
  last_error: string | null;
  created_at: string;
}

interface OperationsOverviewResponse {
  workspace: {
    id: string;
    open_task_count: number;
    tasks: SupportTaskRecord[];
    confirmed_sources: ConfirmedSourceRecord[];
  } | null;
}

function getCopy(locale: Locale) {
  if (locale === "zh") {
    return {
      panelLabel: "待办状态与可复用来源确认",
      panelTitle: "待办状态与来源确认",
      loading: "加载中",
      selectSite: "请先选择有效站点。",
      unavailable: "当前站点暂无运营待办权限或服务未就绪。",
      siteMismatch: "站点数据与当前工作区不匹配。",
      loadFailed: "无法读取运营待办状态，请稍后重试。",
      taskStatusLabel: "人工待办状态",
      noTask: "无关联待办",
      taskStates: { open: "待认领", claimed: "处理中", awaiting_customer: "等待访客", resolved: "运营已关闭" } as Record<string, string>,
      notePlaceholder: "处理备注（可选，至少 8 字）",
      noteAria: "待办处理备注",
      claim: "认领待办",
      resolve: "标记处理完成",
      claimedOk: "已认领该待办。",
      resolvedOk: "已记录运营关闭（不代表客户确认解决）。",
      taskFail: "待办状态更新失败，输入已保留。",
      sourceHeading: "确认已保存人工回复为可复用来源",
      sourceDesc: "仅已保存的人工回复可确认；确认后仅作为候选来源，不自动改动线上知识或公开发布。",
      confirmedList: (n: number) => `本会话已确认来源（${n}）`,
      publicDraftBadge: "可公开草稿",
      privateBadge: "仅私有客服",
      statusPrefix: "状态：",
      noHumanReplies: "当前会话暂无待确认的已保存人工回复。发送并保存人工回复后可在此确认。",
      selectReplyLabel: "选择已保存的人工回复",
      selectReplyPlaceholder: "请选择人工回复…",
      refLabel: "事实依据说明（3–500 字）",
      refPlaceholder: "例如：配送政策页 2026-11 核对",
      confirmFactsText: "确认该人工回复事实准确，不包含私密个案承诺。",
      allowReuseText: "允许将该回复作为内部客服知识修订来源。",
      publicLegend: "公开内容复用许可（必选）",
      publicPrivate: "仅内部客服使用（禁止用于公开 FAQ）",
      publicAllowed: "允许用于未发布的公开 FAQ 草稿",
      submitIdle: "确认可复用来源",
      submitBusy: "提交确认中…",
      errSelectMsg: "请选择一条已保存的人工回复。",
      errRefLen: "来源依据说明需为 3–500 个字符。",
      errChecks: "请逐项确认事实正确、允许复用及是否允许公开。",
      errConfirm: "确认来源失败，表单内容已保留，可直接重试。",
      okPublic: "已确认人工回复为可复用来源（允许用于公开草稿，未自动发布）。",
      okPrivate: "已确认人工回复为仅内部客服可复用来源（禁止公开）。",
    };
  }
  return {
    panelLabel: "Task status and reusable source confirmation",
    panelTitle: "Task & Source Review",
    loading: "Loading",
    selectSite: "Select a valid website first.",
    unavailable: "Support operations are unavailable or not permitted for this website.",
    siteMismatch: "Operations workspace does not match the selected website.",
    loadFailed: "Could not load support task status. Please try again.",
    taskStatusLabel: "Handoff task status",
    noTask: "No linked task",
    taskStates: { open: "Open", claimed: "Claimed", awaiting_customer: "Awaiting customer", resolved: "Resolved by owner" } as Record<string, string>,
    notePlaceholder: "Task note (optional, min 8 chars)",
    noteAria: "Support task note",
    claim: "Claim task",
    resolve: "Mark resolved",
    claimedOk: "Task claimed.",
    resolvedOk: "Marked resolved by owner (does not confirm customer outcome).",
    taskFail: "Failed to update task status. Your input has been preserved.",
    sourceHeading: "Confirm saved human reply as reusable source",
    sourceDesc: "Only saved human replies can be confirmed. Confirmed replies become reviewable candidates and never auto-publish.",
    confirmedList: (n: number) => `Confirmed sources in this thread (${n})`,
    publicDraftBadge: "Public draft OK",
    privateBadge: "Private only",
    statusPrefix: "State: ",
    noHumanReplies: "No unconfirmed saved human replies in this thread yet. Save a human reply first.",
    selectReplyLabel: "Select saved human reply",
    selectReplyPlaceholder: "Choose a saved reply…",
    refLabel: "Fact reference (3–500 chars)",
    refPlaceholder: "e.g., Shipping policy verified 2026-11",
    confirmFactsText: "I confirm this human reply is factually accurate and contains no private one-off promises.",
    allowReuseText: "Allow reusing this reply as an internal support knowledge candidate.",
    publicLegend: "Public FAQ reuse permission (required)",
    publicPrivate: "Internal support only (block from public FAQ drafts)",
    publicAllowed: "Allow for unpublished public FAQ drafts",
    submitIdle: "Confirm reusable source",
    submitBusy: "Confirming…",
    errSelectMsg: "Select a saved human reply first.",
    errRefLen: "Fact reference must be 3–500 characters.",
    errChecks: "Confirm factual accuracy, reuse permission, and public reuse choice.",
    errConfirm: "Failed to confirm source. Your form inputs were preserved for retry.",
    okPublic: "Confirmed as reusable source (eligible for unpublished public FAQ drafts).",
    okPrivate: "Confirmed as internal-only reusable source (blocked from public FAQ drafts).",
  };
}

const taskStateTone: Record<string, "success" | "warning" | "danger" | "neutral"> = {
  open: "warning",
  claimed: "warning",
  awaiting_customer: "neutral",
  resolved: "success",
};

export function ConversationOperationsPanel({
  siteId,
  conversationId,
  messages,
  locale,
}: {
  siteId: string;
  conversationId: string;
  messages: ConversationMessageItem[];
  locale: Locale;
}) {
  const c = getCopy(locale);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState("");
  const [task, setTask] = useState<SupportTaskRecord | null>(null);
  const [confirmedSources, setConfirmedSources] = useState<ConfirmedSourceRecord[]>([]);

  const [taskNote, setTaskNote] = useState("");
  const [taskBusy, setTaskBusy] = useState<"claim" | "resolve" | null>(null);
  const [taskFeedback, setTaskFeedback] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const taskAttempt = useRef<{ fingerprint: string; key: string } | null>(null);

  const [messageId, setMessageId] = useState("");
  const [reference, setReference] = useState("");
  const [confirmFacts, setConfirmFacts] = useState(false);
  const [allowReuse, setAllowReuse] = useState(false);
  const [publicChoice, setPublicChoice] = useState<"" | "private" | "public">("");
  const [sourceBusy, setSourceBusy] = useState(false);
  const [sourceFeedback, setSourceFeedback] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const sourceAttempt = useRef<{ fingerprint: string; key: string } | null>(null);

  const validSite = isUuid(siteId);

  const loadOverview = useCallback(async (signal?: AbortSignal) => {
    if (!validSite) {
      setLoading(false);
      setUnavailable(c.selectSite);
      return;
    }
    setLoading(true);
    setUnavailable("");
    try {
      const res = await fetch(`/api/operations?site_id=${encodeURIComponent(siteId)}`, { signal });
      const data = await res.json().catch(() => ({}));
      if (signal?.aborted) return;
      if (!res.ok) {
        setUnavailable(typeof data.error === "string" ? data.error : c.unavailable);
        setTask(null);
        setConfirmedSources([]);
        return;
      }
      const overview = data as OperationsOverviewResponse;
      const ws = overview.workspace;
      if (!ws || ws.id !== siteId) {
        setUnavailable(c.siteMismatch);
        setTask(null);
        setConfirmedSources([]);
        return;
      }
      setTask(ws.tasks.find((item) => item.conversation_id === conversationId) || null);
      setConfirmedSources(ws.confirmed_sources.filter((item) => item.conversation_id === conversationId));
    } catch {
      if (!signal?.aborted) setUnavailable(c.loadFailed);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteId, conversationId, validSite]);

  useEffect(() => {
    const controller = new AbortController();
    setTaskFeedback(null);
    setSourceFeedback(null);
    setTaskNote("");
    setMessageId("");
    setReference("");
    setConfirmFacts(false);
    setAllowReuse(false);
    setPublicChoice("");
    taskAttempt.current = null;
    sourceAttempt.current = null;
    void loadOverview(controller.signal);
    return () => controller.abort();
  }, [loadOverview]);

  const confirmedMessageIds = useMemo(
    () => new Set(confirmedSources.map((s) => s.message_id)),
    [confirmedSources]
  );

  const eligibleHumanReplies = useMemo(
    () => messages.filter((m) => m.role === "admin" && isUuid(m.id) && !confirmedMessageIds.has(m.id)),
    [messages, confirmedMessageIds]
  );

  useEffect(() => {
    if (messageId && !eligibleHumanReplies.some((m) => m.id === messageId)) {
      setMessageId("");
    }
  }, [eligibleHumanReplies, messageId]);

  async function runTaskAction(action: "claim" | "resolve") {
    if (!task || taskBusy || !validSite) return;
    const trimmedNote = taskNote.trim();
    const note =
      trimmedNote.length >= 8
        ? trimmedNote
        : action === "claim"
        ? "Owner claimed this support task"
        : "Owner resolved this support task";
    const fingerprint = JSON.stringify({ siteId, action, taskId: task.id, note });
    if (!taskAttempt.current || taskAttempt.current.fingerprint !== fingerprint) {
      taskAttempt.current = { fingerprint, key: crypto.randomUUID() };
    }
    setTaskBusy(action);
    setTaskFeedback(null);
    try {
      const res = await fetch("/api/operations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": taskAttempt.current.key,
        },
        body: JSON.stringify({ site_id: siteId, action, task_id: task.id, note }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(typeof data.error === "string" ? data.error : c.taskFail);
      }
      taskAttempt.current = null;
      setTaskNote("");
      setTaskFeedback({ tone: "success", text: action === "claim" ? c.claimedOk : c.resolvedOk });
      await loadOverview();
    } catch (err) {
      setTaskFeedback({ tone: "danger", text: err instanceof Error ? err.message : c.taskFail });
    } finally {
      setTaskBusy(null);
    }
  }

  async function submitConfirmSource(event: React.FormEvent) {
    event.preventDefault();
    if (sourceBusy || !validSite) return;
    const cleanRef = reference.trim();
    if (!isUuid(messageId)) {
      setSourceFeedback({ tone: "danger", text: c.errSelectMsg });
      return;
    }
    if (cleanRef.length < 3 || cleanRef.length > 500) {
      setSourceFeedback({ tone: "danger", text: c.errRefLen });
      return;
    }
    if (!confirmFacts || !allowReuse || !publicChoice) {
      setSourceFeedback({ tone: "danger", text: c.errChecks });
      return;
    }

    const publicAllowed = publicChoice === "public";
    const fingerprint = JSON.stringify({
      siteId,
      action: "confirm_source",
      messageId,
      reference: cleanRef,
      publicAllowed,
    });
    if (!sourceAttempt.current || sourceAttempt.current.fingerprint !== fingerprint) {
      sourceAttempt.current = { fingerprint, key: crypto.randomUUID() };
    }

    setSourceBusy(true);
    setSourceFeedback(null);
    try {
      const res = await fetch("/api/operations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": sourceAttempt.current.key,
        },
        body: JSON.stringify({
          site_id: siteId,
          action: "confirm_source",
          message_id: messageId,
          reference: cleanRef,
          confirm_facts: true,
          allow_reuse: true,
          public_allowed: publicAllowed,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(typeof data.error === "string" ? data.error : c.errConfirm);
      }
      sourceAttempt.current = null;
      setMessageId("");
      setReference("");
      setConfirmFacts(false);
      setAllowReuse(false);
      setPublicChoice("");
      setSourceFeedback({ tone: "success", text: publicAllowed ? c.okPublic : c.okPrivate });
      await loadOverview();
    } catch (err) {
      setSourceFeedback({ tone: "danger", text: err instanceof Error ? err.message : c.errConfirm });
    } finally {
      setSourceBusy(false);
    }
  }

  return (
    <aside
      data-ops-panel="true"
      aria-label={c.panelLabel}
      className="order-first xl:order-last w-full xl:w-80 shrink-0 border-b xl:border-b-0 xl:border-l border-border bg-background/60 p-4 overflow-y-auto space-y-5"
    >
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
          <ClipboardCheck className="w-4 h-4 text-ring" aria-hidden="true" />
          {c.panelTitle}
        </h4>
        {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" aria-label={c.loading} />}
      </div>

      {unavailable ? (
        <InlineFeedback tone="neutral">
          <span className="flex items-start gap-1.5 text-xs">
            <ShieldAlert className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
            {unavailable}
          </span>
        </InlineFeedback>
      ) : (
        <>
          <section className="space-y-3 border-b border-border pb-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">{c.taskStatusLabel}</span>
              {task ? (
                <StatusBadge tone={taskStateTone[task.state] || "neutral"}>
                  {c.taskStates[task.state] || task.state}
                </StatusBadge>
              ) : (
                <StatusBadge tone="neutral">{c.noTask}</StatusBadge>
              )}
            </div>

            {task && (
              <div className="space-y-2.5">
                <input
                  type="text"
                  value={taskNote}
                  onChange={(e) => setTaskNote(e.target.value)}
                  disabled={!!taskBusy}
                  placeholder={c.notePlaceholder}
                  aria-label={c.noteAria}
                  className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
                />
                <div className="flex flex-wrap gap-2">
                  {task.state === "open" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!!taskBusy}
                      onClick={() => void runTaskAction("claim")}
                    >
                      {taskBusy === "claim" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      {c.claim}
                    </Button>
                  )}
                  {task.state !== "resolved" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!!taskBusy}
                      onClick={() => void runTaskAction("resolve")}
                    >
                      {taskBusy === "resolve" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {c.resolve}
                    </Button>
                  )}
                </div>
              </div>
            )}

            {taskFeedback && <InlineFeedback tone={taskFeedback.tone}>{taskFeedback.text}</InlineFeedback>}
          </section>

          <section className="space-y-3">
            <div>
              <h5 className="text-xs font-semibold text-foreground">{c.sourceHeading}</h5>
              <p className="mt-1 text-[11px] leading-5 text-muted-foreground">{c.sourceDesc}</p>
            </div>

            {confirmedSources.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-muted-foreground">{c.confirmedList(confirmedSources.length)}</p>
                {confirmedSources.map((src) => (
                  <div key={src.id} className="rounded-lg border border-border bg-card p-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-foreground">{src.reference}</span>
                      <StatusBadge tone={src.public_allowed ? "success" : "neutral"}>
                        {src.public_allowed ? c.publicDraftBadge : c.privateBadge}
                      </StatusBadge>
                    </div>
                    <p className="text-[11px] text-muted-foreground">{c.statusPrefix}{src.state}</p>
                  </div>
                ))}
              </div>
            )}

            {eligibleHumanReplies.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
                {c.noHumanReplies}
              </p>
            ) : (
              <form onSubmit={submitConfirmSource} className="space-y-3">
                <div className="grid gap-1">
                  <label htmlFor="ops-source-msg" className="text-xs font-medium text-foreground">
                    {c.selectReplyLabel}
                  </label>
                  <select
                    id="ops-source-msg"
                    value={messageId}
                    onChange={(e) => setMessageId(e.target.value)}
                    disabled={sourceBusy}
                    className="w-full rounded-lg border border-border bg-card px-2.5 py-2 text-xs text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <option value="">{c.selectReplyPlaceholder}</option>
                    {eligibleHumanReplies.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.content.slice(0, 48)}
                        {m.content.length > 48 ? "…" : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid gap-1">
                  <label htmlFor="ops-source-ref" className="text-xs font-medium text-foreground">
                    {c.refLabel}
                  </label>
                  <input
                    id="ops-source-ref"
                    type="text"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    disabled={sourceBusy}
                    maxLength={500}
                    placeholder={c.refPlaceholder}
                    className="w-full rounded-lg border border-border bg-card px-2.5 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
                  />
                </div>

                <label className="flex items-start gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={confirmFacts}
                    onChange={(e) => setConfirmFacts(e.target.checked)}
                    disabled={sourceBusy}
                    className="mt-0.5 accent-purple-500"
                  />
                  <span>{c.confirmFactsText}</span>
                </label>

                <label className="flex items-start gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={allowReuse}
                    onChange={(e) => setAllowReuse(e.target.checked)}
                    disabled={sourceBusy}
                    className="mt-0.5 accent-purple-500"
                  />
                  <span>{c.allowReuseText}</span>
                </label>

                <fieldset className="space-y-1.5 rounded-lg border border-border bg-card p-2.5">
                  <legend className="px-1 text-[11px] font-medium text-foreground">{c.publicLegend}</legend>
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <input
                      type="radio"
                      name="public_allowed"
                      value="private"
                      checked={publicChoice === "private"}
                      onChange={() => setPublicChoice("private")}
                      disabled={sourceBusy}
                      className="accent-purple-500"
                    />
                    <span>{c.publicPrivate}</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <input
                      type="radio"
                      name="public_allowed"
                      value="public"
                      checked={publicChoice === "public"}
                      onChange={() => setPublicChoice("public")}
                      disabled={sourceBusy}
                      className="accent-purple-500"
                    />
                    <span>{c.publicAllowed}</span>
                  </label>
                </fieldset>

                {sourceFeedback && <InlineFeedback tone={sourceFeedback.tone}>{sourceFeedback.text}</InlineFeedback>}

                <Button
                  type="submit"
                  size="sm"
                  className="w-full"
                  disabled={sourceBusy || !messageId || !reference.trim() || !confirmFacts || !allowReuse || !publicChoice}
                >
                  {sourceBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {sourceBusy ? c.submitBusy : c.submitIdle}
                </Button>
              </form>
            )}
          </section>
        </>
      )}
    </aside>
  );
}
