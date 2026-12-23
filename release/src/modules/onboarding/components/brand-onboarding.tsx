"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Globe,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { useSite } from "@/components/site-context";
import { Button } from "@/shared/ui/button";
import { TextField, TextAreaField, SelectField } from "@/shared/ui/field";
import { PageHeading } from "@/shared/ui/panel";
import { InlineFeedback } from "@/shared/ui/feedback";
import { requestJson } from "@/shared/http/client";
import type { BrandOnboardingState } from "../client-contracts";
import { brandOnboardingCopy } from "./brand-onboarding-copy";

const stepIcons = [Globe, ShieldCheck, BookOpen, Terminal, Rocket] as const;

const primaryPillClass =
  "group inline-flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-gradient-to-r from-[#7c3aed] to-[#9333ea] px-6 text-sm font-medium text-white shadow-[0_12px_28px_-8px_rgba(124,58,237,0.48)] transition-all duration-200 hover:from-[#8b5cf6] hover:to-[#a855f7] active:scale-[0.985] disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c084fc] sm:w-auto";

const secondaryPillClass =
  "inline-flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full border border-white/12 bg-white/[0.03] px-5 text-sm font-medium text-[#fafafa] transition-all duration-200 hover:border-white/22 hover:bg-white/[0.07] active:scale-[0.985] disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c084fc] sm:w-auto";

export default function BrandOnboarding({ newSite = false }: { newSite?: boolean }) {
  const context = useSite();
  const [createdMessage, setCreatedMessage] = useState("");
  const siteId = newSite ? "" : context.siteId;
  const currentSite = newSite ? null : context.currentSite;
  return (
    <BrandOnboardingInner
      key={`${siteId || "new"}:${currentSite?.name || ""}:${currentSite?.domain || ""}`}
      newSite={newSite}
      siteId={siteId}
      currentSite={currentSite}
      initialFeedback={siteId ? createdMessage : ""}
      onWorkspaceCreated={setCreatedMessage}
    />
  );
}

