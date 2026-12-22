"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { InlineFeedback, StatusBadge } from "@/shared/ui/feedback";
import { isUuid } from "@/shared/security/identifiers";
import type { Locale } from "@/shared/i18n";
import type { KnowledgeItem } from "@/modules/knowledge/versions/contracts";
import type { KnowledgeVersion, WorkspaceState } from "@/modules/knowledge/versions/client-contracts";

export interface PublicSourceSelectionState {
  versionId: string | null;
  selectedIds: string[];
  confirmed: boolean;
}

interface OpsSourceMeta {
  id: string;
  public_allowed: boolean;
}

function getCopy(locale: Locale) {
  if (locale === "zh") {
    return {
      regionLabel: "公开 FAQ 活动知识来源选择",
      heading: "选择当前站点可用于公开草稿的活动来源（1–10 项，默认不勾选）",
      desc: "仅展示当前站点已启用、事实已确认、未过期且允许公开的来源；生成结果仅为未发布草稿。",
      selectedCount: (n: number) => `已选 ${n} / 10`,
      refresh: "刷新来源",
      loading: "正在读取当前站点活动知识来源…",
      selectSite: "请先选择有效品牌站点。",
      errState: "无法读取当前站点活动知识版本。",
      errNoActive: "当前站点尚未启用版本化知识，请先在知识库初始化并启用版本。",
      errVersion: "无法读取活动知识来源明细。",
      errLoad: "读取活动知识来源失败，请重试。",
      emptySources: (skipped: number) => `当前活动知识版本中没有可用于公开草稿的来源（已过滤 ${skipped} 项未确认、私有或过期条目）。`,
      skippedNote: (skipped: number) => `已自动排除 ${skipped} 项旧版未确认、已停用、过期或禁止公开的私有来源。`,
      confirmPrefix: "我已核对所选来源均为当前站点可公开事实，确认仅用于生成",
      confirmStrong: "未发布",
      confirmSuffix: "的公开 FAQ 草稿（不会自动发布到品牌网站）。",
      kinds: {
        brand_document: "品牌文档",
        manual_confirmation: "人工确认资料",
        human_resolution: "已许可人工回复",
        legacy: "旧版未确认",
      } as Record<KnowledgeItem["source"]["kind"], string>,
    };
  }
  return {
    regionLabel: "Active public sources for FAQ draft",
    heading: "Select active public sources for this site (1–10 items, unchecked by default)",
    desc: "Only enabled, fact-confirmed, unexpired sources approved for public reuse are listed. Output is always an unpublished draft.",
    selectedCount: (n: number) => `Selected ${n} / 10`,
    refresh: "Refresh sources",
    loading: "Loading active knowledge sources…",
    selectSite: "Select a valid website first.",
    errState: "Could not load active knowledge version for this website.",
    errNoActive: "No active versioned knowledge yet. Initialize and activate a version in Knowledge Base first.",
    errVersion: "Could not load active knowledge source details.",
    errLoad: "Failed to load active knowledge sources. Please try again.",
    emptySources: (skipped: number) => `No eligible public sources in the active version (${skipped} unconfirmed, private, or expired items excluded).`,
    skippedNote: (skipped: number) => `Excluded ${skipped} legacy, disabled, expired, or private sources automatically.`,
    confirmPrefix: "I confirm the selected sources are approved public facts for this site and will only be used to generate an ",
    confirmStrong: "unpublished",
    confirmSuffix: " FAQ draft (no automatic publishing).",
    kinds: {
      brand_document: "Brand doc",
      manual_confirmation: "Manual confirmation",
      human_resolution: "Approved human reply",
      legacy: "Legacy",
    } as Record<KnowledgeItem["source"]["kind"], string>,
  };
}

