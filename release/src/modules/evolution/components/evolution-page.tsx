"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  TrendingUp,
  TrendingDown,
  Minus,
  BookOpen,
  AlertTriangle,
  Clock,
  Check,
  X,
  Lock,
  Crown,
  Loader2,
  ChevronDown,
  ChevronUp,
  Filter,
  Dna,
} from "lucide-react";
import { useSite } from "@/components/site-context";

interface HealthData {
  quality_score: number | null;
  quality_trend: "improving" | "declining" | "stable";
  resolution_rate: number | null;
  active_entries: number;
  decaying_entries: number;
  pending_suggestions: number;
  snapshots: Snapshot[];
}

interface Snapshot {
  snapshot_date: string;
  avg_quality_score: number;
  resolution_rate: number;
  escalation_count: number;
  total_interactions: number;
}

interface TimelineEvent {
  id: string;
  event_type: string;
  description: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

interface ComparisonData {
  before: { avg_score: number; escalation_rate: number; count: number };
  after: { avg_score: number; escalation_rate: number; count: number };
  delta: { avg_score: number; escalation_rate: number; count: number };
  event: { id: string; event_type: string; description: string; created_at: string };
}

interface Suggestion {
  id: string;
  suggested_question: string;
  suggested_answer: string;
  suggestion_type: string;
  priority: string;
  frequency: number;
  context: Record<string, unknown>;
  created_at: string;
}

function getCurrentSiteId() {
  if (typeof window === "undefined") return "";
  return localStorage.getItem("current_site_id") || "";
}

const EVENT_TYPE_COLORS: Record<string, string> = {
  knowledge_evolved: "bg-purple-500/20 text-purple-400",
  qa_added: "bg-blue-500/20 text-blue-400",
  qa_approved: "bg-green-500/20 text-green-400",
  qa_rejected: "bg-red-500/20 text-red-400",
  gap_detected: "bg-amber-500/20 text-amber-400",
  quality_alert: "bg-orange-500/20 text-orange-400",
};

const PRIORITY_COLORS: Record<string, string> = {
  critical: "bg-destructive/20 text-destructive",
  high: "bg-orange-500/20 text-orange-400",
  medium: "bg-amber-500/20 text-amber-400",
  low: "bg-muted text-muted-foreground",
};

const SUGGESTION_TYPE_KEYS: Record<string, string> = {
  new_qa: "evo.type_new_qa",
  rewrite_qa: "evo.type_rewrite",
  update_classifier: "evo.type_classifier",
  knowledge_decay: "evo.type_decay",
};

export default function EvolutionPage() {
  const { membership, t, siteId: contextSiteId } = useSite();

  const [health, setHealth] = useState<HealthData | null>(null);
  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const [eventPage, setEventPage] = useState(1);
  const [eventPages, setEventPages] = useState(1);
  const [eventFilter, setEventFilter] = useState("");
  const [comparison, setComparison] = useState<ComparisonData | null>(null);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [timelineOpen, setTimelineOpen] = useState(true);
  const [trendsOpen, setTrendsOpen] = useState(true);
  const [comparisonOpen, setComparisonOpen] = useState(true);
  const [pendingOpen, setPendingOpen] = useState(true);

  const siteId = contextSiteId || getCurrentSiteId();

  const fetchHealth = useCallback(async () => {
    try {
      const res = await fetch(`/api/evolution/health?site_id=${siteId}`);
      if (res.ok) setHealth(await res.json());
    } catch { /* ignore */ }
  }, [siteId]);

  const fetchTimeline = useCallback(async () => {
    try {
      const params = new URLSearchParams({ site_id: siteId, page: String(eventPage), limit: "15" });
      if (eventFilter) params.set("type", eventFilter);
      const res = await fetch(`/api/evolution/timeline?${params}`);
      if (res.ok) {
        const data = await res.json();
        setEvents(data.events || []);
        setEventPages(data.pagination?.pages || 1);
      }
    } catch { /* ignore */ }
  }, [siteId, eventPage, eventFilter]);

  const fetchComparison = useCallback(async () => {
    try {
      const res = await fetch(`/api/evolution/compare?site_id=${siteId}`);
      if (res.ok) {
        const data = await res.json();
        if (data.event) setComparison(data);
      }
    } catch { /* ignore */ }
  }, [siteId]);

  const fetchSuggestions = useCallback(async () => {
    try {
      const res = await fetch(`/api/insights?site_id=${siteId}`);
      if (res.ok) {
        const data = await res.json();
        setSuggestions((data.suggestions || []).slice(0, 10));
      }
    } catch { /* ignore */ }
  }, [siteId]);

  useEffect(() => {
    if (!siteId) return;
    setLoading(true);
    Promise.all([fetchHealth(), fetchTimeline(), fetchComparison(), fetchSuggestions()]).finally(() =>
      setLoading(false)
    );
  }, [siteId, fetchHealth, fetchTimeline, fetchComparison, fetchSuggestions]);

  useEffect(() => {
    if (siteId) fetchTimeline();
  }, [eventPage, eventFilter, fetchTimeline, siteId]);

  async function handleSuggestion(id: string, action: "approve" | "reject") {
    await fetch("/api/insights", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ suggestion_id: id, action, site_id: siteId }),
    });
    setSuggestions((prev) => prev.filter((s) => s.id !== id));
    fetchHealth();
  }

  if (membership !== "premium") {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-center">
        <Lock className="w-12 h-12 text-muted-foreground/30 mb-4" />
        <h3 className="text-lg font-semibold text-foreground mb-2">{t("evo.premium_gate")}</h3>
        <p className="text-sm text-muted-foreground max-w-md">{t("evo.premium_gate_desc")}</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const trendIcon =
    health?.quality_trend === "improving" ? (
      <TrendingUp className="w-4 h-4 text-green-400" />
    ) : health?.quality_trend === "declining" ? (
      <TrendingDown className="w-4 h-4 text-red-400" />
    ) : (
      <Minus className="w-4 h-4 text-muted-foreground" />
    );

  const trendLabel =
    health?.quality_trend === "improving"
      ? t("evo.improving")
      : health?.quality_trend === "declining"
        ? t("evo.declining")
        : t("evo.stable");

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-1">
          <h2 className="text-2xl font-bold text-foreground">{t("evo.title")}</h2>
          <Crown className="w-5 h-5 text-amber-400" />
        </div>
        <p className="text-muted-foreground text-sm">{t("evo.subtitle")}</p>
      </div>

      {/* Health Overview Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <Activity className="w-4 h-4 text-primary" />
            <span className="text-xs text-muted-foreground">{t("evo.quality_score")}</span>
          </div>
          <p className="text-2xl font-bold text-foreground">
            {health?.quality_score != null ? (health.quality_score * 100).toFixed(0) + "%" : "—"}
          </p>
        </div>

        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            {trendIcon}
            <span className="text-xs text-muted-foreground">{t("evo.quality_trend")}</span>
          </div>
          <p className="text-lg font-semibold text-foreground">{trendLabel}</p>
        </div>

        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <Check className="w-4 h-4 text-green-400" />
            <span className="text-xs text-muted-foreground">{t("evo.resolution_rate")}</span>
          </div>
          <p className="text-2xl font-bold text-foreground">
            {health?.resolution_rate != null ? (health.resolution_rate * 100).toFixed(0) + "%" : "—"}
          </p>
        </div>

        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <BookOpen className="w-4 h-4 text-blue-400" />
            <span className="text-xs text-muted-foreground">{t("evo.active_entries")}</span>
          </div>
          <p className="text-2xl font-bold text-foreground">{health?.active_entries ?? 0}</p>
        </div>

        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            <span className="text-xs text-muted-foreground">{t("evo.decaying_entries")}</span>
          </div>
          <p className="text-2xl font-bold text-foreground">{health?.decaying_entries ?? 0}</p>
        </div>

        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <Clock className="w-4 h-4 text-purple-400" />
            <span className="text-xs text-muted-foreground">{t("evo.pending_suggestions")}</span>
          </div>
          <p className="text-2xl font-bold text-foreground">{health?.pending_suggestions ?? 0}</p>
        </div>
      </div>

      {/* Quality Trends Chart */}
      <div className="bg-card border border-border rounded-xl p-6 mb-8">
        <button
          onClick={() => setTrendsOpen(!trendsOpen)}
          className="flex items-center justify-between w-full text-left"
        >
          <div>
            <h3 className="font-semibold text-foreground">{t("evo.trends")}</h3>
            <p className="text-xs text-muted-foreground mt-0.5">{t("evo.trends_desc")}</p>
          </div>
          {trendsOpen ? (
            <ChevronUp className="w-4 h-4 text-muted-foreground" />
          ) : (
            <ChevronDown className="w-4 h-4 text-muted-foreground" />
          )}
        </button>
        {trendsOpen && (
          <div className="mt-4">
            {health?.snapshots && health.snapshots.length > 1 ? (
              <QualityChart snapshots={health.snapshots} t={t} />
            ) : (
              <div className="h-40 flex items-center justify-center text-sm text-muted-foreground">
                {t("evo.no_data")}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Version Comparison */}
      {comparison && (
        <div className="bg-card border border-border rounded-xl p-6 mb-8">
          <button
            onClick={() => setComparisonOpen(!comparisonOpen)}
            className="flex items-center justify-between w-full text-left"
          >
            <div>
              <h3 className="font-semibold text-foreground">{t("evo.comparison")}</h3>
              <p className="text-xs text-muted-foreground mt-0.5">{t("evo.comparison_desc")}</p>
            </div>
            {comparisonOpen ? (
              <ChevronUp className="w-4 h-4 text-muted-foreground" />
            ) : (
              <ChevronDown className="w-4 h-4 text-muted-foreground" />
            )}
          </button>
          {comparisonOpen && (
            <div className="mt-4">
              <div className="text-xs text-muted-foreground mb-3">
                {comparison.event.description} · {new Date(comparison.event.created_at).toLocaleDateString()}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left py-2 text-muted-foreground font-medium" />
                      <th className="text-right py-2 text-muted-foreground font-medium">{t("evo.before")}</th>
                      <th className="text-right py-2 text-muted-foreground font-medium">{t("evo.after")}</th>
                      <th className="text-right py-2 text-muted-foreground font-medium">{t("evo.delta")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-border/50">
                      <td className="py-2 text-foreground">{t("evo.avg_score")}</td>
                      <td className="py-2 text-right text-muted-foreground">
                        {(comparison.before.avg_score * 100).toFixed(1)}%
                      </td>
                      <td className="py-2 text-right text-foreground">
                        {(comparison.after.avg_score * 100).toFixed(1)}%
                      </td>
                      <td className={`py-2 text-right font-medium ${comparison.delta.avg_score > 0 ? "text-green-400" : comparison.delta.avg_score < 0 ? "text-red-400" : "text-muted-foreground"}`}>
                        {comparison.delta.avg_score > 0 ? "+" : ""}
                        {(comparison.delta.avg_score * 100).toFixed(1)}%
                      </td>
                    </tr>
                    <tr className="border-b border-border/50">
                      <td className="py-2 text-foreground">{t("evo.escalation_rate")}</td>
                      <td className="py-2 text-right text-muted-foreground">
                        {(comparison.before.escalation_rate * 100).toFixed(1)}%
                      </td>
                      <td className="py-2 text-right text-foreground">
                        {(comparison.after.escalation_rate * 100).toFixed(1)}%
                      </td>
                      <td className={`py-2 text-right font-medium ${comparison.delta.escalation_rate < 0 ? "text-green-400" : comparison.delta.escalation_rate > 0 ? "text-red-400" : "text-muted-foreground"}`}>
                        {comparison.delta.escalation_rate > 0 ? "+" : ""}
                        {(comparison.delta.escalation_rate * 100).toFixed(1)}%
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 text-foreground">{t("evo.interactions")}</td>
                      <td className="py-2 text-right text-muted-foreground">{comparison.before.count}</td>
                      <td className="py-2 text-right text-foreground">{comparison.after.count}</td>
                      <td className="py-2 text-right text-muted-foreground">
                        {comparison.delta.count > 0 ? "+" : ""}
                        {comparison.delta.count}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Evolution Timeline */}
      <div className="bg-card border border-border rounded-xl p-6 mb-8">
        <button
          onClick={() => setTimelineOpen(!timelineOpen)}
          className="flex items-center justify-between w-full text-left"
        >
          <h3 className="font-semibold text-foreground">{t("evo.timeline")}</h3>
          {timelineOpen ? (
            <ChevronUp className="w-4 h-4 text-muted-foreground" />
          ) : (
            <ChevronDown className="w-4 h-4 text-muted-foreground" />
          )}
        </button>
        {timelineOpen && (
          <div className="mt-4">
            {/* Filters */}
            <div className="flex items-center gap-2 mb-4">
              <Filter className="w-3.5 h-3.5 text-muted-foreground" />
              {[
                { value: "", label: t("evo.filter_all") },
                { value: "knowledge_evolved", label: t("evo.filter_knowledge") },
                { value: "qa_added,qa_approved,qa_rejected", label: t("evo.filter_qa") },
                { value: "quality_alert,gap_detected", label: t("evo.filter_quality") },
              ].map((f) => (
                <button
                  key={f.value}
                  onClick={() => { setEventFilter(f.value); setEventPage(1); }}
                  className={`px-2.5 py-1 rounded-md text-xs transition-colors ${
                    eventFilter === f.value
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {events.length === 0 ? (
              <div className="py-12 text-center">
                <Dna className="w-10 h-10 mx-auto mb-3 text-muted-foreground/30" />
                <p className="text-sm text-muted-foreground">{t("evo.timeline_empty")}</p>
              </div>
            ) : (
              <div className="relative">
                <div className="absolute left-4 top-0 bottom-0 w-px bg-border" />
                <div className="space-y-4">
                  {events.map((ev) => (
                    <div key={ev.id} className="flex gap-4 relative">
                      <div className="w-8 h-8 rounded-full bg-muted border-2 border-border flex items-center justify-center flex-shrink-0 z-10">
                        <Activity className="w-3.5 h-3.5 text-muted-foreground" />
                      </div>
                      <div className="flex-1 pb-2">
                        <div className="flex items-center gap-2 mb-1">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-medium ${
                              EVENT_TYPE_COLORS[ev.event_type] || "bg-muted text-muted-foreground"
                            }`}
                          >
                            {ev.event_type.replace(/_/g, " ")}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {new Date(ev.created_at).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-sm text-foreground">{ev.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Pagination */}
            {eventPages > 1 && (
              <div className="flex items-center justify-center gap-2 mt-4">
                <button
                  onClick={() => setEventPage((p) => Math.max(1, p - 1))}
                  disabled={eventPage <= 1}
                  className="px-3 py-1 text-xs rounded-md bg-muted text-muted-foreground hover:text-foreground disabled:opacity-40"
                >
                  ←
                </button>
                <span className="text-xs text-muted-foreground">
                  {eventPage} / {eventPages}
                </span>
                <button
                  onClick={() => setEventPage((p) => Math.min(eventPages, p + 1))}
                  disabled={eventPage >= eventPages}
                  className="px-3 py-1 text-xs rounded-md bg-muted text-muted-foreground hover:text-foreground disabled:opacity-40"
                >
                  →
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Pending Approvals */}
      <div className="bg-card border border-border rounded-xl p-6">
        <button
          onClick={() => setPendingOpen(!pendingOpen)}
          className="flex items-center justify-between w-full text-left"
        >
          <div>
            <h3 className="font-semibold text-foreground">
              {t("evo.pending")} {suggestions.length > 0 && `(${suggestions.length})`}
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">{t("evo.pending_desc")}</p>
          </div>
          {pendingOpen ? (
            <ChevronUp className="w-4 h-4 text-muted-foreground" />
          ) : (
            <ChevronDown className="w-4 h-4 text-muted-foreground" />
          )}
        </button>
        {pendingOpen && (
          <div className="mt-4">
            {suggestions.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted-foreground">{t("evo.no_data")}</div>
            ) : (
              <div className="space-y-3">
                {suggestions.map((s) => (
                  <div key={s.id} className="bg-background border border-border rounded-lg p-4">
                    <div className="flex items-start justify-between">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-2 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-medium ${
                              PRIORITY_COLORS[s.priority] || PRIORITY_COLORS.low
                            }`}
                          >
                            {s.priority}
                          </span>
                          <span className="px-2 py-0.5 bg-muted rounded-md text-[10px] text-muted-foreground">
                            {t(SUGGESTION_TYPE_KEYS[s.suggestion_type] || "evo.type_new_qa")}
                          </span>
                          {s.frequency > 1 && (
                            <span className="text-[10px] text-muted-foreground">
                              ×{s.frequency}
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-medium text-foreground truncate">
                          Q: {s.suggested_question}
                        </p>
                        <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                          A: {s.suggested_answer}
                        </p>
                      </div>
                      <div className="flex gap-1 ml-3 flex-shrink-0">
                        <button
                          onClick={() => handleSuggestion(s.id, "approve")}
                          className="p-2 text-green-400 hover:bg-green-400/10 rounded-lg transition-colors"
                          title={t("evo.approve")}
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleSuggestion(s.id, "reject")}
                          className="p-2 text-red-400 hover:bg-red-400/10 rounded-lg transition-colors"
                          title={t("evo.reject")}
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function QualityChart({ snapshots, t }: { snapshots: Snapshot[]; t: (k: string) => string }) {
  const width = 700;
  const height = 200;
  const padding = { top: 20, right: 20, bottom: 30, left: 45 };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;

  const scores = snapshots.map((s) => s.avg_quality_score ?? 0);
  const resRates = snapshots.map((s) => s.resolution_rate ?? 0);
  const maxY = Math.max(1, ...scores, ...resRates);
  const minY = Math.min(0, ...scores, ...resRates);
  const rangeY = maxY - minY || 1;

  function toX(i: number) {
    return padding.left + (i / (snapshots.length - 1)) * chartW;
  }
  function toY(v: number) {
    return padding.top + chartH - ((v - minY) / rangeY) * chartH;
  }

  function polyline(values: number[]) {
    return values.map((v, i) => `${toX(i)},${toY(v)}`).join(" ");
  }

  const yTicks = [0, 0.25, 0.5, 0.75, 1].filter((v) => v >= minY && v <= maxY);

  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full max-w-[700px]" preserveAspectRatio="xMidYMid meet">
        {/* Grid lines */}
        {yTicks.map((v) => (
          <g key={v}>
            <line
              x1={padding.left}
              y1={toY(v)}
              x2={width - padding.right}
              y2={toY(v)}
              stroke="currentColor"
              className="text-border"
              strokeDasharray="4 4"
              strokeWidth={0.5}
            />
            <text
              x={padding.left - 6}
              y={toY(v) + 3}
              textAnchor="end"
              className="fill-muted-foreground"
              fontSize={10}
            >
              {(v * 100).toFixed(0)}%
            </text>
          </g>
        ))}

        {/* X axis labels */}
        {snapshots.map((s, i) => {
          if (snapshots.length > 15 && i % Math.ceil(snapshots.length / 7) !== 0 && i !== snapshots.length - 1)
            return null;
          const d = new Date(s.snapshot_date);
          const label = `${d.getMonth() + 1}/${d.getDate()}`;
          return (
            <text
              key={i}
              x={toX(i)}
              y={height - 5}
              textAnchor="middle"
              className="fill-muted-foreground"
              fontSize={10}
            >
              {label}
            </text>
          );
        })}

        {/* Quality score line */}
        <polyline
          points={polyline(scores)}
          fill="none"
          stroke="#a855f7"
          strokeWidth={2}
          strokeLinejoin="round"
        />

        {/* Resolution rate line */}
        <polyline
          points={polyline(resRates)}
          fill="none"
          stroke="#3b82f6"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeDasharray="6 3"
        />

        {/* Dots for quality score */}
        {scores.map((v, i) => (
          <circle key={`s-${i}`} cx={toX(i)} cy={toY(v)} r={2.5} fill="#a855f7" />
        ))}
      </svg>
      {/* Legend */}
      <div className="flex items-center gap-6 mt-2 justify-center">
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-0.5 bg-purple-500 rounded" />
          <span className="text-xs text-muted-foreground">{t("evo.quality_score")}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-0.5 bg-blue-500 rounded border-dashed" style={{ borderTopWidth: 1 }} />
          <span className="text-xs text-muted-foreground">{t("evo.resolution_rate")}</span>
        </div>
      </div>
    </div>
  );
}
