"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSite } from "@/modules/sites/client/site-context";
import { requestJson } from "@/shared/http/client";
import { billingDestination, type BillingSummary } from "../presentation";
import { BillingView } from "./billing-view";

export default function BillingPage() {
  const { locale, refreshSite } = useSite();
  const [summary, setSummary] = useState<BillingSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<"returned" | "cancelled" | null>(null);
  const requestIds = useRef(new Map<string, string>());
  const inFlight = useRef(false);
  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const result = await requestJson<BillingSummary>("/api/billing", { signal, cache: "no-store" });
      if (signal?.aborted) return;
      setSummary(result); setError("");
    } catch (error) { if (!signal?.aborted) setError(error instanceof Error ? error.message : "Billing is unavailable"); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const result = new URLSearchParams(window.location.search).get("checkout");
    setNotice(result === "returned" || result === "cancelled" ? result : null);
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);
  async function navigate(kind: "checkout" | "portal", id: string, existingRequestId?: string) {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setError("");
    try {
      let result: { checkoutUrl?: string; portalUrl?: string };
      if (kind === "checkout") {
        const requestId = existingRequestId || requestIds.current.get(id) || crypto.randomUUID();
        requestIds.current.set(id, requestId);
        result = await requestJson("/api/billing/checkout", { method: "POST", headers: { "Idempotency-Key": requestId }, body: JSON.stringify({ planId: id }) });
      } else result = await requestJson("/api/billing/portal", { method: "POST", body: JSON.stringify({ orderId: id }) });
      const destination = billingDestination(kind === "checkout" ? result.checkoutUrl || null : result.portalUrl || null, kind);
      if (!destination) throw new Error(locale === "zh" ? "无法打开结账服务，请刷新后重试。" : "Unable to open billing. Refresh and try again.");
      window.location.assign(destination);
    } catch (error) { setError(error instanceof Error ? error.message : "Billing is unavailable"); }
    finally { inFlight.current = false; setBusy(false); }
  }
  return <BillingView summary={summary} locale={locale} loading={loading} busy={busy} error={error} notice={notice}
    onRefresh={() => { void load(); void refreshSite(); }}
    onCheckout={(id, requestId) => { void navigate("checkout", id, requestId); }}
    onPortal={id => { void navigate("portal", id); }} />;
}