export function PublicSourceSelector({
  siteId,
  disabled,
  locale,
  value,
  onChange,
}: {
  siteId: string;
  disabled: boolean;
  locale: Locale;
  value: PublicSourceSelectionState;
  onChange: (next: PublicSourceSelectionState) => void;
}) {
  const c = getCopy(locale);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [eligibleItems, setEligibleItems] = useState<KnowledgeItem[]>([]);
  const [skippedCount, setSkippedCount] = useState(0);

  const loadSources = useCallback(async (signal?: AbortSignal) => {
    onChange({ versionId: null, selectedIds: [], confirmed: false });
    if (!isUuid(siteId)) {
      setLoading(false);
      setEligibleItems([]);
      setLoadError(c.selectSite);
      return;
    }

    setLoading(true);
    setLoadError("");
    try {
      const stateRes = await fetch(`/api/knowledge/versions?site_id=${encodeURIComponent(siteId)}`, { signal });
      const stateData = await stateRes.json().catch(() => ({}));
      if (signal?.aborted) return;
      if (!stateRes.ok) {
        setEligibleItems([]);
        setLoadError(typeof stateData.error === "string" ? stateData.error : c.errState);
        return;
      }

      const state = stateData as WorkspaceState;
      if (!state.active_version_id) {
        setEligibleItems([]);
        setLoadError(c.errNoActive);
        return;
      }

      const [verRes, opsRes] = await Promise.all([
        fetch(
          `/api/knowledge/versions?site_id=${encodeURIComponent(siteId)}&version_id=${encodeURIComponent(state.active_version_id)}`,
          { signal }
        ),
        fetch(`/api/operations?site_id=${encodeURIComponent(siteId)}`, { signal }).catch(() => null),
      ]);
      if (signal?.aborted) return;

      const verData = await verRes.json().catch(() => ({}));
      if (!verRes.ok) {
        setEligibleItems([]);
        setLoadError(typeof verData.error === "string" ? verData.error : c.errVersion);
        return;
      }

      const publicHumanIds = new Set<string>();
      if (opsRes && opsRes.ok) {
        const opsData = await opsRes.json().catch(() => null);
        const sources: OpsSourceMeta[] = opsData?.workspace?.confirmed_sources || [];
        for (const s of sources) {
          if (s.public_allowed === true && isUuid(s.id)) {
            publicHumanIds.add(s.id.toLowerCase());
          }
        }
      }

      const version = verData as KnowledgeVersion;
      const now = Date.now();
      const eligible: KnowledgeItem[] = [];
      let skipped = 0;

      for (const item of version.payload?.items || []) {
        const expired =
          item.source.expires_at !== null &&
          (!Number.isFinite(Date.parse(item.source.expires_at)) || Date.parse(item.source.expires_at) <= now);
        if (!item.enabled || item.source.confirmed !== true || item.source.kind === "legacy" || expired) {
          skipped++;
          continue;
        }
        if (item.source.kind === "human_resolution") {
          const refMatch = /^human_resolution:([0-9a-f-]{36})(?: · |$)/i.exec(item.source.reference);
          const refId = refMatch?.[1]?.toLowerCase();
          if (!refId || !publicHumanIds.has(refId)) {
            skipped++;
            continue;
          }
        }
        eligible.push(item);
      }

      setEligibleItems(eligible);
      setSkippedCount(skipped);
      onChange({ versionId: version.id, selectedIds: [], confirmed: false });
    } catch {
      if (!signal?.aborted) {
        setEligibleItems([]);
        setLoadError(c.errLoad);
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteId]);

  useEffect(() => {
    const controller = new AbortController();
    void loadSources(controller.signal);
    return () => controller.abort();
  }, [loadSources]);

  function toggleItem(id: string) {
    if (disabled) return;
    const exists = value.selectedIds.includes(id);
    if (exists) {
      onChange({ ...value, selectedIds: value.selectedIds.filter((x) => x !== id), confirmed: false });
    } else {
      if (value.selectedIds.length >= 10) return;
      onChange({ ...value, selectedIds: [...value.selectedIds, id], confirmed: false });
    }
  }

  return (
    <div data-public-source-selector="true" className="mt-5 border-t border-border pt-5 space-y-3" aria-label={c.regionLabel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-medium text-foreground">{c.heading}</h4>
          <p className="text-xs text-muted-foreground mt-0.5">{c.desc}</p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge tone={value.selectedIds.length > 0 ? "success" : "neutral"}>
            {c.selectedCount(value.selectedIds.length)}
          </StatusBadge>
          <Button type="button" variant="ghost" size="sm" disabled={loading || disabled} onClick={() => void loadSources()}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            {c.refresh}
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          {c.loading}
        </div>
      ) : loadError ? (
        <InlineFeedback tone="warning">{loadError}</InlineFeedback>
      ) : eligibleItems.length === 0 ? (
        <InlineFeedback tone="neutral">{c.emptySources(skippedCount)}</InlineFeedback>
      ) : (
        <>
          <div className="grid gap-2 max-h-60 overflow-y-auto pr-1">
            {eligibleItems.map((item) => {
              const checked = value.selectedIds.includes(item.id);
              const limitReached = !checked && value.selectedIds.length >= 10;
              return (
                <label
                  key={item.id}
                  className={`flex items-start gap-3 rounded-lg border px-3 py-2.5 text-xs transition-colors ${
                    checked
                      ? "border-ring bg-muted/70"
                      : "border-border bg-background hover:border-muted-foreground/40"
                  } ${limitReached || disabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled || limitReached}
                    onChange={() => toggleItem(item.id)}
                    className="mt-0.5 accent-purple-500"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-foreground">{item.title}</span>
                      <StatusBadge tone="neutral">
                        {c.kinds[item.source.kind] || item.source.kind}
                      </StatusBadge>
                    </div>
                    <p className="mt-1 line-clamp-2 text-muted-foreground">{item.content}</p>
                  </div>
                </label>
              );
            })}
          </div>

          {skippedCount > 0 && (
            <p className="text-[11px] text-muted-foreground">{c.skippedNote(skippedCount)}</p>
          )}

          <label className="flex items-start gap-2.5 rounded-lg border border-border bg-background px-3 py-2.5 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={value.confirmed}
              disabled={disabled || value.selectedIds.length === 0}
              onChange={(e) => onChange({ ...value, confirmed: e.target.checked })}
              className="mt-0.5 accent-purple-500"
            />
            <span>
              {c.confirmPrefix}
              <strong>{c.confirmStrong}</strong>
              {c.confirmSuffix}
            </span>
          </label>
        </>
      )}
    </div>
  );
}