function BrandOnboardingInner({
  newSite,
  siteId,
  currentSite,
  initialFeedback,
  onWorkspaceCreated,
}: {
  newSite: boolean;
  siteId: string;
  currentSite: ReturnType<typeof useSite>["currentSite"];
  initialFeedback: string;
  onWorkspaceCreated: (message: string) => void;
}) {
  const context = useSite();
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const copy = brandOnboardingCopy[context.locale];
  const steps = [
    copy.websiteGoals,
    copy.authorization,
    copy.brandKnowledge,
    copy.installAndTest,
    copy.launch,
  ];
  const { refreshSite } = context;

  const [step, setStep] = useState(0);
  const [data, setData] = useState<BrandOnboardingState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState(initialFeedback);
  const [name, setName] = useState(currentSite?.name || "");
  const [domain, setDomain] = useState(currentSite?.domain || "");
  const [market, setMarket] = useState("United States");
  const [objective, setObjective] = useState("purchase");
  const [authorized, setAuthorized] = useState(false);
  const [url, setUrl] = useState("");
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [evidence, setEvidence] = useState("");

  const current = useRef(siteId);
  const creation = useRef<{ body: string; key: string } | null>(null);

  const load = useCallback(async () => {
    if (!siteId) return;
    const target = siteId;
    try {
      const value = await requestJson<BrandOnboardingState>(
        "/api/onboarding?site_id=" + encodeURIComponent(siteId),
        { cache: "no-store" },
      );
      if (current.current === target) {
        setData(value);
        setMarket(value.market || "United States");
        setObjective(value.objective || "purchase");
        setAuthorized(!!value.authorization_declared_at);
        setUrl(value.domain?.includes("://") ? value.domain : "https://" + (value.domain || ""));
      }
    } catch (e) {
      if (current.current === target) {
        setError(e instanceof Error ? e.message : copy.loadError);
      }
    }
  }, [siteId, copy.loadError]);

  useEffect(() => {
    current.current = siteId;
    if (!siteId) return;
    let active = true;
    requestJson<BrandOnboardingState>(
      "/api/onboarding?site_id=" + encodeURIComponent(siteId),
      { cache: "no-store" },
    )
      .then((value) => {
        if (!active || current.current !== siteId) return;
        setData(value);
        setMarket(value.market || "United States");
        setObjective(value.objective || "purchase");
        setAuthorized(!!value.authorization_declared_at);
        setUrl(value.domain?.includes("://") ? value.domain : "https://" + (value.domain || ""));
      })
      .catch((e) => {
        if (!active || current.current !== siteId) return;
        setError(e instanceof Error ? e.message : copy.loadError);
      });
    return () => {
      active = false;
    };
  }, [siteId, copy.loadError]);

  async function action(
    actionName: string,
    input: Record<string, unknown> = {},
    advance = false,
  ) {
    if (busy || !siteId) return;
    setBusy(true);
    setError("");
    setFeedback("");
    const target = siteId;
    try {
      const value = await requestJson<BrandOnboardingState>("/api/onboarding", {
        method: "POST",
        body: JSON.stringify({ ...input, site_id: siteId, action: actionName }),
      });
      if (target !== current.current) return;
      setData(value);
      if (advance) setStep((v) => Math.min(4, v + 1));
      else setFeedback(actionName === "accept" ? copy.savedLaunch : copy.savedCheck);
    } catch (e) {
      if (target === current.current) {
        setError(e instanceof Error ? e.message : copy.actionError);
      }
    } finally {
      if (target === current.current) setBusy(false);
    }
  }

  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const body = JSON.stringify({
        name,
        domain,
        settings: { widget_color: "#7c3aed", ai_provider: "deepseek" },
      });
      if (creation.current?.body !== body) {
        creation.current = { body, key: crypto.randomUUID() };
      }
      const result = await requestJson<{ site: { id: string } }>("/api/sites", {
        method: "POST",
        headers: { "Idempotency-Key": creation.current.key },
        body,
      });
      try {
        localStorage.setItem("current_site_id", result.site.id);
      } catch {}
      onWorkspaceCreated(copy.workspaceCreated);
      await refreshSite();
      if (newSite) router.replace("/dashboard/onboarding");
      setFeedback(copy.workspaceCreated);
    } catch (e) {
      setError(e instanceof Error ? e.message : copy.createError);
    } finally {
      setBusy(false);
    }
  }

  if (siteId && ((!data && !error) || (data && data.id !== siteId))) {
    return <InlineFeedback busy>{copy.loading}</InlineFeedback>;
  }

  const embed = currentSite
    ? `<script src="${typeof window === "undefined" ? "" : window.location.origin}/widget.js" data-api-key="${currentSite.api_key}"></script>`
    : "";

  const completedFlags = [
    Boolean(siteId && data?.objective && step > 0),
    Boolean(data?.authorization_declared_at),
    Boolean(data?.active_evaluation_passed),
    Boolean(data?.installation_check?.script_found),
    Boolean(data?.operator_acceptance),
  ];

  const ActiveIcon = stepIcons[step] ?? Globe;
  const brandPlaceholder = context.locale === "zh" ? "例如：Northwind 品牌店" : "e.g. Northwind Apparel";

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeading
        title={copy.title}
        description={copy.description}
        actions={
          currentSite ? (
            <div className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#12121a] px-3.5 py-2 text-xs">
              <Globe className="size-3.5 shrink-0 text-[#c084fc]" strokeWidth={1.75} aria-hidden="true" />
              <span className="font-medium text-[#fafafa]">{currentSite.name}</span>
              <span className="font-mono text-[#9290a4]">{currentSite.domain}</span>
            </div>
          ) : (
            <span className="inline-flex items-center rounded-xl border border-white/10 bg-[#12121a] px-3.5 py-2 font-mono text-xs text-[#c084fc]">
              0{step + 1} / 0{steps.length}
            </span>
          )
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-8">
        {/* Step rail */}
        <nav
          aria-label={copy.stepList}
          className="rounded-2xl border border-white/[0.08] bg-[#12121a]/90 p-2 lg:sticky lg:top-6 lg:p-3"
        >
          <ol className="flex gap-1.5 overflow-x-auto pb-0.5 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0">
            {steps.map((label, index) => {
              const isCurrent = step === index;
              const isLocked = !siteId && index !== 0;
              const isDone = completedFlags[index];

              return (
                <li key={label} className="relative shrink-0 lg:shrink">
                  <button
                    type="button"
                    disabled={busy || isLocked}
                    onClick={() => {
                      setStep(index);
                      setError("");
                      setFeedback("");
                    }}
                    aria-current={isCurrent ? "step" : undefined}
                    className={`relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c084fc] lg:items-start ${
                      isCurrent
                        ? "text-[#fafafa]"
                        : isLocked
                          ? "cursor-not-allowed text-[#9290a4]/50"
                          : "text-[#b8b6c7] hover:bg-white/[0.04] hover:text-[#fafafa]"
                    }`}
                  >
                    {isCurrent && !reduceMotion && (
                      <motion.span
                        layoutId="onboarding-active-step"
                        className="pointer-events-none absolute inset-0 rounded-xl border border-[#a855f7]/35 bg-[#1b1b29]"
                        transition={{ type: "spring", stiffness: 360, damping: 32 }}
                      />
                    )}
                    {isCurrent && reduceMotion && (
                      <span className="pointer-events-none absolute inset-0 rounded-xl border border-[#a855f7]/35 bg-[#1b1b29]" />
                    )}

                    <span
                      className={`relative z-10 flex size-6 shrink-0 items-center justify-center rounded-lg border font-mono text-[11px] transition-colors ${
                        isDone
                          ? "border-[#4ade80]/30 bg-[#4ade80]/10 text-[#4ade80]"
                          : isCurrent
                            ? "border-[#a855f7]/45 bg-[#7c3aed]/20 text-[#c084fc]"
                            : "border-white/10 bg-[#0b0b12] text-[#9290a4]"
                      }`}
                    >
                      {isDone ? (
                        <Check className="size-3.5" strokeWidth={2} aria-hidden="true" />
                      ) : (
                        `0${index + 1}`
                      )}
                    </span>

                    <span className="relative z-10 whitespace-nowrap font-medium leading-snug lg:whitespace-normal">
                      {label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        {/* Active step workspace card */}
        <section className="relative min-w-0 overflow-hidden rounded-2xl border border-white/[0.09] bg-[#12121a] p-6 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.05)] sm:p-8">
          <div className="mb-6 flex items-start gap-3.5 border-b border-white/[0.07] pb-5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#a855f7]/30 bg-[#7c3aed]/15 text-[#c084fc]">
              <ActiveIcon className="size-5" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="font-mono text-xs text-[#9290a4]">
                0{step + 1} / 0{steps.length}
              </p>
              <h2 className="mt-0.5 text-xl font-semibold tracking-tight text-[#fafafa]">
                {step === 0
                  ? copy.goalsHeading
                  : step === 1
                    ? copy.confirmAuthority
                    : step === 2
                      ? copy.knowledgeHeading
                      : step === 3
                        ? copy.installHeading
                        : copy.launchHeading}
              </h2>
            </div>
          </div>

          {error && (
            <div className="mb-5">
              <InlineFeedback tone="danger">{error}</InlineFeedback>
            </div>
          )}
          {feedback && (
            <div className="mb-5">
              <InlineFeedback tone="success">{feedback}</InlineFeedback>
            </div>
          )}

          <motion.div
            key={`${step}-${siteId ? "site" : "new"}`}
            initial={reduceMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            {step === 0 ? (
              !siteId ? (
                <form onSubmit={create} className="grid gap-5">
                  <TextField
                    label={copy.brandName}
                    value={name}
                    placeholder={brandPlaceholder}
                    maxLength={120}
                    required
                    onChange={(e) => setName(e.target.value)}
                    disabled={busy}
                  />
                  <TextField
                    label={copy.domain}
                    value={domain}
                    placeholder="your-brand.com"
                    required
                    maxLength={500}
                    onChange={(e) => setDomain(e.target.value)}
                    disabled={busy}
                  />
                  <div className="mt-2 flex flex-wrap items-center justify-end gap-3 border-t border-white/[0.07] pt-5">
                    <button
                      disabled={busy || !name.trim() || !domain.trim()}
                      type="submit"
                      className={primaryPillClass}
                    >
                      <span>{copy.createWorkspace}</span>
                      <ArrowRight
                        className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                </form>
              ) : (
                <form
                  className="grid gap-5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void action("goals", { market, objective }, true);
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#0b0b12] px-4 py-3 text-sm">
                    <span className="font-medium text-[#fafafa]">{currentSite?.name}</span>
                    <span className="font-mono text-xs text-[#9290a4]">{currentSite?.domain}</span>
                  </div>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <SelectField
                      label={copy.market}
                      value={market}
                      onChange={(e) => setMarket(e.target.value)}
                    >
                      <option>United States</option>
                      <option>Europe</option>
                      <option>Global</option>
                    </SelectField>

                    <SelectField
                      label={copy.objective}
                      value={objective}
                      onChange={(e) => setObjective(e.target.value)}
                    >
                      <option value="purchase">{copy.objectivePurchase}</option>
                      <option value="lead">{copy.objectiveLead}</option>
                      <option value="support">{copy.objectiveSupport}</option>
                    </SelectField>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-end gap-3 border-t border-white/[0.07] pt-5">
                    <button disabled={busy} type="submit" className={primaryPillClass}>
                      <span>{copy.saveGoals}</span>
                      <ArrowRight
                        className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                </form>
              )
            ) : step === 1 ? (
              <div className="grid gap-6">
                <div className="grid gap-4">
                  <label
                    className={`flex cursor-pointer items-start gap-3.5 rounded-xl border p-4 text-sm leading-6 transition-colors focus-within:ring-2 focus-within:ring-[#c084fc]/50 ${
                      authorized
                        ? "border-[#a855f7]/40 bg-[#191926] text-[#fafafa]"
                        : "border-white/[0.09] bg-[#0b0b12] text-[#d4d2e0] hover:border-white/20"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={authorized}
                      onChange={(e) => setAuthorized(e.target.checked)}
                      className="sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                        authorized
                          ? "border-[#a855f7] bg-[#7c3aed] text-white"
                          : "border-white/25 bg-[#12121a]"
                      }`}
                    >
                      {authorized && <Check className="size-3.5" strokeWidth={2.5} />}
                    </span>
                    <span>{copy.authorityDeclaration}</span>
                  </label>
                  <p className="text-xs leading-6 text-[#9290a4]">{copy.authorityNote}</p>
                  <div>
                    <button
                      type="button"
                      disabled={busy || !authorized}
                      onClick={() => void action("authorization", { confirm_authorization: true })}
                      className={primaryPillClass}
                    >
                      {copy.saveAuthority}
                    </button>
                  </div>
                </div>

                <div className="grid gap-4 border-t border-white/[0.07] pt-6">
                  <TextField
                    label={copy.publicPage}
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    disabled={busy}
                  />
                  <div>
                    <button
                      type="button"
                      disabled={busy || !data?.authorization_declared_at}
                      onClick={() => void action("audit", { url })}
                      className={secondaryPillClass}
                    >
                      {busy ? copy.checkingPage : copy.auditPage}
                    </button>
                  </div>

                  {data?.public_audit && (
                    <div className="rounded-xl border border-white/[0.08] bg-[#0b0b12] p-4 text-sm leading-7">
                      <p>
                        <span className="text-[#9290a4]">{copy.pageLabel}:</span>{" "}
                        {data.public_audit.url}
                      </p>
                      <p>
                        <span className="text-[#9290a4]">Title:</span>{" "}
                        {data.public_audit.title || copy.missing}
                      </p>
                      <p>
                        <span className="text-[#9290a4]">Description:</span>{" "}
                        {data.public_audit.description || copy.missing}
                      </p>
                      <p>
                        <span className="text-[#9290a4]">H1:</span> {data.public_audit.h1_count}
                      </p>
                      <p className="break-all">
                        <span className="text-[#9290a4]">Canonical:</span>{" "}
                        {data.public_audit.canonical || copy.missing}
                      </p>
                      <p className="mt-3 text-xs text-[#9290a4]">{copy.auditScope}</p>
                      {data.public_audit.findings?.map((f) => (
                        <div key={f.title} className="mt-4 border-t border-white/[0.07] pt-4">
                          <strong className="text-[#fafafa]">
                            {({ strength: copy.strength, issue: copy.issue, unknown: copy.unknown })[
                              f.kind
                            ]}{" "}
                            - {f.title}
                          </strong>
                          <p className="mt-1 break-all text-xs leading-6 text-[#9290a4]">
                            {f.evidence}
                          </p>
                          <p className="mt-2 text-xs leading-6 text-[#d4d2e0]">
                            {copy.suggestion}: {f.action}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  <InlineFeedback>{copy.auditData}</InlineFeedback>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-3 border-t border-white/[0.07] pt-5">
                  <button
                    type="button"
                    disabled={busy || !data?.authorization_declared_at}
                    onClick={() => setStep(2)}
                    className={primaryPillClass}
                  >
                    <span>{copy.toKnowledge}</span>
                    <ArrowRight
                      className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>
            ) : step === 2 ? (
              <div className="grid gap-6">
                <p className="text-sm leading-relaxed text-[#b8b6c7]">
                  {copy.knowledgeDescription}
                </p>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-white/[0.08] bg-[#0b0b12] p-4">
                    <p className="text-xs text-[#9290a4]">{copy.activeKnowledge}</p>
                    <p className="mt-2 font-mono text-2xl font-semibold text-[#fafafa]">
                      {data?.knowledge_count ?? "-"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/[0.08] bg-[#0b0b12] p-4">
                    <p className="text-xs text-[#9290a4]">{copy.evaluation}</p>
                    <p
                      className={`mt-2 text-sm font-medium ${
                        data?.active_evaluation_passed ? "text-[#4ade80]" : "text-[#fbbf24]"
                      }`}
                    >
                      {data?.active_evaluation_passed ? copy.passed : copy.pending}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-5">
                  <div className="flex flex-wrap gap-2.5">
                    <Button
                      nativeButton={false}
                      render={<Link href="/dashboard/knowledge" />}
                      className={primaryPillClass}
                    >
                      {copy.manageKnowledge}
                    </Button>
                    <button
                      type="button"
                      onClick={() => void load()}
                      className={secondaryPillClass}
                    >
                      <RefreshCw className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>{copy.refreshKnowledge}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className={secondaryPillClass}
                  >
                    <span>{copy.installationSteps}</span>
                    <ArrowRight className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>
              </div>
            ) : step === 3 ? (
              <div className="grid gap-5">
                <TextAreaField
                  label={copy.embed}
                  value={embed}
                  readOnly
                  className="[&_textarea]:font-mono [&_textarea]:text-xs"
                />
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard
                        .writeText(embed)
                        .then(() => setFeedback(copy.copied))
                        .catch(() => setError(copy.copyError));
                    }}
                    className={secondaryPillClass}
                  >
                    <Copy className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>{copy.copyEmbed}</span>
                  </button>
                </div>

                <div className="grid gap-4 border-t border-white/[0.07] pt-5">
                  <TextField
                    label={copy.installPage}
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    type="url"
                  />
                  <div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void action("installation", { url })}
                      className={secondaryPillClass}
                    >
                      {copy.checkScript}
                    </button>
                  </div>
                  {data?.installation_check && (
                    <InlineFeedback tone={data.installation_check.script_found ? "neutral" : "warning"}>
                      {data.installation_check.note}
                    </InlineFeedback>
                  )}
                  <p className="text-xs leading-6 text-[#9290a4]">{copy.installNote}</p>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-3 border-t border-white/[0.07] pt-5">
                  <button
                    type="button"
                    onClick={() => setStep(4)}
                    className={primaryPillClass}
                  >
                    <span>{copy.launchChecklist}</span>
                    <ArrowRight
                      className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>
            ) : (
              <form
                className="grid gap-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  void action("accept", { confirmations: checks, evidence });
                }}
              >
                <p className="text-sm leading-relaxed text-[#b8b6c7]">{copy.launchNote}</p>

                <div className="grid gap-2.5">
                  {(
                    [
                      ["widget_rendered", copy.widgetRendered],
                      ["answer_received", copy.answerReceived],
                      ["conversation_saved", copy.conversationSaved],
                      ["human_contact_delivered", copy.handoffReceived],
                    ] as const
                  ).map(([id, label]) => {
                    const checked = !!checks[id];
                    return (
                      <label
                        key={id}
                        className={`flex cursor-pointer items-start gap-3.5 rounded-xl border p-3.5 text-sm leading-6 transition-colors focus-within:ring-2 focus-within:ring-[#c084fc]/50 ${
                          checked
                            ? "border-[#a855f7]/40 bg-[#191926] text-[#fafafa]"
                            : "border-white/[0.08] bg-[#0b0b12] text-[#d4d2e0] hover:border-white/18"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => setChecks({ ...checks, [id]: e.target.checked })}
                          className="sr-only"
                          required
                        />
                        <span
                          aria-hidden="true"
                          className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                            checked
                              ? "border-[#a855f7] bg-[#7c3aed] text-white"
                              : "border-white/25 bg-[#12121a]"
                          }`}
                        >
                          {checked && <Check className="size-3.5" strokeWidth={2.5} />}
                        </span>
                        <span>{label}</span>
                      </label>
                    );
                  })}
                </div>

                <TextAreaField
                  label={copy.evidence}
                  minLength={8}
                  maxLength={1000}
                  required
                  value={evidence}
                  onChange={(e) => setEvidence(e.target.value)}
                  hint={copy.evidenceHint}
                />

                {data?.operator_acceptance && (
                  <InlineFeedback tone="success">
                    {copy.savedAt}: {data.operator_acceptance.confirmed_at}
                  </InlineFeedback>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-5">
                  <div className="flex flex-wrap gap-2.5">
                    <Button
                      variant="outline"
                      nativeButton={false}
                      render={<Link href="/dashboard/insights" />}
                      className={secondaryPillClass}
                    >
                      {copy.reports}
                    </Button>
                    <button
                      type="button"
                      onClick={() => void load()}
                      className={secondaryPillClass}
                    >
                      <RefreshCw className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>{copy.refresh}</span>
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={
                      busy ||
                      !data?.active_evaluation_passed ||
                      !data?.conversation_records ||
                      Object.values(checks).filter(Boolean).length !== 4
                    }
                    className={primaryPillClass}
                  >
                    {copy.saveLaunch}
                  </button>
                </div>
              </form>
            )}
          </motion.div>
        </section>
      </div>
    </div>
  );
}
