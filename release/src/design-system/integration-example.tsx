"use client";
import { useState } from "react";
import { CredentialsView, type CredentialForm } from "@/modules/integrations/components/credentials-view";
import { CredentialsPanel } from "@/modules/integrations/components/credentials-panel";
import type { CredentialList } from "@/modules/integrations/contracts";
import { CatalogShell } from "@/surfaces/catalog/catalog-shell";
import { PageHeading } from "@/shared/ui/panel";
import { SelectField, TextField } from "@/shared/ui/field";
import { InlineFeedback } from "@/shared/ui/feedback";
const sampleId = "00000000-0000-4000-8000-000000000001";
const records: CredentialList = { credentials: [{ id: "00000000-0000-4000-8000-000000000002", siteId: sampleId, name: "[演示] 运营插件", hint: "example", scopes: ["sites:read", "reports:read", "reports:create"], createdAt: "2026-11-09T00:00:00Z", expiresAt: "2026-12-09T00:00:00Z", lastUsedAt: null, revokedAt: null, state: "active" }], pagination: { page: 1, totalPages: 1, total: 1 } };
export default function IntegrationExample() {
  const [mode, setMode] = useState("ready"), [locale, setLocale] = useState<"zh" | "en">("zh"), [siteId, setSiteId] = useState(sampleId);
  const [form, setForm] = useState<CredentialForm>({ name: "", durationDays: 30, scopes: ["sites:read", "reports:read", "reports:create"] });
  const [feedback, setFeedback] = useState("");
  return <CatalogShell><PageHeading title="API 与插件连接组件" description="一次性凭证、权限、有效期和撤销状态。" /><div className="mb-6 grid gap-4"><InlineFeedback>演示模式不创建凭证、不存储密钥。“真实 API 检查”使用当前登录会话和填写的站点 ID；未授权的站点会被拒绝。</InlineFeedback><div className="flex flex-wrap gap-4"><SelectField label="组件状态" className="w-56" value={mode} onChange={e => { setMode(e.target.value); setFeedback(""); }}>{Object.entries({ ready: "有效记录", empty: "空记录", loading: "读取中", failed: "读取失败", once: "一次性凭证显示", revoked: "已撤销", api: "真实 API 检查" }).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</SelectField><SelectField label="界面语言" className="w-32" value={locale} onChange={e => setLocale(e.target.value as "zh" | "en")}><option value="zh">中文</option><option value="en">English</option></SelectField></div>{mode === "api" && <TextField label="检查的站点 ID" value={siteId} onChange={e => setSiteId(e.target.value)} />}</div>
    {mode === "api" ? <CredentialsPanel siteId={siteId} locale={locale} /> : <CredentialsView locale={locale} form={form} onForm={setForm} list={mode === "empty" ? null : mode === "revoked" ? { ...records, credentials: records.credentials.map(row => ({ ...row, state: "revoked", revokedAt: "2026-11-09T01:00:00Z" })) } : records} loading={mode === "loading"} busy={false} listError={mode === "failed" ? "演示：连接记录读取失败，没有将失败伪装成空列表。" : undefined} secret={mode === "once" ? "EXAMPLE_ONLY_NOT_A_VALID_CREDENTIAL" : null} origin="https://service.example" feedback={feedback} onCreate={() => { setMode("once"); setFeedback("已切换到演示状态；没有创建真实凭证。"); }} onCopy={() => setFeedback("仅演示复制反馈；未写入剪贴板。")} onDismissSecret={() => setMode("ready")} onRefresh={() => setFeedback("仅刷新演示样板。")} onRevoke={() => { setMode("revoked"); setFeedback("已切换演示记录；未撤销真实连接。"); }} />}
  </CatalogShell>;
}
