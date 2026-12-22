"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { CredentialsView, type CredentialForm } from "./credentials-view";
import type { CredentialList } from "../contracts";

export function CredentialsPanel({ siteId, locale }: { siteId: string; locale: "zh" | "en" }) {
  // Remounting drops all one-time secret and request state when the selected site changes.
  return <CredentialController key={siteId} siteId={siteId} locale={locale} />;
}
function CredentialController({ siteId, locale }: { siteId: string; locale: "zh" | "en" }) {
  const [form, setForm] = useState<CredentialForm>({ name: "", durationDays: 30, scopes: ["sites:read", "reports:read", "reports:create"] });
  const [list, setList] = useState<CredentialList | null>(null), [loading, setLoading] = useState(true), [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>(), [listError, setListError] = useState<string>(), [feedback, setFeedback] = useState<string>();
  const [secret, setSecret] = useState<string | null>(null), [origin, setOrigin] = useState("");
  const alive = useRef(true), listRequest = useRef<AbortController | null>(null), mutation = useRef<AbortController | null>(null);
  const issuanceId = useRef<string | null>(null); const zh = locale === "zh";
  async function json(response: Response) {
    const data = await response.json();
    if (!response.ok) throw new Error(response.status === 401 ? (zh ? "请重新登录后管理连接凭证。" : "Sign in again to manage credentials.") : typeof data.error === "string" ? data.error : (zh ? "操作失败，请重试。" : "Operation failed. Please retry."));
    return data;
  }
  const refresh = useCallback(async (page = 1) => {
    listRequest.current?.abort(); const controller = new AbortController(); listRequest.current = controller;
    setLoading(true); setListError(undefined);
    try {
      const response = await fetch(`/api/integrations/credentials?site_id=${encodeURIComponent(siteId)}&page=${page}`, { cache: "no-store", signal: controller.signal });
      const data = await response.json();
      if (!response.ok) throw new Error(response.status === 401 ? (locale === "zh" ? "请重新登录。" : "Please sign in again.") : data.error || "Unable to load credentials");
      if (!Array.isArray(data.credentials) || !data.pagination) throw new Error("Invalid credential response");
      if (!controller.signal.aborted && alive.current) setList(data);
    } catch (cause) { if (!controller.signal.aborted && alive.current) setListError(cause instanceof Error ? cause.message : "Unable to load credentials"); }
    finally { if (!controller.signal.aborted && alive.current) setLoading(false); }
  }, [siteId, locale]);
  useEffect(() => {
    alive.current = true; setOrigin(window.location.origin); void refresh();
    return () => { alive.current = false; listRequest.current?.abort(); mutation.current?.abort(); };
  }, [refresh]);
  async function create() {
    if (busy || secret) return; setBusy(true); setError(undefined); setFeedback(undefined);
    issuanceId.current ||= crypto.randomUUID();
    const controller = new AbortController(); mutation.current = controller;
    try {
      const data = await json(await fetch("/api/integrations/credentials", { method: "POST", signal: controller.signal, headers: { "Content-Type": "application/json", "Idempotency-Key": issuanceId.current }, body: JSON.stringify({ site_id: siteId, name: form.name, scopes: form.scopes, duration_days: form.durationDays }) }));
      if (typeof data.secret !== "string" || data.credential?.siteId !== siteId) throw new Error("Invalid credential response");
      if (!alive.current || controller.signal.aborted) return;
      setSecret(data.secret); issuanceId.current = null; void refresh();
    } catch (cause) {
      if (alive.current && !controller.signal.aborted) { setError(cause instanceof Error ? cause.message : "Unable to create credential"); void refresh(); }
    } finally { if (alive.current && !controller.signal.aborted) setBusy(false); }
  }
  async function revoke(id: string) {
    if (busy) return; setBusy(true); setError(undefined); setFeedback(undefined);
    const controller = new AbortController(); mutation.current = controller;
    try {
      await json(await fetch(`/api/integrations/credentials/${encodeURIComponent(id)}`, { method: "DELETE", signal: controller.signal }));
      if (!alive.current || controller.signal.aborted) return;
      setSecret(null); issuanceId.current = null;
      setFeedback(zh ? "凭证已撤销，后续 API 请求将被拒绝。" : "Credential revoked; subsequent API requests will be denied."); void refresh(list?.pagination.page);
    } catch (cause) { if (alive.current && !controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to revoke credential"); }
    finally { if (alive.current && !controller.signal.aborted) setBusy(false); }
  }
  async function copy() {
    if (!secret) return; setError(undefined); setFeedback(undefined);
    try { await navigator.clipboard.writeText(secret); if (alive.current) setFeedback(zh ? "已复制凭证。" : "Credential copied."); }
    catch { if (alive.current) setError(zh ? "浏览器未允许复制，请显示凭证后手动保存。" : "Clipboard access was denied. Reveal and save the credential manually."); }
  }
  return <CredentialsView locale={locale} form={form} onForm={value => { setForm(value); issuanceId.current = null; }} list={list} loading={loading} busy={busy} error={error} listError={listError} feedback={feedback} secret={secret} origin={origin} onCreate={() => void create()} onRefresh={page => void refresh(page)} onRevoke={id => void revoke(id)} onCopy={() => void copy()} onDismissSecret={() => { setSecret(null); setFeedback(undefined); }} />;
}
